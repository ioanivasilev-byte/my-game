import * as THREE from 'three';
import { skyline, undergrowth } from './Scenery';
import { Rng } from '../core/math';
import type { Ctx } from './Structures';
import { slab, stairs, railing } from './Structures';
import { exteriorWalls, partition, win, door, hole, boardedDoor, breach } from './Layout';
import { metroHulk, metroModel } from './RailCars';
import { placeCar, createBus } from './Vehicles';
import { prop, kiosk, bench, rubble, sandbags, dumpster, tree, fence } from './Props';
import { assets } from '../assets/AssetManager';
import type { CityInfo } from './CityMap';
import { metroCar, gangway, cableRun, danglingCable } from './MetroDetail';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Street level above the station. */
const ST = 6;
/** Track bed in the trench and tunnels. */
const BED = -1.3;
/** Station hall (underground box). */
const HALL = { x0: -40, x1: 40, z0: -14, z1: 14 };
/** The trench with both tracks, continuing into the tunnels. */
const TRENCH = { z0: -6.5, z1: 6.5 };
const TRACKS = [-3.2, 3.2];
const MAP = { x0: -64, x1: 64, z0: -46, z1: 46 };

/**
 * METRO — an abandoned underground station under a city square.
 * Underground: two side platforms, a trench with two tracks, a stranded train you can walk through,
 * a mezzanine footbridge and dark tunnels that lead to emergency stairs.
 * Street level (6 m up): a square with the station pavilion, a road with wrecks and two buildings.
 * Blue starts in the north-west streets, red in the south-east.
 */
export function buildMetro(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [],
    smoke: [],
    bounds: { minX: MAP.x0 - 2, maxX: MAP.x1 + 2, minZ: MAP.z0 - 2, maxZ: MAP.z1 + 2 },
    minimapRoads: [{ x0: MAP.x0, z0: 20, x1: MAP.x1, z1: 30 }, { x0: MAP.x0, z0: -30, x1: MAP.x1, z1: -20 }],
  };
  ground(ctx);
  hall(ctx, info);
  trench(ctx);
  train(ctx, info, decor);
  mezzanine(ctx);
  tunnels(ctx, info, decor);
  wires(ctx, info, decor);
  street(ctx, info);
  buildings(ctx, info);
  boundary(ctx);
  skyline(ctx, decor, { seed: 78, count: 44, near: 92, far: 155, low: 18, high: 56, kinds: ['panel', 'panel', 'brick'] });
  layout(ctx, info);
  undergrowth(ctx, info, 44, 0.8, ST);
  return info;
}

// ---------------------------------------------------------------------------
const SHAFT_W = { x0: -61.5, x1: -58.5, z0: TRENCH.z1, z1: 16 };
const SHAFT_E = { x0: 58.5, x1: 61.5, z0: -16, z1: TRENCH.z0 };
/** Stairwells from the platforms up to the square. */
const WELLS = [
  { x0: -40, x1: -30, z0: 9.6, z1: 12.8, dir: 'x-' as const, z: 11.2 },
  { x0: 30, x1: 40, z0: 9.6, z1: 12.8, dir: 'x+' as const, z: 11.2 },
  { x0: -40, x1: -30, z0: -12.8, z1: -9.6, dir: 'x-' as const, z: -11.2 },
  { x0: 30, x1: 40, z0: -12.8, z1: -9.6, dir: 'x+' as const, z: -11.2 },
];
/** Light wells: open to the sky, railings at street level. */
const LIGHTWELLS = [
  { x0: -18, x1: -10, z0: -3, z1: 3 },
  { x0: 10, x1: 18, z0: -3, z1: 3 },
];

function ground(ctx: Ctx) {
  const { wb } = ctx;
  // far ground outside the playable block
  slab(ctx, 'asphalt', -160, -160, 160, 160, ST, 0.4, [{ x0: MAP.x0 - 0.4, z0: MAP.z0 - 0.4, x1: MAP.x1 + 0.4, z1: MAP.z1 + 0.4 }], false, false);
  // the city block itself is solid up to street level, except the station, the tunnels and the shafts
  const tunnelW = { x0: MAP.x0, z0: TRENCH.z0, x1: HALL.x0, z1: TRENCH.z1 };
  const tunnelE = { x0: HALL.x1, z0: TRENCH.z0, x1: MAP.x1, z1: TRENCH.z1 };
  slab(ctx, 'pavers', MAP.x0, MAP.z0, MAP.x1, MAP.z1, ST, ST - BED, [HALL, tunnelW, tunnelE, SHAFT_W, SHAFT_E], true, false);
  // tunnel roofs
  for (const t of [tunnelW, tunnelE]) {
    slab(ctx, 'pavers', t.x0, t.z0, t.x1, t.z1, ST, 1.6, [], true, true);
    wb.visual('concreteDark', t.x0, ST - 1.62, t.z0, t.x1, ST - 1.6, t.z1, false);
  }
  // street surfaces painted over the block top
  wb.visual('asphalt', MAP.x0, ST, 20, MAP.x1, ST + 0.02, 30, false);
  wb.visual('asphalt', MAP.x0, ST, -30, MAP.x1, ST + 0.02, -20, false);
  for (const z of [25, -25]) for (let x = MAP.x0 + 2; x < MAP.x1 - 2; x += 6) wb.visual('roadPaint', x, ST + 0.02, z - 0.08, x + 3, ST + 0.03, z + 0.08, false);
  for (const z of [19.8, 30, -30.2, -20]) wb.solid('curb', MAP.x0, ST, z, MAP.x1, ST + 0.14, z + 0.2);
}

