import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

type V3 = [number, number, number];
export interface HandHeader {
  scale: number;
  bones: string[];
  joints: Record<string, V3>;
  /** Direction from the wrist to the elbow, and how far it is. */
  axis: V3;
  len: number;
  parts: Record<'skin' | 'sleeve' | 'cuff', [number, number]>;
  layout: Record<string, [number, number, number, number]>;
  bin: string;
}

/** The first-person arm (see tools/soldier/hands.py): one right arm, mirrored for the left. */
class HandAssets {
  head!: HandHeader;
  skin!: THREE.BufferGeometry;
  cloth!: THREE.BufferGeometry;
  private tex: Record<string, THREE.Texture> = {};
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  static readonly jobs = 4;

  async load(base: string, tick: (label: string) => void, anisotropy: number) {
    const dir = base + 'soldier/', done = () => tick('Hands');
    const img = (name: string, srgb: boolean) =>
      new Promise<void>((resolve) => {
        const use = (t: THREE.Texture) => {
          t.flipY = false;
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.anisotropy = Math.min(4, anisotropy);
          t.needsUpdate = true;
          this.tex[name] = t;
          done();
          resolve();
        };
        new THREE.ImageLoader().load(dir + name + '.webp', (im) => use(new THREE.Texture(im)), undefined, () => use(new THREE.DataTexture(new Uint8Array(srgb ? [178, 128, 104, 255] : [128, 128, 255, 255]), 1, 1)));
      });
    const [h] = await Promise.all([fetch(dir + 'hands.json').then((r) => r.json() as Promise<HandHeader>).finally(done), MeshoptDecoder.ready, img('hand_light', true), img('hand_dark', true), img('hand_n', false)]);
    this.head = h;
    const src = Uint8Array.from(atob(h.bin), (c) => c.charCodeAt(0));
    h.bin = '';
    const dec = (name: string, mode = 'ATTRIBUTES') => {
      const [off, len, count, stride] = h.layout[name];
      const out = new Uint8Array(count * stride);
      MeshoptDecoder.decodeGltfBuffer(out, count, stride, src.subarray(off, off + len), mode);
      return out.buffer;
    };
    const index = new Uint16Array(dec('index', 'INDICES'));
    const shared: Record<string, THREE.BufferAttribute> = {
      position: new THREE.BufferAttribute(new Int16Array(dec('p')), 4, true),
      normal: new THREE.BufferAttribute(new Int8Array(dec('n')), 4, true),
      uv: new THREE.BufferAttribute(new Uint16Array(dec('uv')), 2, true),
      skinIndex: new THREE.BufferAttribute(new Uint8Array(dec('si')), 4),
      skinWeight: new THREE.BufferAttribute(new Uint8Array(dec('sw')), 4, true),
      aAo: new THREE.BufferAttribute(new Uint8Array(dec('ao')), 4, true),
    };
    const cut = (from: number, n: number) => {
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(shared)) g.setAttribute(k, a);
      g.setIndex(new THREE.BufferAttribute(index.slice(from, from + n), 1));
      return g;
    };
    this.skin = cut(...h.parts.skin);
    this.cloth = cut(h.parts.sleeve[0], h.parts.sleeve[1] + h.parts.cuff[1]);
    this.closeSleeve(index.subarray(h.parts.sleeve[0], h.parts.sleeve[0] + h.parts.sleeve[1]));
  }

  /** The model's sleeve goes round the bent elbow and ends in a cut: past the elbow it is drawn in to a rounded end, where the upper arm starts. */
  private closeSleeve(index: Uint16Array) {
    const p = this.cloth.attributes.position, k = this.head.scale, axis = new THREE.Vector3(...this.head.axis), v = new THREE.Vector3(), from = 0.222, len = 0.052;
    for (const i of new Set(index)) {
      v.fromBufferAttribute(p, i).multiplyScalar(k);
      const d = v.dot(axis);
      if (d <= from) continue;
      v.addScaledVector(axis, -d);
      const r = v.length(), f = 1 - Math.exp(-(d - from) / 0.035);
      v.multiplyScalar((Math.min(r, 0.078) * Math.sqrt(1 - f * f)) / Math.max(r, 1e-5)).addScaledVector(axis, from + len * f).divideScalar(k);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }

  /** Skin: light bleeds through at the edge of the shade, and the folds between the fingers are darker and redder. */
  skinMaterial(dark: boolean) {
    const key = dark ? 'dark' : 'light';
    let m = this.mats.get(key);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ map: this.tex['hand_' + key], normalMap: this.tex.hand_n, roughness: dark ? 0.5 : 0.56, metalness: 0 });
    m.normalScale.set(1.1, 1.1);
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAo;\nvarying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAo = aAo.x;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAo;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n float open = smoothstep(.0, .9, vAo);\n diffuseColor.rgb *= mix(vec3(.46, .27, .22), vec3(1.), open);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor += (1. - open) * .3;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float rimSkin = 1. - abs(dot(normal, normalize(vViewPosition)));\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .32, .2) * (.05 + .16 * rimSkin * rimSkin) * open;');
    };
    m.customProgramCacheKey = () => 'fp-skin';
    this.mats.set(key, m);
    return m;
  }
}

export const handAssets = new HandAssets();
export const HAND_JOBS = HandAssets.jobs;
