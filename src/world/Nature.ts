import { simplified } from './Instancer';
import * as THREE from 'three';
import { lie } from './Terrain';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { IS_TOUCH } from '../core/Device';
import { Rng } from '../core/math';
import { assets } from '../assets/AssetManager';
import type { ModelId } from '../assets/manifest';
import type { CityInfo } from './CityMap';
import type { Ctx } from './Structures';
import { trs } from './Instancer';
import { crossed, leafMaterial, once, paint, pine, skyNormals, treeParts, twigTexture } from './Scenery';
import type { Terrain } from './Terrain';
import { plant, wind } from './Trees';

/** Living and loose things of the landscape maps: meadows, trees, palms and boulders. */

/** Let foliage move in the wind: the higher above its foot, the further. `fade` shrinks it away at that distance. */
function sway<T extends THREE.Material>(m: T, amount: number, key: string, fade = 0): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    {
      vec3 o = vec3(instanceMatrix[3]);
      ${fade ? `float far = 1.0 - smoothstep(${(fade * 0.72).toFixed(1)}, ${fade.toFixed(1)}, distance(o, cameraPosition)); transformed *= far;` : ''}
      float g = sin(wind * 1.3 + o.x * 0.21 + o.z * 0.17) * 0.6 + sin(wind * 2.9 + o.x * 0.9 + position.x) * 0.4;
      float k = max(0.0, position.y) * ${amount.toFixed(3)};
      transformed.x += g * k; transformed.z += g * k * 0.6;
    }
    #endif`);
    // both faces of a leaf are lit like the crown they belong to
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  m.customProgramCacheKey = () => 'sway' + key;
  return m;
}
/** Advance the wind (once per frame from the map). */
export const blow = (time: number) => {
  wind.value = time % 4000;
};

function blades(tones: string[], heads: string[], n: number, seed: number) {
  return paint(256, 256, (c) => {
    const r = new Rng(seed);
    for (let i = 0; i < n; i++) {
      const x = 128 + r.range(-116, 116), h = r.range(80, 236) * (1 - Math.abs(x - 128) / 330), lean = r.range(-46, 46), w = r.range(2.2, 4.6);
      const g = c.createLinearGradient(0, 256, 0, 256 - h), t = r.pick(tones);
      g.addColorStop(0, '#5c6a30');
      g.addColorStop(0.35, t);
      g.addColorStop(1, r.pick(tones));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x - w, 256);
      c.quadraticCurveTo(x + lean * 0.25, 256 - h * 0.6, x + lean, 256 - h);
      c.quadraticCurveTo(x + lean * 0.25 + w, 256 - h * 0.55, x + w, 256);
      c.fill();
      if (heads.length && r.chance(0.16)) {
        c.fillStyle = r.pick(heads);
        for (let k = 0; k < 7; k++) {
          c.beginPath();
          c.ellipse(x + lean + r.range(-3, 3), 256 - h + k * 3.4, 2.6, 3.4, 0, 0, 7);
          c.fill();
        }
      }
    }
  });
}

function flowerTexture() {
  return paint(256, 256, (c) => {
    const r = new Rng(77);
    for (let i = 0; i < 26; i++) {
      const x = 128 + r.range(-108, 108), h = r.range(70, 215), lean = r.range(-20, 20);
      c.strokeStyle = '#56702c';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(x, 256);
      c.quadraticCurveTo(x, 256 - h * 0.6, x + lean, 256 - h);
      c.stroke();
      const t = r.pick(['#f6f4ec', '#f2cf3a', '#8a66c8', '#d8402e', '#f6f4ec', '#e8b4d0']), q = r.range(6, 10);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        c.fillStyle = t;
        c.beginPath();
        c.ellipse(x + lean + Math.cos(a) * q * 0.7, 256 - h + Math.sin(a) * q * 0.5, q * 0.52, q * 0.36, a, 0, 7);
        c.fill();
      }
      c.fillStyle = t === '#f2cf3a' ? '#8a5a18' : '#e8b030';
      c.beginPath();
      c.arc(x + lean, 256 - h, q * 0.32, 0, 7);
      c.fill();
    }
  });
}

