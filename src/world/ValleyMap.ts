import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ctx } from './Structures';
import { slab, stairs } from './Structures';
import { door, win, breach, hole, partition, exteriorWalls } from './Layout';
import type { CityInfo } from './CityMap';
import { prop, sandbags } from './Props';
import { placeCar } from './Vehicles';
import { farPine, mountainRing } from './Scenery';
import { mat } from './Materials';
import { Terrain, drawTerrain, drawWater, groundMaterial, noise2, pad, rectDist, levelSpot } from './Terrain';
import { Track, alpineHouse, archBridge, bale, strawTufts, dryWall, gableRoof, logPile, railFence, type Box2 } from './Alpine';
import { blow, leafTree, meadow, rock, sprig, spruce } from './Nature';
import { Rng, smoothstep } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const W = 68, D = 52, WATER = -0.75;
/** Middle of the river. */
const riverZ = (x: number) => Math.sin(x * 0.052 + 0.5) * 8 + Math.sin(x * 0.13) * 1.6 + 1;

const PADS: { r: [number, number, number, number]; y: number; e: number }[] = [
  { r: [-46, -40, -20, -21], y: 2, e: 7 }, // farm
  { r: [14, -6, 27, 1], y: 1.1, e: 3 }, // mill
  { r: [28, -42, 50, -24], y: 2.6, e: 7 }, // village
  { r: [-14, 30, 8, 48], y: 6.4, e: 11 }, // castle
  { r: [36, 24, 46, 33], y: 1.8, e: 5 }, // boat house / cottage
  { r: [-46, 24, -36, 32], y: 1.8, e: 5 }, // chapel
];

/**
 * RIVER VALLEY — flowering meadows on both sides of a river that can be waded.
 * North bank: the farm (west), the water mill by the old stone bridge, a small village (east). South bank: a castle
 * ruin on its hill, a chapel, an orchard and a cottage. Two bridges and a ford; snow-capped mountains all round.
 */
export function buildValley(ctx: Ctx, decor: THREE.Group): CityInfo {
  const wheel = new THREE.Group();
  const info: CityInfo = {
    spawns: { blue: [], red: [] }, objectives: { dom: [], sites: [], buy: [] }, poi: [], lamps: [], fires: [], interiorLights: [], smoke: [],
    bounds: { minX: -W, maxX: W, minZ: -D, maxZ: D }, haze: 0.65,
    animate: (t) => {
      blow(t);
      wheel.rotation.x = t * 0.55;
    },
  };
  const n = noise2(58);
  const road = new Track([[-84, -10, 1.4], [-62, -12, 1.4], [-44, -17, 1.9], [-20, -16, 1.8], [-2, -12, 1.5], [3, -7, 1.45], [4, 6, 1.35], [4, 20, 1.6], [16, 26, 1.7], [40, 21, 1.6], [62, 18, 1.4], [84, 16, 1.4]], 2.2, 4);
  const paths = [
    new Track([[-2, -12, 1.5], [12, -13, 1.5], [28, -20, 2.4], [40, -32, 2.6], [58, -20, 1.8], [64, 0, 1.4], [64, 18, 1.4]], 1.4, 3),
    new Track([[-46, -17, 1.8], [-52, -4, 1.2], [-50, 12, 1.1], [-41, 23, 1.8], [-20, 25, 2.4], [4, 22, 1.6]], 1.2, 3),
    new Track([[4, 22, 1.7], [13, 31, 3.6], [11, 40, 6], [4, 41, 6.4]], 1.4, 3),
    new Track([[22, 0, 1.1], [30, -6, 1.2], [40, -2, 0.5], [41, 16, 1], [41, 24, 1.8]], 1.2, 3),
  ];
  const t = new Terrain(info.bounds, (x, z) => {
    const r = z - riverZ(x), half = 5.4 + n(x * 0.09, 2) * 2.4;
    let h = 1.3 + smoothstep(8, 46, Math.abs(r)) * 1.6 + (n(x * 0.04, z * 0.04) - 0.5) * 2.4 * smoothstep(5, 22, Math.abs(r)) + (n(x * 0.17 + 4, z * 0.17) - 0.5) * 0.5 + n(x * 0.5, z * 0.5) * 0.07;
    for (const p of PADS) h = pad(h, x, z, p.r, p.y, p.e);
    for (const p of paths) h = p.cut(h, x, z);
    h = road.cut(h, x, z);
    const out = rectDist(x, z, -W + 8, -D + 5, W - 8, D - 5);
    const mouth = smoothstep(9, 24, Math.abs(r));
    h += Math.max(0, out - 2) * (0.18 + 0.34 * n(x * 0.035, z * 0.035)) * mouth;
    // river bed: shelving gravel, deepest on the outside of the bends, shallow at the ford
    const ford = Math.exp(-(((x + 38) / 7) ** 2)) * 0.45 + Math.exp(-(((x - 41) / 6) ** 2)) * 0.45;
    const bed = WATER - 0.95 + ford + n(x * 0.45, z * 0.45) * 0.28 + (r / half) ** 2 * 0.3;
    const k = 1 - smoothstep(half * 0.72, half + 3.6, Math.abs(r));
    return h + (bed - h) * k;
  });
  t.water = WATER;
  t.surface = (x, z) => (road.dist(x, z) < 2.4 || t.h(x, z) < -0.1 ? 'gravel' : 'dirt');
  ctx.wb.col.terrain = t;
  const wear = (x: number, z: number) => {
    let q = road.cover(x, z, 1.6);
    for (const p of paths) q = Math.max(q, p.cover(x, z, 1.4) * 0.9);
    for (const p of PADS) if (p.y !== 6.4) q = Math.max(q, (1 - rectDist(x, z, ...p.r) / 2) * 0.55);
    return Math.max(0, q);
  };
  info.mapTint = (x, z) => (wear(x, z) > 0.6 ? [122, 110, 84] : t.h(x, z) < 0 ? [112, 108, 96] : [72, 98, 48]);
  drawTerrain(decor, t, (x, z, h, s, w) => {
    const k = n(x * 0.3, z * 0.3);
    w[1] = smoothstep(0.85, 1.15, s) * 0.8;
    w[2] = Math.min(1 - w[1], 1 - smoothstep(-0.25, 0.35, h + (k - 0.5) * 0.5));
    w[0] = Math.max(0, Math.min(1 - w[1] - w[2], wear(x, z) * 1.5 - k * 0.7));
  }, groundMaterial([
    { set: 'leafy_grass', color: 0xc6dc94, scale: 2.4 },
    { set: 'rocky_trail', color: 0xeee0c8, scale: 3 },
    { set: 'rock_face_03', color: 0xc6cfdc, scale: 6 },
    { set: 'ganges_river_pebbles', color: 0xdcd8d0, scale: 2.6, rough: 0.7 },
  ], 0.6), 84);
  const flow = (x: number): [number, number] => {
    const d = (riverZ(x + 1) - riverZ(x - 1)) / 2, l = Math.hypot(1, d);
    return [0.75 / l, (0.75 * d) / l];
  };
  drawWater(decor, WATER, (x, z) => (Math.abs(x) > W + 8 ? t.fn(x, z) : t.h(x, z)), [-W - 80, -18, W + 80, 22], { deep: 0x1f4c42, shallow: 0x93a48a, flow, step: 1 });

  archBridge(ctx, 'z', 4, riverZ(4) - 10.4, riverZ(4) + 10.4, 4.8, 1.45, 1.35, 1.5, -2, 3);
  footbridge(ctx, t);
  farm(ctx, t, info);
  mill(ctx, wheel, info);
  village(ctx, t, info);
  castle(ctx, t, info);
  south(ctx, t, info);
  decor.add(wheel);
  layout(ctx, t, info);
  const clear = (x: number, z: number) => road.dist(x, z) > 4 && paths.every((p) => p.dist(x, z) > 2.4) && PADS.every((p) => rectDist(x, z, ...p.r) > 1.5) && Math.abs(z - riverZ(x)) > 9.6;
  nature(ctx, t, info, clear, n);
  meadow(decor, info, t, (x, z) => t.h(x, z) < -0.35 || ctx.wb.col.floorHeight(x, z, 0.1, t.h(x, z) + 9) > t.h(x, z) + 0.02, {
    density: (x, z) => (1 - wear(x, z) * 1.5) * (0.35 + 0.65 * smoothstep(0.25, 0.6, n(x * 0.12, z * 0.12))) * smoothstep(-0.4, 0.5, t.h(x, z)),
    flowers: (x, z) => 0.06 + smoothstep(0.45, 0.7, n(x * 0.07 + 60, z * 0.07)) * 0.6, count: 21000, tint: 0xd6e29c, dry: 0xf0e2a4, height: 0.9,
  });
  for (const [a, b, c, d] of [[-W - 2, -D - 2, -W, D + 2], [W, -D - 2, W + 2, D + 2], [-W - 2, -D - 2, W + 2, -D], [-W - 2, D, W + 2, D + 2]]) ctx.wb.collider(a, -10, b, c, 70, d);
  mountainRing(decor, 23, { snow: 88, wood: [0.11, 0.18, 0.06], treeline: 50, rock: [0.36, 0.36, 0.36], height: 158, near: 126, low: 12 });
  return info;
}

