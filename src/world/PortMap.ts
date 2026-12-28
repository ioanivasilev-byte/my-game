import * as THREE from 'three';
import { skyline, undergrowth } from './Scenery';
import { Rng } from '../core/math';
import type { Ctx } from './Structures';
import { slab, stairs, railing } from './Structures';
import { exteriorWalls, partition, win, door, hole, boardedDoor, breach } from './Layout';
import { placeCar } from './Vehicles';
import { forklift } from './Trucks';
import { prop, container, cable, fence, rubble, sandbags, dumpster } from './Props';
import { assets } from '../assets/AssetManager';
import { mat } from './Materials';
import type { CityInfo } from './CityMap';
import { hullSkin, deckPlate, bulwark, tyreFenders, type Outline } from './PortDetail';
import { anchorGear, bitts, cargoMast, funnel, hatchCover, hullTrim, lifeboat, mooring, radarMast, tugGear, vents, wallFittings } from './ShipModels';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Quay edge: water south of this line. */
const QUAY = -30;
const WATER = -1.6;
const MAP = { x0: -70, x1: 70, z0: -50, z1: 46 };
/** Cargo ship moored along the quay. */
const SHIP = { x0: -52, x1: 14, z0: -47, z1: -34, deck: 4.2 };

/**
 * PORT — a cargo harbour at the end of the line.
 * South: the quay with a moored cargo ship (deck and bridge tower are playable) and a gantry crane.
 * Centre: a maze of container stacks. North: a warehouse with a mezzanine and the harbour office.
 * East: grain silos and the customs post. Blue starts west, red east.
 */
export function buildPort(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [],
    smoke: [],
    bounds: { minX: MAP.x0 - 2, maxX: MAP.x1 + 2, minZ: MAP.z0 - 2, maxZ: MAP.z1 + 2 },
    minimapRoads: [{ x0: MAP.x0, z0: -30, x1: MAP.x1, z1: -22 }, { x0: -8, z0: -22, x1: 0, z1: MAP.z1 }],
  };
  ground(ctx, decor);
  ship(ctx, decor, info);
  tug(ctx, decor, info);
  crane(ctx, decor);
  containers(ctx, info);
  warehouse(ctx, info);
  office(ctx, info);
  silos(ctx, decor, info);
  customs(ctx, info);
  lighting(ctx, decor, info);
  boundary(ctx);
  skyline(ctx, decor, { seed: 5, count: 32, near: 105, far: 170, low: 8, high: 42, kinds: ['panel', 'brick', 'works', 'works'], arc: [0.02, 0.48], chimneys: [[-96, 118, 52]] });
  breakwater(ctx, decor);
  layout(ctx, info);
  undergrowth(ctx, info, 42, 0.6);
  return info;
}

// ---------------------------------------------------------------------------
function ground(ctx: Ctx, decor: THREE.Group) {
  const { wb } = ctx;
  slab(ctx, 'asphalt', -160, QUAY, 160, 160, 0, 0.4);
  slab(ctx, 'floorConcrete', MAP.x0, QUAY, MAP.x1, -22, 0.02, 0.02, [], true, false);
  slab(ctx, 'pavers', -70, 26, -40, 46, 0.02, 0.02, [], true, false);
  // quay wall down to the water, with rubber fenders and bollards
  wb.solid('concreteDark', -160, WATER - 3, QUAY - 0.8, 160, 0, QUAY);
  for (let x = MAP.x0 + 4; x < MAP.x1; x += 8) {
    wb.visual('rubber', x - 0.5, WATER, QUAY - 1.1, x + 0.5, -0.3, QUAY - 0.8, false);
    wb.solid('darkMetal', x + 2 - 0.22, 0, QUAY + 0.4 - 0.22, x + 2 + 0.22, 0.6, QUAY + 0.4 + 0.22, 'metal');
  }
  wb.visual('plasterYellow', MAP.x0, 0.02, QUAY + 0.1, MAP.x1, 0.03, QUAY + 0.3, false);
  // water plane and sea bed (players cannot reach it: see boundary)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 220), mat('water').material);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER, QUAY - 110);
  water.receiveShadow = true;
  decor.add(water);
  wb.collider(-160, WATER - 4, -200, 160, WATER - 3, QUAY - 0.8, 'dirt');
  // rail spur along the quay for the crane
  for (const z of [-28.6, -23.4]) wb.visual('rail', MAP.x0, 0.02, z - 0.05, MAP.x1, 0.12, z + 0.05, false);
  // painted lanes
  for (let x = MAP.x0 + 2; x < MAP.x1; x += 7) wb.visual('roadPaint', x, 0.03, -21.9, x + 3.5, 0.04, -21.7, false);
}

