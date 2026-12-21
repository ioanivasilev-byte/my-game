import * as THREE from 'three';
import type { Ctx } from './Structures';
import { slab, stairs, railing } from './Structures';
import { exteriorWalls, partition, win, door, hole, breach, boardedDoor } from './Layout';
import { placeCar } from './Vehicles';
import { prop, fence, rubble, sandbags, container, tree, bench } from './Props';
import { assets } from '../assets/AssetManager';
import type { CityInfo } from './CityMap';
import { airlinerVisual, seatRows, type AirlinerParts } from './AirportDetail';
import { Rng } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const MAP = { x0: -70, x1: 70, z0: -56, z1: 52 };

/** The airliner's centre line (on the navigation grid, so the aisle is walkable). */
const FC = -14.5;
/** Cabin floor height. */
const FLOOR = 2.2;

/**
 * OLD AIRPORT — a regional airport closed overnight and never reopened.
 * West: the two-storey terminal (blue start) with check-in, security, baggage claim, a departure lounge and an
 * abandoned jet bridge. Centre: the apron with a stranded airliner you can board by two stair trucks, walk
 * through, and leave over the wing. North: the control tower (climb to the glass cab). East: the maintenance
 * hangar (red start). South: the runway, wide open with little cover.
 */
export function buildAirport(ctx: Ctx, decor: THREE.Group): CityInfo {
  const info: CityInfo = {
    spawns: { blue: [], red: [] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [],
    smoke: [],
    bounds: { minX: MAP.x0 - 2, maxX: MAP.x1 + 2, minZ: MAP.z0 - 2, maxZ: MAP.z1 + 2 },
    minimapRoads: [
      { x0: -70, z0: -54, x1: 70, z1: -40 },
      { x0: -8, z0: -40, x1: 8, z1: -34 },
      { x0: -36, z0: -34, x1: 34, z1: 30 },
    ],
  };
  ground(ctx);
  terminal(ctx, info);
  jetBridge(ctx);
  airliner(ctx, decor, info);
  tower(ctx, info);
  hangar(ctx, decor, info);
  apronKit(ctx, info);
  runway(ctx, decor, info);
  perimeter(ctx);
  layout(ctx, info);
  return info;
}

// ---------------------------------------------------------------------------
function ground(ctx: Ctx) {
  const { wb } = ctx;
  slab(ctx, 'dirt', -200, -200, 200, 200, 0, 0.4);
  // apron, taxiway, hangar forecourt and the landside road
  wb.visual('floorConcrete', -36, 0, -34, 34, 0.025, 30, false);
  wb.visual('floorConcrete', -8, 0, -40, 8, 0.024, -34, false);
  wb.visual('floorConcrete', 34, 0, 0, 68, 0.024, 38, false);
  wb.visual('asphalt', -70, 0, -10, -66, 0.022, 30, false);
  // apron markings: the stand lead-in line, safety lines and stand numbers
  wb.visual('plasterYellow', -30, 0.026, FC - 0.1, 30, 0.03, FC + 0.1, false);
  wb.visual('plasterYellow', -30, 0.026, 18.9, 30, 0.03, 19.1, false);
  for (let x = -28; x <= 28; x += 14) wb.visual('plasterYellow', x - 0.1, 0.026, -30, x + 0.1, 0.03, 18.9, false);
  for (let x = -32; x <= 30; x += 3) wb.visual('roadPaint', x, 0.026, 26.9, x + 1.5, 0.03, 27.1, false);
}

/** Terminal: double-height check-in hall, upper departure lounge around a void, landside entrances. */
function terminal(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: -66, z0: -6, x1: -36, z1: 22 };
  const t = 0.3, H = 8.5, U = 4.5;
  slab(ctx, 'tiles', B.x0, B.z0, B.x1, B.z1, 0.17, 0.17);
  // ground storey: the apron side is a tall glass curtain wall with the main doors; landside entrances to the west
  exteriorWalls(ctx, B, 0, U, t, 'panelGrey', 'plaster', {
    e: [win(-4.5, 4, 0.17, 0.35, 3.3, true), door(1.5, 3, 0.17, 2.6), win(6, 4, 0.17, 0.35, 3.3, true), win(11, 4, 0.17, 0.35, 3.3, true)],
    w: [door(1.25, 2.5, 0.17, 2.6), win(6, 3, 0.17), door(13.25, 1.5, 0.17), win(17, 3, 0.17, 0.9, 1.5, true)],
    n: [win(-63, 3, 0.17), door(-55.75, 1.5, 0.17), win(-50, 3, 0.17, 0.9, 1.5, true), breach(-41, 1.8, 0.17)],
    s: [win(-63, 3, 0.17, 0.9, 1.5, true), door(-55.75, 1.5, 0.17), win(-49, 3, 0.17), boardedDoor(-41.75, 1.5, 0.17)],
  });
  // upper storey: lounge windows and the door out to the jet bridge
  exteriorWalls(ctx, B, U, H, t, 'panelGrey', 'plaster', {
    e: [win(-4.5, 4, U, 0.9, 2, true), win(6, 4, U, 0.9, 2, true), win(11, 4, U, 0.9, 2, true), door(16.25, 1.5, U, 2.3)],
    w: [win(-3, 3, U), win(6, 3, U, 0.9, 1.5, true), win(14, 3, U)],
    n: [win(-62, 4, U), win(-52, 4, U, 0.9, 1.5, true), win(-44, 4, U)],
    s: [win(-62, 4, U, 0.9, 1.5, true), win(-52, 4, U), win(-44, 4, U, 0.9, 1.5, true)],
  });
  // upper floor around a void over the check-in hall, and the stairwell in the north-west corner
  const VOID = { x0: -54, z0: -1, x1: -40, z1: 12 };
  slab(ctx, 'tiles', B.x0 + t, B.z0 + t, B.x1 - t, B.z1 - t, U, 0.3, [VOID, { x0: -64, z0: -4, x1: -62, z1: 3.5 }]);
  railing(ctx, VOID.x0, VOID.z0, -43.2, VOID.z0, U, 1.05);
  railing(ctx, -40.8, VOID.z0, VOID.x1, VOID.z0, U, 1.05);
  railing(ctx, VOID.x0, VOID.z1, VOID.x1, VOID.z1, U, 1.05);
  railing(ctx, VOID.x0, VOID.z0, VOID.x0, VOID.z1, U, 1.05);
  railing(ctx, VOID.x1, VOID.z0, VOID.x1, VOID.z1, U, 1.05);
  railing(ctx, -62, -4, -62, 3.5, U, 1.05);
  // main stair from the hall up to the lounge, and the back stair
  stairs(ctx, 'concrete', -42, 5, 'z-', 1.8, 0.17, U, 6);
  stairs(ctx, 'concrete', -63, -3.5, 'z+', 1.5, 0.17, U, 7);
  // roof and parapet
  slab(ctx, 'concreteDark', B.x0, B.z0, B.x1, B.z1, H + 0.3, 0.3);
  for (const [x0, z0, x1, z1] of [[B.x0, B.z0, B.x1, B.z0 + 0.3], [B.x0, B.z1 - 0.3, B.x1, B.z1], [B.x0, B.z0, B.x0 + 0.3, B.z1], [B.x1 - 0.3, B.z0, B.x1, B.z1]] as const) wb.solid('panelGrey', x0, H + 0.3, z0, x1, H + 1.2, z1);
  // ---- ground floor: check-in island, security, baggage claim, seating
  wb.solid('frameWhite', -60, 0.17, 6, -52, 1.15, 7.2);
  wb.solid('darkMetal', -60, 0.17, 7.2, -52, 0.7, 8.2, 'metal');
  for (const x of [-59, -56, -53]) wb.solid('darkMetal', x - 0.3, 1.15, 6.1, x + 0.3, 1.55, 6.5, 'metal');
  wb.solid('frameWhite', -60, 0.17, 12.5, -52, 1.15, 13.7);
  wb.solid('darkMetal', -60, 0.17, 13.7, -52, 0.7, 14.7, 'metal');
  // security: two scanners with belts and an arch each
  for (const z of [-3, 2.5]) {
    wb.solid('paintedMetal', -50, 0.17, z - 0.5, -47.4, 1.05, z + 0.5, 'metal');
    wb.solid('darkMetal', -51.6, 0.17, z - 0.35, -50, 0.85, z + 0.35, 'metal');
    wb.solid('frameWhite', -46.5, 0.17, z + 0.7, -46.3, 2.3, z + 0.9);
    wb.solid('frameWhite', -46.5, 0.17, z + 1.9, -46.3, 2.3, z + 2.1);
    wb.visual('frameWhite', -46.5, 2.1, z + 0.7, -46.3, 2.3, z + 2.1, false);
  }
  // baggage carousel
  wb.solid('darkMetal', -48, 0.17, 15.5, -40, 0.75, 19, 'metal');
  wb.visual('rubber', -48.2, 0.75, 15.3, -39.8, 0.8, 19.2, false);
  for (let i = 0; i < 5; i++) wb.solid(['corrugatedRed', 'darkMetal', 'paintedMetal'][i % 3], -47.5 + i * 1.6, 0.8, 16.2 + (i % 2) * 1.6, -46.8 + i * 1.6, 1.25, 16.8 + (i % 2) * 1.6, 'metal');
  // rows of seats in the hall and the lounge
  for (const [x, z] of [[-44, -3], [-44, 0]] as const) bench(ctx, x, z, true);
  for (const [x, z] of [[-60, 0], [-60, 4], [-60, 15], [-46, 15], [-46, 18.5]] as const) {
    wb.solid('darkMetal', x - 1.2, U, z - 0.3, x + 1.2, U + 0.45, z + 0.3, 'metal');
    wb.visual('rubber', x - 1.2, U + 0.45, z + 0.2, x + 1.2, U + 0.95, z + 0.3, false);
  }
  // lounge: café counter, duty-free shelves, gate desk at the jet bridge door
  wb.solid('wood', -58, U, -3.6, -52, U + 1.1, -2.6);
  partition(ctx, 'x', -66 + t, -56, 9, U, H, [[-60.5, -58.5]], 'plaster');
  for (const x of [-64, -61.5]) wb.solid('darkMetal', x, U, 10, x + 0.5, U + 2, 13.5, 'metal');
  wb.solid('frameWhite', -40, U, 13.5, -38.4, U + 1.05, 15.2);
  // offices behind check-in (ground floor, south-west)
  partition(ctx, 'x', -66 + t, -56, 18.5, 0.17, U - 0.3, [[-61, -59.5]], 'plaster');
  partition(ctx, 'z', 18.5, 22 - t, -56, 0.17, U - 0.3, [], 'plaster');
  wb.solid('wood', -64.5, 0.17, 20, -62, 0.95, 21.4);
  for (const [x, z] of [[-60, -2], [-48, 9], [-44, 4], [-60, 18], [-46, -4]] as const) info.interiorLights.push(V(x, z === 18 ? U - 0.6 : H - 1, z));
  info.interiorLights.push(V(-58, U + 3.4, 2), V(-46, U + 3.4, 16));
}