/** Wooden footbridge on trestles near the farm. */
function footbridge(ctx: Ctx, t: Terrain) {
  const { wb } = ctx, x = -22, c = riverZ(x), z0 = c - 9.4, z1 = c + 9.4, y = 1.3, w = 1.1;
  for (let z = z0; z < z1; z += 0.34) wb.visual('timberGrey', x - w, y - 0.07, z + 0.02, x + w, y, z + 0.32);
  wb.collider(x - w, y - 0.25, z0, x + w, y, z1, 'wood');
  for (const s of [-1, 1]) {
    wb.visual('timber', x + s * (w - 0.15) - 0.08, y - 0.32, z0, x + s * (w - 0.15) + 0.08, y - 0.07, z1);
    for (let z = z0 + 0.3; z < z1; z += 3) wb.solid('timber', x + s * w - 0.07, z > z0 + 1 && z < z1 - 1 ? -2.4 : 0, z - 0.07, x + s * w + 0.07, y + 1.02, z + 0.07);
    wb.visual('timber', x + s * w - 0.05, y + 0.95, z0, x + s * w + 0.05, y + 1.03, z1, false);
    wb.visual('timber', x + s * w - 0.03, y + 0.48, z0, x + s * w + 0.03, y + 0.56, z1, false);
    wb.collider(x + s * w - 0.05, y, z0, x + s * w + 0.05, y + 1.03, z1, 'wood').penetrable = true;
  }
  // earth ramps
  for (const [a, d] of [[z0, -1], [z1, 1]] as const) {
    const h = Math.max(0, y - t.h(x, a + d * 1.5));
    for (let i = 0; i < 4; i++) wb.solid('fieldstone', x - w, y - (h * (i + 1)) / 5 - 1, Math.min(a, a + d * (i + 1) * 0.6), x + w, y - (h * (i + 1)) / 5, Math.max(a, a + d * (i + 1) * 0.6));
  }
}

