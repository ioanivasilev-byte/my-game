import * as THREE from 'three';
import { lie } from './Terrain';
import type { CollisionWorld } from './CollisionWorld';
import { Kit, type P2, type P3 } from './VehicleKit';

/**
 * Road vehicles. Cars are built from curved panels over a few body styles that all fit the same
 * 4.3 × 1.7 × 1.45 m envelope, so cover and collision do not depend on the style.
 */
export type CarStyle = 'sedan' | 'hatch' | 'wagon' | 'offroad';

interface Body {
  /** Rear and front ends. */
  xr: number;
  xf: number;
  /** Greenhouse: windscreen foot / head, rear window head / foot. */
  a0: number;
  a1: number;
  c1: number;
  c0: number;
  roof: number;
  /** Shoulder height at the nose, along the doors and at the tail. */
  nose: number;
  belt: number;
  tail: number;
  sill: number;
  /** Pillars between the side windows, as fractions of the glasshouse. */
  posts: number[];
  wheel: number;
  round: boolean;
}
const BODIES: Record<CarStyle, Body> = {
  sedan: { xr: -2.08, xf: 2.08, a0: 0.86, a1: 0.2, c1: -0.82, c0: -1.3, roof: 1.4, nose: 0.74, belt: 0.87, tail: 0.85, sill: 0.27, posts: [0.5], wheel: 0.31, round: false },
  hatch: { xr: -1.86, xf: 1.98, a0: 1.0, a1: 0.32, c1: -1.32, c0: -1.76, roof: 1.42, nose: 0.7, belt: 0.88, tail: 0.88, sill: 0.25, posts: [0.44], wheel: 0.3, round: true },
  wagon: { xr: -2.1, xf: 2.06, a0: 0.86, a1: 0.2, c1: -1.78, c0: -2.0, roof: 1.42, nose: 0.74, belt: 0.87, tail: 0.87, sill: 0.27, posts: [0.38, 0.71], wheel: 0.31, round: false },
  offroad: { xr: -1.86, xf: 1.86, a0: 0.72, a1: 0.3, c1: -1.5, c0: -1.74, roof: 1.46, nose: 0.86, belt: 0.95, tail: 0.95, sill: 0.36, posts: [0.5], wheel: 0.35, round: false },
};

