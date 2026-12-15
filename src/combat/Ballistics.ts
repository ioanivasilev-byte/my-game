import * as THREE from 'three';
import type { Combatant, DamageInfo, HitZone, Surface } from '../core/types';
import type { CollisionWorld, CBox } from '../world/CollisionWorld';
import type { Breakables, BoardedGap, ExplosiveBarrel, GlassPane } from '../world/Breakables';
import type { Effects } from './Effects';
import type { WeaponDef } from '../weapons/WeaponData';
import { audio } from '../audio/AudioEngine';
import { clamp, rand } from '../core/math';

export interface CombatHooks {
  /** Called whenever a combatant takes damage. */
  onDamage(victim: Combatant, info: DamageInfo, killed: boolean): void;
  /** Gunfire / explosions that AI can hear. */
  onNoise(pos: THREE.Vector3, radius: number, source: Combatant | null): void;
  /** Explosion near the player (screen shake). */
  onExplosion(pos: THREE.Vector3): void;
  /** Damage to a combatant owned by another machine (online). */
  onRemoteHit?(victim: Combatant, info: DamageInfo): void;
}

export interface ShotResult {
  hit: boolean;
  point: THREE.Vector3;
  victim: Combatant | null;
  zone: HitZone | null;
  killed: boolean;
  damage: number;
}

const ZONE_MULT: Record<HitZone, number> = { head: 1, chest: 1, stomach: 0.9, limb: 0.72 };

/** Hitscan ballistics against the world, breakables and combatant hitboxes. */
export class Ballistics {
  listenerHead: (() => THREE.Vector3 | null) | null = null;

  constructor(
    private readonly world: CollisionWorld,
    private readonly brk: Breakables,
    private readonly fx: Effects,
    private readonly combatants: () => Combatant[],
    private readonly hooks: CombatHooks,
  ) {}

  /**
   * Fire a single projectile. `muzzle` is used for the tracer start, `origin` for the actual ray (eye).
   */
  fire(shooter: Combatant, origin: THREE.Vector3, dir: THREE.Vector3, muzzle: THREE.Vector3, w: WeaponDef, tracer: boolean, visualOnly = false): ShotResult {
    const maxDist = 400;
    // 1. world (ignore glass and chain-link fences)
    const wh = this.world.raycast(origin, dir, maxDist, (b) => b.surface !== 'glass' && !b.penetrable);
    let worldDist = wh ? wh.dist : maxDist;
    // 2. glass panes in the way get shattered
    const gh = this.world.raycast(origin, dir, worldDist, (b) => b.surface === 'glass');
    // 3. combatants
    let victim: Combatant | null = null;
    let vz: HitZone | null = null;
    let vd = worldDist;
    for (const c of this.combatants()) {
      if (c === shooter || !c.alive || c.team === shooter.team) continue;
      // fast reject: distance of the character from the ray
      _v.subVectors(c.position, origin);
      const t = _v.dot(dir);
      if (t < 0 || t > vd + 1) continue;
      _v.addScaledVector(dir, -t);
      if (_v.x * _v.x + _v.z * _v.z > 2.5) continue;
      const h = c.raycastHitboxes(origin, dir, vd);
      if (h && h.dist < vd) {
        vd = h.dist;
        victim = c;
        vz = h.zone;
      }
    }
    if (gh && gh.dist < vd) {
      const pane = gh.box.tag as GlassPane | undefined;
      if (pane && this.brk.breakGlass(pane)) {
        this.fx.glassShatter(gh.point, dir);
        audio.glassBreak(gh.point);
      }
    }
    const point = new THREE.Vector3();
    let damage = 0;
    let killed = false;
    if (victim) {
      point.copy(origin).addScaledVector(dir, vd);
      const falloff = this.falloff(w, vd);
      damage = w.damage * falloff * ZONE_MULT[vz!] * (vz === 'head' ? w.headMult : 1) * (shooter.damageMult ?? 1);
      const info: DamageInfo = { amount: damage, zone: vz!, attacker: shooter, weaponName: w.name, direction: dir.clone(), headshot: vz === 'head', streak: w.id === 'heli' };
      if (visualOnly) {
        /* replicated shot: the shooter's machine reports any damage */
      } else if (victim.remote) {
        victim.applyDamage(info);
        this.hooks.onRemoteHit?.(victim, info);
        this.hooks.onDamage(victim, info, false);
      } else {
        const wasAlive = victim.alive;
        victim.applyDamage(info);
        killed = wasAlive && !victim.alive;
        this.hooks.onDamage(victim, info, killed);
      }
      this.fx.impact(point, _n.copy(dir).negate(), 'flesh');
      this.fx.blood(point, dir);
      audio.impact('flesh', point);
    } else if (wh) {
      point.copy(wh.point);
      this.surfaceHit(wh.box, wh.point, wh.normal, dir, w, shooter);
    } else point.copy(origin).addScaledVector(dir, maxDist);
    if (tracer) this.fx.tracer(muzzle, point);
    // near-miss crack for the player
    const head = this.listenerHead?.();
    if (head && !shooter.isPlayer) {
      void 0;
      _v.subVectors(head, origin);
      const t = _v.dot(dir);
      if (t > 3 && t < point.distanceTo(origin)) {
        _v.addScaledVector(dir, -t);
        if (_v.lengthSq() < 2.5 * 2.5 && Math.random() < 0.6) audio.whiz(head.clone().add(_v.clone().negate().multiplyScalar(0.5)));
      }
    }
    return { hit: !!victim, point, victim, zone: vz, killed, damage };
  }