/** Station hall: tiled walls, columns, platforms and a ceiling with stairwells and light wells. */
function hall(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const H = HALL;
  // platforms (top at 0) on both sides of the trench
  wb.solid('floorConcrete', H.x0, BED, TRENCH.z1, H.x1, 0, H.z1);
  wb.solid('floorConcrete', H.x0, BED, H.z0, H.x1, 0, TRENCH.z0);
  wb.visual('pavers', H.x0, 0, TRENCH.z1, H.x1, 0.01, H.z1, false);
  wb.visual('pavers', H.x0, 0, H.z0, H.x1, 0.01, TRENCH.z0, false);
  // yellow safety lines at the platform edges
  for (const z of [TRENCH.z1 + 0.35, TRENCH.z0 - 0.5]) wb.visual('plasterYellow', H.x0, 0.01, z, H.x1, 0.02, z + 0.15, false);
  // wall cladding (tiles) on the four sides of the hall, above platform level; they cast shadow, or the low sun would shine in through the ground
  const c = 0.06;
  wb.visual('metroTile', H.x0, 0, H.z1 - c, H.x1, ST - 0.5, H.z1);
  wb.visual('metroTile', H.x0, 0, H.z0, H.x1, ST - 0.5, H.z0 + c);
  wb.visual('metroTile', H.x0, 0, H.z0, H.x0 + c, ST - 0.5, TRENCH.z0);
  wb.visual('metroTile', H.x0, 0, TRENCH.z1, H.x0 + c, ST - 0.5, H.z1);
  wb.visual('metroTile', H.x1 - c, 0, H.z0, H.x1, ST - 0.5, TRENCH.z0);
  wb.visual('metroTile', H.x1 - c, 0, TRENCH.z1, H.x1, ST - 0.5, H.z1);
  wb.visual('plasterBlue', H.x0, 2.2, H.z1 - c - 0.01, H.x1, 2.6, H.z1 - c, false);
  wb.visual('plasterBlue', H.x0, 2.2, H.z0 + c, H.x1, 2.6, H.z0 + c + 0.01, false);
  // ceiling slab with stairwells and light wells
  slab(ctx, 'concrete', H.x0, H.z0, H.x1, H.z1, ST, 0.6, [...WELLS, ...LIGHTWELLS], true, true);
  // ceiling beams over the trench
  for (let x = H.x0 + 4; x < H.x1; x += 8) wb.visual('concreteDark', x - 0.3, ST - 1.1, H.z0, x + 0.3, ST - 0.6, H.z1, false);
  // columns along both platform edges (cover)
  for (let x = H.x0 + 6; x < H.x1 - 3; x += 8) {
    if (Math.abs(x) < 4) continue;
    for (const z of [TRENCH.z1 + 1.6, TRENCH.z0 - 1.6]) {
      wb.solid('metroTile', x - 0.45, 0, z - 0.45, x + 0.45, ST - 0.6, z + 0.45);
      wb.visual('darkMetal', x - 0.5, 0, z - 0.5, x + 0.5, 0.2, z + 0.5, false);
    }
  }
  // stairs up to the square
  for (const w of WELLS) {
    const start = w.dir === 'x-' ? w.x1 : w.x0;
    stairs(ctx, 'floorConcrete', start, w.z, w.dir, 3.2, 0, ST, 10);
    // side wall between the stairs and the platform
    const inner = w.z > 0 ? w.z0 - 0.15 : w.z1;
    wb.solid('metroTile', w.x0, 0, inner, w.x1, ST - 0.6, inner + 0.15);
    railing(ctx, w.x0, w.z > 0 ? w.z0 - 0.1 : w.z1 + 0.1, w.x1, w.z > 0 ? w.z0 - 0.1 : w.z1 + 0.1, ST, 1.0);
  }
  for (const l of LIGHTWELLS) {
    railing(ctx, l.x0, l.z0, l.x1, l.z0, ST, 1.1);
    railing(ctx, l.x0, l.z1, l.x1, l.z1, ST, 1.1);
    railing(ctx, l.x0, l.z0, l.x0, l.z1, ST, 1.1);
    railing(ctx, l.x1, l.z0, l.x1, l.z1, ST, 1.1);
  }
  // benches, kiosks, vending machines, debris
  for (const x of [-22, -6, 22]) {
    bench(ctx, x, H.z1 - 1.0, true);
    bench(ctx, x + 4, H.z0 + 1.0, true);
  }
  wb.solid('paintedMetal', 4, 0, H.z1 - 1.2, 5.4, 2.1, H.z1 - 0.1, 'metal');
  wb.solid('corrugatedRed', 6, 0, H.z1 - 1.2, 7.2, 2.1, H.z1 - 0.1, 'metal');
  wb.solid('paintedMetal', -9, 0, H.z0 + 0.1, -7.6, 2.1, H.z0 + 1.2, 'metal');
  // ticket booth on the south platform (enterable, window counter)
  const TB = { x0: 18, z0: H.z0 + 0.1, x1: 24, z1: H.z0 + 4 };
  exteriorWalls(ctx, TB, 0, 2.6, 0.15, 'paintedMetal', 'plaster', {
    s: [win(19, 2.2, 0, 1.0, 1.2, true), door(22, 1.2, 0)],
    w: [win(-13.5, 1.2, 0, 1.0, 1.2)],
  });
  wb.solid('metalPlate', TB.x0, 2.6, TB.z0, TB.x1, 2.75, TB.z1);
  for (let i = 0; i < 6; i++) rubble(ctx, ctx.rng.range(H.x0 + 3, H.x1 - 3), ctx.rng.chance(0.5) ? ctx.rng.range(8, 12) : ctx.rng.range(-12, -8), 0.9, 5, 0);
  prop(ctx, 'trashbag', -14, 0, 12.6, 0.4, 1, false);
  prop(ctx, 'cardboard_box_01', 28, 0, -12.8, 0.2, 1.2);
  prop(ctx, 'old_military_crate', -26, 0, -9.5, 1.4, 1.3);
  prop(ctx, 'wooden_crate_01', 12, 0, 9.4, 0.6, 1.4);
  sandbags(ctx, -2, 9.2, 4, true, 3);
  // lighting: fluorescent strips along both platforms (some dead)
  for (let x = H.x0 + 4; x < H.x1; x += 10) {
    info.interiorLights.push(V(x, ST - 1.4, 10.5));
    if (x % 20 !== 4 && x + 5 < 38) info.interiorLights.push(V(x + 5, ST - 1.4, -10.5));
  }
}

