import { settings } from '../core/Settings';
import * as THREE from 'three';
import type { Combatant, DamageInfo, HitZone, Surface, Team } from '../core/types';
import type { CollisionWorld, MoveState } from '../world/CollisionWorld';
import type { Input } from '../core/Input';
import { clamp, damp, rayCapsule, raySphere } from '../core/math';
import { audio } from '../audio/AudioEngine';

const STAND_H = 1.8;
const CROUCH_H = 1.2;
const PRONE_H = 0.55;
const SLIDE_H = 1.0;
const RADIUS = 0.36;

/** A vault or climb in progress: the body follows a scripted path over the obstacle. */
interface Vault {
  t: number;
  dur: number;
  pts: THREE.Vector3[];
  /** Fraction of the duration spent on each segment. */
  w: number[];
  dir: THREE.Vector3;
  climb: boolean;
  over: boolean;
}

export interface MoveIntent {
  sprinting: boolean;
  speed: number;
  moving: boolean;
  /** Sideways (right positive) and vertical speed. */
  strafe?: number;
  vy?: number;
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
  /** 0..1 smoothed prone amount; target toggled with Z / the PRONE button. */
  prone = 0;
  proneTarget = false;
  /** Remaining slide time (s), 0 when not sliding. */
  slideT = 0;
  private slideSpeed = 0;
  private readonly slideDir = new THREE.Vector3();
  private vault: Vault | null = null;
  get vaulting() {
    return !!this.vault;
  }
  /** 0..1 through a vault, or -1. */
  get vaultT() {
    return this.vault ? Math.min(1, this.vault.t / this.vault.dur) : -1;
  }
  get sliding() {
    return this.slideT > 0;
  }
  // camera effects
  private bobPhase = 0;
  private bobAmp = 0;
  private landDip = 0;
  /** The view opens up a little at a run. */
  private rush = 0;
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
  /** Depth of the water around the legs. */
  wading = 0;
  /** Velocity imposed for a moment (lunging at a victim). */
  drive: { x: number; z: number } | null = null;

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
    this.prone = 0;
    this.proneTarget = false;
    this.slideT = 0;
    this.vault = null;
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
    this.punch *= Math.exp(-13 * dt);
    this.roll *= Math.exp(-7 * dt);
    // health regeneration after 5 s without damage
    if (this.alive && this.time - this.lastDamageTime > 5 && this.health < 100) this.health = Math.min(100, this.health + 22 * dt);

    // scripted vault / climb: no other movement until it ends
    if (this.vault) return this.updateVault(dt);

    let fx = 0, fz = 0;
    let wantSprint = false, wantJump = false, crouchPressed = false;
    let stick = 1;
    if (input && this.alive) {
      if (input.down('KeyW')) fz += 1;
      if (input.down('KeyS')) fz -= 1;
      if (input.down('KeyA')) fx -= 1;
      if (input.down('KeyD')) fx += 1;
      wantSprint = input.down('ShiftLeft') || input.down('ShiftRight');
      const sprintKey = wantSprint;
      if (input.stickActive) {
        // on-screen stick: analog direction; pushed all the way forward = sprint
        fx += input.stickX;
        fz += input.stickY;
        stick = Math.min(1, Math.hypot(input.stickX, input.stickY));
        if (stick > 0.94 && input.stickY > 0.8) wantSprint = true;
      }
      // firing or aiming always wins over sprinting: shoot and aim on the move
      if (input.buttons[0] || input.buttons[2] || input.autoFire) wantSprint = false;
      wantJump = input.justPressed('Space');
      const crouchKey = input.down('ControlLeft') || input.down('ControlRight') || input.down('KeyC');
      crouchPressed = input.justPressed('ControlLeft') || input.justPressed('ControlRight') || input.justPressed('KeyC');
      this.crouchTarget = crouchKey ? 1 : 0;
      // prone: Z toggles; crouch, jump or sprint get you up again
      if (input.justPressed('KeyZ')) this.proneTarget = !this.proneTarget;
      // (the touch stick's automatic sprint does not count: crawling forward must stay prone)
      else if (this.proneTarget && (crouchPressed || wantJump || (sprintKey && fz > 0.5))) {
        this.proneTarget = false;
        if (wantJump) wantJump = false;
      }
    }
    if (!this.alive) this.proneTarget = false;
    // can't get up from prone under something low
    if (!this.proneTarget && this.prone > 0.05 && !this.world.capsuleFree(this.position.x, this.position.y + 0.3, this.position.z, RADIUS * 0.9, CROUCH_H - 0.3)) this.proneTarget = true;
    this.prone = damp(this.prone, this.proneTarget ? 1 : 0, 6, dt);

