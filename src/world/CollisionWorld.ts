import * as THREE from 'three';
import type { Surface } from '../core/types';
import type { Terrain } from './Terrain';

export interface CBox {
  id: number;
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  surface: Surface;
  enabled: boolean;
  /** Optional game object attached (breakable glass, explosive barrel...). */
  tag?: unknown;
  /** Bullets pass through (but still report the hit). */
  penetrable?: boolean;
}

export interface RayHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  box: CBox;
}

export interface MoveState {
  onGround: boolean;
  vy: number;
}

const CELL = 8;
const ORIGIN = -160;
const DIM = 40; // covers -160..160

/** Axis aligned box world with a uniform XZ grid for fast ray casts and character movement. */
export type StairStyle = 'concrete' | 'broken' | 'station' | 'steel' | 'wood' | 'cottage' | 'stone' | 'moorish';

export interface StairFlight {
  x: number;
  z: number;
  dir: 'x+' | 'x-' | 'z+' | 'z-';
  width: number;
  y0: number;
  y1: number;
  run: number;
  m: string;
  style: StairStyle;
  n: number;
  /** Lowest point the body reaches (below uneven ground). */
  base: number;
  rust: boolean;
  rails: boolean;
}

export class CollisionWorld {
  /** Every flight of stairs. */
  readonly stairs: StairFlight[] = [];
  readonly boxes: CBox[] = [];
  private cells: number[][] = [];
  private stamp: Uint32Array = new Uint32Array(1024);
  private stampId = 1;
  /** Rolling ground under the boxes (outdoor maps). */
  terrain: Terrain | null = null;
  /** Stands for the ground in ray hits. */
  private readonly soil: CBox = { id: -1, minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, surface: 'dirt', enabled: true };

  constructor() {
    for (let i = 0; i < DIM * DIM; i++) this.cells.push([]);
  }

  /** Remove every box (map change). */
  clear() {
    this.boxes.length = 0;
    this.stairs.length = 0;
    this.terrain = null;
    for (const c of this.cells) c.length = 0;
  }

