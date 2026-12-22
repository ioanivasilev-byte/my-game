// Процедурни модели. Всеки предмет се сглобява в една геометрия с цвят по върховете,
// за да се рисува с едно извикване, дори при 240 стола.
import * as T from '../vendor/three.module.min.js';

const { sin, cos, PI } = Math, TAU = PI * 2;
export function rng(seed = 1) { let a = seed * 7919; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new T.Vector3(x, y, z);
const M = (x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) =>
  new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, color, m, shade) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, sh = g.attributes.shade;
    const col = new T.Color(color), v = V(), nm = m ? new T.Matrix3().getNormalMatrix(m) : null;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m);
      const k = (sh ? sh.getX(i) : 1) * (shade ? shade(v) : 1);
      this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i); if (nm) v.applyMatrix3(nm).normalize();
      this.n.push(v.x, v.y, v.z); this.c.push(col.r * k, col.g * k, col.b * k);
    }
    return this;
  }
  box(w, h, d, x, y, z, c, ry = 0) { return this.add(new T.BoxGeometry(w, h, d), c, M(x, y, z, ry)); }
  cyl(r1, r2, h, x, y, z, c, seg = 10, open = false) { return this.add(new T.CylinderGeometry(r1, r2, h, seg, 1, open), c, M(x, y, z)); }
  rod(a, b, r, c, seg = 6, r2 = r) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length();
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
    return this.add(new T.CylinderGeometry(r2, r, L, seg, 1), c, new T.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, V(1, 1, 1)));
  }
  tube(pts, r, c, seg = 16, rs = 6) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, rs), c); }
  lathe(pts, c, m, seg = 16) { return this.add(new T.LatheGeometry(pts.map((p) => new T.Vector2(...p)), seg), c, m); }
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

function surf(fn, nu, nv) {
  const p = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/* ---------- цветя и листа ---------- */
const ROSE = (() => {
  const P = [], N = [], S = [];
  const petal = (a, open, len, w, sh) => {
    const pt = (u, v) => { // u напречно, v нагоре
      const t = open * v, ang = a + (u - 0.5) * w * sin(PI * (0.25 + v * 0.55)), r = 0.12 + sin(t) * len, y = cos(t * 0.95) * len * v;
      return V(sin(ang) * r, y - 0.05, cos(ang) * r);
    };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const a0 = pt(i / 2, j / 2), b = pt((i + 1) / 2, j / 2), c = pt(i / 2, (j + 1) / 2), d = pt((i + 1) / 2, (j + 1) / 2);
      for (const tri of [[a0, b, c], [b, d, c]]) {
        const n = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).normalize(); if (n.y < 0) n.negate();
        for (const q of tri) { P.push(q.x, q.y, q.z); const m = q.clone().normalize().lerp(n, 0.45).normalize(); N.push(m.x, m.y, m.z); S.push(sh * (0.72 + 0.4 * Math.min(1, q.length()))); }
      }
    }
  };
  for (let i = 0; i < 3; i++) petal(i / 3 * TAU, 0.35, 0.5, 2.3, 0.82);
  for (let i = 0; i < 4; i++) petal(i / 4 * TAU + 0.4, 0.85, 0.72, 2, 0.94);
  for (let i = 0; i < 5; i++) petal(i / 5 * TAU, 1.35, 0.86, 1.6, 1.06);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('shade', new T.Float32BufferAttribute(S, 1));
  return g;
})();
const LEAF = (() => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, .28, .12, .5, 0, 0, .55, 0, 0, 0, 0, 0, .55, -.28, .12, .5, .28, .12, .5, 0, .02, 1.1, 0, 0, .55, -.28, .12, .5, 0, 0, .55, 0, .02, 1.1], 3));
  g.computeVertexNormals(); return g;
})();
const orient = (p, n, s, spin) => { const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), n); q.multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), spin)); return new T.Matrix4().compose(p, q, V(s, s, s)); };

// spots: [{p:Vector3, n:Vector3}]; розите гледат по нормалата
function flowers(b, spots, pal, size, r, leafy = 1.2) {
  for (const { p, n } of spots) {
    const k = r(), c = pal.c[k < 0.45 ? 0 : k < 0.75 ? 1 : 2];
    b.add(ROSE, c, orient(p, n, size * (0.75 + r() * 0.5), r() * 6));
    for (let i = 0; i < leafy * (r() + 0.5); i++) {
      const q = p.clone().addScaledVector(n, -size * 0.35), d = n.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(1.6)).normalize();
      b.add(LEAF, pal.leaf, orient(q, d, size * (1 + r() * 0.8), r() * 6).multiply(M(0, 0, 0, 0, 1, -0.7)));
    }
  }
}
function dome(x, y, z, R, n, r, flat = 0.75) {
  const out = [];
  for (let i = 0; i < n; i++) { const h = 1 - (i + 0.5) / n * 0.98, a = i * 2.39996 + r() * 0.3, q = Math.sqrt(1 - h * h), nn = V(sin(a) * q, h, cos(a) * q); out.push({ p: V(x + nn.x * R, y + nn.y * R * flat, z + nn.z * R), n: nn }); }
  return out;
}
const garland = (path, n, spread, r) => Array.from({ length: n }, (_, i) => {
  const c = path((i + r() * 0.6) / n), nn = V(r() - .5, r() - .35, r() - .25).normalize(); return { p: c.addScaledVector(nn, spread * (0.6 + r() * 0.5)), n: nn };
});

// Листна маса от хиляди малки листа върху елипсоиди; нормалите сочат навън за меко осветление
export function foliage(blobs, size, colors, seed = 1) {
  const r = rng(seed), P = [], N = [], C = [], cs = colors.map((c) => new T.Color(c));
  for (const { c, r: R, n } of blobs) for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), d = V(q * cos(a), u, q * sin(a)), k = 0.72 + r() * 0.33;
    const o = V(c[0] + d.x * R[0] * k, c[1] + d.y * R[1] * k, c[2] + d.z * R[2] * k), t1 = V(r() - .5, r() - .5, r() - .5).cross(d).normalize(), t2 = d.clone().cross(t1).add(V(r() - .5, r() - .5, r() - .5)).normalize(), s = size * (0.7 + r() * 0.7);
    const A = o.clone().addScaledVector(t1, -s), B = o.clone().addScaledVector(t2, s * .5), D = o.clone().addScaledVector(t1, s), E = o.clone().addScaledVector(t2, -s * .5);
    const col = cs[Math.floor(r() * cs.length)], sh = (0.55 + 0.45 * (k - 0.72) / 0.33) * (0.75 + 0.3 * (d.y * .5 + .5));
    for (const v of [A, B, D, A, D, E]) { P.push(v.x, v.y, v.z); N.push(d.x, d.y, d.z); C.push(col.r * sh, col.g * sh, col.b * sh); }
  }
  return { P, N, C };
}
function withLeaves(b, f) { for (const [a, k] of [['p', 'P'], ['n', 'N'], ['c', 'C']]) for (const v of f[k]) b[a].push(v); return b; }

/* ---------- столове ---------- */
export function chair(kind) {
  const b = new Builder();
  if (kind === 'white') {
    const c = '#f1eee6';
    for (const s of [-1, 1]) {
      b.rod([s * .2, 0, .2], [s * .2, .9, -.2], .014, c); b.rod([s * .18, 0, -.24], [s * .18, .46, .18], .014, c);
    }
    b.box(.4, .035, .4, 0, .45, .02, c); b.box(.38, .03, .36, 0, .48, .02, '#fffdf8');
    b.box(.4, .12, .02, 0, .84, -.18, c); b.box(.4, .06, .02, 0, .68, -.1, c); b.rod([-.2, .15, .13], [.2, .15, .13], .01, c);
    return b.geo();
  }
  const cross = kind === 'cross', c = cross ? '#86664a' : '#c99f52', c2 = cross ? '#9a7a5a' : '#d9b36a';
  for (const s of [-1, 1]) {
    b.rod([s * .2, 0, .2], [s * .18, .45, .17], .017, c, 6, .02);
    b.tube([[s * .19, 0, -.23], [s * .18, .45, -.18], [s * .175, .7, -.2], [s * .16, .92, -.25]], .017, c, 6, 5);
    b.rod([s * .19, .2, .19], [s * .185, .2, -.2], .01, c);
  }
  b.rod([-.19, .22, .19], [.19, .22, .19], .01, c); b.rod([-.19, .16, -.21], [.19, .16, -.21], .01, c);
  b.add(new T.CylinderGeometry(.215, .205, .035, 18), c2, M(0, .45, 0));
  b.lathe([[0, .058], [.15, .056], [.2, .04], [.205, .01], [.2, 0]], '#f4ede0', M(0, .465, 0), 18);
  b.tube([[-.17, .88, -.24], [-.12, .94, -.265], [0, .96, -.275], [.12, .94, -.265], [.17, .88, -.24]], .018, c2, 10, 5);
  if (cross) {
    b.tube([[-.17, .5, -.185], [-.02, .7, -.225], [.14, .9, -.255]], .012, c2, 8, 5); b.tube([[.17, .5, -.185], [.02, .7, -.22], [-.14, .9, -.255]], .012, c2, 8, 5);
  } else {
    b.rod([-.17, .8, -.225], [.17, .8, -.225], .011, c2); b.rod([-.17, .56, -.19], [.17, .56, -.19], .011, c2);
    for (const x of [-.11, -.055, 0, .055, .11]) b.rod([x, .56, -.19], [x, .8, -.225], .008, c2, 5);
  }
  return b.geo();
}

