import * as THREE from 'three';
import type { Ctx, Opening } from './Structures';
import { slab } from './Structures';
import { exteriorWalls, type Side } from './Layout';
import { trs } from './Instancer';
import { mat } from './Materials';
import type { Terrain } from './Terrain';
import { smoothstep } from '../core/math';

/** Building kit of the mountain maps: roads, gabled stone houses, arched bridges, dry-stone walls, fences, hay. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A track over the land: smooth curve through [x, z, height] points. */
export class Track {
  private readonly pts: THREE.Vector3[];
  constructor(points: readonly (readonly [number, number, number])[], readonly half: number, readonly edge = 5) {
    this.pts = new THREE.CatmullRomCurve3(points.map(([x, z, y]) => V(x, y, z)), false, 'centripetal').getPoints(points.length * 10);
  }
  private d = 0;
  private y = 0;
  private find(x: number, z: number) {
    let best = Infinity;
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i], dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz + 1e-9)));
      const q = (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2;
      if (q < best) {
        best = q;
        this.y = a.y + (b.y - a.y) * t;
      }
    }
    this.d = Math.sqrt(best);
  }
  dist(x: number, z: number) {
    this.find(x, z);
    return this.d;
  }
  /** Ground height with the track cut into it. */
  cut(h: number, x: number, z: number) {
    this.find(x, z);
    return this.d > this.half + this.edge ? h : this.y + (h - this.y) * smoothstep(0, 1, (this.d - this.half) / this.edge);
  }
  /** 1 on the track, fading out at its sides. */
  cover(x: number, z: number, soft = 1.4) {
    return 1 - smoothstep(this.half - soft * 0.5, this.half + soft * 0.5, this.dist(x, z));
  }
}

