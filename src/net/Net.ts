import { Store } from '../core/Store';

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

/** WebSocket connection to the BLACKOUT relay (same origin, path /ws). */
class NetClient {
  readonly state = new Store<NetState>({ status: 'offline', id: 0, code: '', hostId: 0, players: [], rooms: [], error: '', ping: 0 });
  private ws: WebSocket | null = null;
  private handlers = new Set<Handler>();
  private pending: (() => void)[] = [];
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

  url() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${location.host}/ws`;
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) return new Promise((r) => this.pending.push(r));
    this.state.set({ status: 'connecting', error: '' });
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url());
      } catch (e) {
        this.state.set({ status: 'error', error: 'CANNOT REACH SERVER' });
        reject(e);
        return;
      }
      this.ws = ws;
      const timeout = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          this.state.set({ status: 'error', error: 'SERVER DID NOT RESPOND' });
          reject(new Error('timeout'));
        }
      }, 6000);
      ws.onopen = () => {
        window.clearTimeout(timeout);
        this.state.set({ status: 'online' });
        this.pingTimer = window.setInterval(() => this.raw({ t: 'ping', c: performance.now() }), 2000);
        resolve();
        for (const p of this.pending.splice(0)) p();
      };
      ws.onerror = () => {
        window.clearTimeout(timeout);
        this.state.set({ status: 'error', error: 'CANNOT REACH SERVER' });
        reject(new Error('ws error'));
      };
      ws.onclose = () => {
        window.clearInterval(this.pingTimer);
        const wasInRoom = this.inRoom;
        this.ws = null;
        this.state.set({ status: this.state.get().status === 'error' ? 'error' : 'offline', code: '', players: [], hostId: 0 });
        if (wasInRoom) this.onClosed?.('CONNECTION LOST');
      };
      ws.onmessage = (ev) => this.receive(ev.data as string);
    });
  }

  private receive(raw: string) {
    let m: { t: string; [k: string]: unknown };
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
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

  private raw(m: object) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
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
