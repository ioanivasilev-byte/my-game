import * as THREE from 'three';
import { gunAssets } from './GunAssets';
import { dressWeapon, buildWeapon, buildGrenade, buildKnife, buildShell, shellCasingGeometry, brassMaterial, type WeaponModel } from './WeaponModels';
import { muzzleFlashTexture } from '../assets/ProceduralTextures';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { audio } from '../audio/AudioEngine';
import { isSidearm, type WeaponDef } from './WeaponData';
import type { SoldierLook } from '../enemies/SoldierModel';
import { FirstPersonArms } from './FirstPersonArms';
import { ball, gripsFor, overSlide, pinch, pinchLeft } from '../enemies/Grips';
import { reloadAt, reloadPose } from './Reload';
import type { Grip } from '../enemies/SoldierRig';
import { gunMove, gunMoveAt, hammer, knifeAt, knifePose, plant, seizeOpen, seizeShut, type KnifeStyle } from './KnifeWork';
import { Spring } from './Springs';
import { IS_TOUCH } from '../core/Device';

export interface VMState {
  ads: number;
  sprint: number;
  speed: number;
  onGround: boolean;
  crouch: number;
  mouseDX: number;
  mouseDY: number;
  /** Mag reload progress 0..1 (or -1). */
  reload: number;
  reloadEmpty: boolean;
  /** Shotgun shell reload stage. */
  shellStage: 'none' | 'start' | 'shell' | 'end';
  shellT: number;
  /** Bolt/pump cycle progress 0..1 (or -1). */
  cycle: number;
  /** Equip progress 0..1 (1 = ready). */
  equip: number;
  /** Grenade throw progress 0..1 (or -1). */
  throwT: number;
  /** Knife slash progress 0..1 (or -1). */
  melee: number;
  /** The knife has found somebody: seize and stab instead of a slash. */
  style?: KnifeStyle;
  /** Blow with the butt 0..1 (or -1). */
  butt?: number;
  /** Looking the weapon over 0..1 (or -1). */
  inspect?: number;
  /** Going over an obstacle 0..1 (or -1). */
  vault?: number;
  empty: boolean;
  /** Sideways speed (right positive) and vertical speed. */
  strafe?: number;
  vy?: number;
}

interface Casing {
  mesh: THREE.Object3D;
  /** A dropped magazine: removed rather than returned to the pool. */
  once?: boolean;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  life: number;
}

const HIP: Record<string, [number, number, number]> = {
  ak: [0.135, -0.150, -0.375],
  smg: [0.130, -0.150, -0.345],
  sniper: [0.140, -0.155, -0.375],
  shotgun: [0.135, -0.150, -0.375],
  pistol: [0.1, -0.105, -0.375],
  lmg: [0.145, -0.160, -0.385],
  dmr: [0.135, -0.150, -0.385],
  launcher: [0.170, -0.200, -0.320],
  carbine: [0.135, -0.150, -0.365],
  bullpup: [0.135, -0.150, -0.345],
  pdw: [0.130, -0.145, -0.345],
  autoshot: [0.135, -0.150, -0.375],
  magnum: [0.1, -0.11, -0.375],
  mpistol: [0.1, -0.105, -0.375],
};
const EYE: Record<string, number> = { ak: 0.27, smg: 0.24, sniper: 0.12, shotgun: 0.32, pistol: 0.34, lmg: 0.27, dmr: 0.2, launcher: 0.3, carbine: 0.27, bullpup: 0.27, pdw: 0.26, autoshot: 0.27, magnum: 0.35, mpistol: 0.34 };

/** Carried at a run: how far the gun drops, and how far it turns across the body. Tall sights and long barrels go lower. */
const CARRY: Record<string, [number, number]> = {
  ak: [0.02, 0.42], carbine: [0.02, 0.42], autoshot: [0.02, 0.42], shotgun: [0.0, 0.42], bullpup: [0.03, 0.4],
  smg: [0.035, 0.45], pdw: [0.03, 0.45], dmr: [0.04, 0.36], sniper: [0.06, 0.34], lmg: [0.035, 0.36], launcher: [0.02, 0.34],
  pistol: [0.0, 0.5], magnum: [0.0, 0.5], mpistol: [0.0, 0.5],
};

