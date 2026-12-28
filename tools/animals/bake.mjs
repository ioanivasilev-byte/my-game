// Downloaded models (CC BY, see README) -> public/assets/animals. usage: node bake.mjs <dir with <id>.glb> <dir with textures> <python with PIL> [animal…]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [, , src, tex, py, ...only] = process.argv, HERE = new URL('.', import.meta.url).pathname, ROOT = HERE + '../../', OUT = ROOT + 'public/assets/animals/';
fs.mkdirSync(OUT, { recursive: true });
const TEX = { goat: ['6efcfd71_0.jpg', null], cow: ['99d333e3_0.png', '99d333e3_2.png'], chicken: ['98830a78_0.png', null], pigeon: ['e3ee0255_0.png', 'e3ee0255_2.png'], pigeonfly: ['b541d3a3_0.jpg', null], crow: ['d5a9b0df_0.png', 'd5a9b0df_2.png'], gull: ['dc42ffc8_0.png', null] };
const srv = http.createServer((q, s) => {
  const u = q.url;
  const f = u === '/' ? HERE + 'bake.html' : u.startsWith('/t/') ? ROOT + 'node_modules/three' + u.slice(2) : u.startsWith('/m/') ? src + u.slice(2) : '';
  if (!f || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
  s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
  fs.createReadStream(f).pipe(s);
});
await new Promise((r) => srv.listen(0, r));
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:' + srv.address().port);
await p.waitForFunction('window.ok', null, { timeout: 20000 });
for (const n of only.length ? only : Object.keys(TEX)) {
  const j = await p.evaluate((n) => window.bake(n), n), o = JSON.parse(j);
  fs.writeFileSync(OUT + n + '.json', j);
  console.log(n, 'tris', o.tris, 'bones', o.bones, 'frames', o.frames, (j.length / 1024) | 0, 'KB', JSON.stringify(o.clips));
  if (tex !== '-') TEX[n].forEach((t, i) => t && execFileSync(py, ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]);i=i.convert("RGBA" if i.mode=="RGBA" and sys.argv[4]=="0" else "RGB");i.thumbnail((int(sys.argv[3]),)*2,Image.LANCZOS);i.save(sys.argv[2],quality=84,exact=True,method=5)', `${tex}/${t}`, `${OUT}${n}${i ? '_nor' : ''}.webp`, i ? '512' : '1024', String(i)]));
}
await b.close();
srv.close();