const W2 = 0.83; // half width
const WB = 1.27; // axles at ±WB
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sm = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function carKit(style: CarStyle, color: number, burned: boolean, rusty: boolean) {
  const b = BODIES[style];
  const K = new Kit({ burned, dirt: [0.75, rusty ? 0.75 : 0.45] });
  const wy = b.wheel, arch = b.wheel + 0.065;
  const rust = (c: number) => (!rusty ? undefined : (x: number, y: number, z: number) => {
    // rust eats the sills, wheel arches and panel edges first
    const d = Math.min(Math.abs(Math.hypot(x - WB, y - wy) - arch), Math.abs(Math.hypot(x + WB, y - wy) - arch), Math.abs(y - b.sill));
    return d < 0.06 + 0.05 * Math.sin(x * 9 + z * 5) ? 0x5c3520 : c;
  });
  const col = rust(color);
  const shoulder = (x: number) => (x > b.a0 ? lerp(b.belt, b.nose, sm((x - b.a0) / (b.xf - b.a0)) * 0.85 + 0.15 * ((x - b.a0) / (b.xf - b.a0))) : x < b.c0 ? lerp(b.belt, b.tail, (b.c0 - x) / Math.max(0.01, b.c0 - b.xr)) : b.belt);
  const plan = (x: number) => {
    const t = Math.max(0, (Math.abs(x - (b.xf + b.xr) / 2) - 1.15) / 0.95);
    return W2 * (1 - (b.round ? 0.17 : 0.11) * t * t);
  };
  const side = (x: number, y: number) => {
    // tucked in at the sill, fullest at the wheel-arch height, a crease, then leaning in to the shoulder
    const t = (y - b.sill) / (b.belt - b.sill);
    const flare = Math.max(0, 1 - Math.abs(Math.min(Math.hypot(x - WB, y - wy), Math.hypot(x + WB, y - wy)) - arch) / 0.07) * 0.022;
    return plan(x) * (1 - 0.05 * (1 - Math.min(1, t * 2.6)) ** 2 - 0.045 * Math.max(0, t - 0.45) ** 1.3 * 2) + (t > 0.62 ? -0.008 : 0) + flare;
  };
  // ---- flanks: columns bunched at the wheel arches so the openings are round
  const xs: number[] = [];
  const A = 7;
  const span = (x0: number, x1: number, n: number) => { for (let i = 0; i < n; i++) xs.push(lerp(x0, x1, i / n)); };
  const hole = (c: number) => { for (let i = 0; i < A; i++) xs.push(c - Math.cos((i / A) * Math.PI) * arch); };
  span(b.xr, -WB - arch, 2);
  hole(-WB);
  span(-WB + arch, WB - arch, 6);
  hole(WB);
  span(WB + arch, b.xf, 3);
  xs.push(b.xf);
  const bottom = (x: number) => {
    const d = Math.min(Math.abs(x - WB), Math.abs(x + WB));
    return d < arch ? Math.max(b.sill, wy + Math.sqrt(arch * arch - d * d)) : b.sill;
  };
  const N = xs.length - 1;
  K.grid('paint', color, xs.map((_, i) => i / N), [0, 0.12, 0.4, 0.6, 0.64, 1], (u, v) => {
    const x = xs[Math.round(u * N)], y = lerp(bottom(x), shoulder(x), v);
    return [x, y, side(x, y)];
  }, { mirror: true, tint: col });
  // wheel housings
  for (const c of [WB, -WB])
    K.grid('matte', 0x0c0c0c, 8, [0, 0.5, 1], (u, v) => {
      const a = u * Math.PI, k = v > 0.9 ? 0 : 1, x = c + Math.cos(a) * arch * k, y = wy + Math.sin(a) * arch * k;
      return [x, y, v === 0 ? side(x, y) - 0.004 : 0.42];
    }, { mirror: true });
  // ---- bonnet, boot, nose and tail panels, all bowed across the car
  const bowF = b.round ? 0.13 : 0.06, bowR = b.round ? 0.08 : 0.04;
  const across = [-1, -0.8, -0.45, 0, 0.45, 0.8, 1];
  const Z = across.map((_, i) => i / 6);
  const top = (x0: number, x1: number, bow: number, n: number, crown: number, tint?: typeof col) =>
    K.grid('paint', color, n, Z, (u, v) => {
      const s = across[Math.round(v * 6)], x = lerp(x0, x1, u), y = shoulder(x);
      // a raised centre section with soft edges
      const k = 1 - s * s;
      return [x + bow * k * u, y + crown * k + (Math.abs(s) < 0.6 ? 0.012 * Math.sin(Math.PI * Math.min(1, u * 1.2)) : 0), -s * side(x, y)];
    }, { tint: tint ?? col, flip: x1 < x0 });
  if (!burned) top(b.a0 - 0.06, b.xf, bowF, 6, 0.045);
  else {
    // the bonnet is gone: a scorched engine under the bulkhead
    K.box('matte', 0x222222, 0.7, 0.34, 0.5, 1.42, 0.58, 0, 0.03);
    K.box('metal', 0x555555, 0.3, 0.2, 0.36, 1.3, 0.8, 0.06, 0.03);
    K.cyl('metal', 0x444444, 'y', 0.14, 0.1, 1.55, 0.8, -0.08, 12);
    K.box('metal', 0x333333, 0.05, 0.4, 1.1, b.xf - 0.16, 0.55, 0);
  }
  if (b.c0 - b.xr > 0.3) top(b.c0 + 0.05, b.xr, -bowR, 4, 0.03);
  const face = (x: number, bow: number, y0: number, y1: number, front: boolean, dx = 0) =>
    K.grid('paint', color, Z, 3, (u, v) => {
      const s = across[Math.round(u * 6)], y = lerp(y0, y1, v), k = 1 - s * s;
      return [x + bow * k + (front ? 1 : -1) * dx * Math.sin(v * Math.PI), y + (v === 1 ? 0.045 * k * (front ? 1 : 0.7) : 0), (front ? -s : s) * side(x, y)];
    }, { tint: col });
  face(b.xf, bowF, b.sill + 0.02, b.nose, true, 0.02);
  face(b.xr, -bowR, b.sill + 0.02, b.tail, false, 0.02);
  // underside
  K.box('matte', 0x101010, b.xf - b.xr - 0.1, 0.02, W2 * 1.7, (b.xf + b.xr) / 2, b.sill + 0.03, 0);
  // ---- glasshouse
  const zb = (x: number) => side(x, shoulder(x)) - 0.025;
  const lean = 0.155;
  const roofY = b.roof - 0.045;
  const wall = (u: number, v: number, inset: number): P3 => {
    const x0 = lerp(b.a0, b.c0, u), x1 = lerp(b.a1, b.c1, u), x = lerp(x0, x1, v);
    const y0 = shoulder(x0) - 0.01;
    return [x, lerp(y0, roofY, v), lerp(zb(x0), W2 - lean - 0.01, v) + 0.022 * Math.sin(v * Math.PI) - inset];
  };
  const cuts = [0, 0.055, ...b.posts.flatMap((p) => [p - 0.022, p + 0.022]), b.posts.length > 1 ? 0.95 : 0.9, 1];
  const isGlass = (i: number) => i % 2 === 1;
  const rows = [0, 0.07, 0.88, 1];
  K.grid('paint', color, cuts, rows, (u, v) => wall(u, v, 0), { mirror: true, flip: true, tint: col, skip: (i, j) => isGlass(i) && j === 1 });
  for (let i = 1; i < cuts.length - 1; i += 2) {
    const [u0, u1] = [cuts[i], cuts[i + 1]];
    K.grid('glass', 0x26343a, 2, 2, (u, v) => wall(lerp(u0, u1, u), lerp(0.07, 0.88, v), 0.014), { mirror: true, flip: true });
    // rubber seal round the pane, with a depth step
    for (const [a, c, v0, v1] of [[u0, u1, 0.07, 0.1], [u0, u1, 0.85, 0.88], [u0, u0 + 0.014, 0.07, 0.88], [u1 - 0.014, u1, 0.07, 0.88]] as const)
      K.grid('matte', 0x0e0e0e, 1, 2, (u, v) => wall(lerp(a, c, u), lerp(v0, v1, v), 0.006), { mirror: true, flip: true });
  }
  // windscreen and rear window
  const screen = (x0: number, x1: number, bow: number, front: boolean) => {
    const f = (s: number, v: number, inset: number): P3 => {
      const x = lerp(x0, x1, v), k = 1 - s * s, y0 = shoulder(x0) + 0.02 * k;
      return [x + (bow * k * (1 - v * 0.6)) - inset * (front ? 1 : -1), lerp(y0, roofY + 0.045 * k, v) - inset * 0.5, (front ? -s : s) * lerp(zb(x0), W2 - lean - 0.01, v)];
    };
    K.grid('paint', color, [0, 0.06, 0.2, 0.35, 0.5, 0.65, 0.8, 0.94, 1], [0, 0.07, 0.92, 1], (u, v) => f(u * 2 - 1, v, 0), { tint: col, skip: (i, j) => i > 0 && i < 7 && j === 1 });
    K.grid('glass', 0x26343a, 6, 2, (u, v) => f((lerp(0.06, 0.94, u) * 2 - 1), lerp(0.07, 0.92, v), 0.012));
    for (const [a, c, v0, v1] of [[0.06, 0.94, 0.07, 0.11], [0.06, 0.94, 0.88, 0.92], [0.06, 0.085, 0.07, 0.92], [0.915, 0.94, 0.07, 0.92]] as const)
      K.grid('matte', 0x0d0d0d, 4, 1, (u, v) => f(lerp(a, c, u) * 2 - 1, lerp(v0, v1, v), 0.005));
    if (front && !burned)
      for (const s of [0.55, -0.15]) {
        const p = f(s, 0.05, -0.03), q = f(s - 0.45, 0.32, -0.02);
        K.rod('matte', 0x111111, p, q, 0.007, 4);
      }
  };
  screen(b.a0, b.a1, 0.07, true);
  screen(b.c0, b.c1, -0.04, false);
  // roof with a crown and drip rails
  K.grid('paint', color, 4, Z, (u, v) => {
    const s = across[Math.round(v * 6)], k = 1 - s * s, x = lerp(b.c1, b.a1, u);
    return [x + 0.028 * k * u - 0.016 * k * (1 - u), roofY + 0.045 * k + 0.012 * Math.sin(u * Math.PI) * k, -s * (W2 - lean - 0.01)];
  }, { tint: col });
  for (const s of [1, -1]) K.rod('matte', 0x151515, [b.c1, roofY + 0.004, s * (W2 - lean)], [b.a1, roofY + 0.004, s * (W2 - lean)], 0.011, 5);
  // ---- cabin: tub, seats, dashboard and wheel, seen through the glass
  const inner = W2 - 0.12;
  for (const s of [1, -1]) K.grid('matte', 0x26241f, 1, 1, (u, v) => [lerp(b.c0, b.a0, u), lerp(0.4, b.belt, v), s * inner], { flip: s > 0 });
  K.bar('matte', 0x171614, b.c0, 0.42, -inner, b.a0, 0.46, inner);
  K.bar('matte', 0x1c1b19, b.a0 - 0.3, 0.6, -inner, b.a0, b.belt - 0.03, inner, 0.04);
  const seat = burned ? 0x201c18 : 0x4a453c;
  for (const z of [0.37, -0.37]) {
    K.box('matte', seat, 0.5, 0.16, 0.5, 0.02, 0.58, z, 0.05);
    K.box('matte', seat, 0.13, 0.56, 0.48, -0.28, 0.86, z, 0.05, 0, 0, 0.22);
    K.box('matte', seat, 0.08, 0.16, 0.26, -0.38, 1.2, z, 0.03, 0, 0, 0.18);
  }
  K.box('matte', seat, 0.48, 0.16, 1.25, -0.88, 0.58, 0, 0.05);
  K.box('matte', seat, 0.14, 0.5, 1.25, -1.14, 0.84, 0, 0.05, 0, 0, 0.28);
  {
    const g = new THREE.TorusGeometry(0.17, 0.014, 5, 16);
    g.rotateY(Math.PI / 2);
    g.rotateZ(0.42);
    g.translate(0.42, 0.92, 0.37);
    K.add('matte', 0x0f0f0f, g);
  }
  // ---- bumpers wrapped round the corners
  const chrome = b.round ? 0x2a2b2c : 0xa9acae;
  const bump = (x: number, bow: number, front: boolean) => {
    const pts: P2[] = [], k = front ? 1 : -1;
    for (const d of [0.42, 0.2, 0.05]) pts.push([x - k * d, k * plan(x - k * d) * 0.985]);
    for (const s of [0.85, 0.45, 0, -0.45, -0.85]) pts.push([x + bow * (1 - s * s) + k * 0.02, k * s * plan(x)]);
    for (const d of [0.05, 0.2, 0.42]) pts.push([x - k * d, -k * plan(x - k * d) * 0.985]);
    K.sweep(b.round ? 'matte' : 'metal', chrome, pts, [[0, 0.33], [0.06, 0.34], [0.085, 0.38], [0.085, 0.46], [0.06, 0.5], [0, 0.51]].map(([o, y]): P2 => [o, y + (b.sill - 0.27)]));
    K.sweep('matte', 0x121212, pts, [[0.086, 0.4], [0.1, 0.405], [0.1, 0.435], [0.086, 0.44]].map(([o, y]): P2 => [o, y + (b.sill - 0.27)]));
  };
  bump(b.xf, bowF, true);
  bump(b.xr, -bowR, false);
  // ---- lights, grille and plates
  const ny = b.nose - 0.1, xg = b.xf + bowF;
  const off = (s: number, bow: number) => bow * (1 - s * s);
  K.box('matte', 0x0b0b0b, 0.03, 0.15, 0.84, xg - 0.005, ny, 0, 0.01);
  for (let i = 0; i < 5; i++) K.box(b.round ? 'matte' : 'metal', b.round ? 0x1c1c1c : 0x9a9da0, 0.02, 0.009, 0.82, xg + 0.014, ny - 0.056 + i * 0.028, 0);
  K.cyl('metal', 0xb8babc, 'x', 0.035, 0.02, xg + 0.02, ny, 0, 12);
  for (const s of [1, -1]) {
    const x = b.xf + off(0.72, bowF);
    if (style === 'offroad' || (style === 'sedan' && color % 2 === 0)) {
      K.cyl('metal', 0xaaaeb0, 'x', 0.105, 0.05, x + 0.005, ny, s * 0.58, 18);
      K.sphere('lamp', 0xdfe3e2, 0.092, x + 0.026, ny, s * 0.58, [0.3, 1, 1], 14);
    } else {
      K.box('metal', 0x9a9da0, 0.05, 0.17, 0.3, x + 0.004, ny, s * 0.58, 0.015, 0, -s * 0.16);
      K.box('lamp', 0xdfe3e2, 0.05, 0.145, 0.275, x + 0.012, ny, s * 0.58, 0.02, 0, -s * 0.16);
      for (const dz of [-0.07, 0.07]) K.cyl('metal', 0x7d8184, 'x', 0.05, 0.01, x + 0.034, ny, s * (0.58 + dz), 12);
    }
    K.box('lamp', 0xc8640f, 0.09, 0.1, 0.07, b.xf - 0.03, ny, s * (plan(b.xf) - 0.035), 0.015);
    // tail lamps: red, amber and reversing sections
    const xt = b.xr - off(0.75, bowR), ty = b.tail - 0.14;
    K.box('lamp', 0x8c0f0b, 0.05, 0.13, 0.17, xt - 0.004, ty, s * 0.67, 0.012);
    K.box('lamp', 0xb8600e, 0.05, 0.13, 0.07, xt - 0.004, ty, s * 0.545, 0.012);
    K.box('lamp', 0xc4c4be, 0.05, 0.13, 0.055, xt - 0.008, ty, s * 0.48, 0.012);
  }
  for (const [x, y] of [[xg + 0.115, 0.42], [b.xr - bowR - 0.03, b.tail - 0.24]] as const) {
    K.box('matte', 0xc9c9c0, 0.012, 0.11, 0.5, x + (x > 0 ? 0.012 : -0.004), y + (b.sill - 0.27) * (x > 0 ? 1 : 0), 0);
    K.box('matte', 0x1d3f8a, 0.014, 0.1, 0.045, x + (x > 0 ? 0.012 : -0.004), y + (b.sill - 0.27) * (x > 0 ? 1 : 0), 0.225);
    for (let i = 0; i < 7; i++) if (i !== 2) K.box('matte', 0x171717, 0.015, 0.062, i % 3 === 1 ? 0.02 : 0.034, x + (x > 0 ? 0.012 : -0.004), y + (b.sill - 0.27) * (x > 0 ? 1 : 0), 0.16 - i * 0.055);
  }
  // ---- seams, handles, mirrors and side trim
  const doors = [lerp(b.a0, b.c0, 0.02), lerp(b.a0, b.c0, b.posts[0]), ...(style === 'offroad' ? [] : [lerp(b.a0, b.c0, b.posts.length > 1 ? b.posts[1] : 0.93)])];
  const strip = (x: number, y0: number, y1: number, w: number) => K.grid('matte', 0x0a0a0a, 1, 6, (u, v) => {
    const y = lerp(Math.max(y0, bottom(x) + 0.02), y1, v);
    return [x + (u - 0.5) * w, y, side(x, y) + 0.0025];
  }, { mirror: true });
  for (const x of doors) strip(x, b.sill + 0.06, b.belt - 0.005, 0.011);
  K.grid('matte', 0x0a0a0a, 6, 1, (u, v) => [lerp(doors[0], doors[doors.length - 1], u), b.sill + 0.06 + v * 0.01, side(0, b.sill + 0.06) + 0.003], { mirror: true, flip: true });
  // bonnet shut lines
  if (!burned) for (const s of [1, -1]) K.grid('matte', 0x0a0a0a, 6, 1, (u, v) => {
    const x = lerp(b.a0 - 0.02, b.xf, u), y = shoulder(x);
    return [x, y + 0.004 + 0.045 * 0.19, s * (side(x, y) * 0.9 + (v - 0.5) * 0.012)];
  }, { flip: s > 0 });
  // rubbing strip along the doors, standing 1 cm proud
  K.grid('matte', 0x141414, 8, [0, 0.3, 0.7, 1], (u, v) => {
    const x = lerp(-WB + arch + 0.05, WB - arch - 0.05, u), y = 0.52 + (b.sill - 0.27) + v * 0.05;
    return [x, y, side(x, y) + (v === 0 || v === 1 ? -0.004 : 0.012)];
  }, { mirror: true });
  for (const s of [1, -1]) {
    for (const x of doors.slice(1)) {
      const y = b.belt - 0.12, hx = x + 0.17;
      K.box(b.round ? 'matte' : 'metal', b.round ? 0x1a1a1a : 0xa0a3a6, 0.15, 0.024, 0.03, hx, y, s * (side(hx, y) + 0.018), 0.01);
    }
    const mx = b.a0 - 0.2, my = b.belt + 0.05, mz = zb(mx) + 0.1;
    K.box('matte', 0x141414, 0.07, 0.12, 0.17, mx, my + 0.03, s * mz, 0.03);
    K.box('metal', 0xc2c8cc, 0.008, 0.09, 0.14, mx - 0.037, my + 0.03, s * mz);
    K.rod('matte', 0x141414, [mx + 0.01, my - 0.03, s * (mz - 0.12)], [mx, my + 0.02, s * mz], 0.014, 5);
  }
  K.cyl('matte', 0x111111, 'z', 0.055, 0.008, b.xr + 0.42, b.belt - 0.14, -(side(b.xr + 0.42, b.belt - 0.14) + 0.002), 14);
  K.cyl('metal', 0x4a4440, 'x', 0.025, 0.24, b.xr - 0.02, b.sill + 0.02, -0.42, 10);
  if (!burned) K.rod('matte', 0x111111, [b.a1 + 0.02, roofY + 0.04, 0.3], [b.a1 - 0.35, roofY + 0.5, 0.3], 0.004, 4);
  if (style === 'offroad') {
    // spare wheel on the tailgate and a roof rack
    K.lathe('matte', 0x191919, 'x', [[-0.09, 0.18], [-0.09, 0.3], [-0.05, 0.33], [0.05, 0.33], [0.09, 0.3]], b.xr - 0.11, 0.78, 0.1, 20);
    K.cyl('metal', 0x6c6f72, 'x', 0.18, 0.06, b.xr - 0.17, 0.78, 0.1, 16);
    for (let i = 0; i < 6; i++) K.rod('metal', 0x2a2a2a, [lerp(b.c1 + 0.1, b.a1 - 0.1, i / 5), b.roof + 0.05, -0.6], [lerp(b.c1 + 0.1, b.a1 - 0.1, i / 5), b.roof + 0.05, 0.6], 0.01, 4);
    for (const s of [1, -1]) K.rod('metal', 0x2a2a2a, [b.c1 + 0.1, b.roof + 0.06, s * 0.6], [b.a1 - 0.1, b.roof + 0.06, s * 0.6], 0.014, 5);
  }
  // ---- wheels
  for (const x of [WB, -WB]) for (const s of [1, -1]) K.wheel(x, wy, s * (W2 - 0.12), b.wheel, 0.17, s, b.round ? 'car' : 'steel', b.round ? 0x8b8f92 : 0x74777a);
  return K;
}