function farm(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, y = 2;
  // farmhouse
  const H = { x0: -45, z0: -39, x1: -33, z1: -30 };
  const st: Box2 = { x0: -34.9, z0: -38.5, x1: -33.5, z1: -33.2 };
  wb.solid('fieldstone', H.x0 - 0.12, y - 2.6, H.z0 - 0.12, H.x1 + 0.12, y, H.z1 + 0.12);
  slab(ctx, 'terracottaFloor', H.x0, H.z0, H.x1, H.z1, y + 0.06, 0.1);
  exteriorWalls(ctx, H, y, y + 2.9, 0.45, 'limewash', 'limewash', { s: [door(-41, 1.4, y), win(-44, 1.1, y), win(-37.4, 1.1, y)], n: [win(-43, 1.1, y), door(-38, 1.3, y)], w: [win(-36, 1.1, y)], e: [door(-31.8, 1.2, y)] });
  partition(ctx, 'z', H.z0 + 0.45, H.z1 - 0.45, -39, y + 0.06, y + 2.75, [[-34, -32.6]], 'limewash');
  slab(ctx, 'timber', H.x0, H.z0, H.x1, H.z1, y + 2.9, 0.2, [st]);
  stairs(ctx, 'timber', -34.2, -38.2, 'z+', 1.35, y + 0.06, y + 2.9, 5, { style: 'cottage' });
  wb.solid('timber', st.x0 - 0.08, y + 2.9, st.z0, st.x0, y + 3.8, st.z1);
  exteriorWalls(ctx, H, y + 2.9, y + 5.4, 0.35, 'limewash', 'limewash', { s: [win(-44, 1.1, y + 2.9, 0.8, 1.3), win(-40.4, 1.1, y + 2.9, 0.8, 1.3), win(-37, 1.1, y + 2.9, 0.8, 1.3)], n: [win(-42, 1.1, y + 2.9, 0.8, 1.3), win(-37.6, 1.1, y + 2.9, 0.8, 1.3)], w: [win(-35, 1.1, y + 2.9, 0.8, 1.3)], e: [win(-35.6, 1.1, y + 2.9, 0.8, 1.3)] });
  partition(ctx, 'z', H.z0 + 0.35, H.z1 - 0.35, -39.4, y + 2.9, y + 5.4, [[-33.4, -32]], 'limewash');
  gableRoof(ctx, H, y + 5.4, 3.2, 'x', 'roofTile', 'limewash', 0.6);
  // half-timbering
  for (const x of [H.x0, -41.4, -38, H.x1 - 0.2]) wb.visual('timber', x, y + 2.9, H.z1, x + 0.2, y + 5.4, H.z1 + 0.05, false);
  for (const [a, b] of [[2.68, 3.05], [5.2, 5.4]]) wb.visual('timber', H.x0, y + a, H.z1, H.x1, y + b, H.z1 + 0.06, false);
  wb.visual('brick', -44.6, y + 6, -35.4, -43.8, y + 9.6, -34.6);
  info.smoke.push(V(-44.2, y + 9.8, -35));
  prop(ctx, 'wooden_table_02', -42, y + 0.06, -36.6, 0, 1.1);
  prop(ctx, 'wooden_stool_01', -40.6, y + 0.06, -36.2, 0, 1);
  wb.solid('brick', -44.5, y, -34.4, -43.6, y + 1, -31.4);
  info.interiorLights.push(V(-42, y + 2.6, -34.5), V(-42, y + 5.1, -34.5));
  // big barn with a loft
  const B = { x0: -29, z0: -39.6, x1: -20, z1: -25, y };
  alpineHouse(ctx, { ...B, h: 4.6, wall: 'timber', roof: 'roofTile', ridge: 'z', rise: 3, floor: 'gravel', t: 0.25, ops: { s: [hole(-26.4, -22.6, y, y + 3.7)], n: [hole(-26, -23, y, y + 3.4)], w: [door(-30, 1.4, y), win(-36, 1.3, y)], e: [win(-34, 1.3, y), breach(-29.4, 1.8, y)] } });
  slab(ctx, 'timberGrey', B.x0 + 0.25, B.z0 + 3.2, B.x0 + 3.4, B.z1 - 2, y + 2.6, 0.16);
  for (const z of [-35, -31, -27.4]) wb.solid('timber', B.x0 + 3.2, y, z - 0.1, B.x0 + 3.4, y + 4.6, z + 0.1);
  stairs(ctx, 'timberGrey', B.x0 + 4.1, -36, 'z+', 1.1, y + 0.06, y + 2.6, 4.4);
  slab(ctx, 'timberGrey', B.x0 + 3.4, -31.6, B.x0 + 4.7, -30.2, y + 2.6, 0.16);
  for (const [x, z, h, a] of [[-27.4, -35.4, 2.6, 1], [-27.6, -28, 2.6, 0], [-21.4, -38, 0.06, 1], [-21.3, -36.4, 0.06, 1], [-21.4, -37.2, 1.4, 1], [-27.8, -26.2, 0.06, 0]]) bale(ctx, x, y + h, z, !!a);
  info.interiorLights.push(V(-24, y + 4.2, -32));
  // silo, well, wagon of hay, yard walls
  const silo = new THREE.CylinderGeometry(1.7, 1.7, 7.4, 22);
  silo.translate(-16.4, y + 3.4, -36);
  wb.mb.add('corrugated', silo);
  const dome = new THREE.SphereGeometry(1.74, 20, 8, 0, 6.284, 0, Math.PI / 2);
  dome.scale(1, 0.55, 1);
  dome.translate(-16.4, y + 7.1, -36);
  wb.mb.add('corrugated', dome);
  wb.collider(-17.9, 0, -37, -14.9, y + 7.6, -35, 'metal');
  wb.collider(-17.4, 0, -37.5, -15.4, y + 7.6, -34.5, 'metal');
  hayCart(ctx, -34.5, y, -24.6);
  dryWall(ctx, t, [[-48, -21], [-31, -20.4]], 0.95, 0.5, 'fieldstone', (x) => x > -41 && x < -37.6);
  dryWall(ctx, t, [[-48, -21], [-48.6, -40]], 0.95);
  railFence(ctx, t, [[-18, -22], [-10, -24], [-6, -36], [-12, -45]], 1.05, (x) => x > -9 && x < -7);
  logPile(ctx, t, -45.8, -26, 0.55, 3.2, 1.35, false, 0.095);
  placeCar(ctx.brk.group, wb.col, -29.5, -22.1, 1.5, { color: 0x7a3a2a, style: 'offroad', y });
  info.lamps.push(V(-40, y + 2.7, -29.4), V(-24.5, y + 4, -24.4));
}

