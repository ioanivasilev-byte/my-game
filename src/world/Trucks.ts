import * as THREE from 'three';
import { Kit, type P2, type P3 } from './VehicleKit';
import { turbofan } from '../combat/Aircraft';

/** Lorries and ground equipment. Visuals only, built with +x forward around the given spot; the maps own the collision. */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ground-plan outline with rounded corners. */
function rect(x0: number, x1: number, hz: number, r: number, y: number, n = 3): P3[] {
  const out: P3[] = [];
  for (const [cx, cz, a0] of [[x1 - r, hz - r, 0], [x0 + r, hz - r, 1], [x0 + r, -hz + r, 2], [x1 - r, -hz + r, 3]] as const)
    for (let i = 0; i <= n; i++) {
      const a = (a0 + i / n) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
    }
  return out;
}

interface CabOpts {
  x0: number;
  x1: number;
  /** Half width. */
  hz: number;
  y0: number;
  y1: number;
  belt: number;
  color: number;
  /** How far the top of the windscreen leans back. */
  rake?: number;
  bumper?: number;
  lamps?: 'round' | 'square';
}

/** Lorry cab: rounded shell, windscreen, doors, mirrors, grille, lamps and bumper. */
function cab(K: Kit, o: CabOpts) {
  const { x0, x1, hz, y0, y1, belt, color } = o, rk = o.rake ?? 0.16;
  const front = (y: number) => x1 - (y > belt ? rk * ((y - belt) / (y1 - belt)) : 0.02 * ((belt - y) / (belt - y0)));
  const half = (y: number) => hz - (y > belt ? 0.09 * ((y - belt) / (y1 - belt)) : 0);
  const ys = [y0, y0 + 0.06, lerp(y0, belt, 0.5), belt, lerp(belt, y1, 0.5), y1 - 0.12, y1 - 0.04, y1];
  K.loft('paint', color, ys.map((y, i) => {
    const e = i === 0 ? 0.03 : i === 6 ? 0.05 : i === 7 ? 0.14 : 0;
    return rect(x0 + e, front(Math.min(y, y1 - 0.12)) - e, half(Math.min(y, y1 - 0.12)) - e, 0.11, y);
  }), { caps: true });
  // windscreen in two panes, wipers
  const yb = belt + 0.07, yt = y1 - 0.2;
  for (const s of [1, -1]) {
    const zi = 0.025, zo = hz - 0.2;
    const c = (y: number, z: number): P3 => [front(y), y, z * s];
    K.pane(s > 0 ? [c(yb, zo), c(yb, zi), c(yt, zi), c(yt, zo - 0.04)] : [c(yb, zi), c(yb, zo), c(yt, zo - 0.04), c(yt, zi)], [1, 0.2, 0]);
    K.rod('matte', 0x0d0d0d, [front(yb) + 0.03, yb - 0.03, s * 0.12], [front(yb + 0.35) + 0.03, yb + 0.33, s * 0.42], 0.009, 4);
    // side window, door seam, handle, steps
    const d0 = lerp(x0, x1, 0.22), d1 = x1 - 0.26;
    const w = (x: number, y: number): P3 => [x, y, s * half(y)];
    const q: [P3, P3, P3, P3] = s > 0 ? [w(d0, yb), w(d1, yb), w(d1 - rk * 0.7, yt), w(d0, yt)] : [w(d1, yb), w(d0, yb), w(d0, yt), w(d1 - rk * 0.7, yt)];
    K.pane(q, [0, 0, s]);
    for (const x of [d0 - 0.07, d1 + 0.07]) K.bar('matte', 0x0a0a0a, x - 0.006, y0 + 0.08, s > 0 ? hz - 0.004 : -hz - 0.003, x + 0.006, belt + 0.02, s > 0 ? hz + 0.003 : -hz + 0.004);
    K.box('matte', 0x111111, 0.16, 0.03, 0.035, d0 + 0.12, belt - 0.12, s * (hz + 0.015), 0.01);
    K.box('metal', 0x3c3e40, 0.42, 0.04, 0.2, lerp(d0, d1, 0.5), y0 - 0.12, s * (hz - 0.1), 0.01);
    K.box('metal', 0x3c3e40, 0.42, 0.04, 0.2, lerp(d0, d1, 0.5), y0 - 0.38, s * (hz - 0.08), 0.01);
    // mirror on a bracket
    const mz = s * (hz + 0.2);
    K.pipe('metal', 0x1a1a1a, [[x1 - 0.12, belt + 0.12, s * hz], [x1 + 0.02, belt + 0.2, mz], [x1 + 0.02, belt + 0.62, mz], [x1 - 0.16, belt + 0.66, s * (hz - 0.04)]], 0.012, 5, 10);
    K.box('matte', 0x111111, 0.05, 0.36, 0.18, x1 + 0.02, belt + 0.42, mz, 0.02);
    K.box('metal', 0xbfc6ca, 0.006, 0.32, 0.15, x1 - 0.008, belt + 0.42, mz);
    // lamps
    const ly = y0 + 0.2, lx = x1 - 0.015;
    if (o.lamps === 'square') {
      K.box('matte', 0x121212, 0.05, 0.22, 0.4, lx, ly, s * (hz - 0.32), 0.02);
      K.box('lamp', 0xdadedd, 0.05, 0.17, 0.33, lx + 0.012, ly, s * (hz - 0.32), 0.02);
    } else {
      K.cyl('metal', 0x35373a, 'x', 0.135, 0.09, lx + 0.02, ly, s * (hz - 0.3), 18);
      K.sphere('lamp', 0xd9dedc, 0.115, lx + 0.055, ly, s * (hz - 0.3), [0.35, 1, 1], 14);
    }
    K.box('lamp', 0xb8620f, 0.05, 0.08, 0.13, lx + 0.01, ly + 0.2, s * (hz - 0.2), 0.015);
    K.box('lamp', 0xb8620f, 0.09, 0.05, 0.12, x1 - rk - 0.12, y1 + 0.015, s * (hz - 0.35), 0.015);
  }
  // grille and bumper
  const gw = hz * 2 - 1.1, gy = y0 + 0.16;
  K.box('matte', 0x0a0a0a, 0.03, belt - y0 - 0.24, gw, x1 - 0.005, (gy + belt - 0.08) / 2 + 0.02, 0, 0.01);
  for (let y = gy + 0.02; y < belt - 0.1; y += 0.07) K.box('paint', color, 0.03, 0.026, gw - 0.02, x1 + 0.012, y, 0, 0.008);
  const b = o.bumper ?? 0x2a2c2e;
  K.sweep('matte', b, [[x1 - 0.35, hz + 0.01], [x1, hz + 0.01], [x1 + 0.09, hz - 0.12], [x1 + 0.09, -hz + 0.12], [x1, -hz - 0.01], [x1 - 0.35, -hz - 0.01]], [[-0.04, y0 - 0.3], [0.03, y0 - 0.29], [0.04, y0 - 0.04], [-0.04, y0 - 0.02]]);
  for (const s of [1, -1]) K.box('metal', 0x5a5c5e, 0.14, 0.08, 0.05, x1 + 0.17, y0 - 0.17, s * 0.42, 0.015);
  K.box('matte', 0xc4c4bb, 0.012, 0.11, 0.5, x1 + 0.135, y0 - 0.17, 0);
}

