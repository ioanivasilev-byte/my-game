import * as THREE from 'three';
import { skyline, undergrowth } from './Scenery';
import { Rng } from '../core/math';
import type { Ctx } from './Structures';
import { slab, stairs, railing, wall, panelBlock, facadeWindow, FACADE_WIN } from './Structures';
import { exteriorWalls, partition, win, door, hole, boardedDoor, breach } from './Layout';
import { placeCar, createBus } from './Vehicles';
import { prop, modelSize, tree, container, dumpster, kiosk, pole, cable, fence, rubble, playground, bench, sandbags } from './Props';
import { signTexture, graffitiTexture, grimeTexture } from '../assets/ProceduralTextures';
import { assets } from '../assets/AssetManager';
import { mat } from './Materials';
import type { Lamp } from './Lamps';
import type { ThemeId } from '../assets/manifest';

export interface CityInfo {
  spawns: { blue: THREE.Vector3[]; red: THREE.Vector3[] };
  /** Game-mode objective locations. */
  objectives: { dom: THREE.Vector3[]; sites: THREE.Vector3[]; buy: THREE.Vector3[] };
  /** Strategic points used by the AI for patrols and objectives. */
  poi: THREE.Vector3[];
  /** Street lamp light positions. */
  lamps: THREE.Vector3[];
  /** Burning fire positions. */
  fires: THREE.Vector3[];
  /** Interior fluorescent lights. */
  interiorLights: THREE.Vector3[];
  /** Indoor lights that are part of what they are in (an aircraft cabin). */
  fitted?: THREE.Vector3[];
  /** The lights above with their fittings (filled in after the map is built). */
  fittings?: Lamp[];
  /** Smoke columns. */
  smoke: THREE.Vector3[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Road rectangles drawn on the minimap. */
  minimapRoads?: { x0: number; z0: number; x1: number; z1: number }[];
  /** Snow-covered map: falling snow instead of rain. */
  snowy?: boolean;
  /** Landscape map: its daytime sky, and dust instead of rain in the desert. */
  theme?: ThemeId;
  /** Haze compared with the city (1). */
  haze?: number;
  /** Trees and grass that are not drawn from far away. */
  foliage?: { mesh: THREE.InstancedMesh; far: number }[];
  /** Moving scenery (mill wheels, flags). */
  animate?: (time: number, dt: number) => void;
  /** Colours of the land on the minimap. */
  mapTint?: (x: number, z: number) => [number, number, number];
  /** Training ground: no match dressing (cover walls, rubble), clear air. */
  training?: boolean;
  /** Torn live cables that arc now and then. */
  sparks?: THREE.Vector3[];
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * ABANDONED CITY — an Eastern European district split by a wide boulevard.
 * North: panel blocks, courtyard, abandoned apartment building, warehouse.
 * South: shop row, parking lot, factory, ruins. Underpass connects both sides.
 */
export function buildCity(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [],
    smoke: [],
    bounds: { minX: -89, maxX: 89, minZ: -75, maxZ: 71 },
    minimapRoads: [{ x0: -150, z0: -8, x1: 150, z1: 8 }],
  };
  ground(ctx);
  boulevard(ctx, decor, info);
  underpass(ctx, info);
  apartmentC(ctx, info);
  shopRow(ctx, decor, info);
  warehouse(ctx, info);
  factory(ctx, info);
  garages(ctx, info);
  ruin(ctx, info);
  residential(ctx, decor, info);
  boundary(ctx);
  skyline(ctx, decor, { seed: 77, count: 46, near: 125, far: 200, low: 18, high: 55, kinds: ['panel', 'panel', 'panel', 'brick'] });
  spawns(ctx, info);
  undergrowth(ctx, info, 40);
  return info;
}

// ---------------------------------------------------------------------------
const STAIR_N = { x0: -2.5, z0: -21, x1: 2.5, z1: -15 };
const STAIR_S = { x0: -2.5, z0: 15, x1: 2.5, z1: 21 };

function ground(ctx: Ctx) {
  const holes = [STAIR_N, STAIR_S];
  // base terrain
  slab(ctx, 'gravel', -150, -150, 150, 150, 0, 0.4, holes);
  // boulevard asphalt
  slab(ctx, 'asphalt', -150, -8, 150, 8, 0.02, 0.02, holes, true, false);
  // sidewalks (raised, with curbs)
  for (const [z0, z1] of [[-16, -8], [8, 16]]) {
    slab(ctx, 'pavers', -150, z0, 150, z1, 0.15, 0.13, holes, true, false);
    const cz = z0 < 0 ? z1 : z0;
    ctx.wb.visual('curb', -150, 0, cz - 0.1, 150, 0.17, cz + 0.1, false);
  }
  // plazas around the underpass entrances
  slab(ctx, 'pavers', -12, -24, 12, -16, 0.15, 0.13, holes, true, false);
  slab(ctx, 'pavers', -12, 16, 12, 24, 0.15, 0.13, holes, true, false);
  // side streets
  slab(ctx, 'asphalt', -20, -66, -13, -16, 0.02, 0.02, [], true, false);
  slab(ctx, 'asphalt', -20, 16, -13, 58, 0.02, 0.02, [], true, false);
  // parking lots
  slab(ctx, 'asphalt', -12, 24, 46, 52, 0.02, 0.02, [], true, false);
  slab(ctx, 'asphalt', -12, -62, 12, -24, 0.02, 0.02, [], true, false);
  // rear alley
  slab(ctx, 'asphalt', -88, 30, -20, 36, 0.02, 0.02, [], true, false);
  // industrial concrete
  slab(ctx, 'floorConcrete', 40, -75, 90, -16, 0.02, 0.02, [], true, false);
  slab(ctx, 'floorConcrete', 40, 16, 90, 72, 0.02, 0.02, [], true, false);
  // road markings
  for (let x = -146; x < 146; x += 6) {
    if (x > -4 && x < 4) continue;
    for (const z of [-4.2, 4.2]) ctx.wb.visual('roadPaint', x, 0.02, z - 0.07, x + 3, 0.03, z + 0.07, false);
  }
  for (const z of [-7.6, 7.6]) ctx.wb.visual('roadPaint', -150, 0.02, z - 0.06, 150, 0.03, z + 0.06, false);
  // zebra crossing near the underpass (decayed)
  for (let i = 0; i < 7; i++) ctx.wb.visual('roadPaint', 6 + i * 0.9, 0.02, -7.4, 6.45 + i * 0.9, 0.03, 7.4, false);
}

// ---------------------------------------------------------------------------
function boulevard(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  // tram tracks
  for (const tz of [-1.6, 1.6]) {
    for (const off of [-0.72, 0.72]) wb.visual('rail', -150, 0.02, tz + off - 0.04, 150, 0.09, tz + off + 0.04, false);
    for (let x = -148; x < 148; x += 1.2) wb.visual('concreteDark', x, 0.015, tz - 1.0, x + 0.25, 0.04, tz + 1.0, false);
  }
  // catenary poles + wires
  const poleTops: THREE.Vector3[][] = [[], []];
  for (let x = -84; x <= 84; x += 24) {
    for (const [i, z] of [[0, -7.0], [1, 7.0]] as const) {
      wb.solid('darkMetal', x - 0.12, 0, z - 0.12, x + 0.12, 7.2, z + 0.12, 'metal');
      wb.visual('darkMetal', x - 0.05, 6.6, z < 0 ? z : 1.0, x + 0.05, 6.7, z < 0 ? -1.0 : z, false);
      poleTops[i].push(V(x, 6.55, z < 0 ? -1.6 : 1.6));
    }
  }
  for (const row of poleTops) for (let i = 0; i < row.length - 1; i++) cable(decor, row[i], row[i + 1], 0.25);
  // street lamps along both sidewalks
  let li = 0;
  for (let x = -80; x <= 80; x += 20) {
    for (const z of [-9.4, 9.4]) {
      const rot = z < 0 ? 0 : Math.PI;
      prop(ctx, 'street_lamp_01', x, 0.15, z, rot, 1.5, false);
      wb.collider(x - 0.15, 0.15, z - 0.15, x + 0.15, 5.8, z + 0.15, 'metal');
      if (li++ % 2 === 0) info.lamps.push(V(x, 5.5, z + (z < 0 ? 0.3 : -0.3)));
    }
  }
  // burned-out bus and abandoned cars
  createBus(decor, ctx.wb.col, 24, -3.6, true);
  info.smoke.push(V(26, 3, -3.6));
  const cars: [number, number, number, object][] = [
    [-62, -5.4, 0.04, { color: 0x6e7f8c }],
    [-48, 3.8, Math.PI + 0.35, { burned: true }],
    [-30, -2.6, 1.3, { color: 0x8a3a2c, rusty: true }],
    [-8, 5.6, Math.PI, { color: 0xc9c3b2 }],
    [9, -5.4, 0.05, { color: 0x2e4a3a, rusty: true }],
    [40, 2.2, 2.6, { burned: true }],
    [52, -5.2, 0.12, { color: 0x6a6a72 }],
    [66, 5.0, Math.PI - 0.2, { color: 0x9b8a4c, rusty: true }],
    [-72, 5.5, Math.PI, { color: 0x44556a }],
  ];
  for (const [x, z, r, o] of cars) placeCar(decor, ctx.wb.col, x, z, r, o);
  info.smoke.push(V(-48, 1.5, 3.8));
  // concrete barriers forming cover lines
  const barriers: [number, number, number][] = [
    [-40, -1.5, Math.PI / 2], [-40, 0.1, Math.PI / 2], [-12, 0, 0], [-14, 2.5, 0.3],
    [16, 3.5, 0], [17.6, 3.5, 0], [34, -6, 0], [46, -2, Math.PI / 2], [58, 1, 0.1], [-56, 0.5, Math.PI / 2],
  ];
  for (const [x, z, r] of barriers) prop(ctx, 'concrete_road_barrier', x, 0.02, z, r, 1.2);
  // debris on the road
  for (let i = 0; i < 10; i++) rubble(ctx, ctx.rng.range(-80, 80), ctx.rng.range(-7, 7), 1.5, 8, 0.02);
  prop(ctx, 'old_tyre', -20, modelSize('old_tyre').y / 2 + 0.01, 6.5, 0.3, 1, false);
  prop(ctx, 'old_tyre', 31, modelSize('old_tyre').y / 2 + 0.01, -6.8, 1.2, 1, false);
  // explosive barrels by the bus
  for (const [x, z] of [[18, -6.8], [31, 1.0]]) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.02, z);
  }
  // puddles
  for (let i = 0; i < 18; i++) puddle(decor, ctx.rng.range(-85, 85), ctx.rng.range(-7, 7), ctx.rng.range(1.2, 3.5), 0.03);
  info.poi.push(V(24, 0, -7), V(24, 0, 0.5), V(-40, 0, 2), V(-12, 0, -2), V(46, 0, 0), V(-30, 0, -5));
}