/** Cargo ship: hull, deck with hatches and containers, gangways and a two-level bridge tower at the stern. */
function ship(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const S = SHIP, D = S.deck;
  const zc = (S.z0 + S.z1) / 2, half0 = (S.z1 - S.z0) / 2;
  const BOW = 8.4;
  // plan outline: rounded stern, straight sides, a fine bow
  const outline: Outline = [];
  const e = 0.03;
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI / 2 + (i / 6) * (Math.PI / 2);
    outline.push([S.x0 + 1.6 + Math.cos(a) * 1.6 - e, S.z0 + 1.6 - Math.sin(a) * 1.6 - e]);
  }
  outline.reverse();
  const bowPts: Outline = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    bowPts.push([S.x1 + t * BOW, zc - half0 * (1 - Math.pow(t, 1.8) * 0.9) - e]);
  }
  for (let i = 9; i >= 0; i--) bowPts.push([bowPts[i][0], 2 * zc - bowPts[i][1]]);
  const stern2: Outline = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    stern2.push([S.x0 + 1.6 - Math.sin(a) * 1.6 - e, S.z1 - 1.6 + Math.cos(a) * 1.6 + e]);
  }
  const full: Outline = [...outline, ...bowPts, ...stern2];
  hullSkin(decor, full, WATER - 3, D, { top: '#22303a', bottom: '#7a2a22', name: 'MV KALINA', water: WATER + 0.9, seed: 21 }, [0.18, 0.62], (x, z, v) => {
    // raked stem with flare, and a counter stern
    const k = (1 - v) ** 1.4, t = Math.max(0, (x - S.x1 + 6) / (BOW + 6)), a = Math.max(0, (S.x0 + 5 - x) / 5);
    return [x - k * t * t * 4.2 + k * a * 2.6, zc + (z - zc) * (1 - k * (t ** 1.3 * 0.5 + a * 0.25))];
  });
  hullTrim(decor, full, D, { closed: true, strake: -0.16 });
  hullTrim(decor, bowPts, D, { cap: 1.02 });
  // hull body: colliders around an open cargo hold under the middle hatch
  const HX0 = -24, HX1 = -12, HZ0 = -45.5, HZ1 = -35.5, HF = 0.2;
  wb.collider(S.x0, WATER - 3, S.z0, S.x1, HF, S.z1, 'metal');
  wb.collider(S.x0, HF, S.z0, HX0, D - 0.6, S.z1, 'metal');
  wb.collider(HX1, HF, S.z0, S.x1, D - 0.6, S.z1, 'metal');
  wb.collider(HX0, HF, S.z0, HX1, D - 0.6, HZ0, 'metal');
  wb.collider(HX0, HF, HZ1, HX1, D - 0.6, S.z1, 'metal');
  const OPEN = { x0: -22, z0: -43, x1: -14, z1: -38 };
  slab(ctx, 'darkMetal', S.x0, S.z0, S.x1, S.z1, D, 0.6, [OPEN]);
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    const half = half0 * (1 - Math.pow(t + 1 / 6, 1.8) * 0.9);
    wb.collider(S.x1 + i * 1.4, WATER - 3, zc - half, S.x1 + (i + 1) * 1.4, D, zc + half, 'metal');
    // bow bulwark edges
    for (const sgn of [-1, 1]) edge(wb, S.x1 + i * 1.4, D, zc + sgn * half - 0.12, S.x1 + (i + 1) * 1.4, D + 1.0, zc + sgn * half + 0.12);
  }
  deckPlate(decor, bowPts, D + 0.002);
  bulwark(decor, bowPts, D, 1.0, 0x22303a);
  hold(ctx, decor, info, { x0: HX0, z0: HZ0, x1: HX1, z1: HZ1, floor: HF, ceil: D - 0.6 }, OPEN);
  // gunwale (low edge = cover) with gaps where the gangways land
  const gw = 1.0;
  const gaps = [[-38, -35], [2, 5]];
  for (const z of [S.z0, S.z1 - 0.25]) {
    let a = S.x0;
    const segs: [number, number][] = [];
    for (const [g0, g1] of z === S.z1 - 0.25 ? gaps : []) { segs.push([a, g0]); a = g1; }
    segs.push([a, S.x1]);
    for (const [x0, x1] of segs) wb.solid('shipWhite', x0, D, z, x1, D + gw, z + 0.25, 'metal');
  }
  wb.solid('shipWhite', S.x0, D, S.z0, S.x0 + 0.25, D + gw, S.z1, 'metal');
  // gangways: a stair along the quay up to deck height, then a bridge across to the gap in the gunwale
  for (const [g0, g1] of gaps) {
    const zq0 = QUAY, zq1 = QUAY + 2.2;
    stairs(ctx, 'metalPlate', g0 - 8, (zq0 + zq1) / 2, 'x+', zq1 - zq0, 0, D, 8);
    slab(ctx, 'metalPlate', g0, S.z1, g1, zq1, D, 0.2);
    railing(ctx, g0, zq1, g1, zq1, D, 1.0);
    railing(ctx, g1, S.z1, g1, zq1, D, 1.0);
    railing(ctx, g0, S.z1, g0, zq0, D, 1.0);
    for (const [x, z] of [[g0 + 0.2, zq1 - 0.2], [g1 - 0.2, zq1 - 0.2], [g1 - 0.2, zq0 + 0.3]] as const) wb.solid('darkMetal', x - 0.12, 0, z - 0.12, x + 0.12, D - 0.2, z + 0.12, 'metal');
  }
  // hatch covers (raised, give cover on deck)
  for (const hx of [-30, -6]) {
    wb.collider(hx - 4.5, D, -44.5, hx + 4.5, D + 1.2, -36.5, 'metal');
    hatchCover(decor, hx - 4.5, -44.5, hx + 4.5, -36.5, D, 1.2);
  }
  // deck containers
  const cols = ['corrugated', 'corrugatedRed', 'rust', 'paintedMetal'];
  const r = new Rng(13);
  for (const [x, z, n] of [[-30, -40.5, 2], [-6, -40.5, 2]] as const) for (let i = 0; i < n; i++) container(ctx, x, D + 1.2 + i * 2.59, z, true, cols[r.int(0, 3)]);
  container(ctx, 6, D, -42, true, 'corrugated', true);
  // mast + derricks (visual)
  wb.collider(-12.2, D, -40.7, -11.8, D + 12, -40.3, 'metal');
  cargoMast(decor, -12, -40.5, D, 12, [[-21.5, D + 9, -40.5], [-1.5, D + 9.6, -41.5]]);
  // ground tackle on the forecastle, mooring posts with lines to the quay, ventilators
  anchorGear(decor, S.x1 + 1.6, D, zc, [[S.x1 + 3.2, D - 1.2, zc + half0 * 0.77], [S.x1 + 3.2, D - 1.2, zc - half0 * 0.77]]);
  wb.collider(S.x1 + 0.8, D, zc - 0.6, S.x1 + 2.4, D + 1, zc + 0.6, 'metal');
  bitts(decor, [[S.x1 - 1.5, D, S.z1 - 0.9], [S.x1 - 1.5, D, S.z0 + 0.9], [-20, D, S.z1 - 0.8], [-41, D, S.z1 - 0.55]]);
  mooring(decor, [[[S.x1 - 1.5, D + 1.02, S.z1], [S.x1 + 7, 0.35, QUAY + 0.7]], [[-20, D + 1.02, S.z1], [-27, 0.35, QUAY + 0.7]], [[S.x1 + 4, D + 1.05, zc + 4.2], [S.x1 + 10.5, 0.35, QUAY + 0.7]]]);
  bitts(decor, [[S.x1 + 7, 0, QUAY + 0.7], [-27, 0, QUAY + 0.7], [S.x1 + 10.5, 0, QUAY + 0.7]]);
  vents(decor, [[-11, D, -45.6, 0.4], [-11, D, -35.4, -0.5], [0.6, D, -45.8, 0.2], [11.5, D, -45.4, 0]]);
  // bridge tower at the stern (west): two decks, enterable
  const B = { x0: S.x0 + 0.6, z0: S.z0 + 1, x1: S.x0 + 9.6, z1: S.z1 - 1 };
  const t = 0.25, L1 = D, L2 = D + 3.2, L3 = D + 6.4;
  exteriorWalls(ctx, B, L1, L2, t, 'shipWhite', 'plaster', {
    e: [door(-42, 1.4, L1), door(-38, 1.4, L1)],
    s: [door(-46, 1.2, L1)],
    n: [win(-49, 1.4, L1, 1.0, 1.0)],
    w: [win(-44, 1.6, L1, 1.0, 1.0)],
  });
  slab(ctx, 'metalPlate', B.x0, B.z0, B.x1, B.z1, L2, 0.2, [{ x0: B.x0 + t, z0: B.z1 - 2.0, x1: B.x0 + 5, z1: B.z1 - t }]);
  stairs(ctx, 'metalPlate', B.x0 + 5, B.z1 - 1.1, 'x-', 1.6, L1, L2, 4.6);
  exteriorWalls(ctx, B, L2, L3, t, 'shipWhite', 'plaster', {
    e: [win(-45, 6, L2, 0.9, 1.4, true)],
    w: [win(-44, 3, L2, 0.9, 1.4)],
    n: [win(-50, 6, L2, 0.9, 1.4)],
    s: [win(-50, 6, L2, 0.9, 1.4, true)],
  });
  wb.solid('shipWhite', B.x0 - 0.6, L3, B.z0 - 0.6, B.x1 + 0.6, L3 + 0.25, B.z1 + 0.6);
  wb.solid('paintedMetal', B.x1 - 2.4, L2, B.z0 + 1, B.x1 - 1.2, L2 + 1.1, B.z1 - 1, 'metal'); // console
  wb.collider(B.x0 + 3, L3, (B.z0 + B.z1) / 2 - 1, B.x0 + 5, L3 + 3, (B.z0 + B.z1) / 2 + 1, 'metal');
  funnel(decor, B.x0 + 2.8, (B.z0 + B.z1) / 2 - 1.05, B.x0 + 5.2, (B.z0 + B.z1) / 2 + 1.05, L3 + 0.2, L3 + 3.4);
  wallFittings(decor, [
    ...[-49.6, -45.2].flatMap((x) => [{ kind: 'port' as const, x: x + 1.2, y: L1 + 1.7, z: B.z0, face: 'z-' as const }]),
    ...[-47, -45.3].map((x) => ({ kind: 'port' as const, x, y: L1 + 1.7, z: B.z1, face: 'z+' as const })),
    ...[-45, -40, -36].map((z) => ({ kind: 'lamp' as const, x: B.x1, y: L1 + 2.5, z, face: 'x+' as const })),
    { kind: 'port', x: B.x1, y: L1 + 1.7, z: -44.2, face: 'x+' }, { kind: 'port', x: B.x1, y: L1 + 1.7, z: -39.2, face: 'x+' },
    { kind: 'ring', x: B.x1, y: L1 + 1.5, z: -36.0, face: 'x+' }, { kind: 'ring', x: B.x1, y: L2 + 0.55, z: -38, face: 'x+' },
    { kind: 'pipe', x: B.x1, y: L1, z: -45.6, face: 'x+', h: 6.2 }, { kind: 'pipe', x: B.x0 + 6.9, y: L1, z: B.z1, face: 'z+', h: 6.2 }, { kind: 'pipe', x: B.x0 + 1, y: L1, z: B.z0, face: 'z-', h: 6.2 },
  ]);
  info.interiorLights.push(V(B.x0 + 4.5, L2 - 0.4, -40.5), V(B.x0 + 4.5, L3 - 0.4, -40.5));
  lifeboat(decor, B.x0 + 4.5, L2 + 1.6, S.z0 - 0.9, -1);
  lifeboat(decor, B.x0 + 4.5, L2 + 1.6, S.z1 + 0.9, 1);
  radarMast(decor, B.x0 + 7.5, L3 + 0.25, (B.z0 + B.z1) / 2, 4.5);
  railing(ctx, B.x0 - 0.6, B.z0 - 0.6, B.x1 + 0.6, B.z0 - 0.6, L3 + 0.25, 1.0, false);
  railing(ctx, B.x0 - 0.6, B.z1 + 0.6, B.x1 + 0.6, B.z1 + 0.6, L3 + 0.25, 1.0, false);
  info.smoke.push(V(B.x0 + 4, L3 + 4, -40.5));
}

