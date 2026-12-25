import * as THREE from 'three';
import { Kit, type P2, type P3, type VMat } from '../world/VehicleKit';

/** Aircraft models: attack helicopter, strike jet, light aeroplane and the parts the airliner is built from. */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A surface patch turned so that its front faces `out`. */
function patch(K: Kit, m: VMat, c: number, nu: number, nv: number, f: (u: number, v: number) => P3, out: P3, tint?: (x: number, y: number, z: number) => number) {
  const p = f(0.45, 0.45), a = f(0.55, 0.45), b = f(0.45, 0.55);
  const n = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).cross(new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2]));
  K.grid(m, c, nu, nv, f, { flip: n.dot(new THREE.Vector3(...out)) < 0, tint });
}

interface Foil {
  /** Leading and trailing edge at the root, then at the tip. */
  a: P3;
  b: P3;
  c: P3;
  d: P3;
  /** Thickness at root and tip. */
  t0: number;
  t1: number;
  /** Direction of the upper side. */
  up: P3;
  tint?: (x: number, y: number, z: number) => number;
  nv?: number;
  /** 0 = symmetric section, 1 = flat top with all the thickness below. */
  flat?: number;
}

/** Wing with a rounded nose and a sharp trailing edge, closed at the tip. */
export function foil(K: Kit, m: VMat, color: number, o: Foil) {
  const half = (t: number) => 2.6 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4) * 1.28;
  const at = (t: number, v: number, s: number): P3 => {
    const le = mix(o.a, o.c, v), te = mix(o.b, o.d, v), p = mix(le, te, t), th = lerp(o.t0, o.t1, v), k = half(t) * th;
    const h = o.flat ? (s > 0 ? k * (1 - o.flat) - (1 - Math.min(1, half(t) * 2.6)) * th * 0.35 * o.flat : -k * (1 + o.flat)) : s * k;
    return [p[0] + o.up[0] * h, p[1] + o.up[1] * h, p[2] + o.up[2] * h];
  };
  const down: P3 = [-o.up[0], -o.up[1], -o.up[2]], nv = o.nv ?? 3;
  patch(K, m, color, 10, nv, (u, v) => at(u * u, v, 1), o.up, o.tint);
  patch(K, m, color, 10, nv, (u, v) => at(u * u, v, -1), down, o.tint);
  const tip = mix(o.c, o.d, 0.5), root = mix(o.a, o.b, 0.5);
  patch(K, m, color, 8, 1, (u, v) => at(u * u, 1, v * 2 - 1), [tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]], o.tint);
}

/** Squared-off oval section at station z (from the top round to the right, for lofts running toward +z). */
const oval = (z: number, y: number, w: number, h: number, e = 0.8, n = 18): P3[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    return [Math.sign(s) * Math.abs(s) ** e * w, y + Math.sign(c) * Math.abs(c) ** e * h, z];
  });

const OLIVE = 0x4a513e, OLIVE2 = 0x39402f;
const camo = (x: number, y: number, z: number) => (Math.sin(z * 1.35 + y * 1.1) + Math.sin(x * 2.1 - z * 0.7 + 1.3) > 0.5 ? OLIVE2 : OLIVE);

