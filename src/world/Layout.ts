import type { Ctx, Opening } from './Structures';
import { wall } from './Structures';

export type Side = 'n' | 's' | 'w' | 'e';

/** Window opening helper. */
export const win = (from: number, width: number, floorY: number, sill = 0.9, h = 1.5, glass = false): Opening => ({
  from, to: from + width, bottom: floorY + sill, top: floorY + sill + h, kind: 'window', glass,
});
export const door = (from: number, width: number, floorY: number, h = 2.15): Opening => ({
  from, to: from + width, bottom: floorY, top: floorY + h, kind: 'door',
});
/** Door nailed shut with breakable planks. */
export const boardedDoor = (from: number, width: number, floorY: number, h = 2.15): Opening => ({ ...door(from, width, floorY, h), boarded: true });
/** Bricked-up doorway: solid until a rocket, C4 or grenades blow it open. */
export const breach = (from: number, width: number, floorY: number, h = 2.2): Opening => ({ from, to: from + width, bottom: floorY, top: floorY + h, kind: 'hole', breach: true });
export const hole = (from: number, to: number, bottom: number, top: number): Opening => ({ from, to, bottom, top, kind: 'hole' });

/** Four exterior walls of a rectangular building storey. */
export function exteriorWalls(
  ctx: Ctx,
  b: { x0: number; z0: number; x1: number; z1: number },
  y0: number,
  y1: number,
  t: number,
  outMat: string,
  inMat: string | undefined,
  ops: Partial<Record<Side, Opening[]>>,
  frameMat?: string,
) {
  wall(ctx, { axis: 'x', a0: b.x0, a1: b.x1, c: b.z0 + t / 2, y0, y1, t, outMat, inMat, outSide: -1, openings: ops.n, frameMat });
  wall(ctx, { axis: 'x', a0: b.x0, a1: b.x1, c: b.z1 - t / 2, y0, y1, t, outMat, inMat, outSide: 1, openings: ops.s, frameMat });
  wall(ctx, { axis: 'z', a0: b.z0 + t, a1: b.z1 - t, c: b.x0 + t / 2, y0, y1, t, outMat, inMat, outSide: -1, openings: ops.w, frameMat });
  wall(ctx, { axis: 'z', a0: b.z0 + t, a1: b.z1 - t, c: b.x1 - t / 2, y0, y1, t, outMat, inMat, outSide: 1, openings: ops.e, frameMat });
}

/** Interior partition wall with door openings ([from,to] ranges). */
export function partition(ctx: Ctx, axis: 'x' | 'z', a0: number, a1: number, c: number, y0: number, y1: number, doors: [number, number][] = [], m = 'plaster', t = 0.14) {
  wall(ctx, {
    axis, a0, a1, c, y0, y1, t, outMat: m,
    openings: doors.map(([f, to]) => ({ from: f, to, bottom: y0, top: Math.min(y1, y0 + 2.15), kind: 'door' as const })),
  });
}