/** An enclosed jet bridge from the lounge out over the apron, its plane long gone: a raised firing lane. */
function jetBridge(ctx: Ctx) {
  const { wb } = ctx;
  const x0 = -35.7, x1 = -22, zc = 17, w = 2.4, y = 4.5, h = 2.5;
  wb.solid('metalPlate', x0, y - 0.25, zc - w / 2 - 0.1, x1, y, zc + w / 2 + 0.1, 'metal');
  wb.solid('corrugated', x0, y + h, zc - w / 2 - 0.1, x1, y + h + 0.2, zc + w / 2 + 0.1, 'metal');
  for (const s of [-1, 1]) {
    const z0 = zc + s * (w / 2), z1 = z0 + s * 0.1;
    // side walls with a strip of windows
    wb.solid('corrugated', x0, y, Math.min(z0, z1), x1, y + 1.0, Math.max(z0, z1), 'metal');
    wb.solid('corrugated', x0, y + 1.9, Math.min(z0, z1), x1, y + h, Math.max(z0, z1), 'metal');
    for (let x = x0 + 1.5; x < x1 - 1; x += 3.2) wb.solid('corrugated', x, y + 1.0, Math.min(z0, z1), x + 0.6, y + 1.9, Math.max(z0, z1), 'metal');
  }
  // the end hangs open over the apron: a chain and a rail across
  railing(ctx, x1 - 0.1, zc - w / 2, x1 - 0.1, zc + w / 2, y, 1.0);
  // supports: a wheeled leg near the end and a rotunda column
  wb.solid('darkMetal', -26.3, 0, zc - 1.6, -25.7, y - 0.25, zc - 1.2, 'metal');
  wb.solid('darkMetal', -26.3, 0, zc + 1.2, -25.7, y - 0.25, zc + 1.6, 'metal');
  wb.solid('darkMetal', -27, 0, zc - 2, -25, 0.8, zc + 2, 'metal');
  wb.solid('concreteDark', -31.4, 0, zc - 0.5, -30.6, y - 0.25, zc + 0.5);
}

