import * as THREE from 'three';
import { BASE } from '../assets/manifest';
import { simplified } from './Instancer';

/**
 * Animal models with baked bone clips (see tools/animals). All animals of a kind are one draw call:
 * every one has its own row of bone matrices, mixed on the processor from the clips it is playing.
 */
export type SpeciesId = 'goat' | 'cow' | 'chicken' | 'pigeon' | 'pigeonfly' | 'crow' | 'gull';

interface File {
  bones: number;
  frames: number;
  /** first frame, frames, frames per second, ground speed at that rate */
  clips: Record<string, [number, number, number, number]>;
  pos: string; nor: string; uv: string; sk: string; wt: string; idx: string; mat: string;
}
export interface Clip { start: number; count: number; fps: number; speed: number; seconds: number }

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const NORMAL_MAPS = new Set<SpeciesId>(['cow', 'pigeon', 'crow']);

class Model {
  readonly geometry = new THREE.BufferGeometry();
  readonly clips: Record<string, Clip> = {};
  readonly bones: number;
  readonly mats: Float32Array;

  constructor(f: File, readonly map: THREE.Texture, readonly normal: THREE.Texture | null) {
    const i16 = (s: string) => new Int16Array(bytes(s).buffer), g = this.geometry;
    const scaled = (a: Int16Array, k: number) => Float32Array.from(a, (v) => v / k);
    g.setAttribute('position', new THREE.BufferAttribute(scaled(i16(f.pos), 16384), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(f.nor).buffer), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(scaled(i16(f.uv), 16384), 2));
    g.setAttribute('aBone', new THREE.BufferAttribute(bytes(f.sk), 4));
    g.setAttribute('aWeight', new THREE.BufferAttribute(bytes(f.wt), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(f.idx).buffer), 1));
    this.bones = f.bones;
    this.mats = scaled(i16(f.mat), 8192);
    for (const [k, [start, count, fps, speed]] of Object.entries(f.clips)) this.clips[k] = { start, count, fps, speed, seconds: count / fps };
  }
}

