// Писти. Всичко по трасето се задава със:
//   s – позиция по пистата (0..1, 0 е стартът)
//   d – отместване настрани от средата (в метри, + е наляво по посоката на движение)
//
// Предмети (правят те по-бърз):
//   engine – Двигател: +макс. скорост (до 5 нива)
//   tires  – Гуми: +ускорение и завиване (до 5 нива)
//   turbo  – Турбо: заряд за мощен тласък (до 3)
//   box    – Кутия с изненада: случайно оръжие (ракета, бомба, щит, масло)
// Препятствия:
//   hammer  – въртящ се чук през пистата
//   slider  – бутало, което се движи наляво-надясно
//   oil     – петно масло: завърта те
//   mud     – кал: забавя те
//   barrels – бъчви/стена: спират те
//   boost   – стрелки на пътя: безплатно ускорение
import * as THREE from 'three';

export const TRACKS = {
  valley: {
    name: 'Зелена долина',
    desc: 'Лесна писта за загрявка',
    emoji: '🌳',
    theme: 'valley',
    width: 18,
    grip: 1,
    points: [
      [0, 0], [100, -10], [180, 35], [195, 120], [140, 175], [60, 150],
      [0, 200], [-90, 195], [-150, 120], [-130, 30], [-65, -5],
    ],
    obstacles: [
      { type: 'boost', s: 0.04, d: 0 },
      { type: 'hammer', s: 0.12, speed: 1.6 },
      { type: 'oil', s: 0.21, d: 4 }, { type: 'oil', s: 0.215, d: -4 }, { type: 'oil', s: 0.225, d: 0 },
      { type: 'barrels', s: 0.3, d: -5 }, { type: 'barrels', s: 0.3, d: 5 },
      { type: 'slider', s: 0.38, speed: 1.4 },
      { type: 'mud', s: 0.47, d: 4, r: 6 },
      { type: 'boost', s: 0.55, d: -5 },
      { type: 'hammer', s: 0.63, speed: -1.9 },
      { type: 'oil', s: 0.72, d: -5 }, { type: 'oil', s: 0.73, d: 3 },
      { type: 'slider', s: 0.81, speed: 1.8 },
      { type: 'barrels', s: 0.88, d: 0 },
      { type: 'mud', s: 0.94, d: -4, r: 5 },
    ],
    items: [
      { type: 'box', s: 0.07, d: -5 },
      { type: 'box', s: 0.07, d: 0 },
      { type: 'box', s: 0.07, d: 5 },
      { type: 'box', s: 0.43, d: -5 },
      { type: 'box', s: 0.43, d: 0 },
      { type: 'box', s: 0.43, d: 5 },
      { type: 'box', s: 0.77, d: -5 },
      { type: 'box', s: 0.77, d: 0 },
      { type: 'box', s: 0.77, d: 5 },
      { type: 'engine', s: 0.12, d: 0 },
      { type: 'turbo', s: 0.218, d: 0 },
      { type: 'tires', s: 0.3, d: 0 },
      { type: 'engine', s: 0.38, d: -6 },
      { type: 'tires', s: 0.47, d: 4 },
      { type: 'engine', s: 0.63, d: 0 },
      { type: 'turbo', s: 0.725, d: -1 },
      { type: 'tires', s: 0.81, d: 6 },
      { type: 'engine', s: 0.885, d: 0 },
      { type: 'turbo', s: 0.94, d: -4 },
    ],
  },

  canyon: {
    name: 'Пустинен каньон',
    desc: 'Много завои и повече капани',
    emoji: '🌵',
    theme: 'desert',
    width: 16,
    grip: 0.9,
    points: [
      [0, 0], [100, 0], [170, -45], [230, 10], [210, 90], [130, 100], [110, 165],
      [170, 220], [95, 280], [0, 245], [-45, 170], [-115, 140], [-140, 50], [-70, 8],
    ],
    obstacles: [
      { type: 'boost', s: 0.03, d: 0 },
      { type: 'slider', s: 0.09, speed: 1.6 },
      { type: 'hammer', s: 0.17, speed: 2.0 },
      { type: 'mud', s: 0.25, d: 0, r: 7 },
      { type: 'barrels', s: 0.31, d: 4 }, { type: 'barrels', s: 0.315, d: -4 },
      { type: 'oil', s: 0.38, d: 3 }, { type: 'oil', s: 0.385, d: -3 },
      { type: 'hammer', s: 0.46, speed: -2.2 },
      { type: 'slider', s: 0.53, speed: 2.0 },
      { type: 'boost', s: 0.6, d: 4 },
      { type: 'mud', s: 0.66, d: -3, r: 6 },
      { type: 'hammer', s: 0.74, speed: 1.8 },
      { type: 'oil', s: 0.82, d: 0 }, { type: 'oil', s: 0.83, d: 5 }, { type: 'oil', s: 0.83, d: -5 },
      { type: 'slider', s: 0.9, speed: 2.3 },
    ],
    items: [
      { type: 'box', s: 0.06, d: -5 },
      { type: 'box', s: 0.06, d: 0 },
      { type: 'box', s: 0.06, d: 5 },
      { type: 'box', s: 0.35, d: -5 },
      { type: 'box', s: 0.35, d: 0 },
      { type: 'box', s: 0.35, d: 5 },
      { type: 'box', s: 0.7, d: -5 },
      { type: 'box', s: 0.7, d: 0 },
      { type: 'box', s: 0.7, d: 5 },
      { type: 'tires', s: 0.09, d: 5 },
      { type: 'engine', s: 0.17, d: 0 },
      { type: 'turbo', s: 0.25, d: 0 },
      { type: 'engine', s: 0.312, d: 0 },
      { type: 'tires', s: 0.383, d: 0 },
      { type: 'engine', s: 0.46, d: 0 },
      { type: 'turbo', s: 0.53, d: -5 },
      { type: 'tires', s: 0.66, d: -3 },
      { type: 'engine', s: 0.74, d: 0 },
      { type: 'turbo', s: 0.828, d: 0 },
      { type: 'engine', s: 0.9, d: 5 },
    ],
  },

  ice: {
    name: 'Ледена писта',
    desc: 'Хлъзгаво! Внимавай в завоите',
    emoji: '❄️',
    theme: 'snow',
    width: 20,
    grip: 0.4,
    points: [
      [0, 0], [110, 0], [175, 60], [135, 135], [175, 200], [105, 255], [20, 215],
      [-45, 255], [-120, 200], [-100, 115], [-150, 50], [-75, 0],
    ],
    obstacles: [
      { type: 'boost', s: 0.04, d: 0 },
      { type: 'hammer', s: 0.11, speed: 1.5 },
      { type: 'barrels', s: 0.19, d: 0 },
      { type: 'slider', s: 0.27, speed: 1.3 },
      { type: 'mud', s: 0.35, d: 5, r: 6 },
      { type: 'hammer', s: 0.44, speed: -1.7 },
      { type: 'oil', s: 0.52, d: 0 }, { type: 'oil', s: 0.53, d: 6 },
      { type: 'boost', s: 0.6, d: -5 },
      { type: 'slider', s: 0.68, speed: 1.6 },
      { type: 'barrels', s: 0.76, d: 6 }, { type: 'barrels', s: 0.76, d: -6 },
      { type: 'hammer', s: 0.85, speed: 2.0 },
      { type: 'mud', s: 0.93, d: -5, r: 6 },
    ],
    items: [
      { type: 'box', s: 0.075, d: -6 },
      { type: 'box', s: 0.075, d: 0 },
      { type: 'box', s: 0.075, d: 6 },
      { type: 'box', s: 0.4, d: -6 },
      { type: 'box', s: 0.4, d: 0 },
      { type: 'box', s: 0.4, d: 6 },
      { type: 'box', s: 0.72, d: -6 },
      { type: 'box', s: 0.72, d: 0 },
      { type: 'box', s: 0.72, d: 6 },
      { type: 'engine', s: 0.11, d: 0 },
      { type: 'tires', s: 0.195, d: 0 },
      { type: 'turbo', s: 0.27, d: 7 },
      { type: 'tires', s: 0.35, d: 5 },
      { type: 'engine', s: 0.44, d: 0 },
      { type: 'turbo', s: 0.525, d: 0 },
      { type: 'engine', s: 0.68, d: -7 },
      { type: 'tires', s: 0.76, d: 0 },
      { type: 'engine', s: 0.85, d: 0 },
      { type: 'turbo', s: 0.93, d: -5 },
    ],
  },
};

