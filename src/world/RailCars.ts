import type * as THREE from 'three';
import { Kit, type P2, type P3 } from './VehicleKit';
import { Rng } from '../core/math';

/** Railway stock: freight wagons, a shunting locomotive and the metro train. Visuals only; the maps own the collision. */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const GAUGE = 0.74;

/** Wheelset with flanges on an axle across the track. */
function wheelset(K: Kit, x: number, y: number, r: number) {
  K.cyl('metal', 0x3a3431, 'z', 0.075, GAUGE * 2, x, y, 0, 8);
  for (const s of [1, -1]) {
    const f = s * GAUGE;
    const p: P2[] = [[f - s * 0.07, r * 0.55], [f - s * 0.07, r + 0.03], [f - s * 0.035, r + 0.025], [f - s * 0.03, r], [f + s * 0.06, r - 0.005], [f + s * 0.06, r * 0.8], [f + s * 0.025, r * 0.72], [f + s * 0.03, r * 0.35], [f + s * 0.08, 0.001]];
    K.lathe('metal', 0x5c5048, 'z', s > 0 ? p : [...p].reverse(), x, y, 0, 20, true);
    K.lathe('metal', 0x3a3330, 'z', s > 0 ? [[f - 0.06, 0.05], [f - 0.06, r * 0.98]] : [[f + 0.06, r * 0.98], [f + 0.06, 0.05]], x, y, 0, 16, true);
  }
}

/** Two-axle freight bogie: cast side frames, spring nests, axle boxes, brake rigging. */
function bogie(K: Kit, x: number, r: number, hz: number, base = 0.9, color = 0x35302c) {
  for (const s of [1, -1]) {
    const z = s * hz;
    K.plate('matte', color, [[-base - 0.32, r - 0.08], [-base - 0.32, r + 0.16], [-base * 0.5, r + 0.34], [base * 0.5, r + 0.34], [base + 0.32, r + 0.16], [base + 0.32, r - 0.08], [base * 0.62, r - 0.06], [base * 0.42, r - 0.2], [-base * 0.42, r - 0.2], [-base * 0.62, r - 0.06]].map(([a, b]): P2 => [x + a, b]), z - 0.05, z + 0.05, 0.015, [[[-base * 0.36, r - 0.06], [-base * 0.36, r + 0.16], [base * 0.36, r + 0.16], [base * 0.36, r - 0.06]].map(([a, b]): P2 => [x + a, b])]);
    for (const dx of [-0.2, 0, 0.2]) for (let i = 0; i < 4; i++) K.cyl('metal', 0x5a4a40, 'y', 0.075, 0.03, x + dx, r - 0.03 + i * 0.055, z, 8);
    for (const e of [1, -1]) {
      K.box('matte', color, 0.3, 0.26, 0.16, x + e * base, r + 0.01, z + s * 0.06, 0.03);
      K.cyl('metal', 0x6a6058, 'z', 0.09, 0.05, x + e * base, r, z + s * 0.16, 12);
      K.box('matte', 0x2a2522, 0.08, 0.3, 0.1, x + e * (base - r - 0.04), r, s * GAUGE, 0.02);
    }
  }
  K.box('matte', color, 0.36, 0.2, hz * 2, x, r + 0.24, 0, 0.03);
  for (const e of [1, -1]) wheelset(K, x + e * base, r, r);
}

/** Buffers, hook coupling and hoses at one end. `d` is the way out. */
function couplings(K: Kit, x: number, y: number, d: number) {
  for (const s of [1, -1]) {
    K.lathe('metal', 0x4a4039, 'x', d > 0 ? [[0, 0.13], [0.14, 0.11], [0.16, 0.08], [0.36, 0.08], [0.37, 0.2], [0.41, 0.19], [0.43, 0.001]] : [[-0.43, 0.001], [-0.41, 0.19], [-0.37, 0.2], [-0.36, 0.08], [-0.16, 0.08], [-0.14, 0.11], [0, 0.13]], x, y, s * 0.88, 16, true);
    K.pipe('matte', 0x121212, [[x, y - 0.1, s * 0.3], [x + d * 0.22, y - 0.2, s * 0.32], [x + d * 0.26, y - 0.42, s * 0.3], [x + d * 0.12, y - 0.5, s * 0.28]], 0.022, 5);
  }
  K.box('metal', 0x4a4039, 0.3, 0.1, 0.07, x + d * 0.14, y, 0, 0.02);
  K.pipe('metal', 0x4a4039, [[x + d * 0.28, y + 0.04, 0], [x + d * 0.34, y - 0.1, 0.05], [x + d * 0.26, y - 0.34, 0.04], [x + d * 0.2, y - 0.36, -0.03], [x + d * 0.24, y - 0.1, -0.04]], 0.024, 5);
}

/** Paint that rusts from the seams and lower edges. */
const rusty = (base: number, seed: number) => (x: number, y: number, z: number) => {
  const n = Math.sin(x * 3.1 + seed) * Math.sin(y * 4.3 + z * 1.7 + seed * 2) + 0.5 * Math.sin(x * 9.7 + y * 7.1 + seed);
  return n > 0.75 ? 0x5f3a24 : n > 0.45 ? 0x74503a : base;
};

/** White stencilled data block, as on every freight wagon. */
function stencil(K: Kit, x: number, y: number, z: number, s: number, seed: number) {
  const r = new Rng(seed);
  for (let l = 0; l < 4; l++) {
    let u = 0;
    const h = l === 0 ? 0.13 : 0.06;
    for (let i = 0; i < (l === 0 ? 11 : 9 + l); i++) {
      const w = h * r.range(0.4, 0.75);
      if (r.next() > 0.16) K.box('matte', 0xcfccc0, w, h, 0.006, x + s * (u + w / 2), y - l * 0.14, z, 0);
      u += w + h * 0.28;
    }
  }
}

