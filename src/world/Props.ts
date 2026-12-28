import { plantTree } from './Scenery';
import { lie } from './Terrain';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/AssetManager';
import type { ModelId } from '../assets/manifest';
import type { Ctx } from './Structures';
import { trs } from './Instancer';
import { mat } from './Materials';
import { Rng } from '../core/math';
import type { Surface } from '../core/types';

/** Model footprints (half extents x, z, and height) for collision. */
const MODEL_COLLIDERS: Partial<Record<ModelId, [number, number, number, Surface]>> = {
  concrete_road_barrier: [0.78, 0.3, 0.82, 'concrete'],
  wooden_crate_01: [0.0, 0.0, 0.0, 'wood'],
  old_military_crate: [0, 0, 0, 'wood'],
  utility_box_01: [0, 0, 0, 'metal'],
  covered_car: [0, 0, 0, 'metal'],
};

const modelBounds = new Map<string, THREE.Box3>();
function bounds(id: ModelId) {
  let b = modelBounds.get(id);
  if (!b) {
    const m = assets.models.get(id);
    b = new THREE.Box3();
    if (m) {
      m.updateMatrixWorld(true);
      b.setFromObject(m);
    }
    modelBounds.set(id, b);
  }
  return b;
}

/** Place an instanced GLTF prop with optional scale and auto collider (axis aligned to 90° steps). */
export function prop(ctx: Ctx, id: ModelId, x: number, y: number, z: number, rotY = 0, scale = 1, collide = true) {
  const model = assets.models.get(id);
  if (!model) return;
  ctx.inst.registerModel(id, model);
  const b = bounds(id);
  // on open ground it lies with the slope
  const T = ctx.wb.col.terrain, e = T && Math.abs(T.h(x, z) - y) < 0.2 ? lie(T, x, z, Math.max(0.05, ((b.max.x - b.min.x) / 2) * scale), Math.max(0.05, ((b.max.z - b.min.z) / 2) * scale), rotY) : null;
  ctx.inst.addModel(id, e ? new THREE.Matrix4().compose(new THREE.Vector3(x, e.y + y - T!.h(x, z) - Math.min(0.15, e.gap), z), e.q, new THREE.Vector3(scale, scale, scale)) : trs(x, y, z, rotY, scale));
  if (!collide) return;
  const preset = MODEL_COLLIDERS[id];
  const surf: Surface = preset?.[3] ?? 'metal';
  let hx = ((b.max.x - b.min.x) / 2) * scale, hz = ((b.max.z - b.min.z) / 2) * scale;
  const h = (b.max.y - Math.min(0, b.min.y)) * scale;
  const cx = ((b.max.x + b.min.x) / 2) * scale, cz = ((b.max.z + b.min.z) / 2) * scale;
  const s = Math.abs(Math.sin(rotY));
  if (s > 0.7) [hx, hz] = [hz, hx];
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  const wx = x + cx * c + cz * sn, wz = z - cx * sn + cz * c;
  if (h < 0.15) return;
  ctx.wb.collider(wx - hx, y, wz - hz, wx + hx, y + h, wz + hz, surf);
}

export function modelSize(id: ModelId) {
  return bounds(id).getSize(new THREE.Vector3());
}

/** Bare tree with twigs (see Scenery); solid trunk. */
export function tree(ctx: Ctx, x: number, z: number, variant: number, scale = 1, y = 0) {
  plantTree(ctx, x, y, z, variant, scale, () => {
    const wood = assets.tex('old_wood_floor');
    return new THREE.MeshStandardMaterial({ color: 0x4a3f36, map: wood.map, normalMap: wood.normal, roughness: 0.95, metalness: 0 });
  });
  ctx.wb.collider(x - 0.2 * scale, y, z - 0.2 * scale, x + 0.2 * scale, y + 3 * scale, z + 0.2 * scale, 'wood');
}

// ---------------------------------------------------------------------------
// Procedural props built into merged static geometry
// ---------------------------------------------------------------------------

