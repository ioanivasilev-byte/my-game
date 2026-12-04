import * as THREE from 'three';
import { ModelBuilder } from './builder';
import {
  barrel,
  battlements,
  chimney,
  crate,
  doorAt,
  fenceLine,
  flagPole,
  foundation,
  gableRoof,
  halfTimber,
  hipRoof,
  logPile,
  onSide,
  windowAt,
} from './parts';

// ------------------------------------------------------------------ Town hall
export function townHall(b: ModelBuilder, level: number) {
  const W = 4.6, D = 3.2, cz = -0.9;
  foundation(b, W + 0.3, D + 0.3, 0.4, 0, cz, 'stone');
  // ground floor: arcade of stone
  b.block('stoneLight', W, 1.9, D, 0, 0.4, cz);
  b.block('stone', W + 0.12, 0.14, D + 0.12, 0, 2.3, cz);
  // upper floor: half-timbered plaster
  const y2 = 2.44, H2 = 1.6;
  b.block('plaster', W + 0.1, H2, D + 0.1, 0, y2, cz);
  for (const side of ['front', 'back'] as const) onSide(b, side, W + 0.1, D + 0.1, 0, cz, () => halfTimber(b, W + 0.1, y2, H2, { spacing: 0.75 }));
  for (const side of ['left', 'right'] as const) onSide(b, side, W + 0.1, D + 0.1, 0, cz, () => halfTimber(b, D + 0.1, y2, H2, { spacing: 0.8 }));
  const eave = y2 + H2;
  const roofMat = level >= 3 ? 'slate' : 'roofRed';
  gableRoof(b, { w: W + 0.1, d: D + 0.1, y: eave, rise: 2.0, over: 0.35, mat: roofMat, gable: 'plaster', gableTimber: true, z: cz });
  chimney(b, -1.7, cz - 0.5, eave, eave + 1.8, 'brick');
  chimney(b, 1.7, cz - 0.5, eave, eave + 1.8, 'brick');
  onSide(b, 'front', W, D, 0, cz, () => {
    for (const x of [-1.6, -0.8, 0.8, 1.6]) windowAt(b, x, 1.4, { w: 0.42, h: 0.85, frame: 'stone', arch: true, sill: 'stone' });
    for (const x of [-1.7, -0.6, 0.6, 1.7]) windowAt(b, x, 3.25, { w: 0.5, h: 0.7, box: true });
  });
  onSide(b, 'back', W, D, 0, cz, () => {
    for (const x of [-1.5, -0.5, 0.5, 1.5]) {
      windowAt(b, x, 1.4, { w: 0.42, h: 0.8, frame: 'stone' });
      windowAt(b, x, 3.25, { w: 0.5, h: 0.7 });
    }
  });
  for (const side of ['left', 'right'] as const)
    onSide(b, side, W, D, 0, cz, () => {
      windowAt(b, -0.7, 1.4, { w: 0.42, h: 0.8, frame: 'stone' });
      windowAt(b, 0.7, 1.4, { w: 0.42, h: 0.8, frame: 'stone' });
      windowAt(b, 0, 3.25, { w: 0.5, h: 0.7 });
    });
  // Clock tower in front of the hall
  const tz = cz + D / 2 + 0.55;
  const TW = 1.5;
  const th = 5.6 + (level >= 3 ? 1.2 : 0);
  foundation(b, TW + 0.2, TW + 0.2, 0.4, 0, tz, 'stone');
  b.block('stoneLight', TW, th, TW, 0, 0.4, tz);
  for (let i = 0; i < 9; i++)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.box('stone', 0.24 + (i % 2) * 0.1, 0.28, 0.24 + ((i + 1) % 2) * 0.1, sx * (TW / 2 - 0.08), 0.6 + i * 0.6, tz + sz * (TW / 2 - 0.08));
  onSide(b, 'front', TW, TW, 0, tz, () => {
    doorAt(b, 0, { w: 0.75, h: 1.35, arch: true, double: true }, 0.4);
    windowAt(b, 0, 2.6, { w: 0.3, h: 0.7, frame: 'stone', arch: true });
  });
  // belfry and clock faces
  const by = 0.4 + th;
  b.block('stone', TW + 0.2, 0.16, TW + 0.2, 0, by - 0.2, tz);
  for (const side of ['front', 'back', 'left', 'right'] as const)
    onSide(b, side, TW, TW, 0, tz, () => {
      b.cyl('stoneLight', 0.42, 0.42, 0.06, 0, by - 0.9, 0.03, 20, { rx: Math.PI / 2 });
      b.cyl('plaster', 0.36, 0.36, 0.07, 0, by - 0.9, 0.04, 20, { rx: Math.PI / 2 });
      b.box('iron', 0.04, 0.28, 0.02, 0, by - 0.8, 0.09);
      b.box('iron', 0.2, 0.035, 0.02, 0.08, by - 0.9, 0.09);
    });
  // open belfry posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.block('stoneLight', 0.22, 1.0, 0.22, sx * (TW / 2 - 0.11), by - 0.05, tz + sz * (TW / 2 - 0.11));
  b.sphere('gold', 0.25, 0, by + 0.5, tz, { seg: 10, sy: 1.2 });
  hipRoof(b, { w: TW, d: TW, y: by + 0.95, rise: 1.9, over: 0.18, mat: 'slate', z: tz });
  b.cyl('iron', 0.025, 0.03, 0.9, 0, by + 3.2, tz, 6);
  flagPole(b, 0, by + 2.85, tz, 0.9, 'cloth');
  if (level >= 2) {
    // side wing with archway
    b.block('stoneLight', 1.4, 2.2, 2.2, -3.0 + 0.7 + 0.15, 0.4, cz + 0.3);
    gableRoof(b, { w: 1.4, d: 2.2, y: 2.6, rise: 0.9, mat: roofMat, gable: 'stoneLight', along: 'z', x: -2.15, z: cz + 0.3 });
    onSide(b, 'front', 1.4, 2.2, -2.15, cz + 0.3, () => windowAt(b, 0, 1.4, { w: 0.4, h: 0.7, frame: 'stone' }));
  }
  if (level >= 3) {
    b.block('stoneLight', 1.4, 2.2, 2.2, 2.15, 0.4, cz + 0.3);
    gableRoof(b, { w: 1.4, d: 2.2, y: 2.6, rise: 0.9, mat: roofMat, gable: 'stoneLight', along: 'z', x: 2.15, z: cz + 0.3 });
    onSide(b, 'front', 1.4, 2.2, 2.15, cz + 0.3, () => windowAt(b, 0, 1.4, { w: 0.4, h: 0.7, frame: 'stone' }));
  }
  if (level >= 4) {
    flagPole(b, -2.6, 0, 2.4, 3.2, 'cloth');
    flagPole(b, 2.6, 0, 2.4, 3.2, 'cloth');
    b.cone('gold', 0.18, 0.5, 0, by + 2.85, tz, 8);
  }
  // forecourt
  b.block('flagstone', 5.8, 0.05, 1.3, 0, 0, 2.3);
}