export interface Box2 {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Pitched roof on walls that end at `y`; ridge along `ridge`, thick enough to stop bullets. */
export function gableRoof(ctx: Ctx, b: Box2, y: number, rise: number, ridge: 'x' | 'z', roofMat: string, gableMat: string, over = 0.55) {
  const { wb } = ctx, X = ridge === 'x';
  const a0 = X ? b.x0 : b.z0, a1 = X ? b.x1 : b.z1, c0 = X ? b.z0 : b.x0, c1 = X ? b.z1 : b.x1, cm = (c0 + c1) / 2, half = (c1 - c0) / 2, slope = rise / half;
  const put = (m: string, g: THREE.BufferGeometry) => {
    if (!X) {
      // swap the two ground axes without turning the faces inside out
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    }
    wb.mb.add(m, g);
  };
  // in the frame of the ridge: along = x, across = z (mirrored for a z ridge, which does not matter for a symmetric roof)
  const L = a1 - a0 + over * 2, mid = (a0 + a1) / 2, T = 0.16, k = Math.hypot(1, slope);
  for (const s of [-1, 1]) {
    const w = (half + over) * k, g = new THREE.BoxGeometry(L, T, w);
    g.rotateX(s * Math.atan(slope));
    const u = (half + over) / 2;
    g.translate(mid, y + rise - u * slope + T * 0.5 * k, (X ? cm : -cm) + s * u);
    put(roofMat, g);
    // rafters under the eaves
    for (let a = a0 + 0.2; a < a1; a += 1.1) {
      const r = new THREE.BoxGeometry(0.1, 0.14, 0.9);
      r.rotateX(s * Math.atan(slope));
      r.translate(a, y + 0.1 - 0.28 * slope, (X ? cm : -cm) + s * (half + 0.1));
      put('timber', r);
    }
  }
  const cap = new THREE.CylinderGeometry(0.13, 0.13, L, 7, 1, false);
  cap.rotateZ(Math.PI / 2);
  cap.translate(mid, y + rise + T * 0.9, X ? cm : -cm);
  put(roofMat, cap);
  for (const e of [a0 + 0.02, a1 - 0.32]) {
    const sh = new THREE.Shape();
    sh.moveTo(-half, 0);
    sh.lineTo(half, 0);
    sh.lineTo(0, rise);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(e, y, X ? cm : -cm);
    put(gableMat, g);
  }
  const N = 5;
  for (let i = 0; i < N; i++) {
    const w = half * (1 - i / N) + (i ? 0 : over), y0 = y + (rise * i) / N, y1 = y + (rise * (i + 1)) / N;
    // hollow: only the slopes stop anything, and the gables
    const inner = Math.max(0, half * (1 - (i + 1) / N) - 0.15);
    const add = (f: number, g: number) => (X ? wb.collider(a0 - over, y0, f, a1 + over, y1, g, 'tile') : wb.collider(f, y0, a0 - over, g, y1, a1 + over, 'tile'));
    add(cm - w, cm - inner);
    add(cm + inner, cm + w);
    for (const e of [a0, a1 - 0.3]) (X ? wb.collider(e, y0, cm - w, e + 0.3, y1, cm + w) : wb.collider(cm - w, y0, e, cm + w, y1, e + 0.3));
  }
}

export interface AlpineHouse extends Box2 {
  y: number;
  /** Height of the walls. */
  h: number;
  wall: string;
  inner?: string;
  floor?: string;
  roof: string;
  gable?: string;
  ridge: 'x' | 'z';
  rise: number;
  ops: Partial<Record<Side, Opening[]>>;
  /** Ceiling under the roof (with a hole for stairs, if any). */
  ceiling?: boolean;
  holes?: Box2[];
  t?: number;
}
export function alpineHouse(ctx: Ctx, o: AlpineHouse) {
  const { wb } = ctx, t = o.t ?? 0.45;
  // footing reaching down into the slope
  wb.solid('fieldstone', o.x0 - 0.12, o.y - 2.6, o.z0 - 0.12, o.x1 + 0.12, o.y, o.z1 + 0.12);
  slab(ctx, o.floor ?? 'timber', o.x0 + 0.02, o.z0 + 0.02, o.x1 - 0.02, o.z1 - 0.02, o.y + 0.06, 0.1);
  exteriorWalls(ctx, o, o.y, o.y + o.h, t, o.wall, o.inner, o.ops);
  if (o.ceiling) slab(ctx, 'timber', o.x0 + t, o.z0 + t, o.x1 - t, o.z1 - t, o.y + o.h, 0.16, o.holes);
  gableRoof(ctx, o, o.y + o.h, o.rise, o.ridge, o.roof, o.gable ?? o.wall);
  // shutters beside the windows and beams over the openings
  for (const s of ['n', 's', 'w', 'e'] as const)
    for (const q of o.ops[s] ?? []) {
      const X = s === 'n' || s === 's', c = s === 'n' ? o.z0 : s === 's' ? o.z1 : s === 'w' ? o.x0 : o.x1, d = s === 'n' || s === 'w' ? -1 : 1;
      const box = (m: string, a: number, y0: number, b: number, y1: number, w: number) => (X ? wb.visual(m, a, y0, Math.min(c, c + d * w), b, y1, Math.max(c, c + d * w), false) : wb.visual(m, Math.min(c, c + d * w), y0, a, Math.max(c, c + d * w), y1, b, false));
      if (q.kind === 'hole') continue;
      box('timber', q.from - 0.22, q.top, q.to + 0.22, q.top + 0.2, 0.05);
      if (q.kind === 'window') {
        const w = (q.to - q.from) / 2;
        box('shutterGreen', q.from - w - 0.04, q.bottom, q.from - 0.04, q.top, 0.06);
        box('shutterGreen', q.to + 0.04, q.bottom, q.to + w + 0.04, q.top, 0.06);
      }
    }
}

/** Stone bridge of `n` arches; the deck humps up by `rise` in the middle. */
export function archBridge(ctx: Ctx, axis: 'x' | 'z', c: number, a0: number, a1: number, width: number, y0: number, y1: number, rise: number, foot: number, n: number, m = 'fieldstone') {
  const { wb } = ctx, L = a1 - a0, P = 0.42;
  const deck = (a: number) => {
    const t = (a - a0) / L;
    return y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * rise;
  };
  const pier = 1.3, span = (L - 2.4 - pier * (n - 1)) / n;
  const ext = (sh: THREE.Shape, from: number, depth: number, mt = m) => {
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
    if (axis === 'z') {
      g.rotateY(-Math.PI / 2);
      g.translate(c - from, 0, 0);
    } else g.translate(0, 0, c + from);
    wb.mb.add(mt, g);
  };
  // body with the arches cut out
  const N = 28, sh = new THREE.Shape();
  sh.moveTo(a0, foot);
  for (let i = 0; i <= N; i++) sh.lineTo(a0 + (L * i) / N, deck(a0 + (L * i) / N) - 0.12);
  sh.lineTo(a1, foot);
  const under = (i: number) => {
    const f = a0 + 1.2 + i * (span + pier), mid = f + span / 2;
    return { f, mid, spring: foot + 0.7, crown: deck(mid) - 0.62 };
  };
  for (let i = n - 1; i >= 0; i--) {
    const q = under(i);
    sh.lineTo(q.f + span, foot);
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      sh.lineTo(q.mid + Math.cos(a) * (span / 2), q.spring + Math.sin(a) * (q.crown - q.spring));
    }
    sh.lineTo(q.f, foot);
  }
  ext(sh, -width / 2, width);
  // voussoirs round each arch
  for (let i = 0; i < n; i++) {
    const q = under(i), r = new THREE.Shape();
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      r[k ? 'lineTo' : 'moveTo'](q.mid + Math.cos(a) * (span / 2 + 0.34), q.spring + Math.sin(a) * (q.crown - q.spring + 0.34));
    }
    for (let k = 12; k >= 0; k--) {
      const a = (k / 12) * Math.PI;
      r.lineTo(q.mid + Math.cos(a) * (span / 2 - 0.03), q.spring + Math.sin(a) * (q.crown - q.spring - 0.03));
    }
    ext(r, -width / 2 - 0.06, width + 0.12, 'fieldstoneDark');
  }
  // paving and parapets
  const strip = (lo: number, hi: number) => {
    const s = new THREE.Shape();
    for (let i = 0; i <= N; i++) s[i ? 'lineTo' : 'moveTo'](a0 + (L * i) / N, deck(a0 + (L * i) / N) + lo);
    for (let i = N; i >= 0; i--) s.lineTo(a0 + (L * i) / N, deck(a0 + (L * i) / N) + hi);
    return s;
  };
  ext(strip(-0.14, 0), -width / 2 + 0.1, width - 0.2, 'gravel');
  for (const s of [-1, 1]) {
    ext(strip(-0.3, 0.92), s < 0 ? -width / 2 - 0.02 : width / 2 - P + 0.02, P);
    ext(strip(0.92, 1.04), s < 0 ? -width / 2 - 0.08 : width / 2 - P - 0.04, P + 0.12, 'fieldstoneDark');
  }
  const col = (f: number, g: number, lo: number, hi: number, w0: number, w1: number) => (axis === 'z' ? wb.collider(c + w0, lo, f, c + w1, hi, g) : wb.collider(f, lo, c + w0, g, hi, c + w1));
  const S = Math.ceil(L / 0.5);
  for (let i = 0; i < S; i++) {
    const f = a0 + (L * i) / S, g = a0 + (L * (i + 1)) / S, y = deck((f + g) / 2);
    col(f, g, y - 0.62, y, -width / 2, width / 2);
    for (const s of [-1, 1]) col(f, g, y - 0.3, y + 1.04, s < 0 ? -width / 2 : width / 2 - P, s < 0 ? -width / 2 + P : width / 2);
  }
  for (let i = 0; i <= n; i++) {
    const f = i ? under(i - 1).f + span : a0, g = i < n ? under(i).f : a1;
    col(f, g, foot - 1, deck((f + g) / 2) - 0.3, -width / 2, width / 2);
  }
  return deck;
}