/** Shipping container. alongX: long axis on X. */
export function container(ctx: Ctx, x: number, y: number, z: number, alongX: boolean, colorMat = 'corrugatedRed', doorsOpen = false) {
  const L = 6.06, W = 2.44, H = 2.59;
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  const { wb } = ctx;
  if (doorsOpen) {
    // hollow container: 3 walls + roof + floor
    const t = 0.06;
    if (alongX) {
      wb.solid(colorMat, x - hx, y, z - hz, x + hx, y + H, z - hz + t);
      wb.solid(colorMat, x - hx, y, z + hz - t, x + hx, y + H, z + hz);
      wb.solid(colorMat, x - hx, y, z - hz, x - hx + t, y + H, z + hz);
    } else {
      wb.solid(colorMat, x - hx, y, z - hz, x - hx + t, y + H, z + hz);
      wb.solid(colorMat, x + hx - t, y, z - hz, x + hx, y + H, z + hz);
      wb.solid(colorMat, x - hx, y, z - hz, x + hx, y + H, z - hz + t);
    }
    wb.solid(colorMat, x - hx, y + H - t, z - hz, x + hx, y + H, z + hz);
    wb.solid('wood', x - hx, y, z - hz, x + hx, y + 0.12, z + hz);
  } else {
    wb.solid(colorMat, x - hx, y, z - hz, x + hx, y + H, z + hz);
  }
  // corner posts & rails
  for (const [px, pz] of [[x - hx, z - hz], [x + hx, z - hz], [x - hx, z + hz], [x + hx, z + hz]]) {
    wb.visual('darkMetal', px - 0.08, y, pz - 0.08, px + 0.08, y + H + 0.02, pz + 0.08, false);
  }
  wb.visual('darkMetal', x - hx - 0.06, y + H - 0.1, z - hz - 0.06, x + hx + 0.06, y + H + 0.02, z + hz + 0.06, false);
  wb.visual('darkMetal', x - hx - 0.06, y, z - hz - 0.06, x + hx + 0.06, y + 0.12, z + hz + 0.06, false);
}

/** Large metal waste container. */
export function dumpster(ctx: Ctx, x: number, z: number, rotY: number) {
  const alongX = Math.abs(Math.cos(rotY)) > 0.7;
  const L = 1.9, W = 1.1, H = 1.25;
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  ctx.wb.solid('rust', x - hx, 0.15, z - hz, x + hx, H, z + hz, 'metal');
  ctx.wb.visual('darkMetal', x - hx + 0.1, 0, z - hz + 0.1, x + hx - 0.1, 0.15, z + hz - 0.1);
  // lid (tilted open on some)
  if (ctx.rng.chance(0.5)) ctx.wb.visual('darkMetal', x - hx - 0.03, H, z - hz - 0.03, x + hx + 0.03, H + 0.05, z + hz + 0.03);
  else {
    const g = new THREE.BoxGeometry(alongX ? L : 0.05, alongX ? 0.05 : 1, alongX ? 0.05 : W);
    const geo = new THREE.BoxGeometry(alongX ? L : 1.0, 0.05, alongX ? 1.0 : W);
    g.dispose();
    const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1), alongX ? 1.2 : -1.2);
    m.setPosition(x + (alongX ? 0 : -hx - 0.2), H + 0.45, z + (alongX ? -hz - 0.2 : 0));
    ctx.wb.mb.addTransformed('darkMetal', geo, m);
  }
}

/** Kiosk / small booth. */
export function kiosk(ctx: Ctx, x: number, z: number, w = 3, d = 2.2) {
  const { wb } = ctx;
  const H = 2.6;
  wb.solid('paintedMetal', x - w / 2, 0, z - d / 2, x + w / 2, 0.9, z + d / 2, 'metal');
  wb.solid('paintedMetal', x - w / 2, 0.9, z - d / 2, x + w / 2, H, z - d / 2 + 0.08, 'metal');
  wb.solid('paintedMetal', x - w / 2, 0.9, z - d / 2, x - w / 2 + 0.08, H, z + d / 2, 'metal');
  wb.solid('paintedMetal', x + w / 2 - 0.08, 0.9, z - d / 2, x + w / 2, H, z + d / 2, 'metal');
  wb.visual('rail', x - w / 2, 0.9, z + d / 2 - 0.06, x - w / 2 + 0.06, H, z + d / 2, false);
  wb.visual('rail', x + w / 2 - 0.06, 0.9, z + d / 2 - 0.06, x + w / 2, H, z + d / 2, false);
  wb.solid('paintedMetal', x - w / 2 - 0.2, H, z - d / 2 - 0.2, x + w / 2 + 0.2, H + 0.15, z + d / 2 + 0.3, 'metal');
}

