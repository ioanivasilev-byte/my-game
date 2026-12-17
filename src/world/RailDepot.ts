import * as THREE from 'three';
import { Rng } from '../core/math';
import type { Ctx } from './Structures';
import { slab, stairs, railing, wall } from './Structures';
import { exteriorWalls, partition, win, door, hole, boardedDoor, breach } from './Layout';
import { placeCar } from './Vehicles';
import { prop, container, cable, fence, rubble, sandbags, dumpster, bench } from './Props';
import { assets } from '../assets/AssetManager';
import { mat } from './Materials';
import type { CityInfo } from './CityMap';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Rail track centre lines (along X). */
const TRACKS = [-20, -12, -4, 4, 12];
const YARD = { x0: -50, x1: 52 };

/**
 * RAIL DEPOT — a run-down freight yard on the edge of the city.
 * West: passenger station and platform (blue). East: maintenance depot and fuel tanks (red).
 * Centre: five tracks crowded with wagons, a footbridge and a signal box.
 * North: locomotive shed. South: raised loading-dock warehouse and a container stack.
 */
export function buildRailDepot(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [],
    smoke: [],
    bounds: { minX: -80, maxX: 80, minZ: -60, maxZ: 60 },
    minimapRoads: [{ x0: YARD.x0, z0: -24, x1: YARD.x1, z1: 16 }],
  };
  ground(ctx);
  tracks(ctx);
  wagons(ctx, decor);
  station(ctx, info);
  footbridge(ctx);
  signalBox(ctx, info);
  shed(ctx, info);
  warehouse(ctx, info);
  containerYard(ctx);
  depot(ctx, decor, info);
  waterTower(ctx, decor);
  lighting(ctx, decor, info);
  boundary(ctx);
  skyline(ctx);
  layout(ctx, info);
  return info;
}

// ---------------------------------------------------------------------------
function ground(ctx: Ctx) {
  slab(ctx, 'gravel', -150, -150, 150, 150, 0, 0.4);
  // ballast bed under the yard is a touch darker: concrete aprons around buildings
  slab(ctx, 'floorConcrete', -80, 16, 80, 60, 0.02, 0.02, [], true, false);
  slab(ctx, 'asphalt', -80, -60, 80, -28, 0.02, 0.02, [], true, false);
  slab(ctx, 'pavers', -80, -28, -56, 16, 0.02, 0.02, [], true, false);
}

function tracks(ctx: Ctx) {
  const { wb } = ctx;
  for (const tz of TRACKS) {
    for (let x = YARD.x0 - 4; x < YARD.x1 + 4; x += 1.1) wb.visual('wood', x, 0.02, tz - 1.15, x + 0.24, 0.12, tz + 1.15, false);
    for (const off of [-0.72, 0.72]) wb.visual('rail', YARD.x0 - 4, 0.12, tz + off - 0.04, YARD.x1 + 4, 0.22, tz + off + 0.04, false);
    // buffer stops at both ends
    for (const x of [YARD.x0 - 4, YARD.x1 + 4]) {
      wb.solid('paintedMetal', x - 0.4, 0, tz - 1.3, x + 0.4, 1.1, tz + 1.3, 'metal');
      wb.visual('corrugatedRed', x - 0.45, 0.7, tz - 1.0, x + 0.45, 0.95, tz + 1.0, false);
    }
  }
  // tracks curving into the locomotive shed (along Z)
  for (const tx of [-27, -13, 1]) {
    for (let z = 16; z < 52; z += 1.1) wb.visual('wood', tx - 1.15, 0.02, z, tx + 1.15, 0.1, z + 0.24, false);
    for (const off of [-0.72, 0.72]) wb.visual('rail', tx + off - 0.04, 0.1, 16, tx + off + 0.04, 0.2, 52, false);
  }
}

// ---------------------------------------------------------------------------
type WagonKind = 'box' | 'tank' | 'flat' | 'hopper';

