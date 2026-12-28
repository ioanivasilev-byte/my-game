import * as THREE from 'three';
import type { Ctx } from './Structures';
import { slab, stairs } from './Structures';
import { exteriorWalls, partition, win, door, breach, boardedDoor } from './Layout';
import type { CityInfo } from './CityMap';
import { prop, sandbags, rubble, bench, cable } from './Props';
import { placeCar } from './Vehicles';
import { mountainRing } from './Scenery';
import { Terrain, drawTerrain, drawWater, groundMaterial, noise2, rectDist } from './Terrain';
import { archWall, arcade, battlements, battlementsRound, carvedDoor, Cloth, courtHouse, house, lantern, rug, spices, stall } from './Moorish';
import { blow, palm, rock, scrub } from './Nature';
import { Rng, smoothstep } from '../core/math';
import { trs } from './Instancer';
import { once } from './Scenery';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const W = 62, D = 52;
const POND = { x: 2, z: 37, r: 6.5 };

/**
 * MEDINA — old town at the edge of the desert.
 * Centre: the souk square with its fountain. West: a covered market street between the riad (north) and the
 * dye works (south). East: the kasbah (north) and the caravanserai (south). South: the oasis. Roofs are linked
 * by planks; dunes and snow-capped mountains beyond the walls.
 */
export function buildMedina(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] }, objectives: { dom: [], sites: [], buy: [] }, poi: [], lamps: [], fires: [], interiorLights: [], smoke: [],
    bounds: { minX: -W, maxX: W, minZ: -D, maxZ: D },
    haze: 0.75,
    mapTint: (x, z) => (Math.abs(x) < 50 && Math.abs(z) < 49 ? [92, 80, 62] : [118, 98, 68]),
    animate: (t) => blow(t),
  };
  const land = ground(ctx, decor, info);
  const cloth = new Cloth();
  square(ctx, cloth, info);
  soukStreet(ctx, cloth, info);
  riad(ctx, cloth, info);
  dyeWorks(ctx, cloth, decor, info);
  kasbah(ctx, cloth, info);
  caravanserai(ctx, cloth, info);
  northQuarter(ctx, cloth, decor, info);
  oasis(ctx, land, info);
  townWalls(ctx);
  outside(ctx, decor, land);
  layout(ctx, info);
  cloth.build(decor);
  return info;
}

function ground(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const n = noise2(21);
  const dune = (x: number, z: number) => {
    // long crests across the wind, steep on the lee side
    const u = (x * 0.8 + z * 0.6 + n(x * 0.02, z * 0.02) * 40) / 34, f = u - Math.floor(u);
    return (f < 0.72 ? smoothstep(0, 1, f / 0.72) : 1 - smoothstep(0, 1, (f - 0.72) / 0.28)) * (3 + n(x * 0.013 + 9, z * 0.013) * 7) + n(x * 0.05, z * 0.05) * 1.2;
  };
  const t = new Terrain(info.bounds, (x, z) => {
    const out = rectDist(x, z, -W + 6, -D + 1, W - 6, D - 1), p = Math.hypot(x - POND.x, (z - POND.z) * 1.25) + n(x * 0.3, z * 0.3) * 1.4;
    let h = n(x * 0.12, z * 0.12) * 0.08 - 0.04;
    h += dune(x, z) * smoothstep(0, 46, out) * 1.1 + Math.min(1.1, out * 0.12) * n(x * 0.09 + 5, z * 0.09);
    if (p < POND.r) h -= smoothstep(0, 1, 1 - p / POND.r) * 1.3;
    return h;
  });
  t.water = -0.22;
  t.surface = (x, z) => (Math.abs(x) < 13 && Math.abs(z) < 13 ? 'tile' : 'dirt');
  ctx.wb.col.terrain = t;
  const paved = (x: number, z: number) => Math.max(0, 1 - rectDist(x, z, -45, -5, 47, 5) / 2.5, 1 - rectDist(x, z, -13, -13, 13, 13) / 2);
  drawTerrain(decor, t, (x, z, _h, s, w) => {
    const k = n(x * 0.21, z * 0.21), q = paved(x, z);
    w[2] = Math.min(1, Math.max(0, q * 1.5 - k * 0.9));
    w[0] = Math.max(smoothstep(2, 12, rectDist(x, z, -W + 6, -D, W - 6, D)), (1 - q) * smoothstep(0.55, 0.8, k) * 0.8) * (1 - w[2]);
    w[1] = s > 0.9 ? 0.2 : 0;
  }, groundMaterial([
    { set: 'sandy_gravel_02', color: 0xffe0c0, scale: 2.6 },
    { set: 'dense_sand', color: 0xffc890, scale: 3.4, bump: 0.8 },
    { set: 'rock_face_03', color: 0xe8b890, scale: 5 },
    { set: 'concrete_pavers_02', color: 0xffe8d0, scale: 2.4, rough: 0.85 },
  ], 0.7), 78);
  drawWater(decor, -0.22, (x, z) => t.h(x, z), [POND.x - 9, POND.z - 8, POND.x + 9, POND.z + 8], { deep: 0x12362f, shallow: 0x6f8a62, step: 0.5 });
  return t;
}