/** Grass takes the light of the ground it grows on. */
function upright(g: THREE.BufferGeometry) {
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

export interface MeadowOpts {
  /** 0..1: how thick the grass stands at a point. */
  density: (x: number, z: number) => number;
  /** 0..1: how many flowers among it. */
  flowers?: (x: number, z: number) => number;
  count: number;
  tint: THREE.ColorRepresentation;
  dry: THREE.ColorRepresentation;
  height?: number;
  seed?: number;
}
/** Tall grass and flowers, never higher than the knee so nobody can hide in it. */
export function meadow(decor: THREE.Group, info: CityInfo, t: Terrain, blocked: (x: number, z: number) => boolean, o: MeadowOpts) {
  const r = new Rng(o.seed ?? 9), b = info.bounds, CELL = 22, FAR = IS_TOUCH ? 44 : 62;
  const kinds = [
    { m: once('meadowMat', () => sway(leafMaterial(blades(['#7f9440', '#94a552', '#6c8436', '#a9ac5e'], ['#c8b678', '#b59c62'], 150, 3), 0.36), 0.1, 'grass' + FAR, FAR)), g: upright(crossed(3, 1.5, 0.6, -0.05, 0.1)), cells: new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>() },
    { m: once('flowerMat', () => sway(leafMaterial(flowerTexture(), 0.4), 0.1, 'grass' + FAR, FAR)), g: upright(crossed(2, 0.95, 0.62, -0.05, 0.05)), cells: new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>() },
  ];
  const green = new THREE.Color(o.tint), dry = new THREE.Color(o.dry), white = new THREE.Color(1, 1, 1);
  const want = Math.round(o.count * (IS_TOUCH ? 0.6 : 1));
  for (let i = 0, put = 0; i < want * 4 && put < want; i++) {
    const x = r.range(b.minX - 4, b.maxX + 4), z = r.range(b.minZ - 4, b.maxZ + 4), d = o.density(x, z);
    if (r.next() > d || blocked(x, z)) continue;
    put++;
    const k = r.next() < (o.flowers?.(x, z) ?? 0) ? 1 : 0, s = r.range(0.7, 1.2) * (0.6 + d * 0.4) * (o.height ?? 1);
    const m = trs(x, t.h(x, z), z, r.range(0, 6.28), s);
    const c = k ? white : green.clone().lerp(dry, r.next() ** 2).multiplyScalar(r.range(0.8, 1.12));
    const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
    const cell = kinds[k].cells.get(key);
    if (cell) cell.push({ m, c });
    else kinds[k].cells.set(key, [{ m, c }]);
  }
  info.foliage ??= [];
  for (const k of kinds)
    for (const list of k.cells.values()) {
      const im = new THREE.InstancedMesh(k.g, k.m, list.length);
      list.forEach((e, i) => {
        im.setMatrixAt(i, e.m);
        im.setColorAt(i, e.c);
      });
      im.computeBoundingSphere();
      im.receiveShadow = true;
      im.userData.keep = true;
      im.name = 'meadow';
      decor.add(im);
      info.foliage.push({ mesh: im, far: FAR });
    }
}

/** Solid boxes along a stem, which may lean. */
function stems(ctx: Ctx, got: NonNullable<ReturnType<typeof plant>>, x: number, y: number, z: number) {
  const p = new THREE.Vector3();
  got.kind.stem.forEach(([sx, sz, r], i) => {
    p.set(sx, 0, sz).applyMatrix4(got.m);
    const q = Math.max(0.1, r * got.scale * 0.85);
    ctx.wb.collider(p.x - q, y + (i ? 1.35 * got.scale : -0.4), p.z - q, p.x + q, y + (i ? 2.9 : 1.35) * got.scale, p.z + q, 'wood');
  });
  void x, z;
}

/** Broad-leaved tree in full leaf. */
export function leafTree(ctx: Ctx, x: number, y: number, z: number, scale: number, solid = true, fruit = false) {
  const { inst, rng } = ctx;
  const got = plant(inst, 'leaf', rng, x, y - 0.12, z, 7.6 * scale, new THREE.Color().setHSL(0.16 + rng.range(-0.05, 0.04), 0.3, rng.range(0.84, 1)));
  if (got) {
    if (solid) stems(ctx, got, x, y, z);
    if (!fruit) return;
    // apples hang where the leaves are
    if (!inst.has('fruit')) inst.register('fruit', new THREE.IcosahedronGeometry(0.055, 1), once('fruitMat', () => new THREE.MeshStandardMaterial({ color: 0xc8341e, roughness: 0.45 })), false);
    for (let i = 0; i < 24; i++) {
      const p = rng.pick(got.kind.spots).clone().applyMatrix4(got.m);
      inst.add('fruit', trs(p.x + rng.range(-0.12, 0.12), p.y + rng.range(-0.15, 0.05), p.z + rng.range(-0.12, 0.12)));
    }
    return;
  }
  if (!inst.has('leafTree0')) {
    const bark = once('leafBark', () => {
      const w = assets.tex('old_wood_floor');
      return new THREE.MeshStandardMaterial({ color: 0xb0a090, map: w.map, normalMap: w.normal, roughness: 0.95, metalness: 0 });
    });
    const leaves = once('leafMat', () => sway(leafMaterial(twigTexture(620, 14, ['#5d7a2e', '#6f8c38', '#4c6826', '#86a046', '#3f5a22'], '#4b4037'), 0.34), 0.006, 'tree'));
    for (const i of [0, 1, 2]) {
      const p = treeParts(140 + i * 23, 1.55);
      inst.register('leafTree' + i, p.limbs, bark, true);
      inst.register('leaves' + i, p.crown, leaves, true);
    }
  }
  const v = ctx.rng.int(0, 2), m = trs(x, y, z, ctx.rng.range(0, 6.28), scale);
  inst.add('leafTree' + v, m);
  inst.add('leaves' + v, m, new THREE.Color().setHSL(0.22 + ctx.rng.range(-0.03, 0.05), 0.25, ctx.rng.range(0.68, 0.9)));
  if (solid) ctx.wb.collider(x - 0.2 * scale, y - 0.3, z - 0.2 * scale, x + 0.2 * scale, y + 3 * scale, z + 0.2 * scale, 'wood');
  if (fruit) {
    if (!inst.has('fruit')) inst.register('fruit', new THREE.IcosahedronGeometry(0.055, 1), once('fruitMat', () => new THREE.MeshStandardMaterial({ color: 0xff8a1e, roughness: 0.55 })), false);
    for (let i = 0; i < 22; i++) {
      const a = ctx.rng.range(0, 6.28), d = ctx.rng.range(0.8, 2.3) * scale;
      inst.add('fruit', trs(x + Math.cos(a) * d, y + ctx.rng.range(3.4, 6) * scale, z + Math.sin(a) * d));
    }
  }
}

/** Spruce without snow. */
export function spruce(ctx: Ctx, t: Terrain, x: number, z: number, scale: number, rng: Rng, solid = true) {
  const y = t.h(x, z) - 0.15;
  const got = plant(ctx.inst, 'fir', rng, x, y, z, 8.4 * scale, new THREE.Color(1.12, 1.05, 0.8).multiplyScalar(rng.range(0.85, 1.15)));
  if (got) {
    if (solid) stems(ctx, got, x, y, z);
    return;
  }
  pine(ctx, x, z, scale, rng, y, 0);
  if (solid) ctx.wb.collider(x - 0.2 * scale, y, z - 0.2 * scale, x + 0.2 * scale, y + 3 * scale, z + 0.2 * scale, 'wood');
}

function frondTexture() {
  return paint(512, 128, (c) => {
    const r = new Rng(4);
    c.strokeStyle = '#8f8a4a';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, 64);
    c.lineTo(500, 64);
    c.stroke();
    for (let i = 0; i < 92; i++) {
      const x = 26 + i * 5.1, l = 62 * Math.sin(Math.PI * Math.min(1, 0.16 + (i / 92) * 0.8)) ** 0.7;
      for (const s of [-1, 1]) {
        c.strokeStyle = r.pick(['#8a9458', '#9aa062', '#77844a', '#a8a86a']);
        c.lineWidth = r.range(2.4, 3.8);
        c.beginPath();
        c.moveTo(x, 64);
        c.quadraticCurveTo(x + 14, 64 + s * l * 0.5, x + 26 + r.range(-3, 3), 64 + s * l * r.range(0.86, 1));
        c.stroke();
      }
    }
  });
}

