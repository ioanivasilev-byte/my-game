// Готови шаблони на сцени и генератор на фермени конструкции.
// Всички функции връщат масив от обекти (без uid), центрирани около (0, 0, 0); +Z е към публиката.

import { DEFAULT_CATALOG, trussName } from './catalog.js';

const STD_LENGTHS = [3, 2.5, 2, 1.5, 1, 0.5];
const r3 = (v) => Math.round(v * 1000) / 1000;

const byId = (id) => DEFAULT_CATALOG.find((c) => c.id === id);
function fromCat(id, p, r = [0, 0, 0], extra = {}) {
  const e = byId(id);
  return { name: e.name, kind: e.kind, cat: e.cat, params: { ...structuredClone(e.params), ...extra }, p: p.map(r3), r };
}
function item(kind, cat, name, params, p, r = [0, 0, 0]) {
  return { name, kind, cat, params, p: p.map(r3), r };
}

// Разделя дължина на стандартни парчета (най-дългите първо). Остатък под 5 мм се пренебрегва.
export function splitLength(L, lengths = STD_LENGTHS) {
  const out = [];
  let rest = L;
  for (const len of lengths) {
    while (rest >= len - 0.005) { out.push(len); rest -= len; }
  }
  if (rest > 0.005) out.push(r3(rest));
  return out;
}

// Равни парчета, ако може (4 м → 2+2, 6 м → 3+3), иначе най-дългите
export function splitEven(L, lengths = STD_LENGTHS) {
  for (let n = 1; n <= 8; n++) {
    const part = L / n;
    if (part <= Math.max(...lengths) + 0.005 && lengths.some((x) => Math.abs(x - part) < 0.005)) return Array(n).fill(r3(part));
  }
  return splitLength(L, lengths);
}

function trussPiece(len, tw, profile, p, r) {
  return item('truss', 'truss', trussName(tw, len, profile), { length: len, width: tw, profile, color: '' }, p, r);
}
function cube(tw, p) {
  return item('cube', 'truss', `Куб/ъгъл ${Math.round(tw * 100)} см`, { width: tw, color: '' }, p);
}

// Хоризонтална линия ферми от a до b (по X или по Z) на височина y (център)
function run(axis, from, to, fixed, y, tw, profile, even = true) {
  const L = to - from;
  const pieces = even ? splitEven(L) : splitLength(L);
  const out = [];
  let pos = from;
  for (const len of pieces) {
    const c = pos + len / 2;
    out.push(axis === 'x'
      ? trussPiece(len, tw, profile, [c, y, fixed], [0, 0, 0])
      : trussPiece(len, tw, profile, [fixed, y, c], [0, 90, 0]));
    pos += len;
  }
  return out;
}

function tower(x, z, h, tw, profile, withBase = true) {
  const out = [];
  if (withBase) out.push(item('base', 'truss', 'Основа 80×80 см', { size: 0.8, width: tw }, [x, 0, z]));
  let y = withBase ? 0.012 : 0;
  for (const len of splitLength(h - tw - y)) {
    out.push(trussPiece(len, tw, profile, [x, y + len / 2, z], [0, 0, 90]));
    y += len;
  }
  out.push(cube(tw, [x, h - tw / 2, z]));
  return out;
}

/**
 * Фермена конструкция.
 * type: 'roof' (4 кули + рамка), 'goalpost' (2 кули + греда), 'tower' (една кула), 'frame' (рамка без кули, на височина)
 * w: разстояние между центровете на кулите по X, d: по Z, h: височина до горния ръб на фермата
 */
// Нагласява размерите така, че да стигат само стандартни парчета (кратни на 0.5 м)
export function fitDims({ w = 10, d = 8, h = 6, tw = 0.29 }) {
  const span = (v) => Math.max(0.5, Math.round((v - tw) / 0.5) * 0.5) + tw;
  return { w: r3(span(w)), d: r3(span(d)), h: r3(Math.max(0.5, Math.round((h - tw - 0.012) / 0.5) * 0.5) + tw + 0.012) };
}

export function trussStructure(opts) {
  let { type = 'roof', w = 10, d = 8, h = 6, tw = 0.29, profile = 'square', fit = true } = opts;
  if (fit) ({ w, d, h } = fitDims({ w, d, h, tw }));
  const out = [];
  const y = h - tw / 2;
  if (type === 'tower') return tower(0, 0, h, tw, profile);
  if (type === 'goalpost') {
    out.push(...tower(-w / 2, 0, h, tw, profile), ...tower(w / 2, 0, h, tw, profile));
    out.push(...run('x', -w / 2 + tw / 2, w / 2 - tw / 2, 0, y, tw, profile));
    return out;
  }
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]];
  if (type === 'roof') for (const [x, z] of corners) out.push(...tower(x, z, h, tw, profile));
  else for (const [x, z] of corners) out.push(cube(tw, [x, y, z]));
  for (const z of [-d / 2, d / 2]) out.push(...run('x', -w / 2 + tw / 2, w / 2 - tw / 2, z, y, tw, profile));
  for (const x of [-w / 2, w / 2]) out.push(...run('z', -d / 2 + tw / 2, d / 2 - tw / 2, x, y, tw, profile));
  return out;
}

