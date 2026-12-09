// Карта на Светата земя: местата от главите и пътят, който вече си извървял.
// Значки за постижения.

// приблизителни географски координати (ширина, дължина)
const PLACES = {
  nazareth: { name: 'Назарет', at: [32.70, 35.30], dx: -1, dy: 4 },
  cana: { name: 'Кана', at: [32.75, 35.34], dx: -1, dy: -4 },
  capernaum: { name: 'Капернаум', at: [32.88, 35.575], dx: -1, dy: 12 },
  mount: { name: 'Хълмът на блаженствата', at: [32.89, 35.55], dx: -1, dy: -8 },
  sea: { name: "Галилейско море", at: [32.80, 35.60], dx: 1, dy: 4 },
  bethsaida: { name: 'Витсаида', at: [32.91, 35.63], dx: 1, dy: -6 },
  tabor: { name: 'Тавор', at: [32.687, 35.39], dx: 1, dy: 14 },
  sychar: { name: 'Сихар (Самария)', at: [32.21, 35.28] },
  jericho: { name: 'Йерихон', at: [31.87, 35.44], dx: -1, dy: -6 },
  jordan: { name: 'Йордан', at: [31.84, 35.55], dx: 1, dy: 4 },
  bethany: { name: 'Витания', at: [31.77, 35.27], dx: 1, dy: 4 },
  jerusalem: { name: 'Йерусалим', at: [31.78, 35.22], dx: -1, dy: -8 },
  wilderness: { name: 'Юдейската пустиня', at: [31.66, 35.36], dx: 1, dy: 16 },
  bethlehem: { name: 'Витлеем', at: [31.70, 35.20], dx: -1, dy: 8 }
};
// в коя местност е всяка глава
export const CH_PLACE = { 0: 'bethlehem', 1: 'nazareth', 2: 'jerusalem', 3: 'nazareth', 4: 'jordan', 5: 'wilderness', 6: 'capernaum', 7: 'cana', 8: 'jerusalem', 9: 'sychar', 10: 'nazareth', 11: 'capernaum', 12: 'mount', 13: 'sea', 14: 'bethsaida', 15: 'sea', 16: 'capernaum', 17: 'tabor', 18: 'jericho', 19: 'bethany', 20: 'jerusalem', 21: 'jerusalem', 22: 'jerusalem', 23: 'jerusalem', 24: 'jerusalem', 25: 'jerusalem', 26: 'jerusalem' };

const W = 420, H = 600, LAT = [31.45, 33.0], LON = [34.7, 35.98];
const P = ([la, lo]) => [((lo - LON[0]) / (LON[1] - LON[0])) * W, ((LAT[1] - la) / (LAT[1] - LAT[0])) * H];
const pts = a => a.map(p => P(p).map(v => v.toFixed(1)).join(',')).join(' ');

