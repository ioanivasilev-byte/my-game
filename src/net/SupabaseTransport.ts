import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { RelayMsg, Transport } from './Transport';

/**
 * Online play without a server of our own: Supabase Realtime carries everything.
 * - Lobby channel: every open room's host keeps a presence entry describing it (code, host, players, info),
 *   which is the room list everyone reads.
 * - One channel per room: each member's presence entry is the roster (the host's is marked), and game
 *   messages travel as broadcasts, batched so each player sends about `rate` broadcasts a second.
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
  private sawHost = false;
  private joinedAt = 0;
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
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          window.clearTimeout(timeout);
          reject(new Error(status));
        }
      });
    });
    this.emit({ t: 'hello', id: this.id });
  }

  close() {
    this.closed = true;
    void this.leaveRoom();
    if (this.sb) void this.sb.removeAllChannels();
    this.sb = null;
    this.lobby = null;
  }

  send(m: RelayMsg) {
    switch (m.t) {
      case 'create':
        void this.create(cleanName(m.name), m.info ?? null);
        break;
      case 'join':
        void this.join(String(m.code || '').toUpperCase().trim(), cleanName(m.name));
        break;
      case 'leave':
        void this.leaveRoom().then(() => this.emit({ t: 'closed', reason: '' }));
        break;
      case 'list':
        void this.list();
        break;
      case 'room':
        if (this.isHost && this.listing) {
          if ('open' in m) this.listing.open = !!m.open;
          if ('info' in m) this.listing.info = m.info;
          void this.lobby?.track({ ...this.listing });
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

  private async create(name: string, info: unknown) {
    await this.leaveRoom();
    const taken = new Set((await this.listings()).map((l) => l.code));
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 5; i++) code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    } while (taken.has(code));
    this.name = name;
    this.isHost = true;
    this.hostId = this.id;
    this.listing = { code, host: name, players: 1, open: true, info };
    await this.enterRoom(code);
    void this.lobby?.track({ ...this.listing });
  }

  private async join(code: string, name: string) {
    const l = (await this.listings()).find((x) => x.code === code);
    if (!l) return this.emit({ t: 'error', msg: 'ROOM NOT FOUND' });
    if (l.players >= MAX_PLAYERS) return this.emit({ t: 'error', msg: 'ROOM IS FULL' });
    if (!l.open) return this.emit({ t: 'error', msg: 'MATCH ALREADY IN PROGRESS' });
    await this.leaveRoom();
    this.name = name;
    this.isHost = false;
    this.hostId = 0;
    await this.enterRoom(code);
  }

  // ------------------------------------------------------------------ room

  private async enterRoom(code: string) {
    if (!this.sb) return;
    this.code = code;
    this.sawHost = false;
    this.joinedAt = Date.now();
    const ch = this.sb.channel(roomChannel(code), { config: { presence: { key: String(this.id) }, broadcast: { self: false } } });
    this.room = ch;
    ch.on('presence', { event: 'sync' }, () => this.onRoster(ch));
    ch.on('presence', { event: 'join' }, ({ newPresences }) => {
      if (!this.isHost || ch !== this.room) return;
      for (const p of newPresences as unknown as Member[]) if (p.id !== this.id) this.emit({ t: 'joined', id: p.id, name: p.name });
    });
    ch.on('presence', { event: 'leave' }, ({ leftPresences }) => {
      if (!this.isHost || ch !== this.room) return;
      for (const p of leftPresences as unknown as Member[]) if (p.id !== this.id) this.emit({ t: 'left', id: p.id });
    });
    ch.on('broadcast', { event: 'm' }, ({ payload }) => {
      if (ch === this.room) this.deliver(payload as Batch);
    });
    await new Promise<void>((resolve) => {
      let subscribed = false;
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          void ch.track({ id: this.id, name: this.name, host: this.isHost, t: this.joinedAt } satisfies Member);
          resolve();
        } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && ch === this.room && !this.closed) {
          if (!subscribed) {
            this.room = null;
            this.code = '';
            this.emit({ t: 'error', msg: 'CANNOT REACH SERVER' });
            resolve();
          } else if (status !== 'CLOSED') {
            this.lost();
          }
        }
      });
    });
  }

  private onRoster(ch: RealtimeChannel) {
    if (ch !== this.room) return;
    const state = ch.presenceState() as unknown as Record<string, Member[]>;
    const members = Object.values(state)
      .map((m) => m[0])
      .filter((m): m is Member => !!m && typeof m.id === 'number')
      .sort((a, b) => a.t - b.t || a.id - b.id);
    if (!members.some((m) => m.id === this.id)) return; // our own entry has not arrived yet
    const host = members.find((m) => m.host);
    if (host) {
      this.sawHost = true;
      this.hostId = host.id;
    } else if (!this.isHost) {
      // the host runs the simulation: without them the match cannot go on
      void this.leaveRoom().then(() => this.emit({ t: 'closed', reason: 'HOST LEFT THE ROOM' }));
      return;
    }
    this.emit({ t: 'roster', code: this.code, hostId: this.hostId, players: members.map((m) => ({ id: m.id, name: m.name })) });
    if (this.isHost && this.listing && this.listing.players !== members.length) {
      this.listing.players = members.length;
      void this.lobby?.track({ ...this.listing });
    }
  }

  private async leaveRoom() {
    window.clearTimeout(this.flushTimer);
    this.flushTimer = 0;
    this.queue = [];
    const ch = this.room;
    this.room = null;
    this.code = '';
    if (this.isHost) {
      this.listing = null;
      await this.lobby?.untrack().catch(() => {});
    }
    this.isHost = false;
    this.hostId = 0;
    if (ch) {
      await ch.untrack().catch(() => {});
      await this.sb?.removeChannel(ch).catch(() => {});
    }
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
      if (d.k === '@p') this.enqueue(p.f, { k: '@q', c: d.c });
      else if (d.k === '@q') this.emit({ t: 'pong', c: d.c });
      else this.emit({ t: 'msg', from: p.f, d });
    }
  }

  private emit(m: RelayMsg) {
    if (!this.closed) this.onMessage(m);
  }
}