/** The cargo hold under the open middle hatch: two stairways down, cargo, frames and lights. */
function hold(ctx: Ctx, decor: THREE.Group, info: CityInfo, H: { x0: number; z0: number; x1: number; z1: number; floor: number; ceil: number }, O: { x0: number; z0: number; x1: number; z1: number }) {
  const { wb } = ctx;
  const D = SHIP.deck;
  const t = 0.05;
  // floor, walls and the underside of the deck
  wb.visual('metalPlate', H.x0, H.floor - 0.02, H.z0, H.x1, H.floor, H.z1, false);
  wb.visual('rust', H.x0, H.floor, H.z0, H.x1, H.ceil, H.z0 + t, false);
  wb.visual('rust', H.x0, H.floor, H.z1 - t, H.x1, H.ceil, H.z1, false);
  wb.visual('rust', H.x0, H.floor, H.z0, H.x0 + t, H.ceil, H.z1, false);
  wb.visual('rust', H.x1 - t, H.floor, H.z0, H.x1, H.ceil, H.z1, false);
  // ribs and longitudinal frames
  for (let x = H.x0 + 0.6; x < H.x1; x += 1.2) {
    for (const z of [H.z0 + t, H.z1 - t - 0.18]) wb.visual('darkMetal', x - 0.06, H.floor, z, x + 0.06, H.ceil, z + 0.18, false);
  }
  for (const z of [H.z0 + 0.2, H.z1 - 0.4]) wb.visual('darkMetal', H.x0, H.ceil - 0.35, z, H.x1, H.ceil - 0.15, z + 0.2, false);
  // stairways: one up to each long edge of the hatch opening
  stairs(ctx, 'metalPlate', -19.5, -44.5, 'z+', 1.6, H.floor, D, 6.5, { rust: true });
  stairs(ctx, 'metalPlate', -15, -36.5, 'z-', 1.6, H.floor, D, 6.5);
  // hatch coaming around the opening, open where the stairs arrive
  const c = 0.3, ch = 0.7;
  wb.solid('rust', O.x0 - c, D, O.z0 - c, O.x0, D + ch, O.z1 + c, 'metal');
  wb.solid('rust', O.x1, D, O.z0 - c, O.x1 + c, D + ch, O.z1 + c, 'metal');
  wb.solid('rust', O.x0, D, O.z1, -20.4, D + ch, O.z1 + c, 'metal');
  wb.solid('rust', -18.6, D, O.z1, O.x1, D + ch, O.z1 + c, 'metal');
  wb.solid('rust', O.x0, D, O.z0 - c, -15.9, D + ch, O.z0, 'metal');
  // cargo: crates, pallets of sacks, a stack of pipes and an abandoned forklift
  for (const [x, z, r] of [[-23, -44.6, 0.1], [-23, -42.9, 0.4], [-13, -37, 0.2], [-13.2, -44.5, 0.9]] as const) prop(ctx, 'wooden_crate_01', x, H.floor, z, r, 1.6);
  forklift(ctx.brk.group, -14.6, H.floor, -42.6, 0.2);
  wb.collider(-15.6, H.floor, -43.2, -13.8, H.floor + 1.8, -42, 'metal');
  prop(ctx, 'old_military_crate', -17.8, H.floor, -36.3, 0.0, 1.4);
  prop(ctx, 'old_military_crate', -22.5, H.floor, -37, 1.6, 1.4);
  for (const [x, z] of [[-17.2, -41], [-12.9, -40.5]] as const) {
    wb.solid('wood', x - 0.6, H.floor, z - 0.5, x + 0.6, H.floor + 0.15, z + 0.5);
    wb.solid('dirt', x - 0.55, H.floor + 0.15, z - 0.45, x + 0.55, H.floor + 0.95, z + 0.45, 'dirt');
  }
  const pipe = new THREE.CylinderGeometry(0.22, 0.22, 3, 10);
  pipe.rotateZ(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(pipe, mat('rust').material);
    m.position.set(-22.35 + (i % 3) * 0.02, H.floor + 0.22 + Math.floor(i / 3) * 0.4, -39.6 + (i % 3) * 0.45 + Math.floor(i / 3) * 0.22);
    m.castShadow = true;
    decor.add(m);
  }
  wb.collider(-23.9, H.floor, -40.1, -20.8, H.floor + 0.85, -38.4, 'metal');
  for (const x of [-22.4, -13.6]) info.interiorLights.push(V(x, H.ceil - 0.4, -40.5));
  info.poi.push(V(-18, H.floor, -40.5), V(-23, H.floor, -44));
}