/** The souk square: tiled star fountain, stalls under striped awnings and arcades along two sides. */
function square(ctx: Ctx, cloth: Cloth, info: CityInfo) {
  const { wb } = ctx;
  // fountain: octagonal basin, column and bowls
  const ring = (r0: number, r1: number, y0: number, y1: number, m: string) => {
    const s = new THREE.Shape(), h = new THREE.Path();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r1, Math.sin(a) * r1);
      h[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r0, Math.sin(a) * r0);
    }
    s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y0, 0);
    wb.mb.add(m, g);
  };
  ring(2.35, 2.75, -0.1, 0.62, 'zellige');
  ring(2.25, 2.9, 0.62, 0.72, 'clayPale');
  const disc = new THREE.CircleGeometry(2.45, 8, Math.PI / 8);
  disc.rotateX(-Math.PI / 2);
  disc.translate(0, 0.5, 0);
  wb.mb.add('water', disc, { castShadow: false });
  const bowl = new THREE.LatheGeometry([[0.34, 0.1], [0.2, 0.3], [0.16, 0.9], [0.24, 1.2], [0.95, 1.42], [1, 1.52], [0.9, 1.5], [0.16, 1.4], [0.12, 1.9], [0.2, 2], [0.5, 2.14], [0.46, 2.18], [0.06, 2.1], [0.02, 2.4]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
  wb.mb.add('clayPale', bowl);
  for (const k of [1, 0.72]) wb.collider(-2.75 * k, -0.1, -2.75 * (1.72 - k), 2.75 * k, 0.72, 2.75 * (1.72 - k), 'tile');
  wb.collider(-0.25, 0, -0.25, 0.25, 2.3, 0.25);
  wb.collider(-0.85, 1.25, -0.85, 0.85, 1.52, 0.85);
  const S = (x: number, z: number, ax: boolean, c: number[], g: 'spice' | 'fruit' | 'pots' | 'rugs') => stall(ctx, cloth, x, z, ax, c, g);
  const red = [0xb8281e, 0xf0e4cc], blue = [0x2c5f9a, 0xf0e4cc], och = [0xd88a22, 0xf4e6c8], grn = [0x3f7a4a, 0xf0e4cc], all = [0xb8281e, 0xd88a22, 0x2c5f9a];
  S(-8.5, -7, true, red, 'spice');
  S(-8.2, 7.2, true, och, 'fruit');
  S(8.4, -7.4, true, blue, 'pots');
  S(8.6, 7, true, all, 'rugs');
  S(-1.2, -9.4, true, grn, 'fruit');
  S(2, 9.8, true, red, 'pots');
  // north arcade under the tea house, with its own roof
  for (const [z, s] of [[-13.6, 1], [13.6, -1]] as const) {
    archWall(ctx, { axis: 'x', a0: -13, a1: 15, c: z, y0: 0, y1: 3.7, t: 0.5, m: 'clayPale', arches: arcade(-13, 15, 7, 0.75, 0, 3.05, 'zellige') });
    slab(ctx, 'claySmooth', -13, Math.min(z - 0.25, z - s * 3.4), 15, Math.max(z + 0.25, z - s * 3.4), 3.7, 0.25);
    battlements(ctx, 'clayPale', -13, z + s * 0.1, 15, z + s * 0.1, 3.7, 0.26, 0.55);
    for (let x = -10; x < 14; x += 4) lantern(ctx, x, 3.45, z - s * 1.6);
  }
  for (const [x, z] of [[-11.5, -11.4], [12.6, 11.4], [-11.8, 11.2], [12.4, -11]]) prop(ctx, 'planter_pot_clay', x, 0, z, 0.4, 2.2);
  info.lamps.push(V(-6, 3.2, -15.2), V(6, 3.2, 15.2), V(5.2, 3.3, 4.8), V(-5.4, 3.3, -4.6));
}

/** Covered market street west of the square: open-fronted shops both sides, awnings and lattice overhead. */
function soukStreet(ctx: Ctx, cloth: Cloth, info: CityInfo) {
  const { wb, rng } = ctx;
  for (const s of [-1, 1] as const) {
    const zf = s * 5.6, zb = s * 11.2, z0 = Math.min(zf, zb), z1 = Math.max(zf, zb), x0 = -43, x1 = -15, n = 6, bay = (x1 - x0) / n;
    slab(ctx, 'terracotta', x0, z0, x1, z1, 0.14, 0.4);
    archWall(ctx, { axis: 'x', a0: x0, a1: x1, c: zf - s * -0.2, y0: 0, y1: 3.8, t: 0.4, m: 'clay', inMat: 'clayIn', outSide: (-s) as 1 | -1, arches: arcade(x0, x1, n, 0.9, 0.14, 3, 'zellige') });
    archWall(ctx, { axis: 'x', a0: x0, a1: x1, c: zb - s * 0.2, y0: 0, y1: 3.8, t: 0.4, m: 'clayRed', inMat: 'clayIn', outSide: s, arches: [1, 4].map((i) => ({ from: x0 + bay * (i + 0.5) - 0.8, to: x0 + bay * (i + 0.5) + 0.8, bottom: 0.14, crown: 2.7, trim: 'clayPale' })) });
    for (let i = 0; i <= n; i++) {
      const x = x0 + (i === 0 ? 0.2 : i === n ? bay * n - 0.2 : bay * i), pass = i === 2 || i === 4;
      if (pass) archWall(ctx, { axis: 'z', a0: z0 + 0.4, a1: z1 - 0.4, c: x, y0: 0.14, y1: 3.6, t: 0.3, m: 'clayIn', arches: [{ from: s * 8.4 - 0.7, to: s * 8.4 + 0.7, bottom: 0.14, crown: 2.6 }] });
      else wb.solid('clayIn', x - 0.15, 0, z0 + 0.4, x + 0.15, 3.6, z1 - 0.4);
    }
    slab(ctx, 'claySmooth', x0, z0, x1, z1, 3.8, 0.25);
    battlementsRound(ctx, 'clay', { x0, z0, x1, z1 }, 3.8, 0.5);
    // what each shop sells
    for (let i = 0; i < n; i++) {
      const cx = x0 + bay * (i + 0.5), back = zb - s * 0.62;
      lantern(ctx, cx, 3.55, s * 8.4);
      const k = (i + (s > 0 ? 2 : 0)) % 4;
      if (i === 1 || i === 4) {
        rug(ctx, i % 4, cx - 1.7, 1.75, zb - s * 0.42, s > 0 ? Math.PI : 0, 1.1, 2.2, true);
        continue;
      }
      if (k === 0) {
        wb.solid('cedar', cx - 1.7, 0.14, Math.min(back, back - s * 0.5), cx + 1.7, 1.0, Math.max(back, back - s * 0.5));
        wb.visual('cedar', cx - 1.7, 1.7, Math.min(zb - s * 0.35, back - s * 0.34), cx + 1.7, 1.76, Math.max(zb - s * 0.35, back - s * 0.34), false);
        for (let j = 0; j < 7; j++) for (const y of [1.0, 1.76]) prop(ctx, rng.pick(['ceramic_vase_01', 'ceramic_vase_03', 'brass_pot_01', 'antique_ceramic_vase_01'] as const), cx - 1.5 + j * 0.5, y, back - s * 0.18, rng.range(0, 6), rng.range(0.7, 0.95), false);
      } else if (k === 1) {
        for (let j = 0; j < 3; j++) rug(ctx, (i + j) % 4, cx - 1.3 + j * 1.3, 1.75, zb - s * 0.42, s > 0 ? Math.PI : 0, 1.15, 2.4, true);
        wb.solid('clayBlue', cx - 1.5, 0.14, Math.min(back, back - s * 0.7), cx + 1.5, 0.75, Math.max(back, back - s * 0.7), 'dirt');
        rug(ctx, i % 4, cx, 0.76, back - s * 0.35, Math.PI / 2, 0.7, 3);
      } else if (k === 2) {
        spices(ctx, cx, 0.14, back - s * 0.3, 6, true);
        spices(ctx, cx, 0.14, s * 7, 4, true);
      } else {
        for (let j = 0; j < 4; j++) prop(ctx, 'wicker_basket_01', cx - 1.3 + j * 0.85, 0.14, back - s * 0.25, rng.range(0, 6), 1.1, false);
        prop(ctx, 'wooden_table_02', cx, 0.14, s * 8.2, 0, 1);
        prop(ctx, 'wooden_stool_01', cx + 1.2, 0.14, s * 7.4, 0.5, 1);
      }
    }
    info.interiorLights.push(V(-33, 3.1, s * 8.4), V(-20, 3.1, s * 8.4));
  }
  // sheets of cloth and reed mats across the street, high enough to walk the roofs beside them
  const C = [[0xc23a24, 0xf0e4cc], [0xe0a030, 0xf4e6c8], [0x2f6aa8, 0xeadfc8], [0xb0522c, 0xe8c890], [0x4a8a5a, 0xf0e4cc]];
  for (let i = 0; i < 8; i++) {
    const x = -41.5 + i * 3.5, y = 3.95 + (i % 3) * 0.14;
    cloth.add(V(x, y, -5.7), V(x + 2.7, y + 0.1, -5.7), V(x + 2.7, y, 5.7), V(x, y + 0.12, 5.7), 0.75, C[i % C.length], 4);
  }
  for (const x of [-38, -29.5, -20.5]) {
    wb.visual('cedar', x - 0.07, 3.72, -5.8, x + 0.07, 3.86, 5.8, false);
    lantern(ctx, x, 3.72, 0, 0.9);
    info.lamps.push(V(x, 2.9, 0));
  }
  stall(ctx, cloth, -34, -1.6, true, [0xd88a22, 0xf4e6c8], 'fruit');
  stall(ctx, cloth, -24.5, 1.8, true, [0x2c5f9a, 0xf0e4cc], 'spice');
}

const PAINT = [0x2c5f9a, 0xb8281e, 0xd88a22, 0xe8dcc0, 0x3f7a4a, 0x8a3a6a];

/** North-west: two-storey riad with a tiled pool in its courtyard. */
function riad(ctx: Ctx, cloth: Cloth, info: CityInfo) {
  const { wb } = ctx;
  const { yard: Y, roof } = courtHouse(ctx, {
    x0: -43, z0: -39, x1: -18, z1: -14.4, storeys: 2, m: 'clay', wing: 6.6, arches: 3, floor: 'terracotta', yard: 'zellige',
    gates: [['s', -34], ['e', -20], ['n', -26], ['w', -33]],
    windows: { n: [-39, -33], s: [-39, -27, -22], w: [-18, -26], e: [-35, -27.6] },
  }, info);
  const cx = (Y.x0 + Y.x1) / 2, cz = (Y.z0 + Y.z1) / 2;
  for (const [a, b, c, d] of [[-1.9, -1.3, 1.9, -1.05], [-1.9, 1.05, 1.9, 1.3], [-1.9, -1.05, -1.65, 1.05], [1.65, -1.05, 1.9, 1.05]]) wb.solid('zellige', cx + a, 0.12, cz + b, cx + c, 0.55, cz + d);
  wb.visual('water', cx - 1.65, 0.3, cz - 1.05, cx + 1.65, 0.42, cz + 1.05, false);
  for (const [a, b] of [[-3.6, -3.6], [3.6, 3.6], [-3.6, 3.6], [3.6, -3.6]]) {
    prop(ctx, 'planter_pot_clay', cx + a, 0.12, cz + b, 0, 2.6);
    palm(ctx, cx + a, 0.6, cz + b, 1.7, false);
  }
  // furnishings: rugs, low tables, cushions, pottery
  for (const [x, z, k, r] of [[-39.6, -35.8, 0, 0], [-21.5, -35.6, 1, 1.57], [-39.6, -17.8, 2, 1.57], [-30.5, -17.6, 3, 1.57]] as const)
    for (const y of [0.135, 3.565]) {
      rug(ctx, (k + (y > 1 ? 1 : 0)) % 4, x, y, z, r, 2, 3.2);
      prop(ctx, 'wooden_table_02', x, y - 0.015, z, r, 0.8);
      wb.solid(y > 1 ? 'clayBlue' : 'clayRed', x - 1.6, y, z + 1.3, x + 1.6, y + 0.45, z + 2, 'dirt');
    }
  for (const [x, z] of [[-41.6, -15.9], [-19.4, -37.6], [-41.5, -37.8]]) prop(ctx, 'antique_ceramic_vase_01', x, 0.12, z, 1, 1.7);
  // roof terrace: awning, washing, seats
  cloth.add(V(-41, roof + 2.7, -37.6), V(-34, roof + 2.7, -37.6), V(-34, roof + 2.4, -33.4), V(-41, roof + 2.4, -33.4), 0.3, [0xb0522c, 0xf0e4cc], 10);
  for (const [x, z] of [[-41, -37.6], [-34, -37.6], [-34, -33.4], [-41, -33.4]]) wb.solid('cedar', x - 0.05, roof, z - 0.05, x + 0.05, roof + 2.7, z + 0.05);
  rug(ctx, 0, -37.5, roof + 0.015, -35.4, 1.57, 2.2, 3.6);
  washing(ctx, cloth, -26, roof, -16.6, 6);
  info.interiorLights.push(V(cx, 3, cz - 6.4));
}

function washing(ctx: Ctx, cloth: Cloth, x: number, y: number, z: number, len: number) {
  const { wb, rng } = ctx;
  for (const s of [0, len]) wb.visual('cedar', x + s - 0.03, y, z - 0.03, x + s + 0.03, y + 2.2, z + 0.03, false);
  wb.visual('rubber', x, y + 2.13, z - 0.01, x + len, y + 2.15, z + 0.01, false);
  for (let a = x + 0.3; a < x + len - 1; ) {
    const w = rng.range(0.6, 1.2), h = rng.range(0.7, 1.3);
    cloth.add(V(a, y + 2.14, z), V(a + w, y + 2.14, z), V(a + w, y + 2.14 - h, z + 0.06), V(a, y + 2.14 - h, z - 0.04), 0, [rng.pick(PAINT)], 1);
    a += w + 0.12;
  }
}

/** South-west: the dye works. Round stone vats of colour in a sunken-looking yard, sheds and drying lines around it. */
function dyeWorks(ctx: Ctx, cloth: Cloth, decor: THREE.Group, info: CityInfo) {
  const { wb, rng } = ctx;
  const B = { x0: -43, z0: 14.4, x1: -18, z1: 39 }, t = 0.5, H = 3.6;
  archWall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z0 + t / 2, y0: 0, y1: H, t, m: 'clayRed', arches: [{ from: -36, to: -34, bottom: 0, crown: 2.8, trim: 'clayPale' }, { from: -24, to: -22, bottom: 0, crown: 2.8, trim: 'clayPale' }] });
  archWall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z1 - t / 2, y0: 0, y1: H, t, m: 'clayRed', arches: [{ from: -32, to: -29.6, bottom: 0, crown: 2.8 }] });
  archWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x0 + t / 2, y0: 0, y1: H, t, m: 'clayRed', arches: [{ from: 25, to: 27.4, bottom: 0, crown: 2.9 }] });
  archWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x1 - t / 2, y0: 0, y1: H, t, m: 'clayRed', arches: [{ from: 20, to: 22, bottom: 0, crown: 2.8 }], openings: [breach(33, 1.8, 0)] });
  // sheds along the west and south walls with a flat roof to fight from
  slab(ctx, 'claySmooth', B.x0 + t, B.z0 + t, B.x0 + 5, B.z1 - t, H, 0.25);
  slab(ctx, 'claySmooth', B.x0 + 5, B.z1 - 4.8, B.x1 - t, B.z1 - t, H, 0.25);
  archWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - 4.8, c: B.x0 + 4.8, y0: 0, y1: H - 0.25, t: 0.4, m: 'clay', arches: arcade(B.z0 + t, B.z1 - 4.8, 5, 0.7, 0, 2.9) });
  archWall(ctx, { axis: 'x', a0: B.x0 + 5, a1: B.x1 - t, c: B.z1 - 4.6, y0: 0, y1: H - 0.25, t: 0.4, m: 'clay', arches: arcade(B.x0 + 5, B.x1 - t, 5, 0.7, 0, 2.9) });
  battlementsRound(ctx, 'clayRed', { x0: B.x0, z0: B.z0, x1: B.x1, z1: B.z1 }, H, 0.6, 0.4);
  stairs(ctx, 'sandstone', B.x1 - t - 0.8, B.z1 - 10.6, 'z+', 1.4, 0, H, 5.8);
  // vats: ring walls full of dye
  const dyes = [0x9c1c14, 0xc8780c, 0x1c3f7a, 0xe0d8c4, 0x5a3212, 0x2c5f38, 0x7a1f4a, 0xd0a81c];
  const wallG = new THREE.LatheGeometry([[0.74, 0], [0.74, 0.5], [0.76, 0.6], [0.9, 0.62], [0.98, 0.56], [1, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 18);
  const dye = new THREE.CircleGeometry(0.76, 18);
  dye.rotateX(-Math.PI / 2);
  dye.translate(0, 0.44, 0);
  ctx.inst.register('dye', dye, once('dyeMat', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0 })), false);
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 7; i++) {
      const x = -36.2 + i * 2.32 + (j % 2) * 0.35, z = 17.4 + j * 2.3 + (j > 2 ? 1.7 : 0);
      if (x > -20.4 || (i === 3 && j !== 1 && j !== 4)) continue;
      wb.mb.addTransformed('clayPale', wallG, trs(x, 0, z));
      ctx.inst.add('dye', trs(x, 0, z), new THREE.Color(dyes[(j < 3 ? i % 3 : 3 + (i % 5)) % 8]).multiplyScalar(rng.range(0.85, 1.1)));
      wb.collider(x - 0.92, 0, z - 0.62, x + 0.92, 0.6, z + 0.62);
      wb.collider(x - 0.62, 0, z - 0.92, x + 0.62, 0.6, z + 0.92);
    }
  // dyed cloth drying overhead and hides on the walls
  for (let i = 0; i < 5; i++) {
    const z = 18.4 + i * 3.6, x0 = -38.03, x1 = -18.47;
    cable(decor, V(x0, 3.5, z), V(x1, 3.5, z), 0.35);
    for (let x = x0 + 1.4; x < x1 - 2; x += rng.range(1.9, 3.4)) {
      const w = rng.range(1.1, 1.7), q = 3.5 - Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 0.33, h = rng.range(0.7, 1.05);
      cloth.add(V(x, q, z), V(x + w, q, z), V(x + w, q - h, z + 0.12), V(x, q - h, z - 0.1), 0, [rng.pick(PAINT)], 1);
    }
  }
  for (const [x, z] of [[-41.2, 17], [-41, 29], [-36, 36.4], [-26, 36.6]]) {
    prop(ctx, 'wicker_basket_01', x, 0, z, x, 1.4, false);
    wb.solid('cedar', x + 0.7, 0, z - 0.4, x + 1.9, 0.9, z + 0.4);
  }
  info.interiorLights.push(V(-40.5, 2.9, 24), V(-30, 2.9, 36.6));
}