/** Trench between the platforms: track bed, rails, ladders and maintenance steps. */
function trench(ctx: Ctx) {
  const { wb } = ctx;
  slab(ctx, 'gravel', MAP.x0, TRENCH.z0, MAP.x1, TRENCH.z1, BED, 0.4);
  for (const tz of TRACKS) {
    for (let x = MAP.x0; x < MAP.x1; x += 1.1) wb.visual('wood', x, BED, tz - 1.1, x + 0.24, BED + 0.1, tz + 1.1, false);
    for (const off of [-0.72, 0.72]) wb.visual('rail', MAP.x0, BED + 0.1, tz + off - 0.04, MAP.x1, BED + 0.2, tz + off + 0.04, false);
  }
  // concrete divider stub between the tracks (low cover)
  for (const [x0, x1] of [[-34, -24], [12, 22]] as const) wb.solid('concreteDark', x0, BED, -0.4, x1, BED + 1.0, 0.4);
  // steps from the track bed up to each platform at both hall ends
  for (const x of [HALL.x0 + 2.5, HALL.x1 - 2.5]) {
    stairs(ctx, 'concrete', x, TRENCH.z1 - 2.1, 'z+', 1.4, BED, 0, 2.0);
    stairs(ctx, 'concrete', x, TRENCH.z0 + 2.1, 'z-', 1.4, BED, 0, 2.0);
  }
}

/** Stranded three-car train on the north track: walk through the cars from platform to platform. */
function train(ctx: Ctx, info: CityInfo, decor: THREE.Group) {
  const { wb } = ctx;
  const z = TRACKS[1];
  const W = 1.45;
  for (const [x0, x1, cabW, cabE] of [[-37, -21.5, true, false], [-21, -5.5, false, true], [6, 21.5, true, true]] as const) {
    metroCar(decor, x0, x1, z, W, 0, { lit: x0 > 0, doors: [2.2, 7.1, 12].map((d) => x0 + d) });
    const B = { x0, z0: z - W, x1, z1: z + W };
    // car floor at platform level bridges the trench
    wb.collider(x0, BED + 0.2, z - W, x1, 0, z + W, 'metal');
    wb.visual('darkMetal', x0, -0.16, z - W, x1, 0, z + W, false);
    wb.visual('floorConcrete', x0 + 0.1, 0, z - W + 0.1, x1 - 0.1, 0.01, z + W - 0.1, false);
    const doors = (a: number) => [door(a + 2.2, 1.4, 0, 2.0), door(a + 7.1, 1.4, 0, 2.0), door(a + 12, 1.4, 0, 2.0)];
    const wins = (a: number) => [win(a + 0.6, 1.3, 0, 0.95, 0.9), win(a + 4.2, 2.4, 0, 0.95, 0.9, true), win(a + 9.1, 2.4, 0, 0.95, 0.9), win(a + 13.9, 1.2, 0, 0.95, 0.9, true)];
    exteriorWalls(ctx, B, 0, 2.5, 0.08, 'metroSkin', 'metroLining', {
      n: [...doors(x0), ...wins(x0)],
      s: [...doors(x0), ...wins(x0)],
      w: [door(z - 0.5, 1.0, 0, 1.95)],
      e: [door(z - 0.5, 1.0, 0, 1.95)],
    }, 'metroFrame');
    wb.solid('metroLining', x0, 2.5, z - W, x1, 2.76, z + W, 'metal');
    for (const s of [-1, 1]) wb.visual('metroSkin', x0, 2.5, z + s * (W + 0.004) - 0.004, x1, 2.76, z + s * (W + 0.004) + 0.004, false);
    // seats inside along the windows
    for (const s of [-1, 1]) for (const a of [0.6, 4.2, 9.1, 13.9]) wb.collider(x0 + a, 0, z + s * (W - 0.55), x0 + a + 1.2, 0.48, z + s * (W - 0.08), 'wood');
    metroModel(decor, x0, x1, z, W, 0, [2.2, 7.1, 12].map((d) => x0 + d), [0.6, 4.2, 9.1, 13.9].map((d) => x0 + d), { cabW, cabE, rail: BED + 0.14 });
    info.interiorLights.push(V((x0 + x1) / 2, 2.3, z));
  }
  // gaps between cars: gangway plates
  wb.solid('metalPlate', -21.5, -0.1, z - 0.6, -21, 0, z + 0.6, 'metal');
  gangway(decor, -21.25, z, 0);
  // a derailed car on the south track at the east end (big cover, blocks the trench partly)
  const dz = TRACKS[0];
  wb.collider(26, BED, dz - 1.4, 39, BED + 2.6, dz + 1.6, 'metal');
  metroHulk(decor, 26, 39, dz + 0.1, 1.5, BED);
  for (let i = 0; i < 4; i++) rubble(ctx, 27 + i * 3, dz - 2.2, 1.1, 5, BED);
}

