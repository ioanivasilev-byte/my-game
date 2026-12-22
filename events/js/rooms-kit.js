// Общи помощници: материали, рисувани текстури, драперии, цветя.
import * as T from '../vendor/three.module.min.js';
import * as P from './props.js';
export { T, P };
export const { sin, cos, PI, abs } = Math, TAU = PI * 2;
export const V = (x, y, z) => new T.Vector3(x, y, z);
export const M = (x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));
export const rng = P.rng;

export const solid = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .78 });
export const satin = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .55 });
export const metal = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .32, metalness: .7 });
export const leafy = solid.clone(); leafy.roughness = .9;
leafy.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
export const glass = new T.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: .32, roughness: .05, metalness: .1, side: T.DoubleSide, depthWrite: false });
export const lit = (c, k = 1) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide, fog: false });

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t;
}
export const dot = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.2, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const blobMat = new T.MeshBasicMaterial({ map: dot, color: '#000', transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const jit = (r, c, k) => { const q = new T.Color(c), f = 1 + (r() - .5) * k; return `rgb(${[q.r, q.g, q.b].map((v) => Math.round(255 * Math.min(1, Math.pow(v, 1 / 2.2) * f))).join()})`; };
// Текстура за 2 на 2 метра тухли
export const brick = canvasTex(1024, 1024, (x, w, h) => {
  const r = rng(4); x.fillStyle = '#8f7c6d'; x.fillRect(0, 0, w, h); const R = 26, bh = h / R, bw = w / 8;
  for (let j = 0; j < R; j++) for (let i = -1; i < 9; i++) { const cs = ['#8c4a34', '#9c5a40', '#7a3f2e', '#a96a4c', '#6b3a2e', '#94573f'], ox = (j % 2) * bw / 2; x.fillStyle = jit(r, cs[Math.floor(r() * 6)], .22); x.fillRect(i * bw + ox + 4, j * bh + 4, bw - 8, bh - 8); for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(${r() < .5 ? '30,14,8' : '225,190,165'},${r() * .22})`; x.fillRect(i * bw + ox + 4 + r() * (bw - 22), j * bh + 4 + r() * (bh - 16), 4 + r() * 16, 2 + r() * 8); } }
});
export const planks = (cs, n, dark = .5, seed = 2) => canvasTex(1024, 1024, (x, w, h) => {
  const r = rng(seed), bw = w / n;
  for (let i = 0; i < n; i++) { let y = -r() * h; while (y < h) { const L = h * (.5 + r() * .5); x.fillStyle = jit(r, cs[Math.floor(r() * cs.length)], .14); x.fillRect(i * bw, y, bw, L);
    for (let k = 0; k < 26; k++) { x.fillStyle = `rgba(${r() < .6 ? '40,20,8' : '255,225,180'},${r() * .13})`; x.fillRect(i * bw + r() * bw, y + r() * L * .5, 1 + r() * 2, L * (.2 + r() * .5)); }
    x.fillStyle = `rgba(25,12,5,${dark})`; x.fillRect(i * bw, y, bw, 3); y += L; } x.fillStyle = `rgba(25,12,5,${dark})`; x.fillRect(i * bw, 0, 3, h); }
});
export const stucco = canvasTex(512, 512, (x, w, h) => { const r = rng(9); x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { x.strokeStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${.12 + r() * .25})`; x.lineWidth = 2 + r() * 4; const a = r() * w, b = r() * h, q = r() * 6; x.beginPath(); x.arc(a, b, 5 + r() * 16, q, q + 1.2 + r()); x.stroke(); } }, false);

export const std = (o) => new T.MeshStandardMaterial({ roughness: .85, ...o });
export const rep = (t, a, b = a) => { const q = t.clone(); q.repeat.set(a, b); q.needsUpdate = true; return q; };
const loader = new T.TextureLoader();
export const file = (f, r, srgb = true, cb) => { const t = loader.load(new URL('../img/' + f, import.meta.url).href, cb); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(r, r); t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };

export class Place {
  constructor() { this.g = new T.Group(); this.roof = new T.Group(); this.g.add(this.roof); this.blobs = []; this.b = new P.Builder(); }
  mesh(geo, mat, cast = true, to = this.g) { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; }
  // кутия с текстура в метри
  box(w, h, d, x, y, z, mat, { ry = 0, cast = true, to = this.g } = {}) {
    const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv, f = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) { const [a, b] = f[i >> 2]; u.setXY(i, u.getX(i) * a, u.getY(i) * b); }
    const m = this.mesh(g, mat, cast, to); m.position.set(x, y, z); m.rotation.y = ry; return m;
  }
  // стена от A до B, гледа наляво спрямо посоката
  wall(x0, z0, x1, z1, y0, y1, mat, to = this.g) {
    const L = Math.hypot(x1 - x0, z1 - z0), g = new T.PlaneGeometry(L, y1 - y0), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * L, u.getY(i) * (y1 - y0) + y0);
    const m = this.mesh(g, mat, false, to); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); return m;
  }
  floor(w, d, x, z, mat, y = 0) { const g = new T.PlaneGeometry(w, d).rotateX(-PI / 2), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * d); const m = this.mesh(g, mat, false); m.position.set(x, y, z); return m; }
  inst(geo, mat, list, cast = true, to = this.g) { // [x,y,z,ry,s,sy]
    const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(); list.forEach(([x, y, z, ry = 0, s = 1, sy = s], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; to.add(m); return m;
  }
  blob(x, z, s, y = .012) { this.blobs.push([x, y, z, 0, s]); }
  points(pts, color, size, to = this.g) { const m = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)), new T.PointsMaterial({ map: dot, color, size, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); m.frustumCulled = false; m.renderOrder = 5; to.add(m); return m; }
  done() { this.mesh(this.b.geo(), solid); const m = this.inst(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), blobMat, this.blobs, false); m.receiveShadow = false; return this; }
}

