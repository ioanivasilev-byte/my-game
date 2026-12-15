// Каталог с техника и 3D „строители“ за всеки вид.
// Всички размери са в метри, ъглите в градуси.
// Посоки: +Y нагоре, +Z към публиката (отпред на сцената).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DEG = Math.PI / 180;

// ---------- Материали (кеширани) ----------
const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...opts });
  matCache.set(key, m);
  return m;
}
const ALU = () => mat('#c9cdd2', { metalness: 0.7, roughness: 0.35 });
const BLACK = () => mat('#1d1f22', { roughness: 0.8 });
const DARK = () => mat('#2c2f33', { roughness: 0.7 });
const GRILLE = () => mat('#3a3d42', { roughness: 0.95 });

function emissive(color, intensity = 1.5) {
  return mat(color, { emissive: color, emissiveIntensity: intensity, roughness: 0.3 });
}
function lensMesh(geo, color, intensity = 2) {
  const m = mesh(geo, emissive(color, intensity));
  m.userData.isLens = true;
  return m;
}
function beamMat(color) {
  return mat(color, {
    emissive: color, emissiveIntensity: 1, transparent: true, opacity: 0.16,
    depthWrite: false, side: THREE.DoubleSide, roughness: 1, metalness: 0,
  });
}

// ---------- Геометрични помощници ----------
const UP = new THREE.Vector3(0, 1, 0);
function rod(a, b, r, seg = 6) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}
function box(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}
function mesh(geoms, material) {
  const g = Array.isArray(geoms) ? (geoms.length === 1 ? geoms[0] : mergeGeometries(geoms)) : geoms;
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function beam(angleDeg, length, color) {
  const r = Math.tan((angleDeg / 2) * DEG) * length;
  const g = new THREE.ConeGeometry(r, length, 32, 1, true);
  g.rotateX(Math.PI);
  g.translate(0, length / 2, 0);
  const m = new THREE.Mesh(g, beamMat(color));
  m.userData.isBeam = true;
  m.userData.beam = { angle: angleDeg, length, color };
  m.renderOrder = 10;
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Описание на видовете (параметри за редакция) ----------
// type: num | sel | color | bool
export const KINDS = {
  truss: {
    label: 'Ферма', params: [
      { k: 'length', l: 'Дължина', t: 'num', step: 0.25, min: 0.1 },
      { k: 'width', l: 'Ширина (сечение)', t: 'num', step: 0.01, min: 0.1 },
      { k: 'profile', l: 'Профил', t: 'sel', opts: [['square', 'Квадратна'], ['triangle', 'Триъгълна'], ['ladder', 'Плоска (стълба)']] },
      { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  cube: { label: 'Ферма – куб/ъгъл', params: [{ k: 'width', l: 'Размер', t: 'num', step: 0.01, min: 0.1 }, { k: 'color', l: 'Цвят', t: 'color' }] },
  base: { label: 'Основа (плоча)', params: [{ k: 'size', l: 'Размер', t: 'num', step: 0.05 }, { k: 'width', l: 'Ферма ширина', t: 'num', step: 0.01 }] },
  deck: {
    label: 'Подиум', params: [
      { k: 'w', l: 'Ширина (X)', t: 'num', step: 0.25, min: 0.25 },
      { k: 'd', l: 'Дълбочина (Z)', t: 'num', step: 0.25, min: 0.25 },
      { k: 'h', l: 'Височина', t: 'num', step: 0.1, min: 0.05 },
      { k: 'skirt', l: 'Завеса (пола)', t: 'bool' },
      { k: 'color', l: 'Цвят на плота', t: 'color' },
    ],
  },
  stairs: {
    label: 'Стълби', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.1 }, { k: 'h', l: 'Височина', t: 'num', step: 0.1 },
    ],
  },
  movinghead: {
    label: 'Движеща се глава', params: [
      { k: 'size', l: 'Височина на тялото', t: 'num', step: 0.05, min: 0.2 },
      { k: 'pan', l: 'Pan (°)', t: 'num', step: 15 },
      { k: 'tilt', l: 'Tilt (°)', t: 'num', step: 15 },
      { k: 'beamAngle', l: 'Ъгъл на лъча (°)', t: 'num', step: 1, min: 1 },
      { k: 'beamLength', l: 'Дължина на лъча', t: 'num', step: 1, min: 0 },
      { k: 'beamColor', l: 'Цвят на лъча', t: 'color' },
    ],
  },
  par: {
    label: 'PAR / прожектор', params: [
      { k: 'size', l: 'Размер', t: 'num', step: 0.05, min: 0.1 },
      { k: 'tilt', l: 'Наклон (°)', t: 'num', step: 15 },
      { k: 'beamAngle', l: 'Ъгъл на лъча (°)', t: 'num', step: 1, min: 1 },
      { k: 'beamLength', l: 'Дължина на лъча', t: 'num', step: 1, min: 0 },
      { k: 'beamColor', l: 'Цвят на лъча', t: 'color' },
    ],
  },
  ledbar: {
    label: 'LED бар', params: [
      { k: 'w', l: 'Дължина', t: 'num', step: 0.1 }, { k: 'tilt', l: 'Наклон (°)', t: 'num', step: 15 },
      { k: 'beamColor', l: 'Цвят', t: 'color' },
    ],
  },
  blinder: {
    label: 'Блиндер', params: [
      { k: 'cells', l: 'Брой клетки', t: 'num', step: 1, min: 1 }, { k: 'tilt', l: 'Наклон (°)', t: 'num', step: 15 },
      { k: 'beamColor', l: 'Цвят', t: 'color' },
    ],
  },
  linearray: {
    label: 'Line array', params: [
      { k: 'count', l: 'Брой кутии', t: 'num', step: 1, min: 1 },
      { k: 'w', l: 'Ширина на кутия', t: 'num', step: 0.01 },
      { k: 'h', l: 'Височина на кутия', t: 'num', step: 0.01 },
      { k: 'd', l: 'Дълбочина на кутия', t: 'num', step: 0.01 },
      { k: 'splay', l: 'Ъгъл между кутии (°)', t: 'num', step: 1 },
      { k: 'color', l: 'Цвят', t: 'color' },
      { k: 'disp', l: 'Разсейване хориз. (°)', t: 'num', step: 5, min: 0 },
      { k: 'throw', l: 'Обхват (м)', t: 'num', step: 1, min: 0 },
      { k: 'role', l: 'Роля', t: 'sel', opts: [['main', 'Главен PA'], ['fill', 'Front fill'], ['delay', 'Delay'], ['other', 'Друго (без delay)']] },
      { k: 'spl', l: 'Макс. SPL на 1 м (dB)', t: 'num', step: 1, min: 80 },
    ],
  },
  speaker: {
    label: 'Тонколона', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.01 }, { k: 'h', l: 'Височина', t: 'num', step: 0.01 },
      { k: 'd', l: 'Дълбочина', t: 'num', step: 0.01 }, { k: 'stack', l: 'Брой един върху друг', t: 'num', step: 1, min: 1 },
      { k: 'color', l: 'Цвят', t: 'color' },
      { k: 'disp', l: 'Разсейване хориз. (°)', t: 'num', step: 5, min: 0 },
      { k: 'throw', l: 'Обхват (м, 0 = без)', t: 'num', step: 1, min: 0 },
      { k: 'role', l: 'Роля', t: 'sel', opts: [['main', 'Главен PA'], ['fill', 'Front fill'], ['delay', 'Delay'], ['other', 'Друго (без delay)']] },
      { k: 'spl', l: 'Макс. SPL на 1 м (dB)', t: 'num', step: 1, min: 80 },
      { k: 'standH', l: 'Стойка/кула – височина (м)', t: 'num', step: 0.1, min: 0 },
    ],
  },
  wedge: {
    label: 'Монитор (wedge)', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.01 }, { k: 'h', l: 'Височина', t: 'num', step: 0.01 }, { k: 'd', l: 'Дълбочина', t: 'num', step: 0.01 },
      { k: 'mix', l: 'Мониторен микс № (0 = без)', t: 'num', step: 1, min: 0 },
      { k: 'who', l: 'За кого', t: 'text' },
    ],
  },
  mic: {
    label: 'Микрофон (канал)', params: [
      { k: 'ch', l: 'Канал №', t: 'num', step: 1, min: 0 },
      { k: 'src', l: 'Източник (Kick, Вокал…)', t: 'text' },
      { k: 'mic', l: 'Микрофон', t: 'text' },
      { k: 'stand', l: 'Стойка', t: 'sel', opts: [['tall', 'Висока с рамо'], ['short', 'Ниска с рамо'], ['straight', 'Права'], ['none', 'Без (клипс)']] },
      { k: 'p48', l: 'Фантомно 48V', t: 'bool' },
      { k: 'note', l: 'Бележка', t: 'text' },
    ],
  },
  di: {
    label: 'DI кутия (канал)', params: [
      { k: 'ch', l: 'Канал №', t: 'num', step: 1, min: 0 },
      { k: 'src', l: 'Източник (Бас, Клавир…)', t: 'text' },
      { k: 'stereo', l: 'Стерео (2 канала)', t: 'bool' },
      { k: 'p48', l: 'Фантомно 48V', t: 'bool' },
      { k: 'note', l: 'Бележка', t: 'text' },
    ],
  },
  backline: {
    label: 'Backline', params: [
      { k: 'type', l: 'Вид', t: 'sel', opts: [['drums', 'Барабани'], ['gtramp', 'Китарен усилвател'], ['bassamp', 'Бас усилвател'], ['keys', 'Клавир на стойка'], ['player', 'Музикант']] },
      { k: 'label', l: 'Надпис', t: 'text' },
    ],
  },
  barrier: {
    label: 'Ограда за публика (барикада)', params: [
      { k: 'len', l: 'Дължина (м, модули по 1 м)', t: 'num', step: 1, min: 1 },
      { k: 'h', l: 'Височина', t: 'num', step: 0.1, min: 0.8 },
    ],
  },
  fence: {
    label: 'Ограда (паната)', params: [
      { k: 'len', l: 'Дължина (м, паната по 3.5 м)', t: 'num', step: 0.5, min: 1 },
      { k: 'h', l: 'Височина', t: 'num', step: 0.1, min: 1 },
      { k: 'color', l: 'Цвят (банер)', t: 'color' },
      { k: 'banner', l: 'С банер (плътна)', t: 'bool' },
    ],
  },
  tent: {
    label: 'Шатра', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.5, min: 1 }, { k: 'd', l: 'Дълбочина', t: 'num', step: 0.5, min: 1 },
      { k: 'h', l: 'Височина отстрани', t: 'num', step: 0.1, min: 1.8 }, { k: 'peak', l: 'Покрив (височина)', t: 'num', step: 0.1, min: 0 },
      { k: 'walls', l: 'Стени', t: 'bool' }, { k: 'color', l: 'Цвят', t: 'color' },
      { k: 'label', l: 'Надпис', t: 'text' },
    ],
  },
  generator: {
    label: 'Агрегат', params: [
      { k: 'kva', l: 'Мощност (kVA)', t: 'num', step: 10, min: 5 },
      { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  toilet: {
    label: 'Тоалетни', params: [{ k: 'count', l: 'Брой кабини', t: 'num', step: 1, min: 1 }, { k: 'color', l: 'Цвят', t: 'color' }],
  },
  bar: {
    label: 'Бар', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.5, min: 1 }, { k: 'd', l: 'Дълбочина', t: 'num', step: 0.1, min: 0.5 },
      { k: 'label', l: 'Надпис', t: 'text' }, { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  desk: {
    label: 'Пулт / маса', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.1 }, { k: 'd', l: 'Дълбочина', t: 'num', step: 0.1 },
      { k: 'console', l: 'С пулт отгоре', t: 'bool' },
    ],
  },
  screen: {
    label: 'LED екран', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.5 }, { k: 'h', l: 'Височина', t: 'num', step: 0.5 },
      { k: 'color', l: 'Цвят на картината', t: 'color' },
    ],
  },
  box: {
    label: 'Кутия (общо)', params: [
      { k: 'w', l: 'Ширина (X)', t: 'num', step: 0.05 }, { k: 'h', l: 'Височина (Y)', t: 'num', step: 0.05 },
      { k: 'd', l: 'Дълбочина (Z)', t: 'num', step: 0.05 }, { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  curtain: {
    label: 'Завеса / фон', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.5 }, { k: 'h', l: 'Височина', t: 'num', step: 0.5 }, { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  person: { label: 'Човек (за мащаб)', params: [{ k: 'height', l: 'Ръст', t: 'num', step: 0.05 }] },
  room: {
    label: 'Зала / терен', params: [
      { k: 'w', l: 'Ширина (X)', t: 'num', step: 0.5, min: 1 }, { k: 'd', l: 'Дълбочина (Z)', t: 'num', step: 0.5, min: 1 },
      { k: 'h', l: 'Височина на тавана (0 = открито)', t: 'num', step: 0.1, min: 0 },
      { k: 'front', l: 'Стена откъм публиката', t: 'bool' },
      { k: 'color', l: 'Цвят на пода', t: 'color' },
    ],
  },
  outline: {
    label: 'Очертание (от камерата)', params: [
      { k: 'h', l: 'Височина на стените (0 = без)', t: 'num', step: 0.1, min: 0 },
      { k: 'closed', l: 'Затворен контур', t: 'bool' },
      { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  column: {
    label: 'Колона / стълб', params: [
      { k: 'shape', l: 'Форма', t: 'sel', opts: [['round', 'Кръгла'], ['square', 'Квадратна']] },
      { k: 'size', l: 'Диаметър / страна', t: 'num', step: 0.05, min: 0.05 }, { k: 'h', l: 'Височина', t: 'num', step: 0.1 },
    ],
  },
  door: {
    label: 'Врата / вход', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.1 }, { k: 'h', l: 'Височина', t: 'num', step: 0.1 },
      { k: 'label', l: 'Надпис', t: 'text' },
    ],
  },
  tree: { label: 'Дърво', params: [{ k: 'h', l: 'Височина', t: 'num', step: 0.5 }, { k: 'crown', l: 'Диаметър на короната', t: 'num', step: 0.5 }] },
  zone: {
    label: 'Зона за публика', params: [
      { k: 'w', l: 'Ширина (X)', t: 'num', step: 0.5, min: 0.5 }, { k: 'd', l: 'Дълбочина (Z)', t: 'num', step: 0.5, min: 0.5 },
      { k: 'density', l: 'Хора на м²', t: 'num', step: 0.5, min: 0.1 },
      { k: 'crowd', l: 'Покажи хора (3D)', t: 'bool' },
      { k: 'label', l: 'Надпис', t: 'text' }, { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  note: {
    label: 'Бележка / надпис', params: [
      { k: 'text', l: 'Текст', t: 'text' },
      { k: 'size', l: 'Височина на буквите (м)', t: 'num', step: 0.05, min: 0.05 },
      { k: 'flat', l: 'Легнал на земята', t: 'bool' },
      { k: 'pole', l: 'Височина на стойката', t: 'num', step: 0.1, min: 0 },
      { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  cable: {
    label: 'Кабел (трасе)', params: [
      { k: 'extra', l: 'Резерв (%)', t: 'num', step: 5, min: 0 },
      { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
};

// ---------- Строители ----------
function buildTruss(p) {
  const L = p.length, W = p.width;
  const rc = Math.max(0.012, W * 0.085);      // радиус на основните тръби
  const rd = rc * 0.6;                           // радиус на диагоналите
  const a = W / 2 - rc;
  let pts; // напречно сечение (y, z)
  if (p.profile === 'triangle') {
    const h = a * Math.sqrt(3);
    pts = [[-h / 3 * 1.0, -a], [-h / 3, a], [h * 2 / 3, 0]];
  } else if (p.profile === 'ladder') {
    pts = [[-a, 0], [a, 0]];
  } else {
    pts = [[-a, -a], [-a, a], [a, a], [a, -a]];
  }
  const x0 = -L / 2, x1 = L / 2;
  const geoms = [];
  for (const [y, z] of pts) geoms.push(rod(V(x0, y, z), V(x1, y, z), rc, 8));
  const n = Math.max(1, Math.round(L / W));
  const step = L / n;
  const faces = pts.length === 2 ? [[0, 1]] : pts.map((_, i) => [i, (i + 1) % pts.length]);
  for (const [i, j] of faces) {
    const [yi, zi] = pts[i], [yj, zj] = pts[j];
    // напречни в краищата
    geoms.push(rod(V(x0 + rc, yi, zi), V(x0 + rc, yj, zj), rd));
    geoms.push(rod(V(x1 - rc, yi, zi), V(x1 - rc, yj, zj), rd));
    for (let k = 0; k < n; k++) {
      const xa = x0 + k * step, xb = xa + step;
      const flip = k % 2 === 0;
      geoms.push(rod(V(xa, flip ? yi : yj, flip ? zi : zj), V(xb, flip ? yj : yi, flip ? zj : zi), rd));
    }
  }
  return mesh(geoms, p.color ? mat(p.color, { metalness: 0.7, roughness: 0.35 }) : ALU());
}

function buildCube(p) {
  const W = p.width, rc = Math.max(0.012, W * 0.085), a = W / 2 - rc;
  const c = [-a, a];
  const g = [];
  for (const y of c) for (const z of c) g.push(rod(V(-a, y, z), V(a, y, z), rc, 8));
  for (const x of c) for (const z of c) g.push(rod(V(x, -a, z), V(x, a, z), rc, 8));
  for (const x of c) for (const y of c) g.push(rod(V(x, y, -a), V(x, y, a), rc, 8));
  g.push(box(W * 0.8, W * 0.8, W * 0.8));
  const grp = new THREE.Group();
  grp.add(mesh(g.slice(0, 12), p.color ? mat(p.color, { metalness: 0.7, roughness: 0.35 }) : ALU()));
  grp.add(mesh(g[12], DARK()));
  return grp;
}

function buildBase(p) {
  const s = p.size, t = 0.012;
  const grp = new THREE.Group();
  grp.add(mesh(box(s, t, s, 0, t / 2, 0), mat('#6b6f75', { metalness: 0.6, roughness: 0.4 })));
  const W = p.width || 0.29;
  const a = W / 2 - 0.02;
  const g = [];
  for (const x of [-a, a]) for (const z of [-a, a]) g.push(rod(V(x, t, z), V(x, 0.15, z), 0.024, 8));
  grp.add(mesh(g, ALU()));
  return grp;
}

function buildDeck(p) {
  const { w, d, h } = p;
  const t = Math.min(0.1, h);
  const grp = new THREE.Group();
  grp.add(mesh(box(w, t, d, 0, h - t / 2, 0), mat(p.color || '#2a2a2a', { roughness: 0.9 })));
  // рамка по ръба
  grp.add(mesh([
    box(w + 0.01, 0.03, 0.01, 0, h - 0.015, d / 2), box(w + 0.01, 0.03, 0.01, 0, h - 0.015, -d / 2),
    box(0.01, 0.03, d, w / 2, h - 0.015, 0), box(0.01, 0.03, d, -w / 2, h - 0.015, 0),
  ], ALU()));
  const legH = h - t;
  if (legH > 0.01) {
    if (p.skirt) {
      const sk = 0.004;
      grp.add(mesh([
        box(w, legH, sk, 0, legH / 2, d / 2 - sk), box(w, legH, sk, 0, legH / 2, -d / 2 + sk),
        box(sk, legH, d, w / 2 - sk, legH / 2, 0), box(sk, legH, d, -w / 2 + sk, legH / 2, 0),
      ], BLACK()));
    }
    const xs = [-w / 2 + 0.06, w / 2 - 0.06];
    const zs = [-d / 2 + 0.06, d / 2 - 0.06];
    if (w > 1.5) xs.push(0);
    if (d > 1.5) zs.push(0);
    const legs = [];
    for (const x of xs) for (const z of zs) legs.push(rod(V(x, 0, z), V(x, legH, z), 0.025, 8));
    grp.add(mesh(legs, mat('#888c92', { metalness: 0.6, roughness: 0.4 })));
  }
  return grp;
}

function buildStairs(p) {
  const n = Math.max(1, Math.ceil(p.h / 0.2));
  const sh = p.h / n, sd = 0.28;
  const g = [];
  for (let i = 0; i < n; i++) {
    const top = sh * (i + 1);
    // стъпало i: по-високите са по-назад (-Z)
    g.push(box(p.w, top, sd, 0, top / 2, (n - 1 - i) * sd - (n * sd) / 2 + sd / 2));
  }
  return mesh(g, mat('#3a3a3a', { roughness: 0.9 }));
}

function buildMovingHead(p) {
  const s = p.size; // обща височина
  const grp = new THREE.Group();
  const bw = s * 0.75, bh = s * 0.3, bd = s * 0.6;
  grp.add(mesh(box(bw, bh, bd, 0, bh / 2, 0), DARK()));
  const yoke = new THREE.Group();
  yoke.userData.isYoke = true;
  yoke.position.y = bh;
  yoke.rotation.y = (p.pan || 0) * DEG;
  const armH = s * 0.62, armT = s * 0.08, span = s * 0.55;
  yoke.add(mesh([
    box(span + armT * 2, armT, bd * 0.6, 0, armT / 2, 0),
    box(armT, armH, bd * 0.5, span / 2 + armT / 2, armH / 2, 0),
    box(armT, armH, bd * 0.5, -span / 2 - armT / 2, armH / 2, 0),
  ], DARK()));
  const head = new THREE.Group();
  head.userData.isHead = true;
  head.position.y = armH * 0.7;
  head.rotation.x = (p.tilt || 0) * DEG;
  const hr = span * 0.45, hl = s * 0.55;
  const cyl = new THREE.CylinderGeometry(hr, hr * 0.85, hl, 20);
  head.add(mesh(cyl, BLACK()));
  const lens = new THREE.CylinderGeometry(hr * 0.8, hr * 0.8, 0.01, 20);
  lens.translate(0, hl / 2 + 0.005, 0);
  head.add(lensMesh(lens, p.beamColor || '#ffffff'));
  if (p.beamLength > 0) {
    const b = beam(p.beamAngle || 15, p.beamLength, p.beamColor || '#ffffff');
    b.position.y = hl / 2 + 0.01;
    head.add(b);
  }
  yoke.add(head);
  grp.add(yoke);
  return grp;
}

function buildPar(p) {
  const s = p.size;
  const grp = new THREE.Group();
  const r = s / 2, L = s * 1.1;
  // скоба (U) – стои на пода, лампата се накланя
  grp.add(mesh([
    box(s * 1.3, 0.02, 0.05, 0, 0.01, 0),
    box(0.02, r + 0.05, 0.05, s * 0.65, (r + 0.05) / 2, 0),
    box(0.02, r + 0.05, 0.05, -s * 0.65, (r + 0.05) / 2, 0),
  ], DARK()));
  const head = new THREE.Group();
  head.userData.isHead = true;
  head.position.y = r + 0.05;
  // по подразбиране сочи към публиката (+Z); наклон нагоре с +
  head.rotation.x = (90 - (p.tilt || 0)) * DEG;
  head.add(mesh(new THREE.CylinderGeometry(r, r * 0.8, L, 20), BLACK()));
  const lens = new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.01, 20);
  lens.translate(0, L / 2 + 0.005, 0);
  head.add(lensMesh(lens, p.beamColor || '#ffffff'));
  if (p.beamLength > 0) {
    const b = beam(p.beamAngle || 25, p.beamLength, p.beamColor || '#ffffff');
    b.position.y = L / 2 + 0.01;
    head.add(b);
  }
  grp.add(head);
  return grp;
}

function buildLedBar(p) {
  const grp = new THREE.Group();
  const inner = new THREE.Group();
  inner.userData.isHead = true;
  inner.position.y = 0.05;
  inner.rotation.x = -(p.tilt || 0) * DEG;
  inner.add(mesh(box(p.w, 0.08, 0.1), DARK()));
  inner.add(lensMesh(box(p.w * 0.95, 0.05, 0.01, 0, 0, 0.051), p.beamColor || '#3fa7ff', 2.5));
  grp.add(inner);
  return grp;
}

function buildBlinder(p) {
  const n = Math.max(1, Math.round(p.cells || 2));
  const cw = 0.22, w = n * cw;
  const grp = new THREE.Group();
  const inner = new THREE.Group();
  inner.userData.isHead = true;
  inner.position.y = 0.13;
  inner.rotation.x = -(p.tilt || 0) * DEG;
  inner.add(mesh(box(w, 0.24, 0.15), DARK()));
  const g = [];
  for (let i = 0; i < n; i++) {
    const c = new THREE.CylinderGeometry(0.085, 0.085, 0.01, 20);
    c.rotateX(Math.PI / 2);
    c.translate(-w / 2 + cw / 2 + i * cw, 0, 0.076);
    g.push(c);
  }
  inner.add(lensMesh(g, p.beamColor || '#ffcf7a'));
  grp.add(inner);
  return grp;
}

function buildLineArray(p) {
  const { w, h, d } = p;
  const n = Math.max(1, Math.round(p.count));
  const grp = new THREE.Group();
  const bodyMat = mat(p.color || '#1b1b1b', { roughness: 0.8 });
  // бъмпер (рамка за окачване) – началото е горе
  grp.add(mesh(box(w * 1.05, 0.06, d, 0, 0.03, 0), mat('#555a60', { metalness: 0.6, roughness: 0.4 })));
  let a = 0;
  const pivot = V(0, 0, d / 2);
  const bodies = [], grilles = [];
  for (let i = 0; i < n; i++) {
    a += (i === 0 ? 0 : (p.splay || 0)) * DEG;
    const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a);
    const center = V(0, -h / 2, -d / 2).applyQuaternion(q).add(pivot);
    const b = box(w, h * 0.98, d); b.applyQuaternion(q); b.translate(center.x, center.y, center.z);
    bodies.push(b);
    const gc = V(0, -h / 2, 0.003).applyQuaternion(q).add(pivot);
    const gr = box(w * 0.94, h * 0.85, 0.01); gr.applyQuaternion(q); gr.translate(gc.x, gc.y, gc.z);
    grilles.push(gr);
    pivot.add(V(0, -h, 0).applyQuaternion(q));
  }
  grp.add(mesh(bodies, bodyMat));
  grp.add(mesh(grilles, GRILLE()));
  return grp;
}

function buildSpeaker(p) {
  const { w, h, d } = p;
  const n = Math.max(1, Math.round(p.stack || 1));
  const y0 = p.standH > 0 ? p.standH : 0;
  const bodies = [], grilles = [];
  for (let i = 0; i < n; i++) {
    bodies.push(box(w, h * 0.995, d, 0, y0 + h * i + h / 2, 0));
    grilles.push(box(w * 0.9, h * 0.88, 0.01, 0, y0 + h * i + h / 2, d / 2 + 0.004));
  }
  const grp = new THREE.Group();
  if (y0 > 0) {
    const legs = [rod(V(0, 0, 0), V(0, y0, 0), 0.025, 8)];
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; legs.push(rod(V(0, Math.min(0.6, y0 * 0.4), 0), V(Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6), 0.015, 6)); }
    grp.add(mesh(legs, mat('#3a3d42', { metalness: 0.5, roughness: 0.5 })));
  }
  grp.add(mesh(bodies, mat(p.color || '#1b1b1b', { roughness: 0.8 })));
  grp.add(mesh(grilles, GRILLE()));
  return grp;
}

function buildWedge(p) {
  const { w, h, d } = p;
  const shape = new THREE.Shape();
  // профил (z, y): висока страна към публиката (+Z), наклонена повърхност към изпълнителя (-Z)
  const pts = [[-d / 2, 0], [d / 2, 0], [d / 2, h], [-d / 2, h * 0.35]];
  shape.moveTo(-pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(-pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-w / 2, 0, 0);
  g.computeVertexNormals();
  const grp = new THREE.Group();
  grp.add(mesh(g, mat('#1b1b1b', { roughness: 0.8 })));
  buildWedgeLabel(p, grp);
  return grp;
}

// Надпис, който винаги гледа към камерата (за stage plot и в 3D)
function labelSprite(lines, h, y, bg = 'rgba(15,18,24,0.85)', color = '#ffffff') {
  const c = textCanvas(lines, { color, bg, font: 56, pad: 18 });
  const t = textTexture(c);
  const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
  m.userData.own = true;
  const sp = new THREE.Sprite(m);
  sp.scale.set(h * c.width / c.height, h, 1);
  sp.position.y = y;
  sp.userData.isLabel = true;
  sp.renderOrder = 15;
  return sp;
}
const chText = (p, two) => p.ch > 0 ? (two ? `${p.ch}+${p.ch + 1}` : String(p.ch)) : '–';

function buildWedgeLabel(p, grp) {
  if (p.mix > 0) grp.add(labelSprite([`MIX ${p.mix}${p.who ? ' · ' + p.who : ''}`], 0.18, p.h + 0.3, 'rgba(120,60,0,0.9)'));
}

function buildMic(p) {
  const grp = new THREE.Group();
  const metal = mat('#2a2d31', { metalness: 0.6, roughness: 0.4 });
  const st = p.stand || 'tall';
  const g = [];
  let tip = V(0, 0.08, 0.15);
  if (st !== 'none') {
    const H = st === 'short' ? 0.35 : st === 'straight' ? 1.5 : 1.0;
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.PI / 6; g.push(rod(V(0, 0.12, 0), V(Math.sin(a) * 0.32, 0, Math.cos(a) * 0.32), 0.008, 5)); }
    g.push(rod(V(0, 0, 0), V(0, H, 0), 0.012, 6));
    if (st === 'straight') tip = V(0, H + 0.08, 0.02);
    else { const end = V(0, H + 0.35, 0.55); g.push(rod(V(0, H, 0).add(V(0, -0.1, -0.12)), end, 0.009, 5)); tip = end; }
  }
  grp.add(mesh(g.length ? g : [box(0.02, 0.02, 0.02)], metal));
  const capsule = new THREE.CapsuleGeometry(0.025, 0.12, 4, 8);
  capsule.rotateX(Math.PI / 2.4); capsule.translate(tip.x, tip.y, tip.z);
  grp.add(mesh(capsule, mat('#111111', { roughness: 0.5 })));
  grp.add(labelSprite([`${chText(p)} ${p.src || ''}`.trim()], 0.16, Math.max(0.5, tip.y + 0.3), 'rgba(0,90,160,0.9)'));
  return grp;
}
function buildDI(p) {
  const grp = new THREE.Group();
  grp.add(mesh(box(p.stereo ? 0.2 : 0.11, 0.06, 0.16, 0, 0.03, 0), mat('#3b5bdb', { roughness: 0.5 })));
  grp.add(labelSprite([`${chText(p, p.stereo)} ${p.src || 'DI'}`.trim()], 0.15, 0.4, 'rgba(0,120,80,0.9)'));
  return grp;
}
const BACKLINE_SIZE = { drums: [2, 1.6, 1.3], gtramp: [0.7, 0.3, 0.6], bassamp: [0.6, 0.45, 1.25], keys: [1.35, 0.5, 1.0], player: [0.6, 0.5, 1.8] };
function buildBackline(p) {
  const grp = new THREE.Group();
  const t = p.type || 'drums';
  const black = mat('#1b1b1b', { roughness: 0.8 }), shell = mat('#7a1f2b', { roughness: 0.35, metalness: 0.2 }), brass = mat('#c9a227', { metalness: 0.8, roughness: 0.3 });
  const cyl = (r, h, x, y, z, rx = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 20); if (rx) g.rotateX(rx); g.translate(x, y, z); return g; };
  if (t === 'drums') {
    grp.add(mesh([cyl(0.28, 0.45, 0, 0.28, 0.35, Math.PI / 2), cyl(0.18, 0.15, -0.35, 0.65, 0.15), cyl(0.15, 0.18, -0.15, 0.85, 0), cyl(0.16, 0.2, 0.2, 0.85, 0), cyl(0.22, 0.4, 0.55, 0.4, 0.15)], shell));
    const stands = [[-0.65, 0.2], [-0.5, -0.4], [0.6, -0.45], [0.75, 0.3]].map(([x, z]) => rod(V(x, 0, z), V(x, 1.15, z), 0.01, 5));
    grp.add(mesh(stands, mat('#888', { metalness: 0.7 })));
    grp.add(mesh([[-0.65, 0.2, 0.18], [-0.5, -0.4, 0.22], [0.6, -0.45, 0.25], [0.75, 0.3, 0.2]].map(([x, z, r]) => cyl(r, 0.01, x, 1.15, z)), brass));
    grp.add(mesh(cyl(0.18, 0.5, 0, 0.25, -0.55), black));
  } else if (t === 'gtramp' || t === 'bassamp') {
    const [w, d, h] = BACKLINE_SIZE[t];
    grp.add(mesh(box(w, h, d, 0, h / 2, 0), black));
    grp.add(mesh(box(w * 0.88, h * (t === 'bassamp' ? 0.7 : 0.6), 0.01, 0, h * (t === 'bassamp' ? 0.38 : 0.35), d / 2 + 0.004), GRILLE()));
  } else if (t === 'keys') {
    grp.add(mesh([rod(V(-0.5, 0, -0.2), V(0.5, 0.85, 0.2), 0.015), rod(V(0.5, 0, -0.2), V(-0.5, 0.85, 0.2), 0.015), rod(V(-0.5, 0, 0.2), V(0.5, 0.85, -0.2), 0.015), rod(V(0.5, 0, 0.2), V(-0.5, 0.85, -0.2), 0.015)], DARK()));
    grp.add(mesh(box(1.3, 0.12, 0.35, 0, 0.92, 0), black));
    grp.add(mesh(box(1.2, 0.02, 0.15, 0, 0.99, 0.08), mat('#f2f2f2', { roughness: 0.4 })));
  } else {
    grp.add(buildPerson({ height: 1.78 }));
  }
  if (p.label) grp.add(labelSprite([p.label], 0.2, (BACKLINE_SIZE[t]?.[2] || 1.5) + 0.35));
  return grp;
}
function buildBarrier(p) {
  const n = Math.max(1, Math.round(p.len || 1)), h = p.h || 1.2;
  const g = [];
  for (let i = 0; i < n; i++) {
    const x0 = -n / 2 + i, x1 = x0 + 1;
    g.push(rod(V(x0 + 0.02, 0, 0), V(x0 + 0.02, h, 0), 0.02, 6), rod(V(x0 + 0.02, h, 0), V(x1 - 0.02, h, 0), 0.02, 6), rod(V(x0 + 0.02, 0.12, 0), V(x1 - 0.02, 0.12, 0), 0.015, 6));
    for (let k = 1; k < 9; k++) g.push(rod(V(x0 + k * 0.11, 0.12, 0), V(x0 + k * 0.11, h, 0), 0.008, 4));
    g.push(rod(V(x0 + 0.02, h, 0), V(x0 + 0.02, 0, 0.55), 0.02, 6));
    g.push(box(0.98, 0.01, 0.55, x0 + 0.5, 0.005, 0.3));
  }
  return mesh(g.map((x) => x.index ? x.toNonIndexed() : x), mat('#9ea3a8', { metalness: 0.6, roughness: 0.4 }));
}
function buildFence(p) {
  const L = p.len || 3.5, h = p.h || 2;
  const n = Math.max(1, Math.ceil(L / 3.5)), pw = L / n;
  const grp = new THREE.Group();
  const frame = [], feet = [];
  for (let i = 0; i < n; i++) {
    const x0 = -L / 2 + i * pw;
    frame.push(rod(V(x0, 0.1, 0), V(x0, h, 0), 0.02, 6), rod(V(x0 + pw, 0.1, 0), V(x0 + pw, h, 0), 0.02, 6), rod(V(x0, h, 0), V(x0 + pw, h, 0), 0.02, 6), rod(V(x0, 0.12, 0), V(x0 + pw, 0.12, 0), 0.02, 6));
    feet.push(box(0.65, 0.12, 0.2, x0, 0.06, 0));
  }
  feet.push(box(0.65, 0.12, 0.2, L / 2, 0.06, 0));
  grp.add(mesh(frame, mat('#b7bcc2', { metalness: 0.6, roughness: 0.4 })));
  grp.add(mesh(feet, mat('#8a8a85', { roughness: 0.9 })));
  const panel = new THREE.PlaneGeometry(L, h - 0.15); panel.translate(0, 0.12 + (h - 0.15) / 2, 0);
  grp.add(mesh(panel, p.banner ? mat(p.color || '#1b4d8a', { side: THREE.DoubleSide, roughness: 0.9 }) : mat('#c8ccd0', { transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })));
  return grp;
}
function buildTent(p) {
  const { w, d } = p, h = p.h || 2.5, pk = p.peak ?? 1.2;
  const grp = new THREE.Group();
  const legs = [];
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) legs.push(rod(V(x, 0, z), V(x, h, z), 0.035, 6));
  for (let x = -w / 2 + 3; x < w / 2 - 0.5; x += 3) for (const z of [-d / 2, d / 2]) legs.push(rod(V(x, 0, z), V(x, h, z), 0.035, 6));
  grp.add(mesh(legs, mat('#c9cdd2', { metalness: 0.6, roughness: 0.4 })));
  const cloth = mat(p.color || '#f4f4f2', { roughness: 0.9, side: THREE.DoubleSide });
  const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true);
  roof.rotateY(Math.PI / 4); roof.scale(w, Math.max(0.05, pk), d); roof.translate(0, h + Math.max(0.05, pk) / 2, 0);
  grp.add(mesh(roof, cloth));
  if (p.walls) {
    const wall = mat(p.color || '#f4f4f2', { transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false });
    const g = [];
    const a = new THREE.PlaneGeometry(w, h); a.translate(0, h / 2, -d / 2); g.push(a);
    const b = new THREE.PlaneGeometry(d, h); b.rotateY(Math.PI / 2); b.translate(-w / 2, h / 2, 0); g.push(b);
    const c = b.clone(); c.translate(w, 0, 0); g.push(c);
    grp.add(mesh(g, wall));
  }
  if (p.label) grp.add(labelSprite([p.label], 0.4, h + pk + 0.5));
  return grp;
}
export function generatorSize(kva) {
  const k = kva || 60;
  return { w: Math.min(6, 1.4 + k / 120), d: Math.min(2.4, 0.8 + k / 400), h: Math.min(2.6, 1.1 + k / 500) };
}
function buildGenerator(p) {
  const { w, d, h } = generatorSize(p.kva);
  const grp = new THREE.Group();
  grp.add(mesh(box(w, h, d, 0, h / 2 + 0.1, 0), mat(p.color || '#d9b23a', { roughness: 0.6 })));
  grp.add(mesh(box(w * 1.02, 0.1, d * 1.02, 0, 0.05, 0), DARK()));
  grp.add(mesh(box(w * 0.3, h * 0.4, 0.01, -w * 0.3, h * 0.55, d / 2 + 0.005), GRILLE()));
  grp.add(labelSprite([`Агрегат ${p.kva || 60} kVA`], 0.3, h + 0.6, 'rgba(110,80,0,0.9)'));
  return grp;
}
function buildToilet(p) {
  const n = Math.max(1, Math.round(p.count || 1)), cw = 1.15;
  const g = [], roofs = [];
  for (let i = 0; i < n; i++) {
    const x = -n * cw / 2 + cw / 2 + i * cw;
    g.push(box(1.1, 2.2, 1.2, x, 1.1, 0));
    roofs.push(box(1.12, 0.08, 1.22, x, 2.24, 0));
  }
  const grp = new THREE.Group();
  grp.add(mesh(g, mat(p.color || '#2f6fb3', { roughness: 0.6 })));
  grp.add(mesh(roofs, mat('#e8e8e8', { roughness: 0.6 })));
  grp.add(labelSprite(['WC'], 0.35, 2.7));
  return grp;
}
function buildBar(p) {
  const { w, d } = p;
  const grp = new THREE.Group();
  grp.add(mesh(box(w, 1.05, d, 0, 0.525, 0), mat(p.color || '#5a3d26', { roughness: 0.7 })));
  grp.add(mesh(box(w + 0.1, 0.05, d + 0.15, 0, 1.075, 0.05), mat('#2a2a2a', { roughness: 0.3 })));
  grp.add(mesh(box(w, 1.8, 0.4, 0, 0.9, -d / 2 - 1.2), mat('#3b2a1c', { roughness: 0.8 })));
  if (p.label) grp.add(labelSprite([p.label], 0.35, 2.3));
  return grp;
}

function buildDesk(p) {
  const { w, d } = p;
  const th = 0.75;
  const grp = new THREE.Group();
  grp.add(mesh(box(w, 0.04, d, 0, th - 0.02, 0), mat('#4a4036', { roughness: 0.8 })));
  const legs = [];
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) legs.push(rod(V(x, 0, z), V(x, th - 0.04, z), 0.02, 8));
  grp.add(mesh(legs, DARK()));
  if (p.console) {
    const cw = w * 0.8, cd = d * 0.8;
    const shape = new THREE.Shape();
    shape.moveTo(cd / 2, 0); shape.lineTo(-cd / 2, 0); shape.lineTo(-cd / 2, 0.18); shape.lineTo(cd / 2, 0.06);
    const g = new THREE.ExtrudeGeometry(shape, { depth: cw, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(-cw / 2, th, 0); g.computeVertexNormals();
    grp.add(mesh(g, mat('#26292d', { roughness: 0.5 })));
  }
  return grp;
}

function buildScreen(p) {
  const { w, h } = p;
  const grp = new THREE.Group();
  grp.add(mesh(box(w, h, 0.1, 0, h / 2, 0), BLACK()));
  const face = mesh(box(w * 0.99, h * 0.99, 0.01, 0, h / 2, 0.051), emissive(p.color || '#2b6cff', 0.9));
  face.userData.isScreen = true;
  grp.add(face);
  return grp;
}

function buildBox(p) {
  return mesh(box(p.w, p.h, p.d, 0, p.h / 2, 0), mat(p.color || '#7a7f87'));
}

function buildCurtain(p) {
  const { w, h } = p;
  const folds = Math.max(4, Math.round(w * 6));
  const g = new THREE.PlaneGeometry(w, h, folds * 4, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin((x / w) * folds * Math.PI * 2) * 0.05);
  }
  g.translate(0, h / 2, 0);
  g.computeVertexNormals();
  const m = mesh(g, mat(p.color || '#111111', { roughness: 1, side: THREE.DoubleSide }));
  return m;
}

function buildPerson(p) {
  const H = p.height || 1.8;
  const s = H / 1.8;
  const m = mat('#d08a4a', { roughness: 0.8 });
  const g = [];
  const legs = (x) => { const c = new THREE.CapsuleGeometry(0.07 * s, 0.75 * s, 4, 8); c.translate(x, 0.45 * s, 0); return c; };
  g.push(legs(-0.1 * s), legs(0.1 * s));
  const torso = new THREE.CapsuleGeometry(0.17 * s, 0.45 * s, 4, 10); torso.translate(0, 1.15 * s, 0); g.push(torso);
  const head = new THREE.SphereGeometry(0.11 * s, 16, 12); head.translate(0, 1.67 * s, 0); g.push(head);
  const arm = (x) => { const c = new THREE.CapsuleGeometry(0.05 * s, 0.55 * s, 4, 8); c.translate(x, 1.1 * s, 0); return c; };
  g.push(arm(-0.25 * s), arm(0.25 * s));
  return mesh(g.map((x) => x.toNonIndexed()), m);
}


// ---------- Място, зони, бележки, кабели ----------
function ownMat(opts) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.userData.own = true;
  return m;
}
export function textCanvas(lines, { color = '#ffffff', bg = null, font = 64, pad = 24, bold = true } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const f = `${bold ? 'bold ' : ''}${font}px -apple-system, system-ui, sans-serif`;
  ctx.font = f;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
  const lh = font * 1.2;
  c.width = Math.min(2048, Math.ceil(w)); c.height = Math.ceil(lines.length * lh + pad * 2);
  ctx.font = f;
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, c.width / 2, pad + lh * (i + 0.5)));
  return c;
}
function textTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function wallMat(color = '#9aa6b5') {
  return mat(color, { transparent: true, opacity: 0.28, depthWrite: false, roughness: 1, side: THREE.DoubleSide });
}

function buildRoom(p) {
  const { w, d, h } = p;
  const grp = new THREE.Group();
  const floor = mesh(box(w, 0.02, d, 0, 0.01, 0), mat(p.color || '#55606c', { roughness: 1 }));
  floor.castShadow = false;
  grp.add(floor);
  const t = 0.15;
  if (h > 0) {
    const walls = [box(w + 2 * t, h, t, 0, h / 2, -d / 2 - t / 2), box(t, h, d, -w / 2 - t / 2, h / 2, 0), box(t, h, d, w / 2 + t / 2, h / 2, 0)];
    if (p.front) walls.push(box(w + 2 * t, h, t, 0, h / 2, d / 2 + t / 2));
    const wm = new THREE.Mesh(mergeGeometries(walls), wallMat());
    wm.renderOrder = 5;
    grp.add(wm);
    // ръб на тавана
    const e = 0.03, edges = [];
    for (const z of [-d / 2, d / 2]) edges.push(rod(V(-w / 2, h, z), V(w / 2, h, z), e, 6));
    for (const x of [-w / 2, w / 2]) edges.push(rod(V(x, h, -d / 2), V(x, h, d / 2), e, 6));
    grp.add(mesh(edges, mat('#c7d0db')));
  } else {
    const e = 0.04, edges = [];
    for (const z of [-d / 2, d / 2]) edges.push(rod(V(-w / 2, 0.03, z), V(w / 2, 0.03, z), e, 6));
    for (const x of [-w / 2, w / 2]) edges.push(rod(V(x, 0.03, -d / 2), V(x, 0.03, d / 2), e, 6));
    grp.add(mesh(edges, mat('#ffd400')));
  }
  return grp;
}

function buildOutline(p) {
  const pts = (p.pts || []).map(([x, z]) => V(x, 0, z));
  const grp = new THREE.Group();
  if (pts.length < 2) { grp.add(mesh(box(0.2, 0.02, 0.2), mat('#ffd400'))); return grp; }
  const closed = p.closed && pts.length > 2;
  if (closed) {
    const shape = new THREE.Shape(pts.map((v) => new THREE.Vector2(v.x, -v.z)));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.01, 0);
    const f = new THREE.Mesh(g, mat(p.color || '#55606c', { roughness: 1, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    f.receiveShadow = true;
    grp.add(f);
  }
  const segs = [];
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) segs.push([pts[i], pts[(i + 1) % pts.length]]);
  grp.add(mesh(segs.map(([a, b]) => rod(a.clone().setY(0.03), b.clone().setY(0.03), 0.04, 6)), mat('#ffd400')));
  grp.add(mesh(pts.map((v) => { const g = new THREE.SphereGeometry(0.08, 10, 8); g.translate(v.x, 0.05, v.z); return g; }), mat('#ff8a00')));
  // точката, от която е мерено (началото на обекта)
  const st = new THREE.CylinderGeometry(0.25, 0.25, 0.02, 20); st.translate(0, 0.02, 0);
  grp.add(mesh(st, mat('#3fa7ff', { emissive: '#3fa7ff', emissiveIntensity: 0.4 })));
  if (p.h > 0) {
    const walls = segs.map(([a, b]) => {
      const len = a.distanceTo(b);
      const g = new THREE.BoxGeometry(len, p.h, 0.1);
      g.rotateY(-Math.atan2(b.z - a.z, b.x - a.x));
      g.translate((a.x + b.x) / 2, p.h / 2, (a.z + b.z) / 2);
      return g;
    });
    const wm = new THREE.Mesh(mergeGeometries(walls), wallMat());
    wm.renderOrder = 5;
    grp.add(wm);
  }
  return grp;
}

function buildColumn(p) {
  const g = p.shape === 'square' ? box(p.size, p.h, p.size, 0, p.h / 2, 0)
    : (() => { const c = new THREE.CylinderGeometry(p.size / 2, p.size / 2, p.h, 20); c.translate(0, p.h / 2, 0); return c; })();
  return mesh(g, mat('#a7aeb7', { roughness: 0.9 }));
}

function buildDoor(p) {
  const { w, h } = p;
  const grp = new THREE.Group();
  const f = 0.06;
  grp.add(mesh([box(f, h, f, -w / 2, h / 2, 0), box(f, h, f, w / 2, h / 2, 0), box(w + f, f, f, 0, h, 0)], mat('#22c55e', { emissive: '#22c55e', emissiveIntensity: 0.4 })));
  const fill = new THREE.Mesh(box(w, h, 0.01, 0, h / 2, 0), mat('#22c55e', { transparent: true, opacity: 0.18, depthWrite: false }));
  grp.add(fill);
  if (p.label) grp.add(signMesh(p.label, 0.25, '#22c55e', h + 0.3));
  return grp;
}

function buildTree(p) {
  const grp = new THREE.Group();
  const trunkH = p.h * 0.4;
  const tr = new THREE.CylinderGeometry(0.12, 0.18, trunkH, 10); tr.translate(0, trunkH / 2, 0);
  grp.add(mesh(tr, mat('#6b4a2b', { roughness: 1 })));
  const cr = new THREE.SphereGeometry(p.crown / 2, 16, 12);
  cr.scale(1, (p.h - trunkH) / p.crown, 1);
  cr.translate(0, trunkH + (p.h - trunkH) / 2, 0);
  grp.add(mesh(cr, mat('#2f7a3b', { roughness: 1 })));
  return grp;
}

function signMesh(text, size, color, y, flat = false) {
  const lines = String(text || '').split('\n').filter(Boolean);
  if (!lines.length) lines.push(' ');
  const c = textCanvas(lines, { color, bg: 'rgba(15,17,20,0.85)', font: 72 });
  const tex = textTexture(c);
  const hh = size * lines.length * 1.2 + size * 0.66, ww = hh * c.width / c.height;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), ownMat({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.9, transparent: true, side: THREE.DoubleSide, roughness: 1 }));
  if (flat) { m.rotation.x = -Math.PI / 2; m.position.y = 0.02; }
  else m.position.y = y + hh / 2;
  m.userData.isLabel = true;
  return m;
}

function buildNote(p) {
  const grp = new THREE.Group();
  const color = p.color || '#ffd400';
  if (p.flat) { grp.add(signMesh(p.text, p.size, color, 0, true)); return grp; }
  const pole = p.pole || 0;
  if (pole > 0) grp.add(mesh(rod(V(0, 0, 0), V(0, pole, 0), 0.02, 8), mat('#888c92')));
  grp.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 16), mat('#888c92')));
  grp.add(signMesh(p.text, p.size, color, pole));
  return grp;
}