/** A harbour tug moored east of the ship: walk across the plank; deckhouse and wheelhouse are enterable. */
function tug(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const X0 = 31.5, X1 = 46, Z0 = -40.5, Z1 = -33.5, DK = -0.2;
  const zc = (Z0 + Z1) / 2, hw = (Z1 - Z0) / 2;
  const bow: Outline = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    bow.push([X1 - 4 + t * 4, zc - hw * (1 - Math.pow(t, 2) * 0.85)]);
  }
  for (let i = 7; i >= 0; i--) bow.push([bow[i][0], 2 * zc - bow[i][1]]);
  const ring: Outline = [];
  {
    // stern half-circle (south → west → north) + straight sides + bow
    ring.push([X0 + 2, Z0]);
    ring.push(...bow);
    ring.push([X0 + 2, Z1]);
    for (let i = 1; i < 8; i++) {
      const a = Math.PI / 2 + (i / 8) * Math.PI;
      ring.push([X0 + 2 + Math.cos(a) * 2, zc + Math.sin(a) * hw]);
    }
  }
  hullSkin(decor, ring, WATER - 2, DK, { top: '#151617', bottom: '#8a2b20', name: 'BURYA', water: WATER + 0.5, seed: 33 }, [0.3, 0.62], (x, z, v) => {
    const k = (1 - v) ** 1.3, t = Math.max(0, (x - X1 + 6) / 6), a = Math.max(0, (X0 + 3 - x) / 3);
    return [x - k * t * t * 1.6 + k * a * 1.3, zc + (z - zc) * (1 - k * (0.08 + t * 0.4 + a * 0.3))];
  });
  hullTrim(decor, ring, DK, { closed: true, strake: -0.14, strakeR: 0.17 });
  hullTrim(decor, bow, DK, { cap: 0.92, color: 0xa7431f, strake: 0.45, strakeR: 0.26 });
  deckPlate(decor, ring, DK + 0.002, 'metalPlate');
  // bulwark with a gap for the plank on the quay side
  const PL0 = 37.0, PL1 = 39.2;
  bulwark(decor, [[X0 + 2, Z0], ...bow.slice(0, 9)], DK, 0.9, 0x1b1c1e);
  bulwark(decor, [...bow.slice(8), [PL1, Z1]], DK, 0.9, 0x1b1c1e);
  bulwark(decor, [[PL0, Z1], [X0 + 2, Z1], ...ring.slice(ring.length - 7)], DK, 0.9, 0x1b1c1e);
  bulwark(decor, [ring[ring.length - 1], [X0 + 2, Z0]], DK, 0.9, 0x1b1c1e);
  tyreFenders(decor, X0 + 2.5, X1 - 4, Z1 + 0.12, DK - 0.5);
  tyreFenders(decor, X0 + 2.5, X1 - 4, Z0 - 0.12, DK - 0.5);
  // hull and deck collision: the hull is a box with a tapered bow
  wb.collider(X0, WATER - 2, Z0, X1 - 4, DK, Z1, 'metal');
  for (let i = 0; i < 4; i++) {
    const t = (i + 1) / 4;
    const h = hw * (1 - t * t * 0.85);
    wb.collider(X1 - 4 + i, WATER - 2, zc - h, X1 - 3 + i, DK, zc + h, 'metal');
    for (const sg of [-1, 1]) edge(wb, X1 - 4 + i, DK, zc + sg * h - 0.12, X1 - 3 + i, DK + 0.9, zc + sg * h + 0.12);
  }
  // bulwark collision and an invisible rail so nobody falls in the harbour
  edge(wb, X0, DK, Z0 - 0.1, X1, DK + 0.9, Z0 + 0.1);
  edge(wb, X0, DK, Z1 - 0.1, PL0, DK + 0.9, Z1 + 0.1);
  edge(wb, PL1, DK, Z1 - 0.1, X1, DK + 0.9, Z1 + 0.1);
  edge(wb, X0 - 0.1, DK, Z0, X0 + 0.1, DK + 0.9, Z1);
  edge(wb, X1 - 0.1, DK, Z0, X1 + 0.1, DK + 0.9, Z1);
  // the plank from the quay
  wb.solid('wood', PL0, DK, Z1 - 0.2, PL1, DK + 0.12, QUAY - 0.6);
  wb.collider(PL0 - 0.1, DK, Z1, PL0, DK + 2.4, QUAY).penetrable = true;
  wb.collider(PL1, DK, Z1, PL1 + 0.1, DK + 2.4, QUAY).penetrable = true;
  // deckhouse (enterable: doors both sides) with the wheelhouse on top
  const Hs = { x0: 36, z0: zc - 1.9, x1: 42, z1: zc + 1.9 };
  const h1 = DK + 2.4;
  exteriorWalls(ctx, Hs, DK, h1, 0.15, 'shipBuff', 'plasterBlue', {
    n: [door(37, 1.0, DK, 2.0), win(39, 1.4, DK, 1.0, 0.8)],
    s: [door(37, 1.0, DK, 2.0), win(39, 1.4, DK, 1.0, 0.8)],
    e: [win(zc - 0.6, 1.2, DK, 1.0, 0.8)],
  });
  wb.solid('metalPlate', Hs.x0 - 0.2, h1, Hs.z0 - 0.2, Hs.x1 + 0.2, h1 + 0.15, Hs.z1 + 0.2, 'metal');
  wb.solid('rubber', 40.2, DK, Hs.z0 + 0.2, 41.8, DK + 0.5, Hs.z1 - 0.2); // bunk / bench
  info.interiorLights.push(V(39, h1 - 0.4, zc));
  // ladder-stairs at the stern up to the roof and the wheelhouse
  stairs(ctx, 'metalPlate', 32.6, zc, 'x+', 1.0, DK, h1 + 0.15, 3.4);
  const Wh = { x0: 37.2, z0: zc - 1.4, x1: 40.6, z1: zc + 1.4 };
  const h2 = h1 + 0.15 + 2.2;
  exteriorWalls(ctx, Wh, h1 + 0.15, h2, 0.1, 'frameWhite', 'plaster', {
    w: [door(zc - 0.5, 1.0, h1 + 0.15, 1.95)],
    e: [win(Wh.z0 + 0.2, 2.4, h1 + 0.15, 0.9, 1.0)],
    n: [win(37.6, 2.6, h1 + 0.15, 0.9, 1.0)],
    s: [win(37.6, 2.6, h1 + 0.15, 0.9, 1.0)],
  });
  wb.solid('frameWhite', Wh.x0 - 0.15, h2, Wh.z0 - 0.15, Wh.x1 + 0.15, h2 + 0.12, Wh.z1 + 0.15);
  wb.solid('darkMetal', 39.8, h1 + 0.15, zc - 0.9, 40.4, h1 + 1.15, zc + 0.9, 'metal'); // helm console
  railing(ctx, Hs.x0 - 0.2, Hs.z0 - 0.2, Hs.x1 + 0.2, Hs.z0 - 0.2, h1 + 0.15, 1.0);
  railing(ctx, Hs.x0 - 0.2, Hs.z1 + 0.2, Hs.x1 + 0.2, Hs.z1 + 0.2, h1 + 0.15, 1.0);
  railing(ctx, Hs.x1 + 0.2, Hs.z0 - 0.2, Hs.x1 + 0.2, Hs.z1 + 0.2, h1 + 0.15, 1.0);
  radarMast(decor, 39, h2 + 0.12, zc, 2.6);
  // funnel, towing bitt and winch on the after deck
  wb.collider(42.3, DK, zc - 0.6, 43.3, h1 + 1.6, zc + 0.6, 'metal');
  funnel(decor, 42.25, zc - 0.65, 43.45, zc + 0.65, DK, h1 + 1.7, 0x1f2224);
  wb.collider(33.2, DK, zc + 1.6, 33.8, DK + 0.8, zc + 2.2, 'metal');
  wb.collider(34.4, DK, zc - 2.5, 35.4, DK + 0.9, zc - 1.7, 'metal');
  tugGear(decor, [33.5, zc + 1.9], [34.9, zc - 2.1], DK);
  bitts(decor, [[X1 - 2.6, DK, zc]], 'z');
  mooring(decor, [[[X1 - 3, DK + 0.92, Z1 + 0.05], [45.5, 0.35, QUAY + 0.7]], [[X0 + 2.4, DK + 0.92, Z1], [30.4, 0.35, QUAY + 0.7]]]);
  bitts(decor, [[45.5, 0, QUAY + 0.7], [30.4, 0, QUAY + 0.7]]);
  wallFittings(decor, [
    { kind: 'port', x: 41.3, y: DK + 1.5, z: Hs.z1, face: 'z+' }, { kind: 'port', x: 41.3, y: DK + 1.5, z: Hs.z0, face: 'z-' },
    { kind: 'port', x: Hs.x1, y: DK + 1.5, z: zc - 1.3, face: 'x+' }, { kind: 'port', x: Hs.x1, y: DK + 1.5, z: zc + 1.3, face: 'x+' },
    { kind: 'lamp', x: 36.4, y: DK + 2.1, z: Hs.z1, face: 'z+' }, { kind: 'lamp', x: 36.4, y: DK + 2.1, z: Hs.z0, face: 'z-' },
    { kind: 'ring', x: 38.5, y: DK + 1.2, z: Hs.z1, face: 'z+' }, { kind: 'ring', x: 38.5, y: DK + 1.2, z: Hs.z0, face: 'z-' },
    { kind: 'lamp', x: Wh.x1 + 0.1, y: h2 + 0.3, z: zc - 1, face: 'x+' }, { kind: 'lamp', x: Wh.x1 + 0.1, y: h2 + 0.3, z: zc + 1, face: 'x+' },
  ]);
  info.smoke.push(V(42.8, h1 + 2.2, zc));
  info.poi.push(V(39, DK, zc), V(38.9, h1 + 0.15, zc), V(34, DK, zc + 1.6));
}

