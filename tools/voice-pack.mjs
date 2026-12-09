// Събира записаните изречения в пакети voice/*.mp3 и пише voice/manifest.json.
// node tools/voice-pack.mjs lines.json clips-dir
import fs from 'fs';
import path from 'path';
const [linesFile, dir] = process.argv.slice(2);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'voice');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
const lines = JSON.parse(fs.readFileSync(linesFile, 'utf8'));
const groups = {};
for (const l of lines) { const f = path.join(dir, l.h + '.mp3'); if (fs.existsSync(f)) (groups[l.pack] = groups[l.pack] || []).push(l); }
const man = { packs: [], m: {} };
let total = 0, n = 0;
for (const [g, ls] of Object.entries(groups)) {
  for (let i = 0; i < ls.length; i += 40) {
    const name = `${g}_${i / 40}`, pi = man.packs.length; man.packs.push(name);
    const bufs = []; let off = 0;
    for (const l of ls.slice(i, i + 40)) { const b = fs.readFileSync(path.join(dir, l.h + '.mp3')); man.m[l.h] = [pi, off, b.length]; bufs.push(b); off += b.length; n++; }
    fs.writeFileSync(path.join(OUT, name + '.mp3'), Buffer.concat(bufs)); total += off;
  }
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man));
console.log(`${n} изречения, ${man.packs.length} пакета, ${(total / 1048576).toFixed(1)} MB`);