/** Mezzanine footbridge across the hall with stairs down to both platforms. */
function mezzanine(ctx: Ctx) {
  const { wb } = ctx;
  const Y = 3.1;
  slab(ctx, 'metalPlate', -2.8, HALL.z0 + 0.1, 2.8, HALL.z1 - 0.1, Y, 0.3);
  railing(ctx, -2.8, TRENCH.z0 - 1, -2.8, TRENCH.z1 + 1, Y, 1.1);
  railing(ctx, 2.8, TRENCH.z0 - 1, 2.8, TRENCH.z1 + 1, Y, 1.1);
  for (const x of [-2.6, 2.6]) for (const zz of [TRENCH.z1 + 0.3, TRENCH.z0 - 0.3]) wb.solid('metroTile', x - 0.2, 0, zz - 0.2, x + 0.2, Y - 0.3, zz + 0.2);
  // side plates: partial cover up on the bridge
  for (const x of [-2.84, 2.78]) wb.visual('paintedMetal', x, Y, TRENCH.z0, x + 0.06, Y + 0.6, TRENCH.z1, false);
  stairs(ctx, 'metalPlate', 8.5, HALL.z1 - 2.6, 'x-', 2.4, 0, Y, 5.7);
  stairs(ctx, 'metalPlate', -8.5, HALL.z0 + 2.6, 'x+', 2.4, 0, Y, 5.7);
}

/** Dark tunnels east and west with emergency stairs up to the street. */
function tunnels(ctx: Ctx, info: CityInfo, decor: THREE.Group) {
  const { wb } = ctx;
  // concrete lining
  for (const [x0, x1] of [[MAP.x0, HALL.x0], [HALL.x1, MAP.x1]] as const) {
    // (the lining leaves a gap where the emergency stairs leave the tunnel)
    const west = x0 < 0;
    const gap = west ? SHAFT_W : SHAFT_E;
    for (const [a, b] of [[x0, gap.x0], [gap.x1, x1]] as const) {
      if (west) {
        wb.visual('concreteDark', a, BED, TRENCH.z1 - 0.06, b, ST - 1.6, TRENCH.z1);
      } else {
        wb.visual('concreteDark', a, BED, TRENCH.z0, b, ST - 1.6, TRENCH.z0 + 0.06);
      }
    }
    if (west) wb.visual('concreteDark', x0, BED, TRENCH.z0, x1, ST - 1.6, TRENCH.z0 + 0.06);
    else wb.visual('concreteDark', x0, BED, TRENCH.z1 - 0.06, x1, ST - 1.6, TRENCH.z1);
    // cable trays and pipes on the walls
    for (const z of [TRENCH.z1 - 0.2, TRENCH.z0 + 0.1]) {
      wb.visual('darkMetal', x0, 2.4, z, x1, 2.5, z + 0.1, false);
      wb.visual('rust', x0, 3.1, z, x1, 3.25, z + 0.1, false);
    }
    // a few wall lamps, mostly broken
    for (let x = x0 + 6; x < x1 - 2; x += 12) info.interiorLights.push(V(x, 3.5, 0));
  }
  // walkway along the north wall of each tunnel (raised side path)
  for (const [x0, x1] of [[MAP.x0, HALL.x0], [HALL.x1, MAP.x1]] as const) wb.solid('concrete', x0, BED, TRENCH.z1 - 1.0, x1, -0.4, TRENCH.z1);
  // collapsed ends
  for (const x of [MAP.x0 + 1, MAP.x1 - 1]) {
    wb.solid('concreteDark', x - 1, BED, TRENCH.z0, x + 1, ST - 1.6, TRENCH.z1);
    for (let i = 0; i < 6; i++) rubble(ctx, x + (x < 0 ? 2.5 : -2.5) + ctx.rng.range(-1, 1), ctx.rng.range(-5, 5), 1.4, 6, BED);
  }
  // emergency stairs: west tunnel → north street, east tunnel → south street
  stairs(ctx, 'concrete', -60, TRENCH.z1, 'z+', 3, BED, ST, SHAFT_W.z1 - SHAFT_W.z0);
  stairs(ctx, 'concrete', 60, TRENCH.z0, 'z-', 3, BED, ST, SHAFT_E.z1 - SHAFT_E.z0, { style: 'broken' });
  // exit huts over the shafts
  for (const [s, open] of [[SHAFT_W, 'n'], [SHAFT_E, 's']] as const) {
    const B = { x0: s.x0 - 0.3, z0: s.z0, x1: s.x1 + 0.3, z1: s.z1 };
    const top = ST + 2.7;
    wb.solid('concreteDark', B.x0, ST, B.z0, B.x0 + 0.3, top, B.z1);
    wb.solid('concreteDark', B.x1 - 0.3, ST, B.z0, B.x1, top, B.z1);
    if (open === 'n') wb.solid('concreteDark', B.x0, ST, B.z0, B.x1, top, B.z0 + 0.3);
    else wb.solid('concreteDark', B.x0, ST, B.z1 - 0.3, B.x1, top, B.z1);
    wb.solid('metalPlate', B.x0 - 0.2, top, B.z0 - 0.2, B.x1 + 0.2, top + 0.2, B.z1 + 0.2);
    info.interiorLights.push(V((s.x0 + s.x1) / 2, ST + 2.3, (s.z0 + s.z1) / 2));
  }
  // a second car stranded in the west tunnel: walk-through, with steps up from the track bed
  const z = TRACKS[0];
  const W = 1.45;
  const [x0, x1] = [-56, -44];
  wb.collider(x0, BED + 0.2, z - W, x1, 0, z + W, 'metal');
    wb.visual('darkMetal', x0, -0.16, z - W, x1, 0, z + W, false);
  wb.visual('floorConcrete', x0 + 0.1, 0, z - W + 0.1, x1 - 0.1, 0.01, z + W - 0.1, false);
  const tDoors = [door(x0 + 2.2, 1.4, 0, 2.0), door(x0 + 7.1, 1.4, 0, 2.0)];
  const tWins = [win(x0 + 0.6, 1.3, 0, 0.95, 0.9), win(x0 + 4.2, 2.4, 0, 0.95, 0.9, true), win(x0 + 9.1, 2.4, 0, 0.95, 0.9)];
  exteriorWalls(ctx, { x0, z0: z - W, x1, z1: z + W }, 0, 2.5, 0.08, 'metroSkin', 'metroLining', {
    n: [...tDoors, ...tWins],
    s: [...tDoors, ...tWins],
    w: [door(z - 0.5, 1.0, 0, 1.95)],
    e: [door(z - 0.5, 1.0, 0, 1.95)],
  }, 'metroFrame');
  wb.solid('metroLining', x0, 2.5, z - W, x1, 2.76, z + W, 'metal');
    for (const s of [-1, 1]) wb.visual('metroSkin', x0, 2.5, z + s * (W + 0.004) - 0.004, x1, 2.76, z + s * (W + 0.004) + 0.004, false);
  for (const s of [-1, 1]) for (const a of [0.6, 4.2, 9.1]) wb.collider(x0 + a, 0, z + s * (W - 0.55), x0 + a + 1.2, 0.48, z + s * (W - 0.08), 'wood');
  metroModel(decor, x0, x1, z, W, 0, [x0 + 2.2, x0 + 7.1], [x0 + 0.6, x0 + 4.2, x0 + 9.1], { cabW: true, cabE: true, rail: BED + 0.14 });
  // steps up to the doors (the floor is 1.3 m above the track bed)
  for (const d of [x0 + 2.2, x0 + 7.1]) {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const top = BED + 0.43 * (k + 1);
        const za = z + s * (W + 0.3 * (3 - k)), zb = z + s * (W + 0.3 * (2 - k));
        wb.solid('metalPlate', d, BED, Math.min(za, zb), d + 1.4, top, Math.max(za, zb), 'metal');
      }
    }
  }
  metroCar(decor, x0, x1, z, W, 0, { lit: false, doors: [x0 + 2.2, x0 + 7.1] });
  info.interiorLights.push(V((x0 + x1) / 2, 2.3, z));
  info.smoke.push(V(-63, 1, 0));
}

