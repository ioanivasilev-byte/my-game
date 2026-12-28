import * as THREE from 'three';
import { audio } from '../audio/AudioEngine';
import { Rng } from '../core/math';
import type { Combatant } from '../core/types';
import { hasAnimal, Herd, loadAnimals, type Clip, type SpeciesId } from '../world/Animals';
import type { CollisionWorld } from '../world/CollisionWorld';
import type { MapId } from '../world/Maps';
import type { NavGraph, NavNode } from '../world/NavGraph';

type Beast = 'goat' | 'cow' | 'chicken';
type Bird = 'pigeon' | 'crow' | 'gull';
interface Group {
  kind: Beast | Bird;
  n: number;
  /** Where they live; birds without it settle on any open ground. */
  at?: [number, number];
  /** How far from there they wander. */
  roam?: number;
}

const LIFE: Partial<Record<MapId, Group[]>> = {
  city: [{ kind: 'pigeon', n: 9, at: [18, 37], roam: 7 }, { kind: 'crow', n: 6 }],
  depot: [{ kind: 'pigeon', n: 7 }, { kind: 'crow', n: 5 }],
  port: [{ kind: 'gull', n: 7 }, { kind: 'pigeon', n: 6 }],
  airport: [{ kind: 'crow', n: 8 }],
  winter: [{ kind: 'crow', n: 7 }],
  metro: [{ kind: 'pigeon', n: 5 }],
  medina: [{ kind: 'pigeon', n: 9, at: [0, 4], roam: 9 }, { kind: 'pigeon', n: 6 }, { kind: 'chicken', n: 6, at: [-30, 20], roam: 8 }, { kind: 'goat', n: 4, at: [34, -26], roam: 9 }, { kind: 'goat', n: 3, at: [-4, 32], roam: 9 }],
  pass: [{ kind: 'goat', n: 6, at: [-20, 10], roam: 12 }, { kind: 'goat', n: 5, at: [24, -4], roam: 11 }, { kind: 'goat', n: 4, at: [-24, -20], roam: 9 }, { kind: 'cow', n: 4, at: [38, 14], roam: 11 }, { kind: 'chicken', n: 7, at: [-44, -6], roam: 7 }, { kind: 'crow', n: 6 }],
  valley: [{ kind: 'chicken', n: 9, at: [-31, -26], roam: 8 }, { kind: 'chicken', n: 6, at: [34, 14], roam: 7 }, { kind: 'cow', n: 5, at: [40, 20], roam: 14 }, { kind: 'cow', n: 4, at: [-28, 22], roam: 12 }, { kind: 'goat', n: 5, at: [12, -24], roam: 12 }, { kind: 'goat', n: 4, at: [-8, 16], roam: 11 }, { kind: 'crow', n: 7 }],
};

