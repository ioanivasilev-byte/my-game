import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../core/math';
import type { Ctx } from './Structures';
import { slab, stairs, railing } from './Structures';
import { exteriorWalls, partition, win, door, hole, boardedDoor, breach } from './Layout';
import { placeCar } from './Vehicles';
import { armyTruck } from './Trucks';
import { Kit } from './VehicleKit';
import { airframe } from '../combat/Aircraft';
import { prop, cable, fence, rubble, sandbags } from './Props';
import { trs } from './Instancer';
import { assets } from '../assets/AssetManager';
import { mat } from './Materials';
import type { CityInfo } from './CityMap';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const MAP = { x0: -66, x1: 66, z0: -52, z1: 52 };

/**
 * WINTER BASE — a radar station high in the mountains, snowed in.
 * Centre: the parade ground with the command bunker. North: the radar hill (raised platform with stairs and a dome).
 * West: barracks (blue start). East: vehicle hangar and the motor pool (red start). South: fuel depot and helipad.
 * Pine woods and rock outcrops between the buildings; watchtowers on the perimeter.
 */
export function buildWinter(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [],
    smoke: [],
    bounds: { minX: MAP.x0 - 2, maxX: MAP.x1 + 2, minZ: MAP.z0 - 2, maxZ: MAP.z1 + 2 },
    minimapRoads: [{ x0: -50, z0: -6, x1: 50, z1: 6 }, { x0: -6, z0: -44, x1: 6, z1: 30 }],
    snowy: true,
  };
  ground(ctx);
  barracks(ctx, info);
  bunker(ctx, info);
  radarHill(ctx, decor, info);
  hangar(ctx, info);
  fuelDepot(ctx, decor, info);
  helipad(ctx, info);
  towers(ctx, info);
  nature(ctx, decor);
  perimeter(ctx);
  mountains(decor);
  layout(ctx, info);
  return info;
}

// ---------------------------------------------------------------------------
function ground(ctx: Ctx) {
  const { wb } = ctx;
  slab(ctx, 'snow', -200, -200, 200, 200, 0, 0.4);
  // ploughed roads (packed, darker) and the parade ground
  wb.visual('gravel', -50, 0, -6, 50, 0.02, 6, false);
  wb.visual('gravel', -6, 0, -44, 6, 0.02, 30, false);
  wb.visual('floorConcrete', -16, 0, -16, 16, 0.03, 16, false);
  // snow banks along the roads (low cover)
  for (const [x0, z0, x1, z1] of [[-48, 7, -22, 8.4], [22, 7, 48, 8.4], [-48, -8.4, -22, -7], [22, -8.4, 48, -7], [7, -42, 8.4, -20], [-8.4, 18, -7, 28]] as const) wb.solid('snow', x0, 0, z0, x1, 0.8, z1, 'dirt');
}

