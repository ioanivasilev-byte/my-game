import { Store } from '../core/Store';
import { WsTransport, type RelayMsg, type Transport } from './Transport';
import { SupabaseTransport, supabaseConfigured } from './SupabaseTransport';

export interface RosterEntry {
  id: number;
  name: string;
}

export interface RoomListing {
  code: string;
  players: number;
  host: string;
  info: { mode?: string; map?: string } | null;
}

export interface NetState {
  status: 'offline' | 'connecting' | 'online' | 'error';
  /** Our relay id once connected. */
  id: number;
  code: string;
  hostId: number;
  players: RosterEntry[];
  rooms: RoomListing[];
  error: string;
  /** Round-trip time to the relay in ms. */
  ping: number;
}

type Handler = (from: number, d: NetMsg) => void;

/** Game-level message sent through the relay. `k` is the kind. */
export interface NetMsg {
  k: string;
  [key: string]: unknown;
}

/** Which transport to use: Supabase when the build has its keys (unless VITE_NET=ws), else the Node relay. */
function makeTransport(): Transport {
  if (supabaseConfigured && import.meta.env.VITE_NET !== 'ws') return new SupabaseTransport();
  return new WsTransport();
}

/** Connection to the other players, through the Node relay or Supabase Realtime (see Transport.ts). */
class NetClient {
  readonly state = new Store<NetState>({ status: 'offline', id: 0, code: '', hostId: 0, players: [], rooms: [], error: '', ping: 0 });
  private tr: Transport | null = null;
  private connecting: Promise<void> | null = null;
  private handlers = new Set<Handler>();
  private pingTimer = 0;
  onClosed: ((reason: string) => void) | null = null;
  onJoined: ((id: number, name: string) => void) | null = null;
  onLeft: ((id: number) => void) | null = null;

  get inRoom() {
    return !!this.state.get().code;
  }
  get isHost() {
    const s = this.state.get();
    return !!s.code && s.hostId === s.id;
  }
  get myId() {
    return this.state.get().id;
  }
  /** State packets per second to send (lower over Supabase, which counts every message). */
  get rate() {
    return this.tr?.rate ?? 20;
  }
  get service() {
    return this.tr?.label ?? (supabaseConfigured && import.meta.env.VITE_NET !== 'ws' ? 'SUPABASE' : 'SERVER');
  }

  connect(): Promise<void> {
    if (this.tr && this.state.get().status === 'online') return Promise.resolve();
    if (this.connecting) return this.connecting;
    this.state.set({ status: 'connecting', error: '' });
    const tr = makeTransport();
    tr.onMessage = (m) => this.receive(m);
    tr.onClose = () => {
      if (this.tr !== tr) return;
      window.clearInterval(this.pingTimer);
      const wasInRoom = this.inRoom;
      this.tr = null;
      tr.close();
      this.state.set({ status: 'offline', code: '', players: [], hostId: 0 });
      if (wasInRoom) this.onClosed?.('CONNECTION LOST');
    };
    this.connecting = tr
      .open()
      .then(() => {
        this.tr = tr;
        this.state.set({ status: 'online' });
        window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => this.raw({ t: 'ping', c: performance.now() }), tr.rate < 20 ? 5000 : 2000);
      })
      .catch((e) => {
        tr.close();
        this.state.set({ status: 'error', error: 'CANNOT REACH SERVER' });
        throw e;
      })
      .finally(() => {
        this.connecting = null;
      });
    return this.connecting;
  }

  private receive(m: RelayMsg) {
    switch (m.t) {
      case 'hello':
        this.state.set({ id: m.id as number });
        break;
      case 'roster':
        this.state.set({ code: m.code as string, hostId: m.hostId as number, players: m.players as RosterEntry[], error: '' });
        break;
      case 'list':
        this.state.set({ rooms: m.rooms as RoomListing[] });
        break;
      case 'error':
        this.state.set({ error: m.msg as string });
        break;
      case 'closed':
        this.state.set({ code: '', players: [], hostId: 0, error: (m.reason as string) || '' });
        this.onClosed?.((m.reason as string) || '');
        break;
      case 'joined':
        this.onJoined?.(m.id as number, m.name as string);
        break;
      case 'left':
        this.onLeft?.(m.id as number);
        break;
      case 'pong':
        this.state.set({ ping: Math.round(performance.now() - (m.c as number)) });
        break;
      case 'msg':
        for (const h of this.handlers) h(m.from as number, m.d as NetMsg);
        break;
    }
  }

  private raw(m: RelayMsg) {
    this.tr?.send(m);
  }

  async create(name: string, info: object) {
    await this.connect();
    this.raw({ t: 'create', name, info });
  }
  async join(code: string, name: string) {
    await this.connect();
    this.raw({ t: 'join', code, name });
  }
  async list() {
    await this.connect();
    this.raw({ t: 'list' });
  }
  leave() {
    this.raw({ t: 'leave' });
    this.state.set({ code: '', players: [], hostId: 0 });
  }
  /** Host: give the room a new code; everyone in it moves along. */
  newCode() {
    this.raw({ t: 'recode' });
  }
  roomInfo(info: object, open: boolean) {
    this.raw({ t: 'room', info, open });
  }
  /** Send a game message: to 'all' (including self), 'others', 'host' or a peer id. */
  send(to: 'all' | 'others' | 'host' | number, d: NetMsg) {
    this.raw({ t: 'to', to, d });
  }
  on(h: Handler) {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }
}

export const net = new NetClient();
