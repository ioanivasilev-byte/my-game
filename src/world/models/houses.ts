import { ModelBuilder } from './builder';
import { barrel, chimney, doorAt, fenceLine, foundation, gableRoof, halfTimber, hipRoof, logPile, onSide, windowAt } from './parts';

/** Small stone farmhouse with red clay tiles. */
export function stoneCottage(b: ModelBuilder) {
  const W = 3.0, D = 2.5, H = 1.55, cz = -0.25;
  foundation(b, W + 0.16, D + 0.16, 0.22, 0, cz);
  b.block('stone', W, H, D, 0, 0.22, cz);
  const eave = 0.22 + H;
  gableRoof(b, { w: W, d: D, y: eave, rise: 1.25, over: 0.32, mat: 'roofRed', gable: 'stone', z: cz });
  chimney(b, 1.05, cz - 0.55, eave - 0.3, eave + 1.55, 'stone', 0.46);
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, -0.55, { h: 1.05, frame: 'timber' }, 0.22);
    windowAt(b, 0.65, 1.0, { w: 0.48, h: 0.55, shutters: 'planks', lintel: 'timber' });
  });
  onSide(b, 'back', W, D, 0, cz, () => windowAt(b, 0.3, 1.0, { w: 0.45, h: 0.5, shutters: 'planks', lintel: 'timber' }));
  onSide(b, 'left', W, D, 0, cz, () => windowAt(b, 0, 1.05, { w: 0.4, h: 0.48, lintel: 'timber' }));
  onSide(b, 'right', W, D, 0, cz, () => windowAt(b, -0.4, 1.05, { w: 0.4, h: 0.48, lintel: 'timber' }));
  logPile(b, 1.55, cz + 0.35, 3, 0.9, 0.09, Math.PI / 2);
  barrel(b, -1.2, 1.35);
  b.block('planks', 0.7, 0.06, 0.22, 0.65, 0.42, 1.25);
  b.block('timber', 0.06, 0.4, 0.06, 0.4, 0, 1.25);
  b.block('timber', 0.06, 0.4, 0.06, 0.9, 0, 1.25);
}

/** Brick house with exposed oak framing and dark clay tiles. */
export function brickTimberHouse(b: ModelBuilder) {
  const W = 3.1, D = 2.6, H = 1.7, cz = -0.2;
  foundation(b, W + 0.16, D + 0.16, 0.3, 0, cz);
  b.block('brick', W, H, D, 0, 0.3, cz);
  const eave = 0.3 + H;
  for (const side of ['front', 'back'] as const)
    onSide(b, side, W, D, 0, cz, () => halfTimber(b, W, 0.3, H, { spacing: 1.0, braces: false }));
  for (const side of ['left', 'right'] as const)
    onSide(b, side, W, D, 0, cz, () => halfTimber(b, D, 0.3, H, { spacing: 1.3, braces: true }));
  gableRoof(b, { w: W, d: D, y: eave, rise: 1.45, over: 0.3, mat: 'roofBrown', gable: 'plaster', gableTimber: true, z: cz });
  chimney(b, -0.55, cz - 0.15, eave, eave + 1.75, 'brickDark');
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, 0.52, { h: 1.1, frame: 'timber', step: true }, 0.3);
    windowAt(b, -0.52, 1.25, { w: 0.5, h: 0.62, frame: 'timber', box: true });
  });
  onSide(b, 'back', W, D, 0, cz, () => {
    windowAt(b, -0.52, 1.25, { w: 0.5, h: 0.62 });
    windowAt(b, 0.52, 1.25, { w: 0.5, h: 0.62 });
  });
  onSide(b, 'right', W, D, 0, cz, () => windowAt(b, 0, 1.25, { w: 0.45, h: 0.55 }));
  barrel(b, 1.3, 1.3);
  barrel(b, 1.0, 1.45, 0, 0.14);
}