export interface CarOpts {
  color?: number;
  burned?: boolean;
  rusty?: boolean;
  doorOpen?: boolean;
  /** Ground height (default 0). */
  y?: number;
  style?: CarStyle;
}

export function createCar(o: CarOpts = {}) {
  const group = new THREE.Group();
  carKit(o.style ?? 'sedan', o.color ?? 0x7a8a6a, !!o.burned, !!o.rusty).build(group);
  if (o.burned) {
    group.rotation.z = 0.03;
    // down on its bare rims
    group.position.y = -0.11;
  }
  const root = new THREE.Group();
  root.add(group);
  return root;
}
const STYLES: CarStyle[] = ['sedan', 'hatch', 'wagon', 'offroad', 'sedan', 'hatch'];
const COLORS = [0x8a2f25, 0x3c5a78, 0xb9b4a4, 0x4d6048, 0x6f7276, 0xa98a4a, 0x2b2f35, 0x7a8a6a];

/** A parked car that explosions (or enough gunfire) can set alight and blow up. */
export interface CarRecord {
  kind: 'car';
  object: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  rotY: number;
  style?: CarStyle;
  health: number;
  /** Seconds until it explodes once burning (<0 = not burning). */
  fuse: number;
  destroyed: boolean;
  lastAttacker: import('../core/types').Combatant | null;
  /** Vertex ranges of this car inside statically merged meshes. */
  pieces: { mesh: THREE.Mesh; start: number; count: number; saved?: Float32Array }[];
  wreck: THREE.Object3D | null;
  /** Seconds the wreck keeps burning. */
  burn: number;
}

