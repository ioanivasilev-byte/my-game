import * as THREE from 'three';
import { Kit, type P3 } from './VehicleKit';

/** Deck equipment for the freighter and the tug. Visuals only; PortMap owns the collision. */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const WHITE = 0xd9d8d1, BUFF = 0xb98f3e, STEEL = 0x4a4f52;

/** Steel cap, stanchions and rubbing strake along the top edge of a hull. */
export function hullTrim(parent: THREE.Object3D, line: [number, number][], y: number, o: { cap?: number; strake?: number; strakeR?: number; closed?: boolean; color?: number }) {
  const K = new Kit({}), pts = o.closed ? [...line, line[0]] : line;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    if (o.cap !== undefined) K.rod('paint', o.color ?? 0x8d2f26, [ax, y + o.cap, az], [bx, y + o.cap, bz], 0.075, 8);
    if (o.strake !== undefined) K.rod('matte', 0x15171a, [ax, y + o.strake, az], [bx, y + o.strake, bz], o.strakeR ?? 0.12, 8);
  }
  K.build(parent);
}

/** Hatch cover: coaming with brackets, folding steel panels, cleats and a tarpaulin edge. */
export function hatchCover(parent: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, y: number, h: number) {
  const K = new Kit({ dirt: [y + 0.6, 0.4, 0x5a3a26] }), C = 0x5c4a3e, n = 5, w = (x1 - x0) / n;
  K.bar('paint', 0x6b3327, x0 + 0.12, y, z0 + 0.12, x1 - 0.12, y + h - 0.26, z1 - 0.12);
  for (let i = 0; i < n; i++) {
    K.bar('paint', C, x0 + i * w + 0.02, y + h - 0.26, z0, x0 + (i + 1) * w - 0.02, y + h, z1, 0.03);
    K.bar('paint', 0x4d3f36, x0 + (i + 0.5) * w - 0.05, y + h, z0 + 0.3, x0 + (i + 0.5) * w + 0.05, y + h + 0.04, z1 - 0.3);
    for (const z of [z0 - 0.02, z1 + 0.02]) for (const d of [0.25, 0.75]) K.box('metal', 0x7a7064, 0.07, 0.24, 0.06, x0 + (i + d) * w, y + h - 0.3, z, 0.015);
  }
  for (let i = 0; i <= 9; i++) for (const s of [0, 1]) K.box('paint', 0x5a2c22, 0.05, h - 0.3, 0.12, lerp(x0 + 0.3, x1 - 0.3, i / 9), y + (h - 0.3) / 2, s ? z1 - 0.07 : z0 + 0.07);
  for (let i = 0; i <= 7; i++) for (const s of [0, 1]) K.box('paint', 0x5a2c22, 0.12, h - 0.3, 0.05, s ? x1 - 0.07 : x0 + 0.07, y + (h - 0.3) / 2, lerp(z0 + 0.3, z1 - 0.3, i / 7));
  K.build(parent);
}

