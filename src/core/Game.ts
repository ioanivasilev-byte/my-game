import * as THREE from 'three';
import type { Engine } from './Engine';
import type { Input } from './Input';
import { settings, QUALITY } from './Settings';
import type { Combatant, DamageInfo, Team } from './types';
import { Rng, clamp, damp, pick, rand } from './math';
import { assets } from '../assets/AssetManager';
import { initMaterials } from '../world/Materials';
import { CollisionWorld } from '../world/CollisionWorld';
import { MeshBuilder, WorldBuilder } from '../world/MeshBuilder';
import { Instancer } from '../world/Instancer';
import { Breakables } from '../world/Breakables';
import { buildCity, type CityInfo } from '../world/CityMap';
import { NavGraph } from '../world/NavGraph';
import { Atmosphere } from '../world/Atmosphere';
import { Effects } from '../combat/Effects';
import { Ballistics, type CombatHooks } from '../combat/Ballistics';
import { Grenades } from '../combat/Grenades';
import { Player } from '../player/Player';
import { ViewModel } from '../weapons/ViewModel';
import { WeaponSystem } from '../weapons/WeaponSystem';
import { WEAPONS } from '../weapons/WeaponData';
import { Bot, TeamBrain, type BotWorld } from '../enemies/Bot';
import { TeamDeathmatch, type MatchResult } from '../systems/TeamDeathmatch';
import { operatorById } from '../systems/Operators';
import { audio } from '../audio/AudioEngine';

export interface KillFeedEntry {
  id: number;
  killer: string;
  killerTeam: Team | null;
  killerIsPlayer: boolean;
  victim: string;
  victimTeam: Team;
  victimIsPlayer: boolean;
  weapon: string;
  headshot: boolean;
  explosive: boolean;
  time: number;
}

export interface DamageIndicator {
  id: number;
  /** World-space direction the damage came FROM (XZ angle, radians, atan2(x, z)). */
  angle: number;
  time: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  team: Team;
  yaw: number;
  firing: boolean;
}

export interface EndStats {
  result: MatchResult;
  playerWon: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  accuracy: number;
  damage: number;
  mvp: string;
}

const BLUE_NAMES = ['HAWK', 'ORION', 'DRAKE', 'MAVERICK'];
const RED_NAMES = ['VOLK', 'KRAIT', 'BORZ', 'SKAT', 'GROM'];
const BOT_WEAPONS = ['ak', 'ak', 'smg', 'smg', 'shotgun', 'sniper', 'ak'];

/**
 * The gameplay session: owns the 3D world, combatants and game rules.
 * Built once at load time; `startMatch()` resets everything for a new round.
 */