export function zonePeople(p) { return Math.round(p.w * p.d * (p.density || 0)); }
function buildZone(p) {
  const grp = new THREE.Group();
  const color = p.color || '#3fa7ff';
  const g = new THREE.PlaneGeometry(p.w, p.d); g.rotateX(-Math.PI / 2); g.translate(0, 0.015, 0);
  const area = new THREE.Mesh(g, mat(color, { transparent: true, opacity: 0.25, depthWrite: false, roughness: 1 }));
  area.receiveShadow = true;
  grp.add(area);
  const e = 0.03, edges = [], w = p.w / 2, d = p.d / 2;
  edges.push(rod(V(-w, 0.02, -d), V(w, 0.02, -d), e, 6), rod(V(-w, 0.02, d), V(w, 0.02, d), e, 6), rod(V(-w, 0.02, -d), V(-w, 0.02, d), e, 6), rod(V(w, 0.02, -d), V(w, 0.02, d), e, 6));
  grp.add(mesh(edges, mat(color)));
  const lines = [p.label || 'Публика', `≈ ${zonePeople(p)} души · ${+(p.w * p.d).toFixed(1)} м²`];
  const c = textCanvas(lines, { color: '#ffffff', font: 64 });
  const tex = textTexture(c);
  const tw = Math.min(p.w * 0.9, p.d * 0.9 * c.width / c.height);
  const th = tw * c.height / c.width;
  const lg = new THREE.PlaneGeometry(tw, th); lg.rotateX(-Math.PI / 2); lg.translate(0, 0.025, 0);
  const lbl = new THREE.Mesh(lg, ownMat({ map: tex, transparent: true, depthWrite: false, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.6, roughness: 1 }));
  lbl.userData.isLabel = true;
  grp.add(lbl);
  if (p.crowd) grp.add(buildCrowd(p));
  return grp;
}