function wagon(ctx: Ctx, decor: THREE.Group, kind: WagonKind, x0: number, x1: number, z: number, color = 'corrugatedRed') {
  const { wb } = ctx;
  const len = x1 - x0;
  // undercarriage, bogies and couplers
  wb.visual('darkMetal', x0 + 0.3, 0.6, z - 1.2, x1 - 0.3, 1.0, z + 1.2);
  for (const bx of [x0 + 2, x1 - 2]) {
    wb.visual('darkMetal', bx - 1.2, 0.2, z - 1.05, bx + 1.2, 0.75, z + 1.05);
    for (const wx of [bx - 0.8, bx + 0.8]) for (const wz of [-0.72, 0.72]) wb.visual('rust', wx - 0.42, 0.12, z + wz - 0.06, wx + 0.42, 0.96, z + wz + 0.06, false);
  }
  wb.visual('darkMetal', x0 - 0.5, 0.75, z - 0.15, x0, 0.95, z + 0.15, false);
  wb.visual('darkMetal', x1, 0.75, z - 0.15, x1 + 0.5, 0.95, z + 0.15, false);
  // under the wagon is open: low collider only on the bogies so players can crawl-peek underneath
  wb.collider(x0 + 0.3, 0.12, z - 1.2, x1 - 0.3, 1.0, z + 1.2, 'metal');
  if (kind === 'box') {
    wb.solid(color, x0, 1.0, z - 1.45, x1, 4.0, z + 1.45, 'metal');
    wb.visual('darkMetal', x0 - 0.05, 3.95, z - 1.5, x1 + 0.05, 4.15, z + 1.5);
    // vertical ribs and a sliding door
    for (let x = x0 + 0.7; x < x1 - 0.3; x += 1.4) for (const s of [-1, 1]) wb.visual('darkMetal', x - 0.05, 1.0, z + s * 1.45 - 0.04, x + 0.05, 4.0, z + s * 1.45 + 0.04, false);
    const mid = (x0 + x1) / 2;
    for (const s of [-1, 1]) wb.visual('rust', mid - 1.2, 1.05, z + s * 1.52 - 0.04, mid + 1.2, 3.8, z + s * 1.52 + 0.04, false);
  } else if (kind === 'tank') {
    const r = 1.35;
    const geo = new THREE.CylinderGeometry(r, r, len - 0.6, 24, 1);
    geo.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat(color).material);
    m.position.set((x0 + x1) / 2, 2.4, z);
    m.castShadow = m.receiveShadow = true;
    decor.add(m);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(color).material);
      cap.scale.y = 0.35;
      cap.rotation.z = (s * -Math.PI) / 2;
      cap.position.set((s < 0 ? x0 + 0.3 : x1 - 0.3), 2.4, z);
      cap.castShadow = true;
      decor.add(cap);
    }
    // dome + walkway
    wb.visual('darkMetal', (x0 + x1) / 2 - 0.5, 3.7, z - 0.5, (x0 + x1) / 2 + 0.5, 4.0, z + 0.5);
    wb.collider(x0 + 0.2, 1.0, z - r, x1 - 0.2, 2.4 + r, z + r, 'metal');
  } else if (kind === 'hopper') {
    wb.solid(color, x0 + 0.4, 1.6, z - 1.45, x1 - 0.4, 3.9, z + 1.45, 'metal');
    for (const hx of [x0 + len * 0.3, x0 + len * 0.7]) wb.visual('rust', hx - 1.3, 0.9, z - 1.0, hx + 1.3, 1.6, z + 1.0);
    wb.visual('gravel', x0 + 0.6, 3.6, z - 1.3, x1 - 0.6, 3.92, z + 1.3, false);
  } else {
    // flat wagon carrying a container
    wb.solid('wood', x0, 1.0, z - 1.35, x1, 1.2, z + 1.35);
    container(ctx, (x0 + x1) / 2, 1.2, z, true, color);
  }
}

function wagons(ctx: Ctx, decor: THREE.Group) {
  const [t1, t2, t3, t4, t5] = TRACKS;
  // track 1 (south)
  wagon(ctx, decor, 'box', -44, -30, t1, 'corrugatedRed');
  wagon(ctx, decor, 'tank', -26, -14, t1, 'paintedMetal');
  wagon(ctx, decor, 'hopper', 4, 16, t1, 'rust');
  wagon(ctx, decor, 'box', 30, 44, t1, 'corrugated');
  // track 2
  wagon(ctx, decor, 'box', -36, -22, t2, 'corrugated');
  wagon(ctx, decor, 'box', -6, 8, t2, 'corrugatedRed');
  wagon(ctx, decor, 'tank', 20, 32, t2, 'darkMetal');
  // track 3 — main line, mostly clear: a long sight line through the yard
  wagon(ctx, decor, 'flat', -20, -8, t3, 'corrugatedRed');
  wagon(ctx, decor, 'box', 38, 50, t3, 'rust');
  // track 4
  wagon(ctx, decor, 'tank', -44, -32, t4, 'paintedMetal');
  wagon(ctx, decor, 'box', -16, -2, t4, 'rust');
  wagon(ctx, decor, 'flat', 12, 24, t4, 'corrugated');
  // track 5 (north)
  wagon(ctx, decor, 'box', -30, -16, t5, 'corrugatedRed');
  wagon(ctx, decor, 'hopper', 2, 14, t5, 'rust');
  wagon(ctx, decor, 'box', 30, 44, t5, 'corrugated');
  // derailed boxcar lying on its side: a big piece of cover in the middle
  ctx.wb.solid('corrugatedRed', 26, 0, 6.2, 38, 2.9, 9.6, 'metal');
  ctx.wb.visual('darkMetal', 26, 2.9, 6.6, 38, 3.1, 9.2);
  for (let i = 0; i < 5; i++) rubble(ctx, 28 + i * 2.5, 9.8, 1.2, 6, 0.02);
}