/** Two barracks blocks with a covered walkway: west, blue's start. */
function barracks(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  for (const [z0, z1] of [[-30, -16], [16, 30]] as const) {
    const B = { x0: -54, z0, x1: -34, z1 };
    const t = 0.3, H = 3.4;
    slab(ctx, 'wood', B.x0, B.z0, B.x1, B.z1, 0.3, 0.3);
    exteriorWalls(ctx, B, 0, H, t, 'plasterGreen', 'plaster', {
      e: [door(z0 + 3, 1.4, 0.3), win(z0 + 6, 1.4, 0.3), win(z0 + 9, 1.4, 0.3, 0.9, 1.4, true), door(z0 + 11.4, 1.4, 0.3)],
      w: [door(z0 + 6.3, 1.4, 0.3)],
      n: [win(-51, 1.6, 0.3), win(-45, 1.6, 0.3, 0.9, 1.4, true), win(-39, 1.6, 0.3)],
      s: [win(-51, 1.6, 0.3, 0.9, 1.4, true), z0 < 0 ? breach(-45, 1.8, 0.3) : win(-45, 1.6, 0.3), win(-39, 1.6, 0.3)],
    });
    partition(ctx, 'z', B.z0 + t, B.z1 - t, -44, 0.3, H, [[z0 + 6, z0 + 7.4]], 'plaster');
    // pitched roof (snow covered)
    wb.solid('snow', B.x0 - 0.5, H, B.z0 - 0.5, B.x1 + 0.5, H + 0.35, B.z1 + 0.5, 'dirt');
    wb.visual('snow', B.x0 - 0.3, H + 0.35, B.z0 + 2, B.x1 + 0.3, H + 1.2, B.z1 - 2, false);
    // bunks and lockers
    for (let x = -52; x < -46; x += 2.4) for (const z of [z0 + 1.2, z1 - 1.2]) wb.solid('darkMetal', x, 0.3, z - 0.5, x + 2, 1.1, z + 0.5, 'metal');
    for (let x = -42; x < -36; x += 2.4) wb.solid('paintedMetal', x, 0.3, z1 - 0.9, x + 0.8, 2.2, z1 - 0.4, 'metal');
    wb.solid('wood', -40, 0.3, z0 + 5, -37, 1.05, z0 + 9);
    info.interiorLights.push(V(-49, H - 0.3, (z0 + z1) / 2), V(-39, H - 0.3, (z0 + z1) / 2));
  }
  // covered walkway between the blocks
  for (const z of [-14, -6, 6, 14]) wb.solid('darkMetal', -33.2, 0, z - 0.12, -32.96, 2.8, z + 0.12, 'metal');
  wb.solid('corrugated', -36, 2.8, -16, -32, 3.0, 16, 'metal');
  wb.solid('snow', -36, 3.0, -16, -32, 3.25, 16, 'dirt');
  // woodpile and a field kitchen
  wb.solid('wood', -31, 0, -26, -29.5, 1.3, -20);
  wb.solid('paintedMetal', -31, 0, 22, -28.5, 1.5, 25, 'metal');
  info.smoke.push(V(-29.7, 3, 23.5));
}

/** Command bunker on the parade ground: thick concrete, earth-and-snow covered, two entrances and an inner command room. */
function bunker(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -9, z0: -7, x1: 9, z1: 7 };
  const t = 0.8, H = 3.2;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.1, 0.1);
  exteriorWalls(ctx, B, 0, H, t, 'concreteDark', 'concrete', {
    w: [door(-1, 2, 0.1)],
    e: [door(-1, 2, 0.1)],
    n: [win(-5, 2.4, 0.1, 1.3, 0.45), win(3, 2.4, 0.1, 1.3, 0.45)],
    s: [win(-5, 2.4, 0.1, 1.3, 0.45), breach(2.5, 1.8, 0.1)],
  });
  partition(ctx, 'x', B.x0 + t, B.x1 - t, -2.5, 0.1, H, [[-1, 1]], 'concrete', 0.4);
  partition(ctx, 'x', B.x0 + t, B.x1 - t, 2.5, 0.1, H, [[-6, -4.4], [4.4, 6]], 'concrete', 0.4);
  wb.solid('concrete', B.x0 - 0.4, H, B.z0 - 0.4, B.x1 + 0.4, H + 0.8, B.z1 + 0.4);
  // sloped snow berm around the roof (climbable: a raised fighting position)
  wb.solid('snow', B.x0 - 0.6, H + 0.8, B.z0 - 0.6, B.x1 + 0.6, H + 1.1, B.z1 + 0.6, 'dirt');
  // stairs up onto the roof on the north side
  stairs(ctx, 'concrete', 6, B.z0 - 6.2, 'z+', 1.6, 0, H + 1.1, 5.6);
  sandbags(ctx, 0, B.z0 - 8, 5, true, 3);
  // command room: map table, radio racks
  wb.solid('wood', -2, 0.1, -1, 2, 1.0, 1);
  wb.solid('darkMetal', -8.1, 0.1, 3.4, -6.6, 2.1, 6.1, 'metal');
  wb.solid('darkMetal', 6.6, 0.1, -6.1, 8.1, 2.1, -3.4, 'metal');
  info.interiorLights.push(V(0, H - 0.4, 0), V(-5, H - 0.4, 4.8), V(5, H - 0.4, -4.8));
}