/* ---------- маси ---------- */
export function cloth(shape, size, len, hex) {
  const H = .76, round = shape === 'round', rad = round ? .45 + size * .055 : 0;
  const hx = .5, hz = len / 2, cr = .06;
  const outline = (u) => { // затворен контур и външна нормала
    const a = u * TAU;
    if (round) return [sin(a) * rad, cos(a) * rad, sin(a), cos(a)];
    const per = 4 * (hx + hz); let d = u * per; // правоъгълник, обходен по ръба
    const sides = [[hx, hz, 0, -1, 2 * hz, 1, 0], [hx, -hz, -1, 0, 2 * hx, 0, -1], [-hx, -hz, 0, 1, 2 * hz, -1, 0], [-hx, hz, 1, 0, 2 * hx, 0, 1]];
    for (const [x, z, dx, dz, L, nx, nz] of sides) { if (d <= L + 1e-6) { const e = Math.min(d, L - d), k = e < cr * 3 ? (1 - e / (cr * 3)) * .5 : 0, s = d < L / 2 ? -1 : 1; let mx = nx + dx * s * k * 2, mz = nz + dz * s * k * 2; const l = Math.hypot(mx, mz); return [x + dx * d, z + dz * d, mx / l, mz / l]; } d -= L; }
    return [hx, hz, 1, 0];
  };
  const folds = round ? size * 2 + 6 : Math.round(len * 9), N = folds * 6, b = new Builder();
  const side = surf((u, v) => { const [x, z, nx, nz] = outline(u), k = v * v, w = (sin(u * TAU * folds) * .035 + sin(u * TAU * 7) * .015) * k + .05 * v + .012; return [x + nx * w, H * (1 - v) + .012, z + nz * w]; }, N, 5);
  b.add(side, hex, null, (p) => .74 + .26 * Math.min(1, p.y / H + .15));
  const top = surf((u, v) => { const [x, z, nx, nz] = outline(u); return [(x + nx * .012) * v, H + .012, (z + nz * .012) * v]; }, round ? 48 : 64, 1);
  for (let i = 1; i < top.attributes.normal.array.length; i += 3) { top.attributes.normal.array[i - 1] = 0; top.attributes.normal.array[i] = 1; top.attributes.normal.array[i + 1] = 0; }
  b.add(top, hex);
  return b.geo();
}

// Прибор за един гост: център на масата е към +z
export function setting(accent) {
  const b = new Builder(), m = M(0, .775, .3);
  b.lathe([[0, .006], [.13, .006], [.16, .014], [.163, .01]], '#c9a55d', m, 20);
  b.lathe([[0, .013], [.09, .013], [.125, .026], [.128, .02]], '#fdfbf6', m, 20);
  b.lathe([[0, .022], [.06, .022], [.085, .033]], '#ffffff', m, 16);
  b.box(.05, .012, .17, 0, .808, .3, accent, .1); b.box(.052, .014, .014, 0, .81, .3, '#c9a55d', .1);
  for (const [x, l] of [[-.19, .17], [-.215, .15], [.19, .18]]) b.box(.012, .004, l, x, .778, .3, '#d6b878');
  return b.geo();
}
export function glasses() {
  const b = new Builder();
  for (const [x, z, s] of [[.13, .5, 1], [.045, .53, .85]])
    b.lathe([[.032, 0], [.03, .003], [.004, .006], [.004, .085], [.03, .11], [.036, .145], [.03, .185]], '#ffffff', M(x, .775, z, 0, s), 9);
  return b.geo();
}

export const candleSpots = { low: [], tall: [], candle: [] };
function candle(b, x, z, y, h, out) {
  b.cyl(.012, .012, h, x, y + h / 2, z, '#fff6e2', 7); b.lathe([[.035, 0], [.03, .01], [.012, .016], [.014, .03]], '#c9a55d', M(x, y, z), 9);
  out.push([x, y + h + .025, z]);
}
function pillar(b, x, z, y, h, out) {
  b.cyl(.036, .036, h, x, y + h / 2, z, '#fff3da', 12); out.push([x, y + h + .025, z]);
}
export function centerpiece(kind, pal, shape, len) {
  const b = new Builder(), r = rng(5), y = .775, sp = [], zs = shape === 'long' ? (len > 3.2 ? [-len * .32, 0, len * .32] : [-len * .24, len * .24]) : [0];
  zs.forEach((z, k) => {
    if (kind === 'low') {
      b.lathe([[.05, 0], [.1, .02], [.115, .07], [.09, .11]], '#d9c49a', M(0, y, z), 14);
      flowers(b, dome(0, y + .1, z, .19, 26, r, .8), pal, .075, r, 1.6);
      for (const [x, d] of [[.28, .08], [-.26, -.12], [.05, -.3]]) candle(b, x, z + d, y, .2 + k * .02, sp);
    } else if (kind === 'tall') {
      b.lathe([[.1, 0], [.09, .012], [.014, .03], [.011, .62], [.05, .66], [.06, .7]], '#cfae69', M(0, y, z), 12);
      flowers(b, dome(0, y + .72, z, .29, 44, r, .85), pal, .1, r, 1.8);
      for (const [x, d] of [[.2, .1], [-.2, .1], [0, -.22]]) pillar(b, x, z + d, y, .1, sp);
    } else {
      const n = shape === 'long' ? 14 : 18, w = shape === 'long' ? len * .15 : .3;
      for (let i = 0; i < n * 3; i++) { const a = r() * TAU, d = Math.sqrt(r()); b.add(LEAF, r() < .5 ? pal.leaf : '#8fa07c', M(sin(a) * d * .18, y + .01 + r() * .05, z + cos(a) * d * w, r() * 6, .11 + r() * .06, -.25)); }
      flowers(b, Array.from({ length: 7 }, () => ({ p: V((r() - .5) * .28, y + .05, z + (r() - .5) * w * 1.6), n: V(r() - .5, 1, r() - .5).normalize() })), pal, .06, r, .5);
      for (const [x, d, h] of [[.1, .1, .16], [-.11, .02, .23], [.03, -.14, .1], [-.05, .2, .12]]) pillar(b, x, z + d, y, h, sp);
    }
  });
  candleSpots[kind] = sp;
  return b.geo();
}

/* ---------- олтар ---------- */
const drape = (b, a, c, y0, y1, hex, folds = 9, belly = .25, tie = 0) => b.add(surf((u, v) => {
  const x = a[0] + (c[0] - a[0]) * u, z = a[1] + (c[1] - a[1]) * u, f = sin(u * PI * folds) * .05 * (.3 + v);
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L;
  const t = tie ? 1 - tie * Math.exp(-Math.pow((v - .55) / .28, 2)) : 1, mx = a[0], mz = a[1];
  return [mx + (x - mx) * t + nx * f, y0 + (y1 - y0) * v - belly * sin(u * PI) * (1 - v) * (tie ? 0 : 1), mz + (z - mz) * t + nz * f];
}, 40, 14), hex);

export function altar(kind, pal) {
  const b = new Builder(), r = rng(11), cl = '#f6efe2';
  if (kind === 'pavilion') {
    const W = 2, D = 1.35, H = 3.3;
    b.cyl(2.75, 2.8, .14, 0, .07, 0, '#efe6d5', 56); b.cyl(2.3, 2.3, .02, 0, .15, 0, '#f8f1e4', 56);
    for (const x of [-W, W]) for (const z of [-D, D]) { b.rod([x, 0, z], [x, H, z], .055, '#e9dcc3', 10); }
    for (const z of [-D, D]) b.rod([-W, H, z], [W, H, z], .05, '#e9dcc3');
    for (const x of [-W, W]) b.rod([x, H, -D], [x, H, D], .05, '#e9dcc3');
    b.add(surf((u, v) => { const x = (u * 2 - 1) * (W + .05), z = (v * 2 - 1) * (D + .05), s = sin(u * PI * 4); return [x, H + .06 - Math.abs(s) * .0 - .22 * sin((u * 4 % 1) * PI) + .02, z]; }, 48, 6), cl);
    for (const s of [-1, 1]) {
      drape(b, [s * W, D], [s * .75, D], H, .16, cl, 10, 0, .72); drape(b, [s * W, -D], [s * .6, -D], H, .16, cl, 10, 0, .6);
      drape(b, [s * W, -D], [s * W, D], H, .16, cl, 12, 0, .35);
    }
    // набран волан отпред
    b.add(surf((u, v) => [(u * 2 - 1) * W, H - v * (.28 + .16 * Math.abs(sin(u * PI * 5))), D + .05 + sin(u * PI * 40) * .025 * v], 160, 4), cl);
    flowers(b, garland((t) => V((t * 2 - 1) * (W + .15), H + .06 + .08 * sin(t * PI), D + .12), 95, .2, r), pal, .13, r, 1.4);
    for (const s of [-1, 1]) flowers(b, garland((t) => V(s * (W + .05), H - t * 1.1, D + .1), 26, .17 , r), pal, .12, r, 1.4);
    for (const s of [-1, 1]) { flowers(b, dome(s * 2.3, .1, 1.7, .62, 60, r, .9), pal, .15, r, 1.6); flowers(b, dome(s * 1.75, .1, 2.15, .36, 28, r, .8), pal, .12, r, 1.5); }
    b.rod([0, H - .1, 0], [0, H - .6, 0], .012, '#c9a55d');
    for (const [R, y, n] of [[.34, H - .62, 14], [.2, H - .85, 9]]) { b.add(new T.TorusGeometry(R, .014, 5, 24), '#c9a55d', M(0, y, 0, 0, 1, PI / 2)); for (let i = 0; i < n; i++) { const a = i / n * TAU; b.cyl(.012, .016, .15, sin(a) * R, y - .07, cos(a) * R, '#fff3cf', 5); } }
  } else if (kind === 'moon') {
    b.cyl(2.1, 2.15, .12, 0, .06, 0, '#efe6d5', 48);
    const R = 1.5, cy = 1.55;
    b.add(new T.TorusGeometry(R, .045, 8, 80), '#cfae69', M(0, cy, 0)); b.add(new T.TorusGeometry(R - .12, .02, 6, 80), '#cfae69', M(0, cy, 0));
    const on = (a0, a1) => (t) => { const a = a0 + (a1 - a0) * t; return V(cos(a) * R, cy + sin(a) * R, 0); };
    flowers(b, garland(on(-.35, 1.9), 105, .24, r), pal, .14, r, 1.6); flowers(b, garland(on(2.9, 4.1), 60, .22, r), pal, .14, r, 1.6);
    flowers(b, dome(-1.35, .1, .5, .5, 48, r, .8), pal, .14, r, 1.6); flowers(b, dome(1.4, .1, .45, .36, 28, r, .8), pal, .13, r, 1.6);
  } else {
    const wood = '#7d5638', H = 3;
    b.box(4.2, .1, 2.6, 0, .05, 0, '#8d6746');
    for (let i = 0; i < 14; i++) b.box(.28, .012, 2.6, -1.95 + i * .3, .105, 0, i % 2 ? '#9a7350' : '#90694a');
    for (const x of [-1.5, 1.5]) for (const z of [-.45, .45]) b.box(.11, H, .11, x, H / 2, z, wood);
    for (const z of [-.45, .45]) b.box(3.7, .12, .1, 0, H, z, wood);
    for (let i = 0; i < 9; i++) b.box(.06, .08, 1.35, -1.6 + i * .4, H + .09, 0, wood);
    b.add(surf((u, v) => { const x = -1.6 + u * 3.2; return [x, H + .17 - .5 * sin(u * PI * 2 > PI ? (u * 2 - 1) * PI : u * 2 * PI) + v * .02, -.5 + v * 1.05]; }, 50, 4), cl);
    drape(b, [-1.62, .52], [-1.05, .52], H + .1, .12, cl, 7, 0, .4); drape(b, [1.62, .52], [1.3, .52], H + .1, .5, cl, 5, 0, .3);
    flowers(b, garland((t) => V(-.4 + t * 2.2, H + .05 + .1 * sin(t * PI), .55), 70, .22, r), pal, .14, r, 2.2);
    flowers(b, garland((t) => V(1.6, H - t * 1.3, .55), 34, .17, r), pal, .13, r, 2);
    flowers(b, dome(-1.8, .1, .8, .5, 46, r, .85), pal, .14, r, 2); flowers(b, dome(1.8, .1, .8, .34, 26, r, .8), pal, .13, r, 2);
  }
  return b.geo();
}

