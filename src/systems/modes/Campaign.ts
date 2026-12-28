import * as THREE from 'three';
import { audio } from '../../audio/AudioEngine';
import { pick, rand } from '../../core/math';
import type { Game } from '../../core/Game';
import type { Combatant, DamageInfo } from '../../core/types';
import type { Bot } from '../../enemies/Bot';
import { MISSIONS, type Guard, type Mission, type MissionStep, type P3 } from '../campaign/Missions';
import { profile } from '../Progression';
import { fmtClock, GameMode, type ObjectiveMarker, type TopBar } from './GameMode';

const MAX_ENEMIES = 9;
const v3 = (p: P3) => new THREE.Vector3(...p);

/** A story mission: steps in order, guards on their posts, a checkpoint at every step. */
export class Campaign extends GameMode {
  readonly id = 'campaign' as const;
  allowStreaks = false;
  keepLoadout = true;
  private step = 0;
  private clock = 0;
  private cardFor = 0;
  /** Seconds between a finished step and the next one. */
  private pause = 0;
  /** Enemies that belong to the current step. */
  private squad = new Set<Bot>();
  private used: boolean[] = [];
  /** Where the guards of this step belong. */
  private homes = new Map<Bot, Guard>();
  /** Deaths in this step: every one makes the enemies a little weaker. */
  falls = 0;
  private hintIn = 0;
  private holdT = 0;
  private spawnIn = 0;
  private wasAlive = true;
  private captive: Bot | null = null;
  private allies: Bot[] = [];
  private blasts: { t: number; p: THREE.Vector3; real: boolean }[] = [];
  private rumble = 0;
  private finishIn = -1;
  private readonly names = new Map<Bot, string>();

  constructor(g: Game, readonly mission: Mission) {
    super(g);
  }

  private get cur(): MissionStep {
    return this.mission.steps[Math.min(this.step, this.mission.steps.length - 1)];
  }

  private ground(p: P3) {
    const n = this.g.nav.nearest(v3(p), 5);
    return n && Math.abs(n.y - p[1]) < 1.2 ? new THREE.Vector3(n.x, n.y + 0.02, n.z) : v3(p);
  }

  reset() {
    super.reset();
    this.spawnPos = this.ground(this.mission.start);
    this.spawnYaw = this.mission.yaw;
    this.timeLeft = 0;
  }

