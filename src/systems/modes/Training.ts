import * as THREE from 'three';
import { audio } from '../../audio/AudioEngine';
import { IS_TOUCH } from '../../core/Device';
import { settings } from '../../core/Settings';
import type { Combatant, DamageInfo } from '../../core/types';
import type { Game } from '../../core/Game';
import { Rng } from '../../core/math';
import { RANGE } from '../../world/RangeMap';
import { WEAPONS } from '../../weapons/WeaponData';
import { buildWeapon } from '../../weapons/WeaponModels';
import { Target } from '../training/Target';
import { GameMode, type ModeId, type ObjectiveMarker, type TopBar } from './GameMode';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FACING = -Math.PI / 2; // towards the targets (+X)
const RACK = ['ak', 'smg', 'sniper', 'dmr', 'shotgun', 'lmg', 'pistol', 'launcher'];
const LETHALS = [['frag', 'FRAG GRENADES'], ['c4', 'C4'], ['claymore', 'CLAYMORES']] as const;

interface Station {
  pos: THREE.Vector3;
  label: () => string;
  use: () => void;
}

const DRILL = { targets: 20, up: 2.2, gap: 0.35 };

/** Free shooting range: every weapon on the rack, endless ammunition, targets from 10 to 150 m and a timed drill. */
export class ShootingRange extends GameMode {
  readonly id: ModeId = 'range';
  readonly training = true;
  allowStreaks = false;
  protected readonly group = new THREE.Group();
  protected targets: Target[] = [];
  private fixed: Target[] = [];
  private popups: Target[] = [];
  private stations: Station[] = [];
  private near: Station | null = null;
  private wasHeld = false;
  private resupply = 0;
  protected shotsAt = 0;
  protected hits = 0;
  private last = '';
  private drill: { n: number; hits: number; score: number; react: number; t: number; cur: Target | null; order: Target[]; wait: number } | null = null;

  constructor(g: Game) {
    super(g);
    g.scene.add(this.group);
  }

  protected add(name: string, pos: THREE.Vector3, up = true) {
    const t = new Target(name, pos, up);
    this.group.add(t.root);
    this.targets.push(t);
    this.g.extras = this.targets;
    this.g.refreshCombatants();
    return t;
  }

  reset() {
    super.reset();
    this.group.clear();
    this.targets = [];
    this.fixed = [];
    this.popups = [];
    this.stations = [];
    this.drill = null;
    this.hits = this.shotsAt = 0;
    this.last = '';
    this.spawnPos = V(-75, 0.12, 0);
    this.buildRange();
  }

  protected buildRange() {
    const L = RANGE.line;
    const row = (d: number, zs: number[]) => zs.forEach((z) => this.fixed.push(this.add(`${d} M`, V(L + d, 0, z))));
    row(10, [-6, -2, 2, 6]);
    row(25, [-9, -3, 3, 9]);
    row(50, [-11, 0, 11]);
    row(75, [-7, 7]);
    row(100, [-10, 0, 10]);
    row(150, [-5, 5]);
    for (const [d, z, span, speed] of [[37, 0, 20, 2.6], [62, 0, 24, 4]] as const) {
      const t = this.add(`${d} M MOVING`, V(L + d, 0, z));
      t.slide = { span, speed, z0: z };
      this.fixed.push(t);
    }
    for (const [d, z] of [[8, -4], [8, 4], [14, 0], [14, 8], [20, -7], [20, 5], [30, 0], [30, -8], [30, 8], [42, -5], [42, 5]]) {
      const t = this.add(`${d} M`, V(L + d, 0, z), false);
      t.rise = 0;
      this.popups.push(t);
    }
    RACK.forEach((id, i) => {
      const def = WEAPONS[id], z = RANGE.rack.z0 + i * RANGE.rack.step;
      const model = buildWeapon(id, true, false).root;
      // on pegs, side on to the shooter
      model.scale.setScalar(1.35);
      model.position.set(RANGE.rack.x - 0.5, 1.72, z + 0.1);
      this.group.add(model);
      this.stations.push({
        pos: V(RANGE.rack.x + 0.8, 0.1, z),
        label: () => (this.g.weapons.slots.some((s) => s.def.id === id) ? `${def.name} IN HAND` : `[F] TAKE ${def.name}`),
        use: () => {
          this.g.weapons.give(id);
          audio.mechanical('magIn', null);
        },
      });
    });
    this.stations.push({
      pos: RANGE.crate.clone(),
      label: () => `[F] TAKE ${this.nextLethal()[1]}`,
      use: () => {
        this.g.weapons.equip(this.nextLethal()[0], this.g.weapons.tacticalKind);
        audio.mechanical('pin', null);
      },
    });
    this.stations.push({
      pos: RANGE.drill.clone(),
      label: () => (this.drill ? '[F] STOP THE DRILL' : `[F] START THE DRILL · ${DRILL.targets} TARGETS`),
      use: () => (this.drill ? this.endDrill(false) : this.startDrill()),
    });
  }

