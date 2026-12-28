import { finishStairs } from '../world/Stairs';
import { treeAssets } from '../world/Trees';
import { Wildlife } from '../systems/Wildlife';
import { placeLamps } from '../world/Lamps';
import { buzz } from './Haptics';
import { TouchAim } from '../player/TouchAim';
import { gyro } from '../player/Gyro';
import * as THREE from 'three';
import type { Engine } from './Engine';
import type { Input } from './Input';
import { MIN_DYN_SCALE, settings, qualityFor, DIFFICULTY } from './Settings';
import type { Combatant, DamageInfo, Team } from './types';
import { Rng, clamp, damp, pick, rand, smoothstep } from './math';
import { assets } from '../assets/AssetManager';
import { initMaterials, initTheme } from '../world/Materials';
import { CollisionWorld } from '../world/CollisionWorld';
import { Damage, resetSurfaces } from '../world/Damage';
import { Collapsibles, placeCoverWalls } from '../world/Collapse';
import { Sparks } from '../world/Sparks';
import { MeshBuilder, WorldBuilder } from '../world/MeshBuilder';
import { mergeStatic } from '../world/MergeStatic';
import { placedCars } from '../world/Vehicles';
import { adoptVehicles } from '../world/VehicleKit';
import { Rockets } from '../combat/Rockets';
import { Drone } from '../combat/Drone';
import { Instancer, lodReady, type InstanceLod } from '../world/Instancer';
import { IS_TOUCH } from './Device';
import { Breakables } from '../world/Breakables';
import type { CityInfo } from '../world/CityMap';
import { NavGraph } from '../world/NavGraph';
import { Atmosphere } from '../world/Atmosphere';
import { HeliCrash } from '../world/HeliCrash';
import { mapInfo, type MapId } from '../world/Maps';
import { matchStarted, matchAbandoned, matchFinished } from '../net/Account';
import { Recorder, ReplayPlayer, type Recordable, type Recording } from '../systems/Replay';
import { customized, recordKill, recordStreak, finishMatch as bankMatch, newUnlockFor, weaponUnlocked, type MatchAward } from '../systems/Progression';
import type { BoardedGap } from '../world/Breakables';
import { Weather, pickWeather, weatherName } from '../world/Weather';
import { Effects } from '../combat/Effects';
import { Ballistics, type CombatHooks } from '../combat/Ballistics';
import { Grenades } from '../combat/Grenades';
import { Player } from '../player/Player';
import { ViewModel } from '../weapons/ViewModel';
import { WeaponSystem } from '../weapons/WeaponSystem';
import { WEAPONS } from '../weapons/WeaponData';
import type { KnifeStyle } from '../weapons/KnifeWork';
import { SoldierModel } from '../enemies/SoldierModel';
import { Bot, TeamBrain, type BotWorld } from '../enemies/Bot';
import { createMode, type GameMode, type MatchResult } from '../systems/modes';
import { TeamDeathmatch } from '../systems/modes/TeamDeathmatch';
import { myLook } from '../systems/Skins';
import { IntroFilm } from '../systems/IntroFilm';
import { audio } from '../audio/AudioEngine';
import { Killstreaks, STREAKS, type StreakId } from '../combat/Killstreaks';
import { missionById } from '../systems/campaign/Missions';
import { MedalTracker } from '../systems/Medals';
import type { CalloutKind } from '../enemies/Bot';
import type { RemotePlayer } from '../net/RemotePlayer';
import { Session, type MatchConfig } from '../net/Session';
import { RemotePlayer as RemotePlayerClass } from '../net/RemotePlayer';

const CALLOUTS: Record<CalloutKind, string[]> = {
  contact: ['Contact!', 'Enemy spotted!', 'Contact front!', 'Eyes on hostile!'],
  reload: ['Reloading!', 'Changing mag!', 'Cover me, reloading!'],
  grenade: ['Frag out!', 'Throwing frag!'],
  cover: ['Moving to cover!', 'Taking cover!'],
  incoming: ['Grenade!', 'Grenade, move!'],
  manDown: ['Man down!', 'We lost one!'],
  flank: ['Flanking!', 'Going around!', 'Moving up the side!'],
  smoke: ['Popping smoke!', 'Smoke out!'],
  stack: ['Stack up on the door!', 'He is inside, stack up!', 'Building, stack up!'],
  breach: ['Breach, breach!', 'Go, go, go!', 'Moving in!'],
};

export interface MedalPopup {
  id: number;
  name: string;
  xp: number;
  time: number;
}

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
  /** Non-kill notice (killstreak called). */
  notice?: boolean;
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
  xp?: number;
  award?: MatchAward;
}

const BLUE_NAMES = ['HAWK', 'ORION', 'DRAKE', 'MAVERICK', 'SABER', 'NOMAD', 'RAVEN', 'TITAN'];
const RED_NAMES = ['VOLK', 'KRAIT', 'BORZ', 'SKAT', 'GROM', 'BERKUT', 'SHAKAL', 'ZUBR', 'KOBRA', 'MEDVED', 'RYS'];
const BOT_WEAPONS = ['ak', 'carbine', 'smg', 'lmg', 'shotgun', 'sniper', 'dmr', 'bullpup', 'pdw', 'ak', 'autoshot', 'carbine'];

/**
 * The gameplay session: owns the 3D world, combatants and game rules.
 * Built once at load time; `startMatch()` resets everything for a new round.
 */