/** North-east: the kasbah. Thick earthen walls with ramparts, four towers and a keep. */
function kasbah(ctx: Ctx, cloth: Cloth, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 20, z0: -42, x1: 48, z1: -15 }, t = 0.9, H = 5.6, R = 4.1, m = 'clayRed';
  const gate = (a: number, w = 1.5) => ({ from: a - w, to: a + w, bottom: 0, crown: 3.7, trim: 'zellige' });
  archWall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z1 - t / 2, y0: 0, y1: H, t, m, arches: [gate(34)] });
  archWall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z0 + t / 2, y0: 0, y1: H, t, m, arches: [], openings: [breach(38, 2, 0)] });
  archWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x0 + t / 2, y0: 0, y1: H, t, m, arches: [gate(-28.5, 1.3)] });
  archWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x1 - t / 2, y0: 0, y1: H, t, m, arches: [gate(-28.5, 1.3)] });
  battlementsRound(ctx, m, B, H, 0.35, 0.7);
  // rampart walk on an arcade, open to the yard
  const w = 2.4, I = { x0: B.x0 + t, z0: B.z0 + t, x1: B.x1 - t, z1: B.z1 - t };
  slab(ctx, 'sandstone', I.x0, I.z0, I.x1, I.z1, R, 0.3, [{ x0: I.x0 + w, z0: I.z0 + w, x1: I.x1 - w, z1: I.z1 - w }]);
  for (const [axis, a0, a1, c, n] of [['x', I.x0 + w, I.x1 - w, I.z0 + w - 0.2, 7], ['x', I.x0 + w, I.x1 - w, I.z1 - w + 0.2, 7], ['z', I.z0 + w - 0.4, I.z1 - w + 0.4, I.x0 + w - 0.2, 5], ['z', I.z0 + w - 0.4, I.z1 - w + 0.4, I.x1 - w + 0.2, 5]] as const)
    archWall(ctx, { axis, a0, a1, c, y0: 0, y1: R - 0.3, t: 0.4, m: 'clay', arches: arcade(a0, a1, n, 0.7, 0, 3.25) });
  // corner towers: closed below, a room on the rampart level, a lookout on top
  for (const [x, z] of [[B.x0, B.z0], [B.x1, B.z0], [B.x0, B.z1], [B.x1, B.z1]] as const) {
    const sx = x < 34 ? 1 : -1, sz = z < -28 ? 1 : -1, T = { x0: Math.min(x - sx * 1.2, x + sx * 3.6), x1: Math.max(x - sx * 1.2, x + sx * 3.6), z0: Math.min(z - sz * 1.2, z + sz * 3.6), z1: Math.max(z - sz * 1.2, z + sz * 3.6) };
    wb.solid(m, T.x0, -0.3, T.z0, T.x1, R, T.z1);
    const cx = (T.x0 + T.x1) / 2, cz = (T.z0 + T.z1) / 2, d = (a: number) => [door(a - 0.6, 1.2, R)], slit = (a: number) => [win(a - 0.3, 0.6, R, 1, 1.2)];
    exteriorWalls(ctx, T, R, 7, 0.4, m, 'clayIn', { n: sz > 0 ? slit(cx) : d(cx + sx * 0.9), s: sz > 0 ? d(cx + sx * 0.9) : slit(cx), w: sx > 0 ? slit(cz) : d(cz + sz * 0.9), e: sx > 0 ? d(cz + sz * 0.9) : slit(cz) });
    slab(ctx, 'claySmooth', T.x0, T.z0, T.x1, T.z1, 7, 0.25);
    battlementsRound(ctx, m, T, 7, 0.5, 0.35);
    // relief of recessed diamonds, as on the old Berber towers
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      wb.visual('clay', cx - 1.5 + i * 0.8, 5.9 + (i % 2) * 0.3, s < 0 ? T.z0 - 0.05 : T.z1, cx - 1.1 + i * 0.8, 6.3 + (i % 2) * 0.3, s < 0 ? T.z0 : T.z1 + 0.05, false);
      wb.visual('clay', s < 0 ? T.x0 - 0.05 : T.x1, 5.9 + (i % 2) * 0.3, cz - 1.5 + i * 0.8, s < 0 ? T.x0 : T.x1 + 0.05, 6.3 + (i % 2) * 0.3, cz - 1.1 + i * 0.8, false);
    }
  }
  // two stairs up to the ramparts
  stairs(ctx, 'sandstone', I.x0 + w + 0.75, -37, 'z+', 1.4, 0, R, 6.4);
  slab(ctx, 'sandstone', I.x0 + w, -30.6, I.x0 + w + 1.5, -29.4, R, 0.3);
  stairs(ctx, 'sandstone', I.x1 - w - 0.75, -20, 'z-', 1.4, 0, R, 6.4);
  slab(ctx, 'sandstone', I.x1 - w - 1.5, -27.6, I.x1 - w, -26.4, R, 0.3);
  // keep in the yard
  const K = { x0: 30, z0: -34, x1: 38, z1: -26 };
  slab(ctx, 'terracotta', K.x0, K.z0, K.x1, K.z1, 0.12, 0.4);
  exteriorWalls(ctx, K, 0, 3.5, 0.45, 'clay', 'clayIn', { s: [door(33.2, 1.6, 0.12)], n: [door(31.4, 1.3, 0.12), win(34.6, 1.1, 0.12)], w: [win(-31, 1.1, 0.12)], e: [win(-32.4, 1.1, 0.12), boardedDoor(-29, 1.3, 0.12)] });
  slab(ctx, 'claySmooth', K.x0, K.z0, K.x1, K.z1, 3.5, 0.25);
  battlementsRound(ctx, 'clay', K, 3.5, 0.55);
  // bridge of planks from the keep to the east rampart
  wb.solid('cedar', 37.6, 3.98, -31.6, I.x1 - w + 0.1, 4.12, -30.4);
  wb.solid('cedar', 36.4, 3.5, -31.6, 37.6, 3.8, -30.4);
  rug(ctx, 1, 34, 0.135, -30, 0, 2.4, 3.6);
  prop(ctx, 'old_military_crate', 32, 0.12, -32.8, 0.1, 1.3);
  prop(ctx, 'old_military_crate', 41.6, 0, -37.6, 1.4, 1.4);
  prop(ctx, 'wooden_crate_01', 27.4, 0, -20.6, 0.4, 1.5);
  prop(ctx, 'Barrel_01', 28.8, 0, -21.4, 0, 1);
  sandbags(ctx, 34, -21.6, 5, true, 4);
  stall(ctx, cloth, 40.5, -22, false, [0xb8281e, 0xf0e4cc], 'pots');
  info.interiorLights.push(V(34, 3, -30), V(22.5, 3.3, -28), V(45.6, 3.3, -22));
  info.lamps.push(V(34, 4.2, -13.8), V(30.6, 3, -23.4));
  for (const x of [31.6, 36.4]) {
    wb.visual('darkMetal', x - 0.02, 4.18, -15.6, x + 0.02, 4.22, -14.46, false);
    lantern(ctx, x, 4.2, -14.5, 0.7);
  }
}

