import * as THREE from 'three';
import { buildWeapon, type WeaponModel } from '../weapons/WeaponModels';
import type { HitZone, Team } from '../core/types';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { IS_TOUCH } from '../core/Device';
import { LODS, soldierAssets, type Scheme } from './SoldierAssets';
import { SoldierRig } from './SoldierRig';
import { Ragdoll } from './Ragdoll';
import { buildHeadPiece, type HatKind, type Pattern } from './Headgear';
import { gripsFor } from './Grips';
import { isSidearm } from '../weapons/WeaponData';

/** Who the soldier is and what they wear. */
export interface SoldierLook {
  /** Swatch colours for the menus and other cloth. */
  camo: string[];
  /** Body and face, 0-5. */
  person: number;
  scheme: Scheme;
  gear: Gear[];
  /** Worn instead of (or, for the face shield, on) a helmet. */
  hat?: HatKind;
  mask?: boolean;
  pattern?: Pattern;
  armband: number;
  /** Gloves, watch and sleeves, seen in first person. */
  hands?: { gloves: string; watch: string; sleeve: string };
}
export type Gear = 'helmet1' | 'helmet2' | 'nvg' | 'headset' | 'strap' | 'glasses' | 'goggles' | 'balaclava' | 'gaiter' | 'scarf' | 'admin' | 'radio' | 'pack' | 'holster' | 'dump' | 'knees';

const ALWAYS = ['uniform', 'boots', 'gloves', 'vest', 'mags', 'belt', 'band', 'eyeband', 'throat', 'eyes'];

/** Outfits handed out to the members of a team, so that no two look the same. */
const KITS: { person: number; gear: Gear[] }[] = [
  { person: 0, gear: ['helmet1', 'headset', 'glasses', 'strap', 'admin', 'radio', 'holster', 'knees'] },
  { person: 4, gear: ['helmet1', 'nvg', 'balaclava', 'admin', 'pack', 'dump', 'knees'] },
  { person: 1, gear: ['helmet2', 'strap', 'scarf', 'radio', 'pack', 'holster'] },
  { person: 3, gear: ['helmet2', 'goggles', 'gaiter', 'admin', 'dump', 'holster'] },
  { person: 5, gear: ['helmet1', 'headset', 'strap', 'scarf', 'radio', 'dump', 'knees'] },
  { person: 2, gear: ['helmet2', 'balaclava', 'glasses', 'admin', 'radio', 'pack', 'holster'] },
];
const CAMO: Record<Team, string[]> = { blue: ['#525f6b', '#363f48', '#737e8a', '#23292f'], red: ['#7c6a4d', '#4c4130', '#9a8761', '#322a1f'] };
export const BAND: Record<Team, number> = { blue: 0x2e7cff, red: 0xe0322a };

/** Look of the n-th member of a team. */
export function teamLook(team: Team, n: number): SoldierLook {
  const k = KITS[(n + (team === 'red' ? 1 : 0)) % KITS.length];
  return { camo: CAMO[team], person: k.person, scheme: team, gear: k.gear, armband: BAND[team] };
}

interface Foot {
  /** World position and facing of the sole. */
  p: THREE.Vector3;
  yaw: number;
  from: THREE.Vector3;
  fromYaw: number;
  /** plant: stands still; gait: swinging in the walk cycle; step: a single adjusting step. */
  mode: 'plant' | 'gait' | 'step';
  t: number;
  /** Heel raise (+) or toe raise (-) in radians. */
  pitch: number;
  lift: number;
}

const STAND = 0.955;
const KNEEL = 0.5;
const CROUCH_WALK = 0.68;

/**
 * Soldier: one skinned body with separately chosen gear. Movement is computed, not played back:
 * feet are planted on the ground and step after the body, hands reach for the weapon, and the
 * torso, head and eyes react to aiming, running, wounds and hits.
 */
