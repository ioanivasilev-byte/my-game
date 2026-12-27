import * as THREE from 'three';
import { assets } from '../assets/AssetManager';
import type { QualityProfile } from '../core/Settings';
import type { CityInfo } from './CityMap';
import type { Effects } from '../combat/Effects';
import { rand } from '../core/math';

interface LightSource {
  pos: THREE.Vector3;
  kind: 'lamp' | 'fire' | 'interior';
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
  readonly sunDir = new THREE.Vector3(0.72, 0.28, 0.63).normalize();
  private shadowDist = 70;
  /** Redraw the shadow map every n-th frame. */
  private shadowEvery = 1;
  private shadowFrame = 0;
  private glowSprites: THREE.Sprite[] = [];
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

    for (const p of info.lamps) this.sources.push({ pos: p, kind: 'lamp', flicker: Math.random() < 0.35 ? 1 : 0, phase: Math.random() * 10, broken: false });
    for (const p of info.fires) this.sources.push({ pos: p.clone().setY(p.y + 0.8), kind: 'fire', flicker: 1, phase: Math.random() * 10, broken: false });
    for (const p of info.interiorLights) this.sources.push({ pos: p, kind: 'interior', flicker: !info.training && Math.random() < 0.4 ? 1 : 0, phase: Math.random() * 10, broken: !info.training && Math.random() < 0.15 });

    // emissive glow sprites for every lamp so distant lights still read
    const glowTex = makeGlow();
    for (const s of this.sources) {
      if (s.broken) continue;
      const color = s.kind === 'lamp' ? 0xffb066 : s.kind === 'fire' ? 0xff7a2a : 0xcfe0ff;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: s.kind === 'fire' ? 0.0 : 0.7 }));
      sp.position.copy(s.pos);
      sp.scale.setScalar(s.kind === 'lamp' ? 1.6 : 0.9);
      scene.add(sp);
      this.glowSprites.push(sp);
    }
  }

  /** Remove all lights and sprites this atmosphere added (map change). */
  dispose() {
    this.scene.remove(this.sun, this.sun.target, this.hemi);
    this.sun.shadow.dispose();
    for (const l of this.pool) this.scene.remove(l);
    for (const s of this.glowSprites) this.scene.remove(s);
    this.pool = [];
    this.glowSprites = [];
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

    // assign nearest sources to pooled lights
    this.assignTimer -= dt;
    if (this.assignTimer <= 0) {
      this.assignTimer = 0.4;
      const sorted = this.sources
        .filter((s) => !s.broken)
        .map((s) => ({ s, d: s.pos.distanceToSquared(camPos) }))
        .sort((a, b) => a.d - b.d);
      for (let i = 0; i < this.pool.length; i++) {
        const src = sorted[i]?.s ?? null;
        this.assigned[i] = src;
        const l = this.pool[i];
        if (!src) {
          l.intensity = 0;
          continue;
        }
        l.position.copy(src.pos);
        if (src.kind === 'lamp') {
          l.color.setHex(0xffa860);
          l.distance = 22;
        } else if (src.kind === 'fire') {
          l.color.setHex(0xff7a30);
          l.distance = 14;
        } else {
          l.color.setHex(0xd8e6ff);
          l.distance = 13;
        }
      }
    }
    for (let i = 0; i < this.pool.length; i++) {
      const s = this.assigned[i];
      if (!s) continue;
      let base = (s.kind === 'lamp' ? 14 : s.kind === 'fire' ? 9 : 6) * this.lampScale;
      if (s.kind === 'fire') base *= 0.75 + Math.sin(time * 13 + s.phase) * 0.12 + Math.sin(time * 27 + s.phase * 2) * 0.1 + rand(-0.06, 0.06);
      else if (s.flicker) {
        const f = Math.sin(time * 2.3 + s.phase) + Math.sin(time * 7.1 + s.phase * 3);
        if (f > 1.55) base *= Math.random() < 0.5 ? 0.05 : 1;
      }
      this.pool[i].intensity = base;
    }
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

function makeGlow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
