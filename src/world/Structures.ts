import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldBuilder } from './MeshBuilder';
import type { Instancer } from './Instancer';
import type { Breakables } from './Breakables';
import { mat } from './Materials';
import { Rng } from '../core/math';
import type { Surface } from '../core/types';
import { windowInteriorTexture } from '../assets/ProceduralTextures';

export interface Ctx {
  wb: WorldBuilder;
  inst: Instancer;
  brk: Breakables;
  rng: Rng;
}

export interface Opening {
  from: number;
  to: number;
  bottom: number;
  top: number;
  kind?: 'window' | 'door' | 'hole';
  glass?: boolean;
  /** Door nailed shut with planks (destructible). */
  boarded?: boolean;
  /** Bricked-up doorway that explosives can blow open. */
  breach?: boolean;
}

export interface WallOpts {
  axis: 'x' | 'z';
  a0: number;
  a1: number;
  c: number;
  y0: number;
  y1: number;
  t: number;
  outMat: string;
  inMat?: string;
  /** Which side of the wall (along the perpendicular axis) faces outside. */
  outSide?: 1 | -1;
  openings?: Opening[];
  collide?: boolean;
  surface?: Surface;
  frames?: boolean;
}

/** Wall with rectangular openings (windows/doors). Builds visuals, collision and window frames/glass. */
export function wall(ctx: Ctx, o: WallOpts) {
  const { wb } = ctx;
  const t = o.t;
  const outSide = o.outSide ?? 1;
  const collide = o.collide !== false;
  const ops = [...(o.openings ?? [])].sort((a, b) => a.from - b.from);
  const piece = (a: number, b: number, ya: number, yb: number) => {
    if (b - a < 0.01 || yb - ya < 0.01) return;
    const lo = o.c - t / 2, hi = o.c + t / 2;
    const box = (m: string, c0: number, c1: number) => {
      if (o.axis === 'x') wb.visual(m, a, ya, c0, b, yb, c1);
      else wb.visual(m, c0, ya, a, c1, yb, b);
    };
    if (o.inMat) {
      const mid = o.c;
      if (outSide > 0) {
        box(o.outMat, mid, hi);
        box(o.inMat, lo, mid);
      } else {
        box(o.outMat, lo, mid);
        box(o.inMat, mid, hi);
      }
    } else box(o.outMat, lo, hi);
    if (collide) {
      const s = o.surface ?? mat(o.outMat).surface;
      if (o.axis === 'x') wb.collider(a, ya, lo, b, yb, hi, s);
      else wb.collider(lo, ya, a, hi, yb, b, s);
    }
  };
  let cur = o.a0;
  for (const op of ops) {
    piece(cur, op.from, o.y0, o.y1);
    piece(op.from, op.to, o.y0, op.bottom);
    piece(op.from, op.to, op.top, o.y1);
    cur = op.to;
    if (o.frames !== false) openingFrame(ctx, o, op);
  }
  piece(cur, o.a1, o.y0, o.y1);
}

function openingFrame(ctx: Ctx, o: WallOpts, op: Opening) {
  const { wb } = ctx;
  const ft = 0.07; // frame thickness
  const fd = Math.min(0.14, o.t * 0.6);
  const c0 = o.c - fd / 2, c1 = o.c + fd / 2;
  const fm = 'frame';
  const vbox = (a0: number, y0: number, a1: number, y1: number, m = fm, cc0 = c0, cc1 = c1) => {
    if (o.axis === 'x') wb.visual(m, a0, y0, cc0, a1, y1, cc1, false);
    else wb.visual(m, cc0, y0, a0, cc1, y1, a1, false);
  };
  if (op.breach) {
    ctx.brk.addBreach(o.axis, op.from, op.to, o.c, o.t, op.bottom, op.top, o.outMat === 'brick' ? 'brickDark' : 'brick');
    return;
  }
  if (op.kind === 'hole') return;
  if (op.kind === 'door' && op.boarded) ctx.brk.addBoards(o.axis, op.from + ft, op.to - ft, o.c + (o.outSide ?? 1) * (o.t / 2 + 0.04), op.bottom, op.top - ft);
  // sides + top
  vbox(op.from, op.bottom, op.from + ft, op.top);
  vbox(op.to - ft, op.bottom, op.to, op.top);
  vbox(op.from, op.top - ft, op.to, op.top);
  if (op.kind === 'window') {
    vbox(op.from, op.bottom, op.to, op.bottom + ft);
    // sill protruding outward
    const out = (o.outSide ?? 1) * (o.t / 2);
    const s0 = o.c + out - 0.02 * (o.outSide ?? 1), s1 = o.c + out + 0.08 * (o.outSide ?? 1);
    vbox(op.from - 0.05, op.bottom - 0.06, op.to + 0.05, op.bottom, 'concreteDark', Math.min(s0, s1), Math.max(s0, s1));
    // mullion
    const mid = (op.from + op.to) / 2;
    if (op.to - op.from > 1.0) vbox(mid - ft / 2, op.bottom, mid + ft / 2, op.top);
    if (op.glass) {
      const g0 = o.c - 0.01, g1 = o.c + 0.01;
      if (o.axis === 'x') ctx.brk.addGlass(op.from + ft, op.bottom + ft, g0, op.to - ft, op.top - ft, g1);
      else ctx.brk.addGlass(g0, op.bottom + ft, op.from + ft, g1, op.top - ft, op.to - ft);
    }
  }
}