/** Utility pole with cross arm. Returns top attach point. */
export function pole(ctx: Ctx, x: number, z: number, h = 8) {
  ctx.wb.solid('concreteDark', x - 0.13, 0, z - 0.13, x + 0.13, h, z + 0.13);
  ctx.wb.visual('darkMetal', x - 0.9, h - 0.6, z - 0.06, x + 0.9, h - 0.48, z + 0.06, false);
  return new THREE.Vector3(x, h - 0.5, z);
}

/** Sagging cable between two points (thin line mesh). */
export function cable(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, sag = 0.8) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 24, 0.012, 4, false);
  const m = new THREE.Mesh(geo, mat('rubber').material);
  m.castShadow = false;
  parent.add(m);
}

/** Chain-link / panel fence segment with posts. */
export function fence(ctx: Ctx, x0: number, z0: number, x1: number, z1: number, h = 2.2, solidPanels = false) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 2.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
    ctx.wb.visual('rail', px - 0.04, 0, pz - 0.04, px + 0.04, h, pz + 0.04, true);
  }
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
  if (solidPanels) {
    ctx.wb.solid('corrugated', ax - 0.02, 0, az - 0.02, bx + 0.02, h, bz + 0.02, 'metal');
  } else {
    ctx.wb.visual('rail', ax - 0.02, h - 0.04, az - 0.02, bx + 0.02, h, bz + 0.02, false);
    // mesh panel (semi-transparent grate)
    const len2 = Math.max(bx - ax, bz - az);
    const geo = new THREE.PlaneGeometry(len2, h - 0.1);
    const along = bx - ax > bz - az;
    const m = new THREE.Mesh(geo, chainMaterial());
    m.position.set((ax + bx) / 2, h / 2, (az + bz) / 2);
    if (!along) m.rotation.y = Math.PI / 2;
    (m.material as THREE.MeshStandardMaterial).map!.repeat.set(1, 1);
    ctx.brk.group.add(m);
    ctx.wb.collider(ax - 0.03, 0, az - 0.03, bx + 0.03, h, bz + 0.03, 'metal').penetrable = true;
  }
}

let chainMat: THREE.MeshStandardMaterial | null = null;
function chainMaterial() {
  if (chainMat) return chainMat;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(150,150,150,1)';
  g.lineWidth = 2;
  for (let i = -64; i < 128; i += 12) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 64, 64);
    g.stroke();
    g.beginPath();
    g.moveTo(i + 64, 0);
    g.lineTo(i, 64);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 4);
  t.colorSpace = THREE.SRGBColorSpace;
  chainMat = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, metalness: 0.8, roughness: 0.5 });
  return chainMat;
}

/** Scattered rubble chunks (instanced) around a point. */
export function rubble(ctx: Ctx, x: number, z: number, radius: number, count: number, y = 0) {
  if (!ctx.inst.has('rubble')) {
    const g = new THREE.DodecahedronGeometry(0.18, 0);
    const pos = g.getAttribute('position');
    const r = new Rng(9);
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * r.range(0.7, 1.3), pos.getY(i) * r.range(0.5, 1), pos.getZ(i) * r.range(0.7, 1.3));
    g.computeVertexNormals();
    ctx.inst.register('rubble', g, mat('concrete').material, true);
    const b = new THREE.BoxGeometry(0.22, 0.07, 0.11);
    ctx.inst.register('brickChunk', b, mat('brick').material, true);
  }
  for (let i = 0; i < count; i++) {
    const a = ctx.rng.range(0, Math.PI * 2), d = Math.sqrt(ctx.rng.next()) * radius;
    const s = ctx.rng.range(0.4, 1.8);
    const m = trs(x + Math.cos(a) * d, y + 0.03 * s, z + Math.sin(a) * d, ctx.rng.range(0, 6.3), s, ctx.rng.range(-0.4, 0.4), ctx.rng.range(-0.4, 0.4));
    ctx.inst.add(ctx.rng.chance(0.35) ? 'brickChunk' : 'rubble', m, new THREE.Color().setScalar(ctx.rng.range(0.6, 1)));
  }
}

