import * as THREE from 'three';
import { soldierAssets } from '../enemies/SoldierAssets';
import type { CollisionWorld } from './CollisionWorld';
import type { Atmosphere } from './Atmosphere';
import { audio } from '../audio/AudioEngine';
import { rand } from '../core/math';
import { settings } from '../core/Settings';
import type { ThemeId } from '../assets/manifest';

export type WeatherId = 'dusk' | 'rain' | 'storm' | 'night' | 'fog';
/** Strength of the light on soldiers in each weather. */
const SEE: Record<WeatherId, number> = { dusk: 0.8, rain: 0.5, storm: 0.35, night: 0.22, fog: 0.8 };
export const WEATHERS: { id: WeatherId; name: string; desc: string }[] = [
  { id: 'dusk', name: 'DUSK', desc: 'Low sun, long shadows, clear air.' },
  { id: 'rain', name: 'RAIN', desc: 'Overcast sky and steady rain. Footsteps are masked.' },
  { id: 'storm', name: 'STORM', desc: 'Heavy rain, thunder and lightning flashes.' },
  { id: 'night', name: 'NIGHT', desc: 'Darkness. Night vision [N] and weapon light [T]. Enemies see less far.' },
  { id: 'fog', name: 'FOG', desc: 'Dense fog: close-quarters fights, short sight lines.' },
];
/** The same weathers under the names that fit a landscape. */
const NAMES: Record<ThemeId, Partial<Record<WeatherId, { name: string; desc: string }>>> = {
  desert: {
    dusk: { name: 'AFTERNOON', desc: 'Hard light, long shadows, clear air.' },
    rain: { name: 'DUSTY WIND', desc: 'Sand in the air takes the edge off long shots.' },
    storm: { name: 'SANDSTORM', desc: 'A wall of sand: close fights, short sight lines.' },
    fog: { name: 'HAZE', desc: 'Dense haze: close-quarters fights, short sight lines.' },
  },
  alpine: { dusk: { name: 'SUNNY', desc: 'High sun, white clouds, clear mountain air.' } },
};
export const weatherInfo = (w: { id: WeatherId; name: string; desc: string }, theme?: ThemeId) => ({ ...w, ...(theme && NAMES[theme][w.id]) });
export const weatherName = (w: WeatherId, theme?: ThemeId) => (theme && NAMES[theme][w]?.name) || (WEATHERS.find((x) => x.id === w)?.name ?? w);
export function pickWeather(choice: WeatherId | 'random'): WeatherId {
  if (choice !== 'random') return choice;
  const r = Math.random();
  return r < 0.34 ? 'dusk' : r < 0.52 ? 'rain' : r < 0.64 ? 'storm' : r < 0.84 ? 'night' : 'fog';
}

interface Look {
  bg: number;
  env: number;
  sun: number;
  sunColor: number;
  hemi: number;
  hemiSky: number;
  hemiGround: number;
  fog: number;
  fogDensity: number;
  lamps: number;
  exposure: number;
  /** Max distance (m) at which AI can spot a target. */
  sight: number;
  rain: number;
  /** Sky blur (0 = sharp HDR); -1 = solid fog colour. */
  blur: number;
}

const LOOKS: Record<WeatherId, Look> = {
  dusk: { bg: 0.55, env: 0.55, sun: 2.4, sunColor: 0xffb27c, hemi: 0.55, hemiSky: 0x8ea4c4, hemiGround: 0x3b342d, fog: 0x6d6f73, fogDensity: 0.0105, lamps: 1, exposure: 1.05, sight: 110, rain: 0, blur: 0.02 },
  rain: { bg: 0.2, env: 0.32, sun: 0.55, sunColor: 0xaab4c2, hemi: 0.62, hemiSky: 0x8692a2, hemiGround: 0x2c2c2e, fog: 0x4c5158, fogDensity: 0.0175, lamps: 1.2, exposure: 1.12, sight: 85, rain: 1, blur: 0.45 },
  storm: { bg: 0.14, env: 0.2, sun: 0.3, sunColor: 0x9aa6b8, hemi: 0.42, hemiSky: 0x6a7686, hemiGround: 0x222326, fog: 0x30353c, fogDensity: 0.021, lamps: 1.35, exposure: 1.15, sight: 70, rain: 1.6, blur: 0.6 },
  night: { bg: 0.035, env: 0.11, sun: 0.5, sunColor: 0x7f9ad0, hemi: 0.42, hemiSky: 0x40527a, hemiGround: 0x0c0c10, fog: 0x090c12, fogDensity: 0.018, lamps: 1.9, exposure: 1.35, sight: 45, rain: 0, blur: 0.1 },
  fog: { bg: 0.3, env: 0.42, sun: 0.8, sunColor: 0xd8d4cc, hemi: 0.7, hemiSky: 0x9aa0a8, hemiGround: 0x3a3936, fog: 0x7d8186, fogDensity: 0.045, lamps: 1.1, exposure: 1.05, sight: 34, rain: 0, blur: -1 },
};