// ----------------------------------------------------------------------- Farm
export function farm(b: ModelBuilder) {
  // Barn
  const W = 2.4, D = 3.4, bx = -1.6, bz = -0.9;
  foundation(b, W + 0.1, D + 0.1, 0.5, bx, bz);
  b.block('planks', W, 1.6, D, bx, 0.5, bz);
  for (const s of ['left', 'right'] as const) onSide(b, s, W, D, bx, bz, () => halfTimber(b, D, 0.5, 1.6, { spacing: 1.1, mid: false }));
  gableRoof(b, { w: W, d: D, y: 2.1, rise: 1.4, over: 0.3, mat: 'roofBrown', gable: 'planks', along: 'z', x: bx, z: bz });
  onSide(b, 'front', W, D, bx, bz, () => {
    b.box('planks', 1.2, 1.35, 0.06, -0.31, 1.18, 0.05, { ry: 0.0 });
    b.box('timber', 1.4, 0.1, 0.08, 0, 1.9, 0.06);
    b.box('timber', 1.3, 0.08, 0.06, 0, 1.17, 0.09, { rz: 0.8 });
    b.box('timber', 1.3, 0.08, 0.06, 0, 1.17, 0.09, { rz: -0.8 });
    b.box('planks', 0.5, 0.45, 0.05, 0, 2.6, 0.04);
  });
  // hay loft bales
  for (let i = 0; i < 3; i++) b.cyl('hay', 0.28, 0.28, 0.45, -0.1, 0.28, -2.2 + i * 0.62, 14, { rz: Math.PI / 2 });
  // Fields with crops
  for (const [fx, fz, fw, fd] of [
    [1.4, -1.5, 2.9, 2.7],
    [1.4, 1.5, 2.9, 2.7],
    [-1.6, 2.15, 2.5, 1.5],
  ] as const) {
    b.block('soil', fw, 0.5, fd, fx, -0.4, fz);
    b.block('crop', fw - 0.2, 0.32, fd - 0.2, fx, 0.06, fz);
  }
  fenceLine(b, -2.95, 2.95, 2.95, 2.95, 0.5);
  fenceLine(b, 2.95, -2.95, 2.95, 2.95, 0.5);
  fenceLine(b, -0.15, -2.95, 2.95, -2.95, 0.5);
  // scarecrow
  b.block('timber', 0.06, 1.1, 0.06, 1.4, 0, 0);
  b.box('timber', 0.6, 0.05, 0.05, 1.4, 0.85, 0);
  b.box('clothGreen', 0.3, 0.35, 0.16, 1.4, 0.75, 0);
  b.sphere('hay', 0.1, 1.4, 1.05, 0);
  b.cone('hay', 0.16, 0.14, 1.4, 1.1, 0, 8);
  barrel(b, -0.2, 0.3);
  barrel(b, -0.2, -0.1, 0, 0.15);
}

