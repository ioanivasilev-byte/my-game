import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ctx, Opening } from './Structures';
import { slab, stairs, wall } from './Structures';
import { hole, type Side } from './Layout';
import type { CityInfo } from './CityMap';
import { mat } from './Materials';
import { trs } from './Instancer';
import { leafMaterial, once, paint } from './Scenery';
import { prop } from './Props';
import { Rng } from '../core/math';

/** Building kit of the medina: pointed arches, lattice windows, carved doors, courtyard houses, awnings and market goods. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// arches
// ---------------------------------------------------------------------------
/** Outline of a pointed horseshoe arch from its left foot over the crown to the right one, `w` wide between the jambs. */
function archLine(w: number, spring: number, crown: number, n = 9) {
  const pts: [number, number][] = [], h = crown - spring;
  for (let i = 0; i <= n * 2; i++) {
    const s = i <= n ? -1 : 1, k = i <= n ? i / n : 1 - (i - n) / n;
    // k = 0 at the springing, 1 at the crown
    const a = k * Math.PI * 0.5;
    pts.push([s * (w / 2) * Math.cos(a) ** 0.86, spring + h * Math.sin(a) ** 0.94]);
  }
  return pts;
}

/** Put a shape drawn in (along, height) into the wall plane and give it depth. */
function extrude(ctx: Ctx, m: string, shape: THREE.Shape, axis: 'x' | 'z', at: number, c: number, t: number, castShadow = true) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -t / 2);
  if (axis === 'z') g.rotateY(-Math.PI / 2);
  g.translate(axis === 'x' ? at : c, 0, axis === 'x' ? c : at);
  ctx.wb.mb.add(m, g, { castShadow });
}

export interface Arch {
  from: number;
  to: number;
  bottom: number;
  /** Highest point of the opening. */
  crown: number;
  spring?: number;
  /** Decorated band around it. */
  trim?: string;
}
export interface ArchWall {
  axis: 'x' | 'z';
  a0: number;
  a1: number;
  c: number;
  y0: number;
  y1: number;
  t: number;
  m: string;
  inMat?: string;
  outSide?: 1 | -1;
  arches: Arch[];
  openings?: Opening[];
}
/** Wall with pointed arches (and ordinary openings) cut through it. */
export function archWall(ctx: Ctx, o: ArchWall) {
  wall(ctx, { axis: o.axis, a0: o.a0, a1: o.a1, c: o.c, y0: o.y0, y1: o.y1, t: o.t, outMat: o.m, inMat: o.inMat, outSide: o.outSide, openings: [...(o.openings ?? []), ...o.arches.map((a) => hole(a.from, a.to, a.bottom, a.crown))] });
  for (const a of o.arches) {
    const w = a.to - a.from, mid = (a.from + a.to) / 2, spring = a.spring ?? a.crown - w * 0.55, line = archLine(w, spring, a.crown), n = (line.length - 1) / 2;
    for (const s of [0, 1]) {
      const half = s ? line.slice(n) : line.slice(0, n + 1), sh = new THREE.Shape();
      sh.moveTo(half[0][0], half[0][1]);
      for (const p of half.slice(1)) sh.lineTo(p[0], p[1]);
      sh.lineTo(s ? w / 2 : -w / 2, a.crown);
      extrude(ctx, o.m, sh, o.axis, mid, o.c, o.t);
      // stepped boxes under the curve
      for (let i = 0; i < 3; i++) {
        const y0 = spring + ((a.crown - spring) * (i + 0.6)) / 3.2, y1 = i === 2 ? a.crown : spring + ((a.crown - spring) * (i + 1.6)) / 3.2;
        const k = Math.asin(Math.min(1, ((y0 - spring) / (a.crown - spring)) ** (1 / 0.94))), hw = (w / 2) * Math.cos(k) ** 0.86;
        const p0 = s ? mid + hw : a.from, p1 = s ? a.to : mid - hw;
        if (p1 - p0 < 0.04) continue;
        if (o.axis === 'x') ctx.wb.collider(p0, y0, o.c - o.t / 2, p1, y1, o.c + o.t / 2);
        else ctx.wb.collider(o.c - o.t / 2, y0, p0, o.c + o.t / 2, y1, p1);
      }
    }
    if (a.trim) {
      const b = 0.2, out = archLine(w + b * 2, spring, a.crown + b * 1.3), sh = new THREE.Shape();
      sh.moveTo(-w / 2 - b, a.bottom);
      for (const p of out) sh.lineTo(p[0], p[1]);
      sh.lineTo(w / 2 + b, a.bottom);
      // stands a little proud of the opening's edge as well as of the wall
      const iw = w - 0.05;
      sh.lineTo(iw / 2, a.bottom);
      for (const p of archLine(iw, spring, a.crown - 0.025).reverse()) sh.lineTo(p[0], p[1]);
      sh.lineTo(-iw / 2, a.bottom);
      extrude(ctx, a.trim, sh, o.axis, mid, o.c, o.t + 0.07, false);
    }
  }
}