/** The helicopter's fixed airframe, nose toward −z. The boom can be left out or built on its own (for wrecks). */
export function airframe(K: Kit, o: { scale?: number; boom?: boolean | 'only' } = {}) {
  const base = K.at.clone();
  if (o.scale) K.at.scale(new THREE.Vector3(o.scale, o.scale, o.scale));
  if (o.boom !== 'only') {
    // hull, lower at the front where the stepped canopy sits
    K.loft('paint', OLIVE, [
      oval(-3.35, -0.25, 0.1, 0.1), oval(-3.25, -0.25, 0.3, 0.26), oval(-2.9, -0.24, 0.47, 0.42), oval(-2.3, -0.2, 0.58, 0.55), oval(-1.4, -0.1, 0.66, 0.68),
      oval(-0.6, 0.02, 0.72, 0.84), oval(0.6, 0.04, 0.74, 0.86), oval(1.8, 0.1, 0.68, 0.76), oval(2.7, 0.2, 0.52, 0.55), oval(3.2, 0.25, 0.4, 0.42),
    ], { caps: true, tint: camo });
    // stepped tandem canopy: two bubbles of flat panes with frames
    for (const [z0, z1, y0, h, w] of [[-2.75, -1.45, 0.1, 0.62, 0.45], [-1.55, -0.25, 0.36, 0.74, 0.5]] as const) {
      const rib = (z: number, k: number, kw: number, g = 0): P3[] => [[-w * kw - g, y0 - 0.1, z], [-w * kw - g, y0 + h * 0.45 * k, z], [-w * 0.62 * kw, y0 + h * k + g, z], [w * 0.62 * kw, y0 + h * k + g, z], [w * kw + g, y0 + h * 0.45 * k, z], [w * kw + g, y0 - 0.1, z]];
      const sts: [number, number, number][] = [[z0, 0.05, 0.75], [lerp(z0, z1, 0.42), 1, 1], [z1, 0.96, 1.04]];
      K.loft('lamp', 0x141f24, sts.map(([z, k, kw]) => rib(z, k, kw)), { caps: true });
      for (const [z, k, kw] of sts) { const r = rib(z, k, kw, 0.008); for (let i = 0; i < 5; i++) K.rod('paint', OLIVE2, r[i], r[i + 1], 0.022, 5); }
      for (let i = 1; i < 5; i++) for (let j = 0; j < 2; j++) K.rod('paint', OLIVE2, rib(...sts[j], 0.008)[i], rib(...sts[j + 1], 0.008)[i], 0.02, 5);
    }
    // engine nacelles with intakes and upturned exhausts, gearbox cowling
    K.loft('paint', OLIVE, [oval(-0.75, 0.98, 0.2, 0.14), oval(-0.4, 1.02, 0.34, 0.3), oval(0.6, 1.06, 0.38, 0.4), oval(1.7, 0.95, 0.3, 0.3), oval(2.5, 0.72, 0.16, 0.14)], { caps: true, tint: camo });
    for (const s of [1, -1]) {
      const sh = (r: P3[], dx: number): P3[] => r.map(([x, y, z]) => [x + dx, y, z]);
      K.loft('paint', OLIVE, [oval(-0.55, 0.86, 0.25, 0.27), oval(-0.35, 0.86, 0.3, 0.32), oval(0.8, 0.88, 0.31, 0.33), oval(1.5, 0.92, 0.24, 0.26)].map((r) => sh(r, s * 0.62)), { caps: true, tint: camo });
      K.cyl('matte', 0x0a0a0a, 'z', 0.21, 0.03, s * 0.62, 0.86, -0.56, 16);
      K.lathe('metal', 0x7d7466, 'z', [[-0.6, 0.02], [-0.58, 0.1], [-0.5, 0.15]], s * 0.62, 0.86, 0, 12);
      K.pipe('metal', 0x2d2823, [[s * 0.66, 0.92, 1.3], [s * 0.78, 0.98, 1.65], [s * 0.98, 1.06, 1.85]], 0.17, 12);
      K.box('paint', OLIVE2, 0.02, 0.36, 0.9, s * 0.935, 0.88, 0.25, 0.005);
      for (let i = 0; i < 4; i++) K.box('matte', 0x101010, 0.02, 0.02, 0.5, s * 0.945, 0.78 + i * 0.06, 0.25, 0);
      // stub wing, launch rail, rocket pod with open tubes, missiles
      foil(K, 'paint', OLIVE, { a: [s * 0.6, 0.0, -0.45], b: [s * 0.6, -0.02, 0.6], c: [s * 2.15, -0.2, -0.25], d: [s * 2.15, -0.22, 0.45], t0: 0.17, t1: 0.1, up: [0, 1, 0], tint: camo });
      K.box('paint', OLIVE2, 0.09, 0.16, 0.6, s * 1.35, -0.24, 0.08, 0.02);
      K.cyl('paint', 0x40453a, 'z', 0.23, 1.45, s * 1.35, -0.5, 0.02, 18);
      K.cyl('matte', 0x23261f, 'z', 0.215, 0.02, s * 1.35, -0.5, -0.71, 18);
      for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI * 2, r = i === 6 ? 0 : 0.135; K.cyl('matte', 0x050505, 'z', 0.05, 0.03, s * 1.35 + Math.cos(a) * r, -0.5 + Math.sin(a) * r, -0.715, 10); }
      K.box('paint', OLIVE2, 0.07, 0.12, 0.7, s * 1.95, -0.3, 0.05, 0.02);
      for (const e of [1, -1]) {
        K.lathe('paint', 0x4d4f48, 'z', [[-0.85, 0.001], [-0.8, 0.05], [-0.72, 0.075], [0.62, 0.075], [0.64, 0.05], [0.64, 0.001]], s * 1.95 + e * 0.11, -0.42, 0.05, 10);
        for (const q of [0, 1]) K.box('paint', 0x3a3c36, q ? 0.26 : 0.012, q ? 0.012 : 0.26, 0.14, s * 1.95 + e * 0.11, -0.42, 0.58, 0);
      }
      // wheels on a sprung leg, door outline, step
      K.rod('metal', 0x3a3d36, [s * 0.55, -0.5, -0.9], [s * 0.98, -1.02, -1.15], 0.06, 8);
      K.rod('metal', 0x8d9298, [s * 0.62, -0.2, -1.2], [s * 0.94, -0.92, -1.15], 0.035, 8);
      K.wheel(s * 1.06, -1.0, -1.15, 0.27, 0.17, s, 'plane', 0x5a5d58);
      for (const [y0, z0, y1, z1] of [[-0.45, -0.2, 0.4, -0.2], [0.4, -0.2, 0.4, 1.0], [0.4, 1.0, -0.45, 1.0], [-0.45, 1.0, -0.45, -0.2]]) K.rod('matte', 0x15170f, [s * 0.735, y0, z0], [s * 0.735, y1, z1], 0.007, 4);
      K.box('matte', 0xb9b5a2, 0.006, 0.2, 0.62, s * 0.742, 0.1, 0.4, 0);
      K.box('matte', 0x25281f, 0.01, 0.13, 0.09, s * 0.744, 0.1, 0.22, 0);
      K.box('matte', 0x25281f, 0.01, 0.13, 0.18, s * 0.744, 0.1, 0.5, 0);
    }
    // sensor ball, probe, blade antennas, landing lamp
    K.sphere('metal', 0x2a2d28, 0.2, 0, -0.38, -3.32, [1, 1, 1], 14);
    K.cyl('lamp', 0x201018, 'z', 0.075, 0.06, 0.06, -0.36, -3.5, 12);
    K.rod('metal', 0x8d9298, [0.36, -0.05, -3.0], [0.42, -0.02, -3.75], 0.014, 5);
    K.cyl('lamp', 0xdfe2dd, 'y', 0.09, 0.05, 0, -0.76, -1.6, 12);
    K.box('paint', OLIVE2, 0.03, 0.26, 0.2, 0, -0.85, 0.8, 0.01);
    K.lathe('metal', 0x2b2e29, 'y', [[1.3, 0.24], [1.5, 0.15], [1.62, 0.12]], 0, 0, 0.2, 14);
  }
  if (o.boom !== false) {
    K.loft('paint', OLIVE, [oval(2.9, 0.23, 0.44, 0.46, 0.95), oval(4.2, 0.35, 0.3, 0.33, 0.95), oval(6.2, 0.5, 0.2, 0.23, 0.95), oval(7.6, 0.62, 0.14, 0.18, 0.95)], { caps: true, tint: camo });
    K.box('paint', OLIVE2, 0.12, 0.09, 3.6, 0, 0.72, 5.1, 0.03, -0.03);
    foil(K, 'paint', OLIVE, { a: [0, 0.4, 6.7], b: [0, 0.55, 7.95], c: [0, 1.95, 7.75], d: [0, 1.95, 8.35], t0: 0.2, t1: 0.12, up: [1, 0, 0], tint: camo });
    foil(K, 'paint', OLIVE2, { a: [0, 0.5, 7.0], b: [0, 0.4, 7.7], c: [0, -0.15, 7.6], d: [0, -0.15, 7.95], t0: 0.1, t1: 0.07, up: [1, 0, 0] });
    for (const s of [1, -1]) {
      foil(K, 'paint', OLIVE, { a: [s * 0.1, 0.52, 6.5], b: [s * 0.1, 0.52, 7.2], c: [s * 1.25, 0.52, 6.65], d: [s * 1.25, 0.52, 7.1], t0: 0.1, t1: 0.06, up: [0, 1, 0], tint: camo });
      K.box('paint', OLIVE2, 0.03, 0.42, 0.5, s * 1.26, 0.56, 6.88, 0.01);
      K.box('lamp', s > 0 ? 0x1a9a30 : 0xb01410, 0.05, 0.04, 0.1, s * 1.28, 0.56, 6.6, 0.01);
    }
    K.rod('metal', 0x3a3d36, [0, 0.45, 7.2], [0, -0.35, 7.6], 0.035, 6);
    K.wheel(0.05, -0.36, 7.62, 0.15, 0.1, 1, 'plane', 0x5a5d58);
    K.cyl('metal', 0x2b2e29, 'x', 0.09, 0.3, 0.1, 1.1, 7.8, 12);
  }
  K.at.copy(base);
}