export type WagonLook = 'box' | 'tank' | 'flat' | 'hopper';
const PAINT: Record<string, number> = { corrugatedRed: 0x6e2f22, corrugated: 0x5f6a70, rust: 0x6b4a34, paintedMetal: 0x39473c };

/** Freight wagon along x from x0 to x1. Body envelope: half width 1.45, box roof at 4.0 m, tank top at 3.75 m. */
export function wagonModel(parent: THREE.Object3D, kind: WagonLook, x0: number, x1: number, z: number, look: string) {
  const L = x1 - x0, h = L / 2, seed = Math.round(Math.abs(x0 * 3 + z)) + 1, base = PAINT[look] ?? 0x6b4a34, col = rusty(base, seed);
  const K = new Kit({ dirt: [1.2, 0.5, 0x4a3a2c] }).place((x0 + x1) / 2, 0, z);
  const r = 0.44, wx = h - 2;
  for (const e of [1, -1]) {
    bogie(K, e * wx, r, 1.0);
    couplings(K, e * h, 0.95, e);
    K.box('matte', 0x33302d, 0.16, 0.34, 2.5, e * (h - 0.09), 0.9, 0, 0.02);
    for (const s of [1, -1]) {
      // steps and grab irons on the corners
      K.pipe('metal', 0x6a6259, [[e * (h - 0.25), 0.8, s * 1.25], [e * (h - 0.25), 0.4, s * 1.3], [e * (h - 0.62), 0.4, s * 1.3], [e * (h - 0.62), 0.8, s * 1.25]], 0.018, 5, 12);
      K.box('lamp', 0x7a1210, 0.03, 0.14, 0.1, e * (h + 0.005), 1.12, s * 1.1, 0.01);
    }
  }
  // underframe: sills, truss rods, brake cylinder, reservoir, hand wheel
  for (const s of [1, -1]) {
    K.bar('matte', 0x33302d, -h + 0.05, 0.8, s * 1.22 - 0.05, h - 0.05, 1.02, s * 1.22 + 0.05);
    K.bar('matte', 0x2a2725, -h + 0.05, 0.76, s * 0.25 - 0.05, h - 0.05, 1.0, s * 0.25 + 0.05);
    K.pipe('metal', 0x3d3632, [[-wx + 1.4, 0.8, s * 1.15], [-L * 0.12, 0.5, s * 1.15], [L * 0.12, 0.5, s * 1.15], [wx - 1.4, 0.8, s * 1.15]], 0.025, 5, 14);
  }
  K.cyl('matte', 0x2f2b28, 'x', 0.17, 0.7, 0.5, 0.62, 0.5, 14);
  K.cyl('matte', 0x2f2b28, 'x', 0.21, 1.0, -0.8, 0.6, -0.5, 14);
  {
    const s = 1;
    K.cyl('metal', 0x8a7f74, 'z', 0.02, 0.2, -L * 0.2, 0.78, s * 1.32, 6);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2; K.rod('metal', 0xa08020, [-L * 0.2 + Math.cos(a) * 0.2, 0.78 + Math.sin(a) * 0.2, 1.42], [-L * 0.2 + Math.cos(b) * 0.2, 0.78 + Math.sin(b) * 0.2, 1.42], 0.014, 4); }
  }
  if (kind === 'box') {
    const N = Math.round(L / 0.9), y0 = 1.02, y1 = 3.72;
    for (const s of [1, -1]) {
      K.grid('paint', base, N * 2, 4, (u, v) => [lerp(-h, h, u) * s, lerp(y0, y1, v), s * 1.42], { tint: col });
      for (let i = 0; i <= N; i++) {
        const x = -h + 0.06 + (i * (L - 0.12)) / N;
        if (Math.abs(x) < 1.3) continue;
        K.box('paint', col(x, 2, s), 0.09, y1 - y0, 0.06, x, (y0 + y1) / 2, s * 1.435, 0.015);
        if (i < N && Math.abs(x + L / N / 2) > 1.5 && i % 2 === 0) K.rod('paint', base, [x, y0 + 0.08, s * 1.43], [x + L / N, y1 - 0.08, s * 1.43], 0.022, 4);
      }
      // sliding door with rails, braces and a latch
      K.box('paint', rusty(base, seed + 3)(0.4, 2, 1), 2.5, 2.62, 0.05, 0.12, 2.38, s * 1.475, 0.01);
      for (let i = 0; i < 5; i++) K.box('paint', base, 0.06, 2.6, 0.03, -1.05 + i * 0.58, 2.38, s * 1.505, 0.01);
      for (const y of [1.1, 3.68]) K.box('metal', 0x584d45, 4.6, 0.06, 0.09, 0.9, y, s * 1.47, 0.01);
      K.box('metal', 0x82766a, 0.34, 0.05, 0.05, -1.08, 2.2, s * 1.53, 0.01);
      stencil(K, -s * (h - 1.2), 3.3, s * 1.475, s, seed + s);
      // end ladder
      for (let i = 0; i < 9; i++) K.rod('metal', 0x7a6f64, [h - 0.45, 1.2 + i * 0.3, s * 1.49], [h - 0.1, 1.2 + i * 0.3, s * 1.49], 0.013, 4);
      K.grid('paint', base, 6, 4, (u, v) => [s * h, lerp(y0, y1, v), lerp(1.42, -1.42, u) * s], { tint: col });
      for (let i = 0; i < 4; i++) K.box('paint', base, 0.06, y1 - y0, 0.08, s * (h + 0.015), (y0 + y1) / 2, -1.05 + i * 0.7, 0.015);
    }
    // arched roof with seams, running board and vents
    K.grid('paint', 0x55565a, N, 10, (u, v) => { const a = v * Math.PI; return [lerp(-h - 0.04, h + 0.04, u), 3.7 + Math.sin(a) ** 0.8 * 0.34, -Math.cos(a) * -1.47]; }, { tint: rusty(0x5b5d60, seed + 9) });
    for (let i = 0; i <= N; i++) K.pipe('paint', 0x4a4b4e, Array.from({ length: 7 }, (_, k): P3 => { const a = (k / 6) * Math.PI; return [-h + (i * L) / N, 3.71 + Math.sin(a) ** 0.8 * 0.34, Math.cos(a) * 1.46]; }), 0.016, 4, 12);
    for (const s of [1, -1]) K.plate('paint', base, Array.from({ length: 11 }, (_, k): P2 => { const a = (k / 10) * Math.PI; return [Math.cos(a) * 1.44, 3.7 + Math.sin(a) ** 0.8 * 0.32]; }), 0, 0.02, 0) && K.box('paint', base, 0.02, 0.24, 2.0, s * h, 3.8, 0, 0);
  } else if (kind === 'tank') {
    const R = 1.32, cy = 2.4, prof: P2[] = [[-h + 0.3, 0.001], [-h + 0.32, R * 0.45], [-h + 0.4, R * 0.8], [-h + 0.56, R * 0.97], [-h + 0.75, R], [h - 0.75, R], [h - 0.56, R * 0.97], [h - 0.4, R * 0.8], [h - 0.32, R * 0.45], [h - 0.3, 0.001]];
    K.lathe('paint', base, 'x', prof, 0, cy, 0, 32);
    for (let i = 0; i < 5; i++) K.lathe('metal', 0x5b534b, 'x', [[-0.04, R + 0.002], [-0.035, R + 0.018], [0.035, R + 0.018], [0.04, R + 0.002]], lerp(-h + 1, h - 1, i / 4), cy, 0, 32);
    // spill streaks and hazard band below the dome
    for (const s of [1, -1]) {
      K.grid('matte', 0x17130f, 3, 10, (u, v) => { const a = lerp(1.35, -0.7, v) , w = 0.5 - 0.25 * v; return [lerp(-w, w, u) * s, cy + Math.sin(a) * (R + 0.006), s * Math.cos(a) * (R + 0.006)]; }, { flip: true });
      K.grid('matte', 0xc07a18, 1, 3, (u, v) => { const a = lerp(-0.12, 0.2, v); return [lerp(1.3, 2.1, u) * s, cy + Math.sin(a) * (R + 0.008), s * Math.cos(a) * (R + 0.008)]; });
      stencil(K, -s * (h - 1.3), cy + 0.35, s * (R - 0.03), s, seed);
      for (const x of [-h + 1.4, h - 1.4]) K.plate('matte', 0x33302d, [[x - 0.35, 1.0], [x + 0.35, 1.0], [x + 0.25, 1.75], [x - 0.25, 1.75]], s * 0.85 - 0.06, s * 0.85 + 0.06, 0.01);
      K.rod('metal', 0x8a8075, [0.62, 1.0, s * 1.4], [0.62, 3.2, s * 1.34], 0.02, 5);
      K.rod('metal', 0x8a8075, [1.0, 1.0, s * 1.4], [1.0, 3.2, s * 1.34], 0.02, 5);
      for (let i = 0; i < 8; i++) K.rod('metal', 0x8a8075, [0.62, 1.15 + i * 0.28, s * 1.385], [1.0, 1.15 + i * 0.28, s * 1.385], 0.013, 4);
      K.rod('metal', 0x8a8075, [-1.6, 4.35, s * 0.5], [1.6, 4.35, s * 0.5], 0.018, 5);
      for (const x of [-1.6, 0, 1.6]) K.rod('metal', 0x8a8075, [x, 3.7, s * 0.5], [x, 4.35, s * 0.5], 0.018, 5);
    }
    K.box('metal', 0x5f574f, 3.4, 0.04, 1.1, 0, 3.75, 0, 0);
    K.lathe('paint', base, 'y', [[3.68, 0.42], [3.98, 0.42], [4.0, 0.46], [4.05, 0.46], [4.1, 0.3], [4.12, 0.001]], 0, 0, 0, 20);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; K.cyl('metal', 0x8a8075, 'y', 0.025, 0.09, Math.cos(a) * 0.42, 4.06, Math.sin(a) * 0.42, 6); }
    K.cyl('metal', 0x8a8075, 'y', 0.08, 0.4, 0.9, 3.95, 0, 10);
  } else if (kind === 'hopper') {
    const hx = h - 0.4;
    for (const s of [1, -1]) {
      K.grid('paint', base, 16, [0, 0.35, 1], (u, v) => [lerp(-hx, hx, u) * s, v < 0.36 ? lerp(1.55, 2.0, v / 0.35) : lerp(2.0, 3.9, (v - 0.35) / 0.65), s * (v === 0 ? 1.2 : 1.41)], { tint: col });
      const N = 8;
      for (let i = 0; i <= N; i++) K.box('paint', col(i, 3, s), 0.1, 1.9, 0.07, -hx + 0.05 + (i * (2 * hx - 0.1)) / N, 2.95, s * 1.43, 0.015);
      for (const y of [2.0, 3.87]) K.box('paint', base, 2 * hx + 0.04, 0.09, 0.11, 0, y, s * 1.42, 0.015);
      K.grid('paint', base, 4, [0, 0.4, 1], (u, v) => [s * (v < 0.41 ? lerp(hx - 0.9, hx, v / 0.4) : hx), lerp(1.5, 3.9, v), lerp(1.41, -1.41, u) * s], { tint: col });
      K.box('paint', base, 0.1, 0.09, 2.86, s * hx, 3.87, 0, 0.015);
      stencil(K, -s * (hx - 0.4), 3.4, s * 1.48, s, seed + s);
      for (let i = 0; i < 9; i++) K.rod('metal', 0x7a6f64, [s * (hx + 0.07), 1.2 + i * 0.3, 0.85], [s * (hx + 0.07), 1.2 + i * 0.3, 1.25], 0.013, 4);
    }
    // discharge chutes with gates
    for (const cx of [-L * 0.2, L * 0.2]) {
      const q = (y: number, a: number, b: number): P3[] => [[cx + a, y, b], [cx - a, y, b], [cx - a, y, -b], [cx + a, y, -b]];
      K.loft('paint', base, [q(0.7, 0.45, 0.5), q(1.6, 1.3, 1.1)], { caps: true, flip: true, tint: col });
      K.box('metal', 0x5a5048, 1.0, 0.08, 1.15, cx, 0.68, 0, 0.01);
    }
    // the load: a heap of ballast
    K.grid('matte', 0x6d675e, 22, 6, (u, v) => { const x = lerp(-hx + 0.05, hx - 0.05, u), zz = lerp(1.38, -1.38, v), k = Math.sin(v * Math.PI) * (0.6 + 0.4 * Math.cos(u * Math.PI * 6)); return [x, 3.55 + 0.28 * k + 0.05 * Math.sin(u * 91 + v * 37), zz]; });
  } else {
    for (let i = 0; i < Math.round(L / 0.24); i++) K.box('matte', [0x5b4b3a, 0x665541, 0x4e4134][i % 3], 0.225, 0.08, 2.7, -h + 0.12 + i * 0.24, 1.14, 0, 0);
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) K.box('metal', 0x5a5048, 0.08, 0.26, 0.07, lerp(-h + 0.5, h - 0.5, i / 5), 1.08, s * 1.37, 0.01);
  }
  K.build(parent);
}

