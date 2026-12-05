// Изтегля текстовете на стиховете от YouVersion Platform API за всички
// български преводи, разрешени за вашия ключ, и записва js/data/yv-verses.js.
//
// Употреба:
//   YV_APP_KEY=ваш_ключ node scripts/fetch-verses.mjs
//   YV_APP_KEY=... YV_VERSIONS=123,456 node scripts/fetch-verses.mjs   (само избрани преводи)
//
// Ключ се взема безплатно от https://platform.youversion.com (регистрация на приложение).
// ВНИМАНИЕ: скриптът още не е пускан с истински ключ. Ако API-то връща полета
// с други имена, той отпечатва суровия отговор, за да се коригира.
import { writeFileSync } from 'node:fs';
import { VERSES } from '../js/data/verses.js';

const KEY = process.env.YV_APP_KEY;
if (!KEY) { console.error('Липсва YV_APP_KEY.'); process.exit(1); }
const API = 'https://api.youversion.com/v1';
const H = { 'X-YVP-App-Key': KEY, Accept: 'application/json' };

async function get(path) {
  const r = await fetch(API + path, { headers: H });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText} за ${path}: ${await r.text()}`);
  return r.json();
}

const list = await get('/bibles?language_ranges[]=bg');
const items = list.data || list.bibles || list;
if (!Array.isArray(items)) { console.error('Неочакван отговор:', JSON.stringify(list).slice(0, 800)); process.exit(1); }
const only = (process.env.YV_VERSIONS || '').split(',').filter(Boolean).map(Number);
const versions = items
  .filter(v => !only.length || only.includes(v.id))
  .map(v => ({ id: v.id, abbr: v.abbreviation || v.local_abbreviation || v.abbr, title: v.localized_title || v.title || v.name, copyright: v.copyright || v.copyright_short || '' }));
console.log('Преводи:', versions.map(v => `${v.id} ${v.abbr} – ${v.title}`).join('\n  '));

const texts = {};
for (const key of Object.keys(VERSES)) {
  texts[key] = {};
  for (const v of versions) {
    try {
      const p = await get(`/bibles/${v.id}/passages/${key}?format=text`);
      const t = (p.content || p.data?.content || p.text || '').replace(/\s+/g, ' ').trim();
      if (!t) console.warn('Празен текст:', key, v.id, JSON.stringify(p).slice(0, 300));
      else texts[key][v.id] = t;
    } catch (e) { console.warn(e.message); }
  }
}

const out = `// АВТОМАТИЧНО ГЕНЕРИРАН ФАЙЛ: scripts/fetch-verses.mjs (${new Date().toISOString().slice(0, 10)})\n` +
  `// Текстовете са собственост на съответните издатели; вижте полето copyright.\n` +
  `export const YV = ${JSON.stringify({ versions, texts }, null, 1)};\n`;
writeFileSync(new URL('../js/data/yv-verses.js', import.meta.url), out);
console.log('Записано: js/data/yv-verses.js');