/** Ladder frame, axles, tank, battery box, mudguards and twin rear wheels. */
function chassis(K: Kit, x0: number, x1: number, hz: number, y: number, r: number, axles: { x: number; twin: boolean }[], guard = 0x202224) {
  for (const s of [1, -1]) {
    K.bar('matte', 0x1b1d1e, x0, y - 0.1, s * 0.42 - 0.04, x1 - 0.1, y + 0.1, s * 0.42 + 0.04);
    for (const a of axles) {
      const zw = hz - (a.twin ? 0.32 : 0.17);
      // (the inner tyre of a twin pair only shows its tread)
      if (a.twin) K.cyl('matte', 0x191919, 'z', r, 0.26, a.x, r, s * (zw - 0.17), 20);
      K.wheel(a.x, r, s * (zw + (a.twin ? 0.15 : 0)), r, a.twin ? 0.26 : 0.3, s, 'truck', 0x4c4f51);
      // leaf springs and a curved mudguard
      for (let i = 0; i < 3; i++) K.box('metal', 0x2c2c2c, 0.9 - i * 0.22, 0.025, 0.08, a.x, r + 0.13 + i * 0.03, s * 0.55);
      K.grid('matte', guard, 8, [0, 1], (u, v) => {
        const t = lerp(0.12, 0.88, u) * Math.PI;
        return [a.x + Math.cos(t) * (r + 0.09), Math.min(r + Math.sin(t) * (r + 0.09), y + 0.42), s * lerp(hz, hz - 0.62, v)];
      }, { flip: s > 0 });
      {
        // mud flap hanging from the end of the guard
        const top = r + Math.sin(0.12 * Math.PI) * (r + 0.09) + 0.02;
        K.box('matte', 0x111111, 0.02, top - 0.24, 0.5, a.x - Math.cos(0.12 * Math.PI) * (r + 0.09), (top + 0.24) / 2, s * (hz - 0.3));
      }
    }
  }
  for (const a of axles) {
    K.cyl('metal', 0x26282a, 'z', 0.07, hz * 1.5, a.x, r, 0, 8);
    K.sphere('metal', 0x26282a, 0.2, a.x, r, 0, [1, 1, 0.9], 10);
  }
  const mid = (axles[0].x + axles[axles.length - 1].x) / 2 + (axles.length > 2 ? 0.75 : 0);
  K.cyl('metal', 0x6e7275, 'x', 0.27, 0.95, mid, y - 0.12, hz - 0.36, 16);
  for (const dx of [-0.3, 0.3]) K.box('metal', 0x333537, 0.05, 0.58, 0.58, mid + dx, y - 0.12, hz - 0.36, 0.06);
  K.box('matte', 0x202224, 0.6, 0.42, 0.4, mid, y - 0.1, -(hz - 0.32), 0.03);
  K.cyl('metal', 0x5b5048, 'x', 0.07, 1.1, mid - 1.2, y - 0.16, -(hz - 0.5), 10);
  // brackets that carry the tank, the battery box and the silencer
  for (const dx of [-0.2, 0.2]) K.bar('matte', 0x1b1d1e, mid + dx - 0.03, y - 0.08, -(hz - 0.32), mid + dx + 0.03, y - 0.02, hz - 0.36);
  for (const dx of [-0.35, 0.35]) K.bar('matte', 0x1b1d1e, mid - 1.2 + dx - 0.02, y - 0.14, -(hz - 0.5), mid - 1.2 + dx + 0.02, y - 0.09, -0.4);
  for (let x = x0 + 0.2; x < x1 - 0.4; x += 1.1) K.bar('matte', 0x1b1d1e, x, y - 0.06, -0.4, x + 0.08, y + 0.06, 0.4);
  // tail lamps and underrun bar
  K.bar('metal', 0x33363a, x0 + 0.02, y - 0.35, -hz + 0.15, x0 + 0.1, y - 0.23, hz - 0.15);
  for (const s of [1, -1]) {
    K.box('lamp', 0x8c0f0b, 0.05, 0.1, 0.2, x0, y - 0.1, s * (hz - 0.25), 0.015);
    K.box('lamp', 0xb8620f, 0.05, 0.1, 0.1, x0, y - 0.1, s * (hz - 0.42), 0.015);
  }
}