export interface HeliModel {
  root: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  gun: THREE.Object3D;
  body: THREE.Group;
}

/** Attack helicopter (nose points −Z). */
export function buildHelicopter(): HeliModel {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  let K = new Kit({ dirt: [0.01, 0] });
  airframe(K);
  // turning wheels lie across x here: chin turret and gun
  K.lathe('metal', 0x22251f, 'y', [[-0.98, 0.001], [-0.96, 0.14], [-0.85, 0.2], [-0.66, 0.2]], 0, 0, -2.4, 14);
  K.box('metal', 0x1a1c18, 0.16, 0.16, 0.5, 0, -0.86, -2.5, 0.03);
  K.cyl('metal', 0x141414, 'z', 0.035, 1.0, 0, -0.86, -3.05, 10);
  K.cyl('metal', 0x141414, 'z', 0.05, 0.16, 0, -0.86, -3.5, 10);
  K.pipe('metal', 0x2b2b26, [[0.08, -0.84, -2.35], [0.26, -0.72, -2.2], [0.24, -0.5, -2.05]], 0.05, 6);
  K.build(body);
  const gun = new THREE.Object3D();
  gun.position.set(0, -0.86, -3.6);
  body.add(gun);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2) }));
  light.position.set(0, 2.0, 8.05);
  body.add(light);
  // main rotor: hub, dampers, pitch links, drooping blades with yellow tips
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.62, 0.2);
  K = new Kit({});
  K.cyl('metal', 0x44473f, 'y', 0.09, 0.42, 0, 0, 0, 12);
  K.lathe('metal', 0x2b2d28, 'y', [[0.05, 0.2], [0.09, 0.27], [0.17, 0.27], [0.24, 0.12], [0.26, 0.001]], 0, 0, 0, 14);
  K.cyl('metal', 0x3a3c36, 'y', 0.2, 0.03, 0, -0.1, 0, 16);
  const ident = K.at.clone();
  for (let i = 0; i < 4; i++) {
    K.at.makeRotationY((i * Math.PI) / 2);
    K.box('metal', 0x33352f, 0.16, 0.1, 0.7, 0, 0.12, 0.45, 0.03);
    K.rod('metal', 0x8d9298, [0.13, -0.09, 0.14], [0.13, 0.1, 0.42], 0.016, 5);
    K.cyl('metal', 0x55584f, 'z', 0.035, 0.36, -0.13, 0.13, 0.42, 8);
    const f = (u: number, v: number): P3 => {
      const z = lerp(0.8, 5.7, v), a = u * Math.PI * 2, tw = 0.16 - 0.14 * v, cx = Math.cos(a) * 0.15 - 0.02, cy = Math.sin(a) * 0.022;
      return [cx * Math.cos(tw) - cy * Math.sin(tw), 0.12 - 0.12 * v * v + cx * Math.sin(tw) + cy * Math.cos(tw), z];
    };
    patch(K, 'matte', 0x1c1d1b, 10, 8, f, [0, 1, 0], (_x, _y, z) => (Math.abs(z) > 5.3 || Math.abs(_x) > 5.3 ? 0xb8921c : 0x1c1d1b));
  }
  K.at.copy(ident);
  K.build(mainRotor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.7, 40), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.08;
  mainRotor.add(disc);
  body.add(mainRotor);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.3, 1.1, 7.8);
  K = new Kit({});
  K.cyl('metal', 0x33352f, 'x', 0.08, 0.12, 0, 0, 0, 10);
  for (let i = 0; i < 2; i++) for (const s of [1, -1]) {
    K.at.makeRotationX((i * Math.PI) / 2 + 0.3);
    K.box('matte', 0x1c1d1b, 0.025, 0.72, 0.13, 0, s * 0.42, 0, 0.01);
    K.box('matte', 0xb8921c, 0.027, 0.1, 0.132, 0, s * 0.73, 0, 0.01);
  }
  K.build(tailRotor);
  body.add(tailRotor);
  return { root, mainRotor, tailRotor, gun, body };
}