/** Radar hill: a raised concrete platform with stairs, a radome and an operations cabin. North. */
function radarHill(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const P = { x0: -18, z0: 30, x1: 18, z1: 48 }, Y = 4.5;
  wb.solid('concreteDark', P.x0, 0, P.z0, P.x1, Y, P.z1);
  wb.visual('snow', P.x0 - 3, 0, P.z0 - 1, P.x0, 1.6, P.z0 + 11, false);
  wb.visual('snow', P.x1, 0, P.z0 - 1, P.x1 + 3, 1.6, P.z0 + 11, false);
  slab(ctx, 'snow', P.x0, P.z0, P.x1, P.z1, Y + 0.05, 0.05, [], false, false);
  // stairs: front centre and both sides
  stairs(ctx, 'concrete', 0, P.z0 - 8, 'z+', 3.2, 0, Y, 8);
  stairs(ctx, 'concrete', P.x0 - 7, 44, 'x+', 1.8, 0, Y, 7);
  stairs(ctx, 'concrete', P.x1 + 7, 44, 'x-', 1.8, 0, Y, 7);
  railing(ctx, P.x0, P.z0, -1.6, P.z0, Y, 1.1);
  railing(ctx, 1.6, P.z0, P.x1, P.z0, Y, 1.1);
  // radome on a drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 3, 32), mat('concrete').material);
  drum.position.set(-8, Y + 1.5, 40);
  drum.castShadow = drum.receiveShadow = true;
  decor.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2 + 0.25), new THREE.MeshStandardMaterial({ color: 0xe8ebee, roughness: 0.55, metalness: 0.05 }));
  dome.position.set(-8, Y + 3, 40);
  dome.castShadow = true;
  decor.add(dome);
  wb.collider(-11.6, Y, 36.4, -4.4, Y + 7, 43.6);
  // open radar antenna on a mast
  wb.solid('darkMetal', 9.8, Y, 43.8, 10.2, Y + 7, 44.2, 'metal');
  const ant = new THREE.Mesh(new THREE.BoxGeometry(7, 2.2, 0.25), mat('metalPlate').material);
  ant.position.set(10, Y + 7.6, 44);
  ant.rotation.y = 0.6;
  ant.castShadow = true;
  decor.add(ant);
  // operations cabin (enterable)
  const C = { x0: 4, z0: 32, x1: 14, z1: 38 };
  exteriorWalls(ctx, C, Y, Y + 3, 0.25, 'paintedMetal', 'plaster', {
    s: [door(6, 1.4, Y), win(9.5, 3, Y, 1.0, 1.1, true)],
    w: [win(33.5, 2.6, Y, 1.0, 1.1)],
    e: [door(34.5, 1.4, Y)],
    n: [win(6, 6, Y, 1.0, 1.1)],
  });
  wb.solid('metalPlate', C.x0 - 0.4, Y + 3, C.z0 - 0.4, C.x1 + 0.4, Y + 3.25, C.z1 + 0.4);
  wb.solid('snow', C.x0 - 0.4, Y + 3.25, C.z0 - 0.4, C.x1 + 0.4, Y + 3.45, C.z1 + 0.4, 'dirt');
  wb.solid('darkMetal', 5, Y, 32.4, 13, Y + 1.0, 33.3, 'metal');
  info.interiorLights.push(V(9, Y + 2.6, 35));
  // sandbag nests on the edge (visual low walls since sandbags sit on the ground)
  for (const [x, z] of [[-14, 31.5], [14, 31.5]] as const) wb.solid('dirt', x - 2, Y, z - 0.3, x + 2, Y + 0.7, z + 0.3, 'dirt');
  info.lamps.push(V(-3, Y + 5, 31));
  wb.solid('darkMetal', -3.15, Y, 30.4, -2.85, Y + 5.4, 30.7, 'metal');
}

