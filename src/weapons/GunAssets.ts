import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { MatKey } from './GunParts';

type Range = [number, number, number, number];
interface GunFile {
  scale: number;
  /** [moving part, material, first index, count] */
  runs: [string, MatKey, number, number][];
  layout: Record<'p' | 'n' | 'uv' | 'bake' | 'index', Range>;
  bin: string;
}
export interface GunMesh {
  part: string;
  mat: MatKey;
  geo: THREE.BufferGeometry;
}

/** What shows where the finish is rubbed off: colour, metalness, roughness, how readily it goes. */
const BARE: Partial<Record<MatKey, [number, number, number, number]>> = {
  metal: [0x84878b, 0.95, 0.4, 0.8],
  metalWorn: [0x9b9da0, 0.95, 0.36, 0.8],
  fde: [0x8b8d90, 0.9, 0.42, 0.75],
  olive: [0x84878a, 0.9, 0.44, 0.75],
  polymer: [0x4b4c4e, 0.03, 0.5, 0.6],
  polymerTan: [0xa89a7a, 0.02, 0.55, 0.55],
  wood: [0xa57c55, 0, 0.6, 0.6],
};

/** The detailed guns made in Blender (see tools/weapons): soft-edged shapes and one baked map each. */
class GunAssets {
  private guns = new Map<string, { meshes: GunMesh[]; map: THREE.Texture }>();
  private jobs = new Map<string, Promise<void>>();
  private base = '';
  private anisotropy = 1;

  init(base: string, anisotropy: number) {
    this.base = base + 'guns/';
    this.anisotropy = Math.min(4, anisotropy);
  }

  ready(id: string) {
    return this.guns.has(id);
  }

  meshes(id: string) {
    return this.guns.get(id)!.meshes;
  }

  private recent: string[] = [];
  /** This gun is in hand: keep its map and those of the last two on the graphics card, let the others go until they are needed again. */
  inHand(id: string) {
    this.recent = [id, ...this.recent.filter((x) => x !== id)];
    for (const old of this.recent.splice(3)) this.guns.get(old)?.map.dispose();
  }

  /** Fetch a gun; without it (no network) the plain model stays in use. */
  load(id: string): Promise<void> {
    let job = this.jobs.get(id);
    if (!job) this.jobs.set(id, (job = this.fetch(id).catch(() => void this.jobs.delete(id))));
    return job;
  }

  /** Fetch several, one after another, without getting in the way of the game. */
  async loadQuietly(ids: string[]) {
    for (const id of ids) await this.load(id);
  }

  private async fetch(id: string) {
    const image = new THREE.ImageLoader().loadAsync(this.base + id + '.webp');
    image.catch(() => {});
    const r = await fetch(this.base + id + '.json');
    if (!r.ok) throw new Error(id);
    const f = (await r.json()) as GunFile;
    await MeshoptDecoder.ready;
    const src = Uint8Array.from(atob(f.bin), (c) => c.charCodeAt(0));
    const dec = (k: keyof GunFile['layout'], mode = 'ATTRIBUTES') => {
      const [off, len, count, stride] = f.layout[k], out = new Uint8Array(count * stride);
      MeshoptDecoder.decodeGltfBuffer(out, count, stride, src.subarray(off, off + len), mode);
      return out.buffer;
    };
    const p = new Int16Array(dec('p')), t = new Int16Array(dec('uv')), n = p.length / 4, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = (p[i * 4 + k] / 32767) * f.scale;
      uv[i * 2] = (t[i * 2] / 32767) * 8;
      uv[i * 2 + 1] = (t[i * 2 + 1] / 32767) * 8;
    }
    const shared = {
      position: new THREE.BufferAttribute(pos, 3),
      normal: new THREE.BufferAttribute(new Int8Array(dec('n')), 4, true),
      uv: new THREE.BufferAttribute(uv, 2),
      aBake: new THREE.BufferAttribute(new Uint16Array(dec('bake')), 2, true),
    };
    const index = new Uint16Array(dec('index', 'INDICES'));
    const meshes = f.runs.map(([part, mat, from, count]) => {
      const geo = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(shared)) geo.setAttribute(k, a);
      geo.setIndex(new THREE.BufferAttribute(index.slice(from, from + count), 1));
      return { part, mat, geo };
    });
    const map = new THREE.Texture(await image);
    map.flipY = false;
    map.anisotropy = this.anisotropy;
    map.needsUpdate = true;
    this.guns.set(id, { meshes, map });
  }

  /** Lay the baked shade, rubbed edges and dirt over a finish. */
  finish(m: THREE.MeshStandardMaterial, id: string, key: MatKey, gold = false) {
    const b: (typeof BARE)[MatKey] = gold ? [0xf0cf7a, 1, 0.3, 0.5] : BARE[key], u = {
      uBake: { value: this.guns.get(id)!.map },
      uBare: { value: new THREE.Color(b?.[0] ?? 0) },
      uBareSurf: { value: new THREE.Vector3(b?.[1] ?? 0, b?.[2] ?? 0, b?.[3] ?? 0) },
    };
    m.vertexColors = false;
    m.userData.gun = id;
    m.userData.key = key;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBake;\nvarying vec2 vBake;\nvarying vec2 vTile;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBake = aBake;\n vTile = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uBake; uniform vec3 uBare; uniform vec3 uBareSurf;
varying vec2 vBake; varying vec2 vTile;
float gHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
 vec3 gBake = texture2D(uBake, vBake).rgb;
 float gN = gNoise(vTile * 88.0) * 0.55 + gNoise(vTile * vec2(34.0, 250.0)) * 0.45, gBig = gNoise(vTile * 7.0 + 3.7);
 float gWear = smoothstep(0.14, 0.6, gBake.g * (0.15 + gN * 1.1 + gBig * 0.5)) * uBareSurf.z;
 float gDirt = smoothstep(0.3, 0.85, gBake.b) * (0.55 + 0.45 * gN);
 diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.5 * gDirt) * (0.92 + 0.16 * gBig), uBare, gWear);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(mix(roughnessFactor * (0.88 + 0.26 * gBig) + 0.2 * gDirt, uBareSurf.y, gWear), 0.05, 1.0);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor * (1.0 - 0.6 * gDirt), uBareSurf.x, gWear);')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
 float gAo = min(1.0, gBake.r * 1.15);
 reflectedLight.indirectDiffuse *= gAo;
 reflectedLight.indirectSpecular *= gAo;
 reflectedLight.directDiffuse *= 0.35 + 0.65 * gAo;
 reflectedLight.directSpecular *= 0.2 + 0.8 * gAo;`);
    };
    m.customProgramCacheKey = () => 'gun';
    return m;
  }
}
export const gunAssets = new GunAssets();