/** Streamlined funnel with company bands, louvres, ladder and exhaust pipes. Footprint x0..x1 × z0..z1. */
export function funnel(parent: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color = 0x9c2a22) {
  const K = new Kit({}), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, a = (x1 - x0) / 2, b = (z1 - z0) / 2, H = y1 - y0;
  const ring = (y: number, k: number, dx: number): P3[] => Array.from({ length: 22 }, (_, i) => { const t = (i / 22) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [cx + dx + Math.sign(c) * Math.abs(c) ** 0.75 * a * k, y, cz + Math.sign(s) * Math.abs(s) ** 0.75 * b * k]; });
  const ts = [0, 0.3, 0.55, 0.56, 0.78, 0.79, 0.9, 1];
  K.loft('paint', color, ts.map((t) => ring(y0 + H * t, 1 - t * 0.08, -t * a * 0.12)), { caps: true, tint: (_x, y) => { const t = (y - y0) / H; return t > 0.555 && t < 0.785 ? 0xd9d2bd : t > 0.89 ? 0x1c1c1d : color; } });
  K.loft('metal', 0x2a2a2a, [ring(y1 - 0.02, 0.97, -a * 0.12), ring(y1 + 0.06, 0.97, -a * 0.12)], { caps: true });
  for (const [dx, dz, r] of [[-0.3, 0.2, 0.17], [-0.3, -0.25, 0.13], [0.25, 0, 0.1]]) K.lathe('metal', 0x2c2724, 'y', [[y1, r], [y1 + 0.55, r], [y1 + 0.55, r * 0.8], [y1 + 0.3, r * 0.78]], cx + dx * a, 0, cz + dz * b * 2, 12, true);
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) K.box('matte', 0x141414, a * 0.8, 0.03, 0.02, cx, y0 + H * 0.2 + i * 0.07, cz + s * b * 0.985);
  for (let i = 0; i < H / 0.3 - 1; i++) K.rod('metal', 0x8d8d86, [x0 + 0.02 - 0.06, y0 + 0.2 + i * 0.3, cz - 0.17], [x0 - 0.04, y0 + 0.2 + i * 0.3, cz + 0.17], 0.012, 4);
  K.build(parent);
}

/** Cargo mast with crosstrees, two derrick booms and winches. */
export function cargoMast(parent: THREE.Object3D, x: number, z: number, y: number, h: number, booms: P3[]) {
  const K = new Kit({ dirt: [y + 1.5, 0.35, 0x5a3a26] });
  K.lathe('paint', BUFF, 'y', [[y, 0.34], [y + 0.3, 0.24], [y + h * 0.6, 0.2], [y + h - 0.1, 0.13], [y + h, 0.001]], x, 0, z, 14);
  K.box('paint', BUFF, 0.3, 0.22, 3.4, x, y + h * 0.72, z, 0.05);
  K.box('metal', STEEL, 1.1, 0.05, 1.1, x, y + h * 0.5, z, 0);
  for (let i = 0; i < h / 0.32 - 1; i++) K.rod('metal', 0x8d8d86, [x + 0.27, y + 0.3 + i * 0.32, z - 0.16], [x + 0.27, y + 0.3 + i * 0.32, z + 0.16], 0.012, 4);
  for (const s of [1, -1]) K.rod('metal', 0x8d8d86, [x + 0.27, y, z + s * 0.16], [x + 0.27, y + h - 0.5, z + s * 0.16], 0.014, 4);
  for (const e of booms) {
    const d = Math.sign(e[0] - x), heel: P3 = [x + d * 0.4, y + 1.7, z];
    K.rod('paint', BUFF, heel, e, 0.12, 10);
    K.cyl('metal', STEEL, 'z', 0.12, 0.3, heel[0], heel[1], heel[2], 10);
    for (const s of [1, -1]) K.rod('matte', 0x1a1a1a, [x, y + h * 0.72, z + s * 1.6], e, 0.02, 4);
    K.rod('matte', 0x1a1a1a, e, [e[0], e[1] - 2.2, e[2]], 0.02, 4);
    K.box('metal', BUFF, 0.18, 0.34, 0.12, e[0], e[1] - 2.35, e[2], 0.05);
    K.pipe('metal', 0x3a3a3a, [[e[0], e[1] - 2.5, e[2]], [e[0] + 0.12, e[1] - 2.7, e[2]], [e[0], e[1] - 2.82, e[2]], [e[0] - 0.1, e[1] - 2.72, e[2]]], 0.03, 6);
    // winch at the foot
    winchAt(K, x + d * 1.3, y, z + 1.4);
  }
  K.build(parent);
}

