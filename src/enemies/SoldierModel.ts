import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { camoTexture, fabricNormal } from '../assets/ProceduralTextures';
import { skinMerge } from '../world/MergeStatic';
import { buildWeapon, type WeaponModel } from '../weapons/WeaponModels';
import type { Team } from '../core/types';
import { clamp, lerp } from '../core/math';

export interface SoldierLook {
  camo: string[];
  vest: number;
  helmet: number;
  skin: number;
  armband: number;
  face: 'balaclava' | 'mask' | 'goggles';
  seed: number;
}

export const TEAM_LOOKS: Record<Team, SoldierLook> = {
  blue: { camo: ['#4a5560', '#2f363d', '#6b7480', '#20262c'], vest: 0x2d343b, helmet: 0x3a4148, skin: 0xc8a088, armband: 0x2e7cff, face: 'goggles', seed: 3 },
  red: { camo: ['#6b5a44', '#3e3528', '#8a7658', '#2a241c'], vest: 0x4a3e2e, helmet: 0x5a4c38, skin: 0xb88a70, armband: 0xd8302a, face: 'balaclava', seed: 7 },
};

const matCache = new Map<string, THREE.Material>();
function m(key: string, make: () => THREE.Material) {
  let mm = matCache.get(key);
  if (!mm) matCache.set(key, (mm = make()));
  return mm;
}

function rbox(w: number, h: number, d: number, r = 0.02) {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
}

interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
  a: number;
  b: number;
}

/**
 * Articulated, procedurally modelled soldier (helmet, plate carrier, pouches, gloves, boots)
 * with procedural locomotion, aiming via two-bone arm IK, reload and death animations.
 */
export class SoldierModel {
  readonly root = new THREE.Group();
  readonly hips = new THREE.Group();
  readonly spine = new THREE.Group();
  readonly chest = new THREE.Group();
  readonly head = new THREE.Group();
  readonly weaponMount = new THREE.Group();
  private armL: Limb;
  private armR: Limb;
  private legL: Limb;
  private legR: Limb;
  private details: THREE.Object3D[] = [];
  weapon: WeaponModel | null = null;
  private weaponId = '';
  // animation state
  private phase = 0;
  crouch = 0;
  /** 0..1 lying down. */
  prone = 0;
  aimPitch = 0;
  private deathT = -1;
  private deathDir = 1;
  private hitT = 0;
  reloadT = -1;
  private lodHigh = true;