function hayCart(ctx: Ctx, x: number, y: number, z: number) {
  const { wb } = ctx;
  wb.solid('timberGrey', x - 1.7, y + 0.75, z - 0.85, x + 1.7, y + 0.92, z + 0.85);
  for (const s of [-1, 1]) {
    wb.visual('timberGrey', x - 1.7, y + 0.92, z + s * 0.85 - 0.04, x + 1.7, y + 1.4, z + s * 0.85 + 0.04);
    for (const a of [-1.05, 1.05]) {
      const w = new THREE.TorusGeometry(0.52, 0.055, 6, 22), sp: THREE.BufferGeometry[] = [w.toNonIndexed()];
      for (let i = 0; i < 5; i++) {
        const b = new THREE.BoxGeometry(1.02, 0.05, 0.05);
        b.rotateZ((i / 5) * Math.PI);
        sp.push(b.toNonIndexed());
      }
      const g = mergeGeometries(sp)!;
      g.translate(x + a, y + 0.55, z + s * 1);
      wb.mb.add('timber', g);
    }
  }
  // head and tail boards, stakes and the shafts
  for (const e of [-1, 1]) {
    wb.visual('timberGrey', x + e * 1.7 - 0.03, y + 0.92, z - 0.85, x + e * 1.7 + 0.03, y + 1.4, z + 0.85);
    for (const s of [-1, 1]) wb.visual('timber', x + e * 1.62 - 0.04, y + 0.7, z + s * 0.92 - 0.04, x + e * 1.62 + 0.04, y + 1.62, z + s * 0.92 + 0.04);
  }
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
    const d = b.clone().sub(a), p = new THREE.CylinderGeometry(r1, r0, d.length(), 8);
    p.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    p.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    wb.mb.add('timber', p);
  };
  // axles under the bed, each with its bolster
  for (const a of [-1.05, 1.05]) {
    rod(V(x + a, y + 0.55, z - 1.09), V(x + a, y + 0.55, z + 1.09), 0.045, 0.045);
    wb.visual('timber', x + a - 0.07, y + 0.5, z - 0.8, x + a + 0.07, y + 0.76, z + 0.8);
  }
  // shafts: pinned to the front axle, their tips let down on the ground
  const tip = x - 3.7, land = (wb.col.terrain?.h(tip, z) ?? y) + 0.05, at = (k: number, s: number) => V(x - 1.02 + (tip - x + 1.02) * k, y + 0.6 + (land - y - 0.6) * k, z + s * (0.36 + k * 0.06));
  for (const s of [-1, 1]) rod(at(0, s), at(1, s), 0.055, 0.042);
  rod(at(0.36, -1.12), at(0.36, 1.12), 0.035, 0.035);
  // the load: heaped between the boards, everywhere lower than their edge along the sides
  const NX = 22, NZ = 12, HX = 1.655, HZ = 0.8, top = (u: number, v: number) => {
    const c = (1 - Math.abs(u) ** 4) * (1 - Math.abs(v) ** 2.6);
    return y + 1.24 + c * 0.86 + (0.09 * Math.sin(u * 7 + v * 3) + 0.07 * Math.sin(v * 8 - u * 4 + 1) + 0.04 * Math.sin(u * 19 + v * 11)) * c;
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NX; i++) {
    let run = 0;
    for (let j = 0; j <= NZ; j++) {
      const u = (i / NX) * 2 - 1, v = (j / NZ) * 2 - 1, h = top(u, v);
      if (j) run += Math.hypot((2 * HZ) / NZ, h - top(u, v - 2 / NZ));
      pos.push(x + u * HX, h, z + v * HZ);
      uv.push((u * HX) / 1.1, run / 1.1);
      if (i < NX && j < NZ) {
        const o = i * (NZ + 1) + j;
        idx.push(o, o + 1, o + NZ + 1, o + 1, o + NZ + 2, o + NZ + 1);
      }
    }
  }
  const hay = new THREE.BufferGeometry();
  hay.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hay.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  hay.setIndex(idx);
  hay.computeVertexNormals();
  wb.mb.add('straw', hay, { uv: false });
  wb.mb.add('straw', strawTufts(ctx.rng, 260, (p, o) => {
    const u = ctx.rng.range(-0.93, 0.93), v = ctx.rng.range(-0.88, 0.88);
    p.set(x + u * HX, top(u, v), z + v * HZ);
    o.set(u * 0.3, 1, v * 0.8).normalize();
  }), { uv: false });
  wb.collider(x - 1.4, y + 0.9, z - 0.8, x + 1.4, y + 1.85, z + 0.8, 'dirt');
}

