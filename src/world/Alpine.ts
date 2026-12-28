import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

/** Single straws sticking out of a surface: `at` gives a point and the outward normal. */
export function strawTufts(rng: Ctx['rng'], n: number, at: (p: THREE.Vector3, o: THREE.Vector3) => void) {
  const p = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3();
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let i = 0; i < n; i++) {
    at(p, o);
    d.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).addScaledVector(o, rng.range(0.25, 1.1)).normalize();
    s.crossVectors(d, o).normalize().multiplyScalar(rng.range(0.004, 0.008));
    const l = rng.range(0.07, 0.2), u = rng.range(0.05, 0.4), v = rng.range(0.1, 0.9);
    p.addScaledVector(o, -0.02);
    // both faces, so that it shows from either side
    for (const k of [1, -1]) {
      pos.push(p.x - s.x * k, p.y - s.y * k, p.z - s.z * k, p.x + s.x * k, p.y + s.y * k, p.z + s.z * k, p.x + d.x * l, p.y + d.y * l, p.z + d.z * l);
      for (let j = 0; j < 3; j++) nor.push(o.x, o.y, o.z);
      uv.push(u, v, u + 0.004, v, u, v + 0.02);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Rolled bale along z: slightly uneven, rounded edges, settled flat where it lies. */
function baleGeometry(rng: Ctx['rng'], r: number, l: number, lying: boolean) {
  const N = 30, ph = rng.range(0, 6), h = l / 2, turn = rng.range(0, 6.28);
  const rows = [[-h, 0.9], [-h + 0.03, 0.97], [-h + 0.12, 1], [0, 1.012], [h - 0.12, 1], [h - 0.03, 0.97], [h, 0.9]];
  const at = (i: number, k: number) => {
    const a = (i / N) * Math.PI * 2, q = r * rows[k][1] * (1 + 0.012 * Math.sin(a * 3 + ph) + 0.008 * Math.sin(a * 7 + ph * 2 + rows[k][0] * 3));
    const x = Math.cos(a) * q, y = Math.sin(a) * q;
    return [x * (lying && y < 0 ? 1.03 : 1), lying ? Math.max(y, -r * 0.93) : y, rows[k][0]];
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  // the texture's side half goes three times round
  for (let s = 0; s < 3; s++)
    for (let i = 0; i <= N / 3; i++)
      for (let k = 0; k < rows.length; k++) {
        pos.push(...at(s * (N / 3) + i, k));
        uv.push(0.004 + (i / (N / 3)) * 0.492, (rows[k][0] + h) / l);
      }
  const R = rows.length;
  for (let s = 0; s < 3; s++)
    for (let i = 0; i < N / 3; i++)
      for (let k = 0; k < R - 1; k++) {
        const o = (s * (N / 3 + 1) + i) * R + k;
        idx.push(o, o + R, o + 1, o + R, o + R + 1, o + 1);
      }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  side.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  side.setIndex(idx);
  side.computeVertexNormals();
  const cp: number[] = [], cu: number[] = [];
  for (const [k, sg] of [[0, -1], [R - 1, 1]])
    for (let i = 0; i < N; i++) {
      const tri = [[0, 0, sg * (h - 0.025)], at(i, k), at(i + 1, k)];
      if (sg < 0) tri.reverse();
      for (const [x, y, z] of tri) {
        const c = Math.cos(turn), n = Math.sin(turn);
        cp.push(x, y, z);
        cu.push(0.75 + ((x * c - y * n) / r) * 0.243, 0.5 + ((x * n + y * c) / r) * 0.486);
      }
    }
  const caps = new THREE.BufferGeometry();
  caps.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  caps.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2));
  caps.computeVertexNormals();
  const tufts = strawTufts(rng, 110, (p, o) => {
    const a = rng.range(0, 6.283);
    if (rng.chance(0.45)) {
      const e = rng.chance(0.5) ? 1 : -1, q = r * Math.sqrt(rng.range(0.1, 0.8));
      p.set(Math.cos(a) * q, Math.sin(a) * q, e * h);
      o.set(0, 0, e);
    } else {
      p.set(Math.cos(a) * r, Math.sin(a) * r, rng.range(-h, h) * 0.95);
      o.set(Math.cos(a), Math.sin(a), 0);
    }
    if (lying) p.y = Math.max(p.y, -r * 0.8);
  });
  return mergeGeometries([side.toNonIndexed(), caps, tufts])!;
}