/** The airliner on its stand: boardable by two stair trucks, seats, galleys, cockpit, over-wing exits. */
function airliner(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const R = 2.2, CY = 3.2;
  const body = {
    x0: -26, x1: 20.5, zc: FC, r0: R, cy0: CY,
    r: (x: number) => (x > 15.5 ? R * Math.sqrt(Math.max(0, 1 - ((x - 15.5) / 5) ** 2)) : x < -15 ? R * (1 - 0.85 * ((-15 - x) / 11)) : R),
    cy: (x: number) => (x > 15.5 ? CY - 0.45 * ((x - 15.5) / 5) ** 2 : x < -15 ? CY + 1.3 * ((-15 - x) / 11) : CY),
  };
  const DOOR_F = { x0: 12.75, x1: 14.25 }, DOOR_R = { x0: -14.25, x1: -12.75 }, WING = { x0: -0.5, x1: 0.5 };
  const windows: number[] = [];
  for (let x = -14.2; x <= 11.7; x += 0.85) if (!(x > -14.7 && x < -12.3) && !(x > -0.8 && x < 0.8)) windows.push(x);
  const wing: [number, number][] = [[5.5, 1.8], [-6.5, 1.8], [-4.2, 16.5], [-1.6, 16.5]];
  const parts: AirlinerParts = {
    body,
    holes: [
      { ...DOOR_F, y0: FLOOR, y1: 4.15, side: -1 },
      { ...DOOR_R, y0: FLOOR, y1: 4.15, side: 1 },
      { ...WING, y0: FLOOR, y1: 3.95, side: -1 },
      { ...WING, y0: FLOOR, y1: 3.95, side: 1 },
    ],
    windows,
    wing,
    wingTop: 2.0,
    engines: [{ x: 1.2, o: 6.2 }],
    gear: [{ x: 15.2, o: 0, wheels: 2, r: 0.36 }, { x: -2.5, o: 2.9, wheels: 4, r: 0.5 }],
  };
  airlinerVisual(decor, parts);

  // ---- cabin structure (colliders; the skin above is the look)
  const zS = FC - R, zN = FC + R, IN = 2.0;
  wb.collider(-15.8, 1.0, zS, 17.4, FLOOR, zN);
  // carpet and the aisle strip
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(31.8, IN * 2 - 0.05), new THREE.MeshStandardMaterial({ color: 0x343947, roughness: 0.95 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0.8, FLOOR + 0.004, FC);
  carpet.receiveShadow = true;
  decor.add(carpet);
  const aisle = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.5), new THREE.MeshStandardMaterial({ color: 0x5b2530, roughness: 0.95 }));
  aisle.rotation.x = -Math.PI / 2;
  aisle.position.set(-0.5, FLOOR + 0.008, FC);
  decor.add(aisle);
  const sideWall = (z0: number, z1: number, gaps: { x0: number; x1: number; top: number }[]) => {
    let x = -15.8;
    for (const g of [...gaps].sort((a, b) => a.x0 - b.x0)) {
      wb.collider(x, FLOOR, z0, g.x0, 5.4, z1, 'metal');
      wb.collider(g.x0, g.top, z0, g.x1, 5.4, z1, 'metal');
      x = g.x1;
    }
    wb.collider(x, FLOOR, z0, 17.4, 5.4, z1, 'metal');
  };
  sideWall(zS, FC - IN, [{ ...DOOR_F, top: 4.15 }, { ...WING, top: 3.95 }]);
  sideWall(FC + IN, zN, [{ ...DOOR_R, top: 4.15 }, { ...WING, top: 3.95 }]);
  wb.collider(-15.8, 4.45, zS, 17.4, 5.6, zN);
  wb.solid('frameWhite', -15.8, FLOOR, FC - IN, -15.6, 4.45, FC + IN);
  // cockpit bulkhead with its door, the flight deck, the nose
  wb.solid('frameWhite', 14.2, FLOOR, FC - IN, 14.32, 4.45, FC - 0.5);
  wb.solid('frameWhite', 14.2, FLOOR, FC + 0.5, 14.32, 4.45, FC + IN);
  wb.solid('frameWhite', 14.2, 4.15, FC - 0.5, 14.32, 4.45, FC + 0.5);
  wb.solid('darkMetal', 16.8, FLOOR, FC - 1.4, 17.4, 3.15, FC + 1.4, 'metal');
  wb.visual('interior', 16.7, 3.15, FC - 1.3, 17.3, 3.25, FC + 1.3, false);
  for (const s of [-1, 1]) {
    wb.solid('darkMetal', 15.6, FLOOR, FC + s * 0.75 - 0.3, 16.2, FLOOR + 0.55, FC + s * 0.75 + 0.3, 'metal');
    wb.visual('rubber', 15.45, FLOOR + 0.55, FC + s * 0.75 - 0.3, 15.6, FLOOR + 1.5, FC + s * 0.75 + 0.3, false);
    wb.collider(14.3, FLOOR, FC + s * 1.75 - 0.15, 17.4, 4.45, FC + s * 1.75 + 0.15, 'metal');
  }
  wb.collider(17.4, 1.3, FC - 1.9, 19.2, 5.0, FC + 1.9, 'metal');
  wb.collider(19.2, 2.0, FC - 1.2, 20.5, 4.2, FC + 1.2, 'metal');
  // tail cone and fin
  wb.collider(-20, 1.6, FC - 1.8, -15.8, 5.4, FC + 1.8, 'metal');
  wb.collider(-26, 2.6, FC - 1.1, -20, 5.2, FC + 1.1, 'metal');
  wb.collider(-25.6, 5.0, FC - 0.2, -19, 11.4, FC + 0.2, 'metal');
  // seats: business up front, economy behind, a gap at the over-wing exits and galleys by the doors
  const rows: number[] = [];
  for (let x = 11.4; x > 1.2; x -= 0.95) rows.push(x);
  for (let x = -1.4; x > -12; x -= 0.85) rows.push(x);
  const blocks: [number, number][] = [[-1.95, -0.8], [0.8, 1.95]];
  seatRows(decor, rows, FC, FLOOR, blocks);
  for (const x of rows) for (const [z0, z1] of blocks) wb.collider(x - 0.36, FLOOR, FC + z0, x + 0.28, FLOOR + 1.1, FC + z1, 'wood');
  // overhead bins (a few hanging open) and dropped oxygen masks
  const rng = new Rng(77);
  for (const s of [-1, 1]) {
    wb.visual('frameWhite', -12.2, 3.78, s > 0 ? FC + 1.25 : FC - 1.98, 11.8, 4.42, s > 0 ? FC + 1.98 : FC - 1.25, false);
    for (let k = 0; k < 6; k++) {
      const x = rng.range(-11, 10);
      wb.visual('frameWhite', x, 3.35, s > 0 ? FC + 1.2 : FC - 1.3, x + 1.4, 3.4, s > 0 ? FC + 1.3 : FC - 1.2, false);
    }
  }
  for (let k = 0; k < 22; k++) {
    const x = rows[rng.int(0, rows.length - 1)], z = FC + (rng.chance(0.5) ? 1 : -1) * rng.range(0.9, 1.8);
    wb.visual('plasterYellow', x - 0.05, rng.range(3.2, 3.6), z - 0.05, x + 0.05, 3.78, z + 0.05, false);
  }
  // galleys: trolleys and counters (the front one leaves the door clear)
  wb.solid('darkMetal', 11.95, FLOOR, FC + 0.9, 14.1, FLOOR + 1.05, FC + 1.95, 'metal');
  wb.solid('darkMetal', -15.55, FLOOR, FC - 1.95, -14.4, FLOOR + 1.05, FC - 0.9, 'metal');
  wb.solid('paintedMetal', -12.6, FLOOR, FC - 1.95, -12.0, FLOOR + 1.0, FC - 1.4, 'metal');
  info.interiorLights.push(V(-6, 3.6, FC), V(7, 3.6, FC));

  // ---- wings: walkable from the over-wing exits (a raised position overlooking the apron)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const [[le0, o0], [te0], [te1, o1], [le1]] = wing;
  for (let o = 2.2; o < o1; o += 1.5) {
    const t = (o + 0.75 - o0) / (o1 - o0);
    const le = lerp(le0, le1, t), te = lerp(te0, te1, t);
    for (const s of [-1, 1]) {
      const za = FC + s * o, zb = FC + s * Math.min(o1, o + 1.5);
      wb.collider(te, 1.68, Math.min(za, zb), le, 2.0, Math.max(za, zb), 'metal');
    }
  }
  // engines and gear
  for (const s of [-1, 1]) {
    wb.collider(-1.1, 0.1, FC + s * 6.2 - 0.86, 3.5, 1.68, FC + s * 6.2 + 0.86, 'metal');
    wb.collider(-3.4, 0, FC + s * 2.9 - 0.55, -1.6, 1.0, FC + s * 2.9 + 0.55, 'metal');
  }
  wb.collider(14.8, 0, FC - 0.5, 15.6, 1.0, FC + 0.5, 'metal');

  // ---- stair trucks at the front-left and rear-right doors
  airStairs(ctx, 13.5, FC - R - 5.6, 'z+');
  airStairs(ctx, -13.5, FC + R + 5.6, 'z-');
  // wheel chocks, a ground power unit and cones around the jet
  wb.solid('paintedMetal', 17, 0, FC - 5.2, 19.4, 1.3, FC - 3.8, 'metal');
  for (const [x, z] of [[21.5, FC - 2], [21.5, FC + 2], [-4, FC + 9.5], [-4, FC - 9.5], [-27, FC]] as const) wb.solid('corrugatedRed', x - 0.2, 0, z - 0.2, x + 0.2, 0.6, z + 0.2);
}

