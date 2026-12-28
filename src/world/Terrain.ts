import * as THREE from 'three';
import { assets } from '../assets/AssetManager';
import type { TextureSetId } from '../assets/manifest';
import type { Surface } from '../core/types';
import { Rng, smoothstep } from '../core/math';
import { IS_TOUCH } from '../core/Device';

/** Smooth value noise in 0..1, repeating every 256 units. */
export function noise2(seed: number) {
  const g = new Float32Array(65536);
  const r = new Rng(seed);
  for (let i = 0; i < g.length; i++) g[i] = r.next();
  const at = (x: number, y: number) => g[((y & 255) << 8) | (x & 255)];
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/** Distance outside a rectangle (0 inside). */
export const rectDist = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) =>
  Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));

/** Level ground for a building: `h` blended to `y` within `edge` metres around the rectangle. */
export function pad(h: number, x: number, z: number, r: readonly [number, number, number, number], y: number, edge: number) {
  const d = rectDist(x, z, r[0], r[1], r[2], r[3]);
  return d >= edge ? h : y + (h - y) * smoothstep(0, 1, d / edge);
}

/**
 * Rolling ground: a height field sampled every metre. What is drawn, walked on and hit by bullets is
 * the same surface.
 */
export class Terrain {
  private readonly nx: number;
  private readonly nz: number;
  private readonly data: Float32Array;
  readonly max: number;
  /** Level of open water, if the map has any. */
  water: number | null = null;
  /** What the ground is made of at a point. */
  surface: (x: number, z: number) => Surface = () => 'dirt';
  readonly x0: number;
  readonly z0: number;

  constructor(b: { minX: number; maxX: number; minZ: number; maxZ: number }, readonly fn: (x: number, z: number) => number, readonly margin = 10) {
    this.x0 = b.minX - margin;
    this.z0 = b.minZ - margin;
    this.nx = Math.round(b.maxX - b.minX + margin * 2) + 1;
    this.nz = Math.round(b.maxZ - b.minZ + margin * 2) + 1;
    this.data = new Float32Array(this.nx * this.nz);
    let max = -Infinity;
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) max = Math.max(max, (this.data[j * this.nx + i] = fn(this.x0 + i, this.z0 + j)));
    this.max = max;
  }

  get x1() {
    return this.x0 + this.nx - 1;
  }
  get z1() {
    return this.z0 + this.nz - 1;
  }

  h(x: number, z: number) {
    const fx = Math.max(0, Math.min(this.nx - 1.001, x - this.x0)), fz = Math.max(0, Math.min(this.nz - 1.001, z - this.z0));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * this.nx + i, d = this.data;
    const a = d[k], b = d[k + 1], c = d[k + this.nx], e = d[k + this.nx + 1];
    // the same two triangles as the mesh: split from (i+1, j) to (i, j+1)
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : e + (c - e) * (1 - u) + (b - e) * (1 - v);
  }

  grad(x: number, z: number, out: { x: number; z: number }) {
    out.x = (this.h(x + 0.5, z) - this.h(x - 0.5, z));
    out.z = (this.h(x, z + 0.5) - this.h(x, z - 0.5));
    return Math.hypot(out.x, out.z);
  }
  slope(x: number, z: number) {
    return this.grad(x, z, _g);
  }

  /** Metres of water above the ground at a point (0 on land). */
  depth(x: number, z: number) {
    return this.water === null ? 0 : Math.max(0, this.water - this.h(x, z));
  }

  /** Distance along a ray to the ground, or -1. */
  ray(o: THREE.Vector3, d: THREE.Vector3, max: number) {
    if (o.y > this.max && d.y >= 0) return -1;
    let t = 0, last = 0;
    for (let i = 0; i < 260; i++) {
      const y = o.y + d.y * t, gap = y - this.h(o.x + d.x * t, o.z + d.z * t);
      if (gap <= 0) {
        if (i === 0) return gap > -0.05 && d.y >= 0 ? -1 : 0;
        let a = last, b = t;
        for (let k = 0; k < 9; k++) {
          const m = (a + b) / 2;
          if (o.y + d.y * m > this.h(o.x + d.x * m, o.z + d.z * m)) a = m;
          else b = m;
        }
        return a;
      }
      if (d.y >= 0 && y > this.max) return -1;
      if (t >= max) return -1;
      last = t;
      t = Math.min(max, t + Math.max(0.22, Math.min(8, gap * 0.55)));
    }
    return -1;
  }
}
const _g = { x: 0, z: 0 };