/** Twin-tailed strike jet (nose points −Z). */
export function buildJet() {
  const g = new THREE.Group(), K = new Kit({ dirt: [0.01, 0] });
  const G = 0x6b7278, G2 = 0x565d63;
  const tint = (x: number, y: number, z: number) => (Math.sin(z * 0.8 + 1) + Math.sin(x * 1.3 + z * 0.4) > 0.55 ? G2 : y < -0.45 ? 0x8a9094 : G);
  K.loft('paint', G, [
    oval(-9.7, -0.12, 0.02, 0.02, 1), oval(-9.0, -0.1, 0.16, 0.16, 1), oval(-7.6, -0.02, 0.4, 0.42, 1), oval(-6.2, 0.06, 0.56, 0.62, 0.95), oval(-4.6, 0.1, 0.66, 0.72, 0.9), oval(-3.2, 0.08, 0.8, 0.74, 0.8),
    oval(-1, 0.02, 1.15, 0.7, 0.65), oval(2, 0, 1.25, 0.66, 0.6), oval(5, 0, 1.2, 0.56, 0.6), oval(6.4, 0, 1.12, 0.46, 0.65),
  ], { caps: true, tint: (x, y, z) => (z < -8.9 ? 0x2a2c2e : tint(x, y, z)) });
  // canopy with frame, seat
  K.loft('lamp', 0x18242a, [oval(-6.9, 0.42, 0.06, 0.05), oval(-6.3, 0.62, 0.34, 0.3, 0.9), oval(-5.2, 0.72, 0.43, 0.48, 0.9), oval(-4.1, 0.68, 0.38, 0.38, 0.9), oval(-3.0, 0.62, 0.12, 0.16, 0.9)], { caps: true });
  K.pipe('paint', G2, [[-0.43, 0.6, -6.0], [-0.34, 1.0, -6.0], [0, 1.14, -6.0], [0.34, 1.0, -6.0], [0.43, 0.6, -6.0]], 0.035, 6, 14);
  K.loft('paint', G, [oval(-3.6, 0.6, 0.28, 0.24), oval(-1, 0.62, 0.32, 0.24), oval(3, 0.45, 0.2, 0.18), oval(5, 0.4, 0.06, 0.05)], { caps: true, tint });
  for (const s of [1, -1]) {
    // intakes: raked box with a dark mouth
    const q = (z: number, k: number, r = 0): P3[] => [[s * 0.66 , 0.46 * k, z - r], [s * 1.28, 0.42 * k, z - r], [s * 1.3, -0.5 * k, z], [s * 0.66, -0.55 * k, z]];
    K.loft('paint', G, [q(-3.9, 1, 0.5), q(-2.4, 1.02), q(0, 1.05)], { flip: s < 0, tint });
    patch(K, 'matte', 0x060606, 1, 1, (u, v) => { const r = q(-3.8, 0.94, 0.5); return mix(mix(r[0], r[1], u), mix(r[3], r[2], u), v); }, [0, 0, -1]);
    // wings, tailplanes, canted fins
    foil(K, 'paint', G, { a: [s * 1.1, 0.05, -2.6], b: [s * 1.1, 0.02, 3.6], c: [s * 6.6, -0.05, 2.0], d: [s * 6.6, -0.06, 3.5], t0: 0.26, t1: 0.08, up: [0, 1, 0], tint });
    foil(K, 'paint', G, { a: [s * 1.1, -0.02, 4.4], b: [s * 1.1, -0.02, 6.7], c: [s * 3.4, -0.1, 6.3], d: [s * 3.4, -0.1, 7.3], t0: 0.13, t1: 0.05, up: [0, 1, 0], tint });
    foil(K, 'paint', G, { a: [s * 1.0, 0.4, 3.4], b: [s * 1.0, 0.4, 6.4], c: [s * 1.7, 2.9, 5.7], d: [s * 1.7, 2.9, 6.8], t0: 0.16, t1: 0.06, up: [1, 0, 0], tint });
    // nozzles with petals, missiles on rails
    K.lathe('metal', 0x3a3531, 'z', [[6.2, 0.5], [6.9, 0.47], [7.35, 0.38], [7.35, 0.34], [6.6, 0.4]], s * 0.55, 0, 0, 18);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; K.rod('metal', 0x5a524b, [s * 0.55 + Math.cos(a) * 0.485, Math.sin(a) * 0.485, 6.6], [s * 0.55 + Math.cos(a) * 0.385, Math.sin(a) * 0.385, 7.33], 0.014, 4); }
    for (const [x, z] of [[2.6, 0.9], [4.4, 1.9]]) {
      K.box('paint', G2, 0.08, 0.2, 1.2, s * x, -0.2, z, 0.02);
      K.lathe('paint', 0xc9cac4, 'z', [[-1.5, 0.001], [-1.35, 0.06], [-1.2, 0.09], [1.2, 0.09], [1.22, 0.001]], s * x, -0.38, z, 10);
      for (const [w, h] of [[0.42, 0.015], [0.015, 0.42]]) { K.box('paint', 0x8a8c88, w, h, 0.26, s * x, -0.38, z + 1.0, 0); K.box('paint', 0x8a8c88, w * 0.8 + 0.003, h * 0.8 + 0.003, 0.18, s * x, -0.38, z - 0.6, 0); }
    }
    K.lathe('paint', 0xc9cac4, 'z', [[-1.4, 0.001], [-1.2, 0.06], [1.2, 0.06], [1.22, 0.001]], s * 6.66, -0.06, 2.6, 8);
  }
  K.rod('metal', 0x8a8c88, [0, -0.12, -9.6], [0, -0.12, -10.5], 0.025, 6);
  K.build(g);
  for (const s of [1, -1]) {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.5, 0.8) }));
    glow.position.set(s * 0.55, 0, 7.2);
    g.add(glow);
  }
  return g;
}