export function surf(fn, nu, nv) {
  const p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// перде между две точки; tie го прибира към първата
export const curtain = (b, [x0, z0], [x1, z1], y0, y1, hex, folds = 8, amp = .05, tie = 0, at = .6) => { const L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
  b.add(surf((u, v) => { const t = 1 - tie * Math.exp(-(((v - at) / .26) ** 2)), f = sin(u * PI * 2 * folds) * amp * (.6 + .5 * v); return [x0 + (x1 - x0) * u * t + nx * f, y1 + (y0 - y1) * v, z0 + (z1 - z0) * u * t + nz * f]; }, Math.round(folds * 8), 14), hex); };
// провиснал плат от тавана
export const swag = (b, p, q, sag, w, hex) => { const dx = q[0] - p[0], dz = q[2] - p[2], L = Math.hypot(dx, dz) || 1, sx = -dz / L, sz = dx / L;
  b.add(surf((u, v) => { const W = w * (.22 + .78 * Math.pow(Math.max(0, sin(u * PI)), .6)), o = (v - .5) * W, y = p[1] + (q[1] - p[1]) * u - sag * 4 * u * (1 - u) - .16 * cos((v - .5) * PI) * sin(u * PI) + sin(v * PI * 9) * .035; return [p[0] + dx * u + sx * o, y, p[2] + dz * u + sz * o]; }, 34, 27), hex); };

// добавя готов цветен модел в общия
export function merge(b, geo, m) { const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, v = V(0, 0, 0), nm = new T.Matrix3().getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z); b.c.push(c.getX(i), c.getY(i), c.getZ(i)); } }
export const paint = (g, hex) => { const c = new T.Color(hex), a = g.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b); return g; };
const bunches = new Map();
export function bunch(b, pal, x, y, z, s, full = false, ry = 0) { // s е радиус в метри
  if (!bunches.has(pal)) bunches.set(pal, P.aisleBunch(pal)); const g = bunches.get(pal), k = s / .24; merge(b, g, M(x, y, z, ry, k)); if (full) merge(b, g, M(x, y, z, ry + 1, k, PI)); }
export const PAL = {
  pink: { c: ['#ef8fa0', '#d83f86', '#b565b8'], leaf: '#4d7040' }, coral: { c: ['#f28c74', '#f7cdbd', '#f2a04e'], leaf: '#6d8a63' }, white: { c: ['#fffdf4', '#f4efdc', '#ffffff'], leaf: '#4c6d3e' },
};
// фини букети: само цветята от голямата ваза
const fine = new Map();
export function roses(b, pal, x, y, z, s, full = false, ry = 0) {
  if (!fine.has(pal)) { const g = P.bigVase(pal), o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'color']) o.setAttribute(k, new T.Float32BufferAttribute(g.attributes[k].array.slice(1800), 3)); fine.set(pal, o.translate(0, -.8, 0)); }
  const k = s / .52; merge(b, fine.get(pal), M(x, y, z, ry, k)); if (full) merge(b, fine.get(pal), M(x, y, z, ry + 1, k, PI)); }
// прав стол „Шивари“
export const whiteChair = () => { const b = new P.Builder(), c = '#f4f2ee'; for (const s of [-1, 1]) { b.rod([s * .2, 0, .2], [s * .19, .45, .18], .015, c, 7); b.tube([[s * .19, 0, -.22], [s * .185, .45, -.18], [s * .18, .92, -.27]], .015, c, 8, 6); for (const y of [.15, .28]) b.rod([s * .197, y, .19], [s * .19, y, -.2], .009, c, 5); }
  for (const y of [.15, .28]) b.rod([-.197, y, .19], [.197, y, .19], .009, c, 5); b.rod([-.19, .2, -.2], [.19, .2, -.2], .009, c, 5);
  for (const [y, z] of [[.9, -.266], [.83, -.253], [.6, -.209], [.54, -.197]]) b.rod([-.18, y, z], [.18, y, z], .011, c, 6); for (const x of [-.12, -.072, -.024, .024, .072, .12]) b.rod([x, .6, -.209], [x, .83, -.253], .0075, c, 5);
  b.box(.42, .025, .42, 0, .45, 0, c); b.box(.39, .045, .38, 0, .482, .01, '#fdfbf7'); return b.geo(); };
export const wires = P.wires;