// ---------------------------------------------------------------------------
// drawing
// ---------------------------------------------------------------------------
export interface Layer {
  set: TextureSetId;
  color: THREE.ColorRepresentation;
  /** Metres per repeat. */
  scale: number;
  rough?: number;
  bump?: number;
}

/**
 * Ground made of four scanned surfaces mixed by weight: [0] covers everything, [1] and [3] are laid over it
 * and [2] is rock, wrapped around steep faces. Only the surfaces present at a pixel are read.
 */
export function groundMaterial(layers: [Layer, Layer, Layer, Layer], far = 1) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const u: Record<string, THREE.IUniform> = {};
  layers.forEach((l, i) => {
    const t = assets.tex(l.set);
    u['tD' + i] = { value: t.map };
    u['tN' + i] = { value: t.normal };
    u['tC' + i] = { value: new THREE.Vector4(...new THREE.Color(l.color).toArray(), 1 / l.scale) };
    u['tR' + i] = { value: new THREE.Vector2(l.rough ?? 0.95, l.bump ?? 1) };
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 splat;\nvarying vec3 vSplat;\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;\nvWN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSplat; varying vec3 vWP; varying vec3 vWN;
${[0, 1, 2, 3].map((i) => `uniform sampler2D tD${i}; uniform sampler2D tN${i}; uniform vec4 tC${i}; uniform vec2 tR${i};`).join('\n')}
vec3 gAlb; vec3 gNor; float gRgh; float gSum;
void lay(sampler2D d, sampler2D n, vec4 c, vec2 r, float w, vec2 p, vec2 dx, vec2 dy, vec3 tu, vec3 tv) {
  vec2 q = p * c.w;
  vec3 a = textureGrad(d, q, dx * c.w, dy * c.w).rgb;
  // height-aware edge: the lighter grains of the surface win first
  float k = w * (0.55 + dot(a, vec3(0.6)));
  vec3 b = textureGrad(n, q, dx * c.w, dy * c.w).xyz * 2.0 - 1.0;
  gAlb += a * c.rgb * k; gNor += (tu * b.x + tv * b.y) * r.y * k; gRgh += r.x * k; gSum += k;
}`)
      .replace('#include <map_fragment>', `
  {
    vec3 N = normalize(vWN);
    vec3 dX = dFdx(vWP), dY = dFdy(vWP);
    gAlb = vec3(0.0); gNor = vec3(0.0); gRgh = 0.0; gSum = 1e-4;
    vec3 w = clamp(vSplat, 0.0, 1.0);
    float base = clamp(1.0 - w.x - w.y - w.z, 0.0, 1.0);
    const vec3 X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 1.0, 0.0), Z = vec3(0.0, 0.0, 1.0);
    if (base > 0.02) lay(tD0, tN0, tC0, tR0, base, vWP.xz, dX.xz, dY.xz, X, Z);
    if (w.x > 0.02) lay(tD1, tN1, tC1, tR1, w.x, vWP.xz, dX.xz, dY.xz, X, Z);
    if (w.z > 0.02) lay(tD3, tN3, tC3, tR3, w.z, vWP.xz, dX.xz, dY.xz, X, Z);
    if (w.y > 0.02) {
      float top = smoothstep(0.62, 0.82, N.y);
      if (top > 0.02) lay(tD2, tN2, tC2, tR2, w.y * top, vWP.xz, dX.xz, dY.xz, X, Z);
      if (top < 0.98) {
        if (abs(N.x) > abs(N.z)) lay(tD2, tN2, tC2, tR2, w.y * (1.0 - top), vWP.zy, dX.zy, dY.zy, Z, Y);
        else lay(tD2, tN2, tC2, tR2, w.y * (1.0 - top), vWP.xy, dX.xy, dY.xy, X, Y);
      }
    }
    gAlb /= gSum; gNor /= gSum; gRgh /= gSum;
    // broad light and dark patches hide the repeat
    float big = texture2D(tD0, vWP.xz * 0.0131).g + texture2D(tD0, vWP.zx * 0.0047 + 0.3).g;
    diffuseColor.rgb *= gAlb * (0.62 + big * 0.95 / max(0.2, 2.0 * textureLod(tD0, vec2(0.5), 9.0).g) * 0.42);
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRgh;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vWN) + gNor, 0.0)).xyz);');
    if (far < 1) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity', `fogDensity * fogDensity * ${(far * far).toFixed(4)}`));
  };
  m.customProgramCacheKey = () => 'ground' + far;
  return m;
}