/** Evenly spaced arches between two points, with piers of at least `pier`. */
export function arcade(a0: number, a1: number, n: number, pier: number, bottom: number, crown: number, trim?: string): Arch[] {
  const w = (a1 - a0 - pier * (n + 1)) / n;
  return Array.from({ length: n }, (_, i) => {
    const from = a0 + pier + i * (w + pier);
    return { from, to: from + w, bottom, crown, trim };
  });
}

// ---------------------------------------------------------------------------
// small parts
// ---------------------------------------------------------------------------
/** Stepped battlements along the edge of a flat roof, on a low parapet. */
export function battlements(ctx: Ctx, m: string, x0: number, z0: number, x1: number, z1: number, y: number, t = 0.28, h = 0.62, gaps: [number, number][] = []) {
  const { wb } = ctx, alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1, c = alongX ? z0 : x0;
  const box = (f: number, g: number, y0: number, y1: number, solid: boolean) => {
    if (g - f < 0.03) return;
    const b = alongX ? ([f, y0, c - t / 2, g, y1, c + t / 2] as const) : ([c - t / 2, y0, f, c + t / 2, y1, g] as const);
    if (solid) wb.solid(m, ...b);
    else wb.visual(m, ...b, false);
  };
  let cur = a0;
  for (const [f, g] of [...gaps, [a1, a1] as [number, number]]) {
    box(cur, f, y, y + h, true);
    const n = Math.floor((f - cur) / 1.15), pad = (f - cur - n * 1.15) / 2;
    for (let i = 0; i < n; i++) {
      const p = cur + pad + (i + 0.5) * 1.15;
      box(p - 0.36, p + 0.36, y + h, y + h + 0.16, false);
      box(p - 0.23, p + 0.23, y + h + 0.16, y + h + 0.32, false);
      box(p - 0.1, p + 0.1, y + h + 0.32, y + h + 0.48, false);
    }
    cur = g;
  }
}

/** Round beam ends sticking out of the wall under a roof. */
function beamEnds(ctx: Ctx, axis: 'x' | 'z', a0: number, a1: number, c: number, y: number, out: 1 | -1) {
  if (!ctx.inst.has('viga')) {
    const g = new THREE.CylinderGeometry(0.075, 0.085, 0.55, 7);
    g.rotateX(Math.PI / 2);
    ctx.inst.register('viga', g, mat('cedar').material, false);
  }
  for (let a = a0 + 0.8; a < a1 - 0.5; a += 1.25) ctx.inst.add('viga', axis === 'x' ? trs(a, y, c + out * 0.2) : trs(c + out * 0.2, y, a, Math.PI / 2));
}

const latticeTexture = () =>
  paint(256, 384, (c) => {
    c.clearRect(0, 0, 256, 384);
    const wood = '#7a4f30';
    c.strokeStyle = wood;
    c.lineWidth = 5;
    // eight-pointed stars in a square net
    for (let y = 0; y < 13; y++)
      for (let x = 0; x < 9; x++) {
        const X = x * 32, Y = y * 32;
        c.beginPath();
        c.moveTo(X, Y + 16);
        c.lineTo(X + 16, Y);
        c.lineTo(X + 32, Y + 16);
        c.lineTo(X + 16, Y + 32);
        c.closePath();
        c.stroke();
        c.strokeRect(X + 7, Y + 7, 18, 18);
      }
    c.lineWidth = 16;
    c.strokeRect(4, 4, 248, 376);
    c.fillStyle = wood;
    c.fillRect(120, 0, 16, 384);
    c.fillRect(0, 186, 256, 12);
  });