/** Mobile passenger stairs: steps up to the door sill, side rails, a small truck cab beside. */
function airStairs(ctx: Ctx, x: number, z: number, dir: 'z+' | 'z-') {
  const { wb } = ctx;
  const run = 5.6, w = 1.4;
  stairs(ctx, 'metalPlate', x, z, dir, w, 0, FLOOR, run);
  const s = dir === 'z+' ? 1 : -1;
  const zTop = z + s * run;
  for (const side of [-1, 1]) {
    const rx = x + side * (w / 2 + 0.05);
    wb.collider(rx - 0.05, 0, Math.min(z, zTop), rx + 0.05, FLOOR + 1.1, Math.max(z, zTop), 'metal');
    for (let k = 0; k <= 4; k++) {
      const zz = z + s * (run * k) / 4;
      const base = (FLOOR * k) / 4;
      wb.visual('rail', rx - 0.03, base, zz - 0.03, rx + 0.03, base + 1.05, zz + 0.03, false);
    }
    wb.visual('frameWhite', rx - 0.06, 0, Math.min(z, zTop), rx + 0.06, 0.35, Math.max(z, zTop), false);
  }
  // the truck cab
  const cz0 = Math.min(z, zTop) + 0.3, cz1 = cz0 + 2.6;
  wb.solid('frameWhite', x + 1.3, 0, cz0, x + 3.2, 2.1, cz1, 'metal');
  wb.visual('windowDark', x + 1.28, 1.2, cz0 + 0.3, x + 3.22, 1.85, cz1 - 0.9, false);
  wb.visual('rubber', x + 1.2, 0, cz0 + 0.2, x + 3.3, 0.5, cz0 + 0.8, false);
  wb.visual('rubber', x + 1.2, 0, cz1 - 0.8, x + 3.3, 0.5, cz1 - 0.2, false);
}