// Публика: много фигури с една заявка за рисуване (InstancedMesh)
let crowdGeo = null;
function personGeo() {
  if (crowdGeo) return crowdGeo;
  const body = new THREE.CylinderGeometry(0.16, 0.13, 1.0, 7); body.translate(0, 0.95, 0);
  const legs = new THREE.CylinderGeometry(0.13, 0.1, 0.5, 7); legs.translate(0, 0.25, 0);
  const head = new THREE.SphereGeometry(0.11, 8, 6); head.translate(0, 1.6, 0);
  crowdGeo = mergeGeometries([body.toNonIndexed(), legs.toNonIndexed(), head.toNonIndexed()]);
  return crowdGeo;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const CROWD_COLORS = ['#2b2f3a', '#3b4252', '#1f2430', '#6b2d2d', '#2d4a6b', '#4a4a4a', '#7a6a55', '#d9d9d9', '#2e5a3a', '#8a3b5c', '#b88a2e'];
function buildCrowd(p) {
  const n = Math.min(1500, zonePeople(p));
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  m.userData.own = true;
  const im = new THREE.InstancedMesh(personGeo().clone(), m, Math.max(1, n));
  im.userData.isCrowd = true;
  im.castShadow = true;
  const r = rng(Math.round(p.w * 1000 + p.d * 7 + n));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), c = new THREE.Color();
  const cols = Math.max(1, Math.round(Math.sqrt(n * p.w / p.d))), rows = Math.max(1, Math.ceil(n / cols));
  for (let i = 0; i < n; i++) {
    const cx = i % cols, cz = Math.floor(i / cols);
    pos.set(-p.w / 2 + (cx + 0.5 + (r() - 0.5) * 0.8) * (p.w / cols), 0, -p.d / 2 + (cz + 0.5 + (r() - 0.5) * 0.8) * (p.d / rows));
    const s = 0.9 + r() * 0.15;
    sc.set(s, s, s);
    q.setFromAxisAngle(UP, (r() - 0.5) * 0.8);
    im.setMatrixAt(i, M.compose(pos, q, sc));
    im.setColorAt(i, c.set(CROWD_COLORS[Math.floor(r() * CROWD_COLORS.length)]));
  }
  if (!n) im.count = 0;
  return im;
}