const ranges = ns => { const o = []; for (let i = 0; i < ns.length; i++) { let j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++; o.push(j - i >= 2 ? `${ns[i]}–${ns[j]}` : ns.slice(i, j + 1).join(', ')); i = j; } return o.join(', '); };
export function mapSVG(done, chapters, here) {
  const coast = [[33.05, 35.10], [32.92, 35.07], [32.82, 34.96], [32.6, 34.9], [32.3, 34.84], [32.05, 34.75], [31.8, 34.64], [31.6, 34.52], [31.35, 34.3]];
  const sea = [...coast, [31.35, 34.0], [33.05, 34.0]];
  const jordan = [[32.71, 35.57], [32.6, 35.56], [32.45, 35.58], [32.3, 35.55], [32.15, 35.53], [32.0, 35.52], [31.88, 35.54], [31.78, 35.55]];
  const gal = P([32.82, 35.59]), dead = P([31.52, 35.48]);
  const rx = deg => deg / (LON[1] - LON[0]) * W, ry = deg => deg / (LAT[1] - LAT[0]) * H;
  // пътят: местата на завършените глави по ред
  const route = chapters.filter(c => done[c.n]?.done && CH_PLACE[c.n]).map(c => PLACES[CH_PLACE[c.n]].at);
  const byPlace = {};
  for (const c of chapters) { const k = CH_PLACE[c.n]; if (k) (byPlace[k] = byPlace[k] || []).push(c); }
  const marks = Object.entries(PLACES).map(([k, p]) => {
    const [x, y] = P(p.at), list = byPlace[k] || [], seen = list.some(c => done[c.n]?.done);
    if (!list.length && k !== 'sea' && k !== here) return '';
    const me = k === here ? `<circle class="here-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13"/><text class="here-t" x="${x.toFixed(1)}" y="${(y - 18).toFixed(1)}" text-anchor="middle">Ти си тук</text>` : '';
    return `${me}<g class="mp ${seen ? 'seen' : ''} ${k === here ? 'here' : ''}" data-place="${k}" tabindex="0" role="button" aria-label="${p.name}">
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${list.length ? 7 : 0}"/>
      <text x="${(x + ((p.dx ?? 9) < 0 ? -10 : 10)).toFixed(1)}" y="${(y + (p.dy ?? 4)).toFixed(1)}" text-anchor="${(p.dx ?? 9) < 0 ? 'end' : 'start'}">${p.name}${list.length ? ` · ${ranges(list.map(c => c.n))}` : ''}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="holy-map" xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="#c9b07a" stroke-width="0.6"/></pattern></defs>
    <rect width="${W}" height="${H}" fill="#e9dcb8"/>
    <polygon points="${pts(sea)}" fill="#8fb4c4"/>
    <polyline points="${pts(coast)}" fill="none" stroke="#5e8797" stroke-width="2"/>
    <text x="40" y="420" class="sea-name" transform="rotate(-74 40 420)">Средиземно море</text>
    <ellipse cx="${gal[0]}" cy="${gal[1]}" rx="${rx(0.07)}" ry="${ry(0.11)}" fill="#8fb4c4" stroke="#5e8797"/>
    <ellipse cx="${dead[0]}" cy="${dead[1]}" rx="${rx(0.08)}" ry="${ry(0.3)}" fill="#9fb8be" stroke="#5e8797"/>
    <text x="${dead[0] + 16}" y="${dead[1] + 40}" class="sea-name">Мъртво море</text>
    <polyline points="${pts(jordan)}" fill="none" stroke="#5e8797" stroke-width="2.4"/>
    <rect x="${P([31.75, 35.3])[0]}" y="${P([31.75, 35.3])[1]}" width="${rx(0.17)}" height="${ry(0.2)}" fill="url(#hatch)" opacity="0.8"/>
    <text x="70" y="70" class="reg">ГАЛИЛЕЯ</text><text x="70" y="330" class="reg">САМАРИЯ</text><text x="120" y="560" class="reg">ЮДЕЯ</text>
    ${route.length > 1 ? `<polyline points="${pts(route)}" class="route"/>` : ''}
    ${marks}
  </svg>`;
}

export function placeChapters(k, chapters) { return chapters.filter(c => CH_PLACE[c.n] === k); }
export const placeName = k => PLACES[k]?.name || '';

// ───────── Значки ─────────
export const BADGES = [
  { id: 'first', icon: '👣', t: 'Първите стъпки', d: 'Завърши първа глава.', ok: s => count(s) >= 1 },
  { id: 'galilee', icon: '🐟', t: 'Рибар на хора', d: 'Завърши „Елате след Мене“.', ok: s => s.days[6]?.done },
  { id: 'storm', icon: '🌊', t: 'Без страх', d: 'Мини бурята и ходенето по водата.', ok: s => s.days[13]?.done && s.days[15]?.done },
  { id: 'half', icon: '🛤️', t: 'Половината път', d: 'Завърши 13 глави.', ok: s => count(s) >= 13 },
  { id: 'scholar', icon: '📜', t: 'Пазител на Словото', d: 'Събери 30 стиха в свитъка.', ok: s => Object.keys(s.verses || {}).length >= 30 },
  { id: 'facts', icon: '💡', t: 'Любопитен', d: 'Събери 20 картички „Знаеш ли?“.', ok: s => Object.keys(s.facts || {}).length >= 20 },
  { id: 'deeds', icon: '🤲', t: 'Добрият самарянин', d: 'Направи 10 добри дела.', ok: s => (s.deeds || 0) >= 10 },
  { id: 'quiz', icon: '⭐', t: 'Внимателен ученик', d: 'Отговори на всички въпроси в 5 глави.', ok: s => Object.values(s.days).filter(d => d.total && d.score >= d.total).length >= 5 },
  { id: 'passion', icon: '✝️', t: 'Велика седмица', d: 'Мини главите от Осанна до Голгота.', ok: s => [20, 21, 22, 23, 24, 25].every(n => s.days[n]?.done) },
  { id: 'easter', icon: '🌅', t: 'Той възкръсна!', d: 'Завърши последната глава.', ok: s => s.days[26]?.done },
  { id: 'all', icon: '👑', t: 'Целият Път', d: 'Завърши всички глави.', ok: s => count(s) >= 27 }
];
const count = s => Object.values(s.days).filter(d => d.done).length;
export function badgesHTML(save) {
  return BADGES.map(b => { const on = !!b.ok(save); return `<div class="badge ${on ? 'on' : ''}"><span class="b-ic">${on ? b.icon : '🔒'}</span><b>${b.t}</b><small>${b.d}</small></div>`; }).join('');
}
export function newBadges(before, save) { return BADGES.filter(b => !b.ok(before) && b.ok(save)); }
