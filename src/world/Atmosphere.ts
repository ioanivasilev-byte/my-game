import * as THREE from 'three';
import { assets } from '../assets/AssetManager';
import type { QualityProfile } from '../core/Settings';
import type { CityInfo } from './CityMap';
import type { Effects } from '../combat/Effects';
import { rand } from '../core/math';
import { LampGlow } from './Lamps';

interface LightSource {
  pos: THREE.Vector3;
  kind: 'lamp' | 'fire' | 'interior';
  color: number;
  power: number;
  /** Index of its fitting, -1 for a fire. */
  id: number;
  flicker: number;
  phase: number;
  broken: boolean;
}

/** Sky, fog, sun with shadows, ambient/environment light and a pooled set of local point lights. */
export class Atmosphere {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private pool: THREE.PointLight[] = [];
  private sources: LightSource[] = [];
  private assignTimer = 0;
  private assigned: (LightSource | null)[] = [];
  private want: LightSource[] = [];
  readonly sunDir = new THREE.Vector3(0.72, 0.28, 0.63).normalize();
  private shadowDist = 70;
  /** Redraw the shadow map every n-th frame. */
  private shadowEvery = 1;
  private shadowFrame = 0;
  private readonly glow: LampGlow;
  /** Per fitting: how bright it burns, and how far a real light stands in for its pool on the ground. */
  private readonly on: Float32Array;
  private readonly real: Float32Array;
  private weight: number[] = [];
  private dustTimer = 0;
  /** Street/interior light brightness multiplier (weather). */
  lampScale = 1;
  private readonly hilly: boolean;

  constructor(private readonly scene: THREE.Scene, info: CityInfo) {
    this.hilly = !!info.theme;
    const sky = assets.sky(info.theme);
    if (sky.sun) this.sunDir.set(...sky.sun).normalize();
    if (sky.hdr) {
      scene.background = sky.hdr;
      scene.backgroundIntensity = 0.55;
      scene.backgroundBlurriness = 0.02;
    } else scene.background = new THREE.Color(0x56606c);
    if (sky.env) {
      scene.environment = sky.env;
      scene.environmentIntensity = 0.55;
    }
    scene.fog = new THREE.FogExp2(0x6d6f73, 0.0105);
    // training ground: the low sun stands behind the shooter, never behind the targets
    const turn = info.training ? Math.PI : 0;
    scene.backgroundRotation.y = scene.environmentRotation.y = turn;
    if (turn) this.sunDir.set(-this.sunDir.x, this.sunDir.y, -this.sunDir.z);

    this.sun = new THREE.DirectionalLight(0xffb27c, 2.4);
    this.sun.position.copy(this.sunDir).multiplyScalar(120);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0x8ea4c4, 0x3b342d, 0.55);
    scene.add(this.hemi);

    info.fittings?.forEach((l, id) => {
      const odd = !info.training && !info.theme, broken = l.indoor && odd && Math.random() < 0.15;
      this.sources.push({ pos: l.pos, kind: l.indoor ? 'interior' : 'lamp', color: l.color, power: l.color === 0xff3020 ? 0.25 : 1, id, flicker: odd && Math.random() < 0.3 ? 1 : 0, phase: Math.random() * 10, broken });
    });
    for (const p of info.fires) this.sources.push({ pos: p.clone().setY(p.y + 0.8), kind: 'fire', color: 0xff7a30, power: 1, id: -1, flicker: 1, phase: Math.random() * 10, broken: false });

