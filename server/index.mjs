// Production server: serves the built game (dist/) and the online relay on the same port.
// Usage: npm run build && npm start   (PORT env var, default 8080)
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRelay } from './relay.mjs';

const root = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const PORT = Number(process.env.PORT || 8080);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.hdr': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

if (!existsSync(join(root, 'index.html'))) {
  console.error('dist/ not found - run "npm run build" first.');
  process.exit(1);
}

const relay = createRelay();
const server = http.createServer((req, res) => {
  let path = decodeURIComponent((req.url || '/').split('?')[0]);
  if (path === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end(`ok ${relay.rooms.size} rooms`);
  }
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) {
    res.writeHead(403);
    return res.end();
  }
  let target = file;
  if (!existsSync(target) || !statSync(target).isFile()) target = join(root, 'index.html');
  const type = TYPES[extname(target).toLowerCase()] || 'application/octet-stream';
  const immutable = target.includes(`${join(root, 'assets')}`) && /-[A-Za-z0-9_-]{8}\./.test(target);
  res.writeHead(200, { 'content-type': type, 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
  createReadStream(target).pipe(res);
});
relay.attach(server);
server.listen(PORT, () => console.log(`BLACKOUT server on http://localhost:${PORT}  (online relay at /ws)`));