// -------------------------------------------------------------------- Sawmill
export function sawmill(b: ModelBuilder) {
  // open timber shed
  const W = 2.8, D = 2.0, cz = -0.7;
  foundation(b, W + 0.2, D + 0.2, 0.15, 0, cz, 'stone');
  b.block('planks', W, 1.7, 0.12, 0, 0.15, cz - D / 2 + 0.06);
  b.block('planks', 0.12, 1.7, D, -W / 2 + 0.06, 0.15, cz);
  for (const x of [-1.35, 0, 1.35]) b.block('timber', 0.16, 1.75, 0.16, x, 0.15, cz + D / 2 - 0.1);
  b.block('timber', 0.16, 1.75, 0.16, 1.35, 0.15, cz - D / 2 + 0.1);
  b.box('timber', W + 0.1, 0.14, 0.16, 0, 1.85, cz + D / 2 - 0.1);
  gableRoof(b, { w: W, d: D, y: 1.9, rise: 0.9, over: 0.35, mat: 'roofBrown', gable: 'planks', z: cz });
  // saw bench with blade
  b.block('timber', 1.6, 0.6, 0.5, 0.2, 0.15, cz + 0.1);
  b.cyl('iron', 0.32, 0.32, 0.03, 0.4, 0.85, cz + 0.1, 20, { rx: Math.PI / 2 });
  b.cyl('timber', 0.13, 0.13, 1.5, 0.0, 0.88, cz + 0.1, 10, { rz: Math.PI / 2 });
  // log piles
  logPile(b, -0.9, 1.3, 4, 1.6, 0.14, Math.PI / 2);
  logPile(b, 1.2, 1.25, 3, 1.4, 0.15, Math.PI / 2 + 0.2);
  // plank stack
  for (let i = 0; i < 5; i++) b.block('planks', 1.4, 0.06, 0.6, 0.6, i * 0.065, 0.2 + (i % 2) * 0.03);
  // chopping block & axe
  b.cyl('timber', 0.2, 0.22, 0.4, -1.5, 0.2, 0.3, 12);
}

// --------------------------------------------------------------------- Quarry
export function quarry(b: ModelBuilder) {
  b.block('soil', 3.9, 0.5, 3.9, 0, -0.45, 0);
  // rock face
  const rocks = [
    [-0.8, -1.2, 1.2], [0.5, -1.4, 1.0], [1.3, -0.8, 0.8], [-1.5, -0.5, 0.7], [0.0, -0.7, 0.6],
  ];
  for (const [x, z, s] of rocks) {
    const g = new THREE.DodecahedronGeometry(s, 0);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, s * 0.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(x, z, 0.3)), new THREE.Vector3(1, 0.8, 1));
    b.add('stone', g, m, 'local');
  }
  // cut blocks
  for (let i = 0; i < 4; i++) b.block('stoneLight', 0.5, 0.35, 0.35, 0.9 + (i % 2) * 0.52, Math.floor(i / 2) * 0.36, 1.0);
  for (let i = 0; i < 3; i++) b.block('stoneLight', 0.45, 0.3, 0.3, -1.2 + i * 0.47, 0, 1.4);
  // wooden derrick crane
  b.block('timber', 0.14, 2.4, 0.14, -0.2, 0, 0.5);
  b.box('timber', 1.9, 0.1, 0.1, 0.45, 2.2, 0.5, { rz: -0.35 });
  b.box('timber', 0.1, 1.3, 0.1, -0.2, 0.6, 0.0, { rx: 0.5 });
  b.box('rope', 0.02, 1.2, 0.02, 1.25, 1.35, 0.5);
  b.block('stoneLight', 0.4, 0.3, 0.3, 1.25, 0.6, 0.5);
  // tool shed
  b.block('planks', 1.0, 1.0, 0.8, -1.3, 0, 1.0);
  gableRoof(b, { w: 1.0, d: 0.8, y: 1.0, rise: 0.4, over: 0.15, mat: 'roofBrown', gable: 'planks', x: -1.3, z: 1.0 });
}

// ------------------------------------------------------------------ Warehouse
export function warehouse(b: ModelBuilder) {
  const W = 3.2, D = 4.8, cz = -0.2, H = 2.2;
  foundation(b, W + 0.2, D + 0.2, 0.35, 0, cz, 'stone');
  b.block('brick', W, H, D, 0, 0.35, cz);
  // stone quoins
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let i = 0; i < 4; i++) b.box('stoneLight', 0.26 + (i % 2) * 0.12, 0.24, 0.26 + ((i + 1) % 2) * 0.12, sx * (W / 2 - 0.08), 0.5 + i * 0.55, cz + sz * (D / 2 - 0.08));
  // buttresses on long sides
  for (const sx of [-1, 1]) for (const z of [-1.2, 0.8]) b.block('stone', 0.25, 1.6, 0.35, sx * (W / 2 + 0.1), 0.2, cz + z);
  const eave = 0.35 + H;
  gableRoof(b, { w: W, d: D, y: eave, rise: 1.5, over: 0.3, mat: 'roofBrown', gable: 'brick', along: 'z', z: cz });
  onSide(b, 'front', W, D, 0, cz, () => {
    // big double doors with stone arch
    b.box('planks', 1.4, 1.6, 0.06, 0, 0.35 + 0.8, 0.03);
    b.box('timber', 0.05, 1.6, 0.05, 0, 1.15, 0.07);
    b.cyl('stoneLight', 0.82, 0.82, 0.14, 0, 1.95, 0.04, 16, { rx: Math.PI / 2 });
    b.cyl('planks', 0.7, 0.7, 0.08, 0, 1.95, 0.05, 16, { rx: Math.PI / 2 });
    b.box('brick', 1.8, 0.75, 0.1, 0, 2.2, 0.02);
    b.box('planks', 0.6, 0.5, 0.05, 0, 3.15, 0.02);
    b.box('timber', 0.08, 0.08, 0.7, 0, 3.6, 0.35);
    b.box('rope', 0.015, 0.8, 0.015, 0, 3.2, 0.65);
  });
  for (const side of ['left', 'right'] as const)
    onSide(b, side, W, D, 0, cz, () => {
      for (const x of [-1.5, 0, 1.5]) windowAt(b, x, 1.9, { w: 0.4, h: 0.4, frame: 'stoneLight', sill: 'stoneLight', shutters: 'planks' });
    });
  crate(b, -1.2, 2.5);
  crate(b, -1.2, 2.5, 0.28, 0.32, 0.3);
  crate(b, -0.8, 2.7, 0.3, 0, 0.5);
  barrel(b, 1.2, 2.5);
  barrel(b, 1.45, 2.75);
  barrel(b, 1.0, 2.8, 0, 0.15);
}