function puddle(parent: THREE.Object3D, x: number, z: number, r: number, y: number) {
  const g = new THREE.CircleGeometry(r, 18);
  const pos = g.getAttribute('position');
  for (let i = 1; i < pos.count; i++) {
    const k = 0.7 + Math.random() * 0.45;
    pos.setX(i, pos.getX(i) * k);
    pos.setY(i, pos.getY(i) * k * 0.7);
  }
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat('puddle').material);
  m.position.set(x, y, z);
  m.rotation.y = Math.random() * 3;
  m.receiveShadow = true;
  parent.add(m);
}

// ---------------------------------------------------------------------------
function underpass(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const F = -3.6;
  // floor
  slab(ctx, 'floorDamaged', -2.5, -21, 8, 21, F, 0.4);
  // walls (tiled)
  wall(ctx, { axis: 'z', a0: -21, a1: 21, c: -2.65, y0: F, y1: 0, t: 0.3, outMat: 'tiles', frames: false });
  wall(ctx, { axis: 'z', a0: -21, a1: -4, c: 2.65, y0: F, y1: 0, t: 0.3, outMat: 'tiles', frames: false });
  wall(ctx, { axis: 'z', a0: 4, a1: 21, c: 2.65, y0: F, y1: 0, t: 0.3, outMat: 'tiles', frames: false });
  // alcove with shuttered kiosks
  wall(ctx, { axis: 'x', a0: 2.5, a1: 8, c: -4.15, y0: F, y1: -0.4, t: 0.3, outMat: 'tiles', frames: false });
  wall(ctx, { axis: 'x', a0: 2.5, a1: 8, c: 4.15, y0: F, y1: -0.4, t: 0.3, outMat: 'tiles', frames: false });
  wb.solid('shutter', 7.6, F, -4, 8.0, -0.4, 4, 'metal');
  wb.visual('darkMetal', 7.5, -1.2, -4, 7.6, -0.4, 4);
  // stairwell end walls
  wb.solid('concreteDark', -2.5, F, -21.3, 2.5, 0, -21, 'concrete');
  wb.solid('concreteDark', -2.5, F, 21, 2.5, 0, 21.3, 'concrete');
  // stairs
  stairs(ctx, 'concrete', 0, -15, 'z-', 5, F, 0.15, 6, { style: 'broken' });
  stairs(ctx, 'concrete', 0, 15, 'z+', 5, F, 0.15, 6, { style: 'station' });
  // ceiling lining + light fixtures
  wb.solid('concreteDark', -2.5, -0.45, -15, 8, -0.4, 15, 'concrete', false);
  for (const z of [-11, -3, 5, 12]) {
    info.interiorLights.push(V(0, -0.7, z));
  }
  // railings around stairwells at street level
  for (const s of [STAIR_N, STAIR_S]) {
    railing(ctx, s.x0, s.z0, s.x0, s.z1, 0.15);
    railing(ctx, s.x1, s.z0, s.x1, s.z1, 0.15);
    // above the mouth of the tunnel; the other end is the way out
    const over = s === STAIR_N ? s.z1 : s.z0;
    railing(ctx, s.x0, over, s.x1, over, 0.15);
    // concrete parapet frame
    wb.visual('concrete', s.x0 - 0.25, 0, s.z0, s.x0, 0.3, s.z1);
    wb.visual('concrete', s.x1, 0, s.z0, s.x1 + 0.25, 0.3, s.z1);
  }
  // cover inside: kiosk remains + boxes
  kioskUnder(ctx, 5.2, -1.5);
  prop(ctx, 'cardboard_box_01', -1.6, F, 8, 0.5, 1.4);
  prop(ctx, 'cardboard_box_01', -1.4, F, 8.7, 1.4, 1.2);
  prop(ctx, 'trashbag', 1.6, F, -9, 0.3, 1, false);
  prop(ctx, 'trashbag', 2.0, F, 11, 2.3, 1, false);
  rubble(ctx, -1.5, -6, 1.2, 10, F);
  // graffiti
  graffiti(ctx.brk.group, -2.49, -2.0, 0, Math.PI / 2, 'BLACKOUT', '#c8302a', 4.5);
  graffiti(ctx.brk.group, 2.49, -2.2, 11, -Math.PI / 2, 'НЕ СЕ ПРЕДАВАЙ', '#e0c040', 5);
  info.poi.push(V(0, F, 0), V(0, F, -12), V(0, F, 12), V(5, F, 2));
}

function kioskUnder(ctx: Ctx, x: number, z: number) {
  const { wb } = ctx;
  const F = -3.6;
  wb.solid('paintedMetal', x - 1.2, F, z - 1.2, x + 1.2, F + 1.0, z + 1.2, 'metal');
  wb.visual('glass', x - 1.2, F + 1.0, z - 1.2, x - 1.15, F + 2.2, z + 1.2, false);
  wb.visual('paintedMetal', x - 1.3, F + 2.2, z - 1.3, x + 1.3, F + 2.35, z + 1.3);
}

function graffiti(parent: THREE.Object3D, x: number, y: number, z: number, rotY: number, text: string, color: string, w: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w / 2),
    new THREE.MeshStandardMaterial({ map: graffitiTexture(text, color), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false }),
  );
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.receiveShadow = true;
  parent.add(m);
}

