import * as THREE from 'three';
import type { Ctx } from './Structures';
import { slab, stairs, railing } from './Structures';
import { door, win, breach, hole, partition, exteriorWalls } from './Layout';
import type { CityInfo } from './CityMap';
import { prop, sandbags, cable } from './Props';
import { placeCar } from './Vehicles';
import { armyTruck } from './Trucks';
import { farPine, mountainRing } from './Scenery';
import { Terrain, drawTerrain, drawWater, groundMaterial, noise2, pad, rectDist, levelSpot } from './Terrain';
import { Track, alpineHouse, archBridge, bale, dryWall, gableRoof, logPile, railFence, ropeBridge, type Box2 } from './Alpine';
import { blow, meadow, rock, sprig, spruce } from './Nature';
import { Rng, smoothstep } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const W = 66, D = 50, WATER = -2.35;
const gorgeX = (z: number) => Math.sin(z * 0.075) * 3.2 + Math.sin(z * 0.19 + 1) * 1.1;

const PADS: { r: [number, number, number, number]; y: number; e: number }[] = [
  { r: [-47, -20, -33, -9], y: 4, e: 5 }, // big farmhouse
  { r: [-29, -31, -19, -22], y: 5, e: 4 }, // small house
  { r: [-34, 20, -20, 32], y: 2.6, e: 5 }, // barn
  { r: [-52, 20, -44, 28], y: 2.4, e: 4 }, // hut
  { r: [25, -29, 42, -15], y: 7, e: 6 }, // refuge
  { r: [18, 20, 40, 34], y: 2.8, e: 5 }, // sawmill
  { r: [46, -44, 58, -33], y: 9, e: 6 }, // cable car
  { r: [-30.8, -43.4, -20.6, -38.8], y: 5.9, e: 3 }, // lookout
];

/** Steps up to the terrace of the mountain hut: height of their foot and length. */
const HUT = { y: 1.85, run: 7.4 };

/**
 * MOUNTAIN PASS — a gorge with a stream splits the map from north to south.
 * West: stone hamlet with a barn. East: the mountain hut, a sawmill and the cable-car station. Across the gorge:
 * the old stone road bridge, a hanging footbridge, and paths down to the stream at both ends.
 */
