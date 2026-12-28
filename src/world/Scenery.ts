import { plant, plantFar, treeAssets } from './Trees';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng, smoothstep } from '../core/math';
import { IS_TOUCH } from '../core/Device';
import type { Ctx } from './Structures';
import type { CityInfo } from './CityMap';
import { trs } from './Instancer';
import { mat } from './Materials';
import { noise2 } from './Terrain';
import { assets } from '../assets/AssetManager';

/**
 * Everything that makes a map sit in a real place: apartment blocks with windows and balconies on the horizon,
 * trees with branches and twigs, bushes and weeds, and the snow, rocks and mountains of the winter map.
 */

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------
export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Scenery far beyond the playable area keeps more of its shape in the haze than the exact fog would leave. */
export function farFog<T extends THREE.Material>(m: T, k: number): T {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity', `fogDensity * fogDensity * ${(k * k).toFixed(4)}`));
  };
  m.customProgramCacheKey = () => 'farfog' + k;
  return m;
}

const kept = new Map<string, unknown>();
export function once<T>(key: string, make: () => T): T {
  if (!kept.has(key)) kept.set(key, make());
  return kept.get(key) as T;
}

/** Collects quads with colours into one mesh. */
class Quads {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], u0: number, v0: number, u1: number, v1: number, color: THREE.Color) {
    const i = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) {
      this.nor.push(...n);
      this.col.push(color.r, color.g, color.b);
    }
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Box without a bottom; u and v run in metres divided by the tile size. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.Color, tu: number, tv: number, ou = 0, roof = true) {
    const w = (x1 - x0) / tu, d = (z1 - z0) / tu, va = y0 / tv, vb = y1 / tv;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], ou, va, ou + w, vb, color);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], ou, va, ou + w, vb, color);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], ou, va, ou + d, vb, color);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], ou, va, ou + d, vb, color);
    if (roof) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 0, 0, 0.001, 0.001, color);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

// ---------------------------------------------------------------------------
// the city on the horizon
// ---------------------------------------------------------------------------
type Facade = 'panel' | 'brick' | 'works';
const BAY = 3.2, FLOOR = 2.8; // one window bay, one storey (m)
const TILE = 8; // bays and storeys per texture

/** 8 x 8 bays of a facade: colour map and the few windows with a light on. */
function facade(kind: Facade) {
  return once('facade-' + kind, () => {
    const S = 512, B = S / TILE;
    const lights: [number, number, number, number, string][] = [];
    const r = new Rng(kind === 'panel' ? 31 : kind === 'brick' ? 32 : 33);
    const map = paint(S, S, (c) => {
      c.fillStyle = kind === 'panel' ? '#c9c5bb' : kind === 'brick' ? '#a98672' : '#a9aaa4';
      c.fillRect(0, 0, S, S);
      // material: concrete slabs, brick courses or ribbed sheet
      for (let i = 0; i < TILE; i++)
        for (let j = 0; j < TILE; j++) {
          c.fillStyle = `rgba(${r.chance(0.5) ? '0,0,0' : '255,255,255'},${r.range(0, 0.075)})`;
          c.fillRect(i * B, j * B, B, B);
        }
      if (kind === 'brick') {
        c.fillStyle = 'rgba(60,34,24,0.16)';
        for (let y = 0; y < S; y += 3) c.fillRect(0, y, S, 1);
      } else if (kind === 'works') {
        c.fillStyle = 'rgba(0,0,0,0.13)';
        for (let x = 0; x < S; x += 5) c.fillRect(x, 0, 2, S);
      }
      for (let i = 0; i < TILE; i++)
        for (let j = 0; j < TILE; j++) {
          const x = i * B, y = j * B;
          const wide = kind === 'works' ? 0.86 : i % 4 === 1 ? 0.62 : 0.44;
          const high = kind === 'works' ? 0.5 : 0.5;
          const w = B * wide, h = B * high, wx = x + (B - w) / 2, wy = y + B * 0.2;
          if (kind === 'works' && j % 2) continue;
          if (kind === 'brick') {
            c.fillStyle = '#c9b7a4';
            c.fillRect(wx - 3, wy - 4, w + 6, 4);
          }
          // frame, glass with sky in it, or a hole where the window was
          c.fillStyle = kind === 'works' ? '#4b4a46' : r.chance(0.8) ? '#e4e1d8' : '#7a6552';
          c.fillRect(wx - 2, wy - 2, w + 4, h + 4);
          const gone = r.chance(0.16);
          const lit = !gone && r.chance(kind === 'works' ? 0.03 : 0.05);
          const g = c.createLinearGradient(0, wy, 0, wy + h);
          const k = r.range(0.6, 1.25);
          const sky = (a: number, b: number, d: number) => `rgb(${a * k},${b * k},${d * k})`;
          g.addColorStop(0, gone ? '#0b0a09' : sky(62, 72, 84));
          g.addColorStop(1, gone ? '#131110' : sky(20, 23, 28));
          c.fillStyle = g;
          c.fillRect(wx, wy, w, h);
          if (lit) {
            const col = r.chance(0.7) ? '#ffb25e' : '#cfe0ff';
            lights.push([wx, wy, w, h, col]);
            c.fillStyle = col;
            c.fillRect(wx, wy, w, h);
          }
          if (!gone) {
            // curtains and the mullions
            if (kind !== 'works' && r.chance(0.45)) {
              c.fillStyle = r.pick(['rgba(190,180,160,0.5)', 'rgba(140,70,60,0.45)', 'rgba(90,110,130,0.45)']);
              c.fillRect(wx, wy, w * r.range(0.2, 0.5), h);
            }
            c.fillStyle = kind === 'works' ? '#3d3c39' : '#d9d5ca';
            const n = kind === 'works' ? 5 : wide > 0.5 ? 3 : 2;
            for (let q = 1; q < n; q++) c.fillRect(wx + (w * q) / n - 1, wy, 2, h);
            if (kind === 'works') c.fillRect(wx, wy + h / 2 - 1, w, 2);
          }
          c.fillStyle = 'rgba(0,0,0,0.34)';
          c.fillRect(wx - 3, wy + h + 2, w + 6, 2);
          // soot above burnt-out windows, damp running down from the sills
          if (gone && r.chance(0.6)) {
            const s = c.createLinearGradient(0, wy, 0, wy - B * 0.5);
            s.addColorStop(0, 'rgba(12,10,9,0.8)');
            s.addColorStop(1, 'rgba(12,10,9,0)');
            c.fillStyle = s;
            c.fillRect(wx - 4, wy - B * 0.5, w + 8, B * 0.5);
          }
          if (r.chance(0.5)) {
            const s = c.createLinearGradient(0, wy + h, 0, wy + h + B * 0.5);
            s.addColorStop(0, 'rgba(40,36,30,0.32)');
            s.addColorStop(1, 'rgba(40,36,30,0)');
            c.fillStyle = s;
            c.fillRect(wx + r.range(0, w * 0.6), wy + h + 3, r.range(3, 14), B * 0.5);
          }
        }
      if (kind === 'panel') {
        // joints between the prefabricated slabs
        c.fillStyle = 'rgba(48,44,38,0.55)';
        for (let i = 0; i < TILE; i++) {
          c.fillRect(i * B - 1, 0, 2, S);
          c.fillRect(0, i * B - 1, S, 2);
        }
      }
    }, true);
    const glow = paint(S / 2, S / 2, (c) => {
      c.fillStyle = '#000';
      c.fillRect(0, 0, S, S);
      c.scale(0.5, 0.5);
      for (const [x, y, w, h, col] of lights) {
        c.fillStyle = col;
        c.fillRect(x, y, w, h);
      }
    }, true);
    return farFog(new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.55, vertexColors: true, roughness: 0.85, metalness: 0 }), 0.62);
  });
}