/** Street level: the square over the station, two roads, wrecks and the station pavilion. */
function street(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  // pavilions over the four stairwells (open on the stair side)
  for (const w of WELLS) {
    const top = ST + 3.2;
    const north = w.z > 0;
    wb.solid('concrete', w.x0, ST, north ? w.z1 : w.z0 - 0.3, w.x1, top, north ? w.z1 + 0.3 : w.z0);
    wb.solid('concrete', w.x0, ST, north ? w.z0 - 0.25 : w.z1 + 0.05, w.x1, ST + 1.0, north ? w.z0 - 0.05 : w.z1 + 0.25);
    wb.solid('glass', w.x0, ST + 1.0, north ? w.z0 - 0.25 : w.z1 + 0.05, w.x1, top, north ? w.z0 - 0.05 : w.z1 + 0.25, 'glass');
    const back = w.dir === 'x-' ? w.x1 - 0.3 : w.x0;
    wb.solid('concrete', back, ST, w.z0 - 0.3, back + 0.3, top, w.z1 + 0.3);
    wb.solid('metalPlate', w.x0 - 0.4, top, w.z0 - 0.6, w.x1 + 0.4, top + 0.25, w.z1 + 0.6);
    wb.visual('corrugatedRed', w.x0 - 0.42, top - 0.6, w.z0 - 0.62, w.x1 + 0.42, top, w.z1 + 0.62, false);
  }
  // planters and benches on the square
  for (const [x, z] of [[-24, 8], [24, -8], [-4, -10], [4, 10]] as const) {
    wb.solid('concrete', x - 1.6, ST, z - 1.6, x + 1.6, ST + 0.6, z + 1.6);
    wb.visual('dirt', x - 1.45, ST + 0.6, z - 1.45, x + 1.45, ST + 0.62, z + 1.45, false);
  }
  for (const [x, z] of [[-26, 0], [26, 0]] as const) {
    wb.solid('concrete', x - 0.5, ST, z - 3.5, x + 0.5, ST + 1.1, z + 3.5);
  }
  kiosk({ ...ctx, wb: offsetWb(ctx, ST) }, 0, 16.5);
  kiosk({ ...ctx, wb: offsetWb(ctx, ST) }, -6, -16.5);
  // wrecks on the roads
  const up = new THREE.Group();
  up.position.y = ST;
  ctx.brk.group.add(up);
  for (const [x, z, r, o] of [
    [-44, 24, 0.2, {}], [-18, 26.4, Math.PI + 0.1, { burned: true }], [12, 23, -0.3, {}], [44, 26.5, Math.PI, {}],
    [-34, -23.5, 0.1, {}], [-2, -26, Math.PI - 0.25, {}], [30, -23, 0.4, { burned: true }],
  ] as const) placeCarAt(ctx, x, z, r, o);
  createBusAt(ctx, 20, 25.6);
  for (const [x, z] of [[-10, 27.5], [52, -24]] as const) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, ST, z);
  }
  info.fires.push(V(-18, ST + 0.3, 26.4), V(30, ST + 0.3, -23));
  // street lamps
  for (const x of [-48, -24, 0, 24, 48]) {
    for (const [z, r] of [[18.8, Math.PI], [-18.8, 0]] as const) {
      prop(ctx, 'street_lamp_01', x, ST, z, r, 1.5, false);
      wb.collider(x - 0.15, ST, z - 0.15, x + 0.15, ST + 5.8, z + 0.15, 'metal');
      info.lamps.push(V(x, ST + 5.4, z + (r ? -0.3 : 0.3)));
    }
  }
  // dead trees along the pavements
  for (const x of [-56, -36, -8, 16, 40]) treeAt(ctx, x, 32.5);
  for (const x of [-50, -20, 8, 36, 56]) treeAt(ctx, x, -32.5);
  // barricades
  for (const [x, z, r] of [[-52, 15, 0], [52, -15, 0], [0, 33, 0], [-30, -16.8, 0.2]] as const) prop(ctx, 'concrete_road_barrier', x, ST, z, r, 1.2);
  sandbagsAt(ctx, -46, 14, 5, true);
  sandbagsAt(ctx, 46, -14, 5, true);
}