// --------------------------------------------------------------------- Market
export function marketStall(b: ModelBuilder, x: number, z: number, ry: number, cloth: 'clothRed' | 'clothGreen', goods: number) {
  b.at(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) {
      b.block('timber', 0.07, 1.35, 0.07, sx * 0.55, 0, 0.35);
      b.block('timber', 0.07, 1.55, 0.07, sx * 0.55, 0, -0.35);
    }
    b.block('planks', 1.2, 0.08, 0.7, 0, 0.7, 0);
    b.block('planks', 1.1, 0.6, 0.05, 0, 0.1, 0.32);
    b.box(cloth, 1.35, 0.03, 0.95, 0, 1.47, 0.02, { rx: 0.25, uv: 'local' });
    // goods
    const r = (i: number) => ((Math.sin(i * 12.9898 + goods) * 43758.5453) % 1 + 1) % 1;
    for (let i = 0; i < 6; i++) {
      const gx = -0.4 + (i % 3) * 0.4;
      const gz = -0.15 + Math.floor(i / 3) * 0.28;
      const kind = Math.floor(r(i) * 4);
      if (kind === 0) b.cyl('hay', 0.12, 0.1, 0.12, gx, 0.81, gz, 10);
      else if (kind === 1) crate(b, gx, gz, 0.2, 0.74);
      else if (kind === 2) b.sphere('leaves', 0.09, gx, 0.84, gz, { seg: 8 });
      else b.sphere('cloth', 0.07, gx, 0.82, gz, { seg: 8 });
    }
  });
}

export function market(b: ModelBuilder) {
  b.block('flagstone', 5.9, 0.4, 5.9, 0, -0.32, 0);
  b.block('stone', 6.0, 0.5, 6.0, 0, -0.5, 0);
  marketStall(b, -1.7, -1.9, 0, 'clothRed', 1);
  marketStall(b, 0.0, -1.9, 0, 'clothGreen', 2);
  marketStall(b, 1.7, -1.9, 0, 'clothRed', 3);
  marketStall(b, -2.0, 1.2, Math.PI / 2, 'clothGreen', 4);
  marketStall(b, 2.0, 1.2, -Math.PI / 2, 'clothRed', 5);
  // market cross
  b.block('stone', 0.9, 0.2, 0.9, 0, 0.08, 0.5);
  b.block('stone', 0.6, 0.2, 0.6, 0, 0.28, 0.5);
  b.cyl('stoneLight', 0.1, 0.13, 1.8, 0, 1.38, 0.5, 8);
  b.box('stoneLight', 0.5, 0.1, 0.1, 0, 2.05, 0.5);
  b.sphere('gold', 0.1, 0, 2.35, 0.5, { seg: 8 });
  for (const [x, z] of [[-1.0, 2.3], [1.2, 2.4], [0.5, 2.6]]) crate(b, x, z, 0.3, 0, x);
  barrel(b, -0.4, 2.5);
}

// --------------------------------------------------------------------- Bakery
export function bakery(b: ModelBuilder) {
  const W = 2.6, D = 2.4, cz = -0.5, cx = -0.3;
  foundation(b, W + 0.16, D + 0.16, 0.25, cx, cz);
  b.block('stone', W, 0.6, D, cx, 0.25, cz);
  b.block('plasterWarm', W, 1.2, D, cx, 0.85, cz);
  for (const s of ['front', 'back'] as const) onSide(b, s, W, D, cx, cz, () => halfTimber(b, W, 0.85, 1.2, { spacing: 0.85, braces: true }));
  for (const s of ['left', 'right'] as const) onSide(b, s, W, D, cx, cz, () => halfTimber(b, D, 0.85, 1.2, { spacing: 0.8, braces: false }));
  gableRoof(b, { w: W, d: D, y: 2.05, rise: 1.3, over: 0.3, mat: 'roofRed', gable: 'plasterWarm', gableTimber: true, x: cx, z: cz });
  onSide(b, 'front', W, D, cx, cz, () => {
    doorAt(b, -0.6, { h: 1.1, frame: 'timber' }, 0.25);
    // shop window with counter
    windowAt(b, 0.45, 1.15, { w: 0.85, h: 0.6, frame: 'timber', sill: 'planks' });
    b.box('clothRed', 1.1, 0.03, 0.5, 0.45, 1.75, 0.22, { rx: 0.35, uv: 'local' });
    // hanging bread sign
    b.box('iron', 0.04, 0.04, 0.45, 1.1, 1.85, 0.22);
    b.cyl('planks', 0.16, 0.16, 0.04, 1.1, 1.62, 0.42, 14, { rx: Math.PI / 2 });
  });
  // big masonry oven on the side
  const ox = 1.55, oz = -0.4;
  b.block('stone', 1.0, 0.6, 1.3, ox, 0, oz);
  b.sphere('brick', 0.6, ox, 0.6, oz, { half: true, seg: 14 });
  b.box('iron', 0.3, 0.25, 0.04, ox + 0.4, 0.8, oz + 0.45, { ry: 0.6 });
  chimney(b, ox, oz - 0.45, 0.6, 3.2, 'brick', 0.36);
  chimney(b, cx - 0.8, cz - 0.4, 2.05, 3.4, 'brick', 0.36);
  // flour sacks & wood
  for (let i = 0; i < 3; i++) b.sphere('plaster', 0.17, -1.6 + i * 0.3, 0.17, 1.15, { seg: 8, sy: 1.3 });
  logPile(b, 1.5, 1.2, 3, 0.8, 0.09, 0);
}