export function aisleBunch(pal) { const b = new Builder(), r = rng(3); flowers(b, dome(0, .04, 0, .2, 17, r, .95), pal, .095, r, 1.8); return b.geo(); }
export function bigVase(pal) {
  const b = new Builder(), r = rng(8); b.lathe([[.2, 0], [.26, .05], [.17, .2], [.2, .5], [.3, .72], [.28, .75]], '#efe5d2', null, 20);
  flowers(b, dome(0, .8, 0, .45, 70, r, .95), pal, .14, r, 2); return b.geo();
}
export function hurricane() { const b = new Builder(); b.cyl(.045, .045, .2, 0, .1, 0, '#fff1d6', 10); b.lathe([[.1, 0], [.1, .015], [.085, .02]], '#c9a55d', null, 14); return b.geo(); }
export function hurricaneGlass() { return new T.CylinderGeometry(.1, .085, .34, 14, 1, true).translate(0, .18, 0); }

/* ---------- техника и акценти: връщат {solid, glow?, tex?} ---------- */
export const items = {
  couple(pal, linen) {
    const b = new Builder(), r = rng(21);
    b.add(cloth('long', 8, 2, linen), '#ffffff', M(0, 0, 0, PI / 2));
    const n = b.p.length / 3, c = new T.Color(linen); for (let i = 0; i < n; i++) { const k = b.c[i * 3 + 1]; const s = Math.min(1, .72 + .28 * b.p[i * 3 + 1] / .76); b.c[i * 3] = c.r * s; b.c[i * 3 + 1] = c.g * s; b.c[i * 3 + 2] = c.b * s; }
    flowers(b, garland((t) => V((t * 2 - 1) * 1, .78 - .12 * sin(t * PI * 2) ** 2, .52), 70, .12, r), pal, .095, r, 2);
    const ch = chair('chiavari'); for (const x of [-.36, .36]) b.add(tint(ch), '#ffffff', M(x, 0, -.85));
    return { solid: b.geo() };
  },
  dance() {
    const b = new Builder(); b.box(6.2, .06, 6.2, 0, .03, 0, '#c8a86c'); b.box(6.08, .062, 6.08, 0, .031, 0, '#5b3d27');
    return { solid: b.geo(), floor: 6 };
  },
  dj(pal) {
    const b = new Builder(), r = rng(4), k = '#17161a';
    b.box(2.2, 1.02, .08, 0, .51, .36, '#f3ebdc'); for (let i = 0; i < 9; i++) b.box(.02, .92, .02, -1 + i * .25, .51, .41, '#c9a55d');
    b.box(2.3, .05, .8, 0, 1.03, .02, '#d9c7a3'); b.box(.08, 1, .7, -1.06, .5, 0, '#f3ebdc'); b.box(.08, 1, .7, 1.06, .5, 0, '#f3ebdc');
    for (const x of [-.55, .55]) { b.box(.44, .07, .42, x, 1.09, .02, k); b.cyl(.15, .15, .02, x, 1.135, .02, '#6d6f78', 24); b.cyl(.05, .05, .024, x, 1.137, .02, '#c9a55d', 16); }
    b.box(.32, .08, .42, 0, 1.095, .02, '#26252b'); for (let i = 0; i < 4; i++) b.box(.02, .02, .1, -.1 + i * .065, 1.145, .08, '#e7e2d6');
    b.box(.42, .28, .02, .0, 1.3, -.28, k);
    flowers(b, garland((t) => V(-1.1 + t * .9, 1.05, .42), 34, .13, r), pal, .1, r, 2);
    return { solid: b.geo() };
  },
  speaker() {
    const b = new Builder(), k = '#1b1a1d'; b.rod([0, .1, 0], [0, 1.4, 0], .022, k); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; b.rod([0, .5, 0], [sin(a) * .4, 0, cos(a) * .4], .013, k); }
    b.box(.4, .68, .36, 0, 1.72, 0, k); b.box(.34, .6, .02, 0, 1.72, .185, '#2c2a2e');
    for (const [y, R] of [[1.6, .14], [1.9, .07]]) b.add(new T.CylinderGeometry(R, R * .8, .02, 20), '#48454b', M(0, y, .197, 0, 1, PI / 2));
    return { solid: b.geo() };
  },
  bar(pal) {
    const b = new Builder(), r = rng(6), w = '#8a5f3c';
    b.box(3.2, 1.02, .55, 0, .51, .35, '#a87b52'); for (let i = 0; i < 16; i++) b.box(.17, .96, .02, -1.5 + i * .2, .51, .635, i % 2 ? '#9b6f49' : '#b0835a');
    b.box(3.4, .06, .72, 0, 1.05, .35, '#efe6d6');
    for (const x of [-1.6, 1.6]) { b.box(.08, 2.6, .08, x, 1.3, -.5, w); b.box(.08, 2.35, .08, x, 1.17, .68, w); }
    for (let i = 0; i < 12; i++) { const x = -1.76 + i * .32; b.add(surf((u, v) => [x + u * .32, 2.62 - v * .3 - (v > .85 ? (v - .85) * 1.2 : 0), -.62 + Math.min(v, .85) * 1.75], 2, 8), i % 2 ? '#f6efe2' : pal.c[2]); }
    b.box(3.1, .04, .26, 0, 1.35, -.5, w); b.box(3.1, .04, .26, 0, 1.8, -.5, w); b.box(3.1, 1.0, .3, 0, .5, -.5, w);
    const cs = ['#3f5a35', '#7c2b24', '#c8913f', '#dfe8e2', '#55331e', '#2c4a5b'];
    for (const y of [1.02, 1.37, 1.82]) for (let i = 0; i < 17; i++) { const x = -1.4 + i * .175 + r() * .03; b.lathe([[.034, 0], [.036, .15], [.013, .21], [.013, .28]], cs[Math.floor(r() * 6)], M(x, y, -.5), 8); }
    for (let i = 0; i < 6; i++) b.lathe([[.03, 0], [.004, .01], [.004, .09], [.05, .15]], '#f1f4f2', M(-1.2 + i * .14, 1.08, .42), 9);
    flowers(b, dome(1.25, 1.08, .4, .17, 20, r), pal, .075, r, 1.6);
    return { solid: b.geo() };
  },
  cake(pal, linen) {
    const b = new Builder(), r = rng(9); b.add(cloth('round', 1.5, 0, linen), '#ffffff'); recolor(b, linen);
    let y = .79; b.cyl(.3, .3, .02, 0, y, 0, '#cfae69', 32); y += .01;
    for (const [R, h] of [[.25, .17], [.19, .16], [.135, .15], [.085, .13]]) { b.cyl(R, R, h, 0, y + h / 2, 0, '#fffaf0', 32); b.add(new T.TorusGeometry(R, .008, 5, 32), '#f1e4cb', M(0, y + .01, 0, 0, 1, PI / 2)); const sp = []; for (let i = 0; i < 7; i++) { const a = -.5 + i * .22 + y * 5; sp.push({ p: V(sin(a) * R, y + h, cos(a) * R), n: V(sin(a), .8, cos(a)).normalize() }); } flowers(b, sp, pal, .042, r, 1.2); y += h; }
    flowers(b, dome(0, y, 0, .06, 9, r), pal, .045, r, 1.3);
    return { solid: b.geo() };
  },
  tower(pal, linen) {
    const b = new Builder(), g = new Builder(); b.add(cloth('round', 1, 0, linen), '#ffffff'); recolor(b, linen);
    b.cyl(.34, .34, .02, 0, .785, 0, '#cfae69', 28);
    for (let l = 0; l < 5; l++) { const n = 5 - l; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i - (n - 1) / 2) * .1, z = (j - (n - 1) / 2) * .1, y = .795 + l * .12; g.lathe([[.026, 0], [.004, .006], [.004, .06], [.03, .075], [.047, .115]], '#ffffff', M(x, y, z), 9); b.cyl(.036, .02, .02, x, y + .09, z, '#eecb7c', 8); } }
    return { solid: b.geo(), glass: g.geo() };
  },
  photo(pal) {
    const b = new Builder(), r = rng(15);
    for (const x of [-1.25, 1.25]) { b.rod([x, 0, 0], [x, 2.4, 0], .03, '#cfae69'); b.box(.4, .03, .5, x, .015, 0, '#cfae69'); } b.rod([-1.25, 2.4, 0], [1.25, 2.4, 0], .03, '#cfae69');
    drape(b, [-1.2, 0], [1.2, 0], 2.38, .03, '#efe3d0', 22, 0);
    flowers(b, garland((t) => V(-1.3 + t * 1.7, 2.4 - .1 * t, .1), 60, .2, r), pal, .13, r, 1.8); flowers(b, garland((t) => V(-1.3, 2.3 - t * 1.1, .1), 32, .17, r), pal, .12, r, 1.8);
    b.add(new T.TorusGeometry(.42, .02, 6, 40), '#cfae69', M(.35, 1.5, .1)); flowers(b, dome(1.1, .05, .3, .3, 26, r), pal, .12, r, 1.8);
    return { solid: b.geo() };
  },
  lounge(pal) {
    const b = new Builder(), r = rng(17), f = '#efe6d6', w = '#8a5f3c';
    const seat = (x, z, W, ry) => { const m = M(x, 0, z, ry), part = (w0, h, d, px, py, pz, c) => b.add(new T.BoxGeometry(w0, h, d, 1, 1, 1), c, m.clone().multiply(M(px, py, pz)));
      part(W, .22, .8, 0, .28, 0, f); part(W - .1, .14, .7, 0, .45, .03, '#f8f1e4'); part(W, .5, .16, 0, .6, -.36, f); part(.16, .4, .8, -W / 2 + .02, .45, 0, f); part(.16, .4, .8, W / 2 - .02, .45, 0, f);
      for (const a of [-1, 1]) for (const c of [-1, 1]) part(.06, .17, .06, a * (W / 2 - .08), .085, c * .32, w); part(.36, .32, .12, -W / 2 + .35, .66, -.2, pal.c[0]); };
    seat(0, -.75, 2, 0); seat(-1.45, .35, .85, PI / 2); seat(1.45, .35, .85, -PI / 2);
    b.cyl(.42, .42, .04, 0, .4, .35, w, 28); b.cyl(.05, .2, .38, 0, .2, .35, w, 12); flowers(b, dome(0, .43, .35, .13, 16, r), pal, .06, r, 1.5);
    b.box(3.6, .012, 2.4, 0, .008, .1, '#d8c8ad'); b.box(3.3, .014, 2.1, 0, .009, .1, '#e7dac3');
    return { solid: b.geo() };
  },
};
const glowing = (k) => () => k;
function parasolTop(b, x, z, H, R, c1, c2) { b.rod([x, 0, z], [x, H + .3, z], .03, '#8a6a4a', 8); for (let i = 0; i < 8; i++) b.add(surf((u, v) => { const a = (i + u) / 8 * TAU; return [x + sin(a) * R * v, H + .3 - .55 * v * v - .05 * sin(u * PI) * v, z + cos(a) * R * v]; }, 4, 5), i % 2 ? c1 : c2); }
function cart(pal, top) {
  const b = new Builder(), c = pal.c[0]; b.box(1.5, .7, .75, 0, .72, 0, '#f7f0e3'); b.box(1.52, .16, .77, 0, .9, 0, c); b.box(1.62, .05, .87, 0, 1.09, 0, '#8a5f3c');
  for (const z of [-.42, .42]) { b.add(new T.TorusGeometry(.33, .025, 6, 26), '#cfae69', M(-.42, .35, z)); for (let i = 0; i < 5; i++) { const a = i / 5 * PI; b.rod([-.42 - cos(a) * .32, .35 - sin(a) * .32, z], [-.42 + cos(a) * .32, .35 + sin(a) * .32, z], .01, '#cfae69', 4); } }
  b.rod([.6, 0, .3], [.6, .4, .3], .025, '#cfae69'); b.rod([.6, 0, -.3], [.6, .4, -.3], .025, '#cfae69');
  for (const x of [-.7, .7]) for (const z of [-.34, .34]) b.rod([x, 1.1, z], [x, 2.15, z], .02, '#cfae69');
  for (let i = 0; i < 8; i++) b.add(surf((u, v) => [-.88 + (i + u) * .22, 2.32 - .22 * Math.abs(v * 2 - 1) ** 2 - (Math.abs(v - .5) > .44 ? .1 : 0), -.55 + v * 1.1], 2, 12), i % 2 ? '#fbf5e9' : c); top(b); return { solid: b.geo() };
}
Object.assign(items, {
  band(pal) {
    const b = new Builder(), k = '#1d1b20', m = '#c9ccd2'; b.box(5.2, .3, 3.2, 0, .15, 0, '#3a2d25'); b.box(5.1, .02, 3.1, 0, .31, 0, '#6d4f39'); const y = .32;
    for (const s of [-1, 1]) { b.rod([s * 2.5, 0, -1.5], [s * 2.5, 3, -1.5], .05, k); for (let i = 0; i < 3; i++) { b.cyl(.09, .12, .22, s * 2.5 - s * (i + 1) * .55, 2.85, -1.4, k, 10); b.cyl(.085, .085, .02, s * 2.5 - s * (i + 1) * .55, 2.73, -1.4, '#ffdc9a', 10); } } b.rod([-2.5, 3, -1.5], [2.5, 3, -1.5], .05, k);
    drape(b, [-2.45, -1.52], [2.45, -1.52], 2.95, y, '#5b2230', 30, 0);
    b.add(new T.CylinderGeometry(.29, .29, .38, 24), '#8c1f2e', M(0, y + .3, -.55, 0, 1, PI / 2)); b.add(new T.CylinderGeometry(.27, .27, .39, 24), '#f6efe2', M(0, y + .3, -.55, 0, 1, PI / 2));
    for (const [x, z, h, R] of [[-.3, -.75, .72, .15], [.3, -.75, .72, .15], [-.62, -.95, .55, .17], [.62, -1, .4, .21]]) { b.cyl(R, R, .2, x, y + h - .1, z, '#8c1f2e', 18); b.cyl(R * .97, R * .97, .21, x, y + h - .1, z, '#f6efe2', 18); b.rod([x, y, z], [x, y + h - .2, z], .012, m); }
    for (const [x, z, h] of [[-.85, -.6, 1.05], [.85, -.65, 1.15]]) { b.rod([x, y, z], [x, y + h, z], .012, m); b.cyl(.01, .22, .03, x, y + h, z, '#d9b257', 22); }
    for (const x of [-1.5, 0, 1.5]) { b.cyl(.14, .15, .02, x, y + .01, 1, k, 16); b.rod([x, y, 1], [x, y + 1.35, 1], .012, m); b.rod([x, y + 1.35, 1], [x, y + 1.45, 1.18], .01, m); b.add(new T.SphereGeometry(.035, 10, 8), k, M(x, y + 1.46, 1.21)); }
    for (const [x, c] of [[-1.75, '#c98a3b'], [1.75, '#7c2b24']]) { b.box(.6, .55, .32, x, y + .28, -.7, k); b.box(.54, .4, .02, x, y + .26, -.53, '#4a464d'); b.cyl(.17, .17, .06, x, y + .35, -.2, c, 20); const q = M(x, y + .42, -.15, 0, 1, PI / 2 - .2); b.add(new T.CylinderGeometry(.19, .19, .06, 22), c, q); b.add(new T.CylinderGeometry(.14, .14, .06, 22), c, M(x, y + .64, -.19, 0, 1, PI / 2 - .2)); b.rod([x, y + .7, -.18], [x, y + 1.3, -.32], .025, '#3f2a1b'); }
    return { solid: b.geo() };
  },
  letters() {
    const b = new Builder(), H = 1.35, w = .72, c = '#fbf6ea', t = .17, bulbs = [];
    const st = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); b.add(new T.BoxGeometry(L + t * .9, t, .22), c, M((x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 1, 0, a)); const n = Math.max(2, Math.round(L / .17)); for (let i = 0; i <= n; i++) bulbs.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
    const a = t / 2, z = H; let x = -1.93;
    b.add(new T.TorusGeometry(.5, a, 4, 40).scale(.78, 1.2, 1.3), c, M(x + .4, H / 2 + .02, 0)); for (let i = 0; i < 18; i++) bulbs.push([x + .4 + sin(i / 18 * TAU) * .39, H / 2 + .02 + cos(i / 18 * TAU) * .6]);
    x += 1.05; st(x, a, x, z - a); st(x, z - a, x + w, z - a); st(x, z * .56, x + w * .75, z * .56); st(x + w * .92, z * .46, x + w * .92, z * .16); st(x, a, x + w * .75, a);
    x += 1.05; st(x, a, x, z - a); st(x + w, a, x + w, z - a); st(x, a + .1, x + w, z - a - .1);
    x += 1.05; st(x + w, a, x + w, z - a); st(x, z * .5, x, z - a); st(x, z * .46, x + w, z * .46);
    for (const [px, py] of bulbs) b.add(new T.SphereGeometry(.032, 7, 5), '#ffe3a6', M(px, py, .13), glowing(2.6)); b.box(4.2, .03, .5, 0, .015, 0, '#cbb48a'); return { solid: b.geo() };
  },
  sparks() {
    const b = new Builder(), r = rng(12); b.box(.26, .3, .22, 0, .15, 0, '#1c1b1f'); b.cyl(.05, .05, .03, 0, .31, 0, '#c9a55d', 12);
    for (let i = 0; i < 240; i++) { const t = r(), a = r() * TAU, sp = .06 + r() * .42, h = 2.3 * (1 - (1 - t) ** 2) * (.6 + r() * .4), q = .32 + h; b.add(new T.OctahedronGeometry(.011 + r() * .01), r() < .5 ? '#ffd98a' : '#fff4d2', M(sin(a) * sp * t * t, q, cos(a) * sp * t * t, 0, [1, 3, 1]), glowing(3)); }
    return { solid: b.geo() };
  },
  coffee: (pal) => cart(pal, (b) => { b.box(.55, .36, .4, -.3, 1.3, 0, '#c4c6c9'); b.box(.57, .06, .42, -.3, 1.5, 0, '#8c1f2e'); b.box(.4, .1, .06, -.3, 1.22, .22, '#26252b'); for (let i = 0; i < 6; i++) b.cyl(.035, .025, .06, .2 + (i % 3) * .1, 1.15 + (i > 2 ? .06 : 0), .15, '#ffffff', 10); b.cyl(.08, .08, .24, .5, 1.24, -.1, '#5a3b26', 14); }),
  icecream: (pal) => cart(pal, (b) => { ['#f7d9dc', '#fff3d6', '#9a6b4a', '#cfe3c0', '#f2b36b', '#e88f9d'].forEach((c, i) => { const x = -.5 + (i % 3) * .34, z = i < 3 ? .16 : -.18; b.cyl(.13, .13, .08, x, 1.15, z, '#d5d7da', 18); b.add(new T.SphereGeometry(.115, 14, 8), c, M(x, 1.18, z, 0, [1, .6, 1])); }); for (let i = 0; i < 5; i++) b.cyl(.05, .008, .16, .55, 1.2 + i * .04, .1, '#d9a45e', 10); }),
  grill() {
    const b = new Builder(), k = '#29282c'; b.box(2.4, .8, .7, 0, .45, 0, '#a87b52'); for (let i = 0; i < 12; i++) b.box(.17, .74, .02, -1.1 + i * .2, .45, .36, i % 2 ? '#9b6f49' : '#b0835a'); b.box(2.5, .06, .8, 0, .88, 0, '#e4dccd');
    b.box(1.2, .2, .62, -.5, .98, 0, k); b.box(1.1, .02, .52, -.5, 1.07, 0, '#ff7a2f'); for (let i = 0; i < 14; i++) b.box(.015, .015, .56, -1.03 + i * .082, 1.1, 0, '#6b6a70');
    for (let i = 0; i < 9; i++) { const x = -.95 + i * .11; if (i % 3) b.rod([x, 1.13, -.2], [x, 1.13, .2], .028, i % 2 ? '#8a4424' : '#a3582c', 7); else b.box(.09, .05, .16, x, 1.13, 0, '#6d3a22'); }
    for (const [x, c] of [[.4, '#c5442f'], [.65, '#6f9140'], [.9, '#e6b04a']]) { b.lathe([[0, 0], [.08, .01], [.11, .09]], '#ffffff', M(x, .91, .1), 14); b.add(new T.SphereGeometry(.09, 10, 6), c, M(x, .97, .1, 0, [1, .4, 1])); }
    for (const x of [-1.2, 1.2]) b.rod([x, 0, -.38], [x, 2.35, -.38], .035, k); b.add(surf((u, v) => [-1.4 + u * 2.8, 2.45 - .3 * v - .04 * Math.abs(sin(u * PI * 7)) * v, -.55 + v * 1.3], 60, 5), '#f6efe2'); for (const x of [-1.2, 1.2]) b.rod([x, 2.3, -.38], [x, 2.22, .6], .02, k); return { solid: b.geo() };
  },
  booth() {
    const b = new Builder(), k = '#201f24'; b.cyl(.62, .66, .14, 0, .07, 0, k, 40); b.cyl(.56, .56, .02, 0, .15, 0, '#f3ebdc', 40); for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; b.add(new T.SphereGeometry(.018, 6, 4), '#ffe3a6', M(sin(a) * .64, .11, cos(a) * .64), glowing(2.6)); }
    b.rod([0, .05, 0], [1, .05, 0], .03, k); b.tube([[1, .05, 0], [1.12, .5, 0], [1.1, 1.1, 0], [.98, 1.45, 0]], .022, k, 12, 6); b.box(.03, .17, .1, .96, 1.5, 0, '#4a4850'); b.add(new T.TorusGeometry(.14, .014, 6, 26), '#fff6e0', M(.94, 1.5, 0, PI / 2), glowing(2)); return { solid: b.geo() };
  },
  balloons(pal) {
    const b = new Builder(), r = rng(31), cs = [...pal.c, '#d9b56c']; for (let i = 0; i < 130; i++) { const t = i / 129 * PI, R = .11 + r() * .13, x = -cos(t) * 1.65 + (r() - .5) * .34, y = Math.max(R, .15 + sin(t) * 2.5 + (r() - .5) * .34); b.add(new T.SphereGeometry(R, 12, 9), cs[Math.floor(r() * 4)], M(x, y, (r() - .5) * .42, 0, [1, 1.12, 1])); }
    flowers(b, dome(-1.65, .05, .35, .26, 20, r), pal, .1, r); flowers(b, dome(1.65, .05, .35, .26, 20, r), pal, .1, r); return { solid: b.geo() };
  },
  welcome(pal) {
    const b = new Builder(), r = rng(41), w = '#8a5f3c'; for (const s of [-1, 1]) b.rod([s * .38, 0, .22], [s * .06, 1.85, -.08], .022, w); b.rod([0, 0, -.42], [0, 1.75, -.08], .022, w); b.box(.8, .035, .06, 0, .56, .16, w);
    const q = (px, py, W, h, c, d) => b.add(new T.BoxGeometry(W, h, .02), c, M(0, 1.12, .07 + d, 0, 1, -.17).multiply(M(px, py, 0))); q(0, 0, .8, 1.08, '#fbf6ec', 0); q(0, 0, .74, 1.02, '#efe3cd', .003); q(0, .26, .44, .05, w, .012); q(0, .14, .3, .025, w, .012); for (let i = 0; i < 4; i++) q(0, -.05 - i * .09, .5 - (i % 2) * .12, .012, '#b89a74', .012);
    flowers(b, garland((t) => V(-.42 + t * .5, 1.66 - .05 * t, .06), 16, .08, r), pal, .075, r, 2); flowers(b, dome(.36, .02, .3, .17, 14, r), pal, .08, r, 2); return { solid: b.geo() };
  },
  gifts(pal, linen) {
    const b = new Builder(), r = rng(43); b.add(cloth('long', 8, 1.6, linen), '#ffffff', M(0, 0, 0, PI / 2)); recolor(b, linen); const y = .775;
    for (const [x, z, w, h, c] of [[-.5, -.12, .34, .26, 0], [-.46, -.12, .24, .2, 1], [-.1, .05, .28, .2, 2], [.18, -.2, .22, .34, 0]]) { const Y = y + (c === 1 ? .26 : 0); b.box(w, h, w * .85, x, Y + h / 2, z, pal.c[c]); b.box(w * 1.01, h * 1.01, .035, x, Y + h / 2, z, '#d9b56c'); b.box(.035, h * 1.01, w * .86, x, Y + h / 2, z, '#d9b56c'); b.add(LEAF, '#d9b56c', M(x, Y + h, z, .6, .12)); b.add(LEAF, '#d9b56c', M(x, Y + h, z, 3.7, .12)); }
    b.box(.3, .02, .22, .5, y + .02, .15, '#7a2f3b', .2); b.box(.28, .025, .2, .5, y + .03, .15, '#fbf6ec', .2); flowers(b, dome(.6, y + .06, -.18, .12, 16, r), pal, .06, r, 2); return { solid: b.geo() };
  },
  kids(pal) {
    const b = new Builder(), w = '#a47b55'; b.box(3.2, .012, 2.6, 0, .008, 0, '#e9d9bd'); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78, c = a + TAU / 4; b.rod([-.7 + sin(a) * .75, 0, -.35 + cos(a) * .75], [-.7 - sin(a) * .12, 2, -.35 - cos(a) * .12], .02, w); if (i !== 3) b.add(surf((u, v) => { const k = 1 - v * .97; return [-.7 + (sin(a) * (1 - u) + sin(c) * u) * .74 * k, v * 1.75, -.35 + (cos(a) * (1 - u) + cos(c) * u) * .74 * k]; }, 6, 6), i % 2 ? '#fbf5e9' : pal.c[0]); }
    b.cyl(.36, .36, .03, .85, .45, .3, '#fffaf0', 26); b.cyl(.04, .14, .44, .85, .22, .3, w, 10); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; b.cyl(.13, .12, .26, .85 + sin(a) * .58, .13, .3 + cos(a) * .58, [pal.c[0], '#e8c06f', '#9cb98a', pal.c[2]][i], 14); }
    ['#d8675a', '#e8c06f', '#7fa7c4', '#9cb98a'].forEach((c, i) => b.box(.13, .13, .13, .72 + (i % 3) * .13, .53 + (i === 3 ? .13 : 0), .3 + (i % 2) * .05, c, i)); b.add(new T.SphereGeometry(.17, 16, 12), '#d8675a', M(-.2, .17, .85)); return { solid: b.geo() };
  },
  swing(pal) {
    const b = new Builder(), r = rng(51), w = '#8a6242'; for (const s of [-1, 1]) for (const z of [-.6, .6]) b.rod([s * 1.25, 0, z], [s * 1.12, 2.35, 0], .045, w); b.rod([-1.3, 2.35, 0], [1.3, 2.35, 0], .05, w); for (const s of [-1, 1]) b.rod([s * .58, 2.35, 0], [s * .58, .52, 0], .012, '#d8c7a4', 5);
    b.box(1.3, .05, .42, 0, .5, 0, '#a47b55'); b.box(1.22, .07, .38, 0, .56, 0, '#f6efe2'); flowers(b, garland((t) => V(-1.2 + t * 2.1, 2.4, .05), 56, .15, r), pal, .11, r, 2); flowers(b, garland((t) => V(-.58, 2.3 - t * 1.3, 0), 22, .06, r), pal, .075, r, 2); return { solid: b.geo() };
  },
  firepit() {
    const b = new Builder(), r = rng(61); for (let l = 0; l < 2; l++) for (let i = 0; i < 12; i++) { const a = (i + l * .5) / 12 * TAU; b.box(.27, .17, .16, sin(a) * .5, .09 + l * .175, cos(a) * .5, i % 3 ? '#9c9184' : '#85796c', a); } b.cyl(.44, .44, .1, 0, .06, 0, '#2b2320', 20);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; b.rod([sin(a) * .33, .15, cos(a) * .33], [0, .42, 0], .04, '#4a3323', 7); } for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * .2, h = .35 + r() * .4; b.add(new T.ConeGeometry(.055, h, 6), i % 2 ? '#ffb347' : '#ff7a2f', M(sin(a) * d, .25 + h / 2, cos(a) * d, 0, 1, (r() - .5) * .3, (r() - .5) * .3), glowing(2.4)); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78; b.add(new T.CylinderGeometry(.17, .17, .8, 14), '#7d5d42', M(sin(a) * 1.05, .19, cos(a) * 1.05, a, 1, 0, PI / 2)); b.box(.7, .04, .28, sin(a) * 1.05, .37, cos(a) * 1.05, '#efe3cd', a); } return { solid: b.geo() };
  },
  heater() { const b = new Builder(), m = '#b9bcc1'; b.cyl(.2, .23, .5, 0, .25, 0, '#3a393e', 20); b.rod([0, .5, 0], [0, 1.9, 0], .032, m); b.cyl(.13, .1, .24, 0, 2, 0, '#ff9a4d', 16); b.cyl(.04, .42, .16, 0, 2.2, 0, m, 26); return { solid: b.geo() }; },
  car(pal) {
    const b = new Builder(), r = rng(71), c = '#efe3c8', d = '#2a2626', ch = '#d4d7dc';
    const ext = (pts, w, col, y = 0, bev = .1) => { const s = new T.Shape(); s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map((p) => new T.Vector2(...p))); s.closePath(); b.add(new T.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .8, bevelSegments: 4, curveSegments: 26 }), col, M(0, y, -(w - bev * 2) / 2)); };
    ext([[-2, .42], [-2.02, .7], [-1.75, .95], [-1, 1.02], [0, 1.02], [.9, 1.02], [1.6, .95], [1.95, .72], [1.95, .42]], 1.42, c); ext([[-1.35, .98], [-1.05, 1.36], [-.5, 1.56], [.15, 1.55], [.6, 1.32], [.85, .98]], 1.2, '#6b2432'); ext([[-1.12, 1.03], [-.9, 1.32], [-.45, 1.46], [.1, 1.45], [.45, 1.27], [.66, 1.03]], 1.245, '#2f3a45', 0, .03);
    for (const x of [-.3]) b.box(.06, .5, 1.27, x, 1.25, 0, '#6b2432');
    for (const x of [-1.28, 1.22]) for (const s of [-1, 1]) { b.add(new T.SphereGeometry(.5, 20, 12, 0, TAU, 0, PI / 2), '#6b2432', M(x, .4, s * .66, 0, [1.12, .95, .42])); const q = (R, w, k, o = 0) => b.add(new T.CylinderGeometry(R, R, w, 24), k, M(x, .33, s * (.74 + o), 0, 1, PI / 2)); q(.33, .2, d); q(.23, .21, '#f6f1e6'); q(.16, .22, ch); q(.05, .24, '#6b2432'); }
    for (const s of [-1, 1]) { b.box(1.6, .06, .16, -.03, .34, s * .74, d); b.add(new T.SphereGeometry(.13, 16, 12), '#fff6dc', M(1.93, .74, s * .48, 0, [.6, 1, 1]), glowing(1.4)); b.add(new T.TorusGeometry(.135, .02, 6, 22), ch, M(1.95, .74, s * .48, PI / 2)); b.box(.16, .025, .02, -.55, .88, s * .74, ch); }
    for (const x of [2.1, -2.12]) b.rod([x, .42, -.72], [x, .42, .72], .045, ch, 8); for (let i = 0; i < 7; i++) b.box(.02, .3, .025, 2.0, .68, -.18 + i * .06, ch);
    for (const s of [-1, 1]) b.rod([1.98, .86, 0], [.8, 1.1, s * .6], .014, '#fff8ea', 5); flowers(b, dome(1.72, .98, 0, .17, 18, r), pal, .08, r, 2); return { solid: b.geo() };
  },
  castle() {
    const b = new Builder(), C = ['#e4695e', '#f0c04f', '#5b9fd0', '#7fb86a']; const roll = (x0, z0, x1, z1, y, R, c) => { b.rod([x0, y, z0], [x1, y, z1], R, c, 14); };
    b.box(4, .4, 3.4, 0, .2, 0, '#5b9fd0'); for (let i = 0; i < 9; i++) roll(-1.7, -1.35 + i * .32, 1.7, -1.35 + i * .32, .42, .16, i % 2 ? '#f0c04f' : '#f7ead0');
    for (let l = 0; l < 4; l++) { const y = .65 + l * .3, c = C[l % 4]; roll(-1.75, -1.5, 1.75, -1.5, y, .17, c); for (const s of [-1, 1]) if (l < 3) roll(s * 1.8, -1.4, s * 1.8, 1.3, y, .17, c); }
    for (const [x, z, h, c] of [[-1.8, -1.5, 2.5, 0], [1.8, -1.5, 2.5, 0], [-1.8, 1.45, 2, 1], [1.8, 1.45, 2, 1]]) { for (let i = 0; i < 6; i++) b.add(new T.TorusGeometry(.2, .19, 10, 20), C[(c + i) % 2 ? 1 : 0], M(x, .3 + i * (h - .3) / 5.4, z, 0, 1, PI / 2)); b.add(new T.ConeGeometry(.45, .85, 18), C[2 + c], M(x, h + .5, z)); b.rod([x, h + .9, z], [x, h + 1.25, z], .015, '#fff'); b.add(LEAF, '#e4695e', M(x, h + 1.15, z, PI / 2, .3)); }
    b.add(new T.CylinderGeometry(.18, .18, 1.6, 14), '#7fb86a', M(0, .22, 1.8, 0, 1, 0, PI / 2)); return { solid: b.geo() };
  },
  screen() {
    const b = new Builder(), k = '#1c1b1f'; for (const s of [-1, 1]) { b.rod([s * 1.9, 0, 0], [s * 1.9, 2.95, 0], .04, k); b.rod([s * 1.9, 0, -.5], [s * 1.9, .02, .5], .035, k); b.rod([s * 1.9, 1.1, 0], [s * 1.9, 0, -.5], .022, k); } b.box(3.86, 2.2, .05, 0, 1.85, 0, k);
    b.add(surf((u, v) => [(u - .5) * 3.66, .85 + v * 2, .032], 1, 1), '#f7dcc0', null, (p) => .55 + p.y * .32); b.add(new T.CircleGeometry(.36, 30), '#fff0c4', M(.7, 2.05, .04), glowing(1.7)); b.add(surf((u, v) => [(u - .5) * 3.66, .85 + v * (.55 + .3 * sin(u * 5 + 1)), .046], 40, 1), '#7a4b62'); b.add(surf((u, v) => [(u - .5) * 3.66, .85 + v * (.32 + .16 * sin(u * 8)), .052], 40, 1), '#4a3350'); return { solid: b.geo() };
  },
  popcorn: (pal) => cart({ c: ['#d8574b'] }, (b) => { const r = rng(75); for (const x of [-.42, .42]) for (const z of [-.26, .26]) b.rod([x, 1.1, z], [x, 1.8, z], .018, '#d8574b'); b.box(.92, .09, .6, 0, 1.82, 0, '#d8574b'); for (let i = 0; i < 260; i++) { const a = r() * TAU, d = Math.sqrt(r()); b.add(new T.IcosahedronGeometry(.032, 0), r() < .4 ? '#f6d98a' : '#fff7de', M(sin(a) * d * .38, 1.13 + (1 - d) * .28 * r() + .02, cos(a) * d * .23, a)); } b.cyl(.09, .07, .12, 0, 1.68, 0, '#c4c6c9', 14); }),
  hightop(pal, linen) {
    const b = new Builder(), r = rng(77); b.add(surf((u, v) => { const a = u * TAU, R = v < .5 ? .36 - .22 * Math.sin(v * PI) : .14 + .2 * Math.pow((v - .5) * 2, 1.4), f = 1 + .05 * sin(a * 8); return [sin(a) * R * f, 1.08 * (1 - v) + .01, cos(a) * R * f]; }, 48, 14), linen); b.cyl(.37, .37, .025, 0, 1.09, 0, linen, 34);
    flowers(b, dome(0, 1.14, 0, .09, 14, r), pal, .055, r, 2); for (const [x, z] of [[.22, .08], [-.2, .13], [.02, -.24]]) { b.lathe([[.032, 0], [.004, .008], [.004, .09], [.028, .1], [.026, .22]], '#eef2f0', M(x, 1.1, z), 10); b.cyl(.022, .02, .07, x, 1.24, z, '#eecb7c', 8); } return { solid: b.geo() };
  },
  olive() {
    const b = new Builder(); b.lathe([[0, 0], [.27, 0], [.34, .42], [.37, .5], [.33, .52], [.31, .46], [0, .46]], '#c9825a', null, 24); b.rod([0, .45, 0], [.05, 1.25, .02], .05, '#7b6a56', 8, .035); b.rod([.05, 1.2, .02], [-.16, 1.65, 0], .025, '#7b6a56'); b.rod([.05, 1.2, .02], [.24, 1.6, .05], .025, '#7b6a56');
    return { solid: withLeaves(b, foliage([{ c: [-.12, 1.75, 0], r: [.42, .36, .4], n: 420 }, { c: [.22, 1.7, .06], r: [.38, .32, .38], n: 360 }, { c: [.03, 2.05, 0], r: [.34, .3, .34], n: 300 }], .06, ['#7f9168', '#93a57c', '#6c7f58'], 5)).geo() };
  },
  buffet(pal, linen) {
    const b = new Builder(), r = rng(79), y = .775, m = '#c7cace'; b.add(cloth('long', 8, 3.2, linen), '#ffffff', M(0, 0, 0, PI / 2)); recolor(b, linen);
    for (const x of [-1.2, -.55]) { b.box(.52, .12, .36, x, y + .13, .05, m); b.add(new T.CylinderGeometry(.18, .18, .5, 20, 1, false, 0, PI), m, M(x, y + .2, .05, 0, 1, 0, PI / 2)); b.box(.14, .025, .03, x, y + .37, .1, '#c9a55d'); for (const s of [-.2, .2]) b.box(.03, .1, .3, x + s, y + .04, .05, '#9b9ea3'); }
    for (const [h, R] of [[.04, .24], [.22, .18], [.38, .12]]) { b.cyl(R, R, .015, .12, y + h, 0, '#fffaf0', 26); for (let i = 0; i < R * 60; i++) { const a = i / (R * 60) * TAU; b.add(new T.SphereGeometry(.028, 8, 6), ['#d8574b', '#f0c98a', '#8fae6b', '#8a5a3c'][i % 4], M(.12 + sin(a) * R * .8, y + h + .03, cos(a) * R * .8)); } } b.rod([.12, y, 0], [.12, y + .5, 0], .012, '#c9a55d');
    b.box(.62, .03, .4, .75, y + .02, .08, '#9a6b45'); for (let i = 0; i < 40; i++) b.box(.07, .035, .05, .5 + (i % 8) * .07, y + .06, -.06 + Math.floor(i / 8) * .07, ['#f0d58a', '#b5483c', '#f7efd8', '#7a2f3b'][Math.floor(i / 2) % 4], r() * 2);
    b.lathe([[0, 0], [.17, .02], [.24, .13]], '#fff', M(1.3, y, .05), 20); for (let i = 0; i < 40; i++) { const a = r() * TAU, d = r() * .17; b.add(LEAF, r() < .7 ? '#7ba24c' : '#d8574b', M(1.3 + sin(a) * d, y + .1 + r() * .06, .05 + cos(a) * d, a, .11, -.4)); } flowers(b, dome(-.2, y + .05, -.25, .15, 18, r), pal, .08, r, 2); return { solid: b.geo() };
  },
  piano() {
    const b = new Builder(), k = '#141316', s = new T.Shape(); s.moveTo(-.75, 0); s.lineTo(.75, 0); s.lineTo(.75, -.55); s.bezierCurveTo(.72, -1.05, .2, -.95, .1, -1.5); s.bezierCurveTo(0, -1.95, -.72, -1.95, -.75, -1.45); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: .28, bevelEnabled: false, curveSegments: 24 });
    b.add(g, k, M(0, .66 + .28, 0, 0, 1, PI / 2).multiply(M(0, 0, 0, 0, [1, -1, 1])).multiply(M(0, 0, 0, 0, [1, -1, 1]))); const lid = new T.ExtrudeGeometry(s, { depth: .025, bevelEnabled: false, curveSegments: 24 }); b.add(lid, '#1d1b20', new T.Matrix4().makeTranslation(-.75, .97, 0).multiply(new T.Matrix4().makeRotationZ(.62)).multiply(M(.75, 0, 0, 0, 1, PI / 2)));
    const G = new T.ExtrudeGeometry(s, { depth: .01, bevelEnabled: false }); b.add(G, '#c79a4e', M(0, .955, 0, 0, .94, PI / 2)); b.rod([.6, .95, -.4], [.42, 1.8, -.4], .012, '#c9a55d');
    b.box(1.5, .1, .34, 0, .7, .15, k); b.box(1.36, .03, .17, 0, .765, .2, '#fbf8f0'); for (let i = 0; i < 35; i++) if (![2, 6].includes(i % 7)) b.box(.018, .025, .1, -.65 + i * .039, .785, .16, '#111'); b.box(.8, .26, .02, 0, 1.08, -.05, k);
    for (const [x, z] of [[-.62, 0], [.62, 0], [-.35, -1.4]]) b.cyl(.05, .035, .68, x, .34, z, k, 12); b.box(.75, .08, .34, 0, .48, .75, '#2b1c1c'); for (const x of [-.32, .32]) for (const z of [.62, .88]) b.rod([x, 0, z], [x, .46, z], .02, k); return { solid: b.geo() };
  },
  lectern(pal) {
    const b = new Builder(), r = rng(81); b.box(.62, 1.02, .42, 0, .53, 0, '#7d5638'); b.box(.5, .8, .02, 0, .54, .22, '#94694a'); b.box(.7, .05, .5, 0, .03, 0, '#5a3d28'); b.add(new T.BoxGeometry(.7, .04, .52), '#5a3d28', M(0, 1.09, -.01, 0, 1, .25)); b.box(.3, .012, .22, 0, 1.13, 0, '#fbf8f0'); b.tube([[.2, 1.05, .14], [.2, 1.25, .13], [.12, 1.38, .02]], .008, '#222', 8, 5); b.add(new T.SphereGeometry(.028, 10, 8), '#222', M(.11, 1.39, 0)); flowers(b, garland((t) => V(-.3 + t * .6, 1.0, .25), 18, .08, r), pal, .07, r, 2); return { solid: b.geo() };
  },
  parasol(pal) { const b = new Builder(); b.cyl(.28, .32, .09, 0, .045, 0, '#d8cdbb', 20); parasolTop(b, 0, 0, 2.35, 1.45, '#fbf5e9', pal.c[0]); return { solid: b.geo() }; },
});
function recolor(b, hex) { const c = new T.Color(hex), n = b.p.length / 3; for (let i = 0; i < n; i++) { const s = Math.min(1, .72 + .28 * b.p[i * 3 + 1] / .76); b.c[i * 3] = c.r * s; b.c[i * 3 + 1] = c.g * s; b.c[i * 3 + 2] = c.b * s; } }
function tint(g) { return g; }