/** Diesel shunter along z from z0 to z1 (cab near z1). Long hood to 3.6 m, cab to 4.4 m, half width 1.45. */
export function locoModel(parent: THREE.Object3D, x: number, z0: number, z1: number) {
  const L = z1 - z0, K = new Kit({ dirt: [1.6, 0.45, 0x3a3129] }).place(x, 0, z0, -Math.PI / 2);
  const G = 0x3b5346, Y = 0xc49a2a, seed = 5, col = rusty(G, seed);
  for (const bx of [2.5, L - 2.5]) bogie(K, bx, 0.5, 1.05, 1.05, 0x2b2826);
  for (const [e, d] of [[0, -1], [L, 1]] as const) {
    couplings(K, e, 1.0, d);
    K.box('paint', 0xb3261c, 0.14, 0.62, 2.8, e + d * -0.02, 0.92, 0, 0.03);
    // warning chevrons and a snow plough
    for (let i = 0; i < 9; i++) K.box('matte', i % 2 ? 0x161616 : Y, 0.012, 0.3, 0.24, e + d * 0.055, 1.3, -1.12 + i * 0.28, 0, 0.5);
    K.box('matte', 0x1d1d1d, 0.05, 0.36, 2.4, e + d * 0.05, 0.4, 0, 0.01, 0, 0, d * 0.2);
  }
  // running board, frame, fuel tank, steps, handrails
  K.bar('matte', 0x2a2c2d, 0.02, 1.02, -1.42, L - 0.02, 1.2, 1.42);
  K.bar('matte', 0x232425, 0.1, 0.72, -0.7, L - 0.1, 1.02, 0.7);
  K.box('paint', 0x2f3a34, 2.6, 0.62, 2.3, L / 2, 0.66, 0, 0.12);
  for (const s of [1, -1]) {
    K.bar('paint', Y, 0.02, 1.08, s * 1.43 - 0.008, L - 0.02, 1.16, s * 1.43 + 0.008);
    const post = (px: number) => K.rod('metal', Y, [px, 1.2, s * 1.36], [px, 2.2, s * 1.36], 0.018, 5);
    for (let px = 0.3; px < L - 5.7; px += 1.35) post(px);
    K.rod('metal', Y, [0.3, 2.2, s * 1.36], [L - 5.65, 2.2, s * 1.36], 0.02, 6);
    K.rod('metal', Y, [0.3, 1.7, s * 1.36], [L - 5.65, 1.7, s * 1.36], 0.014, 5);
    // the steps hang between two flat bars from the frame
    for (const e of [0.35, L - 0.35, L - 5.8]) for (const d of [-0.22, 0.22]) K.bar('metal', 0x44474a, e + d - 0.012, 0.29, s * 1.36 - 0.1, e + d + 0.012, 1.06, s * 1.36 + 0.1);
    for (const e of [0.35, L - 0.35, L - 5.8]) for (let i = 0; i < 3; i++) K.box('metal', 0x44474a, 0.44, 0.03, 0.22, e, 0.32 + i * 0.28, s * 1.36, 0);
  }
  // long hood: rounded top edges, access doors, louvres, radiator, fan, stack
  const H0 = 0.6, H1 = L - 5.5;
  const hood = (xx: number, top: number, w: number): P3[] => [[xx, 1.2, w], [xx, top - 0.26, w], [xx, top - 0.08, w - 0.08], [xx, top, w - 0.28], [xx, top, -w + 0.28], [xx, top - 0.08, -w + 0.08], [xx, top - 0.26, -w], [xx, 1.2, -w]];
  const run = (a: number, b: number, top: number, bev0: boolean, bev1: boolean) => {
    const rs: P3[][] = [];
    if (bev0) rs.push(hood(a, top - 0.14, 0.94));
    for (let i = 0; i <= 8; i++) rs.push(hood(lerp(a + (bev0 ? 0.12 : 0), b - (bev1 ? 0.12 : 0), i / 8), top, 1.04));
    if (bev1) rs.push(hood(b, top - 0.14, 0.94));
    K.loft('paint', G, rs, { caps: true, tint: col });
  };
  run(H0, H1, 3.6, true, false);
  run(L - 1.5, L - 0.12, 3.0, false, true);
  for (const s of [1, -1]) {
    const n = Math.floor((H1 - H0 - 1.9) / 0.82);
    for (let i = 0; i < n; i++) {
      const dx = H0 + 1.9 + i * 0.82 + 0.38;
      K.box('paint', G, 0.74, 1.9, 0.03, dx, 2.28, s * 1.045, 0.01);
      K.box('metal', 0x8b9094, 0.03, 0.14, 0.04, dx + 0.29, 2.2, s * 1.07, 0.008);
      if (i % 2 === 0) for (let k = 0; k < 7; k++) K.box('matte', 0x101312, 0.54, 0.035, 0.02, dx, 2.62 + k * 0.075, s * 1.062, 0, s * 0.4);
    }
    K.box('matte', 0x0e0f10, 1.4, 1.5, 0.02, H0 + 1.02, 2.5, s * 1.045, 0);
    for (let k = 0; k < 14; k++) K.box('paint', G, 1.36, 0.045, 0.03, H0 + 1.02, 1.82 + k * 0.105, s * 1.058, 0.005, s * 0.5);
    K.box('paint', Y, H1 - H0 - 0.1, 0.1, 0.008, (H0 + H1) / 2, 1.42, s * 1.046, 0);
    // number on the cab and lamps
    K.box('matte', 0xd8d4c4, 0.95, 0.28, 0.012, L - 3.5, 2.1, s * 1.456, 0);
    for (let i = 0; i < 6; i++) if (i !== 2) K.box('matte', 0x1a1a1a, 0.09, 0.18, 0.016, L - 3.86 + i * 0.145, 2.1, s * 1.458, 0);
    for (const [e, d, ly] of [[H0, -1, 3.2], [L - 0.12, 1, 2.62]] as const) {
      K.cyl('metal', 0x2c2e30, 'x', 0.15, 0.12, e + d * 0.03, ly, s * 0.45, 16);
      K.cyl('lamp', 0xdfe2dd, 'x', 0.12, 0.13, e + d * 0.04, ly, s * 0.45, 16);
      K.cyl('lamp', 0x8c0f0b, 'x', 0.06, 0.08, e + d * 0.05, 1.5, s * 0.8, 12);
    }
  }
  K.cyl('matte', 0x151617, 'y', 0.62, 0.1, H0 + 1.05, 3.64, 0, 24);
  for (let i = 0; i < 6; i++) K.box('metal', 0x5a5d5f, 1.2, 0.02, 0.03, H0 + 1.05, 3.71, 0, 0, 0, (i * Math.PI) / 6);
  K.lathe('metal', 0x2a2522, 'y', [[3.58, 0.3], [3.7, 0.24], [4.15, 0.2], [4.3, 0.23], [4.3, 0.17], [4.0, 0.16]], 3.5, 0, 0, 16, true);
  for (let i = 0; i < 3; i++) K.box('paint', G, 0.8, 0.07, 0.9, 4.6 + i * 1.1, 3.62, 0, 0.03);
  // cab
  const C0 = L - 5.5, C1 = L - 1.5;
  const ring = (y: number, e: number): P3[] => [[C1 - e, y, 1.45 - e], [C0 + e, y, 1.45 - e], [C0 + e, y, -1.45 + e], [C1 - e, y, -1.45 + e]];
  K.loft('paint', 0x9a3024, [ring(1.2, 0), ring(2.8, 0), ring(4.2, 0.04)], { tint: rusty(0x8e2f24, 8) });
  K.grid('paint', 0x6d7072, 8, 10, (u, v) => { const a = v * Math.PI; return [lerp(C0 - 0.14, C1 + 0.14, u), 4.18 + Math.sin(a) ** 0.7 * 0.3, Math.cos(a) * -1.56]; }, { flip: true });
  for (const e of [C0 - 0.14, C1 + 0.14]) K.box('paint', 0x6d7072, 0.03, 0.2, 2.9, e, 4.24, 0, 0);
  for (const s of [1, -1]) {
    const w = s * 1.44;
    for (const [a, b] of [[C0 + 0.35, C0 + 1.35], [C0 + 1.6, C0 + 2.6]]) K.pane(s > 0 ? [[a, 2.95, w], [b, 2.95, w], [b, 3.9, w - 0.03], [a, 3.9, w - 0.03]] : [[b, 2.95, w], [a, 2.95, w], [a, 3.9, w + 0.03], [b, 3.9, w + 0.03]], [0, 0, s], 0x10181c, 0.05);
    K.box('paint', 0x7f2a20, 0.75, 2.6, 0.03, C1 - 0.6, 2.62, s * 1.452, 0.01);
    K.pane(s > 0 ? [[C1 - 0.86, 2.95, w + 0.03], [C1 - 0.34, 2.95, w + 0.03], [C1 - 0.34, 3.7, w + 0.02], [C1 - 0.86, 3.7, w + 0.02]] : [[C1 - 0.34, 2.95, w - 0.03], [C1 - 0.86, 2.95, w - 0.03], [C1 - 0.86, 3.7, w - 0.02], [C1 - 0.34, 3.7, w - 0.02]], [0, 0, s], 0x10181c, 0.04);
    for (const e of [C1 - 1.05, C1 - 0.14]) K.rod('metal', Y, [e, 1.4, s * 1.5], [e, 2.7, s * 1.5], 0.017, 5);
    // end windows beside the hoods
    for (const [X, d] of [[C0, -1], [C1, 1]] as const) {
      const zi = s * 0.2, zo = s * 1.25, y = d > 0 ? 3.15 : 3.7, q = (yy: number, zz: number): P3 => [X - d * 0.03, yy, zz];
      K.pane(s * d > 0 ? [q(y, zo), q(y, zi), q(4.05, zi), q(4.05, zo)] : [q(y, zi), q(y, zo), q(4.05, zo), q(4.05, zi)], [d, 0, 0], 0x10181c, 0.04);
    }
  }
  K.lathe('metal', 0x9a8038, 'x', [[0, 0.03], [0.3, 0.04], [0.42, 0.1]], C1 - 0.4, 4.62, 0.3, 12, true);
  K.build(parent);
}