// ------------------------------------------------------------------- Workshop
export function workshop(b: ModelBuilder) {
  const W = 2.8, D = 2.2, cz = -0.6;
  foundation(b, W + 0.16, D + 0.16, 0.25, 0, cz);
  b.block('brickDark', W, 1.9, D, 0, 0.25, cz);
  const eave = 2.15;
  gableRoof(b, { w: W, d: D, y: eave, rise: 1.1, over: 0.3, mat: 'slate', gable: 'brickDark', z: cz });
  chimney(b, 1.0, cz - 0.3, 0.25, eave + 1.9, 'brick', 0.6);
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, -0.7, { w: 0.9, h: 1.3, double: true, arch: true }, 0.25);
    windowAt(b, 0.75, 1.35, { w: 0.6, h: 0.65, frame: 'stoneLight', lintel: 'stoneLight' });
  });
  onSide(b, 'right', W, D, 0, cz, () => windowAt(b, 0, 1.35, { w: 0.5, h: 0.6, frame: 'stoneLight' }));
  // lean-to forge
  b.block('timber', 0.12, 1.4, 0.12, 0.2, 0, 1.4);
  b.block('timber', 0.12, 1.4, 0.12, 1.3, 0, 1.4);
  b.box('roofBrown', 1.5, 0.06, 1.1, 0.75, 1.55, 0.95, { rx: 0.3, uv: 'local' });
  b.block('stone', 0.6, 0.6, 0.5, 1.0, 0, 0.9);
  b.block('iron', 0.35, 0.12, 0.15, 0.4, 0.5, 1.0);
  b.cyl('timber', 0.13, 0.15, 0.5, 0.4, 0.25, 1.0, 10);
  b.box('lampGlow', 0.4, 0.05, 0.3, 1.0, 0.61, 0.9);
  // stone blocks & materials
  for (let i = 0; i < 4; i++) b.block('stoneLight', 0.45, 0.3, 0.35, -1.0 + (i % 2) * 0.5, Math.floor(i / 2) * 0.31, 1.25);
  barrel(b, -1.5, 0.7);
}

// --------------------------------------------------------------------- School
export function school(b: ModelBuilder, level: number) {
  const W = 5.0, D = 2.8, cz = -0.4, H = 3.0;
  foundation(b, W + 0.2, D + 0.2, 0.35, 0, cz, 'stone');
  b.block('stoneLight', W, H, D, 0, 0.35, cz);
  b.block('stone', W + 0.1, 0.1, D + 0.1, 0, 1.85, cz);
  const eave = 0.35 + H;
  gableRoof(b, { w: W, d: D, y: eave, rise: 1.4, over: 0.3, mat: 'slate', gable: 'stoneLight', z: cz });
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, 0, { w: 0.8, h: 1.3, arch: true, double: true }, 0.35);
    for (const x of [-1.9, -1.0, 1.0, 1.9]) windowAt(b, x, 1.15, { w: 0.45, h: 0.8, frame: 'stone', arch: true });
    for (const x of [-1.9, -1.0, 0, 1.0, 1.9]) windowAt(b, x, 2.6, { w: 0.45, h: 0.7, frame: 'stone' });
    b.block('stone', 1.4, 0.12, 0.6, 0, 0.23, 0.3);
  });
  onSide(b, 'back', W, D, 0, cz, () => {
    for (const x of [-1.6, 0, 1.6]) {
      windowAt(b, x, 1.15, { w: 0.45, h: 0.8, frame: 'stone' });
      windowAt(b, x, 2.6, { w: 0.45, h: 0.7, frame: 'stone' });
    }
  });
  for (const s of ['left', 'right'] as const) onSide(b, s, W, D, 0, cz, () => windowAt(b, 0, 2.6, { w: 0.4, h: 0.7, frame: 'stone' }));
  chimney(b, -2.0, cz - 0.4, eave, eave + 1.5, 'stone', 0.4);
  // bell turret on the ridge
  const ty = eave + 1.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.block('timber', 0.08, 0.75, 0.08, sx * 0.3, ty - 0.2, cz + sz * 0.3);
  b.sphere('gold', 0.16, 0, ty + 0.3, cz, { seg: 10, sy: 1.1 });
  hipRoof(b, { w: 0.7, d: 0.7, y: ty + 0.55, rise: 0.75, over: 0.1, mat: 'slate', z: cz });
  b.cyl('iron', 0.02, 0.02, 0.5, 0, ty + 1.5, cz, 6);
  // schoolyard
  b.block('flagstone', 4.0, 0.05, 1.2, 0, 0, 1.35);
  fenceLine(b, -2.9, 1.95, -0.8, 1.95, 0.45);
  fenceLine(b, 0.8, 1.95, 2.9, 1.95, 0.45);
  if (level >= 2) flagPole(b, 2.5, 0, 1.4, 2.5, 'cloth');
  if (level >= 3) flagPole(b, -2.5, 0, 1.4, 2.5, 'cloth');
}