// Подиум от плочи 2×1 м (по X 2 м, по Z 1 м)
function deckGrid(W, D, h) {
  const out = [];
  const nx = Math.max(1, Math.round(W / 2)), nz = Math.max(1, Math.round(D));
  const id = { 0.2: 'deck21-0.2', 0.4: 'deck21-0.4', 0.6: 'deck21-0.6', 0.8: 'deck21-0.8', 1: 'deck21-1', 1.2: 'deck21-1.2' }[h] || 'deck21-1';
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -nx + 1 + i * 2, z = -nz / 2 + 0.5 + j;
    out.push(h in { 0.2: 1, 0.4: 1, 0.6: 1, 0.8: 1, 1: 1, 1.2: 1 } ? fromCat(id, [x, 0, z])
      : item('deck', 'stage', `Подиум 2×1 м, h=${h} м`, { w: 2, d: 1, h, skirt: true, color: '#2a2a2a' }, [x, 0, z]));
  }
  return out;
}
const hang = (id, x, y, z, extra = {}) => fromCat(id, [x, y, z], [180, 0, 0], extra);

export const TEMPLATES = [
  {
    id: 'small', name: 'Малка сцена 4×3 м', desc: 'Подиум h 0.6 м, 2 тонколони на субове, 2 монитора, 4 PAR',
    build() {
      const h = 0.6;
      return [
        ...deckGrid(4, 3, h),
        fromCat('stairs', [2.85, 0, 0.6], [0, 90, 0], { h }),
        fromCat('sub18', [-2.8, 0, 1]), fromCat('top12', [-2.8, 0.55, 1]),
        fromCat('sub18', [2.8, 0, 1]), fromCat('top12', [2.8, 0.55, 1]),
        fromCat('wedge12', [-0.8, h, 1.1]), fromCat('wedge12', [0.8, h, 1.1]),
        ...[-1.5, -0.5, 0.5, 1.5].map((x) => fromCat('par', [x, 0, 1.8], [0, 180, 0], { tilt: 25 })),
      ];
    },
  },
  {
    id: 'dj', name: 'DJ сет', desc: 'Подиум 4×3 м, DJ маса, врата от ферми с 4 глави, звук, LED екран',
    build() {
      const h = 0.6, tw = 0.29, H = 4;
      return [
        ...deckGrid(4, 3, h),
        item('desk', 'sound', 'DJ маса', { w: 1.8, d: 0.7, console: true }, [0, h, 0]),
        ...trussStructure({ type: 'goalpost', w: 6, h: H, tw }).map((it) => ({ ...it, p: [it.p[0], it.p[1], r3(it.p[2] - 1.8)] })),
        ...[-2.1, -0.7, 0.7, 2.1].map((x) => hang('mh-spot', x, H - tw, -1.8)),
        fromCat('led3x2', [0, h, -1.6]),
        fromCat('sub218', [-3, 0, 1]), fromCat('top15', [-3, 0.55, 1]),
        fromCat('sub218', [3, 0, 1]), fromCat('top15', [3, 0.55, 1]),
        fromCat('ledbar', [-1, 0, 1.75]), fromCat('ledbar', [1, 0, 1.75]),
      ];
    },
  },
  {
    id: 'conf', name: 'Конференция', desc: 'Подиум 6×3 м h 0.4, LED екран, маса, трибуна, озвучаване, фронтално осветление',
    build() {
      const h = 0.4;
      return [
        ...deckGrid(6, 3, h),
        fromCat('stairs', [3.5, 0, 1], [0, 90, 0], { h }),
        item('screen', 'video', 'LED екран 4×2.5 м', { w: 4, h: 2.5, color: '#2b6cff' }, [0, 1.2, -1.8]),
        item('box', 'other', 'Трибуна', { w: 0.6, h: 1.15, d: 0.5, color: '#3a2f25' }, [2.2, h, 0.6]),
        fromCat('table', [-0.8, h, 0]),
        item('box', 'sound', 'Стойка за тонколона', { w: 0.1, h: 1.4, d: 0.1, color: '#222222' }, [-4.2, 0, 1]),
        fromCat('top12', [-4.2, 1.4, 1]),
        item('box', 'sound', 'Стойка за тонколона', { w: 0.1, h: 1.4, d: 0.1, color: '#222222' }, [4.2, 0, 1]),
        fromCat('top12', [4.2, 1.4, 1]),
        ...[-2, 2].map((x) => fromCat('par', [x, 0, 6], [0, 180, 0], { tilt: 20, beamColor: '#fff3d6', beamLength: 7 })),
        fromCat('foh', [0, 0, 12], [0, 180, 0]),
        item('zone', 'venue', 'Зона за публика', { w: 10, d: 8, density: 1, label: 'Седнали гости', color: '#a855f7' }, [0, 0, 8]),
      ];
    },
  },
  {
    id: 'concert', name: 'Концерт 8×6 м с покрив', desc: 'Подиум h 1.2, покрив от ферми 39 см, 12 глави, line array, субове, LED, FOH, публика',
    build() {
      const h = 1.2, tw = 0.39, H = 7.5, W = 11, D = 8;
      const out = [
        ...deckGrid(8, 6, h),
        fromCat('stairs', [4.95, 0, -2], [0, 90, 0], { h }),
        item('deck', 'stage', 'Барабанен райзър 2×2 м, h=0.4', { w: 2, d: 2, h: 0.4, skirt: true, color: '#2a2a2a' }, [0, h, -1.6]),
        ...trussStructure({ type: 'roof', w: W, d: D, h: H, tw }),
        fromCat('led5x3', [0, h + 0.4, -2.85]),
        ...[-1.5, 0, 1.5].map((x) => fromCat('wedge12', [x, h, 2.5])),
      ];
      for (const z of [-D / 2, D / 2]) for (const x of [-4, -2.4, -0.8, 0.8, 2.4, 4]) out.push(hang(z < 0 ? 'mh-wash' : 'mh-spot', x, H - tw, z));
      out.push(
        fromCat('la-big', [-W / 2 - 1.4, 8, 3.5]), fromCat('la-big', [W / 2 + 1.4, 8, 3.5]),
        ...[-3.6, -1.2, 1.2, 3.6].map((x) => fromCat('sub218', [x, 0, 4.4])),
        ...[-6.5, 6.5].map((x) => fromCat('blinder4', [x, 0, 4.6], [0, 0, 0], { tilt: 20 })),
        fromCat('foh', [0, 0, 22], [0, 180, 0]),
        item('zone', 'venue', 'Зона за публика', { w: 20, d: 14, density: 2, label: 'Публика (права)', color: '#3fa7ff' }, [0, 0, 13.5]),
      );
      return out;
    },
  },
];