/** Cars placed while building the current map (collected by the game into Breakables). */
export const placedCars: CarRecord[] = [];

/** Place a car with collision. rotY in radians. */
export function placeCar(parent: THREE.Object3D, col: CollisionWorld, x: number, z: number, rotY: number, o: CarOpts = {}) {
  // the spot decides the style and paint, so every machine builds the same street
  const pick = Math.abs(Math.round(x * 7 + z * 13 + rotY * 5));
  const style = o.style ?? STYLES[pick % STYLES.length];
  const car = createCar({ ...o, style, color: o.color ?? COLORS[(pick >> 1) % COLORS.length] });
  const T = col.terrain, on = T && Math.abs((o.y ?? 0) - T.h(x, z)) < 0.35 ? lie(T, x, z, WB, 0.7, rotY, 0.35) : null;
  // all four wheels on the ground
  const y = on ? on.y - Math.min(0.06, on.gap) : o.y ?? 0;
  car.position.set(x, y, z);
  if (on) car.quaternion.copy(on.q);
  else car.rotation.y = rotY;
  parent.add(car);
  const rec: CarRecord | undefined = o.burned ? undefined : { kind: 'car', object: car, x, y, z, rotY, style, health: 320, fuse: -1, destroyed: false, lastAttacker: null, pieces: [], wreck: null, burn: 0 };
  if (rec) {
    placedCars.push(rec);
    car.traverse((m) => (m.userData.car = rec));
  }
  // colliders: approximate with two boxes oriented to nearest axis
  const alongX = Math.abs(Math.cos(rotY)) > 0.7;
  const L = 4.3, W = 1.7;
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  // for diagonal cars use a slightly smaller square
  if (Math.abs(Math.cos(rotY)) > 0.92 || Math.abs(Math.sin(rotY)) > 0.92) {
    col.add(x - hx, y, z - hz, x + hx, y + 0.92, z + hz, 'metal', rec);
    const fx = Math.cos(rotY), fz = -Math.sin(rotY);
    const cx = x - fx * 0.15, cz = z - fz * 0.15;
    const chx = alongX ? 1.1 : 0.72, chz = alongX ? 0.72 : 1.1;
    col.add(cx - chx, y + 0.92, cz - chz, cx + chx, y + 1.42, cz + chz, 'metal', rec);
  } else {
    col.add(x - 1.6, y, z - 1.6, x + 1.6, y + 1.3, z + 1.6, 'metal', rec);
  }
  return car;
}