function grime(parent: THREE.Object3D, x: number, y: number, z: number, rotY: number, w: number, h: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: grimeTexture(), transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false }),
  );
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  parent.add(m);
}

// ---------------------------------------------------------------------------
/** Abandoned 3-storey brick apartment building, ground + first floor enterable. */
function apartmentC(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 16, z0: -40, x1: 38, z1: -22 };
  const t = 0.35;
  const ix0 = B.x0 + t, ix1 = B.x1 - t, iz0 = B.z0 + t, iz1 = B.z1 - t;
  // ---- ground floor
  slab(ctx, 'floorDamaged', B.x0, B.z0, B.x1, B.z1, 0.15, 0.15);
  exteriorWalls(ctx, B, 0, 3.2, t, 'brick', 'plasterGreen', {
    s: [win(17.4, 1.5, 0.15, 0.9, 1.5, true), win(20.8, 1.5, 0.15), door(26, 2, 0.15), win(30.6, 1.5, 0.15, 0.9, 1.5, true), win(33.6, 1.5, 0.15), hole(35.8, 37.2, 1.0, 2.5)],
    n: [win(18, 1.5, 0.15), win(21.5, 1.5, 0.15, 0.9, 1.5, true), boardedDoor(30.2, 1.4, 0.15), win(34, 1.5, 0.15)],
    w: [win(-37.6, 1.4, 0.15), hole(-33.2, -30.6, 0.15, 2.3), win(-28.4, 1.4, 0.15, 0.9, 1.5, true), win(-25.2, 1.4, 0.15)],
    e: [win(-37.4, 1.4, 0.15), win(-33.2, 1.4, 0.15, 0.9, 1.5, true), breach(-30.6, 1.6, 0.15), win(-27.4, 1.4, 0.15), win(-24.6, 1.4, 0.15)],
  });
  partition(ctx, 'z', iz0, iz1, 24, 0.15, 3.2, [[-27.2, -26.0], [-36.2, -35.0]], 'plaster');
  partition(ctx, 'z', iz0, iz1, 30, 0.15, 3.2, [[-26.4, -25.2], [-38.7, -37.5]], 'plaster');
  partition(ctx, 'x', ix0, 24, -31, 0.15, 3.2, [[19, 20.1]], 'plasterBlue');
  partition(ctx, 'x', 30, ix1, -31, 0.15, 3.2, [[33, 34.1]], 'plasterYellow');
  stairs(ctx, 'concrete', 28.95, -30, 'z-', 1.8, 0.15, 3.35, 5.4, { style: 'broken' });
  // ---- first floor slab with stair opening and a collapsed hole
  const holes = [{ x0: 28.0, z0: -35.6, x1: 29.95, z1: -29.8 }, { x0: 18, z0: -28, x1: 21, z1: -25 }];
  slab(ctx, 'plaster', ix0, iz0, ix1, iz1, 3.32, 0.17, holes);
  slab(ctx, 'wood', ix0, iz0, ix1, iz1, 3.35, 0.03, holes);
  railing(ctx, 28.0, -35.6, 28.0, -29.8, 3.35);
  railing(ctx, 28.0, -29.8, 29.9, -29.8, 3.35);
  rubble(ctx, 19.5, -26.5, 1.8, 30, 0.15);
  exteriorWalls(ctx, B, 3.2, 6.4, t, 'brick', 'plaster', {
    s: [win(17.4, 1.5, 3.35), win(20.8, 1.5, 3.35, 0.9, 1.5, true), win(26.2, 1.5, 3.35), win(30.6, 1.5, 3.35), win(33.6, 1.5, 3.35, 0.9, 1.5, true)],
    n: [win(18, 1.5, 3.35), win(21.5, 1.5, 3.35), win(30.2, 1.5, 3.35, 0.9, 1.5, true), win(34, 1.5, 3.35)],
    w: [win(-37.6, 1.4, 3.35, 0.9, 1.5, true), win(-33, 1.4, 3.35), win(-28.4, 1.4, 3.35), win(-25.2, 1.4, 3.35)],
    e: [win(-37.4, 1.4, 3.35), hole(-34.2, -31.0, 3.35, 5.6), win(-27.4, 1.4, 3.35), win(-24.6, 1.4, 3.35, 0.9, 1.5, true)],
  });
  partition(ctx, 'z', iz0, iz1, 24, 3.35, 6.4, [[-28.6, -27.4], [-37.2, -36.0]], 'plaster');
  partition(ctx, 'z', iz0, iz1, 30, 3.35, 6.4, [[-27.2, -26.0], [-39.2, -38.0]], 'plaster');
  partition(ctx, 'x', ix0, 24, -31, 3.35, 6.4, [[21.4, 22.5]], 'plasterYellow');
  partition(ctx, 'x', 30, ix1, -31, 3.35, 6.4, [[35, 36.1]], 'plasterGreen');
  // ---- second floor (exterior only) + ceiling + roof
  wb.visual('plaster', ix0, 6.25, iz0, ix1, 6.4, iz1);
  wb.collider(ix0, 6.25, iz0, ix1, 9.6, iz1, 'concrete');
  const ww = FACADE_WIN.w, wh = FACADE_WIN.h;
  const ysill = 6.4 + 0.9;
  const sWins = [18.2, 21.6, 27.0, 31.4, 34.4];
  const eWins = [-37, -33, -27, -24.2];
  wall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z1 - t / 2, y0: 6.4, y1: 9.6, t, outMat: 'brick', collide: false, frames: false, openings: sWins.map((x) => hole(x - ww / 2, x + ww / 2, ysill, ysill + wh)) });
  wall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z0 + t / 2, y0: 6.4, y1: 9.6, t, outMat: 'brick', collide: false, frames: false, openings: sWins.map((x) => hole(x - ww / 2, x + ww / 2, ysill, ysill + wh)) });
  wall(ctx, { axis: 'z', a0: iz0, a1: iz1, c: B.x0 + t / 2, y0: 6.4, y1: 9.6, t, outMat: 'brick', collide: false, frames: false, openings: eWins.map((z) => hole(z - ww / 2, z + ww / 2, ysill, ysill + wh)) });
  wall(ctx, { axis: 'z', a0: iz0, a1: iz1, c: B.x1 - t / 2, y0: 6.4, y1: 9.6, t, outMat: 'brick', collide: false, frames: false, openings: eWins.map((z) => hole(z - ww / 2, z + ww / 2, ysill, ysill + wh)) });
  const wy = ysill + wh / 2;
  for (const x of sWins) {
    facadeWindow(ctx, x, wy, B.z1, 0);
    facadeWindow(ctx, x, wy, B.z0, Math.PI);
  }
  for (const z of eWins) {
    facadeWindow(ctx, B.x1, wy, z, Math.PI / 2);
    facadeWindow(ctx, B.x0, wy, z, -Math.PI / 2);
  }
  wb.collider(B.x0, 6.4, B.z0, B.x1, 9.6, B.z1, 'concrete');
  wb.solid('floorConcrete', B.x0 - 0.2, 9.6, B.z0 - 0.2, B.x1 + 0.2, 9.8, B.z1 + 0.2);
  wb.visual('brickDark', B.x0, 9.8, B.z0, B.x1, 10.4, B.z0 + 0.3);
  wb.visual('brickDark', B.x0, 9.8, B.z1 - 0.3, B.x1, 10.4, B.z1);
  wb.visual('brickDark', B.x0, 9.8, B.z0, B.x0 + 0.3, 10.4, B.z1);
  wb.visual('brickDark', B.x1 - 0.3, 9.8, B.z0, B.x1, 10.4, B.z1);
  // entrance canopy + steps
  wb.visual('concrete', 25.4, 2.7, -22, 28.6, 2.85, -20.6);
  wb.solid('concrete', 25.6, 0, -22, 28.4, 0.15, -21);
  // ---- furniture / cover
  wb.solid('wood', 17, 0.15, -39.4, 19.4, 2.1, -38.8); // wardrobe
  wb.solid('wood', 20.5, 0.15, -36, 22.3, 0.95, -35.1); // table
  wb.solid('frameWhite', 36.6, 0.15, -39.5, 37.5, 1.8, -38.8); // fridge
  wb.solid('plasterBlue', 31, 0.15, -24, 33.2, 0.6, -22.8); // sofa base
  wb.visual('plasterBlue', 31, 0.6, -23.0, 33.2, 1.15, -22.8);
  wb.solid('wood', 34.5, 3.35, -28, 36.8, 4.1, -27.2); // dresser
  wb.solid('frameWhite', 17.2, 3.35, -39.4, 19.0, 3.85, -37.4); // bed
  wb.solid('wood', 25, 3.35, -24, 26.5, 4.2, -23.2);
  prop(ctx, 'cardboard_box_01', 25.2, 0.15, -38.6, 0.2, 1.3);
  prop(ctx, 'cardboard_box_01', 35.5, 3.35, -36, 1.0, 1.2);
  prop(ctx, 'wooden_crate_01', 22, 0.15, -23.2, 0.1, 1.0);
  rubble(ctx, 16.5, -31.9, 1.4, 22, 0); // outside breach
  rubble(ctx, 38.8, -32.6, 1.2, 18, 0);
  info.interiorLights.push(V(27, 2.8, -27), V(27, 6.0, -37));
  info.poi.push(V(20, 0.15, -27), V(34, 0.15, -27), V(27, 0.15, -36), V(20, 3.35, -36), V(34, 3.35, -36), V(34, 3.35, -25), V(27, 3.35, -38));
}

