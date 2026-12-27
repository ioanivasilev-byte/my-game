import * as THREE from 'three';
import type { Combatant, DamageInfo, HitZone, Team } from '../core/types';
import type { CollisionWorld, MoveState } from '../world/CollisionWorld';
import type { NavGraph, NavNode } from '../world/NavGraph';
import type { Ballistics } from '../combat/Ballistics';
import type { Grenades } from '../combat/Grenades';
import type { Effects } from '../combat/Effects';
import { SoldierModel, teamLook } from './SoldierModel';
import { WEAPONS, type WeaponDef } from '../weapons/WeaponData';
import { angleDiff, clamp, damp, rand, randomInCone, rayCapsule, raySphere, pick } from '../core/math';
import { audio } from '../audio/AudioEngine';

export type CalloutKind = 'contact' | 'reload' | 'grenade' | 'cover' | 'incoming' | 'manDown' | 'flank' | 'smoke' | 'stack' | 'breach';

export type BotState = 'patrol' | 'investigate' | 'engage' | 'cover' | 'flank' | 'evade' | 'breach' | 'dead';

/** A coordinated room entry: the squad stacks up, a frag goes in, then everyone pushes. */
export interface Breach {
  pos: THREE.Vector3;
  go: number;
  until: number;
  members: Set<Bot>;
  fragged: boolean;
}

export interface Intel {
  target: Combatant;
  pos: THREE.Vector3;
  time: number;
}