    const lamps = info.fittings ?? [];
    this.glow = new LampGlow(lamps);
    scene.add(this.glow.root);
    this.on = new Float32Array(lamps.length);
    this.real = new Float32Array(lamps.length);
  }

  /** Remove all lights and sprites this atmosphere added (map change). */
  dispose() {
    this.scene.remove(this.sun, this.sun.target, this.hemi);
    this.sun.shadow.dispose();
    for (const l of this.pool) this.scene.remove(l);
    this.scene.remove(this.glow.root);
    this.glow.dispose();
    this.pool = [];
  }

  get fireSources() {
    return this.sources.filter((s) => s.kind === 'fire').map((s) => s.pos);
  }

  applyQuality(q: QualityProfile, renderer: THREE.WebGLRenderer) {
    this.sun.castShadow = q.shadows;
    this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    this.shadowDist = q.shadowDistance;
    this.shadowEvery = q.shadowEvery ?? 1;
    const cam = this.sun.shadow.camera;
    cam.left = -q.shadowDistance;
    cam.right = q.shadowDistance;
    cam.top = q.shadowDistance;
    cam.bottom = -q.shadowDistance;
    cam.near = 1;
    cam.far = 300;
    cam.updateProjectionMatrix();
    renderer.shadowMap.enabled = q.shadows;
    renderer.shadowMap.type = q.softShadows ? THREE.PCFShadowMap : THREE.PCFShadowMap;
    // rebuild local light pool
    for (const l of this.pool) this.scene.remove(l);
    this.pool = [];
    for (let i = 0; i < q.maxPointLights; i++) {
      const l = new THREE.PointLight(0xffaa66, 0, 18, 2);
      l.castShadow = false;
      this.scene.add(l);
      this.pool.push(l);
    }
    this.assigned = this.pool.map(() => null);
    this.weight = this.pool.map(() => 0);
    this.assignTimer = 0;
    (this.scene.fog as THREE.FogExp2).density = q.drawDistance < 200 ? 0.014 : 0.0105;
  }

  update(dt: number, time: number, camPos: THREE.Vector3, effects: Effects) {
    const sh = this.sun.shadow;
    sh.autoUpdate = this.shadowEvery <= 1;
    if (!sh.autoUpdate && (++this.shadowFrame % this.shadowEvery === 0 || !sh.map)) sh.needsUpdate = true;
    // shadow camera follows the player, snapped to texels to avoid shimmering
    const texel = (this.shadowDist * 2) / this.sun.shadow.mapSize.x;
    const cx = Math.round(camPos.x / texel) * texel, cz = Math.round(camPos.z / texel) * texel;
    // on hilly maps the middle of the shadowed box rises and falls with the player
    const cy = this.hilly ? Math.round(camPos.y / 4) * 4 : 0;
    this.sun.target.position.set(cx, cy, cz);
    this.sun.position.set(cx + this.sunDir.x * 120, cy + this.sunDir.y * 120, cz + this.sunDir.z * 120);
    this.sun.target.updateMatrixWorld();

    // the nearest sources get the pooled lights; a light fades out before it moves to another lamp
    this.assignTimer -= dt;
    const first = !this.assigned.some(Boolean);
    if (this.assignTimer <= 0) {
      this.assignTimer = 0.25;
      this.want = this.sources
        .filter((s) => !s.broken)
        .map((s) => ({ s, d: s.pos.distanceToSquared(camPos) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, this.pool.length)
        .map((e) => e.s);
    }
    const free = this.want.filter((s) => !this.assigned.includes(s));
    this.real.fill(0);
    this.sources.forEach((s) => {
      if (s.id < 0) return;
      let f = s.broken ? 0 : 1;
      if (f && s.flicker) {
        const w = Math.sin(time * 2.3 + s.phase) + Math.sin(time * 7.1 + s.phase * 3);
        if (w > 1.62) f = Math.random() < 0.5 ? 0.1 : 1;
      }
      this.on[s.id] = f;
    });
    for (let i = 0; i < this.pool.length; i++) {
      const l = this.pool[i];
      let s = this.assigned[i];
      const keep = !!s && this.want.includes(s);
      this.weight[i] = first ? 0 : THREE.MathUtils.clamp(this.weight[i] + (keep ? dt : -dt) * 2.5, 0, 1);
      if (!keep && this.weight[i] <= 0) {
        s = this.assigned[i] = free.shift() ?? null;
        if (s) {
          l.position.copy(s.pos);
          l.color.setHex(s.color);
          l.distance = s.kind === 'lamp' ? 24 : 14;
          if (first) this.weight[i] = 1;
        }
      }
      if (!s) {
        l.intensity = 0;
        continue;
      }
      let base = (s.kind === 'lamp' ? 26 : s.kind === 'fire' ? 9 : 11) * this.lampScale * s.power;
      if (s.kind === 'fire') base *= 0.75 + Math.sin(time * 13 + s.phase) * 0.12 + Math.sin(time * 27 + s.phase * 2) * 0.1 + rand(-0.06, 0.06);
      else {
        base *= this.on[s.id];
        this.real[s.id] = this.weight[i];
      }
      l.intensity = base * this.weight[i];
    }
    this.glow.update(this.on, this.real, this.lampScale, (this.scene.fog as THREE.FogExp2).density);
    // fires emit particles
    for (const s of this.sources) if (s.kind === 'fire' && s.pos.distanceToSquared(camPos) < 120 * 120) effects.fire(s.pos.clone().setY(s.pos.y - 0.8), dt);
    // ambient dust motes around the camera
    this.dustTimer -= dt;
    if (this.dustTimer <= 0) {
      this.dustTimer = 0.05;
      effects.dust.spawn({
        x: camPos.x + rand(-12, 12), y: camPos.y + rand(-1, 4), z: camPos.z + rand(-12, 12),
        vx: rand(0.1, 0.5), vy: rand(-0.05, 0.05), vz: rand(-0.2, 0.2),
        life: rand(4, 8), size0: 0.025, size1: 0.025, r: 0.9, g: 0.85, b: 0.75, alpha: 0.35, fadeIn: 0.3,
      });
    }
  }
}
