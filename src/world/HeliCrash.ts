import * as THREE from 'three';
import { buildHelicopter, type HeliModel } from '../combat/Aircraft';
import type { Effects } from '../combat/Effects';
import type { Ballistics } from '../combat/Ballistics';
import { audio } from '../audio/AudioEngine';
import { rand } from '../core/math';

const FLY = 9; // seconds from entry to impact

/**
 * Scripted map event: a damaged transport helicopter limps over the city, spins out and crashes
 * onto an open square, leaving a burning wreck. Runs identically on every machine (online the host
 * picks the site and time); blast damage is only applied to locally simulated soldiers.
 */
export class HeliCrash {
  private model: HeliModel | null = null;
  private wreck: THREE.Group | null = null;
  private t = 0;
  readonly site = new THREE.Vector3();
  private from = new THREE.Vector3();
  private sound: { setPos: (p: THREE.Vector3) => void; stop: () => void } | null = null;
  private crashed = false;
  private fireT = 0;
  /** Called once on impact (center message etc.). */
  onImpact: ((p: THREE.Vector3) => void) | null = null;
  active = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly fx: Effects,
    private readonly ballistics: Ballistics,
    private readonly floor: (x: number, z: number) => number,
  ) {}

  /** Where the helicopter or its wreck is. */
  place(out: THREE.Vector3) {
    return out.copy(this.model && !this.crashed ? this.model.root.position : this.site);
  }

  /** Start the event at an open site from a given approach angle. */
  start(site: THREE.Vector3, angle: number) {
    this.clear();
    this.active = true;
    this.crashed = false;
    this.t = 0;
    this.site.copy(site).setY(this.floor(site.x, site.z));
    this.from.set(site.x + Math.sin(angle) * 170, 55, site.z + Math.cos(angle) * 170);
    this.model = buildHelicopter();
    this.scene.add(this.model.root);
    this.model.root.position.copy(this.from);
    this.sound = audio.rotor();
  }

  update(dt: number) {
    if (!this.active) return;
    this.t += dt;
    const m = this.model;
    if (m && !this.crashed) {
      const k = Math.min(1, this.t / FLY);
      // ease towards the site, dropping faster at the end
      const pos = m.root.position;
      pos.lerpVectors(this.from, this.site, k * k * (3 - 2 * k) * 0.92 + k * 0.08);
      pos.y = THREE.MathUtils.lerp(55, this.site.y + 1.2, Math.pow(k, 1.8));
      const spin = Math.max(0, (k - 0.45) / 0.55);
      m.root.rotation.set(Math.sin(this.t * 3) * 0.15 * spin + spin * 0.35, Math.atan2(this.from.x - this.site.x, this.from.z - this.site.z) + spin * spin * 14, Math.sin(this.t * 2.3) * 0.25 * spin);
      m.mainRotor.rotation.y += dt * (40 - spin * 18);
      m.tailRotor.rotation.x += dt * 50 * (1 - spin);
      this.sound?.setPos(pos);
      // engine fire and smoke trail
      for (let i = 0; i < 3; i++) {
        this.fx.smoke.spawn({ x: pos.x + rand(-0.5, 0.5), y: pos.y + 1, z: pos.z + rand(-0.5, 0.5), vx: rand(-0.5, 0.5), vy: rand(0.5, 1.5), vz: rand(-0.5, 0.5), life: rand(2.5, 4), size0: 0.8, size1: 4, r: 0.12, g: 0.11, b: 0.1, alpha: 0.55, drag: 0.5 });
      }
      if (k > 0.3) this.fx.fire(pos.clone().setY(pos.y + 0.6), dt, 1.5);
      if (this.t >= FLY) this.impact();
      return;
    }
    // burning wreck
    if (this.wreck) {
      this.fireT += dt;
      this.fx.fire(this.site.clone().setY(this.site.y + 0.4), dt, 2);
      this.fx.smokeColumn(this.site.clone().setY(this.site.y + 1.5), dt);
      if (this.fireT > 75) this.active = false;
    }
  }

  private impact() {
    this.crashed = true;
    const m = this.model!;
    const p = this.site.clone().setY(this.site.y + 0.5);
    this.ballistics.explode(p, 10, 230, null, 'HELI CRASH');
    this.fx.explosion(p.clone().add(new THREE.Vector3(2, 0.5, 1)));
    this.fx.flashLight(p.clone().setY(p.y + 3), 0xff8a3a, 120, 45, 0.9);
    this.sound?.stop();
    this.sound = null;
    // leave a blackened, broken airframe
    m.root.position.copy(this.site).setY(this.site.y + 0.9);
    m.root.rotation.set(0.12, m.root.rotation.y, 0.55);
    m.mainRotor.rotation.z = 0.4;
    m.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (mat.color) mat.color.multiplyScalar(0.25);
      mat.roughness = 1;
      mesh.material = mat;
      mesh.castShadow = true;
    });
    this.wreck = m.root;
    this.model = null;
    this.fireT = 0;
    this.onImpact?.(p);
  }

  clear() {
    this.sound?.stop();
    this.sound = null;
    if (this.model) this.scene.remove(this.model.root);
    if (this.wreck) this.scene.remove(this.wreck);
    this.model = null;
    this.wreck = null;
    this.active = false;
  }
}