// ------------------------------------------------------------------- Windmill
export function windmill(b: ModelBuilder) {
  foundation(b, 2.4, 2.4, 0.2, 0, 0);
  b.cyl('stoneLight', 0.95, 1.2, 4.2, 0, 0.2 + 2.1, 0, 16);
  b.cyl('stone', 1.25, 1.25, 0.2, 0, 0.3, 0, 16);
  b.cone('roofBrown', 1.15, 1.6, 0, 4.4, 0, 16);
  // door and windows follow the tapering wall (r = 1.2 at the base, 0.95 at the top)
  const rAt = (y: number) => 1.2 - ((y - 0.2) / 4.2) * 0.25 + 0.02;
  b.at(0, 0, rAt(0.8), 0, () => doorAt(b, 0, { w: 0.6, h: 1.1, arch: true }, 0.2));
  b.at(0, 0, rAt(2.5), 0, () => windowAt(b, 0, 2.5, { w: 0.3, h: 0.45, frame: 'stone' }));
  b.at(rAt(2.7), 0, 0, Math.PI / 2, () => windowAt(b, 0, 2.7, { w: 0.3, h: 0.45, frame: 'stone' }));
  b.at(-rAt(3.5), 0, 0, -Math.PI / 2, () => windowAt(b, 0, 3.5, { w: 0.3, h: 0.45, frame: 'stone' }));
  // cap & sails (animated child)
  b.cyl('timber', 0.12, 0.12, 0.8, 0, 4.7, 0.95, 10, { rx: Math.PI / 2 });
  b.child(
    'sails',
    0,
    4.7,
    1.35,
    (s) => {
      s.cyl('timber', 0.16, 0.16, 0.2, 0, 0, 0, 10, { rx: Math.PI / 2 });
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        s.push(new THREE.Matrix4().makeRotationZ(a));
        s.box('timber', 0.09, 3.0, 0.07, 0, 1.55, 0);
        s.box('sail', 0.6, 2.5, 0.02, 0.35, 1.8, 0.03);
        for (let k = 0; k < 6; k++) s.box('timber', 0.7, 0.03, 0.03, 0.35, 0.65 + k * 0.45, 0.05);
        s.pop();
      }
    },
    { axis: 'z', speed: 0.9 },
  );
  for (let i = 0; i < 3; i++) b.sphere('plaster', 0.18, -1.0 + i * 0.32, 0.18, 1.3, { seg: 8, sy: 1.3 });
}

// ----------------------------------------------------------------------- Port
export function port(b: ModelBuilder) {
  const S = 5.9;
  // deck on stilts
  b.block('planks', S, 0.16, S, 0, -0.16, 0);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) b.cyl('timber', 0.11, 0.12, 4.5, -2.7 + i * 1.8, -2.4, -2.7 + j * 1.8, 8);
  b.box('timber', S, 0.14, 0.18, 0, -0.2, S / 2);
  b.box('timber', S, 0.14, 0.18, 0, -0.2, -S / 2);
  // pier extension
  b.block('planks', 1.4, 0.14, 3.0, 1.5, -0.14, 4.4);
  for (const z of [3.4, 4.6, 5.7]) for (const x of [0.85, 2.15]) b.cyl('timber', 0.1, 0.11, 4.4, x, -2.3, z, 8);
  for (const z of [3.5, 5.7]) for (const x of [0.85, 2.15]) b.cyl('timber', 0.09, 0.1, 0.5, x, 0.25, z, 8);
  // harbour master's storehouse
  const hx = -1.4, hz = -1.2;
  b.block('stone', 2.6, 0.6, 2.4, hx, 0, hz);
  b.block('planks', 2.6, 1.3, 2.4, hx, 0.6, hz);
  onSide(b, 'front', 2.6, 2.4, hx, hz, () => {
    halfTimber(b, 2.6, 0.6, 1.3, { spacing: 0.9, mid: false });
    doorAt(b, 0, { w: 0.9, h: 1.2, double: true, frame: 'timber', step: false }, 0.0);
  });
  gableRoof(b, { w: 2.6, d: 2.4, y: 1.9, rise: 1.0, over: 0.3, mat: 'roofRed', gable: 'planks', x: hx, z: hz });
  chimney(b, hx - 0.8, hz - 0.5, 1.9, 3.1, 'stone', 0.35);
  // timber crane
  const cx = 1.7, cz = -1.2;
  b.block('timber', 0.8, 0.2, 0.8, cx, 0, cz);
  b.block('timber', 0.2, 3.0, 0.2, cx, 0.2, cz);
  b.box('timber', 0.16, 0.16, 2.6, cx, 2.9, cz + 1.0, { rx: -0.35 });
  b.box('timber', 0.1, 1.6, 0.1, cx, 1.4, cz + 0.4, { rx: 0.6 });
  b.box('rope', 0.02, 1.6, 0.02, cx, 2.5, cz + 2.2);
  crate(b, cx, cz + 2.2, 0.34, 1.5);
  // cargo
  crate(b, 0.3, 1.0);
  crate(b, 0.65, 1.1, 0.3, 0, 0.4);
  crate(b, 0.45, 1.05, 0.26, 0.34, 0.2);
  barrel(b, -0.6, 1.4);
  barrel(b, -0.9, 1.6);
  barrel(b, -0.3, 1.7, 0, 0.15);
  b.cyl('rope', 0.2, 0.2, 0.1, 2.3, 0.05, 1.5, 12);
  // lantern
  b.block('timber', 0.08, 1.6, 0.08, 2.1, 0, 5.6);
  b.box('lampGlow', 0.14, 0.2, 0.14, 2.1, 1.7, 5.6);
  b.lamps.push(new THREE.Vector3(2.1, 1.7, 5.6));
}