/** Big round bale of straw. */
export function bale(ctx: Ctx, x: number, y: number, z: number, alongX: boolean, up = false) {
  const { wb, rng } = ctx, r = 0.72, l = 1.25, g = baleGeometry(rng, r, l, !up);
  if (up) g.rotateX(Math.PI / 2);
  else g.rotateY((alongX ? Math.PI / 2 : 0) + rng.range(-0.08, 0.08));
  g.translate(x, y + (up ? l / 2 - 0.03 : r * 0.93 - 0.02), z);
  wb.mb.add('bale', g, { uv: false });
  if (up) wb.collider(x - 0.62, y - 0.3, z - 0.62, x + 0.62, y + l, z + 0.62, 'dirt');
  else {
    const a = alongX ? l / 2 : r, b = alongX ? r : l / 2;
    wb.collider(x - (alongX ? a : a * 0.9), y - 0.3, z - (alongX ? b * 0.9 : b), x + (alongX ? a : a * 0.9), y + r * 1.5, z + (alongX ? b * 0.9 : b), 'dirt');
    wb.collider(x - (alongX ? a : a * 0.55), y, z - (alongX ? b * 0.55 : b), x + (alongX ? a : a * 0.55), y + r * 2 - 0.06, z + (alongX ? b * 0.55 : b), 'dirt');
  }
}

/** Cut faces of logs: left half the end grain (rings, heartwood, drying cracks, bark rim), right half split wood along the grain. */
function cutWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const q = c.getContext('2d')!;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  q.fillStyle = '#4a3828';
  q.fillRect(0, 0, 256, 256);
  const ring = (r: number, k: number) => {
    q.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2, d = r * (1 + 0.035 * Math.sin(a * 2 + 0.6) + 0.02 * Math.sin(a * 5 + k * 0.03));
      q.lineTo(120 + (8 * r) / 128 + Math.cos(a) * d, 132 - (4 * r) / 128 + Math.sin(a) * d);
    }
    q.closePath();
  };
  ring(118, 0);
  q.fillStyle = '#c9a676';
  q.fill();
  ring(74, 0);
  q.fillStyle = 'rgba(150,98,54,0.5)';
  q.fill();
  for (let r = 3, k = 0; r < 116; r += 2.2 + rnd() * 3.4, k++) {
    ring(r, k);
    q.strokeStyle = `rgba(96,60,30,${0.18 + rnd() * 0.4})`;
    q.lineWidth = 0.7 + rnd() * 1.3;
    q.stroke();
  }
  // drying cracks from the heart outwards
  for (let i = 0; i < 9; i++) {
    let a = rnd() * 6.28;
    const from = i < 4 ? 2 : 30 + rnd() * 40, to = from + 25 + rnd() * 60;
    q.strokeStyle = 'rgba(48,28,14,0.75)';
    q.lineWidth = i < 4 ? 2.2 : 1.1;
    q.beginPath();
    for (let r = from; r < to; r += 6) {
      q.lineTo(126 + Math.cos(a) * r, 129 + Math.sin(a) * r);
      a += (rnd() - 0.5) * 0.09;
    }
    q.stroke();
  }
  // saw marks and weathering
  for (let i = 0; i < 90; i++) {
    q.fillStyle = `rgba(${rnd() < 0.5 ? '70,60,50' : '235,215,180'},${rnd() * 0.07})`;
    q.fillRect(0, rnd() * 256, 256, 1 + rnd() * 3);
  }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 256, y = rnd() * 256, g = q.createRadialGradient(x, y, 0, x, y, 20 + rnd() * 40);
    g.addColorStop(0, `rgba(80,74,64,${rnd() * 0.2})`);
    g.addColorStop(1, 'rgba(80,74,64,0)');
    q.fillStyle = g;
    q.fillRect(0, 0, 256, 256);
  }
  q.fillStyle = '#c49c68';
  q.fillRect(256, 0, 256, 256);
  for (let i = 0; i < 230; i++) {
    const y = rnd() * 256, d = rnd() < 0.55;
    q.strokeStyle = d ? `rgba(104,66,34,${rnd() * 0.4})` : `rgba(238,208,160,${rnd() * 0.4})`;
    q.lineWidth = 0.6 + rnd() * 2.4;
    q.beginPath();
    for (let x = 256; x <= 512; x += 32) q.lineTo(x, y + Math.sin(x * 0.02 + y * 0.08) * 5);
    q.stroke();
  }
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  return tx;
}