const BLUE = 0x274a6e, CREAM = 0xb9c0bd;

/** Rounded roof with ribs, vents and gutters over a metro car (local x from 0 to len, floor at 0). */
function metroRoof(K: Kit, len: number, w: number, y: number) {
  const f = (u: number, v: number, d: number): P3 => { const a = v * Math.PI; return [lerp(0, len, u), y + Math.sin(a) ** 0.75 * (0.44 + d), -Math.cos(a) * (w + 0.05 + d) * -1]; };
  K.grid('paint', 0x8d9394, Math.round(len / 1.2), 12, (u, v) => f(u, v, 0), { tint: rusty(0x8d9394, len) });
  // the arch over each end wall
  for (const [u, d] of [[0, 1], [1, -1]]) K.grid('paint', 0x8d9394, 12, 1, (a, v) => { const p = f(u, d > 0 ? a : 1 - a, 0); return [p[0], lerp(y - 0.06, p[1], v), p[2]]; }, { flip: true });
  for (let i = 1; i < len / 1.4; i++) K.pipe('paint', 0x7d8384, Array.from({ length: 9 }, (_, k) => f((i * 1.4) / len, lerp(0.06, 0.94, k / 8), 0.008)), 0.014, 4, 16);
  for (let i = 0; i < 3; i++) { const x = len * (0.2 + i * 0.3); K.box('paint', 0x7a8081, 1.5, 0.2, 0.9, x, y + 0.5, 0, 0.05); for (let k = 0; k < 5; k++) for (const s of [1, -1]) K.box('matte', 0x111111, 1.2, 0.018, 0.01, x, y + 0.44 + k * 0.032, s * 0.455, 0); }
  for (const s of [1, -1]) K.box('metal', 0x5f6466, len, 0.05, 0.06, len / 2, y + 0.03, s * (w + 0.04), 0.01);
}

