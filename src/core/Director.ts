import { myOperatorCode } from '../systems/Skins';
import { IS_TOUCH } from './Device';
import { checkLastRun, matchRunning } from './CrashGuard';
import { gyro } from '../player/Gyro';
import { levelInfo, profile } from '../systems/Progression';
import { setEdgeToEdge } from './ScreenEdge';
import { mapInfo } from '../world/Maps';
import { Engine } from './Engine';
import { Input } from './Input';
import { Store } from './Store';
import { settings, qualityFor } from './Settings';
import { Game, type EndStats } from './Game';
import { assets } from '../assets/AssetManager';
import { audio } from '../audio/AudioEngine';
import { gunAssets } from '../weapons/GunAssets';
import { WEAPONS } from '../weapons/WeaponData';
import { MenuScene } from '../ui/MenuScene';
import * as THREE from 'three';
import { net } from '../net/Net';
import { setLobbyStartHandler, endedOnline } from '../net/Lobby';
import { invitedRoom } from '../net/Chat';
import { account, accountsAvailable } from '../net/Account';
import { markSeen, seenBefore } from './FirstVisit';
import { startProgressSync } from '../net/ProgressSync';
import { missionById } from '../systems/campaign/Missions';
import type { MatchConfig } from '../net/Session';

export type Phase = 'loading' | 'ready' | 'intro' | 'welcome' | 'menu' | 'deploying' | 'playing' | 'paused' | 'ended';
export type MenuPage = 'home' | 'play' | 'lobby' | 'operators' | 'armory' | 'settings' | 'leaderboard' | 'training' | 'campaign' | 'exit' | 'closed';

export interface AppState {
  phase: Phase;
  page: MenuPage;
  loadProgress: number;
  loadLabel: string;
  error: string | null;
  end: EndStats | null;
  /** True while waiting for the browser to grant pointer lock after a resume click. */
  locking: boolean;
  /** Name of the map being deployed to / played. */
  mapName: string;
}

export const app = new Store<AppState>({ phase: 'loading', page: 'home', loadProgress: 0, loadLabel: 'Initialising', error: null, end: null, locking: false, mapName: 'ABANDONED CITY' });

/** Owns the engine, the main loop and the transitions between menu and gameplay. */
class DirectorImpl {
  engine!: Engine;
  input!: Input;
  game!: Game;
  menu!: MenuScene;
  private last = 0;
  private started = false;
  private emptyScene = new THREE.Scene();

  async boot(container: HTMLElement) {
    if (this.started) return;
    this.started = true;
    checkLastRun();
    try {
      this.engine = new Engine(container);
      this.input = new Input(this.engine.canvas);
      this.input.onLockChange = (locked) => this.onLockChange(locked);
      const set = (p: number, label: string) => app.set({ loadProgress: p, loadLabel: label });
      await assets.loadAll(this.engine.renderer, (p, label) => set(p * 0.6, label));
      const own = settings.get();
      gunAssets.init(import.meta.env.BASE_URL + 'assets/', this.engine.renderer.capabilities.getMaxAnisotropy());
      await Promise.all([gunAssets.load(own.primary), gunAssets.load(own.secondary)]);
      this.game = new Game(this.engine, this.input);
      await this.game.build((p, label) => set(0.6 + p * 0.38, label));
      this.game.onMatchEnd = (s) => this.onMatchEnd(s);
      this.menu = new MenuScene();
      const s = settings.get();
      this.menu.setOperator(myOperatorCode(), s.primary);
      this.engine.onResize.push((w, h) => this.menu.setAspect(w / h));
      this.menu.setAspect(this.engine.width / this.engine.height);
      this.engine.renderer.compile(this.menu.scene, this.menu.camera);
      set(1, 'Ready');
      app.set({ phase: 'ready' });
      void gunAssets.loadQuietly(Object.keys(WEAPONS));
      this.useMenuPipeline();
      let prevQuality = s.quality;
      let prevSaver = s.memorySaver;
      let prevDyn = s.dynamicRes;
      let prevScale = s.renderScale;
      let prevView = this.engine.width;
      settings.subscribe(() => {
        const ns = settings.get();
        if (ns.quality !== prevQuality || ns.memorySaver !== prevSaver) {
          prevQuality = ns.quality;
          prevSaver = ns.memorySaver;
          this.engine.applyQuality(qualityFor(ns.quality));
          this.game.applyQuality();
        }
        this.engine.updateSharpen();
        if (ns.dynamicRes !== prevDyn || ns.renderScale !== prevScale || this.engine.width !== prevView) {
          prevView = this.engine.width;
          prevDyn = ns.dynamicRes;
          prevScale = ns.renderScale;
          this.engine.resize();
        }
        this.menu.setOperator(myOperatorCode(), ns.primary);
      });
      if (accountsAvailable) startProgressSync();
      setLobbyStartHandler((cfg) => this.deploy(cfg));
      net.onClosed = (reason) => this.onRoomClosed(reason);
      if (import.meta.env.DEV) Object.assign(window, { __blackout: this, __settings: settings });
      this.last = performance.now();
      requestAnimationFrame(this.frame);
    } catch (e) {
      console.error(e);
      app.set({ error: e instanceof Error ? e.message : String(e) });
    }
  }

