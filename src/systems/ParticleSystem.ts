import * as THREE from 'three';

export interface ParticleSpawn {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  life: number;
  size0: number;
  size1?: number;
  r?: number; g?: number; b?: number;
  alpha?: number;
  gravity?: number;
  drag?: number;
  /** Fade in fraction of life. */
  fadeIn?: number;
}

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
attribute float aRot;
varying float vAlpha;
varying vec3 vColor;
varying float vRot;
uniform float uScale;
#include <fog_pars_vertex>
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vRot = aRot;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
varying float vRot;
#include <fog_pars_fragment>
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float c = cos(vRot), s = sin(vRot);
  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;
  vec4 tex = texture2D(uMap, uv);
  gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
  if (gl_FragColor.a < 0.003) discard;
  #include <fog_fragment>
}`;

/** CPU-simulated, GPU-rendered point-sprite particle pool. */
export class ParticleSystem {
  readonly points: THREE.Points;
  private n = 0;
  private readonly cap: number;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private alpha: Float32Array;
  private size: Float32Array;
  private rot: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private s0: Float32Array;
  private s1: Float32Array;
  private a0: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private rotV: Float32Array;
  private fadeIn: Float32Array;
  private geo: THREE.BufferGeometry;
  scale = 1;

  constructor(capacity: number, map: THREE.Texture, additive: boolean) {
    this.cap = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.alpha = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.rot = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.s0 = new Float32Array(capacity);
    this.s1 = new Float32Array(capacity);
    this.a0 = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.rotV = new Float32Array(capacity);
    this.fadeIn = new Float32Array(capacity);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aRot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: map }, uScale: { value: 600 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: true,
    });
    mat.uniforms.uMap.value = map;
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 5 : 4;
  }

  setViewportHeight(h: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.9;
  }

  spawn(p: ParticleSpawn) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    const i3 = i * 3;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.vel[i3] = p.vx ?? 0; this.vel[i3 + 1] = p.vy ?? 0; this.vel[i3 + 2] = p.vz ?? 0;
    this.col[i3] = p.r ?? 1; this.col[i3 + 1] = p.g ?? 1; this.col[i3 + 2] = p.b ?? 1;
    this.life[i] = 0;
    this.maxLife[i] = p.life;
    this.s0[i] = p.size0;
    this.s1[i] = p.size1 ?? p.size0;
    this.a0[i] = p.alpha ?? 1;
    this.grav[i] = p.gravity ?? 0;
    this.drag[i] = p.drag ?? 0;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.rotV[i] = (Math.random() - 0.5) * 1.5;
    this.fadeIn[i] = p.fadeIn ?? 0;
    this.size[i] = p.size0;
    this.alpha[i] = p.fadeIn ? 0 : this.a0[i];
  }

  update(dt: number) {
    let i = 0;
    while (i < this.n) {
      this.life[i] += dt;
      if (this.life[i] >= this.maxLife[i]) {
        this.kill(i);
        continue;
      }
      const t = this.life[i] / this.maxLife[i];
      const i3 = i * 3;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr;
      this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt;
      this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      const fi = this.fadeIn[i];
      const fade = fi > 0 && t < fi ? t / fi : 1 - Math.pow(Math.max(0, (t - fi) / (1 - fi)), 1.6);
      this.alpha[i] = this.a0[i] * fade;
      this.rot[i] += this.rotV[i] * dt;
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'aColor', 'aAlpha', 'aSize', 'aRot']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
  }

  private kill(i: number) {
    const last = --this.n;
    if (i === last) return;
    const i3 = i * 3, l3 = last * 3;
    for (let k = 0; k < 3; k++) {
      this.pos[i3 + k] = this.pos[l3 + k];
      this.vel[i3 + k] = this.vel[l3 + k];
      this.col[i3 + k] = this.col[l3 + k];
    }
    this.alpha[i] = this.alpha[last];
    this.size[i] = this.size[last];
    this.rot[i] = this.rot[last];
    this.life[i] = this.life[last];
    this.maxLife[i] = this.maxLife[last];
    this.s0[i] = this.s0[last];
    this.s1[i] = this.s1[last];
    this.a0[i] = this.a0[last];
    this.grav[i] = this.grav[last];
    this.drag[i] = this.drag[last];
    this.rotV[i] = this.rotV[last];
    this.fadeIn[i] = this.fadeIn[last];
  }

  clear() {
    this.n = 0;
    this.geo.setDrawRange(0, 0);
  }

  get count() {
    return this.n;
  }
}
