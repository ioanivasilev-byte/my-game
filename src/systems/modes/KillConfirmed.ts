import * as THREE from 'three';
import type { Combatant, DamageInfo, Team } from '../../core/types';
import type { Bot } from '../../enemies/Bot';
import { GameMode, fmtClock, type ObjectiveMarker } from './GameMode';
import { DogTagProp } from '../../world/ObjectiveProps';
import { audio } from '../../audio/AudioEngine';

const LIFETIME = 35;
/** Pick-up distance; bots walk a coarse grid and get a little more. */
const REACH = 1.5;

interface Tag {
  id: number;
  pos: THREE.Vector3;
  /** Team of the soldier who dropped it. */
  team: Team;
  age: number;
  prop: DogTagProp;
}

/** Kills drop dog tags: only a collected tag scores, and picking up a teammate's tag denies the point. */
export class KillConfirmed extends GameMode {
  readonly id = 'kc' as const;
  readonly scoreLimit = 20;
  private tags: Tag[] = [];
  private nextId = 1;

  reset() {
    super.reset();
    this.timeLeft = 600;
    this.dispose();
  }

  dispose() {
    for (const t of this.tags) this.g.scene.remove(t.prop.root);
    this.tags = [];
  }

  private add(id: number, pos: THREE.Vector3, team: Team, age = 0) {
    const prop = new DogTagProp(team);
    prop.root.position.copy(pos);
    this.g.scene.add(prop.root);
    this.tags.push({ id, pos, team, age, prop });
  }

  private remove(t: Tag) {
    this.g.scene.remove(t.prop.root);
    this.tags.splice(this.tags.indexOf(t), 1);
  }

  onKill(attacker: Combatant | null, victim: Combatant, _info: DamageInfo) {
    if (!attacker || attacker.team === victim.team) return;
    const p = victim.position;
    const y = this.g.world.floorHeight(p.x, p.z, 0.2, p.y + 0.6);
    if (y === -Infinity || y < p.y - 8) return;
    this.add(this.nextId++, new THREE.Vector3(p.x, y, p.z), victim.team);
  }

  private inReach(c: Combatant, t: Tag, r = REACH) {
    return c.alive && Math.hypot(c.position.x - t.pos.x, c.position.z - t.pos.z) < r && Math.abs(c.position.y - t.pos.y) < 1.8;
  }

  update(dt: number) {
    super.update(dt);
    for (const t of [...this.tags]) {
      t.age += dt;
      if (t.age > LIFETIME) {
        this.remove(t);
        continue;
      }
      const c = this.g.combatants.find((q) => this.inReach(q, t, q.isPlayer || (q as { human?: boolean }).human ? REACH : q.team === t.team ? 0.7 : REACH + 0.5));
      if (!c) continue;
      if (c.team !== t.team) this.score[c.team]++;
      if (c.isPlayer) this.reward(t);
      this.remove(t);
    }
    this.animate(dt);
    if (this.score.blue >= this.scoreLimit || this.score.red >= this.scoreLimit) this.finish('SCORE LIMIT REACHED');
    else if (this.tickClock(dt)) this.finish('TIME EXPIRED');
  }

  private reward(t: Tag) {
    const denied = t.team === this.g.player.team;
    this.g.medal(denied ? 'KILL DENIED' : 'KILL CONFIRMED', denied ? 50 : 75);
    audio.click(null, denied ? 1500 : 2600, 0.4);
  }

  protected assignObjective(b: Bot) {
    let best: Tag | null = null;
    let bd = 70;
    for (const t of this.tags) {
      const d = t.pos.distanceTo(b.position);
      // everyone goes for the points; one in four also denies, close by
      if (t.team === b.team && (b.id % 4 !== 0 || d > 15)) continue;
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    b.objective = best ? best.pos : null;
    b.objectiveRadius = 0.4;
    if (best) b.fetch(best.pos);
  }

  animate(dt: number) {
    for (const t of this.tags) t.prop.update(dt, LIFETIME - t.age);
  }

  clientTick(dt: number) {
    for (const t of this.tags) t.age += dt;
    this.animate(dt);
  }

  markers(): ObjectiveMarker[] {
    const p = this.g.player.position;
    return this.tags
      .filter((t) => t.pos.distanceTo(p) < 60)
      .sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))
      .slice(0, 5)
      .map((t) => ({ label: '◆', pos: t.pos, team: t.team, progress: -1, alert: LIFETIME - t.age < 6 }));
  }

  topBar() {
    return this.bar(this.scoreLimit, fmtClock(this.timeLeft), `COLLECT TAGS · FIRST TO ${this.scoreLimit}`);
  }

  net() {
    const r = (v: number) => +v.toFixed(2);
    return { s: this.score, t: this.timeLeft, g: this.tags.map((t) => [t.id, r(t.pos.x), r(t.pos.y), r(t.pos.z), t.team === 'blue' ? 1 : 0, +t.age.toFixed(1)]) };
  }

  applyNet(d: unknown) {
    const n = d as { s: Record<Team, number>; t: number; g: number[][] };
    this.score = n.s;
    this.timeLeft = n.t;
    const ids = new Set(n.g.map((t) => t[0]));
    for (const t of [...this.tags]) {
      if (ids.has(t.id)) continue;
      // the host took it off the ground next to us: our pick-up
      if (t.age < LIFETIME - 1 && this.inReach(this.g.player, t, REACH + 1)) this.reward(t);
      this.remove(t);
    }
    for (const [id, x, y, z, blue, age] of n.g) if (!this.tags.some((t) => t.id === id)) this.add(id, new THREE.Vector3(x, y, z), blue ? 'blue' : 'red', age);
  }
}