/** Curved driver's end: windscreens, lamps, coupler; the gangway door in the middle stands open. `d` is the way out. */
function metroFace(K: Kit, x: number, w: number, d: number) {
  const nose = (z: number) => x + d * (0.05 + 0.24 * (1 - (Math.abs(z) / (w + 0.02)) ** 3));
  const di = 0.56;
  for (const s of [1, -1]) {
    const f = (u: number, y: number, o = 0): P3 => { const z = lerp(di, w + 0.02, u); return [nose(z) + d * o - (y > 1 ? d * 0.12 * ((y - 1) / 1.7) : 0), y, s * z]; };
    const us = [0, 0.1, 0.35, 0.6, 0.86, 1], ys = [-0.12, 0.45, 0.98, 1.95, 2.3, 2.62];
    K.grid('paint', BLUE, us, ys.map((_, i) => i / 5), (u, v) => f(u, ys[Math.round(v * 5)]), { flip: s * d > 0, skip: (i, j) => j === 2 && i > 0 && i < 4, tint: (_x, y) => (y > 0.99 ? CREAM : BLUE) });
    K.grid('glass', 0x1c282e, 4, 2, (u, v) => f(lerp(0.1, 0.86, u), lerp(0.98, 1.95, v), -0.015), { flip: s * d > 0 });
    for (const [a, b, y0, y1] of [[0.08, 0.88, 0.96, 1.0], [0.08, 0.88, 1.93, 1.97], [0.08, 0.12, 0.98, 1.95], [0.84, 0.88, 0.98, 1.95]]) K.grid('matte', 0x0c0c0c, 3, 1, (u, v) => f(lerp(a, b, u), lerp(y0, y1, v), 0.01), { flip: s * d > 0 });
    // round lamps in a chrome bezel, tail lamp, wiper, grab iron
    const lz = 1.12, lx = nose(lz);
    K.cyl('metal', 0xa7abad, 'x', 0.13, 0.06, lx + d * 0.01, 0.6, s * lz, 18);
    K.sphere('lamp', 0xe6e4d6, 0.105, lx + d * 0.035, 0.6, s * lz, [0.4, 1, 1], 14);
    K.cyl('lamp', 0x8c0f0b, 'x', 0.05, 0.07, lx + d * 0.012, 0.32, s * lz, 12);
    K.rod('matte', 0x0c0c0c, f(0.4, 1.0, 0.03), f(0.62, 1.6, 0.03), 0.01, 4);
    K.rod('metal', 0xa7abad, f(0.02, 0.2, 0.04), f(0.02, 1.7, 0.04), 0.016, 5);
    // the end door's leaves, folded back
    K.box('paint', CREAM, 0.03, 1.95, 0.3, x + d * 0.42, 0.98, s * (di + 0.02), 0.01, 0, s * d * 1.1);
  }
  // header with the destination box
  K.grid('paint', CREAM, [0, 0.5, 1], 2, (u, v) => { const z = lerp(di, -di, u), y = lerp(2.02, 2.62, v); return [nose(z) - d * 0.12 * ((y - 1) / 1.7), y, z * d]; });
  K.box('matte', 0x0b0b0b, 0.05, 0.22, 0.9, nose(0) - d * 0.05, 2.32, 0, 0.01);
  for (let i = 0; i < 7; i++) K.box('glow', 0x5a3a08, 0.052, 0.12, i % 3 === 1 ? 0.03 : 0.07, nose(0) - d * 0.045, 2.32, -0.36 + i * 0.115, 0);
  // underside: bumper beam, automatic coupler, hoses
  K.box('matte', 0x202224, 0.3, 0.34, 2.5, x + d * 0.14, -0.3, 0, 0.05);
  K.box('metal', 0x3b3633, 0.5, 0.22, 0.26, x + d * 0.5, -0.52, 0, 0.04);
  K.cyl('metal', 0x4a4440, 'x', 0.17, 0.12, x + d * 0.78, -0.52, 0, 14);
  for (const s of [1, -1]) K.pipe('matte', 0x111111, [[x + d * 0.3, -0.35, s * 0.4], [x + d * 0.55, -0.6, s * 0.45], [x + d * 0.6, -0.85, s * 0.38], [x + d * 0.35, -0.8, s * 0.35]], 0.025, 5);
}