/** South-east: caravanserai — one storey of rooms around a big yard, roof to fight from. */
function caravanserai(ctx: Ctx, cloth: Cloth, info: CityInfo) {
  const { wb } = ctx;
  const { yard: Y, roof } = courtHouse(ctx, {
    x0: 20, z0: 14.4, x1: 47, z1: 40, storeys: 1, m: 'clayPale', wing: 6.2, arches: 4, floor: 'terracotta', yard: 'sandstone',
    gates: [['n', 33.5], ['w', 23], ['e', 31.5], ['s', 28]], windows: { n: [24, 28.4, 39, 43.4], w: [30, 36], s: [36, 42], e: [18.6, 37] },
  }, info);
  // stairs outside to the roof as well
  stairs(ctx, 'sandstone', 18.9, 38, 'z-', 1.5, 0, roof, 6);
  slab(ctx, 'sandstone', 18.1, 30.4, 20.1, 32, roof, 0.3);
  // a well, a truck and bales in the yard
  const cx = (Y.x0 + Y.x1) / 2, cz = (Y.z0 + Y.z1) / 2;
  const well = new THREE.LatheGeometry([[0.75, 0], [0.75, 0.75], [0.8, 0.82], [1.05, 0.82], [1.1, 0.75], [1.12, 0]].reverse().map(([a, b]) => new THREE.Vector2(a, b)), 16);
  wb.mb.addTransformed('sandstone', well, trs(cx + 3.6, 0.12, cz - 3));
  wb.collider(cx + 2.6, 0, cz - 4, cx + 4.6, 0.94, cz - 2, 'concrete');
  for (const s of [-0.95, 0.95]) wb.solid('cedar', cx + 3.6 + s - 0.08, 0.12, cz - 3.08, cx + 3.6 + s + 0.08, 2.5, cz - 2.92);
  wb.visual('cedar', cx + 2.5, 2.4, cz - 3.1, cx + 4.7, 2.55, cz - 2.9);
  placeCar(ctx.brk.group, wb.col, cx - 2.4, cz + 1.2, 0.3, { color: 0xc8b48a, style: 'offroad', y: 0.12 });
  for (const [x, z, h] of [[29, 22, 1], [30.4, 22.2, 1], [29.6, 23.4, 0.6], [39, 32.6, 1.2]]) wb.solid('sand', x - 0.6, 0.12, z - 0.5, x + 0.6, 0.12 + h, z + 0.5);
  for (const [x, z] of [[21.6, 16], [45.2, 38.2], [21.8, 38.2]]) prop(ctx, 'ceramic_vase_03', x, 0.12, z, x, 1.8);
  rug(ctx, 2, 24, 0.135, 36, 0, 2, 3);
  prop(ctx, 'wooden_table_02', 24, 0.12, 36, 0, 1);
  washing(ctx, cloth, 29, roof, 38, 7);
  cloth.add(V(22, roof + 2.5, 16.4), V(28, roof + 2.5, 16.4), V(28, roof + 2.2, 19.6), V(22, roof + 2.2, 19.6), 0.25, [0x2c5f9a, 0xf0e4cc], 9);
  for (const [x, z] of [[22, 16.4], [28, 16.4], [28, 19.6], [22, 19.6]]) wb.solid('cedar', x - 0.05, roof, z - 0.05, x + 0.05, roof + 2.5, z + 0.05);
}

