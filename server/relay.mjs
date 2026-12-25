// BLACKOUT online relay: rooms with 5-letter codes. The first player in a room is the host and runs the
// simulation; the server only relays messages between room members and tracks the lobby roster.
import { WebSocketServer } from 'ws';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 8;
const MAX_MSG = 64 * 1024;

/** @typedef {{ id: number, name: string, ws: import('ws').WebSocket, room: Room | null, alive: boolean }} Peer */
/** @typedef {{ code: string, hostId: number, peers: Map<number, Peer>, open: boolean, info: any, created: number }} Room */

export function createRelay() {
  /** @type {Map<string, Room>} */
  const rooms = new Map();
  let nextId = 1;
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG });

  const send = (peer, msg) => {
    if (peer.ws.readyState === 1) peer.ws.send(JSON.stringify(msg));
  };
  const roster = (room) => [...room.peers.values()].map((p) => ({ id: p.id, name: p.name }));
  const broadcastRoster = (room) => {
    for (const p of room.peers.values()) send(p, { t: 'roster', players: roster(room), hostId: room.hostId, code: room.code });
  };
  const newCode = () => {
    for (;;) {
      let c = '';
      for (let i = 0; i < 5; i++) c += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
      if (!rooms.has(c)) return c;
    }
  };
  const cleanName = (n) => String(n || 'OPERATOR').replace(/[^\p{L}\p{N} _\[\]-]/gu, '').trim().slice(0, 24).toUpperCase() || 'OPERATOR';

  const leave = (peer) => {
    const room = peer.room;
    if (!room) return;
    peer.room = null;
    room.peers.delete(peer.id);
    if (room.hostId === peer.id) {
      // host left: the match cannot continue without the simulation
      for (const p of room.peers.values()) {
        send(p, { t: 'closed', reason: 'HOST LEFT THE ROOM' });
        p.room = null;
      }
      rooms.delete(room.code);
      return;
    }
    const host = room.peers.get(room.hostId);
    if (host) send(host, { t: 'left', id: peer.id });
    broadcastRoster(room);
  };

  wss.on('connection', (ws) => {
    /** @type {Peer} */
    const peer = { id: nextId++, name: 'OPERATOR', ws, room: null, alive: true };
    send(peer, { t: 'hello', id: peer.id });
    ws.on('pong', () => (peer.alive = true));
    ws.on('message', (raw) => {
      let m;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!m || typeof m.t !== 'string') return;
      switch (m.t) {
        case 'create': {
          leave(peer);
          peer.name = cleanName(m.name);
          const room = { code: newCode(), hostId: peer.id, peers: new Map([[peer.id, peer]]), open: true, info: m.info ?? null, created: Date.now() };
          rooms.set(room.code, room);
          peer.room = room;
          broadcastRoster(room);
          break;
        }
        case 'join': {
          const room = rooms.get(String(m.code || '').toUpperCase().trim());
          if (!room) return send(peer, { t: 'error', msg: 'ROOM NOT FOUND' });
          if (room.peers.size >= MAX_PLAYERS) return send(peer, { t: 'error', msg: 'ROOM IS FULL' });
          if (!room.open) return send(peer, { t: 'error', msg: 'MATCH ALREADY IN PROGRESS' });
          leave(peer);
          peer.name = cleanName(m.name);
          room.peers.set(peer.id, peer);
          peer.room = room;
          broadcastRoster(room);
          const host = room.peers.get(room.hostId);
          if (host) send(host, { t: 'joined', id: peer.id, name: peer.name });
          break;
        }
        case 'leave':
          leave(peer);
          send(peer, { t: 'closed', reason: '' });
          break;
        case 'list': {
          const list = [...rooms.values()].filter((r) => r.open && r.peers.size < MAX_PLAYERS).slice(0, 20).map((r) => ({ code: r.code, players: r.peers.size, host: r.peers.get(r.hostId)?.name ?? '', info: r.info }));
          send(peer, { t: 'list', rooms: list });
          break;
        }
        case 'room': {
          // host updates lobby info / open state
          const room = peer.room;
          if (!room || room.hostId !== peer.id) return;
          if ('open' in m) room.open = !!m.open;
          if ('info' in m) room.info = m.info;
          break;
        }
        case 'recode': {
          // host: same room under a new code
          const room = peer.room;
          if (!room || room.hostId !== peer.id) return;
          rooms.delete(room.code);
          room.code = newCode();
          rooms.set(room.code, room);
          broadcastRoster(room);
          break;
        }
        case 'to': {
          // relay: to = 'all' | 'host' | 'others' | peer id
          const room = peer.room;
          if (!room) return;
          const out = JSON.stringify({ t: 'msg', from: peer.id, d: m.d });
          const deliver = (p) => p.ws.readyState === 1 && p.ws.send(out);
          if (m.to === 'all' || m.to === 'others') {
            for (const p of room.peers.values()) if (p !== peer || m.to === 'all') deliver(p);
          } else if (m.to === 'host') {
            const h = room.peers.get(room.hostId);
            if (h && h !== peer) deliver(h);
          } else {
            const p = room.peers.get(Number(m.to));
            if (p) deliver(p);
          }
          break;
        }
        case 'ping':
          send(peer, { t: 'pong', c: m.c });
          break;
      }
    });
    ws.on('close', () => leave(peer));
    ws.on('error', () => leave(peer));
  });

  // drop dead connections
  const iv = setInterval(() => {
    for (const ws of wss.clients) {
      const p = /** @type {any} */ (ws);
      if (p._bkDead) {
        ws.terminate();
        continue;
      }
      p._bkDead = true;
      ws.ping();
    }
  }, 15000);
  wss.on('connection', (ws) => ws.on('pong', () => (/** @type {any} */ (ws)._bkDead = false)));
  wss.on('close', () => clearInterval(iv));

  return {
    wss,
    rooms,
    /** Attach to an http(s) server: upgrades on `/ws` go to the relay, everything else is left alone. */
    attach(server) {
      server.on('upgrade', (req, socket, head) => {
        const url = req.url || '';
        if (!url.startsWith('/ws')) return;
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
      });
    },
  };
}