/** Control tower: a base block, a stair shaft and the glass cab 12 m up. */
function tower(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  const F = 0.15;
  const B = { x0: -9, z0: 31, x1: 9, z1: 47 };
  const L1 = 4.15, L2 = 8.15, L3 = 12.15;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, F, F);
  exteriorWalls(ctx, B, 0, L1 - 0.3, 0.3, 'concrete', 'plaster', {
    n: [door(-0.7, 1.4, F), win(-7, 3, F), win(4, 3, F, 0.9, 1.5, true)],
    s: [win(-7, 3, F, 0.9, 1.5, true), door(3.8, 1.4, F), win(-2, 3, F)],
    w: [door(37.3, 1.4, F), win(41, 3, F)],
    e: [door(40.3, 1.4, F), win(33, 3, F, 0.9, 1.5, true)],
  });
  // roof of the base, with a parapet (reached from the shaft at the first landing)
  const S = { x0: -3.5, z0: 35, x1: 3.5, z1: 44 };
  slab(ctx, 'concreteDark', B.x0, B.z0, B.x1, B.z1, L1, 0.3, [S]);
  for (const [x0, z0, x1, z1] of [[B.x0, B.z0, B.x1, B.z0 + 0.25], [B.x0, B.z1 - 0.25, B.x1, B.z1], [B.x0, B.z0, B.x0 + 0.25, B.z1], [B.x1 - 0.25, B.z0, B.x1, B.z1]] as const) wb.solid('concrete', x0, L1, z0, x1, L1 + 1.0, z1);
  // the shaft
  exteriorWalls(ctx, S, 0, L3, 0.25, 'concrete', 'plaster', {
    n: [door(0.8, 1.4, F)],
    s: [door(-0.7, 1.4, L1, 2.2)],
    e: [win(38, 1.2, L1, 1.0, 1.0), win(40, 1.2, L2, 1.0, 1.0)],
    w: [win(38, 1.2, L1, 1.0, 1.0), win(40, 1.2, L2, 1.0, 1.0)],
  });
  const F1 = { x0: -2.25, z0: 36.75, x1: -0.75, z1: 42.15 }, F2 = { x0: 0.75, z0: 36.75, x1: 2.25, z1: 42.15 };
  const IN = { x0: S.x0 + 0.25, z0: S.z0 + 0.25, x1: S.x1 - 0.25, z1: S.z1 - 0.25 };
  slab(ctx, 'floorConcrete', IN.x0, IN.z0, IN.x1, IN.z1, L1, 0.25, [F1]);
  slab(ctx, 'floorConcrete', IN.x0, IN.z0, IN.x1, IN.z1, L2, 0.25, [F2]);
  stairs(ctx, 'concrete', -1.5, F1.z0, 'z+', 1.5, F, L1, 5.4);
  stairs(ctx, 'concrete', 1.5, F2.z1, 'z-', 1.5, L1, L2, 5.4);
  stairs(ctx, 'concrete', -1.5, F1.z0, 'z+', 1.5, L2, L3, 5.4);
  // railings stop short of the stair heads so the landings stay open
  railing(ctx, -0.7, F1.z0, -0.7, F1.z1 - 1.2, L1, 1.0);
  railing(ctx, 0.7, F2.z0 + 1.2, 0.7, F2.z1, L2, 1.0);
  // the cab: glass on four sides, consoles under the windows
  const C = { x0: -4.5, z0: 34, x1: 4.5, z1: 45 };
  slab(ctx, 'floorConcrete', C.x0, C.z0, C.x1, C.z1, L3, 0.3, [F1]);
  railing(ctx, -0.7, F1.z0, -0.7, F1.z1 - 1.2, L3, 1.0);
  exteriorWalls(ctx, C, L3, L3 + 3.2, 0.2, 'concrete', 'plaster', {
    n: [win(-4.1, 8.2, L3, 1.0, 1.9, true)],
    s: [win(-4.1, 8.2, L3, 1.0, 1.9, true)],
    w: [win(34.4, 10.2, L3, 1.0, 1.9, true)],
    e: [win(34.4, 10.2, L3, 1.0, 1.9, true)],
  });
  slab(ctx, 'concreteDark', C.x0 - 0.6, C.z0 - 0.6, C.x1 + 0.6, C.z1 + 0.6, L3 + 3.5, 0.3);
  for (const [x0, z0, x1, z1] of [[C.x0 + 0.2, C.z0 + 0.2, C.x1 - 0.2, C.z0 + 0.8], [C.x0 + 0.2, C.z1 - 0.8, C.x1 - 0.2, C.z1 - 0.2]] as const) wb.solid('darkMetal', x0, L3, z0, x1, L3 + 0.95, z1, 'metal');
  wb.solid('darkMetal', C.x1 - 0.8, L3, C.z0 + 1.5, C.x1 - 0.2, L3 + 0.95, C.z1 - 2.5, 'metal');
  // antennas and a beacon on the roof
  wb.solid('darkMetal', 2.5, L3 + 3.5, 38, 2.7, L3 + 7, 38.2, 'metal');
  wb.visual('darkMetal', -3, L3 + 3.5, 42, -2.85, L3 + 5.5, 42.15, false);
  info.lamps.push(V(0, L3 + 3.9, 39.5));
  info.interiorLights.push(V(0, L3 + 2.8, 39.5), V(0, L1 - 0.6, 33), V(-6, L1 - 0.6, 40), V(6, L1 - 0.6, 40), V(0, L2 - 0.5, 43));
  // radio room furniture
  wb.solid('wood', -8.4, F, 40, -6.4, 0.95, 45, 'wood');
  wb.solid('darkMetal', 6.8, F, 42.5, 8.6, 2.0, 46.6, 'metal');
  sandbags(ctx, 0, 28.6, 5, true, 3);
}

