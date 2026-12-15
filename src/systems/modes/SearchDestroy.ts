import * as THREE from 'three';
import type { Combatant, DamageInfo, Team } from '../../core/types';
import type { Bot } from '../../enemies/Bot';
import { GameMode, fmtClock, type ObjectiveMarker } from './GameMode';
import { BombProp, buildSiteMarker } from '../../world/ObjectiveProps';
import { audio } from '../../audio/AudioEngine';

const SITE_R = 4.5;
const PLANT_TIME = 3.2;
const DEFUSE_TIME = 6;
const FUSE = 40;
const ROUND_TIME = 105;
const WIN_ROUNDS = 4;

type Phase = 'live' | 'post';

/** One life per round. Attackers plant a charge at A or B, defenders prevent or defuse it. */
export class SearchDestroy extends GameMode {
  readonly id = 'snd' as const;
  allowStreaks = false;
  attackers: Team = 'blue';
  round = 1;
  phase: Phase = 'live';
  private postTimer = 0;
  private sites: { label: string; pos: THREE.Vector3; obj: THREE.Object3D }[] = [];
  private bomb = new BombProp();
  carrier: Combatant | null = null;
  dropped: THREE.Vector3 | null = null;
  planted: { pos: THREE.Vector3; site: string; fuse: number; by: Combatant | null } | null = null;
  private plantProgress = 0;
  private defuseProgress = 0;
  private botPlantT = new Map<Combatant, number>();
  private targetSite = 0;
  private beep = 0;
  private lastRoundWinner: Team | null = null;

  reset() {
    super.reset();
    if (!this.sites.length) {
      this.g.info.objectives.sites.forEach((p, i) => {
        const pos = p.clone();
        pos.y = this.g.world.floorHeight(pos.x, pos.z, 0.3, pos.y + 1);
        const obj = buildSiteMarker(i === 0 ? 'A' : 'B', SITE_R);
        obj.position.copy(pos);
        this.g.scene.add(obj);
        this.sites.push({ label: i === 0 ? 'A' : 'B', pos, obj });
      });
      this.g.scene.add(this.bomb.root);
    }
    this.attackers = this.g.player.team;
    this.round = 1;
    this.phase = 'live';
    this.planted = null;
    this.dropped = null;
    this.carrier = null;
    this.bomb.root.visible = false;
  }

  begin() {
    this.newRound(false);
  }

  dispose() {
    for (const s of this.sites) this.g.scene.remove(s.obj);
    this.sites = [];
    this.g.scene.remove(this.bomb.root);
  }

  get defenders(): Team {
    return this.attackers === 'blue' ? 'red' : 'blue';
  }

  spawnSide(team: Team): Team {
    return team === this.attackers ? 'blue' : 'red';
  }

  canRespawn() {
    return false;
  }

  respawnText() {
    return this.phase === 'post' ? 'NEXT ROUND STARTING' : 'ELIMINATED · WAITING FOR NEXT ROUND';
  }

  private newRound(respawn: boolean) {
    this.phase = 'live';
    this.timeLeft = ROUND_TIME;
    this.planted = null;
    this.dropped = null;
    this.plantProgress = this.defuseProgress = 0;
    this.botPlantT.clear();
    this.targetSite = Math.random() < 0.5 ? 0 : 1;
    if (respawn) this.g.respawnAll();
    const att = this.g.combatants.filter((c) => c.team === this.attackers && c.alive);
    this.carrier = att.find((c) => c.isPlayer) ?? att[0] ?? null;
    this.bomb.root.visible = false;
    const role = this.g.player.team === this.attackers ? 'ATTACK' : 'DEFEND';
    this.g.message(`ROUND ${this.round} · ${role}`, this.g.player.team === this.attackers ? (this.carrier?.isPlayer ? 'YOU CARRY THE CHARGE · PLANT AT A OR B' : 'ESCORT THE CHARGE TO A OR B') : 'PROTECT SITES A AND B', 'objective');
  }

  private endRound(winner: Team, why: string) {
    if (this.phase !== 'live') return;
    this.phase = 'post';
    this.postTimer = 5;
    this.lastRoundWinner = winner;
    this.score[winner]++;
    const mine = winner === this.g.player.team;
    this.g.message(mine ? 'ROUND WON' : 'ROUND LOST', why, mine ? 'objective' : 'warning');
    if (mine) this.g.medal('ROUND WIN', 100);
    if (this.score[winner] >= WIN_ROUNDS) this.finish('ROUND LIMIT REACHED', winner);
  }

  private plantHeld = false;
  private defuseHeld = false;
  private botDefusing = false;

