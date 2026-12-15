import * as THREE from 'three';
import type { Combatant, Team } from '../core/types';
import type { CollisionWorld } from '../world/CollisionWorld';
import type { Ballistics } from './Ballistics';
import type { Effects } from './Effects';
import { WEAPONS, type WeaponDef } from '../weapons/WeaponData';
import { buildHelicopter, buildJet, type HeliModel } from './Aircraft';
import { audio } from '../audio/AudioEngine';
import { randomInCone, rand } from '../core/math';

export type StreakId = 'uav' | 'airstrike' | 'heli';

export const STREAKS: { id: StreakId; kills: number; name: string; key: string; desc: string }[] = [
  { id: 'uav', kills: 3, name: 'UAV', key: '4', desc: 'Reveals every enemy on the minimap for 30 s.' },
  { id: 'airstrike', kills: 5, name: 'AIRSTRIKE', key: '5', desc: 'A strike jet carpet-bombs the point you aim at.' },
  { id: 'heli', kills: 7, name: 'ATTACK HELI', key: '6', desc: 'A gunship circles the city and hunts enemies for 45 s.' },
];

const HELI_GUN: WeaponDef = {
  ...WEAPONS.ak,
  id: 'heli',
  name: 'ATTACK HELI',
  damage: 26,
  range: [70, 160, 0.75],
  headMult: 1.5,
};

interface Strike {
  owner: Combatant;
  team: Team;
  target: THREE.Vector3;
  dir: THREE.Vector3;
  t: number;
  jet: THREE.Group;
  bombsDropped: number;
  announced: boolean;
}

interface Heli {
  owner: Combatant;
  team: Team;
  model: HeliModel;
  t: number;
  life: number;
  angle: number;
  target: Combatant | null;
  burst: number;
  cooldown: number;
  retarget: number;
  sound: ReturnType<typeof audio.rotor>;
}

/** UAV, airstrikes and attack helicopters. */
export class Killstreaks {
  readonly group = new THREE.Group();
  readonly uavUntil: Record<Team, number> = { blue: -1, red: -1 };
  private strikes: Strike[] = [];
  private helis: Heli[] = [];
  private time = 0;
  get clock() {
    return this.time;
  }
  /** Notified when a streak is called (for HUD messages). */
  onCalled: ((team: Team, id: StreakId, owner: Combatant, target: THREE.Vector3 | null, ang: number, replicated: boolean) => void) | null = null;

  constructor(
    private readonly world: CollisionWorld,
    private readonly ballistics: Ballistics,
    private readonly fx: Effects,
    private readonly combatants: () => Combatant[],
    private readonly center: THREE.Vector3,
  ) {}

  uavActive(team: Team) {
    return this.uavUntil[team] > this.time;
  }

  get activeHelis() {
    return this.helis;
  }

  call(id: StreakId, owner: Combatant, target?: THREE.Vector3, angIn?: number, replicated = false) {
    const ang = angIn ?? rand(0, Math.PI * 2);
    let tgtOut: THREE.Vector3 | null = null;
    if (id === 'uav') {
      this.uavUntil[owner.team] = Math.max(this.uavUntil[owner.team], this.time) + 30;
      audio.sting('uav');
    } else if (id === 'airstrike') {
      const tgt = target ?? owner.position.clone();
      tgtOut = tgt;
      const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
      const jet = buildJet();
      jet.visible = false;
      this.group.add(jet);
      this.strikes.push({ owner, team: owner.team, target: tgt, dir, t: 0, jet, bombsDropped: 0, announced: false });
    } else if (id === 'heli') {
      const model = buildHelicopter();
      this.group.add(model.root);
      const angle = ang;
      model.root.position.set(this.center.x + Math.sin(angle) * 140, 45, this.center.z + Math.cos(angle) * 140);
      this.helis.push({ owner, team: owner.team, model, t: 0, life: 40, angle, target: null, burst: 0, cooldown: 1, retarget: 0, sound: audio.rotor() });
    }
    this.onCalled?.(owner.team, id, owner, tgtOut, ang, replicated);
  }

