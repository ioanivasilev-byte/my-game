import * as THREE from 'three';
import type { Combatant, DamageInfo, Team } from '../../core/types';
import type { Bot } from '../../enemies/Bot';
import { GameMode, type ObjectiveMarker } from './GameMode';
import { buildBuyStation } from '../../world/ObjectiveProps';
import { WEAPONS } from '../../weapons/WeaponData';
import { IS_TOUCH } from '../../core/Device';
import { audio } from '../../audio/AudioEngine';
import { pick } from '../../core/math';

interface Station {
  item: string;
  name: string;
  price: number;
  pos: THREE.Vector3;
  obj: THREE.Object3D;
}

const ITEMS: { item: string; name: string; price: number }[] = [
  { item: 'ammo', name: 'AMMO', price: 250 },
  { item: 'smg', name: WEAPONS.smg.name, price: 750 },
  { item: 'armor', name: 'ARMOR', price: 400 },
  { item: 'autoshot', name: WEAPONS.autoshot.name, price: 1250 },
  { item: 'frag', name: 'FRAG ×2', price: 300 },
  { item: 'bullpup', name: WEAPONS.bullpup.name, price: 1250 },
  { item: 'sniper', name: WEAPONS.sniper.name, price: 1500 },
  { item: 'dmr', name: WEAPONS.dmr.name, price: 1250 },
  { item: 'lmg', name: WEAPONS.lmg.name, price: 1750 },
  { item: 'launcher', name: WEAPONS.launcher.name, price: 2000 },
];

const BREAK = 14;

/** Co-op wave survival with money and wall-buy stations. */
export class Survival extends GameMode {
  readonly id = 'survival' as const;
  keepLoadout = true;
  wave = 0;
  money = 500;
  private toSpawn = 0;
  private spawnTimer = 0;
  private breakTimer = 0;
  private inBreak = true;
  private stations: Station[] = [];
  private huntTimer = 0;
  enemiesLeft = 0;
  private watch = new Map<Bot, { pos: THREE.Vector3; t: number }>();

  get humanTeam(): Team {
    return this.g.player.team;
  }
  get enemyTeam(): Team {
    return this.humanTeam === 'blue' ? 'red' : 'blue';
  }

  reset() {
    super.reset();
    this.wave = 0;
    this.money = 500;
    this.timeLeft = 0;
    this.toSpawn = 0;
    this.inBreak = true;
    this.breakTimer = 14;
    if (!this.stations.length) {
      this.g.info.objectives.buy.forEach((p, i) => {
        const it = ITEMS[i % ITEMS.length];
        const pos = p.clone();
        pos.y = this.g.world.floorHeight(pos.x, pos.z, 0.3, pos.y + 1);
        const obj = buildBuyStation(it.name, it.price);
        obj.position.copy(pos);
        this.g.scene.add(obj);
        this.stations.push({ ...it, pos, obj });
      });
    }
  }

  dispose() {
    for (const s of this.stations) this.g.scene.remove(s.obj);
    this.stations = [];
  }

  begin() {
    // two allies, every other friendly bot sits this one out; enemies come in waves
    let allies = 0;
    const humans = this.g.combatants.filter((c) => c.isPlayer || (c as { human?: boolean }).human).length;
    const maxAllies = Math.max(0, 3 - humans);
    for (const b of this.g.bots) {
      if (b.team === this.humanTeam && !this.g.isHumanSlot(b)) {
        allies++;
        if (allies > maxAllies) this.g.bench(b, true);
      } else if (b.team === this.enemyTeam) {
        this.g.bench(b, true);
      }
    }
    this.g.ensureBots(this.enemyTeam, 8);
    for (const b of this.g.bots) if (b.team === this.enemyTeam) this.g.bench(b, true);
    this.g.message('SURVIVAL', 'FIRST WAVE INCOMING · SPEND YOUR CASH AT THE $ STANDS', 'objective');
  }

  loadout(c: Combatant) {
    return c.isPlayer ? { primary: 'pistol', secondary: '' } : null;
  }

  canRespawn(c: Combatant) {
    // enemies are spawned by the wave director; friendlies come back between waves
    if (c.team === this.enemyTeam) return false;
    // allies regroup after a while; the player only redeploys between waves
    return this.inBreak || !c.isPlayer;
  }

