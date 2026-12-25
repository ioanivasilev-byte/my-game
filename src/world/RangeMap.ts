import * as THREE from 'three';
import type { Ctx } from './Structures';
import { RACK, WEAPONS } from '../weapons/WeaponData';
import type { CityInfo } from './CityMap';
import { slab } from './Structures';
import { fence, prop, sandbags, rubble } from './Props';
import { placeCar } from './Vehicles';
import { mat } from './Materials';
import { signTexture } from '../assets/ProceduralTextures';
import { skyline, snowBank as bank, undergrowth } from './Scenery';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Where things stand on the training ground; the training modes read this. Everything is shot at towards +X. */
export const RANGE = {
  /** Firing counter: distances are measured from here. */
  line: -66,
  pad: { x0: -84, x1: -66, z0: -16, z1: 16 },
  /** Weapon rack along the back wall. */
  rack: { x: -83.3, z0: -13.6, step: 1.72 },
  crate: V(-81.8, 0.1, 12.8),
  drill: V(-67.2, 0.1, 0),
  /** Obstacle lane of the basic training. */
  lane: { x0: -84, x1: -8, z0: 20, z1: 27 },
  vault: -56,
  crawl: -48,
  counter: -40,
  pit: V(-20, 0, 23.5),
};

function sign(decor: THREE.Group, text: string, x: number, y: number, z: number, w: number, h: number, bg = '#d8d2c0', fg = '#23211d', turn = -1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTexture(text, bg, fg, 256, Math.round((256 * h) / w), `bold ${Math.round((256 * h) / w) * 0.62}px Oswald, Arial`), roughness: 0.8 }));
  m.position.set(x, y, z);
  m.rotation.y = (turn * Math.PI) / 2;
  m.userData.keep = true;
  decor.add(m);
}

