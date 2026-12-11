// Turbo Party Race – сървър.
// Сервира страниците и препраща съобщенията между главния екран (host)
// и телефоните (controllers). Цялата игра се симулира на главния екран.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 8;
const MAX_SPECTATORS = 30;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) return a.address;
    }
  }
  return 'localhost';
}

// Адрес, който телефоните сканират. PUBLIC_URL позволява тунел (напр. cloudflared/ngrok).
function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const host = req.headers.host || `localhost:${PORT}`;
  if (host.startsWith('localhost') || host.startsWith('127.')) {
    return `http://${lanAddress()}:${PORT}`;
  }
  return `http://${host}`;
}

function sendFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const PUBLIC = path.join(__dirname, 'public');
const THREE_DIR = path.join(__dirname, 'node_modules', 'three');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);

  if (p === '/' || p === '/host') return sendFile(res, path.join(PUBLIC, 'host.html'));
  if (p === '/play') return sendFile(res, path.join(PUBLIC, 'controller.html'));

  if (p === '/qr.svg') {
    const text = url.searchParams.get('text') || '';
    try {
      const svg = await QRCode.toString(text, { type: 'svg', margin: 1, color: { dark: '#111', light: '#fff' } });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      res.end(svg);
    } catch {
      res.writeHead(400);
      res.end();
    }
    return;
  }

  if (p.startsWith('/vendor/three/')) {
    const file = path.normalize(path.join(THREE_DIR, p.slice('/vendor/three/'.length)));
    if (!file.startsWith(THREE_DIR)) { res.writeHead(403); return res.end(); }
    return sendFile(res, file);
  }

  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  sendFile(res, file);
});

// ---------- Стаи ----------
const rooms = new Map(); // code -> { host, players: Map<id, ws> }

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  ws.role = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    // ----- Главен екран -----
    if (msg.t === 'host' && !ws.role) {
      const code = newCode();
      ws.role = 'host';
      ws.code = code;
      rooms.set(code, { host: ws, players: new Map() });
      send(ws, { t: 'room', code, joinUrl: `${baseUrl(req)}/play?room=${code}` });
      return;
    }
    if (ws.role === 'host') {
      const room = rooms.get(ws.code);
      if (!room) return;
      if (msg.t === 'to') send(room.players.get(msg.id), msg.m);
      else if (msg.t === 'all') room.players.forEach((p) => send(p, msg.m));
      else if (msg.t === 'kick') {
        const p = room.players.get(msg.id);
        if (p) { send(p, { t: 'kicked' }); p.close(); }
      }
      return;
    }

    // ----- Телефон -----
    if (msg.t === 'join' && !ws.role) {
      const code = String(msg.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) return send(ws, { t: 'error', text: 'Няма такава стая. Провери кода.' });
      let id = typeof msg.id === 'string' && /^[a-z0-9]{6,16}$/.test(msg.id) ? msg.id : null;
      const rejoin = id && room.players.has(id);
      const spectator = !!msg.spectator;
      const count = [...room.players.values()].filter((p) => !!p.spectator === spectator).length;
      if (!rejoin && spectator && count >= MAX_SPECTATORS) {
        return send(ws, { t: 'error', text: 'Публиката е пълна.' });
      }
      if (!rejoin && !spectator && count >= MAX_PLAYERS) {
        return send(ws, { t: 'error', text: 'Пилотите са 8 (максимумът). Влез като 🍿 публика!' });
      }
      if (!id) id = Math.random().toString(36).slice(2, 10);
      if (rejoin) {
        const old = room.players.get(id);
        old.replaced = true;
        old.close();
      }
      ws.role = 'player';
      ws.spectator = spectator;
      ws.code = code;
      ws.id = id;
      room.players.set(id, ws);
      send(ws, { t: 'joined', id, code });
      const avatar = typeof msg.avatar === 'string' && msg.avatar.length <= 8 ? msg.avatar : '';
      send(room.host, { t: 'join', id, name: String(msg.name || 'Играч').slice(0, 14), spectator, avatar });
      return;
    }
    if (ws.role === 'player') {
      const room = rooms.get(ws.code);
      if (room) send(room.host, { t: 'msg', id: ws.id, m: msg });
    }
  });

  ws.on('close', () => {
    const room = rooms.get(ws.code);
    if (!room) return;
    if (ws.role === 'host') {
      room.players.forEach((p) => send(p, { t: 'hostgone' }));
      rooms.delete(ws.code);
    } else if (ws.role === 'player' && !ws.replaced) {
      if (room.players.get(ws.id) === ws) room.players.delete(ws.id);
      send(room.host, { t: 'leave', id: ws.id });
    }
  });
});

server.listen(PORT, () => {
  console.log('\n  🏁 Turbo Party Race работи!\n');
  console.log(`  Главен екран:  http://localhost:${PORT}`);
  console.log(`  В мрежата:     http://${lanAddress()}:${PORT}`);
  console.log('\n  Отвори главния екран на компютъра/телевизора, а телефоните сканират QR кода.');
  console.log('  Телефоните трябва да са в същата Wi-Fi мрежа.\n');
});