/** Vehicle hangar (big, open doors) and motor pool: east, red's start. */
function hangar(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 30, z0: 12, x1: 56, z1: 40 };
  const t = 0.3, H = 9;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.12, 0.12);
  exteriorWalls(ctx, B, 0, H, t, 'corrugated', 'concrete', {
    n: [hole(33, 43, 0.12, 6.5), door(48, 1.6, 0.12), win(51, 3, 0.12, 4, 1.4)],
    w: [door(20, 1.6, 0.12), win(26, 3, 0.12, 4, 1.4, true), boardedDoor(34, 1.6, 0.12)],
    s: [win(36, 4, 0.12, 4, 1.4), breach(47, 2.2, 0.12)],
    e: [door(30, 1.6, 0.12)],
  });
  wb.solid('corrugated', B.x0 - 0.4, H, B.z0 - 0.4, B.x1 + 0.4, H + 0.25, B.z1 + 0.4, 'metal');
  wb.solid('snow', B.x0 - 0.4, H + 0.25, B.z0 - 0.4, B.x1 + 0.4, H + 0.55, B.z1 + 0.4, 'dirt');
  // half-open roller door
  wb.solid('shutter', 38, 4.4, B.z0 - 0.05, 43, 6.5, B.z0 + 0.1, 'metal');
  // trucks inside (big cover)
  for (const [x, z] of [[36, 22], [36, 32]] as const) truck(ctx, x, z);
  // workbenches and an inspection pit cover
  wb.solid('paintedMetal', 52, 0.12, 30, 55.5, 1.0, 34, 'metal');
  wb.solid('darkMetal', 46, 0.12, 18, 49, 2.2, 19.4, 'metal');
  // mezzanine office on the east wall
  const M = 3.6;
  slab(ctx, 'metalPlate', 49, B.z0 + 14, B.x1 - t, B.z1 - t, M, 0.2);
  railing(ctx, 49, B.z0 + 14, 49, B.z1 - 6, M, 1.1);
  stairs(ctx, 'metalPlate', 43, B.z1 - 2, 'x+', 1.6, 0.12, M, 6);
  for (const z of [27, 33]) wb.solid('darkMetal', 48.8, 0.12, z - 0.12, 49.1, M - 0.2, z + 0.12, 'metal');
  for (let x = B.x0 + 5; x < B.x1; x += 8) info.interiorLights.push(V(x, H - 1, 26));
  // motor pool outside
  placeCar(ctx.brk.group, ctx.wb.col, 40, 4.5, Math.PI / 2, { color: 0x5a6450 });
  placeCar(ctx.brk.group, ctx.wb.col, 52, -3, 0.2, { burned: true });
  truck(ctx, 46, -14, true);
  info.fires.push(V(52, 0.3, -3));
}

function truck(ctx: Ctx, x: number, z: number, alongX = false) {
  const { wb } = ctx;
  const L = 7, W = 2.5;
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  const b = (ax0: number, ay0: number, az0: number, ax1: number, ay1: number, az1: number) => {
    // local coords: along = length axis (0..L), across = width axis (-W/2..W/2)
    const X0 = alongX ? x - hx + ax0 : x + az0, X1 = alongX ? x - hx + ax1 : x + az1;
    const Z0 = alongX ? z + az0 : z - hz + ax0, Z1 = alongX ? z + az1 : z - hz + ax1;
    wb.collider(Math.min(X0, X1), ay0, Math.min(Z0, Z1), Math.max(X0, X1), ay1, Math.max(Z0, Z1), 'metal');
  };
  b(0.3, 0.5, -W / 2, L - 0.3, 1.1, W / 2);
  b(0, 1.1, -W / 2, 2.2, 3.0, W / 2);
  b(2.4, 1.1, -W / 2, L, 1.5, W / 2);
  b(2.4, 1.5, -W / 2, L, 3.4, -W / 2 + 0.08);
  b(2.4, 1.5, W / 2 - 0.08, L, 3.4, W / 2);
  b(2.4, 3.3, -W / 2, L, 3.4, W / 2);
  // the model faces +x; these are parked with the cab toward -x / -z
  armyTruck(ctx.brk.group, x, 0, z, alongX ? Math.PI : Math.PI / 2, true);
}

/** Fuel depot (tanks with a bund wall and a pump house): south-east. */
function fuelDepot(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  for (const [x, z, r, h] of [[24, -32, 3.2, 6], [33, -32, 3.2, 6], [42, -36, 2.6, 5]] as const) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), mat('paintedMetal').material);
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    decor.add(m);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.25, 28), mat('snow').material);
    cap.position.set(x, h + 0.12, z);
    decor.add(cap);
    wb.collider(x - r * 0.85, 0, z - r * 0.85, x + r * 0.85, h, z + r * 0.85, 'metal');
  }
  wb.solid('concrete', 18, 0, -40, 48, 1.0, -39.6);
  wb.solid('concrete', 18, 0, -40, 18.4, 1.0, -26);
  wb.solid('concrete', 18, 0, -26.4, 28, 1.0, -26);
  for (const [x, z] of [[46, -28], [20, -44]] as const) {
    const b = assets.model('Barrel_01');
    if (b) ctx.brk.addBarrel(b, x, 0.02, z);
  }
  const B = { x0: 44, z0: -50, x1: 52, z1: -43 };
  exteriorWalls(ctx, B, 0, 3, 0.25, 'brickDark', 'plaster', {
    w: [door(-48, 1.4, 0)],
    s: [win(47, 2, 0, 1, 1.2, true)],
    e: [door(-47, 1.4, 0)],
  });
  wb.solid('snow', B.x0 - 0.3, 3, B.z0 - 0.3, B.x1 + 0.3, 3.35, B.z1 + 0.3, 'dirt');
  info.interiorLights.push(V(48, 2.6, -46.5));
  cable(decor, V(33, 6, -32), V(42, 5, -36), 0.3);
}