  private nextLethal() {
    const i = LETHALS.findIndex((l) => l[0] === this.g.weapons.lethalKind);
    return LETHALS[(i + 1) % LETHALS.length];
  }

  begin() {
    this.showHelp();
  }

  protected showHelp() {
    this.card = {
      title: 'SHOOTING RANGE',
      text: IS_TOUCH
        ? 'Weapons are on the wall behind you: walk up and hold USE. The red post in the middle starts the drill. Leave with II.'
        : 'Weapons are on the wall behind you: walk up and press F. The red post in the middle starts the drill. Leave with Esc.',
    };
    this.cardFor = 14;
  }

  /** Seconds the card stays (0 = until replaced). */
  protected cardFor = 0;

  update(dt: number) {
    for (const t of this.targets) t.update(dt);
    if (this.cardFor > 0) {
      this.cardFor -= dt;
      if (this.cardFor <= 0) this.card = null;
    }
    this.supply(dt);
    this.updateDrill(dt);
  }

  /** Reserve ammunition and equipment never run out here. */
  private supply(dt: number) {
    const w = this.g.weapons;
    for (const s of w.slots) s.reserve = Math.max(s.reserve, s.def.reserve);
    const empty = (w.grenades === 0 && !this.g.grenades.hasC4(this.g.player)) || w.smokes === 0;
    this.resupply = empty ? this.resupply + dt : 0;
    if (this.resupply > 1.5) w.equip(w.lethalKind, w.tacticalKind);
  }

  localPrompt(held: boolean) {
    const p = this.g.player.position;
    this.near = null;
    let best = 1.45;
    for (const s of this.stations) {
      const d = Math.hypot(s.pos.x - p.x, s.pos.z - p.z);
      if (d < best) {
        best = d;
        this.near = s;
      }
    }
    this.prompt = this.near && this.g.player.alive ? this.near.label() : null;
    if (held && !this.wasHeld && this.near && this.g.player.alive) this.near.use();
    this.wasHeld = held;
  }

  onTarget(t: Target, info: DamageInfo, down: boolean) {
    this.hits++;
    const d = Math.round(t.position.distanceTo(this.g.player.position));
    this.last = `${d} M · ${info.headshot ? 'HEAD' : info.zone === 'limb' ? 'LEGS' : info.zone === 'stomach' ? 'STOMACH' : 'CHEST'} · ${Math.round(info.amount)}`;
    const r = this.drill;
    if (down && r && r.cur === t) {
      r.hits++;
      r.react += r.t;
      r.score += 100 + Math.round((DRILL.up - r.t) * 50) + (info.headshot ? 50 : 0);
      r.cur = null;
      r.wait = DRILL.gap;
    }
  }

