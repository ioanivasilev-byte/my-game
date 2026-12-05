// Преводи на Библията, между които играчът избира.
// 'syn' е вграден в играта. Преводите от YouVersion идват от yv-verses.js
// (генерира се от scripts/fetch-verses.mjs с ключ за YouVersion Platform API).
import { VERSES } from './verses.js';
import { YV } from './yv-verses.js';

export const TRANSLATIONS = [
  { id: 'syn', title: 'Синодален превод', note: 'Вграден в играта.' },
  ...YV.versions.map(v => ({ id: 'yv' + v.id, title: `${v.title} (${v.abbr})`, note: v.copyright || 'От YouVersion.', yvId: v.id, abbr: v.abbr }))
];

export function verseText(key, trId) {
  const v = VERSES[key];
  if (!v) return '';
  const yv = YV.texts[key];
  if (trId && trId.startsWith('yv') && yv) {
    const t = yv[trId.slice(2)];
    if (t) return t;
  }
  return v.text.syn;
}

// Връзка към стиха в Bible app (bible.com). Само за преводи от YouVersion,
// защото там знаем номера на превода.
export function verseLink(key, trId) {
  const tr = TRANSLATIONS.find(t => t.id === trId);
  if (!tr || !tr.yvId) return null;
  return `https://www.bible.com/bible/${tr.yvId}/${key}.${tr.abbr}`;
}
