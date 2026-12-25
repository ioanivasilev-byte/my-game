import * as THREE from 'three';
import { SoldierModel, type SoldierLook } from '../enemies/SoldierModel';
import type { Combatant, Team } from '../core/types';
import { Store } from '../core/Store';
import { clamp } from '../core/math';

/**
 * Match recording and playback ("theater").
 * While a match runs, every combatant's position, facing, stance and state is sampled ten times a second,
 * and tracers, explosions and kill-feed lines are logged with their time. After the match the recording is
 * played back with stand-in soldier models: scrub, change speed, follow anyone from behind or through their
 * eyes, or orbit around them.
 */

const RATE = 10; // samples per second
const STRIDE = 8; // x, y, z, yaw, crouch, prone, flags, weapon index
const F_ALIVE = 1, F_SPRINT = 2, F_AIM = 4, F_SHOWN = 8;

interface TrackInfo {
  name: string;
  team: Team;
  isPlayer: boolean;
  look: SoldierLook;
  weapon: string;
}

/** What the recorder needs to read from each combatant (players, bots and remote players differ a little). */
export interface Recordable {
  c: Combatant;
  look: SoldierLook;
  weapon: () => string;
  yaw: () => number;
  crouch: () => number;
  prone: () => number;
  sprint: () => boolean;
  aim: () => boolean;
  shown: () => boolean;
}

export interface ReplayFeed {
  killer: string;
  killerTeam: Team | null;
  victim: string;
  victimTeam: Team;
  weapon: string;
  headshot: boolean;
  notice?: boolean;
}

type ReplayEvent =
  | { t: number; k: 'tracer'; a: [number, number, number]; b: [number, number, number] }
  | { t: number; k: 'boom'; a: [number, number, number] }
  | { t: number; k: 'feed'; f: ReplayFeed };

export class Recording {
  readonly tracks: TrackInfo[] = [];
  readonly events: ReplayEvent[] = [];
  private chunks: Float32Array[] = [];
  private filled = 0; // samples written
  private readonly perSample: number;
  private readonly weapons: string[] = [];
  readonly map: string;
  readonly mode: string;

  constructor(
    private readonly src: Recordable[],
    map: string,
    mode: string,
  ) {
    this.map = map;
    this.mode = mode;
    for (const r of src) this.tracks.push({ name: r.c.name, team: r.c.team, isPlayer: r.c.isPlayer, look: r.look, weapon: r.weapon() });
    this.perSample = 1 + src.length * STRIDE;
  }

  get samples() {
    return this.filled;
  }
  get duration() {
    return Math.max(0, (this.filled - 1) / RATE);
  }

  private weaponIndex(id: string) {
    let i = this.weapons.indexOf(id);
    if (i < 0) i = this.weapons.push(id) - 1;
    return i;
  }
  weaponAt(i: number) {
    return this.weapons[i] ?? 'ak';
  }

  /** One snapshot of everybody. */
  sample() {
    const CHUNK = 256;
    const ci = Math.floor(this.filled / CHUNK);
    if (!this.chunks[ci]) this.chunks[ci] = new Float32Array(CHUNK * this.perSample);
    const a = this.chunks[ci];
    let o = (this.filled % CHUNK) * this.perSample;
    a[o++] = this.filled / RATE;
    for (const r of this.src) {
      const p = r.c.position;
      a[o++] = p.x;
      a[o++] = p.y;
      a[o++] = p.z;
      a[o++] = r.yaw();
      a[o++] = r.crouch();
      a[o++] = r.prone();
      a[o++] = (r.c.alive ? F_ALIVE : 0) | (r.sprint() ? F_SPRINT : 0) | (r.aim() ? F_AIM : 0) | (r.shown() ? F_SHOWN : 0);
      a[o++] = this.weaponIndex(r.weapon());
    }
    this.filled++;
  }