  /** First user gesture after loading: unlock audio and enter the menu. */
  enterMenu() {
    audio.init();
    audio.playMenuMusic();
    // iPhones ask for motion access again on every visit, and only inside a tap
    if (IS_TOUCH && settings.get().gyro) void gyro.enable();
    if (!seenBefore && !invitedRoom) void this.playIntro();
    else this.toMenu();
  }

  toMenu() {
    app.set({ phase: 'menu', page: invitedRoom ? 'play' : 'home' });
  }

  /** The film of the first visit; also from SETTINGS. */
  async playIntro() {
    if (this.deploying) return;
    markSeen();
    this.deploying = this.filming = true;
    app.set({ phase: 'deploying', mapName: mapInfo('city').name });
    try {
      await this.game.loadMap('city');
    } catch (e) {
      console.error(e);
      this.deploying = this.filming = false;
      return this.toMenu();
    }
    this.deploying = this.filming = false;
    matchRunning(true);
    this.useGamePipeline();
    this.wholeScreen(true);
    this.game.startFilm(() => this.endIntro());
    this.game.update(0.016);
    app.set({ phase: 'intro' });
  }

  private wholeScreen(on: boolean) {
    if (!setEdgeToEdge(on)) return;
    this.engine.resize();
    // the interface measures itself again
    window.dispatchEvent(new Event('resize'));
  }

  endIntro() {
    if (app.get().phase !== 'intro') return;
    this.game.stopFilm();
    this.wholeScreen(false);
    audio.stopAmbience();
    this.useMenuPipeline();
    if (accountsAvailable && !account.get().token) app.set({ phase: 'welcome' });
    else this.firstSteps();
  }

  /** A new player goes straight from the film and the account to the basic training, once. */
  private newcomer = !seenBefore;
  firstSteps() {
    const go = this.newcomer && !settings.get().trained && levelInfo(profile.get().xp).level <= 1;
    this.newcomer = false;
    if (go) void this.deploy(null, 'tutorial');
    else this.toMenu();
  }

  /** The sign-in screen, for guests who change their mind. */
  signIn() {
    app.set({ phase: 'welcome' });
  }

  private useMenuPipeline() {
    matchRunning(false);
    this.engine.setupPipeline(this.menu.scene, this.menu.camera, this.emptyScene, this.menu.camera);
  }

  private useGamePipeline() {
    this.engine.setupPipeline(this.game.scene, this.game.camera, this.game.vm.scene, this.game.vm.camera);
  }

  /** PLAY / RESTART: start a fresh match (offline, or the online match the host started). */
  private deploying = false;
  /** What the running session is, so RESTART repeats it. */
  training: 'range' | 'tutorial' | null = null;
  restart() {
    return this.deploy(null, this.training, this.mission);
  }
  mission: string | null = null;
  playMission(id: string) {
    return this.deploy(null, null, id);
  }
  async deploy(online: MatchConfig | null = null, training: 'range' | 'tutorial' | null = null, mission: string | null = null) {
    if (this.deploying) return;
    this.training = training;
    this.mission = mission;
    this.deploying = true;
    audio.init();
    audio.stopMenuMusic();
    const map = mapInfo(training ? 'range' : missionById(mission)?.map ?? (online?.map ?? settings.get().map));
    app.set({ phase: 'deploying', end: null, mapName: map.name });
    try {
      await this.game.loadMap(map.id);
    } catch (e) {
      console.error(e);
    } finally {
      this.deploying = false;
    }
    matchRunning(true);
    this.useGamePipeline();
    this.game.startMatch(online, training, false, mission);
    // render one frame immediately so the deploy screen fades into the world
    this.game.update(0.016);
    this.input.enabled = true;
    this.input.requestLock();
    window.setTimeout(() => {
      if (app.get().phase === 'deploying') app.set({ phase: this.input.locked ? 'playing' : 'paused' });
    }, 1800);
  }