export function buildPass(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] }, objectives: { dom: [], sites: [], buy: [] }, poi: [], lamps: [], fires: [], interiorLights: [], smoke: [],
    bounds: { minX: -W, maxX: W, minZ: -D, maxZ: D }, haze: 0.7, animate: (t) => blow(t),
  };
  const road = new Track([[-80, 3, 2], [-62, 5, 2], [-44, 1, 2.8], [-26, 5, 3.4], [-14, 8, 3.9], [0, 8, 4], [14, 8, 3.9], [28, 3, 4.4], [44, 6, 3.8], [60, 3, 3], [80, 2, 3]], 2.9);
  const paths = [
    new Track([[-40, 0, 3], [-38, -7, 4], [-24, -16, 5], [-16, -21, 5.2], [-10, -22, 5.2]], 1.1, 3),
    new Track([[13, -22, 5.4], [20, -21, 6.2], [25, -21, 7], [38, -12, 6.8], [44, -20, 7.6], [50, -31, 9]], 1.1, 3),
    new Track([[-30, 6, 3.3], [-28, 14, 2.8], [-26, 24, 2.6], [-16, 37, 0.4], [-6, 40, -1.9], [4, 41, -1.9], [15, 38, 0.4], [26, 34, 2.8], [30, 12, 3.6], [30, 4, 4.4]], 1.3, 3.4),
    new Track([[-24, -19, 5], [-20, -36, 5.4], [-10, -43, 1], [0, -44, -1.9], [10, -43, 1], [22, -36, 5.6], [34, -30, 7]], 1.3, 3.4),
  ];
  const n = noise2(77);
  const t = new Terrain(info.bounds, (x, z) => {
    const e = Math.abs(x) / W;
    let h = 3.4 + (n(x * 0.035, z * 0.035) - 0.5) * 5 + (n(x * 0.11 + 9, z * 0.11) - 0.5) * 1.3 + n(x * 0.4, z * 0.4) * 0.12;
    h += smoothstep(-4, -40, z) * 2.4 * (x > 0 ? 1.5 : 0.9);
    // the slopes climb away outside the map
    const out = rectDist(x, z, -W + 7, -D + 5, W - 7, D - 5);
    h += Math.max(0, out - 2) * (z < 0 ? 0.85 : 0.5) * (0.7 + n(x * 0.05, z * 0.05) * 0.6) * (Math.abs(z) < 12 && e > 0.8 ? 0.15 : 1);
    for (const p of PADS) h = pad(h, x, z, p.r, p.y, p.e);
    for (const p of paths) h = p.cut(h, x, z);
    h = road.cut(h, x, z);
    // the bank is dug away under the steps up to the hut's terrace
    const side = Math.abs(x - 32.3) - 1.2;
    if (side < 1.2 && z > -14.4 && z < -14.4 + HUT.run) h = Math.min(h, Math.max(HUT.y, 7.06 - ((z + 14.4) / HUT.run) * (7.06 - HUT.y) - 0.25) + Math.max(0, side) * 2.5);
    // the gorge: sheer in the middle, opening out at both ends where the paths cross
    const g = Math.abs(x - gorgeX(z)), open = Math.max(smoothstep(30, 41, z), smoothstep(-34, -44, z));
    const half = 3.4 + n(z * 0.2, 3) * 1.2 + open * 1.5, rim = half + 5.6 + open * 15;
    const k = 1 - smoothstep(half, rim, g + (n(x * 0.35, z * 0.35) - 0.5) * 1.6 * (1 - open));
    const floor = -2.95 + n(x * 0.5, z * 0.5) * 0.4 + (g / half) ** 2 * 0.24 + Math.max(0, out - 2) * 0.08;
    return h + (floor - h) * k;
  });
  t.water = WATER;
  t.surface = (x, z) => (road.dist(x, z) < 3 ? 'gravel' : t.slope(x, z) > 0.85 ? 'concrete' : t.h(x, z) < -1.6 ? 'gravel' : 'dirt');
  ctx.wb.col.terrain = t;
  const wear = (x: number, z: number) => {
    let q = road.cover(x, z, 1.8);
    for (const p of paths) q = Math.max(q, p.cover(x, z, 1.3) * 0.95);
    for (const p of PADS) q = Math.max(q, (1 - rectDist(x, z, ...p.r) / 2.6) * 0.8);
    return Math.max(0, q);
  };
  const woods = (x: number, z: number) => smoothstep(0.52, 0.66, n(x * 0.045 + 30, z * 0.045 + 7));
  info.mapTint = (x, z) => {
    const w = wear(x, z);
    return w > 0.5 ? [116, 104, 82] : t.slope(x, z) > 0.9 ? [84, 84, 82] : woods(x, z) > 0.5 ? [44, 62, 36] : [66, 88, 46];
  };
  drawTerrain(decor, t, (x, z, h, s, w) => {
    const k = n(x * 0.3, z * 0.3);
    w[1] = Math.max(smoothstep(0.62, 0.9, s + (k - 0.5) * 0.3), smoothstep(-1.2, -2, h) * 0.55);
    w[0] = Math.min(1 - w[1], Math.max(0, wear(x, z) * 1.5 - k * 0.7));
    w[2] = Math.max(0, Math.min(1 - w[1] - w[0], woods(x, z) * 0.85));
  }, groundMaterial([
    { set: 'leafy_grass', color: 0xc4d69a, scale: 2.4 },
    { set: 'rocky_trail', color: 0xe6dccb, scale: 3 },
    { set: 'rock_face_03', color: 0xc6cfdc, scale: 6, bump: 1.3 },
    { set: 'forest_ground_04', color: 0xc8b8a0, scale: 2.6 },
  ], 0.6), 84);
  drawWater(decor, WATER, (x, z) => (Math.abs(z) > D + 8 ? t.fn(x, z) : t.h(x, z)), [-14, -D - 40, 14, D + 40], { deep: 0x1c4a48, shallow: 0x8fa89a, flow: (_x, z) => [Math.cos(z * 0.075) * 0.28, 1.35], step: 0.8 });

  bridges(ctx, t, info);
  hamlet(ctx, t, info);
  refuge(ctx, t, info);
  sawmill(ctx, t, info);
  cableCar(ctx, t, decor, info);
  gallery(ctx, t, info);
  lookout(ctx, info);
  layout(ctx, t, info);

  const clear = (x: number, z: number) => road.dist(x, z) > 5 && paths.every((p) => p.dist(x, z) > 2.4) && PADS.every((p) => rectDist(x, z, ...p.r) > 2.6);
  nature(ctx, t, info, clear, woods);
  meadow(decor, info, t, (x, z) => t.h(x, z) < -1.7 || ctx.wb.col.floorHeight(x, z, 0.1, t.h(x, z) + 9) > t.h(x, z) + 0.02, {
    density: (x, z) => (1 - wear(x, z) * 1.4) * (1 - woods(x, z) * 0.8) * (t.slope(x, z) > 0.6 ? 0 : 1) * smoothstep(0.2, 0.6, n(x * 0.13, z * 0.13)),
    flowers: (x, z) => smoothstep(0.55, 0.8, n(x * 0.08 + 60, z * 0.08)) * 0.5, count: 16000, tint: 0xd0dc9c, dry: 0xeadca4, height: 0.85,
  });
  bounds(ctx);
  mountainRing(decor, 14, { snow: 92, wood: [0.1, 0.16, 0.07], treeline: 52, rock: [0.36, 0.35, 0.34], height: 165, near: 122, low: 16 });
  return info;
}

function bounds(ctx: Ctx) {
  for (const [a, b, c, d] of [[-W - 2, -D - 2, -W, D + 2], [W, -D - 2, W + 2, D + 2], [-W - 2, -D - 2, W + 2, -D], [-W - 2, D, W + 2, D + 2]]) ctx.wb.collider(a, -10, b, c, 70, d);
}