// ---------------------------------------------------------------------------
/** Passenger station hall with platform canopy (blue side). */
function station(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -74, z0: -16, x1: -58, z1: 10 };
  const t = 0.35, H = 6.5;
  slab(ctx, 'tiles', B.x0, B.z0, B.x1, B.z1, 0.15, 0.13);
  exteriorWalls(ctx, B, 0, H, t, 'brick', 'plasterYellow', {
    n: [win(-71, 2.4, 0.15, 1.2, 3.4), door(-66.8, 2.2, 0.15, 3), win(-62.5, 2.4, 0.15, 1.2, 3.4, true)],
    s: [win(-71, 2.4, 0.15, 1.2, 3.4, true), door(-66.8, 2.2, 0.15, 3), win(-62.5, 2.4, 0.15, 1.2, 3.4)],
    w: [win(-12, 2, 0.15, 1.2, 3.4), door(-4, 2.4, 0.15, 3), win(4, 2, 0.15, 1.2, 3.4, true)],
    e: [door(-12.5, 2.4, 0.15, 3), win(-7, 2.4, 0.15, 1.2, 3.4, true), hole(-2.5, 1.5, 0.15, 3.6), win(4, 2.4, 0.15, 1.2, 3.4)],
  });
  // cornice and roof
  wb.visual('concrete', B.x0 - 0.3, H, B.z0 - 0.3, B.x1 + 0.3, H + 0.45, B.z1 + 0.3);
  wb.solid('metalPlate', B.x0, H + 0.45, B.z0, B.x1, H + 0.7, B.z1);
  // station sign
  wb.visual('darkMetal', B.x1 + 0.05, 4.6, -6, B.x1 + 0.2, 5.6, 0, false);
  // ticket office: partition with a counter window
  partition(ctx, 'z', B.z0 + t, B.z1 - t, -69, 0.15, 3.4, [[1.5, 3]], 'plaster');
  wb.solid('wood', -69.4, 0.15, -9, -68.6, 1.15, -4);
  // benches and clutter in the waiting hall
  for (const z of [-11, -5, 1, 6]) bench(ctx, -63, z, false);
  prop(ctx, 'trashbag', -59, 0.15, -14.5, 0.3, 1, false);
  info.interiorLights.push(V(-66, 5.5, -9), V(-66, 5.5, 3));
  // raised platform along the yard with canopy
  const P = { x0: -56, z0: -26, x1: -50, z1: 18 };
  wb.solid('concrete', P.x0, 0, P.z0, P.x1, 0.9, P.z1);
  wb.visual('roadPaint', P.x1 - 0.35, 0.9, P.z0, P.x1 - 0.2, 0.91, P.z1, false);
  // ramps at both ends
  for (const [z, dir] of [[P.z0 - 3, 'z+'], [P.z1 + 3, 'z-']] as const) stairs(ctx, 'concrete', -53, z, dir, 6, 0, 0.9, 3);
  // gap between hall and platform
  slab(ctx, 'pavers', B.x1, -26, P.x0, 18, 0.02, 0.02, [], true, false);
  for (let z = P.z0 + 2; z < P.z1; z += 7) {
    wb.solid('darkMetal', -53.15, 0.9, z - 0.15, -52.85, 4.6, z + 0.15, 'metal');
    if (z % 2 === 0) info.lamps.push(V(-53, 4.2, z));
  }
  wb.solid('corrugated', -56.5, 4.6, P.z0, -49.5, 4.75, P.z1, 'metal');
  for (const z of [-18, -4, 10]) bench(ctx, -54.5, z, false);
}