/** TRAINING GROUND — covered firing line, lanes out to 150 m, and an obstacle lane beside it. Never picked for matches. */
export function buildRange(ctx: Ctx, decor: THREE.Group): CityInfo {
  const { wb } = ctx;
  const info: CityInfo = {
    spawns: { blue: [V(-75, 0.12, 0), V(-75, 0.12, 4), V(-75, 0.12, -4)], red: [V(-75, 0.12, 8)] },
    objectives: { dom: [], sites: [], buy: [] },
    poi: [],
    lamps: [],
    fires: [],
    interiorLights: [V(-75, 3.5, -9), V(-75, 3.5, 0), V(-75, 3.5, 9)],
    smoke: [],
    bounds: { minX: -88, maxX: 92, minZ: -22, maxZ: 30 },
    minimapRoads: [{ x0: -66, z0: -16, x1: 88, z1: 16 }],
    training: true,
  };
  slab(ctx, 'dirt', -200, -200, 200, 200, 0, 0.4);
  const P = RANGE.pad, L = RANGE.line;
  // ---- covered firing line
  slab(ctx, 'floorConcrete', P.x0, P.z0, P.x1 + 0.6, P.z1, 0.1, 0.1);
  wb.solid('brick', P.x0 - 0.3, 0, P.z0 - 0.3, P.x0, 4.2, P.z1 + 0.3);
  wb.solid('brick', P.x0 - 0.3, 0, P.z0 - 0.3, P.x1, 4.2, P.z0);
  wb.solid('brick', P.x0 - 0.3, 0, P.z1, P.x1, 4.2, P.z1 + 0.3);
  wb.solid('floorConcrete', P.x0, 0.93, -14.8, P.x0 + 0.08, 2.62, 10.2);
  wb.visual('wood', P.x0, 0.85, -14.9, P.x0 + 0.14, 0.93, 10.3);
  wb.visual('wood', P.x0, 2.62, -14.9, P.x0 + 0.14, 2.7, 10.3);
  RACK.forEach((id, i) => sign(decor, WEAPONS[id].name.split(' ')[0], P.x0 + 0.1, i % 2 ? 1.84 : 1.04, RANGE.rack.z0 + i * RANGE.rack.step, 0.8, 0.2, '#1c1f20', '#f0a83c', 1));
  wb.solid('corrugated', P.x0 - 0.8, 4.2, P.z0 - 0.8, P.x1 + 1.4, 4.32, P.z1 + 0.8, 'metal');
  for (let z = -15.7; z <= 15.8; z += 6.28) {
    wb.solid('darkMetal', L + 0.35, 0, z - 0.09, L + 0.53, 4.2, z + 0.09, 'metal');
    wb.visual('darkMetal', P.x0, 3.98, z - 0.07, P.x1 + 1.3, 4.2, z + 0.07);
  }
  // counter with lane dividers
  wb.solid('wood', L - 0.05, 0.98, P.z0, L + 0.35, 1.06, P.z1);
  wb.solid('concrete', L + 0.02, 0.1, P.z0, L + 0.28, 0.98, P.z1);
  for (let i = 0; i <= 8; i++) if (i !== 4) wb.solid('paintedMetal', L - 0.1, 1.06, -16 + i * 4 - 0.03, L + 0.4, 2.0, -16 + i * 4 + 0.03, 'metal');
  // equipment crate, benches, ammunition
  prop(ctx, 'old_military_crate', RANGE.crate.x, 0.1, RANGE.crate.z, 0, 1.3);
  prop(ctx, 'wooden_crate_01', -82.6, 0.1, 15, 0.2, 1.1);
  for (const z of [-9, 9]) {
    wb.solid('wood', -73.4, 0.5, z - 1.4, -72.9, 0.56, z + 1.4);
    for (const e of [-1.2, 1.2]) wb.solid('darkMetal', -73.35, 0.1, z + e - 0.04, -72.95, 0.5, z + e + 0.04, 'metal');
  }
  // drill post with a red button
  wb.solid('paintedMetal', RANGE.drill.x - 0.12, 0.1, -0.12, RANGE.drill.x + 0.12, 1.15, 0.12, 'metal');
  wb.visual('corrugatedRed', RANGE.drill.x - 0.08, 1.15, -0.08, RANGE.drill.x + 0.08, 1.2, 0.08);
  // ---- lanes: gravel strip, distance boards, earth banks
  wb.visual('gravel', L + 0.6, 0, -15.5, 88, 0.02, 15.5, false);
  for (const d of [10, 25, 50, 75, 100, 150]) {
    for (const z of [-15.2, 15.2]) {
      wb.visual('wood', L + d - 0.05, 0, z - 0.05, L + d + 0.05, 1.9, z + 0.05);
      sign(decor, d + ' M', L + d - 0.07, 1.8, z, 1.7, 0.7, '#e9e2c8');
    }
    wb.visual('roadPaint', L + d - 0.06, 0.021, -14.6, L + d + 0.06, 0.03, 14.6, false);
  }
  const earth = mat('dirt').material;
  bank(decor, 0, -19.5, 88, -18.5, 3.2, 2.6, 3, 0, earth);
  bank(decor, -62, -19.5, 0, -18.5, 3.2, 2.6, 4, 0, earth);
  bank(decor, -4, 18.6, 88, 19.6, 3.2, 2.4, 5, 0, earth);
  bank(decor, 87.5, -17, 89.5, 17, 6, 3.6, 6, 0, earth);
  wb.collider(-66, 0, -21, 92, 30, -18.2, 'dirt');
  wb.collider(-8, 0, 18.4, 92, 30, 31, 'dirt');
  wb.collider(87, 0, -21, 92, 30, 21, 'dirt');
  // spray wall: plain plaster at 12 m, holes show the recoil pattern
  wb.solid('concrete', L + 12, 0, -14.6, L + 12.25, 2.9, -10.6);
  wb.visual('corrugatedRed', L + 11.985, 1.36, -12.74, L + 12, 1.64, -12.46, false);
  // ---- obstacle lane
  const T = RANGE.lane;
  wb.visual('gravel', T.x0, 0, T.z0, T.x1, 0.02, T.z1, false);
  wb.solid('panelGrey', T.x0 - 0.3, 0, T.z0 - 0.3, T.x1, 3, T.z0);
  wb.solid('panelGrey', T.x0 - 0.3, 0, T.z1, T.x1, 3, T.z1 + 0.3);
  wb.solid('panelGrey', T.x0 - 0.6, 0, T.z0 - 0.3, T.x0 - 0.3, 3, T.z1 + 0.3);
  wb.solid('panelGrey', T.x1, 0, T.z0 - 0.3, T.x1 + 0.3, 3, T.z1 + 0.3);
  // invisible top so nobody climbs out
  for (const z of [T.z0 - 0.15, T.z1 + 0.15]) wb.collider(T.x0 - 0.6, 3, z - 0.15, T.x1, 14, z + 0.15);
  // low wall to vault, then a gap to duck under
  wb.solid('brick', RANGE.vault - 0.18, 0, T.z0, RANGE.vault + 0.18, 1.0, T.z1);
  wb.visual('concreteDark', RANGE.vault - 0.24, 1.0, T.z0, RANGE.vault + 0.24, 1.06, T.z1);
  wb.solid('concrete', RANGE.crawl - 0.25, 1.38, T.z0, RANGE.crawl + 0.25, 3, T.z1);
  wb.solid('concrete', RANGE.crawl - 0.25, 0, T.z0, RANGE.crawl + 0.25, 1.38, T.z0 + 1.6);
  wb.solid('concrete', RANGE.crawl - 0.25, 0, T.z1 - 1.6, RANGE.crawl + 0.25, 1.38, T.z1);
  wb.visual('corrugatedRed', RANGE.crawl - 0.27, 1.38, T.z0 + 1.6, RANGE.crawl - 0.25, 1.5, T.z1 - 1.6, false);
  // counter with openings at both ends, and the grenade pit behind sandbags
  wb.solid('wood', RANGE.counter - 0.2, 0, T.z0 + 1.6, RANGE.counter + 0.2, 1.02, T.z1 - 1.6);
  sandbags(ctx, RANGE.pit.x - 3.2, RANGE.pit.z, 4.4, false, 3);
  rubble(ctx, RANGE.pit.x + 1, RANGE.pit.z, 2, 8, 0.02);
  prop(ctx, 'concrete_road_barrier', -66, 0.02, 26, 0, 1.1);
  // ---- surroundings
  fence(ctx, -87, -22, -87, 30, 2.6);
  fence(ctx, -87, 30, 0, 30, 2.6);
  wb.collider(-90, 0, -24, -87, 30, 32);
  wb.collider(-90, 0, 27.6, 0, 30, 32);
  wb.collider(-90, 0, -24, -66, 30, -16.3);
  placeCar(decor, wb.col, -72, 34, 0.1, { rusty: true });
  skyline(ctx, decor, { seed: 64, count: 26, near: 118, far: 185, low: 8, high: 36, kinds: ['panel', 'brick', 'works'] });
  undergrowth(ctx, info, 45, 0.7);
  return info;
}