// ---------------------------------------------------------------------------
function shopRow(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -60, z0: 16, x1: -22, z1: 30 };
  const t = 0.35;
  const ix0 = B.x0 + t, ix1 = B.x1 - t, iz0 = B.z0 + t, iz1 = B.z1 - t;
  const shops = [-60, -47.33, -34.67];
  slab(ctx, 'tiles', B.x0, B.z0, B.x1, B.z1, 0.15, 0.15);
  const north = shops.flatMap((s, i) => [
    { from: s + 1.0, to: s + 4.6, bottom: 0.65, top: 3.1, kind: 'window' as const, glass: i === 1 },
    door(s + 5.4, 1.8, 0.15, 2.4),
    { from: s + 8.0, to: s + 11.6, bottom: 0.65, top: 3.1, kind: 'window' as const, glass: i === 2 },
  ]);
  exteriorWalls(ctx, B, 0, 4, t, 'plasterYellow', 'plaster', {
    n: north,
    s: shops.flatMap((s, i) => [(i === 1 ? boardedDoor : door)(s + 2, 1.2, 0.15), win(s + 7, 1.2, 0.15, 1.8, 0.9)]),
    w: [win(20, 1.4, 0.15), breach(21.9, 1.5, 0.15), win(24.5, 1.4, 0.15)],
    e: [door(20, 1.5, 0.15), win(25, 1.4, 0.15, 0.9, 1.5, true)],
  });
  // shop 1 and 2 are connected through a blown-out breach
  partition(ctx, 'z', iz0, iz1, -47.33, 0.15, 4, [[20.8, 23.2]], 'plasterGreen', 0.2);
  partition(ctx, 'z', iz0, iz1, -34.67, 0.15, 4, [[27, 28.2], [20.5, 22.5]], 'plasterBlue', 0.2);
  partition(ctx, 'x', ix0, ix1, 26, 0.15, 4, shops.map((s) => [s + 3, s + 4.3] as [number, number]), 'plaster');
  // upper floor exterior
  wb.visual('plaster', ix0, 3.85, iz0, ix1, 4, iz1);
  const ww = FACADE_WIN.w, wh = FACADE_WIN.h;
  const xs: number[] = [];
  for (let x = B.x0 + 2.2; x < B.x1 - 1.5; x += 3.2) xs.push(x);
  const ys = 4 + 1.0;
  for (const [c, rot] of [[B.z0 + t / 2, Math.PI], [B.z1 - t / 2, 0]] as const) {
    wall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c, y0: 4, y1: 7.6, t, outMat: 'plasterYellow', collide: false, frames: false, openings: xs.map((x) => hole(x - ww / 2, x + ww / 2, ys, ys + wh)) });
    for (const x of xs) facadeWindow(ctx, x, ys + wh / 2, rot === 0 ? B.z1 : B.z0, rot);
  }
  wall(ctx, { axis: 'z', a0: iz0, a1: iz1, c: B.x0 + t / 2, y0: 4, y1: 7.6, t, outMat: 'plasterYellow', collide: false, frames: false });
  wall(ctx, { axis: 'z', a0: iz0, a1: iz1, c: B.x1 - t / 2, y0: 4, y1: 7.6, t, outMat: 'plasterYellow', collide: false, frames: false });
  wb.collider(B.x0, 3.85, B.z0, B.x1, 7.6, B.z1);
  wb.solid('floorConcrete', B.x0 - 0.3, 7.6, B.z0 - 0.3, B.x1 + 0.3, 7.85, B.z1 + 0.3);
  // cornice between floors
  wb.visual('concreteDark', B.x0 - 0.15, 3.8, B.z0 - 0.15, B.x1 + 0.15, 4.05, B.z0 + 0.1);
  // shop signs
  const signs: [string, string, string][] = [['ХРАНИТЕЛНИ СТОКИ', '#1c3a5e', '#e8e0c8'], ['АПТЕКА', '#e8e4da', '#1b7a3a'], ['КАФЕ · БАР', '#5a1a16', '#f0d090']];
  shops.forEach((s, i) => {
    const [text, bg, fg] = signs[i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.8), new THREE.MeshStandardMaterial({ map: signTexture(text, bg, fg, 1024, 102, 'bold 70px Oswald, Arial'), roughness: 0.6, metalness: 0.2 }));
    m.position.set(s + 6.33, 3.45, B.z0 - 0.04);
    m.rotation.y = Math.PI;
    if (i === 2) m.rotation.z = 0.06;
    decor.add(m);
  });
  // half-open shutters
  wb.solid('shutter', shops[2] + 1.0, 1.9, B.z0 - 0.08, shops[2] + 4.6, 3.1, B.z0 + 0.02, 'metal');
  wb.solid('shutter', shops[0] + 8.0, 1.4, B.z0 - 0.08, shops[0] + 11.6, 3.1, B.z0 + 0.02, 'metal');
  // interiors: counters & shelves
  shops.forEach((s, i) => {
    wb.solid('wood', s + 1.2, 0.15, 22.5, s + 5.5, 1.1, 23.3);
    wb.visual('frameWhite', s + 1.15, 1.1, 22.45, s + 5.55, 1.16, 23.35);
    for (const sx of [s + 8, s + 10.5]) {
      wb.solid('darkMetal', sx, 0.15, 19.5, sx + 0.5, 2.0, 24.5, 'metal');
    }
    prop(ctx, 'cardboard_box_01', s + 3, 0.15, 28, i, 1.3);
    prop(ctx, 'wooden_crate_01', s + 9, 0.15, 28.2, 0, 1);
    rubble(ctx, s + 6, 19, 1.5, 12, 0.15);
  });
  info.interiorLights.push(V(-41, 3.5, 21), V(-28, 3.5, 21));
  // rear alley
  for (const x of [-56, -38, -27]) dumpster(ctx, x, 31.4, 0);
  prop(ctx, 'trashbag', -44, 0.02, 31.2, 0.4);
  prop(ctx, 'trashbag', -43.3, 0.02, 31.6, 2.1);
  prop(ctx, 'old_tyre', -50, modelSize('old_tyre').y / 2 + 0.01, 34, 0, 1, false);
  grime(decor, -41, 1.6, B.z1 + 0.02, 0, 12, 3);
  graffiti(decor, -30, 1.8, B.z1 + 0.03, 0, 'ZONA 7', '#40a0d0', 4);
  info.poi.push(V(-54, 0.15, 21), V(-41, 0.15, 21), V(-28, 0.15, 21), V(-41, 0.15, 28), V(-50, 0, 33), V(-30, 0, 33));
}