  /** Read track `i` at sample `s` into out (length STRIDE). */
  read(s: number, i: number, out: Float32Array) {
    const CHUNK = 256;
    s = clamp(s, 0, this.filled - 1);
    const a = this.chunks[Math.floor(s / CHUNK)];
    const o = (s % CHUNK) * this.perSample + 1 + i * STRIDE;
    for (let k = 0; k < STRIDE; k++) out[k] = a[o + k];
    return out;
  }

  now() {
    return this.filled / RATE;
  }
}

/** Live recorder: owned by the Game for the length of a match. */
export class Recorder {
  rec: Recording | null = null;
  private acc = 0;
  private lastFeed = -1;

  start(src: Recordable[], map: string, mode: string) {
    this.rec = new Recording(src, map, mode);
    this.acc = 0;
    this.lastFeed = -1;
    this.rec.sample();
  }
  stop() {
    const r = this.rec;
    this.rec = null;
    return r;
  }
  update(dt: number, feed: { id: number; killer: string; killerTeam: Team | null; victim: string; victimTeam: Team; weapon: string; headshot: boolean; notice?: boolean }[]) {
    const r = this.rec;
    if (!r) return;
    this.acc += dt;
    while (this.acc >= 1 / RATE) {
      this.acc -= 1 / RATE;
      r.sample();
    }
    for (const f of feed) {
      if (f.id <= this.lastFeed) continue;
      this.lastFeed = f.id;
      r.events.push({ t: r.now(), k: 'feed', f: { killer: f.killer, killerTeam: f.killerTeam, victim: f.victim, victimTeam: f.victimTeam, weapon: f.weapon, headshot: f.headshot, notice: f.notice } });
    }
  }
  tracer(a: THREE.Vector3, b: THREE.Vector3) {
    const r = this.rec;
    if (r && r.events.length < 60000) r.events.push({ t: r.now(), k: 'tracer', a: [a.x, a.y, a.z], b: [b.x, b.y, b.z] });
  }
  explosion(a: THREE.Vector3) {
    const r = this.rec;
    if (r) r.events.push({ t: r.now(), k: 'boom', a: [a.x, a.y, a.z] });
  }
}

export type CamMode = 'follow' | 'eyes' | 'orbit';

export interface ReplayUi {
  open: boolean;
  t: number;
  duration: number;
  playing: boolean;
  speed: number;
  cam: CamMode;
  target: number;
  names: { name: string; team: Team }[];
  feed: (ReplayFeed & { id: number; at: number })[];
}
export const replayUi = new Store<ReplayUi>({ open: false, t: 0, duration: 0, playing: true, speed: 1, cam: 'follow', target: 0, names: [], feed: [] });

export interface ReplayHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  raycast: (from: THREE.Vector3, dir: THREE.Vector3, len: number) => { dist: number } | null;
  ground: (x: number, z: number, y: number) => number;
  tracer: (a: THREE.Vector3, b: THREE.Vector3) => void;
  explosion: (a: THREE.Vector3) => void;
  fov: () => number;
}

/** Playback of a Recording with stand-in models. */
export class ReplayPlayer {
  private models: SoldierModel[] = [];
  private wasAlive: boolean[] = [];
  private shownW: number[] = [];
  private t = 0;
  private evIdx = 0;
  private feedId = 0;
  private buf = new Float32Array(STRIDE);
  private buf2 = new Float32Array(STRIDE);
  private orbitYaw = 0;
  private orbitPitch = 0.35;
  private orbitDist = 5;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private snapCam = true;

  constructor(
    readonly rec: Recording,
    private readonly host: ReplayHost,
  ) {
    rec.tracks.forEach((tr) => {
      const m = new SoldierModel(tr.look, tr.weapon);
      m.ground = host.ground;
      m.root.visible = false;
      host.scene.add(m.root);
      this.models.push(m);
      this.wasAlive.push(true);
      this.shownW.push(-1);
    });
    const me = rec.tracks.findIndex((t) => t.isPlayer);
    replayUi.set({
      open: true,
      t: 0,
      duration: rec.duration,
      playing: true,
      speed: 1,
      cam: 'follow',
      target: me >= 0 ? me : 0,
      names: rec.tracks.map((t) => ({ name: t.name, team: t.team })),
      feed: [],
    });
    this.seek(0);
  }