/** Maintenance hangar: big open doors to the apron, a light aircraft inside, a mezzanine workshop. */
function hangar(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  const B = { x0: 36, z0: 4, x1: 66, z1: 36 };
  const t = 0.3, H = 11;
  slab(ctx, 'floorConcrete', B.x0, B.z0, B.x1, B.z1, 0.12, 0.12);
  exteriorWalls(ctx, B, 0, H, t, 'corrugated', 'concrete', {
    w: [hole(9, 31, 0.12, 8.6)],
    s: [door(44.25, 1.5, 0.12), win(50, 4, 0.12, 4, 1.4), breach(58, 2.2, 0.12)],
    n: [door(42.25, 1.5, 0.12), win(48, 4, 0.12, 4, 1.4, true), boardedDoor(60.25, 1.5, 0.12)],
    e: [door(19.25, 1.5, 0.12), win(26, 3, 0.12, 4, 1.4)],
  });
  wb.solid('corrugated', B.x0 - 0.5, H, B.z0 - 0.5, B.x1 + 0.5, H + 0.3, B.z1 + 0.5, 'metal');
  // the hangar door leaves, slid half open to the sides
  wb.solid('corrugatedRed', B.x0 - 0.5, 0, 4.4, B.x0 - 0.2, 9, 12.4, 'metal');
  wb.solid('corrugatedRed', B.x0 - 0.5, 0, 28, B.x0 - 0.2, 9, 35.6, 'metal');
  // light aircraft (high wing: walk under it, hide behind the fuselage)
  lightPlane(ctx, decor, 50, 21);
  // aircraft tug, tool chests, an engine on a stand
  wb.solid('plasterYellow', 40, 0.12, 16, 43, 1.3, 18, 'metal');
  for (const z of [7, 9.5]) wb.solid('corrugatedRed', 63.5, 0.12, z, 65.6, 1.2, z + 1.5, 'metal');
  wb.solid('darkMetal', 56, 0.12, 9, 58.4, 1.6, 11.6, 'metal');
  container(ctx, 40, 0.12, 31, true, 'corrugated');
  // mezzanine workshop on the north wall
  const M = 4.2;
  slab(ctx, 'metalPlate', 46, 30, B.x1 - t, B.z1 - t, M, 0.2);
  railing(ctx, 46, 30, 59.5, 30, M, 1.1);
  railing(ctx, 46, 30, 46, B.z1 - t, M, 1.1);
  stairs(ctx, 'metalPlate', 61.5, 23.5, 'z+', 1.5, 0.12, M, 6.5);
  for (const x of [48, 54]) wb.solid('darkMetal', x - 0.12, 0.12, 29.8, x + 0.12, M - 0.2, 30.1, 'metal');
  wb.solid('wood', 50, M, 33.5, 55, M + 0.95, 35.4);
  for (let x = B.x0 + 5; x < B.x1; x += 9) info.interiorLights.push(V(x, H - 1.2, 20));
  for (const b of [[38.5, 2.2], [66.5, 39]] as const) {
    const barrel = assets.model('Barrel_01');
    if (barrel) ctx.brk.addBarrel(barrel, b[0], 0.02, b[1]);
  }
}