/** North centre: houses and narrow lanes, one of them painted blue; the tea house can be entered and climbed. */
function northQuarter(ctx: Ctx, cloth: Cloth, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  house(ctx, { x0: -14, z0: -31, x1: -4, z1: -20 }, 6.6, 'clayBlue', { doors: ['e', 's'] });
  house(ctx, { x0: -14, z0: -46, x1: -5.5, z1: -34.5 }, 7, 'clayPale', { doors: ['e'] });
  house(ctx, { x0: -1, z0: -46, x1: 16, z1: -37 }, 6.4, 'clay', { doors: ['s', 'w'] });
  // tea house
  const T = { x0: 0, z0: -33, x1: 15, z1: -20 }, t = 0.4, F = 3.5;
  slab(ctx, 'zellige', T.x0, T.z0, T.x1, T.z1, 0.12, 0.4);
  exteriorWalls(ctx, T, 0, F, t, 'clayBlue', 'clayIn', { s: [door(3, 1.6, 0.12), win(7, 1.4, 0.12), win(11, 1.4, 0.12)], w: [door(-27, 1.4, 0.12)], n: [win(3, 1.2, 0.12), door(11.5, 1.4, 0.12)], e: [win(-24, 1.2, 0.12), breach(-30, 1.8, 0.12)] });
  partition(ctx, 'x', T.x0 + t, 9.5, -27.6, 0.12, F, [[4, 5.6]], 'clayIn');
  slab(ctx, 'terracotta', T.x0, T.z0, T.x1, T.z1, F, 0.25, [{ x0: 12.9, z0: -31.4, x1: 14.6, z1: -26.4 }]);
  stairs(ctx, 'terracotta', 13.7, -32, 'z+', 1.5, 0.12, F, 5.6);
  exteriorWalls(ctx, T, F, F + 3.4, t, 'clayBlue', 'clayIn', { s: [win(1.4, 1.5, F), win(5, 1.5, F), win(8.6, 1.5, F), win(12, 1.5, F)], w: [win(-31, 1.2, F), door(-24, 1.4, F)], n: [win(3, 1.2, F), win(8, 1.2, F)], e: [win(-24, 1.2, F)] });
  partition(ctx, 'x', T.x0 + t, 9.5, -26.6, F, F + 3.4, [[2, 3.6], [7, 8.4]], 'clayIn');
  slab(ctx, 'claySmooth', T.x0, T.z0, T.x1, T.z1, F + 3.4, 0.25);
  battlementsRound(ctx, 'clayBlue', T, F + 3.4);
  // from its upper floor a plank bridge leads across the lane onto the arcade roof
  wb.solid('cedar', -13, 3.44, -19.6, -11.4, 3.7, -17);
  slab(ctx, 'terracotta', -3.6, -24.6, 0.1, -22.2, F, 0.2);
  for (const z of [-24.6, -22.3]) wb.solid('cedar', -3.6, F, z, 0, F + 0.9, z + 0.1);
  stairs(ctx, 'sandstone', -2.8, -15, 'z-', 1.5, 0, F, 7.2);
  for (const [x, z, y] of [[4, -23.5, 0.12], [9, -23.2, 0.12], [3, -22.6, F], [9.5, -23, F]]) {
    prop(ctx, 'wooden_table_02', x, y, z, 0, 1);
    prop(ctx, 'wooden_stool_01', x + 1.3, y, z + 0.3, 0.4, 1);
    prop(ctx, 'brass_pot_01', x, y + 0.78, z, 1, 0.8, false);
    rug(ctx, x > 5 ? 1 : 0, x, y + 0.015, z, 0.05, 2.6, 3.4);
  }
  wb.solid('cedar', 2, 0.12, -30.6, 8, 1.15, -30);
  for (let i = 0; i < 7; i++) prop(ctx, 'ceramic_vase_01', 2.4 + i * 0.85, 1.15, -30.3, i, 0.75, false);
  info.interiorLights.push(V(5, 3, -23.5), V(6, 3, -30), V(6, 6.4, -23), V(6, 6.4, -30));
  info.lamps.push(V(-3, 3.4, -28), V(-0.4, 3.6, -36));
  // pots with plants along the blue lane, cloth overhead
  for (let i = 0; i < 5; i++) prop(ctx, 'planter_pot_clay', -3.5, 0, -30.4 + i * 2, i, 1.3, false);
  for (let i = 0; i < 3; i++) cloth.add(V(-4, 5.6, -31 + i * 3), V(-4, 5.6, -29.4 + i * 3), V(0, 5.4, -29.4 + i * 3), V(0, 5.4, -31 + i * 3), 0.5, [PAINT[i], 0xf0e4cc], 4);
  // stretch of house fronts hiding the backs of the arcades
  for (const x of [-9, 8]) carvedDoor(ctx, x, -17 + 0.01, 0, 1.5, 2.5);
  for (const [a, b] of [[-9, -36], [4, -36.2]]) cable(decor, V(a, 6, b), V(a + 7, 6.3, b + 5), 0.6);
}