/** Log of radius 1 along z (length 1): uneven round bark, or a split quarter of one. Returns the bark and the cut faces. */
function logGeometry(split: boolean, uRep: number, vRep: number) {
  const R = split ? Math.SQRT2 : 1, off = split ? -1 : 0, a0 = split ? Math.PI / 4 : 0, a1 = split ? (Math.PI * 3) / 4 : Math.PI * 2;
  const seg = split ? 4 : 13, rows = split ? 1 : 3;
  const rad = (a: number, k: number) => R * (1 + (split ? 0 : 0.05 * Math.sin(a * 3 + k * 1.3) + 0.025 * Math.sin(a * 5 + 2)) - 0.05 * k);
  const at = (i: number, k: number) => {
    const a = a0 + ((a1 - a0) * (i % (split ? 99 : seg))) / seg, r = rad(a, k);
    return [Math.cos(a) * r, Math.sin(a) * r + off] as const;
  };
  const make = (pos: number[], uv: number[], idx: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const bp: number[] = [], bu: number[] = [], bi: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= seg; i++) {
      const k = j / rows, [x, y] = at(i, k);
      bp.push(x, y, k - 0.5);
      bu.push((i / seg) * uRep, k * vRep);
      if (j < rows && i < seg) {
        const v = j * (seg + 1) + i, w = v + seg + 1;
        bi.push(v, v + 1, w, v + 1, w + 1, w);
      }
    }
  const bark = make(bp, bu, bi);
  if (!split) {
    // the seam: same normal on both sides
    const n = bark.attributes.normal as THREE.BufferAttribute;
    for (let j = 0; j <= rows; j++) {
      const p = j * (seg + 1), e = p + seg, v = V(n.getX(p) + n.getX(e), n.getY(p) + n.getY(e), n.getZ(p) + n.getZ(e)).normalize();
      n.setXYZ(p, v.x, v.y, v.z);
      n.setXYZ(e, v.x, v.y, v.z);
    }
  }
  const cp: number[] = [], cu: number[] = [], ci: number[] = [];
  for (const k of [0, 1]) {
    const c = cp.length / 3, z = k - 0.5;
    cp.push(0, off, z);
    cu.push(0.25, 0.5);
    for (let i = 0; i <= seg; i++) {
      const [x, y] = at(i, k);
      cp.push(x, y, z);
      cu.push(0.25 + ((x / R) * 0.47) / 2, 0.5 + ((y - off) / R) * 0.47);
      if (i < seg) k ? ci.push(c, c + 1 + i, c + 2 + i) : ci.push(c, c + 2 + i, c + 1 + i);
    }
  }
  if (split)
    for (const [i, flip] of [[0, 0], [seg, 1]]) {
      const c = cp.length / 3;
      for (const k of [0, 1]) {
        const [x, y] = at(i, k);
        cp.push(0, off, k - 0.5, x, y, k - 0.5);
        cu.push(0.51 + k * 0.48, 0.1 + flip * 0.4, 0.51 + k * 0.48, 0.5 + flip * 0.4);
      }
      flip ? ci.push(c, c + 2, c + 1, c + 1, c + 2, c + 3) : ci.push(c, c + 1, c + 2, c + 1, c + 3, c + 2);
    }
  return { bark, cut: make(cp, cu, ci) };
}