/** Two enterable buildings at street level: a shop block (north) and an office block (south). */
function buildings(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  // north: two-storey shop building
  {
    const B = { x0: -30, z0: 34, x1: 2, z1: 45.6 };
    const t = 0.3, F2 = ST + 3.6;
    slab(ctx, 'tiles', B.x0, B.z0, B.x1, B.z1, ST + 0.15, 0.15);
    exteriorWalls(ctx, B, ST, F2, t, 'brick', 'plaster', {
      n: [win(-28, 3.5, ST, 0.4, 2.4, true), door(-23.5, 2, ST + 0.15), win(-20.5, 3.5, ST, 0.4, 2.4), win(-14, 3.5, ST, 0.4, 2.4, true), door(-9.5, 2, ST + 0.15), win(-6.5, 3.5, ST, 0.4, 2.4)],
      w: [door(38, 1.4, ST + 0.15)],
      e: [win(37, 2, ST, 1, 1.4), boardedDoor(41.5, 1.4, ST + 0.15)],
    });
    partition(ctx, 'z', B.z0 + t, B.z1 - t, -14, ST + 0.15, F2, [[38, 39.4]], 'plasterYellow');
    slab(ctx, 'wood', B.x0, B.z0, B.x1, B.z1, F2, 0.25, [{ x0: B.x0 + t, z0: B.z1 - 2.2, x1: B.x0 + 6, z1: B.z1 - t }]);
    stairs(ctx, 'wood', B.x0 + 6, B.z1 - 1.25, 'x-', 1.8, ST + 0.15, F2, 5.6, { style: 'cottage' });
    exteriorWalls(ctx, B, F2, F2 + 3.2, t, 'brick', 'plaster', {
      n: [win(-28, 1.6, F2), win(-24, 1.6, F2, 0.9, 1.5, true), win(-19, 1.6, F2), win(-13, 1.6, F2), win(-8, 1.6, F2, 0.9, 1.5, true), win(-3, 1.6, F2)],
      e: [win(38, 1.6, F2)],
      w: [win(40, 1.6, F2)],
    });
    wb.solid('concrete', B.x0 - 0.3, F2 + 3.2, B.z0 - 0.3, B.x1 + 0.3, F2 + 3.5, B.z1 + 0.3);
    for (const x of [-26, -18, -10, -2]) wb.solid('wood', x - 1.2, ST + 0.15, 42, x + 1.2, ST + 1.1, 43);
    prop(ctx, 'cardboard_box_01', -16, ST + 0.15, 36, 0.4, 1.2);
    prop(ctx, 'wooden_crate_01', -6, F2, 40, 0.2, 1.4);
    info.interiorLights.push(V(-22, F2 - 0.5, 40), V(-7, F2 - 0.5, 40), V(-14, F2 + 2.7, 40));
  }
  // south: office block with a breach into the back alley
  {
    const B = { x0: 6, z0: -45.6, x1: 34, z1: -34 };
    const t = 0.3, F2 = ST + 3.4;
    slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, ST + 0.15, 0.15);
    exteriorWalls(ctx, B, ST, F2, t, 'panelGrey', 'plasterBlue', {
      s: [win(8, 2, ST, 0.9, 1.5), door(12, 1.8, ST + 0.15), win(16, 2, ST, 0.9, 1.5, true), win(21, 2, ST, 0.9, 1.5), door(25.5, 1.8, ST + 0.15), win(29, 2, ST, 0.9, 1.5)],
      e: [door(-40, 1.4, ST + 0.15)],
      w: [breach(-41, 2, ST + 0.15)],
    });
    partition(ctx, 'x', B.x0 + t, B.x1 - t, -40, ST + 0.15, F2, [[14, 15.4], [26, 27.4]], 'plaster');
    slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, F2, 0.25, [{ x0: B.x1 - 6, z0: B.z0 + t, x1: B.x1 - t, z1: B.z0 + 2.2 }]);
    stairs(ctx, 'concrete', B.x1 - 6, B.z0 + 1.25, 'x+', 1.8, ST + 0.15, F2, 5.5, { style: 'broken' });
    exteriorWalls(ctx, B, F2, F2 + 3, t, 'panelGrey', 'plaster', {
      s: [win(8, 2, F2, 0.9, 1.4), win(13, 2, F2, 0.9, 1.4, true), win(18, 2, F2, 0.9, 1.4), win(23, 2, F2, 0.9, 1.4), win(28, 2, F2, 0.9, 1.4, true)],
      w: [win(-42, 2, F2, 0.9, 1.4)],
      e: [win(-42, 2, F2, 0.9, 1.4)],
    });
    wb.solid('concrete', B.x0 - 0.3, F2 + 3, B.z0 - 0.3, B.x1 + 0.3, F2 + 3.3, B.z1 + 0.3);
    for (const x of [10, 16, 22, 28]) wb.solid('wood', x - 1, ST + 0.15, -37.5, x + 1, ST + 0.9, -36.6);
    for (const x of [10, 20, 30]) wb.solid('wood', x - 1, F2, -38, x + 1, F2 + 0.8, -37);
    info.interiorLights.push(V(12, F2 - 0.5, -38), V(26, F2 - 0.5, -38), V(20, F2 + 2.5, -40));
  }
  // smaller blocks: a garage row (north-east) and a ruin (south-west) for cover
  for (let i = 0; i < 4; i++) {
    const x0 = 14 + i * 5;
    wb.solid('brickDark', x0, ST, 40.6, x0 + 4.6, ST + 2.6, 45.6);
    wb.solid('shutter', x0 + 0.4, ST + 0.5, 40.4, x0 + 4.2, ST + 2.4, 40.6, 'metal');
  }
  wb.solid('brick', -46, ST, -44, -34, ST + 2.8, -43.6);
  wb.solid('brick', -46, ST, -44, -45.6, ST + 1.8, -36);
  wb.solid('brick', -38, ST, -40, -37.6, ST + 1.2, -36);
  for (let i = 0; i < 5; i++) rubble(ctx, ctx.rng.range(-45, -34), ctx.rng.range(-43, -36), 1.2, 6, ST);
  dumpsterAt(ctx, -52, 38);
  dumpsterAt(ctx, 54, -40);
  fenceAt(ctx, 36, 34, 60, 34);
}