function lightPlane(ctx: Ctx, decor: THREE.Group, x: number, z: number) {
  const { wb } = ctx;
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.4, metalness: 0.2 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb02a2a, roughness: 0.45, metalness: 0.2 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.25, 7.2, 16), white);
  body.rotation.z = Math.PI / 2;
  body.position.set(x - 1, 1.25, z);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 10), white);
  nose.scale.set(1.4, 1, 1);
  nose.position.set(x + 2.6, 1.2, z);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x1a2128, roughness: 0.1, metalness: 0.6 }));
  cabin.position.set(x + 1.3, 1.95, z);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 10.5), white);
  wing.position.set(x + 1.1, 2.4, z);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 3.4), white);
  stab.position.set(x - 4.3, 1.45, z);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.08), red);
  fin.position.set(x - 4.3, 2.1, z);
  fin.rotation.z = 0.3;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.13), red);
  stripe.position.set(x - 0.5, 1.15, z);
  const prop0 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.14), new THREE.MeshStandardMaterial({ color: 0x222222 }));
  prop0.position.set(x + 3.45, 1.2, z);
  prop0.rotation.x = 0.7;
  g.add(body, nose, cabin, wing, stab, fin, stripe, prop0);
  for (const [dx, dz] of [[2.3, 0], [0.4, -1.1], [0.4, 1.1]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 14), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }));
    w.rotation.x = Math.PI / 2;
    w.position.set(x + dx, 0.4, z + dz);
    g.add(w);
  }
  // struts from the belly to the wing
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), white);
    st.position.set(x + 0.9, 1.75, z + s * 1.5);
    st.rotation.x = s * 0.95;
    g.add(st);
  }
  g.traverse((o) => (o.castShadow = true));
  decor.add(g);
  wb.collider(x - 4.6, 0.12, z - 0.55, x + 3.4, 1.85, z + 0.55, 'metal');
  wb.collider(x + 0.35, 2.34, z - 5.25, x + 1.85, 2.46, z + 5.25, 'metal');
  wb.collider(x - 4.9, 0.12, z - 0.3, x - 3.7, 2.8, z + 0.3, 'metal');
}

/** Ground equipment on the apron: baggage trains, ULD containers, a fuel bowser, a catering truck. */
function apronKit(ctx: Ctx, info: CityInfo) {
  const { wb } = ctx;
  // baggage carts in trains (low cover) with bags piled on some
  const cart = (x: number, z: number, loaded: boolean) => {
    wb.solid('darkMetal', x - 1.4, 0, z - 0.75, x + 1.4, 0.55, z + 0.75, 'metal');
    wb.visual('rubber', x - 1.2, 0, z - 0.8, x - 0.8, 0.35, z + 0.8, false);
    wb.visual('rubber', x + 0.8, 0, z - 0.8, x + 1.2, 0.35, z + 0.8, false);
    if (loaded) for (let k = 0; k < 4; k++) wb.solid(['corrugatedRed', 'paintedMetal', 'darkMetal', 'frameWhite'][k], x - 1.2 + k * 0.62, 0.55, z - 0.5, x - 0.7 + k * 0.62, 0.95 + (k % 2) * 0.2, z + 0.45, 'metal');
  };
  for (let i = 0; i < 3; i++) cart(-22 + i * 3.4, 4, i !== 1);
  for (let i = 0; i < 3; i++) cart(18 + i * 3.4, 9, i === 0);
  wb.solid('plasterYellow', -26.2, 0, 3.2, -24.2, 1.5, 4.8, 'metal');
  // ULD cargo containers (shoulder-high cover)
  const uld = (x: number, z: number) => {
    wb.solid('metalPlate', x - 0.8, 0, z - 0.78, x + 0.8, 1.62, z + 0.78, 'metal');
    wb.visual('darkMetal', x - 0.82, 0, z - 0.8, x + 0.82, 0.08, z + 0.8, false);
  };
  for (const [x, z] of [[-6, 6], [-4.2, 6], [-6, 7.8], [24, -4], [24, -2.2], [-24, -24], [-22.2, -24], [10, 18], [11.8, 18]] as const) uld(x, z);
  // fuel bowser by the wing
  const fx = -15, fz = -27;
  wb.solid('paintedMetal', fx - 4.2, 0.4, fz - 1.2, fx + 4.2, 1.0, fz + 1.2, 'metal');
  wb.solid('frameWhite', fx + 2.2, 1.0, fz - 1.2, fx + 4.2, 3.0, fz + 1.2, 'metal');
  wb.visual('windowDark', fx + 4.2, 2.0, fz - 1.0, fx + 4.22, 2.8, fz + 1.0, false);
  wb.solid('frameWhite', fx - 4.2, 1.0, fz - 1.1, fx + 2.0, 3.0, fz + 1.1, 'metal');
  wb.visual('plasterYellow', fx - 4.2, 1.9, fz - 1.12, fx + 2.0, 2.1, fz + 1.12, false);
  // catering truck with its box raised
  const cx = 24, cz = -24;
  wb.solid('frameWhite', cx - 2.5, 0.4, cz - 1.2, cx + 3.5, 1.0, cz + 1.2, 'metal');
  wb.solid('frameWhite', cx + 2, 1.0, cz - 1.2, cx + 3.5, 2.8, cz + 1.2, 'metal');
  wb.solid('frameWhite', cx - 2.5, 3.2, cz - 1.2, cx + 1.8, 5.6, cz + 1.2, 'metal');
  wb.visual('darkMetal', cx - 1.0, 1.0, cz - 0.3, cx + 0.2, 3.2, cz + 0.3, false);
  // a pushback tug and a staff car
  wb.solid('plasterYellow', 22, 0, FC - 1.2, 25.6, 1.1, FC + 1.2, 'metal');
  placeCar(ctx.brk.group, ctx.wb.col, -18, 22, 0.1, { color: 0xd8c44a });
  placeCar(ctx.brk.group, ctx.wb.col, 30, 24, 1.4, { burned: true });
  info.fires.push(V(30, 0.3, 24));
  // concrete barriers and crates for the open middle
  prop(ctx, 'concrete_road_barrier', 0, 0.02, 14, 0, 1.2);
  prop(ctx, 'concrete_road_barrier', -14, 0.02, -4, Math.PI / 2, 1.2);
  prop(ctx, 'concrete_road_barrier', 14, 0.02, -30, 0, 1.2);
  prop(ctx, 'wooden_crate_01', 30, 0.02, -8, 0.3, 1.5);
  prop(ctx, 'wooden_crate_01', -30, 0.02, 10, 0.7, 1.5);
  prop(ctx, 'old_military_crate', 6, 0.02, 24, 0.2, 1.3);
  // floodlight masts
  for (const [x, z] of [[-30, 28], [30, 28], [-32, -32], [32, -32]] as const) {
    wb.solid('darkMetal', x - 0.22, 0, z - 0.22, x + 0.22, 15, z + 0.22, 'metal');
    wb.visual('darkMetal', x - 1.2, 15, z - 0.5, x + 1.2, 15.8, z + 0.5, false);
    info.lamps.push(V(x, 14.6, z));
  }
}