/** Turbofan along x with the intake at +x: `r` is the fan radius. Bare = without the cowling (on a workshop stand). */
export function turbofan(K: Kit, x: number, y: number, z: number, r: number, bare = false) {
  if (!bare) {
    K.lathe('paint', 0xdadcda, 'x', [[-1.5, r * 0.86], [-1.0, r * 0.98], [0.2, r * 1.1], [1.2, r * 1.1], [1.75, r * 1.05]], x, y, z, 32);
    K.lathe('metal', 0xb9bdc0, 'x', [[1.75, r * 1.05], [1.95, r * 1.0], [2.02, r * 0.94], [1.96, r * 0.89], [1.75, r * 0.88]], x, y, z, 32);
    K.lathe('matte', 0x3b3e41, 'x', [[-1.5, r * 0.86], [-1.5, r * 0.82]], x, y, z, 32);
    patch(K, 'matte', 0x50555a, 32, 2, (u, v) => { const a = u * Math.PI * 2, k = r * lerp(0.88, 0.92, v); return [x + lerp(1.76, 1.15, v), y + Math.cos(a) * k, z + Math.sin(a) * k]; }, [0, 1, -0.3]);
    // latches and a strake
    K.box('paint', 0xc4c7c6, 0.9, 0.02, 0.12, x + 0.5, y + r * 0.85, z + r * 0.75, 0, 0.75);
    for (const a of [-1, -0.4, 0.3]) K.box('metal', 0x6a6e71, 0.12, 0.03, 0.05, x + a, y - r * 1.04, z, 0.005);
  } else {
    K.lathe('metal', 0x7b7f82, 'x', [[-1.0, r * 0.5], [-0.4, r * 0.62], [0.3, r * 0.6], [0.6, r * 0.95], [1.55, r * 0.98], [1.6, r * 0.92]], x, y, z, 28);
    K.lathe('metal', 0x5f5a54, 'x', [[-1.95, r * 0.6], [-1.3, r * 0.64], [-0.95, r * 0.5]], x, y, z, 24);
    patch(K, 'matte', 0x50555a, 28, 1, (u, v) => { const a = u * Math.PI * 2; return [x + lerp(1.6, 1.1, v), y + Math.cos(a) * r * 0.92, z + Math.sin(a) * r * 0.92]; }, [0, 1, -0.3]);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; K.pipe('metal', [0x9a7a4a, 0x55585a, 0x8d9298][i % 3], [[x - 0.9, y + Math.cos(a) * r * 0.55, z + Math.sin(a) * r * 0.55], [x - 0.2, y + Math.cos(a + 0.3) * r * 0.7, z + Math.sin(a + 0.3) * r * 0.7], [x + 0.55, y + Math.cos(a + 0.1) * r * 0.72, z + Math.sin(a + 0.1) * r * 0.72]], 0.025, 5); }
    for (const q of [-0.5, 0.0, 0.62]) K.lathe('metal', 0x55585a, 'x', [[q, r * 0.66], [q, r * 0.74], [q + 0.06, r * 0.74], [q + 0.06, r * 0.66]], x, y, z, 28, true);
    K.box('metal', 0x3a3c3e, 0.6, 0.3, 0.4, x - 0.1, y - r * 0.72, z, 0.05);
  }
  // dark backing, fan blades, spinner with the white swirl, core nozzle and plug
  K.cyl('matte', 0x08090a, 'x', r * 0.9, 0.02, x + 1.1, y, z, 28);
  const base = K.at.clone(), n = 20;
  for (let i = 0; i < n; i++) {
    K.at.copy(base).multiply(new THREE.Matrix4().makeTranslation(x + 1.22, y, z)).multiply(new THREE.Matrix4().makeRotationX((i / n) * Math.PI * 2));
    patch(K, 'metal', 0x767b7f, 2, 3, (u, v) => { const a = lerp(0.35, 1.05, v), w = (u - 0.5) * r * 0.27; return [w * Math.cos(a) * 1.1, lerp(r * 0.26, r * 0.87, v), w * Math.sin(a) + 0.05 * Math.sin(v * 3)]; }, [1, 0, 0]);
  }
  K.at.copy(base);
  K.lathe('metal', 0x2f3236, 'x', [[1.2, r * 0.3], [1.4, r * 0.25], [1.6, r * 0.12], [1.66, 0.001]], x, y, z, 18);
  K.pipe('matte', 0xe2e2dc, Array.from({ length: 6 }, (_, i): P3 => { const a = i * 0.7, k = r * lerp(0.06, 0.26, i / 5); return [x + lerp(1.64, 1.38, i / 5), y + Math.cos(a) * k, z + Math.sin(a) * k]; }), 0.016, 4, 14);
  K.lathe('metal', 0x5f5a54, 'x', [[-2.3, r * 0.46], [-1.9, r * 0.56], [-1.3, r * 0.62]], x, y, z, 24);
  K.lathe('metal', 0x3f3a36, 'x', [[-2.75, 0.001], [-2.6, r * 0.12], [-2.2, r * 0.3], [-1.6, r * 0.36]], x, y, z, 18);
  K.cyl('matte', 0x0a0a0a, 'x', r * 0.5, 0.02, x - 2.1, y, z, 20);
}