function bridges(ctx: Ctx, t: Terrain, info: CityInfo) {
  archBridge(ctx, 'x', 8, -12.5, 14.5, 6, 3.95, 3.95, 0.5, -2.7, 2);
  ropeBridge(ctx, -13.3, 12.6, -22, 5.24, 5.45, 0.9);
  sandbags(ctx, -14.5, 5.8, 2.6, false, 4, 3.92);
  sandbags(ctx, 16.5, 10.2, 2.6, false, 4, 3.92);
  info.lamps.push(V(-12.7, 6.3, 4.6), V(14.7, 6.3, 11.4));
  for (const [x, z] of [[-13, 4.6], [15, 11.4]]) {
    const y = t.h(x, z);
    ctx.wb.solid('timber', x - 0.08, y - 0.5, z - 0.08, x + 0.08, 6.7, z + 0.08);
  }
}

function hamlet(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx;
  // two-storey farmhouse: stone below, timber above, balcony over the yard
  const A = { x0: -47, z0: -20, x1: -34, z1: -11 }, y = 4;
  wb.solid('fieldstone', A.x0 - 0.12, y - 2.6, A.z0 - 0.12, A.x1 + 0.12, y, A.z1 + 0.12);
  slab(ctx, 'timber', A.x0, A.z0, A.x1, A.z1, y + 0.06, 0.1);
  exteriorWalls(ctx, A, y, y + 2.9, 0.5, 'fieldstone', 'limewash', { s: [door(-42, 1.4, y), win(-45.6, 1.1, y), win(-38, 1.1, y)], n: [win(-44, 1, y), door(-37.4, 1.3, y)], w: [win(-16.4, 1.1, y)], e: [win(-18.4, 1.1, y), breach(-14.6, 1.7, y)] });
  partition(ctx, 'z', A.z0 + 0.5, A.z1 - 0.5, -39.6, y + 0.06, y + 2.75, [[-14.4, -13]], 'limewash');
  const st: Box2 = { x0: -46.4, z0: -18.8, x1: -45, z1: -14.5 };
  slab(ctx, 'timber', A.x0, A.z0, A.x1, A.z1, y + 2.9, 0.2, [st]);
  stairs(ctx, 'timber', -45.7, -19.4, 'z+', 1.35, y + 0.06, y + 2.9, 4.9, { style: 'cottage' });
  wb.solid('timber', st.x1, y + 2.9, st.z0, st.x1 + 0.08, y + 3.8, st.z1);
  exteriorWalls(ctx, A, y + 2.9, y + 5.6, 0.3, 'timber', 'timber', { s: [win(-45, 1.2, y + 2.9), door(-41.4, 1.3, y + 2.9), win(-37.6, 1.2, y + 2.9)], n: [win(-43, 1.2, y + 2.9), win(-37.6, 1.2, y + 2.9)], w: [win(-16.4, 1.1, y + 2.9)], e: [door(-15.4, 1.3, y + 2.9), win(-18.6, 1.1, y + 2.9)] });
  gableRoof(ctx, A, y + 5.6, 3, 'x', 'shingle', 'timber', 0.9);
  // balcony with stairs down to the yard
  slab(ctx, 'timber', A.x0, A.z1, A.x1 + 1.7, A.z1 + 1.5, y + 2.9, 0.14);
  slab(ctx, 'timber', A.x1, A.z0 + 3, A.x1 + 1.7, A.z1, y + 2.9, 0.14);
  for (let x = A.x0 + 0.1; x < A.x1 + 1.7; x += 3.6) wb.solid('timber', x, y - 0.5, A.z1 + 1.36, x + 0.14, y + 2.8, A.z1 + 1.5);
  const bal = (x0: number, z0: number, x1: number, z1: number) => {
    wb.visual('timber', x0 - 0.04, y + 3.8, z0 - 0.04, x1 + 0.04, y + 3.9, z1 + 0.04, false);
    const n = Math.round(Math.max(x1 - x0, z1 - z0) / 0.22);
    for (let i = 0; i <= n; i++) wb.visual('timber', x0 + ((x1 - x0) * i) / n - 0.03, y + 2.9, z0 + ((z1 - z0) * i) / n - 0.03, x0 + ((x1 - x0) * i) / n + 0.03, y + 3.82, z0 + ((z1 - z0) * i) / n + 0.03, false);
    wb.collider(x0 - 0.05, y + 2.9, z0 - 0.05, x1 + 0.05, y + 3.9, z1 + 0.05, 'wood').penetrable = true;
  };
  bal(A.x0, A.z1 + 1.45, A.x1 + 1.65, A.z1 + 1.45);
  bal(A.x1 + 1.65, A.z0 + 3, A.x1 + 1.65, A.z1 + 1.45);
  stairs(ctx, 'timber', A.x1 + 0.85, A.z0 - 2.3, 'z+', 1.3, y, y + 2.9, 5.3);
  prop(ctx, 'wooden_table_02', -42, y + 0.06, -17.4, 0, 1);
  prop(ctx, 'wooden_stool_01', -40.8, y + 0.06, -17, 0, 1);
  wb.solid('fieldstoneDark', -35.6, y, -19.4, -34.6, y + 2.7, -17.9);
  wb.visual('fieldstoneDark', -35.4, y + 5.6, -16.2, -34.6, y + 9.4, -15.2);
  info.smoke.push(V(-35, y + 9.6, -15.7));
  info.interiorLights.push(V(-43, y + 2.5, -15.5), V(-41, y + 5.3, -15.5));
  // small stone house
  alpineHouse(ctx, { x0: -29, z0: -31, x1: -20, z1: -23.4, y: 5, h: 2.8, wall: 'fieldstone', inner: 'limewash', roof: 'shingle', ridge: 'x', rise: 2.2, ceiling: true, ops: { s: [door(-26, 1.3, 5), win(-23, 1.1, 5)], n: [win(-27, 1, 5)], e: [door(-28.4, 1.3, 5)], w: [win(-28, 1.1, 5)] } });
  prop(ctx, 'wooden_table_02', -22.4, 5.06, -29.4, 1.57, 1);
  prop(ctx, 'old_military_crate', -27.2, 5.06, -30, 0.1, 1.2);
  info.interiorLights.push(V(-24.5, 7.5, -27));
  // barn: open both ends, hay loft
  const B = { x0: -33, z0: 21, x1: -21, z1: 31, y: 2.6 };
  alpineHouse(ctx, { ...B, h: 4.2, wall: 'timberGrey', roof: 'shingle', ridge: 'x', rise: 2.8, floor: 'gravel', t: 0.25, ops: { w: [hole(24.4, 27.6, 2.6, 5.8)], e: [hole(24.4, 27.6, 2.6, 5.8)], n: [win(-31, 1.2, 2.6), door(-26.6, 1.3, 2.6)], s: [win(-24.4, 1.2, 2.6)] } });
  slab(ctx, 'timberGrey', B.x0 + 0.25, B.z1 - 4, B.x1 - 0.25, B.z1 - 0.25, 5.1, 0.16);
  for (const x of [-30, -24]) wb.solid('timber', x - 0.1, 2.6, B.z1 - 4, x + 0.1, 5, B.z1 - 3.8);
  stairs(ctx, 'timberGrey', -27, B.z1 - 8.2, 'z+', 1.1, 2.66, 5.1, 4.2);
  for (const [x, z, h] of [[-31.6, 29.6, 5.1], [-30, 29.8, 5.1], [-22.4, 29.6, 5.1], [-31.8, 22.2, 2.66], [-22.6, 22.4, 2.66], [-22.6, 29.4, 2.66]]) bale(ctx, x, h, z, true);
  info.interiorLights.push(V(-27, 6.4, 25.5));
  // shepherd's hut
  alpineHouse(ctx, { x0: -51, z0: 21, x1: -45, z1: 27, y: 2.4, h: 2.6, wall: 'fieldstoneDark', roof: 'shingle', ridge: 'z', rise: 1.7, ops: { n: [door(-48.8, 1.3, 2.4)], e: [win(23.4, 1.1, 2.4)], w: [win(23.4, 1.1, 2.4)] } });
  // yard: wood, water trough, walls and fences
  logPile(ctx, t, -43.9, -10.56, 0.5, 2, 1.5, false, 0.085);
  logPile(ctx, t, -39.9, -10.56, 0.5, 2.3, 1.3, false, 0.085);
  wb.solid('fieldstoneDark', -37, 3.1, -5.4, -34.4, 4.2, -4.5);
  wb.visual('water', -36.8, 4.05, -5.25, -34.6, 4.12, -4.65, false);
  dryWall(ctx, t, [[-54, -12], [-54, -24], [-32, -25]], 1, 0.5, 'fieldstone', (x) => x > -47 && x < -44);
  dryWall(ctx, t, [[-40, 14], [-40, 34]], 0.9);
  railFence(ctx, t, [[-19, 12], [-18, 20], [-18, 31]], 1.05, (_x, z) => z > 23 && z < 26);
  railFence(ctx, t, [[-58, 13], [-44, 14]]);
  placeCar(ctx.brk.group, wb.col, -31, -1.6, 0.35, { color: 0x5a6a52, style: 'offroad', y: t.h(-31, -1.6) });
}

