import * as THREE from 'three';
import type { SoldierRig } from './SoldierRig';

const N = ['hips', 'neck', 'head', 'thighL', 'thighR', 'uarmL', 'uarmR', 'shinL', 'shinR', 'footL', 'footR', 'farmL', 'farmR', 'handL', 'handR'] as const;
const I = Object.fromEntries(N.map((n, i) => [n, i])) as Record<(typeof N)[number], number>;
const RADIUS = [0.13, 0.11, 0.1, 0.1, 0.1, 0.09, 0.09, 0.06, 0.06, 0.06, 0.06, 0.05, 0.05, 0.04, 0.04];
const STEP = 1 / 60;

/** Falling body: point masses held together by the bone lengths, each resting on the floor below it. */
export class Ragdoll {
  private pos: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private floor: { x: number; z: number; y: number }[] = [];
  private links: { a: number; b: number; min: number; max: number; k: number }[] = [];
  private acc = 0;
  private age = 0;
  asleep = false;

  /** `v` is the velocity of the body, `kick` an extra push at height `at` (model space, metres per second). */
  constructor(private readonly rig: SoldierRig, v: THREE.Vector3, kick: THREE.Vector3, at: number, private readonly ground: (x: number, z: number, y: number) => number) {
    for (const n of N) {
      const p = rig.p[rig.id[n]].clone();
      if (n === 'head') p.addScaledVector(_v.set(0, 0.05, 0), 1);
      this.pos.push(p);
      const w = Math.exp(-(((p.y - at) / 0.38) ** 2));
      _v.copy(v).addScaledVector(kick, 0.35 + w).add(_r.set(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(0.5));
      this.prev.push(p.clone().addScaledVector(_v, -STEP));
      this.floor.push({ x: 1e9, z: 0, y: 0 });
    }
    // the knees give way
    for (const k of [I.shinL, I.shinR]) this.prev[k].z += (0.8 + Math.random() * 1.6) * STEP;
    const J = rig.J;
    const add = (a: keyof typeof I, b: keyof typeof I, lo = 1, hi = 1, k = 1) => {
      const L = J[a].distanceTo(J[b]);
      this.links.push({ a: I[a], b: I[b], min: L * lo, max: L * hi, k });
    };
    add('thighL', 'thighR'); add('hips', 'thighL'); add('hips', 'thighR'); add('uarmL', 'uarmR'); add('neck', 'uarmL'); add('neck', 'uarmR');
    add('hips', 'neck', 0.9, 1.01); add('hips', 'uarmL', 0.9, 1.03); add('hips', 'uarmR', 0.9, 1.03);
    add('thighL', 'uarmL', 0.82, 1.06); add('thighR', 'uarmR', 0.82, 1.06); add('thighL', 'uarmR', 0.86, 1.06); add('thighR', 'uarmL', 0.86, 1.06);
    add('neck', 'head'); add('head', 'hips', 0.9, 1.02, 0.6); add('head', 'uarmL', 0.75, 1.2, 0.6); add('head', 'uarmR', 0.75, 1.2, 0.6);
    for (const s of ['L', 'R'] as const) {
      add(`thigh${s}`, `shin${s}`); add(`shin${s}`, `foot${s}`); add(`uarm${s}`, `farm${s}`); add(`farm${s}`, `hand${s}`);
      add(`thigh${s}`, `foot${s}`, 0.42, 1); add(`uarm${s}`, `hand${s}`, 0.4, 1.12);
      add('hips', `farm${s}`, 0.5, 9, 0.5); add('neck', `shin${s}`, 0.5, 9, 0.5);
      this.links.push({ a: I.hips, b: I[`hand${s}`], min: 0.2, max: 9, k: 0.5 });
    }
    this.links.push({ a: I.shinL, b: I.shinR, min: 0.15, max: 0.95, k: 0.6 }, { a: I.footL, b: I.footR, min: 0.12, max: 1.3, k: 0.6 });
  }

  update(dt: number) {
    if (this.asleep) return;
    this.age += dt;
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step();
    }
    this.pose();
    if (this.age > 4) this.asleep = true;
  }