    // slide: crouch while sprinting
    if (crouchPressed && this.sprinting && this.move.onGround && this.slideT <= 0 && !this.proneTarget) {
      const hs = Math.hypot(this.velocity.x, this.velocity.z);
      if (hs > 4.5) {
        this.slideT = 0.85;
        this.slideSpeed = Math.max(hs, 7.7) + 1.9;
        this.slideDir.set(this.velocity.x / hs, 0, this.velocity.z / hs);
        audio.slide(this.surface);
        this.makeNoise(0.8);
      }
    }
    if (this.slideT > 0) {
      this.crouchTarget = 1;
      this.slideT -= dt;
      this.slideSpeed = Math.max(0, this.slideSpeed - 7.5 * dt);
      if (this.slideSpeed < 3 || !this.move.onGround && this.move.vy < -2) this.slideT = 0;
    }
    // can't stand up under a low ceiling
    if (this.crouchTarget === 0 && this.crouch > 0.05 && !this.world.capsuleFree(this.position.x, this.position.y + 0.3, this.position.z, RADIUS * 0.9, STAND_H - 0.3)) this.crouchTarget = 1;
    this.crouch = damp(this.crouch, this.crouchTarget, 12, dt);
    this.height = STAND_H + ((this.slideT > 0 ? SLIDE_H : CROUCH_H) - STAND_H) * this.crouch;
    this.height += (PRONE_H - this.height) * this.prone;

    const len = Math.hypot(fx, fz);
    if (len > 0) {
      fx /= len;
      fz /= len;
    }
    this.sprinting = wantSprint && fz > 0.5 && this.crouch < 0.3 && this.prone < 0.3 && this.adsAmount < 0.3 && !this.reloading && this.move.onGround && this.slideT <= 0;
    let maxSpeed = 5.2;
    if (this.sprinting) maxSpeed = 7.7;
    else if (this.prone > 0.5) maxSpeed = 1.15;
    else if (this.crouch > 0.5) maxSpeed = 2.6;
    // wading: the deeper, the slower, and nobody sprints in it
    this.wading = this.move.onGround ? this.world.wading(this.position) : 0;
    if (this.wading > 0.3) this.sprinting = false;
    maxSpeed = this.wading > 0.3 ? Math.min(maxSpeed, 5.2) * (1 - Math.min(0.5, this.wading * 0.5)) : maxSpeed;
    maxSpeed *= this.weaponSpeedMult * (1 - this.adsAmount * 0.42);
    if (fz < 0 && !this.sprinting) maxSpeed *= 0.88;
    if (stick < 1 && !this.sprinting) maxSpeed *= Math.max(0.35, stick);
    // wish direction in world space
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = -sy * fz + cy * fx;
    const wz = -cy * fz - sy * fx;
    const targetVX = wx * maxSpeed, targetVZ = wz * maxSpeed;
    const accel = this.move.onGround ? (len > 0 ? 14 : 11) : 2.2;
    if (this.slideT > 0 && this.move.onGround) {
      // momentum along the slide direction, a little steering from the stick / keys
      this.slideDir.x += wx * dt * 1.2;
      this.slideDir.z += wz * dt * 1.2;
      this.slideDir.normalize();
      this.velocity.x = this.slideDir.x * this.slideSpeed;
      this.velocity.z = this.slideDir.z * this.slideSpeed;
    } else {
      this.velocity.x = damp(this.velocity.x, targetVX, accel, dt);
      this.velocity.z = damp(this.velocity.z, targetVZ, accel, dt);
    }