/** Steel footbridge spanning the yard: vertical play and a long overwatch. */
function footbridge(ctx: Ctx) {
  const { wb } = ctx;
  const X0 = 20.7, X1 = 23.3, Y = 6;
  slab(ctx, 'metalPlate', X0, -28, X1, 18, Y, 0.25);
  for (const z of [-24, -16, -8, 0, 8, 16]) for (const x of [X0 + 0.15, X1 - 0.15]) wb.solid('darkMetal', x - 0.15, 0, z - 0.15, x + 0.15, Y - 0.25, z + 0.15, 'metal');
  railing(ctx, X0, -28, X0, 18, Y, 1.1);
  railing(ctx, X1, -28, X1, 18, Y, 1.1);
  // side plates give partial cover up top
  for (const x of [X0 - 0.04, X1 - 0.02]) wb.visual('paintedMetal', x, Y, -28, x + 0.06, Y + 0.55, 18, false);
  stairs(ctx, 'metalPlate', 22, -38, 'z+', 2.6, 0, Y, 10);
  stairs(ctx, 'metalPlate', 22, 28, 'z-', 2.6, 0, Y, 10);
  railing(ctx, X0, -38, X0, -28, 1.0, 1.0, false);
  railing(ctx, X1, 18, X1, 28, 1.0, 1.0, false);
}

/** Two-storey signal box overlooking the yard. */
function signalBox(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -14, z0: 17, x1: -6, z1: 23 };
  const t = 0.25;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.15, 0.13);
  exteriorWalls(ctx, B, 0, 3.5, t, 'brickDark', 'plaster', {
    n: [door(-8.2, 1.3, 0.15)],
    e: [win(19, 1.4, 0.15, 1.0, 1.3, true)],
    w: [boardedDoor(19.5, 1.2, 0.15)],
  });
  // upper floor: glazed cabin
  slab(ctx, 'wood', B.x0, B.z0, B.x1, B.z1, 3.5, 0.2, [{ x0: B.x0 + t, z0: 21.2, x1: -9.4, z1: B.z1 - t }]);
  const big = (a: number, w: number, glass = false) => win(a, w, 3.5, 0.9, 1.6, glass);
  exteriorWalls(ctx, B, 3.5, 6.4, t, 'plasterGreen', 'plaster', {
    n: [big(-13.2, 2.2), big(-10.4, 2.2, true), big(-7.8, 1.4)],
    s: [big(-12.5, 2.5)],
    e: [big(18, 4)],
    w: [big(18, 4, true)],
  });
  wb.solid('metalPlate', B.x0 - 0.4, 6.4, B.z0 - 0.4, B.x1 + 0.4, 6.65, B.z1 + 0.4);
  stairs(ctx, 'wood', B.x0 + t, 22.1, 'x+', 1.3, 0.15, 3.5, 4.6);
  wb.solid('darkMetal', -12.8, 3.5, 17.4, -8, 4.4, 18.2, 'metal'); // lever frame
  info.interiorLights.push(V(-10, 6.0, 20));
}

/** Locomotive shed (north). */
function shed(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -34, z0: 30, x1: 10, z1: 54 };
  const t = 0.35, H = 10;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.15, 0.13);
  const bays = [-30.5, -16.5, -2.5].map((x) => hole(x, x + 7, 0.15, 6.8));
  const clere = (a0: number, a1: number) => {
    const r: { from: number; to: number; bottom: number; top: number; kind: 'window' }[] = [];
    for (let a = a0 + 1.5; a < a1 - 2.5; a += 3.5) r.push({ from: a, to: a + 2, bottom: 7.4, top: 9.0, kind: 'window' });
    return r;
  };
  exteriorWalls(ctx, B, 0, H, t, 'brickDark', undefined, {
    n: [...bays, ...clere(B.x0, B.x1).filter((o) => !bays.some((b) => o.to > b.from && o.from < b.to))],
    s: [...clere(B.x0, B.x1).filter((o) => o.to <= -13.5 || o.from >= -10), breach(-13.4, 3, 0.15, 2.6)],
    w: [door(40, 2, 0.15, 2.6), ...clere(B.z0, B.z1).filter((o) => o.from > 43)],
    e: [door(36, 2.2, 0.15, 2.6), boardedDoor(47, 1.6, 0.15), ...clere(B.z0, B.z1).filter((o) => o.from > 39 && o.to < 46)],
  });
  wb.solid('corrugated', B.x0 - 0.4, H, B.z0 - 0.4, B.x1 + 0.4, H + 0.25, B.z1 + 0.4, 'metal');
  for (let x = B.x0 + 3; x < B.x1; x += 6) {
    wb.visual('darkMetal', x - 0.1, H - 0.6, B.z0, x + 0.1, H - 0.4, B.z1, false);
    wb.visual('darkMetal', x - 0.05, H - 1.6, B.z0, x + 0.05, H - 1.5, B.z1, false);
    info.interiorLights.push(V(x, H - 1.8, 42));
  }
  // inspection pits between rails are covered with grating (walkable)
  for (const tx of [-27, -13, 1]) wb.visual('darkMetal', tx - 0.6, 0.15, 31, tx + 0.6, 0.16, 52, false);
  // locomotive on the middle road
  loco(ctx, -13, 34, 50);
  // workshop clutter
  for (const [x, z] of [[-30, 48], [-22, 36], [4, 48], [6, 36]] as const) prop(ctx, 'wooden_crate_01', x, 0.15, z, 0.3, 1.4);
  prop(ctx, 'old_military_crate', -21, 0.15, 48, 1.2, 1.3);
  wb.solid('paintedMetal', -8, 0.15, 44, -6, 1.1, 49, 'metal'); // workbench
  wb.solid('darkMetal', -33.6, 0.15, 33, -31.5, 2.4, 38, 'metal'); // compressor
  for (const [x, z] of [[3, 33.5], [-19, 51.5]]) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.15, z);
  }
  // gallery along the back wall
  const GY = 4.2;
  wb.solid('metalPlate', B.x0 + t, GY, 50.5, B.x1 - t, GY + 0.2, B.z1 - t, 'metal');
  for (let x = B.x0 + 2; x < B.x1; x += 6) wb.solid('darkMetal', x - 0.12, 0.15, 50.6, x + 0.12, GY, 50.84, 'metal');
  railing(ctx, B.x0 + t, 50.5, 3.4, 50.5, GY + 0.2);
  stairs(ctx, 'metalPlate', 4.2, 44, 'z+', 1.4, 0.15, GY + 0.2, 6.5);
  info.smoke.push(V(-30, H + 3, 52));
}