/** First-person arms and weapon rendered in their own scene (no clipping into walls). */
export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.01, 10);
  private holder = new THREE.Group();
  private sway = new THREE.Group();
  private models = new Map<string, WeaponModel>();
  current: WeaponModel | null = null;
  private currentId = '';
  private currentKey = '';
  private arms: FirstPersonArms;
  /** Left wrist in weapon space; glides between the things it holds. */
  private leftPos = new THREE.Vector3();
  private leftQ = new THREE.Quaternion();
  private leftCurl: [number, number, number] = [0.6, 0.6, 0.35];
  private rightPos = new THREE.Vector3();
  private rightQ = new THREE.Quaternion();
  private freeQ = seizeOpen.q.clone();
  private elbowOut = 0;
  private snapHands = true;
  private grenade: THREE.Group;
  private knife: THREE.Group;
  /** Shotgun shell in the left hand. */
  private shell = buildShell();
  private pose = reloadPose();
  private flash: THREE.Mesh;
  private flashLight: THREE.PointLight;
  private flashT = 0;
  private casings: Casing[] = [];
  private casingPool: THREE.Mesh[] = [];
  // dynamics
  private swayX = new Spring(150, 15);
  private swayY = new Spring(150, 15);
  private lean = new Spring(90, 12);
  private heave = new Spring(110, 11);
  private bobPhase = 0;
  private bobAmp = 0;
  /** Recoil: back, muzzle up, twist to the side and roll. */
  private back = new Spring(300, 19);
  private climb = new Spring(230, 17);
  private twist = new Spring(200, 14);
  private rollKick = new Spring(170, 11);
  private trigger = 0;
  private sprintBlend = 0;
  private knifeWork = knifePose();
  private slashes = 0;
  private move = gunMove();
  private looking = 0;
  private lookT = 0;
  private planted = false;
  private knifing = false;
  private puffs: THREE.Sprite[] = [];
  private heat = 0;
  private puffT = 0;
  private key: THREE.DirectionalLight;
  private fill: THREE.HemisphereLight;
  private rim: THREE.DirectionalLight;
  private slideKick = 0;
  private time = 0;
  private lastEvents = new Set<string>();
  hidden = false;

  constructor(look: SoldierLook) {
    this.scene.add(this.holder);
    this.holder.add(this.sway);
    // a hard warm key from the upper right, a cool edge light from the far left, soft bounce from below
    const key = (this.key = new THREE.DirectionalLight(0xffdfc2, 2.5));
    key.position.set(0.75, 1.15, 0.55);
    key.target.position.set(0, -0.12, -0.45);
    const sh = key.shadow.camera;
    sh.left = sh.bottom = -0.62;
    sh.right = sh.top = 0.62;
    sh.near = 0.2;
    sh.far = 2.8;
    key.shadow.mapSize.setScalar(1024);
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.0025;
    key.shadow.radius = 2.5;
    const rim = (this.rim = new THREE.DirectionalLight(0xcddaf0, 1.5));
    rim.position.set(-1.1, 0.55, -0.9);
    this.fill = new THREE.HemisphereLight(0xc6ccd6, 0x54463a, 0.6);
    this.scene.add(key, key.target, rim, this.fill);
    this.arms = new FirstPersonArms(look);
    this.sway.add(this.arms.root);
    this.grenade = buildGrenade();
    this.grenade.visible = false;
    this.sway.add(this.grenade);
    this.knife = buildKnife();
    this.knife.visible = false;
    this.sway.add(this.knife);
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.22),
      new THREE.MeshBasicMaterial({ map: muzzleFlashTexture(), color: new THREE.Color(2.4, 1.6, 0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.flash.visible = false;
    this.flashLight = new THREE.PointLight(0xffa050, 0, 2, 2);
    this.scene.add(this.flash, this.flashLight);
    const soft = puffTexture();
    for (let i = 0; i < (IS_TOUCH ? 8 : 14); i++) {
      const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xc4c6c8, transparent: true, depthWrite: false, opacity: 0 }));
      q.visible = false;
      this.scene.add(q);
      this.puffs.push(q);
    }
    const cg = shellCasingGeometry();
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(cg, brassMaterial());
      m.visible = false;
      this.scene.add(m);
      this.casingPool.push(m);
    }
  }

  /** Change whose arms these are. */
  setOperator(look: SoldierLook) {
    this.arms.setLook(look);
    this.snapHands = true;
  }

  /** Hide the arms this frame (e.g. while looking through the drone camera). */
  forceHide() {
    this.hidden = true;
    this.holder.visible = false;
  }

  setEnvironment(env: THREE.Texture | null) {
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.5 * this.level;
  }

  private level = 1;
  /** Follow the light outside: `level` 1 in daylight, `cool` toward moonlight. */
  setAmbience(level: number, cool: number) {
    this.level = level;
    this.key.intensity = 2.5 * level;
    this.rim.intensity = 1.5 * level;
    this.fill.intensity = 0.6 * level;
    this.key.color.setHex(0xffdfc2).lerp(_c.setHex(0xa9c0ee), cool);
    this.scene.environmentIntensity = 0.5 * level;
  }

  /** The gun casts its shadow on the hands and on itself. */
  setShadows(on: boolean, size: number) {
    this.key.castShadow = on;
    if (this.key.shadow.mapSize.x === size) return;
    this.key.shadow.mapSize.setScalar(size);
    this.key.shadow.map?.dispose();
    this.key.shadow.map = null;
  }

  setAspect(a: number) {
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
  }

  setWeapon(id: string, look?: { att: string[]; camo: string }) {
    const key = look ? `${id}|${look.att.slice().sort().join(',')}|${look.camo}` : id;
    if (key === this.currentKey) return;
    this.currentKey = key;
    gunAssets.inHand(id);
    // not here yet: the plain model until the detailed one has arrived
    if (!gunAssets.ready(id))
      void gunAssets.load(id).then(() => {
        if (!gunAssets.ready(id)) return;
        for (const k of this.models.keys()) if (k.split('|')[0] === id) this.models.delete(k);
        if (this.currentKey !== key) return;
        this.currentKey = '';
        this.setWeapon(id, look);
      });
    if (this.current) this.sway.remove(this.current.root);
    let m = this.models.get(key);
    if (!m) {
      m = buildWeapon(id, false);
      if (look) dressWeapon(m, id, look);
      m.root.traverse((o) => {
        const mm = o as THREE.Mesh;
        if (mm.isMesh && !(mm.material as THREE.Material).transparent) mm.castShadow = mm.receiveShadow = true;
      });
      this.models.set(key, m);
    }
    this.current = m;
    this.currentId = id;
    this.snapHands = true;
    this.sway.add(m.root);
    if (id === 'shotgun') m.root.add(this.shell);
    m.root.position.set(...HIP[id]);
    m.root.rotation.set(0, 0, 0);
  }

  private adsNow = 0;
  /** Called on each shot. */
  fire(w: WeaponDef) {
    const k = Math.min(w.kick, 2.6) * (1 - this.adsNow * 0.5), r = () => Math.random() * 2 - 1;
    this.back.v += 1.75 * k;
    this.climb.v += (isSidearm(w.id) ? 3.6 : 1.5) * k;
    this.twist.v += (0.35 + r()) * 0.75 * k;
    this.rollKick.v += (r() - 0.3) * 1.7 * k;
    this.trigger = 1;
    this.heat = Math.min(1, this.heat + 0.07 + 0.12 * w.kick);
    this.flashT = w.suppressed ? 0 : 0.045;
    if (isSidearm(w.id)) this.slideKick = 1;
    if ((w.cycle === 0 && !w.rocket) || w.id === 'shotgun') this.ejectCasing();
  }

  ejectCasing() {
    const c = this.current;
    if (!c) return;
    const m = this.casingPool.find((x) => !x.visible);
    if (!m) return;
    c.ejector.getWorldPosition(m.position);
    m.visible = true;
    m.rotation.set(Math.random(), Math.random(), Math.PI / 2);
    this.casings.push({ mesh: m, vel: new THREE.Vector3(1.0 + Math.random() * 0.8, 1.0 + Math.random() * 0.7, 0.35 - Math.random() * 0.4), rot: new THREE.Vector3(12 + Math.random() * 18, 6 - Math.random() * 12, 0), life: 0.8 });
  }

  /** The old magazine leaves the hand (or falls out of the grip) and tumbles out of view. */
  private dropMag(c: WeaponModel, free: boolean) {
    if (!c.mag || this.hidden) return;
    const m = c.mag.clone();
    m.visible = true;
    c.root.updateMatrixWorld(true);
    m.applyMatrix4(c.root.matrixWorld);
    this.scene.add(m);
    this.casings.push({ mesh: m, once: true, vel: new THREE.Vector3(free ? -0.05 : -0.5, free ? -0.5 : 0.1, 0.1), rot: new THREE.Vector3(free ? 0.8 : 3, 0.6, 0), life: 0.7 });
  }

  /** Where the bolt handle is with the bolt drawn back and lifted. */
  private handleAt(c: WeaponModel, back: number, lift: number) {
    _rt.copy(c.boltHandle.position);
    if (c.bolt) _rt.sub(_lt2.set(0, c.bolt.position.y, 0)).applyAxisAngle(_Z, lift).add(_lt2);
    _rt.z += back;
    return _rt;
  }

  /** Muzzle position in viewmodel camera space (for aligning world tracers). */
  muzzleCameraSpace(out: THREE.Vector3) {
    if (!this.current) return out.set(0.1, -0.1, -0.8);
    this.current.muzzle.getWorldPosition(out);
    return out;
  }

  private emit(key: string, active: boolean, fn: () => void) {
    if (active && !this.lastEvents.has(key)) {
      this.lastEvents.add(key);
      fn();
    } else if (!active) this.lastEvents.delete(key);
  }

  update(dt: number, s: VMState) {
    this.time += dt;
    const c = this.current;
    if (!c) return;
    const id = this.currentId;
    this.holder.visible = !this.hidden;
    this.adsNow = s.ads;
    // --- sway & bob
    const sw = 1 - s.ads * 0.8;
    const sx = this.swayX.step(dt, clamp(-s.mouseDX * 0.0011, -0.075, 0.075) * sw), sy = this.swayY.step(dt, clamp(-s.mouseDY * 0.0011, -0.065, 0.065) * sw);
    const lean = this.lean.step(dt, clamp((s.strafe ?? 0) / 5, -1.2, 1.2) * (1 - s.ads * 0.6)), heave = this.heave.step(dt, clamp(-(s.vy ?? 0) * 0.011, -0.06, 0.07) * (1 - s.ads * 0.7));
    const bobTarget = s.onGround ? clamp(s.speed / WALK, 0, 1.5) : 0.15;
    this.bobAmp = damp(this.bobAmp, bobTarget, 8, dt);
    this.bobPhase += dt * (s.sprint > 0.5 ? 13.6 : 10.2) * (s.speed > 0.3 ? 1 : 0.15);
    const bob = this.bobAmp * (1 - s.ads * 0.88), step = Math.sin(this.bobPhase), beat = Math.cos(this.bobPhase * 2);
    const bx = step * 0.012 * bob;
    const by = -Math.abs(Math.cos(this.bobPhase)) * 0.013 * bob;
    const breathe = Math.sin(this.time * 1.6) * 0.0022 * (1 - s.ads * 0.7);
    this.sprintBlend = damp(this.sprintBlend, s.sprint, 10, dt);
    // --- recoil
    this.back.step(dt);
    this.climb.step(dt);
    this.twist.step(dt);
    this.rollKick.step(dt);
    this.trigger = damp(this.trigger, 0, 16, dt);
    // --- base pose: hip vs ADS
    const hip = HIP[id];
    c.sight.updateMatrix();
    const ads = smoothstep(0, 1, s.ads);
    const ax = -c.sight.position.x, ay = -c.sight.position.y, az = -EYE[id] - c.sight.position.z;
    let px = lerp(hip[0], ax, ads), py = lerp(hip[1], ay, ads), pz = lerp(hip[2], az, ads);
    if (IS_TOUCH) {
      // the thumbs and buttons already cover much of a phone's picture
      px += 0.008 * (1 - ads);
      py -= 0.006 * (1 - ads);
      pz -= 0.04 * (1 - ads);
    }
    let rx = 0, ry = 0, rz = 0;
    // sprint pose
    const sp = this.sprintBlend * (1 - ads);
    const [drop, turn] = CARRY[id] ?? [0, 0.42];
    px += 0.01 * sp;
    py -= drop * sp;
    pz -= 0.08 * sp;
    rx -= 0.34 * sp;
    ry += turn * sp;
    rz += 0.3 * sp;
    // the gun pumps across the chest with every stride
    px += step * 0.024 * sp;
    py += beat * 0.013 * sp;
    rz += step * 0.07 * sp;
    rx += beat * 0.045 * sp;
    // crouch tilt
    rz += 0.04 * s.crouch * (1 - ads);
    // equip
    const eq = 1 - smoothstep(0, 1, s.equip);
    py -= eq * 0.3;
    rx -= eq * 0.9;
    rz += Math.sin(Math.min(1, s.equip) * Math.PI) * 0.22 * (1 - ads);
    // blow with the butt, and looking the weapon over: broken off softly by anything else
    if ((s.butt ?? -1) >= 0) {
      const o = gunMoveAt('butt', s.butt!, this.move);
      px += o.p.x; py += o.p.y; pz += o.p.z;
      rx += o.r.x; ry += o.r.y; rz += o.r.z;
    }
    const looks = (s.inspect ?? -1) >= 0;
    this.looking = damp(this.looking, looks ? 1 : 0, looks ? 30 : 11, dt);
    if (looks) this.lookT = s.inspect!;
    if (this.looking > 0.004) {
      const o = gunMoveAt('look', this.lookT, this.move), q = this.looking * (1 - ads), side = isSidearm(id) ? 0.55 : 1;
      px += o.p.x * q * side; py += o.p.y * q; pz += (o.p.z - 0.05 * smoothstep(0, 0.13, this.lookT) * (1 - smoothstep(0.82, 1, this.lookT))) * q;
      rx += o.r.x * q; ry += o.r.y * q; rz += o.r.z * q;
    }
    // reload choreography
    const grips = gripsFor(id);
    let leftTarget = c.leftHand.position, leftGrip: Grip = grips.left, rightTarget = c.rightHand.position, rightGrip: Grip = grips.right;
    let free: THREE.Object3D | null = null, quick = 20;
    let magY = 0, magZ = 0, magVis = true, boltZ = 0, boltRotZ = 0, pumpZ = 0;
    let elbowOut = 0, magX = 0, magRx = 0, coverA = 0, slideBack = s.empty && s.reload < 0 ? 0.03 : 0;
    this.shell.visible = false;
    if (s.reload >= 0 && c.mag) {
      const o = reloadAt(id, s.reload, s.reloadEmpty, this.pose), q = 1 - ads;
      // held up and a little further out, so that both hands and the magazine are in the picture
      py += 0.035 * o.up * q;
      pz -= 0.075 * o.up * q;
      px += o.p.x * q;
      py += o.p.y * q + o.jolt * 0.014;
      pz += o.p.z * q;
      rx += o.r.x * q + o.jolt * 0.03;
      ry += o.r.y * q;
      rz += o.r.z * q;
      magX = o.mag.x;
      magY = o.mag.y;
      magZ = o.mag.z;
      magRx = o.magRx;
      magVis = o.magVis;
      coverA = o.cover;
      boltZ = o.boltZ;
      boltRotZ = o.lift;
      slideBack = o.slide;
      if (o.left === 'mag') {
        leftTarget = _lt.copy(c.magWell.position).add(o.hand);
        leftGrip = grips.mag;
      } else if (o.left === 'bolt') {
        leftTarget = _lt.copy(c.boltHandle.position).add(_lt2.set(0, 0, o.boltZ));
        leftGrip = pinchLeft;
      } else if (o.left === 'slide') {
        leftTarget = _lt.copy(c.boltHandle.position).add(_lt2.set(0, 0, o.slide));
        leftGrip = overSlide;
        elbowOut = 1;
      } else if (o.left === 'cover' && c.cover) {
        leftTarget = _lt.set(-0.032, 0.012, -0.13).applyAxisAngle(_X, o.cover).add(c.cover.position);
        leftGrip = pinchLeft;
        elbowOut = 1;
      }
      if (o.right === 'bolt') {
        this.handleAt(c, o.boltZ, o.lift);
        rightTarget = _rt;
        rightGrip = pinch;
      }
      this.emit('magOut', o.magOut && id !== 'launcher', () => audio.mechanical('magOut'));
      this.emit('magDrop', o.dropped, () => this.dropMag(c, isSidearm(id)));
      this.emit('magIn', o.magIn, () => audio.mechanical('magIn'));
      this.emit('coverUp', o.coverUp, () => audio.mechanical('boltBack'));
      this.emit('coverDown', o.coverDown, () => audio.mechanical('boltForward'));
      this.emit('boltBack', o.back, () => audio.mechanical(isSidearm(id) ? 'slide' : 'boltBack'));
      this.emit('boltFwd', o.forward, () => audio.mechanical('boltForward'));
    } else {
      for (const k of ['magOut', 'magDrop', 'magIn', 'coverUp', 'coverDown', 'boltBack', 'boltFwd']) this.lastEvents.delete(k);
    }
    // a tap on the magazine while the gun is being looked over
    if (looks && c.mag && id !== 'launcher' && s.inspect! > 0.55 && s.inspect! < 0.77) {
      const tap = Math.sin(clamp((s.inspect! - 0.63) / 0.07, 0, 1) * Math.PI);
      leftTarget = _lt.copy(c.magWell.position).add(_lt2.set(0, -0.02 - 0.035 * (1 - tap) * (1 - smoothstep(0.68, 0.7, s.inspect!)), 0));
      leftGrip = grips.mag;
      quick = 16;
      this.emit('lookTap', s.inspect! > 0.665, () => audio.click(null, 1300, 0.3));
    } else this.lastEvents.delete('lookTap');
    if (s.shellStage !== 'none') {
      // the gun is rolled to show its loading port; each shell is thumbed in from below
      const tiltIn = (s.shellStage === 'start' ? smoothstep(0, 1, s.shellT) : s.shellStage === 'end' ? 1 - smoothstep(0, 1, s.shellT) : 1) * (1 - ads);
      px -= 0.06 * tiltIn;
      py += 0.09 * tiltIn;
      rx += 0.2 * tiltIn;
      ry += 0.22 * tiltIn;
      rz -= 0.95 * tiltIn;
      if (s.shellStage !== 'end') {
        const st = s.shellStage === 'shell' ? s.shellT : 0, fetch = 1 - smoothstep(0.05, 0.42, st), push = smoothstep(0.48, 0.72, st), away = smoothstep(0.78, 1, st);
        leftTarget = _lt.copy(c.magWell.position).add(_lt2.set(-0.12 * (fetch + away), -0.014 - 0.05 * (fetch + away), 0.05 + 0.06 * (fetch + away) - 0.075 * push * (1 - away)));
        leftGrip = grips.mag;
        if (s.shellStage === 'shell') {
          this.shell.visible = st < 0.74;
          this.shell.position.copy(leftTarget);
          this.shell.position.z -= 0.04;
          this.shell.position.y -= 0.16 * (1 - smoothstep(0.02, 0.22, st));
          this.shell.position.y += 0.012 * push;
          this.shell.rotation.x = -0.25 * (1 - fetch) * (1 - push);
          py += Math.sin(push * Math.PI) * 0.006;
          this.emit('shell', st > 0.55, () => audio.mechanical('shell'));
        }
      }
      if (s.shellStage !== 'shell') this.lastEvents.delete('shell');
      if (s.shellStage === 'end') {
        pumpZ = Math.sin(s.shellT * Math.PI) * 0.09;
        this.emit('pumpEnd', s.shellT > 0.2, () => audio.mechanical('pump'));
      } else this.lastEvents.delete('pumpEnd');
    }
    if (s.cycle >= 0) {
      const t = s.cycle;
      if (id === 'sniper') {
        const up = smoothstep(0.05, 0.22, t) * (1 - smoothstep(0.75, 0.92, t));
        const back = smoothstep(0.25, 0.45, t) * (1 - smoothstep(0.5, 0.7, t));
        boltRotZ = up * 1.1;
        boltZ = back * 0.1;
        rz += 0.12 * up;
        py -= 0.015 * up;
        rightTarget = this.handleAt(c, boltZ, boltRotZ);
        rightGrip = pinch;
        this.emit('cycB', t > 0.3, () => audio.mechanical('boltBack'));
        this.emit('cycF', t > 0.6, () => audio.mechanical('boltForward'));
      } else if (id === 'shotgun') {
        pumpZ = Math.sin(clamp(t * 1.2, 0, 1) * Math.PI) * 0.1;
        this.emit('cycP', t > 0.05, () => audio.mechanical('pump'));
        this.emit('cycE', t > 0.4, () => this.ejectCasing());
      }
    } else for (const k of ['cycB', 'cycF', 'cycP', 'cycE']) this.lastEvents.delete(k);
    // grenade throw
    this.grenade.visible = false;
    if (s.throwT >= 0) {
      const t = s.throwT;
      const down = smoothstep(0, 0.2, t) * (1 - smoothstep(0.75, 1, t));
      py -= 0.35 * down;
      rx -= 0.6 * down;
      if (t > 0.1 && t < 0.62) {
        this.grenade.visible = true;
        const wind = smoothstep(0.1, 0.4, t), fling = smoothstep(0.45, 0.6, t);
        this.grenade.position.set(lerp(-0.2, -0.17, wind) + fling * 0.08, lerp(-0.25, -0.03, wind) + fling * 0.08, lerp(-0.42, -0.36, wind) - fling * 0.35);
        free = this.grenade;
        leftGrip = ball;
        quick = 45;
      }
    }
    // knife: the firearm goes out of the way and the right hand comes back with the blade
    this.knife.visible = false;
    const kw = s.melee >= 0 ? knifeAt(s.melee, s.style ?? 'slash', this.slashes, this.knifeWork) : null;
    if (kw) {
      if (!this.knifing) this.slashes++;
      px -= 0.1 * kw.stow;
      py -= 0.42 * kw.stow;
      rx -= 0.9 * kw.stow;
      rz += 0.5 * kw.stow;
      this.knife.visible = kw.stow > 0.45 || s.melee < 0.5 && s.melee > 0.04;
      this.knife.position.copy(kw.kp);
      this.knife.quaternion.copy(kw.kq);
    }
    this.knifing = !!kw;
    // apply
    c.root.position.set(px + bx + sx * 0.32 - lean * 0.008, py + by + breathe + sy * 0.3 + heave, pz + this.back.x);
    c.root.rotation.set(rx + this.climb.x + sy * 1.25 + heave * 0.8 + beat * 0.006 * bob, ry + sx * 1.5 + this.twist.x + step * 0.007 * bob, rz - sx * 1.1 - lean * 0.055 + this.rollKick.x + step * 0.012 * bob);
    this.sway.position.set(0, 0, 0);
    if (c.mag) {
      c.mag.position.set(magX, magY, magZ);
      c.mag.rotation.x = magRx;
      c.mag.visible = magVis && !(id === 'launcher' && s.empty && s.reload < 0);
    }
    if (c.bolt) {
      c.bolt.position.z = boltZ;
      if (id === 'sniper') {
        c.bolt.rotation.z = boltRotZ;
      }
    }
    if (c.pump) c.pump.position.z = pumpZ;
    if (c.cover) c.cover.rotation.x = coverA;
    if (c.slide) {
      this.slideKick = damp(this.slideKick, 0, 30, dt);
      c.slide.position.z = Math.max(slideBack, this.slideKick * 0.035);
    }
    // --- arms: wrists follow the grips in weapon space, so they never lag behind the sway
    _iq.copy(c.root.quaternion).invert();
    const pumpOn = c.pump && leftTarget === c.leftHand.position ? pumpZ : 0;
    if (free) {
      // held in the hand itself: grenade or knife
      _hand.copy(leftGrip.wrist).applyQuaternion(free.quaternion).add(free.position).sub(c.root.position).applyQuaternion(_iq);
      _q.copy(_iq).multiply(free.quaternion).multiply(leftGrip.q);
    } else {
      _hand.copy(leftTarget).add(leftGrip.wrist);
      _hand.z += pumpOn;
      _q.copy(leftGrip.q);
    }
    _hr.copy(rightTarget).add(rightGrip.wrist);
    const k = this.snapHands ? 1 : 1 - Math.exp(-quick * dt), kr = this.snapHands ? 1 : 1 - Math.exp(-24 * dt);
    this.snapHands = false;
    this.leftPos.lerp(_hand, pumpOn ? 1 : k);
    this.leftQ.slerp(_q, k);
    for (let i = 0; i < 3; i++) this.leftCurl[i] += (leftGrip.curl[i] - this.leftCurl[i]) * k;
    this.rightPos.lerp(_hr, kr);
    this.rightQ.slerp(rightGrip.q, kr);
    this.elbowOut = damp(this.elbowOut, elbowOut, 14, dt);
    const pull = this.trigger * 0.28;
    if (kw) {
      // both hands leave the gun: the right one has the knife, the left one is free
      const g = kw.holding ? seizeShut : seizeOpen, kk = 1 - Math.exp(-30 * dt);
      this.arms.reach(1, _hand.copy(hammer.wrist).applyQuaternion(kw.q).add(kw.p), _q.copy(kw.q).multiply(hammer.q), _elbowR.set(0.34, -0.5, 0.2), kw.open ? [hammer.curl[0] * (1 - kw.open * 0.65), hammer.curl[1] * (1 - kw.open * 0.6), hammer.curl[2] * (1 - kw.open * 0.75)] : hammer.curl);
      for (let i = 0; i < 3; i++) this.leftCurl[i] += (g.curl[i] - this.leftCurl[i]) * kk;
      this.freeQ.slerp(g.q, kk);
      this.arms.reach(0, kw.left, this.freeQ, _elbowL.set(-0.42, -0.6, 0.15), this.leftCurl);
      this.snapHands = true;
    } else {
    const over = s.vault ?? -1, plants = over >= 0 && over < 0.82;
    this.arms.reach(1, _hand.copy(this.rightPos).applyQuaternion(c.root.quaternion).add(c.root.position), _q.copy(c.root.quaternion).multiply(this.rightQ), _elbowR.set(0.32, -0.47, 0.25), [rightGrip.curl[0] + pull, rightGrip.curl[1], rightGrip.curl[2]]);
    if (plants) {
      // the free hand goes flat onto the obstacle and is left behind as the body passes over it
      const out = smoothstep(0, 0.26, over), by = smoothstep(0.34, 0.8, over), kk = 1 - Math.exp(-26 * dt);
      if (!this.planted) this.freeQ.copy(plant.q);
      this.freeQ.slerp(plant.q, kk);
      for (let i = 0; i < 3; i++) this.leftCurl[i] += (plant.curl[i] - this.leftCurl[i]) * kk;
      this.arms.reach(0, _hand.set(-0.25 + 0.1 * out - 0.1 * by, -0.44 + 0.32 * out - 0.13 * by, -0.2 - 0.28 * out + 0.2 * by), this.freeQ, _elbowL.set(-0.46, -0.42, 0.12), this.leftCurl);
      this.snapHands = over > 0.7;
    } else this.arms.reach(0, _hand.copy(this.leftPos).applyQuaternion(c.root.quaternion).add(c.root.position), _q.copy(c.root.quaternion).multiply(this.leftQ), _elbowL.set(-0.35 - 0.3 * this.elbowOut, -0.55 + 0.02 * this.elbowOut, 0.05 - 0.3 * this.elbowOut), this.leftCurl);
    }
    this.planted = (s.vault ?? -1) >= 0;
    // --- muzzle flash
    if (this.flashT > 0) {
      this.flashT -= dt;
      c.muzzle.getWorldPosition(this.flash.position);
      this.flash.visible = !this.hidden;
      this.flash.rotation.set(0, 0, Math.random() * Math.PI);
      this.flash.scale.setScalar((0.85 + Math.random() * 0.7) * (1 - s.ads * 0.62));
      this.flashLight.position.copy(this.flash.position);
      this.flashLight.intensity = 2.2 * (1 - s.ads * 0.5);
    } else {
      this.flash.visible = false;
      this.flashLight.intensity = 0;
    }
    // --- smoke curls off a hot muzzle
    this.heat = Math.max(0, this.heat - dt * 0.42);
    this.puffT -= dt;
    if (this.heat > 0.12 && this.puffT <= 0 && !this.hidden) {
      this.puffT = 0.055;
      const free = this.puffs.find((q) => !q.visible);
      if (free) {
        c.muzzle.getWorldPosition(free.position);
        free.visible = true;
        free.userData = { t: 0, a: 0.1 + 0.16 * this.heat, w: (Math.random() - 0.5) * 0.12, s: 0.7 + Math.random() * 0.6 };
        (free.material as THREE.SpriteMaterial).rotation = Math.random() * 6;
      }
    }
    for (const q of this.puffs) {
      if (!q.visible) continue;
      const u = q.userData as { t: number; a: number; w: number; s: number };
      u.t += dt;
      const f = u.t / 0.85;
      q.position.x += (u.w + sx * 2) * dt;
      q.position.y += (0.1 + 0.12 * f) * dt;
      q.scale.setScalar((0.02 + 0.13 * Math.sqrt(f)) * u.s);
      q.material.opacity = u.a * Math.min(1, f * 6) * (1 - f) * (1 - s.ads * 0.6);
      if (f >= 1 || this.hidden) q.visible = false;
    }
    // --- casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const k = this.casings[i];
      k.life -= dt;
      if (!k.once && k.life < 0.22 && k.life + dt >= 0.22) audio.click(null, 4200 + Math.random() * 2600, 0.05 + Math.random() * 0.05);
      k.vel.y -= 9 * dt;
      k.mesh.position.addScaledVector(k.vel, dt);
      k.mesh.rotation.x += k.rot.x * dt;
      k.mesh.rotation.y += k.rot.y * dt;
      if (k.life <= 0) {
        k.mesh.visible = false;
        if (k.once) this.scene.remove(k.mesh);
        this.casings.splice(i, 1);
      }
    }
  }
}

/** Walking speed the bob is tuned to. */
const WALK = 5.2;
const _c = new THREE.Color();
const _hand = new THREE.Vector3();
const _hr = new THREE.Vector3();
const _iq = new THREE.Quaternion();
const _elbowR = new THREE.Vector3();
const _elbowL = new THREE.Vector3();
const _lt = new THREE.Vector3();
const _lt2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _rt = new THREE.Vector3();
const _X = new THREE.Vector3(1, 0, 0);
const _Z = new THREE.Vector3(0, 0, 1);

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, d = 3 + (i % 5) * 2.6, r = 13 + (i % 4) * 3, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d;
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, 'rgba(255,255,255,0.2)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