    if (this.drive) {
      // closing in on somebody with the knife: the body follows the arm
      this.velocity.x = this.drive.x;
      this.velocity.z = this.drive.z;
    }
    const wasGround = this.move.onGround;
    const fallSpeed = this.move.vy;
    // jump next to a table, car or low wall: vault over it (or climb onto it)
    if (wantJump && this.move.onGround && this.prone < 0.3 && this.tryVault()) return this.updateVault(0);
    if (wantJump && this.move.onGround && (this.crouch < 0.5 || this.slideT > 0) && this.prone < 0.3) {
      this.slideT = 0;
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
      const stride = this.sprinting ? 2.75 : this.crouch > 0.5 ? 1.7 : 2.2;
      if (this.stepDist > stride) {
        this.stepDist = 0;
        this.surface = this.world.surfaceBelow(this.position.x, this.position.y, this.position.z);
        const loud = this.sprinting ? 1 : this.crouch > 0.5 ? 0.35 : 0.65;
        audio.footstep(this.surface, null, loud);
        this.makeNoise(this.sprinting ? 0.9 : this.crouch > 0.5 ? 0.15 : 0.45);
      }
    }
    // camera bob
    const bobTarget = this.move.onGround ? clamp(hspeed / 5.2, 0, 1.6) : 0;
    this.bobAmp = damp(this.bobAmp, bobTarget, 8, dt);
    this.bobPhase += dt * (this.sprinting ? 13.6 : 10.2) * (hspeed > 0.3 ? 1 : 0);
    this.rush = damp(this.rush, this.sprinting || this.slideT > 0 ? 1 : 0, 6, dt);
    this.landDip = damp(this.landDip, 0, 7, dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    // recoil recovery
    this.recoilPitch = damp(this.recoilPitch, 0, 5, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 5, dt);

    if (this.position.y < -25 && this.alive) {
      this.applyDamage({ amount: 999, zone: 'chest', attacker: null, weaponName: 'FALL', direction: new THREE.Vector3(0, -1, 0), headshot: false });
    }
    // crawling: the rifle is carried, not aimed
    const crawling = this.prone > 0.5 && hspeed > 0.4;
    return { sprinting: this.sprinting || crawling || this.prone > 0.1 && this.prone < 0.9, speed: hspeed, moving: hspeed > 0.5, strafe: this.velocity.x * cy - this.velocity.z * sy, vy: this.move.onGround ? 0 : this.move.vy };
  }