  // ------------------------------------------------------------------ drill
  private startDrill() {
    const r = new Rng(Math.floor(Math.random() * 1e9));
    const order: Target[] = [];
    while (order.length < DRILL.targets) {
      const t = r.pick(this.popups);
      if (t !== order[order.length - 1]) order.push(t);
    }
    for (const t of this.fixed) {
      t.rise = 0;
      t.drop();
    }
    for (const s of this.g.weapons.slots) s.mag = s.def.magSize;
    this.drill = { n: 0, hits: 0, score: 0, react: 0, t: 0, cur: null, order, wait: 3 };
    this.card = null;
    this.g.message('GET READY', 'ONE TARGET AT A TIME · HIT IT BEFORE IT DROPS', 'warning');
  }

  private updateDrill(dt: number) {
    const r = this.drill;
    if (!r) return;
    if (!this.g.player.alive) return this.endDrill(false);
    if (r.cur) {
      r.t += dt;
      if (r.t >= DRILL.up) {
        r.cur.drop();
        r.cur = null;
        r.wait = DRILL.gap;
      }
      return;
    }
    r.wait -= dt;
    if (r.wait > 0) return;
    if (r.n >= DRILL.targets) return this.endDrill(true);
    r.cur = r.order[r.n++];
    r.cur.raise();
    r.t = 0;
    audio.click(null, 900, 0.35);
  }

  private endDrill(done: boolean) {
    const r = this.drill;
    if (!r) return;
    this.drill = null;
    r.cur?.drop();
    for (const t of this.fixed) {
      t.rise = 1.7;
      t.raise();
    }
    if (!done) return this.g.message('DRILL STOPPED');
    const best = settings.get().drillBest, record = r.score > best;
    if (record) settings.set({ drillBest: r.score });
    const avg = r.hits ? (r.react / r.hits).toFixed(2) : '-';
    this.g.message(record ? 'NEW BEST' : 'DRILL COMPLETE', `${r.score} POINTS`, 'streak');
    this.card = { title: `${r.score} POINTS`, text: `${r.hits} of ${DRILL.targets} targets · average ${avg} s per hit · best ${Math.max(best, r.score)}` };
    this.cardFor = 15;
  }

  // ------------------------------------------------------------------ rules of a place without a match
  onKill(_a: Combatant | null, _v: Combatant, _i: DamageInfo) {}
  respawnDelay() {
    return 2;
  }
  loadout() {
    return null;
  }

  topBar(): TopBar {
    const shots = this.g.stats.shots, acc = shots ? Math.round((this.g.stats.hits / shots) * 100) : 0;
    const r = this.drill;
    if (r) return { leftLabel: 'SCORE', rightLabel: 'HITS', left: r.score, right: r.hits, leftFill: r.n / DRILL.targets, rightFill: r.hits / DRILL.targets, center: `${r.n}/${DRILL.targets}`, sub: 'DRILL', warn: false };
    return { leftLabel: 'HITS', rightLabel: 'ACCURACY', left: this.hits, right: acc + '%', leftFill: 0, rightFill: acc / 100, center: 'RANGE', sub: this.last || 'NO TIME LIMIT', warn: false };
  }

  dispose() {
    this.g.scene.remove(this.group);
    this.g.extras = [];
    this.g.refreshCombatants();
  }
}

interface Step {
  title: string;
  /** What to do, for a keyboard and for a phone. */
  keys: string;
  touch: string;
  /** On-screen button to light up. */
  button?: string;
  start?: () => void;
  done: (dt: number) => boolean;
  marker?: () => THREE.Vector3 | null;
}

/** Basic training: one thing at a time, on the obstacle lane, then the range is yours. */
export class Tutorial extends ShootingRange {
  readonly id: ModeId = 'tutorial';
  private steps: Step[] = [];
  private step = 0;
  private pause = 0;
  private over = false;
  private near1!: Target;
  private far1!: Target;
  private knife!: Target;
  private pit: Target[] = [];
  private turned = 0;
  private lastYaw = 0;
  private count = 0;
  private flag = false;

  protected buildRange() {
    super.buildRange();
    const z = RANGE.pit.z;
    this.near1 = this.add('TARGET', V(-29, 0, z - 1), false);
    this.far1 = this.add('FAR TARGET', V(-12, 0, z + 1.5), false);
    this.knife = this.add('DUMMY', V(-36, 0, z), false);
    this.pit = [V(-20.5, 0, z - 1.4), V(-19.6, 0, z), V(-20.5, 0, z + 1.4)].map((p) => this.add('GRENADE TARGET', p, false));
    for (const t of [this.near1, this.far1, this.knife, ...this.pit]) t.rise = 0;
  }