  update(dt: number) {
    super.update(dt);
    if (!this.plantHeld) this.plantProgress = 0;
    if (!this.defuseHeld && !this.botDefusing) this.defuseProgress = Math.max(0, this.defuseProgress - dt * 2);
    this.plantHeld = this.defuseHeld = false;
    this.botDefusing = false;
    if (this.phase === 'post') {
      this.postTimer -= dt;
      if (this.postTimer <= 0 && !this.ended) {
        this.round++;
        // swap sides at half time
        if (this.round === WIN_ROUNDS) {
          this.attackers = this.defenders;
          this.g.message('SWITCHING SIDES', '', 'objective');
        }
        this.newRound(true);
      }
      this.animate(dt);
      return;
    }
    // ---------------------------------------------------------------- bomb state
    if (this.carrier && !this.carrier.alive) {
      this.dropped = this.carrier.position.clone();
      this.dropped.y = this.g.world.floorHeight(this.dropped.x, this.dropped.z, 0.3, this.dropped.y + 1);
      this.carrier = null;
      if (this.g.player.team === this.attackers) this.g.message('CHARGE DROPPED', '', 'warning');
    }
    if (this.dropped) {
      for (const c of this.g.combatants) {
        if (!c.alive || c.team !== this.attackers) continue;
        if (c.position.distanceTo(this.dropped) < 1.4) {
          this.carrier = c;
          this.dropped = null;
          if (c.isPlayer) this.g.message('CHARGE PICKED UP', 'PLANT AT A OR B', 'objective');
          break;
        }
      }
    }
    // planting
    if (this.carrier && !this.planted) {
      const site = this.sites.find((s) => s.pos.distanceTo(this.carrier!.position) < SITE_R && Math.abs(s.pos.y - this.carrier!.position.y) < 2.5);
      if (site && !this.carrier.isPlayer) {
        const bot = this.carrier as Bot;
        const t = (this.botPlantT.get(bot) ?? 0) + (bot.targetVisible ? -dt : dt);
        this.botPlantT.set(bot, Math.max(0, t));
        if (t >= PLANT_TIME) this.plant(site.label, bot);
      }
    }
    // planted: fuse + defusing
    if (this.planted) {
      this.planted.fuse -= dt;
      this.beep -= dt;
      if (this.beep <= 0) {
        this.beep = Math.max(0.12, (this.planted.fuse / FUSE) * 1.1);
        audio.click(null, 2900, 0.25, this.planted.pos);
      }
      // bot defusers
      if (this.g.bots.some((c) => c.alive && !c.benched && c.team === this.defenders && !c.targetVisible && c.position.distanceTo(this.planted!.pos) < 1.8)) {
        this.defuseProgress += dt;
        this.botDefusing = true;
      }
      if (this.defuseProgress >= DEFUSE_TIME) {
        this.planted = null;
        this.bomb.root.visible = false;
        this.endRound(this.defenders, 'CHARGE DEFUSED');
        return;
      }
      if (this.planted.fuse <= 0) {
        const pl = this.planted;
        this.planted = null;
        this.bomb.root.visible = false;
        this.g.ballistics.explode(pl.pos.clone().setY(pl.pos.y + 0.5), 16, 450, pl.by, 'DEMOLITION CHARGE', true);
        for (let i = 0; i < 5; i++) {
          const o = pl.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6));
          this.g.fx.explosion(o);
        }
        this.endRound(this.attackers, 'TARGET DESTROYED');
        return;
      }
    } else if (this.tickClock(dt)) {
      this.endRound(this.defenders, 'TIME EXPIRED');
      return;
    }
    // eliminations
    const alive = (t: Team) => this.g.combatants.some((c) => c.alive && c.team === t);
    if (!alive(this.defenders)) this.endRound(this.attackers, 'ENEMY TEAM ELIMINATED');
    else if (!alive(this.attackers) && !this.planted) this.endRound(this.defenders, 'ENEMY TEAM ELIMINATED');
    this.animate(dt);
  }

  private plant(site: string, by: Combatant) {
    const pos = by.position.clone();
    pos.y = this.g.world.floorHeight(pos.x, pos.z, 0.3, pos.y + 1);
    this.planted = { pos, site, fuse: FUSE, by };
    this.carrier = null;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.bomb.root.position.copy(pos);
    this.bomb.root.visible = true;
    const mine = by.team === this.g.player.team;
    this.g.message(`CHARGE PLANTED AT ${site}`, mine ? 'DEFEND THE CHARGE' : 'DEFUSE IT!', mine ? 'objective' : 'warning');
    if (by.isPlayer) this.g.medal('PLANT', 150);
    this.g.noise(pos, 60, by);
  }

  interact(p: Combatant, held: boolean, dt: number) {
    if (!p.alive || this.phase !== 'live' || !held) return;
    if (this.carrier === p && !this.planted) {
      const site = this.siteAt(p);
      if (site) {
        this.plantHeld = true;
        this.plantProgress += dt;
        if (this.plantProgress >= PLANT_TIME) this.plant(site.label, p);
      }
    } else if (this.planted && p.team === this.defenders && p.position.distanceTo(this.planted.pos) < 1.8) {
      this.defuseHeld = true;
      this.defuseProgress += dt;
      if (this.defuseProgress >= DEFUSE_TIME - 0.05 && p.isPlayer) this.g.medal('DEFUSE', 200);
    }
  }

  private siteAt(p: Combatant) {
    return this.sites.find((s) => s.pos.distanceTo(p.position) < SITE_R && Math.abs(s.pos.y - p.position.y) < 2.5);
  }

  localPrompt(held: boolean) {
    const p = this.g.player;
    this.prompt = null;
    this.holdProgress = -1;
    if (!p.alive || this.phase !== 'live') return;
    if (this.carrier === p && !this.planted && this.siteAt(p)) {
      this.prompt = 'HOLD [F] TO PLANT THE CHARGE';
      if (held) {
        this.holdProgress = this.plantProgress / PLANT_TIME;
        p.velocity.x = p.velocity.z = 0;
      }
    } else if (this.planted && p.team === this.defenders && p.position.distanceTo(this.planted.pos) < 1.8) {
      this.prompt = 'HOLD [F] TO DEFUSE';
      if (held) this.holdProgress = this.defuseProgress / DEFUSE_TIME;
    }
  }

  onKill(attacker: Combatant | null, victim: Combatant, _info: DamageInfo) {
    if (attacker?.isPlayer && victim.team !== attacker.team && victim === this.carrier) this.g.medal('CHARGE DENIED', 75);
    const left = this.g.combatants.filter((c) => c.alive && c.team === this.g.player.team).length;
    if (this.g.player.alive && left === 1 && victim.team === this.g.player.team && this.phase === 'live') this.g.message('LAST ONE STANDING', '', 'warning');
  }

  protected assignObjective(b: Bot) {
    b.objectiveRadius = 5;
    const site = this.sites[this.targetSite];
    if (this.planted) {
      b.objective = this.planted.pos;
      b.objectiveRadius = b.team === this.defenders ? 0.8 : 8;
      return;
    }
    if (b.team === this.attackers) {
      if (this.dropped) {
        b.objective = this.dropped;
        b.objectiveRadius = 0.5;
      } else if (b === this.carrier) {
        b.objective = site.pos;
        b.objectiveRadius = 1.5;
      } else {
        b.objective = this.carrier ? this.carrier.position : site.pos;
        b.objectiveRadius = 7;
      }
    } else {
      // defenders split between the sites, one roams
      const i = b.id % 3;
      if (this.dropped && i === 2) b.objective = this.dropped;
      else b.objective = this.sites[i === 2 ? this.targetSite : i].pos;
      b.objectiveRadius = 7;
    }
  }

  markers(): ObjectiveMarker[] {
    const out: ObjectiveMarker[] = this.sites.map((s) => ({ label: s.label, pos: s.pos, team: null, progress: -1, alert: !!this.planted && this.planted.site === s.label }));
    if (this.dropped && this.g.player.team === this.attackers) out.push({ label: '◆', pos: this.dropped, team: this.attackers, progress: -1, alert: true });
    if (this.planted) out.push({ label: '✸', pos: this.planted.pos, team: this.attackers, progress: this.defuseProgress / DEFUSE_TIME, alert: true });
    return out;
  }

  topBar() {
    const center = this.planted ? fmtClock(this.planted.fuse) : fmtClock(this.timeLeft);
    const role = this.g.player.team === this.attackers ? 'ATTACKING' : 'DEFENDING';
    return {
      left: this.score.blue,
      right: this.score.red,
      leftFill: this.score.blue / WIN_ROUNDS,
      rightFill: this.score.red / WIN_ROUNDS,
      center,
      sub: this.planted ? 'CHARGE PLANTED' : `ROUND ${this.round} · ${role}`,
      warn: !!this.planted || this.timeLeft < 20,
    };
  }

  animate(dt: number) {
    this.bomb.update(dt, !!this.planted, this.planted ? 1 + (1 - this.planted.fuse / FUSE) * 5 : 0);
    if (this.dropped && !this.planted) {
      this.bomb.root.visible = true;
      this.bomb.root.position.copy(this.dropped);
    }
  }

  get playerHasBomb() {
    return this.carrier === this.g.player;
  }

  net() {
    return {
      s: this.score,
      t: this.timeLeft,
      a: this.attackers,
      r: this.round,
      ph: this.phase,
      c: this.g.ref(this.carrier),
      pp: this.plantProgress,
      d: this.dropped ? this.dropped.toArray() : null,
      p: this.planted ? { pos: this.planted.pos.toArray(), site: this.planted.site, fuse: this.planted.fuse } : null,
      df: this.defuseProgress,
      w: this.lastRoundWinner,
    };
  }

  applyNet(d: unknown) {
    const n = d as { s: Record<Team, number>; t: number; a: Team; r: number; ph: Phase; c: number; pp: number; d: number[] | null; p: { pos: number[]; site: string; fuse: number } | null; df: number };
    this.score = n.s;
    this.timeLeft = n.t;
    this.attackers = n.a;
    this.round = n.r;
    this.phase = n.ph;
    this.carrier = this.g.byRef(n.c);
    this.plantProgress = n.pp;
    this.dropped = n.d ? new THREE.Vector3().fromArray(n.d) : null;
    this.planted = n.p ? { pos: new THREE.Vector3().fromArray(n.p.pos), site: n.p.site, fuse: n.p.fuse, by: null } : null;
    this.defuseProgress = n.df;
    this.bomb.root.visible = !!this.planted || !!this.dropped;
    if (this.planted) this.bomb.root.position.copy(this.planted.pos);
  }
}