/** Runway along the south edge: markings, edge lights, an ILS hut and a crashed light aircraft. */
function runway(ctx: Ctx, decor: THREE.Group, info: CityInfo) {
  const { wb } = ctx;
  wb.visual('asphalt', -70, 0, -54, 70, 0.022, -40, false);
  for (let x = -62; x < 62; x += 6) wb.visual('roadPaint', x, 0.023, -47.15, x + 3, 0.028, -46.85, false);
  for (const end of [-66, 63]) for (let z = -53; z < -41; z += 1.4) wb.visual('roadPaint', end, 0.023, z, end + 3, 0.028, z + 0.8, false);
  wb.visual('roadPaint', -70, 0.023, -53.8, 70, 0.028, -53.6, false);
  wb.visual('roadPaint', -70, 0.023, -40.4, 70, 0.028, -40.2, false);
  for (let x = -68; x <= 68; x += 8)
    for (const z of [-54.6, -39.4]) wb.visual('plasterYellow', x - 0.12, 0, z - 0.12, x + 0.12, 0.35, z + 0.12, false);
  // ILS / equipment hut (enterable)
  const H = { x0: 40, z0: -36, x1: 46, z1: -31 };
  slab(ctx, 'floorConcrete', H.x0, H.z0, H.x1, H.z1, 0.1, 0.1);
  exteriorWalls(ctx, H, 0, 2.8, 0.2, 'brick', 'plaster', { n: [door(42.25, 1.5, 0.1)], s: [win(42, 2, 0.1)], e: [win(-34.5, 1.5, 0.1)] });
  wb.solid('concreteDark', H.x0 - 0.3, 2.8, H.z0 - 0.3, H.x1 + 0.3, 3.05, H.z1 + 0.3);
  wb.solid('darkMetal', 41, 0.1, -35.6, 42.2, 1.8, -34.6, 'metal');
  info.interiorLights.push(V(43, 2.4, -33.5));
  // crashed light aircraft off the runway edge: burnt cover and smoke
  wb.solid('char', -42, 0, -37.5, -36.5, 1.5, -35.9, 'metal');
  wb.solid('char', -40.5, 0, -40.5, -39.4, 0.35, -32.5, 'metal');
  wb.solid('char', -44.5, 0, -37.2, -43, 1.6, -36.3, 'metal');
  rubble(ctx, -39, -34.5, 1.8, 6);
  info.fires.push(V(-39, 0.4, -36.7));
  info.smoke.push(V(-39, 2, -36.7));
  // sandbag positions either side of the runway crossing
  sandbags(ctx, -12, -37, 5, true, 3);
  sandbags(ctx, 12, -37, 5, true, 3);
  // far tree line
  for (let i = 0; i < 26; i++) tree(ctx, -84 + i * 7 + (i % 3), -66 - (i % 4) * 3, i, 1.3 + (i % 3) * 0.2);
  for (let i = 0; i < 16; i++) tree(ctx, -80 + i * 10, 62 + (i % 3) * 4, i + 1, 1.4);
  void decor;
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
}

function layout(ctx: Ctx, info: CityInfo) {
  for (let i = 0; i < 10; i++) {
    info.spawns.blue.push(V(i % 2 ? -61.5 : -64.2, 0.19, [5, 5, 7.5, 7.5, 10, 10, 15.5, 15.5, 17, 17][i]));
    info.spawns.red.push(V(63.5 - (i % 2) * 2, 0.14, 13 + i * 1.0));
  }
  info.spawns.blue.push(V(-68, 0.03, 0), V(-68, 0.03, 20));
  info.spawns.red.push(V(68, 0.03, 0), V(68, 0.03, 40));
  info.objectives.dom.push(V(-46, 0.19, 8), V(0, 0.03, 4), V(47, 0.14, 13));
  info.objectives.sites.push(V(4.5, FLOOR, FC), V(-5.5, 0.17, 41));
  info.objectives.buy.push(V(-60, 0.19, 2), V(60, 0.14, 26), V(-44, 4.5, -3), V(-12, 0.03, 10), V(14, 0.03, 12), V(0, 0.17, 33), V(43, 0.12, -33));
  info.poi.push(
    V(-46, 0.19, 8), V(-56, 0.19, 10), V(-44, 0.19, 17), V(-58, 4.5, -2), V(-46, 4.5, 16), V(-24, 4.5, 17),
    V(-20, 0.03, 4), V(0, 0.03, 4), V(12, 0.03, 10), V(-8, 0.03, -22), V(24, 0.03, -20),
    V(-8, FLOOR, FC), V(6, FLOOR, FC), V(13.5, 0.03, FC - 9), V(-13.5, 0.03, FC + 9), V(-2, 2.0, FC - 12), V(-2, 2.0, FC + 12),
    V(0, 0.17, 33), V(-6, 0.17, 41), V(6, 4.15, 38), V(0, 12.15, 39.5),
    V(44, 0.12, 22), V(56, 4.2, 33), V(60, 0.12, 9), V(30, 0.03, 4),
    V(43, 0.12, -33), V(-39, 0.03, -33), V(-12, 0.03, -39), V(12, 0.03, -39), V(40, 0.03, -47), V(-40, 0.03, -47),
    V(-28, 0.03, 26), V(26, 0.03, 26),
  );
  sandbags(ctx, -32, -6, 5, false, 3);
  sandbags(ctx, 33, 0, 5, false, 3);
  prop(ctx, 'old_military_crate', -32, 0.02, 24, 0.4, 1.3);
}