/* ---------- гирлянди, колове, фенери ---------- */
export function pole() { const b = new Builder(); b.rod([0, 0, 0], [0, 4.2, 0], .055, '#6b5140', 8, .045); b.cyl(.24, .28, .1, 0, .05, 0, '#4a3828', 14); b.add(new T.SphereGeometry(.075, 10, 8), '#c9a55d', M(0, 4.24, 0)); return b.geo(); }
export function lantern() {
  const b = new Builder(), c = '#b98d56', R = (v) => .05 + .25 * Math.pow(sin(PI * Math.min(1, .12 + v * .8)), .8);
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, pts = []; for (let j = 0; j <= 5; j++) { const v = j / 5; pts.push([sin(a) * R(v), -v * .52, cos(a) * R(v)]); } b.tube(pts, .006, c, 7, 3); }
  for (const v of [0, .3, .6, 1]) b.add(new T.TorusGeometry(R(v), .009, 4, 22), c, M(0, -v * .52, 0, 0, 1, PI / 2));
  b.rod([0, 0, 0], [0, .3, 0], .005, '#3b2a1c', 4); return b.geo();
}
export function wires(spans) { // spans: [[a,b,sag]]
  const b = new Builder(), bulbs = [], hang = [];
  for (const [p, q, sag] of spans) {
    const L = Math.hypot(q[0] - p[0], q[2] - p[2]), at = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t], pts = [];
    for (let i = 0; i <= 10; i++) pts.push(at(i / 10)); b.tube(pts, .012, '#2c211a', 14, 4);
    const n = Math.round(L / .48); for (let i = 1; i < n; i++) { const a = at(i / n); a[1] -= .07; bulbs.push(a); }
    hang.push(at(.5));
  }
  return { geo: b.geo(), bulbs, hang };
}

