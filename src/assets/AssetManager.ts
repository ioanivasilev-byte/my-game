import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { soldierAssets, SOLDIER_JOBS } from '../enemies/SoldierAssets';
import { handAssets, HAND_JOBS } from '../weapons/HandAssets';
import { IS_TOUCH } from '../core/Device';
import { BASE, HDRI, MODELS, TEXTURE_SETS, THEMES, type ModelId, type TextureSetId, type ThemeId } from './manifest';

export interface TextureSet {
  map: THREE.Texture;
  normal: THREE.Texture;
  arm: THREE.Texture; // R = AO, G = roughness, B = metalness
}

/**
 * Packed builds (VITE_PACKED=1) ship models and the HDR sky as JSON files, for hosts that only serve
 * common web file types. A model pack is { gltf, bin } with the buffer base64-encoded; the sky is { hdr }.
 */
const PACKED = import.meta.env.VITE_PACKED === '1';

function b64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Assemble a binary glTF (GLB) from a glTF JSON object and its single buffer. */
function toGlb(gltf: { buffers?: { uri?: string; byteLength: number }[] }, bin: ArrayBuffer): ArrayBuffer {
  if (gltf.buffers?.[0]) delete gltf.buffers[0].uri;
  const enc = new TextEncoder();
  let json = enc.encode(JSON.stringify(gltf));
  const jsonPad = (4 - (json.length % 4)) % 4;
  if (jsonPad) {
    const padded = new Uint8Array(json.length + jsonPad).fill(0x20);
    padded.set(json);
    json = padded;
  }
  const binPad = (4 - (bin.byteLength % 4)) % 4;
  const binLen = bin.byteLength + binPad;
  const total = 12 + 8 + json.length + 8 + binLen;
  const out = new ArrayBuffer(total);
  const dv = new DataView(out);
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, json.length, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  new Uint8Array(out, 20, json.length).set(json);
  const o = 20 + json.length;
  dv.setUint32(o, binLen, true);
  dv.setUint32(o + 4, 0x004e4942, true); // 'BIN\0'
  new Uint8Array(out, o + 8, bin.byteLength).set(new Uint8Array(bin));
  return out;
}

interface Sky {
  hdr: THREE.DataTexture;
  env: THREE.Texture;
}

/** Loads and caches all external assets, reporting progress. */
export class AssetManager {
  readonly textures = new Map<TextureSetId, TextureSet>();
  readonly models = new Map<ModelId, THREE.Group>();
  hdr: THREE.DataTexture | null = null;
  envMap: THREE.Texture | null = null;
  private loaded = false;

  async loadAll(renderer: THREE.WebGLRenderer, onProgress: (p: number, label: string) => void) {
    if (this.loaded) {
      onProgress(1, 'Ready');
      return;
    }
    const total = TEXTURE_SETS.length * 3 + MODELS.length + 1 + SOLDIER_JOBS + HAND_JOBS;
    let done = 0;
    const tick = (label: string) => {
      done++;
      onProgress(done / total, label);
    };
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { texJobs, modelJobs, sky } = this.fetchSet(renderer, TEXTURE_SETS, MODELS, HDRI, tick);
    const hdrJob = sky.then((k) => {
      if (k) [this.hdr, this.envMap] = [k.hdr, k.env];
    });

    const soldierBin = () =>
      PACKED
        ? fetch(BASE + 'soldier/soldier.pack.json').then((r) => r.json()).then((pk: { bin: string }) => b64ToBuffer(pk.bin))
        : fetch(BASE + 'soldier/soldier.bin').then((r) => r.arrayBuffer());
    const soldierJob = soldierAssets.load(BASE, soldierBin, tick, maxAniso);

    await Promise.all([...texJobs, ...modelJobs, hdrJob, soldierJob, handAssets.load(BASE, tick, maxAniso)]);
    this.loaded = true;
  }