/** Water mill on the north bank with its turning wheel in the current. */
function mill(ctx: Ctx, wheel: THREE.Group, info: CityInfo) {
  const { wb } = ctx, y = 1.1, X = 20, zs = riverZ(X) - 7.2, B = { x0: 15, z0: zs - 9, x1: 25, z1: zs };
  wb.solid('fieldstoneDark', B.x0 - 0.15, -3, B.z0 - 0.15, B.x1 + 0.15, y, B.z1 + 0.15);
  slab(ctx, 'timber', B.x0, B.z0, B.x1, B.z1, y + 0.06, 0.1);
  const m = (B.z0 + B.z1) / 2, st: Box2 = { x0: 15.5, z0: m - 2.4, x1: 16.9, z1: m + 1.8 };
  exteriorWalls(ctx, B, y, y + 3, 0.5, 'fieldstone', 'limewash', { n: [door(19.2, 1.5, y), win(22.6, 1.1, y)], w: [door(B.z1 - 2, 1.3, y)], e: [door(m - 0.7, 1.4, y)], s: [win(16.4, 1.1, y), win(22.8, 1.1, y)] });
  slab(ctx, 'timber', B.x0, B.z0, B.x1, B.z1, y + 3, 0.2, [st]);
  stairs(ctx, 'timber', 16.2, m - 3.3, 'z+', 1.35, y + 0.06, y + 3, 5.1, { style: 'cottage' });
  wb.solid('timber', st.x1, y + 3, st.z0, st.x1 + 0.08, y + 3.9, st.z1);
  exteriorWalls(ctx, B, y + 3, y + 5.6, 0.3, 'timber', 'timber', { n: [win(17, 1.2, y + 3), win(21.4, 1.2, y + 3)], s: [win(16.4, 1.2, y + 3), win(21.6, 1.2, y + 3)], w: [win(B.z0 + 1.6, 1.2, y + 3)], e: [hole(m - 0.8, m + 0.8, y + 3, y + 5.1)] });
  gableRoof(ctx, B, y + 5.6, 3, 'x', 'shingle', 'timber', 0.7);
  // millstones, sacks, hoist beam
  for (const h of [0.06, 0.42]) {
    const s = new THREE.CylinderGeometry(0.85, 0.85, 0.32, 26);
    s.translate(21.6, y + h + 0.16, B.z1 - 2);
    wb.mb.add('concrete', s);
  }
  wb.collider(20.9, y, B.z1 - 2.7, 22.3, y + 0.8, B.z1 - 1.3);
  wb.solid('timber', 24.6, y + 5.1, m - 0.1, 26.6, y + 5.3, m + 0.1);
  for (const [a, b] of [[23.4, 0], [23.9, 0.7], [23.3, 1.3]]) wb.solid('straw', a - 0.3, y, B.z0 + 0.9 + b - 0.25, a + 0.3, y + 0.75, B.z0 + 0.9 + b + 0.25);
  info.interiorLights.push(V(20, y + 2.6, m), V(20.6, y + 5.3, m));
  info.lamps.push(V(20, y + 2.8, B.z0 - 0.6));
  // the wheel: two rims, spokes, buckets
  const R = 2.35, parts: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry) => parts.push(g.toNonIndexed());
  for (const s of [-0.62, 0.62]) {
    const r = new THREE.TorusGeometry(R, 0.09, 6, 36);
    r.rotateY(Math.PI / 2);
    r.translate(s, 0, 0);
    put(r);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.BoxGeometry(0.1, R * 2, 0.13);
      b.rotateX((i / 6) * Math.PI);
      b.translate(s, 0, 0);
      put(b);
    }
  }
  for (let i = 0; i < 20; i++) {
    const b = new THREE.BoxGeometry(1.3, 0.55, 0.05);
    b.rotateX(0.35);
    b.translate(0, R - 0.18, 0);
    b.rotateX((i / 20) * Math.PI * 2);
    put(b);
  }
  const axle = new THREE.CylinderGeometry(0.16, 0.16, 2.2, 10);
  axle.rotateZ(Math.PI / 2);
  put(axle);
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat('timber').material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.keep = true;
  wheel.add(mesh);
  // it stands on the end wall towards the current, axle along x
  const wz = B.z1 + 0.3 + R;
  wheel.position.set(20, WATER + R - 0.55, wz);
  wb.solid('timber', 18.3, -2.4, wz - 0.15, 18.6, wheel.position.y + 0.2, wz + 0.15);
  wb.solid('timber', 21.4, -2.4, wz - 0.15, 21.7, wheel.position.y + 0.2, wz + 0.15);
  wb.collider(19.3, -2, wz - R * 0.75, 20.7, wheel.position.y + R * 0.7, wz + R * 0.75, 'wood');
}

function village(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, y = 2.6;
  alpineHouse(ctx, { x0: 29, z0: -41, x1: 38, z1: -33.6, y, h: 3, wall: 'limewash', inner: 'limewash', roof: 'roofTile', gable: 'timber', ridge: 'x', rise: 2.8, ceiling: true, ops: { s: [door(33, 1.4, y), win(30, 1.1, y), win(35.6, 1.1, y)], n: [win(31, 1.1, y), door(35, 1.3, y)], w: [win(-38, 1.1, y)], e: [win(-38, 1.1, y)] } });
  alpineHouse(ctx, { x0: 42, z0: -41, x1: 49.6, z1: -31, y, h: 3, wall: 'fieldstone', inner: 'limewash', roof: 'roofTile', ridge: 'z', rise: 2.7, ceiling: true, ops: { w: [door(-36.6, 1.4, y), win(-33.4, 1.1, y), win(-39.6, 1.1, y)], e: [door(-34, 1.3, y), win(-39, 1.1, y)], s: [win(45.2, 1.2, y)], n: [breach(45, 1.7, y)] } });
  // tavern: two floors, outside stair
  const T = { x0: 30, z0: -30.6, x1: 40, z1: -23.6 };
  wb.solid('fieldstone', T.x0 - 0.12, y - 2.4, T.z0 - 0.12, T.x1 + 0.12, y, T.z1 + 0.12);
  slab(ctx, 'timber', T.x0, T.z0, T.x1, T.z1, y + 0.06, 0.1);
  exteriorWalls(ctx, T, y, y + 2.9, 0.45, 'fieldstone', 'limewash', { n: [door(34, 1.5, y), win(37, 1.2, y)], s: [win(31.6, 1.2, y), door(36, 1.4, y)], w: [win(-28, 1.2, y)], e: [win(-28, 1.2, y)] });
  slab(ctx, 'timber', T.x0, T.z0, T.x1 + 1.5, T.z1, y + 2.9, 0.2);
  exteriorWalls(ctx, T, y + 2.9, y + 5.4, 0.3, 'limewash', 'limewash', { n: [win(31.4, 1.2, y + 2.9), win(36.6, 1.2, y + 2.9)], s: [win(31.4, 1.2, y + 2.9), win(34.6, 1.2, y + 2.9)], w: [win(-28, 1.2, y + 2.9)], e: [door(-27.6, 1.3, y + 2.9)] });
  gableRoof(ctx, T, y + 5.4, 2.8, 'x', 'roofTile', 'limewash', 0.6);
  stairs(ctx, 'timberGrey', T.x1 + 0.78, T.z1 + 4.8, 'z-', 1.3, y - 0.2, y + 2.9, 4.8);
  wb.solid('timber', T.x1 + 1.3, y - 0.4, T.z0, T.x1 + 1.45, y + 2.8, T.z0 + 0.15);
  prop(ctx, 'wooden_table_02', 32, y + 0.06, -26, 0, 1);
  prop(ctx, 'wooden_table_02', 38.4, y + 0.06, -29.4, 0, 1);
  wb.solid('timber', 31, y, -29.4, 33.4, y + 1.1, -28.8);
  for (const [x, z] of [[33, -20.6], [27, -26]]) prop(ctx, 'wooden_picnic_table', x, t.h(x, z), z, 0, 1);
  // village fountain with a trough
  wb.solid('fieldstoneDark', 40.4, y - 0.4, -33.4, 41.2, y + 1.5, -32.6);
  for (const b of [[39, -32.6, 42.6, -32.35], [39, -31.05, 42.6, -30.8], [39, -32.35, 39.25, -31.05], [42.35, -32.35, 42.6, -31.05]]) wb.solid('fieldstone', b[0], y - 0.3, b[1], b[2], y + 0.65, b[3]);
  wb.visual('water', 39.2, y + 0.4, -32.4, 42.4, y + 0.5, -31, false);
  info.interiorLights.push(V(33.5, y + 2.6, -37), V(46, y + 2.6, -36), V(35, y + 2.6, -27), V(35, y + 5.1, -27));
  info.lamps.push(V(34.6, y + 2.6, -31.2), V(41, y + 2.8, -36));
  info.smoke.push(V(47.6, y + 6.6, -38));
  dryWall(ctx, t, [[26, -44], [25.6, -31]], 0.95);
  railFence(ctx, t, [[51.6, -42], [52, -26], [46, -22.6]], 1.05, (_x, z) => z > -31 && z < -28);
}

