import * as THREE from 'three';
import { soldierAssets } from './SoldierAssets';

/** Which way a hand holds something, in the space of the held object. */
export interface Grip {
  /** Direction the fingers point in and direction of the thumb. */
  q: THREE.Quaternion;
  /** Wrist relative to the anchor. */
  wrist: THREE.Vector3;
  /** Curl of index finger, other fingers, thumb (radians per joint). A negative thumb lies forward along the gun. */
  curl: [number, number, number];
}

/** Hand frame: -Y along the fingers, -Z along the thumb side. */
export function handQuat(finger: THREE.Vector3, thumb: THREE.Vector3, out = new THREE.Quaternion()) {
  _y.copy(finger).normalize().negate();
  _z.copy(thumb).negate();
  _z.addScaledVector(_y, -_z.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

export function grip(finger: [number, number, number], thumb: [number, number, number], back: number, off: [number, number, number], curl: [number, number, number]): Grip {
  const f = new THREE.Vector3(...finger).normalize();
  return { q: handQuat(f, new THREE.Vector3(...thumb)), wrist: f.clone().multiplyScalar(-back).add(new THREE.Vector3(...off)), curl };
}

/**
 * Skeleton of one person. Poses are given as orientations in model space (every limb bone points along
 * its own -Y, bending toward -Z for arms and +Z for legs); positions follow from the bone lengths.
 */
export class SoldierRig {
  readonly bones: THREE.Bone[] = [];
  readonly skeleton: THREE.Skeleton;
  readonly id: Record<string, number> = {};
  /** Model-space pose. */
  readonly q: THREE.Quaternion[] = [];
  readonly p: THREE.Vector3[] = [];
  private off: THREE.Vector3[] = [];
  private bindLocal: THREE.Quaternion[] = [];
  private bindQ: THREE.Quaternion[] = [];
  private twistBind: THREE.Quaternion[] = [];
  readonly J: Record<string, THREE.Vector3> = {};
  readonly armA: number;
  readonly armB: number;
  readonly legA: number;
  readonly legB: number;
  private curls = ['', ''];

  constructor(person: number) {
    const H = soldierAssets.head;
    const J = this.J;
    for (const [k, v] of Object.entries(H.joints[person])) J[k] = new THREE.Vector3(...v);
    H.bones.forEach((n, i) => (this.id[n] = i));
    const toward = (a: string, b: string, front: THREE.Vector3) => {
      // -Y toward the next joint, -Z as close to `front` as possible
      _y.subVectors(J[a], J[b]).normalize();
      _z.copy(front).negate();
      _z.addScaledVector(_y, -_z.dot(_y)).normalize();
      _x.crossVectors(_y, _z);
      return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    };
    const F = new THREE.Vector3(0, 0, -1);
    const bq: Record<string, THREE.Quaternion> = {};
    for (const s of ['L', 'R']) {
      // the arms are bent at rest: both bones share the axis of the elbow
      const hinge = new THREE.Vector3().subVectors(J['farm' + s], J['uarm' + s]).cross(new THREE.Vector3().subVectors(J['hand' + s], J['farm' + s])).normalize();
      for (const [n, a, b] of [['uarm', 'uarm', 'farm'], ['farm', 'farm', 'hand']]) bq[n + s] = toward(a + s, b + s, new THREE.Vector3().subVectors(J[b + s], J[a + s]).cross(hinge).negate());
      bq['twist' + s] = bq['farm' + s];
      const side = new THREE.Vector3().subVectors(J['index1' + s], J['pinky' + s]);
      bq['hand' + s] = toward('hand' + s, 'knuckle' + s, side);
      for (const f of ['index', 'grip', 'thumb']) for (let k = 1; k <= (f === 'thumb' ? 2 : 3); k++) bq[f + k + s] = toward(f + k + s, f + (k + 1) + s, f === 'thumb' ? F : side);
      bq['thigh' + s] = toward('thigh' + s, 'shin' + s, F);
      bq['shin' + s] = toward('shin' + s, 'foot' + s, F);
    }
    const inv: THREE.Matrix4[] = [];
    H.bones.forEach((n, i) => {
      const b = new THREE.Bone();
      b.name = n;
      this.bones.push(b);
      const Q = bq[n] ?? new THREE.Quaternion();
      this.bindQ.push(Q);
      this.q.push(Q.clone());
      this.p.push(J[n].clone());
      const pi = H.parent[i];
      if (pi < 0) {
        this.off.push(new THREE.Vector3());
        this.bindLocal.push(Q.clone());
      } else {
        this.bones[pi].add(b);
        const iq = this.bindQ[pi].clone().invert();
        this.off.push(J[n].clone().sub(J[H.bones[pi]]).applyQuaternion(iq));
        this.bindLocal.push(iq.clone().multiply(Q));
      }
      b.position.copy(pi < 0 ? J[n] : this.off[i]);
      b.quaternion.copy(this.bindLocal[i]);
      inv.push(new THREE.Matrix4().compose(J[n], Q, _one).invert().scale(_s.setScalar(H.scale)));
    });
    for (const s of ['L', 'R']) this.twistBind.push(this.bindQ[this.id['farm' + s]].clone().invert().multiply(this.bindQ[this.id['hand' + s]]).invert());
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    this.armA = J.uarmL.distanceTo(J.farmL);
    this.armB = J.farmL.distanceTo(J.handL);
    this.legA = J.thighL.distanceTo(J.shinL);
    this.legB = J.shinL.distanceTo(J.footL);
  }

  /** Place the pelvis (the root of the skeleton). */
  setRoot(pos: THREE.Vector3, q: THREE.Quaternion) {
    this.p[0].copy(pos);
    this.q[0].copy(q);
    this.bones[0].position.copy(pos);
    this.bones[0].quaternion.copy(q);
  }

  /** Orientation of a bone in model space. */
  set(i: number, q: THREE.Quaternion) {
    const pi = soldierAssets.head.parent[i];
    this.q[i].copy(q);
    this.p[i].copy(this.off[i]).applyQuaternion(this.q[pi]).add(this.p[pi]);
    this.bones[i].quaternion.copy(this.q[pi]).invert().multiply(q);
  }

  /** Orientation of a bone relative to its rest pose under its parent. */
  local(i: number, q: THREE.Quaternion) {
    const pi = soldierAssets.head.parent[i];
    this.bones[i].quaternion.copy(this.bindLocal[i]).multiply(q);
    this.q[i].copy(this.q[pi]).multiply(this.bones[i].quaternion);
    this.p[i].copy(this.off[i]).applyQuaternion(this.q[pi]).add(this.p[pi]);
  }

  /** Point of the body at rest (model space) carried along by a bone. */
  carried(i: number, rest: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(rest).sub(this.J[soldierAssets.head.bones[i]]).applyQuaternion(_q.copy(this.bindQ[i]).invert()).applyQuaternion(this.q[i]).add(this.p[i]);
  }

  /** Frame of the two bones of a limb running a -> b -> c. `leg` bends backwards. */
  private limb(i1: number, i2: number, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, pole: THREE.Vector3, leg: boolean) {
    _d1.subVectors(b, a).normalize();
    _d2.subVectors(c, b).normalize();
    // hinge: perpendicular to the plane of the limb; a straight limb uses the pole instead
    _h.crossVectors(_d1, _d2);
    if (leg) _h.negate();
    _ac.subVectors(c, a).normalize();
    _hp.crossVectors(leg ? pole : _ac, leg ? _ac : pole).negate().normalize();
    const k = Math.min(1, _h.length() * 6);
    if (_h.lengthSq() > 1e-8) _h.normalize();
    _h.multiplyScalar(k).addScaledVector(_hp, 1 - k + 0.02);
    for (const [i, d] of [[i1, _d1], [i2, _d2]] as const) {
      _y.copy(d).negate();
      _x.copy(_h).addScaledVector(_y, -_h.dot(_y)).normalize();
      _z.crossVectors(_x, _y);
      this.set(i, _q2.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)));
    }
  }

  /** Two-bone reach: returns the middle joint for a limb from a toward c (c is pulled in when out of reach). */
  private bend(a: THREE.Vector3, c: THREE.Vector3, la: number, lb: number, pole: THREE.Vector3, out: THREE.Vector3) {
    _d.subVectors(c, a);
    const len = Math.max(0.05, _d.length()), dist = Math.min(Math.max(len, Math.abs(la - lb) + 0.08), la + lb - 0.004);
    _d.multiplyScalar(1 / len);
    c.copy(a).addScaledVector(_d, dist);
    const x = (la * la + dist * dist - lb * lb) / (2 * dist), h = Math.sqrt(Math.max(0, la * la - x * x));
    _pp.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_pp.lengthSq() < 1e-6) _pp.set(0, 0, 1);
    return out.copy(a).addScaledVector(_d, x).addScaledVector(_pp.normalize(), h);
  }

  leg(side: 0 | 1, ankle: THREE.Vector3, pole: THREE.Vector3, footQ: THREE.Quaternion, toe: number) {
    const s = side ? 'R' : 'L', i1 = this.id['thigh' + s], i2 = this.id['shin' + s], iF = this.id['foot' + s];
    this.set(i1, this.q[i1]); // place the hip
    const a = _a.copy(this.p[i1]);
    const k = this.bend(a, ankle, this.legA, this.legB, pole, _k);
    this.limb(i1, i2, a, k, ankle, pole, true);
    this.set(iF, footQ);
    this.local(this.id['toe' + s], _q2.setFromAxisAngle(_X, toe));
  }

  /** Move the shoulder joint to a point regardless of the torso (first-person arms). */
  shoulder(side: 0 | 1, at: THREE.Vector3) {
    const s = side ? 'R' : 'L', c = this.id['clav' + s], pi = soldierAssets.head.parent[c];
    this.q[c].identity();
    this.p[c].copy(at).sub(this.off[this.id['uarm' + s]]);
    this.bones[c].position.copy(this.p[c]).sub(this.p[pi]);
    this.bones[c].quaternion.identity();
  }

  arm(side: 0 | 1, wrist: THREE.Vector3, pole: THREE.Vector3, handQ: THREE.Quaternion) {
    const s = side ? 'R' : 'L', i1 = this.id['uarm' + s], i2 = this.id['farm' + s];
    this.set(i1, this.q[i1]);
    const a = _a.copy(this.p[i1]);
    const k = this.bend(a, wrist, this.armA, this.armB, pole, _k);
    this.limb(i1, i2, a, k, wrist, pole, false);
    this.hand(side, handQ);
  }

  /** Hand orientation; the forearm twists half of the way. */
  hand(side: 0 | 1, handQ: THREE.Quaternion) {
    const s = side ? 'R' : 'L', i2 = this.id['farm' + s];
    _q2.copy(this.q[i2]).invert().multiply(handQ).multiply(this.twistBind[side]);
    let tw = 2 * Math.atan2(_q2.y, _q2.w);
    if (tw > Math.PI) tw -= Math.PI * 2;
    if (tw < -Math.PI) tw += Math.PI * 2;
    this.local(this.id['twist' + s], _q3.setFromAxisAngle(_Y, tw * 0.5));
    this.set(this.id['hand' + s], handQ);
  }

  /** Limbs straight from joint positions (ragdoll). */
  limbFrom(name: 'arm' | 'leg', side: 0 | 1, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, pole: THREE.Vector3) {
    const s = side ? 'R' : 'L', leg = name === 'leg', i1 = this.id[(leg ? 'thigh' : 'uarm') + s], i2 = this.id[(leg ? 'shin' : 'farm') + s];
    this.limb(i1, i2, a, b, c, pole, leg);
    if (leg) {
      this.local(this.id['foot' + s], _q2.setFromAxisAngle(_X, -0.5));
      this.local(this.id['toe' + s], _id);
    } else {
      this.local(this.id['twist' + s], _id);
      this.local(this.id['hand' + s], _q2.setFromAxisAngle(_Z, side ? -0.35 : 0.35));
    }
  }

  fingers(side: 0 | 1, [index, rest, laid]: [number, number, number]) {
    const thumb = Math.abs(laid);
    const key = `${index.toFixed(2)}|${rest.toFixed(2)}|${thumb.toFixed(2)}`;
    if (this.curls[side] === key) return;
    this.curls[side] = key;
    const s = side ? 'R' : 'L', k = side ? -1 : 1;
    for (let j = 1; j <= 3; j++) {
      this.local(this.id['index' + j + s], _q2.setFromAxisAngle(_Z, k * index));
      this.local(this.id['grip' + j + s], _q2.setFromAxisAngle(_Z, k * rest));
    }
    this.local(this.id['thumb1' + s], _q2.setFromAxisAngle(_Z, k * thumb * 0.5));
    this.local(this.id['thumb2' + s], _q2.setFromAxisAngle(_Z, k * thumb));
  }
}

const _one = new THREE.Vector3(1, 1, 1);
const _s = new THREE.Vector3();
const _X = new THREE.Vector3(1, 0, 0);
const _Y = new THREE.Vector3(0, 1, 0);
const _Z = new THREE.Vector3(0, 0, 1);
const _id = new THREE.Quaternion();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _k = new THREE.Vector3();
const _d = new THREE.Vector3();
const _pp = new THREE.Vector3();
const _d1 = new THREE.Vector3();
const _d2 = new THREE.Vector3();
const _h = new THREE.Vector3();
const _hp = new THREE.Vector3();
const _ac = new THREE.Vector3();