  /**
   * Look for something to vault in the facing / moving direction: a top between 0.5 m and 1.6 m above the
   * feet (tables, car bonnets and roofs, crates, low walls, barriers), room to pass over it, and either a
   * drop within 2.4 m behind it (vault over) or a flat top to stand on (climb up).
   */
  private tryVault() {
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    const dir = new THREE.Vector3();
    if (hs > 1.2) dir.set(this.velocity.x / hs, 0, this.velocity.z / hs);
    else dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    // must face it: no vaulting sideways or backwards
    const face = -Math.sin(this.yaw) * dir.x - Math.cos(this.yaw) * dir.z;
    if (face < 0.5) return this.fail('facing');
    const p = this.position, y0 = p.y;
    let front = -1, top = 0;
    for (let d = 0.42; d <= 1.3; d += 0.11) {
      const h = this.world.floorHeight(p.x + dir.x * d, p.z + dir.z * d, 0.06, y0 + 1.75);
      if (h > -Infinity && h - y0 >= 0.5 && h - y0 <= 1.6) {
        front = d;
        top = h;
        break;
      }
      if (h - y0 > 0.48 && h > -Infinity) return this.fail('tooHighFirst');
    }
    if (front < 0) return this.fail('noFront');
    // the highest point we have to pass over (a car's cabin behind its bonnet, a crate on a table...)
    for (let d = front; d <= front + 2.6; d += 0.15) {
      const h = this.world.floorHeight(p.x + dir.x * d, p.z + dir.z * d, 0.15, y0 + 1.75);
      if (h < top - 0.3) break;
      if (h > top && h - y0 <= 1.6) top = h;
    }
    // room above the start (no low ceiling) and above the obstacle top
    if (!this.world.capsuleFree(p.x, top + 0.02, p.z, 0.2, 0.95)) return this.fail('noRoomStart');
    let drop = -1, dropY = 0, flat = 0;
    for (let d = front + 0.15; d <= front + 2.6; d += 0.15) {
      const qx = p.x + dir.x * d, qz = p.z + dir.z * d;
      if (!this.world.capsuleFree(qx, top + 0.03, qz, 0.22, 0.95)) return this.fail('blockedTop'); // blocked over the top
      const g = this.world.floorHeight(qx, qz, 0.2, top + 0.05);
      if (g < top - 0.3) {
        drop = d;
        dropY = g === -Infinity ? top - 3 : g;
        break;
      }
      flat = d - front;
    }
    const pts: THREE.Vector3[] = [p.clone()];
    const at = (d: number, y: number) => new THREE.Vector3(p.x + dir.x * d, y, p.z + dir.z * d);
    const rise = top - y0;
    let climb = false;
    if (drop > 0) {
      const fall = top - dropY;
      if (fall > 1.9) {
        // a balcony or a bridge parapet: over the rail, then a real fall to the ground below, unless it would kill
        const out = drop + 0.42, gx = p.x + dir.x * (drop + 1.1), gz = p.z + dir.z * (drop + 1.1);
        const gy = this.world.floorHeight(gx, gz, 0.25, top + 0.05);
        if (gy === -Infinity) return this.fail('noGround');
        const hurt = (Math.sqrt(44 * Math.max(0, top - Math.min(gy, dropY))) - 13) * 9;
        if (fall > 9 || hurt >= this.health) return this.fail('longFall');
        if (!this.world.capsuleFree(p.x + dir.x * out, top + 0.03, p.z + dir.z * out, RADIUS * 0.9, CROUCH_H)) return this.fail('landBlocked');
        pts.push(at(front - 0.15, top + 0.18), at(drop, top + 0.2), at(out, top + 0.05));
        return this.startVault(pts, rise, dir, false, true);
      }
      const land = drop + 0.45;
      const lx = p.x + dir.x * land, lz = p.z + dir.z * land;
      const ly = Math.max(this.world.floorHeight(lx, lz, 0.25, top + 0.05), dropY);
      if (!this.world.capsuleFree(lx, ly + 0.05, lz, RADIUS * 0.9, CROUCH_H)) return this.fail('landBlocked');
      pts.push(at(front - 0.15, top + 0.18), at(Math.min(drop, front + 0.5), top + 0.22), at(drop, top + 0.12), at(land, ly));
    } else {
      if (flat < 0.7) return this.fail('tooShallow');
      const land = front + 0.6;
      if (!this.world.capsuleFree(p.x + dir.x * land, top + 0.02, p.z + dir.z * land, RADIUS * 0.9, CROUCH_H)) return this.fail('climbBlocked');
      pts.push(at(front - 0.2, top + 0.1), at(land, top));
      climb = true;
    }
    return this.startVault(pts, rise, dir, climb, false);
  }

  /** `over`: lets go beyond a rail high above the ground and falls from there. */
  private startVault(pts: THREE.Vector3[], rise: number, dir: THREE.Vector3, climb: boolean, over: boolean) {
    // segment timing weighted by length; higher obstacles take longer
    const lens = pts.slice(1).map((q, i) => q.distanceTo(pts[i]));
    const total = lens.reduce((a, b) => a + b, 0);
    const dur = 0.32 + rise * 0.22 + total * 0.07 + (climb ? 0.15 : 0);
    this.vault = { t: 0, dur, pts, w: lens.map((l) => l / total), dir, climb, over };
    this.slideT = 0;
    this.crouchTarget = 1;
    audio.vault(this.surface, climb);
    this.makeNoise(0.6);
    return true;
  }

  /** Why the last vault attempt was refused (debugging aid). */
  vaultFail = '';
  private fail(reason: string) {
    this.vaultFail = reason;
    return false;
  }

