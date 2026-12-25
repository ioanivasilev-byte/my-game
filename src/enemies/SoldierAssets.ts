import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { IS_TOUCH } from '../core/Device';

/** Colour scheme of uniform and gear (one baked texture each, see tools/soldier). */
export type Scheme = 'blue' | 'red' | 'wraith' | 'nomad' | 'viper' | 'atlas' | 'black' | 'woodland' | 'urban' | 'desert' | 'fleck' | 'arctic' | 'tiger' | 'crimson' | 'champion';
type V3 = [number, number, number];
interface Header {
  verts: number;
  scale: number;
  bones: string[];
  parent: number[];
  joints: Record<string, V3>[];
  /** mat 0 = uniform and gear, 1 = head; lod: [first index, count] per level. */
  parts: Record<string, { mat: 0 | 1; lod: [number, number][] }>;
  layout: Record<string, [number, number, number, number]>;
}

export const LODS = 4;
const HEADS = 6;
/** Loaded at the start; the rest when somebody first wears them. */
const SCHEMES: Scheme[] = ['blue', 'red', 'wraith', 'nomad', 'viper', 'atlas'];

/** Skinned soldier data: six people sharing one topology, with four levels of detail. */
class SoldierAssets {
  head!: Header;
  ready = false;
  /** 0 dry .. 1 soaked; shared by every soldier material. */
  readonly wet = { value: 0 };
  /** How far soldiers stand out from a dark or hazy background; fades in with distance, up close they look natural. */
  readonly see = { value: 0 };
  private index!: Uint16Array;
  private shared!: Record<'uv' | 'skinIndex' | 'skinWeight' | 'aAo', THREE.BufferAttribute>;
  private people: { position: THREE.BufferAttribute; normal: THREE.BufferAttribute }[] = [];
  private geos = new Map<string, THREE.BufferGeometry>();
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private tex = new Map<string, THREE.Texture>();
  private late = new Map<string, Promise<THREE.Texture>>();
  private from = { dir: '', anisotropy: 1 };

  static readonly jobs = 2 + 2 + SCHEMES.length + 1 + HEADS;

  async load(base: string, bin: () => Promise<ArrayBuffer>, tick: (label: string) => void, anisotropy: number) {
    const dir = base + 'soldier/';
    this.from = { dir, anisotropy };
    const img = (name: string, srgb: boolean) =>
      this.texture(dir + name + '.webp', srgb, anisotropy).then((t) => {
        this.tex.set(name, t);
        tick('Soldiers');
      });
    const [header, data] = await Promise.all([
      fetch(dir + 'soldier.json').then((r) => r.json() as Promise<Header>).finally(() => tick('Soldiers')),
      bin().finally(() => tick('Soldiers')),
      MeshoptDecoder.ready,
      img('body_n', false),
      img('body_orm', false),
      img('head_n', false),
      ...SCHEMES.map((s) => img('body_' + s, true)),
      ...Array.from({ length: HEADS }, (_, i) => img('head_' + i, true)),
    ]);
    this.head = header;
    const src = new Uint8Array(data);
    const dec = (name: string, mode: string) => {
      const [off, len, count, stride] = header.layout[name];
      const out = new Uint8Array(count * stride);
      MeshoptDecoder.decodeGltfBuffer(out, count, stride, src.subarray(off, off + len), mode);
      return out.buffer;
    };
    const A = 'ATTRIBUTES';
    this.index = new Uint16Array(dec('index', 'INDICES'));
    this.shared = {
      uv: new THREE.BufferAttribute(new Uint16Array(dec('uv', A)), 2, true),
      skinIndex: new THREE.BufferAttribute(new Uint8Array(dec('si', A)), 4),
      skinWeight: new THREE.BufferAttribute(new Uint8Array(dec('sw', A)), 4, true),
      aAo: new THREE.BufferAttribute(new Uint8Array(dec('ao', A)), 4, true),
    };
    this.people = header.joints.map((_, i) => ({
      position: new THREE.BufferAttribute(new Int16Array(dec('p' + i, A)), 4, true),
      normal: new THREE.BufferAttribute(new Int8Array(dec('n' + i, A)), 4, true),
    }));
    this.ready = true;
  }

  private texture(url: string, srgb: boolean, anisotropy: number) {
    return new Promise<THREE.Texture>((resolve) => {
      const done = (t: THREE.Texture) => {
        t.flipY = false;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = Math.min(IS_TOUCH ? 2 : 4, anisotropy);
        t.needsUpdate = true;
        resolve(t);
      };
      new THREE.ImageLoader().load(
        url,
        (im) => {
          let src: HTMLImageElement | HTMLCanvasElement = im;
          if (IS_TOUCH && im.width > 1024) {
            // phones: a quarter of the memory, no visible difference on a small screen
            src = document.createElement('canvas');
            src.width = src.height = 1024;
            src.getContext('2d')!.drawImage(im, 0, 0, 1024, 1024);
          }
          done(new THREE.Texture(src));
        },
        undefined,
        () => done(new THREE.DataTexture(new Uint8Array(srgb ? [110, 105, 95, 255] : [128, 128, 255, 255]), 1, 1)),
      );
    });
  }

