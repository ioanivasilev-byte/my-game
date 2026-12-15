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
}

export type GrenadeKind = 'frag' | 'smoke';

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
    const mesh = (kind === 'smoke' ? this.smokeProto : this.proto).clone();
    mesh.scale.setScalar(kind === 'smoke' ? 1.9 : 1.6);
    this.group.add(mesh);
    this.live.push({ mesh, pos: from.clone(), vel: vel.clone(), fuse, owner, bounces: 0, kind });
    audio.mechanical('pin', owner.isPlayer ? null : from);
  }

  /** Positions of live grenades (AI avoids them). */
  get threats() {
    return this.live.filter((g) => g.kind === 'frag').map((g) => g.pos);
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
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this.group.remove(g.mesh);
        this.live.splice(i, 1);
        if (g.kind === 'smoke') {
          this.clouds.push({ pos: g.pos.clone(), t: 0, life: 17, radius: 4.6 });
          audio.click(null, 300, 0.5, g.pos);
        } else this.ballistics.explode(g.pos.clone().setY(g.pos.y + 0.1), GRENADE.radius, GRENADE.damage, g.owner, 'FRAG');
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
    this.clouds.length = 0;
    for (const g of this.live) this.group.remove(g.mesh);
    this.live = [];
  }
}

const _c = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
