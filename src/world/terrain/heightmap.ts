import { fbm } from './noise';

/** World units per grid cell. */
export const CELL = 2;
/** Half size of the playable / rendered terrain square in world units. */
export const WORLD_HALF = 110;
export const SEA_LEVEL = 0;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function islandMask(x: number, z: number, cx: number, cz: number, radius: number, seed: number) {
  const dx = x - cx;
  const dz = z - cz;
  const coast = radius * (1 + 0.16 * fbm(x * 0.035, z * 0.035, 3, seed));
  const d = Math.sqrt(dx * dx + dz * dz) / coast;
  return 1 - smooth(0.72, 1.0, d);
}

/** A small river flowing from a pond west of the valley to the sea. */
export const RIVER: [number, number][] = [
  [-13, 19],
  [-20, 23],
  [-28, 26],
  [-36, 31],
  [-44, 37],
  [-52, 43],
  [-62, 50],
];

function riverDistance(x: number, z: number): number {
  let best = Math.hypot(x - RIVER[0][0], z - RIVER[0][1]) - 1.6; // pond
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i];
    const [bx, bz] = RIVER[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

/** Raw terrain height in world units. Sea level is 0. */
export function heightAt(x: number, z: number): number {
  const h = baseHeightAt(x, z);
  const d = riverDistance(x, z) + fbm(x * 0.2, z * 0.2, 2, 31) * 0.5;
  if (d > 6) return h;
  const bed = -1.1;
  const t = smooth(0.6, 4.2, d);
  return Math.min(h, bed + (h - bed) * t);
}

function baseHeightAt(x: number, z: number): number {
  const m1 = islandMask(x, z, 0, 0, 50, 3);
  const m2 = islandMask(x, z, 78, 14, 23, 9);
  const mask = Math.max(m1, m2);

  const gentle = fbm(x * 0.03, z * 0.03, 4, 5) * 0.9;
  // Highlands to the north-west and a smaller ridge to the south-east.
  const nw = Math.max(0, 1 - Math.hypot(x + 30, z + 28) / 24);
  const se = Math.max(0, 1 - Math.hypot(x - 27, z - 30) / 15);
  const isle = Math.max(0, 1 - Math.hypot(x - 86, z - 6) / 10);
  const ridged = 1 - Math.abs(fbm(x * 0.06, z * 0.06, 4, 11));
  const hills = Math.pow(nw, 1.4) * (9 + 6 * ridged) + Math.pow(se, 1.6) * (4 + 3 * ridged) + Math.pow(isle, 1.5) * 4;

  // Keep the central valley flat-ish for building.
  const centre = 1 - smooth(8, 26, Math.hypot(x, z));
  const land = 1.6 + gentle * (1 - centre * 0.6) + hills;
  const seabed = -7 + fbm(x * 0.02, z * 0.02, 2, 21) * 2;
  return seabed + (land - seabed) * Math.pow(mask, 0.8);
}

export function slopeAt(x: number, z: number): number {
  const e = 0.6;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.sqrt(dx * dx + dz * dz) / (2 * e);
}

export interface CellInfo {
  min: number;
  max: number;
  avg: number;
}

const cellCache = new Map<number, CellInfo>();
const key = (gx: number, gz: number) => (gx + 1000) * 4000 + (gz + 1000);

export function cellInfo(gx: number, gz: number): CellInfo {
  const k = key(gx, gz);
  let c = cellCache.get(k);
  if (c) return c;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (let i = 0; i <= 2; i++) {
    for (let j = 0; j <= 2; j++) {
      const h = heightAt(gx * CELL + (i * CELL) / 2, gz * CELL + (j * CELL) / 2);
      min = Math.min(min, h);
      max = Math.max(max, h);
      sum += h;
    }
  }
  c = { min, max, avg: sum / 9 };
  cellCache.set(k, c);
  return c;
}

export const cellCenter = (g: number) => g * CELL + CELL / 2;
export const worldToCell = (v: number) => Math.floor(v / CELL);