/** High-wing four-seat aeroplane, nose +x: 8.3 m long, 10.5 m span. As a wreck the wing lies under the hull. */
export function lightAircraft(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0, wreck = false) {
  const K = new Kit({ burned: wreck, dirt: [0.4, 0.3] }).place(x, y, z, ry);
  const W = 0xe6e6e0, R = 0xa62a28;
  // sections run from the tail to the nose: height span and half width
  const st: [number, number, number, number][] = [[-4.6, 1.2, 1.46, 0.06], [-3.6, 1.05, 1.5, 0.16], [-2.2, 0.88, 1.6, 0.32], [-0.9, 0.76, 1.72, 0.47], [-0.2, 0.7, 1.72, 0.54], [1.0, 0.68, 1.66, 0.55], [1.75, 0.7, 1.6, 0.54], [2.4, 0.76, 1.56, 0.48], [3.0, 0.84, 1.48, 0.38], [3.18, 0.96, 1.36, 0.24]];
  const sec = ([sx, a, b, w]: [number, number, number, number]): P3[] => Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); return [sx, (a + b) / 2 + Math.sign(s) * Math.abs(s) ** 0.7 * ((b - a) / 2), Math.sign(c) * Math.abs(c) ** 0.7 * w]; });
  K.loft('paint', W, st.map(sec), { caps: true, tint: (_x, yy) => (yy > 1.1 && yy < 1.32 ? R : W) });
  // cabin: glass house under the wing with posts
  const roof = 2.3;
  const base: P3[] = [[1.75, 1.58, 0.46], [-0.95, 1.68, 0.44], [-0.95, 1.68, -0.44], [1.75, 1.58, -0.46]], top: P3[] = [[1.12, roof, 0.42], [-0.35, roof, 0.4], [-0.35, roof, -0.4], [1.12, roof, -0.42]];
  K.loft('glass', 0x243036, [base, top], {});
  for (let i = 0; i < 4; i++) { K.rod('paint', W, base[i], top[i], 0.035, 6); K.rod('paint', W, top[i], top[(i + 1) % 4], 0.03, 6); K.rod('paint', W, base[i], base[(i + 1) % 4], 0.03, 6); }
  for (const s of [1, -1]) {
    K.rod('paint', W, [0.3, 1.65, s * 0.49], [0.3, roof, s * 0.42], 0.03, 6);
    for (const [a, b, c, d] of [[0.32, 0.74, 0.32, 1.6], [1.2, 0.74, 1.2, 1.6], [0.32, 0.74, 1.2, 0.74]]) K.rod('matte', 0x2a2a2a, [a, b, s * 0.55], [c, d, s * 0.555], 0.006, 4);
    K.box('metal', 0x8d9298, 0.14, 0.03, 0.03, 0.45, 1.42, s * 0.565, 0.008);
    K.box('matte', 0x1c1a18, 0.45, 0.1, 0.4, 0.55, 1.3, s * 0.23, 0.03);
    K.box('matte', 0x1c1a18, 0.1, 0.6, 0.38, 0.28, 1.65, s * 0.23, 0.03);
    for (let i = 0; i < 6; i++) K.box('matte', 0x24262a, 0.05, 0.14, 0.012, -2.9 + i * 0.13 * -s * -1, 1.24, s * 0.27, 0, s * 0.02);
    if (!wreck) {
      foil(K, 'paint', W, { a: [1.85, 2.42, s * 0.05], b: [0.35, 2.4, s * 0.05], c: [1.72, 2.44, s * 5.25], d: [0.6, 2.42, s * 5.25], t0: 0.2, t1: 0.13, up: [0, 1, 0], nv: 6, tint: (_x, _y, zz) => (Math.abs(zz) > 4.3 ? R : W) });
      K.box('matte', 0x55585a, 0.015, 0.012, 2.2, 0.72, 2.452, s * 3.5, 0);
      K.box('matte', 0x55585a, 0.015, 0.012, 2.0, 0.66, 2.456, s * 1.3, 0);
      foil(K, 'paint', W, { a: [1.35, 0.8, s * 0.5], b: [1.2, 0.8, s * 0.5], c: [1.3, 2.36, s * 2.5], d: [1.15, 2.36, s * 2.5], t0: 0.05, t1: 0.05, up: [0, 0.8, -s * 0.6] });
      K.box('lamp', s > 0 ? 0x1a9a30 : 0xb01410, 0.12, 0.05, 0.05, 1.5, 2.44, s * 5.27, 0.01);
      K.rod('metal', 0xb9bdc0, [0.5, 0.74, s * 0.42], [0.4, 0.36, s * 1.12], 0.035, 8);
      K.wheel(0.4, 0.28, s * 1.14, 0.28, 0.16, s, 'plane', 0xc9cbc9);
      K.lathe('paint', W, 'x', [[-0.42, 0.001], [-0.2, 0.09], [0.1, 0.13], [0.34, 0.08], [0.42, 0.001]], 0.4, 0.47, s * 1.14, 12);
    } else foil(K, 'paint', W, { a: [1.0, -y + 0.24, s * 0.3], b: [-0.45, -y + 0.2, s * 0.3], c: [0.7, -y + 0.1 + (s > 0 ? 0.1 : 0), s * 4.1], d: [-0.4, -y + 0.08, s * 4.1], t0: 0.2, t1: 0.13, up: [0, 1, 0], nv: 5 });
    foil(K, 'paint', W, { a: [-3.75, 1.42, s * 0.08], b: [-4.75, 1.42, s * 0.08], c: [-3.95, 1.44, s * 1.7], d: [-4.7, 1.44, s * 1.7], t0: 0.1, t1: 0.06, up: [0, 1, 0] });
    for (const dz of [0.18]) { K.box('matte', 0x111111, 0.04, 0.13, 0.2, 3.17, 1.28, s * dz, 0.02); }
    K.pipe('metal', 0x5a4a40, [[2.5, 0.8, s * 0.2], [2.45, 0.66, s * 0.22], [2.2, 0.62, s * 0.22]], 0.035, 6);
  }
  foil(K, 'paint', R, { a: [-3.3, 1.46, 0], b: [-4.7, 1.4, 0], c: [-4.25, 2.78, 0], d: [-4.9, 2.78, 0], t0: 0.12, t1: 0.07, up: [0, 0, 1] });
  // spinner and propeller
  K.lathe('metal', 0xb9bdc0, 'x', [[3.18, 0.17], [3.3, 0.15], [3.48, 0.06], [3.52, 0.001]], 0, 1.17, 0, 16);
  for (const s of [1, -1]) {
    const c = Math.cos(0.7), n = Math.sin(0.7);
    patch(K, 'matte', 0x222325, 2, 6, (u, v) => { const r = s * lerp(0.1, 0.94, v), tw = lerp(1.0, 0.3, v), w = (u - 0.5) * 0.17 * Math.sin(lerp(0.5, 2.8, v)); return [3.32 + w * Math.sin(tw), 1.17 + r * c - w * Math.cos(tw) * n, r * n + w * Math.cos(tw) * c]; }, [1, 0, 0]);
    patch(K, 'matte', 0x222325, 2, 6, (u, v) => { const r = s * lerp(0.1, 0.94, v), tw = lerp(1.0, 0.3, v), w = (u - 0.5) * 0.17 * Math.sin(lerp(0.5, 2.8, v)); return [3.312 + w * Math.sin(tw), 1.17 + r * c - w * Math.cos(tw) * n, r * n + w * Math.cos(tw) * c]; }, [-1, 0, 0]);
  }
  if (!wreck) {
    K.rod('metal', 0xb9bdc0, [2.5, 0.8, 0], [2.42, 0.34, 0], 0.035, 8);
    K.wheel(2.42, 0.25, 0.01, 0.25, 0.14, 1, 'plane', 0xc9cbc9);
    K.lathe('paint', W, 'x', [[-0.36, 0.001], [-0.18, 0.09], [0.1, 0.12], [0.3, 0.07], [0.36, 0.001]], 2.42, 0.44, 0, 12);
  }
  K.sphere('lamp', 0xb01410, 0.05, -4.55, 2.82, 0, [1, 1, 1], 8);
  return K.build(parent);
}

export interface AirlinerSpec {
  zc: number;
  /** Tail end of the fuselage, centre height and radius of the tail cone and along the body. */
  x0: number;
  x1: number;
  r: (x: number) => number;
  cy: (x: number) => number;
  wing: [number, number][];
  wingTop: number;
  engines: { x: number; o: number }[];
  gear: { x: number; o: number; wheels: number; r: number }[];
}

