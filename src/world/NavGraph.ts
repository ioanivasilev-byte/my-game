import * as THREE from 'three';
import { MAX_SLOPE, type CollisionWorld } from './CollisionWorld';

export interface NavNode {
  id: number;
  x: number;
  y: number;
  z: number;
  links: number[];
  /** Directions (unit XZ) where solid cover is adjacent. Empty = no cover. */
  cover: { x: number; z: number }[];
  /** Cover tall enough to hide a standing soldier. */
  fullCover: boolean;
}

const SPACING = 1.5;
const R = 0.38;
const H = 1.75;

/**
 * Navigation graph generated automatically from the collision world: walkable surfaces are sampled on a grid
 * across all floors, linked when a character can walk between them, and tagged with adjacent cover.
 */
export class NavGraph {
  nodes: NavNode[] = [];
  private grid = new Map<number, number[]>();
  private minX = 0;
  private minZ = 0;
  private cols = 0;
  private rows = 0;

  constructor(private readonly col: CollisionWorld) {}

  private key(ix: number, iz: number) {
    return iz * 10000 + ix;
  }

  build(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }) {
    const { col } = this;
    this.nodes = [];
    this.grid.clear();
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.cols = Math.floor((bounds.maxX - bounds.minX) / SPACING) + 1;
    this.rows = Math.floor((bounds.maxZ - bounds.minZ) / SPACING) + 1;
    // 1. nodes on every walkable floor
    for (let iz = 0; iz < this.rows; iz++) {
      for (let ix = 0; ix < this.cols; ix++) {
        const x = this.minX + ix * SPACING, z = this.minZ + iz * SPACING;
        const tops: number[] = [];
        const T = col.terrain, soil = T ? T.h(x, z) : -Infinity;
        if (T && T.slope(x, z) < MAX_SLOPE * 0.85 && T.depth(x, z) < 1.25) tops.push(soil);
        col.query(x - 0.05, z - 0.05, x + 0.05, z + 0.05, (b) => {
          if (b.maxY < -6 || b.maxY > (T ? T.max + 9 : 14) || b.maxY < soil - 0.02) return;
          if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return;
          if (b.surface === 'glass' || b.penetrable) return;
          tops.push(b.maxY);
        });
        tops.sort((a, b) => a - b);
        const ids: number[] = [];
        let last = -Infinity;
        for (const y0 of tops) {
          if (y0 - last < 0.3) continue;
          // the surface must be the actual floor at that height
          const fy = col.floorHeight(x, z, 0.1, y0 + 0.01);
          if (Math.abs(fy - y0) > 0.01) continue;
          if (!col.capsuleFree(x, y0 + 0.4, z, R, H - 0.4)) continue;
          last = y0;
          const node: NavNode = { id: this.nodes.length, x, y: y0, z, links: [], cover: [], fullCover: false };
          this.nodes.push(node);
          ids.push(node.id);
        }
        if (ids.length) this.grid.set(this.key(ix, iz), ids);
      }
    }
    // 2. links (only to the "forward" half of the neighbourhood; added both ways)
    const dirs = [[1, 0], [0, 1], [1, 1], [-1, 1]];
    for (let iz = 0; iz < this.rows; iz++) {
      for (let ix = 0; ix < this.cols; ix++) {
        const here = this.grid.get(this.key(ix, iz));
        if (!here) continue;
        for (const [dx, dz] of dirs) {
          const there = this.grid.get(this.key(ix + dx, iz + dz));
          if (!there) continue;
          for (const a of here) {
            const na = this.nodes[a];
            let best = -1, bestDy = 1.3;
            for (const b of there) {
              const dy = Math.abs(this.nodes[b].y - na.y);
              if (dy < bestDy) {
                bestDy = dy;
                best = b;
              }
            }
            if (best < 0) continue;
            const nb = this.nodes[best];
            if (dx !== 0 && dz !== 0) {
              // diagonal: both orthogonal neighbours must be walkable to avoid cutting corners
              if (!this.walkable(na, na.x + dx * SPACING, na.z, nb.y) || !this.walkable(na, na.x, na.z + dz * SPACING, nb.y)) continue;
            }
            if (this.walkSegment(na, nb)) {
              na.links.push(nb.id);
              nb.links.push(na.id);
            }
          }
        }
      }
    }
    // 3. cover tagging
    const cdirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    for (const n of this.nodes) {
      for (const [dx, dz] of cdirs) {
        o.set(n.x, n.y + 0.9, n.z);
        d.set(dx, 0, dz);
        const hit = col.raycast(o, d, 1.3, (b) => b.surface !== 'glass' && !b.penetrable);
        if (hit) {
          n.cover.push({ x: dx, z: dz });
          o.y = n.y + 1.6;
          if (col.raycast(o, d, 1.3, (b) => b.surface !== 'glass' && !b.penetrable)) n.fullCover = true;
        }
      }
    }
    // 4. remove isolated islands smaller than a few nodes
    this.pruneIslands();
  }

  private walkable(from: NavNode, x: number, z: number, targetY: number) {
    const fy = this.col.floorHeight(x, z, 0.2, Math.max(from.y, targetY) + 0.5);
    if (!isFinite(fy) || Math.abs(fy - from.y) > 1.3) return false;
    return this.col.capsuleFree(x, fy + 0.45, z, R * 0.9, H - 0.45);
  }

  private walkSegment(a: NavNode, b: NavNode) {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(dist / 0.3);
    let prevY = a.y;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const fy = this.col.floorHeight(x, z, 0.15, prevY + 0.5);
      if (!isFinite(fy)) return false;
      if (fy - prevY > 0.5 || prevY - fy > 0.6) return false;
      if (this.col.terrain && this.col.terrain.h(x, z) > fy - 0.02 && this.col.terrain.slope(x, z) > MAX_SLOPE) return false;
      if (!this.col.capsuleFree(x, fy + 0.45, z, R * 0.85, H - 0.45)) return false;
      prevY = fy;
    }
    return Math.abs(prevY - b.y) <= 0.5;
  }

  private pruneIslands() {
    const comp = new Int32Array(this.nodes.length).fill(-1);
    const sizes: number[] = [];
    for (const n of this.nodes) {
      if (comp[n.id] >= 0) continue;
      const c = sizes.length;
      let size = 0;
      const stack = [n.id];
      comp[n.id] = c;
      while (stack.length) {
        const id = stack.pop()!;
        size++;
        for (const l of this.nodes[id].links)
          if (comp[l] < 0) {
            comp[l] = c;
            stack.push(l);
          }
      }
      sizes.push(size);
    }
    let main = 0;
    sizes.forEach((s, i) => {
      if (s > sizes[main]) main = i;
    });
    // keep only the main connected component so every node is reachable
    const keep = this.nodes.filter((n) => comp[n.id] === main);
    const remap = new Map<number, number>();
    keep.forEach((n, i) => remap.set(n.id, i));
    this.nodes = keep.map((n, i) => ({ ...n, id: i, links: n.links.filter((l) => remap.has(l)).map((l) => remap.get(l)!) }));
    this.grid.clear();
    for (const n of this.nodes) {
      const ix = Math.round((n.x - this.minX) / SPACING), iz = Math.round((n.z - this.minZ) / SPACING);
      const k = this.key(ix, iz);
      const arr = this.grid.get(k);
      if (arr) arr.push(n.id);
      else this.grid.set(k, [n.id]);
    }
  }

  /** Nearest node to a world position (prefers nodes on the same floor). */
  nearest(p: THREE.Vector3, maxRadius = 6): NavNode | null {
    const ix = Math.round((p.x - this.minX) / SPACING), iz = Math.round((p.z - this.minZ) / SPACING);
    let best: NavNode | null = null, bestD = Infinity;
    const rr = Math.ceil(maxRadius / SPACING);
    for (let r = 0; r <= rr; r++) {
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const ids = this.grid.get(this.key(ix + dx, iz + dz));
          if (!ids) continue;
          for (const id of ids) {
            const n = this.nodes[id];
            const dy = n.y - p.y;
            const d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2 + dy * dy * (dy > 0.6 ? 20 : 4);
            if (d < bestD) {
              bestD = d;
              best = n;
            }
          }
        }
      if (best && r >= 1) break;
    }
    return best;
  }

  /** Nodes within radius of a point. */
  within(p: THREE.Vector3, radius: number, cb: (n: NavNode) => void) {
    const ix = Math.round((p.x - this.minX) / SPACING), iz = Math.round((p.z - this.minZ) / SPACING);
    const rr = Math.ceil(radius / SPACING);
    const r2 = radius * radius;
    for (let dz = -rr; dz <= rr; dz++)
      for (let dx = -rr; dx <= rr; dx++) {
        const ids = this.grid.get(this.key(ix + dx, iz + dz));
        if (!ids) continue;
        for (const id of ids) {
          const n = this.nodes[id];
          if ((n.x - p.x) ** 2 + (n.z - p.z) ** 2 <= r2 && Math.abs(n.y - p.y) < 5) cb(n);
        }
      }
  }

  /** A* path between two nodes. Returns world positions. */
  findPath(start: NavNode, goal: NavNode, maxIter = 6000): THREE.Vector3[] | null {
    if (start.id === goal.id) return [new THREE.Vector3(goal.x, goal.y, goal.z)];
    const n = this.nodes.length;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new MinHeap();
    const h = (a: NavNode) => Math.hypot(a.x - goal.x, (a.y - goal.y) * 2, a.z - goal.z);
    g[start.id] = 0;
    heap.push(start.id, h(start));
    let iter = 0;
    while (heap.size && iter++ < maxIter) {
      const cur = heap.pop();
      if (cur === goal.id) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cn = this.nodes[cur];
      for (const l of cn.links) {
        if (closed[l]) continue;
        const ln = this.nodes[l];
        const cost = g[cur] + Math.hypot(ln.x - cn.x, ln.y - cn.y, ln.z - cn.z);
        if (cost < g[l]) {
          g[l] = cost;
          came[l] = cur;
          heap.push(l, cost + h(ln));
        }
      }
    }
    if (came[goal.id] < 0) return null;
    const path: THREE.Vector3[] = [];
    let c = goal.id;
    while (c !== start.id && c >= 0) {
      const nn = this.nodes[c];
      path.push(new THREE.Vector3(nn.x, nn.y, nn.z));
      c = came[c];
    }
    path.reverse();
    return path;
  }

  randomNode() {
    return this.nodes[Math.floor(Math.random() * this.nodes.length)];
  }
}

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(id: number, key: number) {
    this.ids.push(id);
    this.keys.push(key);
    let i = this.ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop() {
    const top = this.ids[0];
    const lastId = this.ids.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.ids.length) {
      this.ids[0] = lastId;
      this.keys[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < this.ids.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.ids.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.ids[a], this.ids[b]] = [this.ids[b], this.ids[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}