export type Splat = (x: number, z: number, h: number, slope: number, out: [number, number, number]) => void;

/** The ground itself (in tiles, so what is behind the camera is skipped) and the land around the map out to `reach` metres. */
export function drawTerrain(decor: THREE.Group, t: Terrain, splat: Splat, mat: THREE.Material, reach = 70) {
  const S = 32, w: [number, number, number] = [0, 0, 0];
  const mesh = (pos: number[], nor: number[], sp: number[], idx: number[], name: string) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('splat', new THREE.Float32BufferAttribute(sp, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = name === 'ground';
    m.userData.keep = true;
    m.name = name;
    decor.add(m);
  };
  const vert = (x: number, y: number, z: number, e: number, H: (x: number, z: number) => number, pos: number[], nor: number[], sp: number[]) => {
    const gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz);
    pos.push(x, y, z);
    nor.push(-gx / l, 1 / l, -gz / l);
    w[0] = w[1] = w[2] = 0;
    splat(x, z, y, Math.hypot(gx, gz), w);
    sp.push(...w);
  };
  const H = (x: number, z: number) => t.fn(x, z);
  for (let bz = t.z0; bz < t.z1; bz += S)
    for (let bx = t.x0; bx < t.x1; bx += S) {
      const ex = Math.min(t.x1, bx + S), ez = Math.min(t.z1, bz + S), nx = ex - bx, nz = ez - bz;
      const pos: number[] = [], nor: number[] = [], sp: number[] = [], idx: number[] = [];
      for (let j = 0; j <= nz; j++)
        for (let i = 0; i <= nx; i++) {
          vert(bx + i, t.h(bx + i, bz + j), bz + j, 1, H, pos, nor, sp);
          if (i < nx && j < nz) {
            const k = j * (nx + 1) + i;
            idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
          }
        }
      mesh(pos, nor, sp, idx, 'ground');
    }
  // rings of ever longer quads around it, tucked slightly under its edge
  const R = IS_TOUCH ? 12 : 18, N = IS_TOUCH ? 160 : 240;
  const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2, hx = (t.x1 - t.x0) / 2 - 2, hz = (t.z1 - t.z0) / 2 - 2;
  const pos: number[] = [], nor: number[] = [], sp: number[] = [], idx: number[] = [];
  for (let j = 0; j <= R; j++) {
    const o = (j / R) ** 1.6 * reach;
    for (let i = 0; i <= N; i++) {
      // walk around the rectangle's outline
      const p = ((i % N) / N) * 4, side = Math.floor(p), f = (p - side) * 2 - 1;
      const [ux, uz] = side === 0 ? [f, -1] : side === 1 ? [1, f] : side === 2 ? [-f, 1] : [-1, -f];
      const x = cx + ux * (hx + o), z = cz + uz * (hz + o);
      vert(x, H(x, z) - (j === 0 ? 0.5 : 0), z, 2, H, pos, nor, sp);
      if (i < N && j < R) {
        const k = j * (N + 1) + i;
        idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1);
      }
    }
  }
  mesh(pos, nor, sp, idx, 'land');
}