/** Army lorry with a canvas tilt over the bed: 7 m long, 2.5 m wide. The tilt is open at the tail. */
export function armyTruck(parent: THREE.Object3D, x: number, y: number, z: number, ry: number, snow = false, burned = false) {
  const K = new Kit({ burned, dirt: [1.2, 0.5, snow ? 0x9aa0a4 : undefined] }).place(x, y, z, ry);
  const G = 0x46503a, hz = 1.22;
  chassis(K, -3.45, 3.4, hz, 0.86, 0.5, [{ x: 2.35, twin: false }, { x: -0.9, twin: true }, { x: -2.2, twin: true }], G);
  cab(K, { x0: 1.32, x1: 3.42, hz, y0: 0.98, y1: 2.96, belt: 1.86, color: G, bumper: 0x394030 });
  // plank bed with stakes and drop sides
  K.bar('matte', 0x5a4c3a, -3.48, 1.14, -hz, 1.1, 1.24, hz);
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) K.bar('paint', G, -3.48, 1.26 + i * 0.19, s * hz - 0.025, 1.1, 1.43 + i * 0.19, s * hz + 0.025, 0.012);
    for (let i = 0; i <= 4; i++) K.bar('metal', 0x2c3026, -3.45 + i * 1.12, 1.1, s * (hz + 0.02) - 0.035, -3.37 + i * 1.12, 1.84, s * (hz + 0.02) + 0.035);
    for (const bx of [-2.6, -0.4]) K.box('matte', 0x6b5a44, 1.9, 0.05, 0.36, bx, 1.66, s * (hz - 0.24));
  }
  K.bar('paint', G, 1.06, 1.24, -hz, 1.12, 1.9, hz);
  K.box('paint', G, 0.05, 0.56, hz * 2 - 0.04, -3.6, 1.0, 0, 0.01, 0, 0, 0.18);
  // tilt: sags between the hoops, laced along the side
  const canvasTop = 3.36, C = snow ? 0x6d7263 : 0x59604a;
  const tilt = (u: number, v: number, d: number): P3 => {
    const a = v * Math.PI, sag = 0.035 * Math.abs(Math.sin(u * Math.PI * 4)) * (0.4 + Math.sin(a));
    const zz = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.35 * (hz + 0.03 - d - sag * 0.6);
    return [lerp(-3.48, 1.1, u), lerp(1.78, canvasTop - d - sag, Math.sin(a) ** 0.6), zz];
  };
  for (const d of [0, 0.04]) K.grid('matte', d ? 0x3c4034 : C, 16, 14, (u, v) => tilt(u, v, d), { flip: d > 0 });
  K.grid('matte', C, 1, 14, (u, v) => { const p = tilt(1, v, 0.01); return [p[0], lerp(1.8, p[1], u), p[2]]; }, { flip: true });
  for (let i = 0; i <= 4; i++) K.pipe('metal', 0x34382e, Array.from({ length: 9 }, (_, k) => tilt(i / 4 + (i === 0 ? 0.01 : 0), k / 8, 0.06)), 0.018, 5, 16);
  // rolled-up tail flap, jerrycans, spare wheel, shovel
  K.cyl('matte', C, 'z', 0.1, hz * 1.9, -3.46, canvasTop - 0.18, 0, 10);
  if (snow) {
    K.grid('matte', 0xe9edf1, 10, 8, (u, v) => { const p = tilt(u, lerp(0.22, 0.78, v), -0.05 - 0.05 * Math.sin(v * Math.PI) * (0.7 + 0.3 * Math.sin(u * 17))); return p; });
    K.box('matte', 0xe9edf1, 1.5, 0.09, 2.0, 2.2, 3.0, 0, 0.045);
  }
  for (const dx of [0, 0.2]) K.box('paint', 0x3c4430, 0.17, 0.46, 0.34, 1.22 - dx * 0.01, 1.5, -0.6 + dx * 2.2, 0.03);
  K.cyl('matte', 0x171717, 'x', 0.48, 0.24, 1.22, 1.55, 0.45, 20);
  return K.build(parent);
}