// Вградените писти са по-дълги: точките се разтягат, а препятствията и предметите
// се повтарят два пъти на обиколка (по-гъсто от преди). Обиколка ≈ 45–60 сек.
export const TRACK_STRETCH = 1.7;
function stretch(def, k) {
  const twice = (list) => list.flatMap((o) => [{ ...o, s: o.s / 2 }, { ...o, s: o.s / 2 + 0.5 }]);
  def.points = def.points.map(([x, z]) => [x * k, z * k]);
  def.width = Math.round(def.width * 1.2); // по-широк път – по-лесно управление
  def.obstacles = twice(def.obstacles);
  def.items = twice(def.items);
}
for (const def of Object.values(TRACKS)) stretch(def, TRACK_STRETCH);

export const SAMPLES = 1600;

// Изчислява точки по средата на пистата, посоки и нормали.
export function buildTrackData(def) {
  const curve = new THREE.CatmullRomCurve3(
    def.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    'centripetal'
  );
  const pts = curve.getSpacedPoints(SAMPLES).slice(0, SAMPLES);
  const tangents = [];
  const normals = []; // сочи наляво по посоката на движение
  for (let i = 0; i < SAMPLES; i++) {
    const a = pts[(i - 1 + SAMPLES) % SAMPLES];
    const b = pts[(i + 1) % SAMPLES];
    const t = new THREE.Vector3().subVectors(b, a).normalize();
    tangents.push(t);
    normals.push(new THREE.Vector3(t.z, 0, -t.x));
  }
  const length = curve.getLength();
  return { def, curve, pts, tangents, normals, length, halfWidth: def.width / 2 };
}