  resume() {
    if (app.get().phase !== 'paused') return;
    app.set({ locking: true });
    this.input.enabled = true;
    this.input.requestLock();
    window.setTimeout(() => app.set({ locking: false }), 1500);
  }

  pause() {
    if (app.get().phase !== 'playing') return;
    app.set({ phase: 'paused' });
    this.input.exitLock();
    audio.setMuffled(true);
  }

  /** Loading the film's city must not show the HUD of a match. */
  filming = false;
  get online() {
    return !!this.game?.session;
  }

  /** Leave the current match. Online: also leaves the room (the host closes it for everyone). */
  quitToMenu() {
    this.game.stopReplay();
    if (this.game.session) {
      this.game.session.dispose();
      this.game.session = null;
      net.leave();
    }
    this.input.enabled = false;
    this.input.exitLock();
    audio.stopAmbience();
    audio.setMuffled(false);
    audio.playMenuMusic();
    this.useMenuPipeline();
    app.set({ phase: 'menu', page: 'home', end: null });
  }

  /** Online: back to the room after a match (the room stays open). */
  returnToLobby() {
    this.game.stopReplay();
    this.game.session?.dispose();
    this.game.session = null;
    endedOnline();
    this.input.enabled = false;
    this.input.exitLock();
    audio.stopAmbience();
    audio.setMuffled(false);
    audio.playMenuMusic();
    this.useMenuPipeline();
    app.set({ phase: 'menu', page: 'lobby', end: null });
  }

  private onRoomClosed(reason: string) {
    const ph = app.get().phase;
    if (ph !== 'menu' && ph !== 'intro' && ph !== 'welcome' && ph !== 'loading' && ph !== 'ready') {
      this.quitToMenu();
      app.set({ page: 'play' });
    } else if (app.get().page === 'lobby') app.set({ page: 'play' });
    if (reason) net.state.set({ error: reason });
  }

  private onLockChange(locked: boolean) {
    const ph = app.get().phase;
    if (locked) {
      if (ph === 'paused' || ph === 'deploying') {
        app.set({ phase: 'playing', locking: false });
        audio.setMuffled(false);
      }
    } else if (ph === 'playing') {
      app.set({ phase: 'paused' });
      audio.setMuffled(true);
    }
  }

  private onMatchEnd(s: EndStats) {
    this.input.enabled = false;
    // the room takes newcomers again; they wait there for the next match
    if (this.game.session) endedOnline();
    // let the final kill play out for a moment before the end screen
    window.setTimeout(() => {
      this.input.exitLock();
      app.set({ phase: 'ended', end: s });
    }, this.game.finalKill ? 3400 : 1600);
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const cap = settings.get().fpsCap;
    // a little slack: display frames never land exactly on the interval
    if (cap && now - this.last < 1000 / cap - 4) return;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const ph = app.get().phase;
    if (this.deploying) {
      // map is (re)building: keep the deploy overlay up, no simulation yet
    } else if (this.game.replay) {
      // watching the last match; an online room keeps its own simulation going underneath
      if (this.game.session) this.game.update(dt);
      this.game.updateReplay(dt);
      this.game.render();
    } else if (ph === 'intro') {
      this.game.update(dt);
      if (app.get().phase === 'intro') this.game.render();
    } else if (ph === 'playing' || ph === 'deploying' || (ph === 'ended' && this.game.ended)) {
      this.game.acceptInput = true;
      if (ph !== 'ended' || this.game.session) this.game.update(dt);
      this.game.render();
    } else if (ph === 'paused' && this.game.session) {
      // online matches keep running behind the pause menu
      this.game.acceptInput = false;
      this.game.update(dt);
      this.game.render();
    } else if (ph === 'paused') {
      // frozen frame behind the pause menu
      this.game.render();
    } else {
      this.menu.update(dt);
      this.engine.bloom = this.menu.glow;
      this.engine.renderGame(now / 1000);
    }
    this.input.endFrame();
  };
}

export const director = new DirectorImpl();

// The game owns WebGL state and long-lived loops: always do a full reload on hot updates.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
