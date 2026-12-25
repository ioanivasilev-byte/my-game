import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Bot } from '../enemies/Bot';
import { Store } from '../core/Store';

/** Caption on the screen, and how black the picture is between shots. */
export const filmUi = new Store<{ title: string; sub: string; logo: boolean; shot: number }>({ title: '', sub: '', logo: false, shot: -1 });

interface Shot {
  len: number;
  title?: string;
  sub?: string;
  logo?: boolean;
  start?: (f: IntroFilm) => void;
  move: (f: IntroFilm, k: number, dt: number) => void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ease = (k: number) => k * k * (3 - 2 * k);
const fly = (from: THREE.Vector3, to: THREE.Vector3, at0: THREE.Vector3, at1: THREE.Vector3, fov = 55): Shot['move'] => (f, k) =>
  f.look(from.clone().lerp(to, k * 0.6 + ease(k) * 0.4), at0.clone().lerp(at1, ease(k)), fov);

/**
 * The film of the first visit. A real match between the two teams runs underneath; only the camera is directed.
 * Two aerial passes, soldiers up close, the helicopter coming down, and the city from above with the title.
 */
const SHOTS: Shot[] = [
  { len: 5.5, title: 'THE CITY WENT DARK', sub: 'NOBODY CAME TO TURN IT BACK ON', move: fly(V(-104, 44, 58), V(-46, 30, 34), V(-20, 4, 0), V(20, 2, -4)) },
  { len: 4.5, title: 'TWO TEAMS', sub: 'ONE CITY LEFT TO TAKE', start: (f) => f.pick('blue'), move: (f, _k, dt) => f.follow(dt) },
  { len: 4, start: (f) => f.pickSide('red'), move: (f, k) => f.watch(k) },
  { len: 4.5, title: 'CLOSE THE DISTANCE', sub: 'STREETS · ROOFTOPS · UNDERGROUND', start: (f) => (f.pick('red'), f.crash()), move: (f, _k, dt) => f.follow(dt) },
  { len: 9, title: 'NOTHING STAYS STANDING', start: (f) => f.crashCam(), move: (f, k) => f.wreck(k) },
  { len: 4, start: (f) => f.pickSide('blue'), move: (f, k) => f.watch(k) },
  { len: 7, logo: true, move: fly(V(34, 16, 26), V(92, 62, 66), V(0, 4, 0), V(-30, 6, -10), 58) },
];

export class IntroFilm {
  private i = -1;
  private t = 0;
  private hero: Bot | null = null;
  private pos = new THREE.Vector3();
  private at = new THREE.Vector3();
  private snap = true;
  private site = new THREE.Vector3();
  private slide = new THREE.Vector3();

  constructor(
    private readonly g: Game,
    private readonly done: () => void,
  ) {
    // both teams start within sight of each other around the crossing instead of at their bases
    const spots = { blue: V(-24, 0, 0), red: V(18, 0, 0) };
    let n = 0;
    for (const b of g.bots) {
      if (b.benched) continue;
      const c = spots[b.team];
      const node = g.nav.nearest(V(c.x + ((n * 7) % 11) - 5, 0, ((n * 5) % 13) - 6), 10);
      if (node) b.position.set(node.x, node.y, node.z);
      n++;
    }
  }

  update(dt: number) {
    this.t += dt;
    if (this.i < 0 || this.t >= SHOTS[this.i].len) {
      if (this.i + 1 >= SHOTS.length) return this.done();
      this.i++;
      this.t = 0;
      this.snap = true;
      const s = SHOTS[this.i];
      s.start?.(this);
      filmUi.set({ title: s.title ?? '', sub: s.sub ?? '', logo: !!s.logo, shot: this.i });
    }
    SHOTS[this.i].move(this, this.t / SHOTS[this.i].len, dt);
  }

  look(from: THREE.Vector3, at: THREE.Vector3, fov: number) {
    const c = this.g.camera;
    c.position.copy(from);
    c.lookAt(at);
    c.fov = fov;
    c.updateProjectionMatrix();
  }

