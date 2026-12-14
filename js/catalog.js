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
    ],
  },
  speaker: {
    label: 'Тонколона', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.01 }, { k: 'h', l: 'Височина', t: 'num', step: 0.01 },
      { k: 'd', l: 'Дълбочина', t: 'num', step: 0.01 }, { k: 'stack', l: 'Брой един върху друг', t: 'num', step: 1, min: 1 },
      { k: 'color', l: 'Цвят', t: 'color' },
    ],
  },
  wedge: {
    label: 'Монитор (wedge)', params: [
      { k: 'w', l: 'Ширина', t: 'num', step: 0.01 }, { k: 'h', l: 'Височина', t: 'num', step: 0.01 }, { k: 'd', l: 'Дълбочина', t: 'num', step: 0.01 },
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
  yoke.position.y = bh;
  yoke.rotation.y = (p.pan || 0) * DEG;
  const armH = s * 0.62, armT = s * 0.08, span = s * 0.55;
  yoke.add(mesh([
    box(span + armT * 2, armT, bd * 0.6, 0, armT / 2, 0),
    box(armT, armH, bd * 0.5, span / 2 + armT / 2, armH / 2, 0),
    box(armT, armH, bd * 0.5, -span / 2 - armT / 2, armH / 2, 0),
  ], DARK()));
  const head = new THREE.Group();
  head.position.y = armH * 0.7;
  head.rotation.x = (p.tilt || 0) * DEG;
  const hr = span * 0.45, hl = s * 0.55;
  const cyl = new THREE.CylinderGeometry(hr, hr * 0.85, hl, 20);
  head.add(mesh(cyl, BLACK()));
  const lens = new THREE.CylinderGeometry(hr * 0.8, hr * 0.8, 0.01, 20);
  lens.translate(0, hl / 2 + 0.005, 0);
  head.add(mesh(lens, emissive(p.beamColor || '#ffffff', 2)));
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
  head.position.y = r + 0.05;
  // по подразбиране сочи към публиката (+Z); наклон нагоре с +
  head.rotation.x = (90 - (p.tilt || 0)) * DEG;
  head.add(mesh(new THREE.CylinderGeometry(r, r * 0.8, L, 20), BLACK()));
  const lens = new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.01, 20);
  lens.translate(0, L / 2 + 0.005, 0);
  head.add(mesh(lens, emissive(p.beamColor || '#ffffff', 2)));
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
  inner.position.y = 0.05;
  inner.rotation.x = -(p.tilt || 0) * DEG;
  inner.add(mesh(box(p.w, 0.08, 0.1), DARK()));
  inner.add(mesh(box(p.w * 0.95, 0.05, 0.01, 0, 0, 0.051), emissive(p.beamColor || '#3fa7ff', 2.5)));
  grp.add(inner);
  return grp;
}

function buildBlinder(p) {
  const n = Math.max(1, Math.round(p.cells || 2));
  const cw = 0.22, w = n * cw;
  const grp = new THREE.Group();
  const inner = new THREE.Group();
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
  inner.add(mesh(g, emissive('#ffcf7a', 2)));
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
  const bodies = [], grilles = [];
  for (let i = 0; i < n; i++) {
    bodies.push(box(w, h * 0.995, d, 0, h * i + h / 2, 0));
    grilles.push(box(w * 0.9, h * 0.88, 0.01, 0, h * i + h / 2, d / 2 + 0.004));
  }
  const grp = new THREE.Group();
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
  return mesh(g, mat('#1b1b1b', { roughness: 0.8 }));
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
  grp.add(mesh(box(w * 0.99, h * 0.99, 0.01, 0, h / 2, 0.051), emissive(p.color || '#2b6cff', 0.9)));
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

const BUILDERS = {
  truss: buildTruss, cube: buildCube, base: buildBase, deck: buildDeck, stairs: buildStairs,
  movinghead: buildMovingHead, par: buildPar, ledbar: buildLedBar, blinder: buildBlinder,
  linearray: buildLineArray, speaker: buildSpeaker, wedge: buildWedge, desk: buildDesk,
  screen: buildScreen, box: buildBox, curtain: buildCurtain, person: buildPerson,
};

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
  ['sound', 'Звук'], ['video', 'Видео / декор'], ['other', 'Други'],
];