/** Under the floor: motor bogies, equipment cases, air tanks, pipes. Rail top is at `rail`. */
function metroUnder(K: Kit, len: number, rail: number) {
  const r = 0.4, y = rail + r;
  for (const bx of [2.5, len - 2.5]) {
    for (const e of [1, -1]) wheelset(K, bx + e * 0.95, y, r);
    for (const s of [1, -1]) {
      K.plate('matte', 0x26282a, [[-1.35, y - 0.02], [-1.35, y + 0.16], [-0.6, y + 0.16], [-0.45, y + 0.02], [0.45, y + 0.02], [0.6, y + 0.16], [1.35, y + 0.16], [1.35, y - 0.02], [0.7, y - 0.02], [0.5, y - 0.16], [-0.5, y - 0.16], [-0.7, y - 0.02]].map(([a, b]): P2 => [bx + a, b]), s * 1.0 - 0.06, s * 1.0 + 0.06, 0.015);
      for (const e of [1, -1]) { K.cyl('metal', 0x4a4440, 'z', 0.12, 0.1, bx + e * 0.95, y, s * 1.1, 14); K.cyl('matte', 0x111111, 'y', 0.13, 0.2, bx + e * 0.32, y + 0.2, s * 1.0, 12); }
      // third-rail shoe
      K.box('matte', 0x5a4632, 0.7, 0.1, 0.12, bx, y - 0.12, s * 1.17, 0.01);
      K.box('metal', 0x7a5a3a, 0.24, 0.05, 0.2, bx, y - 0.18, s * 1.26, 0.01);
    }
  }
  let i = 0;
  for (let x = 4.6; x < len - 5.4; x += 1.7, i++) for (const s of [1, -1]) {
    if ((i + (s > 0 ? 1 : 0)) % 3 === 0) K.cyl('matte', 0x33373a, 'x', 0.22, 1.4, x + 0.8, -0.44, s * 0.85, 14);
    else { K.box('matte', 0x2a2d2f, 1.45, 0.5, 0.75, x + 0.8, -0.42, s * 0.85, 0.03); K.box('matte', 0x35393b, 0.6, 0.36, 0.02, x + 0.45, -0.42, s * 1.235, 0.008); for (let k = 0; k < 4; k++) K.box('matte', 0x101010, 0.5, 0.02, 0.012, x + 1.15, -0.54 + k * 0.08, s * 1.235, 0); }
  }
  for (const s of [1, -1]) K.rod('metal', 0x4a4440, [0.6, -0.24, s * 0.35], [len - 0.6, -0.24, s * 0.35], 0.03, 5);
}