export function cableLength(p) {
  const pts = p.pts || [];
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  return L * (1 + (p.extra || 0) / 100);
}
function buildCable(p) {
  const pts = (p.pts || []).map((a) => V(a[0], a[1] + 0.02, a[2]));
  const grp = new THREE.Group();
  if (pts.length < 2) return grp;
  const color = p.color || '#ff3b6b';
  const segs = [];
  for (let i = 1; i < pts.length; i++) segs.push(rod(pts[i - 1], pts[i], 0.02, 6));
  grp.add(mesh(segs, mat(color, { emissive: color, emissiveIntensity: 0.35 })));
  grp.add(mesh(pts.map((v) => { const g = new THREE.SphereGeometry(0.05, 8, 6); g.translate(v.x, v.y, v.z); return g; }), mat(color)));
  return grp;
}

const BUILDERS = {
  truss: buildTruss, cube: buildCube, base: buildBase, deck: buildDeck, stairs: buildStairs,
  movinghead: buildMovingHead, par: buildPar, ledbar: buildLedBar, blinder: buildBlinder,
  linearray: buildLineArray, speaker: buildSpeaker, wedge: buildWedge, desk: buildDesk,
  screen: buildScreen, box: buildBox, curtain: buildCurtain, person: buildPerson,
  room: buildRoom, outline: buildOutline, column: buildColumn, door: buildDoor, tree: buildTree,
  zone: buildZone, note: buildNote, cable: buildCable,
  mic: buildMic, di: buildDI, backline: buildBackline, barrier: buildBarrier, fence: buildFence,
  tent: buildTent, generator: buildGenerator, toilet: buildToilet, bar: buildBar,
};