/** Dry-stone wall over uneven ground through the given points. */
export function dryWall(ctx: Ctx, t: Terrain, pts: [number, number][], h = 0.95, w = 0.5, m = 'fieldstone', gap?: (x: number, z: number) => boolean) {
  const { wb, rng } = ctx;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.1)), rot = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, z = az + ((bz - az) * (k + 0.5)) / n;
      if (gap?.(x, z)) continue;
      const y = t.h(x, z), q = h * rng.range(0.9, 1.08), l = L / n;
      const g = new THREE.BoxGeometry(l + 0.06, q + 0.5, w * rng.range(0.92, 1.08));
      wb.mb.addTransformed(m, g, trs(x, y + q / 2 - 0.25, z, rot));
      for (let j = 0; j < 3; j++) {
        const s = new THREE.DodecahedronGeometry(0.2, 0);
        s.scale(rng.range(0.7, 1.2), rng.range(0.4, 0.7), rng.range(0.8, 1.2));
        const o = (j - 1) * (l / 3) + rng.range(-0.05, 0.05);
        wb.mb.addTransformed('fieldstoneDark', s, trs(x + Math.cos(rot) * o, y + q + 0.02, z - Math.sin(rot) * o, rng.range(0, 6)));
      }
      const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)), hx = (l / 2) * c + (w / 2) * s, hz = (l / 2) * s + (w / 2) * c;
      // slanting stretches are followed by smaller boxes
      if (c > 0.3 && s > 0.3) for (const o of [-0.25, 0.25]) wb.collider(x + Math.cos(rot) * o * l - 0.3, y - 0.6, z - Math.sin(rot) * o * l - 0.3, x + Math.cos(rot) * o * l + 0.3, y + q, z - Math.sin(rot) * o * l + 0.3);
      else wb.collider(x - hx, y - 0.6, z - hz, x + hx, y + q, z + hz);
    }
  }
}