/** Helipad with a downed helicopter hulk: south-west. */
function helipad(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const cx = -28, cz = -38;
  wb.solid('concrete', cx - 9, 0, cz - 9, cx + 9, 0.25, cz + 9);
  wb.visual('plasterYellow', cx - 4, 0.25, cz - 0.4, cx + 4, 0.26, cz + 0.4, false);
  wb.visual('plasterYellow', cx - 4, 0.25, cz - 4, cx - 3.2, 0.26, cz + 4, false);
  wb.visual('plasterYellow', cx + 3.2, 0.25, cz - 4, cx + 4, 0.26, cz + 4, false);
  // wrecked helicopter fuselage lying on its side (cover)
  wb.collider(cx - 5, 0.25, cz + 3, cx + 3, 2.6, cz + 6.2, 'metal');
  wb.collider(cx + 3, 0.25, cz + 4, cx + 9, 1.2, cz + 5.2, 'metal');
  downedHeli(ctx, cx, cz);
  for (let i = 0; i < 5; i++) rubble(ctx, cx - 4 + i * 2, cz + 7.5, 1, 5, 0.25);
  info.fires.push(V(cx - 1, 2.8, cz + 4.6));
  info.smoke.push(V(cx - 1, 4, cz + 4.6));
  sandbags(ctx, cx + 10, cz - 6, 5, false, 3);
}

/** The hulk: airframe rolled on its side, boom broken off behind it, blades snapped. */
function downedHeli(ctx: Ctx, cx: number, cz: number) {
  const K = new Kit({ burned: true });
  // nose toward -x, rolled over to the south
  K.at.makeTranslation(cx - 0.9, 1.45, cz + 4.6).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(1.05));
  airframe(K, { scale: 1.28, boom: false });
  K.at.makeTranslation(cx + 1.6, 0.85, cz + 4.6).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 - 0.06)).multiply(new THREE.Matrix4().makeRotationZ(0.7));
  airframe(K, { scale: 1.1, boom: 'only' });
  K.at.identity();
  for (const [x, z, a, l] of [[-3.4, 2.4, 0.08, 6.4], [1.6, 7.2, 0.5, 4.2], [4.6, 2.6, -0.7, 3.1]] as const) K.box('matte', 0x111111, l, 0.05, 0.34, cx + x, 0.3, cz + z, 0.015, 0, a, 0.01);
  K.build(ctx.brk.group);
}

/** Watchtowers at the corners of the base (climbable via ladders-as-stairs). */
function towers(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  for (const [x, z] of [[-60, -46], [60, 46], [-60, 46], [60, -46]] as const) {
    const Y = 5;
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) wb.solid('wood', x + dx - 0.15, 0, z + dz - 0.15, x + dx + 0.15, Y, z + dz + 0.15);
    slab(ctx, 'wood', x - 1.8, z - 1.8, x + 1.8, z + 1.8, Y, 0.2);
    for (const s of [-1, 1]) {
      wb.solid('wood', x - 1.8, Y, z + s * 1.8 - (s > 0 ? 0.1 : 0), x + 1.8, Y + 1.1, z + s * 1.8 + (s > 0 ? 0 : 0.1));
      wb.solid('wood', x + s * 1.8 - (s > 0 ? 0.1 : 0), Y, z - 1.8, x + s * 1.8 + (s > 0 ? 0 : 0.1), Y + 1.1, z - 0.2);
    }
    wb.solid('corrugated', x - 2.1, Y + 2.6, z - 2.1, x + 2.1, Y + 2.8, z + 2.1, 'metal');
    for (const [dx, dz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) wb.visual('wood', x + dx - 0.06, Y, z + dz - 0.06, x + dx + 0.06, Y + 2.6, z + dz + 0.06, false);
    // steep stairs ("ladder") up to the gap in the railing
    const dir = x < 0 ? 'x-' : 'x+';
    stairs(ctx, 'wood', x + (x < 0 ? 6.6 : -6.6), z + 0.8, dir, 0.9, 0, Y, 4.8);
    info.lamps.push(V(x, Y + 2.3, z));
  }
}