function refuge(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, y = 7, B = { x0: 26, z0: -28.5, x1: 40, z1: -18 };
  wb.solid('fieldstone', B.x0 - 0.15, y - 3, B.z0 - 0.15, B.x1 + 0.15, y, B.z1 + 0.15);
  slab(ctx, 'timber', B.x0, B.z0, B.x1, B.z1, y + 0.06, 0.1);
  exteriorWalls(ctx, B, y, y + 3, 0.5, 'fieldstone', 'timber', { s: [win(27.4, 1.3, y), door(31.6, 1.8, y), win(35.6, 1.3, y), win(37.8, 1.3, y)], w: [door(-24, 1.4, y), win(-27.4, 1.2, y)], n: [win(28, 1.2, y), door(37.6, 1.3, y)], e: [win(-26.6, 1.3, y), win(-22, 1.3, y)] });
  partition(ctx, 'x', B.x0 + 0.5, 36.4, -23.6, y + 0.06, y + 2.85, [[30, 31.6]], 'timber');
  const st: Box2 = { x0: 38, z0: -26.6, x1: 39.4, z1: -22.2 };
  slab(ctx, 'timber', B.x0, B.z0, B.x1, B.z1, y + 3, 0.2, [st]);
  stairs(ctx, 'timber', 38.7, -27.4, 'z+', 1.35, y + 0.06, y + 3, 5.2, { style: 'cottage' });
  wb.solid('timber', st.x0 - 0.08, y + 3, st.z0, st.x0, y + 3.9, st.z1);
  exteriorWalls(ctx, B, y + 3, y + 5.8, 0.3, 'timber', 'timber', { s: [win(27.6, 1.3, y + 3), win(31.4, 1.3, y + 3), door(35.4, 1.4, y + 3)], w: [win(-26.4, 1.2, y + 3), win(-21.6, 1.2, y + 3)], n: [win(29, 1.2, y + 3), win(33.6, 1.2, y + 3)], e: [win(-24.6, 1.2, y + 3)] });
  partition(ctx, 'z', B.z0 + 0.3, B.z1 - 0.3, 33.4, y + 3, y + 5.8, [[-24.4, -23]], 'timber');
  gableRoof(ctx, B, y + 5.8, 3.4, 'x', 'shingle', 'timber', 1);
  // terrace on the valley side with benches, on stone piers
  slab(ctx, 'timberGrey', 26, -18, 41.5, -14.4, y + 0.06, 0.2);
  for (let x = 26.4; x < 41; x += 3.7) wb.solid('fieldstone', x, y - 3, -14.9, x + 0.5, y - 0.1, -14.4);
  for (const [a, b] of [[26, 31], [33.6, 41.5]]) railing(ctx, a, -14.45, b, -14.45, y + 0.06, 1);
  stairs(ctx, 'fieldstone', 32.3, -14.4 + HUT.run, 'z-', 2.4, HUT.y, y + 0.06, HUT.run);
  slab(ctx, 'timber', 32, B.z1, 40, B.z1 + 1.5, y + 3, 0.14);
  railing(ctx, 32, B.z1 + 1.45, 40, B.z1 + 1.45, y + 3, 1);
  prop(ctx, 'wooden_picnic_table', 28.6, y + 0.06, -16.3, 0, 1);
  prop(ctx, 'wooden_picnic_table', 37.8, y + 0.06, -16.3, 0, 1);
  for (const [x, z, h] of [[29, -26.4, 0.06], [28.6, -20.8, 0.06], [29.6, -23, 3]]) {
    prop(ctx, 'wooden_table_02', x, y + h, z, 0, 1);
    prop(ctx, 'wooden_stool_01', x + 1.2, y + h, z, 0, 1);
  }
  // bunks upstairs, a counter downstairs
  for (const z of [-27.4, -20]) for (const k of [0.4, 1.5]) wb.solid('timber', 35, y + 3 + k - 0.08, z - 0.45, 37, y + 3 + k + 0.12, z + 0.45);
  for (const z of [-27.4, -20]) for (const x of [35, 36.92]) for (const s of [-1, 1]) wb.visual('timber', x, y + 3, z + s * 0.45 - 0.04, x + 0.08, y + 5, z + s * 0.45 + 0.04, false);
  wb.solid('timber', 34.4, y, -21.8, 35, y + 1.1, -18.8);
  wb.solid('fieldstoneDark', 26.5, y, -20, 27.4, y + 2.9, -18.6);
  wb.visual('fieldstoneDark', 26.7, y + 6, -22.2, 27.6, y + 10, -21.2);
  info.smoke.push(V(27.1, y + 10.2, -21.7));
  info.interiorLights.push(V(31, y + 2.6, -21), V(31, y + 2.6, -26), V(30, y + 5.4, -23.4));
  info.lamps.push(V(32.5, y + 2.7, -17.4));
  logPile(ctx, t, 25.5, -25.75, 0.5, 2, 1.45, true, 0.085);
}