// ---------------------------------------------------------------------------
function bandWall(ctx: Ctx, o: Parameters<typeof wall>[1], allOps: { from: number; to: number; bottom: number; top: number; kind?: 'window' | 'door' | 'hole'; glass?: boolean }[]) {
  const ops = allOps
    .filter((p) => p.top > o.y0 && p.bottom < o.y1)
    .map((p) => {
      const clipped = p.bottom < o.y0 || p.top > o.y1;
      return { ...p, bottom: Math.max(p.bottom, o.y0), top: Math.min(p.top, o.y1), kind: clipped ? ('hole' as const) : p.kind };
    });
  wall(ctx, { ...o, openings: ops });
}

function warehouse(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 50, z0: -58, x1: 80, z1: -22 };
  const t = 0.3, H = 9;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.15, 0.15);
  const clere = (a0: number, a1: number) => {
    const r: { from: number; to: number; bottom: number; top: number; kind: 'window' }[] = [];
    for (let a = a0 + 2; a < a1 - 2.5; a += 4) r.push({ from: a, to: a + 2.2, bottom: 6.2, top: 7.8, kind: 'window' });
    return r;
  };
  const sOps = [{ from: 60, to: 66, bottom: 0.15, top: 4.5, kind: 'hole' as const }, door(72, 1.5, 0.15, 2.3), ...clere(B.x0, B.x1).filter((o) => o.to < 59 || o.from > 67)];
  const nOps = clere(B.x0, B.x1);
  const wOps = [door(-44, 3, 0.15, 2.6), ...clere(B.z0, B.z1)];
  const eOps = [door(-30, 3, 0.15, 2.6), ...clere(B.z0, B.z1)];
  for (const [y0, y1, m] of [[0, 2.6, 'brickDark'], [2.6, H, 'corrugated']] as const) {
    bandWall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z0 + t / 2, y0, y1, t, outMat: m, outSide: -1 }, nOps);
    bandWall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z1 - t / 2, y0, y1, t, outMat: m, outSide: 1 }, sOps);
    bandWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x0 + t / 2, y0, y1, t, outMat: m, outSide: -1 }, wOps);
    bandWall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x1 - t / 2, y0, y1, t, outMat: m, outSide: 1 }, eOps);
  }
  // big shutter door, partly raised
  wb.solid('shutter', 60, 3.3, B.z1 - 0.2, 66, 4.5, B.z1 - 0.05, 'metal');
  wb.visual('darkMetal', 59.7, 4.5, B.z1 - 0.4, 66.3, 4.9, B.z1);
  // roof + trusses
  wb.solid('metalPlate', B.x0 - 0.3, H, B.z0 - 0.3, B.x1 + 0.3, H + 0.25, B.z1 + 0.3);
  for (let z = B.z0 + 3; z < B.z1; z += 6) {
    wb.visual('darkMetal', B.x0, H - 0.6, z - 0.1, B.x1, H - 0.4, z + 0.1, false);
    wb.visual('darkMetal', B.x0, H - 1.6, z - 0.05, B.x1, H - 1.5, z + 0.05, false);
    for (let x = B.x0 + 2; x < B.x1; x += 4) wb.visual('darkMetal', x - 0.04, H - 1.6, z - 0.04, x + 0.04, H - 0.4, z + 0.04, false);
    info.interiorLights.push(V((B.x0 + B.x1) / 2, H - 1.8, z));
  }
  // pallet racks
  for (const rx of [64, 70.5]) {
    for (const [z0, z1] of [[-52, -42.5], [-40, -30]]) {
      for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 3) {
        wb.visual('paintedMetal', rx, 0.15, z - 0.05, rx + 0.1, 4.6, z + 0.05);
        wb.visual('paintedMetal', rx + 1.3, 0.15, z - 0.05, rx + 1.4, 4.6, z + 0.05);
        wb.collider(rx, 0.15, z - 0.05, rx + 1.4, 4.6, z + 0.05, 'metal').penetrable = true;
      }
      for (const y of [0.25, 1.6, 3.0, 4.4]) {
        wb.solid('corrugatedRed', rx, y, z0, rx + 1.4, y + 0.1, z1, 'metal');
      }
      wb.collider(rx, 0.15, z0, rx + 1.4, 1.6, z1, 'wood').penetrable = true;
      for (let z = z0 + 0.8; z < z1 - 0.5; z += 1.6) {
        for (const y of [0.35, 1.7, 3.1]) {
          if (ctx.rng.chance(0.3)) continue;
          prop(ctx, ctx.rng.chance(0.5) ? 'cardboard_box_01' : 'wooden_crate_01', rx + 0.7, y, z, ctx.rng.range(-0.3, 0.3), ctx.rng.range(1.0, 1.4));
        }
      }
    }
  }
  // mezzanine office
  const MZ = { x0: B.x0 + t, z0: B.z0 + t, x1: 62, z1: -48 };
  wb.solid('metalPlate', MZ.x0, 3.3, MZ.z0, MZ.x1, 3.5, MZ.z1, 'metal');
  for (const [px, pz] of [[MZ.x1 - 0.2, MZ.z1 - 0.2], [56, MZ.z1 - 0.2], [MZ.x1 - 0.2, -53]]) wb.solid('darkMetal', px - 0.15, 0.15, pz - 0.15, px + 0.15, 3.3, pz + 0.15, 'metal');
  stairs(ctx, 'metalPlate', 61, -42, 'z-', 1.4, 0.15, 3.5, 6, { rust: true });
  railing(ctx, MZ.x0, MZ.z1, 60.25, MZ.z1, 3.5);
  railing(ctx, MZ.x1, MZ.z0, MZ.x1, MZ.z1, 3.5);
  partition(ctx, 'z', MZ.z0, -50.5, 57, 3.5, 6.2, [[-53, -51.9]], 'plasterBlue', 0.12);
  wall(ctx, { axis: 'x', a0: MZ.x0, a1: 57, c: -50.5, y0: 3.5, y1: 6.2, t: 0.12, outMat: 'plasterBlue', openings: [win(51.5, 2, 3.5, 0.9, 1.3, true), win(54.5, 1.8, 3.5, 0.9, 1.3)] });
  wb.solid('plaster', MZ.x0, 6.2, MZ.z0, 57.06, 6.3, -50.44);
  wb.solid('darkMetal', 52, 3.5, -55, 54.2, 4.25, -54.1, 'metal'); // desk
  wb.solid('darkMetal', 55.6, 3.5, -57.5, 56.8, 5.4, -56.9, 'metal'); // filing cabinet
  // floor clutter for cover
  prop(ctx, 'old_military_crate', 56, 0.15, -30, 0.2, 1.2);
  prop(ctx, 'wooden_crate_01', 57.5, 0.15, -27, 0.5, 1.4);
  prop(ctx, 'wooden_crate_01', 57.4, 0.13 + modelSize('wooden_crate_01').y * 1.4, -27, 0.1, 1.1, false);
  prop(ctx, 'wooden_crate_01', 76, 0.15, -50, 0, 1.4);
  prop(ctx, 'old_military_crate', 76.5, 0.15, -44, 1.57, 1.2);
  for (const [x, z] of [[54, -36], [77.5, -38.5]]) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.15, z);
  }
  prop(ctx, 'Barrel_01', 54.6, 0.15, -36.7, 0.7, 1, true);
  info.poi.push(V(56, 0.15, -27), V(68, 0.15, -41), V(75, 0.15, -27), V(75, 0.15, -54), V(54, 3.5, -54), V(60, 3.5, -50), V(67.5, 0.15, -48));
  // outside: container yard
  container(ctx, 44, 0.02, -30, false, 'corrugatedRed');
  container(ctx, 44, 0.02, -44, false, 'corrugated', true);
  container(ctx, 44, 2.61, -30.5, false, 'corrugated');
  container(ctx, 60, 0.02, -66, true, 'corrugatedRed');
  container(ctx, 72, 0.02, -68, true, 'corrugated');
  container(ctx, 84, 0.02, -48, false, 'corrugatedRed', true);
  prop(ctx, 'utility_box_01', 48, 0.02, -19, Math.PI, 1.3);
  info.poi.push(V(46.5, 0, -37), V(66, 0, -63), V(85, 0, -36));
}