/**
 * Pile of cut wood on the ground: each piece rests on the ones below it and the lowest on the land, whatever its slope.
 * `r` up to 0.15 m: firewood, partly split, between stakes. Thicker: felled trunks in a heap held by short stakes.
 */
export function logPile(ctx: Ctx, t: Terrain, x: number, z: number, len: number, wide: number, high: number, alongX: boolean, r: number) {
  const { inst, rng, wb } = ctx, fire = r <= 0.15;
  if (!inst.has('trunkBark')) {
    const bark = mat('bark').material;
    const cut = new THREE.MeshStandardMaterial({ map: cutWoodTexture(), roughness: 0.95, metalness: 0 });
    for (const [n, g] of [['trunk', logGeometry(false, 1, 3)], ['round', logGeometry(false, 0.5, 0.5)], ['split', logGeometry(true, 0.25, 0.5)]] as const) {
      inst.register(n + 'Bark', g.bark, bark, true);
      inst.register(n + 'Cut', g.cut, cut, n === 'split');
    }
  }
  // along the logs the pile follows the slope; across, every column has its own ground
  const dx = alongX ? 1 : 0, dz = 1 - dx, H = (u: number, s: number) => t.h(x + dx * s + dz * u, z + dz * s + dx * u);
  const pitch = Math.max(-0.35, Math.min(0.35, (H(0, len / 2) - H(0, -len / 2)) / len));
  const floor = (u: number) => Math.min(...[-1, -0.5, 0, 0.5, 1].map((k) => H(u, (k * len) / 2) - (pitch * k * len) / 2)) - 0.025;
  const cs: { u: number; y: number; r: number }[] = [], step = r * 0.12, N = Math.floor(wide / step);
  const fl = Array.from({ length: N + 1 }, (_, i) => floor(-wide / 2 + i * step));
  for (let guard = 0; guard < 400; guard++) {
    const q = r * rng.range(fire ? 0.72 : 0.82, 1.22), ys = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const u = -wide / 2 + i * step;
      let y = fl[i] + q;
      for (const c of cs) {
        const d = Math.abs(c.u - u), R = c.r + q;
        if (d < R) y = Math.max(y, c.y + Math.sqrt(R * R - d * d));
      }
      ys[i] = y;
    }
    // the lowest place where it lies still
    let best = -1, low = Infinity;
    const m = Math.ceil(q / step);
    for (let i = m; i <= N - m; i++) {
      const h = ys[i] - fl[i], u = -wide / 2 + i * step, still = ys[i] <= ys[i - 1] + 1e-6 && ys[i] <= ys[i + 1] + 1e-6;
      if (!still && h > q + 0.01 && !(fire && (i === m || i === N - m))) continue;
      if (!fire && Math.abs(u) > wide / 2 - q - (h - q) * 0.5) continue;
      if (h < low) {
        low = h;
        best = i;
      }
    }
    if (best < 0 || low + q > high) break;
    cs.push({ u: -wide / 2 + best * step, y: ys[best], r: q });
  }
  const m4 = new THREE.Matrix4(), X = V(dz, 0, dx), Z = V(0, 0, 0), Y = V(0, 0, 0);
  for (const c of cs) {
    const flip = rng.next() < 0.5 ? 1 : -1, s = rng.range(-0.03, 0.03) * (fire ? 1 : 4), kind = !fire ? 'trunk' : rng.next() < 0.4 ? 'round' : 'split';
    Z.set(dx, pitch, dz).normalize().multiplyScalar(flip);
    Y.crossVectors(Z, X).normalize();
    m4.makeBasis(V(0, 0, 0).crossVectors(Y, Z), Y.clone(), Z.clone()).setPosition(x + dx * s + dz * c.u, c.y + pitch * s, z + dz * s + dx * c.u);
    m4.multiply(new THREE.Matrix4().makeRotationZ(rng.range(0, 6.28)));
    const k = c.r * (kind === 'split' ? 1.12 : 1);
    m4.scale(V(k, k, len * rng.range(0.95, 1.02)));
    inst.add(kind + 'Bark', m4, new THREE.Color().setScalar(rng.range(0.72, 1.1)));
    const w = rng.range(0.72, 1);
    inst.add(kind + 'Cut', m4, new THREE.Color(w, w * rng.range(0.94, 1), w * rng.range(0.86, 1)));
  }
  // stakes at both ends: thin poles with the bark on
  const w = fire ? 0.035 : 0.06, tall = fire ? high + 0.15 : 0.7;
  for (const e of [-1, 1])
    for (const k of [-0.3, 0.3]) {
      const u = e * (wide / 2 + w + 0.01), s = k * len, sx = x + dx * s + dz * u, sz = z + dz * s + dx * u;
      m4.makeRotationFromEuler(new THREE.Euler(-Math.PI / 2 + rng.range(-0.04, 0.04), rng.range(-0.04, 0.04), rng.range(0, 6))).setPosition(sx, t.h(sx, sz) + tall / 2 - 0.15, sz);
      m4.scale(V(w, w, tall + 0.3));
      inst.add('roundBark', m4);
      inst.add('roundCut', m4);
    }
  // solid in columns, so that a pile on a slope has no invisible corners
  const n = Math.max(1, Math.round(wide / 0.9));
  for (let i = 0; i < n; i++) {
    const a = -wide / 2 + (wide * i) / n, b = a + wide / n, f = floor((a + b) / 2), lift = Math.abs(pitch) * len * 0.25;
    let top = -Infinity;
    for (const c of cs) if (c.u > a - 0.04 && c.u < b + 0.04) top = Math.max(top, c.y + c.r * 0.9);
    if (top > f) wb.collider(x + (alongX ? -len / 2 : a), f - 0.6, z + (alongX ? a : -len / 2), x + (alongX ? len / 2 : b), top + lift * 0.5, z + (alongX ? b : len / 2), 'wood');
  }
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
    for (const [a, y, e] of [[a0, y0, -1], [a1, y1, 1]]) {
      // stays from the heads of the posts down to pegs in the ground behind them
      const zz = z + s * (w / 2 + 0.12), px = a + e * 2.3, pz = zz + s * 0.35, g = (wb.col.terrain?.h(px, pz) ?? y);
      wb.mb.add('rope', new THREE.TubeGeometry(new THREE.LineCurve3(V(a, y + 1.5, zz), V(px, g + 0.12, pz)), 1, 0.028, 5));
      wb.visual('timber', px - 0.05, g - 0.4, pz - 0.05, px + 0.05, g + 0.2, pz + 0.05);
      wb.solid('timber', a - 0.13, y - 1.5, z + s * (w / 2 + 0.12) - 0.13, a + 0.13, y + 1.7, z + s * (w / 2 + 0.12) + 0.13);
    }
  }
  // a sill of heavy timber on each bank
  for (const [a, y, e] of [[a0, y0, -1], [a1, y1, 1]]) wb.solid('timber', Math.min(a - 0.05 * e, a + 0.45 * e), y - 0.7, z - w / 2 - 0.1, Math.max(a - 0.05 * e, a + 0.45 * e), y + 0.01, z + w / 2 + 0.1);
}