/** Airfield fuel bowser: 8.4 m, elliptical tank with catwalk, manholes and pump cabinet. */
export function fuelBowser(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) {
  const K = new Kit({ dirt: [1.1, 0.4] }).place(x, y, z, ry);
  const hz = 1.2;
  chassis(K, -4.15, 4.1, hz, 0.78, 0.48, [{ x: 3.0, twin: false }, { x: -1.7, twin: true }, { x: -2.9, twin: true }]);
  cab(K, { x0: 2.25, x1: 4.18, hz, y0: 0.9, y1: 2.96, belt: 1.78, color: 0xd9d8d0, lamps: 'square' });
  const ring = (xx: number, k: number): P3[] => Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return [xx, 1.98 + Math.sign(s) * Math.abs(s) ** 0.8 * 0.94 * k, Math.sign(c) * Math.abs(c) ** 0.8 * 1.12 * k];
  });
  const T0 = -4.1, T1 = 2.0;
  K.loft('paint', 0xe4e3dc, [ring(T0, 0.3), ring(T0 + 0.02, 0.8), ring(T0 + 0.12, 0.96), ring(T0 + 0.25, 1), ring(T1 - 0.25, 1), ring(T1 - 0.12, 0.96), ring(T1 - 0.02, 0.8), ring(T1, 0.3)], { caps: true, tint: (_x, yy) => (yy > 1.82 && yy < 2.12 ? 0xc9a21c : 0xe4e3dc) });
  for (const bx of [-3.2, -1.7, -0.2, 1.3]) K.loft('metal', 0xaaadb0, [ring(bx - 0.03, 1.004), ring(bx - 0.03, 1.018), ring(bx + 0.03, 1.018), ring(bx + 0.03, 1.004)]);
  for (const sx of [-3, -1, 1]) K.box('matte', 0x26282a, 0.2, 0.4, 1.7, sx, 1.02, 0, 0.02);
  // stripes, hazard boards, catwalk, manholes, ladder
  for (const s of [1, -1]) {
    K.box('matte', 0xb3261c, 2.6, 0.34, 0.01, -1.1, 1.97, s * 1.127);
    for (let i = 0; i < 9; i++) K.box('matte', 0xf0efe8, i % 3 === 1 ? 0.08 : 0.16, 0.2, 0.014, -2.1 + i * 0.25, 1.97, s * 1.127);
    K.rod('metal', 0x8a8d90, [T0 + 0.4, 3.22, s * 0.4], [T1 - 0.4, 3.22, s * 0.4], 0.018, 5);
    for (const px of [T0 + 0.4, -2.2, -0.6, T1 - 0.4]) K.rod('metal', 0x8a8d90, [px, 2.85, s * 0.4], [px, 3.22, s * 0.4], 0.016, 5);
    K.rod('metal', 0x8a8d90, [T0 - 0.04, 0.8, s * 0.22], [T0 - 0.04, 3.1, s * 0.22], 0.018, 5);
  }
  K.box('metal', 0x5b5e60, T1 - T0 - 0.7, 0.03, 0.72, (T0 + T1) / 2, 2.94, 0);
  for (const mx of [-2.8, -0.6, 1.1]) { K.cyl('metal', 0x9a9da0, 'y', 0.24, 0.1, mx, 2.99, 0, 16); K.cyl('metal', 0x55585a, 'y', 0.06, 0.1, mx, 3.06, 0, 8); }
  for (let i = 0; i < 8; i++) K.rod('metal', 0x8a8d90, [T0 - 0.04, 0.95 + i * 0.28, -0.22], [T0 - 0.04, 0.95 + i * 0.28, 0.22], 0.012, 4);
  // pump cabinet with a hose reel
  K.box('paint', 0xd9d8d0, 1.1, 0.7, 0.4, 0.9, 0.85, hz - 0.22, 0.04);
  for (let i = 0; i < 5; i++) K.box('matte', 0x111111, 0.9, 0.02, 0.01, 0.9, 0.66 + i * 0.09, hz - 0.015);
  for (let i = 0; i < 4; i++) { const g = new THREE.TorusGeometry(0.26 + i * 0.035, 0.028, 6, 20); g.translate(-0.45, 0.98, hz - 0.18); K.add('matte', 0x161616, g); }
  K.cyl('metal', 0xb3261c, 'z', 0.2, 0.2, -0.45, 0.98, hz - 0.18, 16);
  K.cyl('paint', 0xb3261c, 'y', 0.09, 0.5, 1.85, 1.1, -(hz - 0.1), 12);
  K.sphere('lamp', 0xc8700f, 0.09, 3.2, 3.06, 0, [1, 1, 1], 10);
  return K.build(parent);
}