  dispose() {
    for (const m of this.models) this.host.scene.remove(m.root);
    this.models = [];
    replayUi.set({ open: false, feed: [] });
  }

  /** Jump to a time: models are rebuilt from the samples, effects before it are skipped. */
  seek(t: number) {
    this.t = clamp(t, 0, this.rec.duration);
    this.evIdx = 0;
    while (this.evIdx < this.rec.events.length && this.rec.events[this.evIdx].t < this.t) this.evIdx++;
    // the kill feed shows the last few lines before this moment
    const feed: ReplayUi['feed'] = [];
    for (let i = this.evIdx - 1; i >= 0 && feed.length < 5; i--) {
      const e = this.rec.events[i];
      if (e.k === 'feed' && this.t - e.t < 7) feed.unshift({ ...e.f, id: this.feedId++, at: e.t });
    }
    const s = Math.floor(this.t * RATE);
    this.models.forEach((m, i) => {
      const alive = !!(this.rec.read(s, i, this.buf)[6] & F_ALIVE);
      this.wasAlive[i] = alive;
      // a body that was already down: drop it straight away rather than replaying the fall
      if (!alive) {
        m.revive();
        m.die(new THREE.Vector3(0, 0, 1), 0);
        for (let k = 0; k < 40; k++) m.update(0.05, 0, false, false);
      } else m.revive();
    });
    this.snapCam = true;
    replayUi.set({ t: this.t, feed });
  }

  update(dtRaw: number, look: { dx: number; dy: number; wheel: number }) {
    const ui = replayUi.get();
    const dt = ui.playing ? Math.min(dtRaw, 0.1) * ui.speed : 0;
    const prevT = this.t;
    this.t = Math.min(this.rec.duration, this.t + dt);
    if (this.t >= this.rec.duration && ui.playing) replayUi.set({ playing: false });

    // events that happened in (prevT, t]
    const evs = this.rec.events;
    let feed = ui.feed;
    let feedChanged = false;
    while (this.evIdx < evs.length && evs[this.evIdx].t <= this.t) {
      const e = evs[this.evIdx++];
      if (e.t < prevT - 0.5) continue;
      if (e.k === 'tracer') this.host.tracer(new THREE.Vector3(...e.a), new THREE.Vector3(...e.b));
      else if (e.k === 'boom') this.host.explosion(new THREE.Vector3(...e.a));
      else {
        feed = [...feed, { ...e.f, id: this.feedId++, at: e.t }].slice(-5);
        feedChanged = true;
      }
    }
    const fresh = feed.filter((f) => this.t - f.at < 7);
    if (fresh.length !== feed.length) {
      feed = fresh;
      feedChanged = true;
    }

    // models: interpolate between the two samples around t
    const f = this.t * RATE;
    const s0 = Math.floor(f);
    const s1 = Math.min(s0 + 1, this.rec.samples - 1);
    const u = f - s0;
    SoldierModel.setView(this.host.camera);
    this.models.forEach((m, i) => {
      const a = this.rec.read(s0, i, this.buf);
      const b = this.rec.read(s1, i, this.buf2);
      const flags = a[6];
      const shown = !!(flags & F_SHOWN);
      // through someone's eyes their own body would fill the screen
      m.root.visible = shown && !(ui.cam === 'eyes' && i === ui.target && !!(flags & F_ALIVE));
      if (!shown) return;
      const alive = !!(flags & F_ALIVE);
      const jump = Math.hypot(b[0] - a[0], b[2] - a[2]) > 4; // respawn: don't slide across the map
      const k = jump ? 0 : u;
      const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k;
      let dy = b[3] - a[3];
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      if (alive && !this.wasAlive[i]) m.revive();
      if (!alive && this.wasAlive[i]) m.die(new THREE.Vector3(Math.sin(a[3]), 0, Math.cos(a[3])), 0.12);
      this.wasAlive[i] = alive;
      if (this.shownW[i] !== a[7]) {
        this.shownW[i] = a[7];
        m.setWeapon(this.rec.weaponAt(a[7]));
      }
      m.root.position.set(x, y, z);
      if (alive) m.root.rotation.y = a[3] + dy * k;
      m.crouch = a[4] + (b[4] - a[4]) * k;
      m.prone = a[5] + (b[5] - a[5]) * k;
      const speed = jump || dt === 0 ? 0 : Math.hypot(b[0] - a[0], b[2] - a[2]) * RATE;
      m.update(dt, speed, !!(flags & F_SPRINT), !!(flags & F_AIM));
    });

    this.camera(dtRaw, look);
    if (feedChanged) replayUi.set({ t: this.t, feed });
    else if (Math.abs(ui.t - this.t) > 0.1 || (this.t === this.rec.duration && ui.t !== this.t)) replayUi.set({ t: this.t });
  }