const SPEED = { goat: { walk: 0.62, run: 4.6 }, cow: { walk: 0.7, run: 3.4 }, chicken: { walk: 0.32, run: 2.7 }, pigeon: { walk: 0.22, run: 0.9 }, crow: { walk: 0, run: 0 }, gull: { walk: 0, run: 0 } };
const SIZE = { goat: 1, cow: 1, chicken: 1, pigeon: 1, crow: 1, gull: 1 };
const COATS = [0x4a2f1e, 0x2a211d, 0x8a5a34, 0x6b6460, 0xa98560, 0x3a2a22];
const FEATHERS = { chicken: [0xffffff, 0xe8c8a8, 0xffe9d0, 0x9a7a68], pigeon: [0xffffff, 0xd8dce4, 0xc8b8b0, 0xaab0ba] };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), tmp = V(), tmp2 = V(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Critter {
  g: Group;
  i: number;
  herd: Herd;
  air: Herd | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  home: THREE.Vector3;
  yaw: number;
  pitch: number;
  bank: number;
  size: number;
  state: 'calm' | 'walk' | 'flee' | 'wait' | 'takeoff' | 'fly' | 'land' | 'touch';
  t: number;
  clip: Clip;
  name: string;
  ct: number;
  rate: number;
  prev: Clip | null;
  pt: number;
  mix: number;
  path: THREE.Vector3[];
  spot: THREE.Vector3;
  gate: THREE.Vector3;
  turn: number;
  high: number;
  noise: number;
  /** Seconds for which distant shots no longer frighten it. */
  used: number;
}

/** Birds, goats, cows and hens: they feed and wander, and run or fly from shots and from people. They cannot be hurt. */
export class Wildlife {
  readonly root = new THREE.Group();
  private all: Critter[] = [];
  private herds: Herd[] = [];
  private open: NavNode[] = [];
  private rng = new Rng(77);
  private world!: CollisionWorld;
  private nav!: NavGraph;
  private calls = 0;

  constructor() {
    this.root.name = 'wildlife';
  }

  static load(id: MapId) {
    const s = new Set<SpeciesId>();
    for (const g of LIFE[id] ?? []) {
      s.add(g.kind);
      if (g.kind === 'pigeon') s.add('pigeonfly');
    }
    return loadAnimals([...s]);
  }

  clear() {
    for (const h of this.herds) h.dispose();
    this.root.clear();
    this.herds = [];
    this.all = [];
    this.open = [];
  }

  build(id: MapId, world: CollisionWorld, nav: NavGraph) {
    this.clear();
    this.world = world;
    this.nav = nav;
    const r = (this.rng = new Rng(77));
    // ground under the open sky
    for (const n of nav.nodes) if ((n.id * 7) % 5 === 0 && n.links.length > 5 && !n.cover.length && !this.wet(n) && !world.raycast(tmp.set(n.x, n.y + 0.6, n.z), UP, 40)) this.open.push(n);
    for (const g of LIFE[id] ?? []) {
      if (!hasAnimal(g.kind) || (g.kind === 'pigeon' && !hasAnimal('pigeonfly'))) continue;
      const home = g.at ? nav.nearest(V(g.at[0], world.floorHeight(g.at[0], g.at[1], 0.1, 60), g.at[1]), 12) : this.open.length ? r.pick(this.open) : null;
      if (!home) continue;
      const tint = (): THREE.Color => {
        const c = new THREE.Color(0xffffff);
        if (g.kind === 'goat') c.set(r.pick(COATS));
        else if (g.kind === 'chicken' || g.kind === 'pigeon') c.set(r.pick(FEATHERS[g.kind]));
        else if (g.kind === 'cow') c.set(0xcfcac2);
        else if (g.kind === 'crow') c.set(0xa2a2aa);
        return c;
      };
      const tints = Array.from({ length: g.n }, tint);
      const herd = new Herd(g.kind, g.n, (i) => tints[i]), air = g.kind === 'pigeon' ? new Herd('pigeonfly', g.n, () => new THREE.Color(0xf0f0f4)) : null;
      this.herds.push(herd);
      if (air) this.herds.push(air);
      for (let i = 0; i < g.n; i++) {
        const h = V(home.x, home.y, home.z), first = g.kind === 'gull' ? 'glide' : 'idle';
        const c: Critter = { g, i, herd, air, pos: h.clone(), vel: V(), home: h, yaw: r.range(0, 6.28), pitch: 0, bank: 0, size: SIZE[g.kind] * r.range(0.9, 1.1), state: 'calm', t: r.range(1, 8), clip: herd.model.clips[first], name: first, ct: r.range(0, 9), rate: r.range(0.9, 1.1), prev: null, pt: 0, mix: 1, path: [], spot: V(), gate: V(), turn: r.next() < 0.5 ? -1 : 1, high: r.range(11, 19), noise: r.range(4, 20), used: 0 };
        const at = this.near(h, g.roam ?? 6);
        if (at) c.pos.copy(at);
        if (g.kind === 'gull') {
          c.state = 'fly';
          c.t = Infinity;
          c.pos.set(h.x + r.range(-25, 25), h.y + 14 + r.range(0, 10), h.z + r.range(-25, 25));
          c.vel.set(r.range(-6, 6), 0, r.range(-6, 6));
          c.high = r.range(13, 24);
        }
        this.all.push(c);
      }
    }
    for (const h of this.herds) this.root.add(h.root);
  }

  /** Not in the river. */
  private wet(n: NavNode) {
    const T = this.world.terrain;
    return !!T && T.depth(n.x, n.z) > 0.02 && n.y < T.h(n.x, n.z) + 0.3;
  }

  /** A free place near a point, on the open ground and not on top of another animal. */
  private near(p: THREE.Vector3, roam: number) {
    const got: NavNode[] = [];
    this.nav.within(p, roam, (n) => {
      if (n.links.length > 5 && Math.abs(n.y - p.y) < 4 && !this.wet(n) && !this.all.some((c) => c.pos.distanceToSquared(tmp.set(n.x, n.y, n.z)) < (c.g.kind === 'cow' ? 9 : 1.2))) got.push(n);
    });
    for (let k = 0; k < 6 && got.length; k++) {
      const n = this.rng.pick(got);
      if (this.world.raycast(tmp.set(n.x, n.y + 0.6, n.z), UP, 14)) continue;
      const x = n.x + this.rng.range(-0.6, 0.6), z = n.z + this.rng.range(-0.6, 0.6), y = this.world.floorHeight(x, z, 0.08, n.y + 0.4);
      if (Math.abs(y - n.y) < 0.4) return V(x, y, z);
    }
    return null;
  }

  private play(c: Critter, name: string, rate = 1, blend = 0.25, restart = false) {
    const next = (this.airborne(c) && c.air ? c.air : c.herd).model.clips[name];
    c.rate = rate;
    if (!next || (c.clip === next && !restart)) return;
    // clips of different models cannot be mixed
    c.prev = blend > 0 && Object.values((this.airborne(c) && c.air ? c.air : c.herd).model.clips).includes(c.clip) ? c.clip : null;
    c.pt = c.ct;
    c.mix = c.prev ? 0 : 1;
    c.clip = next;
    c.name = name;
    c.ct = restart || name === 'takeoff' || name === 'brake' ? 0 : this.rng.range(0, next.seconds);
  }

  private airborne(c: Critter) {
    return c.state === 'takeoff' || c.state === 'fly' || c.state === 'land' || c.state === 'touch';
  }

  /** A shot, an explosion or a footstep. */
  scare(p: THREE.Vector3, radius: number) {
    const loud = radius > 20;
    for (const c of this.all) {
      const d = c.pos.distanceTo(p);
      // birds are off at any shot near by; the others get used to a distant fight and only run when it comes close
      const bird = c.g.kind === 'pigeon' || c.g.kind === 'crow';
      if (d > (loud ? Math.min(bird ? 34 : c.used > 0 ? 9 : 20, radius * 0.75) : Math.min(5, radius * 0.4))) continue;
      this.alarm(c, p, d * 0.006 + this.rng.range(0, 0.55));
    }
  }

  private alarm(c: Critter, from: THREE.Vector3, delay: number) {
    if (c.g.kind === 'gull') return;
    if (this.airborne(c)) {
      // do not come down where it is dangerous
      if (c.state === 'land' && c.pos.distanceTo(c.spot) > 5) this.climb(c);
      else if (c.state === 'fly') c.t = Math.max(c.t, 8);
      return;
    }
    if (c.state === 'wait' || (c.state === 'flee' && c.t > 1.5)) return;
    c.gate.copy(from);
    c.state = 'wait';
    c.t = delay;
  }

  /** Off and away from the danger, where the way up is free. */
  private takeoff(c: Critter) {
    const away = Math.atan2(c.pos.x - c.gate.x, c.pos.z - c.gate.z);
    let best = tmp2.set(Math.sin(away), 1.1, Math.cos(away)).normalize().clone();
    for (let k = 0; k < 7; k++) {
      const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5 + this.rng.range(-0.25, 0.25);
      const d = V(Math.sin(a), 0.75 + k * 0.12, Math.cos(a)).normalize();
      if (!this.world.raycast(tmp.copy(c.pos).setY(c.pos.y + 0.3), d, 26)) {
        best = d;
        break;
      }
    }
    c.state = 'takeoff';
    c.t = c.g.kind === 'crow' ? 0.8 : 0.9;
    c.vel.copy(best).multiplyScalar(5.6);
    c.gate.copy(c.vel);
    if (c.g.kind === 'crow') this.play(c, 'takeoff', 1, 0.08, true);
    else this.play(c, 'fly', this.rng.range(1.35, 1.6), 0);
    if (audio.ready) audio.flutter(c.pos, c.g.kind === 'crow' ? 0.8 : 1.15);
  }

  private climb(c: Critter) {
    c.state = 'fly';
    c.t = this.rng.range(7, 15);
    this.play(c, 'fly', 1);
  }

  private goLand(c: Critter) {
    const r = this.rng;
    for (let k = 0; k < 8; k++) {
      // the flock keeps together: near one that is down already, or at home
      const mate = this.all.find((o) => o !== c && o.g === c.g && !this.airborne(o) && o.state !== 'wait');
      const base = mate ? mate.pos : k < 4 && this.open.length ? tmp2.copy(r.pick(this.open) as unknown as THREE.Vector3) : c.home;
      if (this.people.some((p) => p.distanceTo(base) < 14)) continue;
      const at = this.near(base.clone(), 5);
      if (!at) continue;
      const a = r.range(0, 6.28), d = V(Math.sin(a), 0.62, Math.cos(a)).normalize();
      if (this.world.raycast(tmp.copy(at).setY(at.y + 0.4), d, 18)) continue;
      c.spot.copy(at);
      c.gate.copy(at).addScaledVector(d, 17);
      c.state = 'land';
      c.t = 0;
      return;
    }
    c.t = r.range(4, 9);
  }

  private people: THREE.Vector3[] = [];
  private look = new THREE.Vector3();

  update(dt: number, camera: THREE.Camera, fighters: readonly Combatant[]) {
    if (!this.all.length || dt <= 0) return;
    dt = Math.min(dt, 0.1);
    this.people = fighters.filter((f) => f.alive && !(f as { benched?: boolean }).benched).map((f) => f.position);
    this.calls -= dt;
    const cam = camera.position, look = camera.getWorldDirection(this.look);
    for (const h of this.herds) h.begin();
    for (const c of this.all) {
      c.t -= dt;
      c.used -= dt;
      if (this.airborne(c)) this.fly(c, dt);
      else this.ground(c, dt);
      this.draw(c, dt, cam, look);
    }
    for (const h of this.herds) h.end();
  }

  // ------------------------------------------------------------------ on the ground
  private ground(c: Critter, dt: number) {
    const k = c.g.kind, bird = k === 'pigeon' || k === 'crow', r = this.rng;
    if (c.state === 'wait') {
      if (c.t > 0) return;
      if (bird) return this.takeoff(c);
      c.state = 'flee';
      c.t = r.range(2.5, 5);
      c.used = r.range(25, 45);
      this.route(c, true);
      if (audio.ready && r.chance(0.5)) this.call(c);
      return;
    }
    // somebody comes too close
    const shy = k === 'cow' ? 2.2 : k === 'chicken' ? 2.6 : bird ? 4.2 : 4.5;
    if (c.state !== 'flee') for (const p of this.people) if (Math.abs(p.y - c.pos.y) < 3 && p.distanceToSquared(c.pos) < shy * shy) return this.alarm(c, p, r.range(0, 0.15));
    if ((c.noise -= dt) < 0) {
      c.noise = r.range(14, 45);
      if (audio.ready) this.call(c);
    }
    if (c.state === 'walk' || c.state === 'flee') {
      const run = c.state === 'flee', v = SPEED[k][run ? 'run' : 'walk'] * c.size, to = c.path[0];
      if (!to || (run && c.t < 0)) {
        if (run && c.t > 0) {
          this.route(c, true);
          if (c.path.length) return;
        }
        return this.rest(c);
      }
      const dx = to.x - c.pos.x, dz = to.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d < (run ? 0.6 : 0.25)) {
        c.path.shift();
        return;
      }
      const w = wrap(Math.atan2(-dx, -dz) - c.yaw), most = (run ? 5 : k === 'cow' ? 0.8 : 1.8) * dt;
      c.yaw += Math.max(-most, Math.min(most, w * 6 * dt));
      const go = v * Math.max(0.25, Math.cos(w)) * dt;
      const x = c.pos.x - Math.sin(c.yaw) * go, z = c.pos.z - Math.cos(c.yaw) * go, y = this.world.floorHeight(x, z, 0.06, c.pos.y + 0.55);
      // blocked, or a drop
      if (Math.abs(y - c.pos.y) > 0.75 || !this.world.capsuleFree(x, y + 0.35, z, k === 'cow' ? 0.4 : 0.15, 0.3)) {
        c.path = [];
        if (run) this.route(c, true);
        else this.rest(c);
        return;
      }
      c.pos.set(x, c.pos.y + (y - c.pos.y) * Math.min(1, dt * 12), z);
      const cl = c.herd.model.clips[run ? 'run' : 'walk'];
      this.play(c, run ? 'run' : 'walk', v / (cl.speed * c.size));
      return;
    }
    if (c.t < 0) {
      if (k === 'crow' || r.chance(0.35)) return this.rest(c);
      c.state = 'walk';
      c.t = 20;
      this.route(c, false);
      if (!c.path.length) this.rest(c);
    }
  }

  private rest(c: Critter) {
    const k = c.g.kind, r = this.rng;
    c.state = 'calm';
    c.path = [];
    c.t = k === 'chicken' || k === 'pigeon' ? r.range(2, 8) : r.range(7, 22);
    this.play(c, k === 'crow' ? 'idle' : k === 'goat' || k === 'cow' ? (r.chance(0.72) ? 'graze' : 'idle') : r.chance(0.65) ? 'peck' : 'idle', r.range(0.85, 1.1), 0.5);
  }

  private route(c: Critter, flee: boolean) {
    const r = this.rng, a = this.nav.nearest(c.pos, 4);
    c.path = [];
    if (!a) return;
    let best: NavNode | null = null, score = -Infinity;
    const roam = c.g.roam ?? 6, reach = flee ? (c.g.kind === 'chicken' ? 10 : 20) : Math.min(8, roam);
    const got: NavNode[] = [];
    this.nav.within(c.pos, reach, (n) => {
      if (n.links.length > 4 && Math.abs(n.y - c.pos.y) < 5 && !this.wet(n)) got.push(n);
    });
    for (let k = 0; k < 14 && got.length; k++) {
      const n = r.pick(got), home = Math.hypot(n.x - c.home.x, n.z - c.home.z), away = Math.hypot(n.x - c.gate.x, n.z - c.gate.z);
      const s = flee ? away - Math.max(0, home - roam * 1.6) * 1.5 + r.range(0, 3) : -Math.max(0, home - roam) + r.range(0, 4);
      if (s > score) (score = s), (best = n);
    }
    if (!best) return;
    const p = this.nav.findPath(a, best, 700);
    if (p) c.path = p.slice(1).map((q) => q.clone());
  }

  private call(c: Critter) {
    if (this.calls > 0) return;
    this.calls = this.rng.range(0.7, 2.5);
    audio.animal(c.g.kind, c.pos);
  }

  // ------------------------------------------------------------------ in the air
  private fly(c: Critter, dt: number) {
    const r = this.rng, k = c.g.kind;
    if (c.state === 'touch') {
      // the last metre: wings against the air, feet down
      const u = Math.min(1, dt * 5.5);
      c.pos.lerp(c.spot, u);
      c.vel.multiplyScalar(1 - Math.min(1, dt * 6));
      c.pitch *= 1 - Math.min(1, dt * 5);
      c.bank *= 1 - Math.min(1, dt * 5);
      if (c.t > 0) return;
      c.pos.copy(c.spot);
      c.pitch = c.bank = 0;
      c.state = 'calm';
      c.clip = c.herd.model.clips.idle;
      this.rest(c);
      return;
    }
    let want: THREE.Vector3, cruise = k === 'gull' ? 7.5 : k === 'crow' ? 8.5 : 10.5;
    if (c.state === 'takeoff') {
      want = tmp.copy(c.gate).normalize().multiplyScalar(6.5);
      if (c.t < 0) this.climb(c);
    } else if (c.state === 'land') {
      // first to the gate, then down the free line to the spot
      const toGate = c.gate.distanceTo(c.pos);
      if (c.t > -100 && toGate < 6) c.t = -100;
      const down = c.t <= -100, aim = down ? c.spot : c.gate, d = aim.distanceTo(c.pos);
      if (down) cruise = Math.min(cruise, 2.2 + d * 0.8);
      want = tmp.copy(aim).sub(c.pos).normalize().multiplyScalar(cruise);
      this.play(c, down ? 'glide' : 'fly', 1, 0.3);
      if (down && d < 1.1) {
        c.state = 'touch';
        c.t = k === 'crow' ? 0.55 : 0.5;
        this.play(c, 'brake', 1.05, 0.12, true);
        return;
      }
      if (!down && c.t < -25) this.climb(c);
    } else {
      // round and round above home, each at its own height
      const R = k === 'gull' ? 26 : 17, dx = c.pos.x - c.home.x, dz = c.pos.z - c.home.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx) + c.turn * (0.55 + 0.2 * Math.sin(c.i));
      const wide = R + (c.i % 4) * 2.5;
      want = tmp.set(c.home.x + Math.cos(a) * wide - c.pos.x, (c.home.y + c.high + Math.sin(c.ct * 0.3 + c.i) * 1.5 - c.pos.y) * 1.3, c.home.z + Math.sin(a) * wide - c.pos.z);
      if (d < 3) want.x += 4;
      want.normalize().multiplyScalar(cruise);
      // wings still when it goes down or level, at work when it climbs
      if (r.chance(dt * (c.name === 'glide' ? 0.45 : 0.35)) || (c.name === 'glide' && c.vel.y > 1.2)) this.play(c, c.name === 'glide' || c.vel.y > 0.8 ? 'fly' : 'glide', 1, 0.35);
      if (k === 'gull' && (c.noise -= dt) < 0) {
        c.noise = r.range(12, 40);
        if (audio.ready) this.call(c);
      }
      if (c.t < 0) this.goLand(c);
    }
    const before = Math.atan2(-c.vel.x, -c.vel.z);
    c.vel.lerp(want, Math.min(1, dt * (c.state === 'land' ? 3.2 : c.state === 'takeoff' ? 4 : 1.3)));
    c.pos.addScaledVector(c.vel, dt);
    const flat = Math.hypot(c.vel.x, c.vel.z), yaw = Math.atan2(-c.vel.x, -c.vel.z), turn = flat > 0.5 ? wrap(yaw - before) / dt : 0;
    if (flat > 0.3) c.yaw += wrap(yaw - c.yaw) * Math.min(1, dt * 10);
    c.bank += (Math.max(-0.75, Math.min(0.75, turn * 0.55)) - c.bank) * Math.min(1, dt * 4);
    c.pitch += (Math.atan2(c.vel.y, Math.max(flat, 2)) * 0.6 - c.pitch) * Math.min(1, dt * 6);
  }

  // ------------------------------------------------------------------ picture
  private draw(c: Critter, dt: number, cam: THREE.Vector3, look: THREE.Vector3) {
    const air = this.airborne(c), use = air && c.air ? c.air : c.herd;
    c.ct += dt * c.rate;
    c.pt += dt;
    if (c.mix < 1 && (c.mix += dt / 0.28) >= 1) c.prev = null;
    const far = c.g.kind === 'goat' || c.g.kind === 'cow' ? 100 : air ? 100 : 55, d = c.pos.distanceTo(cam);
    // not those behind the camera (near ones still throw a shadow into the picture)
    if (d > far || (d > 14 && tmp2.copy(c.pos).sub(cam).dot(look) < d * 0.4)) return;
    use.pose(c.i, c.clip, c.ct, c.prev, c.pt, c.prev ? 1 - c.mix : 0, c.name !== 'takeoff' && c.name !== 'brake');
    if (!air && (c.g.kind === 'goat' || c.g.kind === 'cow')) {
      // stands along the slope
      const l = c.g.kind === 'cow' ? 0.8 : 0.38, fx = -Math.sin(c.yaw) * l, fz = -Math.cos(c.yaw) * l, W = this.world, top = c.pos.y + 0.6;
      const a = W.floorHeight(c.pos.x + fx, c.pos.z + fz, 0.05, top), b = W.floorHeight(c.pos.x - fx, c.pos.z - fz, 0.05, top);
      if (Math.abs(a - b) < 1) {
        c.pitch += (Math.atan2(a - b, l * 2) - c.pitch) * Math.min(1, dt * 6);
        tmp2.copy(c.pos).setY(c.pos.y + ((a + b) / 2 - c.pos.y) * 0.6);
      } else tmp2.copy(c.pos);
    } else tmp2.copy(c.pos);
    eul.set(c.pitch, c.yaw, c.bank);
    use.place(c.i, tmp2, quat.setFromEuler(eul), c.size, d > 17);
  }
}