  respawnDelay(c: Combatant) {
    return c.isPlayer ? 0.5 : 20;
  }

  respawnText() {
    return 'DOWN · YOU REDEPLOY WHEN THE WAVE IS CLEARED';
  }

  private startWave() {
    this.wave++;
    this.inBreak = false;
    this.toSpawn = 3 + this.wave * 3;
    this.spawnTimer = 1;
    this.g.message(`WAVE ${this.wave}`, `${this.toSpawn} HOSTILES`, 'warning');
  }

  /** During the first break: what the money is for. */
  private explain() {
    const on = this.wave === 0 && this.g.player.alive;
    this.card = on
      ? { title: 'CASH: $' + this.money, text: 'Every kill earns money: $100, more for a headshot or the knife, and a bonus for each wave. Go to a $ marker and ' + (IS_TOUCH ? 'tap the BUY button that appears' : 'press {KeyF}') + ' to get weapons, armor, ammo and grenades. Cash is only for this match.' }
      : null;
  }

  update(dt: number) {
    super.update(dt);
    const enemies = this.g.bots.filter((b) => b.team === this.enemyTeam);
    const aliveEnemies = enemies.filter((b) => b.alive).length;
    this.enemiesLeft = aliveEnemies + this.toSpawn;
    if (this.inBreak) {
      this.breakTimer -= dt;
      this.timeLeft = Math.max(0, this.breakTimer);
      if (this.breakTimer <= 0) this.startWave();
    } else {
      this.timeLeft += dt;
      // spawn director
      const maxAlive = Math.min(8, 1 + this.wave);
      this.spawnTimer -= dt;
      if (this.toSpawn > 0 && aliveEnemies < maxAlive && this.spawnTimer <= 0) {
        const b = enemies.find((x) => !x.alive && x.respawnTimer <= 0);
        if (b) {
          this.spawnEnemy(b);
          this.toSpawn--;
          this.spawnTimer = Math.max(0.6, 2.5 - this.wave * 0.15);
        }
      }
      if (this.toSpawn <= 0 && aliveEnemies === 0) {
        const bonus = 200 + this.wave * 100;
        this.money += bonus;
        this.g.message(`WAVE ${this.wave} CLEARED`, `+$${bonus} · NEXT WAVE IN ${BREAK}s`, 'objective');
        this.g.medal('WAVE SURVIVED', 100 + this.wave * 25);
        this.inBreak = true;
        this.breakTimer = BREAK;
        for (const b of this.g.bots) b.respawnTimer = 0;
        this.g.respawnTeam(this.humanTeam);
      }
      // watchdog: enemies that have not moved for a long time (stuck geometry) are redeployed
      for (const b of enemies) {
        if (!b.alive) continue;
        const w = this.watch.get(b);
        if (!w || w.pos.distanceTo(b.position) > 4) this.watch.set(b, { pos: b.position.clone(), t: this.g.time });
        else if (this.g.time - w.t > 25 && !b.targetVisible) {
          this.watch.delete(b);
          const hp = b.health;
          this.spawnEnemy(b);
          b.health = hp;
        }
      }
      // keep the hunters informed: they always know roughly where the humans are
      this.huntTimer -= dt;
      if (this.huntTimer <= 0) {
        this.huntTimer = 3;
        for (const c of this.g.combatants) if (c.alive && c.team === this.humanTeam) this.g.brains[this.enemyTeam].report(c, c.position, this.g.time);
      }
    }
    // defeat: every human-side fighter down
    if (!this.g.combatants.some((c) => c.alive && c.team === this.humanTeam && !this.g.isBenched(c))) {
      this.finish('OVERRUN', this.enemyTeam, { playerWon: false, summary: `SURVIVED ${Math.max(0, this.wave - 1)} ${this.wave === 2 ? 'WAVE' : 'WAVES'}`, blue: this.wave, red: 0 });
    }
  }