function loco(ctx: Ctx, x: number, z0: number, z1: number) {
  const { wb } = ctx;
  // frame, bogies
  wb.visual('darkMetal', x - 1.4, 0.6, z0, x + 1.4, 1.2, z1);
  for (const bz of [z0 + 2.5, z1 - 2.5]) wb.visual('darkMetal', x - 1.1, 0.12, bz - 1.6, x + 1.1, 0.9, bz + 1.6);
  wb.collider(x - 1.4, 0.15, z0, x + 1.4, 1.2, z1, 'metal');
  // long hood + cab
  wb.solid('paintedMetal', x - 1.05, 1.2, z0 + 0.6, x + 1.05, 3.6, z1 - 5.5, 'metal');
  wb.solid('corrugatedRed', x - 1.45, 1.2, z1 - 5.5, x + 1.45, 4.4, z1 - 1.5, 'metal');
  wb.visual('windowDark', x - 1.46, 3.0, z1 - 5.2, x + 1.46, 3.9, z1 - 1.8, false);
  wb.visual('darkMetal', x - 1.5, 4.4, z1 - 5.6, x + 1.5, 4.6, z1 - 1.4);
  wb.solid('paintedMetal', x - 1.05, 1.2, z1 - 1.5, x + 1.05, 3.0, z1, 'metal');
  // walkway handrails
  for (const s of [-1, 1]) wb.visual('rail', x + s * 1.38 - 0.02, 1.2, z0 + 0.4, x + s * 1.38 + 0.02, 2.2, z1 - 5.6, false);
  wb.visual('rust', x - 0.4, 3.6, z0 + 3, x + 0.4, 4.3, z0 + 4, false); // exhaust stack
}

