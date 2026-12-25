import * as THREE from 'three';
import { Kit } from '../world/VehicleKit';
import type { Combatant } from '../core/types';
import type { CollisionWorld } from '../world/CollisionWorld';
import type { Input } from '../core/Input';
import { audio } from '../audio/AudioEngine';
import { clamp } from '../core/math';
import { IS_TOUCH } from '../core/Device';

export const DRONE = { battery: 22, cooldown: 40, speed: 9, range: 70, spotRange: 48 };

/**
 * Recon quadcopter. While it flies, the player's soldier stands still and the camera rides the
 * drone: fly where you look, and every enemy the camera sees is marked for the whole team.
 */
export class Drone {
  readonly mesh = new THREE.Group();
  active = false;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  battery = 0;
  cooldown = 0;
  /** Enemies the drone currently has in view (for the HUD). */
  inView = 0;
  private home = new THREE.Vector3();
  private rotors: THREE.Object3D[] = [];
  private spotT = 0;
  private hum: { setPos: (p: THREE.Vector3) => void; stop: () => void } | null = null;
  onSpot: ((c: Combatant) => void) | null = null;

  constructor(private readonly world: CollisionWorld) {
    const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 3, 0.6) });
    const K = new Kit({ scale: 0.3 });
    // shell, battery, camera on its gimbal, folding arms with motors, landing feet
    K.box('paint', 0x3a3e42, 0.1, 0.055, 0.22, 0, 0.005, 0, 0.022);
    K.box('matte', 0x17191b, 0.07, 0.02, 0.13, 0, 0.036, 0.03, 0.008);
    K.box('matte', 0x17191b, 0.05, 0.035, 0.03, 0, -0.03, -0.1, 0.008);
    K.sphere('matte', 0x101214, 0.026, 0, -0.045, -0.115, [1, 1, 1], 14);
    K.cyl('lamp', 0x1b2733, 'z', 0.015, 0.012, 0, -0.045, -0.139, 14);
    for (const [x, z] of [[0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) {
      K.rod('paint', 0x3a3e42, [Math.sign(x) * 0.04, 0.005, Math.sign(z) * 0.08], [x, 0.008, z], 0.011, 8);
      K.cyl('metal', 0x8a8e91, 'y', 0.019, 0.032, x, 0.022, z, 14);
      K.rod('matte', 0x17191b, [x, 0.005, z], [x * 1.05, -0.045, z * 1.05], 0.006, 6);
      const rotor = new THREE.Group(), R = new Kit({ scale: 0.3 });
      R.box('matte', 0x121314, 0.2, 0.003, 0.018, 0, 0, 0, 0.001, 0.1);
      R.cyl('metal', 0x8a8e91, 'y', 0.008, 0.01, 0, 0, 0, 8);
      R.build(rotor);
      rotor.position.set(x, 0.045, z);
      this.rotors.push(rotor);
      this.mesh.add(rotor);
    }
    K.build(this.mesh);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), led);
    l.position.set(0, 0.035, 0.1);
    this.mesh.add(l);
    this.mesh.visible = false;
  }

  get ready() {
    return !this.active && this.cooldown <= 0;
  }

  launch(from: THREE.Vector3, yaw: number) {
    if (!this.ready) return false;
    this.active = true;
    this.battery = DRONE.battery;
    this.home.copy(from);
    this.pos.copy(from).add(new THREE.Vector3(-Math.sin(yaw) * 0.6, 0.4, -Math.cos(yaw) * 0.6));
    this.yaw = yaw;
    this.pitch = -0.1;
    // the camera rides inside the drone, so its body stays hidden on this machine
    this.mesh.visible = false;
    this.hum = audio.droneHum();
    audio.click(null, 2200, 0.4);
    return true;
  }

  recall() {
    if (!this.active) return;
    this.active = false;
    this.cooldown = DRONE.cooldown;
    this.mesh.visible = false;
    this.hum?.stop();
    this.hum = null;
    this.inView = 0;
  }

  /** Fly from input. Returns false when the flight ended this frame. */
  update(dt: number, input: Input | null, sens: number, enemies: Combatant[]) {
    if (!this.active) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      return false;
    }
    this.battery -= dt;
    if (this.battery <= 0) {
      this.recall();
      return false;
    }
    let fx = 0, fz = 0, up = 0;
    if (input) {
      const k = 0.0022 * sens;
      this.yaw -= input.mouseDX * k;
      this.pitch = clamp(this.pitch - input.mouseDY * k, -1.3, 1.1);
      if (input.down('KeyW')) fz += 1;
      if (input.down('KeyS')) fz -= 1;
      if (input.down('KeyA')) fx -= 1;
      if (input.down('KeyD')) fx += 1;
      if (input.stickActive) {
        fx += input.stickX;
        fz += input.stickY;
      }
      if (input.down('Space')) up += 1;
      if (input.down('ControlLeft') || (!IS_TOUCH && input.down('KeyC'))) up -= 1;
    }
    // fly where the camera points
    const cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    _f.set(-sy * cp, Math.sin(this.pitch), -cy * cp);
    _r.set(cy, 0, -sy);
    _v.set(0, 0, 0).addScaledVector(_f, fz).addScaledVector(_r, fx);
    _v.y += up;
    if (_v.lengthSq() > 1) _v.normalize();
    _v.multiplyScalar(DRONE.speed * dt);
    const len = _v.length();
    if (len > 1e-5) {
      _d.copy(_v).divideScalar(len);
      const hit = this.world.raycast(this.pos, _d, len + 0.3, (b) => !b.penetrable);
      if (!hit) this.pos.add(_v);
      else this.pos.addScaledVector(_d, Math.max(0, hit.dist - 0.3));
    }
    // stay inside the radio range and above the ground
    _v.subVectors(this.pos, this.home);
    if (_v.length() > DRONE.range) this.pos.copy(this.home).addScaledVector(_v.normalize(), DRONE.range);
    const floor = this.world.floorHeight(this.pos.x, this.pos.z, 0.2, this.pos.y + 0.2);
    if (this.pos.y < floor + 0.35) this.pos.y = floor + 0.35;
    this.pos.y = Math.min(this.pos.y, 40);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(-fz * 0.15, this.yaw, fx * 0.15, 'YXZ');
    for (const r of this.rotors) r.rotation.y += dt * 60;
    this.hum?.setPos(this.pos);
    // spotting
    this.spotT -= dt;
    if (this.spotT <= 0) {
      this.spotT = 0.2;
      let n = 0;
      for (const e of enemies) {
        if (!e.alive) continue;
        e.eyePosition(_e);
        _e.y -= 0.3;
        _v.subVectors(_e, this.pos);
        const d = _v.length();
        if (d > DRONE.spotRange) continue;
        if (_v.dot(_f) / d < 0.72) continue;
        if (!this.world.lineOfSight(this.pos, _e)) continue;
        n++;
        this.onSpot?.(e);
      }
      this.inView = n;
    }
    return true;
  }

  applyCamera(cam: THREE.PerspectiveCamera) {
    cam.position.copy(this.pos);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch, this.yaw, 0);
  }
}

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _e = new THREE.Vector3();
