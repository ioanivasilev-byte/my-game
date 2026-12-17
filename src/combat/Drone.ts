import * as THREE from 'three';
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
  private rotors: THREE.Mesh[] = [];
  private spotT = 0;
  private hum: { setPos: (p: THREE.Vector3) => void; stop: () => void } | null = null;
  onSpot: ((c: Combatant) => void) | null = null;

  constructor(private readonly world: CollisionWorld) {
    const body = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.5, metalness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
    const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 3, 0.6) });
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.22), body);
    const cam = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), dark);
    cam.position.set(0, -0.04, -0.1);
    this.mesh.add(core, cam);
    for (const [x, z] of [[0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.23), body);
      arm.position.set(x / 2, 0, z / 2);
      arm.rotation.y = Math.atan2(x, z);
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), dark);
      motor.position.set(x, 0.02, z);
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.004, 0.02), dark);
      rotor.position.set(x, 0.045, z);
      this.rotors.push(rotor);
      this.mesh.add(arm, motor, rotor);
    }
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
