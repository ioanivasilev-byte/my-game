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
  ctx.inst.addModel(id, trs(x, y, z, rotY, scale));
  if (!collide) return;
  const b = bounds(id);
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

// ---------------------------------------------------------------------------
// Procedural dead trees (instanced)
// ---------------------------------------------------------------------------
let treesRegistered = 0;
function buildTree(seed: number) {
  const rng = new Rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const g = new THREE.CylinderGeometry(rad * 0.65, rad, len, depth > 2 ? 7 : 4, 1, false);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    g.applyQuaternion(q);
    g.translate(start.x, start.y, start.z);
    parts.push(g.toNonIndexed());
    if (depth <= 0 || rad < 0.02) return;
    const end = start.clone().addScaledVector(dir, len);
    const kids = depth > 2 ? rng.int(2, 3) : rng.int(2, 4);
    for (let i = 0; i < kids; i++) {
      const nd = dir.clone();
      nd.x += rng.range(-0.8, 0.8);
      nd.z += rng.range(-0.8, 0.8);
      nd.y += rng.range(0.1, 0.6);
      nd.normalize();
      const from = start.clone().lerp(end, i === 0 ? 1 : rng.range(0.55, 0.95));
      branch(from, nd, len * rng.range(0.55, 0.75), rad * 0.62, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(rng.range(-0.08, 0.08), 1, rng.range(-0.08, 0.08)).normalize(), rng.range(3.2, 4.2), 0.22, 4);
  return mergeGeometries(parts)!;
}

export function tree(ctx: Ctx, x: number, z: number, variant: number, scale = 1) {
  if (!treesRegistered) {
    treesRegistered = 1;
    const wood = assets.tex('old_wood_floor');
    const bark = new THREE.MeshStandardMaterial({ color: 0x4a3f36, map: wood.map, normalMap: wood.normal, roughness: 0.95, metalness: 0 });
    for (let i = 0; i < 3; i++) ctx.inst.register('tree' + i, buildTree(100 + i * 17), bark, true);
  }
  ctx.inst.add('tree' + (variant % 3), trs(x, 0, z, ctx.rng.range(0, 6.28), scale));
  ctx.wb.collider(x - 0.2 * scale, 0, z - 0.2 * scale, x + 0.2 * scale, 3 * scale, z + 0.2 * scale, 'wood');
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
    const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1), 1.2);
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
let rubbleRegistered = false;
export function rubble(ctx: Ctx, x: number, z: number, radius: number, count: number, y = 0) {
  if (!rubbleRegistered) {
    rubbleRegistered = true;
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
  }
  wb.visual('paintedMetal', x - 1.65, 2.45, z - 0.06, x + 1.65, 2.55, z + 0.06, false);
  wb.visual('rail', x - 0.5, 0.95, z - 0.01, x - 0.48, 2.45, z + 0.01, false);
  wb.visual('rail', x + 0.48, 0.95, z - 0.01, x + 0.5, 2.45, z + 0.01, false);
  wb.visual('wood', x - 0.55, 0.9, z - 0.2, x + 0.55, 0.95, z + 0.2);
  wb.collider(x - 1.7, 0, z - 0.85, x - 1.5, 2.5, z + 0.85, 'metal');
  wb.collider(x + 1.5, 0, z - 0.85, x + 1.7, 2.5, z + 0.85, 'metal');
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

/** Pile of sandbags forming a defensive wall. */
let sandbagReg = false;
export function sandbags(ctx: Ctx, x: number, z: number, length: number, alongX: boolean, rows = 3) {
  if (!sandbagReg) {
    sandbagReg = true;
    const g = new THREE.CapsuleGeometry(0.16, 0.42, 4, 8);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 0.55, 1.15);
    const sm = new THREE.MeshStandardMaterial({ color: 0x8a7d62, roughness: 1, metalness: 0, map: assets.tex('gravel_floor').map, normalMap: assets.tex('gravel_floor').normal });
    ctx.inst.register('sandbag', g, sm, true);
  }
  const per = Math.floor(length / 0.62);
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < per; i++) {
      const o = -length / 2 + 0.31 + i * 0.62 + (r % 2 ? 0.31 : 0);
      if (o > length / 2 - 0.2) continue;
      const px = alongX ? x + o : x, pz = alongX ? z : z + o;
      ctx.inst.add('sandbag', trs(px, 0.09 + r * 0.19, pz, (alongX ? 0 : Math.PI / 2) + ctx.rng.range(-0.08, 0.08)), new THREE.Color().setScalar(ctx.rng.range(0.8, 1.05)));
    }
  const hx = alongX ? length / 2 : 0.28, hz = alongX ? 0.28 : length / 2;
  ctx.wb.collider(x - hx, 0, z - hz, x + hx, rows * 0.19 + 0.02, z + hz, 'dirt');
}
