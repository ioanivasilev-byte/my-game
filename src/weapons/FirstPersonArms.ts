import * as THREE from 'three';
import { soldierAssets } from '../enemies/SoldierAssets';
import type { Grip } from '../enemies/SoldierRig';
import type { SoldierLook } from '../enemies/SoldierModel';
import { handAssets } from './HandAssets';
import { buildWatch } from './Watch';

const FINGERS = ['thumb', 'index', 'mid', 'ring', 'pinky'] as const;
/** People with dark skin (see tools/soldier/build.py). */
const DARK = new Set([4]);

interface Finger {
  bones: THREE.Bone[];
  axis: THREE.Vector3;
}

/** One arm in the frame of a right hand; the left one is its mirror image. */
class Arm {
  readonly group = new THREE.Group();
  readonly skin: THREE.SkinnedMesh;
  readonly cloth: THREE.SkinnedMesh;
  private farm: THREE.Bone;
  readonly twist: THREE.Bone;
  private hand: THREE.Bone;
  private fingers: Finger[] = [];
  private axis: THREE.Vector3;
  private key = '';
  readonly upper: THREE.Mesh;

  constructor(readonly side: 0 | 1, material: THREE.Material) {
    const H = handAssets.head, J = (n: string) => new THREE.Vector3(...H.joints[n]);
    this.axis = new THREE.Vector3(...H.axis);
    const bones = H.bones.map((n) => Object.assign(new THREE.Bone(), { name: n }));
    const by = (n: string) => bones[H.bones.indexOf(n)];
    [this.farm, this.twist, this.hand] = [by('farm'), by('twist'), by('hand')];
    // the whole forearm turns about the wrist, so its bones are bound there
    this.group.add(this.farm, this.twist, this.hand);
    const at: THREE.Vector3[] = bones.map(() => new THREE.Vector3());
    for (const f of FINGERS) {
      const chain = [1, 2, 3].map((k) => by(f + k));
      chain.forEach((b, k) => {
        const p = J(f + (k + 1));
        at[bones.indexOf(b)] = p;
        b.position.copy(p);
        if (k) b.position.sub(J(f + k));
        (k ? chain[k - 1] : this.hand).add(b);
      });
      // bend in the plane the finger already lies in at rest, toward the palm
      const a = J(f + 2).sub(J(f + 1)).normalize(), c = J(f + 4).sub(J(f + 3)).normalize();
      const axis = new THREE.Vector3().crossVectors(a, c);
      const ideal = f === 'thumb' ? new THREE.Vector3(0.25, 0.45, -1) : new THREE.Vector3().crossVectors(a, new THREE.Vector3(-1, 0, 0));
      if (axis.dot(ideal) < 0) axis.negate();
      axis.normalize().addScaledVector(ideal.normalize(), f === 'thumb' ? 0.4 : 1.5).normalize();
      this.fingers.push({ bones: chain, axis });
    }
    const skeleton = new THREE.Skeleton(bones, at.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z).scale(new THREE.Vector3().setScalar(H.scale))));
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.SkinnedMesh(g, m);
      o.bind(skeleton, new THREE.Matrix4());
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      this.group.add(o);
      return o;
    };
    this.skin = mesh(handAssets.skin, material);
    this.cloth = mesh(handAssets.cloth, material);
    // upper arm: only comes into view when the hand is stretched far out
    this.upper = new THREE.Mesh(upperArm(), material);
    this.upper.castShadow = true;
    this.group.add(this.upper);
    if (!side) this.group.scale.x = -1;
  }

  reach(wrist: THREE.Vector3, q: THREE.Quaternion, elbow: THREE.Vector3) {
    const m = this.side ? 1 : -1;
    _w.set(wrist.x * m, wrist.y, wrist.z);
    _q.set(q.x, q.y * m, q.z * m, q.w);
    _d.set(elbow.x * m, elbow.y, elbow.z).sub(_w).normalize();
    this.hand.position.copy(_w);
    this.hand.quaternion.copy(_q);
    // a wrist only bends so far: past that the elbow gives way
    _a.copy(this.axis).applyQuaternion(_q);
    _f.setFromUnitVectors(_a, _d);
    const bend = 2 * Math.acos(Math.min(1, Math.abs(_f.w)));
    if (bend > LIMIT) _f.slerp(_id, 1 - LIMIT / bend);
    _f.multiply(_q);
    this.farm.position.copy(_w);
    this.farm.quaternion.copy(_f);
    this.twist.position.copy(_w);
    this.twist.quaternion.copy(_f).slerp(_q, 0.18);
    _a.copy(this.axis).applyQuaternion(_f).multiplyScalar(0.235).add(_w);
    _d.set(0.22, -0.34, 0.16).sub(_a);
    const len = _d.length();
    this.upper.visible = _a.z < -0.3;
    this.upper.position.copy(_a);
    this.upper.quaternion.setFromUnitVectors(_Y, _d.divideScalar(len));
    this.upper.scale.set(1, len / 0.3, 1);
  }

  curl([index, rest, thumb]: Grip['curl']) {
    const key = `${index.toFixed(2)}|${rest.toFixed(2)}|${thumb.toFixed(2)}`;
    if (key === this.key) return;
    this.key = key;
    this.fingers.forEach((f, i) => {
      const c = i === 0 ? thumb : i === 1 ? index : rest * [1, 1.02, 1.06][i - 2];
      const k = i === 0 ? [0.3, 0.55, 0.75] : i === 1 ? [0.55, 1.45, 1.0] : [0.92, 1.12, 0.78];
      if (i === 0 && thumb < 0) {
        // laid along the side of the gun: across the back of the grip, then forward
        f.bones[0].quaternion.setFromEuler(_e.set(0.95 * thumb, 0, 0.12 * thumb));
        f.bones[1].quaternion.setFromEuler(_e.set(0.3 * thumb, 0, -0.5 * thumb));
        f.bones[2].quaternion.setFromEuler(_e.set(0.1 * thumb, 0, -0.45 * thumb));
        return;
      }
      f.bones.forEach((b, j) => b.quaternion.setFromAxisAngle(f.axis, c * k[j]));
      if (i === 0) {
        // swings down alongside the palm, then closes over the fingers
        f.bones[0].quaternion.setFromAxisAngle(_X, -0.85 * Math.min(1.1, thumb));
        f.bones[1].quaternion.setFromEuler(_e.set(-0.42 * thumb, 0, -0.12 * thumb));
        f.bones[2].quaternion.setFromEuler(_e.set(-0.4 * thumb, 0, -0.2 * thumb));
      }
    });
  }
}