  /** Geometry of the chosen parts of one person at one level of detail (cached, vertex data shared). */
  geometry(person: number, parts: string[], mat: 0 | 1, lod: number) {
    const key = `${person}|${mat}|${lod}|${parts.join()}`;
    let g = this.geos.get(key);
    if (g) return g;
    const ranges = parts.map((p) => this.head.parts[p]).filter((p) => p && p.mat === mat).map((p) => p.lod[lod]);
    const idx = new Uint16Array(ranges.reduce((s, r) => s + r[1], 0));
    let o = 0;
    for (const [at, n] of ranges) {
      idx.set(this.index.subarray(at, at + n), o);
      o += n;
    }
    this.geos.set(key, (g = this.wrap(person, idx)));
    return g;
  }

  /** Triangles of the parts whose vertices hang on the given bones alone (first-person arms). */
  cut(person: number, parts: string[], bones: Set<number>) {
    const si = this.shared.skinIndex.array, sw = this.shared.skinWeight.array, out: number[] = [];
    const own = (v: number) => [0, 1, 2, 3].reduce((w, k) => w + (bones.has(si[v * 4 + k]) ? sw[v * 4 + k] : 0), 0) > 250;
    for (const p of parts) {
      const [at, n] = this.head.parts[p].lod[0];
      for (let i = at; i < at + n; i += 3) {
        const t = [this.index[i], this.index[i + 1], this.index[i + 2]];
        if (t.every(own)) out.push(...t);
      }
    }
    return this.wrap(person, new Uint16Array(out));
  }

  private wrap(person: number, idx: Uint16Array) {
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('position', this.people[person].position);
    g.setAttribute('normal', this.people[person].normal);
    for (const [k, a] of Object.entries(this.shared)) g.setAttribute(k, a);
    return g;
  }

  bodyMaterial(scheme: Scheme, band: number, viewModel = false) {
    const key = `b|${scheme}|${band}|${viewModel}`;
    let m = this.mats.get(key);
    if (m) return m;
    const orm = this.tex.get('body_orm')!;
    const map = this.tex.get('body_' + scheme);
    m = new THREE.MeshStandardMaterial({ map: map ?? this.tex.get('body_wraith'), normalMap: this.tex.get('body_n'), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 });
    m.normalScale.set(1, -1);
    const uBand = { value: new THREE.Color(band) };
    const wet = viewModel ? { value: 0 } : this.wet, see = viewModel ? { value: 0 } : this.see;
    m.onBeforeCompile = (s) => {
      s.uniforms.uBand = uBand;
      s.uniforms.uSee = see;
      s.uniforms.uWet = wet;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uBand;\nuniform float uWet, uSee;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n float armband = smoothstep(.4, .6, texture2D(roughnessMap, vRoughnessMapUv).r);\n diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .42 * uWet), uBand * (.35 + .75 * diffuseColor.r), armband);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, roughnessFactor * .42, uWet);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uBand * armband * .5;\n float away = smoothstep(4., 22., length(vViewPosition));\n float edge = 1. - abs(dot(normal, normalize(vViewPosition)));\n totalEmissiveRadiance += uSee * away * (diffuseColor.rgb * .9 + mix(vec3(.5), uBand, .75) * (.05 + .9 * edge * edge));');
    };
    m.customProgramCacheKey = () => 'soldier-body';
    if (!map) {
      const mine = m, name = 'body_' + scheme;
      if (!this.late.has(name)) this.late.set(name, this.texture(this.from.dir + name + '.webp', true, this.from.anisotropy));
      void this.late.get(name)!.then((t) => {
        this.tex.set(name, t);
        mine.map = t;
      });
    }
    this.mats.set(key, m);
    return m;
  }

  headMaterial(person: number) {
    const key = 'h|' + person;
    let m = this.mats.get(key);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ map: this.tex.get('head_' + person), normalMap: this.tex.get('head_n'), roughness: 0.62 });
    m.normalScale.set(0.8, -0.8);
    m.onBeforeCompile = (s) => {
      s.uniforms.uWet = this.wet;
      s.uniforms.uSee = this.see;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAo;\nvarying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAo = aAo.x;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uWet, uSee;\nvarying float vAo;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n float eyeball = step(.755, vMapUv.x) * step(vMapUv.y, .245);\n vec3 shade = mix(vec3(.42, .27, .23), vec3(1.), smoothstep(.0, .85, vAo));\n diffuseColor.rgb *= mix(shade, vec3(.8), eyeball) * (1. - .12 * uWet);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, .3, uWet), .12, eyeball);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float away = smoothstep(4., 22., length(vViewPosition));\n float edge = 1. - abs(dot(normal, normalize(vViewPosition)));\n totalEmissiveRadiance += uSee * away * (diffuseColor.rgb * .9 + vec3(.3) * edge * edge);');
    };
    m.customProgramCacheKey = () => 'soldier-head';
    this.mats.set(key, m);
    return m;
  }
}

export const soldierAssets = new SoldierAssets();
export const SOLDIER_JOBS = SoldierAssets.jobs;