// Консумация по подразбиране (W) – ако не е въведена ръчно
export function defaultWatt(kind, p = {}) {
  switch (kind) {
    case 'movinghead': return (p.size || 0.5) >= 0.6 ? 600 : 450;
    case 'par': return 150;
    case 'ledbar': return Math.round(100 * (p.w || 1));
    case 'blinder': return 650 * Math.round(p.cells || 2);
    case 'linearray': return 800 * Math.round(p.count || 1);
    case 'speaker': return (p.disp > 0 ? 600 : 1200) * Math.round(p.stack || 1);
    case 'wedge': return 400;
    case 'screen': return Math.round(400 * (p.w || 1) * (p.h || 1));
    case 'desk': return p.console ? 400 : 0;
    case 'backline': return { gtramp: 300, bassamp: 600, keys: 200 }[p.type] || 0;
    case 'bar': return 3000;
    default: return 0;
  }
}
export const POWER_KINDS = new Set(['movinghead', 'par', 'ledbar', 'blinder', 'linearray', 'speaker', 'wedge', 'screen', 'desk', 'backline', 'bar', 'box']);

export function buildObject(kind, params) {
  const fn = BUILDERS[kind] || buildBox;
  const obj = fn(params);
  const root = new THREE.Group();
  root.add(obj);
  return root;
}