/** Playground climbing frame + swing. */
export function playground(ctx: Ctx, x: number, z: number) {
  const { wb } = ctx;
  const r = 0.05;
  // swing A-frames
  for (const dx of [-1.6, 1.6]) {
    wb.visual('paintedMetal', x + dx - r, 0, z - 0.8, x + dx + r, 2.5, z - 0.7, false);
    wb.visual('paintedMetal', x + dx - r, 0, z + 0.7, x + dx + r, 2.5, z + 0.8, false);
    wb.visual('paintedMetal', x + dx - r, 2.44, z - 0.8, x + dx + r, 2.56, z + 0.8, false);
    wb.visual('paintedMetal', x + dx - r * 0.7, 1.1, z - 0.8, x + dx + r * 0.7, 1.17, z + 0.8, false);
  }
  wb.visual('paintedMetal', x - 1.65, 2.45, z - 0.06, x + 1.65, 2.55, z + 0.06, false);
  wb.visual('rail', x - 0.5, 0.95, z - 0.01, x - 0.48, 2.45, z + 0.01, false);
  wb.visual('rail', x + 0.48, 0.95, z - 0.01, x + 0.5, 2.45, z + 0.01, false);
  wb.visual('wood', x - 0.55, 0.9, z - 0.2, x + 0.55, 0.95, z + 0.2);
  wb.collider(x - 1.7, 0, z - 0.85, x - 1.5, 2.5, z + 0.85, 'metal').penetrable = true;
  wb.collider(x + 1.5, 0, z - 0.85, x + 1.7, 2.5, z + 0.85, 'metal').penetrable = true;
  // dome climber
  const cx = x + 5, cz = z;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    const geo = new THREE.TorusGeometry(1.4, 0.035, 6, 20, Math.PI);
    const m = new THREE.Matrix4().makeRotationY(a);
    m.setPosition(cx, 0, cz);
    wb.mb.addTransformed('paintedMetal', geo, m);
  }
  wb.collider(cx - 1.2, 0, cz - 1.2, cx + 1.2, 1.4, cz + 1.2, 'metal').penetrable = true;
  // sandbox
  wb.solid('wood', x - 2, 0, z + 3, x + 2, 0.3, z + 3.15);
  wb.solid('wood', x - 2, 0, z + 6.85, x + 2, 0.3, z + 7);
  wb.solid('wood', x - 2, 0, z + 3, x - 1.85, 0.3, z + 7);
  wb.solid('wood', x + 1.85, 0, z + 3, x + 2, 0.3, z + 7);
}

/** Bench. */
export function bench(ctx: Ctx, x: number, z: number, alongX: boolean) {
  const { wb } = ctx;
  const hx = alongX ? 0.9 : 0.25, hz = alongX ? 0.25 : 0.9;
  wb.solid('wood', x - hx, 0.42, z - hz, x + hx, 0.48, z + hz);
  if (alongX) wb.visual('wood', x - hx, 0.5, z + hz - 0.05, x + hx, 0.9, z + hz);
  else wb.visual('wood', x + hx - 0.05, 0.5, z - hz, x + hx, 0.9, z + hz);
  wb.visual('darkMetal', x - hx + 0.1, 0, z - hz + 0.05, x - hx + 0.16, 0.42, z + hz - 0.05);
  wb.visual('darkMetal', x + hx - 0.16, 0, z - hz + 0.05, x + hx - 0.1, 0.42, z + hz - 0.05);
}