export function trackPoint(data, s, d = 0) {
  const i = ((Math.round(s * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
  return {
    index: i,
    pos: data.pts[i].clone().addScaledVector(data.normals[i], d),
    tangent: data.tangents[i],
    normal: data.normals[i],
    angle: Math.atan2(data.tangents[i].x, data.tangents[i].z),
  };
}

// Най-близката точка от средата, търси около предишния индекс.
export function nearestIndex(data, x, z, hint = -1, window = 60) {
  let best = -1;
  let bestD = Infinity;
  const check = (i) => {
    const p = data.pts[i];
    const dd = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (dd < bestD) { bestD = dd; best = i; }
  };
  if (hint < 0) {
    for (let i = 0; i < SAMPLES; i++) check(i);
  } else {
    for (let k = -window; k <= window; k++) check((hint + k + SAMPLES) % SAMPLES);
  }
  return best;
}

// ================= Писти, нарисувани от играчите =================
export const THEME_INFO = {
  valley: { emoji: '🌳', name: 'Долина', grip: 1 },
  desert: { emoji: '🌵', name: 'Пустиня', grip: 0.9 },
  snow:   { emoji: '❄️', name: 'Сняг', grip: 0.45 },
};
const THEME_KEY = { valley: 'valley', desert: 'desert', snow: 'snow' };

// Препятствия и предмети се нареждат автоматично по шаблон.
const PATTERN = [
  (s) => ({ obstacles: [{ type: 'hammer', s, speed: 1.7 }], items: [{ type: 'engine', s, d: 0 }] }),
  (s) => ({ obstacles: [{ type: 'oil', s, d: 4 }, { type: 'oil', s: s + 0.005, d: -4 }, { type: 'oil', s: s + 0.012, d: 0 }], items: [{ type: 'turbo', s: s + 0.007, d: 0 }] }),
  (s) => ({ obstacles: [{ type: 'barrels', s, d: -5 }, { type: 'barrels', s, d: 5 }], items: [{ type: 'tires', s, d: 0 }] }),
  (s) => ({ obstacles: [{ type: 'slider', s, speed: 1.6 }], items: [{ type: 'engine', s, d: -5 }] }),
  (s) => ({ obstacles: [{ type: 'mud', s, d: 4, r: 6 }], items: [{ type: 'tires', s, d: 4 }] }),
  (s) => ({ obstacles: [{ type: 'boost', s, d: 0 }], items: [] }),
];

export function makeCustomDef({ points, theme = 'valley', name = 'Моята писта' }) {
  theme = THEME_KEY[theme] || 'valley';
  const obstacles = [{ type: 'boost', s: 0.03, d: 0 }];
  const items = [];
  for (const s of [0.07, 0.43, 0.77]) for (const d of [-5, 0, 5]) items.push({ type: 'box', s, d });
  const slots = [0.13, 0.2, 0.28, 0.35, 0.5, 0.57, 0.64, 0.71, 0.84, 0.91];
  slots.forEach((s, i) => {
    const part = PATTERN[i % PATTERN.length](s);
    obstacles.push(...part.obstacles);
    items.push(...part.items);
  });
  return {
    name: String(name).slice(0, 20) || 'Моята писта',
    desc: 'Нарисувана от играч',
    emoji: '✏️',
    theme,
    width: 18,
    grip: THEME_INFO[theme].grip,
    points: points.map(([x, z]) => [Math.round(x), Math.round(z)]),
    obstacles,
    items,
    custom: true,
  };
}

// Превръща нарисувана линия (пиксели) в 14–18 контролни точки в метри.
export function strokeToPoints(stroke, count = 16, size = 420) {
  if (stroke.length < 8) return null;
  const pts = [...stroke, stroke[0]];
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(l);
    total += l;
  }
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (i < seg.length - 1 && acc + seg[i] < target) { acc += seg[i]; i++; }
    const u = seg[i] ? (target - acc) / seg[i] : 0;
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u]);
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of out) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const sc = size / Math.max(maxX - minX, maxY - minY, 1);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  // посоката на рисуване определя посоката на каране; стартът е на първата точка
  return out.map(([x, y]) => [(x - cx) * sc, (y - cy) * sc]);
}