/** Horizontal slab with rectangular holes. yTop is the walkable top. */
export function slab(ctx: Ctx, m: string, x0: number, z0: number, x1: number, z1: number, yTop: number, thick: number, holes: { x0: number; z0: number; x1: number; z1: number }[] = [], collide = true, castShadow = true) {
  const xs = [x0, x1], zs = [z0, z1];
  for (const h of holes) {
    xs.push(Math.max(x0, Math.min(x1, h.x0)), Math.max(x0, Math.min(x1, h.x1)));
    zs.push(Math.max(z0, Math.min(z1, h.z0)), Math.max(z0, Math.min(z1, h.z1)));
  }
  const ux = [...new Set(xs)].sort((a, b) => a - b);
  const uz = [...new Set(zs)].sort((a, b) => a - b);
  for (let i = 0; i < ux.length - 1; i++) {
    let start = -1;
    for (let j = 0; j <= uz.length - 1; j++) {
      let solid = false;
      if (j < uz.length - 1) {
        const cx = (ux[i] + ux[i + 1]) / 2, cz = (uz[j] + uz[j + 1]) / 2;
        solid = !holes.some((h) => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1);
      }
      if (solid && start < 0) start = j;
      if (!solid && start >= 0) {
        const a = ux[i], b = ux[i + 1], c = uz[start], d = uz[j];
        if (collide) ctx.wb.solid(m, a, yTop - thick, c, b, yTop, d, undefined, castShadow);
        else ctx.wb.visual(m, a, yTop - thick, c, b, yTop, d, castShadow);
        start = -1;
      }
    }
  }
}

/** Straight stair run. dir: direction of ascent. */
export function stairs(ctx: Ctx, m: string, x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', width: number, y0: number, y1: number, run: number) {
  ctx.wb.col.stairs.push({ x, z, dir, width, y0, y1, run });
  const rise = y1 - y0;
  const n = Math.max(1, Math.ceil(rise / 0.19));
  const sh = rise / n, sd = run / n;
  // on uneven ground the whole flight reaches down into the soil
  const T = ctx.wb.col.terrain;
  let base = y0;
  if (T)
    for (let k = 0; k <= run; k += 0.5)
      for (const o of [-0.5, 0, 0.5]) {
        const e = k * (dir[1] === '+' ? 1 : -1), h = dir[0] === 'x' ? T.h(x + e, z + o * width) : T.h(x + o * width, z + e);
        if (y0 - h < 1.2) base = Math.min(base, h - 0.12);
      }
  for (let i = 0; i < n; i++) {
    const top = y0 + sh * (i + 1);
    const a = i * sd, b = (i + 1) * sd;
    let bx0: number, bx1: number, bz0: number, bz1: number;
    if (dir === 'x+') { bx0 = x + a; bx1 = x + b; bz0 = z - width / 2; bz1 = z + width / 2; }
    else if (dir === 'x-') { bx0 = x - b; bx1 = x - a; bz0 = z - width / 2; bz1 = z + width / 2; }
    else if (dir === 'z+') { bz0 = z + a; bz1 = z + b; bx0 = x - width / 2; bx1 = x + width / 2; }
    else { bz0 = z - b; bz1 = z - a; bx0 = x - width / 2; bx1 = x + width / 2; }
    ctx.wb.solid(m, bx0, base, bz0, bx1, top, bz1);
  }
}