export class SoldierModel {
  readonly root = new THREE.Group();
  /** Points of the body used for hit detection and eye height. */
  readonly hips: THREE.Object3D;
  readonly chest: THREE.Object3D;
  readonly head = new THREE.Object3D();
  readonly weaponMount = new THREE.Group();
  readonly rig: SoldierRig;
  private body: THREE.SkinnedMesh;
  private face: THREE.SkinnedMesh;
  private parts: string[];
  private pieces: THREE.Group[] = [];
  private sphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35);
  weapon: WeaponModel | null = null;
  private weaponId = '';
  private lod = -1;
  /** Where the scene is seen from; decides the level of detail. */
  static readonly view = { at: new THREE.Vector3(), zoom: 1 };
  static setView(camera: THREE.PerspectiveCamera) {
    SoldierModel.view.at.copy(camera.position);
    // a scope brings distant soldiers close
    SoldierModel.view.zoom = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((75 * Math.PI) / 360);
  }

  // --- inputs set by the owner
  crouch = 0;
  /** 0..1 lying down. */
  prone = 0;
  aimPitch = 0;
  reloadT = -1;
  /** Badly wounded: limps. */
  hurt = false;
  /** World point the soldier is watching. */
  lookAt: THREE.Vector3 | null = null;
  /** Ground height query. */
  ground: ((x: number, z: number, y: number) => number) | null = null;

  // --- animation state
  private feet: [Foot, Foot];
  private phase = Math.random();
  private last = new THREE.Vector3(1e9, 0, 0);
  private vel = new THREE.Vector3();
  private slow = new THREE.Vector3();
  private moving = 0;
  private aim = 0;
  private sprint = 0;
  private pelvisY = 0;
  private limp = 0;
  private limpSide: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
  private buckle = 0;
  private buckleSide: 0 | 1 = 0;
  private exert = 0;
  private breath = Math.random() * 6;
  private blink = Math.random() * 3;
  private glance = { yaw: 0, pitch: 0, t: 0 };
  private gaze = { yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0 };
  /** Damped springs: pitch, yaw, roll of the torso and of the head. */
  private spring = { x: new THREE.Vector3(), v: new THREE.Vector3(), hx: new THREE.Vector3(), hv: new THREE.Vector3() };
  private kick = 0;
  private doll: Ragdoll | null = null;
  private knifed: { t: number; dir: THREE.Vector3 } | null = null;
  private drop = new THREE.Vector3();

  constructor(readonly look: SoldierLook, weaponId = 'ak') {
    const g = new Set<string>(look.gear);
    this.parts = [...ALWAYS, ...look.gear];
    if (!g.has('balaclava')) {
      this.parts.push('brow');
      if (!g.has('gaiter')) this.parts.push('jaw');
    }
    const rig = (this.rig = new SoldierRig(look.person));
    this.root.add(rig.bones[0]);
    const mesh = (mat: 0 | 1, m: THREE.Material) => {
      const s = new THREE.SkinnedMesh(soldierAssets.geometry(look.person, this.parts, mat, 1), m);
      s.bind(rig.skeleton, new THREE.Matrix4());
      s.boundingSphere = this.sphere;
      s.castShadow = s.receiveShadow = true;
      this.root.add(s);
      return s;
    };
    this.body = mesh(0, soldierAssets.bodyMaterial(look.scheme, look.armband));
    this.face = mesh(1, soldierAssets.headMaterial(look.person));
    this.hips = rig.bones[rig.id.hips];
    this.chest = rig.bones[rig.id.chest];
    rig.bones[rig.id.head].add(this.head);
    this.head.position.copy(rig.J.headC).sub(rig.J.head);
    for (const k of [look.hat, look.mask ? ('gasmask' as const) : undefined]) if (k) this.pieces.push(buildHeadPiece(k, look.camo, look.pattern));
    if (this.pieces.length) this.head.add(...this.pieces);
    const foot = (): Foot => ({ p: new THREE.Vector3(), yaw: 0, from: new THREE.Vector3(), fromYaw: 0, mode: 'plant', t: 0, pitch: 0, lift: 0 });
    this.feet = [foot(), foot()];
    this.root.add(this.weaponMount);
    this.setWeapon(weaponId);
    this.setDistance(15);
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

  /** Empty hands (a captive). */
  disarm(on: boolean) {
    this.weaponMount.visible = !on;
  }

  setWeapon(id: string) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    if (this.weapon) this.weaponMount.remove(this.weapon.root);
    this.weapon = buildWeapon(id, true);
    this.weaponMount.add(this.weapon.root);
    if (this.light?.visible) this.weapon.muzzle.add(this.light);
  }

  /** Level of detail for a viewer at this distance in metres. */
  private setDistance(d: number) {
    const k = d * SoldierModel.view.zoom * (IS_TOUCH ? 1.45 : 1) * (this.lod > 0 ? 1.06 : 1);
    const lod = k < 9 ? 0 : k < 24 ? 1 : k < 55 ? 2 : LODS - 1;
    if (lod === this.lod) return;
    this.lod = lod;
    this.body.geometry = soldierAssets.geometry(this.look.person, this.parts, 0, lod);
    this.face.geometry = soldierAssets.geometry(this.look.person, this.parts, 1, lod);
    this.body.castShadow = lod < 3;
    this.face.castShadow = lod < 2;
    for (const p of this.pieces) for (const m of p.children) m.castShadow = lod < 2 && m.userData.solid;
    this.weapon?.root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = lod < 2) : 0));
  }

  /**
   * Death: the body goes limp and is pushed along the damage direction.
   * `force` 0..1 (0.15 rifle, 0.5 shotgun, 1 explosion).
   */
  die(fromDir: THREE.Vector3, force = 0.15, zone: HitZone = 'chest', knifed = false) {
    if (this.doll || this.knifed) return;
    if (knifed && this.prone < 0.3 && this.last.x < 1e8) {
      // doubles over the blade first, then the legs go
      this.knifed = { t: 0, dir: fromDir.clone() };
      this.hit('stomach', fromDir, 1.5);
      this.buckleSide = Math.random() < 0.5 ? 0 : 1;
      return;
    }
    const r = this.root;
    if (this.last.x > 1e8) this.update(0, 0, false, false);
    const yaw = r.rotation.y;
    const dir = _v1.set(fromDir.x, 0, fromDir.z);
    if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    dir.normalize().multiplyScalar(0.7 + force * 5.5);
    dir.y = force > 0.8 ? 4 + Math.random() * 2 : force;
    toLocal(dir, yaw);
    const v = toLocal(_v2.copy(this.vel).clampLength(0, 5), yaw);
    const at = zone === 'head' ? 1.65 : zone === 'chest' ? 1.35 : zone === 'stomach' ? 1.05 : 0.6;
    this.drop.set(v.x * 0.7 + dir.x * 0.3, 0.6, v.z * 0.7 + dir.z * 0.3);
    this.doll = new Ragdoll(this.rig, v, dir, at * (1 - this.crouch * 0.4), (x, z, y) => {
      if (!this.ground) return 0;
      _g.set(x, 0, z).applyAxisAngle(_Y, yaw);
      const h = this.ground(r.position.x + _g.x, r.position.z + _g.z, r.position.y + y) - r.position.y;
      return Number.isFinite(h) ? h : 0;
    });
    this.lids(0.75);
  }

  revive() {
    this.doll = null;
    this.knifed = null;
    this.reloadT = -1;
    this.root.rotation.x = this.root.rotation.z = 0;
    this.last.x = 1e9;
    this.limp = this.buckle = this.exert = 0;
    this.hurt = false;
    this.spring.x.set(0, 0, 0);
    this.spring.v.set(0, 0, 0);
    this.spring.hx.set(0, 0, 0);
    this.spring.hv.set(0, 0, 0);
    this.sphere.center.set(0, 0.95, 0);
  }

  /** Struck: the hit part gives way along the direction of the blow (world space). */
  hit(zone: HitZone = 'chest', dir: THREE.Vector3 | null = null, strength = 1) {
    if (this.doll) return;
    const d = dir ? toLocal(_v1.copy(dir), this.root.rotation.y) : _v1.set(Math.random() - 0.5, 0, 0.8);
    const k = strength * (0.8 + Math.random() * 0.4);
    const S = this.spring;
    if (zone === 'head') S.hv.add(_v2.set(d.z * 11, d.x * 6, -d.x * 8).multiplyScalar(k));
    else if (zone === 'limb') {
      this.buckle = Math.min(1, this.buckle + 0.75 * k);
      this.buckleSide = Math.random() < 0.5 ? 0 : 1;
      this.limpSide = this.buckleSide;
      S.v.add(_v2.set(-2.5, 0, this.buckleSide ? -2 : 2).multiplyScalar(k));
    } else {
      const side = Math.random() < 0.5 ? -1 : 1;
      // in the stomach the body folds, in the chest it is thrown back and twists
      S.v.add(_v2.set(zone === 'stomach' ? -5 : d.z * 6, side * 4 + d.x * 3, -d.x * 4).multiplyScalar(k));
      S.hv.add(_v2.set(-4, side * 2, 0).multiplyScalar(k));
    }
  }

  /** Recoil of a shot. */
  fire(power = 1) {
    this.kick = Math.min(1.6, this.kick + 0.7 * power);
  }

  get muzzleWorld() {
    return this.weapon!.muzzle.getWorldPosition(new THREE.Vector3());
  }

  private floor(x: number, z: number) {
    const y = this.root.position.y;
    if (!this.ground) return y;
    const h = this.ground(x, z, y);
    return Number.isFinite(h) && Math.abs(h - y) < 0.55 ? h : y;
  }

  /** speed: horizontal speed m/s; sprint flag; aiming flag. */
  update(dt: number, speed: number, sprinting: boolean, aiming: boolean) {
    dt = Math.min(dt, 0.1);
    const rig = this.rig, id = rig.id, R = this.root;
    this.setDistance(R.position.distanceTo(SoldierModel.view.at));
    if (this.doll) {
      if (this.doll.asleep) return;
      this.doll.update(dt);
      this.sphere.center.copy(rig.p[0]);
      this.dropWeapon(dt);
      return;
    }
    let fold = 0;
    if (this.knifed) {
      const k = this.knifed;
      k.t += dt;
      if (k.t > 0.62) {
        this.knifed = null;
        this.die(k.dir, 0.02, 'stomach');
        return;
      }
      fold = smoothstep(0, 0.22, k.t) * 0.55 + smoothstep(0.3, 0.62, k.t) * 0.35;
      this.buckle = Math.max(this.buckle, smoothstep(0.12, 0.6, k.t) * 2.6);
      this.lids(0.6);
      speed = 0;
      aiming = sprinting = false;
    }
    const yaw = R.rotation.y, pos = R.position;
    // --- velocity from the real displacement, so that feet match the ground at any speed
    const jump = this.last.distanceToSquared(pos) > 2.2;
    if (jump) {
      this.vel.set(0, 0, 0);
      this.slow.set(0, 0, 0);
      this.moving = 0;
      this.pelvisY = 0;
    } else if (dt > 0) {
      _v1.subVectors(pos, this.last).setY(0).divideScalar(dt);
      this.vel.lerp(_v1, 1 - Math.exp(-14 * dt));
      this.slow.lerp(this.vel, 1 - Math.exp(-4 * dt));
    }
    this.last.copy(pos);
    const spd = this.vel.length();
    const pr = smoothstep(0, 1, this.prone);
    const crouch = this.crouch * (1 - pr);
    const walking = speed > 0.25 && spd > 0.2;
    this.moving = damp(this.moving, walking ? 1 : 0, 9, dt);
    this.aim = damp(this.aim, aiming && !sprinting ? 1 : 0, 9, dt);
    this.sprint = damp(this.sprint, sprinting && walking && spd > 2.6 ? 1 : 0, 8, dt);
    this.limp = damp(this.limp, this.hurt ? 1 : 0, 2, dt);
    this.exert = clamp(this.exert + (this.sprint > 0.5 ? dt / 6 : -dt / 9), 0, 1);
    this.buckle = damp(this.buckle, 0, 3.2, dt);
    this.kick = damp(this.kick, 0, 16, dt);
    const run = smoothstep(2.4, 4.4, spd) * (1 - crouch);
    const mv = this.moving, aim = this.aim, sp = this.sprint, limp = this.limp * (1 - pr);
    const kneel = crouch * (1 - mv);

    // --- feet
    if (jump) for (let i = 0; i < 2; i++) this.home(i, kneel, this.feet[i].p, true);
    const cycle = clamp(0.75 + 0.42 * spd - 0.05 * run * spd, 0.8, 2.75) * (1 - 0.18 * crouch) * (1 - 0.15 * limp);
    if (walking) this.phase = (this.phase + (spd / cycle) * dt) % 1;
    this.stepFeet(dt, walking && pr < 0.5, spd, cycle, lerp(0.62, 0.36, run), run, kneel, limp);

    // --- pelvis
    const mid = this.phase - lerp(0.31, 0.18, run);
    const beat = Math.cos(mid * Math.PI * 4), swing = Math.cos(mid * Math.PI * 2);
    const amp = mv * clamp(spd / 3, 0.35, 1);
    let low = 0;
    for (const f of this.feet) low = Math.min(low, f.p.y - pos.y);
    this.pelvisY = damp(this.pelvisY, clamp(low, -0.4, 0), 12, dt);
    const limpDip = limp * mv * Math.max(0, this.limpSide ? -swing : swing);
    this.breath += dt * (1.5 + this.exert * 3.6);
    const br = Math.sin(this.breath) * (1 + this.exert * 2.2);
    let hy = lerp(STAND - 0.03 * mv - 0.035 * run, lerp(KNEEL, CROUCH_WALK, mv), crouch) + this.pelvisY;
    hy += beat * amp * lerp(0.016, -0.035, run) - limpDip * 0.045 - this.buckle * 0.13 + br * 0.002;
    const face = toLocal(_v1.copy(this.vel), yaw);
    const acc = toLocal(_v2.subVectors(this.vel, this.slow), yaw);
    const lean = lerp(0.05 + aim * 0.09, 0.34 - 0.1 * kneel, crouch) + clamp(-face.z * 0.028, -0.08, 0.16) + sp * 0.12 + clamp(-acc.z * 0.07, -0.16, 0.16) + limp * 0.1 + fold;
    const bank = clamp(acc.x * 0.07, -0.14, 0.14) + clamp(face.x * 0.012, -0.05, 0.05);
    const pistol = isSidearm(this.weaponId);
    const blade = lerp(-0.42, -0.12, pistol ? 1 : 0) * (1 - sp) * (1 - pr);
    const S = this.spring;
    for (const [x, v, k, c] of [[S.x, S.v, 130, 13], [S.hx, S.hv, 170, 15]] as const) {
      for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n; i < n; i++) {
        v.addScaledVector(x, -k * h).multiplyScalar(Math.exp(-c * h));
        x.addScaledVector(v, h);
      }
      x.clampLength(0, 0.7);
    }
    const pitch = clamp(this.aimPitch, -1.1, 1.1);
    const hipYaw = -swingAt(this.phase) * 0.13 * amp;
    // sway over the standing foot
    _p.set(-swing * lerp(0.028, 0.012, run) * amp + (this.limpSide ? 0.03 : -0.03) * limpDip * -1, hy, 0.04 - lean * 0.09 + kneel * 0.05);
    eul(_q1, -lean * 0.45 + pitch * 0.06, hipYaw + blade * 0.3, -bank * 0.6 - swing * 0.045 * amp * (1 - run * 0.5) + (this.limpSide ? -1 : 1) * limpDip * 0.09);
    eul(_q2, -lean + pitch * 0.5 + br * 0.008 + S.x.x - this.kick * -0.012, blade - hipYaw * 0.8 + S.x.y, -bank + S.x.z + (aim * 0.04 - (this.limpSide ? 1 : -1) * limpDip * 0.08));
    if (pr > 0.001) {
      const crawl = Math.sin(this.phase * Math.PI * 2) * mv;
      _p.lerp(_v1.set(crawl * 0.03, 0.17 + this.pelvisY, 0.25), pr);
      _q1.slerp(eul(_q3, -Math.PI / 2 + 0.04, 0, crawl * 0.12), pr);
      _q2.slerp(eul(_q3, -Math.PI / 2 + 0.42 + clamp(pitch, -0.2, 0.5) * 0.5 + S.x.x * 0.5, crawl * 0.1, -crawl * 0.1), pr);
    }
    rig.setRoot(_p, _q1);
    rig.set(id.spine, _q3.copy(_q1).slerp(_q2, 0.35));
    rig.set(id.spine2, _q3.copy(_q1).slerp(_q2, 0.7));
    rig.set(id.chest, _q2);

    // --- legs
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], sx = i ? 1 : -1;
      const a = toLocal(_v1.subVectors(f.p, pos), yaw);
      // the ankle turns around the ball of the foot while the heel is up
      const up = Math.max(0, f.pitch), fy = f.yaw - yaw;
      eul(_q3, -f.pitch, fy, 0);
      a.y += 0.0985 + f.lift + Math.sin(up) * 0.145;
      const fwd = -(1 - Math.cos(up)) * 0.145 + (up > 0 ? 0 : -f.pitch * -0.03);
      a.x += -Math.sin(fy) * fwd;
      a.z += -Math.cos(fy) * fwd;
      const pole = _v2.set(-Math.sin(fy) + sx * (0.12 + crouch * 0.25), 0, -Math.cos(fy));
      if (i) pole.lerp(_v3.set(0.25, -1, -0.35), kneel);
      if (pr > 0.001) {
        const c = Math.max(0, sx * Math.sin(this.phase * Math.PI * 2)) * mv;
        a.lerp(_v3.set(sx * (0.2 + c * 0.2), 0.09 + this.pelvisY, 1.1 - c * 0.35), pr);
        pole.lerp(_v3.set(sx, 0.12 - c * 0.1, 0), pr);
        _q3.slerp(eul(_q4, -2.35, -sx * 0.5, 0), pr);
      }
      rig.leg(i as 0 | 1, a, pole, _q3, (f.mode === 'gait' ? 0.4 : 1) * up * (1 - pr));
    }
    this.watch(dt, yaw, pitch, aim * (1 - sp), sp, pr);
    this.holdWeapon(pitch, aim, sp, pr, br, swing * amp, beat * amp, pistol);
    this.sphere.center.set(0, lerp(0.95, 0.3, pr), 0);
  }

  /** Where a foot rests while standing. */
  private home(i: number, kneel: number, out: THREE.Vector3, place = false) {
    const f = this.feet[i], s = i ? 1 : -1, yaw = this.root.rotation.y;
    const stand = i ? 0.15 : -0.13;
    out.set(s * lerp(0.135, 0.14, kneel), 0, lerp(stand, i ? 0.36 : -0.26, kneel)).applyAxisAngle(_Y, yaw).add(this.root.position);
    out.y = this.floor(out.x, out.z);
    if (place) {
      f.yaw = yaw + (i ? -0.45 : 0.06);
      f.mode = 'plant';
      f.lift = f.pitch = 0;
    }
    return out;
  }

  private stepFeet(dt: number, walking: boolean, spd: number, cycle: number, duty: number, run: number, kneel: number, limp: number) {
    const yaw = this.root.rotation.y, pos = this.root.position;
    const T = cycle / Math.max(spd, 0.3);
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], other = this.feet[1 - i];
      if (walking) {
        const d = duty + (limp > 0.01 ? (i === this.limpSide ? -0.13 : 0.06) * limp : 0);
        const ph = (this.phase + (i ? 0.5 : 0)) % 1;
        if (ph < d) {
          const s = ph / d;
          if (f.mode !== 'plant') {
            f.mode = 'plant';
            f.p.y = this.floor(f.p.x, f.p.z);
          }
          f.lift = 0;
          // land on the heel, roll over, push off from the ball
          f.pitch = s < 0.18 ? -0.22 * (1 - s / 0.18) * (1 - run * 0.7) : smoothstep(0.55, 1, s) * lerp(0.55, 0.95, run);
          // left behind (blocked, pushed or very fast): follow
          _v1.subVectors(f.p, pos).setY(0);
          if (_v1.length() > 0.95) f.p.sub(_v1.multiplyScalar(1 - 0.95 / _v1.length()));
        } else {
          const t = (ph - d) / (1 - d);
          if (f.mode !== 'gait') {
            f.mode = 'gait';
            f.from.copy(f.p);
            f.fromYaw = f.yaw;
            f.t = t;
          }
          // land where the hip will be in the middle of the next stance
          const ahead = Math.min(((1 - t) * (1 - d) + d * 0.5) * T, 0.6);
          _v1.set((i ? 1 : -1) * lerp(0.1, 0.06, run), 0, 0).applyAxisAngle(_Y, yaw).add(pos).addScaledVector(this.vel, ahead);
          const u = clamp((t - f.t) / Math.max(0.05, 1 - f.t), 0, 1), e = u * u * (3 - 2 * u);
          f.p.lerpVectors(f.from, _v1, e);
          f.p.y = lerp(f.from.y, this.floor(_v1.x, _v1.z), e);
          f.yaw = f.fromYaw + turn(f.fromYaw, yaw + (i ? -0.12 : 0.12)) * e;
          f.lift = Math.sin(Math.PI * Math.min(1, u * 1.05)) * lerp(0.07, 0.24, run) * (1 - 0.5 * limp * (i === this.limpSide ? 1 : 0)) + Math.max(0, f.p.y - f.from.y) * Math.sin(Math.PI * u);
          f.pitch = lerp(lerp(0.55, 0.95, run), -0.22 * (1 - run), smoothstep(0.1, 0.85, u));
        }
        continue;
      }
      // standing: a foot that ended up too far from its place takes a step
      const want = this.home(i, kneel, _v2), wantYaw = yaw + (i ? -0.45 : 0.06) * (1 - kneel);
      const rest = i ? 0.95 * kneel : 0;
      if (f.mode === 'plant') {
        f.pitch = damp(f.pitch, rest, 10, dt);
        f.lift = damp(f.lift, 0, 14, dt);
        const off = Math.hypot(f.p.x - want.x, f.p.z - want.z);
        const worse = off >= Math.hypot(other.p.x - pos.x, other.p.z - pos.z) - 9;
        if (other.mode === 'plant' && worse && (off > 0.13 || Math.abs(turn(f.yaw, wantYaw)) > 0.5)) {
          f.mode = 'step';
          f.t = 0;
          f.from.copy(f.p);
          f.fromYaw = f.yaw;
        }
      } else {
        if (f.mode === 'gait') {
          f.mode = 'step';
          f.t = 0;
          f.from.copy(f.p);
          f.fromYaw = f.yaw;
        }
        f.t = Math.min(1, f.t + dt / 0.3);
        const e = f.t * f.t * (3 - 2 * f.t);
        f.p.lerpVectors(f.from, want, e);
        f.yaw = f.fromYaw + turn(f.fromYaw, wantYaw) * e;
        f.lift = Math.max(Math.sin(Math.PI * f.t) * 0.06, f.lift * (1 - e));
        f.pitch = lerp(f.pitch, Math.sin(Math.PI * f.t) * 0.3 + rest * e, 0.5);
        if (f.t >= 1) f.mode = 'plant';
      }
    }
  }

  /** Head, eyes and lids. */
  private watch(dt: number, yaw: number, pitch: number, aim: number, sprint: number, prone: number) {
    const rig = this.rig, id = rig.id, g = this.glance, z = this.gaze;
    let wy = 0, wp = pitch;
    if (this.lookAt) {
      const d = toLocal(_v1.copy(this.lookAt).sub(this.root.position), yaw);
      d.y -= 1.6 - this.crouch * 0.5;
      wy = clamp(Math.atan2(-d.x, -d.z), -1.15, 1.15);
      wp = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.8, 0.8);
    } else if (aim < 0.5) {
      g.t -= dt;
      if (g.t <= 0) {
        g.t = 0.9 + Math.random() * 2.6;
        const wide = Math.random() < 0.35;
        g.yaw = (Math.random() * 2 - 1) * (sprint > 0.5 ? 0.25 : wide ? 0.95 : 0.4);
        g.pitch = (Math.random() - 0.55) * 0.28;
      }
      wy = g.yaw;
      wp = pitch * 0.5 + g.pitch;
    }
    z.yaw = damp(z.yaw, wy, 5.5, dt);
    z.pitch = damp(z.pitch, wp, 7, dt);
    // the eyes arrive first, the head catches up
    z.eyeYaw = damp(z.eyeYaw, clamp(wy - z.yaw, -0.45, 0.45), 24, dt);
    z.eyePitch = damp(z.eyePitch, clamp(wp - z.pitch, -0.3, 0.3), 24, dt);
    const hs = this.spring.hx, rifle = isSidearm(this.weaponId) ? 0.2 : 1;
    // cheek on the stock while aiming
    eul(_q3, z.pitch - 0.17 * aim * rifle + hs.x + this.kick * 0.012, z.yaw + hs.y + aim * 0.1 * rifle, -0.2 * aim * rifle * (1 - prone * 0.5) + hs.z);
    rig.set(id.neck, _q4.copy(rig.q[id.chest]).slerp(_q3, 0.45));
    rig.set(id.head, _q3);
    rig.local(id.jaw, _q4.setFromAxisAngle(_X, -0.04 * this.exert * (1 + Math.sin(this.breath))));
    if (this.lod > 1) return;
    eul(_q4, z.eyePitch, z.eyeYaw, 0);
    rig.local(id.eyeL, _q4);
    rig.local(id.eyeR, _q4);
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = Math.random() < 0.15 ? 0.12 : 1.8 + Math.random() * 3.5;
    this.lids(this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0);
  }

  private lids(closed: number) {
    const { rig } = this;
    _q4.setFromAxisAngle(_X, -0.62 * closed);
    rig.local(rig.id.lidL, _q4);
    rig.local(rig.id.lidR, _q4);
  }

  /** Weapon in the shoulder, low-ready, across the chest or being reloaded, and both hands on it. */
  private holdWeapon(pitch: number, aim: number, sp: number, pr: number, br: number, sway: number, beat: number, pistol: boolean) {
    const rig = this.rig, id = rig.id, W = this.weapon!, M = this.weaponMount, chest = id.chest;
    const g = gripsFor(this.weaponId);
    const low = (1 - aim) * (1 - sp) * (1 - pr);
    // orientation
    eul(_q1, pitch + low * (pistol ? -0.75 : -0.5) + this.kick * 0.03 + br * 0.003 + this.spring.x.x * 0.7, low * 0.28 + sway * 0.03 + this.spring.x.y * 0.6, low * 0.1);
    if (sp > 0.01) _q1.slerp(eul(_q3, -0.42 + beat * 0.05, 0.95 + sway * 0.14, 0.25), sp);
    // position: butt in the pocket of the shoulder, or both arms out for a pistol
    if (pistol) _v1.set(0.02, 1.47 - 0.17 * low, -0.02);
    else _v1.set(0.112, 1.51 - 0.06 * low, -0.12);
    rig.carried(chest, _v1, _p);
    _p.add(_v2.set(0, 0, -g.pull + low * (pistol ? 0.1 : 0.02) + this.kick * 0.035).applyQuaternion(_q1));
    if (g.high) _p.y += g.high;
    if (sp > 0.01) _p.lerp(rig.carried(chest, _v1.set(0.13 + sway * 0.03, 1.2 + beat * 0.02, -0.34), _v2), sp);
    if (pr > 0.001) _p.lerp(_v1.set(0.1, 0.27 + this.pelvisY, rig.p[chest].z - 0.62), pr);
    // reload: the weapon tilts toward the magazine hand
    const r = this.reloadT, rl = r >= 0 && r < 1 ? smoothstep(0, 0.14, r) * (1 - smoothstep(0.86, 1, r)) : 0;
    if (rl > 0) {
      _q1.multiply(eul(_q3, 0.22 * rl, 0, 0.5 * rl));
      _p.y -= 0.05 * rl;
      _p.z += 0.04 * rl;
    }
    M.position.copy(_p);
    M.quaternion.copy(_q1);
    const mag = W.mag;
    if (mag) {
      mag.position.set(0, 0, 0);
      mag.visible = true;
    }
    // collar bones follow the arms
    rig.local(id.clavL, eul(_q3, 0, -0.16 * (1 - sp), 0.03 * br * -0.3));
    rig.local(id.clavR, eul(_q3, 0, 0.05, 0.1 * aim));

    // right hand on the grip
    const wrist = this.grab(W.rightHand.position, g.right, _q1, _p, _v1);
    rig.arm(1, wrist, _v2.set(0.62 - pr * 0.1, -1, 0.35), _q2.copy(_q1).multiply(g.right.q));
    rig.fingers(1, [g.right.curl[0] * (aim > 0.5 ? 1 : 0.45), g.right.curl[1], g.right.curl[2]]);

    // left hand: on the fore-end, or busy with the magazine
    const fetch = r >= 0 ? smoothstep(0.08, 0.2, r) * (1 - smoothstep(0.74, 0.9, r)) : 0;
    const pouch = r >= 0 ? smoothstep(0.26, 0.42, r) * (1 - smoothstep(0.48, 0.64, r)) : 0;
    const L = _v3.copy(W.leftHand.position);
    const t = this.grab(L, g.left, _q1, _p, _v1);
    // short arms or a long barrel: hold it as far forward as the arm reaches
    rig.set(id.uarmL, rig.q[id.uarmL]);
    const sh = rig.p[id.uarmL], reach = (rig.armA + rig.armB) * 0.97;
    for (let k = 0; k < 6 && t.distanceTo(sh) > reach && L.z < -0.12; k++) {
      L.z += Math.max(0.01, t.distanceTo(sh) - reach);
      this.grab(L, g.left, _q1, _p, t);
    }
    _q2.copy(_q1).multiply(g.left.q);
    if (fetch > 0) {
      this.grab(W.magWell.position, g.mag, _q1, _p, _v2);
      rig.carried(chest, _v3.set(-0.1, 1.1, -0.3), _v4);
      _v2.lerp(_v4, pouch);
      const free = _v2.clone();
      t.lerp(free, fetch);
      _q2.slerp(_q4.copy(_q1).multiply(g.mag.q), fetch);
      if (mag && r > 0.2 && r < 0.66) {
        // the magazine travels with the hand
        this.grab(W.magWell.position, g.mag, _q1, _p, _v4);
        mag.position.copy(free.sub(_v4).applyQuaternion(_q3.copy(_q1).invert()));
        mag.visible = pouch < 0.93;
      }
    }
    rig.arm(0, t, _v2.set(-0.4 - pr * 0.3, -1, 0.05), _q2);
    rig.fingers(0, fetch > 0.5 ? g.mag.curl : g.left.curl);
  }

  /** Wrist position for a grip at an anchor of the weapon. */
  private grab(anchor: THREE.Vector3, g: { wrist: THREE.Vector3 }, q: THREE.Quaternion, p: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(anchor).add(g.wrist).applyQuaternion(q).add(p);
  }

  private dropWeapon(dt: number) {
    const m = this.weaponMount, v = this.drop;
    v.y -= 9.8 * dt;
    m.position.addScaledVector(v, dt);
    _g.copy(m.position).applyAxisAngle(_Y, this.root.rotation.y).add(this.root.position);
    const y = (this.ground ? this.floor(_g.x, _g.z) : this.root.position.y) - this.root.position.y + 0.035;
    if (m.position.y < y) {
      m.position.y = y;
      v.y = v.y < -2 ? -v.y * 0.2 : 0;
      v.x *= Math.exp(-9 * dt);
      v.z *= Math.exp(-9 * dt);
    }
    // lies down on its side
    const e = new THREE.Euler().setFromQuaternion(m.quaternion, 'YXZ');
    e.x = damp(e.x, 0, 7, dt);
    e.z = damp(e.z, Math.PI / 2, 7, dt);
    m.quaternion.setFromEuler(e);
  }
}

/** Fore-and-aft swing of the left leg over the walk cycle (+1 forward). */
const swingAt = (ph: number) => Math.cos(ph * Math.PI * 2);
/** Shortest turn from one heading to another. */
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const toLocal = (v: THREE.Vector3, yaw: number) => v.applyAxisAngle(_Y, -yaw);
const eul = (q: THREE.Quaternion, x: number, y: number, z: number) => q.setFromEuler(_e.set(x, y, z, 'YXZ'));

const _X = new THREE.Vector3(1, 0, 0);
const _Y = new THREE.Vector3(0, 1, 0);
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _g = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _q4 = new THREE.Quaternion();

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