// ---------------------------------------------------------------------------
function factory(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 48, z0: 16, x1: 82, z1: 46 };
  const t = 0.4, H = 8;
  slab(ctx, 'floorDamaged', B.x0, B.z0, B.x1, B.z1, 0.15, 0.15);
  const tall = (from: number, glass = false) => ({ from, to: from + 2, bottom: 2.2, top: 6, kind: 'window' as const, glass });
  exteriorWalls(ctx, B, 0, H, t, 'brick', 'brickDark', {
    n: [tall(50.5), tall(53.5, true), hole(58, 64, 0.15, 5), tall(67), tall(70, true), tall(73), tall(76), tall(79)],
    s: [tall(51), tall(55), tall(59, true), tall(63), breach(66.2, 2, 0.15, 2.6), door(70, 2, 0.15, 2.6), tall(75), tall(78.5)],
    w: [tall(19), boardedDoor(28, 2.5, 0.15, 2.6), tall(33, true), tall(38), tall(42.5)],
    e: [door(22, 2, 0.15, 2.6), tall(27), tall(31), tall(35, true), tall(39)],
  });
  wb.solid('concreteDark', B.x0 - 0.3, H, B.z0 - 0.3, B.x1 + 0.3, H + 0.3, B.z1 + 0.3);
  // sawtooth roof lanterns (visual)
  for (let z = B.z0 + 4; z < B.z1 - 2; z += 7) {
    wb.visual('metalPlate', B.x0 + 1, H + 0.3, z, B.x1 - 1, H + 1.6, z + 0.3);
    wb.visual('windowDark', B.x0 + 1, H + 0.3, z + 0.3, B.x1 - 1, H + 1.5, z + 0.35, false);
  }
  // columns
  for (const x of [56, 64, 72])
    for (const z of [24, 32, 40]) wb.solid('concreteDark', x - 0.25, 0.15, z - 0.25, x + 0.25, H, z + 0.25);
  // crane rails & bridge
  for (const z of [23.5, 39.5]) wb.visual('darkMetal', B.x0 + t, 6.4, z - 0.2, B.x1 - t, 6.8, z + 0.2);
  wb.visual('paintedMetal', 60, 6.8, 23, 61.2, 7.4, 40);
  wb.visual('rail', 60.55, 4.2, 31.45, 60.65, 6.8, 31.55, false);
  wb.visual('darkMetal', 60.2, 3.8, 31.1, 61, 4.2, 31.9);
  // machines
  machine(ctx, 51, 19.5, 55.5, 23, 2.2);
  machine(ctx, 66, 26, 70, 30, 3.4);
  machine(ctx, 66.5, 35, 69.5, 38, 2.0);
  machine(ctx, 50.5, 39.5, 54, 43.5, 1.6);
  // conveyor
  wb.solid('darkMetal', 52, 0.15, 33.4, 62, 0.95, 34.4, 'metal');
  for (let x = 52.5; x < 62; x += 1.5) wb.visual('rail', x, 0.95, 33.4, x + 0.1, 1.05, 34.4, false);
  // tanks
  for (const z of [20, 24.5]) {
    const g = new THREE.CylinderGeometry(1.3, 1.3, 4.5, 20);
    const m = new THREE.Matrix4().makeTranslation(77.5, 0.15 + 2.25, z);
    wb.mb.addTransformed('rust', g, m);
    wb.collider(76.3, 0.15, z - 1.2, 78.7, 4.65, z + 1.2, 'metal');
  }
  // control room
  const CR = { x0: 72, z0: 38, x1: 81.6, z1: 45.6 };
  wall(ctx, { axis: 'x', a0: CR.x0, a1: CR.x1, c: CR.z0 + 0.075, y0: 0.15, y1: 3.1, t: 0.15, outMat: 'plaster', openings: [door(74, 1.2, 0.15), win(76.2, 2.6, 0.15, 1.0, 1.2, true), win(79.2, 1.8, 0.15, 1.0, 1.2)] });
  wall(ctx, { axis: 'z', a0: CR.z0, a1: CR.z1, c: CR.x0 + 0.075, y0: 0.15, y1: 3.1, t: 0.15, outMat: 'plaster', openings: [win(40, 2.5, 0.15, 1.0, 1.2)] });
  wb.solid('plaster', CR.x0, 3.1, CR.z0, CR.x1, 3.25, CR.z1);
  wb.solid('darkMetal', 75, 0.15, 44.2, 80, 1.0, 45.4, 'metal'); // console
  // clutter
  prop(ctx, 'old_military_crate', 58, 0.15, 27, 0.3, 1.2);
  prop(ctx, 'wooden_crate_01', 62.5, 0.15, 42, 0.2, 1.4);
  prop(ctx, 'wooden_crate_01', 63.8, 0.15, 42.3, 0.5, 1.2);
  prop(ctx, 'Barrel_01', 54, 0.15, 30, 0, 1);
  prop(ctx, 'Barrel_01', 54.6, 0.15, 30.4, 1, 1);
  for (const [x, z] of [[69, 21], [57, 44]]) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.15, z);
  }
  rubble(ctx, 61, 18.5, 2.5, 30, 0.15);
  for (let x = 52; x < 80; x += 8) info.interiorLights.push(V(x, 6.0, 31));
  // chimney
  const ch = new THREE.CylinderGeometry(1.1, 1.7, 42, 20);
  wb.mb.addTransformed('brickDark', ch, new THREE.Matrix4().makeTranslation(85, 21, 54));
  wb.collider(83.4, 0, 52.4, 86.6, 42, 55.6, 'concrete');
  info.smoke.push(V(85, 42, 54));
  info.poi.push(V(52, 0.15, 26), V(60, 0.15, 30), V(70, 0.15, 33), V(76, 0.15, 30), V(76, 0.15, 42), V(58, 0.15, 42), V(64, 0.15, 20));
  // yard between parking and factory
  container(ctx, 44, 0.02, 30, false, 'corrugated');
  container(ctx, 44, 0.02, 40, false, 'corrugatedRed', true);
  container(ctx, 70, 0.02, 56, true, 'corrugatedRed');
  container(ctx, 70, 2.61, 56.2, true, 'corrugated');
  container(ctx, 60, 0.02, 62, true, 'corrugated', true);
  info.poi.push(V(46.5, 0, 35), V(62, 0, 52), V(80, 0, 62));
}

function machine(ctx: Ctx, x0: number, z0: number, x1: number, z1: number, h: number) {
  const { wb } = ctx;
  wb.solid('metalPlate', x0, 0.15, z0, x1, 0.15 + h * 0.6, z1, 'metal');
  wb.solid('paintedMetal', x0 + 0.3, 0.15 + h * 0.6, z0 + 0.3, x1 - 0.3, 0.15 + h, z1 - 0.3, 'metal');
  wb.visual('rail', x0 + 0.5, 0.15 + h, (z0 + z1) / 2 - 0.08, x1 - 0.5, 0.15 + h + 0.2, (z0 + z1) / 2 + 0.08, false);
  wb.visual('darkMetal', x1, 0.15 + h * 0.3, z0 + 0.4, x1 + 0.08, 0.15 + h * 0.5, z0 + 1.0);
}

