import { CELL, heightAt, slopeAt, worldToCell } from '../terrain/heightmap';
import { fbm, rng } from '../terrain/noise';

export interface TreeSpot {
  x: number;
  z: number;
  y: number;
  scale: number;
  rot: number;
  kind: 'oak' | 'pine' | 'birch';
  cell: number;
}
export interface RockSpot {
  x: number;
  z: number;
  y: number;
  scale: number;
  rotY: number;
  tilt: number;
  cell: number;
}
export interface BushSpot {
  x: number;
  z: number;
  y: number;
  scale: number;
  rot: number;
  cell: number;
}

export const cellKey = (gx: number, gz: number) => `${gx},${gz}`;
const cellId = (x: number, z: number) => (worldToCell(x) + 500) * 2000 + (worldToCell(z) + 500);
export const cellIdOf = (gx: number, gz: number) => (gx + 500) * 2000 + (gz + 500);

function generate() {
  const r = rng(1337);
  const trees: TreeSpot[] = [];
  const rocks: RockSpot[] = [];
  const bushes: BushSpot[] = [];
  const blockedCells = new Set<number>();

  // Forests: density from low-frequency noise.
  for (let i = 0; i < 9000; i++) {
    const x = (r() - 0.5) * 200;
    const z = (r() - 0.5) * 200;
    const h = heightAt(x, z);
    if (h < 1.1) continue;
    const s = slopeAt(x, z);
    if (s > 0.9) continue;
    const centre = Math.hypot(x, z);
    if (centre < 13) continue; // keep the valley clear for the starting town
    const forest = fbm(x * 0.045 + 7, z * 0.045 - 3, 3, 77);
    const density = forest + (centre > 30 ? 0.12 : 0) + (h > 6 ? 0.1 : 0);
    if (density < 0.08 || r() > density * 1.6) continue;
    const kind: TreeSpot['kind'] = h > 5.5 || (forest > 0.35 && r() < 0.6) ? 'pine' : r() < 0.18 ? 'birch' : 'oak';
    trees.push({ x, z, y: h, scale: 0.75 + r() * 0.6, rot: r() * Math.PI * 2, kind, cell: cellId(x, z) });
    if (trees.length > 1400) break;
  }

  // Rocks on steep or high ground and scattered on beaches.
  for (let i = 0; i < 4000 && rocks.length < 160; i++) {
    const x = (r() - 0.5) * 200;
    const z = (r() - 0.5) * 200;
    const h = heightAt(x, z);
    if (h < -0.6) continue;
    const s = slopeAt(x, z);
    const centre = Math.hypot(x, z);
    if (centre < 16) continue;
    const want = s > 0.55 || h > 7 || (h < 0.9 && r() < 0.08);
    if (!want || r() > 0.5) continue;
    const scale = h < 0.9 ? 0.4 + r() * 0.7 : 0.6 + r() * 1.6;
    rocks.push({ x, z, y: h - scale * 0.25, scale, rotY: r() * Math.PI * 2, tilt: (r() - 0.5) * 0.5, cell: cellId(x, z) });
    if (scale > 0.9) blockedCells.add(cellId(x, z));
  }

  // Bushes and undergrowth.
  for (let i = 0; i < 5000 && bushes.length < 900; i++) {
    const x = (r() - 0.5) * 200;
    const z = (r() - 0.5) * 200;
    const h = heightAt(x, z);
    if (h < 1.0 || slopeAt(x, z) > 0.8) continue;
    if (Math.hypot(x, z) < 9) continue;
    if (fbm(x * 0.05, z * 0.05, 2, 99) < -0.05) continue;
    bushes.push({ x, z, y: h, scale: 0.4 + r() * 0.6, rot: r() * 6.28, cell: cellId(x, z) });
  }
  return { trees, rocks, bushes, blockedCells };
}

export const NATURE = generate();
export const CELL_SIZE = CELL;