/** Edge of a deck: the bulwark stops everything up to its top; above it only people are kept in. */
function edge(wb: Ctx['wb'], x0: number, y0: number, z0: number, x1: number, top: number, z1: number) {
  wb.collider(x0, y0, z0, x1, top, z1, 'metal');
  wb.collider(x0, top, z0, x1, y0 + 2.5, z1).penetrable = true;
}

/** Gantry crane straddling the quay rails. */
function crane(ctx: Ctx, decor: THREE.Group) {
  const { wb } = ctx;
  const x = 30;
  for (const z of [-28.6, -23.4]) for (const dx of [-5, 5]) {
    wb.solid('plasterYellow', x + dx - 0.5, 0, z - 0.5, x + dx + 0.5, 18, z + 0.5, 'metal');
    wb.visual('darkMetal', x + dx - 1.2, 0, z - 0.7, x + dx + 1.2, 0.8, z + 0.7);
  }
  wb.visual('plasterYellow', x - 6, 18, -29.2, x + 6, 19.4, -22.8);
  // boom out over the water and back over the yard
  wb.visual('plasterYellow', x - 0.8, 19.4, -52, x + 0.8, 20.6, -10);
  wb.visual('darkMetal', x - 1.6, 20.6, -26.5, x + 1.6, 23, -24.5);
  // hanging spreader with a container under the boom
  const hangZ = -36;
  cable(decor, V(x - 0.6, 19.4, hangZ), V(x - 0.6, 10.2, hangZ), 0);
  cable(decor, V(x + 0.6, 19.4, hangZ), V(x + 0.6, 10.2, hangZ), 0);
  // spreader gripping the corners of the box
  wb.visual('plasterYellow', x - 3, 10.02, hangZ - 0.25, x + 3, 10.24, hangZ + 0.25);
  for (const s of [-1, 1]) wb.visual('plasterYellow', x + s * 2.9 - 0.12, 9.94, hangZ - 1.2, x + s * 2.9 + 0.12, 10.2, hangZ + 1.2);
  container(ctx, x, 7.4, hangZ, true, 'corrugatedRed');
  // crane cab ladder platform (reachable via stairs: a sniper perch)
  slab(ctx, 'metalPlate', x - 4.6, -30.2, x + 4.6, -27.0, 8, 0.2);
  railing(ctx, x - 4.6, -30.2, x + 4.6, -30.2, 8, 1.1);
  railing(ctx, x - 4.6, -27.0, x - 1, -27.0, 8, 1.1);
  stairs(ctx, 'metalPlate', x + 3.2, -14.1, 'z-', 1.4, 0, 8, 12.9, { rust: true });
}