/** Split-rail fence over uneven ground. Bullets pass between the rails. */
export function railFence(ctx: Ctx, t: Terrain, pts: [number, number][], h = 1.05, gap?: (x: number, z: number) => boolean) {
  const { wb, rng } = ctx;
  if (!ctx.inst.has('fencePost')) {
    const p = new THREE.CylinderGeometry(0.06, 0.075, 1.5, 6);
    p.translate(0, 0.45, 0);
    ctx.inst.register('fencePost', p, mat('timberGrey').material, true);
    const r = new THREE.CylinderGeometry(0.045, 0.05, 1, 5);
    r.rotateZ(Math.PI / 2);
    ctx.inst.register('fenceRail', r, mat('timberGrey').material, true);
  }
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.1)), rot = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n, y = t.h(x, z);
      ctx.inst.add('fencePost', trs(x, y, z, rng.range(0, 6), 1, rng.range(-0.05, 0.05), rng.range(-0.05, 0.05)));
      if (k === n) break;
      const x2 = ax + ((bx - ax) * (k + 1)) / n, z2 = az + ((bz - az) * (k + 1)) / n, y2 = t.h(x2, z2);
      if (gap?.((x + x2) / 2, (z + z2) / 2)) continue;
      for (const q of [0.4, 0.78, 1.08]) ctx.inst.add('fenceRail', trs((x + x2) / 2, (y + y2) / 2 + q * h + rng.range(-0.03, 0.03), (z + z2) / 2, rot, 1, 0, Math.atan2(y2 - y, L / n)).scale(V(Math.hypot(L / n, y2 - y) + 0.15, 1, 1)));
      const m = 3;
      for (let j = 0; j < m; j++) {
        const f0 = j / m, f1 = (j + 1) / m, lerp = (p: number, q: number, f: number) => p + (q - p) * f;
        const xa = lerp(x, x2, f0), xb = lerp(x, x2, f1), za = lerp(z, z2, f0), zb = lerp(z, z2, f1), ym = lerp(y, y2, (f0 + f1) / 2);
        wb.collider(Math.min(xa, xb) - 0.06, ym - 0.4, Math.min(za, zb) - 0.06, Math.max(xa, xb) + 0.06, ym + h + 0.08, Math.max(za, zb) + 0.06, 'wood').penetrable = true;
      }
    }
  }
}

/** Big round bale of straw. */
export function bale(ctx: Ctx, x: number, y: number, z: number, alongX: boolean, up = false) {
  const { wb, rng } = ctx, r = 0.72, l = 1.25, g = new THREE.CylinderGeometry(r, r, l, 20, 1);
  if (!up) g.rotateX(Math.PI / 2);
  if (!up && alongX) g.rotateY(Math.PI / 2);
  if (!up) g.rotateY(rng.range(-0.08, 0.08));
  g.translate(x, y + (up ? l / 2 : r) - 0.04, z);
  wb.mb.add('straw', g);
  if (up) wb.collider(x - 0.62, y - 0.3, z - 0.62, x + 0.62, y + l, z + 0.62, 'dirt');
  else {
    const a = alongX ? l / 2 : r, b = alongX ? r : l / 2;
    wb.collider(x - (alongX ? a : a * 0.9), y - 0.3, z - (alongX ? b * 0.9 : b), x + (alongX ? a : a * 0.9), y + r * 1.5, z + (alongX ? b * 0.9 : b), 'dirt');
    wb.collider(x - (alongX ? a : a * 0.55), y, z - (alongX ? b * 0.55 : b), x + (alongX ? a : a * 0.55), y + r * 2 - 0.06, z + (alongX ? b * 0.55 : b), 'dirt');
  }
}