/** Dressing for a walk-through metro car whose walls the map builds: floor at y, walls at z ± w, doors 1.4 m wide at `doors`. */
export function metroModel(parent: THREE.Object3D, x0: number, x1: number, z: number, w: number, y: number, doors: number[], seats: number[], o: { cabW?: boolean; cabE?: boolean; rail: number }) {
  const len = x1 - x0, K = new Kit({ indoor: true }).place(x0, y, z);
  metroRoof(K, len, w, 2.76);
  metroUnder(K, len, o.rail - y);
  // outside: ribbed lower panels between the doors, belt, window frames, number
  const cuts = [0, ...doors.flatMap((d) => [d - x0, d - x0 + 1.4]), len];
  for (const s of [1, -1]) {
    // dark corner posts and end frames: the open gap between two cars
    for (const [e, d] of [[0, 1], [len, -1]]) {
      if (d > 0 ? o.cabW : o.cabE) continue;
      K.box('matte', 0x1f2426, 0.05, 2.78, 0.1, e + d * 0.02, 1.3, s * (w - 0.03), 0.012);
      K.box('matte', 0x2a3032, 0.02, 2.62, w - 0.6, e - d * 0.012, 1.3, s * (0.55 + (w - 0.6) / 2), 0.004);
      K.box('metal', 0x5a6062, 0.03, 0.04, w - 0.7, e - d * 0.03, 0.9, s * (0.6 + (w - 0.7) / 2), 0.006);
    }
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1];
      if (b - a < 0.05) continue;
      K.grid('paint', BLUE, Math.max(1, Math.round((b - a) / 0.6)), 3, (u, v) => [s > 0 ? lerp(a, b, u) : lerp(b, a, u), lerp(-0.14, 0.88, v), s * (w + 0.012)], { tint: (_x, h) => (h < 0.1 ? 0x1d2f42 : BLUE) });
      for (let k = 0; k < 5; k++) K.box('paint', 0x30567d, b - a, 0.03, 0.02, (a + b) / 2, 0.05 + k * 0.13, s * (w + 0.018), 0.006);
      K.box('metal', 0xa9adad, b - a, 0.05, 0.028, (a + b) / 2, 0.88, s * (w + 0.016), 0.008);
      K.box('metal', 0xa9adad, b - a, 0.03, 0.028, (a + b) / 2, 2.06, s * (w + 0.016), 0.008);
    }
    for (const d of doors) {
      const a = d - x0;
      // sliding leaves almost home in their pockets: rubber edge, glass, handle; threshold and lamp above
      for (const e of [0, 1]) {
        const px = a + (e ? 1.4 - 0.05 : 0.05);
        K.box('paint', CREAM, 0.1, 1.98, 0.035, px, 1.0, s * (w - 0.04), 0.008);
        K.box('matte', 0x0c0c0c, 0.03, 1.98, 0.045, px + (e ? -0.055 : 0.055), 1.0, s * (w - 0.04), 0.01);
      }
      K.box('metal', 0x8f9393, 1.4, 0.03, 0.18, a + 0.7, 0.0, s * (w - 0.02), 0.005);
      K.box('metal', 0x8f9393, 1.6, 0.09, 0.05, a + 0.7, 2.08, s * (w + 0.02), 0.01);
      K.box('lamp', 0xb8620f, 0.12, 0.07, 0.05, a + 0.7, 2.2, s * (w + 0.02), 0.015);
      // vertical grab poles beside the door
      for (const e of [-0.1, 1.5]) K.rod('metal', 0xb9bdbd, [a + e, 0.02, s * (w - 0.6)], [a + e, 2.45, s * (w - 0.6)], 0.02, 6);
    }
    // benches: heater case, cushion and back rolled at the edges, end screens
    for (const a of seats) {
      const e = a - x0, zz = (d: number) => s * (w - d);
      if (e + 1.2 > len) continue;
      K.bar('metal', 0x7d8181, e, 0.02, Math.min(zz(0.46), zz(0.1)), e + 1.2, 0.34, Math.max(zz(0.46), zz(0.1)), 0.01);
      for (let k = 0; k < 5; k++) K.box('matte', 0x151515, 1.0, 0.015, 0.012, e + 0.6, 0.1 + k * 0.045, zz(0.468), 0);
      K.box('matte', 0x6b3a22, 1.2, 0.15, 0.47, e + 0.6, 0.41, zz(0.32), 0.06);
      K.box('matte', 0x6b3a22, 1.2, 0.46, 0.11, e + 0.6, 0.7, zz(0.14), 0.045, s * 0.12);
      for (const t of [0.4, 0.8]) K.box('matte', 0x3d2114, 0.012, 0.155, 0.475, e + t, 0.415, zz(0.32), 0);
      for (const t of [-0.015, 1.215]) { K.box('paint', CREAM, 0.03, 0.72, 0.46, e + t, 0.62, zz(0.3), 0.01); K.pipe('metal', 0xb9bdbd, [[e + t, 0.98, zz(0.1)], [e + t, 1.12, zz(0.3)], [e + t, 0.98, zz(0.54)], [e + t, 0.05, zz(0.56)]], 0.016, 5, 12); }
    }
    // advertising frames over the windows, line map, extinguisher
    for (let k = 0; k < Math.floor(len / 1.1); k++) if ((k * 7 + Math.round(x0)) % 5) K.box('matte', [0xa8a08a, 0x7c3a30, 0x3d5a6c, 0xb79a4c][(k + (s > 0 ? 2 : 0)) % 4], 0.8, 0.26, 0.012, 0.7 + k * 1.1, 2.24, s * (w - 0.095), 0, s * 0.25);
  }
  K.cyl('paint', 0xa01c14, 'y', 0.07, 0.4, 0.3, 0.6, w - 0.18, 12);
  // floor: worn lino strips
  K.box('matte', 0x3a3d3c, len - 0.3, 0.008, 0.9, len / 2, 0.014, 0, 0);
  if (o.cabW) metroFace(K, 0, w, -1);
  if (o.cabE) metroFace(K, len, w, 1);
  K.build(parent);
}