// Колко да се отмести „Продължи“ по локалната ос X
export function extentX(kind, p) {
  switch (kind) {
    case 'truss': return p.length;
    case 'cube': return p.width;
    case 'base': return p.size;
    case 'deck': case 'stairs': case 'speaker': case 'wedge': case 'desk':
    case 'screen': case 'box': case 'curtain': case 'linearray': case 'ledbar': return p.w;
    case 'blinder': return Math.round(p.cells || 2) * 0.22;
    case 'person': return 0.7;
    case 'room': case 'zone': case 'door': return p.w;
    case 'column': return p.size;
    case 'barrier': return Math.max(1, Math.round(p.len || 1));
    case 'fence': return p.len;
    case 'tent': case 'bar': return p.w;
    case 'generator': return generatorSize(p.kva).w;
    case 'toilet': return Math.max(1, Math.round(p.count || 1)) * 1.15;
    case 'backline': return (BACKLINE_SIZE[p.type] || [0.6])[0];
    case 'mic': return 0.6;
    default: return 0.5;
  }
}

// Начална височина при добавяне
export function defaultY(kind, p) {
  if (kind === 'truss' || kind === 'cube') return p.width / 2;
  if (kind === 'linearray') return 7;
  return 0;
}

// ---------- Каталог по подразбиране ----------
const T29 = 0.29, T39 = 0.39;
const truss = (len, w, profile = 'square') => ({ kind: 'truss', params: { length: len, width: w, profile, color: '' } });
const beamDefaults = { beamLength: 6 };

