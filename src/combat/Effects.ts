import * as THREE from 'three';
import { ParticleSystem } from '../systems/ParticleSystem';
import { softParticle, smokeParticle, sparkParticle, bulletHoleTexture, scorchTexture, muzzleFlashTexture } from '../assets/ProceduralTextures';
import type { Surface } from '../core/types';
import { rand } from '../core/math';

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
  from: THREE.Vector3;
  dir: THREE.Vector3;
  len: number;
  dist: number;
  speed: number;
}

interface FlashLight {
  light: THREE.PointLight;
  life: number;
  max: number;
  base: number;
}

/** Visual effects: particles, tracers, decals, muzzle flashes, explosion lights. */
export class Effects {
  readonly group = new THREE.Group();
  readonly additive: ParticleSystem;
  readonly smoke: ParticleSystem;
  readonly dust: ParticleSystem;
  private tracers: Tracer[] = [];
  private tracerPool: THREE.Mesh[] = [];
  private decals: THREE.InstancedMesh;
  private decalIndex = 0;
  private scorch: THREE.InstancedMesh;
  private scorchIndex = 0;
  private flashes: FlashLight[] = [];
  private flashSprites: { mesh: THREE.Mesh; life: number }[] = [];
  private flashSpritePool: THREE.Mesh[] = [];
  particleScale = 1;