function winchAt(K: Kit, x: number, y: number, z: number, s = 1) {
  K.box('matte', 0x2d3032, 1.1 * s, 0.12, 0.8 * s, x, y + 0.06, z, 0.02);
  K.cyl('matte', 0x6a5a42, 'x', 0.2 * s, 0.55 * s, x, y + 0.42 * s, z, 16);
  for (const d of [-0.3, 0.3]) K.cyl('paint', 0x2f5a48, 'x', 0.33 * s, 0.05, x + d * s, y + 0.42 * s, z, 18);
  for (const d of [-0.42, 0.42]) K.box('paint', 0x2f5a48, 0.07, 0.55 * s, 0.3 * s, x + d * s, y + 0.3 * s, z, 0.02);
  K.cyl('metal', 0x7f8486, 'x', 0.13 * s, 0.2 * s, x + 0.6 * s, y + 0.42 * s, z, 12);
}

/** Twin mooring posts on a base plate, with turns of rope. */
export function bitts(parent: THREE.Object3D, at: [number, number, number][], along: 'x' | 'z' = 'x') {
  const K = new Kit({});
  for (const [x, y, z] of at) {
    K.box('metal', 0x2d3032, along === 'x' ? 1.1 : 0.4, 0.06, along === 'x' ? 0.4 : 1.1, x, y + 0.03, z, 0.01);
    for (const s of [1, -1]) {
      const px = x + (along === 'x' ? s * 0.32 : 0), pz = z + (along === 'z' ? s * 0.32 : 0);
      K.lathe('metal', 0x33373a, 'y', [[y, 0.12], [y + 0.5, 0.12], [y + 0.52, 0.17], [y + 0.58, 0.17], [y + 0.6, 0.001]], px, 0, pz, 14);
      for (let i = 0; i < 3; i++) K.cyl('matte', 0x9a8a66, 'y', 0.15, 0.05, px, y + 0.16 + i * 0.06, pz, 12);
    }
  }
  K.build(parent);
}

/** Mooring lines sagging from the ship to the quay. */
export function mooring(parent: THREE.Object3D, lines: [P3, P3][]) {
  const K = new Kit({});
  for (const [a, b] of lines) K.pipe('matte', 0x8f8060, Array.from({ length: 7 }, (_, i): P3 => { const t = i / 6; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * 0.5, lerp(a[2], b[2], t)]; }), 0.045, 6, 14);
  K.build(parent);
}

/** Anchor windlass, chains to the hawse pipes and a stockless anchor on each bow. */
export function anchorGear(parent: THREE.Object3D, x: number, y: number, zc: number, hawse: P3[]) {
  const K = new Kit({ dirt: [y + 0.4, 0.4, 0x5a3a26] });
  winchAt(K, x, y, zc, 1.4);
  for (const h of hawse) {
    const s = Math.sign(h[2] - zc), a: P3 = [x + 0.5, y + 0.5, zc + s * 0.5], b: P3 = [h[0] - 0.6, y + 0.12, h[2] - s * 0.8];
    const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.16);
    for (let i = 0; i <= n; i++) { const t = i / n; K.box('metal', 0x4a4038, 0.17, i % 2 ? 0.03 : 0.1, i % 2 ? 0.1 : 0.03, lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), 0.012, 0, -Math.atan2(b[2] - a[2], b[0] - a[0])); }
    K.cyl('metal', 0x33373a, 'y', 0.24, 0.12, b[0], y + 0.05, b[2], 14);
    // hawse ring and the anchor hanging against the plates
    const z = h[2] + s * 0.14, yy = h[1];
    K.cyl('metal', 0x2b2e30, 'z', 0.3, 0.14, h[0], yy, z, 16);
    K.box('metal', 0x3a3532, 0.16, 1.15, 0.14, h[0], yy - 0.55, z + s * 0.12, 0.04);
    K.box('metal', 0x3a3532, 0.95, 0.26, 0.26, h[0], yy - 1.12, z + s * 0.12, 0.07);
    for (const d of [1, -1]) K.plate('metal', 0x3a3532, [[h[0] + d * 0.28, yy - 1.15], [h[0] + d * 0.56, yy - 1.15], [h[0] + d * 0.52, yy - 0.5], [h[0] + d * 0.42, yy - 0.42]].map(([p, q]): [number, number] => [p, q]), z + s * 0.12 - 0.06, z + s * 0.12 + 0.06, 0.015);
  }
  K.build(parent);
}

