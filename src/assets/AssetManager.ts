import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { BASE, HDRI, MODELS, TEXTURE_SETS, type ModelId, type TextureSetId } from './manifest';

export interface TextureSet {
  map: THREE.Texture;
  normal: THREE.Texture;
  arm: THREE.Texture; // R = AO, G = roughness, B = metalness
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
    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const hdrLoader = new HDRLoader();
    const total = TEXTURE_SETS.length * 3 + MODELS.length + 1;
    let done = 0;
    const tick = (label: string) => {
      done++;
      onProgress(done / total, label);
    };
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

    const texJobs = TEXTURE_SETS.map(async (id) => {
      const dir = `${BASE}textures/${id}/`;
      const [map, normal, arm] = await Promise.all([
        loadTex(dir + 'diff.jpg', true, `Texture ${id}`),
        loadTex(dir + 'nor.jpg', false, `Texture ${id}`),
        loadTex(dir + 'arm.jpg', false, `Texture ${id}`),
      ]);
      this.textures.set(id, { map, normal, arm });
    });

    const modelJobs = MODELS.map(
      (id) =>
        new Promise<void>((resolve) => {
          gltfLoader.load(
            `${BASE}models/${id}/${id}.gltf`,
            (g) => {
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
            },
            undefined,
            () => {
              tick(`Model ${id} (missing)`);
              resolve();
            },
          );
        }),
    );

    const hdrJob = new Promise<void>((resolve) => {
      hdrLoader.load(
        BASE + 'hdri/' + HDRI,
        (t) => {
          t.mapping = THREE.EquirectangularReflectionMapping;
          this.hdr = t;
          const pmrem = new THREE.PMREMGenerator(renderer);
          this.envMap = pmrem.fromEquirectangular(t).texture;
          pmrem.dispose();
          tick('Environment lighting');
          resolve();
        },
        undefined,
        () => {
          tick('Environment lighting (missing)');
          resolve();
        },
      );
    });

    await Promise.all([...texJobs, ...modelJobs, hdrJob]);
    this.loaded = true;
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

  setAnisotropy(level: number) {
    for (const s of this.textures.values()) {
      for (const t of [s.map, s.normal, s.arm]) {
        t.anisotropy = level;
        t.needsUpdate = true;
      }
    }
  }
}

export const assets = new AssetManager();
