import * as THREE from 'three';
import type { Combatant } from '../core/types';
import type { CollisionWorld } from '../world/CollisionWorld';
import type { Ballistics } from './Ballistics';
import { buildGrenade } from '../weapons/WeaponModels';
import { GRENADE } from '../weapons/WeaponData';
import { audio } from '../audio/AudioEngine';
import type { Effects } from './Effects';
import { rand } from '../core/math';

interface Live {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  owner: Combatant;
  bounces: number;
  kind: GrenadeKind;
  /** Planted: C4 stuck to a surface, or a claymore standing on the ground. */
  stuck: boolean;
  /** Claymore facing (unit, horizontal). */
  facing: THREE.Vector3;
  age: number;
  tripped: boolean;
  led?: THREE.Mesh;
}

export type GrenadeKind = 'frag' | 'smoke' | 'flash' | 'c4' | 'claymore';

export const C4 = { radius: 7, damage: 230 };
export const CLAYMORE = { radius: 5.5, damage: 210, trigger: 3.2, arm: 1.5 };

interface Cloud {
  pos: THREE.Vector3;
  t: number;
  life: number;
  radius: number;
}

/** Thrown frag grenades with bouncing physics. */
export class Grenades {
  readonly group = new THREE.Group();
  private live: Live[] = [];
  private proto = buildGrenade();
  private smokeProto: THREE.Group;
  private flashProto: THREE.Group;
  private c4Proto: THREE.Group;
  private claymoreProto: THREE.Group;
  /** A flashbang went off (the game blinds whoever saw it). */
  onFlash: ((pos: THREE.Vector3, owner: Combatant) => void) | null = null;
  /** Local C4 detonation (online: replicated). */
  onDetonate: ((owner: Combatant) => void) | null = null;
  readonly clouds: Cloud[] = [];