// ---------------------------------------------------------------------------
function garages(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const X0 = -86, X1 = -80, H = 2.6;
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const z = -60 + i * 3.6;
    wb.solid('brickDark', X0, 0, z - 0.1, X1, H, z + 0.1);
  }
  wb.solid('brickDark', X0 - 0.3, 0, -60.1, X0, H, -60 + n * 3.6 + 0.1);
  wb.solid('concreteDark', X0 - 0.4, H, -60.3, X1 + 0.5, H + 0.2, -60 + n * 3.6 + 0.3);
  for (let i = 0; i < n; i++) {
    const z0 = -60 + i * 3.6 + 0.1, z1 = z0 + 3.4;
    const open = i % 3 === 1;
    if (!open) {
      wb.solid(i % 2 ? 'shutter' : 'rust', X1 - 0.08, 0, z0, X1, H - 0.2, z1, 'metal');
    } else {
      wb.visual('rust', X1 - 0.1, H - 0.6, z0, X1, H - 0.2, z1);
      prop(ctx, 'old_tyre', X0 + 1, modelSize('old_tyre').y / 2 + 0.01, z0 + 1.2, 0, 1, false);
      prop(ctx, 'cardboard_box_01', X0 + 0.8, 0.02, z1 - 0.8, 0.3, 1.3);
      info.poi.push(V(X0 + 3, 0, (z0 + z1) / 2));
    }
    wb.visual('concreteDark', X1, H - 0.2, z0, X1 + 0.05, H, z1);
  }
  graffiti(ctx.brk.group, X1 + 0.02, 1.4, -45, Math.PI / 2, 'ГАРАЖ 13', '#e05a20', 3);
  info.poi.push(V(-76, 0, -50), V(-76, 0, -30));
}

// ---------------------------------------------------------------------------
function ruin(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -84, z0: 38, x1: -68, z1: 52 };
  const t = 0.35;
  slab(ctx, 'floorDamaged', B.x0, B.z0, B.x1, B.z1, 0.15, 0.15);
  // ground floor (east side mostly blown out)
  wall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z0 + t / 2, y0: 0, y1: 3.2, t, outMat: 'brick', inMat: 'plaster', outSide: -1, openings: [win(-82, 1.5, 0.15), hole(-77, -73.5, 0.15, 3.2)] });
  wall(ctx, { axis: 'x', a0: B.x0, a1: B.x1, c: B.z1 - t / 2, y0: 0, y1: 3.2, t, outMat: 'brick', inMat: 'plaster', outSide: 1, openings: [boardedDoor(-80, 1.4, 0.15), win(-76, 1.5, 0.15, 0.9, 1.5, true)] });
  wall(ctx, { axis: 'z', a0: B.z0 + t, a1: B.z1 - t, c: B.x0 + t / 2, y0: 0, y1: 3.2, t, outMat: 'brick', inMat: 'plaster', outSide: -1, openings: [win(42, 1.4, 0.15), win(47, 1.4, 0.15)] });
  wall(ctx, { axis: 'z', a0: B.z0 + t, a1: 43.5, c: B.x1 - t / 2, y0: 0, y1: 2.2, t, outMat: 'brick', outSide: 1 });
  wall(ctx, { axis: 'z', a0: 49.5, a1: B.z1 - t, c: B.x1 - t / 2, y0: 0, y1: 1.4, t, outMat: 'brick', outSide: 1 });
  partition(ctx, 'x', B.x0 + t, -76, 45, 0.15, 3.2, [[-80.5, -79.3]], 'plaster');
  // partial first floor (west half)
  slab(ctx, 'floorDamaged', B.x0 + t, B.z0 + t, -76, B.z1 - t, 3.35, 0.2);
  // rubble ramp up to the first floor
  stairs(ctx, 'floorDamaged', -71, 46.5, 'x-', 3, 0.15, 3.35, 5);
  rubble(ctx, -72.5, 46.5, 2.6, 60, 0.3);
  rubble(ctx, -70, 41, 2.5, 40, 0.1);
  // broken first floor walls (stepped tops)
  const tops = [3.2 + 2.4, 3.2 + 1.8, 3.2 + 1.0, 3.2 + 0.4];
  for (let i = 0; i < 4; i++) {
    const a0 = B.x0 + i * 2, a1 = a0 + 2;
    wb.solid('brick', a0, 3.35, B.z0, a1, tops[i], B.z0 + t);
  }
  wb.solid('brick', B.x0, 3.35, B.z0 + t, B.x0 + t, 3.2 + 2.6, 46);
  wb.solid('brick', B.x0, 3.35, 46, B.x0 + t, 3.2 + 1.3, B.z1);
  wb.solid('brick', B.x0, 3.35, B.z1 - t, -80, 3.2 + 1.6, B.z1);
  wb.solid('brick', -80, 3.35, B.z1 - t, -78, 3.2 + 0.8, B.z1);
  // charred beams
  wb.visual('char', -76, 3.15, 39, -75.6, 3.35, 51);
  wb.visual('char', -74, 2.2, 40, -73.7, 2.5, 50);
  info.fires.push(V(-73, 0.3, 40.5));
  info.poi.push(V(-80, 0.15, 41), V(-80, 0.15, 49), V(-80, 3.35, 42), V(-79, 3.35, 49), V(-71, 0, 44));
  // west lot props
  placeCar(ctx.brk.group, ctx.wb.col, -66, 20, 0.6, { burned: true });
  sandbags(ctx, -70, 26, 4, true, 3);
  dumpster(ctx, -64, 33, Math.PI / 2);
}