const plainFar = () => once('plainFar', () => farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), 0.62));

export interface SkylineOptions {
  seed: number;
  count: number;
  near: number;
  far: number;
  low: number;
  high: number;
  kinds: Facade[];
  /** Part of the circle to fill, in turns (0..1); all of it by default. */
  arc?: [number, number];
  /** Tall brick chimneys: x, z, height. */
  chimneys?: readonly (readonly [number, number, number])[];
}

const TINTS: Record<Facade, number[]> = {
  panel: [0xffffff, 0xf4e6c8, 0xc3d2de, 0xe0d4c8, 0xc9d3c2, 0xe9cdb6],
  brick: [0xffffff, 0xd8c0b0, 0xf0dcc0, 0xb59a8c],
  works: [0xffffff, 0xc8b8a4, 0xa8b4b8, 0xc49a86],
};

/** Ring of real-looking buildings outside the map. One mesh per facade type and side of the map. */
export function skyline(ctx: Ctx, decor: THREE.Group, o: SkylineOptions) {
  const r = new Rng(o.seed);
  const [a0, a1] = o.arc ?? [0, 1];
  const SIDES = 4;
  const walls = new Map<string, Quads>();
  const plain: Quads[] = Array.from({ length: SIDES }, () => new Quads());
  const col = new THREE.Color();
  const dark = new THREE.Color();
  for (let i = 0; i < o.count; i++) {
    const a = (a0 + ((i + 0.5) / o.count) * (a1 - a0)) * Math.PI * 2 + r.range(-0.05, 0.05);
    const d = r.range(o.near, o.far);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const kind = r.pick(o.kinds);
    const side = Math.floor((((a / (Math.PI * 2)) % 1) + 1) * SIDES + 0.5) % SIDES;
    const key = kind + side;
    let q = walls.get(key);
    if (!q) walls.set(key, (q = new Quads()));
    const p = plain[side];
    const onX = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)); // looks at the map along X
    const bays = r.int(5, kind === 'works' ? 12 : 11), deep = r.int(3, 5);
    const floors = Math.max(2, Math.round(r.range(o.low, o.high) / FLOOR / (kind === 'works' ? 2.4 : kind === 'brick' ? 1.7 : 1)));
    col.setHex(r.pick(TINTS[kind])).multiplyScalar(r.range(0.78, 1));
    dark.setHex(0x5a5650).multiplyScalar(r.range(0.7, 1.1));
    // most blocks are several sections of different height, side by side
    const parts = kind === 'panel' && bays > 7 ? r.int(1, 3) : r.chance(0.3) ? 2 : 1;
    let from = -bays / 2;
    for (let s = 0; s < parts; s++) {
      const n = s === parts - 1 ? bays / 2 - from : Math.max(2, Math.round(bays / parts));
      const f = Math.max(2, floors - (s ? r.int(0, Math.ceil(floors * 0.35)) : 0));
      const u0 = from * BAY, u1 = (from + n) * BAY, h = f * FLOOR + 0.4;
      from += n;
      const half = (deep * BAY) / 2, back = r.range(-1, 1) * (s ? 1 : 0);
      const [x0, x1, z0, z1] = onX ? [x - half + back, x + half + back, z + u0, z + u1] : [x + u0, x + u1, z - half + back, z + half + back];
      const T = TILE * BAY, TV = TILE * FLOOR;
      q.box(x0, 0, z0, x1, h, z1, col, T, TV, r.int(0, 7) / 8, false);
      // roof slab with a parapet, lift houses, vents, aerials
      p.box(x0 - 0.25, h - 0.1, z0 - 0.25, x1 + 0.25, h + 0.75, z1 + 0.25, dark, 1, 1);
      if (kind !== 'works') {
        const lx = r.range(x0 + 3, x1 - 3), lz = r.range(z0 + 3, z1 - 3);
        p.box(lx - 1.9, h, lz - 1.6, lx + 1.9, h + 3.4, lz + 1.6, col.clone().multiplyScalar(0.7), 1, 1);
        if (r.chance(0.7)) {
          const ax = lx + r.range(-1, 1), ah = h + r.range(6, 10);
          p.box(ax - 0.08, h, lz - 0.08, ax + 0.08, ah, lz + 0.08, dark, 1, 1);
          for (let e = 0; e < 3; e++) p.box(ax - 0.8 + e * 0.15, ah - 0.4 - e * 0.55, lz - 0.05, ax + 0.8 - e * 0.15, ah - 0.32 - e * 0.55, lz + 0.05, dark, 1, 1);
        }
      } else {
        // saw-tooth of roof lights and a couple of stacks
        for (let e = 0; e < n - 1; e += 2) {
          const c0 = u0 + e * BAY + 1;
          if (onX) p.box(x - half + 1, h, z + c0, x + half - 1, h + 1.7, z + c0 + 2.4, dark, 1, 1);
          else p.box(x + c0, h, z - half + 1, x + c0 + 2.4, h + 1.7, z + half - 1, dark, 1, 1);
        }
        if (r.chance(0.5)) p.box(x - 0.7, h, z - 0.7, x + 0.7, h + r.range(6, 14), z + 0.7, dark, 1, 1);
      }
      // balconies stacked up the side that faces the map
      if (kind === 'panel' && d < (IS_TOUCH ? 150 : 175)) {
        const face = onX ? (x > 0 ? x0 : x1) : z > 0 ? z0 : z1;
        const out = (onX ? x : z) > 0 ? -1 : 1;
        for (let b = 1; b < n; b += 4) {
          const c0 = u0 + b * BAY + 0.35, c1 = c0 + BAY - 0.7;
          for (let j = 1; j < f; j++) {
            if (r.chance(0.08)) continue;
            const y = j * FLOOR - 0.05;
            const tone = r.chance(0.3) ? r.pick([0x7f8f86, 0x9a7a62, 0x6f7f92, 0xb5aa92]) : 0x8f8b83;
            dark.setHex(tone).multiplyScalar(0.85);
            const e0 = Math.min(face, face + out * 1.1), e1 = Math.max(face, face + out * 1.1);
            if (onX) p.box(e0, y, z + c0, e1, y + 1.05, z + c1, dark, 1, 1);
            else p.box(x + c0, y, e0, x + c1, y + 1.05, e1, dark, 1, 1);
          }
        }
        dark.setHex(0x5a5650);
      }
    }
  }
  const add = (g: Quads, m: THREE.Material) => {
    if (!g.idx.length) return;
    const mesh = new THREE.Mesh(g.build(), m);
    mesh.userData.keep = true;
    mesh.name = 'skyline';
    decor.add(mesh);
  };
  for (const [k, g] of walls) add(g, facade(k.replace(/\d$/, '') as Facade));
  for (const g of plain) add(g, plainFar());
  // round brick stacks with painted warning bands
  for (const [x, z, h] of o.chimneys ?? []) {
    const g = new THREE.CylinderGeometry(1.7, 3, h, 14, 8, true).toNonIndexed();
    const pos = g.getAttribute('position');
    const c = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      const v = Math.floor((((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 / h + 0.5) * 8));
      const cc = v === 7 || v === 5 ? [0.62, 0.2, 0.16] : v === 6 ? [0.75, 0.73, 0.7] : [0.42, 0.31, 0.26];
      for (let e = 0; e < 3; e++) c.set(cc, (i + e) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, plainFar());
    m.position.set(x, h / 2, z);
    m.userData.keep = true;
    decor.add(m);
  }
  // bare trees between the wall and the buildings
  farTrees(ctx, r, Math.round(o.count * 1.4), o.near * 0.86, o.near * 1.05, [a0, a1]);
}