/** Castle ruin on the hill: broken ring wall, a round tower with stairs, the shell of a hall. */
function castle(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, r = new Rng(17), y = 6.4;
  const run = (x0: number, z0: number, x1: number, z1: number, h: (k: number) => number, th = 1) => {
    const X = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = X ? x1 - x0 : z1 - z0, n = Math.round(L / 1.3);
    for (let i = 0; i < n; i++) {
      const q = h((i + 0.5) / n) * r.range(0.9, 1.1);
      if (q < 0.3) continue;
      const a = (X ? x0 : z0) + (L * i) / n, b = a + L / n;
      if (X) wb.solid('fieldstone', a, y - 2.4, z0 - th / 2, b, y + q, z0 + th / 2);
      else wb.solid('fieldstone', x0 - th / 2, y - 2.4, a, x0 + th / 2, y + q, b);
      for (let k = 0; k < 2; k++) {
        const s = new THREE.DodecahedronGeometry(0.34, 0);
        s.scale(r.range(0.7, 1.3), r.range(0.5, 0.9), r.range(0.7, 1.3));
        const p = a + r.range(0.2, L / n - 0.2), o = r.range(-0.25, 0.25) * th;
        s.translate(X ? p : x0 + o, y + q, X ? z0 + o : p);
        wb.mb.add('fieldstoneDark', s);
      }
    }
  };
  run(-13.5, 31, 7.5, 31, (k) => (k > 0.42 && k < 0.6 ? 0 : 2 + Math.sin(k * 14) * 1.3));
  run(-13.5, 47, 7.5, 47, (k) => 1.6 + Math.sin(k * 9 + 2) * 1.2);
  run(-13.5, 31.5, -13.5, 46.5, (k) => (k > 0.55 && k < 0.72 ? 0 : 2.6 + Math.sin(k * 11) * 1.1));
  run(7.5, 31.5, 7.5, 46.5, (k) => (k > 0.5 && k < 0.74 ? 0 : 1.8 + Math.sin(k * 13 + 1) * 1.2));
  // hall: gable end still standing, window arches
  exteriorWalls(ctx, { x0: -11, z0: 38.6, x1: -2, z1: 45.6 }, y - 0.3, y + 3.1, 0.7, 'fieldstoneDark', undefined, { n: [hole(-7.6, -5.6, y - 0.3, y + 2.3), hole(-4.8, -3.8, y + 1, y + 2.4)], s: [hole(-9.4, -8.2, y + 1, y + 2.4), hole(-5.4, -4.2, y + 1, y + 2.4)], e: [hole(41, 42.8, y - 0.3, y + 2.3)], w: [hole(41.4, 42.8, y + 1, y + 2.4)] });
  run(-11, 38.95, -2, 38.95, (k) => 3.1 + (k > 0.7 ? 0 : 0.8), 0.7);
  run(-10.65, 39.3, -10.65, 45, (k) => 3.1 + 2.6 * (1 - Math.abs(k * 2 - 1)), 0.7);
  // round tower: shell, spiral of stairs hugging it, a platform behind a broken parapet
  const cx = 2.6, cz = 36.2, R = 3.7, H = 6.6, N = 20, gate = 3;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, open = i === gate || i === gate + 1, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, top = H + (i % 5 === 0 ? 0.5 : 1.1) * (i > 12 ? 0.6 : 1), lo = open ? 2.3 : -2.4;
    const g = new THREE.BoxGeometry(0.8, top - lo, (Math.PI * 2 * R) / N + 0.14);
    g.rotateY(-a);
    g.translate(x, y + (top + lo) / 2, z);
    wb.mb.add('fieldstone', g);
    const q = 0.56;
    wb.collider(x - q, y + lo, z - q, x + q, y + top, z + q);
  }
  const steps = 22, a0 = 1.9, sweep = 4.6;
  for (let i = 0; i < steps; i++) {
    const a = a0 + (sweep * i) / steps, h = ((i + 1) / steps) * (H - 0.2), x = cx + Math.cos(a) * 2.35, z = cz + Math.sin(a) * 2.35;
    const g = new THREE.BoxGeometry(1.5, 0.24, 0.92);
    g.rotateY(-a);
    g.translate(x, y + h - 0.12, z);
    wb.mb.add('timberGrey', g);
    wb.collider(x - 0.55, y + h - 0.3, z - 0.55, x + 0.55, y + h, z + 0.55, 'wood');
  }
  // lookout floor over the quarter the stairs leave free
  slab(ctx, 'timberGrey', cx - 1.2, cz - 3, cx + 3, cz - 0.3, y + H - 0.2, 0.22);
  for (const [x, z, s] of [[-8, 34.4, 1.7], [-0.6, 45.8, 1.5], [5.4, 43.8, 1.6], [-12, 36.6, 1.2]]) rock(ctx, t, 'namaqualand_boulder_05', x, z, s, s * 3);
  for (let i = 0; i < 30; i++) {
    const x = r.range(-13, 7), z = r.range(32, 46.5), s = new THREE.DodecahedronGeometry(0.2, 0);
    s.scale(r.range(0.6, 1.6), r.range(0.4, 0.9), r.range(0.6, 1.6));
    s.translate(x, t.h(x, z) + 0.05, z);
    wb.mb.add('fieldstoneDark', s);
  }
  prop(ctx, 'old_military_crate', -8.9, y, 44.4, 0.2, 1.3);
  info.lamps.push(V(-8.4, y + 2.6, 40.2));
}