/** Mushroom and cowl ventilators. */
export function vents(parent: THREE.Object3D, at: [number, number, number, number?][]) {
  const K = new Kit({});
  for (const [x, y, z, ry = 0] of at) {
    K.at.makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry));
    K.lathe('paint', WHITE, 'y', [[0, 0.24], [0.06, 0.18], [0.85, 0.18]], 0, 0, 0, 14);
    K.pipe('paint', WHITE, [[0, 0.8, 0], [0, 1.02, 0], [0.1, 1.2, 0], [0.26, 1.24, 0]], 0.19, 14, 10);
    K.lathe('paint', WHITE, 'x', [[0.2, 0.2], [0.34, 0.34], [0.38, 0.35]], 0, 1.24, 0, 16);
    K.lathe('matte', 0x5a1512, 'x', [[-0.36, 0.33], [-0.22, 0.19], [-0.2, 0.001]], 0, 1.24, 0, 16);
    K.cyl('matte', 0x100606, 'x', 0.3, 0.02, 0.3, 1.24, 0, 16);
  }
  K.build(parent);
}

/** Fittings on a superstructure wall: portholes, lamps, life rings, all facing along ±x or ±z. */
export function wallFittings(parent: THREE.Object3D, items: { kind: 'port' | 'lamp' | 'ring' | 'pipe'; x: number; y: number; z: number; face: 'x+' | 'x-' | 'z+' | 'z-'; h?: number }[]) {
  const K = new Kit({});
  for (const o of items) {
    K.at.makeTranslation(o.x, o.y, o.z).multiply(new THREE.Matrix4().makeRotationY({ 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 }[o.face]));
    if (o.kind === 'port') {
      K.lathe('metal', 0xa08a52, 'z', [[0, 0.24], [0.04, 0.24], [0.05, 0.2], [0.02, 0.19]], 0, 0, 0, 20);
      K.cyl('lamp', 0x121c20, 'z', 0.195, 0.02, 0, 0, 0.015, 20);
      for (let i = 0; i < 6; i++) K.sphere('metal', 0x8a7646, 0.018, Math.cos(i * 1.047) * 0.22, Math.sin(i * 1.047) * 0.22, 0.045, [1, 1, 0.6], 6);
      K.pipe('paint', WHITE, [[-0.27, 0.12, 0.01], [-0.18, 0.26, 0.05], [0, 0.31, 0.06], [0.18, 0.26, 0.05], [0.27, 0.12, 0.01]], 0.012, 4, 12);
    } else if (o.kind === 'lamp') {
      K.box('metal', 0x55595b, 0.12, 0.12, 0.05, 0, 0, 0.02, 0.01);
      K.sphere('lamp', 0xd8d3b8, 0.075, 0, -0.02, 0.1, [1, 1.2, 1], 10);
      for (const d of [-0.06, 0.06]) K.pipe('metal', 0x55595b, [[d, 0.06, 0.04], [d, 0.03, 0.18], [d, -0.14, 0.12]], 0.007, 4, 8);
    } else if (o.kind === 'ring') {
      const g = new THREE.TorusGeometry(0.28, 0.065, 8, 24);
      g.translate(0, 0, 0.08);
      K.add('matte', 0xc8511c, g, (x, y) => (Math.abs(Math.sin(2 * Math.atan2(y, x))) < 0.45 ? 0xe4e2da : 0xc8511c));
    } else K.rod('paint', 0xb5b4ad, [0, 0, 0.06], [0, o.h ?? 2, 0.06], 0.04, 6);
  }
  K.build(parent);
}