// ---------------------------------------------------------------------------
// plants
// ---------------------------------------------------------------------------
/** Cut-out foliage: soft light from all round, no hard back faces. */
export function leafMaterial(map: THREE.Texture, alphaTest = 0.4, far = 1) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  return far < 1 ? farFog(m, far) : m;
}

/** Fine twigs fanning out from the bottom middle, with the last leaves of autumn. */
export function twigTexture(leaves: number, seed: number, tones: string[], bark = '#4b4037') {
  return paint(256, 256, (c) => {
    const r = new Rng(seed);
    c.lineCap = 'round';
    const tips: [number, number][] = [];
    const grow = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len;
      c.strokeStyle = bark;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a + 0.2) * len * 0.5, y + Math.sin(a + 0.2) * len * 0.5, x1, y1);
      c.stroke();
      tips.push([x1, y1]);
      if (!depth) return;
      const n = r.int(2, 4);
      for (let i = 0; i < n; i++) {
        const t = r.range(0.4, 1);
        grow(x + (x1 - x) * t, y + (y1 - y) * t, a + r.range(-0.75, 0.75), len * r.range(0.55, 0.8), Math.max(1.5, w * 0.62), depth - 1);
      }
    };
    for (let i = 0; i < 5; i++) grow(128 + r.range(-6, 6), 254, -Math.PI / 2 + (i - 2) * 0.36 + r.range(-0.1, 0.1), r.range(62, 88), 4.5, 3);
    for (let i = 0; i < leaves; i++) {
      const [x, y] = r.pick(tips);
      c.fillStyle = r.pick(tones);
      c.beginPath();
      c.ellipse(x + r.range(-9, 9), y + r.range(-9, 9), r.range(3, 6), r.range(2, 3.6), r.range(0, 3), 0, 7);
      c.fill();
    }
  });
}