// --------------------------------------------------------------------- Castle
export function castle(b: ModelBuilder, level: number) {
  const S = 7.4;
  foundation(b, S + 0.4, S + 0.4, 0.4, 0, 0, 'stone');
  b.block('flagstone', S - 0.6, 0.05, S - 0.6, 0, 0.4, 0);
  // curtain walls
  const wallH = 2.6, t = 0.5;
  for (const [x, z, w, d] of [
    [0, -S / 2 + t / 2, S, t],
    [-S / 2 + t / 2, 0, t, S],
    [S / 2 - t / 2, 0, t, S],
  ] as const) {
    b.block('stone', w, wallH, d, x, 0.4, z);
  }
  // front wall with gate gap
  b.block('stone', S / 2 - 0.9, wallH, t, -S / 4 - 0.45, 0.4, S / 2 - t / 2);
  b.block('stone', S / 2 - 0.9, wallH, t, S / 4 + 0.45, 0.4, S / 2 - t / 2);
  battlements(b, S, 0.4 + wallH, -S / 2 + t / 2, t + 0.04, 'stone');
  battlements(b, S, 0.4 + wallH, S / 2 - t / 2, t + 0.04, 'stone');
  battlements(b, S, 0.4 + wallH, 0, t + 0.04, 'stone', Math.PI / 2, -S / 2 + t / 2);
  battlements(b, S, 0.4 + wallH, 0, t + 0.04, 'stone', Math.PI / 2, S / 2 - t / 2);
  // gatehouse
  for (const sx of [-1, 1]) b.block('stone', 0.7, 3.6, 1.0, sx * 1.05, 0.4, S / 2 - 0.3);
  b.block('stone', 2.8, 1.0, 1.0, 0, 3.0, S / 2 - 0.3);
  battlements(b, 2.8, 4.0, S / 2 - 0.3, 1.04);
  b.cyl('stoneLight', 0.7, 0.7, 1.02, 0, 2.6, S / 2 - 0.3, 14, { rx: Math.PI / 2 });
  for (let i = 0; i < 6; i++) b.box('iron', 0.04, 2.2, 0.05, -0.55 + i * 0.22, 1.5, S / 2 + 0.22);
  for (let i = 0; i < 5; i++) b.box('iron', 1.2, 0.04, 0.05, 0, 0.7 + i * 0.45, S / 2 + 0.22);
  // corner towers
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * (S / 2 - 0.3), z = sz * (S / 2 - 0.3);
      b.cyl('stone', 0.85, 0.95, 4.2, x, 0.4 + 2.1, z, 16);
      b.cyl('stoneLight', 1.0, 1.0, 0.25, x, 4.6, z, 16);
      b.cone('slate', 1.1, 2.0, x, 4.72, z, 16);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        b.at(x + Math.cos(a) * 0.9, 0, z + Math.sin(a) * 0.9, -a + Math.PI / 2, () => windowAt(b, 0, 2.8, { w: 0.14, h: 0.5, frame: 'stone', sill: false }));
      }
      flagPole(b, x, 6.7, z, 0.9, 'cloth');
    }
  // keep
  const K = 3.2, kh = 6.0 + (level >= 2 ? 1.5 : 0), kz = -0.8;
  b.block('stoneLight', K, kh, K, 0, 0.4, kz);
  for (let i = 0; i < Math.floor(kh / 0.6); i++)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.box('stone', 0.3 + (i % 2) * 0.14, 0.3, 0.3 + ((i + 1) % 2) * 0.14, sx * (K / 2 - 0.1), 0.6 + i * 0.6, kz + sz * (K / 2 - 0.1));
  b.block('stone', K + 0.3, 0.3, K + 0.3, 0, 0.4 + kh, kz);
  for (const s of [0, 1, 2, 3]) battlements(b, K + 0.3, 0.7 + kh, (K + 0.3) / 2 - 0.12, 0.24, 'stone', (s * Math.PI) / 2, 0);
  for (const side of ['front', 'back', 'left', 'right'] as const)
    onSide(b, side, K, K, 0, kz, () => {
      windowAt(b, -0.7, 3.0, { w: 0.3, h: 0.75, frame: 'stone', arch: true });
      windowAt(b, 0.7, 3.0, { w: 0.3, h: 0.75, frame: 'stone', arch: true });
      windowAt(b, 0, kh - 1.0, { w: 0.35, h: 0.8, frame: 'stone', arch: true });
    });
  onSide(b, 'front', K, K, 0, kz, () => doorAt(b, 0, { w: 0.9, h: 1.5, arch: true, double: true }, 0.4));
  // keep turret
  b.cyl('stone', 0.5, 0.5, 1.8, K / 2 - 0.3, kh + 1.3, kz - K / 2 + 0.3, 12);
  b.cone('slate', 0.65, 1.4, K / 2 - 0.3, kh + 2.2, kz - K / 2 + 0.3, 12);
  flagPole(b, -0.5, kh + 0.7, kz, 2.2, 'cloth');
  // courtyard details
  b.block('timber', 1.6, 0.8, 0.6, -2.2, 0.4, 1.8);
  barrel(b, 2.3, 2.0, 0.4);
  barrel(b, 2.0, 2.3, 0.4);
  crate(b, -2.5, 0.8, 0.34, 0.4);
}