/** A closed, derailed metro car resting on the track bed: the envelope is x0..x1, half width w, floor at y, 2.6 m high. */
export function metroHulk(parent: THREE.Object3D, x0: number, x1: number, z: number, w: number, y: number) {
  const len = x1 - x0, K = new Kit({ dirt: [0.9, 0.6], indoor: true }).place(x0, y, z), ww = w - 0.05;
  const col = rusty(CREAM, 4), blue = rusty(BLUE, 6);
  for (const s of [1, -1]) {
    K.grid('paint', CREAM, 20, [0, 0.05, 0.42, 0.43, 0.8, 1], (u, v) => [lerp(0, len, u) * 1, lerp(0.02, 2.3, v), s * (ww - (v === 0 ? 0.08 : 0) - (v === 1 ? 0.05 : 0))], { flip: s < 0, tint: (a, b, c) => (b < 0.98 ? blue(a, b, c) : col(a, b, c)) });
    for (let i = 0; i < 3; i++) {
      const d = 1.6 + i * 4.3;
      for (const k of [0, 1]) {
        K.box('paint', 0xa4adac, 0.68, 1.95, 0.04, d + 0.35 + k * 0.7, 1.08, s * (ww + 0.01), 0.02);
        const a = d + 0.14 + k * 0.7, b = a + 0.42, q = s * (ww + 0.03);
        K.pane(s > 0 ? [[a, 1.1, q], [b, 1.1, q], [b, 1.85, q], [a, 1.85, q]] : [[b, 1.1, q], [a, 1.1, q], [a, 1.85, q], [b, 1.85, q]], [0, 0, s], 0x12191c, 0.03);
      }
      if (d + 1.7 + 2.3 < len) for (const k of [0, 1]) { const a = d + 1.75 + k * 1.22, b = a + 1.1, q = s * ww; K.pane(s > 0 ? [[a, 1.05, q], [b, 1.05, q], [b, 1.9, q - 0.01], [a, 1.9, q - 0.01]] : [[b, 1.05, q], [a, 1.05, q], [a, 1.9, q + 0.01], [b, 1.9, q + 0.01]], [0, 0, s], k && i === 1 ? 0x050607 : 0x12191c, 0.045); }
    }
    for (let k = 0; k < 4; k++) K.box('paint', 0x30567d, len, 0.03, 0.02, len / 2, 0.2 + k * 0.17, s * (ww + 0.006), 0.006);
    K.box('metal', 0xa9adad, len, 0.05, 0.03, len / 2, 0.98, s * (ww + 0.006), 0.008);
    K.grid('paint', CREAM, 6, 3, (u, v) => [s > 0 ? len : 0, lerp(0.02, 2.3, v), lerp(ww, -ww, u) * s], { tint: col });
    K.box('paint', 0x99a2a1, 0.05, 1.95, 0.8, s > 0 ? len + 0.01 : -0.01, 1.05, 0, 0.02);
    for (const e of [0.35, 1.1]) for (const t of [1, -1]) K.box('lamp', 0x12191c, 0.03, 0.7, 0.55, s > 0 ? len + 0.005 : -0.005, 1.5, t * (e + 0.05) * (e < 1 ? 0 : 1) + (e < 1 ? 0 : 0), 0.01);
  }
  metroRoof(K, len, ww, 2.28);
  K.build(parent);
}