/** `n` upright cards through the same axis. */
export function crossed(n: number, w: number, h: number, y = 0, lean = 0) {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h / 2, lean);
    g.rotateY((i / n) * Math.PI);
    g.translate(0, y, 0);
    parts.push(g);
  }
  const g = mergeGeometries(parts)!;
  skyNormals(g, 0.5);
  return g;
}

/** Light foliage as one soft volume: normals lean outwards and up instead of along each card. */
export function skyNormals(g: THREE.BufferGeometry, up: number) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), 0, p.getZ(i));
    if (v.lengthSq() < 1e-4) v.set(0, 0, 0);
    else v.normalize();
    v.y = up;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
}

const AUTUMN = ['#8a5a2c', '#a8742f', '#6d4a28', '#7c6a34'];

/** Tree: tapering limbs, with the finest branches as cards of twigs or leaves (`leafy` times larger). */
export function treeParts(seed: number, leafy = 1) {
  const rng = new Rng(seed);
  const limbs: THREE.BufferGeometry[] = [], twigs: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const twig = (at: THREE.Vector3, dir: THREE.Vector3, size: number) => {
    const g = new THREE.PlaneGeometry(size, size);
    g.translate(0, size * 0.46, 0);
    g.rotateY(rng.range(0, Math.PI));
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate(at.x, at.y, at.z);
    twigs.push(g);
  };
  const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const g = new THREE.CylinderGeometry(rad * 0.62, rad, len, depth > 2 ? 8 : depth > 1 ? 5 : 4, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate(start.x, start.y, start.z);
    limbs.push(g);
    const end = start.clone().addScaledVector(dir, len);
    if (depth <= 1) {
      twig(start.clone().lerp(end, 0.55), dir, rng.range(1.3, 1.9) * leafy);
      return;
    }
    const kids = rng.int(3, 4);
    for (let i = 0; i < kids; i++) {
      const nd = dir.clone();
      nd.x += rng.range(-0.85, 0.85);
      nd.z += rng.range(-0.85, 0.85);
      nd.y += rng.range(0.1, 0.55);
      nd.normalize();
      branch(start.clone().lerp(end, i === 0 ? 0.97 : rng.range(0.55, 0.92)), nd, len * rng.range(0.55, 0.75), rad * 0.6, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(rng.range(-0.08, 0.08), 1, rng.range(-0.08, 0.08)).normalize(), rng.range(3.2, 4.2), 0.22, 4);
  // root flare
  const root = new THREE.CylinderGeometry(0.2, 0.36, 0.7, 8, 1, true);
  root.translate(0, 0.05, 0);
  limbs.push(root);
  const crown = mergeGeometries(twigs)!;
  skyNormals(crown, 0.8);
  return { limbs: mergeGeometries(limbs)!, crown };
}

export function plantTree(ctx: Ctx, x: number, y: number, z: number, variant: number, scale: number, bark: () => THREE.Material) {
  const { inst } = ctx;
  if (plant(inst, 'autumn', ctx.rng, x, y - 0.1, z, 7.4 * scale, undefined, Math.abs(Math.floor(variant)) % 2)) return;
  if (!inst.has('tree0')) {
    const parts = once('treeParts', () => [0, 1, 2].map((i) => treeParts(100 + i * 17)));
    const leaf = once('twigMat', () => leafMaterial(twigTexture(46, 8, AUTUMN), 0.32));
    const b = bark();
    parts.forEach((p, i) => {
      inst.register('tree' + i, p.limbs.clone(), b, true);
      inst.register('twigs' + i, p.crown.clone(), leaf, false);
    });
  }
  const m = trs(x, y, z, ctx.rng.range(0, 6.28), scale), v = variant % 3;
  inst.add('tree' + v, m);
  inst.add('twigs' + v, m);
}

/** Whole trees painted on crossed cards, for beyond the walls. */
function farTrees(ctx: Ctx, r: Rng, n: number, near: number, far: number, arc: [number, number]) {
  const { inst } = ctx;
  if (treeAssets.get('autumn')) {
    for (let i = 0; i < n; i++) {
      const a = (arc[0] + r.next() * (arc[1] - arc[0])) * Math.PI * 2, d = r.range(near, far);
      plantFar(inst, 'autumn', r, Math.cos(a) * d, 0, Math.sin(a) * d, r.range(7, 12));
    }
    return;
  }
  if (!inst.has('farTree'))
    inst.register('farTree', crossed(2, 9, 11), once('farTreeMat', () => leafMaterial(twigTexture(150, 21, ['#5d4a34', '#6b5530', '#4c4030'], '#3c342d'), 0.25, 0.62)), false);
  for (let i = 0; i < n; i++) {
    const a = (arc[0] + r.next() * (arc[1] - arc[0])) * Math.PI * 2, d = r.range(near, far);
    inst.add('farTree', trs(Math.cos(a) * d, 0, Math.sin(a) * d, r.range(0, 3), r.range(0.7, 1.25)));
  }
}

/** Leafy, half dry shrub. Kept knee to hip high: nobody can hide in it. */
export function bush(ctx: Ctx, x: number, y: number, z: number, scale = 1) {
  if (plant(ctx.inst, 'shrub', ctx.rng, x, y - 0.03, z, scale * ctx.rng.range(0.75, 1.0), new THREE.Color(1, 0.95, 0.85).multiplyScalar(ctx.rng.range(0.8, 1.05)))) return;
  if (!ctx.inst.has('bush'))
    ctx.inst.register('bush', crossed(4, 1.7, 1.0, -0.06, 0.12), once('bushMat', () => leafMaterial(twigTexture(230, 12, ['#5c5b2e', '#6f6a36', '#4a4d28', '#7d6230', '#8a5a2c']), 0.35)), false);
  ctx.inst.add('bush', trs(x, y, z, ctx.rng.range(0, 6.28), scale));
}

function grassTexture() {
  return paint(128, 128, (c) => {
    const r = new Rng(5);
    for (let i = 0; i < 64; i++) {
      const x = 64 + r.range(-50, 50), h = r.range(40, 122), lean = r.range(-26, 26);
      c.fillStyle = r.pick(['#6a6238', '#786c44', '#4f5230', '#85764c', '#5c5032']);
      c.beginPath();
      c.moveTo(x - 2.6, 128);
      c.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h);
      c.quadraticCurveTo(x + lean * 0.3 + 3, 128 - h * 0.55, x + 2.6, 128);
      c.fill();
    }
  });
}

/** Weeds along the foot of walls, bushes in the corners nobody uses, and grass wherever the ground is earth. */
export function undergrowth(ctx: Ctx, info: CityInfo, seed: number, amount = 1, floor = 0) {
  const r = new Rng(seed);
  const { inst } = ctx;
  const world = ctx.wb.col;
  if (!inst.has('weeds')) inst.register('weeds', crossed(2, 0.75, 0.55, -0.02, 0.05), once('weedMat', () => leafMaterial(grassTexture(), 0.35)), false);
  const b = info.bounds;
  const inside = (x: number, z: number) => x > b.minX + 1 && x < b.maxX - 1 && z > b.minZ + 1 && z < b.maxZ - 1;
  const busy = [...info.objectives.dom, ...info.objectives.sites, ...info.objectives.buy, ...info.spawns.blue, ...info.spawns.red, ...info.poi];
  const quiet = (x: number, z: number, d: number) => busy.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > d * d);
  const walls = world.boxes.filter((w) => w.enabled && w.minY < floor + 0.4 && w.minY > floor - 1.2 && w.maxY > floor + 0.7 && w.surface !== 'glass' && !w.tag && Math.max(w.maxX - w.minX, w.maxZ - w.minZ) > 1.6 && inside((w.minX + w.maxX) / 2, (w.minZ + w.maxZ) / 2));
  if (!walls.length) return;
  const want = Math.round((IS_TOUCH ? 170 : 260) * amount);
  let placed = 0, shrubs = 0;
  for (let i = 0; i < want * 6 && placed < want; i++) {
    const w = r.pick(walls);
    const alongX = r.next() * (w.maxX - w.minX + w.maxZ - w.minZ) < w.maxX - w.minX;
    const off = r.range(0.1, 0.3), s = r.chance(0.5) ? 1 : -1;
    const x = alongX ? r.range(w.minX, w.maxX) : s > 0 ? w.maxX + off : w.minX - off;
    const z = alongX ? (s > 0 ? w.maxZ + off : w.minZ - off) : r.range(w.minZ, w.maxZ);
    if (!inside(x, z)) continue;
    const y = world.floorHeight(x, z, 0.06, floor + 0.5);
    if (y < floor - 0.05 || !world.capsuleFree(x, y + 0.02, z, 0.06, 0.6)) continue;
    // open sky above: nothing grows indoors
    if (world.floorHeight(x, z, 0.02, 60) > y + 0.6) continue;
    placed++;
    if (shrubs < 26 * amount && r.chance(0.16) && quiet(x, z, 3.2)) {
      shrubs++;
      bush(ctx, x, y, z, r.range(0.7, 1.05));
      continue;
    }
    const n = r.int(1, 3);
    for (let k = 0; k < n; k++) inst.add('weeds', trs(x + (alongX ? r.range(-0.5, 0.5) : 0), y, z + (alongX ? 0 : r.range(-0.5, 0.5)), r.range(0, 6.28), r.range(0.6, 1.3)));
  }
}

