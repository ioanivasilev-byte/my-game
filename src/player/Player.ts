import * as THREE from 'three';
import type { Combatant, DamageInfo, HitZone, Surface, Team } from '../core/types';
import type { CollisionWorld, MoveState } from '../world/CollisionWorld';
import type { Input } from '../core/Input';
import { clamp, damp, rayCapsule, raySphere } from '../core/math';
import { audio } from '../audio/AudioEngine';

const STAND_H = 1.8;
const CROUCH_H = 1.2;
const RADIUS = 0.36;

export interface MoveIntent {
  sprinting: boolean;
  speed: number;
  moving: boolean;
}

/** The local player: first-person movement, camera, health/armor. */
export class Player implements Combatant {
  id = 0;
  readonly isPlayer = true;
  team: Team = 'blue';
  name = 'YOU';
  alive = true;
  health = 100;
  armor = 100;
  kills = 0;
  lit = false;
  deaths = 0;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  crouch = 0; // 0..1 smoothed
  private crouchTarget = 0;
  private height = STAND_H;
  readonly move: MoveState = { onGround: false, vy: 0 };
  sprinting = false;
  // camera effects
  private bobPhase = 0;
  private bobAmp = 0;
  private landDip = 0;
  private shake = 0;
  recoilPitch = 0;
  recoilYaw = 0;
  private stepDist = 0;
  lastDamageTime = -100;
  lastNoiseTime = -100;
  /** Loudness of last movement noise (for AI hearing). */
  noiseLevel = 0;
  surface: Surface = 'concrete';
  onDamage: ((info: DamageInfo) => void) | null = null;
  private time = 0;
  /** Set by the weapon system. */
  adsAmount = 0;
  weaponSpeedMult = 1;
  reloading = false;
  invulnerable = 0;

  constructor(private readonly world: CollisionWorld, readonly camera: THREE.PerspectiveCamera) {}

  spawn(p: THREE.Vector3, yaw: number) {
    this.position.copy(p);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.health = 100;
    this.armor = 100;
    this.alive = true;
    this.crouch = this.crouchTarget = 0;
    this.height = STAND_H;
    this.move.vy = 0;
    this.move.onGround = false;
    this.recoilPitch = this.recoilYaw = 0;
    this.invulnerable = 2;
  }

  get eyeHeight() {
    return this.height - 0.12;
  }

  eyePosition(out: THREE.Vector3) {
    return out.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
  }

  forward(out: THREE.Vector3) {
    const cp = Math.cos(this.pitch + this.recoilPitch);
    return out.set(-Math.sin(this.yaw + this.recoilYaw) * cp, Math.sin(this.pitch + this.recoilPitch), -Math.cos(this.yaw + this.recoilYaw) * cp);
  }

  look(dx: number, dy: number, sens: number, invertY: boolean) {
    const k = 0.0022 * sens;
    this.yaw -= dx * k;
    this.pitch -= dy * k * (invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.5, 1.5);
  }