/** Metal railing between two points (visual posts + rail, thin collider). */
export function railing(ctx: Ctx, x0: number, z0: number, x1: number, z1: number, y: number, h = 1.0, collide = true) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 1.2));
  const r = 0.025;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
    ctx.wb.visual('rail', px - r, y, pz - r, px + r, y + h, pz + r, false);
  }
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
  const pad = 0.03;
  ctx.wb.visual('rail', ax - pad, y + h - 0.05, az - pad, bx + pad, y + h, bz + pad, false);
  ctx.wb.visual('rail', ax - 0.015, y + h * 0.5 - 0.02, az - 0.015, bx + 0.015, y + h * 0.5, bz + 0.015, false);
  // stops people, not bullets: they go between the bars
  if (collide) ctx.wb.collider(ax - 0.05, y, az - 0.05, bx + 0.05, y + h, bz + 0.05, 'metal').penetrable = true;
}

// ---------------------------------------------------------------------------
// Instanced window units for facades of non-enterable floors
// ---------------------------------------------------------------------------
const WIN_W = 1.4, WIN_H = 1.5;

function registerWindowUnits(inst: Instancer) {
  if (inst.has('winFrame')) return;
  const ft = 0.07;
  const frames: THREE.BufferGeometry[] = [];
  const fb = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    frames.push(g);
  };
  fb(ft, WIN_H, 0.12, -WIN_W / 2 + ft / 2, 0, -0.08);
  fb(ft, WIN_H, 0.12, WIN_W / 2 - ft / 2, 0, -0.08);
  fb(WIN_W, ft, 0.12, 0, WIN_H / 2 - ft / 2, -0.08);
  fb(WIN_W, ft, 0.12, 0, -WIN_H / 2 + ft / 2, -0.08);
  fb(ft, WIN_H, 0.1, 0, 0, -0.08);
  fb(WIN_W * 0.5, ft * 0.8, 0.1, -WIN_W * 0.25, WIN_H * 0.18, -0.08);
  // sill
  fb(WIN_W + 0.12, 0.06, 0.22, 0, -WIN_H / 2 - 0.03, 0.05);
  const frameGeo = mergeGeometries(frames.map((g) => g.toNonIndexed()))!;
  inst.register('winFrame', frameGeo, mat('frameWhite').material, false);

  const glass = new THREE.PlaneGeometry(WIN_W - 0.1, WIN_H - 0.1);
  glass.translate(0, 0, -0.1);
  inst.register('winGlass', glass, mat('windowDark').material, false);

  // interior room box seen through window (inward faces)
  const rw = 3.2, rh = 2.6, rd = 2.8;
  const planes: THREE.BufferGeometry[] = [];
  const pl = (w: number, h: number, rx: number, ry: number, x: number, y: number, z: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    g.rotateX(rx);
    g.rotateY(ry);
    g.translate(x, y, z);
    planes.push(g);
  };
  const yc = 0.25;
  pl(rw, rh, 0, 0, 0, yc, -0.15 - rd); // back
  pl(rd, rh, 0, Math.PI / 2, -rw / 2, yc, -0.15 - rd / 2); // left
  pl(rd, rh, 0, -Math.PI / 2, rw / 2, yc, -0.15 - rd / 2); // right
  pl(rw, rd, Math.PI / 2, 0, 0, yc + rh / 2, -0.15 - rd / 2); // ceiling
  pl(rw, rd, -Math.PI / 2, 0, 0, yc - rh / 2, -0.15 - rd / 2); // floor
  const roomGeo = mergeGeometries(planes)!;
  const roomMat = new THREE.MeshStandardMaterial({ map: windowInteriorTexture(3), color: 0x8a8580, roughness: 1, metalness: 0, emissive: 0x050403 });
  inst.register('winRoom', roomGeo, roomMat, false);

  // balcony unit (slab + front + sides)
  const bparts: THREE.BufferGeometry[] = [];
  const bb = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    bparts.push(g.toNonIndexed());
  };
  bb(2.9, 0.14, 1.15, 0, 0.07, 0.575);
  inst.register('balcSlab', mergeGeometries(bparts)!, mat('concrete').material, true);
  const fparts: THREE.BufferGeometry[] = [];
  const fpb = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    fparts.push(g.toNonIndexed());
  };
  fpb(2.9, 1.0, 0.07, 0, 0.64, 1.12);
  fpb(0.07, 1.0, 1.1, -1.42, 0.64, 0.57);
  fpb(0.07, 1.0, 1.1, 1.42, 0.64, 0.57);
  inst.register('balcPanel', mergeGeometries(fparts)!, mat('corrugated').material, true);
}