/** Date palm: ringed trunk, arching fronds, dead ones hanging below and clusters of dates. */
export function palm(ctx: Ctx, x: number, y: number, z: number, h: number, solid = true) {
  const { inst, rng } = ctx;
  if (!inst.has('palmTrunk')) {
    const seg: THREE.BufferGeometry[] = [], N = 22;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, r0 = 0.2 - t0 * 0.05 + (i === 0 ? 0.08 : 0), g = new THREE.CylinderGeometry(r0 * 1.12, r0 * 0.9, 1 / N + 0.004, 9, 1, true);
      g.translate(Math.sin(t0 * 1.5) * 0.05, t0 + 0.5 / N, 0);
      seg.push(g);
    }
    const wood = assets.tex('old_wood_floor');
    inst.register('palmTrunk', mergeGeometries(seg)!, once('palmBark', () => new THREE.MeshStandardMaterial({ color: 0xe8c8a4, map: wood.map, normalMap: wood.normal, roughness: 1, metalness: 0 })), true);
    const crown = (n: number, up: [number, number], droop: number, len: number, seed: number) => {
      const r = new Rng(seed), pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], S = 6;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 * 2.618 + r.range(-0.2, 0.2), e = r.range(...up), L = len * r.range(0.85, 1.1);
        const ca = Math.cos(a), sa = Math.sin(a);
        let px = 0, py = 0, th = e;
        for (let s = 0; s <= S; s++) {
          const w = 0.42 * L * 0.42 * (s === S ? 0.3 : 1), fold = 0.35;
          const i = pos.length / 3;
          for (const q of [-1, 0, 1]) {
            pos.push(px * ca - q * w * sa, py - Math.abs(q) * w * fold, px * sa + q * w * ca);
            nor.push(ca * 0.35, 0.94, sa * 0.35);
            uv.push(s / S, 0.5 + q * 0.5);
          }
          if (s < S) idx.push(i, i + 1, i + 3, i + 1, i + 4, i + 3, i + 1, i + 2, i + 4, i + 2, i + 5, i + 4);
          px += Math.cos(th) * (L / S);
          py += Math.sin(th) * (L / S);
          th -= droop / S;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    };
    const leaf = once('palmMat', () => sway(leafMaterial(frondTexture(), 0.35), 0.03, 'palm'));
    inst.register('palmCrown', crown(26, [-0.1, 1.25], 1.7, 3.3, 5), leaf, true);
    inst.register('palmDead', crown(9, [-1.1, -0.7], 0.6, 2.3, 8), leaf, false);
    const d: THREE.BufferGeometry[] = [], r = new Rng(2);
    for (let i = 0; i < 90; i++) {
      const c = i % 4, g = new THREE.IcosahedronGeometry(0.035, 0);
      g.translate(Math.cos(c * 1.6) * 0.34 + r.range(-0.12, 0.12), -0.45 + r.range(-0.35, 0.2), Math.sin(c * 1.6) * 0.34 + r.range(-0.12, 0.12));
      d.push(g);
    }
    inst.register('dates', mergeGeometries(d)!, once('dateMat', () => new THREE.MeshStandardMaterial({ color: 0x9a4a18, roughness: 0.6 })), false);
  }
  const rot = rng.range(0, 6.28), top = trs(x + Math.sin(1.5) * 0.05 * Math.cos(rot), y + h - 0.1, z - Math.sin(1.5) * 0.05 * Math.sin(rot), rot, rng.range(0.9, 1.12) * Math.min(1, 0.32 + h * 0.13));
  inst.add('palmTrunk', new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(1, h, 1)));
  inst.add('palmCrown', top, new THREE.Color().setScalar(rng.range(0.8, 1.05)));
  inst.add('palmDead', top, new THREE.Color(0.95, 0.72, 0.42));
  inst.add('dates', top);
  if (solid) ctx.wb.collider(x - 0.2, y - 0.3, z - 0.2, x + 0.2, y + h, z + 0.2, 'wood');
}