/** Catering lorry with its box raised on a scissor lift: from x −2.5 to 3.5, box 3.2–5.6 m up. */
export function cateringTruck(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) {
  const K = new Kit({ dirt: [1.1, 0.4] }).place(x, y, z, ry);
  chassis(K, -2.45, 3.45, 1.2, 0.74, 0.44, [{ x: 2.55, twin: false }, { x: -1.4, twin: true }]);
  cab(K, { x0: 2.0, x1: 3.48, hz: 1.2, y0: 0.88, y1: 2.76, belt: 1.7, color: 0xe0dfd8, lamps: 'square' });
  // box with ribs, roller door, name band
  K.box('paint', 0xe6e5de, 4.3, 2.4, 2.4, -0.35, 4.4, 0, 0.05);
  for (const s of [1, -1]) {
    for (let i = 0; i < 9; i++) K.box('metal', 0xb9bcbe, 0.05, 2.2, 0.02, -2.35 + i * 0.5, 4.4, s * 1.205);
    K.box('matte', 0x1d5a7a, 4.25, 0.5, 0.012, -0.35, 4.75, s * 1.216);
    for (let i = 0; i < 10; i++) K.box('matte', 0xf2f1ea, i % 4 === 2 ? 0.07 : 0.17, 0.26, 0.016, -1.7 + i * 0.29, 4.75, s * 1.218);
    // scissor arms with pins
    for (const [ax, bx] of [[-2.1, 1.3], [1.3, -2.1]] as const) {
      const w = s * (ax < bx ? 0.72 : 0.62);
      K.add('metal', 0xc79a1a, (() => { const L = Math.hypot(3.4, 2.05), g = new THREE.BoxGeometry(L, 0.16, 0.07); g.rotateZ(Math.atan2(2.05, bx - ax)); g.translate(-0.4, 2.12, w); return g; })());
    }
    K.cyl('metal', 0x55585a, 'z', 0.07, 0.3, -0.4, 2.12, s * 0.68, 10);
    K.bar('matte', 0x26282a, -2.45, 0.98, s * 0.68 - 0.08, 1.8, 1.1, s * 0.68 + 0.08);
    K.rod('metal', 0x44474a, [-2.2, 0.75, s * 1.1], [-2.2, 0.02, s * 1.25], 0.05, 8);
    K.cyl('metal', 0x44474a, 'y', 0.16, 0.04, -2.2, 0.02, s * 1.25, 10);
  }
  K.rod('metal', 0xb4b7ba, [-1.25, 0.76, 0], [-0.4, 2.12, 0], 0.07, 10);
  K.cyl('metal', 0x55585a, 'z', 0.05, 1.4, -0.4, 2.12, 0, 10);
  K.bar('matte', 0x1b1d1e, -1.35, 0.68, -0.45, -1.15, 0.8, 0.45);
  for (let i = 0; i < 12; i++) K.box('metal', 0x9fa2a5, 0.02, 0.16, 2.1, -2.51, 3.4 + i * 0.18, 0, 0.006);
  // loading platform over the cab
  K.box('metal', 0x6a6d70, 1.4, 0.08, 2.2, 2.5, 3.24, 0, 0.01);
  for (const s of [1, -1]) {
    K.rod('metal', 0xc79a1a, [1.85, 4.3, s * 1.05], [3.15, 4.3, s * 1.05], 0.02, 5);
    for (const px of [2.5, 3.15]) K.rod('metal', 0xc79a1a, [px, 3.28, s * 1.05], [px, 4.3, s * 1.05], 0.02, 5);
  }
  return K.build(parent);
}

/** Low pushback tractor: 3.6 × 2.4 × 1.1 m. */
export function pushback(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) {
  const K = new Kit({ dirt: [0.8, 0.45] }).place(x, y, z, ry);
  const Y = 0xd0a11d;
  const ring = (xx: number, h: number, w: number): P3[] => [[xx, 0.26, -w], [xx, h - 0.08, -w], [xx, h, -w + 0.1], [xx, h, w - 0.1], [xx, h - 0.08, w], [xx, 0.26, w]];
  K.loft('paint', Y, [ring(-1.8, 0.8, 1.1), ring(-1.7, 0.9, 1.18), ring(0.2, 0.92, 1.18), ring(0.4, 0.86, 1.18), ring(1.65, 0.8, 1.18), ring(1.8, 0.66, 1.08)], { caps: true, flip: true });
  // open cockpit with seat, wheel, roll bar
  K.box('matte', 0x111111, 0.9, 0.04, 0.9, 0.9, 0.86, 0.45, 0.01);
  K.box('matte', 0x262320, 0.45, 0.12, 0.5, 0.75, 0.93, 0.45, 0.04);
  K.box('matte', 0x262320, 0.1, 0.4, 0.48, 0.52, 1.1, 0.45, 0.04);
  { const g = new THREE.TorusGeometry(0.17, 0.014, 5, 16); g.rotateX(1.1); g.rotateY(Math.PI / 2); g.translate(1.18, 1.1, 0.45); K.add('matte', 0x0f0f0f, g); }
  for (let i = 0; i < 7; i++) K.box('matte', 0x111111, 0.7, 0.012, 0.03, -0.9, 0.925, -0.6 + i * 0.2);
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) K.box('matte', i % 2 ? 0x141414 : 0xe2b21f, 0.012, 0.16, 0.3, 1.8 + 0.01, 0.42, s * (0.18 + i * 0.16) * (i < 6 ? 1 : 1), 0, 0.5);
    K.cyl('lamp', 0xdadedd, 'x', 0.08, 0.05, 1.76, 0.66, s * 0.85, 14);
    K.box('lamp', 0x8c0f0b, 0.04, 0.1, 0.18, -1.81, 0.62, s * 0.85, 0.01);
    for (const wx of [-1.05, 1.05]) { K.cyl('matte', 0x090909, 'z', 0.42, 0.04, wx, 0.42, s * 1.165, 20); K.wheel(wx, 0.38, s * 1.12, 0.38, 0.22, s, 'truck', 0xc9c6bc); }
  }
  for (const e of [1, -1]) K.box('metal', 0x3a3c3e, 0.2, 0.14, 0.3, e * 1.88, 0.4, 0, 0.03);
  K.sphere('lamp', 0xc8700f, 0.07, -0.2, 0.98, -0.8, [1, 1.2, 1], 10);
  return K.build(parent);
}

