import * as THREE from 'three';
import { BASE } from '../assets/manifest';
import { IS_TOUCH } from '../core/Device';
import type { Rng } from '../core/math';
import { trs, type Instancer } from './Instancer';

/**
 * Trees and shrubs made from scans (see tools/trees): every branch is a card with the picture of the real one,
 * the stem is a simplified mesh, and beyond some distance the whole tree is two crossed pictures.
 */
export type TreeSet = 'fir' | 'firsnow' | 'leaf' | 'autumn' | 'shrub';

type Cards = [number[], number[]][];
interface TreeFile {
  height: number;
  /** [x, z, radius] of the stem 0.6 m and 2.1 m above the ground. */
  stem: [number, number, number][];
  cards: Cards;
  far: Cards;
  trunk?: { p: number[]; uv: number[]; c: number[]; i: number[]; map: string };
}
interface Kind {
  crown: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  trunk: THREE.BufferGeometry | null;
  bark: THREE.Material | null;
  height: number;
  stem: [number, number, number][];
  /** Points in the crown where leaves are. */
  spots: THREE.Vector3[];
}
interface Loaded {
  kinds: Kind[];
  leaves: THREE.Material;
  distant: THREE.Material;
}

/** Shared by everything that moves in the wind. */
export const wind = { value: 0 };