/** Enclosed lifeboat in gravity davits; `side` (±1) is outboard along z. */
export function lifeboat(parent: THREE.Object3D, x: number, y: number, z: number, side: number) {
  const K = new Kit({}), O = 0xcf5a1c, L = 3.3;
  const ring = (t: number, k: number): P3[] => {
    const w = 1.1 * k, sheer = 0.28 * (2 * t - 1) ** 2, yk = y - 0.85 + 0.3 * (2 * t - 1) ** 4;
    return ([[0, yk], [0.55, yk + 0.18], [0.95, yk + 0.55], [1, y + sheer], [1.03, y + 0.06 + sheer], [0.92, y + 0.14 + sheer], [0.82, y + 0.55 + sheer * 0.6], [0.5, y + 0.82 + sheer * 0.4], [0, y + 0.88 + sheer * 0.4], [-0.5, y + 0.82 + sheer * 0.4], [-0.82, y + 0.55 + sheer * 0.6], [-0.92, y + 0.14 + sheer], [-1.03, y + 0.06 + sheer], [-1, y + sheer], [-0.95, yk + 0.55], [-0.55, yk + 0.18]] as const).map(([p, q]) => [x + lerp(-L, L, t), q, z + p * w]);
  };
  const ts = [0, 0.04, 0.14, 0.32, 0.5, 0.68, 0.86, 0.96, 1], ks = [0.08, 0.4, 0.75, 0.97, 1, 0.97, 0.75, 0.4, 0.08];
  K.loft('paint', O, ts.map((t, i) => ring(t, ks[i])), { caps: true, flip: true, tint: (_x, yy) => (yy > y + 0.1 ? 0xd77a3a : O) });
  for (const s of [1, -1]) {
    for (let i = 0; i < 5; i++) K.box('lamp', 0x141c20, 0.34, 0.17, 0.03, x - 1.5 + i * 0.75, y + 0.38, z + s * 0.985, 0.01, s * -0.35);
    K.pipe('matte', 0xe4e2da, Array.from({ length: 13 }, (_, i): P3 => [x - 2.4 + i * 0.4, y - 0.12 - (i % 2) * 0.16, z + s * 1.08]), 0.018, 4, 36);
    K.box('matte', 0xe4e2da, 1.3, 0.18, 0.012, x, y - 0.32, z + s * 1.06, 0, s * 0.2);
  }
  K.box('paint', 0xd77a3a, 0.9, 0.34, 0.8, x + 1.4, y + 0.98, z, 0.08);
  K.box('lamp', 0x141c20, 0.02, 0.18, 0.6, x + 1.86, y + 1.0, z, 0.005);
  // davits: curved arms, falls, blocks and cradle feet
  for (const dx of [-2.2, 2.2]) {
    const X = x + dx, zi = z - side * 1.75;
    K.pipe('paint', WHITE, [[X, y - 1.7, zi], [X, y - 0.2, zi], [X, y + 1.1, zi + side * 0.25], [X, y + 1.85, zi + side * 0.95], [X, y + 1.95, z]], 0.11, 8, 18);
    K.rod('metal', 0x55595b, [X, y - 1.5, zi + side * 0.5], [X, y + 0.7, zi + side * 0.1], 0.05, 6);
    K.box('metal', 0x33373a, 0.14, 0.24, 0.14, X, y + 1.72, z, 0.03);
    K.rod('matte', 0x1a1a1a, [X, y + 1.65, z], [X, y + 0.6, z], 0.02, 5);
    K.box('paint', WHITE, 0.5, 0.12, 0.5, X, y - 1.68, zi, 0.02);
  }
  K.build(parent);
}