  /** Start fetching surfaces, models and a sky. */
  private fetchSet(renderer: THREE.WebGLRenderer, sets: readonly TextureSetId[], models: readonly ModelId[], hdri: string, tick: (label: string) => void) {
    // phones: relief and gloss maps at half size (a quarter of the memory); colour maps stay full size
    const manager = new THREE.LoadingManager();
    if (IS_TOUCH) manager.setURLModifier((u) => u.replace(/\/(nor|arm)\.jpg$/, '/$1_512.jpg').replace(/_(nor_gl|arm)_1k\.jpg$/, '_$1_512.jpg'));
    const texLoader = new THREE.TextureLoader(manager);
    const gltfLoader = new GLTFLoader(manager);
    const hdrLoader = new HDRLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const loadTex = (url: string, srgb: boolean, label: string) =>
      new Promise<THREE.Texture>((resolve) => {
        texLoader.load(
          url,
          (t) => {
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.anisotropy = Math.min(8, maxAniso);
            tick(label);
            resolve(t);
          },
          undefined,
          () => {
            // Fallback: neutral 1x1 texture so the game still runs
            const data = new Uint8Array(srgb ? [128, 128, 128, 255] : [128, 128, 255, 255]);
            const t = new THREE.DataTexture(data, 1, 1);
            t.needsUpdate = true;
            tick(label);
            resolve(t);
          },
        );
      });

    const texJobs = sets.map(async (id) => {
      const dir = `${BASE}textures/${id}/`;
      const [map, normal, arm] = await Promise.all([
        loadTex(dir + 'diff.jpg', true, `Texture ${id}`),
        loadTex(dir + 'nor.jpg', false, `Texture ${id}`),
        loadTex(dir + 'arm.jpg', false, `Texture ${id}`),
      ]);
      this.textures.set(id, { map, normal, arm });
    });

    const modelJobs = models.map(
      (id) =>
        new Promise<void>((resolve) => {
          const dir = `${BASE}models/${id}/`;
          const onLoad = (g: { scene: THREE.Group }) => {
              g.scene.traverse((o) => {
                const m = o as THREE.Mesh;
                if (m.isMesh) {
                  m.castShadow = true;
                  m.receiveShadow = true;
                }
              });
              this.models.set(id, g.scene);
              tick(`Model ${id}`);
              resolve();
          };
          const onError = () => {
            tick(`Model ${id} (missing)`);
            resolve();
          };
          if (PACKED) {
            fetch(`${dir}${id}.pack.json`)
              .then((r) => r.json())
              .then((pk: { gltf: Parameters<typeof toGlb>[0]; bin: string }) =>
                gltfLoader.parse(toGlb(pk.gltf, b64ToBuffer(pk.bin)), dir, onLoad, onError),
              )
              .catch(onError);
          } else {
            gltfLoader.load(`${dir}${id}.gltf`, onLoad, undefined, onError);
          }
        }),
    );

    const sky = new Promise<Sky | null>((resolve) => {
      const onHdr = (t: THREE.DataTexture) => {
          t.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(renderer);
          const env = pmrem.fromEquirectangular(t).texture;
          pmrem.dispose();
          tick('Environment lighting');
          resolve({ hdr: t, env });
      };
      const onHdrError = () => {
        tick('Environment lighting (missing)');
        resolve(null);
      };
      if (PACKED) {
        fetch(BASE + 'hdri/' + hdri + '.pack.json')
          .then((r) => r.json())
          .then((pk: { hdr: string }) => {
            const d = hdrLoader.parse(b64ToBuffer(pk.hdr));
            const t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
            t.colorSpace = THREE.LinearSRGBColorSpace;
            t.minFilter = t.magFilter = THREE.LinearFilter;
            t.generateMipmaps = false;
            t.flipY = true;
            t.needsUpdate = true;
            onHdr(t);
          })
          .catch(onHdrError);
      } else {
        hdrLoader.load(BASE + 'hdri/' + hdri, onHdr, undefined, onHdrError);
      }
    });

    return { texJobs, modelJobs, sky };
  }

  private readonly skies = new Map<ThemeId, Sky>();
  /** Fetch what a landscape needs, once. */
  async loadTheme(id: ThemeId, renderer: THREE.WebGLRenderer, onProgress: (p: number, label: string) => void) {
    if (this.skies.has(id)) return;
    const T = THEMES[id];
    const sets = T.textures.filter((t) => !this.textures.has(t)), models = T.models.filter((m) => !this.models.has(m));
    const total = sets.length * 3 + models.length + 1;
    let done = 0;
    const { texJobs, modelJobs, sky } = this.fetchSet(renderer, sets, models, T.hdri, (l) => onProgress(++done / total, l));
    const [k] = await Promise.all([sky, ...texJobs, ...modelJobs]);
    // without a network the evening sky stands in; the fetch is tried again next time
    if (k) this.skies.set(id, k as Sky);
  }
  /** Sky, its reflections and the direction of its sun. */
  sky(id?: ThemeId) {
    const k = id && this.skies.get(id);
    return k ? { ...k, sun: THEMES[id].sun } : { hdr: this.hdr, env: this.envMap, sun: null };
  }

  tex(id: TextureSetId) {
    const t = this.textures.get(id);
    if (!t) throw new Error('Texture not loaded ' + id);
    return t;
  }

  /** Clone of a loaded model (shares geometry & materials). */
  model(id: ModelId): THREE.Group | null {
    const m = this.models.get(id);
    return m ? (m.clone(true) as THREE.Group) : null;
  }

  /** Free the graphics memory of all world textures; the ones the next map uses are sent again when first drawn. */
  releaseGpu() {
    for (const s of this.textures.values()) for (const t of [s.map, s.normal, s.arm]) t.dispose();
    for (const g of this.models.values())
      g.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m?.isMeshStandardMaterial) for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) t?.dispose();
      });
  }

  setAnisotropy(level: number) {
    for (const s of this.textures.values()) {
      for (const t of [s.map, s.normal, s.arm]) {
        if (t.anisotropy === level) continue;
        t.anisotropy = level;
        t.needsUpdate = true;
      }
    }
  }
}

export const assets = new AssetManager();