/* ---------- природа ---------- */
export function palm(seed) {
  const b = new Builder(), r = rng(seed), H = 7 + r() * 2.5, lean = 1.6 + r(), path = (t) => V(lean * t * t, H * t, .3 * sin(t * 3));
  const N = 18; for (let i = 0; i < N; i++) { const a = path(i / N), c = path((i + 1) / N), R = .2 - .09 * i / N; b.rod(a.toArray(), c.toArray(), R * .9, i % 2 ? '#7d654b' : '#8b7256', 9, R * 1.06); }
  const top = path(1), cs = ['#4c7038', '#5b8040', '#3f6233', '#6b8d47'];
  for (let f = 0; f < 19; f++) {
    const a = f * 2.4 + r() * .3, up = .95 - f / 19 * 1.25, L = 3 + r() * .7, sp = (t) => V(sin(a) * L * t * (1 - .12 * t), up * L * .55 * t - 1.9 * t * t, cos(a) * L * t * (1 - .12 * t)).add(top);
    const c = f > 16 ? '#9b8a51' : cs[f % 4], P = [], S = [], side = V(cos(a), 0, -sin(a));
    const n = 26; for (let i = 1; i < n; i++) { const t = i / n, o = sp(t), d = sp(t + .02).sub(o).normalize(), l = .85 * Math.pow(sin(PI * Math.min(.97, t * .85 + .14)), .7);
      for (const s of [-1, 1]) { const tip = o.clone().addScaledVector(side, s * l * .8).addScaledVector(d, l * .5); tip.y -= l * .38; const e = o.clone().addScaledVector(d, .11); P.push(...o, ...e, ...tip); S.push(.8, .8, 1.15); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const na = g.attributes.normal.array; for (let i = 0; i < na.length; i += 3) if (na[i + 1] < 0) { na[i] *= -1; na[i + 1] *= -1; na[i + 2] *= -1; }
    g.setAttribute('shade', new T.Float32BufferAttribute(S, 1)); b.add(g, c);
    const pts = []; for (let i = 0; i <= 5; i++) pts.push(sp(i / 5).toArray()); b.tube(pts, .02, '#8a9a55', 6, 3);
  }
  return b.geo();
}
export function tree(seed) {
  const b = new Builder(), r = rng(seed), H = 3 + r(); b.rod([0, 0, 0], [.15, H, 0], .22, '#5d4a38', 9, .13); const bl = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + r(), d = i < 6 ? 1.5 + r() * .5 : .3, y = H + (i < 6 ? r() * 1.4 : 2 + r() * .5); bl.push({ c: [sin(a) * d, y, cos(a) * d], r: [1.5 + r() * .4, 1.15 + r() * .3, 1.5 + r() * .4], n: 330 }); b.rod([.1, H - .5, 0], [sin(a) * d * .7, y - .3, cos(a) * d * .7], .07, '#5d4a38', 5, .03); }
  return withLeaves(b, foliage(bl, .17, ['#5f7f3a', '#6f8f45', '#4f6f33', '#7d9a4e'], seed)).geo();
}
export function cypress(seed) { const b = new Builder(); b.cyl(.1, .14, .7, 0, .35, 0, '#5d4a38', 7); return withLeaves(b, foliage([{ c: [0, 2.2, 0], r: [.75, 1.9, .75], n: 700 }, { c: [0, 4.2, 0], r: [.58, 2.2, .58], n: 700 }, { c: [0, 5.9, 0], r: [.3, 1.4, .3], n: 260 }], .14, ['#3f5a33', '#4a6839', '#36502e'], seed)).geo(); }
export function pine(seed) {
  const b = new Builder(), r = rng(seed); b.cyl(.06, .2, 7.5, 0, 3.75, 0, '#59422f', 7); const P = [], N = [], C = [], cs = ['#33502f', '#3d5d36', '#2b4529'].map((c) => new T.Color(c));
  for (let l = 0; l < 17; l++) { const t = l / 17, y = 1 + t * 7, R = (1 - t) * 2 + .22; for (let i = 0; i < 46; i++) { const a = r() * TAU, w = .2 + .16 * (1 - t), R1 = R * (.75 + r() * .3), c = cs[i % 3], o = V(0, y + .35, 0), e = V(sin(a) * R1, y - .28 - r() * .25, cos(a) * R1), s = V(cos(a) * w, 0, -sin(a) * w), m = o.clone().lerp(e, .6);
    for (const [v, k] of [[o, .45], [m.clone().add(s), .85], [e, 1.15], [o, .45], [e, 1.15], [m.clone().sub(s), .85]]) { P.push(v.x, v.y, v.z); const n = V(v.x, .9, v.z).normalize(); N.push(n.x, n.y, n.z); C.push(c.r * k, c.g * k, c.b * k); } } }
  return withLeaves(b, { P, N, C }).geo();
}
export function vineRow(len, seed) {
  const b = new Builder(), r = rng(seed), bl = []; for (let x = -len / 2; x <= len / 2; x += 4) b.cyl(.04, .04, 1.8, x, .9, 0, '#7a6248', 5);
  for (let x = -len / 2; x < len / 2; x += .9) { b.rod([x, 0, 0], [x + .1, .8, 0], .03, '#5d4530', 5); bl.push({ c: [x, 1.2 + r() * .12, 0], r: [.62, .55, .34], n: 46 }); }
  return withLeaves(b, foliage(bl, .15, ['#6d8a3c', '#7f9a45', '#5c7834', '#94a04c'], seed)).geo();
}
export function tuft(seed) {
  const r = rng(seed), P = [], N = [], C = []; for (let i = 0; i < 7; i++) { const a = r() * TAU, x = (r() - .5) * .3, z = (r() - .5) * .3, h = .07 + r() * .1, w = .008, l = .05; const c = [.13 + r() * .06, .2 + r() * .08, .04]; const v = [[x - cos(a) * w, 0, z + sin(a) * w, .6], [x + cos(a) * w, 0, z - sin(a) * w, .6], [x + sin(a) * l, h, z + cos(a) * l, 1.4]]; for (const q of v) { P.push(q[0], q[1], q[2]); N.push(0, 1, 0); C.push(c[0] * q[3], c[1] * q[3], c[2] * q[3]); } }
  return withLeaves(new Builder(), { P, N, C }).geo();
}
export function rock(seed) {
  const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, r = rng(seed), k = Array.from({ length: 6 }, () => [r() * 3 - 1.5, r() * 3 - 1.5, r() * 3 - 1.5, r() * 6]);
  for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i); let d = 1; for (const [a, b, c, e] of k) d += .09 * sin(v.x * a * 2.5 + v.y * b * 2.5 + v.z * c * 2.5 + e); p.setXYZ(i, v.x * d * 1.4, Math.max(-.2, v.y * d * .8), v.z * d); }
  g.computeVertexNormals(); return new Builder().add(g, '#8a7d6e', null, (v) => .6 + .4 * Math.min(1, v.y + .4)).geo();
}