// ---------------------------------------------------------------------------
// winter: pines, snow, rocks, mountains
// ---------------------------------------------------------------------------
/** One fir branch seen from above: side twigs thick with needles, snow lying along each of them. The root is at the left edge. */
function drawFir(c: CanvasRenderingContext2D, r: Rng, W: number, H: number, snow: number) {
  const mid = H / 2;
  c.lineCap = 'round';
  // without snow the needles themselves carry the picture: finer and sunlit
  const bare = snow === 0;
  const tones = bare ? ['#3c5228', '#4c6530', '#33491f', '#5e7838', '#718a44'] : ['#1a2f22', '#243f2a', '#1e372a', '#2e4b2e', '#38562f'];
  const twig = (x0: number, y0: number, x1: number, y1: number, l: number) => {
    const a0 = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
    c.strokeStyle = '#3b2c20';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    const n = Math.max(4, Math.round(len / (bare ? 1.7 : 2.6)));
    for (let k = 0; k <= n; k++) {
      const u = k / n, px = x0 + (x1 - x0) * u, py = y0 + (y1 - y0) * u, q = l * (1 - u * 0.45);
      for (const s of [-1, 1]) {
        const a = a0 + s * r.range(0.6, 1.05);
        c.strokeStyle = r.pick(tones);
        c.lineWidth = bare ? 0.75 : 1.5;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q);
        c.stroke();
      }
    }
    // powder caught in the needles: a broken line of small lumps
    const from = r.range(0, 0.55), to = from + r.range(0.15, 0.6);
    for (let k = 0; k < n * 0.75 * snow; k++) {
      const u = Math.min(1, r.range(from, to)), px = x0 + (x1 - x0) * u, py = y0 + (y1 - y0) * u;
      c.fillStyle = r.pick(['#e6edf5', '#d3deea', '#f5f8fc']);
      c.beginPath();
      c.ellipse(px + r.range(-2, 2), py + r.range(-2, 2), r.range(1.6, 5), r.range(1.2, 2.8), a0, 0, 7);
      c.fill();
    }
  };
  const N = 11;
  for (let i = 0; i < N; i++) {
    const t = i / N, x = 4 + t * (W * 0.84);
    const reach = (mid - 6) * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.68)) ** 0.8;
    for (const s of [-1, 1]) {
      const k = r.range(0.72, 1);
      twig(x, mid, Math.min(W - 6, x + reach * k * 0.85), mid + s * reach * k, 9);
    }
  }
  twig(0, mid, W - 8, mid, 10);
}