  update(dt: number, input: Input | null): MoveIntent {
    this.time += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    // health regeneration after 5 s without damage
    if (this.alive && this.time - this.lastDamageTime > 5 && this.health < 100) this.health = Math.min(100, this.health + 22 * dt);

    let fx = 0, fz = 0;
    let wantSprint = false, wantJump = false;
    let stick = 1;
    if (input && this.alive) {
      if (input.down('KeyW')) fz += 1;
      if (input.down('KeyS')) fz -= 1;
      if (input.down('KeyA')) fx -= 1;
      if (input.down('KeyD')) fx += 1;
      wantSprint = input.down('ShiftLeft') || input.down('ShiftRight');
      if (input.stickActive) {
        // on-screen stick: analog direction; pushed all the way forward = sprint
        fx += input.stickX;
        fz += input.stickY;
        stick = Math.min(1, Math.hypot(input.stickX, input.stickY));
        if (stick > 0.94 && input.stickY > 0.8) wantSprint = true;
      }
      // firing or aiming always wins over sprinting: shoot and aim on the move
      if (input.buttons[0] || input.buttons[2]) wantSprint = false;
      wantJump = input.justPressed('Space');
      const crouchKey = input.down('ControlLeft') || input.down('ControlRight') || input.down('KeyC');
      this.crouchTarget = crouchKey ? 1 : 0;
    }
    // can't stand up under a low ceiling
    if (this.crouchTarget === 0 && this.crouch > 0.05 && !this.world.capsuleFree(this.position.x, this.position.y + 0.3, this.position.z, RADIUS * 0.9, STAND_H - 0.3)) this.crouchTarget = 1;
    this.crouch = damp(this.crouch, this.crouchTarget, 12, dt);
    this.height = STAND_H + (CROUCH_H - STAND_H) * this.crouch;

    const len = Math.hypot(fx, fz);
    if (len > 0) {
      fx /= len;
      fz /= len;
    }
    this.sprinting = wantSprint && fz > 0.5 && this.crouch < 0.3 && this.adsAmount < 0.3 && !this.reloading && this.move.onGround;
    let maxSpeed = 4.6;
    if (this.sprinting) maxSpeed = 6.9;
    else if (this.crouch > 0.5) maxSpeed = 2.3;
    maxSpeed *= this.weaponSpeedMult * (1 - this.adsAmount * 0.42);
    if (fz < 0 && !this.sprinting) maxSpeed *= 0.88;
    if (stick < 1 && !this.sprinting) maxSpeed *= Math.max(0.35, stick);
    // wish direction in world space
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = -sy * fz + cy * fx;
    const wz = -cy * fz - sy * fx;
    const targetVX = wx * maxSpeed, targetVZ = wz * maxSpeed;
    const accel = this.move.onGround ? (len > 0 ? 14 : 11) : 2.2;
    this.velocity.x = damp(this.velocity.x, targetVX, accel, dt);
    this.velocity.z = damp(this.velocity.z, targetVZ, accel, dt);

    const wasGround = this.move.onGround;
    const fallSpeed = this.move.vy;
    if (wantJump && this.move.onGround && this.crouch < 0.5) {
      this.move.vy = 6.3;
      this.move.onGround = false;
      audio.footstep(this.surface, null, 0.8);
      this.makeNoise(0.7);
    }
    this.world.moveCharacter(this.position, this.velocity.x * dt, this.velocity.z * dt, dt, RADIUS, this.height, 0.48, this.move, 20);
    if (!wasGround && this.move.onGround && fallSpeed < -4) {
      this.landDip = Math.min(0.12, -fallSpeed * 0.012);
      audio.footstep(this.surface, null, 1.3);
      this.makeNoise(0.6);
      if (fallSpeed < -13) {
        // fall damage
        this.applyDamage({ amount: (-fallSpeed - 13) * 9, zone: 'limb', attacker: null, weaponName: 'FALL', direction: new THREE.Vector3(0, -1, 0), headshot: false });
      }
    }

    // footsteps
    const hspeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.move.onGround && hspeed > 0.5) {
      this.stepDist += hspeed * dt;
      const stride = this.sprinting ? 2.6 : this.crouch > 0.5 ? 1.6 : 2.1;
      if (this.stepDist > stride) {
        this.stepDist = 0;
        this.surface = this.world.surfaceBelow(this.position.x, this.position.y, this.position.z);
        const loud = this.sprinting ? 1 : this.crouch > 0.5 ? 0.35 : 0.65;
        audio.footstep(this.surface, null, loud);
        this.makeNoise(this.sprinting ? 0.9 : this.crouch > 0.5 ? 0.15 : 0.45);
      }
    }
    // camera bob
    const bobTarget = this.move.onGround ? clamp(hspeed / 4.6, 0, 1.6) : 0;
    this.bobAmp = damp(this.bobAmp, bobTarget, 8, dt);
    this.bobPhase += dt * (this.sprinting ? 13 : 9.5) * (hspeed > 0.3 ? 1 : 0);
    this.landDip = damp(this.landDip, 0, 7, dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    // recoil recovery
    this.recoilPitch = damp(this.recoilPitch, 0, 5, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 5, dt);

    if (this.position.y < -25 && this.alive) {
      this.applyDamage({ amount: 999, zone: 'chest', attacker: null, weaponName: 'FALL', direction: new THREE.Vector3(0, -1, 0), headshot: false });
    }
    return { sprinting: this.sprinting, speed: hspeed, moving: hspeed > 0.5 };
  }