  private updateVault(dt: number): MoveIntent {
    const v = this.vault!;
    v.t += dt;
    let k = Math.min(1, v.t / v.dur);
    // ease in-out over the whole move
    k = k * k * (3 - 2 * k);
    let acc = 0, i = 0;
    while (i < v.w.length - 1 && acc + v.w[i] < k) acc += v.w[i++];
    const f = v.w[i] > 0 ? (k - acc) / v.w[i] : 1;
    this.position.lerpVectors(v.pts[i], v.pts[i + 1], Math.min(1, f));
    // crouched body over the obstacle, standing up again as it lands
    this.crouch = damp(this.crouch, k < 0.85 ? 1 : 0, 10, dt);
    this.height = STAND_H + (CROUCH_H - STAND_H) * this.crouch;
    this.bobAmp = damp(this.bobAmp, 0, 8, dt);
    if (v.t >= v.dur) {
      this.vault = null;
      const go = v.climb ? 1.5 : v.over ? 2.6 : 4.2;
      this.velocity.set(v.dir.x * go, 0, v.dir.z * go);
      this.move.vy = 0;
      this.move.onGround = false;
      if (!v.over) {
        this.landDip = 0.06;
        audio.footstep(this.surface, null, 1.0);
      }
    }
    // weapon held low while vaulting
    return { sprinting: true, speed: 4, moving: true };
  }

  private makeNoise(level: number) {
    this.noiseLevel = level;
    this.lastNoiseTime = this.time;
  }

  addShake(amount: number) {
    this.shake = Math.min(1.5, this.shake + amount);
  }

  /** Hit feedback: `k` pushes the picture in (+) or out (-), `side` rolls the head. */
  private punch = 0;
  private roll = 0;
  addPunch(k: number, side: number) {
    this.punch = clamp(this.punch + k, -1.2, 1.2);
    this.roll = clamp(this.roll + side, -1.2, 1.2);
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
    const pref = settings.get();
    const bob = this.bobAmp * (1 - ads * 0.85) * pref.headBob;
    const bx = Math.sin(this.bobPhase) * 0.035 * bob;
    const by = -Math.abs(Math.cos(this.bobPhase)) * 0.045 * bob;
    const t = this.time;
    const sh = this.shake * this.shake * pref.cameraShake;
    const sx = (Math.sin(t * 47) + Math.sin(t * 31)) * 0.012 * sh;
    const syy = (Math.sin(t * 53) + Math.cos(t * 37)) * 0.012 * sh;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.camera.position.set(this.position.x + cy * bx, this.position.y + this.eyeHeight + by - this.landDip, this.position.z - sy * bx);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + this.recoilYaw + syy;
    this.camera.rotation.x = this.pitch + this.recoilPitch + sx;
    this.camera.rotation.z = Math.sin(this.bobPhase) * (0.0035 + 0.004 * this.rush) * bob + sx * 0.5 + (this.slideT > 0 ? 0.05 : 0) + (this.vault ? -0.04 * Math.sin((this.vault.t / this.vault.dur) * Math.PI) : 0);
    const fb = pref.hitFeedback * pref.cameraShake;
    this.camera.rotation.z += this.roll * 0.045 * fb;
    const aspect = this.camera.aspect;
    // settings FOV is horizontal at 16:9; convert to vertical
    const vfov = (2 * Math.atan(Math.tan((fovBase * Math.PI) / 360) / (16 / 9)) * 180) / Math.PI;
    const fov = (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) / (zoom * (1 + this.punch * 0.022 * fb) * (1 - this.rush * 0.085))) * 180) / Math.PI;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    void aspect;
  }

  raycastHitboxes(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): { dist: number; zone: HitZone } | null {
    if (!this.alive) return null;
    const p = this.position;
    if (this.prone > 0.5) {
      // lying: horizontal body along the facing direction, head in front
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      _head.set(p.x + fx * 0.8, p.y + 0.3, p.z + fz * 0.8);
      const hd2 = raySphere(o, d, _head, 0.16);
      _a.set(p.x - fx * 0.85, p.y + 0.18, p.z - fz * 0.85);
      _b.set(p.x + fx * 0.5, p.y + 0.22, p.z + fz * 0.5);
      const bd2 = rayCapsule(o, d, _a, _b, 0.2);
      let r: { dist: number; zone: HitZone } | null = null;
      if (hd2 >= 0 && hd2 < maxDist) r = { dist: hd2, zone: 'head' };
      if (bd2 >= 0 && bd2 < maxDist && (!r || bd2 < r.dist)) r = { dist: bd2, zone: 'chest' };
      return r;
    }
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