  begin() {
    this.over = false;
    this.step = -1;
    this.spawnPos = V(-81, 0.02, RANGE.pit.z);
    this.g.player.spawn(this.spawnPos.clone(), FACING);
    this.steps = this.plan();
    this.next();
  }

  private plan(): Step[] {
    const g = this.g, p = g.player, z = RANGE.pit.z;
    const reach = (x: number) => () => p.position.x > x;
    const spot = (x: number) => () => V(x, 0, z);
    return [
      {
        title: 'LOOK AROUND', keys: 'Move the mouse to look left and right.', touch: 'Drag on the right half of the screen to look left and right.',
        start: () => ((this.turned = 0), (this.lastYaw = p.yaw)),
        done: () => {
          this.turned += Math.abs(p.yaw - this.lastYaw);
          this.lastYaw = p.yaw;
          return this.turned > 1.6;
        },
      },
      { title: 'MOVE', keys: 'W A S D to walk. Go to the marker.', touch: 'Drag the stick on the left to walk. Go to the marker.', button: 'stick', done: reach(-73.5), marker: spot(-73) },
      {
        title: 'SPRINT', keys: 'Hold SHIFT with W and run to the marker.', touch: 'Push the stick all the way forward and run to the marker.', button: 'stick',
        start: () => (this.flag = false),
        done: () => {
          if (p.sprinting) this.flag = true;
          return this.flag && p.position.x > -61;
        },
        marker: spot(-60),
      },
      { title: 'VAULT', keys: 'Walk up to the low wall and press SPACE. Tables, cars and crates work the same way.', touch: 'Walk up to the low wall and tap JUMP. Tables, cars and crates work the same way.', button: 'jump', done: reach(RANGE.vault + 0.5), marker: spot(RANGE.vault + 1.4) },
      { title: 'CROUCH', keys: 'Hold C or CTRL and go under the beam. Crouched you are quiet and steady.', touch: 'Tap CROUCH and go under the beam. Tap it again to stand up.', button: 'crouch', done: reach(RANGE.crawl + 0.7), marker: spot(RANGE.crawl + 1.6) },
      { title: 'FIRE', keys: 'Stand up and hit the target with the LEFT mouse button.', touch: 'Stand up and hit the target with FIRE. Slide the finger to aim while you shoot.', button: 'fire', start: () => this.near1.raise(), done: () => !this.near1.alive, marker: () => this.near1.position },
      {
        title: 'AIM DOWN SIGHTS', keys: 'Hold the RIGHT mouse button, put the dot on the far target and fire. The head does the most damage.', touch: 'Tap AIM, put the dot on the far target and fire. The head does the most damage.', button: 'ads',
        start: () => (this.far1.raise(), (this.flag = false)),
        done: () => !this.far1.alive, marker: () => this.far1.position,
      },
      {
        title: 'RELOAD', keys: 'Press R. Do it behind cover, never in the open.', touch: 'Tap RELOAD. Do it behind cover, never in the open.', button: 'reload',
        start: () => {
          const s = g.weapons.current;
          s.mag = Math.min(s.mag, Math.ceil(s.def.magSize / 3));
          this.flag = false;
        },
        done: () => {
          if (g.weapons.reloading) this.flag = true;
          return this.flag && !g.weapons.reloading && g.weapons.current.mag === g.weapons.current.def.magSize;
        },
      },
      {
        title: 'SWITCH WEAPON', keys: 'Press 2 for the second weapon and hit the target. Faster than a reload.', touch: 'Tap SWAP for the second weapon and hit the target. Faster than a reload.', button: 'b-swap',
        start: () => ((this.count = g.weapons.active), this.near1.raise()),
        done: () => {
          if (!this.near1.alive && g.weapons.active === this.count) this.near1.raise();
          return !this.near1.alive;
        },
        marker: () => this.near1.position,
      },
      { title: 'KNIFE', keys: 'Walk around the counter, right up to the dummy, and press V.', touch: 'Walk around the counter, right up to the dummy, and tap KNIFE.', button: 'b-knife', start: () => this.knife.raise(), done: () => this.stand(this.knife, 'melee'), marker: () => this.knife.position },
      {
        title: 'GRENADE', keys: 'Look a little above the sandbags and press G. Then stay back.', touch: 'Look a little above the sandbags and tap the grenade button. Then stay back.', button: 'b-lethal',
        start: () => {
          g.weapons.equip('frag', g.weapons.tacticalKind);
          this.pit.forEach((t) => t.raise());
        },
        done: () => {
          for (const t of this.pit) if (!t.alive && this.how.get(t) !== 'explosive') t.raise();
          return this.pit.some((t) => !t.alive);
        },
        marker: () => RANGE.pit,
      },
    ];
  }