/** Daytime of the landscape maps, by theme: what differs from the city's evening. */
const DAY: Record<ThemeId, Partial<Record<WeatherId, Partial<Look>>>> = {
  desert: {
    dusk: { bg: 0.85, env: 1.15, sun: 5.6, sunColor: 0xffe2ba, hemi: 1.15, hemiSky: 0xb4c4dc, hemiGround: 0xc8a47c, fog: 0xd9c5a8, fogDensity: 0.0085, lamps: 0.6, exposure: 1.15 },
    rain: { bg: 0.45, env: 0.5, sun: 1.6, sunColor: 0xf0c48c, hemi: 0.75, hemiSky: 0xcfae84, hemiGround: 0x8a6844, fog: 0xc09a6c, fogDensity: 0.021, lamps: 0.8, exposure: 0.95, rain: 0, blur: 0.5, sight: 80 },
    storm: { bg: 0.3, env: 0.4, sun: 0.7, sunColor: 0xe0a868, hemi: 0.8, hemiSky: 0xc0935c, hemiGround: 0x75542f, fog: 0xa87c4c, fogDensity: 0.042, lamps: 1.2, exposure: 0.95, rain: 0, blur: -1, sight: 42 },
    night: { env: 0.2, sun: 1.3, hemi: 0.95, hemiSky: 0x5a6c98, hemiGround: 0x3a3024, fog: 0x141a26, exposure: 1.5 },
    fog: { fog: 0xb8a892, sunColor: 0xe8d8bc, hemiGround: 0x6a543c },
  },
  alpine: {
    dusk: { bg: 1, env: 1.25, sun: 4.8, sunColor: 0xfff0d8, hemi: 1.35, hemiSky: 0xa8c4ec, hemiGround: 0x74805a, fog: 0xa9bccd, fogDensity: 0.0085, lamps: 0.4, exposure: 1.05 },
    rain: { env: 0.5, hemi: 0.95, hemiGround: 0x4c5640, fog: 0x6a747c },
    storm: { env: 0.36, hemi: 0.75, hemiGround: 0x3c4434, fog: 0x3e464c },
    // open country has few lamps: a bright moon instead
    night: { env: 0.24, sun: 1.5, hemi: 1.15, hemiSky: 0x5a70a4, hemiGround: 0x2c3828, fog: 0x141c2a, exposure: 1.55 },
    fog: { fog: 0x9aa5ab, hemiGround: 0x4c5640 },
  },
};

const N_DROPS = 2400;
const BOX = 22;
const TOP = 16;

/** Weather state: lighting look, rain with roof occlusion, lightning and the player's weapon light. */
export class Weather {
  readonly id: WeatherId;
  readonly look: Look;
  private rain: THREE.LineSegments | null = null;
  private pos: Float32Array | null = null;
  private floor: Float32Array | null = null;
  private lightningTimer = rand(6, 14);
  private flash = 0;
  private thunderAt = -1;
  private thunderDist = 0;
  readonly flashlight: THREE.SpotLight;
  private flashGlow: THREE.Sprite | null = null;
  flashlightOn = false;
  /** Weapon light held away (hands busy with the knife). */
  dim = 1;
  private splashTimer = 0;

  constructor(
    id: WeatherId,
    private readonly scene: THREE.Scene,
    private readonly world: CollisionWorld,
    private readonly atmo: Atmosphere,
    private readonly renderer: THREE.WebGLRenderer,
    /** Snow-covered map: rain becomes snowfall, and it snows lightly in any weather. */
    readonly snowy = false,
    private readonly theme?: ThemeId,
  ) {
    this.id = id;
    this.look = snowy ? { ...LOOKS[id], hemiGround: id === 'night' ? 0x2a3040 : 0x8a9098, fog: id === 'rain' || id === 'storm' ? 0x9aa2ac : LOOKS[id].fog, rain: 0 } : LOOKS[id];
    if (theme) this.look = { ...this.look, ...DAY[theme][id] };
    this.apply();
    if (theme === 'desert' && (id === 'rain' || id === 'storm')) this.buildSnow(id === 'storm' ? 1.4 : 0.8);
    if (this.look.rain > 0) this.buildRain();
    if (snowy) this.buildSnow(LOOKS[id].rain > 0 ? LOOKS[id].rain : 0.45);
    this.flashlight = new THREE.SpotLight(0xfff2dc, 0, 42, 0.36, 0.55, 1.6);
    this.flashlight.castShadow = false;
    scene.add(this.flashlight, this.flashlight.target);
    this.flashlightOn = id === 'night';
  }