/** South centre: palms round a pond, a ruined pavilion, reeds. */
function oasis(ctx: Ctx, t: Terrain, info: CityInfo) {
  const { wb } = ctx, r = new Rng(66);
  const spots: [number, number][] = [[-6, 30], [-8, 36], [-6.4, 43], [0, 45.6], [7.6, 44.6], [11.4, 39.6], [11, 31.6], [5.4, 28.6], [-1, 28.2], [-11.5, 27], [13.8, 26], [-12, 46], [14.6, 46.4], [-13.4, 40], [13, 20.8]];
  for (const [x, z] of spots) {
    palm(ctx, x, t.h(x, z), z, r.range(5.5, 9));
    if (r.chance(0.5)) palm(ctx, x + r.range(0.7, 1.2), t.h(x, z), z + r.range(-1, 1), r.range(3.4, 5));
  }
  for (let i = 0; i < 150; i++) {
    const a = r.range(0, 6.28), d = r.range(5.4, 9), x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d * 0.82;
    scrub(ctx, x, t.h(x, z), z, r.range(0.6, 1.1));
  }
  // pavilion (small raised kiosk with arches)
  const P = { x0: -2, z0: 19, x1: 6, z1: 26 };
  slab(ctx, 'zellige', P.x0, P.z0, P.x1, P.z1, 0.35, 0.65);
  for (const [axis, c, a0, a1] of [['x', P.z0 + 0.2, P.x0, P.x1], ['x', P.z1 - 0.2, P.x0, P.x1], ['z', P.x0 + 0.2, P.z0 + 0.4, P.z1 - 0.4], ['z', P.x1 - 0.2, P.z0 + 0.4, P.z1 - 0.4]] as const)
    archWall(ctx, { axis, a0, a1, c, y0: 0.35, y1: 3.7, t: 0.4, m: 'clayPale', arches: arcade(a0, a1, 3, 0.45, 0.35, 3.05, 'zellige') });
  slab(ctx, 'claySmooth', P.x0 - 0.3, P.z0 - 0.3, P.x1 + 0.3, P.z1 + 0.3, 3.95, 0.25);
  const roof = new THREE.ConeGeometry(5.2, 1.9, 4, 1);
  roof.rotateY(Math.PI / 4);
  wb.mb.addTransformed('roofGreen', roof, new THREE.Matrix4().makeTranslation(2, 4.88, 22.5).scale(V(1.05, 1, 0.94)));
  lantern(ctx, 2, 3.7, 22.5, 0.9);
  for (const [x, z, a] of [[-4.5, 24, false], [8.6, 24.5, false]] as const) bench(ctx, x, z, a);
  info.lamps.push(V(2, 2.9, 22.5), V(-8, 3, 33));
  for (const [x, z, s, q] of [[8.6, 33, 1.9, 0.4], [-5.6, 39.4, 1.6, 2], [4, 44.4, 1.5, 1]]) rock(ctx, t, 'namaqualand_boulder_02', x, z, s, q);
}