/** Pines (instanced, snow on the branches) and rock outcrops. */
function nature(ctx: Ctx, decor: THREE.Group) {
  const { wb, inst } = ctx;
  if (!inst.has('pine')) {
    const parts: THREE.BufferGeometry[] = [];
    const trunk = new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6);
    trunk.translate(0, 1.1, 0);
    const layers: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const c = new THREE.ConeGeometry(2.0 - i * 0.42, 2.4, 9);
      c.translate(0, 2.2 + i * 1.25, 0);
      layers.push(c.toNonIndexed());
    }
    parts.push(trunk.toNonIndexed());
    const g = mergeGeometries([...parts, ...layers])!;
    // vertex colours: brown trunk, dark green needles with white snow on the tops of each layer
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const tn = parts[0].getAttribute('position').count;
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      let r = 0.33, gg = 0.24, b = 0.17;
      if (i >= tn) {
        const up = nrm.getY(i);
        const snow = up > 0.45 ? 1 : 0;
        r = snow ? 0.92 : 0.12; gg = snow ? 0.94 : 0.22; b = snow ? 0.97 : 0.14;
      }
      col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    inst.register('pine', g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), true);
  }
  const rng = new Rng(404);
  const pine = (x: number, z: number, s: number) => {
    inst.add('pine', trs(x, 0, z, rng.range(0, 6.28), s));
    wb.collider(x - 0.25 * s, 0, z - 0.25 * s, x + 0.25 * s, 3 * s, z + 0.25 * s, 'wood');
  };
  // woods between the zones (keep roads, buildings and spawns clear)
  const groves: [number, number, number, number][] = [[-22, 20, 6, 6], [22, -18, 9, 6], [-24, -18, 8, 5], [-34, 44, 5, 4], [-48, 44, 4, 3], [62, -28, 3, 3], [-62, -28, 3, 3], [-13, -48, 4, 3], [36, -50, 8, 3]];
  for (const [cx, cz, r, n] of groves) {
    for (let i = 0; i < n; i++) pine(cx + rng.range(-r, r), cz + rng.range(-r * 0.6, r * 0.6), rng.range(0.9, 1.4));
  }
  // dense forest outside the fence (visual only)
  for (let i = 0; i < 160; i++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(78, 130);
    inst.add('pine', trs(Math.cos(a) * d, 0, Math.sin(a) * d * 0.85, rng.range(0, 6.28), rng.range(1.2, 2.4)));
  }
  // rock outcrops (cover)
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.95, map: assets.tex('concrete_wall_008').map, normalMap: assets.tex('concrete_wall_008').normal });
  for (const [x, z, s] of [[-18, -26, 2.2], [16, 22, 2.6], [-40, 40, 2.4], [44, -24, 2.0], [-14, 26, 1.6], [12, -46, 2.0]] as const) {
    if (!s) continue;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    m.position.set(x, s * 0.45, z);
    m.scale.set(1.3, 0.8, 1);
    m.rotation.y = rng.range(0, 3);
    m.castShadow = m.receiveShadow = true;
    decor.add(m);
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(s * 0.92, 0), mat('snow').material);
    cap.position.set(x, s * 0.62, z);
    cap.scale.set(1.25, 0.45, 0.95);
    cap.rotation.y = m.rotation.y;
    decor.add(cap);
    wb.collider(x - s * 1.1, 0, z - s * 0.85, x + s * 1.1, s * 1.05, z + s * 0.85, 'concrete');
  }
}