function sawmill(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, y = 2.8, B = { x0: 20, z0: 21, x1: 35, z1: 30 };
  slab(ctx, 'floorConcrete', B.x0 - 0.4, B.z0 - 0.4, B.x1 + 0.4, B.z1 + 0.4, y + 0.08, 0.8);
  for (let x = B.x0; x <= B.x1; x += 5) for (const z of [B.z0, B.z1]) wb.solid('timber', x - 0.15, y, z - 0.15, x + 0.15, y + 4, z + 0.15);
  wb.solid('timberGrey', B.x0 + 0.15, y, B.z1 - 0.1, B.x1, y + 2.6, B.z1 + 0.1);
  wb.solid('timberGrey', B.x0 - 0.1, y, B.z0 + 0.1, B.x0 + 0.1, y + 1.2, B.z0 + 5);
  gableRoof(ctx, B, y + 4, 2, 'x', 'corrugated', 'timberGrey', 0.8);
  // saw bench with its blade, stacks of planks, logs outside
  wb.solid('paintedMetal', 23.4, y, 25.2, 31, y + 0.85, 26.4, 'metal');
  const blade = new THREE.CylinderGeometry(0.62, 0.62, 0.02, 40);
  blade.rotateX(Math.PI / 2);
  blade.translate(27, y + 1, 25.8);
  wb.mb.add('rail', blade);
  wb.visual('timber', 23.6, y + 0.87, 25.9, 26.5, y + 1.05, 26.3);
  for (const [x, z, h] of [[33, 27.6, 1.3], [33, 23.4, 0.9], [21.8, 28.4, 1]]) for (let i = 0; i < h / 0.15; i++) wb.visual(i % 2 ? 'timber' : 'timberGrey', x - 1.2, y + 0.08 + i * 0.15, z - 0.7, x + 1.2, y + 0.19 + i * 0.15, z + 0.7);
  for (const [x, z, h] of [[33, 27.6, 1.3], [33, 23.4, 0.9], [21.8, 28.4, 1]]) wb.collider(x - 1.2, y, z - 0.7, x + 1.2, y + h, z + 0.7, 'wood');
  logPile(ctx, t, 38.6, 24, 4.6, 3, 1.5, false, 0.22);
  logPile(ctx, t, 43, 24.6, 4.8, 2.7, 1.3, false, 0.21);
  logPile(ctx, t, 29.4, 34, 4.2, 2.4, 1.2, true, 0.2);
  armyTruck(ctx.brk.group, 38.2, y, 30.6, 0);
  wb.collider(36.95, y - 0.3, 27, 39.45, y + 2.6, 34.2, 'metal');
  info.interiorLights.push(V(27.5, y + 3.6, 25.5));
  info.lamps.push(V(20, y + 3.8, 20.6));
}