// ---- helpers that place ground-level props at street height -----------------
function offsetWb(ctx: Ctx, dy: number) {
  const wb = ctx.wb;
  return new Proxy(wb, {
    get(target, key) {
      if (key === 'solid' || key === 'visual' || key === 'collider') {
        const fn = (target as unknown as Record<string, (...a: unknown[]) => unknown>)[key as string].bind(target);
        return (...a: unknown[]) => {
          if (key === 'collider') return fn(a[0], (a[1] as number) + dy, a[2], a[3], (a[4] as number) + dy, ...a.slice(5));
          return fn(a[0], a[1], (a[2] as number) + dy, a[3], a[4], (a[5] as number) + dy, ...a.slice(6));
        };
      }
      if (key === 'mb') {
        return new Proxy(target.mb, {
          get(mb, k) {
            if (k === 'addTransformed') return (mk: string, geo: THREE.BufferGeometry, m: THREE.Matrix4, o?: object) => mb.addTransformed(mk, geo, new THREE.Matrix4().makeTranslation(0, dy, 0).multiply(m), o);
            const v = (mb as unknown as Record<string | symbol, unknown>)[k];
            return typeof v === 'function' ? v.bind(mb) : v;
          },
        });
      }
      return (target as unknown as Record<string | symbol, unknown>)[key];
    },
  });
}
const raised = (ctx: Ctx): Ctx => ({ ...ctx, wb: offsetWb(ctx, ST) });
function sandbagsAt(ctx: Ctx, x: number, z: number, len: number, alongX: boolean) {
  // sandbags are instanced at ground level; at street height use a solid low wall of bags instead
  const hx = alongX ? len / 2 : 0.3, hz = alongX ? 0.3 : len / 2;
  ctx.wb.solid('dirt', x - hx, ST, z - hz, x + hx, ST + 0.6, z + hz, 'dirt');
}
function treeAt(ctx: Ctx, x: number, z: number) {
  // instanced trees are placed at y = 0; put a planter box at street height and plant the tree on it
  ctx.wb.solid('concrete', x - 0.9, ST, z - 0.9, x + 0.9, ST + 0.4, z + 0.9);
  ctx.wb.visual('dirt', x - 0.8, ST + 0.4, z - 0.8, x + 0.8, ST + 0.42, z + 0.8, false);
  tree(ctx, x, z, Math.abs(Math.round(x)), 1, ST + 0.4);
}
function dumpsterAt(ctx: Ctx, x: number, z: number) {
  dumpster(raised(ctx), x, z, 0.2);
}
function fenceAt(ctx: Ctx, x0: number, z0: number, x1: number, z1: number) {
  fence(raised(ctx), x0, z0, x1, z1, 2.2);
}
function placeCarAt(ctx: Ctx, x: number, z: number, r: number, o: { burned?: boolean }) {
  placeCar(ctx.brk.group, ctx.wb.col, x, z, r, { ...o, y: ST });
}
function createBusAt(ctx: Ctx, x: number, z: number) {
  createBus(ctx.brk.group, ctx.wb.col, x, z, true, ST);
}

