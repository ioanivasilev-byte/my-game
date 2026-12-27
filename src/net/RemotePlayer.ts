import * as THREE from 'three';
import type { Combatant, DamageInfo, HitZone, Team } from '../core/types';
import { SoldierModel, type SoldierLook } from '../enemies/SoldierModel';
import { WEAPONS, type WeaponDef } from '../weapons/WeaponData';
import { rayCapsule, raySphere, damp } from '../core/math';
import { audio } from '../audio/AudioEngine';
import type { CollisionWorld } from '../world/CollisionWorld';

/** State packet a client sends about its own player ~20 times per second. */
export interface PlayerPacket {
  p: [number, number, number];
  v: [number, number];
  y: number;
  pi: number;
  c: number;
  a: 0 | 1;
  hp: number;
  ar: number;
  w: string;
  sp: 0 | 1;
  f: 0 | 1;
  rl: 0 | 1;
  l?: 0 | 1;
  /** Prone amount 0..1. */
  pr?: number;
}

/** Another human, simulated on their own machine and mirrored here. */
export class RemotePlayer implements Combatant {
  readonly isPlayer = false;
  readonly remote = true;
  readonly human = true;
  alive = false;
  lit = false;
  health = 100;
  armor = 100;
  kills = 0;
  deaths = 0;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly model: SoldierModel;
  yaw = 0;
  pitch = 0;
  crouch = 0;
  prone = 0;
  weapon: WeaponDef = WEAPONS.ak;
  /** Interact key held (plant / defuse / buy). */
  interact = false;
  sprinting = false;
  reloading = false;
  private reloadFor = 0;
  private target = new THREE.Vector3();
  private targetYaw = 0;
  private lastPacket = -1;
  private stepDist = 0;
  private headPos = new THREE.Vector3();
  private chestTop = new THREE.Vector3();
  private hipPos = new THREE.Vector3();
  private hbFrame = -1;
  private frame = 0;
  /** Seconds since the last packet (stale players are hidden). */
  silence = 0;

  constructor(
    readonly id: number,
    readonly peerId: number,
    public name: string,
    public team: Team,
    look: SoldierLook,
    private readonly world: CollisionWorld,
  ) {
    this.model = new SoldierModel(look, 'ak');
    this.model.ground = (x, z, y) => this.world.floorHeight(x, z, 0.25, y + 0.6);
    this.model.root.visible = false;
  }

  eyePosition(out: THREE.Vector3) {
    if (this.prone > 0.5) return this.model.head.getWorldPosition(out);
    return out.set(this.position.x, this.position.y + 1.62 - this.crouch * 0.55, this.position.z);
  }

  apply(pk: PlayerPacket) {
    this.silence = 0;
    this.target.set(pk.p[0], pk.p[1], pk.p[2]);
    this.velocity.set(pk.v[0], 0, pk.v[1]);
    this.targetYaw = pk.y;
    this.pitch = pk.pi;
    this.crouch = pk.c;
    this.prone = pk.pr ?? 0;
    this.health = pk.hp;
    this.armor = pk.ar;
    this.sprinting = !!pk.sp;
    this.interact = !!pk.f;
    this.reloading = !!pk.rl;
    this.lit = !!pk.l;
    this.model.setLight(this.lit);
    if (pk.w !== this.weapon.id && WEAPONS[pk.w]) {
      this.weapon = WEAPONS[pk.w];
      this.model.setWeapon(pk.w);
    }
    const nowAlive = !!pk.a;
    if (nowAlive && !this.alive) {
      // (re)spawned: snap
      this.alive = true;
      this.position.copy(this.target);
      this.yaw = this.targetYaw;
      this.model.revive();
      this.model.root.visible = true;
    }
    if (this.lastPacket < 0) {
      this.position.copy(this.target);
      this.yaw = this.targetYaw;
    }
    this.lastPacket = performance.now();
  }

  /** Killed (reported by the owner). */
  die(dir: THREE.Vector3, force: number, zone?: DamageInfo['zone'], knifed = false) {
    if (!this.alive) return;
    this.alive = false;
    this.health = 0;
    this.model.die(dir, force, zone, knifed);
  }

  update(dt: number, listener: THREE.Vector3) {
    this.frame++;
    this.silence += dt;
    if (this.alive) {
      // extrapolate a little along the reported velocity, then ease toward it
      const ahead = this.target.clone().addScaledVector(this.velocity, Math.min(this.silence, 0.15));
      const k = 1 - Math.exp(-14 * dt);
      if (ahead.distanceTo(this.position) > 6) this.position.copy(ahead);
      else this.position.lerp(ahead, k);
      let dy = this.targetYaw - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * (1 - Math.exp(-18 * dt));
      this.model.root.visible = this.silence < 3;
    }
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    this.model.crouch = damp(this.model.crouch, this.crouch, 12, dt);
    this.model.prone = damp(this.model.prone, this.prone, 8, dt);
    this.model.aimPitch = this.pitch;
    this.reloadFor = this.reloading ? this.reloadFor + dt : 0;
    this.model.reloadT = this.reloading ? Math.min(0.99, this.reloadFor / this.weapon.reloadTime) : -1;
    this.model.hurt = this.health < 38;
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
    const d2 = this.position.distanceToSquared(listener);
    this.model.update(dt, this.alive ? hs : 0, this.sprinting, true);
    if (this.alive && hs > 1.2) {
      this.stepDist += hs * dt;
      if (this.stepDist > (this.sprinting ? 2.6 : 2.1)) {
        this.stepDist = 0;
        if (d2 < 35 * 35 && this.crouch < 0.5) audio.footstep(this.world.surfaceBelow(this.position.x, this.position.y, this.position.z), this.position.clone().setY(this.position.y + 0.1), this.sprinting ? 1.1 : 0.7);
      }
    }
  }

  private updateHitboxes() {
    if (this.hbFrame === this.frame) return;
    this.hbFrame = this.frame;
    this.model.root.updateMatrixWorld(true);
    this.model.head.getWorldPosition(this.headPos);
    // top of the chest along the body (works standing and lying down)
    this.chestTop.set(0, 0.3, 0);
    this.model.chest.localToWorld(this.chestTop);
    this.model.hips.getWorldPosition(this.hipPos);
  }

  raycastHitboxes(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): { dist: number; zone: HitZone } | null {
    if (!this.alive) return null;
    this.updateHitboxes();
    let best: { dist: number; zone: HitZone } | null = null;
    const hd = raySphere(o, d, this.headPos, 0.15);
    if (hd >= 0 && hd < maxDist) best = { dist: hd, zone: 'head' };
    const td = rayCapsule(o, d, this.hipPos, this.chestTop, 0.22);
    if (td >= 0 && td < maxDist && (!best || td < best.dist)) {
      const y = o.y + d.y * td;
      best = { dist: td, zone: y > (this.hipPos.y + this.chestTop.y) / 2 ? 'chest' : 'stomach' };
    }
    _a.copy(this.position).setY(this.position.y + 0.12);
    const ld = rayCapsule(o, d, _a, this.hipPos, 0.19);
    if (ld >= 0 && ld < maxDist && (!best || ld < best.dist)) best = { dist: ld, zone: 'limb' };
    return best;
  }

  /** Damage to a remote human is never applied here: the Game forwards it to their machine. */
  applyDamage(info: DamageInfo) {
    this.model.hit(info.zone, info.direction, Math.min(1.5, info.amount / 35));
  }
}

const _a = new THREE.Vector3();