/** Container stacks forming lanes across the centre. */
function containers(ctx: Ctx, info: CityInfo) {
  const cols = ['corrugatedRed', 'corrugated', 'rust', 'paintedMetal'];
  const rng = new Rng(77);
  // [x, z, alongX, height, open]
  const spots: [number, number, boolean, number, boolean?][] = [
    [-44, -14, true, 2], [-44, -11.4, true, 1], [-36, -14, true, 2], [-28, -14, true, 1, true],
    [-44, -2, false, 2], [-36, 0, true, 1], [-36, 2.6, true, 2], [-26, 4, false, 1],
    [-16, -14, true, 2], [-8.5, -12, false, 1, true], [8, -14, true, 2], [16, -14, true, 1], [24, -12, false, 2],
    [10, -2, true, 1], [10, 0.6, true, 2], [18, 2, false, 1, true], [26, 0, true, 2], [34, -6, false, 1],
    [-18, 10, true, 1], [-10, 14, false, 2], [6, 12, true, 1], [14, 14, true, 2], [22, 12, false, 1],
    [36, 8, true, 2], [44, 6, false, 1], [44, -10, true, 2], [52, -14, true, 1, true],
  ];
  for (const [x, z, ax, n, open] of spots) {
    for (let i = 0; i < n; i++) container(ctx, x, i * 2.59, z, ax, cols[rng.int(0, cols.length - 1)], i === 0 && !!open);
  }
  // stairs onto a couple of stacks: elevated lanes
  stairs(ctx, 'metalPlate', -36, -7.2, 'z-', 1.4, 0, 2.59 * 2, 5.5);
  stairs(ctx, 'metalPlate', 26, 6.7, 'z-', 1.4, 0, 2.59 * 2, 5.5, { rust: true });
  // reefer generator sets and pallets between stacks
  for (const [x, z] of [[-31, -8], [3, 4], [30, -14], [-2, -18], [40, 14]] as const) prop(ctx, 'wooden_crate_01', x, 0.02, z, rng.range(0, 3), 1.5);
  for (const [x, z] of [[-22, -4], [2, 8], [34, 2]] as const) prop(ctx, 'old_military_crate', x, 0.02, z, rng.range(0, 3), 1.3);
  for (const [x, z] of [[-12, 2], [20, -20], [-40, 8]] as const) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.02, z);
  }
  // straddle carrier parked in a lane (big walk-under cover)
  const sx = -4, sz = 19;
  for (const dx of [-2.6, 2.6]) for (const dz of [-3.5, 3.5]) ctx.wb.solid('plasterYellow', sx + dx - 0.3, 0, sz + dz - 0.3, sx + dx + 0.3, 7, sz + dz + 0.3, 'metal');
  ctx.wb.solid('plasterYellow', sx - 3, 7, sz - 4, sx + 3, 8, sz + 4, 'metal');
  ctx.wb.solid('darkMetal', sx - 2.4, 7.2, sz + 2.4, sx - 0.4, 8.8, sz + 4, 'metal');
  info.poi.push(V(sx, 0.02, sz));
  placeCar(ctx.brk.group, ctx.wb.col, -20, -24.5, 0.1, {});
  placeCar(ctx.brk.group, ctx.wb.col, 48, -25.5, Math.PI + 0.2, { burned: true });
  placeCar(ctx.brk.group, ctx.wb.col, 16, 30, Math.PI / 2, {});
  info.fires.push(V(48, 0.3, -25.5));
}

/** North warehouse with roller doors, a mezzanine office and a breachable back wall. */
function warehouse(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -34, z0: 24, x1: 6, z1: 44 };
  const t = 0.3, H = 9;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.15, 0.13);
  exteriorWalls(ctx, B, 0, H, t, 'corrugated', 'concrete', {
    n: [hole(-21, -15, 0.15, 5.2), hole(-9, -3, 0.15, 5.2), door(1, 1.4, 0.15), win(-31, 3, 0.15, 3.5, 1.4)],
    s: [breach(-16, 2.4, 0.15), door(-4, 1.4, 0.15), win(-28, 3, 0.15, 3.5, 1.4, true)],
    w: [door(30, 1.4, 0.15), win(36, 3, 0.15, 3.5, 1.4)],
    e: [hole(30, 36, 0.15, 4.8), win(39, 2, 0.15, 3.5, 1.4)],
  });
  wb.solid('corrugated', B.x0 - 0.4, H, B.z0 - 0.4, B.x1 + 0.4, H + 0.25, B.z1 + 0.4, 'metal');
  // roller shutters partly down
  wb.solid('shutter', -9, 3.4, B.z0 - 0.05, -3, 5.2, B.z0 + 0.1, 'metal');
  // mezzanine office along the west wall
  const M = 3.6;
  slab(ctx, 'metalPlate', B.x0 + t, B.z0 + t, B.x0 + 10, B.z1 - t, M, 0.2);
  railing(ctx, B.x0 + 10, B.z0 + t, B.x0 + 10, B.z1 - 6, M, 1.1);
  stairs(ctx, 'metalPlate', B.x0 + 16, B.z1 - 3.5, 'x-', 1.6, 0.15, M, 6);
  for (const z of [B.z0 + 4, B.z0 + 10, B.z0 + 16]) wb.solid('darkMetal', B.x0 + 9.7, 0.15, z - 0.15, B.x0 + 10, M - 0.2, z + 0.15, 'metal');
  partition(ctx, 'z', B.z0 + t, B.z1 - 7, B.x0 + 6, M, M + 2.8, [[30, 31.4]], 'plasterBlue');
  wb.solid('wood', B.x0 + 2, M, 33, B.x0 + 4, M + 0.8, 35);
  // pallet racks for cover
  for (const rz of [30, 37]) {
    for (let x = -18; x < 2; x += 6) {
      wb.solid('paintedMetal', x, 0.15, rz - 0.6, x + 5, 0.25, rz + 0.6, 'metal');
      // people walk around the rack, bullets are stopped only by what lies on it
      wb.collider(x, 0.15, rz - 0.6, x + 5, 2.4, rz + 0.6, 'wood').penetrable = true;
      for (let k = x + 0.8; k < x + 5; k += 1.6) prop(ctx, ctx.rng.chance(0.5) ? 'cardboard_box_01' : 'wooden_crate_01', k, 0.25, rz, ctx.rng.range(-0.3, 0.3), 1.2);
    }
  }
  wb.collider(-22, 0.15, 26.5, -19.5, 1.8, 28, 'metal');
  forklift(ctx.brk.group, -20.75, 0.15, 27.25);
  for (let x = B.x0 + 6; x < B.x1; x += 8) info.interiorLights.push(V(x, H - 1, 34));
}