  private camera(dt: number, look: { dx: number; dy: number; wheel: number }) {
    const ui = replayUi.get();
    const m = this.models[ui.target];
    const cam = this.host.camera;
    if (!m) return;
    const root = m.root.position;
    const yaw = m.root.rotation.y;
    const eye = new THREE.Vector3(root.x, root.y + 1.62 - m.crouch * 0.55 - m.prone * 0.9, root.z);
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    let want: THREE.Vector3;
    let at: THREE.Vector3;
    if (ui.cam === 'eyes' && this.wasAlive[ui.target]) {
      want = eye.clone().addScaledVector(fwd, 0.15);
      at = eye.clone().addScaledVector(fwd, 10);
    } else {
      if (ui.cam === 'orbit') {
        this.orbitYaw -= look.dx * 0.005;
        this.orbitPitch = clamp(this.orbitPitch + look.dy * 0.004, -0.2, 1.3);
        this.orbitDist = clamp(this.orbitDist * (1 + look.wheel * 0.001), 2, 30);
      }
      at = eye.clone().setY(eye.y - 0.2);
      const ang = ui.cam === 'orbit' ? this.orbitYaw : yaw;
      const pitch = ui.cam === 'orbit' ? this.orbitPitch : 0.28;
      const dist = ui.cam === 'orbit' ? this.orbitDist : 3.4;
      const off = new THREE.Vector3(Math.sin(ang) * Math.cos(pitch), Math.sin(pitch), Math.cos(ang) * Math.cos(pitch)).multiplyScalar(dist);
      if (ui.cam === 'follow') off.add(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(0.55)); // over the right shoulder
      want = at.clone().add(off);
      // keep the camera out of walls
      const d = want.clone().sub(at);
      const len = d.length();
      d.divideScalar(len);
      const hit = this.host.raycast(at, d, len);
      if (hit) want = at.clone().addScaledVector(d, Math.max(0.4, hit.dist - 0.25));
    }
    const k = this.snapCam ? 1 : 1 - Math.exp(-10 * dt);
    this.snapCam = false;
    this.camPos.lerp(want, k);
    this.camLook.lerp(at, k);
    if (k === 1) {
      this.camPos.copy(want);
      this.camLook.copy(at);
    }
    cam.position.copy(this.camPos);
    cam.lookAt(this.camLook);
    cam.fov = this.host.fov();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /** Change who the camera is on. */
  cycle(step: number) {
    const ui = replayUi.get();
    const n = this.rec.tracks.length;
    let i = ui.target;
    for (let k = 0; k < n; k++) {
      i = (i + step + n) % n;
      if (this.models[i].root.visible) break;
    }
    this.snapCam = true;
    replayUi.set({ target: i });
  }
  setTarget(i: number) {
    this.snapCam = true;
    replayUi.set({ target: i });
  }
  setCam(c: CamMode) {
    if (c === 'orbit') this.orbitYaw = this.models[replayUi.get().target]?.root.rotation.y ?? 0;
    this.snapCam = true;
    replayUi.set({ cam: c });
  }
}