// Проверка: да не се пресича и да няма твърде близки части.
// Връща { ok, reason, bad: [индекси на проблемни точки], data }
export function validateTrack(def) {
  const data = buildTrackData(def);
  const minGap = def.width * 1.9;
  const step = 6;
  const bad = new Set();
  for (let i = 0; i < SAMPLES; i += step) {
    for (let j = i + step; j < SAMPLES; j += step) {
      const along = Math.min(j - i, SAMPLES - (j - i));
      if (along * (data.length / SAMPLES) < minGap * 2.2) continue;
      const a = data.pts[i], b = data.pts[j];
      if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < minGap * minGap) { bad.add(i); bad.add(j); }
    }
  }
  if (data.length < 700) return { ok: false, reason: 'Пистата е твърде къса – нарисувай по-голям кръг.', bad: [], data };
  if (bad.size) return { ok: false, reason: 'Някои части са твърде близо или се пресичат. Нарисувай без пресичане.', bad: [...bad], data };
  return { ok: true, reason: '', bad: [], data };
}

// Код за споделяне: кратък текст с точките, темата и името.
export function encodeTrack(def) {
  const json = JSON.stringify({ n: def.name, t: def.theme, p: def.points.flat() });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeTrack(code) {
  try {
    const b64 = String(code).trim().replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!Array.isArray(o.p) || o.p.length < 16 || o.p.length > 80) return null;
    const points = [];
    for (let i = 0; i < o.p.length; i += 2) {
      const x = Number(o.p[i]), z = Number(o.p[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 2000 || Math.abs(z) > 2000) return null;
      points.push([x, z]);
    }
    const def = makeCustomDef({ points, theme: o.t, name: o.n });
    return validateTrack(def).ok ? def : null;
  } catch { return null; }
}

// ключ от съдържанието – еднакъв на всички устройства
export function customKey(def) {
  let h = 0;
  const str = JSON.stringify(def.points) + def.theme;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return 'c' + (h >>> 0).toString(36);
}

export function registerTrack(key, def) {
  if (!/^c[a-z0-9]{1,12}$/.test(key) || !def) return false;
  TRACKS[key] = def;
  return true;
}