// ---------- Подиум по размер ----------
// Сглобява подиум W×D от плочи 2×1 м (досипва с 1×1 и 0.5 м, ако трябва).
// rotated: плочите са с дългата страна по дълбочина (Z).
export const DEFAULT_DECK_PRESETS = [
  { w: 4, d: 3, h: 0.6 }, { w: 6, d: 4, h: 0.8 }, { w: 8, d: 6, h: 1.0 },
  { w: 10, d: 8, h: 1.2 }, { w: 12, d: 8, h: 1.2 }, { w: 2, d: 2, h: 0.4, name: 'Барабанен райзър 2×2' },
];
export function deckStage({ w = 8, d = 6, h = 1, rotated = false, skirt = true, stairs = true, color = '#2a2a2a' }) {
  const xs = splitLength(w, rotated ? [1, 0.5] : [2, 1, 0.5]);
  const zs = splitLength(d, rotated ? [2, 1, 0.5] : [1, 0.5]);
  const W = xs.reduce((a, b) => a + b, 0), D = zs.reduce((a, b) => a + b, 0);
  const out = [];
  let x = -W / 2;
  for (const pw of xs) {
    let z = -D / 2;
    for (const pd of zs) {
      const a = Math.max(pw, pd), b = Math.min(pw, pd);
      out.push(item('deck', 'stage', `Подиум ${+a.toFixed(2)}×${+b.toFixed(2)} м, h=${h} м`,
        { w: pw, d: pd, h, skirt, color }, [x + pw / 2, 0, z + pd / 2]));
      z += pd;
    }
    x += pw;
  }
  if (stairs && h > 0.25) {
    const depth = Math.ceil(h / 0.2) * 0.28;
    out.push(item('stairs', 'stage', `Стълби h=${h} м`, { w: 1, h }, [W / 2 + depth / 2, 0, D / 2 - 0.7], [0, 90, 0]));
  }
  return out;
}