function cardGeometry(list: Cards, up: number) {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  let cx = 0, cz = 0, n = 0;
  for (const [p] of list) for (let i = 0; i < p.length; i += 3) (cx += p[i]), (cz += p[i + 2]), n++;
  cx /= n;
  cz /= n;
  const v = new THREE.Vector3();
  for (const [p, u] of list) {
    const o = pos.length / 3, k = p.length / 3;
    pos.push(...p);
    uv.push(...u);
    // the crown is lit as one soft volume
    for (let i = 0; i < k; i++) {
      v.set(p[i * 3] - cx, 0, p[i * 3 + 2] - cz);
      const l = v.length();
      v.multiplyScalar(Math.min(1, l) / Math.max(l, 1e-3)).setY(up).normalize();
      nor.push(v.x, v.y, v.z);
    }
    for (let i = 1; i < k - 1; i++) idx.push(o, o + i, o + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function leafy(map: THREE.Texture, distant: boolean, sway: number) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  m.envMapIntensity = 0.75;
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    {
      vec3 o = vec3(instanceMatrix[3]);
      float out2 = length(position.xz) * 0.35 + max(0.0, position.y) * 0.12;
      float g = sin(wind * 1.1 + o.x * 0.21 + o.z * 0.17) * 0.6 + sin(wind * 2.3 + o.x * 0.9 + position.x * 1.3 + position.y) * 0.4;
      transformed += vec3(g, sin(wind * 1.9 + position.z * 1.7 + o.z) * 0.5, g * 0.6) * out2 * ${sway.toFixed(4)};
    }
    #endif`);
    let f = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    // thin twigs keep their cover in the small mip levels; a card seen on its edge steps back so that no line shows
    f = f.replace('#include <alphatest_fragment>', `{
      vec2 tx = vMapUv * vec2(textureSize(map, 0)), ddx = dFdx(tx), ddy = dFdy(tx);
      diffuseColor.a *= 1.0 + clamp(0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))), 0.0, 5.0) * ${distant ? '0.1' : '0.28'};
      ${distant ? '' : 'vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.05, 0.28, abs(dot(face, normalize(vViewPosition))));'}
    }
    #include <alphatest_fragment>`);
    // sunlight comes through the leaves: shade is never black, and greener than the sky that fills it
    f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectSpecular *= 0.15; reflectedLight.directSpecular *= 0.3; reflectedLight.indirectDiffuse *= vec3(1.5, 1.42, 0.86);');
    if (distant) f = f.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity', 'fogDensity * fogDensity * 0.5625'));
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'scantree' + distant + sway;
  return m;
}

class TreeAssets {
  private sets = new Map<TreeSet, Loaded>();
  private maps = new Map<string, THREE.Texture>();
  private barks = new Map<string, THREE.Material>();

  private async texture(name: string, srgb: boolean) {
    let t = this.maps.get(name);
    if (!t) {
      t = await new THREE.TextureLoader().loadAsync(`${BASE}trees/${name}.webp`);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      this.maps.set(name, t);
    }
    return t;
  }

  /** Fetch a set once; without it (no network) the painted plants stand in. */
  async load(id: TreeSet, again = true): Promise<void> {
    if (this.sets.has(id)) return;
    try {
      const [files, map] = await Promise.all([fetch(`${BASE}trees/${id}.json`).then((r) => r.json() as Promise<TreeFile[]>), this.texture(id, true)]);
      const kinds = await Promise.all(files.map(async (t): Promise<Kind> => {
        let trunk: THREE.BufferGeometry | null = null, bark: THREE.Material | null = null;
        if (t.trunk) {
          // the scans end in a skirt of the soil they stood on: bend it down so that only the roots show
          const P = t.trunk.p, foot = t.stem[0];
          if (foot) for (let i = 0; i < P.length; i += 3) {
            const out = Math.hypot(P[i] - foot[0], P[i + 2] - foot[1]) - foot[2] * 1.12;
            if (out > 0 && P[i + 1] < 0.35) P[i + 1] -= Math.min(0.6, out * 1.6);
          }
          trunk = new THREE.BufferGeometry();
          trunk.setAttribute('position', new THREE.Float32BufferAttribute(t.trunk.p, 3));
          trunk.setAttribute('uv', new THREE.Float32BufferAttribute(t.trunk.uv.map((v, i) => (i % 2 ? 1 - v : v)), 2));
          trunk.setAttribute('color', new THREE.Float32BufferAttribute(t.trunk.c.flatMap((v) => [v, v, v]), 3));
          trunk.setIndex(t.trunk.i);
          trunk.computeVertexNormals();
          const n = t.trunk.map, [a, b] = await Promise.all([this.texture(n, true), this.texture(n + '_nor', false)]);
          bark = this.barks.get(n) ?? new THREE.MeshStandardMaterial({ map: a, normalMap: b, vertexColors: true, roughness: 0.95, metalness: 0 });
          this.barks.set(n, bark);
        }
        const spots = t.cards.map(([p]) => {
          const v = new THREE.Vector3(), k = p.length / 3;
          for (let i = 0; i < k; i++) v.x += p[i * 3] / k, (v.y += p[i * 3 + 1] / k), (v.z += p[i * 3 + 2] / k);
          return v;
        });
        return { crown: cardGeometry(t.cards, 0.75), far: cardGeometry(t.far, 0.75), trunk, bark, height: t.height, stem: t.stem, spots };
      }));
      this.sets.set(id, { kinds, leaves: leafy(map, false, id === 'shrub' ? 0.05 : id.startsWith('fir') ? 0.03 : 0.035), distant: leafy(map, true, 0) });
    } catch {
      if (again) return this.load(id, false);
    }
  }

  get(id: TreeSet) {
    return this.sets.get(id);
  }

  releaseGpu() {
    for (const t of this.maps.values()) t.dispose();
  }
}
export const treeAssets = new TreeAssets();

/** The first kind of a set is the commonest. */
const pick = (rng: Rng, L: Loaded) => Math.max(0, rng.int(-1, L.kinds.length - 1));

const FAR = IS_TOUCH ? 1.15 : 1.5;
function ensure(inst: Instancer, id: TreeSet, k: number, L: Loaded) {
  const n = `${id}-${k}`;
  if (inst.has(n)) return n;
  const t = L.kinds[k];
  inst.register(n, t.crown, L.leaves, id !== 'shrub', { geometry: id === 'shrub' ? null : t.far, reach: FAR });
  if (t.trunk) inst.register(n + ':stem', t.trunk, t.bark!, true, { geometry: null, reach: FAR });
  inst.register(n + ':far', t.far, L.distant, false);
  return n;
}

/** Plant a scanned tree. Returns what was planted (for its stem), or null if the set is not there. */
export function plant(inst: Instancer, id: TreeSet, rng: Rng, x: number, y: number, z: number, height: number, tint?: THREE.Color, kind?: number) {
  const L = treeAssets.get(id);
  if (!L) return null;
  const k = kind ?? pick(rng, L), t = L.kinds[k], n = ensure(inst, id, k, L), rot = rng.range(0, 6.28), s = height / t.height;
  const m = trs(x, y, z, rot, s);
  inst.add(n, m, tint);
  if (t.trunk) inst.add(n + ':stem', m);
  return { m, scale: s, kind: t };
}

/** The same tree as two crossed pictures, for beyond the walls. */
export function plantFar(inst: Instancer, id: TreeSet, rng: Rng, x: number, y: number, z: number, height: number, tint?: THREE.Color) {
  const L = treeAssets.get(id);
  if (!L) return false;
  const k = pick(rng, L), n = ensure(inst, id, k, L);
  inst.add(n + ':far', trs(x, y, z, rng.range(0, 6.28), height / L.kinds[k].height), tint);
  return true;
}