/** Stack of cut logs, ends showing. */
export function logPile(ctx: Ctx, x: number, y: number, z: number, len: number, wide: number, rows: number, alongX: boolean, r = 0.17) {
  const { inst, rng, wb } = ctx;
  if (!inst.has('log')) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    g.rotateX(Math.PI / 2);
    inst.register('log', g, new THREE.MeshStandardMaterial({ color: 0x8d7660, map: mat('timber').material instanceof THREE.MeshStandardMaterial ? (mat('timber').material as THREE.MeshStandardMaterial).map : null, roughness: 1 }), true);
    const e = new THREE.CylinderGeometry(0.97, 0.97, 0.99, 10, 1), c = document.createElement('canvas');
    e.rotateX(Math.PI / 2);
    c.width = c.height = 64;
    const q = c.getContext('2d')!;
    q.fillStyle = '#d9b98a';
    q.fillRect(0, 0, 64, 64);
    q.strokeStyle = 'rgba(120,80,40,0.55)';
    for (let i = 3; i < 32; i += 3.4) {
      q.beginPath();
      q.arc(32, 32, i, 0, 7);
      q.stroke();
    }
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    inst.register('logEnd', e, new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }), false);
  }
  const n = Math.floor(wide / (r * 2));
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n - (j % 2); i++) {
      const o = (i - (n - 1 - (j % 2)) / 2) * r * 2, k = r * rng.range(0.9, 1.08), m = trs(x + (alongX ? 0 : o), y + r + j * r * 1.74, z + (alongX ? o : 0), (alongX ? Math.PI / 2 : 0) + rng.range(-0.01, 0.01), 1, 0, rng.range(0, 6)).scale(V(k, k, len * rng.range(0.96, 1.02)));
      inst.add('log', m, new THREE.Color().setScalar(rng.range(0.7, 1.05)));
      inst.add('logEnd', m, new THREE.Color().setScalar(rng.range(0.75, 1)));
    }
  const hx = alongX ? len / 2 : wide / 2, hz = alongX ? wide / 2 : len / 2;
  wb.collider(x - hx, y - 0.4, z - hz, x + hx, y + r * 2 + (rows - 1) * r * 1.74, z + hz, 'wood');
}

/** Hanging footbridge of planks with rope sides; sags in the middle. */
export function ropeBridge(ctx: Ctx, a0: number, a1: number, z: number, y0: number, y1: number, sag: number, w = 1.9) {
  const { wb, rng } = ctx, L = a1 - a0, n = Math.round(L / 0.42);
  const Y = (t: number) => y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag;
  for (let i = 0; i < n; i++) {
    const f = a0 + (L * i) / n, g = a0 + (L * (i + 1)) / n, y = Y((i + 0.5) / n), j = rng.range(-0.06, 0.06);
    wb.visual('timberGrey', f + 0.02, y - 0.06, z - w / 2 + j, g - 0.02, y, z + w / 2 + j);
    wb.collider(f, y - 0.14, z - w / 2, g, y, z + w / 2, 'wood');
    for (const s of [-1, 1]) wb.collider(f, y, z + s * (w / 2) - 0.04, g, y + 1.05, z + s * (w / 2) + 0.04, 'wood').penetrable = true;
  }
  for (const s of [-1, 1]) {
    for (const h of [0.03, 0.55, 1.05]) {
      const c = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => V(a0 + (L * i) / 12, Y(i / 12) + h, z + s * (w / 2))));
      wb.mb.add('rope', new THREE.TubeGeometry(c, 24, h < 0.1 ? 0.045 : 0.028, 5));
    }
    for (let i = 1; i < 16; i++) wb.visual('rope', a0 + (L * i) / 16 - 0.012, Y(i / 16), z + s * (w / 2) - 0.012, a0 + (L * i) / 16 + 0.012, Y(i / 16) + 1.05, z + s * (w / 2) + 0.012, false);
    for (const [a, y] of [[a0, y0], [a1, y1]]) wb.solid('timber', a - 0.13, y - 1.5, z + s * (w / 2 + 0.12) - 0.13, a + 0.13, y + 1.7, z + s * (w / 2 + 0.12) + 0.13);
  }
}