function cableCar(ctx: Ctx, t: Terrain, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx, y = 9, B = { x0: 47, z0: -43, x1: 57, z1: -34 };
  wb.solid('concrete', B.x0 - 0.2, y - 3, B.z0 - 0.2, B.x1 + 0.2, y, B.z1 + 0.2);
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, y + 0.06, 0.1);
  exteriorWalls(ctx, B, y, y + 4.6, 0.35, 'concretePale', 'concretePale', { s: [door(48.6, 1.6, y), win(52, 3.4, y, 1, 1.6)], w: [hole(-41.6, -36.4, y, y + 4)], n: [win(49, 2.4, y), win(53.4, 2.4, y)], e: [win(-39.4, 2, y), breach(-36.6, 1.8, y)] });
  wb.solid('corrugatedRed', B.x0 - 1.6, y + 4.6, B.z0 - 0.5, B.x1 + 0.5, y + 4.95, B.z1 + 0.5, 'metal');
  // drive wheel and motor
  const w = new THREE.TorusGeometry(1.5, 0.12, 8, 30);
  w.rotateX(Math.PI / 2);
  w.translate(53.6, y + 3.7, -39);
  wb.mb.add('paintedMetal', w);
  wb.solid('paintedMetal', 52.6, y, -40, 54.6, y + 1.5, -38, 'metal');
  wb.visual('darkMetal', 53.5, y + 1.5, -39.1, 53.7, y + 4.5, -38.9, false);
  for (const s of [-1, 1]) wb.solid('floorDamaged', 47.4, y, -39 + s * 2.6 - 0.6, 50.6, y + 0.5, -39 + s * 2.6 + 0.6);
  // the car itself hangs in the station, another one stands still out over the slope
  const gondola = (x: number, h: number, z: number, solid: boolean) => {
    const L = 1.5, H = 2, Q = 0.95;
    wb.visual('corrugatedRed', x - L, h, z - Q, x + L, h + 0.75, z + Q);
    wb.visual('corrugatedRed', x - L, h + H - 0.16, z - Q, x + L, h + H, z + Q);
    for (const a of [-L, L - 0.09]) for (const b of [-Q, Q - 0.09]) wb.visual('darkMetal', x + a, h, z + b, x + a + 0.09, h + H, z + b + 0.09, false);
    wb.visual('darkMetal', x - 0.06, h + H, z - 0.06, x + 0.06, h + H + 1.3, z + 0.06, false);
    if (solid) {
      wb.collider(x - L, h, z - Q, x + L, h + 0.75, z + Q, 'metal');
      wb.collider(x - L, h + H - 0.16, z - Q, x + L, h + H, z + Q, 'metal');
    }
  };
  gondola(49.2, y + 0.4, -39, true);
  const p = V(-6, 19, -58);
  gondola(20, 15.7, -48.6, false);
  for (const s of [-0.5, 0.5]) {
    cable(decor, V(53, y + 3.7, -39 + s * 2.8), V(47, y + 3.7, -39 + s * 2), 0.02);
    cable(decor, V(47, y + 3.7, -39 + s * 2), V(p.x, p.y, p.z + s * 2), 1.4);
    cable(decor, V(p.x, p.y, p.z + s * 2), V(-110, 52, -120 + s * 2), 5);
  }
  const g0 = t.fn(p.x, p.z);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.CylinderGeometry(0.09, 0.14, p.y - g0 + 2, 6), k = 1.3 / (p.y - g0);
    leg.applyMatrix4(new THREE.Matrix4().makeRotationZ(a * k)).applyMatrix4(new THREE.Matrix4().makeRotationX(-b * k));
    leg.translate(p.x + a * 0.8, (p.y + g0) / 2 - 1, p.z + b * 0.8);
    wb.mb.add('paintedMetal', leg);
  }
  wb.visual('paintedMetal', p.x - 0.5, p.y - 0.2, p.z - 1.6, p.x + 0.5, p.y + 0.1, p.z + 1.6);
  info.interiorLights.push(V(51, y + 4.2, -39));
  info.lamps.push(V(49.4, y + 3.4, -33.4));
}