/** Raised loading-dock warehouse (south). */
function warehouse(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -32, z0: -56, x1: 12, z1: -36 };
  const t = 0.3, H = 8, F = 1.2;
  // raised floor + dock
  wb.solid('concreteDark', B.x0, 0, B.z0, B.x1, F, B.z1);
  slab(ctx, 'floorConcrete', B.x0 + t, B.z0 + t, B.x1 - t, B.z1 - t, F, 0.02, [], true, false);
  wb.solid('concrete', B.x0, 0, B.z1, B.x1, F, B.z1 + 4);
  for (let x = B.x0 + 2; x < B.x1; x += 5) wb.visual('rubber', x, 0.3, B.z1 + 4, x + 0.6, 1.0, B.z1 + 4.2, false);
  stairs(ctx, 'concrete', B.x0 - 2.5, -34, 'x+', 3, 0, F, 2.5);
  stairs(ctx, 'concrete', B.x1 + 2.5, -34, 'x-', 3, 0, F, 2.5);
  stairs(ctx, 'concrete', B.x0 - 2.5, -47.2, 'x+', 1.6, 0, F, 2.5);
  const doors = [-27, -13, 1].map((x) => hole(x, x + 4.5, F, 5));
  exteriorWalls(ctx, B, 0, H, t, 'corrugated', 'concrete', {
    s: doors,
    n: [win(-20, 2, F, 1.0, 1.2), breach(-13, 2, F), win(-6, 2, F, 2.6, 1.2), win(4, 2, F, 2.6, 1.2, true)],
    w: [door(-48, 1.6, F)],
    e: [win(-50, 2, F, 2.6, 1.2), win(-43, 2, F, 2.6, 1.2)],
  });
  // roller shutters part-way down
  wb.solid('shutter', -13, 3.6, B.z1 - 0.2, -8.5, 5, B.z1 - 0.05, 'metal');
  wb.solid('shutter', 1, 2.4, B.z1 - 0.2, 5.5, 5, B.z1 - 0.05, 'metal');
  wb.solid('metalPlate', B.x0 - 0.3, H, B.z0 - 0.3, B.x1 + 0.3, H + 0.25, B.z1 + 0.3);
  for (let x = B.x0 + 4; x < B.x1; x += 8) info.interiorLights.push(V(x, H - 1, -46));
  // pallets, crates and racks for cover
  for (const rx of [-24, -4]) {
    for (let z = -53; z <= -45; z += 4) {
      wb.solid('paintedMetal', rx, F, z - 0.05, rx + 6, F + 0.1, z + 0.05, 'metal');
      wb.collider(rx, F, z - 0.6, rx + 6, F + 2.2, z + 0.6, 'wood');
      for (let x = rx + 0.8; x < rx + 6; x += 1.6) prop(ctx, ctx.rng.chance(0.5) ? 'cardboard_box_01' : 'wooden_crate_01', x, F + 0.1, z, ctx.rng.range(-0.3, 0.3), 1.2, false);
    }
  }
  prop(ctx, 'old_military_crate', -15, F, -42, 0.2, 1.3);
  prop(ctx, 'wooden_crate_01', 7, F, -41, 0.4, 1.5);
  prop(ctx, 'wooden_crate_01', -29, F, -40, 0.1, 1.5);
  wb.solid('darkMetal', -11, F, -50, -8.5, F + 1.6, -48.6, 'metal'); // forklift body
  wb.visual('rail', -11.3, F, -50.2, -11.1, F + 3, -48.4, false);
  // trucks backed onto the dock
  placeCar(ctx.brk.group, ctx.wb.col, -6, -29, Math.PI / 2, {});
}

function containerYard(ctx: Ctx) {
  const cols = ['corrugatedRed', 'corrugated', 'rust', 'paintedMetal'];
  const rng = new Rng(51);
  const spots: [number, number, boolean, number][] = [
    [28, -52, true, 2], [28, -48.5, true, 1], [36, -52, true, 3], [44, -52, true, 1],
    [30, -40, false, 2], [38, -42, true, 1], [46, -40, false, 2], [52, -50, false, 1],
  ];
  for (const [x, z, ax, n] of spots) for (let i = 0; i < n; i++) container(ctx, x, i * 2.59, z, ax, cols[rng.int(0, cols.length - 1)], i === 0 && rng.chance(0.3));
}