/** Signal mast: platform with a rail, scanner on its gearbox, domes, yard with halyards, horn, lamps. */
export function radarMast(parent: THREE.Object3D, x: number, y: number, z: number, h = 4) {
  const K = new Kit({}), p = y + h * 0.7;
  K.lathe('paint', WHITE, 'y', [[y, 0.2], [y + 0.1, 0.15], [y + h, 0.09], [y + h + 0.05, 0.001]], x, 0, z, 12);
  for (const s of [1, -1]) K.rod('paint', WHITE, [x - 0.9, y, z + s * 0.6], [x, y + h * 0.62, z], 0.05, 6);
  K.box('metal', 0x7d8285, 1.3, 0.05, 1.3, x + 0.2, p, z, 0);
  for (const [a, b] of [[-0.45, -0.65], [0.85, -0.65], [0.85, 0.65], [-0.45, 0.65]]) K.rod('metal', 0xb5b4ad, [x + a, p, z + b], [x + a, p + 0.55, z + b], 0.016, 5);
  for (const s of [1, -1]) K.rod('metal', 0xb5b4ad, [x - 0.45, p + 0.55, z + s * 0.65], [x + 0.85, p + 0.55, z + s * 0.65], 0.016, 5);
  K.rod('metal', 0xb5b4ad, [x + 0.85, p + 0.55, z - 0.65], [x + 0.85, p + 0.55, z + 0.65], 0.016, 5);
  K.cyl('paint', WHITE, 'y', 0.16, 0.32, x + 0.45, p + 0.18, z, 12);
  K.box('paint', WHITE, 0.16, 0.17, 2.2, x + 0.45, p + 0.42, z, 0.06, 0, 0.7);
  K.sphere('paint', WHITE, 0.3, x, y + h + 0.3, z, [1, 1, 1], 14);
  K.rod('paint', WHITE, [x, y + h * 0.88, z - 1.3], [x, y + h * 0.88, z + 1.3], 0.035, 6);
  for (const s of [1, -1]) {
    K.rod('matte', 0x1a1a1a, [x, y + h * 0.88, z + s * 1.25], [x - 0.6, y + 0.1, z + s * 1.25], 0.008, 4);
    K.rod('metal', 0xb5b4ad, [x, y + h * 0.88, z + s * 1.1], [x, y + h + 1.1, z + s * 1.1], 0.012, 4);
    K.box('matte', 0x111111, 0.2, 0.16, 0.05, x + 0.1, p - 0.12, z + s * 0.72, 0.01);
    K.sphere('glow', s > 0 ? 0x20ff40 : 0xff2010, 0.06, x + 0.16, p - 0.12, z + s * 0.78, [1, 1, 1], 8);
  }
  K.lathe('metal', 0xa08a52, 'x', [[0.1, 0.05], [0.4, 0.07], [0.62, 0.17]], x, p - 0.25, z, 14);
  K.build(parent);
}

/** After-deck gear of the tug: towing bitt, winch, tow hook and a coil of hawser. */
export function tugGear(parent: THREE.Object3D, bitt: [number, number], winch: [number, number], y: number) {
  const K = new Kit({ dirt: [y + 0.5, 0.4, 0x5a3a26] });
  const [bx, bz] = bitt;
  for (const s of [1, -1]) K.cyl('metal', 0x33373a, 'y', 0.13, 0.8, bx + s * 0.17 * 1.2, y + 0.4, bz, 14);
  K.cyl('metal', 0x33373a, 'x', 0.09, 0.95, bx, y + 0.58, bz, 12);
  for (let i = 0; i < 5; i++) { const g = new THREE.TorusGeometry(0.34 - (i % 2) * 0.05, 0.045, 6, 20); g.rotateX(Math.PI / 2); g.translate(bx + 0.1, y + 0.05 + i * 0.075, bz - 1.0); K.add('matte', 0x9a8a66, g); }
  K.at.makeTranslation(winch[0], y, winch[1]).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  winchAt(K, 0, 0, 0, 1.05);
  K.build(parent);
}
