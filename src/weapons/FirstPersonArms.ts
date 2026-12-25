import * as THREE from 'three';
import { soldierAssets } from '../enemies/SoldierAssets';
import { SoldierRig, type Grip } from '../enemies/SoldierRig';
import type { SoldierLook } from '../enemies/SoldierModel';

const BONES = ['uarm', 'farm', 'twist', 'hand', 'thumb1', 'thumb2', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3'];

/** The operator's own sleeves, gloves and fingers, cut from the same body the others see. */
export class FirstPersonArms {
  readonly root = new THREE.Group();
  private rig!: SoldierRig;
  private mesh: THREE.SkinnedMesh | null = null;

  constructor(look: SoldierLook) {
    this.setLook(look);
  }

  setLook(look: SoldierLook) {
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.root.clear();
    }
    const rig = (this.rig = new SoldierRig(look.person));
    const keep = new Set(['L', 'R'].flatMap((s) => BONES.map((b) => rig.id[b + s])));
    const m = (this.mesh = new THREE.SkinnedMesh(soldierAssets.cut(look.person, ['uniform', 'gloves'], keep), soldierAssets.bodyMaterial(look.scheme, look.armband, true)));
    m.bind(rig.skeleton, new THREE.Matrix4());
    m.frustumCulled = false;
    this.root.add(rig.bones[0], m);
  }

  /** Put a hand at `wrist`; the arm runs from there toward `elbow`, outside the view. */
  reach(side: 0 | 1, wrist: THREE.Vector3, q: THREE.Quaternion, elbow: THREE.Vector3, curl: Grip['curl']) {
    const rig = this.rig;
    _s.subVectors(elbow, wrist).setLength((rig.armA + rig.armB) * 0.975).add(wrist);
    rig.shoulder(side, _s);
    rig.arm(side, _w.copy(wrist), _pole.set(side ? 0.35 : -0.35, -1, 0), q);
    rig.fingers(side, curl);
  }
}

const _s = new THREE.Vector3();
const _w = new THREE.Vector3();
const _pole = new THREE.Vector3();