  private readonly how = new Map<Target, 'melee' | 'explosive' | 'shot'>();
  /** The target only counts when it went down the right way; otherwise it gets up again. */
  private stand(t: Target, by: 'melee' | 'explosive') {
    if (t.alive) return false;
    if (this.how.get(t) === by) return true;
    t.raise();
    return false;
  }

  onTarget(t: Target, info: DamageInfo, down: boolean) {
    super.onTarget(t, info, down);
    if (down) this.how.set(t, info.melee ? 'melee' : info.explosive ? 'explosive' : 'shot');
    // a grenade that lands close is good enough here
    else if (info.explosive && info.amount > 5 && this.pit.includes(t)) {
      this.how.set(t, 'explosive');
      t.drop();
    }
  }

  private next() {
    this.step++;
    if (this.step >= this.steps.length) return this.finishTraining();
    const s = this.steps[this.step];
    s.start?.();
    this.card = { title: s.title, text: IS_TOUCH ? s.touch : s.keys, step: this.step + 1, total: this.steps.length };
    this.hint = s.button ?? null;
    // a death starts again from here, not from the beginning of the lane
    this.spawnPos = V(Math.max(-81, this.g.player.position.x), 0.02, RANGE.pit.z);
  }

  private finishTraining() {
    this.over = true;
    this.hint = null;
    settings.set({ trained: true });
    this.g.message('TRAINING COMPLETE', 'WELL DONE', 'streak');
    this.card = { title: 'TRAINING COMPLETE', text: 'Next stop: the shooting range.' };
    this.cardFor = 0;
    this.pause = 3.2;
  }

  update(dt: number) {
    super.update(dt);
    if (this.over) {
      if (this.pause > 0) {
        this.pause -= dt;
        if (this.pause <= 0) {
          this.spawnPos = V(-75, 0.12, 0);
          this.g.player.spawn(this.spawnPos.clone(), FACING);
          this.showHelp();
        }
      }
      return;
    }
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.next();
      return;
    }
    if (!this.g.player.alive) return;
    if (this.steps[this.step].done(dt)) {
      audio.sting('objective');
      this.card = { ...this.card!, done: true };
      this.hint = null;
      this.pause = 0.9;
    }
  }

  markers(): ObjectiveMarker[] {
    const at = this.over || this.pause > 0 ? null : this.steps[this.step]?.marker?.();
    // well above a target, so it never hides what has to be hit
    const lift = this.targets.some((t) => t.position === at) ? 1.1 : 0;
    return at ? [{ label: '◆', pos: V(at.x, at.y + lift, at.z), team: 'blue', progress: -1, alert: false }] : [];
  }

  topBar(): TopBar {
    if (this.over && this.pause <= 0) return super.topBar();
    const n = this.steps.length, k = Math.min(n, this.step + 1);
    return { leftLabel: 'STEP', rightLabel: 'OF', left: k, right: n, leftFill: k / n, rightFill: 0, center: 'BASIC', sub: 'TRAINING', warn: false };
  }
}