/** Baggage tractor: 2 × 1.6 × 1.5 m with a canopy. */
export function baggageTractor(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) {
  const K = new Kit({ dirt: [0.7, 0.45] }).place(x, y, z, ry);
  const C = 0xcfa524;
  K.box('paint', C, 0.95, 0.5, 1.1, 0.5, 0.62, 0, 0.07);
  K.box('paint', C, 0.9, 0.34, 1.35, -0.5, 0.52, 0, 0.05);
  K.box('matte', 0x26231f, 0.4, 0.12, 1.0, -0.42, 0.76, 0, 0.04);
  K.box('matte', 0x26231f, 0.09, 0.36, 1.0, -0.66, 0.94, 0, 0.04);
  for (let i = 0; i < 6; i++) K.box('matte', 0x101010, 0.012, 0.03, 0.7, 0.985, 0.48 + i * 0.055, 0);
  for (const s of [1, -1]) {
    K.cyl('lamp', 0xdadedd, 'x', 0.075, 0.05, 0.98, 0.78, s * 0.42, 12);
    for (const px of [0.08, -0.85]) K.rod('metal', 0x2c2e30, [px, 0.6, s * 0.6], [px, 1.46, s * 0.6], 0.022, 5);
    K.wheel(0.62, 0.26, s * 0.58, 0.26, 0.18, s, 'truck', 0xbab7ad);
    K.wheel(-0.55, 0.32, s * 0.64, 0.32, 0.24, s, 'truck', 0xbab7ad);
  }
  K.box('paint', C, 1.2, 0.05, 1.45, -0.38, 1.48, 0, 0.02);
  { const g = new THREE.TorusGeometry(0.15, 0.013, 5, 14); g.rotateY(Math.PI / 2); g.rotateZ(0.5); g.translate(0.02, 1.0, 0); K.add('matte', 0x0f0f0f, g); }
  K.box('metal', 0x3a3c3e, 0.18, 0.1, 0.2, -1.02, 0.4, 0, 0.02);
  return K.build(parent);
}

const BAGS = [0x7a2420, 0x23384f, 0x2c2c2e, 0x6d6a5c, 0x4d5a3a, 0x8a6a3c, 0x3f2f4a];
/** Baggage cart: 2.8 × 1.5 m, deck at 0.55 m, with curtained frame ends and piled bags. */
export function baggageCart(parent: THREE.Object3D, x: number, y: number, z: number, loaded: boolean, seed: number) {
  const K = new Kit({ dirt: [0.6, 0.5] }).place(x, y, z, 0);
  K.box('metal', 0x6d7072, 2.8, 0.1, 1.5, 0, 0.5, 0, 0.015);
  K.box('matte', 0x2b2d2f, 2.5, 0.1, 0.5, 0, 0.4, 0);
  for (const s of [1, -1]) {
    for (const wx of [-1, 1]) K.wheel(wx, 0.2, s * 0.6, 0.2, 0.12, s, 'truck', 0xa9a69c);
    K.box('paint', 0xc9992a, 2.8, 0.05, 0.03, 0, 0.5, s * 0.755);
    for (const e of [1, -1]) K.rod('metal', 0x8d9092, [e * 1.36, 0.55, s * 0.7], [e * 1.36, 1.05, s * 0.7], 0.02, 5);
  }
  for (const e of [1, -1]) { K.rod('metal', 0x8d9092, [e * 1.36, 1.05, -0.7], [e * 1.36, 1.05, 0.7], 0.02, 5); K.rod('metal', 0x8d9092, [e * 1.36, 0.8, -0.7], [e * 1.36, 0.8, 0.7], 0.014, 5); }
  K.rod('metal', 0x3a3c3e, [1.4, 0.38, 0], [2.0, 0.34, 0], 0.03, 6);
  if (loaded) for (let k = 0; k < 7; k++) {
    const a = (seed * 7 + k * 5) % 7, w = 0.42 + ((seed + k * 3) % 4) * 0.05, h = 0.24 + ((seed + k) % 3) * 0.06, top = k > 3;
    const bx = -0.95 + (k % 4) * 0.62 + (top ? 0.3 : 0), by = 0.55 + (top ? 0.34 : 0) + h / 2, bz = (k % 2 ? 0.16 : -0.14);
    const ry = ((seed + k * 11) % 9) * 0.05 - 0.2;
    K.box('matte', BAGS[a], w, h, 0.72, bx, by, bz, 0.06, 0, ry);
    K.box('matte', 0x101010, w * 0.5, 0.03, 0.05, bx, by + h / 2 + 0.01, bz, 0.01, 0, ry);
    for (const dz of [-0.2, 0.2]) K.box('matte', 0x15130f, w + 0.012, h + 0.012, 0.035, bx + Math.sin(ry) * dz, by, bz + Math.cos(ry) * dz, 0, 0, ry);
  }
  return K.build(parent);
}