/** Avalanche gallery over the eastern road: a concrete roof on pillars, back wall against the slope. */
function gallery(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, x0 = 38, x1 = 53, z0 = 0.4, z1 = 9.8;
  const R = 8;
  for (let i = 0; i < 5; i++) {
    const a = x0 + ((x1 - x0) * i) / 5, b = x0 + ((x1 - x0) * (i + 1)) / 5;
    wb.solid('concreteDark', a, 1.5, z0 - 0.6, b, R, z0);
    // roof slopes with the hillside
    wb.solid('concrete', a, R, z0 - 1, b, R + 0.5, z1 + 0.5);
  }
  for (let x = x0 + 0.4; x <= x1; x += 3.55) wb.solid('concrete', x - 0.35, 1.5, z1 - 0.5, x + 0.35, R, z1 + 0.2);
  wb.solid('concrete', x0, R + 0.5, z1 + 0.2, x1, R + 1.1, z1 + 0.5);
  // way up to the roof from the slope behind
  const y = t.h(46, -4);
  stairs(ctx, 'concrete', 46, -0.6 - 6.4, 'z+', 2, Math.min(y, 5.4) - 0.3, R + 0.5, 6.4, { style: 'broken' });
  for (const x of [41, 50]) info.interiorLights.push(V(x, R - 0.3, 5));
  sandbags(ctx, 39.6, 7.6, 3, false, 4, t.h(39.6, 7.6));
  placeCar(ctx.brk.group, wb.col, 47, 3.2, 1.35, { color: 0x8a3428, style: 'wagon', y: t.h(47, 3.2) });
}

function lookout(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx, x = -23, z = -41, y = 5.9, Y = y + 4.6;
  for (const a of [-1.5, 1.5]) for (const b of [-1.5, 1.5]) wb.solid('timber', x + a - 0.14, y - 2, z + b - 0.14, x + a + 0.14, Y + 2.7, z + b + 0.14);
  slab(ctx, 'timberGrey', x - 2, z - 2, x + 2, z + 2, Y, 0.2);
  for (const s of [-1, 1]) {
    wb.solid('timberGrey', x - 2, Y, z + s * 1.95 - 0.05, x + 2, Y + 1, z + s * 1.95 + 0.05);
    if (s < 0) wb.solid('timberGrey', x + 1.9, Y, z - 2, x + 2, Y + 1, z + 2);
    else wb.solid('timberGrey', x - 2, Y, z - 2, x - 1.9, Y + 1, z + 0.4);
  }
  gableRoof(ctx, { x0: x - 1.7, z0: z - 1.7, x1: x + 1.7, z1: z + 1.7 }, Y + 2.6, 1.1, 'x', 'shingle', 'timberGrey', 0.5);
  stairs(ctx, 'timberGrey', x - 7.4, z + 1.2, 'x+', 1.1, y, Y, 5.4);
  info.lamps.push(V(x, Y + 2.3, z));
}