  begin() {
    const g = this.g;
    g.ensureBots('red', MAX_ENEMIES);
    for (const b of g.bots) {
      b.leader = null;
      g.bench(b, true);
    }
    const blue = g.bots.filter((b) => b.team === 'blue');
    // ORION first: he is the one the story is about, then HAWK; whoever is held captive cannot help yet
    const held = this.mission.captive ? this.mission.hero ?? 'ORION' : '', rank = (b: Bot) => (b.name === held ? 3 : b.name === 'ORION' ? 0 : b.name === 'HAWK' ? 1 : 2);
    blue.sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < this.mission.allies; i++) this.enlist(blue[i], this.spawnPos!.clone().add(new THREE.Vector3(rand(-2, 2), 0, 1.6 + i * 1.4)));
    if (this.mission.captive) {
      const c = (this.captive = blue[blue.length - 1]);
      g.bench(c, false);
      c.spawn(this.ground(this.mission.captive), Math.PI, 'pistol');
      c.setCaptive(true);
    }
    this.enter(0);
  }

  /** A friend who stays close to the player and shares the work. */
  private enlist(b: Bot, at: THREE.Vector3) {
    this.g.bench(b, false);
    b.spawn(this.ground([at.x, at.y, at.z]), this.mission.yaw, b.name === 'HAWK' ? 'dmr' : 'carbine');
    b.escort = true;
    b.skill = 0.5;
    b.damageMult = 0.6;
    if (!this.allies.includes(b)) this.allies.push(b);
  }

  private enter(i: number) {
    this.step = i;
    this.clock = 0;
    this.holdT = 0;
    this.spawnIn = 4;
    this.falls = 0;
    this.squad.clear();
    this.homes.clear();
    const s = this.cur;
    this.used = (s.at ?? []).map(() => false);
    if (i > 0) {
      const n = this.g.nav.nearest(this.g.player.position, 5);
      if (n) this.spawnPos = new THREE.Vector3(n.x, n.y + 0.02, n.z);
      this.spawnYaw = this.g.player.yaw;
    }
    for (const gd of s.guards ?? []) this.place(gd);
    this.card = { title: s.title, text: s.text, step: i + 1, total: this.mission.steps.length };
    this.cardFor = 11;
    this.rumble = s.onStart === 'collapse' ? 1.2 : 0;
    audio.sting('objective');
  }

  private freeEnemy() {
    const red = this.g.bots.filter((b) => b.team === 'red');
    const p = this.g.player.position;
    return (
      red.find((b) => b.benched) ??
      red.find((b) => !b.alive && b.respawnTimer <= 0) ??
      // someone left behind far away moves up to where the story is
      red.filter((b) => b.alive && !this.squad.has(b) && !b.targetVisible).sort((a, b) => b.position.distanceTo(p) - a.position.distanceTo(p))[0] ??
      red.find((b) => !b.alive)
    );
  }

  /** The enemies get better up to the fifth mission; after that the missions are longer, not meaner. */
  private get level() {
    return Math.min(5, this.mission.n);
  }

  /** How strong the enemies are after the deaths in this step. */
  private get ease() {
    return Math.max(0.4, 1 - this.falls * 0.15);
  }

  /** The player is back: whoever stood over the body is gone and the guards are on their posts again. */
  private regroup() {
    const g = this.g, p = g.player;
    p.invulnerable = 3;
    for (const b of g.bots) {
      if (b.team !== 'red' || !b.alive || b.benched) continue;
      const home = this.homes.get(b);
      if (home) {
        const health = b.health, armor = b.armor;
        this.place(home, false, b);
        b.health = health;
        b.armor = armor;
      } else if (b.position.distanceTo(p.position) < 45) g.bench(b, true);
    }
    this.spawnIn = 4;
  }

  private place(gd: Guard, hunting = false, again: Bot | null = null) {
    const g = this.g, b = again ?? this.freeEnemy();
    if (!b) return;
    const at = this.ground(gd.at), look = gd.faces ? v3(gd.faces) : g.player.position;
    const yaw = Math.atan2(-(look.x - at.x), -(look.z - at.z)), d = g.difficultyMult();
    g.bench(b, false);
    b.spawn(at, yaw, gd.gun ?? pick(['ak', 'smg', 'carbine']));
    b.escort = false;
    b.post = gd.faces && !hunting ? { at: at.clone(), yaw } : null;
    b.skill = Math.min(0.95, (gd.boss ? 0.58 : (hunting ? 0.26 : 0.34) + this.level * 0.03) * d.skill * (0.6 + 0.4 * this.ease));
    b.damageMult = (gd.boss ? 0.48 : 0.4 + this.level * 0.03) * d.damage * this.ease;
    // a knife in the back hurts, but is not the end
    b.blade = 0.45 * d.damage * this.ease;
    if (gd.boss) {
      this.names.set(b, b.name);
      b.name = gd.boss;
      b.health = 420;
      b.armor = 100;
      b.steady = true;
    } else {
      b.steady = false;
      const own = this.names.get(b);
      if (own) b.name = own;
    }
    if (hunting) this.scent(b);
    else this.homes.set(b, gd);
    this.squad.add(b);
  }

  /** Reinforcements know roughly where the player is, not exactly: they come close and have to look. */
  private scent(b: Bot) {
    const a = rand(0, Math.PI * 2), r = rand(7, 13), p = this.g.player.position;
    b.objective = this.ground([p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r]);
    b.objectiveRadius = 5;
  }

  // ------------------------------------------------------------------ rules
  update(dt: number) {
    super.update(dt);
    const g = this.g, p = g.player, s = this.cur;
    if (this.cardFor > 0 && (this.cardFor -= dt) <= 0) this.card = null;
    this.stage(dt);
    if (this.finishIn >= 0) {
      this.finishIn -= dt;
      if (this.finishIn < 0) this.complete();
      return;
    }
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.enter(this.step + 1);
      return;
    }
    // back from the dead: whoever was killed stays killed, and the seconds already held count;
    // only a race against the clock starts again
    if (p.alive && !this.wasAlive) {
      this.falls++;
      this.regroup();
      if (s.kind !== 'defend') this.clock = 0;
      this.card = { title: s.title, text: s.text, step: this.step + 1, total: this.mission.steps.length };
      this.cardFor = 8;
    }
    this.wasAlive = p.alive;
    this.reviveAllies();
    if (!p.alive) return;
    this.clock += dt;
    if (s.kind === 'defend') {
      const alive = g.bots.filter((b) => b.team === 'red' && b.alive && !b.benched && b.position.distanceTo(p.position) < 60).length;
      this.spawnIn -= dt;
      if (this.spawnIn <= 0 && alive < this.crowd(s) && this.clock < s.seconds! - 6) {
        this.spawnIn = rand(3, 5.5);
        // the farthest entrances that cannot be seen into
        const eye = p.eyePosition(new THREE.Vector3());
        const free = s.from!.filter((f) => v3(f).distanceTo(p.position) > 16 && !g.world.lineOfSight(eye, v3(f).setY(f[1] + 1.4)));
        this.place({ at: pick(free.length ? free : s.from!) }, true);
      }
      if ((this.hintIn -= dt) <= 0) {
        this.hintIn = 5;
        for (const b of this.squad) if (b.alive && !b.targetVisible) this.scent(b);
      }
      if (this.clock >= s.seconds!) this.stepDone();
      return;
    }
    if (s.seconds && this.clock >= s.seconds) {
      p.applyDamage({ amount: 9999, zone: 'chest', attacker: null, weaponName: 'OUT OF TIME', direction: new THREE.Vector3(0, -1, 0), headshot: false, explosive: true });
      return;
    }
    if (s.kind === 'go') {
      const at = s.at![0];
      if (Math.hypot(p.position.x - at[0], p.position.z - at[2]) < (s.near ?? 5) && Math.abs(p.position.y - at[1]) < 2.4) this.stepDone();
    } else if (s.kind === 'clear') {
      if (![...this.squad].some((b) => b.alive)) this.stepDone();
    } else if (this.used.every(Boolean)) this.stepDone();
  }

  /** Attackers at a time: fewer at first and after deaths, one more or less by difficulty. */
  private crowd(s: MissionStep) {
    const d = this.g.difficultyMult().skill;
    const n = (s.atOnce ?? 3) + (d > 1 ? 1 : d < 1 ? -1 : 0) - (this.clock < 12 ? 1 : 0) - (this.falls > 1 ? 1 : 0);
    return Math.max(1, n);
  }

  private stepDone() {
    const s = this.cur;
    if (s.onDone === 'free' && this.captive) {
      this.captive.setCaptive(false);
      this.enlist(this.captive, this.captive.position.clone());
      this.captive = null;
    }
    if (s.onDone === 'sink') this.sink();
    this.card = null;
    this.prompt = null;
    this.holdProgress = -1;
    if (this.step >= this.mission.steps.length - 1) {
      this.g.message('MISSION COMPLETE', this.mission.name, 'streak');
      this.finishIn = s.onDone === 'sink' ? 6.5 : 2.6;
      return;
    }
    if (s.radio) this.g.message(s.title + ' ✓', s.radio, 'objective');
    this.g.medal('OBJECTIVE', 150);
    this.pause = 1.6;
  }

  private complete() {
    const have = profile.get().missions ?? [], first = !have.includes(this.mission.id);
    if (first) profile.set({ missions: [...have, this.mission.id] });
    if (first) this.g.medal('MISSION BONUS', 1000);
    this.finish('MISSION COMPLETE', 'blue', { playerWon: true, summary: this.mission.end });
  }

  /** The freighter goes up behind the player. */
  private sink() {
    for (let i = 0; i < 9; i++) this.blasts.push({ t: 0.5 + i * 0.55, p: new THREE.Vector3(rand(-48, 10), 4.4, rand(-44, -36)), real: false });
    for (const [t, x] of [[1.2, -18], [2.6, -44], [3.9, 4]] as const) this.blasts.push({ t, p: new THREE.Vector3(x, 5, -40), real: false });
  }

  /** Explosions of the story: seen, heard and felt, but they never hurt anyone. */
  private stage(dt: number) {
    const g = this.g, p = g.player;
    if (this.rumble > 0 && p.alive && this.pause <= 0) {
      this.rumble -= dt;
      if (this.rumble <= 0) {
        this.rumble = rand(1.6, 3);
        const back = p.forward(new THREE.Vector3()).setY(0).normalize().multiplyScalar(-rand(10, 18));
        this.blasts.push({ t: 0, p: p.position.clone().add(back).add(new THREE.Vector3(rand(-3, 3), 2.5, rand(-3, 3))), real: false });
        p.addShake(0.7);
      }
    }
    for (const b of this.blasts) {
      b.t -= dt;
      if (b.t > 0) continue;
      g.fx.explosion(b.p);
      audio.explosion(b.p);
      p.addShake(Math.max(0.15, 0.9 - b.p.distanceTo(p.position) / 80));
    }
    this.blasts = this.blasts.filter((b) => b.t > 0);
  }

  private reviveAllies() {
    const p = this.g.player;
    for (const b of this.allies) {
      if (b.alive || b.respawnTimer > 0 || !p.alive) continue;
      // back on his feet somewhere behind the player
      const back = p.forward(new THREE.Vector3()).setY(0).normalize().multiplyScalar(-9).add(p.position);
      const n = this.g.nav.nearest(back, 7);
      if (n && Math.abs(n.y - p.position.y) < 2) this.enlist(b, new THREE.Vector3(n.x, n.y, n.z));
    }
  }

  protected assignObjective(b: Bot) {
    if (b.escort) {
      b.objective = this.g.player.position.clone();
      b.objectiveRadius = 4;
    } else if (!this.squad.has(b) || this.cur.kind !== 'defend') b.objective = null;
  }

  canRespawn(c: Combatant) {
    return c.isPlayer;
  }
  respawnDelay(c: Combatant) {
    return c.isPlayer ? 3 : this.allies.includes(c as Bot) ? 14 : 1.5;
  }
  respawnText() {
    return `LAST CHECKPOINT IN ${Math.max(0, Math.ceil(this.g.respawnIn))}`;
  }

  onKill(_a: Combatant | null, victim: Combatant, _i: DamageInfo) {
    if (victim.team === 'red') this.score.blue++;
    else if (victim.isPlayer) this.score.red++;
  }

  // ------------------------------------------------------------------ places to use
  private usable() {
    const s = this.cur, p = this.g.player.position;
    if (s.kind !== 'use' || this.pause > 0 || this.finishIn >= 0) return -1;
    return s.at!.findIndex((a, i) => !this.used[i] && Math.hypot(a[0] - p.x, a[2] - p.z) < (s.near ?? 2.2) && Math.abs(a[1] - p.y) < 1.8);
  }

  localPrompt(held: boolean, dt: number) {
    const s = this.cur, i = this.g.player.alive ? this.usable() : -1;
    if (i < 0) {
      this.prompt = null;
      this.holdProgress = -1;
      this.holdT = 0;
      return;
    }
    this.prompt = '[F] ' + s.label;
    this.holdT = held ? this.holdT + dt : Math.max(0, this.holdT - dt * 2);
    this.holdProgress = this.holdT > 0 ? this.holdT / s.hold! : -1;
    if (this.holdT < s.hold!) return;
    this.holdT = 0;
    this.used[i] = true;
    audio.mechanical('equip');
    const left = this.used.filter((u) => !u).length;
    if (left) this.g.message(`${left} LEFT`, s.title, 'objective');
  }

  markers(): ObjectiveMarker[] {
    if (this.pause > 0 || this.finishIn >= 0) return [];
    const s = this.cur, out: ObjectiveMarker[] = [];
    if (s.kind === 'clear') {
      // the last ones are easier to find
      const left = [...this.squad].filter((b) => b.alive);
      const boss = left.find((b) => this.names.has(b));
      if (boss) out.push({ label: '✖', pos: boss.position, team: 'red', progress: boss.health / 420, alert: false });
      else for (const b of left.slice(0, 3)) out.push({ label: '✖', pos: b.position, team: 'red', progress: -1, alert: false });
      return out;
    }
    const me = this.g.player.position;
    (s.at ?? []).forEach((a, i) => {
      if (this.used[i]) return;
      // no sign to follow while standing on the spot to be held
      if (s.kind === 'defend' && Math.hypot(a[0] - me.x, a[2] - me.z) < 8) return;
      const label = s.kind === 'defend' ? '⛨' : s.at!.length > 1 ? String(i + 1) : '◆';
      out.push({ label, pos: v3(a), team: 'blue', progress: s.kind === 'use' && this.holdT > 0 && this.usable() === i ? this.holdT / s.hold! : -1, alert: !!s.seconds && s.kind === 'go' });
    });
    return out;
  }

  topBar(): TopBar {
    const n = this.mission.steps.length, s = this.cur, limit = s.seconds, foes = this.g.bots.filter((b) => b.team === 'red' && b.alive).length;
    const left = limit ? Math.max(0, limit - this.clock) : 0;
    return { leftLabel: 'STEP', rightLabel: 'HOSTILES', left: `${Math.min(n, this.step + 1)}/${n}`, right: foes, leftFill: this.step / n, rightFill: foes / MAX_ENEMIES, center: limit ? fmtClock(left) : this.mission.name, sub: s.title, warn: !!limit && s.kind !== 'defend' && left < 25 };
  }

  dispose() {
    for (const [b, name] of this.names) b.name = name;
    for (const b of this.g.bots) {
      b.post = null;
      b.escort = b.steady = false;
      b.blade = 1;
      b.setCaptive(false);
    }
  }
}

export const createCampaign = (g: Game) => new Campaign(g, MISSIONS.find((m) => m.id === g.missionId) ?? MISSIONS[0]);