// ---------------------------------------------------------------------------
// water
// ---------------------------------------------------------------------------
let ripples: THREE.DataTexture | null = null;
/** Tiling normal map of small waves. */
function rippleMap() {
  if (ripples) return ripples;
  const S = 256, r = new Rng(31), h = new Float32Array(S * S), waves: number[][] = [];
  for (let i = 0; i < 44; i++) {
    const f = r.int(3, 26), a = r.range(0, Math.PI * 2);
    waves.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r.range(0, 6.28), 1 / (f + 3)]);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (const [a, b, p, k] of waves) h[y * S + x] += Math.sin(((a * x + b * y) / S) * Math.PI * 2 + p) * k;
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const at = (i: number, j: number) => h[((j + S) % S) * S + ((i + S) % S)];
      const nx = (at(x - 1, y) - at(x + 1, y)) * 2.2, ny = (at(x, y - 1) - at(x, y + 1)) * 2.2, l = Math.hypot(nx, ny, 1);
      d.set([(nx / l) * 127 + 128, (ny / l) * 127 + 128, 255 / l, 255], (y * S + x) * 4);
    }
  ripples = new THREE.DataTexture(d, S, S);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.magFilter = THREE.LinearFilter;
  ripples.minFilter = THREE.LinearMipmapLinearFilter;
  ripples.generateMipmaps = true;
  ripples.anisotropy = 4;
  ripples.needsUpdate = true;
  return ripples;
}

export interface WaterOpts {
  deep: THREE.ColorRepresentation;
  shallow: THREE.ColorRepresentation;
  /** Direction and speed of the current (m/s) at a point. */
  flow?: (x: number, z: number) => [number, number];
  step?: number;
}