function south(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, y = 1.8;
  // chapel with a little bell tower
  const C = { x0: -45, z0: 25, x1: -37, z1: 31.4, y };
  alpineHouse(ctx, { ...C, h: 3.6, wall: 'limewash', inner: 'limewash', roof: 'shingle', ridge: 'x', rise: 2.9, ops: { e: [door(27.4, 1.6, y, 2.5)], n: [win(-43.4, 0.8, y, 1.2, 1.7), win(-40.2, 0.8, y, 1.2, 1.7)], s: [win(-43.4, 0.8, y, 1.2, 1.7), door(-40, 1.2, y)], w: [] } });
  for (const s of [-1, 1]) for (const e of [-1, 1]) wb.visual('limewash', -38.4 + s * 0.75 - 0.15, y + 5, 28.2 + e * 0.75 - 0.15, -38.4 + s * 0.75 + 0.15, y + 8.2, 28.2 + e * 0.75 + 0.15);
  wb.visual('limewash', -39.3, y + 4, 27.3, -37.5, y + 6.6, 29.1);
  const cap = new THREE.ConeGeometry(1.5, 1.9, 4);
  cap.rotateY(Math.PI / 4);
  cap.translate(-38.4, y + 9.1, 28.2);
  wb.mb.add('shingle', cap);
  for (const x of [-43, -41.6]) for (const z of [26.4, 29.2]) wb.solid('timber', x - 0.2, y, z - 0.6, x + 0.2, y + 0.5, z + 0.6);
  info.interiorLights.push(V(-41, y + 3.2, 28.2));
  dryWall(ctx, t, [[-34, 23], [-33.6, 34], [-48, 35], [-48.6, 23]], 0.85, 0.45);
  // cottage by the southern road
  alpineHouse(ctx, { x0: 37, z0: 25, x1: 45, z1: 32, y, h: 2.8, wall: 'fieldstone', inner: 'limewash', roof: 'roofTile', gable: 'timber', ridge: 'x', rise: 2.4, ceiling: true, ops: { n: [door(40.4, 1.4, y), win(37.8, 1.1, y), win(43, 1.1, y)], s: [win(38.4, 1.1, y), door(42, 1.3, y)], w: [win(28, 1.1, y)], e: [win(28, 1.1, y)] } });
  prop(ctx, 'wooden_table_02', 38.8, y + 0.06, 30.2, 1.57, 1);
  info.interiorLights.push(V(41, y + 2.5, 28.5));
  info.lamps.push(V(41, y + 2.5, 24.4), V(5.6, 3.4, -11.8));
  logPile(ctx, t, 46.4, 28, 0.55, 4, 1.4, true, 0.095);
  // orchard in rows behind it
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = 17 + i * 5.2, z = 32 + j * 5.4;
    leafTree(ctx, x, t.h(x, z), z, 0.62, true, true);
  }
  railFence(ctx, t, [[14.4, 29], [35, 29], [35, 47], [16, 47.4]], 1.05, (x, z) => (z > 36 && z < 39) || (x > 23 && x < 26 && z < 30));
  // bales on the mown meadows
  for (const [x, z, a] of [[-28, 14, 1], [-24, 17.6, 0], [-14, 14.4, 1], [-31, 19, 0], [52, -8, 0], [48, -13.4, 1], [55, -15, 1], [28, 14.6, 1], [22, 18, 0], [-57, -28, 1], [-56, 26, 0], [14, -22, 0], [18.6, -27, 1], [8, -30, 1], [57, 34, 0]]) bale(ctx, x, Math.min(...[[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([a, b]) => t.h(x + a, z + b))), z, !!a, ctx.rng.chance(0.2));
  dryWall(ctx, t, [[-14, -20], [-2, -21.6], [10, -19.4]], 0.9, 0.5, 'fieldstone', (x) => x > -4 && x < -1);
  dryWall(ctx, t, [[48, 12], [58, 11]], 0.9);
  dryWall(ctx, t, [[-60, 3], [-52, 6]], 0.9);
}