/** Broken town wall with gates to both starts. */
function townWalls(ctx: Ctx) {
  const { wb, rng } = ctx, m = 'clayRed';
  for (const [x, s] of [[-49.6, -1], [51, 1]] as const) {
    const seg = (a: number, b: number, h: number) => {
      wb.solid(m, x - 0.6, -1, a, x + 0.6, h, b);
      battlements(ctx, m, x, a, x, b, h, 0.6, 0.3);
    };
    seg(-36, -9, 4.6);
    seg(9, 34, 4.6);
    seg(-47, -41.5, 3.4);
    seg(39.5, 46, 3);
    for (const [z, h] of [[-9, 2.4], [-37, 1.6], [35, 1.7]]) {
      wb.solid(m, x - 0.6, -1, z, x + 0.6, h, z + 0.9);
      rubble(ctx, x + s * -0.6, z + 1, 2, 16);
    }
    // main gate: two square towers and a deep arch
    for (const z of [-7.2, 7.2]) {
      wb.solid(m, x - 1.9, -1, z - 1.9, x + 1.9, 7.2, z + 1.9);
      battlementsRound(ctx, m, { x0: x - 1.9, z0: z - 1.9, x1: x + 1.9, z1: z + 1.9 }, 7.2, 0.4);
    }
    archWall(ctx, { axis: 'z', a0: -5.3, a1: 5.3, c: x, y0: 0, y1: 6.2, t: 1.6, m, arches: [{ from: -2.6, to: 2.6, bottom: 0, crown: 4.9, trim: 'zellige' }] });
    battlements(ctx, m, x, -5.3, x, 5.3, 6.2, 0.6, 0.35);
  }
  for (const s of [-1, 1])
    for (let x = -44; x < 46; x += 11) {
      const z = s * 49.6, w = rng.range(6, 10.4), h = rng.range(2.4, 4.4);
      wb.solid(m, x, -1, z - 0.5, x + w, h, z + 0.5);
      if (h > 3) battlements(ctx, m, x, z, x + w, z, h, 0.5, 0.3);
      rubble(ctx, x + w + 0.6, z, 1.4, 10);
    }
  for (const [a, b, c, d] of [[-W - 2, -D - 2, -W, D + 2], [W, -D - 2, W + 2, D + 2], [-W - 2, -D - 2, W + 2, -D], [-W - 2, D, W + 2, D + 2]]) wb.collider(a, -5, b, c, 60, d);
}