function nature(ctx: Ctx, t: Terrain, info: CityInfo, clear: (x: number, z: number) => boolean, woods: (x: number, z: number) => number) {
  const r = new Rng(909), col = ctx.wb.col, away = [...info.spawns.blue, ...info.spawns.red, ...info.objectives.dom, ...info.objectives.sites, ...info.objectives.buy, ...info.poi];
  const free = (x: number, z: number, q: number) => clear(x, z) && t.slope(x, z) < 0.95 && t.h(x, z) > -1 && away.every((p) => Math.hypot(p.x - x, p.z - z) > 2.4) && col.floorHeight(x, z, q, t.h(x, z) + 7) < t.h(x, z) + 0.1;
  const put: [number, number][] = [];
  for (let i = 0; i < 1400 && put.length < 96; i++) {
    const x = r.range(-W + 1, W - 1), z = r.range(-D + 1, D - 1);
    if (r.next() > 0.08 + woods(x, z) || !free(x, z, 0.8) || put.some(([a, b]) => Math.hypot(a - x, b - z) < 3)) continue;
    put.push([x, z]);
    spruce(ctx, t, x, z, r.range(0.9, 1.7), r);
  }
  const ring = (d0: number, d1: number) => {
    const a = r.range(0, 6.283), k = 1 / Math.max(Math.abs(Math.cos(a)) / W, Math.abs(Math.sin(a)) / D) + r.range(d0, d1);
    return [Math.cos(a) * k, Math.sin(a) * k] as const;
  };
  for (let i = 0; i < 90; i++) {
    const [x, z] = ring(0.5, 13);
    if (Math.abs(x) > 60 && Math.abs(z - 3) < 6) continue;
    if (Math.abs(x - gorgeX(z)) < 9 && Math.abs(z) > 45) continue;
    const y = t.fn(x, z), s = r.range(1.2, 2.1);
    if (x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1) spruce(ctx, t, x, z, s, r, false);
    else farPine(ctx, x, z, s, r, y - 0.3, 0);
  }
  for (let i = 0; i < 620; i++) {
    const [x, z] = ring(9, 74);
    if (Math.abs(x) > 60 && Math.abs(z - 3) < 7) continue;
    if (Math.abs(x - gorgeX(z)) < 8) continue;
    farPine(ctx, x, z, r.range(1.3, 2.5), r, t.fn(x, z) - 0.4, 0);
  }
  // boulders as cover, more of them in the gorge
  const B = ['namaqualand_boulder_02', 'namaqualand_boulder_05'] as const;
  for (const [x, z, s] of [[-8, -8, 3], [9.6, -7, 3.2], [-14, 19, 3.4], [15, 15, 3], [-55, -30, 3.6], [-36, 9.5, 2.8], [20, -5, 3.2], [22, 10.6, 2.8], [52, 16, 3.4], [48, -16, 3.6], [-24, -44, 3], [12, 28, 3], [34, 42, 3.2], [-48, 38, 3.4], [56, -20, 2.8], [30, -40, 3], [-8, 30, 2.6]]) rock(ctx, t, B[r.int(0, 1)], x, z, s, r.range(0, 6));
  for (let i = 0; i < 46; i++) {
    const z = r.range(-46, 46), x = gorgeX(z) + r.range(-4.4, 4.4);
    rock(ctx, t, B[r.int(0, 1)], x, z, r.range(0.7, 1.9), r.range(0, 6), Math.abs(z) < 34);
  }
  for (let i = 0; i < 70; i++) {
    const x = r.range(-62, 62), z = r.range(-46, 46);
    if (t.slope(x, z) > 0.7 && clear(x, z)) rock(ctx, t, B[r.int(0, 1)], x, z, r.range(0.6, 1.5), r.range(0, 6), false);
  }
  let k = 0;
  for (const [x, z] of put) {
    if (k++ % 2) continue;
    for (let j = 0; j < 2; j++) sprig(ctx, t, 'fern_02', x + r.range(-1.6, 1.6), z + r.range(-1.6, 1.6), r.range(0.8, 1.3), r.range(0, 6));
  }
  for (const [x, z] of [[-20, 13.6], [18, -14], [44, 14], [-52, -5]]) if (free(x, z, 0.5)) prop(ctx, 'tree_stump_01', x, t.h(x, z) - 0.05, z, r.range(0, 6), 1.2);
  prop(ctx, 'dead_tree_trunk_02', -8.4, t.h(-8.4, 27) - 0.1, 27, 0.1, 1);
  prop(ctx, 'dead_tree_trunk_02', 46, t.h(46, 20) - 0.12, 20, 0.05, 1);
}

function layout(ctx: Ctx, t: Terrain, info: CityInfo) {
  const P = (x: number, z: number, y?: number) => V(x, (y ?? t.h(x, z)) + 0.02, z);
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(P(-61 + (i % 2) * 2, -10 + i * 2.4));
    info.spawns.red.push(P(61.6 - (i % 2) * 2, -10 + i * 2.4));
  }
  info.spawns.blue.push(P(-58, -20), P(-57, 32));
  info.spawns.red.push(P(58, -14), P(56, 28));
  info.objectives.dom.push(P(-42, -14, 4.06), P(1, 8, 4.45), P(28, 28, 2.88));
  info.objectives.sites.push(P(30, -21.6, 7.06), P(-29.6, 25.8, 2.66));
  info.objectives.buy.push(P(-56, 2), P(56.6, 1), P(-24, -26, 5.06), P(30, -25.6, 7.06), P(29, 23, 2.88), P(-25, 25, 2.66), P(51, -36, 9.06), P(-23, -41, 10.5));
  info.poi.push(
    P(-46, 1), P(-26, 4), P(-14, 9.6, 3.95), P(1, 8, 4.45), P(16, 6.4), P(30, 2), P(45, 6), P(-38, -7.4), P(-42, -13, 6.9), P(-42, -14, 4.06), P(-16, -21.6), P(1.4, -22, 4.45), P(20, -21), P(32, -16, 7.06),
    P(29, -25, 10), P(51, -36, 9.06), P(44, -20), P(28, 28, 2.88), P(37, 17), P(14, 38.4), P(1, 41), P(-15, 37), P(-29.6, 25.8, 2.66), P(-46, 32), P(0, -44), P(-20, -35), P(21, -36), P(-23, -41, 10.5), P(1, 0), P(45, 8, 8.5),
  );
  sandbags(ctx, -52.4, 7.6, 4, false, 3, t.h(-52.4, 7.6));
  sandbags(ctx, 55.4, -3, 4, false, 3, t.h(55.4, -3));
  sandbags(ctx, -22, 2, 4, false, 3, t.h(-22, 2));
  sandbags(ctx, 24, 1, 4, false, 3, t.h(24, 1));
  for (const [x, z, a] of [[-54, -4, 0.3], [57, 9, 1.2], [24, -13, 0.4], [-32, 12, 0.8]]) {
    const [px, pz] = levelSpot(t, x, z);
    prop(ctx, 'old_military_crate', px, t.h(px, pz) - 0.03, pz, a, 1.35);
  }
  for (const [x, z] of [[33, 13], [-20, -12]]) {
    const [px, pz] = levelSpot(t, x, z);
    prop(ctx, 'wooden_crate_01', px, t.h(px, pz) - 0.05, pz, 0.4, 1.5);
  }
}