/** Harbour office: two floors, west, near blue's start. */
function office(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -64, z0: 2, x1: -50, z1: 18 };
  const t = 0.3, F2 = 3.4;
  slab(ctx, 'tiles', B.x0, B.z0, B.x1, B.z1, 0.15, 0.13);
  exteriorWalls(ctx, B, 0, F2, t, 'plasterBlue', 'plaster', {
    e: [door(5, 1.6, 0.15), win(9, 2, 0.15, 0.9, 1.5, true), door(14, 1.4, 0.15)],
    w: [door(9, 1.4, 0.15)],
    n: [win(-60, 2, 0.15), win(-55, 2, 0.15)],
    s: [win(-61, 2, 0.15, 0.9, 1.5, true), boardedDoor(-55, 1.4, 0.15)],
  });
  partition(ctx, 'x', B.x0 + t, B.x1 - t, 10, 0.15, F2, [[-58, -56.6]], 'plaster');
  slab(ctx, 'wood', B.x0, B.z0, B.x1, B.z1, F2, 0.25, [{ x0: B.x0 + t, z0: B.z0 + t, x1: B.x0 + 2.2, z1: B.z0 + 6 }]);
  stairs(ctx, 'wood', B.x0 + 1.25, B.z0 + 6, 'z-', 1.8, 0.15, F2, 5.4, { style: 'cottage' });
  exteriorWalls(ctx, B, F2, F2 + 3, t, 'plasterBlue', 'plaster', {
    e: [win(4, 2, F2), win(8, 2, F2, 0.9, 1.5, true), win(13, 2, F2)],
    n: [win(-60, 2, F2), win(-55, 2, F2)],
    s: [win(-61, 2, F2), win(-55, 2, F2, 0.9, 1.5, true)],
    w: [win(12, 2, F2)],
  });
  wb.solid('concrete', B.x0 - 0.3, F2 + 3, B.z0 - 0.3, B.x1 + 0.3, F2 + 3.3, B.z1 + 0.3);
  for (const [x, z] of [[-60, 6], [-54, 6], [-60, 14]] as const) wb.solid('wood', x - 1, 0.15, z - 0.5, x + 1, 0.95, z + 0.5);
  for (const [x, z] of [[-58, 8], [-54, 14]] as const) wb.solid('wood', x - 1, F2, z - 0.5, x + 1, F2 + 0.8, z + 0.5);
  info.interiorLights.push(V(-57, F2 - 0.5, 6), V(-57, F2 - 0.5, 14), V(-57, F2 + 2.5, 10));
}

/** Grain silos and the loading tower: east, near red's start. */
function silos(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  for (const [x, z] of [[46, 26], [54, 26], [62, 26], [46, 36], [54, 36], [62, 36]] as const) {
    const r = 3.6, h = 18;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), mat('concrete').material);
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    decor.add(m);
    const top = new THREE.Mesh(new THREE.ConeGeometry(r * 1.02, 1.2, 28), mat('concreteDark').material);
    top.position.set(x, h + 0.6, z);
    decor.add(top);
    wb.collider(x - r * 0.86, 0, z - r * 0.86, x + r * 0.86, h, z + r * 0.86);
  }
  // conveyor gallery over the road
  wb.visual('corrugated', 38, 12, 30, 66, 14, 32);
  for (const x of [40, 50, 60]) wb.solid('darkMetal', x - 0.2, 0, 30.8, x + 0.2, 12, 31.2, 'metal');
  // loading shed under the silos (enterable ground floor)
  const B = { x0: 40, z0: 16, x1: 66, z1: 22 };
  exteriorWalls(ctx, B, 0, 4, 0.3, 'concreteDark', 'concrete', {
    s: [hole(44, 50, 0, 3.6), hole(56, 62, 0, 3.6)],
    n: [door(52, 1.4, 0)],
    w: [door(18.3, 1.4, 0)],
    e: [door(18.3, 1.4, 0)],
  });
  wb.solid('concrete', B.x0 - 0.3, 4, B.z0 - 0.3, B.x1 + 0.3, 4.3, B.z1 + 0.3);
  info.interiorLights.push(V(48, 3.6, 19), V(58, 3.6, 19));
  dumpster(ctx, 37, 14, 0.3);
  info.smoke.push(V(70, 2, 40));
}

/** Customs post with a barrier on the access road (east). */
function customs(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 52, z0: -8, x1: 62, z1: 2 };
  exteriorWalls(ctx, B, 0, 3, 0.25, 'plasterYellow', 'plaster', {
    w: [door(-6, 1.4, 0), win(-2.5, 2.4, 0, 1.0, 1.3, true)],
    e: [door(-4, 1.4, 0)],
    n: [win(55, 2, 0, 1.0, 1.3)],
    s: [win(57, 2, 0, 1.0, 1.3, true)],
  });
  wb.solid('metalPlate', B.x0 - 1, 3, B.z0 - 1, B.x1 + 1, 3.2, B.z1 + 1);
  wb.solid('wood', 55, 0, -6, 59, 1.0, -5);
  info.interiorLights.push(V(57, 2.6, -3));
  // barrier arm + booth
  wb.solid('darkMetal', 48.8, 0, -18.2, 49.2, 1.1, -17.8, 'metal');
  wb.visual('corrugatedRed', 49, 1.0, -18.1, 57, 1.12, -17.9, false);
  sandbags(ctx, 46, -4, 4, false, 3);
  sandbags(ctx, 50, 8, 4, true, 3);
  prop(ctx, 'concrete_road_barrier', 40, 0.02, -20, 0, 1.2);
}

