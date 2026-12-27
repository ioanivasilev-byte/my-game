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

  /**
   * Skin: light bleeds through at the edge of the shade, and the folds between the fingers are darker and redder.
   * Gloves and long sleeves are the same surface, thickened and dyed: where they end follows the distance from the wrist.
   */
  skinMaterial(dark: boolean, gloves = 'none', sleeve = 'rolled', camo: string[] = []) {
    const G = GLOVE[gloves], long = sleeve === 'long' || sleeve === 'tight', cloth = sleeve === 'tight' ? ['#1b1d20', '#1b1d20', '#24272b'] : camo.length >= 3 ? camo : ['#3e4650', '#262b31', '#59626c'];
    const key = [dark, gloves, sleeve, long ? cloth.join() : ''].join('|');
    let m = this.mats.get(key);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ map: this.tex[dark ? 'hand_dark' : 'hand_light'], normalMap: this.tex.hand_n, roughness: dark ? 0.5 : 0.56, metalness: 0 });
    m.normalScale.set(1.1, 1.1);
    const col = (c: string) => new THREE.Color(c), k = this.head.scale, axis = new THREE.Vector3(...this.head.axis);
    const u = {
      uAxis: { value: axis }, uK: { value: k },
      uGlove: { value: col(G?.color ?? '#000') }, uPalm: { value: col(G?.palm ?? '#000') }, uTrim: { value: col(G?.trim ?? '#000') },
      uC0: { value: col(cloth[0]) }, uC1: { value: col(cloth[1]) }, uC2: { value: col(cloth[2]) },
    };
    const defs = (G ? '#define GLOVE\n' : '') + (G?.half ? '#define HALF_FINGER\n' : '') + (long ? '#define LONG_SLEEVE\n' : '') + (sleeve === 'ink' ? '#define INK\n' : '');
    const zones = `
uniform vec3 uAxis; uniform float uK;
varying vec3 vArm;
#define ARM_D dot(vArm, uAxis)`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = defs + s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAo;\nvarying float vAo;' + zones).replace('#include <begin_vertex>', `#include <begin_vertex>
 vAo = aAo.x;
 vArm = position * uK;
 float puff = 0.;
 #ifdef GLOVE
  puff += ${(G?.thick ?? 0).toFixed(4)} * (1. - smoothstep(.022, .027, ARM_D));
  puff += ${G?.half ? '0.' : '.0016'} * (1. - smoothstep(.009, .014, abs(ARM_D + .088))) * smoothstep(.25, .6, normal.x);
  #ifdef HALF_FINGER
   puff *= smoothstep(-.126, -.12, ARM_D);
  #endif
 #endif
 #ifdef LONG_SLEEVE
  puff += .0045 * smoothstep(.058, .064, ARM_D) + .002 * (smoothstep(.058, .062, ARM_D) - smoothstep(.078, .082, ARM_D));
 #endif
 transformed += objectNormal * puff / uK;`);
      s.fragmentShader = defs + s.fragmentShader
        .replace('#include <common>', `#include <common>
varying float vAo;${zones}
uniform vec3 uGlove, uPalm, uTrim, uC0, uC1, uC2;
float hN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 a = vec4(0., 1., 57., 113.); vec4 n = fract(sin(vec4(dot(i, vec3(1., 57., 113.))) + vec4(0., 1., 57., 58.)) * 43758.5453), q = fract(sin(vec4(dot(i, vec3(1., 57., 113.)) + 113.) + vec4(0., 1., 57., 58.)) * 43758.5453); n = mix(n, q, f.z); return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
 float open = smoothstep(.0, .9, vAo), dressed = 0., ad = ARM_D;
 #ifdef INK
  { vec3 side = vArm - uAxis * ad; float an = atan(side.z, side.x), w = fwidth(ad) + .0004;
    float bands = 0.;
    bands = max(bands, 1. - smoothstep(.0016, .0016 + w, abs(ad - .062)));
    bands = max(bands, 1. - smoothstep(.0045, .0045 + w, abs(ad - .122)));
    float tri = abs(fract(an * 1.9099) - .5) * 2.;
    bands = max(bands, (1. - smoothstep(0., w * 1.5, abs(ad - .082) - .013 * tri)) * step(.12, tri));
    bands = max(bands, 1. - smoothstep(.0012, .0012 + w, abs(ad - .104 - .004 * sin(an * 9.))));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .05, .06) + diffuseColor.rgb * .12, bands * .84); }
 #endif
 diffuseColor.rgb *= mix(vec3(.46, .27, .22), vec3(1.), open);
 #ifdef LONG_SLEEVE
  { float on = smoothstep(.0595, .0602, ad); vec3 q = vArm * 34.; float a = hN(q) * .7 + hN(q * 2.3) * .3, b = hN(q + 19.) * .7 + hN(q * 2.1 + 7.) * .3;
    vec3 c = mix(uC0, uC1, smoothstep(.5, .54, a)); c = mix(c, uC2, smoothstep(.56, .6, b));
    c *= (.82 + .3 * hN(vArm * 260.)) * mix(.55, 1., open) * (1. - .45 * (1. - smoothstep(.0008, .0016, abs(ad - .079))));
    diffuseColor.rgb = mix(diffuseColor.rgb, c, on); dressed = max(dressed, on); }
 #endif
 #ifdef GLOVE
  { float on = 1. - smoothstep(.0236, .0242, ad);
  #ifdef HALF_FINGER
    on *= smoothstep(-.1236, -.123, ad);
  #endif
    float palm = smoothstep(.1, -.25, vArm.x / .02);
    vec3 c = mix(uGlove, uPalm, palm) * (.8 + .35 * hN(vArm * 300.)) * mix(.4, 1., open);
    float pad = (1. - smoothstep(.0105, .0125, abs(ad + .088))) * (1. - palm);
    c = mix(c, uTrim, pad * .85);
    float edge = smoothstep(.0145, .0152, ad);
    c = mix(c, uTrim * .8, edge * .9);
    c *= 1. - .5 * (1. - smoothstep(.0005, .0013, abs(ad - .0135)));
    diffuseColor.rgb = mix(diffuseColor.rgb, c, on); dressed = max(dressed, on); }
 #endif`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor + (1. - open) * .3, .86, dressed);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, dressed * .7));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float rimSkin = 1. - abs(dot(normal, normalize(vViewPosition)));\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .32, .2) * (.05 + .16 * rimSkin * rimSkin) * open * (1. - dressed);');
    };
    m.customProgramCacheKey = () => 'fp-skin' + defs + gloves;
    this.mats.set(key, m);
    return m;
  }
}

const GLOVE: Record<string, { color: string; palm: string; trim: string; thick: number; half?: boolean }> = {
  tactical: { color: '#26292c', palm: '#17181a', trim: '#0c0d0e', thick: 0.0011 },
  coyote: { color: '#8c7450', palm: '#5b4a33', trim: '#3a3024', thick: 0.0011 },
  half: { color: '#33372f', palm: '#1d1f1b', trim: '#121310', thick: 0.0012, half: true },
  winter: { color: '#aab1b6', palm: '#4d5358', trim: '#6b737a', thick: 0.0021 },
  crimson: { color: '#6d171b', palm: '#1a1314', trim: '#120d0e', thick: 0.0011 },
  goldline: { color: '#17171a', palm: '#101012', trim: '#b8862b', thick: 0.0011 },
};

export const handAssets = new HandAssets();
export const HAND_JOBS = HandAssets.jobs;