export const DEFAULT_CATALOG = [
  ...[0.5, 1, 1.5, 2, 2.5, 3].map((l) => ({ id: `t29-${l}`, cat: 'truss', name: `Квадратна ферма 29 см – ${l} м`, ...truss(l, T29) })),
  ...[1, 2, 3].map((l) => ({ id: `t39-${l}`, cat: 'truss', name: `Квадратна ферма 39 см – ${l} м`, ...truss(l, T39) })),
  ...[2, 3].map((l) => ({ id: `tri29-${l}`, cat: 'truss', name: `Триъгълна ферма 29 см – ${l} м`, ...truss(l, T29, 'triangle') })),
  { id: 'cube29', cat: 'truss', name: 'Куб/ъгъл 29 см', kind: 'cube', params: { width: T29, color: '' } },
  { id: 'cube39', cat: 'truss', name: 'Куб/ъгъл 39 см', kind: 'cube', params: { width: T39, color: '' } },
  { id: 'base80', cat: 'truss', name: 'Основа 80×80 см', kind: 'base', params: { size: 0.8, width: T29 } },

  ...[0.2, 0.4, 0.6, 0.8, 1.0, 1.2].map((h) => ({ id: `deck21-${h}`, cat: 'stage', name: `Подиум 2×1 м, h=${h} м`, kind: 'deck', params: { w: 2, d: 1, h, skirt: true, color: '#2a2a2a' } })),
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

  { id: 'la-big', cat: 'sound', name: 'Line array (голям) ×8', kind: 'linearray', params: { count: 8, w: 1.05, h: 0.36, d: 0.6, splay: 2, color: '#1b1b1b' } },
  { id: 'la-small', cat: 'sound', name: 'Line array (малък) ×6', kind: 'linearray', params: { count: 6, w: 0.7, h: 0.25, d: 0.45, splay: 3, color: '#1b1b1b' } },
  { id: 'top12', cat: 'sound', name: 'Тонколона 12"', kind: 'speaker', params: { w: 0.38, h: 0.6, d: 0.38, stack: 1, color: '#1b1b1b' } },
  { id: 'top15', cat: 'sound', name: 'Тонколона 15"', kind: 'speaker', params: { w: 0.45, h: 0.72, d: 0.45, stack: 1, color: '#1b1b1b' } },
  { id: 'sub18', cat: 'sound', name: 'Субуфер 18"', kind: 'speaker', params: { w: 0.6, h: 0.55, d: 0.75, stack: 1, color: '#1b1b1b' } },
  { id: 'sub218', cat: 'sound', name: 'Субуфер 2×18"', kind: 'speaker', params: { w: 1.1, h: 0.55, d: 0.8, stack: 1, color: '#1b1b1b' } },
  { id: 'wedge12', cat: 'sound', name: 'Монитор wedge 12"', kind: 'wedge', params: { w: 0.55, h: 0.35, d: 0.45 } },
  { id: 'foh', cat: 'sound', name: 'FOH маса с пулт', kind: 'desk', params: { w: 1.8, d: 0.9, console: true } },

  { id: 'led3x2', cat: 'video', name: 'LED екран 3×2 м', kind: 'screen', params: { w: 3, h: 2, color: '#2b6cff' } },
  { id: 'led5x3', cat: 'video', name: 'LED екран 5×3 м', kind: 'screen', params: { w: 5, h: 3, color: '#2b6cff' } },
  { id: 'curtain', cat: 'video', name: 'Черна завеса 6×4 м', kind: 'curtain', params: { w: 6, h: 4, color: '#111111' } },

  { id: 'case', cat: 'other', name: 'Кейс 1.2×0.6×0.6', kind: 'box', params: { w: 1.2, h: 0.6, d: 0.6, color: '#4b5058' } },
  { id: 'table', cat: 'other', name: 'Маса 1.8×0.9', kind: 'desk', params: { w: 1.8, d: 0.9, console: false } },
  { id: 'person', cat: 'other', name: 'Човек 1.80 м (за мащаб)', kind: 'person', params: { height: 1.8 } },
];