function perimeter(ctx: Ctx) {
  const { wb } = ctx;
  fence(ctx, MAP.x0, MAP.z0, MAP.x1, MAP.z0, 2.6);
  fence(ctx, MAP.x0, MAP.z1, MAP.x1, MAP.z1, 2.6);
  fence(ctx, MAP.x0, MAP.z0, MAP.x0, MAP.z1, 2.6);
  fence(ctx, MAP.x1, MAP.z0, MAP.x1, MAP.z1, 2.6);
  wb.collider(MAP.x0 - 2, 0, MAP.z0 - 2, MAP.x0 - 0.1, 50, MAP.z1 + 2);
  wb.collider(MAP.x1 + 0.1, 0, MAP.z0 - 2, MAP.x1 + 2, 50, MAP.z1 + 2);
  wb.collider(MAP.x0 - 2, 0, MAP.z0 - 2, MAP.x1 + 2, 50, MAP.z0 - 0.1);
  wb.collider(MAP.x0 - 2, 0, MAP.z1 + 0.1, MAP.x1 + 2, 50, MAP.z1 + 2);
  // gate on the south road
  wb.solid('concrete', -8, 0, MAP.z0 + 0.2, -6, 3.4, MAP.z0 + 1.2);
  wb.solid('concrete', 6, 0, MAP.z0 + 0.2, 8, 3.4, MAP.z0 + 1.2);
  wb.visual('corrugatedRed', -6, 1.0, MAP.z0 + 0.6, 6, 1.15, MAP.z0 + 0.8, false);
}

/** Snowy mountains all around (far scenery). */
function mountains(decor: THREE.Group) {
  const rng = new Rng(9);
  const rock = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 1, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.9, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const d = rng.range(200, 280);
    const h = rng.range(70, 150), r = rng.range(60, 110);
    const g = new THREE.ConeGeometry(r, h, 7, 3);
    const m = new THREE.Mesh(g, rock);
    m.position.set(Math.cos(a) * d, h / 2 - 6, Math.sin(a) * d);
    m.rotation.y = rng.range(0, 3);
    decor.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, h * 0.42, 7, 1), snow);
    cap.position.set(m.position.x, h - 6 - h * 0.21 + 0.5, m.position.z);
    cap.rotation.y = m.rotation.y;
    decor.add(cap);
  }
}

function layout(ctx: Ctx, info: CityInfo) {
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(V(-62 + (i % 2) * 1.5, 0.02, -12 + i * 2.6));
    info.spawns.red.push(V(62 - (i % 2) * 1.5, 0.02, -12 + i * 2.6));
  }
  info.spawns.blue.push(V(-58, 0.02, -36), V(-58, 0.02, 36));
  info.spawns.red.push(V(60, 0.02, -34), V(60, 0.02, 34));
  info.objectives.dom.push(V(-44, 0.3, -23), V(0, 0.1, 0), V(43, 0.12, 26));
  info.objectives.sites.push(V(-8, 4.55, 34), V(33, 0.02, -24));
  info.objectives.buy.push(V(-56, 0.02, 0), V(56, 0.02, 10), V(-44, 0.3, 23), V(0, 0.1, 4), V(9, 4.55, 35), V(40, 0.12, 36), V(-28, 0.25, -32));
  info.poi.push(
    V(-44, 0.3, -23), V(-44, 0.3, 23), V(-34, 0.02, 0), V(-20, 0.02, 0), V(0, 0.1, 0), V(-5, 0.1, -5), V(5, 0.1, 5), V(0, 4.3, -4),
    V(20, 0.02, 0), V(30, 0.02, -2), V(0, 4.55, 40), V(9, 4.55, 35), V(-14, 4.55, 34), V(14, 4.55, 46),
    V(43, 0.12, 26), V(52, 3.6, 34), V(46, 0.02, 6), V(33, 0.02, -24), V(48, 0.02, -46.5), V(-28, 0.25, -38), V(-20, 0.02, -44),
    V(-24, 0.02, 30), V(24, 0.02, -10), V(0, 0.02, -30), V(0, 0.02, 24), V(-60, 5, -46), V(60, 5, 46),
  );
  sandbags(ctx, -56, -16, 5, false, 3);
  sandbags(ctx, -56, 16, 5, false, 3);
  sandbags(ctx, 58, -20, 5, false, 3);
  prop(ctx, 'old_military_crate', -60, 0.02, 12, 0.2, 1.3);
  prop(ctx, 'old_military_crate', 61, 0.02, -24, 0.4, 1.3);
  prop(ctx, 'wooden_crate_01', 14, 0.02, -8, 0.3, 1.5);
  prop(ctx, 'wooden_crate_01', -14, 0.02, 9, 0.6, 1.5);
  prop(ctx, 'concrete_road_barrier', 0, 0.02, -20, 0, 1.2);
  prop(ctx, 'concrete_road_barrier', -20, 0.02, 9.5, Math.PI / 2, 1.2);
  prop(ctx, 'concrete_road_barrier', 20, 0.02, -9.5, Math.PI / 2, 1.2);
}