/** Aircraft cargo container: contoured aluminium box with a curtain door, 1.6 × 1.62 × 1.56 m. */
export function uld(parent: THREE.Object3D, x: number, y: number, z: number, seed: number) {
  const K = new Kit({ dirt: [0.5, 0.4] }).place(x, y, z, seed % 2 ? Math.PI : 0);
  const c = 0xb4b8ba;
  K.plate('metal', c, [[-0.78, 0.1], [0.5, 0.1], [0.8, 0.45], [0.8, 1.6], [-0.78, 1.6]], -0.77, 0.77, 0.015);
  for (const zz of [-0.775, 0.775]) for (const [a, b] of [[[-0.78, 0.12], [0.5, 0.12]], [[0.5, 0.12], [0.79, 0.46]], [[0.79, 0.46], [0.79, 1.59]], [[0.79, 1.59], [-0.77, 1.59]], [[-0.77, 1.59], [-0.77, 0.12]], [[-0.3, 0.12], [-0.3, 1.59]], [[0.25, 0.12], [0.25, 1.59]]] as [P2, P2][]) K.rod('metal', 0x8b8f92, [a[0], a[1], zz], [b[0], b[1], zz], 0.022, 5);
  K.box('matte', seed % 3 ? 0x23486b : 0x5e6a45, 0.02, 1.36, 1.36, -0.79, 0.84, 0, 0.005);
  for (let i = 0; i < 4; i++) K.box('matte', 0x15130f, 0.03, 0.04, 1.38, -0.8, 0.35 + i * 0.33, 0);
  K.box('metal', 0x5a5d5f, 1.6, 0.08, 1.56, 0, 0.05, 0, 0.01);
  for (const s of [1, -1]) K.box('matte', 0xe8e6da, 0.34, 0.2, 0.006, 0.52, 1.36, s * 0.782);
  return K.build(parent);
}

/** Counterbalance forklift with its forks along +x: body 2.5 × 1.4 × 1.7 m, mast ahead of it. */
export function forklift(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) {
  const K = new Kit({ dirt: [0.6, 0.45] }).place(x, y, z, ry);
  const C = 0xc8791e;
  K.box('paint', C, 1.5, 0.42, 1.05, -0.15, 0.5, 0, 0.06);
  K.loft('paint', 0x2a2c2e, [[-1.22, 0.3, 0.46], [-1.18, 0.36, 0.5], [-0.8, 0.98, 0.52], [-0.55, 1.0, 0.5]].map(([xx, h, w]) => [[xx, 0.24, -w], [xx, h + 0.0, -w], [xx, h + 0.04, -w + 0.08], [xx, h + 0.04, w - 0.08], [xx, h, w], [xx, 0.24, w]] as P3[]), { caps: true, flip: true });
  K.box('matte', 0x1d1b19, 0.48, 0.12, 0.5, -0.25, 0.98, 0, 0.04);
  K.box('matte', 0x1d1b19, 0.1, 0.42, 0.46, -0.5, 1.2, 0, 0.04, 0, 0, 0.12);
  K.cyl('metal', 0x9aa0a4, 'z', 0.16, 0.75, -0.95, 1.18, 0, 14);
  K.rod('metal', 0x222222, [0.42, 0.7, 0], [0.22, 1.12, 0], 0.025, 6);
  { const g = new THREE.TorusGeometry(0.15, 0.013, 5, 14); g.rotateX(Math.PI / 2); g.rotateZ(-0.5); g.translate(0.2, 1.14, 0); K.add('matte', 0x0f0f0f, g); }
  for (const s of [1, -1]) {
    // overhead guard, mast rails, chains, forks
    K.pipe('metal', 0x1f2123, [[0.5, 0.7, s * 0.46], [0.3, 1.95, s * 0.46], [0.15, 2.05, s * 0.46], [-0.75, 2.05, s * 0.46], [-0.9, 1.95, s * 0.46], [-0.95, 0.9, s * 0.46]], 0.03, 6, 22);
    K.bar('metal', 0x2f3133, 0.72, 0.1, s * 0.36 - 0.05, 0.84, 2.2, s * 0.36 + 0.05);
    K.bar('metal', 0x47494b, 0.75, 0.2, s * 0.27 - 0.035, 0.85, 2.05, s * 0.27 + 0.035);
    K.rod('metal', 0x8b8e90, [0.8, 0.3, s * 0.12], [0.8, 2.0, s * 0.12], 0.018, 5);
    K.box('metal', 0x55585a, 0.05, 0.5, 0.11, 0.93, 0.34, s * 0.26);
    K.plate('metal', 0x55585a, [[0.92, 0.08], [1.95, 0.1], [1.95, 0.112], [0.92, 0.14]], s * 0.26 - 0.055, s * 0.26 + 0.055, 0);
    K.cyl('lamp', 0xdadedd, 'x', 0.06, 0.05, 0.42, 1.6, s * 0.5, 10);
    K.wheel(0.45, 0.33, s * 0.55, 0.33, 0.22, s, 'truck', 0xc9c6bc);
    K.wheel(-0.85, 0.25, s * 0.5, 0.25, 0.18, s, 'truck', 0xc9c6bc);
  }
  for (let i = 0; i < 6; i++) K.rod('metal', 0x1f2123, [0.12 - i * 0.17, 2.06, -0.46], [0.12 - i * 0.17, 2.06, 0.46], 0.014, 4);
  for (const yy of [0.35, 0.58]) K.bar('metal', 0x3a3c3e, 0.87, yy, -0.5, 0.92, yy + 0.1, 0.5);
  for (const yy of [0.6, 1.4, 2.12]) K.bar('metal', 0x2f3133, 0.72, yy, -0.4, 0.78, yy + 0.08, 0.4);
  return K.build(parent);
}

