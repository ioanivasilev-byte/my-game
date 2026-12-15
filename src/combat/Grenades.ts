import * as THREE from 'three';
import type { Combatant } from '../core/types';
import type { CollisionWorld } from '../world/CollisionWorld';
import type { Ballistics } from './Ballistics';
import { buildGrenade } from '../weapons/WeaponModels';
import { GRENADE } from '../weapons/WeaponData';
import { audio } from '../audio/AudioEngine';

interface Live {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  owner: Combatant;
  bounces: number;
}

/** Thrown frag grenades with bouncing physics. */
export class Grenades {
  readonly group = new THREE.Group();
  private live: Live[] = [];
  private proto = buildGrenade();

  constructor(private readonly world: CollisionWorld, private readonly ballistics: Ballistics) {}

  /** Called for locally thrown grenades (online: replicated to other machines). */
  onThrow: ((owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, fuse: number) => void) | null = null;

  throw(owner: Combatant, from: THREE.Vector3, dir: THREE.Vector3, speed = 17, fuse = GRENADE.fuse) {
    const vel = dir.clone().multiplyScalar(speed).add(new THREE.Vector3(0, 2.5, 0)).add(owner.velocity.clone().multiplyScalar(0.6));
    this.spawn(owner, from, vel, fuse);
    this.onThrow?.(owner, from.clone(), vel.clone(), fuse);
  }

  /** Add a live grenade with a known trajectory (also used for replicated throws). */
  spawn(owner: Combatant, from: THREE.Vector3, vel: THREE.Vector3, fuse: number) {
    const mesh = this.proto.clone();
    mesh.scale.setScalar(1.6);
    this.group.add(mesh);
    this.live.push({ mesh, pos: from.clone(), vel: vel.clone(), fuse, owner, bounces: 0 });
    audio.mechanical('pin', owner.isPlayer ? null : from);
  }

  /** Positions of live grenades (AI avoids them). */
  get threats() {
    return this.live.map((g) => g.pos);
  }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const g = this.live[i];
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this.group.remove(g.mesh);
        this.live.splice(i, 1);
        this.ballistics.explode(g.pos.clone().setY(g.pos.y + 0.1), GRENADE.radius, GRENADE.damage, g.owner, 'FRAG');
        continue;
      }
      g.vel.y -= 18 * dt;
      const step = g.vel.clone().multiplyScalar(dt);
      const len = step.length();
      if (len > 1e-5) {
        const dir = step.clone().divideScalar(len);
        const hit = this.world.raycast(g.pos, dir, len + 0.06, (b) => !b.penetrable);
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
    for (const g of this.live) this.group.remove(g.mesh);
    this.live = [];
  }
}