/** Lime-plastered house on a rubble-stone base, ridge running front to back. */
export function plasterHouse(b: ModelBuilder) {
  const W = 2.7, D = 3.0, cz = -0.15;
  foundation(b, W + 0.2, D + 0.2, 0.15, 0, cz);
  b.block('stone', W + 0.04, 0.75, D + 0.04, 0, 0.15, cz);
  b.block('plasterWarm', W, 1.05, D, 0, 0.9, cz);
  const eave = 1.95;
  gableRoof(b, { w: W, d: D, y: eave, rise: 1.3, over: 0.35, mat: 'roofRed', gable: 'plasterWarm', along: 'z', z: cz });
  chimney(b, 0.7, cz - 0.9, eave - 0.2, eave + 1.2, 'stone', 0.4);
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, 0, { h: 1.1, arch: true, frame: 'stoneLight' }, 0.15);
    windowAt(b, 0, 2.55, { w: 0.42, h: 0.45, lintel: 'timber', sill: 'timber' });
    // small timber porch roof
    b.box('roofRed', 1.2, 0.06, 0.6, 0, 1.55, 0.28, { rx: 0.35, uv: 'local' });
    b.block('timber', 0.08, 1.45, 0.08, -0.5, 0, 0.5);
    b.block('timber', 0.08, 1.45, 0.08, 0.5, 0, 0.5);
  });
  for (const side of ['left', 'right'] as const)
    onSide(b, side, W, D, 0, cz, () => {
      windowAt(b, -0.75, 1.4, { w: 0.48, h: 0.55, shutters: 'planks', lintel: 'timber', box: true });
      windowAt(b, 0.75, 1.4, { w: 0.48, h: 0.55, shutters: 'planks', lintel: 'timber', box: true });
    });
  fenceLine(b, -1.9, 1.85, -0.6, 1.85, 0.45);
  fenceLine(b, 0.6, 1.85, 1.9, 1.85, 0.45);
}

/** Two-storey town house with a jettied, half-timbered upper floor. */
export function townHouse(b: ModelBuilder) {
  const W = 3.0, D = 2.6, cz = -0.25;
  foundation(b, W + 0.16, D + 0.16, 0.25, 0, cz);
  b.block('stone', W, 1.45, D, 0, 0.25, cz);
  const W2 = W + 0.3, D2 = D + 0.3, y2 = 1.7, H2 = 1.45;
  b.block('plaster', W2, H2, D2, 0, y2, cz);
  b.block('timber', W2 + 0.04, 0.14, D2 + 0.04, 0, y2 - 0.07, cz);
  for (const side of ['front', 'back'] as const)
    onSide(b, side, W2, D2, 0, cz, () => {
      halfTimber(b, W2, y2, H2, { spacing: 0.8 });
      for (let i = -1; i <= 1; i++) b.box('timber', 0.1, 0.12, 0.3, i * 1.2, y2 - 0.12, -0.12);
    });
  for (const side of ['left', 'right'] as const) onSide(b, side, W2, D2, 0, cz, () => halfTimber(b, D2, y2, H2, { spacing: 0.9 }));
  const eave = y2 + H2;
  gableRoof(b, { w: W2, d: D2, y: eave, rise: 1.75, over: 0.3, mat: 'roofRed', gable: 'plaster', gableTimber: true, z: cz });
  chimney(b, -0.95, cz - 0.5, eave, eave + 1.6, 'brick');
  chimney(b, 1.0, cz + 0.2, eave, eave + 1.8, 'brick');
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, -0.6, { h: 1.15, arch: true }, 0.25);
    windowAt(b, 0.6, 1.0, { w: 0.55, h: 0.6, frame: 'stoneLight', lintel: 'stoneLight' });
  });
  onSide(b, 'front', W2, D2, 0, cz, () => {
    windowAt(b, -0.85, 2.45, { w: 0.5, h: 0.6, box: true });
    windowAt(b, 0.85, 2.45, { w: 0.5, h: 0.6, box: true });
  });
  onSide(b, 'back', W2, D2, 0, cz, () => {
    windowAt(b, -0.6, 2.45, { w: 0.5, h: 0.6 });
    windowAt(b, 0.6, 2.45, { w: 0.5, h: 0.6 });
  });
  onSide(b, 'back', W, D, 0, cz, () => windowAt(b, 0, 1.0, { w: 0.5, h: 0.55, frame: 'stoneLight' }));
  for (const side of ['left', 'right'] as const) onSide(b, side, W2, D2, 0, cz, () => windowAt(b, 0, 2.45, { w: 0.45, h: 0.55 }));
  // hanging sign
  b.box('iron', 0.5, 0.03, 0.03, 1.55, 1.85, 1.15);
  b.box('planks', 0.34, 0.26, 0.04, 1.65, 1.65, 1.15);
}