function lighting(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  for (const [x, z] of [[-40, -22], [-6, -22], [24, -20], [56, -22], [-30, 18], [20, 20], [-8, -2], [36, -2]] as const) {
    wb.solid('darkMetal', x - 0.18, 0, z - 0.18, x + 0.18, 14, z + 0.18, 'metal');
    wb.visual('darkMetal', x - 1.2, 14, z - 0.3, x + 1.2, 14.6, z + 0.3, false);
    info.lamps.push(V(x, 13.6, z));
  }
  for (const [x, z, r] of [[-60, 22, Math.PI], [-46, -20, 0], [10, 22, Math.PI], [64, -20, 0]] as const) {
    prop(ctx, 'street_lamp_01', x, 0.02, z, r, 1.5, false);
    wb.collider(x - 0.15, 0, z - 0.15, x + 0.15, 5.8, z + 0.15, 'metal');
    info.lamps.push(V(x, 5.4, z + (r ? -0.3 : 0.3)));
  }
  // navigation light on the ship's mast
  info.lamps.push(V(-12, SHIP.deck + 11.5, -40.5));
  void decor;
}

function boundary(ctx: Ctx) {
  const { wb } = ctx;
  const H = 3.2;
  const run = (x0: number, z0: number, x1: number, z1: number) => wb.solid('concrete', x0, 0, z0, x1, H, z1);
  run(MAP.x0 - 0.4, QUAY, MAP.x0, MAP.z1);
  run(MAP.x1, QUAY, MAP.x1 + 0.4, MAP.z1);
  run(MAP.x0, MAP.z1, MAP.x1, MAP.z1 + 0.4);
  wb.collider(MAP.x0 - 2, WATER - 4, MAP.z0 - 4, MAP.x0 - 0.3, 50, MAP.z1 + 2);
  wb.collider(MAP.x1 + 0.3, WATER - 4, MAP.z0 - 4, MAP.x1 + 2, 50, MAP.z1 + 2);
  wb.collider(MAP.x0 - 2, 0, MAP.z1 + 0.3, MAP.x1 + 2, 50, MAP.z1 + 2);
  // the quay edge: an invisible rail keeps players out of the water (except onto the gangways)
  let a = MAP.x0;
  for (const [g0, g1] of [[-38, -35], [2, 5], [37.0, 39.2]]) {
    wb.collider(a, 0, QUAY - 0.9, g0, 2.2, QUAY - 0.7).penetrable = true;
    a = g1;
  }
  wb.collider(a, 0, QUAY - 0.9, MAP.x1, 2.2, QUAY - 0.7).penetrable = true;
  // around the ship: nobody walks off the deck into the sea
  wb.collider(SHIP.x0 - 1, 0, SHIP.z0 - 1.2, SHIP.x1 + 10, 30, SHIP.z0 - 0.2).penetrable = true;
  wb.collider(SHIP.x0 - 1.2, 0, SHIP.z0 - 1, SHIP.x0 - 0.2, 30, QUAY).penetrable = true;
  wb.collider(SHIP.x1 + 8.6, 0, SHIP.z0 - 1, SHIP.x1 + 9.6, 30, QUAY).penetrable = true;
  // invisible rail along the quay side of the deck, open at the gangways
  let b = SHIP.x0;
  for (const [g0, g1] of [[-38, -35], [2, 5]]) {
    wb.collider(b, SHIP.deck, SHIP.z1 - 0.05, g0, SHIP.deck + 2.6, SHIP.z1 + 0.15).penetrable = true;
    b = g1;
  }
  wb.collider(b, SHIP.deck, SHIP.z1 - 0.05, SHIP.x1 + 9, SHIP.deck + 2.6, SHIP.z1 + 0.15).penetrable = true;
  fence(ctx, 30, 44, 30, 26, 2.4, true);
}

function breakwater(ctx: Ctx, decor: THREE.Group) {
  const { wb } = ctx;
  // distant breakwater and a lighthouse across the water
  wb.visual('concreteDark', -120, WATER - 1, -150, 120, 1.2, -146, false);
  const lh = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 16, 16), mat('plaster').material);
  lh.position.set(70, 8, -148);
  decor.add(lh);
}

function layout(ctx: Ctx, info: CityInfo) {
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(V(-67 + (i % 2) * 1.5, 0.02, -18 + i * 3.6));
    info.spawns.red.push(V(67 - (i % 2) * 1.5, 0.02, -18 + i * 3.0));
  }
  info.spawns.blue.push(V(-62, 0.02, 28), V(-56, 0.02, 40));
  info.spawns.red.push(V(68, 0.02, 12), V(62, 0.02, 42.5));
  info.objectives.dom.push(V(-24, SHIP.deck, -35.3), V(0, 0.02, -6), V(-14, 0.15, 33));
  info.objectives.sites.push(V(-12, SHIP.deck, -35.3), V(-26, 0.15, 33));
  info.objectives.buy.push(V(-60, 0.02, -10), V(-57, 0.15, 10), V(-38, 0.02, -24), V(0, 0.02, 2), V(20, 0.02, 8), V(-14, 0.15, 40), V(-36.5, SHIP.deck, -36));
  info.poi.push(
    V(-40, SHIP.deck, -40.5), V(-24, SHIP.deck, -36), V(-12, SHIP.deck, -45), V(4, SHIP.deck, -38), V(-46, SHIP.deck + 3.2, -40.5),
    V(-50, 0.02, -26), V(-20, 0.02, -26), V(10, 0.02, -26), V(40, 0.02, -26), V(30, 8, -28.6),
    V(-40, 0.02, -8), V(-20, 0.02, -8), V(0, 0.02, -8), V(20, 0.02, -8), V(40, 0.02, -2),
    V(-30, 0.02, 8), V(-6, 0.02, 6), V(14, 0.02, 6), V(30, 0.02, 10), V(-24, 0.15, 30), V(-4, 0.15, 40), V(-28, 3.6, 36),
    V(-57, 0.15, 6), V(-57, 3.4, 14), V(53, 0.02, 19), V(57, 0.02, -3), V(-36, 5.18, -14), V(26, 5.18, 0),
  );
  sandbags(ctx, -60, -20, 4, true, 3);
  sandbags(ctx, -46, 22, 4, false, 3);
  prop(ctx, 'old_military_crate', -66, 0.02, 22, 0.2, 1.3);
  for (let i = 0; i < 8; i++) rubble(ctx, ctx.rng.range(-48, 48), ctx.rng.range(-20, 18), 1.0, 5, 0.02);
}