/** Maintenance depot, fuel tanks and the red side's start. */
function depot(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 58, z0: -16, x1: 72, z1: 6 };
  const t = 0.3;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.15, 0.13);
  exteriorWalls(ctx, B, 0, 4.2, t, 'plasterYellow', 'plaster', {
    w: [door(-12, 2, 0.15, 2.6), win(-6, 2, 0.15, 1, 1.4, true), door(0, 2, 0.15, 2.6)],
    e: [door(-6, 2, 0.15, 2.6)],
    n: [win(62, 2, 0.15, 1, 1.4), breach(64.6, 1.8, 0.15), win(67, 2, 0.15, 1, 1.4, true)],
    s: [win(62, 2, 0.15, 1, 1.4, true), door(67, 1.6, 0.15)],
  });
  wb.solid('concrete', B.x0 - 0.3, 4.2, B.z0 - 0.3, B.x1 + 0.3, 4.5, B.z1 + 0.3);
  partition(ctx, 'x', B.x0 + t, B.x1 - t, -5, 0.15, 4.2, [[63, 64.4]], 'plasterBlue');
  wb.solid('paintedMetal', 66, 0.15, -14.5, 71, 1.0, -13.2, 'metal');
  wb.solid('darkMetal', 59, 0.15, 3.5, 61, 2.2, 5.5, 'metal');
  info.interiorLights.push(V(65, 3.8, -10), V(65, 3.8, 1));
  // fuel tanks with a bund wall
  for (const [x, z, r, h] of [[62, 24, 3.2, 7], [71, 30, 2.8, 6]] as const) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), mat('paintedMetal').material);
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    decor.add(m);
    const top = new THREE.Mesh(new THREE.ConeGeometry(r * 1.02, 0.6, 28), mat('darkMetal').material);
    top.position.set(x, h + 0.3, z);
    decor.add(top);
    wb.collider(x - r * 0.85, 0, z - r * 0.85, x + r * 0.85, h, z + r * 0.85, 'metal');
  }
  wb.solid('concrete', 56, 0, 18, 76, 1.0, 18.4);
  wb.solid('concrete', 56, 0, 18, 56.4, 1.0, 36);
  for (const [x, z] of [[58.5, 19.5], [75, 22]]) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.02, z);
  }
  // rail-side service road with abandoned vehicles
  placeCar(ctx.brk.group, ctx.wb.col, 62, 12, 0.2, { burned: true });
  dumpster(ctx, 74.5, -22, 0);
  sandbags(ctx, 66, -22, 5, true, 3);
  sandbags(ctx, 54, -4, 4, false, 3);
  sandbags(ctx, 54, 9, 4, false, 3);
  info.fires.push(V(60, 0.3, 14));
}

function waterTower(ctx: Ctx, decor: THREE.Group) {
  const { wb } = ctx;
  const x = -64, z = 34;
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) wb.solid('rust', x + dx - 0.2, 0, z + dz - 0.2, x + dx + 0.2, 9, z + dz + 0.2, 'metal');
  for (const y of [3, 6]) {
    wb.visual('rust', x - 2.1, y, z - 2.05, x + 2.1, y + 0.12, z - 1.95, false);
    wb.visual('rust', x - 2.1, y, z + 1.95, x + 2.1, y + 0.12, z + 2.05, false);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 4.5, 28), mat('rust').material);
  tank.position.set(x, 11.3, z);
  tank.castShadow = true;
  decor.add(tank);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 28), mat('darkMetal').material);
  roof.position.set(x, 14.3, z);
  roof.castShadow = true;
  decor.add(roof);
  wb.collider(x - 3.4, 9, z - 3.4, x + 3.4, 13.6, z + 3.4, 'metal');
}

// ---------------------------------------------------------------------------
function lighting(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  // yard flood-light masts between tracks
  for (const [x, z] of [[-40, 0], [-8, 8], [10, -16], [42, 0], [-26, -27], [46, -27]] as const) {
    wb.solid('darkMetal', x - 0.18, 0, z - 0.18, x + 0.18, 13, z + 0.18, 'metal');
    wb.visual('darkMetal', x - 1.2, 13, z - 0.3, x + 1.2, 13.6, z + 0.3, false);
    info.lamps.push(V(x, 12.6, z));
  }
  // catenary along the main line
  const tops: THREE.Vector3[] = [];
  for (let x = -46; x <= 50; x += 16) {
    wb.solid('darkMetal', x - 0.12, 0, -1.25, x + 0.12, 7, -0.95, 'metal');
    wb.visual('darkMetal', x - 0.05, 6.6, -4.2, x + 0.05, 6.7, -1.0, false);
    tops.push(V(x, 6.55, -4));
  }
  for (let i = 0; i < tops.length - 1; i++) cable(decor, tops[i], tops[i + 1], 0.2);
  // street lamps on the aprons
  for (const [x, z, r] of [[-40, 22, Math.PI], [0, 22, Math.PI], [40, 22, Math.PI], [-40, -30, 0], [24, -30, 0], [64, -24, 0]] as const) {
    prop(ctx, 'street_lamp_01', x, 0.02, z, r, 1.5, false);
    wb.collider(x - 0.15, 0, z - 0.15, x + 0.15, 5.8, z + 0.15, 'metal');
    info.lamps.push(V(x, 5.4, z + (r ? -0.3 : 0.3)));
  }
}

