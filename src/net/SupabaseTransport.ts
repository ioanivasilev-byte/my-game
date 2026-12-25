import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { RelayMsg, Transport } from './Transport';

/**
 * Online play without a server of our own: Supabase Realtime carries everything.
 * - Lobby channel: every open room's host keeps a presence entry describing it (code, host, players, info),
 *   which is the room list everyone reads.
 * - One channel per room: each member's presence entry is the roster (the host's is marked), and game
 *   messages travel as broadcasts, batched so each player sends about `rate` broadcasts a second.
 * - Joining by code goes straight to the room's channel and asks the host; the lobby list lags by seconds.
 * - Connections drop all the time on phones (switching to a chat app to send the code is enough), so a
 *   member who vanishes keeps their place for a while, and everyone announces themselves again on return.
 * The relay protocol (server/relay.mjs) is emulated here, so the game cannot tell the difference.
 */

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
export const supabaseConfigured = !!URL && !!KEY;

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 8;
const LOBBY = 'blackout-lobby-v1';
const roomChannel = (code: string) => `blackout-room-v1-${code}`;
const cleanName = (n: unknown) =>
  String(n || 'OPERATOR')
    .replace(/[^\p{L}\p{N} _\[\]-]/gu, '')
    .trim()
    .slice(0, 24)
    .toUpperCase() || 'OPERATOR';

interface Member {
  id: number;
  name: string;
  host: boolean;
  t: number;
}
/** How long a member who dropped out keeps their place (ms). */
const GRACE = 45000;
/** How long to wait for a room's host to answer a joining player (ms). */
const KNOCK = 7000;
/** The same when the host is in the room but too busy to answer. */
const BUSY = 30000;
const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

interface Listing {
  code: string;
  host: string;
  players: number;
  open: boolean;
  info: unknown;
}
type To = 'all' | 'others' | 'host' | number;
interface Batch {
  f: number;
  b: { o: To; d: { k: string; [key: string]: unknown } }[];
}

export class SupabaseTransport implements Transport {
  readonly label = 'SUPABASE';
  /** Free Supabase projects allow 100 realtime events a second (sent + delivered), so stay frugal. */
  readonly rate = 10;
  onMessage: (m: RelayMsg) => void = () => {};
  onClose: () => void = () => {};

  private sb: SupabaseClient | null = null;
  private lobby: RealtimeChannel | null = null;
  private lobbySynced: Promise<void> = Promise.resolve();
  private room: RealtimeChannel | null = null;
  private code = '';
  private readonly id = 1 + Math.floor(Math.random() * 2_000_000_000);
  private name = 'OPERATOR';
  private isHost = false;
  private hostId = 0;
  private joinedAt = 0;
  /** Everyone in the room; `gone` is when they vanished (0 = present). */
  private members = new Map<number, Member & { gone: number }>();
  /** Members who said goodbye, with the join time of the visit they ended. */
  private byes = new Map<number, number>();
  private admitted = false;
  private answer: ((msg: string) => void) | null = null;
  private lostTimer = 0;
  private rosterTimer = 0;
  private watchTimer = 0;
  private shownAt = 0;
  /** Room changes run one after another. */
  private chain: Promise<unknown> = Promise.resolve();
  private listing: Listing | null = null;
  private queue: Batch['b'] = [];
  private flushTimer = 0;
  private lastFlush = 0;
  private closed = false;