function nature(ctx: Ctx, t: Terrain, info: CityInfo, clear: (x: number, z: number) => boolean, n: (x: number, y: number) => number) {
  const r = new Rng(313), col = ctx.wb.col, away = [...info.spawns.blue, ...info.spawns.red, ...info.objectives.dom, ...info.objectives.sites, ...info.objectives.buy, ...info.poi];
  const put: [number, number][] = [];
  const free = (x: number, z: number, q: number) => clear(x, z) && t.slope(x, z) < 0.8 && away.every((p) => Math.hypot(p.x - x, p.z - z) > 2.6) && col.floorHeight(x, z, q, t.h(x, z) + 7) < t.h(x, z) + 0.1;
  for (let i = 0; i < 1500 && put.length < 46; i++) {
    const x = r.range(-W + 2, W - 2), z = r.range(-D + 2, D - 2);
    if (r.next() > 0.05 + smoothstep(0.55, 0.7, n(x * 0.05 + 80, z * 0.05)) || !free(x, z, 1) || put.some(([a, b]) => Math.hypot(a - x, b - z) < 5)) continue;
    put.push([x, z]);
    leafTree(ctx, x, t.h(x, z), z, r.range(0.85, 1.35));
  }
  // willows and alders lean over the water
  for (const [x, s] of [[-58, 1], [-46, -1], [-30, 1], [-10, -1], [-13, 1], [12, 1], [31, 1], [34, -1], [50, -1], [54, 1]]) {
    const z = riverZ(x) + s * 9.4;
    if (away.every((p) => Math.hypot(p.x - x, p.z - z) > 2.4) && col.floorHeight(x, z, 1, t.h(x, z) + 7) < t.h(x, z) + 0.1) leafTree(ctx, x, t.h(x, z), z, r.range(0.9, 1.2));
  }
  const ring = (d0: number, d1: number) => {
    const a = r.range(0, 6.283), k = 1 / Math.max(Math.abs(Math.cos(a)) / W, Math.abs(Math.sin(a)) / D) + r.range(d0, d1);
    return [Math.cos(a) * k, Math.sin(a) * k] as const;
  };
  const dry = (x: number, z: number) => Math.abs(z - riverZ(x)) > 13;
  for (let i = 0; i < 46; i++) {
    const [x, z] = ring(0.8, 8);
    if (!dry(x, z)) continue;
    if (r.chance(0.6)) leafTree(ctx, x, t.fn(x, z), z, r.range(1, 1.5), false);
    else spruce(ctx, t, x, z, r.range(1.1, 1.8), r, false);
  }
  for (let i = 0; i < 520; i++) {
    const [x, z] = ring(16, 76);
    if (dry(x, z) && r.next() < 0.25 + n(x * 0.04, z * 0.04)) farPine(ctx, x, z, r.range(1.3, 2.4), r, t.fn(x, z) - 0.4, 0);
  }
  const B = ['namaqualand_boulder_02', 'namaqualand_boulder_05'] as const;
  for (const [x, z, s] of [[-40, 4.4, 2.6], [-15, 3, 2.8], [30, 6.4, 2.6], [46, 2, 2.8], [-55, -2, 3], [12, 8.6, 2.4], [-33, 12, 2.4], [58, -30, 3.2], [-60, 40, 3.2], [22, -34, 3], [0, -38, 3.4], [-2, -30, 2.6], [56, 6, 2.6], [-20, 38, 3]]) rock(ctx, t, B[r.int(0, 1)], x, z, s, r.range(0, 6));
  for (let i = 0; i < 70; i++) {
    const x = r.range(-64, 64), z = riverZ(x) + r.range(5, 8.4) * (r.chance(0.5) ? 1 : -1);
    if (Math.abs(x - 4) > 5 && Math.abs(x + 22) > 3) rock(ctx, t, B[r.int(0, 1)], x, z, r.range(0.4, 1.3), r.range(0, 6), false);
  }
  let k = 0;
  for (const [x, z] of put) if (k++ % 2) sprig(ctx, t, 'fern_02', x + r.range(-1.2, 1.2), z + r.range(-1.2, 1.2), r.range(0.8, 1.2), r.range(0, 6));
  prop(ctx, 'dead_tree_trunk_02', 26, t.h(26, 9.4) + 0.1, 9.4, 0.08, 1);
}

function layout(ctx: Ctx, t: Terrain, info: CityInfo) {
  const P = (x: number, z: number, y?: number) => V(x, (y ?? t.h(x, z)) + 0.02, z);
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(P(-63.6 + (i % 2) * 2, -22 + i * 2.2));
    info.spawns.red.push(P(63.6 - (i % 2) * 2, -1 + i * 2.2 + (i > 4 ? 0 : 12)));
  }
  info.spawns.blue.push(P(-60, -36), P(-60, 20));
  info.spawns.red.push(P(61, -30), P(61, 36));
  info.objectives.dom.push(P(-31, -28), P(4, riverZ(4), 2.9), P(36, -21));
  info.objectives.sites.push(P(20, riverZ(20) - 12, 1.16), P(-6, 35));
  info.objectives.buy.push(P(-56, -14), P(56, 19), P(-42, -33, 2.06), P(-23.4, -30, 2.06), P(20, riverZ(20) - 12, 1.16), P(35, -28, 2.66), P(-39.4, 28.2, 1.86), P(41, 29, 1.86));
  info.poi.push(
    P(-50, -16), P(-31, -28), P(-42, -33, 2.06), P(-42, -33, 4.9), P(-23.4, -30, 2.06), P(-27, -31.6, 4.6), P(-10, -14), P(4, -10.6), P(4, riverZ(4), 2.9), P(7.4, 14.4), P(20, -13), P(20, riverZ(20) - 11.6, 4.1), P(29, -20),
    P(35, -28, 2.66), P(35, -27, 5.5), P(40.6, -28.6), P(46, -36, 2.66), P(-22, riverZ(-22), 1.3), P(-38, riverZ(-38)), P(41, riverZ(41)), P(-50, 12), P(-41, 28.2, 1.86), P(-22, 25), P(-6, 35), P(-6.4, 42), P(-9.6, 33), P(11, 38), P(24, 38), P(41, 29, 1.86), P(54, 20), P(52, -14), P(10, -36),
  );
  sandbags(ctx, -52, -8, 4, false, 3, t.h(-52, -8));
  sandbags(ctx, 52, 15, 4, false, 3, t.h(52, 15));
  sandbags(ctx, 1.6, -13.2, 3, true, 3, t.h(1.6, -13.2));
  sandbags(ctx, 7, 19, 3, true, 3, t.h(7, 19));
  for (const [x, z, a] of [[-57, -9, 0.3], [57.4, 13, 1.2], [-12, -27, 0.6]]) {
    const [px, pz] = levelSpot(t, x, z);
    prop(ctx, 'old_military_crate', px, t.h(px, pz) - 0.03, pz, a, 1.35);
  }
  for (const [x, z] of [[27, -36], [-31, -36]]) {
    const [px, pz] = levelSpot(t, x, z);
    prop(ctx, 'wooden_crate_01', px, t.h(px, pz) - 0.05, pz, 0.4, 1.5);
  }
  placeCar(ctx.brk.group, ctx.wb.col, 50, 21.6, 1.4, { color: 0x3a5a7a, style: 'wagon', y: t.h(50, 21.6) });
}