/** Wealthy stone manor with slate hip roof and a columned portico. */
export function manor(b: ModelBuilder) {
  const W = 3.6, D = 2.5, H = 3.0, cz = -0.4;
  foundation(b, W + 0.2, D + 0.2, 0.35, 0, cz, 'stone');
  b.block('stoneLight', W, H, D, 0, 0.35, cz);
  // string course and cornice
  b.block('stone', W + 0.08, 0.1, D + 0.08, 0, 1.85, cz);
  b.block('stone', W + 0.16, 0.16, D + 0.16, 0, 0.35 + H - 0.1, cz);
  // corner quoins
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let i = 0; i < 6; i++) b.box('stone', 0.24 + (i % 2) * 0.12, 0.22, 0.24 + ((i + 1) % 2) * 0.12, sx * (W / 2 - 0.08), 0.5 + i * 0.5, cz + sz * (D / 2 - 0.08));
  const eave = 0.35 + H + 0.06;
  hipRoof(b, { w: W + 0.1, d: D + 0.1, y: eave, rise: 1.35, over: 0.28, mat: 'slate', z: cz });
  chimney(b, -1.15, cz, eave - 0.2, eave + 1.5, 'stone', 0.5);
  chimney(b, 1.15, cz, eave - 0.2, eave + 1.5, 'stone', 0.5);
  onSide(b, 'front', W, D, 0, cz, () => {
    doorAt(b, 0, { w: 0.72, h: 1.25, arch: true, double: true }, 0.35);
    for (const x of [-1.15, 1.15]) windowAt(b, x, 1.15, { w: 0.5, h: 0.78, frame: 'stone', lintel: 'stone', shutters: 'planks' });
    for (const x of [-1.15, 0, 1.15]) windowAt(b, x, 2.55, { w: 0.5, h: 0.7, frame: 'stone', arch: true });
    // portico
    for (const x of [-0.6, 0.6]) {
      b.cyl('stoneLight', 0.09, 0.11, 1.55, x, 0.35 + 0.78, 0.65, 10);
      b.block('stone', 0.26, 0.1, 0.26, x, 0.35, 0.65);
    }
    b.block('stoneLight', 1.6, 0.14, 0.9, 0, 1.9, 0.3);
    b.block('stone', 1.6, 0.14, 0.9, 0, 0.21, 0.4);
  });
  onSide(b, 'back', W, D, 0, cz, () => {
    for (const x of [-1.15, 0, 1.15]) {
      windowAt(b, x, 1.15, { w: 0.5, h: 0.75, frame: 'stone' });
      windowAt(b, x, 2.55, { w: 0.5, h: 0.7, frame: 'stone' });
    }
  });
  for (const side of ['left', 'right'] as const)
    onSide(b, side, W, D, 0, cz, () => {
      windowAt(b, 0, 1.15, { w: 0.5, h: 0.75, frame: 'stone' });
      windowAt(b, 0, 2.55, { w: 0.5, h: 0.7, frame: 'stone' });
    });
  // trimmed hedges and lanterns
  b.block('leaves', 1.0, 0.4, 0.3, -1.4, 0, 1.6);
  b.block('leaves', 1.0, 0.4, 0.3, 1.4, 0, 1.6);
  b.block('flagstone', 1.1, 0.06, 1.0, 0, 0, 1.4);
}

export const HOUSE_STYLES = [stoneCottage, brickTimberHouse, plasterHouse];