const ROCK: Record<string, { half: [number, number]; top: number; k: number }> = {
  namaqualand_boulder_02: { half: [1.26, 0.61], top: 0.82, k: 1.6 },
  namaqualand_boulder_05: { half: [0.68, 0.37], top: 0.53, k: 2.6 },
};
/** Scanned rock sunk a little into the ground; about `size` metres long. */
export function rock(ctx: Ctx, t: Terrain | null, id: ModelId, x: number, z: number, size: number, rot: number, solid = true, y?: number) {
  const m = assets.models.get(id);
  if (!m) return;
  const R = ROCK[id], s = size / (2 * Math.max(...R.half)), h = R.top * s, g = y ?? (t ? t.h(x, z) : 0);
  // small stones do not need the scan's full detail
  const small = size < 1.7, name = small ? id + ':small' : id;
  if (small && !ctx.inst.hasModel(name)) {
    const low = m.clone(true);
    low.traverse((o) => {
      const e = o as THREE.Mesh;
      if (e.isMesh) e.geometry = simplified(e.geometry, 700, 0.02) ?? e.geometry;
    });
    ctx.inst.registerModel(name, low);
  } else ctx.inst.registerModel(name, m);
  // boulders lie with the slope and are sunk until the downhill side touches too
  const on = t && y === undefined ? lie(t, x, z, R.half[0] * s * 0.8, R.half[1] * s * 0.8, rot, 0.6) : null;
  const foot = on ? Math.min(g, on.y) - Math.min(on.gap, h * 0.45) - h * 0.06 : g;
  ctx.inst.addModel(name, on ? new THREE.Matrix4().compose(new THREE.Vector3(x, foot - h * 0.16, z), on.q, new THREE.Vector3(s, s, s)) : trs(x, g - h * 0.16, z, rot, s));
  if (!solid) return;
  // three boxes, each a step in, follow the rounded shape
  const c = Math.abs(Math.cos(rot)), q = Math.abs(Math.sin(rot)), hx = (R.half[0] * c + R.half[1] * q) * s, hz = (R.half[0] * q + R.half[1] * c) * s;
  for (const [k, top] of [[0.82, 0.42], [0.66, 0.62], [0.42, 0.78]] as const) ctx.wb.collider(x - hx * k, g - 0.6, z - hz * k, x + hx * k, foot + h * top, z + hz * k, 'concrete');
}

/** Ferns, small plants: a model set straight on the ground, not solid. */
export function sprig(ctx: Ctx, t: Terrain, id: ModelId, x: number, z: number, s: number, rot: number) {
  const m = assets.models.get(id);
  if (!m) return;
  ctx.inst.registerModel(id, m, false);
  ctx.inst.addModel(id, trs(x, t.h(x, z), z, rot, s));
}

/** Dry tufts of the desert. */
export function scrub(ctx: Ctx, x: number, y: number, z: number, s: number) {
  if (!ctx.inst.has('scrub')) {
    const g = crossed(3, 0.8, 0.55, -0.04, 0.1);
    skyNormals(g, 0.9);
    ctx.inst.register('scrub', g, once('scrubMat', () => sway(leafMaterial(blades(['#b39a5a', '#a08a4e', '#c4ad6e', '#8d7d46'], [], 60, 8), 0.34), 0.05, 'scrub')), false);
  }
  ctx.inst.add('scrub', trs(x, y, z, ctx.rng.range(0, 6.28), s));
}