const models = new Map<SpeciesId, Model>();
export async function loadAnimals(ids: SpeciesId[]) {
  await Promise.all(ids.map(async (id) => {
    if (models.has(id)) return;
    try {
      const tex = async (n: string, srgb: boolean) => {
        const t = await new THREE.TextureLoader().loadAsync(`${BASE}animals/${n}.webp`);
        t.flipY = false;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
      const [f, map, nor] = await Promise.all([fetch(`${BASE}animals/${id}.json`).then((r) => r.json() as Promise<File>), tex(id, true), NORMAL_MAPS.has(id) ? tex(id + '_nor', false) : null]);
      models.set(id, new Model(f, map, nor));
    } catch {
      /* the map does without them */
    }
  }));
}
export const hasAnimal = (id: SpeciesId) => models.has(id);

const HEAD = `
  attribute vec4 aBone; attribute vec4 aWeight; attribute float aWho; uniform highp sampler2D tBones; varying vec3 vRest; varying float vWho;
  mat4 boneOf(float b) { int x = int(b + 0.5) * 3; vec4 r0 = texelFetch(tBones, ivec2(x, int(aWho + 0.5)), 0), r1 = texelFetch(tBones, ivec2(x + 1, int(aWho + 0.5)), 0), r2 = texelFetch(tBones, ivec2(x + 2, int(aWho + 0.5)), 0); return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0); }
`;
const SKIN = 'mat4 aSkin = boneOf(aBone.x) * aWeight.x + boneOf(aBone.y) * aWeight.y + boneOf(aBone.z) * aWeight.z + boneOf(aBone.w) * aWeight.w; aSkin /= max(aSkin[3][3], 0.01); vRest = position; vWho = aWho;';

const m4 = new THREE.Matrix4();

/** Every animal of one kind on the map. */
export class Herd {
  readonly root = new THREE.Group();
  /** Full detail and a light version for the distance; only the animals in view are in them. */
  private readonly meshes: THREE.InstancedMesh[];
  private readonly tints: THREE.Color[];
  readonly model: Model;
  private tex: THREE.DataTexture;
  private data: Float32Array;

  constructor(readonly id: SpeciesId, readonly count: number, tint: (i: number) => THREE.Color) {
    const m = (this.model = models.get(id)!), w = m.bones * 3;
    this.data = new Float32Array(w * count * 4);
    this.tex = new THREE.DataTexture(this.data, w, count, THREE.RGBAFormat, THREE.FloatType);
    const u = { value: this.tex }, bird = id !== 'goat' && id !== 'cow';
    const mat = new THREE.MeshStandardMaterial({ map: m.map, normalMap: m.normal, roughness: id === 'crow' ? 0.62 : 0.88, metalness: 0, side: bird ? THREE.DoubleSide : THREE.FrontSide, alphaTest: id === 'crow' ? 0.4 : 0 });
    mat.envMapIntensity = 0.8;
    mat.onBeforeCompile = (s) => {
      s.uniforms.tBones = u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <beginnormal_vertex>', SKIN + '\nvec3 objectNormal = mat3(aSkin) * normal;').replace('#include <begin_vertex>', 'vec3 transformed = (aSkin * vec4(position, 1.0)).xyz;');
      if (id === 'goat') {
        // coats: patches of a second colour, different on every goat
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vRest; varying float vWho;
          float ch(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float cn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ch(i), ch(i + vec3(1, 0, 0)), f.x), mix(ch(i + vec3(0, 1, 0)), ch(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ch(i + vec3(0, 0, 1)), ch(i + vec3(1, 0, 1)), f.x), mix(ch(i + vec3(0, 1, 1)), ch(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
          .replace('#include <color_fragment>', `{
            float k = floor(vWho + 0.5), n = cn(vRest * 4.2 + k * 7.3) + (cn(vRest * 34.0) - 0.5) * 0.16;
            float grey = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float horn = smoothstep(0.93, 0.97, vRest.y) + (1.0 - smoothstep(0.03, 0.07, vRest.y));
            float cover = (1.0 - smoothstep(0.1, 0.32, grey)) * (1.0 - clamp(horn, 0.0, 1.0));
            float patch1 = smoothstep(0.3 + 0.16 * sin(k * 2.4), 0.41 + 0.16 * sin(k * 2.4), n);
            diffuseColor.rgb *= mix(vec3(0.6, 0.57, 0.52), vColor.rgb, patch1 * cover);
          }`);
      }
    };
    mat.customProgramCacheKey = () => 'animal' + (id === 'goat');
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = (s) => {
      s.uniforms.tBones = u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <begin_vertex>', SKIN + ' vec3 transformed = (aSkin * vec4(position, 1.0)).xyz;');
    };
    this.tints = Array.from({ length: count }, (_, i) => tint(i));
    const tris = m.geometry.index!.count / 3;
    this.meshes = [m.geometry, simplified(m.geometry, Math.round(tris * 0.28), 0.03) ?? m.geometry].map((from) => {
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a);
      g.setIndex(from.index);
      g.setAttribute('aWho', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
      const im = new THREE.InstancedMesh(g, mat, count);
      im.name = 'animals:' + id;
      im.customDepthMaterial = depth;
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      for (let i = 0; i < count; i++) im.setColorAt(i, this.tints[i]);
      im.count = 0;
      im.visible = false;
      this.root.add(im);
      return im;
    });
  }

  /** Bone matrices of one animal: clip a at time ta, mixed with clip b. */
  pose(i: number, a: Clip, ta: number, b: Clip | null, tb: number, mix: number, loop = true) {
    const n = this.model.bones * 12, o = i * n;
    this.add(o, n, a, ta, b ? 1 - mix : 1, true, loop);
    if (b) this.add(o, n, b, tb, mix, false, true);
    this.tex.needsUpdate = true;
  }

  private add(o: number, n: number, c: Clip, t: number, w: number, first: boolean, loop: boolean) {
    const f = loop ? (((t * c.fps) % c.count) + c.count) % c.count : Math.min(c.count - 1.001, Math.max(0, t * c.fps));
    const k = Math.floor(f), u = f - k, p = (c.start + k) * n, q = (c.start + (k + 1) % c.count) * n, m = this.model.mats, d = this.data;
    const wa = w * (1 - u), wb = w * u;
    if (first) for (let j = 0; j < n; j++) d[o + j] = m[p + j] * wa + m[q + j] * wb;
    else for (let j = 0; j < n; j++) d[o + j] += m[p + j] * wa + m[q + j] * wb;
  }

  /** Start a new picture: nobody is in it yet. */
  begin() {
    for (const m of this.meshes) m.count = 0;
  }
  place(i: number, p: THREE.Vector3, q: THREE.Quaternion, s: number, light: boolean) {
    const m = this.meshes[light ? 1 : 0], k = m.count++;
    m.setMatrixAt(k, m4.compose(p, q, m4s.setScalar(s)));
    m.setColorAt(k, this.tints[i]);
    m.geometry.attributes.aWho.setX(k, i);
  }
  end() {
    for (const m of this.meshes) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = m.geometry.attributes.aWho.needsUpdate = true;
    }
  }

  dispose() {
    this.tex.dispose();
    (this.meshes[0].material as THREE.Material).dispose();
    this.meshes[0].customDepthMaterial?.dispose();
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.dispose();
    }
    this.model.map.dispose();
    this.model.normal?.dispose();
    this.model.geometry.dispose();
  }
}
const m4s = new THREE.Vector3();