/** Place an instanced window unit at center (x,y,z) facing direction angle rotY (outward normal). */
function windowUnit(ctx: Ctx, x: number, y: number, z: number, rotY: number) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(_up, rotY), _one);
  const shade = 0.55 + ctx.rng.next() * 0.6;
  ctx.inst.add('winFrame', m);
  ctx.inst.add('winRoom', m, new THREE.Color(shade, shade * (0.92 + ctx.rng.next() * 0.1), shade * (0.85 + ctx.rng.next() * 0.15)));
  if (!ctx.rng.chance(0.28)) ctx.inst.add('winGlass', m, new THREE.Color().setScalar(0.7 + ctx.rng.next() * 0.3));
}
const _up = new THREE.Vector3(0, 1, 0);
const _one = new THREE.Vector3(1, 1, 1);

export interface PanelBlockOpts {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  floors: number;
  mat: string;
  floorH?: number;
  /** Archway through the building at ground floor (along long axis range). */
  archway?: { from: number; to: number };
  /** Which long side has balconies (+1 or -1 along short axis). 0 = none. */
  balconySide?: 1 | -1 | 0;
  /** Number of ground floors that are left empty for custom interiors (no collider). */
  skipCollider?: boolean;
  entrancesSide?: 1 | -1;
}

/** Soviet-style prefabricated panel apartment block (exterior; upper floors not enterable). */
export function panelBlock(ctx: Ctx, o: PanelBlockOpts) {
  registerWindowUnits(ctx.inst);
  const { wb } = ctx;
  const fh = o.floorH ?? 2.9;
  const H = o.floors * fh;
  const lx = o.x1 - o.x0, lz = o.z1 - o.z0;
  const alongX = lx >= lz;
  const a0 = alongX ? o.x0 : o.z0, a1 = alongX ? o.x1 : o.z1;
  const c0 = alongX ? o.z0 : o.x0, c1 = alongX ? o.z1 : o.x1;
  const t = 0.3;
  const arch = o.archway;
  const archTop = arch ? 4.2 : 0;

  // ---- Collision volume
  const solid = (A0: number, Y0: number, A1: number, Y1: number) => {
    if (A1 - A0 < 0.01) return;
    if (alongX) wb.collider(A0, Y0, c0, A1, Y1, c1, 'concrete');
    else wb.collider(c0, Y0, A0, c1, Y1, A1, 'concrete');
  };
  if (arch) {
    solid(a0, 0, arch.from, H + 0.7);
    solid(arch.to, 0, a1, H + 0.7);
    solid(arch.from, archTop, arch.to, H + 0.7);
  } else solid(a0, 0, a1, H + 0.7);

  // ---- Long facades
  const winSpacing = 3.0;
  const n = Math.floor((a1 - a0 - 1) / winSpacing);
  const margin = (a1 - a0 - n * winSpacing) / 2;
  for (const side of [-1, 1] as const) {
    const c = side < 0 ? c0 + t / 2 : c1 - t / 2;
    const rotY = alongX ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let f = 0; f < o.floors; f++) {
      const y0 = f * fh, y1 = y0 + fh;
      const openings: Opening[] = [];
      for (let i = 0; i < n; i++) {
        const ac = a0 + margin + winSpacing * (i + 0.5);
        if (arch && f === 0 && ac > arch.from - 1 && ac < arch.to + 1) continue;
        if (arch && f === 1 && ac > arch.from - 1 && ac < arch.to + 1 && archTop > fh) continue;
        openings.push({ from: ac - WIN_W / 2, to: ac + WIN_W / 2, bottom: y0 + 0.85, top: y0 + 0.85 + WIN_H, kind: 'hole' });
        const wy = y0 + 0.85 + WIN_H / 2;
        const off = side * (t / 2);
        if (alongX) windowUnit(ctx, ac, wy, c + off, rotY);
        else windowUnit(ctx, c + off, wy, ac, rotY);
        // balconies
        if (o.balconySide === side && f >= 1 && i % 2 === 0) {
          const bm = new THREE.Matrix4().compose(
            alongX ? new THREE.Vector3(ac, y0, c + side * t / 2) : new THREE.Vector3(c + side * t / 2, y0, ac),
            new THREE.Quaternion().setFromAxisAngle(_up, rotY),
            _one,
          );
          ctx.inst.add('balcSlab', bm);
          if (!ctx.rng.chance(0.1)) ctx.inst.add('balcPanel', bm, new THREE.Color().setHSL(ctx.rng.next(), 0.15, 0.5 + ctx.rng.next() * 0.3));
          const ce = c + side * (t / 2 + 1.15);
          const cs = c + side * (t / 2);
          if (alongX) wb.collider(ac - 1.45, y0, Math.min(ce, cs), ac + 1.45, y0 + 1.15, Math.max(ce, cs), 'concrete');
          else wb.collider(Math.min(ce, cs), y0, ac - 1.45, Math.max(ce, cs), y0 + 1.15, ac + 1.45, 'concrete');
        }
      }
      // archway gap in facade
      if (arch && y0 < archTop) {
        const yt = Math.min(y1, archTop);
        openings.push({ from: arch.from, to: arch.to, bottom: y0, top: yt, kind: 'hole' });
      }
      openings.sort((p, q) => p.from - q.from);
      wall(ctx, { axis: alongX ? 'x' : 'z', a0, a1, c, y0, y1, t, outMat: o.mat, openings, collide: false, frames: false });
      // floor seam band
      const sc = side < 0 ? c0 - 0.03 : c1 + 0.03;
      if (f > 0) {
        if (alongX) wb.visual('concreteDark', a0, y0 - 0.06, Math.min(sc, c), a1, y0 + 0.06, Math.max(sc, c), false);
        else wb.visual('concreteDark', Math.min(sc, c), y0 - 0.06, a0, Math.max(sc, c), y0 + 0.06, a1, false);
      }
    }
  }
  // ---- End walls (blank panels, small stairwell windows)
  for (const end of [a0, a1]) {
    const ce = end === a0 ? a0 + t / 2 : a1 - t / 2;
    for (let f = 0; f < o.floors; f++) {
      const y0 = f * fh;
      const openings: Opening[] = [];
      const mid = (c0 + c1) / 2;
      openings.push({ from: mid - 0.5, to: mid + 0.5, bottom: y0 + 1.0, top: y0 + 2.0, kind: 'hole' });
      const rot = alongX ? (end === a0 ? -Math.PI / 2 : Math.PI / 2) : end === a0 ? Math.PI : 0;
      wall(ctx, { axis: alongX ? 'z' : 'x', a0: c0, a1: c1, c: ce, y0, y1: y0 + fh, t, outMat: o.mat, openings, collide: false, frames: false });
      // small interior plane behind
      const off = (end === a0 ? -1 : 1) * (t / 2);
      const m = new THREE.Matrix4().compose(
        alongX ? new THREE.Vector3(ce + off, y0 + 1.5, mid) : new THREE.Vector3(mid, y0 + 1.5, ce + off),
        new THREE.Quaternion().setFromAxisAngle(_up, rot),
        new THREE.Vector3(0.7, 0.67, 0.5),
      );
      ctx.inst.add('winRoom', m, new THREE.Color(0.4, 0.4, 0.4));
    }
  }
  // ---- Archway interior (tunnel lining)
  if (arch) {
    const lining = 'concreteDark';
    if (alongX) {
      wb.visual(lining, arch.from, 0, c0, arch.from + 0.05, archTop, c1);
      wb.visual(lining, arch.to - 0.05, 0, c0, arch.to, archTop, c1);
      wb.visual(lining, arch.from, archTop - 0.05, c0, arch.to, archTop, c1);
    } else {
      wb.visual(lining, c0, 0, arch.from, c1, archTop, arch.from + 0.05);
      wb.visual(lining, c0, 0, arch.to - 0.05, c1, archTop, arch.to);
      wb.visual(lining, c0, archTop - 0.05, arch.from, c1, archTop, arch.to);
    }
  }
  // ---- Plinth
  const pc0 = c0 - 0.06, pc1 = c1 + 0.06;
  const plinth = (A0: number, A1: number) => {
    if (alongX) wb.visual('concreteDark', A0, 0, pc0, A1, 0.6, pc1);
    else wb.visual('concreteDark', pc0, 0, A0, pc1, 0.6, A1);
  };
  if (arch) {
    plinth(a0 - 0.06, arch.from);
    plinth(arch.to, a1 + 0.06);
  } else plinth(a0 - 0.06, a1 + 0.06);

  // ---- Roof
  const rx0 = alongX ? a0 : c0, rx1 = alongX ? a1 : c1, rz0 = alongX ? c0 : a0, rz1 = alongX ? c1 : a1;
  wb.visual('floorConcrete', rx0, H - 0.2, rz0, rx1, H, rz1);
  const p = 0.25;
  wb.visual(o.mat, rx0, H, rz0, rx1, H + 0.7, rz0 + p);
  wb.visual(o.mat, rx0, H, rz1 - p, rx1, H + 0.7, rz1);
  wb.visual(o.mat, rx0, H, rz0, rx0 + p, H + 0.7, rz1);
  wb.visual(o.mat, rx1 - p, H, rz0, rx1, H + 0.7, rz1);
  wb.visual('darkMetal', rx0 - 0.05, H + 0.7, rz0 - 0.05, rx1 + 0.05, H + 0.78, rz1 + 0.05, false);
  // machine rooms & vents
  const rooms = Math.max(1, Math.floor((a1 - a0) / 25));
  for (let i = 0; i < rooms; i++) {
    const ac = a0 + ((i + 0.5) * (a1 - a0)) / rooms;
    const cc = (c0 + c1) / 2;
    if (alongX) wb.visual(o.mat, ac - 2, H, cc - 2, ac + 2, H + 2.6, cc + 2);
    else wb.visual(o.mat, cc - 2, H, ac - 2, cc + 2, H + 2.6, ac + 2);
    // antennas
    const ax = alongX ? ac + 3 : cc + 1, az = alongX ? cc + 1 : ac + 3;
    wb.visual('rail', ax - 0.03, H, az - 0.03, ax + 0.03, H + 4, az + 0.03, false);
    wb.visual('rail', ax - 0.8, H + 3.4, az - 0.02, ax + 0.8, H + 3.44, az + 0.02, false);
    wb.visual('rail', ax - 0.6, H + 3.0, az - 0.02, ax + 0.6, H + 3.04, az + 0.02, false);
  }
  for (let i = 0; i < n; i += 3) {
    const ac = a0 + margin + winSpacing * (i + 0.5);
    const cc = (c0 + c1) / 2 + (ctx.rng.next() - 0.5) * 3;
    if (alongX) wb.visual('concreteDark', ac - 0.4, H, cc - 0.4, ac + 0.4, H + 1.0, cc + 0.4, false);
    else wb.visual('concreteDark', cc - 0.4, H, ac - 0.4, cc + 0.4, H + 1.0, ac + 0.4, false);
  }

  // ---- Entrances on one long side (podyezd): door recess + canopy
  if (o.entrancesSide) {
    const side = o.entrancesSide;
    const c = side < 0 ? c0 : c1;
    const count = Math.max(1, Math.floor((a1 - a0) / 22));
    for (let i = 0; i < count; i++) {
      const ac = a0 + ((i + 0.5) * (a1 - a0)) / count;
      if (arch && ac > arch.from - 3 && ac < arch.to + 3) continue;
      const out = c + side * 0.02, can = c + side * 1.6;
      const lo = Math.min(out, can), hi = Math.max(out, can);
      if (alongX) {
        wb.visual('darkMetal', ac - 0.75, 0, Math.min(c, out), ac + 0.75, 2.2, Math.max(c, out) + 0.02);
        wb.visual('concrete', ac - 1.5, 2.6, lo, ac + 1.5, 2.8, hi);
        wb.solid('concrete', ac - 1.4, 0, lo, ac + 1.4, 0.3, hi);
      } else {
        wb.visual('darkMetal', Math.min(c, out), 0, ac - 0.75, Math.max(c, out) + 0.02, 2.2, ac + 0.75);
        wb.visual('concrete', lo, 2.6, ac - 1.5, hi, 2.8, ac + 1.5);
        wb.solid('concrete', lo, 0, ac - 1.4, hi, 0.3, ac + 1.4);
      }
    }
  }
}

/** Non-enterable facade window (instanced) centred at x,y,z facing rotY. Opening must be 1.4 x 1.5 m. */
export function facadeWindow(ctx: Ctx, x: number, y: number, z: number, rotY: number) {
  registerWindowUnits(ctx.inst);
  windowUnit(ctx, x, y, z, rotY);
}
export const FACADE_WIN = { w: WIN_W, h: WIN_H };