/* ---------- зала ---------- */
export function hall() {
  const b = new Builder(), W = 21, Z0 = -19, Z1 = 18, H = 8.5, wall = '#efe6d8', trim = '#faf5ea', gold = '#c6a35e';
  const len = Z1 - Z0, cz = (Z0 + Z1) / 2, plane = (w, h, m, c) => b.add(new T.PlaneGeometry(w, h), c, m);
  const win = []; // отвори на прозорците: [x,z,ry]
  const wallWith = (n, L, at, ry) => { const step = L / n; for (let i = 0; i < n; i++) { const u = -L / 2 + (i + .5) * step; const [x, z] = at(u); const m = M(x, 0, z, ry), ww = 2.3, y0 = .7, y1 = 5.4;
    const pl = (w, h, px, py, c = wall, pz = 0) => plane(w, h, m.clone().multiply(M(px, py, pz)), c), side = (step - ww) / 2;
    pl(side, H, -(ww + side) / 2, H / 2); pl(side, H, (ww + side) / 2, H / 2); pl(ww, y0, 0, y0 / 2);
    const sh = new T.Shape(); sh.moveTo(-ww / 2, y1); sh.lineTo(-ww / 2, H); sh.lineTo(ww / 2, H); sh.lineTo(ww / 2, y1); sh.absarc(0, y1, ww / 2, 0, PI, false); b.add(new T.ShapeGeometry(sh, 20), wall, m);
    const bx = (w, h, d, px, py, pz, c) => b.add(new T.BoxGeometry(w, h, d), c, m.clone().multiply(M(px, py, pz)));
    for (const s of [-1, 1]) { bx(.14, y1 - y0, .14, s * ww / 2, (y0 + y1) / 2, 0, trim); bx(.38, H - .9, .18, s * (step / 2), H / 2, .06, trim); bx(.56, .3, .28, s * step / 2, H - .75, .1, gold); bx(.5, .4, .26, s * step / 2, .2, .08, trim);
      drape2(b, m, s, ww, y1); }
    bx(ww + .3, .12, .3, 0, y0, .08, trim); for (const x of [-.4, .4]) bx(.045, y1 - y0 + .9, .05, x, (y0 + y1) / 2 + .45, -.04, trim); for (const y of [2.2, 3.8, 5.4]) bx(ww, .045, .05, 0, y, -.04, trim);
    b.add(new T.TorusGeometry(ww / 2, .08, 6, 28, PI), trim, m.clone().multiply(M(0, y1, 0))); win.push([x, z, ry]); }
    const c = at(0); b.add(new T.BoxGeometry(L, .35, .4), trim, M(c[0], H - .2, c[1], ry)); b.add(new T.BoxGeometry(L, .12, .14), gold, M(c[0], .3, c[1], ry)); };
  wallWith(7, len, (u) => [-W, cz + u], PI / 2); wallWith(7, len, (u) => [W, cz + u], -PI / 2); wallWith(7, W * 2, (u) => [u, Z0], 0); wallWith(7, W * 2, (u) => [u, Z1], PI);
  plane(W * 2, len, M(0, H, cz, 0, 1, PI / 2), '#f5eee1');
  return { solid: b.geo(), win, W, Z0, Z1, H };
}
function drape2(b, m, s, ww, y1) { b.add(surf((u, v) => { const t = 1 - .45 * Math.exp(-(((v - .6) / .25) ** 2)); if (s > 0) u = 1 - u; return [s * (ww / 2 + .45 - u * .75 * t), y1 + 1 - v * (y1 + .95), .2 + sin(u * PI * 7) * .05]; }, 22, 8), '#d9c6a6', m); }
export function chandelier() {
  const b = new Builder(), sp = [], g = '#cfae69'; b.rod([0, 0, 0], [0, 1.6, 0], .02, g); b.lathe([[0, -.25], [.08, -.2], [.05, -.05], [.12, .1], [.04, .25], [.03, .6]], g, null, 12);
  for (const [R, y, n] of [[1.05, 0, 12], [.6, .42, 8]]) { b.add(new T.TorusGeometry(R, .02, 5, 40), g, M(0, y, 0, 0, 1, PI / 2)); for (let i = 0; i < n; i++) { const a = i / n * TAU, x = sin(a) * R, z = cos(a) * R; b.tube([[0, y - .1, 0], [x * .5, y - .22, z * .5], [x, y, z]], .013, g, 6, 4); b.cyl(.02, .02, .14, x, y + .08, z, '#fff6e2', 6); sp.push([x, y + .2, z]);
    for (let j = 0; j < 3; j++) b.add(new T.OctahedronGeometry(.028), '#ffffff', M(x, y - .07 - j * .07, z, 0, [1, 1.4, 1])); } }
  return { geo: b.geo(), sp };
}