  constructor(readonly look: SoldierLook, weaponId = 'ak') {
    const camo = camoTexture(look.camo, look.seed);
    const fabricN = fabricNormal();
    const uniform = m('uni' + look.seed, () => new THREE.MeshStandardMaterial({ map: camo, normalMap: fabricN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.92, metalness: 0 }));
    const vest = m('vest' + look.vest, () => new THREE.MeshStandardMaterial({ color: look.vest, normalMap: fabricN, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.85, metalness: 0.02 }));
    const pouch = m('pouch' + look.vest, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(look.vest).multiplyScalar(1.25), normalMap: fabricN, roughness: 0.9 }));
    const helmetM = m('helm' + look.helmet, () => new THREE.MeshStandardMaterial({ color: look.helmet, roughness: 0.7, metalness: 0.1 }));
    const skin = m('skin' + look.skin, () => new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.65, metalness: 0 }));
    const black = m('black', () => new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8, metalness: 0.1 }));
    const boots = m('boots', () => new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.75, metalness: 0.05 }));
    const lens = m('lens', () => new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.05, metalness: 0.9, envMapIntensity: 2 }));
    const band = m('band' + look.armband, () => new THREE.MeshStandardMaterial({ color: look.armband, roughness: 0.6, emissive: look.armband, emissiveIntensity: 0.25 }));
    const metal = m('gear', () => new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.4, metalness: 0.8 }));

    const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, detail = false) => {
      const me = new THREE.Mesh(g, mat);
      me.position.set(x, y, z);
      me.castShadow = true;
      me.receiveShadow = true;
      parent.add(me);
      if (detail) this.details.push(me);
      return me;
    };

    this.root.add(this.hips);
    this.hips.position.y = 0.95;
    // pelvis + belt
    mesh(rbox(0.34, 0.18, 0.2, 0.06), uniform, this.hips, 0, 0, 0);
    mesh(rbox(0.36, 0.06, 0.22, 0.02), black, this.hips, 0, 0.07, 0);
    mesh(rbox(0.08, 0.1, 0.06, 0.015), pouch, this.hips, 0.17, 0.02, 0.05, true);
    mesh(rbox(0.1, 0.12, 0.05, 0.015), pouch, this.hips, -0.15, -0.01, 0.07, true); // holster
    // spine/chest
    this.hips.add(this.spine);
    this.spine.position.y = 0.08;
    this.spine.add(this.chest);
    this.chest.position.y = 0.16;
    mesh(rbox(0.36, 0.42, 0.22, 0.08), uniform, this.chest, 0, 0.12, 0);
    // plate carrier
    mesh(rbox(0.38, 0.34, 0.08, 0.025), vest, this.chest, 0, 0.12, -0.1);
    mesh(rbox(0.38, 0.34, 0.08, 0.025), vest, this.chest, 0, 0.12, 0.1);
    mesh(rbox(0.4, 0.1, 0.25, 0.02), vest, this.chest, 0, 0.0, 0);
    // magazine pouches on front + radio + hydration
    for (let i = 0; i < 3; i++) mesh(rbox(0.08, 0.12, 0.05, 0.012), pouch, this.chest, -0.1 + i * 0.1, 0.02, -0.155, true);
    mesh(rbox(0.07, 0.15, 0.05, 0.01), black, this.chest, 0.14, 0.2, 0.15, true);
    mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.25, 4), black, this.chest, 0.16, 0.4, 0.16, true);
    mesh(rbox(0.26, 0.28, 0.07, 0.03), pouch, this.chest, 0, 0.12, 0.17, true);
    // shoulder straps
    mesh(rbox(0.07, 0.04, 0.26, 0.01), vest, this.chest, 0.11, 0.33, 0);
    mesh(rbox(0.07, 0.04, 0.26, 0.01), vest, this.chest, -0.11, 0.33, 0);
    // neck + head
    mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), look.face === 'balaclava' ? black : skin, this.chest, 0, 0.36, 0);
    this.chest.add(this.head);
    this.head.position.set(0, 0.47, 0);
    const headGeo = new THREE.SphereGeometry(0.105, 16, 12);
    headGeo.scale(0.95, 1.08, 1.0);
    mesh(headGeo, look.face === 'balaclava' ? black : skin, this.head, 0, 0, 0);
    if (look.face === 'balaclava') {
      const eyes = mesh(rbox(0.13, 0.035, 0.02, 0.008), skin, this.head, 0, 0.015, -0.095);
      eyes.scale.set(1, 1, 1);
    } else {
      mesh(rbox(0.16, 0.08, 0.05, 0.02), black, this.head, 0, -0.04, -0.085); // face mask
    }
    // goggles / glasses
    mesh(rbox(0.17, 0.045, 0.03, 0.015), lens, this.head, 0, 0.02, -0.1);
    mesh(new THREE.TorusGeometry(0.105, 0.008, 4, 20), black, this.head, 0, 0.02, 0).rotation.x = Math.PI / 2;
    // helmet with ear cuts, NVG mount and side rails
    const helmGeo = new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    mesh(helmGeo, helmetM, this.head, 0, 0.03, 0.005);
    mesh(rbox(0.04, 0.035, 0.02, 0.006), metal, this.head, 0, 0.09, -0.125, true);
    mesh(rbox(0.05, 0.05, 0.08, 0.01), black, this.head, 0, 0.1, -0.15, true);
    mesh(rbox(0.02, 0.03, 0.14, 0.005), metal, this.head, 0.13, 0.05, 0.0, true);
    mesh(rbox(0.02, 0.03, 0.14, 0.005), metal, this.head, -0.13, 0.05, 0.0, true);
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 12), black, this.head, 0.12, -0.01, 0.0, true).rotation.z = Math.PI / 2; // headset
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 12), black, this.head, -0.12, -0.01, 0.0, true).rotation.z = Math.PI / 2;
    mesh(rbox(0.06, 0.04, 0.04, 0.01), helmetM, this.head, 0, 0.13, 0.1, true); // counterweight

    // limbs
    const capsule = (r: number, len: number) => {
      const g = new THREE.CapsuleGeometry(r, len, 4, 10);
      g.translate(0, -len / 2, 0);
      return g;
    };
    const makeLimb = (parent: THREE.Object3D, x: number, y: number, z: number, a: number, b: number, rU: number, rL: number, mat: THREE.Material, endMat: THREE.Material, isLeg: boolean, left: boolean): Limb => {
      const upper = new THREE.Group();
      upper.position.set(x, y, z);
      parent.add(upper);
      mesh(capsule(rU, a - rU), mat, upper);
      const lower = new THREE.Group();
      lower.position.y = -a;
      upper.add(lower);
      mesh(capsule(rL, b - rL), mat, lower);
      const end = new THREE.Group();
      end.position.y = -b;
      lower.add(end);
      if (isLeg) {
        mesh(rbox(0.11, 0.09, 0.27, 0.03), endMat, end, 0, -0.02, -0.05);
        mesh(rbox(0.12, 0.03, 0.28, 0.01), black, end, 0, -0.07, -0.05);
        mesh(rbox(0.11, 0.1, 0.06, 0.02), black, lower, 0, -0.02, -0.06, true); // kneepad
        if (left) mesh(rbox(0.07, 0.13, 0.05, 0.012), pouch, upper, 0.08, -0.18, 0, true); // thigh pouch
      } else {
        mesh(rbox(0.07, 0.09, 0.04, 0.015), endMat, end, 0, -0.04, 0);
        mesh(new THREE.CylinderGeometry(rU + 0.006, rU + 0.006, 0.06, 10), band, upper, 0, -0.08, 0); // armband (team ID)
        mesh(rbox(0.12, 0.1, 0.1, 0.03), vest, upper, 0, 0.0, 0, false); // shoulder pad
      }
      return { upper, lower, end, a, b };
    };
    const glove = black;
    this.armL = makeLimb(this.chest, -0.22, 0.28, 0, 0.29, 0.27, 0.05, 0.043, uniform, glove, false, true);
    this.armR = makeLimb(this.chest, 0.22, 0.28, 0, 0.29, 0.27, 0.05, 0.043, uniform, glove, false, false);
    this.legL = makeLimb(this.hips, -0.1, -0.06, 0, 0.44, 0.44, 0.075, 0.06, uniform, boots, true, true);
    this.legR = makeLimb(this.hips, 0.1, -0.06, 0, 0.44, 0.44, 0.075, 0.06, uniform, boots, true, false);

    // ~50 rigid parts become one skinned mesh per material (each part rides its own bone)
    this.details = skinMerge(this.root, new Set(this.details));

    this.chest.add(this.weaponMount);
    this.weaponMount.position.set(0.14, 0.2, -0.32);
    this.setWeapon(weaponId);
  }

  private light: THREE.Sprite | null = null;
  /** Weapon light glow (night). */
  setLight(on: boolean) {
    if (on && !this.light) {
      this.light = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightGlow(), color: 0xfff0d0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
      this.light.scale.setScalar(0.55);
    }
    if (!this.light) return;
    if (on && this.weapon && this.light.parent !== this.weapon.muzzle) this.weapon.muzzle.add(this.light);
    this.light.visible = on;
  }

  setWeapon(id: string) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    if (this.weapon) this.weaponMount.remove(this.weapon.root);
    this.weapon = buildWeapon(id, true);
    this.weapon.root.rotation.y = 0;
    this.weaponMount.add(this.weapon.root);
    if (this.light?.visible) this.weapon.muzzle.add(this.light);
    // pistols are held further forward
    if (id === 'pistol') this.weaponMount.position.set(0.05, 0.22, -0.42);
    else this.weaponMount.position.set(0.12, 0.2, -0.28);
  }

  /** Hide small details at distance (LOD). */
  setDetail(high: boolean) {
    if (high === this.lodHigh) return;
    this.lodHigh = high;
    for (const d of this.details) d.visible = high;
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = high;
    });
  }

  /** Ground height query used by the death physics. */
  ground: ((x: number, z: number, y: number) => number) | null = null;
  private dVel = new THREE.Vector3();
  private dSpin = 0;
  private dRoll = 0;
  private tumble = 0;
  private roll = 0;
  private limp: number[] = [0, 0, 0, 0, 0, 0];

  /**
   * Start the physical death: `force` 0..1 (0.15 rifle, 0.5 shotgun, 1 explosion)
   * launches the body along the damage direction, tumbling until it settles.
   */
  die(fromDir: THREE.Vector3, force = 0.15) {
    this.deathT = 0;
    this.prone = 0;
    this.hips.rotation.x = 0;
    // yaw first, then fall around the body's own axes
    this.root.rotation.order = 'YXZ';
    const local = fromDir.clone().applyAxisAngle(_up, -this.root.rotation.y);
    this.deathDir = local.z > 0 ? -1 : 1;
    const h = new THREE.Vector3(fromDir.x, 0, fromDir.z);
    if (h.lengthSq() < 1e-4) h.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    h.normalize();
    this.dVel.copy(h).multiplyScalar(0.6 + force * 7.5);
    this.dVel.y = force > 0.8 ? 4.5 + Math.random() * 2.5 : force * 1.2;
    this.dSpin = force > 0.8 ? (5 + Math.random() * 5) * this.deathDir : 0;
    this.dRoll = force > 0.8 ? (Math.random() - 0.5) * 6 : (Math.random() - 0.5) * 0.6;
    this.tumble = 0;
    this.roll = 0;
    for (let i = 0; i < this.limp.length; i++) this.limp[i] = Math.random() * 2 - 1;
  }

  private deathPhysics(dt: number) {
    const r = this.root.position;
    const v = this.dVel;
    r.addScaledVector(v, dt);
    v.y -= 20 * dt;
    const gy = this.ground ? this.ground(r.x, r.z, r.y) : 0;
    if (r.y <= gy) {
      r.y = gy;
      if (v.y < -3) v.y = -v.y * 0.25; // small bounce
      else v.y = 0;
      const f = Math.exp(-7 * dt);
      v.x *= f;
      v.z *= f;
      this.dSpin *= Math.exp(-5 * dt);
      this.dRoll *= Math.exp(-5 * dt);
      // settle the tumble on the nearest full turn so the body lies flat
      const target = Math.round(this.tumble / (Math.PI * 2)) * Math.PI * 2;
      this.tumble += (target - this.tumble) * (1 - Math.exp(-4 * dt));
      this.roll *= Math.exp(-3 * dt);
    }
    this.tumble += this.dSpin * dt;
    this.roll += this.dRoll * dt;
  }

  revive() {
    this.deathT = -1;
    this.reloadT = -1;
    this.root.rotation.x = 0;
    this.root.rotation.z = 0;
    this.head.rotation.z = 0;
    this.dVel.set(0, 0, 0);
    this.hips.position.y = 0.95;
    this.hips.rotation.set(0, 0, 0);
  }

  hit() {
    this.hitT = 0.25;
  }

  get muzzleWorld() {
    return this.weapon!.muzzle.getWorldPosition(new THREE.Vector3());
  }

  /**
   * speed: horizontal speed m/s; sprint flag; aiming flag.
   */
  update(dt: number, speed: number, sprinting: boolean, aiming: boolean) {
    if (this.deathT >= 0) {
      this.deathT += dt;
      if (this.deathT < 6) this.deathPhysics(dt);
      const t = clamp(this.deathT / 0.7, 0, 1);
      const e = t * t * (3 - 2 * t);
      // limp secondary motion: damped flailing that settles into a relaxed pose
      const T = this.deathT;
      const fl = Math.exp(-2.5 * T) * Math.sin(T * 13);
      const L = this.limp;
      // collapse: knees buckle, then fall
      this.hips.position.y = lerp(0.95, 0.18, e);
      this.root.rotation.x = this.deathDir * e * 1.45 + this.tumble;
      this.root.rotation.z = this.roll;
      this.spine.rotation.x = this.deathDir * e * 0.3 + fl * L[0] * 0.3;
      this.head.rotation.x = -this.deathDir * e * 0.4 + fl * L[1] * 0.5;
      this.head.rotation.z = L[1] * 0.4 * e;
      this.armL.upper.rotation.set(-e * (0.5 + L[2] * 0.6) + fl * 0.8, 0, -e * (1.1 + L[3] * 0.4));
      this.armR.upper.rotation.set(-e * (0.6 - L[3] * 0.6) - fl * 0.7, 0, e * (1.0 + L[2] * 0.4));
      this.armL.lower.rotation.x = -e * (0.4 + Math.abs(L[4]) * 0.8) + fl * 0.5;
      this.armR.lower.rotation.x = -e * (0.5 + Math.abs(L[5]) * 0.8) - fl * 0.5;
      this.legL.upper.rotation.x = -e * (0.4 + L[4] * 0.3) + fl * 0.4;
      this.legR.upper.rotation.x = e * (0.2 + L[5] * 0.3) - fl * 0.4;
      this.legL.lower.rotation.x = e * 0.9;
      this.legR.lower.rotation.x = e * 0.5;
      this.weaponMount.rotation.z = e * 1.2;
      this.weaponMount.position.y = 0.2 - e * 0.3;
      return;
    }
    this.weaponMount.rotation.z = 0;
    const crouch = this.crouch;
    const moving = speed > 0.3;
    const stride = sprinting ? 9.5 : moving ? 6.2 + speed * 0.4 : 0;
    this.phase += dt * stride * (crouch > 0.5 ? 0.8 : 1);
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    const amp = moving ? clamp(speed / 5, 0.3, 1) * (sprinting ? 1.25 : 0.85) : 0;
    // hips height: crouch & bob
    const baseH = lerp(0.95, 0.56, crouch);
    this.hips.position.y = baseH + (moving ? Math.abs(c) * 0.035 * amp : Math.sin(performance.now() / 900) * 0.006);
    this.hips.rotation.y = s * 0.08 * amp;
    this.spine.rotation.x = lerp(0.04, 0.32, crouch) + (sprinting ? 0.18 : 0);
    this.spine.rotation.y = -s * 0.06 * amp;
    // legs: walk cycle blended with a kneeling pose when crouched
    const legSwing = 0.65 * amp * (1 - crouch * 0.6);
    const kneeL = Math.max(0, -c) * 1.1 * amp + 0.05;
    const kneeR = Math.max(0, c) * 1.1 * amp + 0.05;
    this.legL.upper.rotation.x = lerp(s * legSwing, 1.4 + s * legSwing * 0.4, crouch);
    this.legR.upper.rotation.x = lerp(-s * legSwing, -0.15 - s * legSwing * 0.4, crouch);
    this.legL.lower.rotation.x = lerp(-kneeL, -1.4, crouch);
    this.legR.lower.rotation.x = lerp(-kneeR, -1.45, crouch);
    this.legL.end.rotation.x = -(this.legL.upper.rotation.x + this.legL.lower.rotation.x) * (1 - crouch * 0.2);
    this.legR.end.rotation.x = lerp(-(this.legR.upper.rotation.x + this.legR.lower.rotation.x), 0.9, crouch);
    // chest aim pitch (spine compensates for crouch lean)
    this.chest.rotation.x = clamp(this.aimPitch, -0.9, 0.9) - this.spine.rotation.x * 0.85 + (sprinting ? 0.15 : 0);
    this.head.rotation.x = 0;
    // weapon pose
    const flinch = this.hitT > 0 ? Math.sin((this.hitT / 0.25) * Math.PI) * 0.15 : 0;
    this.hitT = Math.max(0, this.hitT - dt);
    if (sprinting) {
      this.weaponMount.rotation.set(0.6, 0.9, 0.2);
      this.weaponMount.position.set(0.05, 0.1, -0.2);
    } else {
      const ready = aiming ? 0 : 0.18;
      this.weaponMount.rotation.set(-ready + flinch, 0, 0);
      const pistol = this.weaponId === 'pistol';
      this.weaponMount.position.set(pistol ? 0.05 : 0.12, pistol ? 0.22 : 0.2, pistol ? -0.42 : -0.28);
    }
    // prone: body flat along the facing direction, head and rifle up, a slow crawl when moving
    const pr = this.prone;
    this.hips.rotation.x = (-Math.PI / 2) * pr;
    if (pr > 0.001) {
      const crawl = moving ? Math.sin(this.phase * 0.6) : 0;
      this.hips.position.y = lerp(this.hips.position.y, 0.2, pr);
      this.hips.rotation.y *= 1 - pr;
      this.spine.rotation.x *= 1 - pr;
      this.spine.rotation.y = lerp(this.spine.rotation.y, crawl * 0.12, pr);
      this.chest.rotation.x = lerp(this.chest.rotation.x, clamp(this.aimPitch, -0.3, 0.5) * 0.35 + 0.12, pr);
      this.head.rotation.x = lerp(0, Math.PI / 2 * 0.78 - clamp(this.aimPitch, -0.3, 0.5) * 0.3, pr);
      this.legL.upper.rotation.x = lerp(this.legL.upper.rotation.x, 0.06 + crawl * 0.25, pr);
      this.legR.upper.rotation.x = lerp(this.legR.upper.rotation.x, 0.06 - crawl * 0.25, pr);
      this.legL.upper.rotation.z = -0.12 * pr;
      this.legR.upper.rotation.z = 0.12 * pr;
      this.legL.lower.rotation.x = lerp(this.legL.lower.rotation.x, -0.15 - Math.max(0, crawl) * 0.9, pr);
      this.legR.lower.rotation.x = lerp(this.legR.lower.rotation.x, -0.15 - Math.max(0, -crawl) * 0.9, pr);
      this.legL.end.rotation.x = lerp(this.legL.end.rotation.x, -1.2, pr);
      this.legR.end.rotation.x = lerp(this.legR.end.rotation.x, -1.2, pr);
      this.weaponMount.rotation.x = lerp(this.weaponMount.rotation.x, Math.PI / 2 - (moving ? 0.5 : 0.05), pr);
      this.weaponMount.rotation.y *= 1 - pr;
      this.weaponMount.rotation.z *= 1 - pr;
      this.weaponMount.position.lerp(_proneMount.set(0.1, 0.46, -0.16), pr);
    } else {
      this.legL.upper.rotation.z = 0;
      this.legR.upper.rotation.z = 0;
    }
    // reload: tilt weapon, left hand goes to the magazine
    let leftTarget = this.weapon!.leftHand;
    if (this.reloadT >= 0) {
      const r = Math.sin(clamp(this.reloadT, 0, 1) * Math.PI);
      this.weaponMount.rotation.z = r * 0.5;
      this.weaponMount.rotation.x = -r * 0.25;
      if (this.reloadT > 0.15 && this.reloadT < 0.85) leftTarget = this.weapon!.magWell;
      if (this.weapon!.mag) this.weapon!.mag.position.y = this.reloadT > 0.2 && this.reloadT < 0.6 ? -0.25 : 0;
    } else if (this.weapon!.mag) this.weapon!.mag.position.y = 0;
    // arm IK
    this.root.updateMatrixWorld(true);
    this.solveArm(this.armR, this.weapon!.rightHand, 1);
    this.solveArm(this.armL, leftTarget, -1);
  }

  /** Analytic two-bone IK so the hands stay on the weapon. */
  private solveArm(limb: Limb, target: THREE.Object3D, side: number) {
    const parent = limb.upper.parent!;
    const shoulder = limb.upper.position;
    target.getWorldPosition(_t);
    parent.worldToLocal(_t);
    _d.subVectors(_t, shoulder);
    let dist = _d.length();
    const a = limb.a, b = limb.b;
    dist = clamp(dist, Math.abs(a - b) + 0.01, a + b - 0.005);
    _d.normalize();
    // angle at shoulder between target dir and upper arm
    const cosA = (a * a + dist * dist - b * b) / (2 * a * dist);
    const angA = Math.acos(clamp(cosA, -1, 1));
    // pole: elbows point down and outward
    _pole.set(side * 0.6, -1, 0.3).normalize();
    _axis.crossVectors(_d, _pole).normalize();
    if (_axis.lengthSq() < 1e-6) _axis.set(1, 0, 0);
    _elbowDir.copy(_d).applyAxisAngle(_axis, -angA);
    // upper arm: local -Y must point along elbowDir
    _q.setFromUnitVectors(_down, _elbowDir);
    limb.upper.quaternion.copy(_q);
    // forearm: in upper's local space point toward target
    const elbow = _e.copy(shoulder).addScaledVector(_elbowDir, a);
    _fd.subVectors(_t, elbow).normalize();
    _qi.copy(_q).invert();
    _fd.applyQuaternion(_qi);
    limb.lower.quaternion.setFromUnitVectors(_down, _fd);
    // hand follows weapon orientation roughly
    limb.end.quaternion.identity();
  }
}

const _up = new THREE.Vector3(0, 1, 0);
const _down = new THREE.Vector3(0, -1, 0);
const _t = new THREE.Vector3();
const _d = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _elbowDir = new THREE.Vector3();
const _e = new THREE.Vector3();
const _fd = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();

let _glow: THREE.Texture | null = null;
function lightGlow() {
  if (_glow) return _glow;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,240,210,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c);
  _glow.colorSpace = THREE.SRGBColorSpace;
  return _glow;
}
const _proneMount = new THREE.Vector3();