export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
  readonly world = new CollisionWorld();
  readonly brk: Breakables;
  readonly damage: Damage;
  readonly collapse: Collapsibles;
  readonly sparks: Sparks;
  readonly nav: NavGraph;
  readonly fx = new Effects();
  readonly ballistics: Ballistics;
  readonly grenades: Grenades;
  readonly rockets: Rockets;
  readonly drone: Drone;
  /** Enemies marked by the recon drone, until a time. */
  readonly spotted = new Map<Combatant, number>();
  /** Flashbang whiteout: seconds left at full strength. */
  private flashHold = 0;
  readonly player: Player;
  readonly vm: ViewModel;
  readonly weapons: WeaponSystem;
  readonly bots: Bot[] = [];
  mode: GameMode = new TeamDeathmatch(this);
  readonly brains: Record<Team, TeamBrain> = { blue: new TeamBrain(), red: new TeamBrain() };
  atmosphere!: Atmosphere;
  mapId: MapId = 'city';
  private statics: THREE.Group | null = null;
  weather: Weather | null = null;
  info!: CityInfo;
  readonly wildlife = new Wildlife();
  minimap: HTMLCanvasElement | null = null;
  readonly minimapScale = 3; // pixels per metre
  readonly mapBounds = { minX: -95, maxX: 95, minZ: -82, maxZ: 76 };

  // --------------------------------------------------------------- HUD-facing state
  time = 0;
  killFeed: KillFeedEntry[] = [];
  damageIndicators: DamageIndicator[] = [];
  hitmarker = { time: -10, kill: false, headshot: false };
  /** Night-vision goggles worn (night only). */
  nvg = false;
  /** Combatant under the crosshair with a clear line of sight (for the HUD name tag). */
  aimTarget: Combatant | null = null;
  private readonly touchAim = new TouchAim();
  private readonly tilt = { yaw: 0, pitch: 0 };
  /** Floating damage numbers (local player's hits). */
  damagePopups: { id: number; victim: Combatant; pos: THREE.Vector3; amount: number; headshot: boolean; kill: boolean; time: number }[] = [];
  private popupId = 1;
  private aimTargetTime = -10;
  deathInfo: { killer: string; weapon: string; headshot: boolean; time: number } | null = null;
  respawnIn = 0;
  centerMessage: { text: string; sub: string; time: number } | null = null;
  ended = false;
  /** Records the running match for the replay. */
  readonly recorder = new Recorder();
  /** The last finished match, ready to watch. */
  lastRecording: Recording | null = null;
  /** Replay being watched (after a match), or null. */
  replay: ReplayPlayer | null = null;
  /** Mouse / finger drag and wheel for the replay's orbit camera. */
  readonly replayLook = { dx: 0, dy: 0, wheel: 0 };
  /** While dead: the teammate being watched. */
  spectating: Combatant | null = null;
  endStats: EndStats | null = null;
  onMatchEnd: ((s: EndStats) => void) | null = null;
  readonly firingUntil = new Map<Combatant, number>();
  stats = { shots: 0, hits: 0, headshots: 0, damage: 0 };
  fps = 60;
  private lod: InstanceLod | null = null;
  private fpsStart = 0;
  readonly streaks: Killstreaks;
  crash!: HeliCrash;
  private crashAt = -1;
  /** Online session (null when playing offline). */
  session: Session | null = null;
  /** False while the pause menu is open in an online match (the world keeps running). */
  acceptInput = true;
  readonly medals = new MedalTracker(() => this.player);
  medalPopups: MedalPopup[] = [];
  /** XP earned this match. */
  xp = 0;
  /** Kills since last death, per combatant. */
  readonly killStreak = new Map<Combatant, number>();
  /** Killstreak rewards the player has earned but not yet used. */
  readyStreaks: StreakId[] = [];
  /** Slow-motion final kill cam state. */
  finalKill: { pos: THREE.Vector3; t: number; angle: number } | null = null;
  timeScale = 1;
  private medalId = 0;
  private interactUntil = -1;
  private lastCallout = -10;

  feedId = 0;
  private dmgId = 0;
  private deathCamFrom = new THREE.Vector3();
  killerRef: Combatant | null = null;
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
      onRemoteHit: (v, info) => this.session?.remoteHit(v, info),
    };
    this.ballistics = new Ballistics(this.world, this.brk, this.fx, () => this.combatants, hooks);
    this.damage = new Damage(this.world);
    this.scene.add(this.damage.group);
    this.ballistics.wallDamage = this.damage;
    this.collapse = new Collapsibles(this.world);
    this.scene.add(this.collapse.group);
    this.ballistics.collapse = this.collapse;
    this.collapse.fx = {
      dust: (pos, dir) => {
        const n = Math.max(1, Math.round(3 * this.fx.particleScale));
        for (let i = 0; i < n; i++)
          this.fx.smoke.spawn({
            x: pos.x + (Math.random() - 0.5) * 0.5, y: pos.y, z: pos.z + (Math.random() - 0.5) * 0.5,
            vx: dir.x * 0.3 + (Math.random() - 0.5) * 1.5, vy: Math.random() * 0.8, vz: dir.z * 0.3 + (Math.random() - 0.5) * 1.5,
            life: 2.5 + Math.random() * 3, size0: 0.5, size1: 2.2 + Math.random() * 2, r: 0.62, g: 0.58, b: 0.52, alpha: 0.5, drag: 1.4,
          });
      },
      crumble: (pos, amount) => audio.crumble(pos, amount),
    };
    this.sparks = new Sparks(this.fx);
    this.sparks.onArc = (pos, reach) => {
      // a shock for anyone standing under a live end
      const p = this.player;
      if (!p.alive) return;
      const chest = p.position.clone().setY(p.position.y + 1.1);
      if (chest.distanceTo(pos) > reach + 0.4) return;
      this.ballistics.damage(p, { amount: 25, zone: 'chest', attacker: null, weaponName: 'LIVE WIRE', headshot: false, direction: chest.sub(pos).normalize() });
    };
    this.ballistics.onNearMiss = () => this.nearMiss();
    this.ballistics.listenerHead = () => (this.player.alive ? this.player.eyePosition(new THREE.Vector3()) : null);
    this.grenades = new Grenades(this.world, this.ballistics, this.fx);
    this.rockets = new Rockets(this.world, this.ballistics, this.fx, () => this._combatants);
    this.player = new Player(this.world, this.camera);
    this.player.onDamage = (info) => this.onPlayerDamaged(info);
    this.vm = new ViewModel(myLook());
    this.weapons = new WeaponSystem(this.player, this.vm, this.ballistics, this.grenades, this.fx);
    this.weapons.rockets = this.rockets;
    this.weapons.customize = customized;
    this.weapons.onShot = (results) => {
      this.stats.shots++;
      if (results.some((r) => r.hit)) this.stats.hits++;
      this.firingUntil.set(this.player, this.time + 0.6);
      buzz(['SNIPER', 'SHOTGUN', 'LAUNCHER', 'DMR'].includes(this.weapons.weapon.category) ? 'heavyShot' : 'shot');
      this.noise(this.player.position, this.weapons.weapon.suppressed ? 25 : this.weapons.weapon.category === 'SNIPER' ? 120 : 85, this.player);
    };
    this.crash = new HeliCrash(this.scene, this.fx, this.ballistics, (x, z) => Math.max(0, this.world.floorHeight(x, z, 0.5, 3)));
    this.crash.onImpact = () => {
      this.centerMessage = { text: 'HELICOPTER DOWN', sub: 'A TRANSPORT HAS CRASHED IN THE CITY', time: this.time };
      audio.sting('warning');
    };
    this.streaks = new Killstreaks(this.world, this.ballistics, this.fx, () => this._combatants, new THREE.Vector3(0, 0, -3));
    this.streaks.onCalled = (team, id, owner, target, ang, replicated) => {
      this.onStreakCalled(team, id, owner);
      if (!replicated) this.session?.streak(owner, id, target, ang);
    };
    this.weapons.onMelee = () => this.playerMelee();
    this.weapons.onKnifeOut = () => this.knifeOut();
    this.weapons.onButt = () => this.buttStrike();
    this.weapons.onStab = () => {
      const c = this.victim?.c;
      if (c) this.fx.blood(c.position.clone().setY(c.position.y + 1), this.camera.getWorldDirection(new THREE.Vector3()));
      buzz('hit');
    };
    this.ballistics.onBoardsBroken = (b) => this.session?.boards(this.brk.boards.indexOf(b));
    this.weapons.onFire = (o, dirs, m, w) => this.session?.shot(o, dirs, w, m);
    this.grenades.onThrow = (owner, from, vel, fuse, kind) => this.session?.nade(owner, from, vel, fuse, kind);
    this.rockets.onLaunch = (owner, from, vel, w) => this.session?.rocket(owner, from, vel, w);
    this.grenades.onFlash = (pos) => this.onFlashbang(pos);
    this.grenades.onDetonate = (o) => this.session?.detonate(o);
    this.drone = new Drone(this.world);
    this.drone.onSpot = (c) => {
      if (!this.spotted.has(c) || (this.spotted.get(c) ?? 0) < this.time) audio.click(null, 1900, 0.2);
      this.spotted.set(c, this.time + 8);
      this.brains[this.player.team].report(c, c.position, this.time);
    };
    this.scene.add(this.drone.mesh);
    this.ballistics.onBreach = (w) => this.session?.breach(this.brk.breaches.indexOf(w));
    this.ballistics.onCarWrecked = (c) => this.session?.car(this.brk.cars.indexOf(c));
    // tracers and explosions go into the match recording too
    const fxTracer = this.fx.tracer.bind(this.fx);
    const fxBoom = this.fx.explosion.bind(this.fx);
    this.fx.tracer = (a, b, speed) => {
      this.recorder.tracer(a, b);
      fxTracer(a, b, speed);
    };
    this.fx.explosion = (a) => {
      this.recorder.explosion(a);
      fxBoom(a);
    };
    this.replayFx = { tracer: (a, b) => fxTracer(a, b), explosion: (a) => fxBoom(a) };
    this.scene.add(this.fx.group, this.grenades.group, this.rockets.group, this.brk.group, this.streaks.group);
  }

  /** Practice targets (training ground). */
  extras: Combatant[] = [];
  private _combatants: Combatant[] = [];
  get combatants(): Combatant[] {
    return this._combatants;
  }

  // ------------------------------------------------------------------ build
  /** Build the city, navigation and combatants. Yields between steps so the loading screen can update. */
  async build(progress: (p: number, label: string) => void) {
    const tick = () => new Promise<void>((r) => setTimeout(r, 0));
    initMaterials();
    const first = (settings.get().map as MapId) ?? 'city';
    await this.buildWorld(mapInfo(first).id, progress);
    this.vm.setEnvironment(assets.envMap);
    this.fx.createLights(4);
    this.buildMinimap();
    progress(0.9, 'Deploying operators');
    await tick();
    this.createBots();
    this._combatants = [this.player, ...this.bots];
    this.mode = new TeamDeathmatch(this);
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

  /** Build (or rebuild) the level geometry, collision, navigation, lights and minimap. */
  private async buildWorld(id: MapId, progress: (p: number, label: string) => void) {
    const tick = () => new Promise<void>((r) => setTimeout(r, 0));
    const def = mapInfo(id);
    progress(0.05, 'Constructing ' + def.name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));
    await tick();
    if (def.theme) {
      await assets.loadTheme(def.theme, this.engine.renderer, (p, l) => progress(0.05 + p * 0.1, l));
      initTheme(def.theme);
    }
    await Promise.all([...def.trees.map((t) => treeAssets.load(t)), Wildlife.load(id)]);
    this.wildlife.clear();
    if (this.statics) {
      this.scene.remove(this.statics);
      this.statics.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        // one-off painted textures (hulls, liveries, signs) live and die with their map
        if (m.userData.ownTexture) {
          const t = m.material as THREE.MeshStandardMaterial;
          t.map?.dispose();
          t.dispose();
        }
      });
      this.statics = null;
      assets.releaseGpu();
      treeAssets.releaseGpu();
    }
    this.world.clear();
    this.brk.clear();
    this.collapse.clear();
    this.atmosphere?.dispose();
    const mb = new MeshBuilder();
    const wb = new WorldBuilder(mb, this.world);
    const inst = new Instancer();
    const decor = new THREE.Group();
    const ctx = { wb, inst, brk: this.brk, rng: new Rng(20251) };
    placedCars.length = 0;
    resetSurfaces();
    await lodReady;
    this.info = def.build(ctx, decor);
    finishStairs(ctx);
    if (def.theme) {
      this.info.theme = def.theme;
      if (!assets.sky(def.theme).sun) this.info.theme = undefined;
    }
    this.info.fittings = placeLamps(ctx, this.info);
    this.vm.setEnvironment(assets.sky(this.info.theme).env);
    // parked vehicles join the static scenery (cars are found again through their vertex ranges)
    adoptVehicles(this.brk.group, decor);
    mergeStatic(decor);
    for (const c of placedCars) this.brk.addCar(c);
    placedCars.length = 0;
    this.mapId = def.id;
    progress(0.35, 'Merging geometry');
    await tick();
    const statics = new THREE.Group();
    statics.name = 'level';
    mb.build(statics);
    await lodReady;
    this.lod = inst.build(statics);
    this.lod.foliage = this.info.foliage ?? [];
    this.applyLodDistance();
    statics.add(decor);
    this.scene.add(statics);
    // static geometry never moves: freeze matrices
    statics.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    statics.updateMatrixWorld(true);
    this.statics = statics;
    // freestanding walls that explosives tear apart (before the nav mesh, so bots walk around them)
    placeCoverWalls(this.world, this.info, this.collapse, 9100 + def.id.charCodeAt(0) * 31 + def.id.length, this.info.training || this.info.theme ? 0 : 9);
    progress(0.55, 'Generating navigation mesh');
    await tick();
    this.nav.build(this.info.bounds);
    this.wildlife.build(id, this.world, this.nav);
    this.scene.add(this.wildlife.root);
    this.sparks.set(this.info.sparks);
    this.damage.dress(def.id.length * 131 + def.id.charCodeAt(0), Math.min(1, Math.max(0.5, qualityFor(settings.get().quality).particlesScale)), this.info.bounds);
    progress(0.8, 'Lighting & atmosphere');
    await tick();
    this.atmosphere = new Atmosphere(this.scene, this.info);
    if (this.botWorld) this.botWorld.poi = this.info.poi;
  }

  /** Switch to another map (no page reload). */
  async loadMap(id: MapId, progress: (p: number, label: string) => void = () => {}) {
    if (id === this.mapId) return;
    this.weather?.dispose();
    this.weather = null;
    this.crash.clear();
    this.grenades.clear();
    this.rockets.clear();
    this.fx.clear();
    await this.buildWorld(id, progress);
    this.buildMinimap();
    this.applyQuality();
    this.camera.position.set(0, 2, 0);
    this.engine.renderer.compile(this.scene, this.camera);
    progress(1, 'Ready');
  }

  private botWorld!: BotWorld;
  private createBots() {
    const world: BotWorld = (this.botWorld = {
      sightRange: (t) => this.weather?.sightRange(!!t.lit) ?? 110,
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
      callout: (bot, kind) => this.callout(bot, kind),
      onShot: (bot, muzzle, hits) => this.session?.botShot(bot, muzzle, hits),
    });
    void world;
    const blue = BLUE_NAMES.slice(0, 4).map(() => this.makeBot('blue'));
    const red = RED_NAMES.slice(0, 5).map(() => this.makeBot('red'));
    // squads: blue bots follow one leader, red is split into two fire teams
    blue[2].leader = blue[0];
    blue[3].leader = blue[1];
    red[1].leader = red[0];
    red[2].leader = red[0];
    red[4].leader = red[3];
  }

  private makeBot(team: Team) {
    const i = this.bots.filter((b) => b.team === team).length;
    const names = team === 'blue' ? BLUE_NAMES : RED_NAMES;
    const weapon = BOT_WEAPONS[(i * 3 + (team === 'red' ? 1 : 0)) % BOT_WEAPONS.length];
    const baseSkill = team === 'red' ? 0.42 + this.rng.range(0, 0.35) : 0.45 + this.rng.range(0, 0.3);
    const b = new Bot(names[i % names.length], team, this.botWorld, weapon, baseSkill, i);
    b.onDeath = (bot) => {
      bot.respawnTimer = this.mode.respawnDelay(bot);
    };
    this.baseSkill.set(b, baseSkill);
    this.scene.add(b.model.root);
    this.bots.push(b);
    if (this.session?.role === 'client') b.remote = true;
    this.refreshCombatants();
    return b;
  }
  private readonly baseSkill = new Map<Bot, number>();

  // ------------------------------------------------------------------ mode host API
  /** Ensure at least `n` bots exist on a team (survival needs more enemies). */
  ensureBots(team: Team, n: number) {
    while (this.bots.filter((b) => b.team === team).length < n) {
      const b = this.makeBot(team);
      this.bench(b, true);
    }
  }

  bench(b: Bot, on: boolean) {
    b.benched = on;
    if (on) {
      b.alive = false;
      b.model.root.visible = false;
      b.respawnTimer = 0;
    }
  }

  isBenched(c: Combatant) {
    return !c.isPlayer && (c as Bot).benched;
  }

  private replayFx!: { tracer: (a: THREE.Vector3, b: THREE.Vector3) => void; explosion: (a: THREE.Vector3) => void };

  /** Everyone in the match, as the recorder reads them. */
  private recordables(): Recordable[] {
    const p = this.player;
    const me: Recordable = {
      c: p,
      look: { ...myLook(), armband: p.team === 'blue' ? 0x2e7cff : 0xff3b2e },
      weapon: () => this.weapons.weapon.id,
      yaw: () => p.yaw,
      crouch: () => p.crouch,
      prone: () => p.prone,
      sprint: () => p.sprinting,
      aim: () => this.weapons.ads > 0.5,
      shown: () => true,
    };
    const others: Recordable[] = [];
    for (const rp of this.session?.remotes.values() ?? []) {
      others.push({
        c: rp,
        look: rp.model.look,
        weapon: () => rp.weapon.id,
        yaw: () => rp.yaw,
        crouch: () => rp.model.crouch,
        prone: () => rp.model.prone,
        sprint: () => rp.sprinting,
        aim: () => true,
        shown: () => true,
      });
    }
    for (const b of this.bots) {
      others.push({
        c: b,
        look: b.model.look,
        weapon: () => b.weapon.id,
        yaw: () => b.yaw,
        crouch: () => b.model.crouch,
        prone: () => b.model.prone,
        sprint: () => !!(b.netFlags & 2),
        aim: () => !!(b.netFlags & 4),
        shown: () => !b.benched,
      });
    }
    return [me, ...others];
  }

  /** Watch the last match. */
  startReplay() {
    if (!this.lastRecording || this.lastRecording.samples < 2) return false;
    this.stopReplay();
    for (const b of this.bots) b.model.root.visible = false;
    for (const rp of this.session?.remotes.values() ?? []) rp.model.root.visible = false;
    this.vm.scene.visible = false;
    this.replay = new ReplayPlayer(this.lastRecording, {
      scene: this.scene,
      camera: this.camera,
      raycast: (a, d, l) => this.world.raycast(a, d, l),
      ground: (x, z, y) => this.world.floorHeight(x, z, 0.25, y + 0.6),
      tracer: this.replayFx.tracer,
      explosion: this.replayFx.explosion,
      fov: () => settings.get().fov,
    });
    return true;
  }

  stopReplay() {
    if (!this.replay) return;
    this.replay.dispose();
    this.replay = null;
    this.vm.scene.visible = true;
    for (const b of this.bots) b.model.root.visible = !b.benched;
    for (const rp of this.session?.remotes.values() ?? []) rp.model.root.visible = true;
  }

  /** One frame of the replay: its own clock, plus the effects and weather around it. */
  updateReplay(dtRaw: number) {
    const r = this.replay;
    if (!r) return;
    const dt = Math.min(dtRaw, 0.05);
    r.update(dtRaw, this.replayLook);
    this.replayLook.dx = this.replayLook.dy = this.replayLook.wheel = 0;
    this.atmosphere.update(dt, this.time, this.camera.position, this.fx);
    this.lod?.update(this.camera.position);
    this.weather?.update(dt, this.camera, (sp) => this.fx.rainSplash(sp));
    this.fx.update(dt);
    audio.updateListener(this.camera);
    this.engine.grade.uniforms.uSaturation.value = 1;
    this.engine.grade.uniforms.uLowHealth.value = 0;
    this.engine.grade.uniforms.uDamage.value = 0;
  }

  /** Slots taken by remote humans (online play). */
  isHumanSlot(b: Bot) {
    return this.humanSlots.has(b);
  }
  private readonly humanSlots = new Set<Bot>();
  /** F held this frame by the local player. */
  interactHeld = false;

  refreshCombatants() {
    this._combatants = [this.player, ...(this.session ? this.session.remotes.values() : []), ...this.bots, ...this.extras];
  }

  /** Stable cross-machine reference for a combatant (online messages). */
  ref(c: Combatant | null): number {
    if (this.session) return this.session.ref(c);
    if (!c) return -1;
    return c.isPlayer ? 1000 : this.bots.indexOf(c as Bot);
  }
  byRef(n: number): Combatant | null {
    if (this.session) return this.session.byRef(n);
    if (n < 0) return null;
    return n >= 1000 ? this.player : (this.bots[n] ?? null);
  }

  /** Give a purchase to a human (online: possibly on another machine). */
  buyFor(c: Combatant, item: string) {
    if (c.isPlayer) this.buy(item);
    else if (c instanceof RemotePlayerClass) this.session?.grant(c, item);
  }

  /** Host-directed spawn of the local player (online). */
  spawnPlayerAt(pos: THREE.Vector3, yaw: number) {
    this.player.spawn(pos, yaw);
    const lo = this.mode.loadout(this.player);
    const s = settings.get();
    const keep = this.mode.keepLoadout && this.weapons.slots.length > 0;
    if (!keep) this.weapons.loadout(lo?.primary ?? (WEAPONS[s.primary] && weaponUnlocked(s.primary) ? s.primary : 'ak'), lo ? lo.secondary : WEAPONS[s.secondary] && weaponUnlocked(s.secondary) ? s.secondary : 'pistol');
    this.weapons.refillAmmo();
    for (const sl of this.weapons.slots) sl.mag = sl.def.magSize;
    this.weapons.equip(s.lethal, s.tactical, this.mode.id === 'gungame');
    this.deathInfo = null;
    this.killerRef = null;
  }

  private spawnRemote(rp: RemotePlayerClass, used: Set<THREE.Vector3>) {
    const side = this.mode.spawnSide(rp.team);
    const p = this.pickSpawn(side, used);
    this.session?.spawnRemote(rp, p, side === 'blue' ? -Math.PI / 2 : Math.PI / 2);
  }

  /** Online client: the host ended the match. */
  endFromNet(result: MatchResult, finalPos: THREE.Vector3 | null) {
    if (this.ended) return;
    this.mode.result = result;
    this.mode.ended = true;
    if (finalPos) this.finalKill = { pos: finalPos, t: 0, angle: Math.atan2(this.camera.position.x - finalPos.x, this.camera.position.z - finalPos.z) };
    this.finishMatch();
  }

  difficultyMult() {
    return DIFFICULTY[settings.get().difficulty] ?? DIFFICULTY.regular;
  }

  message(text: string, sub = '', sting?: 'objective' | 'warning' | 'streak') {
    this.centerMessage = { text, sub, time: this.time };
    if (sting) audio.sting(sting);
  }

  /** HUD toast for daily challenges just completed (XP is paid at the end of the match). */
  private dailyToast(list: { name: string; xp: number }[]) {
    for (const d of list) {
      this.medal(`DAILY COMPLETE · ${d.name}`, 0);
      audio.sting('objective');
    }
  }

  medal(name: string, xp: number) {
    this.awardMedal(name, xp);
  }

  /** Respawn every (non-benched) combatant at their side (round-based modes). */
  respawnAll() {
    const used = new Set<THREE.Vector3>();
    this.brains.blue.clear();
    this.brains.red.clear();
    this.grenades.clear();
    this.rockets.clear();
    this.spawnPlayer(used);
    for (const rp of this.session?.remotes.values() ?? []) this.spawnRemote(rp, used);
    for (const b of this.bots) if (!b.benched) this.spawnBot(b, used);
  }

  respawnTeam(team: Team) {
    const used = new Set<THREE.Vector3>();
    if (this.player.team === team && !this.player.alive) this.spawnPlayer(used);
    for (const rp of this.session?.remotes.values() ?? []) if (rp.team === team && !rp.alive) this.spawnRemote(rp, used);
    for (const b of this.bots) if (!b.benched && !b.alive && b.team === team) this.spawnBot(b, used);
  }

  /** Survival shop purchases. */
  buy(item: string) {
    const ws = this.weapons;
    if (item === 'ammo') ws.refillAmmo();
    else if (item === 'armor') this.player.armor = 100;
    else if (item === 'frag') ws.grenades += 2;
    else ws.give(item);
  }

  giveWeapon(c: Combatant, id: string) {
    if (c.isPlayer) this.weapons.loadout(id, '');
    else (c as Bot).equip(id);
  }

  spawnBot(b: Bot, used: Set<THREE.Vector3>) {
    const side = this.mode.spawnSide(b.team);
    const p = this.pickSpawn(side, used);
    const lo = this.mode.loadout(b);
    const w = lo?.primary ?? (Math.random() < 0.3 ? pick(BOT_WEAPONS) : undefined);
    b.spawn(p, side === 'blue' ? -Math.PI / 2 : Math.PI / 2, w);
    // difficulty only scales the team that is hostile to the local player
    const d = this.difficultyMult();
    const hostile = this.session && !this.session.cfg.coop ? false : b.team !== this.player.team;
    b.skill = Math.min(0.97, (this.baseSkill.get(b) ?? 0.5) * (hostile ? d.skill : 1));
    b.damageMult = hostile ? d.damage : 1;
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
    // hills, shaded from the north-west, and the water between them
    const T = this.world.terrain;
    if (T) {
      const img = g.createImageData(W, H), tint = this.info.mapTint;
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const x = b.minX + i / s, z = b.minZ + j / s, wet = T.depth(x, z);
          let c: [number, number, number] = tint?.(x, z) ?? [40, 45, 48];
          if (wet > 0) c = [38, 70 - Math.min(18, wet * 14), 92 - Math.min(20, wet * 14)];
          const l = wet > 0 ? 1 : Math.max(0.55, Math.min(1.7, 1 + (T.h(x + 1, z + 1) - T.h(x - 1, z - 1)) * 0.28));
          img.data.set([c[0] * l, c[1] * l, c[2] * l, 255], (j * W + i) * 4);
        }
      g.putImageData(img, 0, 0);
    }
    g.fillStyle = '#262b30';
    for (const r of this.info.minimapRoads ?? []) {
      const x0 = Math.max(r.x0, b.minX), x1 = Math.min(r.x1, b.maxX);
      g.fillRect((x0 - b.minX) * s, (r.z0 - b.minZ) * s, (x1 - x0) * s, (r.z1 - r.z0) * s);
    }
    const sorted = [...this.world.boxes].filter((bx) => bx.surface !== 'glass' && bx.maxX - bx.minX < 120 && bx.maxZ - bx.minZ < 120).sort((a, c2) => a.maxY - c2.maxY);
    for (const bx of sorted) {
      const h = bx.maxY - bx.minY;
      if (bx.maxY > 30) continue; // invisible boundary walls
      const top = bx.maxY - (T ? T.h((bx.minX + bx.maxX) / 2, (bx.minZ + bx.maxZ) / 2) : 0);
      if (top < 0.4 && h < 0.5) continue;
      let col: string;
      if (bx.minY < -1) col = '#2f363c';
      else if (top > 6) col = '#4b535b';
      else if (top > 2.2) col = '#414950';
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

  /** Water thrown up by everybody walking through it. */
  private wadeIn = 0;
  private wade(dt: number) {
    const T = this.world.terrain;
    if (!T || T.water === null || (this.wadeIn -= dt) > 0) return;
    this.wadeIn = 0.13;
    for (const c of this._combatants) {
      if (!c.alive || this.world.wading(c.position) < 0.1 || c.position.distanceToSquared(this.camera.position) > 1600) continue;
      const v = (c as { velocity?: THREE.Vector3 }).velocity;
      if (v && Math.hypot(v.x, v.z) > 0.8) this.fx.splash(_splash.set(c.position.x + v.x * 0.06, T.water, c.position.z + v.z * 0.06), 0.45);
    }
  }

  /** Positions to draw on the minimap: allies always, enemies only when firing or spotted. */
  blips(out: MinimapBlip[]) {
    out.length = 0;
    const mine = this.player.team;
    for (const c of this.bots) {
      if (!c.alive) continue;
      const firing = (this.firingUntil.get(c) ?? 0) > this.time;
      if (c.team !== mine && !this.streaks.uavActive(mine)) {
        const spotted = this.brains[mine].reports.some((r) => r.target === c && this.time - r.time < 1.5);
        if (!firing && !spotted && (this.spotted.get(c) ?? 0) < this.time) continue;
      }
      out.push({ x: c.position.x, z: c.position.z, team: c.team, yaw: c.yaw, firing });
    }
    return out;
  }

  // ------------------------------------------------------------------ match flow
  /** Begin the helicopter crash event at objective point i. */
  startCrash(i: number, angle: number) {
    const site = this.info.objectives.dom[i] ?? this.info.objectives.dom[0];
    this.crash.start(site.clone().add(new THREE.Vector3(4, 0, 2)), angle);
    this.killFeed.push({ id: this.feedId++, killer: 'MAYDAY', killerTeam: 'blue', killerIsPlayer: false, victim: '', victimTeam: 'blue', victimIsPlayer: false, weapon: '!HELICOPTER GOING DOWN', headshot: false, explosive: false, time: this.time, notice: true });
    if (this.killFeed.length > 6) this.killFeed.shift();
  }

  /** Directs the camera while the first-visit film plays; the player is out of the picture then. */
  private film: IntroFilm | null = null;
  startFilm(done: () => void) {
    this.startMatch(null, null, true);
    this.player.alive = false;
    this.player.position.set(0, -60, 0);
    this.centerMessage = null;
    this.crashAt = -1;
    this.recorder.stop();
    this.film = new IntroFilm(this, done);
  }

  /** Quiet the film's match; the next real one starts clean anyway. */
  stopFilm() {
    this.film = null;
    this.streaks.clear();
    this.crash.clear();
  }

  /** The campaign mission being played, if any. */
  missionId: string | null = null;
  startMatch(online: MatchConfig | null = null, training: 'range' | 'tutorial' | null = null, film = false, missionId: string | null = null) {
    this.film = null;
    this.missionId = missionId;
    const mission = missionById(missionId);
    this.fight = 0;
    audio.restartMatchMusic();
    const s = settings.get();
    this.stopReplay();
    this.mode.dispose();
    this.session?.dispose();
    this.session = null;
    for (const b of this.bots) {
      b.benched = false;
      b.objective = null;
      b.remote = false;
    }
    this.player.id = 0;
    this.player.team = 'blue';
    this.humanSlots.clear();
    if (online) {
      this.session = new Session(this, online);
      const me = online.players.find((p) => p.id === this.session!.myRef - 1000);
      this.player.id = this.session.myRef;
      this.player.team = me?.team ?? 'blue';
      if (this.session.role === 'client') for (const b of this.bots) b.remote = true;
      // humans take the places of bots: five soldiers per side
      for (const team of ['blue', 'red'] as Team[]) {
        const humans = online.players.filter((p) => p.team === team).length;
        this.ensureBots(team, 5);
        const teamBots = this.bots.filter((b) => b.team === team);
        teamBots.forEach((b, i) => {
          if (i >= 5 - humans) this.humanSlots.add(b);
        });
      }
    }
    this.refreshCombatants();
    this.weather?.dispose();
    this.weather = new Weather(mission ? mission.weather : training || film ? 'dusk' : online ? online.weather : pickWeather(s.weather), this.scene, this.world, this.atmosphere, this.engine.renderer, !!this.info.snowy, this.info.theme);
    const wid = this.weather.id;
    this.vm.setAmbience({ dusk: 1, rain: 0.72, storm: 0.6, night: 0.42, fog: 0.8 }[wid], { dusk: 0, rain: 0.5, storm: 0.7, night: 1, fog: 0.35 }[wid]);
    this.weather.clearAir = training ? 0.35 : film ? 0.5 : (this.info.haze ?? 1);
    this.weather.reapplyFog();
    const night = this.weather.id === 'night';
    for (const b of this.bots) {
      b.lit = night;
      b.model.setLight(night);
    }
    this.mode = createMode(mission ? 'campaign' : training ?? (online ? online.mode : film ? 'tdm' : s.mode), this);
    if (training || film || mission) matchAbandoned();
    else matchStarted(this.mode.info.id, this.mapId);
    this.mode.reset();
    this.ended = false;
    this.endStats = null;
    this.time = 0;
    // the clock starts over: anything stamped with the last match's time would look like the future
    this.hitmarker = { time: -10, kill: false, headshot: false };
    this.aimTarget = null;
    this.aimTargetTime = -10;
    this.lastCallout = -10;
    this.interactUntil = -1;
    this.killFeed = [];
    this.damageIndicators = [];
    this.damagePopups = [];
    this.touchAim.reset();
    this.deathInfo = null;
    this.killerRef = null;
    this.stats = { shots: 0, hits: 0, headshots: 0, damage: 0 };
    this.brains.blue.clear();
    this.brains.red.clear();
    this.spotted.clear();
    this.drone.recall();
    this.drone.cooldown = 0;
    this.flashHold = 0;
    this.brk.reset();
    this.damage.reset();
    this.collapse.reset();
    this.fx.clear();
    this.grenades.clear();
    this.rockets.clear();
    this.firingUntil.clear();
    this.player.kills = this.player.deaths = 0;
    this.streaks.clear();
    this.crash.clear();
    this.crashAt = ['tdm', 'kc', 'dom', 'gungame'].includes(this.mode.info.id) && this.session?.role !== 'client' ? rand(75, 210) : -1;
    this.medals.reset();
    this.medalPopups = [];
    this.xp = 0;
    this.killStreak.clear();
    this.readyStreaks = [];
    this.finalKill = null;
    this.timeScale = 1;
    // operator sleeves
    this.vm.setOperator(myLook());
    const used = new Set<THREE.Vector3>();
    this.spawnPlayer(used, true);
    for (const b of this.bots) {
      b.kills = b.deaths = 0;
      this.spawnBot(b, used);
    }
    for (const b of this.bots) {
      if (training || this.humanSlots.has(b)) this.bench(b, true);
      // in offline play the fifth blue slot is the player
      else if (!online && b.team === 'blue' && this.bots.filter((x) => x.team === 'blue').indexOf(b) >= 4) this.bench(b, true);
    }
    for (const rp of this.session?.remotes.values() ?? []) {
      rp.kills = rp.deaths = 0;
      if (this.session?.role === 'host') this.spawnRemote(rp, used);
    }
    this.centerMessage = { text: this.mode.info.name, sub: this.mode.info.desc.toUpperCase() + ' · ' + weatherName(this.weather.id, this.info.theme), time: 0 };
    if (training) this.centerMessage = null;
    if (mission) this.centerMessage = { text: mission.name, sub: mission.time, time: 0 };
    this.mode.begin();
    this.spectating = null;
    if (training || mission) this.recorder.stop();
    else this.recorder.start(this.recordables(), this.mapId, this.mode.info.id);
    audio.startAmbience();
    audio.setMuffled(false);
    this.engine.grade.uniforms.uDamage.value = 0;
    this.engine.grade.uniforms.uLowHealth.value = 0;
    this.engine.grade.uniforms.uFlash.value = 0;
    this.engine.grade.uniforms.uNvg.value = 0;
    this.nvg = false;
    this.aimTarget = null;
  }

  /** Night vision is worth wearing only in the dark. */
  get nvgAvailable() {
    return this.weather?.id === 'night';
  }

  toggleNvg() {
    if (!this.nvgAvailable) return;
    this.nvg = !this.nvg;
    audio.click(null, this.nvg ? 3200 : 1600, 0.3);
  }

  /** Find who the crosshair rests on (visible, not behind a wall). */
  private updateAimTarget() {
    const p = this.player;
    if (!p.alive) {
      this.aimTarget = null;
      return;
    }
    this.camera.getWorldDirection(_aimDir);
    const o = this.camera.position;
    let best: Combatant | null = null;
    let bestD = 160;
    for (const c of this._combatants) {
      if (c === p || !c.alive) continue;
      const h = c.raycastHitboxes(o, _aimDir, bestD);
      if (h && h.dist < bestD) {
        bestD = h.dist;
        best = c;
      }
    }
    if (best && this.world.raycast(o, _aimDir, bestD - 0.2, (b) => b.surface !== 'glass' && !b.penetrable)) best = null;
    if (best) {
      this.aimTarget = best;
      this.aimTargetTime = this.time;
    } else if (this.aimTarget && (!this.aimTarget.alive || this.time - this.aimTargetTime > 0.35)) this.aimTarget = null;
  }

  spawnPlayer(used?: Set<THREE.Vector3>, fresh = false) {
    const side = this.mode.spawnSide(this.player.team);
    const p = this.mode.spawnPos?.clone() ?? this.pickSpawn(side, used ?? new Set());
    this.player.spawn(p, this.mode.spawnYaw ?? (side === 'blue' ? -Math.PI / 2 : Math.PI / 2));
    const s = settings.get();
    const lo = this.mode.loadout(this.player);
    const keep = this.mode.keepLoadout && !fresh && this.weapons.slots.length > 0;
    if (!keep) this.weapons.loadout(lo?.primary ?? (WEAPONS[s.primary] && weaponUnlocked(s.primary) ? s.primary : 'ak'), lo ? lo.secondary : WEAPONS[s.secondary] && weaponUnlocked(s.secondary) ? s.secondary : 'pistol');
    this.weapons.refillAmmo();
    for (const sl of this.weapons.slots) sl.mag = sl.def.magSize;
    this.weapons.equip(s.lethal, s.tactical, this.mode.id === 'gungame');
    this.deathInfo = null;
    this.killerRef = null;
  }

  /** Choose the spawn point that is furthest from (and hidden from) living enemies. */
  pickSpawn(team: Team, used: Set<THREE.Vector3>) {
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
  onDamage(victim: Combatant, info: DamageInfo, killed: boolean) {
    const attacker = info.attacker;
    if (attacker && attacker.isPlayer && victim !== attacker) {
      this.stats.damage += info.amount;
      this.hitmarker = { time: this.time, kill: killed, headshot: info.headshot };
      if (settings.get().hitSounds) audio.hitmarker(killed, info.headshot);
      if (settings.get().damageNumbers) this.popDamage(victim, info, killed);
      if (killed && info.headshot) this.stats.headshots++;
      this.hitFeel(info, killed);
    }
    if (victim.dummy) {
      if (attacker?.isPlayer) this.mode.onTarget(victim, info, killed);
      return;
    }
    if (!killed) return;
    if (this.session?.role === 'client') {
      // online client: only the local player can die here; the host scores it
      if (victim.isPlayer) {
        this.player.deaths++;
        this.onPlayerDeath(info);
        this.session.reportDeath(info);
      }
      return;
    }
    this.processKill(attacker, victim, info);
  }

  /** A landed shot, felt: a short kick of the picture and a buzz, stronger for heads and kills. */
  private hitFeel(info: DamageInfo, killed: boolean) {
    buzz(killed ? 'kill' : info.headshot ? 'head' : 'hit');
    this.player.addPunch(killed ? 1 : info.headshot ? 0.65 : 0.22 + Math.min(0.3, info.amount / 250), 0);
  }

  private popDamage(victim: Combatant, info: DamageInfo, kill: boolean) {
    // pellets of one shot, and quick bursts, add up in one number
    const last = this.damagePopups.find((d) => d.victim === victim && this.time - d.time < 0.12);
    if (last) {
      last.amount += info.amount;
      last.headshot ||= info.headshot;
      last.kill ||= kill;
      return;
    }
    const pos = victim.eyePosition(new THREE.Vector3());
    pos.x += rand(-0.25, 0.25);
    pos.y += rand(-0.1, 0.25);
    this.damagePopups.push({ id: this.popupId++, victim, pos, amount: info.amount, headshot: info.headshot, kill, time: this.time });
    if (this.damagePopups.length > 12) this.damagePopups.shift();
  }

  /** Authoritative kill handling (offline, or the online host). */
  processKill(attacker: Combatant | null, victim: Combatant, info: DamageInfo) {
    if (victim.isPlayer || (victim as RemotePlayer).human) victim.deaths++;
    const scored = !!attacker && attacker !== victim && attacker.team !== victim.team;
    if (scored) attacker!.kills++;
    this.mode.onKill(attacker, victim, info);
    this.applyKill(attacker, victim, info, scored);
    this.session?.feed(attacker, victim, info);
    if (victim.isPlayer) this.onPlayerDeath(info);
    if (scored && attacker && this.mode.ended && !this.ended) {
      this.finalKill = { pos: victim.position.clone(), t: 0, angle: Math.atan2(this.camera.position.x - victim.position.x, this.camera.position.z - victim.position.z) };
      this.finishMatch();
    }
  }

  /** Presentation and local-player bookkeeping for a kill (runs on every machine). */
  applyKill(attacker: Combatant | null, victim: Combatant, info: DamageInfo, scored: boolean) {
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
    // medals (local player)
    const victimStreak = this.killStreak.get(victim) ?? 0;
    for (const m of this.medals.onKill(attacker, victim, info, victimStreak)) this.awardMedal(m.name, m.xp);
    if (attacker?.isPlayer && scored) {
      this.xp += info.headshot ? 150 : 100;
      const wid = info.melee || info.explosive || info.streak ? null : this.weapons.weapon.id;
      const daily = recordKill(wid, { headshot: info.headshot, knife: !!info.melee, explosive: !!info.explosive, distance: attacker.position.distanceTo(victim.position) });
      this.dailyToast(daily);
      const un = wid ? newUnlockFor(wid, info.headshot) : null;
      if (un) {
        this.medal(un, 0);
        audio.sting('objective');
      }
    }
    // killstreaks
    this.killStreak.set(victim, 0);
    if (victim.isPlayer) this.readyStreaks = this.readyStreaks.filter((id) => id === 'heli');
    if (scored && attacker && !info.streak && this.mode.allowStreaks) {
      const n = (this.killStreak.get(attacker) ?? 0) + 1;
      this.killStreak.set(attacker, n);
      const earned = STREAKS.find((k) => k.kills === n);
      if (earned) {
        if (attacker.isPlayer) {
          this.readyStreaks.push(earned.id);
          audio.sting('streak');
          this.centerMessage = { text: earned.name + ' READY', sub: `PRESS ${earned.key}`, time: this.time };
        } else if (attacker instanceof Bot && this.session?.role !== 'client') this.botStreak(attacker, earned.id);
      }
    }
    // squad reaction
    if (!victim.isPlayer && scored) {
      const mate = this.bots.find((b) => b.alive && b.team === victim.team && b.position.distanceTo(victim.position) < 25);
      if (mate) this.callout(mate, 'manDown');
    }
  }

  awardMedal(name: string, xp: number) {
    this.xp += xp;
    this.medalPopups.push({ id: this.medalId++, name, xp, time: this.time });
    if (this.medalPopups.length > 4) this.medalPopups.shift();
    audio.sting('medal');
  }

  private callout(bot: Combatant, kind: CalloutKind) {
    if (this.time - this.lastCallout < 1.4 || !bot.alive) return;
    const ear = this.camera.position;
    if (bot.position.distanceTo(ear) > 40) return;
    this.lastCallout = this.time;
    audio.voice(pick(CALLOUTS[kind]), { pos: bot.position.clone().setY(bot.position.y + 1.6), pitch: bot.team === 'red' ? 0.7 : 1.05, rate: 1.15, radio: bot.team === this.player.team });
  }

  /** Bots use their rewards immediately. */
  botStreak(bot: Combatant, id: StreakId) {
    if (id === 'airstrike') {
      const intel = this.brains[bot.team].freshest(bot.position, this.time, 15, 150);
      const enemy = intel ? intel.pos : this._combatants.find((c) => c.alive && c.team !== bot.team)?.position;
      if (!enemy) return;
      this.streaks.call('airstrike', bot, enemy.clone());
    } else this.streaks.call(id, bot);
  }

  private onStreakCalled(team: Team, id: StreakId, owner: Combatant) {
    const friendly = team === this.player.team;
    const name = STREAKS.find((k) => k.id === id)!.name;
    this.killFeed.push({ id: this.feedId++, killer: owner.name, killerTeam: team, killerIsPlayer: owner.isPlayer, victim: '', victimTeam: team, victimIsPlayer: false, weapon: name, headshot: false, explosive: false, time: this.time, notice: true });
    if (this.killFeed.length > 6) this.killFeed.shift();
    if (!owner.isPlayer) {
      this.centerMessage = { text: (friendly ? 'FRIENDLY ' : 'ENEMY ') + name + (id === 'uav' ? ' ONLINE' : ' INBOUND'), sub: owner.name, time: this.time };
      audio.sting(friendly ? 'streak' : 'warning');
    }
  }

  /** Player activates a killstreak via keys 4/5/6. */
  useStreak(id: StreakId) {
    const i = this.readyStreaks.indexOf(id);
    if (i < 0 || !this.player.alive) return;
    this.readyStreaks.splice(i, 1);
    this.dailyToast(recordStreak());
    if (id === 'airstrike') {
      const eye = this.player.eyePosition(new THREE.Vector3());
      const dir = this.camera.getWorldDirection(new THREE.Vector3());
      const hit = this.world.raycast(eye, dir, 220);
      const target = hit ? eye.clone().addScaledVector(dir, hit.dist) : eye.clone().addScaledVector(dir.setY(0).normalize(), 40);
      target.y = this.world.floorHeight(target.x, target.z, 0.3, target.y + 1);
      // never let the strike land on top of yourself
      if (target.distanceTo(this.player.position) < 10) target.add(dir.setY(0).normalize().multiplyScalar(12));
      this.streaks.call('airstrike', this.player, target);
      this.centerMessage = { text: 'AIRSTRIKE INBOUND', sub: 'MARKED', time: this.time };
    } else {
      this.streaks.call(id, this.player);
      this.centerMessage = { text: id === 'uav' ? 'UAV ONLINE' : 'ATTACK HELI INBOUND', sub: '', time: this.time };
    }
  }

  /** Nearest enemy within arm's reach in a cone ahead. */
  private inReach(reach: number, degrees: number) {
    const eye = this.player.eyePosition(new THREE.Vector3());
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    const ce = new THREE.Vector3();
    let best: Combatant | null = null;
    let bestD = reach;
    for (const c of this._combatants) {
      if (!c.alive || c.team === this.player.team) continue;
      c.eyePosition(ce);
      ce.y -= 0.45;
      const to = ce.clone().sub(eye);
      const d = to.length();
      if (d > bestD) continue;
      if (to.normalize().dot(fwd) < Math.cos((degrees * Math.PI) / 180)) continue;
      if (!this.world.lineOfSight(eye, ce)) continue;
      best = c;
      bestD = d;
    }
    return best;
  }

  /** Whoever is being taken down with the knife, and for how long already. */
  private victim: { c: Combatant; t: number; low: boolean } | null = null;
  private knifeOut(): KnifeStyle {
    const c = this.player.prone < 0.3 && !this.player.vaulting ? this.inReach(2.7, 38) : null;
    if (!c || Math.abs(c.position.y - this.player.position.y) > 0.9) {
      this.victim = null;
      return 'slash';
    }
    const low = this.player.crouch > 0.5;
    this.victim = { c, t: 0, low };
    if (c instanceof Bot) c.blind(0.45);
    if (low) return 'low';
    // looking away from us: from behind
    const yaw = (c as { yaw?: number }).yaw ?? 0;
    return Math.cos(yaw - Math.atan2(c.position.x - this.player.position.x, c.position.z - this.player.position.z)) < -0.2 ? 'back' : 'front';
  }

  /** The butt of the gun: hurts, and leaves whoever it hits reeling. A second one kills. */
  private buttStrike(): boolean {
    const eye = this.player.eyePosition(new THREE.Vector3()), fwd = this.camera.getWorldDirection(new THREE.Vector3());
    const c = this.inReach(2.4, 42);
    if (!c) {
      const wh = this.world.raycast(eye, fwd, 2.2), tag = wh?.box.tag as { kind?: string } | undefined;
      if (!wh) return false;
      audio.butt(false);
      if (tag?.kind === 'boards') this.ballistics.hitBoards(tag as BoardedGap, 70, wh.point, wh.normal);
      return true;
    }
    audio.butt(true);
    if (c instanceof Bot) c.blind(1.1);
    this.ballistics.damage(c, { amount: 95, zone: 'chest', attacker: this.player, weaponName: 'GUN BUTT', direction: fwd.clone(), headshot: false });
    this.fx.blood(c.eyePosition(new THREE.Vector3()), fwd);
    this.noise(this.player.position, 8, this.player);
    return true;
  }

  /** The view and the feet follow the victim while the hands are on them. */
  private updateTakedown(dt: number) {
    const v = this.victim, p = this.player;
    p.drive = null;
    if (this.weather) this.weather.dim += ((v ? 0.12 : 1) - this.weather.dim) * (1 - Math.exp(-10 * dt));
    if (!v) return;
    v.t += dt;
    if (v.t > 0.8 || !p.alive) {
      this.victim = null;
      return;
    }
    const dx = v.c.position.x - p.position.x, dz = v.c.position.z - p.position.z, d = Math.hypot(dx, dz) || 1;
    const k = 1 - Math.exp(-13 * dt);
    const turn = Math.atan2(-dx, -dz) - p.yaw;
    p.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    // down with the body as it sinks
    p.pitch += ((v.low ? 0.16 : -0.12) - (v.low ? 0.45 : 0.5) * smoothstep(0.5, 0.8, v.t) - p.pitch) * k * 0.7;
    // spun round to face us, or held from behind
    if (v.c instanceof Bot && v.t < 0.45) {
      let to = Math.atan2(dx, dz);
      if (Math.cos(v.c.yaw - to) < -0.2) to += Math.PI;
      const a = to - v.c.yaw;
      v.c.turnTo(v.c.yaw + Math.atan2(Math.sin(a), Math.cos(a)) * k);
    }
    const gap = d - 0.92, s = clamp(gap * 11, -2, 7.5) * (v.t < 0.5 ? 1 : 0);
    p.drive = { x: (dx / d) * s, z: (dz / d) * s };
  }

  /** Knife hit test for the local player: nearest enemy in a short cone. */
  private playerMelee(): boolean {
    const eye = this.player.eyePosition(new THREE.Vector3());
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    const held = this.victim?.c;
    const best = held?.alive && held.position.distanceTo(this.player.position) < 3 ? held : this.inReach(2.3, 40);
    if (!best) {
      // knife through boarded doorways
      const wh = this.world.raycast(eye, fwd, 2.3);
      const tag = wh?.box.tag as { kind?: string } | undefined;
      if (wh && tag?.kind === 'boards') {
        this.ballistics.hitBoards(tag as BoardedGap, 70, wh.point, wh.normal);
        return true;
      }
      return false;
    }
    const info: DamageInfo = { amount: 200, zone: 'chest', attacker: this.player, weaponName: 'KNIFE', direction: fwd.clone(), headshot: false, melee: true };
    const at = best.eyePosition(new THREE.Vector3());
    at.y -= 0.42;
    this.ballistics.damage(best, info);
    this.fx.blood(at, fwd);
    this.noise(this.player.position, 8, this.player);
    return true;
  }

  private heartIn = 0;
  /** Rounds cracking past the head: the picture jumps and the edges close in for a moment. */
  private suppressed = 0;
  private nearMiss() {
    this.suppressed = Math.min(1, this.suppressed + 0.28);
    this.player.addShake(0.14);
  }

  private onPlayerDamaged(info: DamageInfo) {
    // taking fire snaps you back from the drone screen
    if (this.drone.active) this.drone.recall();
    this.damagePulse = Math.min(1, this.damagePulse + 0.35 + info.amount / 120);
    audio.hurt();
    buzz('hurt');
    // thrown to the side the shot came from
    this.player.addPunch(-0.5, (Math.cos(this.player.yaw) * info.direction.x - Math.sin(this.player.yaw) * info.direction.z) * Math.min(1, 0.35 + info.amount / 60));
    if (info.attacker && info.attacker !== this.player) {
      this.damageIndicators.push({ id: this.dmgId++, angle: Math.atan2(info.attacker.position.x - this.player.position.x, info.attacker.position.z - this.player.position.z), time: this.time });
    } else if (info.explosive) {
      this.damageIndicators.push({ id: this.dmgId++, angle: Math.atan2(-info.direction.x, -info.direction.z), time: this.time });
    }
    if (this.damageIndicators.length > 6) this.damageIndicators.shift();
  }

  onPlayerDeath(info: DamageInfo) {
    const k = info.attacker && info.attacker !== this.player ? info.attacker : null;
    this.deathInfo = { killer: k ? k.name : info.weaponName === 'FALL' ? 'GRAVITY' : 'YOURSELF', weapon: info.weaponName, headshot: info.headshot, time: this.time };
    this.killerRef = k;
    this.spectating = null;
    this.specSnap = true;
    this.respawnIn = this.mode.respawnDelay(this.player);
    this.deathCamFrom.copy(this.camera.position);
    this.weapons.ads = 0;
  }

  noise(pos: THREE.Vector3, radius: number, source: Combatant | null) {
    this.wildlife.scare(pos, radius);
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (b.position.distanceToSquared(pos) < radius * radius) b.hear(pos, source);
    }
  }

  /** A flashbang went off: blind whoever was looking (this machine's player and its bots). */
  private onFlashbang(pos: THREE.Vector3) {
    const R = 22;
    const p = this.player;
    if (p.alive && !this.drone.active) {
      const eye = p.eyePosition(new THREE.Vector3());
      const d = eye.distanceTo(pos);
      if (d < R && this.world.lineOfSight(pos, eye) && !this.grenades.smokeBlocks(pos, eye)) {
        const fwd = p.forward(new THREE.Vector3());
        const facing = fwd.dot(pos.clone().sub(eye).normalize());
        const k = clamp((1 - d / R) * (0.3 + 0.7 * clamp((facing + 0.35) / 1.35, 0, 1)) * 1.25, 0, 1);
        if (k > 0.05) {
          this.flash = Math.max(this.flash, 1);
          this.flashHold = Math.max(this.flashHold, 0.4 + 3.2 * k);
          this.muffleTimer = Math.max(this.muffleTimer, 1 + 3 * k);
          audio.setMuffled(true);
          audio.tinnitus(1 + 3.5 * k, k);
        }
      }
    }
    for (const b of this.bots) {
      if (!b.alive || b.benched) continue;
      const eye = b.eyePosition(new THREE.Vector3());
      const d = eye.distanceTo(pos);
      if (d > R || !this.world.lineOfSight(pos, eye)) continue;
      const face = Math.cos(Math.atan2(-(pos.x - eye.x), -(pos.z - eye.z)) - b.aimYaw);
      const k = (1 - d / R) * (0.35 + 0.65 * clamp((face + 0.35) / 1.35, 0, 1));
      if (k > 0.08) b.blind(0.8 + 4 * k);
    }
  }

  private onExplosion(pos: THREE.Vector3) {
    const d = pos.distanceTo(this.camera.position);
    if (d < 14) buzz('boom');
    if (d < 30) this.player.addShake(clamp(1.4 - d / 22, 0.1, 1.4));
    if (d < 9 && this.player.alive) {
      this.muffleTimer = 2.5 - d * 0.15;
      audio.setMuffled(true);
      this.flash = Math.max(this.flash, 0.6 - d * 0.05);
    }
  }

  finishMatch() {
    if (this.ended) return;
    const r = this.mode.result!;
    this.ended = true;
    const all = this._combatants.filter((c) => c.team === r.winner || r.winner === 'draw');
    const mvp = [...(all.length ? all : this._combatants)].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0];
    this.endStats = {
      result: r,
      playerWon: r.playerWon ?? r.winner === this.player.team,
      kills: this.player.kills,
      deaths: this.player.deaths,
      headshots: this.stats.headshots,
      accuracy: this.stats.shots ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0,
      damage: Math.round(this.stats.damage),
      mvp: mvp ? mvp.name : '-',
    };
    audio.stopAmbience();
    audio.setMuffled(false);
    this.xp += this.endStats.playerWon ? 500 : 150;
    this.endStats.xp = this.xp;
    this.lastRecording = this.recorder.stop();
    this.endStats.award = bankMatch(this.xp, this.endStats.playerWon, this.mode.info.id);
    const wave = (this.mode as { wave?: number }).wave;
    if (!this.missionId) void matchFinished({
      kills: this.endStats.kills,
      deaths: this.endStats.deaths,
      headshots: this.endStats.headshots,
      won: this.endStats.playerWon,
      xp: this.xp,
      wave: this.mode.info.id === 'survival' && typeof wave === 'number' ? wave : null,
    });
    if (this.finalKill) {
      // slow-motion final kill cam, then the end screen
      this.timeScale = 0.22;
      this.centerMessage = { text: 'FINAL KILL', sub: '', time: this.time };
    }
    this.session?.end(r, this.finalKill ? this.finalKill.pos : null);
    this.onMatchEnd?.(this.endStats);
  }

  // ------------------------------------------------------------------ quality / resize
  /** Full-detail range for scanned props: shorter on phones and lower presets. */
  private applyLodDistance() {
    if (!this.lod) return;
    const q = qualityFor(settings.get().quality);
    this.lod.distance = (IS_TOUCH ? 24 : 30) * q.lodBias;
  }

  applyQuality() {
    this.applyLodDistance();
    const q = qualityFor(settings.get().quality);
    this.atmosphere?.applyQuality(q, this.engine.renderer);
    this.weather?.reapplyFog();
    this.vm.setShadows(!IS_TOUCH && q.shadows && q.shadowMapSize >= 2048, 1024);
    this.fx.particleScale = q.particlesScale;
    this.camera.far = q.drawDistance;
    this.camera.updateProjectionMatrix();
    assets.setAnisotropy(q.anisotropy);
  }

  private resTimer = 0;
  private resGood = 0;
  private resWarm = 0;
  private probe: { n: number; fps: number; scale: number } | null = null;
  private probeWait = 10;
  private capped = 0;
  /**
   * Dynamic resolution: render fewer pixels when the frame rate drops below the target,
   * creep back up when there is headroom. Pixel cost grows with the square of the scale.
   */
  private tuneResolution() {
    const e = this.engine;
    // skip the first seconds after loading (shader compiles cause spikes)
    if (!settings.get().dynamicRes || ++this.resWarm < 6) return;
    // phones run the browser at 60 Hz: hold ~45 there rather than trading sharpness for the last frames
    const target = IS_TOUCH ? 45 : 55;
    this.resTimer++;
    if (this.probe && ++this.probe.n >= 5) {
      // full sharpness for a moment: no slower than before means the pixels were never the problem
      if (this.fps >= this.probe.fps - 2) this.capped = this.fps;
      else e.setDynScale(this.probe.scale);
      this.probe = null;
      this.resTimer = 0;
    }
    if (this.probe) return;
    if (this.capped) {
      // still at the cap (or better): nothing to gain. Clearly below it: the pixels matter after all
      if (this.fps >= this.capped - 4 && this.fps < target - 5) return;
      this.capped = 0;
      this.probeWait = 240;
    }
    this.probeWait--;
    // A battery saver holds the browser at 30 frames whatever we draw; fewer pixels would only blur it
    if (IS_TOUCH && e.dynScale <= MIN_DYN_SCALE && this.fps >= 26 && this.fps <= 31 && this.probeWait <= 0) {
      this.probe = { n: 0, fps: this.fps, scale: e.dynScale };
      this.probeWait = 120;
      e.setDynScale(1);
      return;
    }
    if (this.fps < target - 5 && this.resTimer >= 2) {
      this.resTimer = 0;
      this.resGood = 0;
      const f = Math.sqrt(Math.max(0.2, this.fps / target));
      e.setDynScale(Math.max(e.dynScale * f, e.dynScale - 0.1));
    } else if (this.fps >= target + 2) {
      if (++this.resGood >= 6 && e.dynScale < 1) {
        this.resGood = 0;
        e.setDynScale(e.dynScale + 0.05);
      }
    } else this.resGood = 0;
  }

  private onResize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vm.setAspect(w / h);
    this.fx.setViewportHeight(h * this.engine.renderer.getPixelRatio());
  }

  // ------------------------------------------------------------------ frame
  update(dtRaw: number) {
    if (this.finalKill) {
      this.finalKill.t += Math.min(dtRaw, 0.05);
      this.timeScale = this.finalKill.t < 2.6 ? 0.22 : damp(this.timeScale, 1, 2, dtRaw);
    }
    const dt = Math.min(dtRaw, 0.05) * this.timeScale;
    SoldierModel.setView(this.camera);
    // measured with the wall clock: dtRaw is capped, which would hide frame rates under 10
    const nowMs = performance.now();
    if (!this.fpsStart) this.fpsStart = nowMs;
    this.fpsFrames++;
    this.fpsAcc = (nowMs - this.fpsStart) / 1000;
    if (this.fpsAcc > 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsStart = nowMs;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      this.tuneResolution();
    }
    this.time += dt;
    const s = settings.get();
    const input = this.input;
    const active = !this.ended;

    // --- match clock
    const client = this.session?.role === 'client';
    if (active && !client) {
      this.mode.update(dt);
      if (this.mode.ended) this.finishMatch();
    } else this.mode.clientTick(dt);
    const takeInput = active && this.acceptInput;

    // --- player
    const p = this.player;
    if (p.alive && takeInput && input.justPressed('KeyX') && this.mode.allowStreaks !== false) {
      if (this.drone.active) this.drone.recall();
      else if (this.drone.launch(p.eyePosition(new THREE.Vector3()), p.yaw)) this.weapons.ads = 0;
    }
    if (!p.alive && this.drone.active) this.drone.recall();
    const flying = this.drone.update(dt, p.alive && takeInput ? input : null, s.sensitivity, this.combatants.filter((c) => c.team !== p.team));
    if (p.alive && takeInput && !flying) {
      const zoomNow = this.zoom();
      const aiming = this.weapons.ads > 0.5;
      const adsSens = aiming ? s.adsSensitivity / Math.pow(zoomNow, 0.6) : 1;
      const assist = IS_TOUCH ? s.touchSensitivity * this.touchAim.assist(this, input, dt, s.aimAssist, zoomNow) : 1;
      p.look(input.mouseDX, input.mouseDY, (IS_TOUCH ? 1 : s.sensitivity) * adsSens * assist, s.invertY);
      gyro.take(this.tilt);
      if (IS_TOUCH && s.gyro && (aiming || !s.gyroAdsOnly)) {
        const k = (s.gyroSensitivity * (aiming ? 1 / Math.pow(zoomNow, 0.6) : 1)) / 0.0022;
        p.look(-this.tilt.yaw * k, -this.tilt.pitch * k, 1, false);
      }
    }
    input.autoFire = IS_TOUCH && s.autoFire && p.alive && takeInput && !flying && this.touchAim.trigger(this, dt, !!this.aimTarget && this.aimTarget.alive && this.aimTarget.team !== p.team && this.time - this.aimTargetTime < 0.1);
    this.updateTakedown(dt);
    const move = p.update(dt, p.alive && takeInput && !flying ? input : null);
    this.weapons.update(dt, p.alive && takeInput && !flying ? input : null, move);
    if (flying) this.vm.forceHide();
    this.vm.hidden ||= !!this.finalKill || !!this.film;
    // a quick tap counts for a moment, so that neither a slow frame nor the network misses it
    if (takeInput && input.justPressed('KeyF')) this.interactUntil = this.time + 0.15;
    this.interactHeld = p.alive && takeInput && (input.keys.has('KeyF') || this.time < this.interactUntil);
    if (active && !client) {
      this.mode.interact(p, this.interactHeld, dt);
      for (const rp of this.session?.remotes.values() ?? []) this.mode.interact(rp, rp.interact, dt);
    }
    this.mode.localPrompt(this.interactHeld, dt);
    if (p.alive && takeInput) {
      if (input.justPressed('KeyN')) this.toggleNvg();
      if (input.justPressed('KeyT') && this.weather) {
        this.weather.toggleFlashlight();
        audio.click(null, 2400, 0.25);
      }
      if (input.justPressed('Digit4')) this.useStreak('uav');
      if (input.justPressed('Digit5')) this.useStreak('airstrike');
      if (input.justPressed('Digit6')) this.useStreak('heli');
    }
    if (p.lastNoiseTime !== this.lastPlayerNoise) {
      this.lastPlayerNoise = p.lastNoiseTime;
      this.noise(p.position, p.noiseLevel * 24, p);
    }

    if (this.film) {
      this.film.update(dt);
    } else if (this.finalKill) {
      this.finalKillCamera(dtRaw);
    } else if (p.alive && flying) {
      p.applyCamera(s.fov, 1);
      this.drone.applyCamera(this.camera);
    } else if (p.alive) {
      p.applyCamera(s.fov, this.zoom());
    } else {
      // a couple of seconds on the killer, then watch a living teammate until the redeploy
      const since = this.time - (this.deathInfo?.time ?? this.time);
      const mates = this.spectateCandidates();
      if (since > 2.2 && mates.length && active) {
        if (!this.spectating || !mates.includes(this.spectating)) this.spectating = mates[0];
        if (takeInput && (input.justClicked(0) || input.justPressed('Space'))) this.spectateNext(1);
        this.spectateCamera(dt);
      } else {
        this.spectating = null;
        this.deathCamera(dt);
      }
      this.respawnIn -= dt;
      if (this.respawnIn <= 0 && active && this.mode.canRespawn(p)) this.spawnPlayer();
    }
    this.camera.updateMatrixWorld();

    // --- bots
    for (const b of this.bots) {
      if (b.benched) continue;
      if (client) {
        b.puppetUpdate(dt);
        continue;
      }
      b.update(dt);
      if (!b.alive && b.respawnTimer <= 0 && active && this.mode.canRespawn(b)) this.spawnBot(b, new Set());
    }
    this.session?.update(dt);
    if (active) this.recorder.update(dt, this.killFeed);

    // --- world systems
    this.ballistics.updateBarrels(dt);
    this.sparks.update(dt, this.camera.position);
    this.info.animate?.(this.time, dt);
    this.wildlife.update(dt, this.camera, this._combatants);
    this.wade(dt);
    this.collapse.update(dt, (x, z, y) => this.world.floorHeight(x, z, 0.05, y));
    this.grenades.update(dt);
    this.rockets.update(dt);
    this.streaks.update(dt);
    if (this.crashAt > 0 && this.time >= this.crashAt && active) {
      this.crashAt = -1;
      const i = Math.floor(Math.random() * this.info.objectives.dom.length);
      const a = Math.random() * Math.PI * 2;
      this.startCrash(i, a);
      this.session?.mapEvent('crash', i, a);
    }
    this.crash.update(dt);
    this.medals.update(dt);
    this.atmosphere.update(dt, this.time, this.camera.position, this.fx);
    this.lod?.update(this.camera.position);
    if (this.weather) {
      this.weather.update(dt, this.camera, (sp) => this.fx.rainSplash(sp));
      p.lit = this.weather.flashlightOn && this.weather.id === 'night';
    }
    this.smokeTimer -= dt;
    for (const sp of this.info.smoke) if (sp.distanceToSquared(this.camera.position) < 150 * 150) this.fx.smokeColumn(sp, dt);
    this.fx.update(dt);
    audio.updateListener(this.camera);
    audio.updateAmbience(dt);
    this.updateMusic(dt);

    // --- post-processing feedback
    const g = this.engine.grade.uniforms;
    this.damagePulse = Math.max(0, this.damagePulse - dt * 1.6);
    g.uDamage.value = Math.max(this.damagePulse, this.suppressed * 0.3);
    if (p.alive && p.health < 38 && active) {
      this.heartIn -= dt;
      if (this.heartIn <= 0) {
        this.heartIn = 0.5 + p.health / 90;
        audio.heartbeat(1 - p.health / 45);
      }
    }
    this.suppressed = Math.max(0, this.suppressed - dt * 0.9);
    g.uLowHealth.value = p.alive ? clamp((40 - p.health) / 40, 0, 1) : 0;
    if (this.flashHold > 0) {
      this.flashHold -= dt;
      this.flash = 1;
    } else this.flash = Math.max(0, this.flash - dt * (this.flash > 0.65 ? 0.35 : 0.5));
    g.uFlash.value = this.flash;
    g.uNvg.value = damp(g.uNvg.value as number, this.nvg && this.nvgAvailable ? 1 : 0, 9, dt);
    this.updateAimTarget();
    g.uSaturation.value = p.alive || this.film ? 1 : damp(g.uSaturation.value as number, 0.35, 2, dt);
    if (this.muffleTimer > 0) {
      this.muffleTimer -= dt;
      if (this.muffleTimer <= 0) audio.setMuffled(false);
    }
    // stale HUD items
    while (this.damageIndicators.length && this.time - this.damageIndicators[0].time > 2.2) this.damageIndicators.shift();
    while (this.damagePopups.length && this.time - this.damagePopups[0].time > 0.9) this.damagePopups.shift();
    while (this.killFeed.length && this.time - this.killFeed[0].time > 7) this.killFeed.shift();
    while (this.medalPopups.length && this.time - this.medalPopups[0].time > 2.6) this.medalPopups.shift();
  }

  /** How hot the fight is, 0..1: rises with shots, hits and wounds and cools down on its own. */
  private fight = 0;
  private lastShots = 0;
  private lastScore = 0;
  private updateMusic(dt: number) {
    if (this.mode.training || this.film) return;
    const p = this.player, near = this.bots.some((b) => b.alive && b.team !== p.team && b.target === p && b.targetVisible && b.position.distanceToSquared(p.position) < 60 * 60);
    if (this.stats.shots > this.lastShots) this.fight += 0.07;
    this.lastShots = this.stats.shots;
    if (p.kills > this.lastScore) this.fight += 0.15;
    this.lastScore = p.kills;
    this.fight += (near ? 0.3 : 0) * dt + this.damagePulse * 0.8 * dt + this.suppressed * 0.6 * dt;
    this.fight = clamp(this.fight - 0.075 * dt, 0, 1);
    const bar = this.mode.topBar(), t = this.mode.timeLeft, closing = Math.max(bar.leftFill, bar.rightFill);
    // the last minute and the last few points never go quiet
    const floor = !this.missionId && (t > 0 && t < 60 ? 0.55 : closing > 0.85 && closing < 1.01 && this.mode.id !== 'survival' ? 0.5 : 0) || (bar.warn ? 0.7 : 0);
    const hurt = p.alive && p.health < 38 ? 0.2 : 0;
    audio.matchMusic(dt, this.ended ? 0 : clamp(Math.max(floor, 0.06 + this.fight * 0.9) + hurt, 0, 1));
  }

  /** Orbit the last victim in slow motion. */
  private finalKillCamera(dtRaw: number) {
    const f = this.finalKill!;
    f.angle += dtRaw * 0.45;
    const c = f.pos.clone().setY(f.pos.y + 1.0);
    const want = c.clone().add(new THREE.Vector3(Math.sin(f.angle) * 4.2, 1.3, Math.cos(f.angle) * 4.2));
    const dir = want.clone().sub(c);
    const len = dir.length();
    dir.divideScalar(len);
    const hit = this.world.raycast(c, dir, len);
    if (hit) want.copy(c).addScaledVector(dir, Math.max(0.6, hit.dist - 0.3));
    this.camera.position.lerp(want, f.t < 0.05 ? 1 : 1 - Math.exp(-6 * dtRaw));
    this.camera.lookAt(c);
    this.camera.fov = settings.get().fov * 0.85;
    this.camera.updateProjectionMatrix();
  }

  /** Current camera zoom factor (ADS / scope). */
  zoom() {
    const w = this.weapons.weapon;
    const a = this.weapons.ads;
    if (w.scope) return this.weapons.scoped ? w.adsZoom : 1 + (1.3 - 1) * a;
    return 1 + (w.adsZoom - 1) * a;
  }

  /** Living teammates, the order they are cycled in. */
  spectateCandidates() {
    return this._combatants.filter((c) => !c.isPlayer && c.alive && c.team === this.player.team && !this.isBenched(c));
  }

  spectateNext(step: number) {
    const mates = this.spectateCandidates();
    if (!mates.length) return;
    const i = this.spectating ? mates.indexOf(this.spectating) : -1;
    this.spectating = mates[(i + step + mates.length) % mates.length];
    this.specSnap = true;
  }

  private specSnap = true;
  private specPos = new THREE.Vector3();
  private specAt = new THREE.Vector3();
  /** Over-the-shoulder camera behind the watched teammate. */
  private spectateCamera(dt: number) {
    const c = this.spectating!;
    const yaw = (c as { yaw?: number }).yaw ?? 0;
    const eye = c.eyePosition(new THREE.Vector3());
    const at = eye.clone().addScaledVector(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), 6);
    const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    let want = eye.clone().addScaledVector(back, 2.8).addScaledVector(right, 0.6).add(new THREE.Vector3(0, 0.45, 0));
    const d = want.clone().sub(eye);
    const len = d.length();
    d.divideScalar(len);
    const hit = this.world.raycast(eye, d, len);
    if (hit) want = eye.clone().addScaledVector(d, Math.max(0.35, hit.dist - 0.25));
    const k = this.specSnap ? 1 : 1 - Math.exp(-9 * dt);
    this.specSnap = false;
    this.specPos.lerp(want, k);
    this.specAt.lerp(at, k);
    if (k === 1) {
      this.specPos.copy(want);
      this.specAt.copy(at);
    }
    this.camera.position.copy(this.specPos);
    this.camera.lookAt(this.specAt);
    this.camera.fov = settings.get().fov;
    this.camera.updateProjectionMatrix();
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
    const rows = this._combatants.filter((c) => !c.dummy && !this.isBenched(c)).map((c) => ({ name: c.name, team: c.team, kills: c.kills, deaths: c.deaths, alive: c.alive, isPlayer: c.isPlayer }));
    rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    return rows;
  }
}

const _aimDir = new THREE.Vector3();

const _splash = new THREE.Vector3();