/** Cab of the passenger-stairs truck: 2.6 m long, 1.9 m wide, 2.1 m high. */
export function stairCab(parent: THREE.Object3D, x: number, y: number, z: number, ry: number) {
  const K = new Kit({ dirt: [0.9, 0.4] }).place(x, y, z, ry);
  cab(K, { x0: -1.25, x1: 1.15, hz: 0.92, y0: 0.55, y1: 2.05, belt: 1.18, color: 0xd9d8d0, lamps: 'square', rake: 0.3 });
  for (const s of [1, -1]) for (const wx of [0.72, -0.8]) { K.cyl('matte', 0x090909, 'z', 0.39, 0.03, wx, 0.44, s * 0.925, 18); K.wheel(wx, 0.34, s * 0.85, 0.34, 0.2, s, 'truck', 0x9a9d9f); }
  K.bar('matte', 0x1b1d1e, -1.2, 0.34, -0.7, 1.1, 0.6, 0.7);
  for (let i = 0; i < 9; i++) K.box('matte', i % 2 ? 0x141414 : 0xe2b21f, 0.012, 0.16, 0.2, -1.255, 0.72, -0.8 + i * 0.2, 0, 0.5);
  return K.build(parent);
}

/** Towed ground power unit: 2.4 × 1.4 × 1.3 m. */
export function powerUnit(parent: THREE.Object3D, x: number, y: number, z: number) {
  const K = new Kit({ dirt: [0.6, 0.4] }).place(x, y, z, 0), C = 0x3f6f8c;
  K.box('paint', C, 2.1, 0.85, 1.2, -0.05, 0.83, 0, 0.06);
  K.box('matte', 0x202224, 2.2, 0.12, 1.1, -0.05, 0.36, 0, 0.02);
  for (const s of [1, -1]) {
    for (let i = 0; i < 8; i++) K.box('matte', 0x0f1112, 0.7, 0.03, 0.012, -0.55, 0.56 + i * 0.07, s * 0.603, 0);
    K.box('matte', 0x25282a, 0.6, 0.45, 0.014, 0.5, 0.9, s * 0.603, 0);
    for (let i = 0; i < 4; i++) K.cyl('lamp', [0xb01410, 0x1a9a30, 0xb8620f, 0xdfe2dd][i], 'z', 0.025, 0.02, 0.32 + i * 0.12, 1.02, s * 0.612, 8);
    for (const wx of [-0.75, 0.7]) K.wheel(wx, 0.24, s * 0.56, 0.24, 0.15, s, 'truck', 0xc9c6bc);
  }
  K.pipe('matte', 0x141414, [[0.3, 0.6, 0.62], [0.5, 0.25, 0.85], [1.0, 0.06, 1.1], [1.9, 0.05, 1.5], [2.6, 0.05, 1.0]], 0.045, 7, 26);
  K.rod('metal', 0x3a3c3e, [1.05, 0.36, 0], [1.75, 0.3, 0], 0.035, 6);
  K.pipe('metal', 0x3a322b, [[-0.8, 1.2, 0.3], [-0.8, 1.42, 0.3], [-0.95, 1.5, 0.3]], 0.04, 8);
  return K.build(parent);
}

/** A bare jet engine on a wheeled workshop stand. */
export function engineStand(parent: THREE.Object3D, x: number, y: number, z: number) {
  const K = new Kit({}).place(x, y, z, Math.PI / 2);
  turbofan(K, 0.2, 0.98, 0, 0.7, true);
  for (const s of [1, -1]) {
    K.bar('paint', 0xc79a1a, -1.2, 0.16, s * 0.72 - 0.05, 1.3, 0.26, s * 0.72 + 0.05);
    for (const px of [-0.7, 0.9]) { K.rod('paint', 0xc79a1a, [px, 0.22, s * 0.72], [px, 0.98, s * 0.66], 0.045, 8); K.cyl('metal', 0x44474a, 'z', 0.06, 0.2, px, 0.98, s * 0.62, 10); }
    for (const px of [-1.1, 1.2]) K.wheel(px, 0.1, s * 0.72, 0.1, 0.06, s, 'steel', 0x77797b);
  }
  for (const px of [-1.0, 1.15]) K.bar('paint', 0xc79a1a, px - 0.05, 0.16, -0.72, px + 0.05, 0.26, 0.72);
  return K.build(parent);
}