  async open() {
    if (!supabaseConfigured) throw new Error('Supabase is not configured');
    this.closed = false;
    this.sb = createClient(URL!, KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const lobby = this.sb.channel(LOBBY, { config: { presence: { key: String(this.id) }, broadcast: { self: false } } });
    this.lobby = lobby;
    this.lobbySynced = new Promise<void>((resolve) => {
      lobby.on('presence', { event: 'sync' }, () => resolve());
      window.setTimeout(resolve, 2500); // an empty lobby may never send a sync
    });
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('timeout')), 8000);
      lobby.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          window.clearTimeout(timeout);
          resolve();
          this.announce(); // also after a reconnect: the server forgot our room
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          window.clearTimeout(timeout);
          reject(new Error(status));
        }
      });
    });
    document.addEventListener('visibilitychange', this.onShown);
    window.addEventListener('pagehide', this.onHide);
    this.watchTimer = window.setInterval(() => {
      if (this.listing && !this.lobby?.presenceState()[String(this.id)]) this.announce();
    }, 5000);
    this.emit({ t: 'hello', id: this.id });
  }

  /** Back from another app: reconnect now rather than at the next retry. */
  private onShown = () => {
    if (document.hidden) return;
    this.shownAt = Date.now();
    if (this.sb && !this.sb.realtime.isConnected()) this.sb.realtime.connect();
  };
  /** The page is closing for good: let the others know at once. */
  private onHide = (e: PageTransitionEvent) => {
    if (!e.persisted) this.goodbye();
  };

  private announce() {
    if (this.isHost && this.listing) void this.lobby?.track({ ...this.listing }).catch(() => {});
  }

  close() {
    this.closed = true;
    document.removeEventListener('visibilitychange', this.onShown);
    window.removeEventListener('pagehide', this.onHide);
    window.clearInterval(this.watchTimer);
    void this.leaveRoom();
    if (this.sb) void this.sb.removeAllChannels();
    this.sb = null;
    this.lobby = null;
  }

  send(m: RelayMsg) {
    switch (m.t) {
      case 'create':
        this.inTurn(() => this.create(cleanName(m.name), m.info ?? null));
        break;
      case 'join':
        this.inTurn(() => this.join(String(m.code || '').toUpperCase().trim(), cleanName(m.name)));
        break;
      case 'leave':
        queueMicrotask(() => this.emit({ t: 'closed', reason: '' }));
        this.inTurn(() => this.leaveRoom());
        break;
      case 'recode':
        this.inTurn(() => this.recode());
        break;
      case 'list':
        void this.list();
        break;
      case 'room':
        if (this.isHost && this.listing) {
          if ('open' in m) this.listing.open = !!m.open;
          if ('info' in m) this.listing.info = m.info;
          this.announce();
        }
        break;
      case 'to':
        this.relay(m.to as To, m.d as Batch['b'][number]['d']);
        break;
      case 'ping':
        // a round trip through the host; the host itself (or someone alone) is at zero
        if (!this.room || this.isHost) this.emit({ t: 'pong', c: m.c });
        else this.enqueue('host', { k: '@p', c: m.c });
        break;
    }
  }

  private inTurn(f: () => Promise<void>) {
    this.chain = this.chain.then(f).catch((e) => console.error('room', e));
  }

  // ------------------------------------------------------------------ lobby

  private async listings(): Promise<Listing[]> {
    await this.lobbySynced;
    const state = (this.lobby?.presenceState() ?? {}) as Record<string, Listing[]>;
    const out: Listing[] = [];
    for (const metas of Object.values(state)) {
      const l = metas[0];
      if (l && typeof l.code === 'string') out.push(l);
    }
    return out;
  }

  private async list() {
    const rooms = (await this.listings())
      .filter((r) => r.open && r.players < MAX_PLAYERS)
      .slice(0, 20)
      .map((r) => ({ code: r.code, players: r.players, host: r.host, info: r.info }));
    this.emit({ t: 'list', rooms });
  }

  private async freeCode() {
    const taken = new Set((await this.listings()).map((l) => l.code));
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 5; i++) code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    } while (taken.has(code));
    return code;
  }

  private async create(name: string, info: unknown) {
    await this.leaveRoom();
    const code = await this.freeCode();
    this.name = name;
    this.isHost = true;
    this.hostId = this.id;
    this.joinedAt = Date.now();
    this.listing = { code, host: name, players: 1, open: true, info };
    if (!(await this.enterRoom(code))) return this.fail('CANNOT REACH SERVER');
    this.admit();
    this.announce();
  }

  private async join(code: string, name: string) {
    await this.leaveRoom();
    this.name = name;
    this.joinedAt = Date.now();
    if (!(await this.enterRoom(code))) return this.fail('CANNOT REACH SERVER');
    // knock until the host answers
    let reply: string | null = null;
    this.answer = (msg) => (reply = msg);
    const t0 = Date.now(), ch = this.room;
    const hostHere = () => Object.values((ch?.presenceState() ?? {}) as unknown as Record<string, Member[]>).some((ms) => ms.some((m) => m.host));
    for (let n = 0; reply === null && this.room; n++) {
      const t = Date.now() - t0;
      if (t > KNOCK) {
        // a host who is there but silent is loading a map: the lobby list knows whether a match began
        if (!hostHere() || t > BUSY) break;
        if ((await this.listings()).some((l) => l.code === code && !l.open)) reply = 'MATCH ALREADY IN PROGRESS';
      }
      if (n % 5 === 0) this.shout({ o: 'host', d: { k: '@j' } });
      await wait(200);
    }
    this.answer = null;
    if (!this.room) return;
    if (reply === null) return this.fail(hostHere() ? 'THE HOST IS NOT ANSWERING' : 'ROOM NOT FOUND');
    if (reply) return this.fail(reply);
    this.admit();
  }

  /** Host: same room, new code. Everyone moves over to it. */
  private async recode() {
    if (!this.isHost || !this.listing || !this.room) return;
    const code = await this.freeCode();
    this.shout({ o: 'others', d: { k: '@m', code } });
    await wait(300); // let it reach the others before the old channel closes
    await this.move(code);
  }

  private async move(code: string) {
    const old = this.room;
    this.room = null;
    if (old) await this.drop(old);
    if (this.listing) this.listing.code = code;
    if (!(await this.enterRoom(code))) return this.fail('CANNOT REACH SERVER');
    this.admit();
    this.announce();
  }

  private async fail(msg: string) {
    await this.leaveRoom();
    this.emit({ t: 'closed', reason: '' });
    this.emit({ t: 'error', msg });
  }

  // ------------------------------------------------------------------ room

  /** Open the room's channel; true once connected. */
  private async enterRoom(code: string) {
    if (!this.sb) return false;
    this.code = code;
    this.admitted = false;
    const ch = this.sb.channel(roomChannel(code), { config: { presence: { key: String(this.id) }, broadcast: { self: false } } });
    this.room = ch;
    ch.on('presence', { event: 'sync' }, () => this.onRoster(ch));
    ch.on('broadcast', { event: 'm' }, ({ payload }) => {
      if (ch === this.room) this.deliver(payload as Batch);
    });
    return new Promise<boolean>((resolve) => {
      let subscribed = false;
      ch.subscribe((status) => {
        if (ch !== this.room || this.closed) return resolve(false);
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          window.clearTimeout(this.lostTimer);
          this.lostTimer = 0;
          if (this.admitted) this.enlist(ch); // reconnected: take our place again
          resolve(true);
        } else if (!subscribed) resolve(false);
        else if (status !== 'CLOSED') this.dropped();
        else this.lost();
      });
    });
  }

  private enlist(ch: RealtimeChannel) {
    void ch.track({ id: this.id, name: this.name, host: this.isHost, t: this.joinedAt } satisfies Member).catch(() => {});
  }

  private admit() {
    if (!this.room) return;
    this.admitted = true;
    this.enlist(this.room);
    // presence takes a second or two to spread; the host should count us in right away
    if (!this.isHost) this.shout({ o: 'host', d: { k: '@i', name: this.name, t: this.joinedAt } });
  }

  /** Our connection dropped. The client keeps retrying; give up only after a while. */
  private dropped() {
    if (this.lostTimer) return;
    const check = () => {
      // time spent in another app does not count: the retry only starts on return
      const left = document.hidden ? GRACE : this.shownAt + GRACE - Date.now();
      if (left > 0) this.lostTimer = window.setTimeout(check, left);
      else this.lost();
    };
    this.lostTimer = window.setTimeout(check, GRACE);
  }

  private onRoster(ch: RealtimeChannel) {
    if (ch !== this.room || !this.admitted) return;
    const now = Date.now(), here = new Map<number, Member>();
    for (const metas of Object.values(ch.presenceState() as unknown as Record<string, Member[]>)) {
      for (const m of metas) if (m && typeof m.id === 'number' && m.t > (this.byes.get(m.id) ?? 0) && m.t >= (here.get(m.id)?.t ?? 0)) here.set(m.id, m);
    }
    if (!here.has(this.id)) return; // our own entry has not arrived yet
    for (const m of here.values()) {
      const known = this.members.has(m.id);
      this.members.set(m.id, { id: m.id, name: m.name, host: m.host, t: m.t, gone: 0 });
      if (!known && this.isHost && m.id !== this.id) this.emit({ t: 'joined', id: m.id, name: m.name });
    }
    let again = 0;
    for (const m of [...this.members.values()]) {
      if (here.has(m.id)) continue;
      m.gone ||= now;
      const left = m.gone + GRACE - now;
      if (left <= 0 || (this.byes.get(m.id) ?? 0) >= m.t) {
        this.members.delete(m.id);
        if (this.isHost) this.emit({ t: 'left', id: m.id });
      } else again = again ? Math.min(again, left) : left;
    }
    window.clearTimeout(this.rosterTimer);
    if (again) this.rosterTimer = window.setTimeout(() => this.onRoster(ch), again + 50);
    const members = [...this.members.values()].sort((a, b) => a.t - b.t || a.id - b.id);
    const host = members.find((m) => m.host);
    if (host) this.hostId = host.id;
    else if (this.hostId || now - this.joinedAt > KNOCK) {
      // the host runs the simulation: without them the match cannot go on
      void this.leaveRoom();
      this.emit({ t: 'closed', reason: 'HOST LEFT THE ROOM' });
      return;
    } else return;
    this.emit({ t: 'roster', code: this.code, hostId: this.hostId, players: members.map((m) => ({ id: m.id, name: m.name })) });
    if (this.isHost && this.listing && this.listing.players !== members.length) {
      this.listing.players = members.length;
      this.announce();
    }
  }

  private goodbye() {
    if (this.room && this.admitted) this.shout({ o: 'others', d: { k: '@b', t: this.joinedAt } });
  }

  private async leaveRoom() {
    window.clearTimeout(this.flushTimer);
    window.clearTimeout(this.lostTimer);
    window.clearTimeout(this.rosterTimer);
    this.flushTimer = this.lostTimer = 0;
    this.queue = [];
    this.goodbye();
    const ch = this.room;
    if (this.isHost) void this.lobby?.untrack().catch(() => {});
    this.room = null;
    this.code = '';
    this.listing = null;
    this.isHost = false;
    this.hostId = 0;
    this.admitted = false;
    this.answer = null;
    this.members.clear();
    this.byes.clear();
    if (ch) await this.drop(ch);
  }

  /** Close a channel, without waiting long for a server that may be out of reach. */
  private async drop(ch: RealtimeChannel) {
    const gone = (async () => {
      await ch.untrack().catch(() => {});
      await this.sb?.removeChannel(ch).catch(() => {});
    })();
    await Promise.race([gone, wait(1500)]);
  }

  private lost() {
    void this.leaveRoom();
    this.onClose();
  }

  // ------------------------------------------------------------------ messages

  private relay(to: To, d: Batch['b'][number]['d']) {
    if (!this.room) return;
    if (to === 'all') queueMicrotask(() => this.emit({ t: 'msg', from: this.id, d })); // 'all' includes the sender
    if (to === this.id) return;
    if (to === 'host' && this.isHost) return;
    this.enqueue(to, d);
  }

  private enqueue(to: To, d: Batch['b'][number]['d']) {
    this.queue.push({ o: to, d });
    if (this.flushTimer) return;
    const wait = Math.max(0, this.lastFlush + 1000 / this.rate - performance.now());
    this.flushTimer = window.setTimeout(() => this.flush(), wait);
  }

  /** Send right away, past the queue. */
  private shout(m: Batch['b'][number]) {
    void this.room?.send({ type: 'broadcast', event: 'm', payload: { f: this.id, b: [m] } satisfies Batch }).catch(() => {});
  }

  private flush() {
    this.flushTimer = 0;
    if (!this.room || !this.queue.length) return;
    this.lastFlush = performance.now();
    const payload: Batch = { f: this.id, b: this.queue };
    this.queue = [];
    void this.room.send({ type: 'broadcast', event: 'm', payload });
  }

  private deliver(p: Batch) {
    if (!p || typeof p.f !== 'number' || !Array.isArray(p.b)) return;
    for (const { o, d } of p.b) {
      const forMe = o === 'all' || o === 'others' || o === this.id || (o === 'host' && this.isHost);
      if (!forMe || !d || typeof d.k !== 'string') continue;
      if (d.k === '@j') {
        // someone knocks
        const l = this.listing;
        const full = this.members.size >= MAX_PLAYERS && !this.members.has(p.f);
        if (l) this.shout({ o: p.f, d: { k: '@a', msg: full ? 'ROOM IS FULL' : !l.open ? 'MATCH ALREADY IN PROGRESS' : '' } });
      } else if (d.k === '@a') this.answer?.(String(d.msg ?? ''));
      else if (d.k === '@b') {
        this.byes.set(p.f, Number(d.t) || 0);
        if (this.room) this.onRoster(this.room);
      } else if (d.k === '@i') {
        if (this.isHost && this.room && !this.members.has(p.f)) {
          const name = cleanName(d.name);
          this.members.set(p.f, { id: p.f, name, host: false, t: Number(d.t) || Date.now(), gone: 0 });
          this.emit({ t: 'joined', id: p.f, name });
          this.onRoster(this.room);
        }
      } else if (d.k === '@m') {
        if (p.f === this.hostId && this.admitted) this.inTurn(() => this.move(String(d.code)));
      } else if (!this.admitted) continue;
      else if (d.k === '@p') this.enqueue(p.f, { k: '@q', c: d.c });
      else if (d.k === '@q') this.emit({ t: 'pong', c: d.c });
      else this.emit({ t: 'msg', from: p.f, d });
    }
  }

  private emit(m: RelayMsg) {
    if (!this.closed) this.onMessage(m);
  }
}