  add(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, surface: Surface = 'concrete', tag?: unknown): CBox {
    const b: CBox = {
      id: this.boxes.length,
      minX: Math.min(minX, maxX), minY: Math.min(minY, maxY), minZ: Math.min(minZ, maxZ),
      maxX: Math.max(minX, maxX), maxY: Math.max(minY, maxY), maxZ: Math.max(minZ, maxZ),
      surface, enabled: true, tag,
    };
    this.boxes.push(b);
    if (this.stamp.length < this.boxes.length) {
      const s = new Uint32Array(this.stamp.length * 2);
      s.set(this.stamp);
      this.stamp = s;
    }
    const [cx0, cz0, cx1, cz1] = this.cellRange(b.minX, b.minZ, b.maxX, b.maxZ);
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) this.cells[cz * DIM + cx].push(b.id);
    return b;
  }

  addCentered(cx: number, y0: number, cz: number, w: number, h: number, d: number, surface: Surface = 'concrete', tag?: unknown) {
    return this.add(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, surface, tag);
  }

  private cellRange(minX: number, minZ: number, maxX: number, maxZ: number) {
    const c = (v: number) => Math.max(0, Math.min(DIM - 1, Math.floor((v - ORIGIN) / CELL)));
    return [c(minX), c(minZ), c(maxX), c(maxZ)];
  }

  private nextStamp() {
    this.stampId++;
    if (this.stampId > 0xfffffff0) {
      this.stamp.fill(0);
      this.stampId = 1;
    }
    return this.stampId;
  }

  /** Iterate enabled boxes overlapping an XZ rectangle. */
  query(minX: number, minZ: number, maxX: number, maxZ: number, cb: (b: CBox) => void) {
    const [cx0, cz0, cx1, cz1] = this.cellRange(minX, minZ, maxX, maxZ);
    const st = this.nextStamp();
    for (let cz = cz0; cz <= cz1; cz++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const cell = this.cells[cz * DIM + cx];
        for (let i = 0; i < cell.length; i++) {
          const id = cell[i];
          if (this.stamp[id] === st) continue;
          this.stamp[id] = st;
          const b = this.boxes[id];
          if (!b.enabled) continue;
          if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
          cb(b);
        }
      }
  }

  /**
   * Ray cast. `filter` can skip boxes (return false to ignore).
   * Direction must be normalized.
   */
  raycast(o: THREE.Vector3, d: THREE.Vector3, maxDist: number, filter?: (b: CBox) => boolean, out?: RayHit): RayHit | null {
    let best = maxDist;
    let bestBox: CBox | null = null;
    let bestAxis = 0;
    const st = this.nextStamp();
    const invX = 1 / (d.x || 1e-12), invY = 1 / (d.y || 1e-12), invZ = 1 / (d.z || 1e-12);

    const testCell = (cx: number, cz: number) => {
      if (cx < 0 || cz < 0 || cx >= DIM || cz >= DIM) return;
      const cell = this.cells[cz * DIM + cx];
      for (let i = 0; i < cell.length; i++) {
        const id = cell[i];
        if (this.stamp[id] === st) continue;
        this.stamp[id] = st;
        const b = this.boxes[id];
        if (!b.enabled) continue;
        let t1 = (b.minX - o.x) * invX, t2 = (b.maxX - o.x) * invX;
        let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), axis = 0;
        t1 = (b.minY - o.y) * invY; t2 = (b.maxY - o.y) * invY;
        let a = Math.min(t1, t2);
        if (a > tmin) { tmin = a; axis = 1; }
        tmax = Math.min(tmax, Math.max(t1, t2));
        t1 = (b.minZ - o.z) * invZ; t2 = (b.maxZ - o.z) * invZ;
        a = Math.min(t1, t2);
        if (a > tmin) { tmin = a; axis = 2; }
        tmax = Math.min(tmax, Math.max(t1, t2));
        if (tmax < Math.max(tmin, 0)) continue;
        const t = Math.max(0, tmin);
        if (t < best) {
          if (filter && !filter(b)) continue;
          best = t;
          bestBox = b;
          bestAxis = tmin < 0 ? -1 : axis;
        }
      }
    };

    // 2D DDA across XZ grid
    let gx = (o.x - ORIGIN) / CELL, gz = (o.z - ORIGIN) / CELL;
    let cx = Math.floor(gx), cz = Math.floor(gz);
    const stepX = d.x > 0 ? 1 : -1, stepZ = d.z > 0 ? 1 : -1;
    const tDeltaX = Math.abs(CELL / (d.x || 1e-12)), tDeltaZ = Math.abs(CELL / (d.z || 1e-12));
    let tMaxX = Math.abs(((d.x > 0 ? cx + 1 - gx : gx - cx) * CELL) / (d.x || 1e-12));
    let tMaxZ = Math.abs(((d.z > 0 ? cz + 1 - gz : gz - cz) * CELL) / (d.z || 1e-12));
    let t = 0;
    for (let iter = 0; iter < 200; iter++) {
      testCell(cx, cz);
      if (best <= t) break;
      if (tMaxX < tMaxZ) {
        t = tMaxX;
        tMaxX += tDeltaX;
        cx += stepX;
      } else {
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        cz += stepZ;
      }
      if (t > best || t > maxDist) break;
      // allow rays that start outside the grid to still travel
      if ((cx < -2 || cx > DIM + 1) && (cz < -2 || cz > DIM + 1)) break;
    }
    const T = this.terrain;
    if (T && (!filter || filter(this.soil))) {
      const g = T.ray(o, d, best);
      if (g >= 0 && g < best) {
        const hit = out ?? { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), box: this.soil };
        hit.dist = g;
        hit.box = this.soil;
        hit.point.copy(o).addScaledVector(d, g);
        T.grad(hit.point.x, hit.point.z, _s);
        hit.normal.set(-_s.x, 1, -_s.z).normalize();
        this.soil.surface = T.surface(hit.point.x, hit.point.z);
        return hit;
      }
    }
    if (!bestBox) return null;
    const hit = out ?? { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), box: bestBox };
    hit.dist = best;
    hit.box = bestBox;
    hit.point.copy(o).addScaledVector(d, best);
    hit.normal.set(0, 0, 0);
    if (bestAxis === 0) hit.normal.x = -Math.sign(d.x);
    else if (bestAxis === 1) hit.normal.y = -Math.sign(d.y);
    else if (bestAxis === 2) hit.normal.z = -Math.sign(d.z);
    else hit.normal.copy(d).negate();
    return hit;
  }

  /** True when nothing solid (glass ignored) blocks the segment a->b. */
  lineOfSight(a: THREE.Vector3, b: THREE.Vector3) {
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 1e-4) return true;
    _d.divideScalar(len);
    return !this.raycast(a, _d, len - 0.05, (bx) => bx.surface !== 'glass' && !bx.penetrable);
  }

  /** Highest walkable surface top below maxY within a circle. -Infinity if none. */
  floorHeight(x: number, z: number, r: number, maxY: number) {
    let best = -Infinity;
    if (this.terrain) {
      const h = this.terrain.h(x, z);
      if (h <= maxY) best = h;
    }
    this.query(x - r, z - r, x + r, z + r, (b) => {
      if (b.maxY > maxY || b.maxY <= best) return;
      if (circleRect(x, z, r, b) >= r * r) return;
      best = b.maxY;
    });
    return best;
  }

  /** Is a vertical capsule free of solid boxes? */
  capsuleFree(x: number, y: number, z: number, r: number, h: number) {
    let free = true;
    if (this.terrain && this.terrain.h(x, z) > y + 0.25) return false;
    this.query(x - r, z - r, x + r, z + r, (b) => {
      if (!free) return;
      if (b.maxY <= y + 0.01 || b.minY >= y + h) return;
      if (circleRect(x, z, r, b) < r * r) free = false;
    });
    return free;
  }

  /** Move a vertical cylinder character with sliding, stepping and gravity. */
  moveCharacter(pos: THREE.Vector3, dx: number, dz: number, dt: number, r: number, h: number, step: number, s: MoveState, gravity = 22) {
    const prevY = pos.y;
    const stepH = s.onGround ? step : 0.06;
    // Horizontal in sub-steps to avoid tunnelling
    const dist = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(dist / (r * 0.8)));
    const T = this.terrain;
    for (let i = 0; i < n; i++) {
      pos.x += dx / n;
      pos.z += dz / n;
      if (T && T.h(pos.x, pos.z) > pos.y + 0.01) {
        // too steep to climb: only along the slope or down it
        const k = T.grad(pos.x, pos.z, _s);
        if (k > MAX_SLOPE) {
          const up = (dx * _s.x + dz * _s.z) / n / (k * k);
          if (up > 0) {
            pos.x -= _s.x * up * 1.02;
            pos.z -= _s.z * up * 1.02;
          }
        }
      }
      for (let it = 0; it < 3; it++) this.resolveXZ(pos, r, h, stepH);
    }
    // Vertical
    s.vy -= gravity * dt;
    if (s.vy < -40) s.vy = -40;
    pos.y += s.vy * dt;

    // Ceiling
    if (s.vy > 0) {
      this.query(pos.x - r * 0.7, pos.z - r * 0.7, pos.x + r * 0.7, pos.z + r * 0.7, (b) => {
        if (b.minY < prevY + h - 0.05) return;
        if (pos.y + h <= b.minY) return;
        if (circleRect(pos.x, pos.z, r * 0.7, b) >= r * r * 0.49) return;
        pos.y = b.minY - h;
        s.vy = 0;
      });
    }

    const top = Math.max(prevY, pos.y) + stepH;
    // the ground never lets anybody through, however fast it rises
    const ground = T ? Math.max(this.floorHeight(pos.x, pos.z, r * 0.75, top), T.h(pos.x, pos.z)) : this.floorHeight(pos.x, pos.z, r * 0.75, top);
    const snap = s.onGround && s.vy <= 0 ? 0.35 : 0;
    if (ground > -Infinity && pos.y <= ground + snap) {
      pos.y = ground;
      if (s.vy < 0) s.vy = 0;
      s.onGround = true;
    } else {
      s.onGround = false;
    }
    if (pos.y < -30) {
      // fell out of the world: will be handled by caller (respawn)
      s.onGround = false;
    }
  }

  private resolveXZ(pos: THREE.Vector3, r: number, h: number, step: number) {
    this.query(pos.x - r, pos.z - r, pos.x + r, pos.z + r, (b) => {
      if (b.maxY <= pos.y + step || b.minY >= pos.y + h) return;
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      let ex = pos.x - cx, ez = pos.z - cz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= r * r) return;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        const push = r - d;
        pos.x += (ex / d) * push;
        pos.z += (ez / d) * push;
      } else {
        // inside: push out along minimum axis
        const px1 = pos.x - b.minX + r, px2 = b.maxX - pos.x + r;
        const pz1 = pos.z - b.minZ + r, pz2 = b.maxZ - pos.z + r;
        const m = Math.min(px1, px2, pz1, pz2);
        if (m === px1) pos.x -= px1;
        else if (m === px2) pos.x += px2;
        else if (m === pz1) pos.z -= pz1;
        else pos.z += pz2;
        ex = ez = 0;
      }
    });
  }

  /** Depth of open water around somebody's legs. */
  wading(p: THREE.Vector3) {
    const T = this.terrain;
    return T && T.water !== null && p.y < T.water ? Math.min(T.water - p.y, T.depth(p.x, p.z)) : 0;
  }

  /** Surface type directly below a point. */
  surfaceBelow(x: number, y: number, z: number): import('../core/types').Surface {
    let best = -Infinity;
    let surf: import('../core/types').Surface = 'concrete';
    const T = this.terrain;
    if (T) {
      const h = T.h(x, z);
      if (h <= y + 0.1) {
        best = h;
        surf = T.water !== null && T.water - h > 0.08 ? 'water' : T.surface(x, z);
      }
    }
    this.query(x - 0.1, z - 0.1, x + 0.1, z + 0.1, (b) => {
      if (b.maxY > y + 0.1 || b.maxY < best) return;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return;
      best = b.maxY;
      surf = b.surface;
    });
    return surf;
  }
}

function circleRect(x: number, z: number, _r: number, b: CBox) {
  const cx = Math.max(b.minX, Math.min(x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
  const ex = x - cx, ez = z - cz;
  return ex * ex + ez * ez;
}

/** Steepest ground anybody can walk up (rise over run). */
export const MAX_SLOPE = 1.1;
const _s = { x: 0, z: 0 };
const _d = new THREE.Vector3();