  private makeNoise(level: number) {
    this.noiseLevel = level;
    this.lastNoiseTime = this.time;
  }

  addShake(amount: number) {
    this.shake = Math.min(1.5, this.shake + amount);
  }

  addRecoil(v: number, h: number) {
    this.recoilPitch += v;
    this.recoilYaw += h;
    // part of the recoil is permanent (must be compensated by the player)
    this.pitch = clamp(this.pitch + v * 0.45, -1.5, 1.5);
    this.yaw += h * 0.4;
  }

  /** Update the camera transform from the player state. */
  applyCamera(fovBase: number, zoom: number) {
    const ads = this.adsAmount;
    const bob = this.bobAmp * (1 - ads * 0.85);
    const bx = Math.sin(this.bobPhase) * 0.035 * bob;
    const by = -Math.abs(Math.cos(this.bobPhase)) * 0.045 * bob;
    const t = this.time;
    const sh = this.shake * this.shake;
    const sx = (Math.sin(t * 47) + Math.sin(t * 31)) * 0.012 * sh;
    const syy = (Math.sin(t * 53) + Math.cos(t * 37)) * 0.012 * sh;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.camera.position.set(this.position.x + cy * bx, this.position.y + this.eyeHeight + by - this.landDip, this.position.z - sy * bx);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + this.recoilYaw + syy;
    this.camera.rotation.x = this.pitch + this.recoilPitch + sx;
    this.camera.rotation.z = Math.sin(this.bobPhase * 0.5) * 0.004 * bob + sx * 0.5;
    const aspect = this.camera.aspect;
    // settings FOV is horizontal at 16:9; convert to vertical
    const vfov = (2 * Math.atan(Math.tan((fovBase * Math.PI) / 360) / (16 / 9)) * 180) / Math.PI;
    const fov = (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) / zoom) * 180) / Math.PI;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    void aspect;
  }

  raycastHitboxes(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): { dist: number; zone: HitZone } | null {
    if (!this.alive) return null;
    const p = this.position;
    _head.set(p.x, p.y + this.height - 0.15, p.z);
    const hd = raySphere(o, d, _head, 0.16);
    _a.set(p.x, p.y + 0.3, p.z);
    _b.set(p.x, p.y + this.height - 0.4, p.z);
    const bd = rayCapsule(o, d, _a, _b, 0.3);
    let best: { dist: number; zone: HitZone } | null = null;
    if (hd >= 0 && hd < maxDist) best = { dist: hd, zone: 'head' };
    if (bd >= 0 && bd < maxDist && (!best || bd < best.dist)) {
      const y = o.y + d.y * bd - p.y;
      best = { dist: bd, zone: y > this.height * 0.55 ? 'chest' : y > this.height * 0.4 ? 'stomach' : 'limb' };
    }
    return best;
  }

  applyDamage(info: DamageInfo) {
    if (!this.alive || this.invulnerable > 0) return;
    let amount = info.amount;
    if (this.armor > 0 && info.zone !== 'limb') {
      const absorbed = Math.min(this.armor, amount * 0.5);
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.health -= amount;
    this.lastDamageTime = this.time;
    this.addShake(0.25 + Math.min(0.5, amount / 80));
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
    this.onDamage?.(info);
  }
}

const _head = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