  private spawnEnemy(b: Bot) {
    const w = this.wave;
    const weapons = w < 2 ? ['pistol', 'smg'] : w < 4 ? ['smg', 'ak', 'shotgun'] : ['ak', 'ak', 'smg', 'shotgun', 'sniper'];
    // spawn far from (and ideally out of sight of) the humans
    const humans = this.g.combatants.filter((c) => c.alive && c.team === this.humanTeam);
    const cands = [...this.g.info.spawns[this.enemyTeam], ...this.g.info.poi.filter((p) => p.y < 0.5 && p.y > -1)];
    let best = cands[0];
    let bs = -Infinity;
    for (const p of cands) {
      let md = 999;
      for (const h of humans) md = Math.min(md, h.position.distanceTo(p));
      const score = (md > 40 ? 60 : md) + Math.random() * 25 - (md > 90 ? 40 : 0);
      if (score > bs) {
        bs = score;
        best = p;
      }
    }
    this.g.bench(b, false);
    b.spawn(best.clone(), Math.random() * Math.PI * 2, pick(weapons));
    b.health = 100 + (w - 1) * 12;
    b.armor = Math.min(100, 25 + w * 8);
    b.skill = Math.min(0.95, 0.32 + w * 0.05) * this.g.difficultyMult().skill;
    b.damageMult = Math.min(1.6, 0.55 + w * 0.08) * this.g.difficultyMult().damage;
  }

  onKill(attacker: Combatant | null, victim: Combatant, info: DamageInfo) {
    if (victim.team === this.enemyTeam && attacker?.isPlayer) {
      const cash = 100 + (info.headshot ? 50 : 0) + (info.melee ? 100 : 0);
      this.money += cash;
    }
  }

  private latch = new Set<Combatant>();

  private stationNear(c: Combatant) {
    return this.stations.find((s) => s.pos.distanceTo(c.position) < 2.2);
  }

  interact(c: Combatant, held: boolean, _dt: number) {
    if (!c.alive) return;
    const st = this.stationNear(c);
    if (!held || !st) {
      this.latch.delete(c);
      return;
    }
    if (this.latch.has(c)) return;
    this.latch.add(c);
    if (this.money < st.price) {
      if (c.isPlayer) audio.ui('back');
      return;
    }
    this.money -= st.price;
    this.g.buyFor(c, st.item);
    if (c.isPlayer) {
      audio.ui('click');
      audio.mechanical('equip');
    }
  }

  localPrompt() {
    const p = this.g.player;
    this.prompt = null;
    this.holdProgress = -1;
    this.explain();
    if (!p.alive) return;
    const st = this.stationNear(p);
    if (st) this.prompt = this.money >= st.price ? `[F] BUY ${st.name} · $${st.price}` : `${st.name} · $${st.price} · NOT ENOUGH CASH`;
  }

  protected assignObjective(b: Bot) {
    if (b.team === this.enemyTeam) {
      // hunt the nearest human
      let best: Combatant | null = null;
      let bd = Infinity;
      for (const c of this.g.combatants) {
        if (!c.alive || c.team !== this.humanTeam) continue;
        const d = c.position.distanceTo(b.position);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      b.objective = best ? best.position : null;
      b.objectiveRadius = 4;
    } else {
      // allies stick near the player
      b.objective = this.g.player.alive ? this.g.player.position : null;
      b.objectiveRadius = 6;
    }
  }

  markers(): ObjectiveMarker[] {
    const p = this.g.player.position;
    return this.stations.filter((s) => s.pos.distanceTo(p) < 30).map((s) => ({ label: '$', pos: s.pos, team: null, progress: -1, alert: false }));
  }

  topBar() {
    return {
      leftLabel: 'WAVE',
      rightLabel: 'HOSTILES',
      left: this.wave,
      right: this.inBreak ? 0 : this.enemiesLeft,
      leftFill: 0,
      rightFill: 0,
      center: this.inBreak ? `0:${String(Math.ceil(this.breakTimer)).padStart(2, '0')}` : `WAVE ${this.wave}`,
      sub: `$${this.money}` + (this.inBreak ? ' · NEXT WAVE' : ` · ${this.enemiesLeft} HOSTILES LEFT`),
      warn: false,
    };
  }

  net() {
    return { s: this.score, t: this.timeLeft, w: this.wave, b: this.inBreak, bt: this.breakTimer, e: this.enemiesLeft, m: this.money };
  }
  applyNet(d: unknown) {
    const n = d as { s: Record<Team, number>; t: number; w: number; b: boolean; bt: number; e: number; m: number };
    this.money = n.m;
    this.score = n.s;
    this.timeLeft = n.t;
    this.wave = n.w;
    this.inBreak = n.b;
    this.breakTimer = n.bt;
    this.enemiesLeft = n.e;
  }
}