  constructor() {
    this.group.name = 'effects';
    this.additive = new ParticleSystem(3000, sparkParticle(), true);
    this.smoke = new ParticleSystem(2500, smokeParticle(), false);
    this.dust = new ParticleSystem(1500, softParticle(), false);
    this.group.add(this.smoke.points, this.dust.points, this.additive.points);

    const tracerGeo = new THREE.BoxGeometry(0.018, 0.018, 1);
    tracerGeo.translate(0, 0, 0.5);
    const tracerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.2, 1.8), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.visible = false;
      m.frustumCulled = false;
      this.group.add(m);
      this.tracerPool.push(m);
    }

    const decalGeo = new THREE.PlaneGeometry(0.11, 0.11);
    const decalMat = new THREE.MeshStandardMaterial({ map: bulletHoleTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.9 });
    this.decals = new THREE.InstancedMesh(decalGeo, decalMat, 400);
    this.decals.count = 0;
    this.decals.frustumCulled = false;
    this.decals.renderOrder = 1;
    this.group.add(this.decals);

    const scorchGeo = new THREE.PlaneGeometry(3.6, 3.6);
    const scorchMat = new THREE.MeshStandardMaterial({ map: scorchTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: 1 });
    this.scorch = new THREE.InstancedMesh(scorchGeo, scorchMat, 24);
    this.scorch.count = 0;
    this.scorch.frustumCulled = false;
    this.group.add(this.scorch);

    const flashGeo = new THREE.PlaneGeometry(0.5, 0.5);
    const flashMat = new THREE.MeshBasicMaterial({ map: muzzleFlashTexture(), color: new THREE.Color(3, 2.4, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(flashGeo, flashMat);
      m.visible = false;
      this.group.add(m);
      this.flashSpritePool.push(m);
    }
  }

  /** Must be called after construction with the number of dynamic lights to pool. */
  createLights(count: number) {
    for (const f of this.flashes) this.group.remove(f.light);
    this.flashes = [];
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffaa55, 0, 12, 2);
      light.castShadow = false;
      this.group.add(light);
      this.flashes.push({ light, life: 0, max: 0, base: 0 });
    }
  }

  setViewportHeight(h: number) {
    this.additive.setViewportHeight(h);
    this.smoke.setViewportHeight(h);
    this.dust.setViewportHeight(h);
  }

  flashLight(pos: THREE.Vector3, color: number, intensity: number, distance: number, duration: number) {
    let best = this.flashes[0];
    for (const f of this.flashes) if (f.life <= 0 || f.life < best.life) best = f;
    if (!best) return;
    best.light.position.copy(pos);
    best.light.color.setHex(color);
    best.light.distance = distance;
    best.light.intensity = intensity;
    best.base = intensity;
    best.life = duration;
    best.max = duration;
  }

  /** World-space muzzle flash for third person shooters. */
  muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3, scale = 1) {
    const m = this.flashSpritePool.find((s) => !s.visible);
    if (m) {
      m.visible = true;
      m.position.copy(pos);
      m.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
      m.rotateZ(Math.random() * Math.PI);
      m.scale.setScalar(scale * rand(0.8, 1.2));
      this.flashSprites.push({ mesh: m, life: 0.05 });
    }
    this.flashLight(pos, 0xffb060, 6 * scale, 9, 0.06);
    this.smoke.spawn({ x: pos.x, y: pos.y, z: pos.z, vx: dir.x * 1.5, vy: 0.4, vz: dir.z * 1.5, life: 0.7, size0: 0.15, size1: 0.6, r: 0.7, g: 0.7, b: 0.7, alpha: 0.25, drag: 2 });
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3, speed = 380) {
    const m = this.tracerPool.find((t) => !t.visible);
    if (!m) return;
    const dir = to.clone().sub(from);
    const dist = dir.length();
    if (dist < 2) return;
    dir.divideScalar(dist);
    m.visible = true;
    const len = Math.min(dist, rand(3.5, 6));
    this.tracers.push({ mesh: m, life: 1, from: from.clone(), dir, len, dist, speed });
    m.position.copy(from);
    m.lookAt(from.clone().add(dir));
    m.scale.set(1, 1, len);
  }

  bulletHole(point: THREE.Vector3, normal: THREE.Vector3) {
    const i = this.decalIndex++ % 400;
    _q.setFromUnitVectors(_z, normal);
    _q.multiply(_q2.setFromAxisAngle(_z, Math.random() * Math.PI * 2));
    const s = rand(0.7, 1.3);
    _m.compose(_p.copy(point).addScaledVector(normal, 0.004), _q, _s.set(s, s, s));
    this.decals.setMatrixAt(i, _m);
    this.decals.count = Math.min(400, Math.max(this.decals.count, i + 1));
    this.decals.instanceMatrix.needsUpdate = true;
  }

  scorchMark(point: THREE.Vector3) {
    const i = this.scorchIndex++ % 24;
    _q.setFromUnitVectors(_z, _up);
    _q.multiply(_q2.setFromAxisAngle(_z, Math.random() * Math.PI * 2));
    _m.compose(_p.copy(point).setY(point.y + 0.03), _q, _s.set(1, 1, 1));
    this.scorch.setMatrixAt(i, _m);
    this.scorch.count = Math.min(24, Math.max(this.scorch.count, i + 1));
    this.scorch.instanceMatrix.needsUpdate = true;
  }

  /** Bullet impact particles depending on the surface. */
  impact(point: THREE.Vector3, normal: THREE.Vector3, surface: Surface) {
    const k = this.particleScale;
    const n = normal;
    if (surface === 'water') return this.splash(point, 1);
    const sparks = surface === 'metal' ? 10 : surface === 'concrete' || surface === 'asphalt' ? 3 : 0;
    for (let i = 0; i < sparks * k; i++) {
      this.additive.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: n.x * rand(2, 6) + rand(-3, 3), vy: n.y * rand(2, 6) + rand(0, 4), vz: n.z * rand(2, 6) + rand(-3, 3),
        life: rand(0.15, 0.4), size0: 0.06, size1: 0.01, r: 1, g: 0.75, b: 0.4, gravity: 12, drag: 1,
      });
    }
    let col: [number, number, number] = [0.62, 0.6, 0.56];
    let amount = 6;
    if (surface === 'wood') col = [0.45, 0.36, 0.26];
    else if (surface === 'dirt' || surface === 'gravel') { col = [0.42, 0.37, 0.3]; amount = 10; }
    else if (surface === 'metal') { col = [0.4, 0.4, 0.4]; amount = 3; }
    else if (surface === 'glass') { col = [0.8, 0.85, 0.9]; amount = 4; }
    else if (surface === 'flesh') return this.blood(point, n);
    for (let i = 0; i < amount * k; i++) {
      this.dust.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: n.x * rand(0.5, 2.5) + rand(-0.6, 0.6), vy: n.y * rand(0.5, 2.5) + rand(0, 1.2), vz: n.z * rand(0.5, 2.5) + rand(-0.6, 0.6),
        life: rand(0.5, 1.2), size0: 0.05, size1: rand(0.25, 0.5), r: col[0], g: col[1], b: col[2], alpha: 0.6, gravity: 1.5, drag: 2.5,
      });
    }
    // debris chips
    for (let i = 0; i < 4 * k; i++) {
      this.dust.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: n.x * rand(2, 5) + rand(-2, 2), vy: rand(1, 4), vz: n.z * rand(2, 5) + rand(-2, 2),
        life: rand(0.4, 0.8), size0: 0.035, size1: 0.03, r: col[0] * 0.6, g: col[1] * 0.6, b: col[2] * 0.6, gravity: 14,
      });
    }
  }

  /** Water thrown up by a bullet, a boot (small) or a blast (big). */
  splash(p: THREE.Vector3, size: number) {
    const k = Math.max(0.5, this.particleScale);
    for (let i = 0; i < 12 * k * Math.min(3, size); i++) {
      const s = Math.sqrt(size);
      this.dust.spawn({
        x: p.x + rand(-0.06, 0.06) * size, y: p.y, z: p.z + rand(-0.06, 0.06) * size,
        vx: rand(-0.9, 0.9) * s, vy: rand(1.2, 4.6) * s, vz: rand(-0.9, 0.9) * s,
        life: rand(0.3, 0.75), size0: 0.05 * s, size1: rand(0.04, 0.2) * s, r: 0.78, g: 0.84, b: 0.88, alpha: 0.6, gravity: 11, drag: 0.6,
      });
    }
  }

  /** Tiny rain splash on the ground. */
  rainSplash(p: THREE.Vector3) {
    for (let i = 0; i < 3; i++) {
      this.dust.spawn({
        x: p.x, y: p.y, z: p.z,
        vx: rand(-0.6, 0.6), vy: rand(0.8, 1.6), vz: rand(-0.6, 0.6),
        life: rand(0.15, 0.3), size0: 0.02, size1: 0.012, r: 0.75, g: 0.8, b: 0.88, alpha: 0.5, gravity: 9,
      });
    }
  }

  blood(point: THREE.Vector3, dir: THREE.Vector3) {
    const k = this.particleScale;
    for (let i = 0; i < 12 * k; i++) {
      this.dust.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: dir.x * rand(0.5, 3) + rand(-1, 1), vy: rand(-0.5, 1.5), vz: dir.z * rand(0.5, 3) + rand(-1, 1),
        life: rand(0.3, 0.7), size0: 0.08, size1: rand(0.25, 0.45), r: 0.35, g: 0.02, b: 0.02, alpha: 0.85, gravity: 4, drag: 3,
      });
    }
  }

  explosion(pos: THREE.Vector3) {
    const k = this.particleScale;
    for (let i = 0; i < 40 * k; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2;
      const sp = rand(4, 14);
      this.additive.spawn({
        x: pos.x, y: pos.y + 0.3, z: pos.z,
        vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp + 2, vz: Math.sin(a) * Math.cos(e) * sp,
        life: rand(0.3, 1.1), size0: 0.12, size1: 0.02, r: 1, g: 0.7, b: 0.3, gravity: 9, drag: 0.8,
      });
    }
    for (let i = 0; i < 18 * k; i++) {
      this.additive.spawn({
        x: pos.x + rand(-0.6, 0.6), y: pos.y + rand(0.2, 1.2), z: pos.z + rand(-0.6, 0.6),
        vx: rand(-3, 3), vy: rand(1, 5), vz: rand(-3, 3),
        life: rand(0.25, 0.5), size0: rand(1.2, 2.2), size1: rand(3, 4.5), r: 1, g: 0.55, b: 0.2, alpha: 0.9, drag: 4,
      });
    }
    for (let i = 0; i < 26 * k; i++) {
      this.smoke.spawn({
        x: pos.x + rand(-1, 1), y: pos.y + rand(0.3, 1.5), z: pos.z + rand(-1, 1),
        vx: rand(-2.5, 2.5), vy: rand(1, 4), vz: rand(-2.5, 2.5),
        life: rand(2.5, 5), size0: rand(1.5, 2.5), size1: rand(5, 8), r: 0.18, g: 0.17, b: 0.16, alpha: 0.75, drag: 1.2, gravity: -0.3, fadeIn: 0.05,
      });
    }
    for (let i = 0; i < 16 * k; i++) {
      this.dust.spawn({
        x: pos.x, y: pos.y + 0.2, z: pos.z,
        vx: rand(-7, 7), vy: rand(3, 9), vz: rand(-7, 7),
        life: rand(0.8, 1.6), size0: 0.08, size1: 0.06, r: 0.25, g: 0.22, b: 0.2, gravity: 14,
      });
    }
    this.flashLight(_p.copy(pos).setY(pos.y + 1), 0xff8030, 60, 28, 0.45);
  }

  glassShatter(point: THREE.Vector3, dir: THREE.Vector3) {
    for (let i = 0; i < 30 * this.particleScale; i++) {
      this.additive.spawn({
        x: point.x + rand(-0.4, 0.4), y: point.y + rand(-0.5, 0.5), z: point.z + rand(-0.4, 0.4),
        vx: dir.x * rand(1, 4) + rand(-1, 1), vy: rand(-1, 2), vz: dir.z * rand(1, 4) + rand(-1, 1),
        life: rand(0.5, 1.0), size0: 0.05, size1: 0.04, r: 0.35, g: 0.4, b: 0.45, gravity: 12,
      });
    }
  }

  /** Continuous emitters: fire and smoke columns. */
  fire(pos: THREE.Vector3, dt: number, strength = 1) {
    const k = this.particleScale;
    if (Math.random() < 30 * dt * k * strength) {
      this.additive.spawn({
        x: pos.x + rand(-0.25, 0.25), y: pos.y + 0.1, z: pos.z + rand(-0.25, 0.25),
        vx: rand(-0.2, 0.2), vy: rand(1.2, 2.4), vz: rand(-0.2, 0.2),
        life: rand(0.4, 0.9), size0: rand(0.5, 0.9) * strength, size1: 0.1, r: 1, g: rand(0.45, 0.6), b: 0.15, alpha: 0.8,
      });
    }
    if (Math.random() < 8 * dt * k) {
      this.smoke.spawn({
        x: pos.x + rand(-0.2, 0.2), y: pos.y + 1.2, z: pos.z + rand(-0.2, 0.2),
        vx: rand(-0.3, 0.3) + 0.4, vy: rand(1, 1.8), vz: rand(-0.3, 0.3),
        life: rand(3, 5), size0: 0.6, size1: rand(3, 4.5), r: 0.12, g: 0.11, b: 0.1, alpha: 0.45, fadeIn: 0.1,
      });
    }
  }

  smokeColumn(pos: THREE.Vector3, dt: number) {
    if (Math.random() < 5 * dt * this.particleScale) {
      this.smoke.spawn({
        x: pos.x + rand(-0.5, 0.5), y: pos.y, z: pos.z + rand(-0.5, 0.5),
        vx: rand(0.2, 0.8), vy: rand(1.2, 2.2), vz: rand(-0.3, 0.3),
        life: rand(7, 11), size0: 1.2, size1: rand(7, 11), r: 0.14, g: 0.13, b: 0.13, alpha: 0.4, fadeIn: 0.1,
      });
    }
  }

  update(dt: number) {
    this.additive.update(dt);
    this.smoke.update(dt);
    this.dust.update(dt);
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.dist -= t.speed * dt;
      const travelled = t.speed * dt;
      t.from.addScaledVector(t.dir, travelled);
      if (t.dist <= 0) {
        t.mesh.visible = false;
        this.tracers.splice(i, 1);
        continue;
      }
      t.mesh.position.copy(t.from);
      t.mesh.scale.z = Math.min(t.len, t.dist);
    }
    for (let i = this.flashSprites.length - 1; i >= 0; i--) {
      const f = this.flashSprites[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.visible = false;
        this.flashSprites.splice(i, 1);
      }
    }
    for (const f of this.flashes) {
      if (f.life > 0) {
        f.life -= dt;
        f.light.intensity = Math.max(0, f.base * (f.life / f.max));
      } else f.light.intensity = 0;
    }
  }

  clear() {
    this.additive.clear();
    this.smoke.clear();
    this.dust.clear();
    for (const t of this.tracers) t.mesh.visible = false;
    this.tracers = [];
    this.decals.count = 0;
    this.scorch.count = 0;
  }
}

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _up = new THREE.Vector3(0, 1, 0);