  /** Bot spotting range for a target (weapon lights give you away in the dark). */
  sightRange(targetLit: boolean) {
    if (this.id === 'night' && targetLit) return 85;
    return this.look.sight;
  }

  private apply() {
    const L = this.look;
    const s = this.scene;
    s.backgroundIntensity = L.bg;
    s.environmentIntensity = L.env;
    if (s.fog instanceof THREE.FogExp2) {
      s.fog.color.setHex(L.fog);
      s.fog.density = L.fogDensity;
    }
    if (s.background instanceof THREE.Texture) skyTex = s.background;
    if (L.blur < 0 || !skyTex) s.background = new THREE.Color(L.fog).multiplyScalar(1.1);
    else {
      s.background = skyTex;
      s.backgroundBlurriness = L.blur;
    }
    this.atmo.sun.color.setHex(L.sunColor);
    this.atmo.sun.intensity = L.sun;
    this.atmo.hemi.color.setHex(L.hemiSky);
    this.atmo.hemi.groundColor.setHex(L.hemiGround);
    this.atmo.hemi.intensity = L.hemi;
    this.atmo.lampScale = L.lamps;
    this.renderer.toneMappingExposure = L.exposure;
  }

  /** Fog density after the quality preset changed (keeps the weather's look). */
  reapplyFog() {
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = this.look.fogDensity * this.clearAir;
  }
  /** Fog multiplier: the training ground needs to be seen from end to end. */
  clearAir = 1;

  private buildRain() {
    this.pos = new Float32Array(N_DROPS * 6);
    this.floor = new Float32Array(N_DROPS);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const m = new THREE.LineBasicMaterial({ color: 0xa8b8cc, transparent: true, opacity: this.id === 'storm' ? 0.34 : 0.26, depthWrite: false, fog: true });
    this.rain = new THREE.LineSegments(g, m);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 2;
    this.scene.add(this.rain);
    audio.setRain(this.look.rain);
  }