// -------------------------------------------------------- streets and decor
export function road(b: ModelBuilder) {
  b.block('cobble', 1.98, 0.6, 1.98, 0, -0.55, 0);
}

export function plaza(b: ModelBuilder) {
  b.block('flagstone', 3.98, 0.6, 3.98, 0, -0.55, 0);
  b.block('stone', 4.0, 0.08, 0.14, 0, -0.02, 1.93);
  b.block('stone', 4.0, 0.08, 0.14, 0, -0.02, -1.93);
  b.block('stone', 0.14, 0.08, 4.0, 1.93, -0.02, 0);
  b.block('stone', 0.14, 0.08, 4.0, -1.93, -0.02, 0);
}

export function well(b: ModelBuilder) {
  b.block('cobble', 1.9, 0.4, 1.9, 0, -0.35, 0);
  b.cyl('stone', 0.55, 0.6, 0.75, 0, 0.375, 0, 16);
  b.cyl('water', 0.44, 0.44, 0.02, 0, 0.6, 0, 16);
  b.cyl('stoneLight', 0.6, 0.6, 0.08, 0, 0.78, 0, 16);
  for (const sx of [-1, 1]) b.block('timber', 0.1, 1.5, 0.1, sx * 0.5, 0.7, 0);
  b.cyl('timber', 0.06, 0.06, 1.1, 0, 1.75, 0, 8, { rz: Math.PI / 2 });
  b.box('rope', 0.02, 0.7, 0.02, 0, 1.4, 0);
  b.cyl('planks', 0.1, 0.08, 0.16, 0, 1.0, 0, 10);
  gableRoof(b, { w: 1.2, d: 1.0, y: 2.0, rise: 0.45, over: 0.12, mat: 'roofRed', gable: 'planks' });
}

export function lantern(b: ModelBuilder) {
  b.block('stone', 0.32, 0.18, 0.32, 0, 0, 0);
  b.cyl('iron', 0.04, 0.05, 2.0, 0, 1.15, 0, 8);
  b.box('iron', 0.45, 0.04, 0.04, 0.18, 2.05, 0);
  b.box('lampGlow', 0.16, 0.22, 0.16, 0.36, 1.85, 0);
  b.cone('iron', 0.15, 0.16, 0.36, 1.96, 0, 4, Math.PI / 4);
  b.lamps.push(new THREE.Vector3(0.36, 1.85, 0));
}

export function fence(b: ModelBuilder) {
  fenceLine(b, -1.0, 0, 1.0, 0, 0.6);
}

export function stall(b: ModelBuilder, variant: number) {
  marketStall(b, 0, 0, 0, variant % 2 ? 'clothRed' : 'clothGreen', variant);
}

export function fountain(b: ModelBuilder) {
  b.block('flagstone', 3.98, 0.5, 3.98, 0, -0.45, 0);
  const g = new THREE.CylinderGeometry(1.55, 1.6, 0.55, 8);
  b.add('stoneLight', g, new THREE.Matrix4().setPosition(0, 0.27, 0), 'world');
  b.cyl('water', 1.4, 1.4, 0.04, 0, 0.47, 0, 8, { ry: 0 });
  b.cyl('stone', 0.22, 0.3, 1.3, 0, 0.9, 0, 10);
  b.cyl('stoneLight', 0.7, 0.35, 0.25, 0, 1.6, 0, 14);
  b.cyl('water', 0.6, 0.6, 0.03, 0, 1.72, 0, 14);
  b.cyl('stone', 0.1, 0.14, 0.5, 0, 1.95, 0, 8);
  b.sphere('stoneLight', 0.15, 0, 2.25, 0, { seg: 10 });
  // water streams
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    b.box('water', 0.05, 1.1, 0.05, Math.cos(a) * 0.68, 1.15, Math.sin(a) * 0.68);
  }
}

// ---------------------------------------------------------------- Stone bridge
export function bridge(b: ModelBuilder) {
  const L = 10, W = 1.9, top = 0.3, R = 2.7, cy = -2.5;
  // side profile with an arch, extruded across the width
  const shape = new THREE.Shape();
  shape.moveTo(-L / 2, -2.8);
  shape.lineTo(L / 2, -2.8);
  shape.lineTo(L / 2, top);
  shape.lineTo(-L / 2, top);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(R, -2.5);
  hole.absarc(0, cy, R, 0, Math.PI, false);
  hole.closePath();
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false, curveSegments: 18 });
  g.translate(0, 0, -W / 2);
  g.rotateY(Math.PI / 2);
  b.add('stone', g, undefined, 'world');
  // voussoirs (arch ring)
  for (let i = 1; i < 14; i++) {
    const a = (i / 14) * Math.PI;
    for (const sx of [-1, 1]) b.box('stoneLight', 0.12, 0.34, 0.5, sx * (W / 2 + 0.03), cy + Math.sin(a) * (R + 0.15), Math.cos(a) * (R + 0.15), { rx: -a + Math.PI / 2, uv: 'local' });
  }
  b.block('cobble', W - 0.1, 0.08, L, 0, top, 0);
  for (const sx of [-1, 1]) {
    b.block('stone', 0.2, 0.42, L, sx * (W / 2 - 0.1), top, 0);
    b.block('stoneLight', 0.26, 0.08, L + 0.05, sx * (W / 2 - 0.1), top + 0.42, 0);
  }
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.block('stoneLight', 0.3, 0.7, 0.3, sx * (W / 2 - 0.1), top, sz * (L / 2 - 0.15));
}