export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
  readonly world = new CollisionWorld();
  readonly brk: Breakables;
  readonly nav: NavGraph;
  readonly fx = new Effects();
  readonly ballistics: Ballistics;
  readonly grenades: Grenades;
  readonly player: Player;
  readonly vm: ViewModel;
  readonly weapons: WeaponSystem;
  readonly bots: Bot[] = [];
  readonly tdm = new TeamDeathmatch();
  readonly brains: Record<Team, TeamBrain> = { blue: new TeamBrain(), red: new TeamBrain() };
  atmosphere!: Atmosphere;
  info!: CityInfo;
  minimap: HTMLCanvasElement | null = null;
  readonly minimapScale = 3; // pixels per metre
  readonly mapBounds = { minX: -95, maxX: 95, minZ: -82, maxZ: 76 };

  // --------------------------------------------------------------- HUD-facing state
  time = 0;
  killFeed: KillFeedEntry[] = [];
  damageIndicators: DamageIndicator[] = [];
  hitmarker = { time: -10, kill: false, headshot: false };
  deathInfo: { killer: string; weapon: string; headshot: boolean; time: number } | null = null;
  respawnIn = 0;
  centerMessage: { text: string; sub: string; time: number } | null = null;
  ended = false;
  endStats: EndStats | null = null;
  onMatchEnd: ((s: EndStats) => void) | null = null;
  readonly firingUntil = new Map<Combatant, number>();
  stats = { shots: 0, hits: 0, headshots: 0, damage: 0 };
  fps = 60;

  private feedId = 0;
  private dmgId = 0;
  private deathCamFrom = new THREE.Vector3();
  private killerRef: Combatant | null = null;
  private lastPlayerNoise = -100;
  private muffleTimer = 0;
  private flash = 0;
  private damagePulse = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private smokeTimer = 0;
  private rng = new Rng(1337);

  constructor(private readonly engine: Engine, private readonly input: Input) {
    this.brk = new Breakables(this.world);
    this.nav = new NavGraph(this.world);
    const hooks: CombatHooks = {
      onDamage: (v, info, killed) => this.onDamage(v, info, killed),
      onNoise: (pos, radius, source) => this.noise(pos, radius, source),
      onExplosion: (pos) => this.onExplosion(pos),
    };
    this.ballistics = new Ballistics(this.world, this.brk, this.fx, () => this.combatants, hooks);
    this.ballistics.listenerHead = () => (this.player.alive ? this.player.eyePosition(new THREE.Vector3()) : null);
    this.grenades = new Grenades(this.world, this.ballistics);
    this.player = new Player(this.world, this.camera);
    this.player.onDamage = (info) => this.onPlayerDamaged(info);
    const op = operatorById(settings.get().operator);
    this.vm = new ViewModel(op.look.camo);
    this.weapons = new WeaponSystem(this.player, this.vm, this.ballistics, this.grenades, this.fx);
    this.weapons.onShot = (results) => {
      this.stats.shots++;
      if (results.some((r) => r.hit)) this.stats.hits++;
      this.firingUntil.set(this.player, this.time + 0.6);
      this.noise(this.player.position, this.weapons.weapon.category === 'SNIPER' ? 120 : 85, this.player);
    };
    this.scene.add(this.fx.group, this.grenades.group, this.brk.group);
  }

  private _combatants: Combatant[] = [];
  get combatants(): Combatant[] {
    return this._combatants;
  }

  // ------------------------------------------------------------------ build
  /** Build the city, navigation and combatants. Yields between steps so the loading screen can update. */
  async build(progress: (p: number, label: string) => void) {
    const tick = () => new Promise<void>((r) => setTimeout(r, 0));
    initMaterials();
    progress(0.05, 'Constructing Abandoned City');
    await tick();
    const mb = new MeshBuilder();
    const wb = new WorldBuilder(mb, this.world);
    const inst = new Instancer();
    const decor = new THREE.Group();
    const ctx = { wb, inst, brk: this.brk, rng: new Rng(20251) };
    this.info = buildCity(ctx, decor);
    progress(0.35, 'Merging geometry');
    await tick();
    const statics = new THREE.Group();
    statics.name = 'city';
    mb.build(statics);
    inst.build(statics);
    statics.add(decor);
    this.scene.add(statics);
    // static geometry never moves: freeze matrices
    statics.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    statics.updateMatrixWorld(true);
    progress(0.55, 'Generating navigation mesh');
    await tick();
    this.nav.build(this.info.bounds);
    progress(0.8, 'Lighting & atmosphere');
    await tick();
    this.atmosphere = new Atmosphere(this.scene, this.info);
    this.vm.setEnvironment(assets.envMap);
    this.fx.createLights(4);
    this.buildMinimap();
    progress(0.9, 'Deploying operators');
    await tick();
    this.createBots();
    this._combatants = [this.player, ...this.bots];
    this.applyQuality();
    this.engine.onResize.push((w, h) => this.onResize(w, h));
    this.onResize(this.engine.width, this.engine.height);
    progress(0.95, 'Compiling shaders');
    await tick();
    // warm up shader compilation so the first frame of a match does not hitch
    this.camera.position.set(0, 2, 0);
    this.engine.renderer.compile(this.scene, this.camera);
    this.engine.renderer.compile(this.vm.scene, this.vm.camera);
    progress(1, 'Ready');
  }

  private createBots() {
    const world: BotWorld = {
      world: this.world,
      nav: this.nav,
      ballistics: this.ballistics,
      grenades: this.grenades,
      fx: this.fx,
      combatants: () => this._combatants,
      brains: this.brains,
      poi: this.info.poi,
      time: () => this.time,
      playerPos: () => this.camera.position,
      noise: (pos, radius, source) => {
        this.firingUntil.set(source, this.time + 0.8);
        this.noise(pos, radius, source);
      },
    };
    const make = (name: string, team: Team, i: number) => {
      const weapon = BOT_WEAPONS[(i * 3 + (team === 'red' ? 1 : 0)) % BOT_WEAPONS.length];
      const skill = team === 'red' ? 0.42 + this.rng.range(0, 0.35) : 0.45 + this.rng.range(0, 0.3);
      const b = new Bot(name, team, world, weapon, skill);
      b.onDeath = (bot) => {
        bot.respawnTimer = 4.5;
      };
      this.scene.add(b.model.root);
      this.bots.push(b);
      return b;
    };
    const blue = BLUE_NAMES.map((n, i) => make(n, 'blue', i));
    const red = RED_NAMES.map((n, i) => make(n, 'red', i));
    // squads: blue bots follow one leader, red is split into two fire teams
    blue[2].leader = blue[0];
    blue[3].leader = blue[1];
    red[1].leader = red[0];
    red[2].leader = red[0];
    red[4].leader = red[3];
  }

  // ------------------------------------------------------------------ minimap
  private buildMinimap() {
    const s = this.minimapScale;
    const b = this.mapBounds;
    const W = Math.round((b.maxX - b.minX) * s), H = Math.round((b.maxZ - b.minZ) * s);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    g.fillStyle = '#1b1f23';
    g.fillRect(0, 0, W, H);
    // roads
    g.fillStyle = '#262b30';
    g.fillRect((b.minX + 0 - b.minX) * s, (-8 - b.minZ) * s, (b.maxX - b.minX) * s, 16 * s);
    const sorted = [...this.world.boxes].filter((bx) => bx.surface !== 'glass' && bx.maxX - bx.minX < 120 && bx.maxZ - bx.minZ < 120).sort((a, c2) => a.maxY - c2.maxY);
    for (const bx of sorted) {
      const h = bx.maxY - bx.minY;
      if (bx.maxY < 0.4 && h < 0.5) continue;
      if (bx.maxY > 30) continue; // invisible boundary walls
      let col: string;
      if (bx.minY < -1) col = '#2f363c';
      else if (bx.maxY > 6) col = '#4b535b';
      else if (bx.maxY > 2.2) col = '#414950';
      else col = '#363d43';
      g.fillStyle = col;
      g.fillRect((bx.minX - b.minX) * s, (bx.minZ - b.minZ) * s, Math.max(1, (bx.maxX - bx.minX) * s), Math.max(1, (bx.maxZ - bx.minZ) * s));
    }
    // outline building edges
    g.strokeStyle = 'rgba(160,175,190,0.18)';
    g.lineWidth = 1;
    for (const bx of sorted) {
      if (bx.maxY < 6 || bx.maxY > 30) continue;
      g.strokeRect((bx.minX - b.minX) * s + 0.5, (bx.minZ - b.minZ) * s + 0.5, (bx.maxX - bx.minX) * s - 1, (bx.maxZ - bx.minZ) * s - 1);
    }
    this.minimap = c;
  }

  /** Positions to draw on the minimap: allies always, enemies only when firing or spotted. */
  blips(out: MinimapBlip[]) {
    out.length = 0;
    for (const c of this.bots) {
      if (!c.alive) continue;
      const firing = (this.firingUntil.get(c) ?? 0) > this.time;
      if (c.team === 'red') {
        const spotted = this.brains.blue.reports.some((r) => r.target === c && this.time - r.time < 1.5);
        if (!firing && !spotted) continue;
      }
      out.push({ x: c.position.x, z: c.position.z, team: c.team, yaw: c.yaw, firing });
    }
    return out;
  }

  // ------------------------------------------------------------------ match flow
  startMatch() {
    const s = settings.get();
    this.tdm.reset();
    this.ended = false;
    this.endStats = null;
    this.time = 0;
    this.killFeed = [];
    this.damageIndicators = [];
    this.deathInfo = null;
    this.killerRef = null;
    this.stats = { shots: 0, hits: 0, headshots: 0, damage: 0 };
    this.brains.blue.clear();
    this.brains.red.clear();
    this.brk.reset();
    this.fx.clear();
    this.grenades.clear();
    this.firingUntil.clear();
    this.player.kills = this.player.deaths = 0;
    // operator sleeves
    const op = operatorById(s.operator);
    this.vm.setSleeves(op.look.camo);
    this.weapons.loadout(WEAPONS[s.primary] ? s.primary : 'ak', 'pistol');
    const used = new Set<THREE.Vector3>();
    this.spawnPlayer(used);
    for (const b of this.bots) {
      b.kills = b.deaths = 0;
      const p = this.pickSpawn(b.team, used);
      b.spawn(p, b.team === 'blue' ? -Math.PI / 2 : Math.PI / 2);
    }
    this.centerMessage = { text: 'TEAM DEATHMATCH', sub: `FIRST TO ${this.tdm.scoreLimit} ELIMINATIONS`, time: 0 };
    audio.startAmbience();
    audio.setMuffled(false);
    this.engine.grade.uniforms.uDamage.value = 0;
    this.engine.grade.uniforms.uLowHealth.value = 0;
    this.engine.grade.uniforms.uFlash.value = 0;
  }

  private spawnPlayer(used?: Set<THREE.Vector3>) {
    const p = this.pickSpawn('blue', used ?? new Set());
    this.player.spawn(p, -Math.PI / 2);
    this.player.kills = this.player.kills;
    this.weapons.refillAmmo();
    for (const sl of this.weapons.slots) sl.mag = sl.def.magSize;
    this.weapons.grenades = 2;
    this.deathInfo = null;
    this.killerRef = null;
  }

  /** Choose the spawn point that is furthest from (and hidden from) living enemies. */
  private pickSpawn(team: Team, used: Set<THREE.Vector3>) {
    const list = this.info.spawns[team];
    let best = list[0];
    let bestScore = -Infinity;
    const eye = new THREE.Vector3();
    for (const sp of list) {
      if (used.has(sp)) continue;
      let minD = 200;
      let seen = false;
      for (const c of this._combatants) {
        if (!c.alive || c.team === team) continue;
        const d = c.position.distanceTo(sp);
        minD = Math.min(minD, d);
        if (d < 60 && !seen) {
          c.eyePosition(eye);
          if (this.world.lineOfSight(eye, new THREE.Vector3(sp.x, sp.y + 1.5, sp.z))) seen = true;
        }
      }
      // allies nearby are good, crowding the exact spot is not
      let crowd = 0;
      for (const c of this._combatants) if (c.alive && c.team === team && c.position.distanceTo(sp) < 2) crowd++;
      const score = Math.min(minD, 70) - (seen ? 60 : 0) - crowd * 30 + rand(0, 10);
      if (score > bestScore) {
        bestScore = score;
        best = sp;
      }
    }
    used.add(best);
    return best.clone();
  }

  // ------------------------------------------------------------------ combat hooks
  private onDamage(victim: Combatant, info: DamageInfo, killed: boolean) {
    const attacker = info.attacker;
    if (attacker && attacker.isPlayer && victim !== attacker) {
      this.stats.damage += info.amount;
      this.hitmarker = { time: this.time, kill: killed, headshot: info.headshot };
      audio.hitmarker(killed, info.headshot);
      if (killed && info.headshot) this.stats.headshots++;
    }
    if (!killed) return;
    if (victim.isPlayer) this.player.deaths++;
    let scored = false;
    if (attacker && attacker !== victim && attacker.team !== victim.team) {
      attacker.kills++;
      scored = true;
    }
    this.killFeed.push({
      id: this.feedId++,
      killer: attacker ? attacker.name : '',
      killerTeam: attacker ? attacker.team : null,
      killerIsPlayer: !!attacker?.isPlayer,
      victim: victim.name,
      victimTeam: victim.team,
      victimIsPlayer: victim.isPlayer,
      weapon: info.weaponName,
      headshot: info.headshot,
      explosive: !!info.explosive,
      time: this.time,
    });
    if (this.killFeed.length > 6) this.killFeed.shift();
    if (attacker?.isPlayer && victim !== attacker) {
      this.centerMessage = { text: info.headshot ? 'HEADSHOT' : 'ELIMINATED', sub: victim.name, time: this.time };
    }
    if (victim.isPlayer) this.onPlayerDeath(info);
    if (scored && attacker && this.tdm.addKill(attacker.team)) this.finishMatch();
  }

  private onPlayerDamaged(info: DamageInfo) {
    this.damagePulse = Math.min(1, this.damagePulse + 0.35 + info.amount / 120);
    audio.hurt();
    if (info.attacker && info.attacker !== this.player) {
      this.damageIndicators.push({ id: this.dmgId++, angle: Math.atan2(info.attacker.position.x - this.player.position.x, info.attacker.position.z - this.player.position.z), time: this.time });
    } else if (info.explosive) {
      this.damageIndicators.push({ id: this.dmgId++, angle: Math.atan2(-info.direction.x, -info.direction.z), time: this.time });
    }
    if (this.damageIndicators.length > 6) this.damageIndicators.shift();
  }

  private onPlayerDeath(info: DamageInfo) {
    const k = info.attacker && info.attacker !== this.player ? info.attacker : null;
    this.deathInfo = { killer: k ? k.name : info.weaponName === 'FALL' ? 'GRAVITY' : 'YOURSELF', weapon: info.weaponName, headshot: info.headshot, time: this.time };
    this.killerRef = k;
    this.respawnIn = 5;
    this.deathCamFrom.copy(this.camera.position);
    this.weapons.ads = 0;
  }

  private noise(pos: THREE.Vector3, radius: number, source: Combatant | null) {
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (b.position.distanceToSquared(pos) < radius * radius) b.hear(pos, source);
    }
  }

  private onExplosion(pos: THREE.Vector3) {
    const d = pos.distanceTo(this.camera.position);
    if (d < 30) this.player.addShake(clamp(1.4 - d / 22, 0.1, 1.4));
    if (d < 9 && this.player.alive) {
      this.muffleTimer = 2.5 - d * 0.15;
      audio.setMuffled(true);
      this.flash = Math.max(this.flash, 0.6 - d * 0.05);
    }
  }

  private finishMatch() {
    if (this.ended) return;
    const r = this.tdm.result!;
    this.ended = true;
    const all = this._combatants.filter((c) => c.team === r.winner || r.winner === 'draw');
    const mvp = [...(all.length ? all : this._combatants)].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0];
    this.endStats = {
      result: r,
      playerWon: r.winner === 'blue',
      kills: this.player.kills,
      deaths: this.player.deaths,
      headshots: this.stats.headshots,
      accuracy: this.stats.shots ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0,
      damage: Math.round(this.stats.damage),
      mvp: mvp ? mvp.name : '-',
    };
    audio.stopAmbience();
    audio.setMuffled(false);
    this.onMatchEnd?.(this.endStats);
  }

  // ------------------------------------------------------------------ quality / resize
  applyQuality() {
    const q = QUALITY[settings.get().quality];
    this.atmosphere?.applyQuality(q, this.engine.renderer);
    this.fx.particleScale = q.particlesScale;
    this.camera.far = q.drawDistance;
    this.camera.updateProjectionMatrix();
    assets.setAnisotropy(q.anisotropy);
  }

  private onResize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vm.setAspect(w / h);
    this.fx.setViewportHeight(h * this.engine.renderer.getPixelRatio());
  }

  // ------------------------------------------------------------------ frame
  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.05);
    this.fpsAcc += dtRaw;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
    this.time += dt;
    const s = settings.get();
    const input = this.input;
    const active = !this.ended;

    // --- match clock
    if (active && this.tdm.update(dt)) this.finishMatch();

    // --- player
    const p = this.player;
    if (p.alive && active) {
      const zoomNow = this.zoom();
      const adsSens = this.weapons.ads > 0.5 ? s.adsSensitivity / Math.pow(zoomNow, 0.6) : 1;
      p.look(input.mouseDX, input.mouseDY, s.sensitivity * adsSens, s.invertY);
    }
    const move = p.update(dt, p.alive && active ? input : null);
    this.weapons.update(dt, p.alive && active ? input : null, move);
    if (p.lastNoiseTime !== this.lastPlayerNoise) {
      this.lastPlayerNoise = p.lastNoiseTime;
      this.noise(p.position, p.noiseLevel * 24, p);
    }

    if (p.alive) {
      p.applyCamera(s.fov, this.zoom());
    } else {
      this.deathCamera(dt);
      this.respawnIn -= dt;
      if (this.respawnIn <= 0 && active) {
        this.spawnPlayer();
        this.weapons.loadout(WEAPONS[s.primary] ? s.primary : 'ak', 'pistol');
      }
    }
    this.camera.updateMatrixWorld();

    // --- bots
    for (const b of this.bots) {
      b.update(dt);
      if (!b.alive && b.respawnTimer <= 0 && active) {
        const sp = this.pickSpawn(b.team, new Set());
        // rotate weapons a little on respawn so the battlefield stays varied
        const w = Math.random() < 0.3 ? pick(BOT_WEAPONS) : undefined;
        b.spawn(sp, b.team === 'blue' ? -Math.PI / 2 : Math.PI / 2, w);
      }
    }

    // --- world systems
    this.ballistics.updateBarrels(dt);
    this.grenades.update(dt);
    this.atmosphere.update(dt, this.time, this.camera.position, this.fx);
    this.smokeTimer -= dt;
    for (const sp of this.info.smoke) if (sp.distanceToSquared(this.camera.position) < 150 * 150) this.fx.smokeColumn(sp, dt);
    this.fx.update(dt);
    audio.updateListener(this.camera);
    audio.updateAmbience(dt);

    // --- post-processing feedback
    const g = this.engine.grade.uniforms;
    this.damagePulse = Math.max(0, this.damagePulse - dt * 1.6);
    g.uDamage.value = this.damagePulse;
    g.uLowHealth.value = p.alive ? clamp((40 - p.health) / 40, 0, 1) : 0;
    this.flash = Math.max(0, this.flash - dt * 0.5);
    g.uFlash.value = this.flash;
    g.uSaturation.value = p.alive ? 1 : damp(g.uSaturation.value as number, 0.35, 2, dt);
    if (this.muffleTimer > 0) {
      this.muffleTimer -= dt;
      if (this.muffleTimer <= 0) audio.setMuffled(false);
    }
    // stale HUD items
    while (this.damageIndicators.length && this.time - this.damageIndicators[0].time > 2.2) this.damageIndicators.shift();
    while (this.killFeed.length && this.time - this.killFeed[0].time > 7) this.killFeed.shift();
  }

  /** Current camera zoom factor (ADS / scope). */
  zoom() {
    const w = this.weapons.weapon;
    const a = this.weapons.ads;
    if (w.scope) return this.weapons.scoped ? w.adsZoom : 1 + (1.3 - 1) * a;
    return 1 + (w.adsZoom - 1) * a;
  }

  private deathCamera(dt: number) {
    // third-person death cam: rise above the body and look at the killer
    const t = this.time - (this.deathInfo?.time ?? this.time);
    const k = clamp(t / 1.2, 0, 1);
    const ease = k * k * (3 - 2 * k);
    const base = this.player.position;
    const target = this.killerRef && this.killerRef.alive ? this.killerRef.position.clone().setY(this.killerRef.position.y + 1.2) : base.clone();
    const away = this.deathCamFrom.clone().sub(target).setY(0);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    away.normalize().multiplyScalar(2.5);
    const desired = base.clone().add(away).setY(base.y + 2.6);
    // keep the camera out of walls
    const dir = desired.clone().sub(this.deathCamFrom);
    const len = dir.length();
    if (len > 0.01) {
      dir.divideScalar(len);
      const hit = this.world.raycast(this.deathCamFrom, dir, len);
      if (hit) desired.copy(this.deathCamFrom).addScaledVector(dir, Math.max(0, hit.dist - 0.3));
    }
    this.camera.position.lerpVectors(this.deathCamFrom, desired, ease);
    const m = new THREE.Matrix4().lookAt(this.camera.position, target, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    this.camera.quaternion.slerp(q, 1 - Math.exp(-4 * dt));
    void base;
  }

  render() {
    this.engine.renderGame(this.time);
  }

  /** Team scoreboard rows. */
  scoreboard() {
    const rows = this._combatants.map((c) => ({ name: c.name, team: c.team, kills: c.kills, deaths: c.deaths, alive: c.alive, isPlayer: c.isPlayer }));
    rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    return rows;
  }
}