  private surfaceHit(box: CBox, p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, w: WeaponDef, shooter: Combatant) {
    const surf: Surface = box.surface;
    const tag = box.tag as ExplosiveBarrel | BoardedGap | undefined;
    if (tag && tag.kind === 'boards') {
      this.hitBoards(tag, w.damage * (w.pellets > 1 ? 1.6 : 1), p, n);
      return;
    }
    if (tag && tag.kind === 'barrel') {
      tag.health -= w.damage;
      tag.lastAttacker = shooter;
      if (tag.health <= 0 && tag.fuse < 0) tag.fuse = 0.05;
      else if (tag.fuse < 0 && Math.random() < 0.35) tag.fuse = rand(1.5, 3); // punctured: burns then explodes
      this.fx.impact(p, n, 'metal');
      audio.impact('metal', p);
      return;
    }
    this.fx.impact(p, n, surf);
    if (Math.random() < 0.5) audio.impact(surf, p);
    if (surf !== 'dirt' && surf !== 'gravel') this.fx.bulletHole(p, n);
    void dir;
  }

  private falloff(w: WeaponDef, d: number) {
    const [s, e, min] = w.range;
    if (d <= s) return 1;
    if (d >= e) return min;
    return 1 - ((d - s) / (e - s)) * (1 - min);
  }

  /** Area damage with line-of-sight occlusion. */
  explode(pos: THREE.Vector3, radius: number, maxDamage: number, attacker: Combatant | null, weaponName: string, streak = false) {
    this.fx.explosion(pos);
    this.fx.scorchMark(pos.clone().setY(this.world.floorHeight(pos.x, pos.z, 0.3, pos.y + 0.5)));
    audio.explosion(pos);
    this.hooks.onNoise(pos, 120, attacker);
    this.hooks.onExplosion(pos);
    for (const c of this.combatants()) {
      if (!c.alive) continue;
      const d = c.position.distanceTo(pos);
      if (d > radius) continue;
      _v.copy(c.position).setY(c.position.y + 1.0);
      const blocked = !this.world.lineOfSight(pos.clone().setY(pos.y + 0.3), _v);
      if (blocked && d > 1.5) continue;
      const k = clamp(1 - d / radius, 0, 1);
      const amount = maxDamage * k * k * 1.1 + 5;
      // friendly fire from explosions only hurts the thrower's enemies (and the thrower)
      if (attacker && c !== attacker && c.team === attacker.team) continue;
      // remote combatants simulate the same explosion on their own machine
      if (c.remote) continue;
      const dir = _v.clone().sub(pos).normalize();
      const info: DamageInfo = { amount, zone: 'chest', attacker, weaponName, direction: dir, headshot: false, explosive: true, streak };
      const wasAlive = c.alive;
      c.applyDamage(info);
      this.hooks.onDamage(c, info, wasAlive && !c.alive);
    }
    // chain reaction
    for (const b of this.brk.barrels) {
      if (b.exploded || b.fuse >= 0) continue;
      if (b.position.distanceTo(pos) < radius * 0.8) {
        b.fuse = rand(0.15, 0.45);
        b.lastAttacker = attacker;
      }
    }
    // blow open nearby barricades
    for (const b of this.brk.boards) {
      if (b.broken) continue;
      const d = b.center.distanceTo(pos);
      if (d < radius) this.brk.damageBoards(b, 260 * (1 - d / radius) + 40);
    }
    // shatter nearby glass
    for (const g of this.brk.panes) {
      if (g.broken) continue;
      _v.set((g.box.minX + g.box.maxX) / 2, (g.box.minY + g.box.maxY) / 2, (g.box.minZ + g.box.maxZ) / 2);
      if (_v.distanceTo(pos) < radius * 0.9) {
        this.brk.breakGlass(g);
        this.fx.glassShatter(_v, _v.clone().sub(pos).normalize());
      }
    }
  }

  /** Splinter / break a boarded doorway. */
  hitBoards(b: BoardedGap, amount: number, p: THREE.Vector3, n: THREE.Vector3) {
    this.fx.impact(p, n, 'wood');
    audio.impact('wood', p);
    if (this.brk.damageBoards(b, amount)) {
      for (let i = 0; i < 5; i++) this.fx.impact(b.center.clone().add(new THREE.Vector3(rand(-0.5, 0.5), rand(-0.8, 0.8), rand(-0.5, 0.5))), n, 'wood');
      audio.mechanical('boltBack', b.center);
      this.onBoardsBroken?.(b);
    }
  }
  onBoardsBroken: ((b: BoardedGap) => void) | null = null;

  /** Forward damage applied outside the ballistics system (melee, killstreaks). */
  reportDamage(victim: Combatant, info: DamageInfo, killed: boolean) {
    this.hooks.onDamage(victim, info, killed);
  }

  /** Apply direct damage (melee), forwarding it when the victim lives on another machine. */
  damage(victim: Combatant, info: DamageInfo) {
    if (victim.remote) {
      victim.applyDamage(info);
      this.hooks.onRemoteHit?.(victim, info);
      this.hooks.onDamage(victim, info, false);
      return false;
    }
    const was = victim.alive;
    victim.applyDamage(info);
    const killed = was && !victim.alive;
    this.hooks.onDamage(victim, info, killed);
    return killed;
  }

  /** Tick barrel fuses. */
  updateBarrels(dt: number) {
    for (const b of this.brk.barrels) {
      if (b.exploded || b.fuse < 0) continue;
      // burning barrel effect
      this.fx.fire(b.position.clone().setY(b.position.y + 0.8), dt, 0.6);
      b.fuse -= dt;
      if (b.fuse <= 0) {
        b.exploded = true;
        b.box.enabled = false;
        b.object.visible = false;
        this.explode(b.position.clone().setY(b.position.y + 0.4), 7.5, 140, b.lastAttacker, 'EXPLOSIVE BARREL');
      }
    }
  }
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