function pineGeometry() {
  // branches: a gutter-shaped card (two quads sloping away from the spine), in whorls up the trunk
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const r = new Rng(61);
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const H = 7.4;
  const levels = IS_TOUCH ? 10 : 12;
  for (let l = 0; l < levels; l++) {
    const t = l / (levels - 1);
    const y = 1.55 + t * (H - 2.0);
    const len = 2.25 * (1 - t) ** 0.85 + 0.42;
    const n = l > levels - 3 ? 5 : 8;
    for (let k = 0; k < n; k++) {
      const yaw = ((k + (l % 2) * 0.5) / n) * Math.PI * 2 + r.range(-0.2, 0.2);
      const droop = -0.42 + t * 0.75 + r.range(-0.1, 0.1);
      const L = len * r.range(0.88, 1.12), w = L * 0.36, drop = w * 0.5;
      q.setFromEuler(e.set(0, yaw, droop, 'YXZ'));
      const i = pos.length / 3;
      // spine in, spine out, left in, left out, right in, right out
      for (const [px, py, pz, u, vv] of [[0, 0, 0, 0, 0.5], [L, 0, 0, 1, 0.5], [0, -drop, w, 0, 1], [L * 0.94, -drop, w, 1, 1], [0, -drop, -w, 0, 0], [L * 0.94, -drop, -w, 1, 0]]) {
        v.set(px, py, pz).applyQuaternion(q);
        pos.push(v.x, v.y + y, v.z);
        const out = new THREE.Vector3(Math.cos(yaw), 1.1, -Math.sin(yaw)).normalize();
        nor.push(out.x, out.y, out.z);
        uv.push(u, vv);
      }
      idx.push(i, i + 2, i + 3, i, i + 3, i + 1, i, i + 1, i + 5, i, i + 5, i + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function registerPines(ctx: Ctx, snow = 1) {
  const { inst } = ctx;
  const id = snow ? '' : 'Green';
  if (inst.has('pine' + id)) return;
  const trunk = new THREE.CylinderGeometry(0.05, 0.2, 7.2, 7, 1, true);
  trunk.translate(0, 3.5, 0);
  inst.register('pineTrunk' + id, trunk, once('pineBark', () => new THREE.MeshStandardMaterial({ color: 0x6a5444, roughness: 1, metalness: 0 })), true);
  inst.register('pine' + id, pineGeometry(), once('pineMat' + id, () => leafMaterial(snow ? paint(256, 160, (c) => drawFir(c, new Rng(3), 256, 160, snow)) : paint(768, 480, (c) => (c.scale(3, 3), drawFir(c, new Rng(3), 256, 160, 0))), 0.3)), true);
  // a whole tree on cards for the forest behind the fence
  const card = once('pineFar' + id, () =>
    leafMaterial(
      paint(256, 512, (c) => {
        const r = new Rng(17);
        c.fillStyle = '#3b2c22';
        c.fillRect(124, 60, 8, 452);
        const N = snow ? 24 : 17;
        // a few branches drawn once and stamped: thousands of needles per branch are far too slow to redraw
        const twigs = [0, 1, 2].map(() => {
          const e = document.createElement('canvas');
          e.width = 256;
          e.height = 120;
          drawFir(e.getContext('2d')!, r, 256, 120, snow * 0.6);
          return e;
        });
        for (let l = 0; l <= N; l++) {
          const t = l / N, y = 452 - t * 428, len = 118 * (1 - t) ** 0.9 + 8;
          for (const s of [-1, 1])
            for (let k = 0; k < 3; k++) {
              c.save();
              c.translate(128, y + r.range(-6, 6));
              c.scale(s, 1);
              c.rotate(0.36 - t * 0.3 + r.range(-0.18, 0.18));
              const L = len * r.range(snow ? 0.72 : 0.5, 1.06) * (1 - k * 0.12);
              c.scale(L / 256, Math.max(snow ? 0.16 : 0.1, (L / 256) * (snow ? 0.62 : 0.42)));
              c.translate(0, -60);
              c.drawImage(twigs[(l + k) % twigs.length], 0, 0);
              c.restore();
            }
        }
        if (snow) return;
        // each layer of branches lies in the shade of the one above it
        c.globalCompositeOperation = 'source-atop';
        for (let l = 0; l <= N; l++) {
          const y = 452 - (l / N) * 428, g = c.createLinearGradient(0, y - 12, 0, y + 16);
          g.addColorStop(0, 'rgba(10,18,6,0.62)');
          g.addColorStop(1, 'rgba(150,170,80,0.22)');
          c.fillStyle = g;
          c.fillRect(0, y - 12, 256, 28);
        }
      }),
      0.3,
      0.75,
    ),
  );
  inst.register('pineFar' + id, crossed(2, 4.9, 8.2), card, false);
}

export function pine(ctx: Ctx, x: number, z: number, scale: number, rng: Rng, y = 0, snow = 1) {
  if (snow && plant(ctx.inst, 'firsnow', rng, x, y - 0.05, z, 8 * scale)) return;
  registerPines(ctx, snow);
  const m = trs(x, y, z, rng.range(0, 6.28), scale), id = snow ? '' : 'Green';
  const c = snow ? undefined : new THREE.Color(1.15, 1.12, 0.8).multiplyScalar(rng.range(0.85, 1.25));
  ctx.inst.add('pine' + id, m, c);
  ctx.inst.add('pineTrunk' + id, m);
}

export function farPine(ctx: Ctx, x: number, z: number, scale: number, rng: Rng, y = 0, snow = 1) {
  if (plantFar(ctx.inst, snow ? 'firsnow' : 'fir', rng, x, y, z, 8.2 * scale, new THREE.Color(1, 1, 1).multiplyScalar(rng.range(0.8, 1.1)))) return;
  registerPines(ctx, snow);
  ctx.inst.add('pineFar' + (snow ? '' : 'Green'), trs(x, y, z, rng.range(0, 3), scale));
}

/** Fresh snow: almost white, soft hollows, a fine sparkle. World-scaled UVs. */
export const snowMaterial = () => mat('snow').material as THREE.MeshStandardMaterial;

/**
 * Rounded bank of snow covering a box: `core` is the collider it wraps, the slope runs out past it.
 * Without a core height it is only a drift.
 */
export function snowBank(decor: THREE.Group, x0: number, z0: number, x1: number, z1: number, h: number, spill: number, seed: number, y = 0, material: THREE.Material = snowMaterial()) {
  const n = once('snowNoise', () => noise2(77));
  const X0 = x0 - spill, X1 = x1 + spill, Z0 = z0 - spill, Z1 = z1 + spill;
  const step = IS_TOUCH ? 0.8 : 0.5;
  const nx = Math.max(6, Math.min(48, Math.round((X1 - X0) / step))), nz = Math.max(6, Math.min(48, Math.round((Z1 - Z0) / step)));
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const dx = Math.max(x0 - x, x - x1, 0), dz = Math.max(z0 - z, z - z1, 0);
    const out = Math.hypot(dx, dz) / spill;
    const lump = n(x * 0.9 + seed, z * 0.9) * 0.5 + n(x * 2.3, z * 2.3 + seed) * 0.2;
    const k = 1 - smoothstep(0, 1, out * (1.04 + lump * 0.4));
    p.setY(i, y - 0.03 + k * h * (1.0 + (lump - 0.3) * 0.38));
    uv.setXY(i, x / 4, z / 4);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  m.castShadow = h > 0.5;
  decor.add(m);
  return m;
}

/** Icicles along an eave. */
export function icicles(ctx: Ctx, x0: number, z0: number, x1: number, z1: number, y: number) {
  const { inst, rng } = ctx;
  if (!inst.has('icicle')) {
    const g = new THREE.ConeGeometry(0.035, 0.5, 4, 1, true);
    g.rotateX(Math.PI);
    g.translate(0, -0.25, 0);
    inst.register('icicle', g, once('ice', () => new THREE.MeshStandardMaterial({ color: 0xcfe2f0, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.75 })), false);
  }
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 0.32);
  for (let i = 0; i < n; i++) {
    if (rng.chance(0.35)) continue;
    const t = (i + rng.range(0, 0.8)) / n;
    inst.add('icicle', trs(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0, rng.range(0.35, 1.25)));
  }
}

/** Weathered boulder with snow on every surface that faces up. */
let rockMaterial: THREE.MeshStandardMaterial | null = null;
export function boulder(decor: THREE.Group, x: number, z: number, sx: number, sy: number, sz: number, seed: number) {
  const n = once('rockNoise', () => noise2(5));
  const ico = new THREE.IcosahedronGeometry(1, IS_TOUCH ? 4 : 6);
  ico.deleteAttribute('uv');
  ico.deleteAttribute('normal');
  const g = mergeVertices(ico, 1e-3);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // flat broken faces: quantised ridges on top of a lumpy shape
    const a = n(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3 + seed * 2), b = n(v.x * 4 + seed * 3, v.z * 4 + v.y * 3);
    const st = a * 5, k = 0.78 + ((Math.floor(st) + smoothstep(0.55, 1, st % 1)) / 5) * 0.42 + b * 0.1;
    v.multiplyScalar(k);
    p.setXYZ(i, v.x * sx, Math.max(-0.2, v.y * sy + sy * 0.55), v.z * sz);
  }
  g.computeVertexNormals();
  const nor = g.getAttribute('normal');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const up = smoothstep(0.62, 0.8, nor.getY(i) + (n(p.getX(i) * 3, p.getZ(i) * 3) - 0.5) * 0.35);
    const s = 0.13 + n(p.getX(i) * 2 + 9, p.getY(i) * 5) * 0.17;
    col[i * 3] = s * 1.02 + (0.9 - s) * up;
    col[i * 3 + 1] = s + (0.93 - s) * up;
    col[i * 3 + 2] = s * 0.96 + (0.98 - s) * up;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([(p.getX(i) + p.getZ(i) * 0.8) / 1.6, (p.getY(i) + p.getZ(i) * 0.3) / 1.6], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, rockMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, normalMap: assets.tex('damaged_plaster').normal, normalScale: new THREE.Vector2(1.6, 1.6) }));
  m.position.set(x, 0, z);
  m.castShadow = m.receiveShadow = true;
  decor.add(m);
}

