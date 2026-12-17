import * as THREE from 'three';
import type { Combatant } from '../core/types';
import type { CollisionWorld } from '../world/CollisionWorld';
import type { Ballistics } from './Ballistics';
import type { Effects } from './Effects';
import type { WeaponDef } from '../weapons/WeaponData';
import { audio } from '../audio/AudioEngine';
import { rand } from '../core/math';

interface Rocket {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  owner: Combatant;
  life: number;
  radius: number;
  damage: number;
  name: string;
  /** Simulated for its visuals only: the owner's machine reports the damage it does. */
  remote: boolean;
}

/** Shoulder-fired rockets: a visible projectile with a smoke trail that explodes on contact. */
export class Rockets {
  readonly group = new THREE.Group();
  private live: Rocket[] = [];
  private proto: THREE.Group;
  /** Called for rockets fired on this machine (online replication). */
  onLaunch: ((owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, weaponId: string) => void) | null = null;

  constructor(private readonly world: CollisionWorld, private readonly ballistics: Ballistics, private readonly fx: Effects, private readonly combatants: () => Combatant[]) {
    this.proto = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x5b5a40, roughness: 0.6, metalness: 0.3 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x33363a, roughness: 0.4, metalness: 0.8 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.5, 1.4) });
    const tube = new THREE.CylinderGeometry(0.045, 0.04, 0.42, 12);
    tube.rotateX(Math.PI / 2);
    const nose = new THREE.ConeGeometry(0.05, 0.2, 12);
    nose.rotateX(-Math.PI / 2);
    nose.translate(0, 0, -0.3);
    const flame = new THREE.SphereGeometry(0.05, 8, 6);
    flame.translate(0, 0, 0.24);
    const fins = new THREE.BoxGeometry(0.2, 0.012, 0.08);
    fins.translate(0, 0, 0.17);
    const fins2 = fins.clone().rotateZ(Math.PI / 2);
    this.proto.add(new THREE.Mesh(tube, body), new THREE.Mesh(nose, metal), new THREE.Mesh(fins, metal), new THREE.Mesh(fins2, metal), new THREE.Mesh(flame, glow));
  }

  fire(owner: Combatant, from: THREE.Vector3, dir: THREE.Vector3, w: WeaponDef) {
    const vel = dir.clone().multiplyScalar(w.rocket?.speed ?? 50);
    this.spawn(owner, from, vel, w);
    this.onLaunch?.(owner, from.clone(), vel.clone(), w.id);
  }

  spawn(owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, w: WeaponDef, remote = false) {
    const mesh = this.proto.clone();
    mesh.position.copy(from);
    mesh.lookAt(_t.copy(from).sub(vel));
    this.group.add(mesh);
    this.live.push({ mesh, pos: from.clone(), vel: vel.clone(), owner, life: 4, radius: w.rocket?.radius ?? 7, damage: w.rocket?.damage ?? 200, name: w.name, remote });
    audio.rocket(owner.isPlayer ? null : from);
    // back-blast
    for (let i = 0; i < 10; i++) {
      this.fx.smoke.spawn({ x: from.x, y: from.y, z: from.z, vx: -vel.x * rand(0.02, 0.08) + rand(-0.6, 0.6), vy: rand(0, 0.8), vz: -vel.z * rand(0.02, 0.08) + rand(-0.6, 0.6), life: rand(1.2, 2.4), size0: 0.3, size1: 2.2, r: 0.7, g: 0.68, b: 0.66, alpha: 0.4, drag: 1.5 });
    }
    this.ballistics.noise(from, 70, owner);
  }

  /** Live rockets (the AI dodges them like grenades). */
  get threats() {
    return this.live.map((r) => r.pos);
  }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const r = this.live[i];
      r.life -= dt;
      r.vel.y -= 1.5 * dt;
      _step.copy(r.vel).multiplyScalar(dt);
      const len = _step.length();
      _dir.copy(_step).divideScalar(len);
      let hitDist = Infinity;
      const wh = this.world.raycast(r.pos, _dir, len + 0.1, (b) => !b.penetrable && b.surface !== 'glass');
      if (wh) hitDist = wh.dist;
      // glass shatters and the rocket flies on
      const gh = this.world.raycast(r.pos, _dir, Math.min(hitDist, len + 0.1), (b) => b.surface === 'glass');
      if (gh) this.ballistics.shatter(gh.box, gh.point, _dir);
      for (const c of this.combatants()) {
        if (c === r.owner || !c.alive) continue;
        if (c.position.distanceToSquared(r.pos) > (len + 3) * (len + 3)) continue;
        const h = c.raycastHitboxes(r.pos, _dir, Math.min(hitDist, len + 0.1));
        if (h && h.dist < hitDist) hitDist = h.dist;
      }
      if (hitDist < Infinity || r.life <= 0) {
        const at = r.pos.clone().addScaledVector(_dir, Math.max(0, Math.min(hitDist, len) - 0.25));
        this.group.remove(r.mesh);
        this.live.splice(i, 1);
        this.ballistics.explode(at, r.radius, r.damage, r.owner, r.name);
        continue;
      }
      r.pos.add(_step);
      r.mesh.position.copy(r.pos);
      r.mesh.lookAt(_t.copy(r.pos).sub(r.vel));
      // exhaust trail
      const k = this.fx.particleScale;
      for (let s = 0; s < 3 * k; s++) {
        const f = Math.random();
        this.fx.smoke.spawn({ x: r.pos.x - _step.x * f, y: r.pos.y - _step.y * f, z: r.pos.z - _step.z * f, vx: rand(-0.2, 0.2), vy: rand(0.05, 0.3), vz: rand(-0.2, 0.2), life: rand(1.2, 2.2), size0: 0.18, size1: 1.1, r: 0.78, g: 0.77, b: 0.75, alpha: 0.35, drag: 1 });
      }
      this.fx.additive.spawn({ x: r.pos.x, y: r.pos.y, z: r.pos.z, vx: -_dir.x * 3, vy: -_dir.y * 3, vz: -_dir.z * 3, life: 0.08, size0: 0.5, size1: 0.1, r: 1, g: 0.6, b: 0.25, alpha: 1 });
    }
  }

  clear() {
    for (const r of this.live) this.group.remove(r.mesh);
    this.live = [];
  }
}

const _t = new THREE.Vector3();
const _step = new THREE.Vector3();
const _dir = new THREE.Vector3();