/** The operator's own bare hands, forearms and rolled sleeves. */
export class FirstPersonArms {
  readonly root = new THREE.Group();
  private arms: [Arm, Arm];

  constructor(look: SoldierLook) {
    const m = handAssets.skinMaterial(false);
    this.arms = [new Arm(0, m), new Arm(1, m)];
    this.root.add(this.arms[0].group, this.arms[1].group);
    this.setLook(look);
  }

  private watch: THREE.Object3D | null = null;
  setLook(look: SoldierLook) {
    const h = look.hands ?? { gloves: 'none', watch: 'field', sleeve: 'rolled' };
    if (this.watch) this.arms[0].twist.remove(this.watch);
    this.watch = h.watch === 'none' ? null : buildWatch(h.watch);
    if (this.watch) this.arms[0].twist.add(this.watch);
    const skin = handAssets.skinMaterial(DARK.has(look.person), h.gloves, h.sleeve, look.camo), cloth = soldierAssets.bodyMaterial(look.scheme, look.armband, true);
    for (const a of this.arms) {
      a.skin.material = skin;
      a.cloth.material = a.upper.material = cloth;
    }
  }

  /** Put a hand at `wrist`; the forearm runs from there toward `elbow`. */
  reach(side: 0 | 1, wrist: THREE.Vector3, q: THREE.Quaternion, elbow: THREE.Vector3, curl: Grip['curl']) {
    this.arms[side].reach(wrist, q, elbow);
    this.arms[side].curl(curl);
  }
}

/** Sleeve from the elbow up, painted with a patch of the sleeve's own cloth. */
function upperArm() {
  const g = new THREE.LatheGeometry([[0.001, -0.052], [0.03, -0.046], [0.05, -0.026], [0.058, 0], [0.062, 0.08], [0.066, 0.18], [0.068, 0.3]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
  const pos = handAssets.cloth.attributes.position, src = handAssets.cloth.attributes.uv, uv = g.attributes.uv;
  // the end of the sleeve nearest the elbow: the vertex farthest from the wrist
  let far = 0, best = -1;
  for (let i = 0; i < pos.count; i++) {
    const d = pos.getX(i) ** 2 + pos.getY(i) ** 2 + pos.getZ(i) ** 2;
    if (d > best && d < 1e9) [best, far] = [d, i];
  }
  const u0 = src.getX(far), v0 = src.getY(far);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (Math.abs(uv.getX(i) * 2 - 1) - 0.5) * 0.02, v0 + (uv.getY(i) - 0.5) * 0.02);
  return g;
}

const _Y = new THREE.Vector3(0, 1, 0);
const LIMIT = 0.95;
const _id = new THREE.Quaternion();
const _e = new THREE.Euler();
const _X = new THREE.Vector3(1, 0, 0);
const _w = new THREE.Vector3();
const _d = new THREE.Vector3();
const _a = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _f = new THREE.Quaternion();