  /** Somebody worth watching: shooting now if possible. */
  pick(team: Bot['team']) {
    const all = this.g.bots.filter((b) => !b.benched && b.alive), own = all.filter((b) => b.team === team && b !== this.hero);
    const list = own.length ? own : all;
    this.hero = list.find((b) => (this.g.firingUntil.get(b) ?? 0) > this.g.time) ?? list[0] ?? null;
    this.snap = true;
  }

  private clear(from: THREE.Vector3, dir: THREE.Vector3, len: number) {
    const hit = this.g.world.raycast(from, dir.clone().normalize(), len);
    return hit ? Math.max(0, hit.dist - 0.3) : len;
  }

  /** Behind the shoulder. */
  follow(dt: number) {
    if (!this.hero?.alive && this.t < 3.2) this.pick(this.hero?.team ?? 'blue');
    const b = this.hero;
    if (b?.alive) {
      const fwd = V(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), right = V(Math.cos(b.yaw), 0, -Math.sin(b.yaw));
      const eye = b.eyePosition(new THREE.Vector3()), off = fwd.clone().multiplyScalar(-1.9).addScaledVector(right, 0.62).add(V(0, 0.22, 0));
      const want = eye.clone().addScaledVector(off.clone().normalize(), Math.max(0.5, this.clear(eye, off, off.length() + 0.3) - 0.05)), at = eye.addScaledVector(fwd, 9);
      const k = this.snap ? 1 : 1 - Math.exp(-6 * dt);
      this.snap = false;
      this.pos.lerp(want, k);
      this.at.lerp(at, k);
    }
    this.look(this.pos, this.at, 58);
  }

  /** A camera standing in front of a soldier, chosen where nothing is in the way. */
  pickSide(team: Bot['team']) {
    this.pick(team);
    const b = this.hero;
    if (!b) return;
    const eye = b.eyePosition(new THREE.Vector3());
    let best = 0;
    for (const a of [0.55, -0.55, 0.95, -0.95, 1.5, -1.5]) {
      const d = V(-Math.sin(b.yaw + a), -0.05, -Math.cos(b.yaw + a)), free = Math.min(3.8, this.clear(eye, d, 4.2));
      if (free > best + 0.2) {
        best = free;
        this.pos.copy(eye).addScaledVector(d, free);
        this.slide.set(-d.z, 0, d.x).multiplyScalar(0.5);
      }
    }
    this.at.copy(eye);
  }
  watch(k: number) {
    if (this.hero?.alive) this.at.lerp(this.hero.eyePosition(new THREE.Vector3()).add(V(0, -0.25, 0)), 0.12);
    this.look(this.pos.clone().addScaledVector(this.slide, k), this.at, 48);
  }

  /** The helicopter goes down at the open site nearest to the middle of the map. */
  crash() {
    const dom = this.g.info.objectives.dom;
    let i = 0;
    dom.forEach((p, j) => p.length() < dom[i].length() && (i = j));
    this.g.startCrash(i, 0.9);
    this.site.copy(this.g.crash.site);
  }
  crashCam() {
    const c = this.site.clone().add(V(0, 1.6, 0));
    let best = -1;
    for (let a = 0; a < 6.28; a += 0.4) {
      const d = V(Math.sin(a), 0.16, Math.cos(a)), free = this.clear(c, d, 30) - Math.abs(Math.sin((a - 0.9 - Math.PI * 0.8) / 2)) * 9;
      if (free > best) {
        best = free;
        this.pos.copy(c).addScaledVector(d, Math.min(26, this.clear(c, d, 30)));
      }
    }
    this.at.copy(this.g.crash.place(new THREE.Vector3()));
  }
  wreck(k: number) {
    this.at.lerp(this.g.crash.place(new THREE.Vector3()), 0.14);
    this.look(this.pos.clone().add(V(0, k * 2, 0)), this.at, 62);
  }
}