/** Shared knowledge of a team (enemy sightings) used for coordination. */
export class TeamBrain {
  reports: Intel[] = [];
  breach: Breach | null = null;
  activeBreach(now: number) {
    if (this.breach && now > this.breach.until) this.breach = null;
    return this.breach;
  }
  report(target: Combatant, pos: THREE.Vector3, time: number) {
    const r = this.reports.find((x) => x.target === target);
    if (r) {
      r.pos.copy(pos);
      r.time = time;
    } else this.reports.push({ target, pos: pos.clone(), time });
  }
  freshest(near: THREE.Vector3, now: number, maxAge = 12, maxDist = 80): Intel | null {
    let best: Intel | null = null;
    let bestScore = Infinity;
    for (const r of this.reports) {
      if (!r.target.alive || now - r.time > maxAge) continue;
      const d = r.pos.distanceTo(near);
      if (d > maxDist) continue;
      const score = d + (now - r.time) * 4;
      if (score < bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return best;
  }
  clear() {
    this.reports = [];
    this.breach = null;
  }
}

export interface BotWorld {
  world: CollisionWorld;
  nav: NavGraph;
  ballistics: Ballistics;
  grenades: Grenades;
  fx: Effects;
  combatants: () => Combatant[];
  brains: Record<Team, TeamBrain>;
  poi: THREE.Vector3[];
  time: () => number;
  playerPos: () => THREE.Vector3;
  /** Gunfire noise that other combatants may hear. */
  noise: (pos: THREE.Vector3, radius: number, source: Combatant) => void;
  /** Voice callout request (the game decides if/how it is heard). */
  callout?: (bot: Bot, kind: CalloutKind) => void;
  /** Damage multiplier for bot weapons (difficulty). */
  damageScale?: () => number;
  /** Spotting range for a target (weather / lights). */
  sightRange?: (target: Combatant) => number;
  /** A bot fired (online: replicated to clients). */
  onShot?: (bot: Bot, muzzle: THREE.Vector3, hits: THREE.Vector3[]) => void;
}

const RADIUS = 0.36;

let nextId = 1;

/** AI soldier with a finite state machine: patrol / investigate / engage / cover / flank / evade. */
export class Bot implements Combatant {
  /** Weapon light on (night). */
  lit = false;
  readonly id = nextId++;
  readonly isPlayer = false;
  alive = true;
  health = 100;
  armor = 50;
  kills = 0;
  deaths = 0;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly model: SoldierModel;
  weapon: WeaponDef;
  mag: number;
  state: BotState = 'patrol';
  yaw = 0;
  aimYaw = 0;
  aimPitch = 0;
  private move: MoveState = { onGround: false, vy: 0 };
  private crouchTarget = 0;
  private crouch = 0;
  private path: THREE.Vector3[] = [];
  private pathIdx = 0;
  /** On the way to pick something up: reports from the squad do not turn the bot around. */
  private fetchUntil = -1;
  private goal: THREE.Vector3 | null = null;
  private repathTimer = 0;
  private stateTimer = 0;
  private perceiveTimer = Math.random() * 0.2;
  private awareness = new Map<Combatant, number>();
  target: Combatant | null = null;
  targetVisible = false;
  private lastSeen = -100;
  private lastKnown = new THREE.Vector3();
  private firstSeen = 0;
  private burstLeft = 0;
  private fireCooldown = 0;
  private reloadTimer = -1;
  private aimError = new THREE.Vector3();
  private onTargetTime = 0;
  private strafeDir = 1;
  private strafeTimer = 0;
  private speedWanted = 0;
  private sprinting = false;
  private lastDamagedBy: Combatant | null = null;
  private lastDamageTime = -100;
  private stuckTimer = 0;
  private lastPos = new THREE.Vector3();
  private grenadeReady = true;
  private smokeReady = true;
  private breachStack = new THREE.Vector3();
  private grenadeCooldown = 0;
  private coverNode: NavNode | null = null;
  respawnTimer = 0;
  skill: number;
  /** Objective point the bot should move to / hold (set by game modes). */
  objective: THREE.Vector3 | null = null;
  objectiveRadius = 6;
  /** If false the bot does not respawn by itself (round-based modes). */
  canRespawn = true;
  /** Sitting this match out (mode does not use this bot). */
  benched = false;
  /** Outgoing damage multiplier (difficulty / survival waves). */
  damageMult = 1;
  private meleeCooldown = 0;
  leader: Bot | null = null;
  private time = 0;
  private stepDist = 0;
  private cycleTimer = 0;
  private watching = new THREE.Vector3();
  private headPos = new THREE.Vector3();
  private chestTop = new THREE.Vector3();
  private hipPos = new THREE.Vector3();
  private lastHitboxUpdate = -1;
  onDeath: ((b: Bot, info: DamageInfo) => void) | null = null;

  /** On guard: stays here, looking this way, until something is seen or heard. */
  post: { at: THREE.Vector3; yaw: number } | null = null;
  /** Keeps close to its objective (a friend following the player). */
  escort = false;
  /** Strength of the knife: 1 kills at once. */
  blade = 1;
  /** Never breaks off to hide (mission boss). */
  steady = false;
  /** Tied up: neither fights nor is a target. */
  captive = false;
  setCaptive(on: boolean) {
    this.captive = on;
    this.model.disarm(on);
    if (on) this.crouch = this.crouchTarget = 1;
  }

  constructor(public name: string, readonly team: Team, private readonly w: BotWorld, weaponId: string, skill: number, outfit = 0) {
    this.weapon = WEAPONS[weaponId];
    this.mag = this.weapon.magSize;
    this.skill = skill;
    this.model = new SoldierModel(teamLook(team, outfit), weaponId);
    this.model.ground = (x, z, y) => this.w.world.floorHeight(x, z, 0.25, y + 0.6);
  }

  eyePosition(out: THREE.Vector3) {
    return out.set(this.position.x, this.position.y + 1.62 - this.crouch * 0.55, this.position.z);
  }

  /** Swap weapons in place (gun game). */
  equip(weaponId: string) {
    if (!WEAPONS[weaponId]) return;
    this.weapon = WEAPONS[weaponId];
    this.model.setWeapon(weaponId);
    this.mag = this.weapon.magSize;
    this.reloadTimer = -1;
  }

  spawn(p: THREE.Vector3, yaw: number, weaponId?: string) {
    this.position.copy(p);
    this.lastPos.copy(p);
    this.yaw = this.aimYaw = yaw;
    this.aimPitch = 0;
    this.health = 100;
    this.armor = 50;
    this.alive = true;
    this.state = 'patrol';
    this.target = null;
    this.awareness.clear();
    this.path = [];
    this.goal = null;
    this.crouch = this.crouchTarget = 0;
    this.reloadTimer = -1;
    this.grenadeReady = true;
    this.smokeReady = true;
    this.move.vy = 0;
    if (weaponId) {
      this.weapon = WEAPONS[weaponId];
      this.model.setWeapon(weaponId);
    }
    this.mag = this.weapon.magSize;
    this.model.revive();
    this.model.root.visible = true;
    this.model.root.position.copy(p);
  }

  // ------------------------------------------------------------------ hitboxes
  private updateHitboxes() {
    if (this.lastHitboxUpdate === this.time) return;
    this.lastHitboxUpdate = this.time;
    this.model.root.updateMatrixWorld(true);
    this.model.head.getWorldPosition(this.headPos);
    this.model.chest.getWorldPosition(this.chestTop);
    this.chestTop.y += 0.3;
    this.model.hips.getWorldPosition(this.hipPos);
  }

  raycastHitboxes(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): { dist: number; zone: HitZone } | null {
    if (!this.alive) return null;
    this.updateHitboxes();
    let best: { dist: number; zone: HitZone } | null = null;
    const hd = raySphere(o, d, this.headPos, 0.15);
    if (hd >= 0 && hd < maxDist) best = { dist: hd, zone: 'head' };
    const td = rayCapsule(o, d, this.hipPos, this.chestTop, 0.21);
    if (td >= 0 && td < maxDist && (!best || td < best.dist)) {
      const y = o.y + d.y * td;
      best = { dist: td, zone: y > (this.hipPos.y + this.chestTop.y) / 2 ? 'chest' : 'stomach' };
    }
    _a.copy(this.position).setY(this.position.y + 0.12);
    const ld = rayCapsule(o, d, _a, this.hipPos, 0.19);
    if (ld >= 0 && ld < maxDist && (!best || ld < best.dist)) best = { dist: ld, zone: 'limb' };
    return best;
  }

  applyDamage(info: DamageInfo) {
    if (!this.alive || this.captive) return;
    if (this.remote) {
      // online client: the host owns this bot; the hit is forwarded over the network
      this.model.hit(info.zone, info.direction, Math.min(1.5, info.amount / 35));
      return;
    }
    let amount = info.amount;
    if (this.armor > 0 && info.zone !== 'limb' && info.zone !== 'head') {
      const absorbed = Math.min(this.armor, amount * 0.4);
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.health -= amount;
    this.model.hit(info.zone, info.direction, Math.min(1.5, info.amount / 35));
    this.model.hurt = this.health < 38;
    if (info.attacker && info.attacker.team !== this.team) {
      this.lastDamagedBy = info.attacker;
      this.lastDamageTime = this.time;
      this.awareness.set(info.attacker, 1);
      info.attacker.eyePosition(this.lastKnown);
      this.w.brains[this.team].report(info.attacker, info.attacker.position, this.w.time());
      if (!this.target || !this.targetVisible) {
        this.target = info.attacker;
        this.lastSeen = this.time;
      }
    }
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.state = 'dead';
      this.deaths++;
      this.respawnTimer = 4.5;
      this.model.die(info.direction, info.explosive ? 1 : info.melee ? 0.1 : this.forceFor(info), info.zone, !!info.melee);
      this.onDeath?.(this, info);
    } else if (this.state !== 'cover' && !this.steady && this.health < 55 && Math.random() < 0.6 + (1 - this.skill) * 0.3) {
      this.enterCover();
    }
  }

  private forceFor(info: DamageInfo) {
    const w = info.weaponName;
    return w === 'RS-338' ? 0.45 : w === 'M-12 BREACHER' ? 0.5 : 0.15;
  }

  /** Gunfire or explosion heard. */
  hear(pos: THREE.Vector3, source: Combatant | null) {
    if (!this.alive) return;
    if (source && source.team === this.team) return;
    if (this.state === 'engage' && this.targetVisible) return;
    if (source) {
      const a = this.awareness.get(source) ?? 0;
      this.awareness.set(source, Math.max(a, 0.45));
    }
    this.lastKnown.copy(pos);
    if (this.state === 'patrol' || (this.state === 'investigate' && Math.random() < 0.3)) {
      this.setState('investigate');
      this.goTo(pos.clone().add(new THREE.Vector3(rand(-4, 4), 0, rand(-4, 4))));
    }
  }

  private setState(s: BotState) {
    this.state = s;
    this.stateTimer = 0;
  }

  // ------------------------------------------------------------------ navigation
  private goTo(p: THREE.Vector3) {
    const start = this.w.nav.nearest(this.position, 4);
    const end = this.w.nav.nearest(p, 8);
    this.goal = p.clone();
    if (!start || !end) {
      this.path = [];
      return false;
    }
    const path = this.w.nav.findPath(start, end);
    if (!path) {
      this.path = [];
      return false;
    }
    this.path = path;
    this.pathIdx = 0;
    this.repathTimer = 4;
    return true;
  }

  /** Something worth picking up: go there now unless there is a fight going on. */
  fetch(p: THREE.Vector3) {
    if (!this.alive || this.targetVisible || (this.state !== 'patrol' && this.state !== 'investigate' && this.state !== 'flank')) return;
    this.fetchUntil = this.time + 2;
    if (this.goal && this.path.length && this.pathIdx < this.path.length && this.goal.distanceToSquared(p) < 0.01) return;
    if (this.state !== 'patrol') this.setState('patrol');
    this.goTo(p);
  }

  private pickPatrolGoal() {
    let p: THREE.Vector3;
    if (this.objective && Math.random() < 0.85) {
      const r = this.objectiveRadius;
      p = this.objective.clone().add(new THREE.Vector3(rand(-r, r), 0, rand(-r, r)));
    } else if (this.leader && this.leader.alive && this.leader.goal && Math.random() < 0.8) {
      p = this.leader.goal.clone().add(new THREE.Vector3(rand(-4, 4), 0, rand(-4, 4)));
    } else {
      // bias toward the enemy half of the map and the center
      const enemySide = this.team === 'blue' ? 1 : -1;
      const candidates = this.w.poi.filter((q) => q.x * enemySide > -40);
      p = pick(candidates.length ? candidates : this.w.poi).clone();
    }
    if (!this.goTo(p)) {
      const n = this.w.nav.randomNode();
      if (n) this.goTo(new THREE.Vector3(n.x, n.y, n.z));
    }
  }

  private enterCover() {
    this.w.callout?.(this, 'cover');
    if (this.smokeReady && this.target && this.targetVisible && this.target.position.distanceTo(this.position) > 8 && Math.random() < 0.4) this.throwSmoke(this.target.position);
    const threat = this.target ? this.target.position : this.lastKnown;
    const eye = new THREE.Vector3();
    if (this.target) this.target.eyePosition(eye);
    else eye.copy(this.lastKnown).setY(this.lastKnown.y + 1.6);
    let best: NavNode | null = null;
    let bestScore = Infinity;
    const p = new THREE.Vector3();
    this.w.nav.within(this.position, 18, (n) => {
      if (!n.cover.length) return;
      const dThreat = Math.hypot(n.x - threat.x, n.z - threat.z);
      if (dThreat < 7) return;
      p.set(n.x, n.y + 1.0, n.z);
      if (this.w.world.lineOfSight(eye, p)) return; // exposed
      const dMe = Math.hypot(n.x - this.position.x, n.z - this.position.z);
      const score = dMe + (n.fullCover ? -3 : 0) + Math.random() * 3;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    });
    this.coverNode = best;
    if (best) {
      const b = best as NavNode;
      this.goTo(new THREE.Vector3(b.x, b.y, b.z));
      this.setState('cover');
    } else {
      // no cover: back off and strafe
      const away = this.position.clone().sub(threat).setY(0).normalize().multiplyScalar(8).add(this.position);
      this.goTo(away);
      this.setState('cover');
    }
  }

  private enterFlank() {
    const tp = this.lastKnown;
    const toMe = Math.atan2(this.position.x - tp.x, this.position.z - tp.z);
    const side = Math.random() < 0.5 ? 1 : -1;
    for (let attempt = 0; attempt < 4; attempt++) {
      const ang = toMe + side * rand(1.0, 1.6) * (attempt % 2 ? -1 : 1);
      const dist = rand(10, 18);
      const p = new THREE.Vector3(tp.x + Math.sin(ang) * dist, tp.y, tp.z + Math.cos(ang) * dist);
      const n = this.w.nav.nearest(p, 6);
      if (n && this.goTo(new THREE.Vector3(n.x, n.y, n.z))) {
        this.setState('flank');
        this.w.callout?.(this, 'flank');
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ perception
  private perceive() {
    const now = this.w.time();
    const eye = this.eyePosition(_eye);
    let bestTarget: Combatant | null = null;
    let bestScore = Infinity;
    for (const e of this.w.combatants()) {
      if (e.team === this.team || !e.alive || (e as Bot).captive) continue;
      const d = e.position.distanceTo(this.position);
      const range = this.w.sightRange ? this.w.sightRange(e) : 110;
      if (d > Math.max(range, 110)) {
        this.awareness.delete(e);
        continue;
      }
      e.eyePosition(_t);
      _t.y -= 0.35; // chest
      const dx = _t.x - eye.x, dz = _t.z - eye.z;
      const ang = Math.abs(angleDiff(this.aimYaw, Math.atan2(-dx, -dz)));
      const recentlyHurt = this.lastDamagedBy === e && this.time - this.lastDamageTime < 2.5;
      const inFov = ang < 1.15 || d < 4 || recentlyHurt;
      let visible = false;
      if (inFov && (d < range || recentlyHurt || e.lit)) {
        visible = this.w.world.lineOfSight(eye, _t);
        if (!visible) {
          e.eyePosition(_t);
          visible = this.w.world.lineOfSight(eye, _t);
        }
        if (visible && d > 3 && this.w.grenades.smokeBlocks(eye, _t)) visible = false;
      }
      if (now < this.blindUntil) visible = false;
      let a = this.awareness.get(e) ?? 0;
      if (visible) {
        const moving = e.velocity.lengthSq() > 1 ? 1.35 : 1;
        const peripheral = ang > 0.6 ? 0.45 : 1;
        const rate = (1.3 + 28 / Math.max(3, d)) * moving * peripheral * (0.6 + this.skill * 0.6);
        a = Math.min(1.5, a + rate * 0.15);
      } else a = Math.max(0, a - 0.05);
      this.awareness.set(e, a);
      if (visible && a >= 1) {
        this.w.brains[this.team].report(e, e.position, now);
        const score = d - (e === this.target ? 15 : 0) - (e.isPlayer ? 3 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestTarget = e;
        }
      }
    }
    if (bestTarget) {
      if (bestTarget !== this.target || !this.targetVisible) {
        if (this.time - this.lastSeen > 4) this.w.callout?.(this, 'contact');
        this.firstSeen = this.time;
        this.onTargetTime = 0;
        this.rollAimError();
      }
      this.target = bestTarget;
      this.targetVisible = true;
      this.lastSeen = this.time;
      this.target.eyePosition(this.lastKnown);
    } else this.targetVisible = false;
    if (this.target && !this.target.alive) {
      this.target = null;
      this.targetVisible = false;
    }
  }

  private rollAimError() {
    if (!this.target) return;
    const d = this.target.position.distanceTo(this.position);
    const r = (0.25 + d * 0.022) * (1.35 - this.skill * 0.7);
    this.aimError.set(rand(-r, r), rand(-r * 0.7, r * 0.7), rand(-r, r));
  }

  // ------------------------------------------------------------------ online puppet (clients)
  /** Mirrors a bot simulated by the online host. */
  remote = false;
  private netPos = new THREE.Vector3();
  private netYaw = 0;
  private netSprint = false;
  private netAim = false;
  private netFresh = false;

  netApply(x: number, y: number, z: number, yaw: number, pitch: number, crouch: number, flags: number, weaponId: string, hp: number) {
    this.netPos.set(x, y, z);
    this.netYaw = yaw;
    this.aimPitch = pitch;
    this.crouch = crouch;
    this.health = hp;
    this.netSprint = !!(flags & 2);
    this.netAim = !!(flags & 4);
    const alive = !!(flags & 1);
    if (weaponId && weaponId !== this.weapon.id && WEAPONS[weaponId]) {
      this.weapon = WEAPONS[weaponId];
      this.model.setWeapon(weaponId);
    }
    if (alive && !this.alive) {
      this.alive = true;
      this.position.copy(this.netPos);
      this.yaw = yaw;
      this.model.revive();
      this.model.root.visible = !this.benched;
    } else if (!alive && this.alive) this.puppetDie(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), 0.15);
    if (!this.netFresh) {
      this.position.copy(this.netPos);
      this.yaw = yaw;
      this.netFresh = true;
    }
  }

  /** Turned by force (seized with the knife). */
  turnTo(yaw: number) {
    this.yaw = this.aimYaw = this.model.root.rotation.y = yaw;
  }

  puppetDie(dir: THREE.Vector3, force: number, knifed = false) {
    if (!this.alive) return;
    this.alive = false;
    this.health = 0;
    this.state = 'dead';
    this.model.die(dir, force, 'chest', knifed);
  }

  puppetUpdate(dt: number) {
    this.time += dt;
    if (this.alive) {
      const prev = this.position.clone();
      if (this.netPos.distanceTo(this.position) > 6) this.position.copy(this.netPos);
      else this.position.lerp(this.netPos, 1 - Math.exp(-12 * dt));
      this.velocity.copy(this.position).sub(prev).divideScalar(Math.max(dt, 1e-4));
      let dy = this.netYaw - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * (1 - Math.exp(-16 * dt));
    } else this.velocity.set(0, 0, 0);
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    this.model.crouch = this.crouch;
    this.model.aimPitch = this.aimPitch;
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
    const d2 = this.position.distanceToSquared(this.w.playerPos());
    this.model.update(dt, hs, this.netSprint, this.netAim);
    if (this.alive && hs > 0.8) {
      this.stepDist += hs * dt;
      if (this.stepDist > (this.netSprint ? 2.6 : 2.1)) {
        this.stepDist = 0;
        if (d2 < 35 * 35) audio.footstep(this.w.world.surfaceBelow(this.position.x, this.position.y, this.position.z), this.position.clone().setY(this.position.y + 0.1), this.netSprint ? 1.1 : 0.7);
      }
    }
  }

  /** Snapshot flags for the online host. */
  get netFlags() {
    return (this.alive ? 1 : 0) | (this.sprinting ? 2 : 0) | (this.state === 'engage' || this.targetVisible ? 4 : 0);
  }
  get netCrouch() {
    return this.crouch;
  }

  // ------------------------------------------------------------------ main update
  update(dt: number) {
    this.time += dt;
    if (!this.alive) {
      this.model.update(dt, 0, false, false);
      this.respawnTimer -= dt;
      return;
    }
    if (this.captive) {
      this.model.crouch = 1;
      this.model.root.position.copy(this.position);
      this.model.root.rotation.y = this.yaw;
      this.model.update(dt, 0, false, false);
      return;
    }
    this.stateTimer += dt;
    this.fireCooldown -= dt;
    this.grenadeCooldown -= dt;
    this.cycleTimer -= dt;
    this.perceiveTimer -= dt;
    if (this.perceiveTimer <= 0) {
      this.perceiveTimer = 0.15;
      this.perceive();
    }
    // reload in progress
    if (this.reloadTimer >= 0) {
      this.reloadTimer -= dt;
      this.model.reloadT = 1 - this.reloadTimer / (this.weapon.reloadEmpty * 1.1);
      if (this.reloadTimer < 0) {
        this.mag = this.weapon.magSize;
        this.model.reloadT = -1;
      }
    }
    this.think(dt);
    this.locomotion(dt);
    this.aimAndFire(dt);
    // animation
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    this.model.crouch = this.crouch;
    this.model.aimPitch = this.aimPitch;
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
    const d2 = this.position.distanceToSquared(this.w.playerPos());
    this.model.lookAt = this.target && this.targetVisible ? this.target.eyePosition(this.watching) : null;
    this.model.update(dt, hs, this.sprinting, this.state === 'engage' || this.targetVisible);
    // footsteps
    if (this.move.onGround && hs > 0.8) {
      this.stepDist += hs * dt;
      if (this.stepDist > (this.sprinting ? 2.6 : 2.1)) {
        this.stepDist = 0;
        if (d2 < 35 * 35) audio.footstep(this.w.world.surfaceBelow(this.position.x, this.position.y, this.position.z), this.position.clone().setY(this.position.y + 0.1), this.sprinting ? 1.1 : 0.7);
      }
    }
  }

  private think(dt: number) {
    const now = this.w.time();
    // grenade avoidance
    for (const g of this.w.grenades.threats) {
      if (g.distanceTo(this.position) < 6 && this.state !== 'evade') {
        const away = this.position.clone().sub(g).setY(0).normalize().multiplyScalar(10).add(this.position);
        this.goTo(away);
        this.setState('evade');
        this.w.callout?.(this, 'incoming');
        break;
      }
    }
    // need to reload when no target is visible
    if (this.reloadTimer < 0 && (this.mag === 0 || (this.mag < this.weapon.magSize * 0.35 && !this.targetVisible))) this.startReload();

    switch (this.state) {
      case 'patrol': {
        this.crouchTarget = 0;
        this.speedWanted = this.leader ? 3.6 : 3.4;
        if (this.targetVisible) {
          this.setState('engage');
          break;
        }
        const fetching = this.time < this.fetchUntil;
        if (!fetching && this.joinBreach(now)) break;
        const intel = fetching ? null : this.w.brains[this.team].freshest(this.position, now, 10, 75);
        if (intel && Math.random() < dt * 0.8) {
          this.setState('investigate');
          this.goTo(intel.pos);
          break;
        }
        const idle = !this.path.length || this.pathIdx >= this.path.length;
        if (this.post) {
          const far = Math.hypot(this.post.at.x - this.position.x, this.post.at.z - this.position.z) > 1.6;
          if (far && idle) this.goTo(this.post.at);
          else if (idle) {
            this.speedWanted = 0;
            this.aimYaw += angleDiff(this.aimYaw, this.post.yaw + Math.sin(this.time * 0.45 + this.id) * 0.5) * Math.min(1, dt * 2);
          }
          break;
        }
        if (this.escort && this.objective) {
          const gap = this.objective.distanceTo(this.position);
          this.speedWanted = gap > 14 ? 5.6 : gap > 6 ? 4.4 : 3;
          this.sprinting = gap > 14;
          if (gap > 6 && (idle || !this.goal || this.goal.distanceTo(this.objective) > 7)) this.goTo(this.objective);
          else if (idle) this.speedWanted = 0;
          break;
        }
        if (idle) this.pickPatrolGoal();
        break;
      }
      case 'investigate': {
        this.speedWanted = 4.2;
        this.crouchTarget = 0;
        if (this.targetVisible) {
          this.setState('engage');
          break;
        }
        if (this.joinBreach(now)) break;
        if (!this.path.length || this.pathIdx >= this.path.length) {
          // arrived: look around then resume patrol
          this.speedWanted = 0;
          this.aimYaw += Math.sin(this.time * 1.2) * dt * 1.2;
          if (this.stateTimer > 9 || (this.path.length && this.pathIdx >= this.path.length && this.stateTimer > 2.5)) this.setState('patrol');
        }
        if (this.stateTimer > 20) this.setState('patrol');
        break;
      }
      case 'engage': {
        const t = this.target;
        if (!t || !t.alive) {
          this.target = null;
          this.setState('patrol');
          break;
        }
        const dist = t.position.distanceTo(this.position);
        if (!this.targetVisible) {
          const lost = this.time - this.lastSeen;
          // grenade on a target hiding behind cover
          if (lost > 1.2 && this.tryBreach(dist)) break;
          if (lost > 1.2 && this.grenadeReady && this.grenadeCooldown <= 0 && dist > 8 && dist < 30 && Math.random() < 0.35) this.throwGrenade(this.lastKnown);
          if (lost > 2.2) {
            if (Math.random() < 0.45 && this.enterFlank()) break;
            this.setState('investigate');
            this.goTo(this.lastKnown.clone());
          }
          break;
        }
        // engagement movement
        const ideal = this.weapon.botRange;
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) {
          this.strafeTimer = rand(0.8, 2.2);
          this.strafeDir = Math.random() < 0.5 ? -1 : 1;
          this.crouchTarget = this.weapon.category === 'SNIPER' || (Math.random() < 0.3 && dist > 12) ? 1 : 0;
          const obj = this.objective;
          if (obj && obj.distanceTo(this.position) > this.objectiveRadius + 3 && Math.random() < 0.55) {
            // objective modes: keep pushing toward the objective while trading fire
            this.goTo(obj.clone().add(new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(this.objectiveRadius * 0.6)));
            this.crouchTarget = 0;
          } else if (dist > ideal * 1.4 && this.weapon.category !== 'SNIPER') this.goTo(t.position.clone());
          else this.path = [];
        }
        this.speedWanted = this.path.length ? 3.2 : this.crouchTarget ? 0 : 2.0;
        if (this.stateTimer > 4 && !this.steady && this.health < 60 && Math.random() < dt * 0.5) this.enterCover();
        break;
      }
      case 'cover': {
        this.sprinting = true;
        this.speedWanted = 5.8;
        const arrived = !this.path.length || this.pathIdx >= this.path.length;
        if (arrived) {
          this.sprinting = false;
          this.speedWanted = 0;
          this.crouchTarget = 1;
          if (this.reloadTimer < 0 && this.mag < this.weapon.magSize) this.startReload();
          // peek out when ready
          if (this.stateTimer > 2.2 && this.reloadTimer < 0 && (this.health > 35 || this.stateTimer > 6)) {
            this.crouchTarget = 0;
            if (this.targetVisible) this.setState('engage');
            else {
              this.setState('investigate');
              this.goTo(this.lastKnown.clone());
            }
          }
        }
        if (this.stateTimer > 12) this.setState('patrol');
        break;
      }
      case 'flank': {
        this.sprinting = this.stateTimer < 5;
        this.speedWanted = this.sprinting ? 5.6 : 3.6;
        this.crouchTarget = 0;
        if (this.targetVisible && this.stateTimer > 1) {
          this.setState('engage');
          break;
        }
        if (!this.path.length || this.pathIdx >= this.path.length || this.stateTimer > 15) {
          this.setState('investigate');
          this.goTo(this.lastKnown.clone());
        }
        break;
      }
      case 'breach': {
        const br = this.w.brains[this.team].activeBreach(now);
        if (!br || !br.members.has(this)) {
          this.setState('investigate');
          this.goTo(this.lastKnown.clone());
          break;
        }
        if (this.targetVisible && this.target) {
          this.setState('engage');
          break;
        }
        if (now < br.go) {
          // stack up outside, weapon trained on the entry point
          const arrived = !this.path.length || this.pathIdx >= this.path.length;
          this.speedWanted = arrived ? 0 : 4.2;
          this.crouchTarget = arrived ? 1 : 0;
          if (arrived) this.aimYaw = Math.atan2(-(br.pos.x - this.position.x), -(br.pos.z - this.position.z));
          if (arrived && this.reloadTimer < 0 && this.mag < this.weapon.magSize * 0.6) this.startReload();
          if (arrived && !br.fragged && this.grenadeReady && br.pos.distanceTo(this.position) < 26) {
            br.fragged = true;
            this.grenadeCooldown = 0;
            this.throwGrenade(br.pos, Math.random() < 0.45 ? 'flash' : 'frag');
            br.go = Math.max(br.go, now + 2.6);
            br.until = Math.max(br.until, br.go + 9);
          }
        } else {
          if (this.stateTimer > 0.2 && this.path.length && this.pathIdx < this.path.length && this.path[this.path.length - 1].distanceTo(br.pos) < 0.5) {
            this.sprinting = true;
            this.speedWanted = 5.6;
            this.crouchTarget = 0;
          } else {
            // the moment of entry
            this.w.callout?.(this, 'breach');
            this.goTo(br.pos.clone());
            this.stateTimer = 0.21;
          }
          if (br.pos.distanceTo(this.position) < 1.5 || now > br.until) {
            br.members.delete(this);
            this.setState('investigate');
            this.goTo(br.pos.clone().add(new THREE.Vector3(rand(-3, 3), 0, rand(-3, 3))));
          }
        }
        break;
      }
      case 'evade': {
        this.sprinting = true;
        this.speedWanted = 6;
        if (this.stateTimer > 2.5 || !this.path.length || this.pathIdx >= this.path.length) this.setState(this.targetVisible ? 'engage' : 'patrol');
        break;
      }
    }
    if (this.state !== 'cover' && this.state !== 'flank' && this.state !== 'evade' && !(this.state === 'breach' && this.speedWanted > 5)) this.sprinting = false;
  }

  private startReload() {
    if (this.reloadTimer >= 0) return;
    if (this.targetVisible || this.target) this.w.callout?.(this, 'reload');
    this.reloadTimer = this.weapon.reloadEmpty * 1.1;
    this.model.reloadT = 0;
    const d2 = this.position.distanceToSquared(this.w.playerPos());
    if (d2 < 25 * 25) audio.mechanical('magOut', this.position.clone().setY(this.position.y + 1.3));
  }

  /** Is a point under a roof (inside a building)? */
  private indoors(p: THREE.Vector3) {
    const roof = this.w.world.floorHeight(p.x, p.z, 0.1, p.y + 8);
    return roof > p.y + 2.2;
  }

  /** Start a squad breach on a target that went to ground inside a building. */
  private tryBreach(dist: number) {
    const now = this.w.time();
    const brain = this.w.brains[this.team];
    if (brain.activeBreach(now) || dist < 4 || dist > 70 || !this.indoors(this.lastKnown) || this.indoors(this.position)) return false;
    const mates = this.w.combatants().filter((c) => c instanceof Bot && c !== this && c.alive && !c.benched && !c.remote && c.team === this.team && c.position.distanceTo(this.position) < 22) as Bot[];
    if (!mates.length || Math.random() > 0.5) return false;
    const travel = Math.max(0, dist - 8) / 4;
    const br: Breach = { pos: this.lastKnown.clone(), go: now + 3.6 + travel, until: now + 14 + travel, members: new Set([this]), fragged: false };
    brain.breach = br;
    this.w.callout?.(this, 'stack');
    this.enterBreach(br);
    // the leader cooks the frag into the room
    if (this.grenadeReady && dist < 26) {
      this.grenadeCooldown = 0;
      this.throwGrenade(br.pos);
      br.fragged = true;
    }
    return true;
  }

  private joinBreach(now: number) {
    const br = this.w.brains[this.team].activeBreach(now);
    if (!br || br.members.has(this) || now > br.go - 0.5 || br.members.size >= 4) return false;
    if (br.pos.distanceTo(this.position) > 45) return false;
    br.members.add(this);
    this.enterBreach(br);
    return true;
  }

  private enterBreach(br: Breach) {
    this.setState('breach');
    // stack point: a few metres back from the entry, on our side
    const back = this.position.clone().sub(br.pos).setY(0);
    if (back.lengthSq() < 0.01) back.set(1, 0, 0);
    back.normalize().multiplyScalar(rand(4.5, 7));
    this.breachStack.copy(br.pos).add(back);
    const node = this.w.nav.nearest(this.breachStack);
    this.goTo(node ? new THREE.Vector3(node.x, node.y, node.z) : this.breachStack.clone());
  }

  private throwSmoke(at: THREE.Vector3) {
    this.smokeReady = false;
    this.w.callout?.(this, 'smoke');
    const from = this.eyePosition(new THREE.Vector3());
    // land the smoke between us and the threat, closer to us
    const tgt = from.clone().lerp(at, 0.4).setY(at.y);
    const flat = tgt.clone().sub(from).setY(0);
    const d = Math.max(3, flat.length());
    flat.normalize();
    const angle = 0.55;
    const v = Math.sqrt((d * 18) / Math.sin(2 * angle)) * 0.85;
    const dir = new THREE.Vector3(flat.x * Math.cos(angle), Math.sin(angle), flat.z * Math.cos(angle)).normalize();
    this.w.grenades.throw(this, from.addScaledVector(flat, 0.6), dir, Math.max(6, v - 1.5), 1.4, 'smoke');
  }

  /** Blinded by a flashbang until this time. */
  blindUntil = 0;
  blind(seconds: number) {
    this.blindUntil = Math.max(this.blindUntil, this.w.time() + seconds);
    this.burstLeft = 0;
    // stumble back and hose the area blindly is unrealistic; mostly they freeze and cover their eyes
    this.speedWanted = Math.min(this.speedWanted, 1.2);
  }

  private throwGrenade(at: THREE.Vector3, kind: 'frag' | 'flash' = 'frag') {
    this.w.callout?.(this, 'grenade');
    this.grenadeReady = false;
    this.grenadeCooldown = 15;
    const from = this.eyePosition(new THREE.Vector3());
    const flat = at.clone().sub(from).setY(0);
    const d = flat.length();
    flat.normalize();
    const angle = 0.6;
    const g = 18;
    const v = Math.sqrt((d * g) / Math.sin(2 * angle)) * 0.9;
    const dir = new THREE.Vector3(flat.x * Math.cos(angle), Math.sin(angle), flat.z * Math.cos(angle)).normalize();
    // compensate for the extra upward push the grenade system adds
    this.w.grenades.throw(this, from.addScaledVector(flat, 0.6), dir, Math.max(8, v - 1.5), kind === 'flash' ? 1.5 : 2.4, kind);
  }

  private locomotion(dt: number) {
    let dx = 0, dz = 0;
    // path following
    if (this.path.length && this.pathIdx < this.path.length) {
      let wp = this.path[this.pathIdx];
      const hd = Math.hypot(wp.x - this.position.x, wp.z - this.position.z);
      if (hd < 0.7 && Math.abs(wp.y - this.position.y) < 1.4) {
        this.pathIdx++;
        if (this.pathIdx < this.path.length) wp = this.path[this.pathIdx];
      }
      if (this.pathIdx < this.path.length) {
        // look ahead: skip to further waypoint if directly reachable on the same level
        const nxt = this.path[this.pathIdx + 1];
        if (nxt && Math.abs(nxt.y - this.position.y) < 0.2 && Math.abs(wp.y - this.position.y) < 0.2) {
          _eye.set(this.position.x, this.position.y + 0.5, this.position.z);
          _t.set(nxt.x, nxt.y + 0.5, nxt.z);
          if (this.w.world.lineOfSight(_eye, _t) && Math.hypot(nxt.x - this.position.x, nxt.z - this.position.z) < 4) this.pathIdx++;
        }
        const tgt = this.path[Math.min(this.pathIdx, this.path.length - 1)];
        dx = tgt.x - this.position.x;
        dz = tgt.z - this.position.z;
        const l = Math.hypot(dx, dz);
        if (l > 0.01) {
          dx /= l;
          dz /= l;
        }
      }
      this.repathTimer -= dt;
    }
    // strafing in combat (no path)
    if (this.state === 'engage' && !this.path.length && this.speedWanted > 0 && this.target) {
      const s = this.strafeDir;
      dx = Math.cos(this.aimYaw) * s;
      dz = -Math.sin(this.aimYaw) * s;
      // don't strafe into walls or off ledges
      const px = this.position.x + dx * 0.9, pz = this.position.z + dz * 0.9;
      const fh = this.w.world.floorHeight(px, pz, 0.2, this.position.y + 0.5);
      if (!this.w.world.capsuleFree(px, this.position.y + 0.45, pz, RADIUS, 1.2) || Math.abs(fh - this.position.y) > 0.5) {
        this.strafeDir *= -1;
        dx = dz = 0;
      }
    }
    // separation from teammates
    for (const c of this.w.combatants()) {
      if (c === this || !c.alive) continue;
      const ox = this.position.x - c.position.x, oz = this.position.z - c.position.z;
      const d2 = ox * ox + oz * oz;
      if (d2 < 1.2 && d2 > 1e-4 && Math.abs(c.position.y - this.position.y) < 1.5) {
        const d = Math.sqrt(d2);
        dx += (ox / d) * 0.8;
        dz += (oz / d) * 0.8;
      }
    }
    this.crouch = damp(this.crouch, this.crouchTarget, 8, dt);
    let speed = this.speedWanted * PACE * (this.crouch > 0.5 ? 0.5 : 1) * (this.reloadTimer >= 0 ? 0.7 : 1);
    if (this.state === 'engage' && this.targetVisible) speed = Math.min(speed, 2.7);
    speed *= 1 - Math.min(0.45, this.w.world.wading(this.position) * 0.5);
    const len = Math.hypot(dx, dz);
    if (len > 1) {
      dx /= len;
      dz /= len;
    }
    this.velocity.x = damp(this.velocity.x, dx * speed, 8, dt);
    this.velocity.z = damp(this.velocity.z, dz * speed, 8, dt);
    this.w.world.moveCharacter(this.position, this.velocity.x * dt, this.velocity.z * dt, dt, RADIUS, 1.8 - this.crouch * 0.6, 0.5, this.move, 20);
    if (this.position.y < -20) this.applyDamage({ amount: 999, zone: 'chest', attacker: null, weaponName: 'FALL', direction: new THREE.Vector3(0, -1, 0), headshot: false });
    // facing: movement direction unless engaging
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    if (!(this.state === 'engage' && this.target) && !this.targetVisible && hs > 0.4) {
      const want = Math.atan2(-this.velocity.x, -this.velocity.z);
      this.aimYaw += angleDiff(this.aimYaw, want) * Math.min(1, dt * 6);
      this.aimPitch = damp(this.aimPitch, 0, 4, dt);
    }
    this.yaw += angleDiff(this.yaw, this.aimYaw) * Math.min(1, dt * 10);
    // stuck detection
    this.stuckTimer += dt;
    if (this.stuckTimer > 1.5) {
      const moved = this.position.distanceTo(this.lastPos);
      this.lastPos.copy(this.position);
      this.stuckTimer = 0;
      if (moved < 0.4 && this.speedWanted > 1 && this.path.length && this.pathIdx < this.path.length) {
        if (this.goal) this.goTo(this.goal);
        if (moved < 0.1) {
          this.path = [];
          if (this.state === 'patrol') this.pickPatrolGoal();
        }
      }
    }
  }

  private aimAndFire(dt: number) {
    const t = this.target;
    if (!t || !this.targetVisible) return;
    const eye = this.eyePosition(_eye);
    t.eyePosition(_t);
    // aim for the chest mostly; skilled bots go for the head sometimes
    _t.y -= this.skill > 0.75 && this.weapon.category === 'SNIPER' ? 0.05 : 0.38;
    this.onTargetTime += dt;
    const conv = Math.max(0.2, 1 - this.onTargetTime * (0.4 + this.skill * 0.5));
    _t.addScaledVector(this.aimError, conv);
    _d.subVectors(_t, eye);
    const dist = _d.length();
    const wantYaw = Math.atan2(-_d.x, -_d.z);
    const wantPitch = Math.asin(clamp(_d.y / dist, -1, 1));
    const turn = (3.2 + this.skill * 3) * dt;
    const dy = angleDiff(this.aimYaw, wantYaw);
    this.aimYaw += clamp(dy, -turn, turn);
    this.aimPitch += clamp(wantPitch - this.aimPitch, -turn, turn);
    const onAim = Math.abs(dy) < 0.08;
    if (this.w.time() < this.blindUntil) return; // can't see a thing
    // close-quarters melee
    this.meleeCooldown -= dt;
    if (dist < 1.7 && this.meleeCooldown <= 0 && Math.abs(dy) < 0.5) {
      this.meleeCooldown = 1.2;
      this.melee(t);
      return;
    }
    const reaction = 0.55 - this.skill * 0.3;
    if (this.time - this.firstSeen < reaction || !onAim) return;
    if (this.reloadTimer >= 0 || this.cycleTimer > 0 || this.fireCooldown > 0 || this.sprinting) return;
    if (this.mag <= 0) {
      this.startReload();
      return;
    }
    if (this.weapon.category === 'SHOTGUN' && dist > 24) return;
    // burst control
    if (this.burstLeft <= 0) {
      const w = this.weapon;
      this.burstLeft = w.auto ? Math.floor(rand(3, w.category === 'SMG' ? 9 : 7)) : 1;
      this.fireCooldown = rand(0.25, 0.6) * (w.auto ? 1 : 0.6);
      this.rollAimError();
      return;
    }
    this.burstLeft--;
    this.fire(dist);
  }

  private melee(t: Combatant) {
    this.model.hit();
    audio.mechanical('slide', this.position.clone().setY(this.position.y + 1.2));
    const dir = t.position.clone().sub(this.position).setY(0).normalize();
    const info: DamageInfo = { amount: 100 * this.blade * (this.w.damageScale?.() ?? 1), zone: 'chest', attacker: this, weaponName: 'KNIFE', direction: dir, headshot: false, melee: true };
    this.w.ballistics.damage(t, info);
  }

  private fire(dist: number) {
    const w = this.weapon;
    this.mag--;
    this.fireCooldown = (60 / w.rpm) * (w.auto ? 1 : rand(1.2, 2.2));
    if (w.cycle > 0) this.cycleTimer = w.cycle * 1.25;
    const eye = this.eyePosition(new THREE.Vector3());
    const dir = new THREE.Vector3(-Math.sin(this.aimYaw) * Math.cos(this.aimPitch), Math.sin(this.aimPitch), -Math.cos(this.aimYaw) * Math.cos(this.aimPitch));
    const spreadDeg = (this.crouch > 0.5 ? 0.7 : 1) * (w.category === 'SNIPER' ? 0.15 : w.category === 'SHOTGUN' ? w.hipSpread : w.adsSpread + 0.9 + (1 - this.skill) * 1.2);
    const muzzle = this.model.muzzleWorld;
    this.model.fire(w.kick);
    const out = new THREE.Vector3();
    const hits: THREE.Vector3[] = [];
    for (let i = 0; i < w.pellets; i++) {
      randomInCone(dir, (spreadDeg * Math.PI) / 180 / (w.pellets > 1 ? 1 : 2), out);
      const r = this.w.ballistics.fire(this, eye, out, muzzle, w, w.pellets === 1 || i < 2);
      if (i < 3) hits.push(r.point);
    }
    this.w.onShot?.(this, muzzle.clone(), hits);
    this.w.fx.muzzleFlash(muzzle, dir, w.category === 'SHOTGUN' ? 1.4 : w.category === 'SMG' ? 0.8 : 1);
    audio.gunshot(w.sound, muzzle);
    this.w.noise(this.position, w.category === 'SNIPER' ? 110 : 75, this);
    void dist;
  }
}

const _a = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _t = new THREE.Vector3();
const _d = new THREE.Vector3();

/** Everybody moves a little faster than a drill manual would have it. */
const PACE = 1.12;
