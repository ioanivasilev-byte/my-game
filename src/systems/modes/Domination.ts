import * as THREE from 'three';
import type { Combatant, DamageInfo, Team } from '../../core/types';
import type { Bot } from '../../enemies/Bot';
import { GameMode, fmtClock, type ObjectiveMarker } from './GameMode';
import { FlagProp } from '../../world/ObjectiveProps';
import { audio } from '../../audio/AudioEngine';

const RADIUS = 6.5;
const CAPTURE_TIME = 7;

interface Zone {
  label: string;
  pos: THREE.Vector3;
  owner: Team | null;
  /** -1 (red) .. 1 (blue) capture progress. */
  progress: number;
  contested: boolean;
  prop: FlagProp;
}

/** Capture and hold A / B / C; each held zone scores one point per second. */
export class Domination extends GameMode {
  readonly id = 'dom' as const;
  readonly scoreLimit = 150;
  private zones: Zone[] = [];
  private tick = 0;

  reset() {
    super.reset();
    this.timeLeft = 600;
    if (!this.zones.length) {
      const labels = ['A', 'B', 'C'];
      this.g.info.objectives.dom.forEach((p, i) => {
        const pos = p.clone();
        pos.y = this.g.world.floorHeight(pos.x, pos.z, 0.3, pos.y + 1);
        const prop = new FlagProp(labels[i], RADIUS);
        prop.root.position.copy(pos);
        this.g.scene.add(prop.root);
        this.zones.push({ label: labels[i], pos, owner: null, progress: 0, contested: false, prop });
      });
    }
    // A starts blue, C starts red, B is neutral
    for (const z of this.zones) {
      z.owner = z.label === 'A' ? 'blue' : z.label === 'C' ? 'red' : null;
      z.progress = z.owner === 'blue' ? 1 : z.owner === 'red' ? -1 : 0;
      z.prop.setTeam(z.owner);
    }
  }

  dispose() {
    for (const z of this.zones) this.g.scene.remove(z.prop.root);
    this.zones = [];
  }

  update(dt: number) {
    super.update(dt);
    const counts = { blue: 0, red: 0 };
    for (const z of this.zones) {
      counts.blue = counts.red = 0;
      let playerIn = false;
      for (const c of this.g.combatants) {
        if (!c.alive) continue;
        const dx = c.position.x - z.pos.x, dz = c.position.z - z.pos.z;
        if (dx * dx + dz * dz < RADIUS * RADIUS && Math.abs(c.position.y - z.pos.y) < 3) {
          counts[c.team]++;
          if (c.isPlayer) playerIn = true;
        }
      }
      z.contested = counts.blue > 0 && counts.red > 0;
      if (!z.contested && (counts.blue || counts.red)) {
        const team: Team = counts.blue ? 'blue' : 'red';
        const sign = team === 'blue' ? 1 : -1;
        const rate = (Math.sqrt(Math.min(counts[team], 3)) / CAPTURE_TIME) * dt;
        const before = z.progress;
        // first neutralise, then capture
        z.progress = THREE.MathUtils.clamp(z.progress + sign * rate * (z.owner && z.owner !== team ? 1.4 : 1), -1, 1);
        if (z.owner && z.owner !== team && Math.sign(z.progress) !== Math.sign(before) && before !== 0) {
          z.owner = null;
          z.prop.setTeam(null);
        }
        if (!z.owner && Math.abs(z.progress) >= 1) {
          z.owner = team;
          z.prop.setTeam(team);
          const mine = team === this.g.player.team;
          this.g.message(mine ? `ZONE ${z.label} SECURED` : `ZONE ${z.label} LOST`, '', mine ? 'objective' : 'warning');
          if (playerIn && mine) this.g.medal('CAPTURE', 150);
        }
      } else if (!counts.blue && !counts.red && !z.owner) {
        // abandoned neutral zones slowly decay back to neutral
        z.progress *= Math.exp(-dt * 0.2);
      }
      z.prop.update(dt, z.progress, z.contested);
    }
    // scoring
    this.tick += dt;
    while (this.tick >= 2) {
      this.tick -= 2;
      for (const z of this.zones) if (z.owner) this.score[z.owner]++;
    }
    if (this.score.blue >= this.scoreLimit || this.score.red >= this.scoreLimit) this.finish('SCORE LIMIT REACHED');
    else if (this.tickClock(dt)) this.finish('TIME EXPIRED');
  }

  onKill(_a: Combatant | null, victim: Combatant, info: DamageInfo) {
    // defending / attacking a zone is worth bonus XP
    const a = info.attacker;
    if (!a?.isPlayer || victim.team === a.team) return;
    for (const z of this.zones) {
      if (victim.position.distanceTo(z.pos) < RADIUS + 2) {
        this.g.medal(z.owner === a.team ? 'DEFENDER' : 'ATTACKER', 50);
        break;
      }
    }
  }

  protected assignObjective(b: Bot) {
    // most bots push the nearest zone their team does not own; a few defend owned zones
    const enemyOrNeutral = this.zones.filter((z) => z.owner !== b.team || z.contested);
    const owned = this.zones.filter((z) => z.owner === b.team);
    let pickFrom = enemyOrNeutral.length ? enemyOrNeutral : owned;
    if (owned.length && (b.id % 4 === 0)) pickFrom = owned;
    let best = pickFrom[0];
    let bd = Infinity;
    for (const z of pickFrom) {
      const d = z.pos.distanceTo(b.position) + (z.contested ? -15 : 0) + ((b.id * 13) % 3) * 6;
      if (d < bd) {
        bd = d;
        best = z;
      }
    }
    b.objective = best ? best.pos : null;
    b.objectiveRadius = RADIUS * 0.7;
  }

  markers(): ObjectiveMarker[] {
    return this.zones.map((z) => ({ label: z.label, pos: z.pos, team: z.owner, progress: Math.abs(z.progress), alert: z.contested }));
  }

  topBar() {
    const own = (t: Team) => this.zones.filter((z) => z.owner === t).length;
    return this.bar(this.scoreLimit, fmtClock(this.timeLeft), `ZONES ${own('blue')} — ${own('red')} · FIRST TO ${this.scoreLimit}`);
  }

  net() {
    return { s: this.score, t: this.timeLeft, z: this.zones.map((z) => [z.owner === 'blue' ? 1 : z.owner === 'red' ? -1 : 0, +z.progress.toFixed(3), z.contested ? 1 : 0]) };
  }
  applyNet(d: unknown) {
    const n = d as { s: Record<Team, number>; t: number; z: [number, number, number][] };
    this.score = n.s;
    this.timeLeft = n.t;
    n.z.forEach(([o, p, c], i) => {
      const z = this.zones[i];
      if (!z) return;
      const owner: Team | null = o === 1 ? 'blue' : o === -1 ? 'red' : null;
      if (owner !== z.owner) z.prop.setTeam(owner);
      z.owner = owner;
      z.progress = p;
      z.contested = !!c;
    });
  }

  /** Remote clients still animate flags. */
  animate(dt: number) {
    for (const z of this.zones) z.prop.update(dt, z.progress, z.contested);
  }
}

void audio;