/** Cabling: bundles along the tunnel walls and trench sides, and torn live ends hanging down that spark. */
function wires(ctx: Ctx, info: CityInfo, decor: THREE.Group) {
  const rng = new Rng(4411);
  // tunnels: three cables on each wall, above the old cable trays
  for (const [x0, x1] of [[MAP.x0 + 2, HALL.x0], [HALL.x1, MAP.x1 - 2]] as const) {
    cableRun(decor, x0, x1, TRENCH.z1, -1, 3.7, rng);
    cableRun(decor, x0, x1, TRENCH.z0, 1, 3.7, rng);
  }
  // hall: along both sides of the trench, under the platform edge
  cableRun(decor, HALL.x0, HALL.x1, TRENCH.z1, -1, -0.45, rng);
  cableRun(decor, HALL.x0, HALL.x1, TRENCH.z0, 1, -0.45, rng);
  // torn ends: from the ceiling beams over the platforms and the trench, and off the tunnel walls
  const BEAM = ST - 1.1;
  const ends: [THREE.Vector3, THREE.Vector3][] = [
    [V(-20, BEAM, 9.6), V(-19.6, 2.35, 9.9)],
    [V(12, BEAM, -10.2), V(12.3, 2.3, -10.6)],
    [V(28, BEAM, 11), V(27.6, 2.4, 11.3)],
    [V(-4, BEAM, -3.2), V(-3.6, BED + 2.3, -3.4)],
    [V(-36, BEAM, -9.8), V(-35.7, 2.35, -10.1)],
    [V(-52, 3.75, TRENCH.z1 - 0.2), V(-51.6, 0.95, TRENCH.z1 - 0.5)],
    [V(-61, 3.75, TRENCH.z0 + 0.2), V(-60.4, BED + 1.9, TRENCH.z0 + 0.6)],
    [V(47, 3.75, TRENCH.z1 - 0.2), V(47.4, 0.9, TRENCH.z1 - 0.55)],
    [V(56, 3.75, TRENCH.z0 + 0.2), V(55.5, BED + 1.9, TRENCH.z0 + 0.6)],
  ];
  info.sparks = ends.map(([top, end]) => danglingCable(decor, top, end, rng));
}

function boundary(ctx: Ctx) {
  const { wb } = ctx;
  const H = 3.2;
  wb.solid('concrete', MAP.x0 - 0.4, ST, MAP.z0, MAP.x0, ST + H, MAP.z1);
  wb.solid('concrete', MAP.x1, ST, MAP.z0, MAP.x1 + 0.4, ST + H, MAP.z1);
  wb.solid('concrete', MAP.x0, ST, MAP.z0 - 0.4, MAP.x1, ST + H, MAP.z0);
  wb.solid('concrete', MAP.x0, ST, MAP.z1, MAP.x1, ST + H, MAP.z1 + 0.4);
  wb.collider(MAP.x0 - 2, BED, MAP.z0 - 2, MAP.x0 - 0.3, 50, MAP.z1 + 2);
  wb.collider(MAP.x1 + 0.3, BED, MAP.z0 - 2, MAP.x1 + 2, 50, MAP.z1 + 2);
  wb.collider(MAP.x0 - 2, BED, MAP.z0 - 2, MAP.x1 + 2, 50, MAP.z0 - 0.3);
  wb.collider(MAP.x0 - 2, BED, MAP.z1 + 0.3, MAP.x1 + 2, 50, MAP.z1 + 2);
}


function layout(ctx: Ctx, info: CityInfo) {
  void ctx;
  // spawns: blue north-west streets, red south-east streets
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(V(-62 + (i % 2) * 1.6, ST, 18.5 + i * 2.4));
    info.spawns.red.push(V(62 - (i % 2) * 1.6, ST, -18.5 - i * 2.4));
  }
  info.spawns.blue.push(V(-48, ST, 40), V(-40, ST, 36));
  info.spawns.red.push(V(48, ST, -40), V(40, ST, -36));
  info.objectives.dom.push(V(-20, 0, 10.5), V(0, ST, 0), V(20, 0, -10.5));
  info.objectives.sites.push(V(-8, 0, -10.5), V(20, ST, 38));
  info.objectives.buy.push(V(-56, ST, 24), V(56, ST, -24), V(-30, 0, 11), V(30, 0, -11), V(0, 3.1, 0), V(-14, ST + 0.15, 40), V(20, ST + 0.15, -40));
  info.poi.push(
    V(-34, 0, 10.5), V(-20, 0, 10.5), V(-8, 0, 10.5), V(8, 0, 10.5), V(24, 0, 10.5), V(-30, 0, -10.5), V(-14, 0, -10.5), V(8, 0, -10.5), V(30, 0, -10.5),
    V(0, 3.1, 0), V(-10, 0, 3.2), V(10, 0, 3.2), V(-20, BED, -3.2), V(10, BED, -3.2), V(-52, BED, 0), V(52, BED, 0),
    V(-30, ST, 0), V(30, ST, 0), V(0, ST, 10), V(0, ST, -10), V(-40, ST, 25), V(0, ST, 25), V(40, ST, 25), V(-40, ST, -25), V(0, ST, -25), V(40, ST, -25),
    V(-20, ST + 0.15, 40), V(-8, ST + 3.6, 40), V(20, ST + 0.15, -40), V(14, ST + 3.4, -40), V(-60, ST, 20), V(60, ST, -20),
  );
}