function boundary(ctx: Ctx) {
  const { wb } = ctx;
  const H = 3.2;
  const wallRun = (x0: number, z0: number, x1: number, z1: number) => {
    wb.solid('concrete', x0, 0, z0, x1, H, z1);
    const along = x1 - x0 > z1 - z0;
    const len = along ? x1 - x0 : z1 - z0;
    for (let a = 0; a <= len; a += 3) {
      if (along) wb.visual('concreteDark', x0 + a - 0.1, 0, z0 - 0.08, x0 + a + 0.1, H + 0.15, z1 + 0.08, false);
      else wb.visual('concreteDark', x0 - 0.08, 0, z0 + a - 0.1, x1 + 0.08, H + 0.15, z0 + a + 0.1, false);
    }
  };
  wallRun(-80.2, -60, -79.8, 60);
  wallRun(79.8, -60, 80.2, 60);
  wallRun(-80, -60.2, 80, -59.8);
  wallRun(-80, 59.8, 80, 60.2);
  wb.collider(-81, 0, -62, -79.5, 40, 62);
  wb.collider(79.5, 0, -62, 81, 40, 62);
  wb.collider(-81, 0, -61, 81, 40, -59.5);
  wb.collider(-81, 0, 59.5, 81, 40, 61);
  fence(ctx, 14, -60, 14, -36, 2.4, true);
  fence(ctx, 12, 30, 40, 30, 2.4);
}

function skyline(ctx: Ctx) {
  const r = new Rng(91);
  const { wb } = ctx;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + r.range(-0.05, 0.05);
    const d = r.range(115, 190);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const w = r.range(14, 44), dd = r.range(10, 18), h = r.range(10, 48);
    const m = r.pick(['panelGrey', 'panelBeige', 'concreteDark', 'brickDark', 'corrugated']);
    if (Math.abs(Math.cos(a)) > Math.abs(Math.sin(a))) wb.visual(m, x - dd / 2, 0, z - w / 2, x + dd / 2, h, z + w / 2, false);
    else wb.visual(m, x - w / 2, 0, z - dd / 2, x + w / 2, h, z + dd / 2, false);
  }
  // distant chimneys
  for (const [x, z, h] of [[-140, 60, 70], [150, -40, 60], [40, 160, 55]] as const) wb.visual('brickDark', x - 2.5, 0, z - 2.5, x + 2.5, h, z + 2.5, false);
}

function layout(ctx: Ctx, info: CityInfo) {
  // spawns: west behind the station (blue), east behind the depot (red)
  for (let i = 0; i < 8; i++) {
    info.spawns.blue.push(V(-78 + (i % 2) * 1.4, 0.02, -14 + i * 3.4));
    info.spawns.red.push(V(76 - (i % 2) * 1.6, 0.02, -14 + i * 3.4));
  }
  info.spawns.blue.push(V(-70, 0.02, -24), V(-62, 0.02, -22), V(-72, 0.02, 20), V(-66, 0.02, 24));
  info.spawns.red.push(V(66, 0.02, -24), V(74, 0.02, -30), V(70, 0.02, 12), V(76, 0.02, 40));
  info.objectives.dom.push(V(-38, 0.02, 0), V(-12, 0.15, 42), V(36, 0.02, -8));
  info.objectives.sites.push(V(-8, 1.2, -45), V(-22, 0.15, 44));
  info.objectives.buy.push(V(-66, 0.02, 20), V(-52, 0.9, -13), V(-40, 0.02, 8), V(-24, 0.02, -8), V(-2, 0.02, 22), V(-26, 1.2, -42), V(4, 0.15, 40));
  info.poi.push(
    V(-53, 0.9, 0), V(-40, 0.02, -8), V(-28, 0.02, 0), V(-10, 0.02, -16), V(0, 0.02, 0), V(14, 0.02, -8), V(28, 0.02, 0),
    V(44, 0.02, -16), V(44, 0.02, 8), V(22, 6.25, -10), V(22, 6.25, 10), V(-10, 3.7, 20), V(-20, 0.15, 40), V(-4, 0.15, 46),
    V(-14, 4.4, 52), V(-20, 1.2, -45), V(2, 1.2, -48), V(32, 0.02, -46), V(48, 0.02, -34), V(64, 0.15, -6), V(62, 0.02, 30), V(-62, 0.02, 30),
  );
  // spawn cover
  sandbags(ctx, -60, -20, 4, true, 3);
  sandbags(ctx, -60, 14, 4, true, 3);
  prop(ctx, 'concrete_road_barrier', -48, 0.02, -26, 0, 1.2);
  prop(ctx, 'concrete_road_barrier', 54, 0.02, -26, 0, 1.2);
  prop(ctx, 'old_military_crate', -76, 0.02, 16, 0.2, 1.3);
  prop(ctx, 'old_military_crate', 77, 0.02, -18, 0.2, 1.3);
  // scattered debris
  for (let i = 0; i < 10; i++) rubble(ctx, ctx.rng.range(-46, 48), ctx.rng.range(-26, 18), 1.2, 6, 0.02);
}
