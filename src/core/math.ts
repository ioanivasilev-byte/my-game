import * as THREE from 'three';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Deterministic PRNG so the city is identical on every load. */
export class Rng {
  private s: number;
  constructor(seed = 1337) {
    this.s = seed >>> 0;
  }
  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + this.next() * (b - a);
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1));
  }
  chance(p: number) {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

/** Shortest signed angle difference. */
export function angleDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function randomInCone(dir: THREE.Vector3, spreadRad: number, out: THREE.Vector3) {
  if (spreadRad <= 0) return out.copy(dir);
  // Gaussian-ish distribution inside cone
  const r = spreadRad * Math.sqrt(-2 * Math.log(Math.max(1e-6, Math.random()))) * 0.5;
  const rr = Math.min(r, spreadRad * 1.6);
  const theta = Math.random() * Math.PI * 2;
  const up = Math.abs(dir.y) < 0.99 ? _up : _right;
  const t1 = _t1.crossVectors(dir, up).normalize();
  const t2 = _t2.crossVectors(dir, t1).normalize();
  out.copy(dir)
    .addScaledVector(t1, Math.cos(theta) * Math.tan(rr))
    .addScaledVector(t2, Math.sin(theta) * Math.tan(rr))
    .normalize();
  return out;
}
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3(1, 0, 0);
const _t1 = new THREE.Vector3();
const _t2 = new THREE.Vector3();

/** Ray vs sphere: returns distance or -1. */
export function raySphere(o: THREE.Vector3, d: THREE.Vector3, c: THREE.Vector3, r: number) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const h = b * b - cc;
  if (h < 0) return -1;
  const s = Math.sqrt(h);
  const t = -b - s;
  if (t >= 0) return t;
  const t2 = -b + s;
  return t2 >= 0 ? 0 : -1;
}

/** Ray vs capsule (segment a-b with radius r). Returns distance or -1. */
export function rayCapsule(o: THREE.Vector3, d: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  // From Inigo Quilez
  const bax = b.x - a.x, bay = b.y - a.y, baz = b.z - a.z;
  const oax = o.x - a.x, oay = o.y - a.y, oaz = o.z - a.z;
  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * d.x + bay * d.y + baz * d.z;
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = d.x * oax + d.y * oay + d.z * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const A = baba - bard * bard;
  let B = baba * rdoa - baoa * bard;
  let C = baba * oaoa - baoa * baoa - r * r * baba;
  let h = B * B - A * C;
  if (h >= 0) {
    const t = (-B - Math.sqrt(h)) / A;
    const y = baoa + t * bard;
    if (y > 0 && y < baba && t >= 0) return t;
    // caps
    const ocx = y <= 0 ? oax : o.x - b.x;
    const ocy = y <= 0 ? oay : o.y - b.y;
    const ocz = y <= 0 ? oaz : o.z - b.z;
    B = d.x * ocx + d.y * ocy + d.z * ocz;
    C = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
    h = B * B - C;
    if (h > 0) {
      const t2 = -B - Math.sqrt(h);
      if (t2 >= 0) return t2;
    }
  }
  return -1;
}