const doorTexture = () =>
  paint(256, 448, (c) => {
    const r = new Rng(8);
    const g = c.createLinearGradient(0, 0, 256, 0);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 2 ? '#5f3a20' : '#754a2a');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 448);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(${r.chance(0.5) ? '30,16,8' : '190,130,80'},${r.range(0.03, 0.14)})`;
      c.fillRect(r.range(0, 256), r.range(0, 448), 1.4, r.range(10, 70));
    }
    c.strokeStyle = 'rgba(25,12,5,0.85)';
    for (const [x0, w] of [[8, 114], [134, 114]] as const)
      for (let k = 0; k < 3; k++) {
        const y = 14 + k * 146;
        c.lineWidth = 5;
        c.strokeRect(x0, y, w, 134);
        c.lineWidth = 2.5;
        for (const q of [48, 34, 20]) {
          c.beginPath();
          for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.39;
            c[i ? 'lineTo' : 'moveTo'](x0 + w / 2 + Math.cos(a) * q, y + 67 + Math.sin(a) * q);
          }
          c.stroke();
        }
      }
    c.fillStyle = '#b08d4a';
    for (let y = 8; y < 448; y += 36) for (const x of [6, 118, 138, 250]) {
      c.beginPath();
      c.arc(x, y, 4, 0, 7);
      c.fill();
    }
    c.fillStyle = '#1c0f08';
    c.fillRect(126, 0, 4, 448);
  });

const DOOR_COLORS = [0xffffff, 0x6fa8d8, 0x7fc0a0, 0xd8b080];
/** Lattice window with a painted surround, `n` = direction the wall faces. */
export function latticeWindow(ctx: Ctx, x: number, y: number, z: number, rot: number, w = 0.95, h = 1.4) {
  const { inst } = ctx;
  if (!inst.has('lattice')) {
    const p = new THREE.PlaneGeometry(1, 1);
    p.translate(0, 0, 0.06);
    inst.register('lattice', p, once('latticeMat', () => {
      const m = leafMaterial(latticeTexture(), 0.4);
      m.side = THREE.FrontSide;
      return m;
    }), false);
    const back = new THREE.PlaneGeometry(1, 1);
    back.translate(0, 0, 0.02);
    inst.register('latticeBack', back, once('latticeBack', () => new THREE.MeshStandardMaterial({ color: 0x17110c, roughness: 1 })), false);
    const f: THREE.BufferGeometry[] = [];
    for (const [a, b, X, Y] of [[1.24, 0.12, 0, 0.56], [1.3, 0.1, 0, -0.55], [0.12, 1.2, -0.56, 0], [0.12, 1.2, 0.56, 0]]) {
      const g = new THREE.BoxGeometry(a, b, 0.16);
      g.translate(X, Y, 0.03);
      f.push(g);
    }
    inst.register('latticeFrame', mergeGeometries(f)!, once('latticeFrame', () => new THREE.MeshStandardMaterial({ color: 0xf4e8d4, roughness: 0.9 })), false);
  }
  const m = trs(x, y, z, rot).scale(V(w, h, 1));
  inst.add('lattice', m);
  inst.add('latticeBack', m);
  inst.add('latticeFrame', m, new THREE.Color(ctx.rng.pick([0xffffff, 0xffffff, 0x7fb4e0, 0xe0b080])));
}
/** Closed carved double door in an arched surround. */
export function carvedDoor(ctx: Ctx, x: number, z: number, rot: number, w = 1.5, h = 2.5, y = 0) {
  const { inst } = ctx;
  if (!inst.has('carved')) {
    const p = new THREE.BoxGeometry(1, 1, 0.09);
    p.translate(0, 0.5, 0.02);
    inst.register('carved', p, once('carvedMat', () => new THREE.MeshStandardMaterial({ map: doorTexture(), roughness: 0.75 })), false);
    const line = archLine(1.02, 0.98, 1.24), sh = new THREE.Shape();
    sh.moveTo(-0.72, 0);
    sh.lineTo(-0.72, 1.36);
    sh.lineTo(0.72, 1.36);
    sh.lineTo(0.72, 0);
    sh.lineTo(0.51, 0);
    for (const q of [...line].reverse()) sh.lineTo(q[0], q[1]);
    sh.lineTo(-0.51, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false });
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 1.6);
    inst.register('doorArch', g, mat('zellige').material, false);
    const t = new THREE.ShapeGeometry((() => {
      const s = new THREE.Shape();
      line.forEach((q, i) => s[i ? 'lineTo' : 'moveTo'](q[0], q[1]));
      return s;
    })());
    t.translate(0, 0, 0.05);
    inst.register('doorTop', t, once('doorTopMat', () => new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.8 })), false);
  }
  const m = trs(x, y, z, rot).scale(V(w, h, 1));
  inst.add('carved', m, new THREE.Color(ctx.rng.pick(DOOR_COLORS)));
  inst.add('doorArch', m);
  inst.add('doorTop', m);
}

export interface HouseBox {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
/** Closed house: solid mass with doors, lattice windows, beam ends and a parapet round its flat roof. */
export function house(ctx: Ctx, b: HouseBox, h: number, m: string, o: { skip?: Side[]; doors?: Side[]; plain?: boolean } = {}) {
  const { wb, rng } = ctx;
  wb.solid(m, b.x0, -0.3, b.z0, b.x1, h, b.z1);
  wb.visual('claySmooth', b.x0 + 0.3, h - 0.02, b.z0 + 0.3, b.x1 - 0.3, h + 0.02, b.z1 - 0.3, false);
  // a darker, damp foot
  wb.visual('clayRed', b.x0 - 0.035, -0.3, b.z0 - 0.035, b.x1 + 0.035, 0.55, b.z1 + 0.035, false);
  battlementsRound(ctx, m, b, h);
  const floors = Math.max(1, Math.floor(h / 3.1));
  for (const s of ['n', 's', 'w', 'e'] as const) {
    if (o.skip?.includes(s)) continue;
    const alongX = s === 'n' || s === 's', a0 = alongX ? b.x0 : b.z0, a1 = alongX ? b.x1 : b.z1;
    const c = s === 'n' ? b.z0 : s === 's' ? b.z1 : s === 'w' ? b.x0 : b.x1, out = s === 'n' || s === 'w' ? -1 : 1;
    const rot = s === 's' ? 0 : s === 'n' ? Math.PI : s === 'e' ? Math.PI / 2 : -Math.PI / 2;
    beamEnds(ctx, alongX ? 'x' : 'z', a0, a1, c, h - 0.42, out);
    const n = Math.floor((a1 - a0) / 3.1), pad = (a1 - a0 - n * 3.1) / 2, dr = o.doors?.includes(s) ? rng.int(0, n - 1) : -1;
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < n; i++) {
        const a = a0 + pad + (i + 0.5) * 3.1 + rng.range(-0.3, 0.3), put = (y: number, w: number, hh: number) => (alongX ? latticeWindow(ctx, a, y, c, rot, w, hh) : latticeWindow(ctx, c, y, a, rot, w, hh));
        if (f === 0) {
          if (i === dr) carvedDoor(ctx, alongX ? a : c, alongX ? c : a, rot);
          else if (rng.chance(0.4)) put(2.1, 0.62, 0.8);
        } else if (rng.chance(0.8)) put(f * 3.1 + 1.6, 0.95, 1.4);
      }
  }
}
export function battlementsRound(ctx: Ctx, m: string, b: HouseBox, y: number, h = 0.62, t = 0.28) {
  battlements(ctx, m, b.x0, b.z0 + t / 2, b.x1, b.z0 + t / 2, y, t, h);
  battlements(ctx, m, b.x0, b.z1 - t / 2, b.x1, b.z1 - t / 2, y, t, h);
  battlements(ctx, m, b.x0 + t / 2, b.z0 + t, b.x0 + t / 2, b.z1 - t, y, t, h);
  battlements(ctx, m, b.x1 - t / 2, b.z0 + t, b.x1 - t / 2, b.z1 - t, y, t, h);
}

// ---------------------------------------------------------------------------
// courtyard house
// ---------------------------------------------------------------------------
export interface CourtHouse extends HouseBox {
  storeys: 1 | 2;
  m: string;
  /** Depth of the wings around the yard. */
  wing: number;
  /** Arched street doors: side and centre along it. */
  gates: [Side, number][];
  windows?: Partial<Record<Side, number[]>>;
  arches: number;
  floor: string;
  yard: string;
}
/**
 * House around an open yard: arcades on every floor, rooms behind them, stairs up to a walled roof terrace.
 * Stairs climb the east wing, then (with two storeys) the west one.
 */
export function courtHouse(ctx: Ctx, o: CourtHouse, info: CityInfo) {
  const { wb } = ctx, t = 0.45, FH = 3.55, y0 = 0.12;
  const Y = { x0: o.x0 + o.wing, z0: o.z0 + o.wing, x1: o.x1 - o.wing, z1: o.z1 - o.wing };
  slab(ctx, o.floor, o.x0, o.z0, o.x1, o.z1, y0, 0.4, [Y]);
  slab(ctx, o.yard, Y.x0, Y.z0, Y.x1, Y.z1, y0, 0.4);
  const run = 5.6, sw = 1.3, cz = (o.z0 + o.z1) / 2;
  const sx = [o.x1 - t - 0.1 - sw / 2, o.x0 + t + 0.1 + sw / 2];
  for (let f = 0; f < o.storeys; f++) {
    const y = f * FH + (f ? 0 : y0), top = (f + 1) * FH, lo = f ? y : 0;
    const sides: [Side, 'x' | 'z', number, number, number, 1 | -1][] = [
      ['n', 'x', o.x0, o.x1, o.z0 + t / 2, -1], ['s', 'x', o.x0, o.x1, o.z1 - t / 2, 1],
      ['w', 'z', o.z0 + t, o.z1 - t, o.x0 + t / 2, -1], ['e', 'z', o.z0 + t, o.z1 - t, o.x1 - t / 2, 1],
    ];
    for (const [s, axis, a0, a1, c, out] of sides) {
      const arches = f ? [] : o.gates.filter((g) => g[0] === s).map(([, a]) => ({ from: a - 1, to: a + 1, bottom: y, crown: 2.95, trim: 'zellige' }));
      const wins = (o.windows?.[s] ?? []).map((a) => ({ from: a - 0.55, to: a + 0.55, bottom: y + 1, top: y + 2.3, kind: 'window' as const }));
      archWall(ctx, { axis, a0, a1, c, y0: lo, y1: top, t, m: o.m, inMat: 'clayIn', outSide: out, arches, openings: wins });
      beamEnds(ctx, axis, a0, a1, c + (out * t) / 2, top - 0.35, out);
    }
    // arcades round the yard; the upper ones have a balustrade between the piers
    for (const [axis, a0, a1, c] of [['x', Y.x0, Y.x1, Y.z0 - 0.2], ['x', Y.x0, Y.x1, Y.z1 + 0.2], ['z', Y.z0 - 0.4, Y.z1 + 0.4, Y.x0 - 0.2], ['z', Y.z0 - 0.4, Y.z1 + 0.4, Y.x1 + 0.2]] as const) {
      const ar = arcade(a0, a1, o.arches, 0.55, y, top - 0.55, 'clayPale');
      archWall(ctx, { axis, a0, a1, c, y0: lo, y1: top, t: 0.4, m: 'clayPale', arches: ar });
      if (f) for (const q of ar) {
        const b = axis === 'x' ? ([q.from, y, c - 0.06, q.to, y + 0.95, c + 0.06] as const) : ([c - 0.06, y, q.from, c + 0.06, y + 0.95, q.to] as const);
        wb.solid('cedar', ...b);
      }
      // band of tiles along the foot
      if (!f) for (let i = 0; i <= ar.length; i++) {
        const p0 = i ? ar[i - 1].to : a0, p1 = i < ar.length ? ar[i].from : a1;
        if (axis === 'x') wb.visual('zellige', p0, y0, c - 0.225, p1, 1.25, c + 0.225, false);
        else wb.visual('zellige', c - 0.225, y0, p0, c + 0.225, 1.25, p1, false);
      }
    }
    // cross walls make rooms at the corners
    for (const [a, z0, z1] of [[Y.x0 - 0.2, o.z0 + t, Y.z0 - 0.4], [Y.x1 + 0.2, o.z0 + t, Y.z0 - 0.4], [Y.x0 - 0.2, Y.z1 + 0.4, o.z1 - t], [Y.x1 + 0.2, Y.z1 + 0.4, o.z1 - t]]) {
      const m = (z0 + z1) / 2;
      archWall(ctx, { axis: 'z', a0: z0, a1: z1, c: a, y0: lo, y1: top - 0.25, t: 0.3, m: 'clayIn', arches: [{ from: m - 0.75, to: m + 0.75, bottom: y, crown: y + 2.5, trim: 'clayBlue' }] });
    }
    // stairs and the floor above with its hole
    const x = sx[f % 2], up = f % 2 ? 'z-' : 'z+', zs = f % 2 ? cz + run / 2 : cz - run / 2;
    stairs(ctx, 'terracotta', x, zs, up, sw, y, top, run);
    const hx: HouseBox = { x0: x - sw / 2 - 0.05, x1: x + sw / 2 + 0.05, z0: cz - run / 2 + (f % 2 ? 0 : 0.9), z1: cz + run / 2 - (f % 2 ? 0.9 : 0) };
    slab(ctx, f + 1 === o.storeys ? 'claySmooth' : 'terracotta', o.x0 + t * 0.5, o.z0 + t * 0.5, o.x1 - t * 0.5, o.z1 - t * 0.5, top, 0.25, [Y, hx]);
    // guard along the open side of the hole
    const gx = f % 2 ? hx.x1 : hx.x0;
    wb.solid(f + 1 === o.storeys ? 'claySmooth' : 'cedar', gx - 0.07, top, hx.z0, gx + 0.07, top + 0.9, hx.z1);
    const ge = f % 2 ? hx.z1 : hx.z0;
    wb.solid(f + 1 === o.storeys ? 'claySmooth' : 'cedar', hx.x0, top, ge - 0.07, hx.x1, top + 0.9, ge + 0.07);
    for (const [px, pz] of [[(o.x0 + Y.x0) / 2, (o.z0 + Y.z0) / 2], [(o.x1 + Y.x1) / 2, (o.z1 + Y.z1) / 2]]) info.interiorLights.push(V(px, top - 0.7, pz));
    lantern(ctx, (o.x0 + o.x1) / 2, top - 0.25, Y.z0 - 1.6);
    lantern(ctx, (o.x0 + o.x1) / 2, top - 0.25, Y.z1 + 1.6);
  }
  const R = o.storeys * FH;
  battlementsRound(ctx, o.m, o, R, 0.75, 0.32);
  // low wall round the opening over the yard
  for (const b of [[Y.x0 - 0.3, Y.z0 - 0.3, Y.x1 + 0.3, Y.z0], [Y.x0 - 0.3, Y.z1, Y.x1 + 0.3, Y.z1 + 0.3], [Y.x0 - 0.3, Y.z0, Y.x0, Y.z1], [Y.x1, Y.z0, Y.x1 + 0.3, Y.z1]]) {
    wb.solid('clayPale', b[0], R, b[1], b[2], R + 0.8, b[3]);
    wb.visual('roofGreen', b[0] - 0.06, R + 0.8, b[1] - 0.06, b[2] + 0.06, R + 0.88, b[3] + 0.06, false);
  }
  return { yard: Y, roof: R, floor: FH };
}

// ---------------------------------------------------------------------------
// cloth
// ---------------------------------------------------------------------------
/** Awnings, laundry and banners: all of them one mesh. */
export class Cloth {
  private pos: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  /** Four corners in order round the sheet; hangs `sag` lower in the middle, striped along the first edge. */
  add(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, sag: number, colors: number[], stripes = 6) {
    const N = stripes * 2, M = 6, p = V(0, 0, 0), q = V(0, 0, 0), k = new THREE.Color();
    for (let s = 0; s < stripes; s++) {
      k.set(colors[s % colors.length]);
      const base = this.pos.length / 3;
      for (let i = 0; i <= 2; i++) {
        const u = (s * 2 + i) / N;
        for (let j = 0; j <= M; j++) {
          const v = j / M;
          p.lerpVectors(a, b, u);
          q.lerpVectors(d, c, u);
          p.lerp(q, v);
          p.y -= Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * sag + Math.sin(u * 21 + v * 9) * 0.018;
          this.pos.push(p.x, p.y, p.z);
          this.col.push(k.r, k.g, k.b);
          if (i < 2 && j < M) {
            const e = base + i * (M + 1) + j;
            this.idx.push(e, e + 1, e + M + 1, e + 1, e + M + 2, e + M + 1);
          }
        }
      }
    }
  }
  build(decor: THREE.Group) {
    if (!this.pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, once('clothMat', () => {
      const w = paint(64, 64, (c) => {
        const r = new Rng(3);
        c.fillStyle = '#e4e0da';
        c.fillRect(0, 0, 64, 64);
        for (let i = 0; i < 64; i++) {
          c.fillStyle = `rgba(60,50,40,${r.range(0.02, 0.13)})`;
          c.fillRect(i, 0, 1, 64);
          c.fillRect(0, i, 64, 1);
        }
      }, true);
      const mt = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.05 });
      // the sun shines through: a little light on the underside too
      mt.onBeforeCompile = (s) => {
        s.uniforms.weave = { value: w };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCl = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCl; uniform sampler2D weave;')
          .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= texture2D(weave, vCl.xz * 1.7 + vCl.y).rgb;')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * 3.0;');
      };
      return mt;
    }));
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.keep = true;
    m.name = 'cloth';
    decor.add(m);
  }
}

const RUGS: [string, string, string, string][] = [
  ['#8e2222', '#e0b04a', '#1f3358', '#efe2c4'],
  ['#22406e', '#d8c49a', '#9a2f26', '#e8a83a'],
  ['#c46a1e', '#3a1a12', '#e8d6a8', '#6e1f1f'],
  ['#e6dcc6', '#2a2320', '#a85a2a', '#57432e'],
];
const rugTexture = () =>
  paint(1024, 512, (c) => {
    RUGS.forEach((k, i) => {
      const X = i * 256;
      c.save();
      c.translate(X, 0);
      c.beginPath();
      c.rect(0, 0, 256, 512);
      c.clip();
      c.fillStyle = k[0];
      c.fillRect(0, 0, 256, 512);
      [[k[1], 14, 6], [k[2], 26, 12], [k[3], 44, 4]].forEach(([s, o, w]) => {
        c.strokeStyle = s as string;
        c.lineWidth = w as number;
        c.strokeRect(o as number, o as number, 256 - 2 * (o as number), 512 - 2 * (o as number));
      });
      for (let y = 0; y < 5; y++) {
        for (const [r, s] of [[40, k[1]], [30, k[2]], [18, k[3]], [8, k[0]]] as const) {
          c.fillStyle = s;
          c.beginPath();
          c.moveTo(128, 96 + y * 80 - r);
          c.lineTo(128 + r * 1.5, 96 + y * 80);
          c.lineTo(128, 96 + y * 80 + r);
          c.lineTo(128 - r * 1.5, 96 + y * 80);
          c.fill();
        }
        for (const x of [66, 190]) {
          c.fillStyle = k[(y % 3) + 1];
          c.fillRect(x - 5, 128 + y * 80 - 12, 10, 24);
          c.fillRect(x - 12, 128 + y * 80 - 5, 24, 10);
        }
      }
      const r = new Rng(i + 2);
      for (let q = 0; q < 512; q += 2) {
        c.fillStyle = `rgba(20,10,5,${r.range(0, 0.16)})`;
        c.fillRect(0, q, 256, 1);
      }
      c.restore();
    });
  });
/** Rug: flat on the ground (rx = 0) or hanging on a wall (rx = -PI/2 is flat; pass `hang`). */
export function rug(ctx: Ctx, kind: number, x: number, y: number, z: number, rot: number, w: number, l: number, hang = false) {
  const id = 'rug' + kind;
  if (!ctx.inst.has(id)) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1), uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (kind + uv.getX(i)) / 4);
    ctx.inst.register(id, g, once('rugMat', () => new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 1, side: THREE.DoubleSide })), false);
  }
  ctx.inst.add(id, trs(x, y, z, rot, 1, hang ? 0 : -Math.PI / 2).scale(V(w, l, 1)));
}

/** Pierced brass lantern on a chain. */
export function lantern(ctx: Ctx, x: number, y: number, z: number, drop = 0.7) {
  if (!ctx.inst.has('lantern')) {
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, Y: number) => {
      g.translate(0, Y, 0);
      parts.push(g.toNonIndexed());
    };
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), 0.42);
    add(new THREE.ConeGeometry(0.13, 0.18, 6), 0.12);
    add(new THREE.CylinderGeometry(0.15, 0.13, 0.025, 6), 0.02);
    add(new THREE.CylinderGeometry(0.1, 0.05, 0.07, 6), -0.3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, g = new THREE.BoxGeometry(0.018, 0.28, 0.018);
      g.translate(Math.cos(a) * 0.115, 0, Math.sin(a) * 0.115);
      add(g, -0.13);
    }
    ctx.inst.register('lantern', mergeGeometries(parts)!, once('brass', () => new THREE.MeshStandardMaterial({ color: 0xb08a48, metalness: 0.9, roughness: 0.38 })), false);
    const g = new THREE.CylinderGeometry(0.1, 0.1, 0.25, 6, 1, true);
    g.translate(0, -0.13, 0);
    ctx.inst.register('lanternGlow', g, once('lanternGlow', () => new THREE.MeshStandardMaterial({ color: 0xffb050, emissive: 0xff8a28, emissiveIntensity: 1.6, roughness: 0.4 })), false);
  }
  const m = trs(x, y - drop + 0.05, z, 0.3);
  ctx.inst.add('lantern', m);
  // a longer chain where it hangs lower
  if (drop > 0.72) ctx.wb.visual('darkMetal', x - 0.008, y - drop + 0.6, z - 0.008, x + 0.008, y, z + 0.008, false);
  ctx.inst.add('lanternGlow', m);
}

const SPICES = [0xd8961c, 0xa8321a, 0x7c4a1c, 0xe0c060, 0x6d7a2c, 0xc45a14];
/** Sacks of spices heaped into cones. */
export function spices(ctx: Ctx, x: number, y: number, z: number, n: number, alongX: boolean) {
  const { inst, rng } = ctx;
  if (!inst.has('sack')) {
    const p: THREE.Vector2[] = [[0.02, 0], [0.21, 0.02], [0.25, 0.14], [0.235, 0.3], [0.25, 0.36], [0.275, 0.38], [0.265, 0.41], [0.22, 0.38]].map(([a, b]) => new THREE.Vector2(a, b));
    inst.register('sack', new THREE.LatheGeometry(p, 12), once('sackMat', () => new THREE.MeshStandardMaterial({ color: 0xb59a6c, roughness: 1, side: THREE.DoubleSide })), true);
    const g = new THREE.ConeGeometry(0.235, 0.27, 14, 3);
    g.translate(0, 0.49, 0);
    inst.register('spice', g, once('spiceMat', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })), false);
  }
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 0.58, m = trs(x + (alongX ? o : 0), y, z + (alongX ? 0 : o), rng.range(0, 6), rng.range(0.92, 1.06));
    inst.add('sack', m, new THREE.Color().setScalar(rng.range(0.8, 1.05)));
    inst.add('spice', m, new THREE.Color(SPICES[(i + rng.int(0, 5)) % SPICES.length]));
  }
  const hx = alongX ? n * 0.29 : 0.25, hz = alongX ? 0.25 : n * 0.29;
  ctx.wb.collider(x - hx, y, z - hz, x + hx, y + 0.6, z + hz, 'dirt');
}
/** Crate table heaped with fruit. */
export function fruitTable(ctx: Ctx, x: number, y: number, z: number, alongX: boolean, color: number) {
  const { inst, rng, wb } = ctx, hx = alongX ? 0.8 : 0.45, hz = alongX ? 0.45 : 0.8;
  wb.solid('cedar', x - hx, y, z - hz, x + hx, y + 0.62, z + hz);
  wb.visual('cedar', x - hx - 0.04, y + 0.62, z - hz - 0.04, x + hx + 0.04, y + 0.72, z + hz + 0.04, false);
  if (!inst.has('fruitBall')) inst.register('fruitBall', new THREE.IcosahedronGeometry(0.052, 1), once('fruitBall', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })), false);
  const c = new THREE.Color(color);
  for (let j = 0; j < 3; j++)
    for (let a = -hx + 0.1 + j * 0.05; a < hx - 0.05 - j * 0.05; a += 0.105)
      for (let b = -hz + 0.1 + j * 0.05; b < hz - 0.05 - j * 0.05; b += 0.105)
        if (rng.chance(0.93)) inst.add('fruitBall', trs(x + a, y + 0.76 + j * 0.08, z + b, rng.range(0, 6)), c.clone().multiplyScalar(rng.range(0.75, 1.1)));
}

/** Market stall: four poles, striped awning, a counter of goods. */
export function stall(ctx: Ctx, cloth: Cloth, x: number, z: number, alongX: boolean, colors: number[], goods: 'spice' | 'fruit' | 'pots' | 'rugs', y = 0) {
  const { wb, rng } = ctx, hx = alongX ? 1.7 : 1.15, hz = alongX ? 1.15 : 1.7, H = 2.35;
  for (const a of [-1, 1]) for (const b of [-1, 1]) wb.solid('cedar', x + a * hx - 0.045, y, z + b * hz - 0.045, x + a * hx + 0.045, y + H + (b > 0 === alongX ? 0 : 0.3), z + b * hz + 0.045);
  const e = 0.35, lo = y + H - 0.02, hi = y + H + 0.3;
  if (alongX) cloth.add(V(x - hx - e, hi, z - hz - e), V(x + hx + e, hi, z - hz - e), V(x + hx + e, lo, z + hz + e), V(x - hx - e, lo, z + hz + e), 0.16, colors, 9);
  else cloth.add(V(x - hx - e, hi, z - hz - e), V(x - hx - e, hi, z + hz + e), V(x + hx + e, lo, z + hz + e), V(x + hx + e, lo, z - hz - e), 0.16, colors, 9);
  if (goods === 'spice') {
    wb.solid('cedar', x - hx + 0.1, y, z - hz + 0.1, x + hx - 0.1, y + 0.4, z + hz - 0.1);
    for (const k of [-0.45, 0.25]) spices(ctx, x + (alongX ? 0 : k), y + 0.4, z + (alongX ? k : 0), alongX ? 5 : 5, alongX);
  } else if (goods === 'fruit') {
    const F = [0xff8c1a, 0xd8301c, 0xf0d030, 0x86b02c];
    for (const k of [-0.85, 0.85]) fruitTable(ctx, x + (alongX ? k : 0), y, z + (alongX ? 0 : k), alongX, F[rng.int(0, 3)]);
  } else if (goods === 'pots') {
    wb.solid('cedar', x - hx + 0.2, y, z - hz + 0.5, x + hx - 0.2, y + 0.75, z + hz - 0.5);
    for (let i = 0; i < 6; i++) {
      const o = (i - 2.5) * 0.48;
      prop(ctx, rng.pick(['ceramic_vase_01', 'ceramic_vase_03', 'antique_ceramic_vase_01', 'brass_pot_01'] as const), x + (alongX ? o : rng.range(-0.2, 0.2)), y + 0.75, z + (alongX ? rng.range(-0.2, 0.2) : o), rng.range(0, 6), rng.range(0.8, 1.1), false);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const w = 0.5 + i * 0.1;
      wb.visual(i % 2 ? 'clayRed' : 'clayBlue', x - (alongX ? 1.2 : w), y + 0.6 - i * 0.12, z - (alongX ? w : 1.2), x + (alongX ? 1.2 : w), y + 0.7 - i * 0.12, z + (alongX ? w : 1.2), false);
    }
    wb.collider(x - (alongX ? 1.2 : 0.8), y, z - (alongX ? 0.8 : 1.2), x + (alongX ? 1.2 : 0.8), y + 0.72, z + (alongX ? 0.8 : 1.2), 'dirt');
    rug(ctx, rng.int(0, 3), x, y + 0.715, z, alongX ? Math.PI / 2 : 0, 1.4, 2.3);
  }
}