  private step() {
    const { pos, prev } = this;
    const calm = this.age > 2.5 ? 0.9 : 0.996;
    pos.forEach((p, i) => {
      _v.subVectors(p, prev[i]).multiplyScalar(calm);
      if (_v.lengthSq() > 0.09) _v.setLength(0.3);
      prev[i].copy(p);
      p.add(_v);
      p.y -= 9.8 * 1.25 * STEP * STEP;
    });
    for (let it = 0; it < 7; it++) {
      for (const l of this.links) {
        _d.subVectors(pos[l.b], pos[l.a]);
        const len = _d.length() || 1e-4, want = len < l.min ? l.min : len > l.max ? l.max : len;
        if (want === len) continue;
        _d.multiplyScalar((0.5 * l.k * (len - want)) / len);
        pos[l.a].add(_d);
        pos[l.b].sub(_d);
      }
      // knees bend backwards only, elbows forwards only
      _up.subVectors(pos[I.neck], pos[I.hips]);
      this.hinge(I.thighL, I.thighR, 1, [[I.thighL, I.shinL, I.footL], [I.thighR, I.shinR, I.footR]]);
      this.hinge(I.uarmL, I.uarmR, -1, [[I.uarmL, I.farmL, I.handL], [I.uarmR, I.farmR, I.handR]]);
      pos.forEach((p, i) => {
        const f = this.floor[i];
        if (Math.abs(p.x - f.x) + Math.abs(p.z - f.z) > 0.12) {
          f.x = p.x;
          f.z = p.z;
          f.y = this.ground(p.x, p.z, p.y);
        }
        const y = f.y + RADIUS[i];
        if (p.y < y) {
          // steep steps push the body up gradually instead of launching it
          p.y += Math.min(y - p.y, 0.05);
          prev[i].y = Math.max(prev[i].y, p.y - 0.01);
          prev[i].x += (p.x - prev[i].x) * 0.12;
          prev[i].z += (p.z - prev[i].z) * 0.12;
        }
      });
    }
  }

  private hinge(l: number, r: number, sign: number, limbs: number[][]) {
    const pos = this.pos;
    _f.crossVectors(_up, _r.subVectors(pos[r], pos[l])).normalize().multiplyScalar(sign);
    for (const [a, m, b] of limbs) {
      const off = _v.addVectors(pos[a], pos[b]).multiplyScalar(-0.5).add(pos[m]).dot(_f);
      if (off < 0.015) pos[m].addScaledVector(_f, (0.015 - off) * 0.4);
    }
  }

  private frame(l: THREE.Vector3, r: THREE.Vector3, up: THREE.Vector3, out: THREE.Quaternion) {
    _y.copy(up).normalize();
    _x.subVectors(r, l);
    _x.addScaledVector(_y, -_x.dot(_y)).normalize();
    return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z.crossVectors(_x, _y)));
  }

  pose() {
    const { rig, pos } = this, id = rig.id;
    _up.subVectors(pos[I.neck], pos[I.hips]);
    // the line hips -> neck leans back a little at rest
    const rest = _r.subVectors(rig.J.neck, rig.J.hips), tilt = _qt.setFromAxisAngle(_X, Math.atan2(-rest.z, rest.y));
    this.frame(pos[I.thighL], pos[I.thighR], _up, _q1).multiply(tilt);
    this.frame(pos[I.uarmL], pos[I.uarmR], _up, _q2).multiply(tilt);
    rig.setRoot(pos[I.hips], _q1);
    rig.set(id.spine, _q3.copy(_q1).slerp(_q2, 0.33));
    rig.set(id.spine2, _q3.copy(_q1).slerp(_q2, 0.66));
    rig.set(id.chest, _q2);
    // head follows its own point
    _v.subVectors(pos[I.head], rig.p[id.neck].copy(pos[I.neck])).normalize();
    _d.copy(_Y).applyQuaternion(_q2);
    _q3.setFromUnitVectors(_d, _v).multiply(_q2);
    rig.set(id.neck, _q4.copy(_q2).slerp(_q3, 0.5));
    rig.set(id.head, _q3);
    for (const s of ['L', 'R'] as const) {
      const side = s === 'L' ? 0 : 1;
      rig.local(id['clav' + s], _id);
      rig.limbFrom('arm', side, pos[I[`uarm${s}`]], pos[I[`farm${s}`]], pos[I[`hand${s}`]], _f.set(0, 0, 1).applyQuaternion(_q2));
      rig.limbFrom('leg', side, pos[I[`thigh${s}`]], pos[I[`shin${s}`]], pos[I[`foot${s}`]], _f.set(0, 0, -1).applyQuaternion(_q1));
      rig.fingers(side, [0.35, 0.45, 0.3]);
    }
  }
}

const _X = new THREE.Vector3(1, 0, 0);
const _Y = new THREE.Vector3(0, 1, 0);
const _id = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _r = new THREE.Vector3();
const _d = new THREE.Vector3();
const _f = new THREE.Vector3();
const _up = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _q4 = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