/** Everything of the airliner outside the painted tube: windscreen, wings, engines, tail, gear, antennas. */
export function airlinerParts(parent: THREE.Object3D, p: AirlinerSpec) {
  const K = new Kit({ dirt: [0.9, 0.3] }), W = 0xc4c8cc, BLUE = 0x1d3557, RED = 0xb4262a, zc = p.zc;
  const [[le0, o0], [te0], [te1, o1], [le1]] = p.wing, T = p.wingTop;
  // windscreen: curved panes laid on the nose, two rows of posts
  const nose = (x: number, a: number, d: number): P3 => [x, p.cy(x) + Math.cos(a) * (p.r(x) + d), zc + Math.sin(a) * (p.r(x) + d)];
  for (const s of [1, -1]) {
    for (const [a0, a1, b0, b1, x0, x1, y0, y1] of [[0.05, 0.6, 0.05, 0.66, 18.0, 19.2, 18.0, 19.0], [0.67, 1.02, 0.74, 1.12, 17.95, 18.95, 17.8, 18.6], [1.08, 1.32, 1.18, 1.38, 17.7, 18.45, 17.3, 17.9]]) {
      const f = (d: number, m: number) => (u: number, v: number) => { const uu = lerp(-m, 1 + m, u), vv = lerp(-m, 1 + m, v), a = s * lerp(lerp(a0, a1, uu), lerp(b0, b1, uu), vv); return nose(lerp(lerp(x0, y0, uu), lerp(x1, y1, uu), vv), a, d); };
      const out: P3 = [0.5, 0.7, s * 0.5];
      patch(K, 'matte', 0x3a3e42, 4, 4, f(0.012, 0.07), out);
      patch(K, 'lamp', 0x10181d, 4, 4, f(0.026, 0), out);
    }
    K.rod('matte', 0x111111, nose(19.15, s * 0.1, 0.05), nose(18.35, s * 0.42, 0.05), 0.014, 4);
    // pitot tubes and landing lamps in the wing roots
    K.rod('metal', 0xa9adb0, nose(18.4, s * 1.75, 0), nose(18.65, s * 1.75, 0.16), 0.018, 5);
    // wing: flat walkway on top, rounded nose, thin trailing edge
    const xs = [0, 0.012, 0.04, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1], nv = 10;
    const top = (t: number) => (t < 0.1 ? Math.sqrt(1 - (1 - t / 0.1) ** 2) : t > 0.8 ? 1 - ((t - 0.8) / 0.2) * 0.5 : 1);
    const wing = (i: number, v: number, up: boolean): P3 => {
      const t = xs[i], th = lerp(0.62, 0.24, v ** 0.8), le = lerp(le0, le1, v), te = lerp(te0, te1, v), o = lerp(o0 - 0.4, o1, v);
      const mid = T - Math.min(0.2, th * 0.42);
      return [lerp(le, te, t), up ? mid + (T - mid) * top(t) : mid - (th - (T - mid)) * (t < 0.1 ? top(t) : Math.max(0.02, 1 - ((t - 0.1) / 0.9) ** 1.6)), zc + s * o];
    };
    const wt = (x: number, _y: number, z: number) => { const v = (Math.abs(z - zc) - o0) / (o1 - o0), t = (lerp(le0, le1, v) - x) / (lerp(le0, le1, v) - lerp(te0, te1, v)); return t < 0.03 ? 0xd8dbdd : W; };
    for (const up of [true, false]) patch(K, 'paint', W, 10, nv, (u, v) => wing(Math.round(u * 10), v, up), [0, up ? 1 : -1, 0], wt);
    // flap, slat, aileron and spoiler gaps drawn on both skins
    const seam = (t0: number, v0: number, t1: number, v1: number) => {
      for (const up of [1, 0]) {
        const at = (t: number, v: number): P3 => { const le = lerp(le0, le1, v), te = lerp(te0, te1, v), th = lerp(0.62, 0.24, v ** 0.8), mid = T - Math.min(0.2, th * 0.42); return [lerp(le, te, t), up ? T + 0.002 - (t > 0.8 ? (T - mid) * ((t - 0.8) / 0.2) * 0.5 : 0) : mid - (th - (T - mid)) * Math.max(0.02, 1 - ((t - 0.1) / 0.9) ** 1.6), zc + s * lerp(o0 - 0.4, o1, v)]; };
        K.rod('matte', 0x3d4144, at(t0, v0), at(t1, v1), 0.011, 4);
      }
    };
    seam(0.74, 0.03, 0.74, 0.62); seam(0.74, 0.03, 0.98, 0.03); seam(0.74, 0.62, 0.98, 0.62); seam(0.74, 0.32, 0.98, 0.32);
    seam(0.76, 0.66, 0.76, 0.96); seam(0.76, 0.66, 0.98, 0.66); seam(0.76, 0.96, 0.98, 0.96);
    seam(0.6, 0.1, 0.6, 0.6); for (const v of [0.1, 0.22, 0.35, 0.48, 0.6]) seam(0.6, v, 0.74, v);
    seam(0.12, 0.05, 0.12, 0.98); for (const v of [0.2, 0.4, 0.6, 0.8]) seam(0.12, v, 0.74, v);
    // flap track fairings
    for (const v of [0.16, 0.45, 0.6]) { const te = lerp(te0, te1, v), z = zc + s * lerp(o0, o1, v); K.lathe('paint', W, 'x', [[-0.7, 0.001], [-0.45, 0.07], [0.3, 0.15], [1.2, 0.17], [2.0, 0.1], [2.3, 0.001]], te, T - 0.44 + v * 0.14, z, 12); }
    // blended winglet with a red tip light
    foil(K, 'paint', BLUE, { a: [le1 - 0.1, T - 0.14, zc + s * o1], b: [te1, T - 0.14, zc + s * o1], c: [le1 - 1.7, T + 2.0, zc + s * (o1 + 0.75)], d: [te1 - 0.35, T + 2.0, zc + s * (o1 + 0.75)], t0: 0.2, t1: 0.08, up: [0, -0.32, s * 0.95], nv: 6, tint: (_x, y) => (y > T + 1.2 && y < T + 1.55 ? RED : BLUE) });
    K.box('lamp', s > 0 ? 0x1a9a30 : 0xb01410, 0.3, 0.05, 0.06, le1 - 0.1, T - 0.1, zc + s * (o1 + 0.03), 0.02);
    for (let i = 0; i < 4; i++) K.rod('metal', 0x55585a, [lerp(te0, te1, 0.7 + i * 0.08), T - 0.12, zc + s * lerp(o0, o1, 0.7 + i * 0.08)], [lerp(te0, te1, 0.7 + i * 0.08) - 0.28, T - 0.14, zc + s * lerp(o0, o1, 0.7 + i * 0.08)], 0.01, 4);
    // engines on their pylons
    for (const e of p.engines) {
      const z = zc + s * e.o;
      turbofan(K, e.x + 0.35, 0.95, z, 0.76);
      K.loft('paint', W, ([[-1.9, 1.28, 0.03], [-1.2, 1.4, 0.13], [0.6, 1.72, 0.15], [1.6, 1.74, 0.03]] as const).map(([dx, y, w]): P3[] => [[e.x + dx, y - 0.25, z - w], [e.x + dx, Math.min(T - 0.12, y + 0.4), z - w], [e.x + dx, Math.min(T - 0.12, y + 0.4), z + w], [e.x + dx, y - 0.25, z + w]]), { caps: true, flip: true });
    }
    // tailplane
    const xr = p.x0, ys = p.cy(xr + 3) + 0.5;
    foil(K, 'paint', W, { a: [xr + 6.4, ys, zc + s * 0.4], b: [xr + 1.6, ys, zc + s * 0.4], c: [xr + 2.0, ys + 0.45, zc + s * 6.2], d: [xr + 0.2, ys + 0.45, zc + s * 6.2], t0: 0.36, t1: 0.14, up: [0, 1, 0], nv: 5 });
    K.rod('matte', 0x3d4144, [xr + 2.95, ys + 0.13, zc + s * 0.6], [xr + 0.75, ys + 0.5, zc + s * 6.0], 0.012, 4);
  }
  // belly fairing
  K.loft('paint', 0xb3b8bd, [[-8.6, 0.2, 0.05], [-7, 1.5, 0.28], [-4, 2.15, 0.42], [3, 2.15, 0.42], [6, 1.5, 0.28], [7.4, 0.2, 0.05]].map(([x, w, d]): P3[] => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [x, 1.28 + Math.sin(a) * d * 1.3, zc + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * w]; })), { caps: true });
  // fin with a dorsal fillet, rudder line, red band; tail cone with the APU exhaust
  const fy = p.cy(p.x0 + 4) + 0.7, X = p.x0;
  foil(K, 'paint', BLUE, { a: [X + 7.4, fy, zc], b: [X + 1.0, fy - 0.2, zc], c: [X + 3.3, fy + 6.1, zc], d: [X + 0.5, fy + 6.1, zc], t0: 0.5, t1: 0.2, up: [0, 0, 1], nv: 18, tint: (x, y) => { const q = y - fy + (x - X) * 0.45; return q > 3.6 && q < 4.3 ? RED : q > 4.45 && q < 4.62 ? 0xe8e8e2 : BLUE; } });
  foil(K, 'paint', BLUE, { a: [X + 10.2, fy + 0.65, zc], b: [X + 5, fy + 0.2, zc], c: [X + 6.1, fy + 1.6, zc], d: [X + 5, fy + 1.6, zc], t0: 0.12, t1: 0.2, up: [0, 0, 1] });
  for (const s of [1, -1]) K.rod('matte', 0x0f1b2c, [X + 2.9, fy, zc + s * 0.14], [X + 1.35, fy + 5.9, zc + s * 0.05], 0.012, 4);
  K.lathe('metal', 0x4a4641, 'x', [[X - 0.5, 0.14], [X - 0.3, 0.24], [X + 0.3, 0.37]], 0, p.cy(X), zc, 16);
  K.cyl('matte', 0x080808, 'x', 0.13, 0.02, X - 0.48, p.cy(X), zc, 12);
  // antennas, beacon, static wear
  for (const x of [9, 3.5, -8]) K.plate('paint', 0xdfe1df, [[x - 0.25, 5.36], [x + 0.25, 5.36], [x + 0.02, 5.78], [x - 0.18, 5.78]], zc - 0.02, zc + 0.02, 0.008);
  K.sphere('lamp', 0xb01410, 0.12, 0, 5.4, zc, [1, 1, 1], 10);
  for (const x of [10, -10]) K.plate('paint', 0xdfe1df, [[x - 0.2, 1.04], [x + 0.2, 1.04], [x, 0.72], [x - 0.15, 0.72]], zc - 0.02, zc + 0.02, 0.008);
  // landing gear: leg, sleeve, torque links, drag brace, doors, axle beam
  for (const g of p.gear) for (const s of g.o === 0 ? [0] : [1, -1]) {
    const z = zc + s * g.o, top = p.cy(g.x) - p.r(g.x) + 0.35, k = g.wheels > 2 ? 0.62 : 0;
    K.cyl('metal', 0xc8ccce, 'y', 0.085, top - g.r, g.x, (top + g.r) / 2, z, 12);
    K.cyl('paint', 0xb9bdbf, 'y', 0.135, (top - g.r) * 0.55, g.x, top - (top - g.r) * 0.27, z, 12);
    K.rod('metal', 0x9a9ea1, [g.x + 0.1, g.r + 0.12, z], [g.x + 0.32, g.r + (top - g.r) * 0.3, z], 0.03, 6);
    K.rod('metal', 0x9a9ea1, [g.x + 0.32, g.r + (top - g.r) * 0.3, z], [g.x + 0.1, g.r + (top - g.r) * 0.55, z], 0.03, 6);
    K.rod('metal', 0x9a9ea1, [g.x, g.r + (top - g.r) * 0.6, z], [g.x - 0.9, top, z], 0.045, 8);
    if (k) K.box('metal', 0x8a8e91, k * 2 + 0.2, 0.14, 0.16, g.x, g.r, z, 0.04);
    for (const dx of k ? [k, -k] : [0]) {
      K.cyl('metal', 0x8a8e91, 'z', 0.06, 0.6, g.x + dx, g.r, z, 10);
      for (const d of [1, -1]) K.wheel(g.x + dx, g.r, z + d * 0.28, g.r, 0.26, d, 'plane', 0xb9bdbf);
    }
    for (const d of s === 0 ? [1, -1] : [s]) K.box('paint', 0xb3b8bd, s === 0 ? 1.5 : 1.1, 0.62, 0.035, g.x, top - 0.42, z + d * (s === 0 ? 0.34 : 0.62), 0.01, d * 0.12);
    if (s === 0) for (const d of [1, -1]) K.cyl('lamp', 0xe4e6e0, 'x', 0.075, 0.05, g.x + 0.12, g.r + 0.62, z + d * 0.13, 12);
  }
  return K.build(parent);
}