export interface MountainLook {
  /** Height above which snow lies (metres). */
  snow: number;
  /** Trees or scrub on the lower slopes: colour and how high they reach. */
  wood: [number, number, number];
  treeline: number;
  rock: [number, number, number];
  height: number;
  near?: number;
  low?: number;
}
/** A ring of mountains: one height field with ridges, rock on the steep faces and snow or grass on the rest. */
export function mountainRing(decor: THREE.Group, seed: number, look?: MountainLook) {
  const n = noise2(seed);
  const A = (IS_TOUCH ? 128 : 192) * (look ? 1.5 : 1), R = (IS_TOUCH ? 12 : 16) * (look ? 2 : 1);
  const r0 = look?.near ?? 118, r1 = look ? 420 : 300;
  const ridge = (x: number, z: number) => {
    let v = 0, a = 0.55, f = 0.011;
    for (let o = 0; o < 4; o++) {
      v += (1 - Math.abs(n(x * f + 40 + o * 17, z * f + 90) * 2 - 1)) ** 2 * a;
      f *= 2.1;
      a *= 0.48;
    }
    return v;
  };
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= R; j++)
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2, t = j / R, d = r0 + (r1 - r0) * t;
      const ca = Math.cos(a), sa = Math.sin(a), x = ca * d, z = sa * d;
      // sampled on the unit circle so the seam at i = A closes
      const rise = smoothstep(0, 0.75, t);
      const h = look ? rise * ((look.low ?? 14) + ridge(x, z) * look.height) - 6 : rise * (18 + ridge(x, z) * 118) - 4;
      pos.push(x, h, z);
      if (i < A && j < R) {
        const k = j * (A + 1) + i;
        idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nor = g.getAttribute('normal'), p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const snow = smoothstep(0.52, 0.72, nor.getY(i) + (n(x * 0.09, z * 0.09) - 0.5) * 0.28);
    // dark forest on the lower slopes
    const wood = (1 - smoothstep(10, 34, y + n(x * 0.05, z * 0.05) * 14)) * 0.75;
    const rock = 0.2 + n(x * 0.2, z * 0.2) * 0.12;
    const c = [rock * 1.0, rock * 1.02, rock * 1.08].map((v, k) => v + ([0.86, 0.9, 0.96][k] - v) * snow);
    [0.1, 0.15, 0.13].forEach((w, k) => (col[i * 3 + k] = c[k] + (w - c[k]) * wood));
  }
  if (look)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = nor.getY(i), e = n(x * 0.06, z * 0.06), f = n(x * 0.31, z * 0.31);
      const snow = smoothstep(look.snow - 12, look.snow + 12, y + (e - 0.5) * 36) * smoothstep(0.42, 0.66, up + (f - 0.5) * 0.3);
      const wood = (1 - smoothstep(look.treeline - 14, look.treeline + 10, y + (e - 0.5) * 30)) * smoothstep(0.45, 0.62, up + (f - 0.5) * 0.25);
      const k = 0.72 + f * 0.5;
      for (let c = 0; c < 3; c++) {
        const rock = look.rock[c] * k, green = look.wood[c] * (0.7 + f * 0.6);
        const v = rock + (green - rock) * wood;
        col[i * 3 + c] = v + ([0.7, 0.74, 0.8][c] - v) * snow;
      }
    }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (look) {
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) uv.set([(p.getX(i) + p.getY(i) * 0.6) / 46, (p.getZ(i) + p.getY(i) * 0.6) / 46], i * 2);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, once('mountainRock', () => farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, normalMap: assets.tex('rock_face_03').normal, normalScale: new THREE.Vector2(1.5, 1.5) }), 0.42)));
    m.userData.keep = true;
    m.name = 'mountains';
    decor.add(m);
    return;
  }
  const m = new THREE.Mesh(g, once('mountainMat', () => farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), 0.5)));
  m.userData.keep = true;
  m.name = 'mountains';
  decor.add(m);
}