  constructor(private readonly world: CollisionWorld, private readonly ballistics: Ballistics, private readonly fx: Effects) {
    // smoke canister: same body, grey paint
    this.smokeProto = buildGrenade();
    this.smokeProto.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = (m.material as THREE.MeshStandardMaterial).clone();
        (m.material as THREE.MeshStandardMaterial).color.setHex(0x7a7f84);
      }
    });
    this.flashProto = buildGrenade();
    this.flashProto.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = (m.material as THREE.MeshStandardMaterial).clone();
        (m.material as THREE.MeshStandardMaterial).color.setHex(0x2c3238);
      }
    });
    this.flashProto.scale.set(0.8, 1.2, 0.8);
    // C4: plastic explosive block in tan wrap, taped, with a detonator and LED
    {
      const g = new THREE.Group();
      const tan = new THREE.MeshStandardMaterial({ color: 0xb7a37a, roughness: 0.85 });
      const tape = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.13), tan);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.075, 0.135), tape);
      t1.position.x = -0.06;
      const t2 = t1.clone();
      t2.position.x = 0.06;
      const det = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.05), tape);
      det.position.set(0, 0.05, 0);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4), tape);
      ant.position.set(0.025, 0.11, 0);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2) }));
      led.position.set(-0.02, 0.068, 0.012);
      led.name = 'led';
      g.add(box, t1, t2, det, ant, led);
      g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      this.c4Proto = g;
    }
    // claymore: curved olive case on scissor legs with a red tripwire laser
    {
      const g = new THREE.Group();
      const olive = new THREE.MeshStandardMaterial({ color: 0x4b5638, roughness: 0.8 });
      const metal = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.5, metalness: 0.8 });
      for (const s of [-1, 1]) {
        const half = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.04), olive);
        half.position.set(s * 0.055, 0.17, 0.01 * 0);
        half.rotation.y = s * 0.22;
        half.position.z = -0.012;
        g.add(half);
        for (const z of [-0.03, 0.03]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 4), metal);
          leg.position.set(s * 0.08, 0.06, z);
          leg.rotation.x = z > 0 ? 0.35 : -0.35;
          g.add(leg);
        }
      }
      const fuze = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 6), metal);
      fuze.position.set(0.03, 0.25, -0.01);
      g.add(fuze);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, CLAYMORE.trigger, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.1, 0.1), transparent: true, opacity: 0.55, depthWrite: false }));
      beam.rotation.x = Math.PI / 2;
      for (const a of [-0.35, 0.35]) {
        const b = beam.clone();
        const holder = new THREE.Group();
        holder.add(b);
        b.position.z = -CLAYMORE.trigger / 2;
        holder.rotation.y = a;
        holder.position.set(0, 0.2, -0.03);
        g.add(holder);
      }
      g.traverse((o) => ((o as THREE.Mesh).castShadow = (o as THREE.Mesh).material !== beam.material));
      this.claymoreProto = g;
    }
  }

  /** Does this owner have C4 planted (the lethal key then detonates it)? */
  hasC4(owner: Combatant) {
    return this.live.some((g) => g.owner === owner && g.kind === 'c4');
  }

  /** Planted claymores (for the HUD / AI). */
  claymores(owner: Combatant) {
    return this.live.filter((g) => g.owner === owner && g.kind === 'claymore').length;
  }

  /** Blow every C4 charge this owner has out. */
  detonate(owner: Combatant, replicated = false) {
    let any = false;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const g = this.live[i];
      if (g.owner !== owner || g.kind !== 'c4') continue;
      this.group.remove(g.mesh);
      this.live.splice(i, 1);
      this.ballistics.explode(g.pos.clone(), C4.radius, C4.damage, owner, 'C4');
      any = true;
    }
    if (any && !replicated) this.onDetonate?.(owner);
    return any;
  }

  /** Floor height under a point. */
  groundAt(p: THREE.Vector3, fromY: number) {
    return this.world.floorHeight(p.x, p.z, 0.2, fromY);
  }

  /** Plant a claymore at a point facing a horizontal direction. */
  place(owner: Combatant, at: THREE.Vector3, facing: THREE.Vector3) {
    // one claymore per soldier on the ground at a time: the oldest is picked back up
    const mine = this.live.filter((g) => g.owner === owner && g.kind === 'claymore');
    if (mine.length >= 2) {
      this.group.remove(mine[0].mesh);
      this.live.splice(this.live.indexOf(mine[0]), 1);
    }
    const f = facing.clone().setY(0).normalize();
    this.spawn(owner, at, f, 9999, 'claymore');
    this.onThrow?.(owner, at.clone(), f.clone(), 9999, 'claymore');
  }

  /** Remove everything a soldier left behind (they disconnected). */
  removeOwned(owner: Combatant) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      if (this.live[i].owner !== owner || (this.live[i].kind !== 'c4' && this.live[i].kind !== 'claymore')) continue;
      this.group.remove(this.live[i].mesh);
      this.live.splice(i, 1);
    }
  }

  /** Does a smoke cloud block the line between two points? */
  smokeBlocks(a: THREE.Vector3, b: THREE.Vector3) {
    for (const c of this.clouds) {
      if (c.t < 1.2 || c.t > c.life - 1.5) continue;
      // distance from cloud centre (raised to chest height) to the segment
      _c.copy(c.pos).setY(c.pos.y + 1.2);
      _ab.subVectors(b, a);
      const len2 = _ab.lengthSq();
      const t = len2 > 0 ? Math.max(0, Math.min(1, _ac.subVectors(_c, a).dot(_ab) / len2)) : 0;
      _ac.copy(a).addScaledVector(_ab, t);
      if (_ac.distanceToSquared(_c) < c.radius * c.radius * Math.min(1, c.t / 2.5)) return true;
    }
    return false;
  }

  /** Called for locally thrown grenades (online: replicated to other machines). */
  onThrow: ((owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, fuse: number, kind: GrenadeKind) => void) | null = null;

  throw(owner: Combatant, from: THREE.Vector3, dir: THREE.Vector3, speed = 17, fuse = GRENADE.fuse, kind: GrenadeKind = 'frag') {
    const vel = dir.clone().multiplyScalar(speed).add(new THREE.Vector3(0, 2.5, 0)).add(owner.velocity.clone().multiplyScalar(0.6));
    this.spawn(owner, from, vel, fuse, kind);
    this.onThrow?.(owner, from.clone(), vel.clone(), fuse, kind);
  }

  /** Add a live grenade with a known trajectory (also used for replicated throws). */
  spawn(owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, fuse: number, kind: GrenadeKind = 'frag') {
    const proto = kind === 'smoke' ? this.smokeProto : kind === 'flash' ? this.flashProto : kind === 'c4' ? this.c4Proto : kind === 'claymore' ? this.claymoreProto : this.proto;
    const mesh = proto.clone();
    if (kind === 'smoke') mesh.scale.setScalar(1.9);
    else if (kind === 'frag') mesh.scale.setScalar(1.6);
    else if (kind === 'flash') mesh.scale.set(1.3, 1.9, 1.3);
    this.group.add(mesh);
    const planted = kind === 'claymore';
    const facing = planted ? vel.clone().setY(0).normalize() : new THREE.Vector3(0, 0, -1);
    const g: Live = { mesh, pos: from.clone(), vel: planted ? new THREE.Vector3() : vel.clone(), fuse, owner, bounces: 0, kind, stuck: planted, facing, age: 0, tripped: false };
    g.led = mesh.getObjectByName('led') as THREE.Mesh | undefined;
    this.live.push(g);
    if (planted) {
      mesh.position.copy(g.pos);
      mesh.rotation.y = Math.atan2(-facing.x, -facing.z);
      audio.mechanical('magIn', owner.isPlayer ? null : from);
    } else audio.mechanical('pin', owner.isPlayer ? null : from);
  }

  /** Positions of live grenades (AI avoids them). */
  get threats() {
    return this.live.filter((g) => g.kind === 'frag' || (g.kind === 'claymore' && g.tripped)).map((g) => g.pos);
  }

  /** Charges and mines on the ground, for the AI to steer around (only those it can see coming). */
  get mines() {
    return this.live.filter((g) => g.kind === 'claymore');
  }

  update(dt: number) {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      c.t += dt;
      if (c.t > c.life) {
        this.clouds.splice(i, 1);
        continue;
      }
      // dense billowing smoke: fast at first, thinning near the end
      const n = c.t < 2 ? 9 : c.t < c.life - 4 ? 4 : 1;
      const grow = Math.min(1, c.t / 2.5);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * c.radius * 0.75 * grow;
        this.fx.smoke.spawn({
          x: c.pos.x + Math.cos(a) * r, y: c.pos.y + rand(0.2, 1.6) * grow, z: c.pos.z + Math.sin(a) * r,
          vx: rand(-0.25, 0.25), vy: rand(0.05, 0.3), vz: rand(-0.25, 0.25),
          life: rand(3.5, 5.5), size0: 1.6, size1: 4.2, r: 0.62, g: 0.63, b: 0.64, alpha: 0.75, drag: 0.4, fadeIn: 0.25,
        });
      }
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const g = this.live[i];
      g.age += dt;
      if (g.led) g.led.visible = (g.age * 2) % 1 < 0.25;
      if (g.kind === 'claymore') {
        if (!g.tripped && g.age > CLAYMORE.arm && this.tripwire(g)) {
          g.tripped = true;
          g.fuse = 0.22;
          audio.click(null, 1800, 0.6, g.pos);
        }
        if (!g.tripped) continue;
      }
      if (g.kind === 'c4') {
        if (!g.stuck) this.fly(g, dt);
        continue;
      }
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this.group.remove(g.mesh);
        this.live.splice(i, 1);
        if (g.kind === 'claymore') {
          // directional blast: centred in front of the mine
          const at = g.pos.clone().addScaledVector(g.facing, 1.4).setY(g.pos.y + 0.5);
          this.ballistics.explode(at, CLAYMORE.radius, CLAYMORE.damage, g.owner, 'CLAYMORE');
          continue;
        }
        if (g.kind === 'flash') {
          this.fx.flashLight(g.pos.clone().setY(g.pos.y + 0.3), 0xffffff, 60, 25, 0.12);
          for (let k = 0; k < 14; k++) this.fx.impact(g.pos.clone().setY(g.pos.y + 0.2), new THREE.Vector3(rand(-1, 1), 1, rand(-1, 1)).normalize(), 'metal');
          audio.flashbang(g.pos);
          this.ballistics.noise(g.pos, 60, g.owner);
          this.onFlash?.(g.pos.clone().setY(g.pos.y + 0.2), g.owner);
          continue;
        }
        if (g.kind === 'smoke') {
          this.clouds.push({ pos: g.pos.clone(), t: 0, life: 17, radius: 4.6 });
          audio.click(null, 300, 0.5, g.pos);
        } else this.ballistics.explode(g.pos.clone().setY(g.pos.y + 0.1), GRENADE.radius, GRENADE.damage, g.owner, 'FRAG');
        continue;
      }
      this.fly(g, dt);
    }
  }

  /** Is an enemy standing in front of this claymore? */
  private tripwire(g: Live) {
    for (const c of this.ballistics.targets()) {
      if (!c.alive || c === g.owner || c.team === g.owner.team) continue;
      _ab.subVectors(c.position, g.pos);
      if (Math.abs(_ab.y) > 1.6) continue;
      _ab.y = 0;
      const d = _ab.length();
      if (d > CLAYMORE.trigger || d < 0.05) continue;
      if (_ab.dot(g.facing) / d < 0.35) continue;
      _ac.copy(g.pos).setY(g.pos.y + 0.3);
      _c.copy(c.position).setY(c.position.y + 0.6);
      if (this.world.lineOfSight(_ac, _c)) return true;
    }
    return false;
  }

  private fly(g: Live, dt: number) {
    {
      g.vel.y -= 18 * dt;
      const step = g.vel.clone().multiplyScalar(dt);
      const len = step.length();
      if (len > 1e-5) {
        const dir = step.clone().divideScalar(len);
        const hit = this.world.raycast(g.pos, dir, len + 0.06, (b) => !b.penetrable);
        if (hit && g.kind === 'c4') {
          // sticky: plants itself flat against whatever it hits
          g.pos.copy(hit.point).addScaledVector(hit.normal, 0.035);
          g.vel.set(0, 0, 0);
          g.stuck = true;
          g.mesh.position.copy(g.pos);
          g.mesh.quaternion.setFromUnitVectors(_up, hit.normal);
          audio.click(null, 600, 0.5, g.pos);
          return;
        }
        if (hit) {
          g.pos.copy(hit.point).addScaledVector(hit.normal, 0.06);
          const vn = hit.normal.clone().multiplyScalar(g.vel.dot(hit.normal));
          const vt = g.vel.clone().sub(vn);
          g.vel.copy(vt.multiplyScalar(0.6)).sub(vn.multiplyScalar(0.35));
          if (g.vel.length() > 2 && g.bounces < 6) audio.click(null, 900, 0.25, g.pos);
          g.bounces++;
          if (hit.box.surface === 'glass') g.vel.multiplyScalar(-1);
        } else g.pos.add(step);
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += g.vel.length() * dt * 3;
      g.mesh.rotation.z += g.vel.length() * dt * 2;
    }
  }

  clear() {
    this.clouds.length = 0;
    for (const g of this.live) this.group.remove(g.mesh);
    this.live = [];
  }
}

const _c = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