export const CATEGORIES = [
  ['truss', 'Ферми'], ['stage', 'Подиуми'], ['light', 'Осветление'],
  ['sound', 'Звук'], ['band', 'Група / канали'], ['video', 'Видео / декор'], ['outdoor', 'Открито събитие'], ['venue', 'Място / зони'], ['other', 'Други'],
];

// категории, които са „мястото“, а не техника (не влизат в списъка с техника и в AR по подразбиране)
export const VENUE_KINDS = new Set(['room', 'outline', 'column', 'door', 'tree', 'zone']);
export const LIGHT_KINDS = new Set(['movinghead', 'par', 'ledbar', 'blinder']);
export const HANGABLE_KINDS = new Set(['movinghead', 'par', 'ledbar', 'blinder', 'linearray', 'speaker', 'screen']);

export function trussName(w, len, profile = 'square') {
  const kind = profile === 'triangle' ? 'Триъгълна' : profile === 'ladder' ? 'Плоска' : 'Квадратна';
  return `${kind} ферма ${Math.round(w * 100)} см – ${+len.toFixed(2)} м`;
}

export const DEFAULT_CATALOG = [
  ...[0.5, 1, 1.5, 2, 2.5, 3].map((l) => ({ id: `t29-${l}`, cat: 'truss', name: `Квадратна ферма 29 см – ${l} м`, ...truss(l, T29) })),
  ...[1, 2, 3].map((l) => ({ id: `t39-${l}`, cat: 'truss', name: `Квадратна ферма 39 см – ${l} м`, ...truss(l, T39) })),
  ...[2, 3].map((l) => ({ id: `tri29-${l}`, cat: 'truss', name: `Триъгълна ферма 29 см – ${l} м`, ...truss(l, T29, 'triangle') })),
  { id: 'cube29', cat: 'truss', name: 'Куб/ъгъл 29 см', kind: 'cube', params: { width: T29, color: '' } },
  { id: 'cube39', cat: 'truss', name: 'Куб/ъгъл 39 см', kind: 'cube', params: { width: T39, color: '' } },
  { id: 'base80', cat: 'truss', name: 'Основа 80×80 см', kind: 'base', params: { size: 0.8, width: T29 } },

  ...[0.2, 0.25, 0.4, 0.5, 0.6, 0.8, 1.0, 1.2].map((h) => ({ id: `deck21-${h}`, cat: 'stage', name: `Подиум 2×1 м, h=${h} м`, kind: 'deck', params: { w: 2, d: 1, h, skirt: true, color: '#2a2a2a' } })),
  { id: 'deck11', cat: 'stage', name: 'Подиум 1×1 м, h=0.6 м', kind: 'deck', params: { w: 1, d: 1, h: 0.6, skirt: true, color: '#2a2a2a' } },
  { id: 'riser', cat: 'stage', name: 'Барабанен райзър 2×2 м, h=0.4', kind: 'deck', params: { w: 2, d: 2, h: 0.4, skirt: true, color: '#2a2a2a' } },
  { id: 'stairs', cat: 'stage', name: 'Стълби h=1.0 м', kind: 'stairs', params: { w: 1, h: 1.0 } },

  { id: 'mh-spot', cat: 'light', name: 'Moving head Spot', kind: 'movinghead', params: { size: 0.65, pan: 0, tilt: 0, beamAngle: 18, beamColor: '#ffffff', ...beamDefaults } },
  { id: 'mh-wash', cat: 'light', name: 'Moving head Wash', kind: 'movinghead', params: { size: 0.5, pan: 0, tilt: 0, beamAngle: 35, beamColor: '#8fb8ff', ...beamDefaults } },
  { id: 'mh-beam', cat: 'light', name: 'Moving head Beam', kind: 'movinghead', params: { size: 0.55, pan: 0, tilt: 0, beamAngle: 3, beamColor: '#ffffff', beamLength: 12 } },
  { id: 'par', cat: 'light', name: 'LED PAR', kind: 'par', params: { size: 0.25, tilt: 30, beamAngle: 25, beamColor: '#ff4fa3', ...beamDefaults } },
  { id: 'ledbar', cat: 'light', name: 'LED бар 1 м', kind: 'ledbar', params: { w: 1, tilt: 30, beamColor: '#3fa7ff' } },
  { id: 'blinder2', cat: 'light', name: 'Блиндер 2-клетъчен', kind: 'blinder', params: { cells: 2, tilt: 0 } },
  { id: 'blinder4', cat: 'light', name: 'Блиндер 4-клетъчен', kind: 'blinder', params: { cells: 4, tilt: 0 } },

  { id: 'la-big', cat: 'sound', name: 'Line array (голям) ×8', kind: 'linearray', params: { count: 8, w: 1.05, h: 0.36, d: 0.6, splay: 2, color: '#1b1b1b', disp: 90, throw: 40, role: 'main', spl: 142 } },
  { id: 'la-small', cat: 'sound', name: 'Line array (малък) ×6', kind: 'linearray', params: { count: 6, w: 0.7, h: 0.25, d: 0.45, splay: 3, color: '#1b1b1b', disp: 100, throw: 25, role: 'main', spl: 135 } },
  { id: 'top12', cat: 'sound', name: 'Тонколона 12"', kind: 'speaker', params: { w: 0.38, h: 0.6, d: 0.38, stack: 1, color: '#1b1b1b', disp: 90, throw: 15, role: 'main', spl: 128, standH: 0 } },
  { id: 'top15', cat: 'sound', name: 'Тонколона 15"', kind: 'speaker', params: { w: 0.45, h: 0.72, d: 0.45, stack: 1, color: '#1b1b1b', disp: 90, throw: 20, role: 'main', spl: 131, standH: 0 } },
  { id: 'sub18', cat: 'sound', name: 'Субуфер 18"', kind: 'speaker', params: { w: 0.6, h: 0.55, d: 0.75, stack: 1, color: '#1b1b1b', disp: 0, throw: 0, role: 'other', spl: 0, standH: 0 } },
  { id: 'sub218', cat: 'sound', name: 'Субуфер 2×18"', kind: 'speaker', params: { w: 1.1, h: 0.55, d: 0.8, stack: 1, color: '#1b1b1b', disp: 0, throw: 0, role: 'other', spl: 0, standH: 0 } },
  { id: 'delay-tower', cat: 'sound', name: 'Delay тонколона на стойка 4 м', kind: 'speaker', params: { w: 0.45, h: 0.72, d: 0.45, stack: 1, color: '#1b1b1b', disp: 90, throw: 25, role: 'delay', spl: 131, standH: 4 } },
  { id: 'frontfill', cat: 'sound', name: 'Front fill (малка колона)', kind: 'speaker', params: { w: 0.3, h: 0.2, d: 0.25, stack: 1, color: '#1b1b1b', disp: 100, throw: 8, role: 'fill', spl: 118, standH: 0 } },
  { id: 'wedge12', cat: 'sound', name: 'Монитор wedge 12"', kind: 'wedge', params: { w: 0.55, h: 0.35, d: 0.45, mix: 0, who: '' } },

  { id: 'mic-tall', cat: 'band', name: 'Микрофон на висока стойка', kind: 'mic', params: { ch: 0, src: 'Вокал', mic: 'SM58', stand: 'straight', p48: false, note: '' } },
  { id: 'mic-boom', cat: 'band', name: 'Микрофон на стойка с рамо', kind: 'mic', params: { ch: 0, src: 'Китара', mic: 'SM57', stand: 'tall', p48: false, note: '' } },
  { id: 'mic-short', cat: 'band', name: 'Микрофон на ниска стойка', kind: 'mic', params: { ch: 0, src: 'Kick', mic: 'Beta 52', stand: 'short', p48: false, note: '' } },
  { id: 'mic-clip', cat: 'band', name: 'Микрофон с клипс', kind: 'mic', params: { ch: 0, src: 'Tom', mic: 'e604', stand: 'none', p48: false, note: '' } },
  { id: 'di', cat: 'band', name: 'DI кутия', kind: 'di', params: { ch: 0, src: 'Бас', stereo: false, p48: true, note: '' } },
  { id: 'di-st', cat: 'band', name: 'DI стерео', kind: 'di', params: { ch: 0, src: 'Клавир', stereo: true, p48: true, note: '' } },
  { id: 'drums', cat: 'band', name: 'Барабани', kind: 'backline', params: { type: 'drums', label: 'Барабани' } },
  { id: 'gtramp', cat: 'band', name: 'Китарен усилвател', kind: 'backline', params: { type: 'gtramp', label: '' } },
  { id: 'bassamp', cat: 'band', name: 'Бас усилвател', kind: 'backline', params: { type: 'bassamp', label: '' } },
  { id: 'keys', cat: 'band', name: 'Клавир на стойка', kind: 'backline', params: { type: 'keys', label: '' } },
  { id: 'player', cat: 'band', name: 'Музикант', kind: 'backline', params: { type: 'player', label: 'Вокал' } },

  { id: 'barrier10', cat: 'outdoor', name: 'Барикада пред сцената 10 м', kind: 'barrier', params: { len: 10, h: 1.2 } },
  { id: 'fence35', cat: 'outdoor', name: 'Ограда паната 3.5 м', kind: 'fence', params: { len: 3.5, h: 2, banner: false, color: '#1b4d8a' } },
  { id: 'fence35b', cat: 'outdoor', name: 'Ограда с банер 3.5 м', kind: 'fence', params: { len: 3.5, h: 2, banner: true, color: '#1b4d8a' } },
  { id: 'tent33', cat: 'outdoor', name: 'Шатра 3×3 м (FOH)', kind: 'tent', params: { w: 3, d: 3, h: 2.2, peak: 0.9, walls: false, color: '#f4f4f2', label: '' } },
  { id: 'tent66', cat: 'outdoor', name: 'Шатра 6×6 м', kind: 'tent', params: { w: 6, d: 6, h: 2.5, peak: 1.5, walls: true, color: '#f4f4f2', label: '' } },
  { id: 'tent126', cat: 'outdoor', name: 'Шатра 12×6 м', kind: 'tent', params: { w: 12, d: 6, h: 2.6, peak: 1.6, walls: true, color: '#f4f4f2', label: '' } },
  { id: 'gen60', cat: 'outdoor', name: 'Агрегат 60 kVA', kind: 'generator', params: { kva: 60, color: '#d9b23a' } },
  { id: 'gen150', cat: 'outdoor', name: 'Агрегат 150 kVA', kind: 'generator', params: { kva: 150, color: '#d9b23a' } },
  { id: 'wc4', cat: 'outdoor', name: 'Тоалетни ×4', kind: 'toilet', params: { count: 4, color: '#2f6fb3' } },
  { id: 'bar4', cat: 'outdoor', name: 'Бар 4 м', kind: 'bar', params: { w: 4, d: 0.8, label: 'BAR', color: '#5a3d26' } },
  { id: 'foh', cat: 'sound', name: 'FOH маса с пулт', kind: 'desk', params: { w: 1.8, d: 0.9, console: true } },

  { id: 'led3x2', cat: 'video', name: 'LED екран 3×2 м', kind: 'screen', params: { w: 3, h: 2, color: '#2b6cff' } },
  { id: 'led5x3', cat: 'video', name: 'LED екран 5×3 м', kind: 'screen', params: { w: 5, h: 3, color: '#2b6cff' } },
  { id: 'curtain', cat: 'video', name: 'Черна завеса 6×4 м', kind: 'curtain', params: { w: 6, h: 4, color: '#111111' } },

  { id: 'room-hall', cat: 'venue', name: 'Зала 20×12 м, таван 6 м', kind: 'room', params: { w: 20, d: 12, h: 6, front: false, color: '#55606c' } },
  { id: 'room-open', cat: 'venue', name: 'Открит терен 30×20 м', kind: 'room', params: { w: 30, d: 20, h: 0, front: false, color: '#4d6b45' } },
  { id: 'zone-stand', cat: 'venue', name: 'Публика права 10×10 м (2 души/м²)', kind: 'zone', params: { w: 10, d: 10, density: 2, crowd: true, label: 'Публика (права)', color: '#3fa7ff' } },
  { id: 'zone-seat', cat: 'venue', name: 'Публика седнала 10×8 м (1 човек/м²)', kind: 'zone', params: { w: 10, d: 8, density: 1, crowd: true, label: 'Публика (седнала)', color: '#a855f7' } },
  { id: 'column', cat: 'venue', name: 'Колона Ø40 см', kind: 'column', params: { shape: 'round', size: 0.4, h: 6 } },
  { id: 'column-sq', cat: 'venue', name: 'Колона 50×50 см', kind: 'column', params: { shape: 'square', size: 0.5, h: 6 } },
  { id: 'door', cat: 'venue', name: 'Вход / врата 2 м', kind: 'door', params: { w: 2, h: 2.5, label: 'ВХОД' } },
  { id: 'tree', cat: 'venue', name: 'Дърво 8 м', kind: 'tree', params: { h: 8, crown: 5 } },
  { id: 'note', cat: 'other', name: 'Бележка (надпис)', kind: 'note', params: { text: 'Ток 32A', size: 0.25, flat: false, pole: 1.2, color: '#ffd400' } },
  { id: 'note-flat', cat: 'other', name: 'Надпис на земята', kind: 'note', params: { text: 'FOH', size: 0.6, flat: true, pole: 0, color: '#ffffff' } },
  { id: 'case', cat: 'other', name: 'Кейс 1.2×0.6×0.6', kind: 'box', params: { w: 1.2, h: 0.6, d: 0.6, color: '#4b5058' } },
  { id: 'table', cat: 'other', name: 'Маса 1.8×0.9', kind: 'desk', params: { w: 1.8, d: 0.9, console: false } },
  { id: 'person', cat: 'other', name: 'Човек 1.80 м (за мащаб)', kind: 'person', params: { height: 1.8 } },
];