  // ---- snow: slow drifting flakes as points
  private snow: THREE.Points | null = null;
  private flakes: Float32Array | null = null;
  private snowRate = 0;
  private buildSnow(intensity: number) {
    this.snowRate = intensity;
    const n = Math.round(N_FLAKES * Math.min(1.4, intensity));
    this.flakes = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.flakes, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 32, 32);
    const m = new THREE.PointsMaterial({ color: this.theme === 'desert' ? 0xd8a468 : 0xffffff, size: this.theme === 'desert' ? 0.045 : 0.07, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.9, depthWrite: false, fog: true });
    this.snow = new THREE.Points(g, m);
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 2;
    this.scene.add(this.snow);
  }

  private updateSnow(dt: number, cam: THREE.Vector3) {
    const p = this.flakes!;
    const n = p.length / 3;
    const t = performance.now() * 0.001;
    // sand flies almost level
    const dust = this.theme === 'desert';
    const fall = (dust ? 0.5 : this.id === 'storm' ? 2.6 : 1.3) * dt;
    const wind = (dust ? (this.id === 'storm' ? 15 : 8) : this.id === 'storm' ? 2.4 : 0.5) * dt;
    if (!this.snowInit) {
      for (let i = 0; i < n; i++) {
        p[i * 3] = cam.x + rand(-SNOW_BOX, SNOW_BOX);
        p[i * 3 + 1] = cam.y + rand(-4, 10);
        p[i * 3 + 2] = cam.z + rand(-SNOW_BOX, SNOW_BOX);
      }
      this.snowInit = true;
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      p[o + 1] -= fall * (0.7 + (i % 7) * 0.08);
      p[o] += wind + Math.sin(t * 1.3 + i) * 0.25 * dt;
      p[o + 2] += Math.cos(t * 1.1 + i * 0.7) * 0.25 * dt;
      const dx = p[o] - cam.x, dz = p[o + 2] - cam.z;
      if (p[o + 1] < cam.y - 4 || Math.abs(dx) > SNOW_BOX || Math.abs(dz) > SNOW_BOX) {
        p[o] = cam.x + rand(-SNOW_BOX, SNOW_BOX);
        p[o + 1] = cam.y + rand(6, 10);
        p[o + 2] = cam.z + rand(-SNOW_BOX, SNOW_BOX);
      }
    }
    (this.snow!.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  private snowInit = false;

  private resetDrop(i: number, cam: THREE.Vector3, anyY: boolean) {
    const p = this.pos!;
    const x = cam.x + rand(-BOX, BOX), z = cam.z + rand(-BOX, BOX);
    const y = anyY ? cam.y + rand(-4, TOP) : cam.y + TOP - rand(0, 3);
    // drops stop at the first roof or ground below the spawn height
    const fl = this.world.floorHeight(x, z, 0.02, y);
    this.floor![i] = fl === -Infinity ? 0 : fl;
    const o = i * 6;
    const len = this.id === 'storm' ? 0.55 : 0.42;
    p[o] = x;
    p[o + 1] = y;
    p[o + 2] = z;
    p[o + 3] = x + 0.05;
    p[o + 4] = y + len;
    p[o + 5] = z + 0.02;
  }

  private initialised = false;

  update(dt: number, cam: THREE.PerspectiveCamera, onSplash: (p: THREE.Vector3) => void) {
    soldierAssets.wet.value = Math.min(1, this.look.rain);
    // brighter weather needs a stronger outline to show
    soldierAssets.see.value = settings.get().soldierLight * SEE[this.id];
    if (this.snow) this.updateSnow(dt, cam.position);
    // --- rain
    if (this.rain && this.pos) {
      const p = this.pos;
      if (!this.initialised) {
        for (let i = 0; i < N_DROPS; i++) this.resetDrop(i, cam.position, true);
        this.initialised = true;
      }
      const fall = (this.id === 'storm' ? 19 : 15) * dt;
      const wind = (this.id === 'storm' ? 2.2 : 0.8) * dt;
      let budget = 140; // floor lookups per frame
      for (let i = 0; i < N_DROPS; i++) {
        const o = i * 6;
        p[o + 1] -= fall;
        p[o + 4] -= fall;
        p[o] += wind;
        p[o + 3] += wind;
        const dx = p[o] - cam.position.x, dz = p[o + 2] - cam.position.z;
        if (p[o + 1] < this.floor![i] || Math.abs(dx) > BOX + 2 || Math.abs(dz) > BOX + 2) {
          if (budget-- > 0) this.resetDrop(i, cam.position, false);
          else p[o + 1] = p[o + 4] = -999;
        }
      }
      (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      this.splashTimer -= dt;
      if (this.splashTimer <= 0) {
        this.splashTimer = 0.03;
        const x = cam.position.x + rand(-7, 7), z = cam.position.z + rand(-7, 7);
        const fl = this.world.floorHeight(x, z, 0.02, cam.position.y + 12);
        if (fl > -Infinity && fl < cam.position.y + 0.5) onSplash(new THREE.Vector3(x, fl + 0.02, z));
      }
    }

    // --- lightning
    if (this.id === 'storm' && this.theme !== 'desert') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = rand(7, 18);
        this.flash = 1;
        this.thunderDist = rand(200, 900);
        this.thunderAt = this.thunderDist / 340;
      }
      if (this.thunderAt >= 0) {
        this.thunderAt -= dt;
        if (this.thunderAt < 0) audio.thunder(this.thunderDist);
      }
      if (this.flash > 0) {
        this.flash = Math.max(0, this.flash - dt * 3.2);
        const f = this.flash > 0.65 || (this.flash > 0.3 && this.flash < 0.42) ? this.flash : this.flash * 0.25;
        this.atmo.hemi.intensity = this.look.hemi + f * 3.5;
        this.scene.backgroundIntensity = this.look.bg + f * 0.9;
      }
    }

    // --- weapon light
    const fl = this.flashlight;
    if (this.flashlightOn) {
      fl.intensity = 60 * this.dim;
      fl.position.copy(cam.position);
      cam.getWorldDirection(_dir);
      _right.crossVectors(_dir, cam.up).normalize();
      fl.position.addScaledVector(_right, 0.18).y -= 0.12;
      fl.target.position.copy(cam.position).addScaledVector(_dir, 12);
      fl.target.updateMatrixWorld();
    } else fl.intensity = 0;
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    return this.flashlightOn;
  }

  dispose() {
    if (this.rain) {
      this.scene.remove(this.rain);
      this.rain.geometry.dispose();
      (this.rain.material as THREE.Material).dispose();
    }
    if (this.snow) {
      this.scene.remove(this.snow);
      this.snow.geometry.dispose();
      (this.snow.material as THREE.PointsMaterial).map?.dispose();
      (this.snow.material as THREE.Material).dispose();
    }
    this.scene.remove(this.flashlight, this.flashlight.target);
    if (this.flashGlow) this.scene.remove(this.flashGlow);
    audio.setRain(0);
  }
}

let skyTex: THREE.Texture | null = null;
const N_FLAKES = 2600;
const SNOW_BOX = 16;
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