/** Burnt-out city bus: open window frames, rounded roof, seat frames and doors torn open. */
export function createBus(parent: THREE.Object3D, col: CollisionWorld, x: number, z: number, alongX: boolean, y = 0) {
  const group = new THREE.Group();
  const L = 11, W = 2.5, H = 3.0;
  const K = new Kit({ burned: true });
  const paint = 0xc8a040, w = W / 2, wr = 0.55, axles = [-3.3, 3.2];
  // lower flanks with round wheel arches, in panels
  const xs: number[] = [];
  let p = -L / 2;
  for (const a of axles) {
    for (let i = 0; i < 4; i++) xs.push(lerp(p, a - wr, i / 4));
    for (let i = 0; i <= 8; i++) xs.push(a - Math.cos((i / 8) * Math.PI) * wr);
    p = a + wr + 0.02;
  }
  for (let i = 0; i <= 4; i++) xs.push(lerp(p, L / 2, i / 4));
  const N = xs.length - 1;
  const low = (x: number) => Math.max(0.32, ...axles.map((a) => (Math.abs(x - a) < wr ? 0.42 + Math.sqrt(wr * wr - (x - a) ** 2) : 0)));
  const ends = (x: number) => w - 0.1 * Math.max(0, (Math.abs(x) - 5.1) / 0.4) ** 2;
  for (const inset of [0, 0.05])
    K.grid('paint', paint, xs.map((_, i) => i / N), [0, 0.3, 0.7, 1], (u, v) => {
      const x = xs[Math.round(u * N)];
      return [x, lerp(low(x), 1.4, v), ends(x) - inset - (v === 0 ? 0.03 : 0)];
    }, { mirror: true, flip: inset > 0 });
  for (const a of axles)
    K.grid('matte', 0x111111, 8, [0, 0.5, 1], (u, v) => {
      const t = u * Math.PI, k = v > 0.9 ? 0 : 1;
      return [a + Math.cos(t) * wr * k, 0.42 + Math.sin(t) * wr * k, v === 0 ? w - 0.02 : 0.75];
    }, { mirror: true });
  for (const a of axles) for (const s of [1, -1]) K.box('matte', 0x222222, wr * 2.1, 0.62, 0.5, a, 0.76, s * (w - 0.32), 0.05);
  // window posts, waist and cant rails
  for (const s of [1, -1]) {
    for (let i = 0; i <= 8; i++) K.box('paint', paint, i % 4 === 0 ? 0.2 : 0.09, 1.16, 0.07, -L / 2 + 0.1 + (i * (L - 0.2)) / 8, 1.96, s * (w - 0.05), 0.02);
    K.bar('matte', 0x111111, -L / 2 + 0.1, 1.38, s * w - 0.06, L / 2 - 0.1, 1.44, s * w + 0.02);
    K.bar('matte', 0x111111, -L / 2 + 0.1, 0.74, s * w - 0.02, L / 2 - 0.1, 0.8, s * w + 0.025);
  }
  // roof: a rounded skin with ribs and hatches
  const arc = (v: number, r: number): P2 => {
    const a = v * Math.PI;
    return [Math.cos(a) ** 3 * 0.18 * r + Math.cos(a) * (w - 0.18) * r, 2.5 + Math.sin(a) ** 0.55 * (H - 2.5)];
  };
  for (const inner of [false, true])
    K.grid('paint', paint, 10, 12, (u, v) => {
      const [zz, yy] = arc(v, inner ? 0.97 : 1);
      return [lerp(-L / 2 + 0.05, L / 2 - 0.05, u), yy - (inner ? 0.05 : 0), zz];
    }, { flip: inner });
  for (const hx of [-2.6, 2.4]) K.box('paint', paint, 0.9, 0.08, 0.8, hx, H + 0.01, 0, 0.03, 0.06);
  for (let i = 1; i < 10; i++) K.box('metal', 0x555555, 0.04, 0.05, W - 0.9, -L / 2 + i * 1.1, H - 0.1, 0);
  // front: panel, split windscreen frame, destination box, lamps; back: engine lid
  for (const e of [1, -1]) {
    const X = (e * L) / 2;
    K.box('paint', paint, 0.12, 0.95, W - 0.2, X - e * 0.02, 0.9, 0, 0.05);
    K.box('paint', paint, 0.14, 0.42, W - 0.2, X - e * 0.05, 2.72, 0, 0.05);
    K.box('paint', paint, 0.08, 1.2, 0.08, X - e * 0.03, 1.95, 0, 0.02);
    K.box('matte', 0x111111, 0.16, 0.16, W, X + e * 0.05, 0.46, 0, 0.05);
    for (const s of [1, -1]) {
      K.box('paint', paint, 0.1, 1.2, 0.16, X - e * 0.05, 1.95, s * (w - 0.12), 0.03);
      K.cyl('metal', 0x777777, 'x', 0.12, 0.05, X + e * 0.05, 0.82, s * 0.95, 14);
      K.cyl('metal', 0x555555, 'x', 0.08, 0.05, X + e * 0.05, 0.82, s * 0.68, 12);
    }
  }
  for (let i = 0; i < 7; i++) K.box('matte', 0x111111, 0.02, 0.03, 1.4, -L / 2 - 0.085, 0.72 + i * 0.07, 0);
  // folding doors, one hanging
  for (const [dx, a] of [[4.2, 0.9], [0.1, 0.35]] as const) for (const k of [-1, 1]) {
    K.box('paint', paint, 0.55, 2.0, 0.04, dx + k * 0.42, 1.5, w + 0.1, 0.01, 0, k * a);
  }
  // floor, seat frames, poles
  K.bar('matte', 0x222222, -L / 2 + 0.1, 0.42, -w + 0.06, L / 2 - 0.1, 0.5, w - 0.06);
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) {
    const sx = -4.7 + i * 0.95;
    if (s > 0 && (i === 5 || i === 8)) continue;
    K.rod('metal', 0x666666, [sx, 0.5, s * 0.55], [sx, 1.35, s * 0.55], 0.016, 5);
    K.rod('metal', 0x666666, [sx, 0.5, s * 1.1], [sx, 1.35, s * 1.1], 0.016, 5);
    K.pipe('metal', 0x666666, [[sx, 1.3, s * 0.55], [sx, 1.42, s * 0.82], [sx, 1.3, s * 1.1]], 0.016, 5, 6);
    K.box('matte', 0x222222, 0.42, 0.04, 0.56, sx + 0.22, 0.92, s * 0.83, 0, 0, 0, i % 3 === 0 ? 0.2 : 0);
  }
  for (const px of [-3, 0.9, 3.3]) K.rod('metal', 0x888888, [px, 0.5, 0.32], [px, H - 0.1, 0.32], 0.02, 6);
  for (const s of [1, -1]) K.rod('metal', 0x888888, [-L / 2 + 0.3, 2.42, s * 0.5], [L / 2 - 0.5, 2.42, s * 0.5], 0.018, 6);
  {
    const g = new THREE.TorusGeometry(0.25, 0.018, 6, 18);
    g.rotateX(Math.PI / 2 - 0.3);
    g.translate(L / 2 - 0.75, 1.32, -0.7);
    K.add('matte', 0x111111, g);
    K.box('matte', 0x222222, 0.4, 0.5, 1.2, L / 2 - 0.35, 1.0, -0.6, 0.04);
  }
  for (const a of axles) for (const s of [1, -1]) K.wheel(a, 0.34, s * (w - 0.2), 0.48, 0.28, s, 'truck', 0x6a6a6a);
  K.build(group);
  group.position.set(x, y, z);
  group.rotation.y = alongX ? 0 : Math.PI / 2;
  group.rotation.z = 0.02;
  parent.add(group);
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  // walls of bus as colliders: lower body solid, roof
  if (alongX) {
    col.add(x - hx, y + 0, z + W / 2 - 0.1, x + hx, y + 1.4, z + W / 2 + 0.05, 'metal');
    col.add(x - hx, y + 0, z - W / 2 - 0.05, x + hx, y + 1.4, z - W / 2 + 0.1, 'metal');
    col.add(x - hx - 0.05, y + 0, z - hz, x - hx + 0.1, y + H, z + hz, 'metal');
    col.add(x - hx, y + H - 0.1, z - hz, x + hx, y + H + 0.05, z + hz, 'metal');
    col.add(x - hx, y + 0, z - hz, x + hx, y + 0.5, z + hz, 'metal');
  } else {
    col.add(x - hx, y + 0, z - hz, x + hx, y + 1.4, z + hz, 'metal');
    col.add(x - hx, y + H - 0.1, z - hz, x + hx, y + H + 0.05, z + hz, 'metal');
  }
  return group;
}