/** Dunes with palms, distant houses, and the mountains behind them. */
function outside(ctx: Ctx, decor: THREE.Group, t: Terrain) {
  const { wb } = ctx, r = new Rng(5);
  mountainRing(decor, 31, { snow: 96, wood: [0.5, 0.33, 0.2], treeline: 40, rock: [0.42, 0.27, 0.18], height: 118, near: 128, low: 6 });
  const M = ['clay', 'clayPale', 'clayRed', 'claySmooth'];
  for (let i = 0; i < 34; i++) {
    const a = r.range(0, 6.28), d = 1 / Math.max(Math.abs(Math.cos(a)) / 68, Math.abs(Math.sin(a)) / 58) + r.range(3, 34);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, w = r.range(5, 10), q = r.range(5, 9), h = r.range(3, 7), y = t.fn(x, z) - 1.5, m = r.pick(M);
    if (Math.abs(z) < 14) continue;
    wb.visual(m, x - w / 2, y, z - q / 2, x + w / 2, y + h + 1.5, z + q / 2);
    wb.visual(m, x - w / 2 + 1, y + h + 1.5, z - q / 2 + 1, x - w / 2 + 4, y + h + 3.6, z + q / 2 - 1);
    for (let k = 0; k < 4; k++) wb.visual('char', x - w / 2 + 0.8 + (k * w) / 4.4, y + h - 0.6, z - q / 2 - 0.03, x - w / 2 + 1.4 + (k * w) / 4.4, y + h + 0.3, z + q / 2 + 0.03, false);
  }
  for (let i = 0; i < 44; i++) {
    const a = r.range(0, 6.28), d = 1 / Math.max(Math.abs(Math.cos(a)) / 65, Math.abs(Math.sin(a)) / 55) + r.range(1, 26), x = Math.cos(a) * d, z = Math.sin(a) * d;
    palm(ctx, x, t.fn(x, z), z, r.range(5, 9), false);
  }
  for (let i = 0; i < 170; i++) {
    const x = r.range(-72, 72), z = r.range(-62, 62);
    if (rectDist(x, z, -48, -48, 49, 48) < 1.5) continue;
    scrub(ctx, x, t.fn(x, z), z, r.range(0.7, 1.4));
  }
}

function layout(ctx: Ctx, info: CityInfo) {
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(V(-57 + (i % 2) * 1.8, 0.1, -13 + i * 2.8));
    info.spawns.red.push(V(57.4 - (i % 2) * 1.8, 0.1, -13 + i * 2.8));
  }
  info.spawns.blue.push(V(-55, 0.1, -39), V(-55, 0.1, 37));
  info.spawns.red.push(V(55, 0.1, -39), V(55, 0.1, 37));
  info.objectives.dom.push(V(-30.5, 0.12, -23), V(4.5, 0.05, 0), V(33.5, 0.12, 30));
  info.objectives.sites.push(V(34, 0.05, -24), V(2, 0.35, 22.5));
  info.objectives.buy.push(V(-52.5, 0.05, 0), V(53.6, 0.05, 0), V(-31.3, 0.14, -8), V(-26.6, 0.14, 8), V(6, 0.12, -23.6), V(34, 0.12, -30), V(24, 0.12, 27), V(2, 0.35, 22.5));
  info.poi.push(
    V(-46.5, 0.05, 0), V(-30, 0.05, 0), V(-18, 0.05, 0), V(0, 0.05, 6), V(0, 0.05, -5.5), V(17, 0.05, 0), V(34, 0.05, 0), V(47, 0.05, 0), V(-30.5, 0.12, -23), V(-26, 3.55, -17.4), V(-24, 7.1, -37),
    V(-29, 0.05, 24), V(-24, 3.6, 36.4), V(-46, 0.05, -44), V(-20, 0.05, -44), V(-2, 0.05, -34), V(6, 3.5, -23.6), V(18, 0.05, -28), V(34, 0.05, -23.4), V(24, 4.1, -40), V(34, 0.12, -30),
    V(33.5, 0.12, 24), V(24, 3.55, 30), V(16, 0.05, 30), V(-10, 0.05, 32), V(2, 0.05, 46), V(30, 0.05, 45), V(-30, 0.05, 45), V(-15.6, 0.05, -26), V(34, 0.05, -46),
  );
  sandbags(ctx, -45.6, 4, 4, false, 3);
  sandbags(ctx, 46.8, -4, 4, false, 3);
  sandbags(ctx, 17.4, 8, 4, false, 3);
  placeCar(ctx.brk.group, ctx.wb.col, 25, 3.2, 1.4, { color: 0xd8d2c0, style: 'hatch', y: 0.02 });
  placeCar(ctx.brk.group, ctx.wb.col, 40, -5.2, -1.7, { style: 'wagon', burned: true, y: 0.02 });
  placeCar(ctx.brk.group, ctx.wb.col, -54, -24, 0.3, { color: 0x7a8a6a, style: 'offroad', y: 0.05 });
  prop(ctx, 'wooden_crate_01', 30, 0, -4, 0.5, 1.5);
  prop(ctx, 'wooden_crate_01', 16.6, 0, -9, 0.2, 1.6);
  prop(ctx, 'Barrel_01', 37, 0, 6, 0, 1);
  prop(ctx, 'Barrel_01', 37.8, 0, 6.5, 0, 1);
  prop(ctx, 'old_military_crate', 53.4, 0, 9.6, 0.3, 1.4);
  prop(ctx, 'old_military_crate', -52.6, 0, -9.4, 0.3, 1.4);
}
