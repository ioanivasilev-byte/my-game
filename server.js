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
import { cleanName } from './lib/filter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 8;
const MAX_SPECTATORS = 30;
const MAX_SCREENS = 8;
const MAX_MSG = 600 * 1024;      // гласовият клаксон е най-голямото съобщение (~400 KB)
const RATE_LIMIT = 90;           // съобщения в секунда от един телефон/екран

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
  // зад Render/Railway/Fly.io връзката е https, но стига до нас като http
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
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
  if (p === '/screen') return sendFile(res, path.join(PUBLIC, 'screen.html'));
  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }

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
// room: { host, players: Map<id, ws>, screens: Map<sid, ws>, quick, open }
// quick = стая от „Бърза игра“; open = в лобито е и приема случайни играчи.
const rooms = new Map();

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
}

const drivers = (room) => [...room.players.values()].filter((p) => !p.spectator).length;

// Бърза игра: отворена стая с място за още пилоти (и още място за екрани).
function findQuickRoom() {
  let best = null;
  for (const [code, room] of rooms) {
    if (!room.quick || !room.open || room.host.readyState !== 1) continue;
    if (room.screens.size >= MAX_SCREENS || drivers(room) + room.screens.size >= MAX_PLAYERS) continue;
    if (!best || room.screens.size > best.room.screens.size) best = { code, room };
  }
  return best;
}

// ограничение на честотата: брояч за всяка секунда
function tooFast(ws) {
  const now = Date.now();
  if (now - (ws.rateAt || 0) > 1000) { ws.rateAt = now; ws.rateN = 0; }
  return ++ws.rateN > RATE_LIMIT;
}

const wss = new WebSocketServer({ server, maxPayload: MAX_MSG });

wss.on('connection', (ws, req) => {
  ws.role = null;

  ws.on('message', (raw) => {
    if (ws.role !== 'host' && tooFast(ws)) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    // ----- Главен екран (домакин – тук се смята играта) -----
    if (msg.t === 'host' && !ws.role) {
      if (msg.quick) {
        const found = findQuickRoom();
        // вече има отворена стая – този компютър става екран за нея
        if (found) return send(ws, { t: 'goScreen', code: found.code });
      }
      const code = newCode();
      ws.role = 'host';
      ws.code = code;
      rooms.set(code, { host: ws, players: new Map(), screens: new Map(), quick: !!msg.quick, open: !!msg.quick });
      send(ws, { t: 'room', code, joinUrl: `${baseUrl(req)}/play?room=${code}`, screenUrl: `${baseUrl(req)}/screen?room=${code}`, quick: !!msg.quick });
      return;
    }
    if (ws.role === 'host') {
      const room = rooms.get(ws.code);
      if (!room) return;
      if (msg.t === 'to') send(room.players.get(msg.id), msg.m);
      else if (msg.t === 'all') {
        const text = JSON.stringify(msg.m);
        room.players.forEach((p) => send(p, text));
        room.screens.forEach((sc) => send(sc, text));
      } else if (msg.t === 'scr') {
        // само към екраните (за всички или за един)
        const text = JSON.stringify(msg.m);
        if (msg.sid) send(room.screens.get(msg.sid), text);
        else room.screens.forEach((sc) => send(sc, text));
      } else if (msg.t === 'open') room.open = !!msg.open && room.quick;
      else if (msg.t === 'kick') {
        const p = room.players.get(msg.id);
        if (p) { send(p, { t: 'kicked' }); p.close(); }
      }
      return;
    }

    // ----- Екран на друг компютър (гледа предаването и показва QR за своя телефон) -----
    if (msg.t === 'screen' && !ws.role) {
      const code = String(msg.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) return send(ws, { t: 'error', text: 'Няма такава стая. Провери кода.' });
      if (room.screens.size >= MAX_SCREENS) return send(ws, { t: 'error', text: 'Стаята е пълна.' });
      ws.role = 'screen';
      ws.code = code;
      ws.sid = 's' + Math.random().toString(36).slice(2, 9);
      room.screens.set(ws.sid, ws);
      send(ws, { t: 'screenOk', code, sid: ws.sid, quick: room.quick, joinUrl: `${baseUrl(req)}/play?room=${code}&scr=${ws.sid}` });
      send(room.host, { t: 'screenJoin', sid: ws.sid });
      return;
    }
    if (ws.role === 'screen') return;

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
      const name = cleanName(msg.name) || 'Играч';
      // телефонът е сканирал QR от друг екран – казваме на екрана коя кола е „неговата“
      const scr = typeof msg.scr === 'string' ? room.screens.get(msg.scr) : null;
      if (scr) send(scr, { t: 'mine', id });
      send(room.host, { t: 'join', id, name, spectator, avatar, scr: scr ? msg.scr : null });
      return;
    }
    if (ws.role === 'player') {
      const room = rooms.get(ws.code);
      if (!room) return;
      // имената (преименуване, писти) минават през филтъра
      if (typeof msg.name === 'string') msg.name = cleanName(msg.name, msg.t === 'customTrack' ? 20 : 14) || 'Играч';
      send(room.host, { t: 'msg', id: ws.id, m: msg });
    }
  });

  ws.on('close', () => {
    const room = rooms.get(ws.code);
    if (!room) return;
    if (ws.role === 'host') {
      room.players.forEach((p) => send(p, { t: 'hostgone' }));
      room.screens.forEach((sc) => send(sc, { t: 'hostgone' }));
      rooms.delete(ws.code);
    } else if (ws.role === 'screen') {
      room.screens.delete(ws.sid);
      send(room.host, { t: 'screenLeave', sid: ws.sid });
    } else if (ws.role === 'player' && !ws.replaced) {
      if (room.players.get(ws.id) === ws) room.players.delete(ws.id);
      send(room.host, { t: 'leave', id: ws.id });
    }
  });
});

// мъртви връзки (затворен лаптоп и т.н.) – пинг на всеки 30 секунди
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.alive === false) return ws.terminate();
    ws.alive = false;
    ws.ping();
  });
}, 30000);
wss.on('connection', (ws) => { ws.alive = true; ws.on('pong', () => { ws.alive = true; }); });

server.listen(PORT, () => {
  console.log('\n  🏁 Turbo Party Race работи!\n');
  console.log(`  Главен екран:  http://localhost:${PORT}`);
  console.log(`  В мрежата:     http://${lanAddress()}:${PORT}`);
  console.log('\n  Отвори главния екран на компютъра/телевизора, а телефоните сканират QR кода.');
  console.log('  Телефоните трябва да са в същата Wi-Fi мрежа.\n');
});
