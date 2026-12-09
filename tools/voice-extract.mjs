// Събира всички изречения от текстовете на играта за запис с мъжкия глас.
// node tools/voice-extract.mjs > voice-lines.json
import fs from 'fs';
import path from 'path';
import { norm, splitParts, hashKey } from '../js/voicekey.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const files = [];
const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js') && !p.includes('vendor')) files.push(p); } };
walk(path.join(ROOT, 'js'));
const CYR = /[а-яА-ЯёЁѝ]/;
const lines = new Map(); // hash -> { key, text, pack }
for (const f of files.sort()) {
  const src = fs.readFileSync(f, 'utf8');
  const pack = path.relative(path.join(ROOT, 'js'), f).replace(/\.js$/, '').replace(/[\/]/g, '_');
  // низове в '...', "..." и `...` (без изразите ${...})
  const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  let m;
  while ((m = re.exec(src))) {
    let s = m[1] ?? m[2] ?? m[3] ?? '';
    if (!CYR.test(s)) continue;
    const pieces = m[3] != null ? s.split(/\$\{[^}]*\}/) : [s];
    for (let p of pieces) {
      p = p.replace(/\\n/g, ' ').replace(/\\(.)/g, '$1').replace(/<[^>]+>/g, ' ');
      for (const part of splitParts(p.replace(/[„“"«»]/g, ' '))) {
        const key = norm(part); if (!key || !CYR.test(key)) continue;
        const h = hashKey(key); if (!lines.has(h)) lines.set(h, { h, key, text: part.trim(), pack });
      }
    }
  }
}
// изречения, които играта сглобява в кода: препратки към стиховете и номера на главите
const { VERSES, BOOKS } = await import('../js/data/verses.js');
const gen = [];
for (const k of Object.keys(VERSES)) { const [b, c, v] = k.split('.'); gen.push(`${BOOKS[b] || b} ${c}:${v}.`); }
for (let n = 1; n <= 26; n++) gen.push(`Глава ${n}.`, `Глава ${n} е завършена.`);
for (const t of gen) for (const part of splitParts(t)) {
  const key = norm(part); const h = hashKey(key); if (!lines.has(h)) lines.set(h, { h, key, text: part.trim(), pack: 'gen' });
}
process.stdout.write(JSON.stringify([...lines.values()]));
