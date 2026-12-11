// Времето: слънце, дъжд, мъгла и нощ (с фарове на колите).
// Ползва се и от главния екран, и от телефоните – смяната е плавна.
import * as THREE from 'three';

export const WEATHERS = {
  sun:   { icon: '☀️', name: 'Слънце' },
  rain:  { icon: '🌧️', name: 'Дъжд' },
  fog:   { icon: '🌫️', name: 'Мъгла' },
  night: { icon: '🌙', name: 'Нощ' },
};
// в настройките има и 'random' – сменя се на всяка обиколка
export const WEATHER_CHOICES = ['sun', 'rain', 'fog', 'night', 'random'];

// сцепление на пистата при различно време
export const WEATHER_GRIP = { sun: 1, rain: 0.8, fog: 1, night: 1 };

const PRESETS = {
  //       небе       мъгла: близо, далеч  хеми  слънце  фарове  дъжд
  sun:   { sky: null,      near: 1,    far: 1,    hemi: 1,    sun: 1,    lights: 0,   rain: 0 },
  rain:  { sky: '#5f6f80', near: 0.45, far: 0.5,  hemi: 0.7,  sun: 0.35, lights: 0.6, rain: 1 },
  fog:   { sky: '#c3c8cc', near: 0.08, far: 0.17, hemi: 0.95, sun: 0.45, lights: 0.5, rain: 0 },
  night: { sky: '#0a1030', near: 0.5,  far: 0.75, hemi: 0.22, sun: 0.1,  lights: 1,   rain: 0 },
};

export class Weather {
  /** opts: { hemi, sun, drops (брой капки) } */
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.hemi = opts.hemi;
    this.sun = opts.sun;
    this.kind = 'sun';
    this.base = null;
    this.cur = { ...PRESETS.sun, skyC: new THREE.Color('#8ecae6') };
    this.dropCount = opts.drops ?? 1400;
    this.rain = null;
  }

  // извиква се след като пистата е построена (взима цвета на небето и мъглата)
  setBase(theme, sunIntensity) {
    this.base = {
      sky: new THREE.Color(theme.sky),
      near: this.scene.fog?.near ?? 250,
      far: this.scene.fog?.far ?? 900,
      hemi: this.hemi?.intensity ?? 1,
      sun: sunIntensity ?? this.sun?.intensity ?? 1,
    };
    this.cur.skyC = this.target(this.kind).skyC.clone();
    this.apply(1);
  }

  target(kind) {
    const p = PRESETS[kind] || PRESETS.sun;
    return { ...p, skyC: p.sky ? new THREE.Color(p.sky) : this.base.sky.clone() };
  }

  set(kind, instant = false) {
    if (!PRESETS[kind]) kind = 'sun';
    this.kind = kind;
    if (instant && this.base) {
      Object.assign(this.cur, this.target(kind));
      this.apply(1);
    }
  }

  // плавна смяна (~3 сек)
  update(dt, camera, cars = []) {
    if (!this.base) return;
    const tg = this.target(this.kind);
    const k = 1 - Math.exp(-dt * 1.2);
    for (const key of ['near', 'far', 'hemi', 'sun', 'lights', 'rain']) this.cur[key] += (tg[key] - this.cur[key]) * k;
    this.cur.skyC.lerp(tg.skyC, k);
    this.apply();
    this.updateRain(dt, camera);
    for (const p of cars) this.carLights(p);
  }

  apply() {
    const b = this.base, c = this.cur;
    if (!this.scene.background?.isColor) this.scene.background = new THREE.Color();
    this.scene.background.copy(c.skyC);
    if (this.scene.fog) {
      this.scene.fog.color.copy(c.skyC);
      this.scene.fog.near = b.near * c.near;
      this.scene.fog.far = b.far * c.far;
    }
    if (this.hemi) this.hemi.intensity = b.hemi * c.hemi;
    if (this.sun) this.sun.intensity = b.sun * c.sun;
  }

  // ---------- дъжд ----------
  updateRain(dt, camera) {
    const on = this.cur.rain > 0.05;
    if (!on) { if (this.rain) this.rain.visible = false; return; }
    if (!this.rain) this.buildRain();
    const r = this.rain;
    r.visible = true;
    r.material.opacity = 0.45 * this.cur.rain;
    r.position.set(camera.position.x, 0, camera.position.z);
    const pos = r.geometry.attributes.position;
    const a = pos.array;
    const fall = 55 * dt;
    for (let i = 0; i < a.length; i += 6) {
      a[i + 1] -= fall; a[i + 4] -= fall;
      if (a[i + 4] < 0) {
        const x = (Math.random() - 0.5) * 90, z = (Math.random() - 0.5) * 90, y = 30 + Math.random() * 15;
        a[i] = x; a[i + 1] = y; a[i + 2] = z;
        a[i + 3] = x + 0.15; a[i + 4] = y - 1.6; a[i + 5] = z + 0.1;
      }
    }
    pos.needsUpdate = true;
  }

  buildRain() {
    const n = this.dropCount;
    const a = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 90, z = (Math.random() - 0.5) * 90, y = Math.random() * 45;
      a.set([x, y, z, x + 0.15, y - 1.6, z + 0.1], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const m = new THREE.LineBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: 0.45, depthWrite: false });
    this.rain = new THREE.LineSegments(g, m);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 5;
    this.scene.add(this.rain);
  }

  // ---------- фарове ----------
  carLights(p) {
    const m = p.mesh;
    if (!m) return;
    let L = m.userData.lights;
    if (!L) {
      L = new THREE.Group();
      L.name = 'carLights';
      // светло петно на пътя пред колата
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 16), new THREE.MeshBasicMaterial({
        map: poolTexture(), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.08, 9.5);
      pool.name = 'pool';
      L.add(pool);
      // стопове
      const tail = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
      for (const sx of [-0.6, 0.6]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), tail);
        t.position.set(sx, 0.65, -1.85);
        L.add(t);
      }
      L.traverse((o) => { o.userData.noGhost = true; });
      m.add(L);
      m.userData.lights = L;
    }
    const v = this.cur.lights;
    L.visible = v > 0.05 && m.visible;
    if (L.visible) {
      L.children.forEach((c) => {
        if (c.name === 'pool') c.material.opacity = 0.75 * v;
      });
    }
  }
}

let poolTex = null;
function poolTexture() {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 40, 4, 32, 64, 64);
  gr.addColorStop(0, 'rgba(255,240,190,0.9)');
  gr.addColorStop(0.5, 'rgba(255,230,170,0.35)');
  gr.addColorStop(1, 'rgba(255,230,170,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 128);
  poolTex = new THREE.CanvasTexture(c);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  return poolTex;
}