/** One filled sack lying flat: a soft cushion, fuller in the middle, with a pressed seam and drawn-out corners. */
function sandbagGeometry() {
  const nx = 9, nz = 6, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        // points gather towards the seam, where the shape turns
        const u = Math.sin(((i / nx) * 2 - 1) * 1.45) / Math.sin(1.45), v = Math.sin(((j / nz) * 2 - 1) * 1.4) / Math.sin(1.4);
        const corner = Math.pow(Math.abs(u * v), 3), fill = Math.pow(1 - Math.pow(Math.abs(u), 5), 0.55) * Math.pow(1 - Math.pow(Math.abs(v), 3.4), 0.55);
        const lump = 1 + 0.07 * Math.sin(u * 5.1 + v * 2.3 + side) + 0.05 * Math.sin(v * 6.2 - u * 2.2);
        pos.push(u * (0.29 + corner * 0.012 - v * v * 0.012), side * (side > 0 ? 0.095 : 0.085) * fill * lump, v * (0.172 + corner * 0.014 - (1 - u * u) * 0.006));
        uv.push(u * 2.4, v * 1.45);
      }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        if (side > 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
let burlap: THREE.CanvasTexture | null = null;
/** Coarse sackcloth: threads over and under, uneven, with dust in it. */
function burlapTexture() {
  if (burlap) return burlap;
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, d = g.createImageData(S, S), r = new Rng(41), N = 32, warp = Array.from({ length: N * 2 }, () => r.range(0.8, 1.1));
  const blot = Array.from({ length: 14 }, () => [r.range(0, S), r.range(0, S), r.range(40, 90), r.range(-0.07, 0.05)]);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const fx = (x / S) * N, fy = (y / S) * N, i = Math.floor(fx), j = Math.floor(fy), over = (i + j) % 2 === 0;
      const a = Math.sin((fx - i) * Math.PI), b = Math.sin((fy - j) * Math.PI);
      let k = (over ? a * (0.55 + 0.45 * b) * warp[i] : b * (0.55 + 0.45 * a) * warp[N + j]) * 0.5 + 0.48;
      for (const [bx, by, br, bk] of blot) {
        const dx = Math.min(Math.abs(x - bx), S - Math.abs(x - bx)), dy = Math.min(Math.abs(y - by), S - Math.abs(y - by));
        k += bk * Math.max(0, 1 - Math.hypot(dx, dy) / br);
      }
      k *= r.range(0.93, 1.05);
      const o = (y * S + x) * 4;
      d.data[o] = 214 * k;
      d.data[o + 1] = 196 * k;
      d.data[o + 2] = 160 * k;
      d.data[o + 3] = 255;
    }
  g.putImageData(d, 0, 0);
  burlap = new THREE.CanvasTexture(c);
  burlap.wrapS = burlap.wrapT = THREE.RepeatWrapping;
  burlap.colorSpace = THREE.SRGBColorSpace;
  burlap.anisotropy = 4;
  return burlap;
}

/** Wall of sandbags laid like bricks; on a slope every course follows the ground. */
export function sandbags(ctx: Ctx, x: number, z: number, length: number, alongX: boolean, rows = 3, y = 0) {
  if (!ctx.inst.has('sandbag')) {
    const tex = burlapTexture();
    ctx.inst.register('sandbag', sandbagGeometry(), new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 1, metalness: 0, map: tex, bumpMap: tex, bumpScale: 1.2 }), true);
  }
  const T = ctx.wb.col.terrain, r0 = ctx.rng, onT = !!T && Math.abs(T.h(x, z) - y) < 0.25, step = 0.56, rise = 0.158;
  // the lower side of the ground across the wall, so that no bag is left hanging
  const ground = (o: number) => (onT ? Math.min(...[-0.15, 0.15].map((w) => (alongX ? T!.h(x + o, z + w) : T!.h(x + w, z + o)))) - 0.02 : y);
  const per = Math.max(rows + 1, Math.floor(length / step)), half = (per * step) / 2, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < per - r; i++) {
      const o = -half + step * (i + 0.5 + r / 2), h = ground(o), p = Math.atan2(ground(o + 0.25) - ground(o - 0.25), 0.5), side = r0.range(-0.02, 0.02);
      const flip = r0.chance(0.5);
      e.set(r0.range(-0.05, 0.05), (alongX ? 0 : -Math.PI / 2) + r0.range(-0.07, 0.07) + (flip ? Math.PI : 0), (flip ? -p : p) + r0.range(-0.03, 0.03));
      m.compose(new THREE.Vector3(alongX ? x + o : x + side, h + 0.075 + r * rise, alongX ? z + side : z + o), q.setFromEuler(e), new THREE.Vector3(1.06, r0.range(0.94, 1.08), 1.05));
      const k = r0.range(0.72, 1.05);
      ctx.inst.add('sandbag', m, new THREE.Color(k, k * r0.range(0.97, 1.02), k * r0.range(0.88, 1)));
    }
  const parts = onT ? per : 1, w = (half * 2) / parts;
  for (let i = 0; i < parts; i++) {
    const a = -half + i * w, b = a + w, g = ground((a + b) / 2);
    ctx.wb.collider(alongX ? x + a : x - 0.2, g - 0.3, alongX ? z - 0.2 : z + a, alongX ? x + b : x + 0.2, g + rows * rise + 0.04, alongX ? z + 0.2 : z + b, 'dirt');
  }
}