// ---------------------------------------------------------------------------
function residential(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  // Block A with archway into the courtyard
  panelBlock(ctx, { x0: -72, z0: -36, x1: -22, z1: -24, floors: 9, mat: 'panelGrey', archway: { from: -50, to: -45 }, balconySide: -1, entrancesSide: -1 });
  // North boundary blocks
  panelBlock(ctx, { x0: -86, z0: -76, x1: -24, z1: -66, floors: 9, mat: 'panelBeige', balconySide: 1, entrancesSide: 1 });
  panelBlock(ctx, { x0: -10, z0: -78, x1: 44, z1: -68, floors: 12, mat: 'panelBlue', balconySide: 1, entrancesSide: 1 });
  // South blocks
  panelBlock(ctx, { x0: -60, z0: 38, x1: -22, z1: 48, floors: 5, mat: 'panelBeige', balconySide: 1, entrancesSide: -1 });
  panelBlock(ctx, { x0: -88, z0: 60, x1: -24, z1: 70, floors: 9, mat: 'panelGrey', balconySide: -1, entrancesSide: -1 });
  panelBlock(ctx, { x0: -10, z0: 60, x1: 40, z1: 70, floors: 9, mat: 'panelBlue', balconySide: -1, entrancesSide: -1 });
  graffiti(decor, -35, 2.0, -23.95, 0, 'BLACKOUT', '#d0d0d0', 5);
  graffiti(decor, -50, 2.2, 48.05, 0, 'КВ. 4', '#c23030', 3.5);
  grime(decor, -60, 2, -23.97, 0, 14, 4);
  // north courtyard
  playground(ctx, -60, -52);
  for (const [x, z] of [[-30, -42], [-40, -58], [-66, -44], [-54, -40], [-28, -56]]) tree(ctx, x, z, Math.floor(Math.abs(x + z)), ctx.rng.range(1.1, 1.6));
  for (let i = 0; i < 4; i++) bench(ctx, -48 + i * 5, -42, true);
  dumpster(ctx, -26, -46, Math.PI / 2);
  dumpster(ctx, -26, -48.5, Math.PI / 2);
  placeCar(decor, ctx.wb.col, -38, -50, 1.57, { color: 0x50604a, rusty: true });
  placeCar(decor, ctx.wb.col, -33, -49.2, 1.62, { color: 0x8c8c90 });
  prop(ctx, 'covered_car', -44, 0.0, -50, 0, 1);
  sandbags(ctx, -46, -40, 5, true, 3);
  info.poi.push(V(-60, 0, -46), V(-40, 0, -46), V(-30, 0, -60), V(-47.5, 0, -30), V(-66, 0, -58));
  // north parking (behind plaza)
  for (const [x, z, r, o] of [
    [-6, -30, Math.PI / 2, { color: 0x6c2c28, rusty: true }],
    [-2.8, -30, Math.PI / 2 + 0.05, { burned: true }],
    [6, -38, Math.PI / 2, { color: 0x2c3e50 }],
    [-6, -46, Math.PI / 2 + 0.1, { color: 0xa09070 }],
    [2.6, -46, Math.PI / 2, { color: 0x405040, rusty: true }],
    [6, -55, -Math.PI / 2, { color: 0x707070 }],
  ] as [number, number, number, object][]) placeCar(decor, ctx.wb.col, x, z, r, o);
  kiosk(ctx, -6, -57, 3.2, 2.4);
  for (const [x, z] of [[10, -27], [-10, -40], [14, -55], [30, -50], [40, -60]]) tree(ctx, x, z, x + 7, ctx.rng.range(1.1, 1.5));
  prop(ctx, 'covered_car', 24, 0.0, -48, Math.PI / 2, 1);
  dumpster(ctx, 34, -45, 0);
  sandbags(ctx, 20, -16.6, 4, true, 3);
  info.poi.push(V(0, 0, -36), V(0, 0, -52), V(24, 0, -55), V(36, 0, -52), V(12, 0, -18));
  // side streets: barricades at the far ends
  sandbags(ctx, -16.5, -62, 6, true, 4);
  placeCar(decor, ctx.wb.col, -16.5, -58, 1.4, { burned: true });
  sandbags(ctx, -16.5, 56, 6, true, 4);
  // south parking lot
  for (const [x, z, r, o] of [
    [-6, 30, Math.PI / 2, { color: 0x3a4a5a }],
    [-2.8, 30, Math.PI / 2 + 0.07, { color: 0x887060, rusty: true }],
    [3.6, 30, Math.PI / 2, { burned: true }],
    [14, 32, -Math.PI / 2, { color: 0x6a7a5a }],
    [26, 30.4, Math.PI / 2 - 0.2, { color: 0x9a3828 }],
    [32, 38, 0.1, { color: 0x5a5a62, rusty: true }],
    [-4, 44, -Math.PI / 2, { color: 0xb8b0a0 }],
    [8, 44, -Math.PI / 2 + 0.1, { burned: true }],
    [20, 46, Math.PI / 2, { color: 0x304050 }],
  ] as [number, number, number, object][]) placeCar(decor, ctx.wb.col, x, z, r, o);
  info.smoke.push(V(3.6, 1.5, 30));
  kiosk(ctx, 36, 48, 3, 2.2);
  bench(ctx, -8, 20, true);
  bench(ctx, 8, 20, true);
  for (const [x, z] of [[-10, 26], [12, 22], [40, 26], [-8, 50]]) tree(ctx, x, z, x * 3, ctx.rng.range(1.2, 1.5));
  sandbags(ctx, 10, 37, 5, true, 3);
  sandbags(ctx, 26, 40, 5, false, 3);
  for (const [x, z] of [[-8, 35], [34, 27]]) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.02, z);
  }
  info.fires.push(V(18, 0.02, 25.5));
  for (let i = 0; i < 8; i++) puddle(decor, ctx.rng.range(-10, 44), ctx.rng.range(26, 50), ctx.rng.range(1, 2.6), 0.03);
  for (let x = -6; x < 46; x += 18) {
    prop(ctx, 'street_lamp_01', x, 0.02, 38, Math.PI / 2, 1.5, false);
    wb.collider(x - 0.15, 0, 37.85, x + 0.15, 5.8, 38.15, 'metal');
  }
  info.lamps.push(V(12, 5.5, 38.3));
  info.poi.push(V(0, 0, 37), V(18, 0, 37), V(30, 0, 44), V(-4, 0, 52), V(40, 0, 20), V(-16, 0, 40));
  // utility poles along the south street
  const tops: THREE.Vector3[] = [];
  for (let z = 20; z <= 56; z += 12) tops.push(pole(ctx, -21, z, 8));
  for (let i = 0; i < tops.length - 1; i++) {
    cable(decor, tops[i].clone().add(V(-0.8, 0, 0)), tops[i + 1].clone().add(V(-0.8, 0, 0)), 0.6);
    cable(decor, tops[i].clone().add(V(0.8, 0, 0)), tops[i + 1].clone().add(V(0.8, 0, 0)), 0.7);
  }
  // misc clutter
  for (const [x, z] of [[-18, 12.5], [14, -13], [-30, -14], [42, 14]]) prop(ctx, 'trashbag', x, 0.15, z, ctx.rng.range(0, 6), 1, false);
  prop(ctx, 'utility_box_01', -12.6, 0.15, -14.5, 0, 1.2);
  prop(ctx, 'utility_box_01', 12.6, 0.15, 14.5, Math.PI, 1.2);
  sandbags(ctx, -6, -13.8, 4, true, 3);
  sandbags(ctx, 6, 13.8, 4, true, 3);
}

// ---------------------------------------------------------------------------
function boundary(ctx: Ctx) {
  const { wb } = ctx;
  const H = 3.2;
  const panelFence = (x0: number, z0: number, x1: number, z1: number) => {
    wb.solid('concrete', x0, 0, z0, x1, H, z1);
    const along = x1 - x0 > z1 - z0;
    const len = along ? x1 - x0 : z1 - z0;
    for (let a = 0; a <= len; a += 3) {
      if (along) wb.visual('concreteDark', x0 + a - 0.1, 0, z0 - 0.08, x0 + a + 0.1, H + 0.15, z1 + 0.08, false);
      else wb.visual('concreteDark', x0 - 0.08, 0, z0 + a - 0.1, x1 + 0.08, H + 0.15, z0 + a + 0.1, false);
    }
  };
  panelFence(-90.2, -78, -89.8, 72);
  panelFence(89.8, -78, 90.2, 72);
  panelFence(-90, -78.2, 90, -77.8);
  panelFence(-90, 71.8, 90, 72.2);
  // invisible high walls so nobody leaves the playable area
  wb.collider(-91, 0, -80, -89.5, 40, 74);
  wb.collider(89.5, 0, -80, 91, 40, 74);
  wb.collider(-91, 0, -79, 91, 40, -77.5);
  wb.collider(-91, 0, 71.5, 91, 40, 73);
  // between blocks: fences closing gaps
  fence(ctx, -24, -66, -10, -66, 2.4, true);
  fence(ctx, 44, -77.8, 44, -68, 2.4, true);
  fence(ctx, -24, 58, -10, 58, 2.4);
  fence(ctx, 40, 60, 40, 72, 2.4, true);
  fence(ctx, 40, -16.5, 48, -16.5, 2.2);
  fence(ctx, 40, 16.5, 47.6, 16.5, 2.2);
}


function spawns(_ctx: Ctx, info: CityInfo) {
  for (let i = 0; i < 8; i++) {
    info.spawns.blue.push(V(-84 + (i % 2) * 4, 0.02, -6 + i * 1.7));
    info.spawns.red.push(V(84 - (i % 2) * 4, 0.02, -6 + i * 1.7));
  }
  info.spawns.blue.push(V(-76, 0.02, -45), V(-76, 0.02, -25), V(-78, 0.02, 24), V(-64, 0.02, 30));
  info.spawns.red.push(V(85, 0.02, -30), V(85, 0.02, -60), V(86, 0.02, 30), V(84, 0.02, 64));
  // game-mode objectives: domination zones west / centre / east, bomb sites on the east side,
  // survival buy stations spread over the western half
  info.objectives.dom.push(V(-40, 0, 2), V(2, 0, 3), V(46, 0, 0));
  info.objectives.sites.push(V(62, 0.15, -38), V(64, 0.15, 30));
  info.objectives.buy.push(V(-70, 0, -4), V(-30, 0, -7), V(-12, 0, 5), V(-41, 0.15, 24), V(24, 0, 4), V(-47.5, 0, -32), V(-4, 0, 37));
  // fortify spawn zones
  sandbags(_ctx, -74, -9, 5, false, 4);
  sandbags(_ctx, -74, 9, 5, false, 4);
  sandbags(_ctx, 76, -9, 5, false, 4);
  sandbags(_ctx, 76, 9, 5, false, 4);
  prop(_ctx, 'concrete_road_barrier', -77, 0.02, 0, Math.PI / 2, 1.2);
  prop(_ctx, 'concrete_road_barrier', 78, 0.02, 0, Math.PI / 2, 1.2);
  prop(_ctx, 'old_military_crate', -86, 0.02, 11, 0.2, 1.3);
  prop(_ctx, 'old_military_crate', 86.5, 0.02, -11, 0.2, 1.3);
}
