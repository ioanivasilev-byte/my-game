// Turns a `vite build` output into a "packed" build for hosts that only serve common web file types:
// every glTF model (.gltf + .bin) becomes one .pack.json and the HDR sky becomes .hdr.pack.json.
// Usage: VITE_PACKED=1 vite build --base=./ --outDir <dir> && node scripts/pack.mjs <dir>
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/pack.mjs <build dir>');
const assets = path.join(out, 'assets');

const modelsDir = path.join(assets, 'models');
for (const id of fs.readdirSync(modelsDir)) {
  const dir = path.join(modelsDir, id);
  const gltfPath = path.join(dir, id + '.gltf');
  const gltf = JSON.parse(fs.readFileSync(gltfPath, 'utf8'));
  const binPath = path.join(dir, gltf.buffers[0].uri);
  const bin = fs.readFileSync(binPath).toString('base64');
  fs.writeFileSync(path.join(dir, id + '.pack.json'), JSON.stringify({ gltf, bin }));
  fs.rmSync(gltfPath);
  fs.rmSync(binPath);
}

const hdriDir = path.join(assets, 'hdri');
for (const f of fs.readdirSync(hdriDir).filter((f) => f.endsWith('.hdr'))) {
  const p = path.join(hdriDir, f);
  fs.writeFileSync(p + '.pack.json', JSON.stringify({ hdr: fs.readFileSync(p).toString('base64') }));
  fs.rmSync(p);
}
const soldier = path.join(assets, 'soldier', 'soldier.bin');
fs.writeFileSync(soldier.replace('.bin', '.pack.json'), JSON.stringify({ bin: fs.readFileSync(soldier).toString('base64') }));
fs.rmSync(soldier);
console.log('packed', out);
