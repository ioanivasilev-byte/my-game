import * as THREE from 'three';
import { dressWeapon, buildWeapon, buildGrenade, buildKnife, buildShell, shellCasingGeometry, brassMaterial, type WeaponModel } from './WeaponModels';
import { muzzleFlashTexture } from '../assets/ProceduralTextures';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { audio } from '../audio/AudioEngine';
import { isSidearm, type WeaponDef } from './WeaponData';
import type { SoldierLook } from '../enemies/SoldierModel';
import { FirstPersonArms } from './FirstPersonArms';
import { ball, fist, gripsFor, overSlide, pinch, pinchLeft } from '../enemies/Grips';
import { reloadAt, reloadPose } from './Reload';
import type { Grip } from '../enemies/SoldierRig';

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
  empty: boolean;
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
  ak: [0.16, -0.18, -0.45],
  smg: [0.155, -0.18, -0.42],
  sniper: [0.165, -0.185, -0.45],
  shotgun: [0.16, -0.18, -0.45],
  pistol: [0.14, -0.16, -0.42],
  lmg: [0.17, -0.19, -0.46],
  dmr: [0.16, -0.18, -0.46],
  launcher: [0.17, -0.2, -0.32],
  carbine: [0.16, -0.18, -0.44],
  bullpup: [0.16, -0.18, -0.42],
  pdw: [0.155, -0.175, -0.42],
  autoshot: [0.16, -0.18, -0.45],
  magnum: [0.14, -0.165, -0.42],
  mpistol: [0.14, -0.16, -0.42],
};
const EYE: Record<string, number> = { ak: 0.27, smg: 0.24, sniper: 0.12, shotgun: 0.32, pistol: 0.34, lmg: 0.27, dmr: 0.2, launcher: 0.3, carbine: 0.27, bullpup: 0.27, pdw: 0.26, autoshot: 0.27, magnum: 0.35, mpistol: 0.34 };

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
  private swayX = 0;
  private swayY = 0;
  private bobPhase = 0;
  private bobAmp = 0;
  private kickZ = 0;
  private kickRot = 0;
  private kickV = 0;
  private sprintBlend = 0;
  private slideKick = 0;
  private time = 0;
  private lastEvents = new Set<string>();
  hidden = false;

  constructor(look: SoldierLook) {
    this.scene.add(this.holder);
    this.holder.add(this.sway);
    // lighting for the viewmodel scene (mirrors the world's dusk mood)
    const key = new THREE.DirectionalLight(0xffc9a0, 1.5);
    key.position.set(1, 1.5, 0.5);
    const rim = new THREE.DirectionalLight(0xa8b8d8, 0.9);
    rim.position.set(-1, 0.5, -1);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xb4b4b0, 0x3a3028, 0.55));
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
      new THREE.MeshBasicMaterial({ map: muzzleFlashTexture(), color: new THREE.Color(4, 3, 2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.flash.visible = false;
    this.flashLight = new THREE.PointLight(0xffa050, 0, 2, 2);
    this.scene.add(this.flash, this.flashLight);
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
    this.scene.environmentIntensity = 0.28;
  }

  setAspect(a: number) {
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
  }

  setWeapon(id: string, look?: { att: string[]; camo: string }) {
    const key = look ? `${id}|${look.att.slice().sort().join(',')}|${look.camo}` : id;
    if (key === this.currentKey) return;
    this.currentKey = key;
    if (this.current) this.sway.remove(this.current.root);
    let m = this.models.get(key);
    if (!m) {
      m = buildWeapon(id, false);
      if (look) dressWeapon(m, id, look);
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

  /** Called on each shot. */
  fire(w: WeaponDef) {
    this.kickV += 0.05 * w.kick;
    this.kickRot += 0.06 * w.kick;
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
    this.casings.push({ mesh: m, vel: new THREE.Vector3(1.2 + Math.random() * 0.6, 0.9 + Math.random() * 0.5, 0.2), rot: new THREE.Vector3(10, 4, 8), life: 0.7 });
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
    // --- sway & bob
    const sw = 1 - s.ads * 0.8;
    this.swayX = damp(this.swayX, clamp(-s.mouseDX * 0.0009, -0.06, 0.06) * sw, 9, dt);
    this.swayY = damp(this.swayY, clamp(-s.mouseDY * 0.0009, -0.06, 0.06) * sw, 9, dt);
    const bobTarget = s.onGround ? clamp(s.speed / 4.6, 0, 1.5) : 0.15;
    this.bobAmp = damp(this.bobAmp, bobTarget, 8, dt);
    this.bobPhase += dt * (s.sprint > 0.5 ? 13 : 9.5) * (s.speed > 0.3 ? 1 : 0.15);
    const bob = this.bobAmp * (1 - s.ads * 0.88);
    const bx = Math.sin(this.bobPhase) * 0.011 * bob;
    const by = -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bob;
    const breathe = Math.sin(this.time * 1.6) * 0.0018 * (1 - s.ads * 0.7);
    this.sprintBlend = damp(this.sprintBlend, s.sprint, 10, dt);
    // --- recoil spring
    this.kickV = damp(this.kickV, 0, 18, dt);
    this.kickRot = damp(this.kickRot, 0, 14, dt);
    this.kickZ = damp(this.kickZ, this.kickV, 40, dt);
    // --- base pose: hip vs ADS
    const hip = HIP[id];
    c.sight.updateMatrix();
    const ads = smoothstep(0, 1, s.ads);
    const ax = -c.sight.position.x, ay = -c.sight.position.y, az = -EYE[id] - c.sight.position.z;
    let px = lerp(hip[0], ax, ads), py = lerp(hip[1], ay, ads), pz = lerp(hip[2], az, ads);
    let rx = 0, ry = 0, rz = 0;
    // sprint pose
    const sp = this.sprintBlend * (1 - ads);
    px += -0.06 * sp;
    py += -0.05 * sp;
    pz += 0.04 * sp;
    rx += -0.25 * sp;
    ry += 0.75 * sp;
    rz += 0.35 * sp;
    // crouch tilt
    rz += 0.04 * s.crouch * (1 - ads);
    // equip
    const eq = 1 - smoothstep(0, 1, s.equip);
    py -= eq * 0.3;
    rx -= eq * 0.9;
    // reload choreography
    const grips = gripsFor(id);
    let leftTarget = c.leftHand.position, leftGrip: Grip = grips.left, rightTarget = c.rightHand.position, rightGrip: Grip = grips.right;
    let free: THREE.Object3D | null = null, quick = 20;
    let magY = 0, magZ = 0, magVis = true, boltZ = 0, boltRotZ = 0, pumpZ = 0;
    let elbowOut = 0, magX = 0, magRx = 0, coverA = 0, slideBack = s.empty && s.reload < 0 ? 0.03 : 0;
    this.shell.visible = false;
    if (s.reload >= 0 && c.mag) {
      const o = reloadAt(id, s.reload, s.reloadEmpty, this.pose), q = 1 - ads;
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
    // knife slash: the weapon dips right, the left hand sweeps the blade across the view
    this.knife.visible = false;
    if (s.melee >= 0) {
      const t = s.melee;
      const dip = smoothstep(0, 0.15, t) * (1 - smoothstep(0.7, 1, t));
      py -= 0.12 * dip;
      px += 0.05 * dip;
      rz -= 0.5 * dip;
      rx -= 0.3 * dip;
      if (t > 0.04 && t < 0.85) {
        this.knife.visible = true;
        const sw = smoothstep(0.12, 0.42, t);
        const out = smoothstep(0.0, 0.12, t) * (1 - smoothstep(0.6, 0.85, t));
        this.knife.position.set(lerp(-0.28, 0.16, sw), lerp(-0.12, -0.2, sw) - (1 - out) * 0.2, lerp(-0.32, -0.42, Math.sin(sw * Math.PI)));
        this.knife.rotation.set(-0.3 + sw * 0.2, lerp(0.9, -0.9, sw), lerp(-1.2, -1.6, sw));
        this.knife.updateMatrix();
        free = this.knife;
        leftGrip = fist;
        quick = 60;
      }
    }
    // apply
    c.root.position.set(px + bx + this.swayX * 0.3, py + by + breathe + this.swayY * 0.3, pz + this.kickZ);
    c.root.rotation.set(rx + this.kickRot + this.swayY * 1.2, ry + this.swayX * 1.5, rz - this.swayX * 0.6);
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
      _hand.copy(leftGrip.wrist);
      if (free === this.knife) _hand.z += 0.05;
      _hand.applyQuaternion(free.quaternion).add(free.position).sub(c.root.position).applyQuaternion(_iq);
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
    const pull = Math.min(0.25, this.kickV * 3);
    this.arms.reach(1, _hand.copy(this.rightPos).applyQuaternion(c.root.quaternion).add(c.root.position), _q.copy(c.root.quaternion).multiply(this.rightQ), _elbowR.set(0.32, -0.47, 0.25), [rightGrip.curl[0] + pull, rightGrip.curl[1], rightGrip.curl[2]]);
    this.arms.reach(0, _hand.copy(this.leftPos).applyQuaternion(c.root.quaternion).add(c.root.position), _q.copy(c.root.quaternion).multiply(this.leftQ), _elbowL.set(-0.35 - 0.25 * this.elbowOut, -0.55 + 0.25 * this.elbowOut, 0.05), this.leftCurl);
    // --- muzzle flash
    if (this.flashT > 0) {
      this.flashT -= dt;
      c.muzzle.getWorldPosition(this.flash.position);
      this.flash.visible = !this.hidden;
      this.flash.rotation.set(0, 0, Math.random() * Math.PI);
      this.flash.scale.setScalar(0.7 + Math.random() * 0.6);
      this.flashLight.position.copy(this.flash.position);
      this.flashLight.intensity = 3;
    } else {
      this.flash.visible = false;
      this.flashLight.intensity = 0;
    }
    // --- casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const k = this.casings[i];
      k.life -= dt;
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