  update(dt: number) {
    this.time += dt;
    // ---------------------------------------------------------------- airstrikes
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t += dt;
      // red marker smoke while the jet is inbound
      if (s.t < 3) this.fx.smoke.spawn({ x: s.target.x + rand(-0.3, 0.3), y: s.target.y + 0.2, z: s.target.z + rand(-0.3, 0.3), vx: rand(-0.3, 0.3), vy: 1.6, vz: rand(-0.3, 0.3), life: 3, size0: 0.4, size1: 2.6, r: 0.85, g: 0.15, b: 0.1, alpha: 0.35, drag: 0.6 });
      if (!s.announced && s.t > 1.2) {
        s.announced = true;
        audio.jet(s.target.clone().setY(60));
      }
      // jet passes over the target at t = 3.0 s at 220 km/h-ish visual speed
      const pass = (s.t - 3.0) * 95;
      if (s.t > 1.8 && s.t < 4.6) {
        s.jet.visible = true;
        s.jet.position.copy(s.target).addScaledVector(s.dir, pass).setY(s.target.y + 55);
        s.jet.lookAt(s.jet.position.clone().add(s.dir));
        s.jet.rotateY(Math.PI);
      } else s.jet.visible = false;
      // bombs: a line of impacts centred on the target
      const bombs = 6;
      while (s.bombsDropped < bombs && s.t > 3.25 + s.bombsDropped * 0.14) {
        const k = s.bombsDropped - (bombs - 1) / 2;
        const p = s.target.clone().addScaledVector(s.dir, k * 4.5);
        p.x += Math.sin(k * 12.9898) * 0.8;
        p.z += Math.cos(k * 78.233) * 0.8;
        p.y = this.world.floorHeight(p.x, p.z, 0.3, s.target.y + 6) + 0.3;
        this.ballistics.explode(p, 7.5, 170, s.owner, 'AIRSTRIKE', true);
        s.bombsDropped++;
      }
      if (s.t > 5) {
        this.group.remove(s.jet);
        this.strikes.splice(i, 1);
      }
    }
    // ---------------------------------------------------------------- helicopters
    for (let i = this.helis.length - 1; i >= 0; i--) {
      const h = this.helis[i];
      h.t += dt;
      const root = h.model.root;
      const leaving = h.t > h.life;
      // fly in, orbit, fly out
      h.angle += dt * 0.11;
      const radius = 34;
      const orbit = new THREE.Vector3(this.center.x + Math.sin(h.angle) * radius, 30, this.center.z + Math.cos(h.angle) * radius);
      let want = orbit;
      if (leaving) want = root.position.clone().add(new THREE.Vector3(Math.sin(h.angle), 0.15, Math.cos(h.angle)).multiplyScalar(60));
      const prev = root.position.clone();
      root.position.lerp(want, 1 - Math.exp(-(h.t < 4 ? 0.6 : 1.1) * dt));
      const vel = root.position.clone().sub(prev).divideScalar(Math.max(dt, 1e-4));
      // face the target (or travel direction) and bank
      const look = h.target && h.target.alive ? h.target.position : root.position.clone().add(vel);
      const yaw = Math.atan2(-(look.x - root.position.x), -(look.z - root.position.z));
      let dy = yaw - root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      root.rotation.y += dy * (1 - Math.exp(-2 * dt));
      h.model.body.rotation.z = THREE.MathUtils.clamp(-dy * 0.4, -0.35, 0.35);
      h.model.body.rotation.x = THREE.MathUtils.clamp(-vel.length() * 0.01, -0.25, 0.1);
      h.model.mainRotor.rotation.y += dt * 38;
      h.model.tailRotor.rotation.x += dt * 60;
      h.sound?.setPos(root.position);
      if (leaving) {
        if (h.t > h.life + 7) {
          h.sound?.stop();
          this.group.remove(root);
          this.helis.splice(i, 1);
        }
        continue;
      }
      // targeting
      h.retarget -= dt;
      const gun = h.model.gun.getWorldPosition(new THREE.Vector3());
      if (h.retarget <= 0) {
        h.retarget = 0.6;
        h.target = null;
        let best = 1e9;
        const eye = new THREE.Vector3();
        for (const c of this.combatants()) {
          if (!c.alive || c.team === h.team) continue;
          const d = c.position.distanceTo(root.position);
          if (d > 110 || d > best) continue;
          c.eyePosition(eye);
          if (!this.world.lineOfSight(gun, eye)) continue;
          best = d;
          h.target = c;
        }
      }
      h.cooldown -= dt;
      if (h.target && h.target.alive && h.t > 4 && h.cooldown <= 0) {
        if (h.burst <= 0) {
          h.burst = 12;
          h.cooldown = 1.1;
          continue;
        }
        h.burst--;
        h.cooldown = 0.085;
        const aim = h.target.position.clone();
        aim.y += 1.1;
        const dir = aim.sub(gun).normalize();
        const out = new THREE.Vector3();
        randomInCone(dir, 0.022, out);
        this.ballistics.fire(h.owner, gun, out, gun, HELI_GUN, true);
        this.fx.muzzleFlash(gun, out, 1.6);
        audio.gunshot({ thump: 55, crack: 700, decay: 0.12, tail: 1.6, gain: 1.1 }, gun);
      }
    }
  }

  clear() {
    for (const s of this.strikes) this.group.remove(s.jet);
    for (const h of this.helis) {
      h.sound?.stop();
      this.group.remove(h.model.root);
    }
    this.strikes = [];
    this.helis = [];
    this.uavUntil.blue = this.uavUntil.red = -1;
    this.time = 0;
  }
}