/** Water surface at one level wherever the ground lies below it: clear at the edge, dark in the middle, carried along by the current. */
export function drawWater(decor: THREE.Group, level: number, ground: (x: number, z: number) => number, r: readonly [number, number, number, number], o: WaterOpts) {
  const st = o.step ?? 1.5, nx = Math.ceil((r[2] - r[0]) / st), nz = Math.ceil((r[3] - r[1]) / st);
  const pos: number[] = [], dep: number[] = [], flow: number[] = [], idx: number[] = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const D = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) D[j * (nx + 1) + i] = level - ground(r[0] + i * st, r[1] + j * st);
  const v = (i: number, j: number) => {
    const k = j * (nx + 1) + i;
    if (id[k] < 0) {
      id[k] = pos.length / 3;
      const x = r[0] + i * st, z = r[1] + j * st;
      pos.push(x, level, z);
      dep.push(D[k]);
      flow.push(...(o.flow?.(x, z) ?? [0.06, 0.04]));
    }
    return id[k];
  };
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      if (Math.max(D[k], D[k + 1], D[k + nx + 1], D[k + nx + 2]) < 0) continue;
      const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('wdepth', new THREE.Float32BufferAttribute(dep, 1));
  g.setAttribute('wflow', new THREE.Float32BufferAttribute(flow, 2));
  g.setIndex(idx);
  const time = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.09, metalness: 0, transparent: true, envMapIntensity: 1.35 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wT: time, wN: { value: rippleMap() }, wDeep: { value: new THREE.Color(o.deep) }, wShal: { value: new THREE.Color(o.shallow) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wdepth; attribute vec2 wflow; varying float vD; varying vec2 vF; varying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = wdepth; vF = wflow; vP = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float wT; uniform sampler2D wN; uniform vec3 wDeep; uniform vec3 wShal; varying float vD; varying vec2 vF; varying vec2 vP; vec2 wB;')
      .replace('#include <map_fragment>', `
  {
    // two copies of the ripples drift with the current and hand over to each other before they stretch
    float c = wT * 0.35, a = fract(c), b = fract(c + 0.5), k = abs(a * 2.0 - 1.0);
    vec2 n0 = texture2D(wN, (vP - vF * (a - 0.5) / 0.35) * 0.21).xy + texture2D(wN, (vP - vF * 1.5 * (a - 0.5) / 0.35) * 0.53 + 0.37).xy - 1.0;
    vec2 n1 = texture2D(wN, (vP - vF * (b - 0.5) / 0.35) * 0.21 + 0.5).xy + texture2D(wN, (vP - vF * 1.5 * (b - 0.5) / 0.35) * 0.53 + 0.81).xy - 1.0;
    wB = mix(n0, n1, k);
    float d = max(0.0, vD);
    float q = 1.0 - exp(-d * 2.1);
    // foam where the current runs over the shallows
    float foam = smoothstep(0.16, 0.0, d + wB.x * 0.16) * smoothstep(-0.05, 0.03, vD) + smoothstep(0.34, 0.6, wB.y + wB.x * 0.4) * clamp(length(vF) - 0.5, 0.0, 1.0) * 0.6;
    diffuseColor.rgb = mix(mix(wShal, wDeep, q), vec3(0.82), foam * 0.55);
    diffuseColor.a = clamp(max(0.2 + q * 0.72, foam * 0.6), 0.0, 1.0) * smoothstep(-0.02, 0.05, vD);
  }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wB.x * 0.34, 1.0, wB.y * 0.34, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'water';
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.userData.keep = true;
  mesh.name = 'water';
  mesh.onBeforeRender = () => {
    time.value = (performance.now() / 1000) % 2000;
  };
  decor.add(mesh);
  return mesh;
}

/**
 * How something with a flat underside (half sizes hx × hz, turned by `rot`) lies on the ground:
 * tilted with the slope, and low enough that no corner is left in the air.
 */
export function lie(t: Terrain, x: number, z: number, hx: number, hz: number, rot: number, most = 0.5) {
  const c = Math.cos(rot), s = Math.sin(rot), at = (u: number, v: number) => t.h(x + u * hx * c + v * hz * s, z - u * hx * s + v * hz * c);
  const K = [-1, 0, 1], cells = K.flatMap((u) => K.map((v) => [u, v, at(u, v)] as const));
  const mean = cells.reduce((a, q) => a + q[2], 0) / 9, lim = Math.tan(most);
  const gx = Math.max(-lim, Math.min(lim, cells.reduce((a, q) => a + q[0] * q[2], 0) / 6 / hx));
  const gz = Math.max(-lim, Math.min(lim, cells.reduce((a, q) => a + q[1] * q[2], 0) / 6 / hz));
  // the lowest of the ground under it, measured from the tilted plane
  let gap = 0;
  for (const [u, v, h] of cells) if (u || v) gap = Math.max(gap, mean + u * hx * gx + v * hz * gz - h);
  const X = new THREE.Vector3(1, gx, 0).normalize(), Y = new THREE.Vector3(-gx, 1, -gz).normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot));
  return { y: mean, gap, q };
}

/** The flattest place within a few metres of a point: crates do not stand on steep banks. */
export function levelSpot(t: Terrain, x: number, z: number, reach = 4): [number, number] {
  let best: [number, number] = [x, z], low = t.slope(x, z);
  for (let r = 1; r <= reach && low > 0.12; r++)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r, s = t.slope(u, v) + r * 0.03;
      if (s < low && t.depth(u, v) === 0) (low = s), (best = [u, v]);
    }
  return best;
}
