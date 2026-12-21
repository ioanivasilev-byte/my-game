import * as THREE from 'three';
import type { CBox, CollisionWorld } from './CollisionWorld';
import { mat } from './Materials';
import { worldUV } from './MeshBuilder';
import { Rng } from '../core/math';
import type { CityInfo } from './CityMap';

/**
 * Walls that come apart under explosives.
 * Each wall is a grid of blocks (about 0.6 × 0.5 m) drawn as one mesh: a blast knocks out the blocks
 * within reach of its power, they fly off as tumbling chunks and settle as rubble, and blocks left
 * hanging without support drop after them. Every block has its own collider, so the hole is real:
 * you can shoot, see and walk through it.
 * The break pattern depends only on where the blast was and how strong, so every machine in an online
 * match tears the same hole; only the flying chunks differ.
 */

const SEG_W = 0.6;
const SEG_H = 0.5;
const MAX_CHUNKS = 360;

interface Wall {
  axis: 'x' | 'z';
  cols: number;
  rows: number;
  /** Block alive flags, row-major from the bottom row. */
  alive: boolean[];
  /** Initial state (ruined tops start missing). */
  start: boolean[];
  boxes: CBox[];
  centers: THREE.Vector3[];
  mesh: THREE.Mesh;
  /** Index range of each block in the merged geometry. */
  fullIndex: Uint32Array;
  matKey: string;
  bounds: THREE.Box3;
  size: THREE.Vector3;
}

interface Chunk {
  i: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  size: THREE.Vector3;
  settled: boolean;
  mesh: THREE.InstancedMesh;
}

export interface CollapseFx {
  dust(pos: THREE.Vector3, dir: THREE.Vector3): void;
  crumble(pos: THREE.Vector3, amount: number): void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

export class Collapsibles {
  readonly group = new THREE.Group();
  readonly walls: Wall[] = [];
  private chunks: Chunk[] = [];
  private chunkMeshes = new Map<string, { mesh: THREE.InstancedMesh; free: number[] }>();
  fx: CollapseFx | null = null;

  constructor(private readonly col: CollisionWorld) {}

  /** Forget everything (map change). */
  clear() {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      if (c instanceof THREE.Mesh) c.geometry.dispose();
    }
    this.walls.length = 0;
    this.chunks.length = 0;
    this.chunkMeshes.clear();
  }

  /** Put every wall back as it was (new match). */
  reset() {
    for (const w of this.walls) {
      for (let i = 0; i < w.alive.length; i++) {
        w.alive[i] = w.start[i];
        w.boxes[i].enabled = w.start[i];
      }
      this.rebuild(w);
    }
    for (const c of this.chunks) this.freeChunk(c);
    this.chunks.length = 0;
  }

  /**
   * A wall along `axis` from a0 to a1 at cross position c, `t` thick, from y0 to y1.
   * `ruined` knocks a few blocks off the top for an old, broken look.
   */
  addWall(axis: 'x' | 'z', a0: number, a1: number, c: number, t: number, y0: number, y1: number, matKey: string, ruined = 0, seed = 1) {
    const cols = Math.max(1, Math.round((a1 - a0) / SEG_W));
    const rows = Math.max(1, Math.round((y1 - y0) / SEG_H));
    const sw = (a1 - a0) / cols, sh = (y1 - y0) / rows;
    const rng = new Rng(seed);
    const alive: boolean[] = [];
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        // the top rows of a ruined wall are ragged
        const fromTop = rows - 1 - r;
        alive.push(!(ruined > 0 && fromTop < 2 && rng.chance(ruined * (fromTop === 0 ? 1 : 0.35))));
      }
    // a block can't float: drop anything without support from the start
    settle(alive, cols, rows);
    const md = mat(matKey);
    const geos: THREE.BufferGeometry[] = [];
    const boxes: CBox[] = [];
    const centers: THREE.Vector3[] = [];
    const wallRef = {} as Wall;
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const s0 = a0 + k * sw, s1 = s0 + sw;
        const b0 = y0 + r * sh, b1 = b0 + sh;
        // tiny inset so the mortar lines read between blocks
        const ins = 0.006;
        const [x0, z0, x1, z1] = axis === 'x' ? [s0 + ins, c - t / 2, s1 - ins, c + t / 2] : [c - t / 2, s0 + ins, c + t / 2, s1 - ins];
        const g = new THREE.BoxGeometry(x1 - x0, b1 - b0 - ins, z1 - z0);
        g.translate((x0 + x1) / 2, (b0 + b1) / 2, (z0 + z1) / 2);
        geos.push(g);
        centers.push(new THREE.Vector3((x0 + x1) / 2, (b0 + b1) / 2, (z0 + z1) / 2));
        const box = this.col.add(x0, b0, z0, x1, b1, z1, 'concrete', wallRef);
        box.enabled = alive[r * cols + k];
        boxes.push(box);
      }
    const geo = mergeBoxes(geos);
    worldUV(geo, md.scale);
    const mesh = new THREE.Mesh(geo, md.material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.keep = true;
    this.group.add(mesh);
    const [bx0, bz0, bx1, bz1] = axis === 'x' ? [a0, c - t / 2, a1, c + t / 2] : [c - t / 2, a0, c + t / 2, a1];
    const bounds = new THREE.Box3(new THREE.Vector3(bx0, y0, bz0), new THREE.Vector3(bx1, y1, bz1));
    Object.assign(wallRef, {
      axis, cols, rows, alive, start: [...alive], boxes, centers, mesh,
      fullIndex: (geo.getIndex()!.array as Uint32Array).slice(), matKey, bounds,
      size: axis === 'x' ? new THREE.Vector3(sw, sh, t) : new THREE.Vector3(t, sh, sw),
    } satisfies Wall);
    this.walls.push(wallRef);
    this.rebuild(wallRef);
    return wallRef;
  }

  /**
   * An explosion: break blocks within reach. `power` is the weapon's damage (C4 ≈ 230, rocket 210,
   * frag 160); stronger blasts tear wider holes. Returns how many blocks fell.
   */
  blast(pos: THREE.Vector3, power: number) {
    const reach = Math.min(3, Math.pow(power / 230, 1.5) * 1.8);
    let total = 0;
    for (const w of this.walls) {
      if (w.bounds.distanceToPoint(pos) > reach) continue;
      const before = w.alive.slice();
      let hit = 0;
      for (let i = 0; i < w.alive.length; i++) {
        if (!w.alive[i]) continue;
        const d = w.centers[i].distanceTo(pos);
        if (d < reach) {
          w.alive[i] = false;
          hit++;
        }
      }
      if (!hit) continue;
      settle(w.alive, w.cols, w.rows);
      for (let i = 0; i < w.alive.length; i++) {
        if (before[i] && !w.alive[i]) {
          w.boxes[i].enabled = false;
          // blocks hit by the blast fly; blocks left without support just drop
          const blown = w.centers[i].distanceTo(pos) < reach;
          this.spawnChunks(w, i, blown ? pos : null, power);
          total++;
        }
      }
      this.rebuild(w);
      if (this.fx) {
        const away = _v.copy(w.bounds.getCenter(new THREE.Vector3())).sub(pos);
        this.fx.crumble(w.bounds.getCenter(new THREE.Vector3()).setY(Math.min(pos.y, w.bounds.max.y)), Math.min(1, total / 12));
        for (let i = 0; i < w.alive.length; i++) if (before[i] && !w.alive[i] && Math.random() < 0.5) this.fx.dust(w.centers[i], away);
      }
    }
    return total;
  }

  update(dt: number, floor: (x: number, z: number, y: number) => number) {
    const touched = new Set<THREE.InstancedMesh>();
    for (const c of this.chunks) {
      if (c.settled) continue;
      c.vel.y -= 9.8 * dt;
      c.pos.addScaledVector(c.vel, dt);
      c.rot.x += c.spin.x * dt;
      c.rot.y += c.spin.y * dt;
      c.rot.z += c.spin.z * dt;
      const ground = floor(c.pos.x, c.pos.z, c.pos.y + 0.4);
      const half = c.size.y * 0.5;
      if (c.pos.y - half < ground) {
        c.pos.y = ground + half;
        if (c.vel.y < -1.2) {
          c.vel.y *= -0.22;
          c.vel.x *= 0.55;
          c.vel.z *= 0.55;
          c.spin.multiplyScalar(0.5);
        } else {
          // come to rest lying flat-ish
          c.vel.set(0, 0, 0);
          c.rot.x = Math.round(c.rot.x / (Math.PI / 2)) * (Math.PI / 2) + (Math.random() - 0.5) * 0.3;
          c.rot.z = Math.round(c.rot.z / (Math.PI / 2)) * (Math.PI / 2) + (Math.random() - 0.5) * 0.3;
          c.settled = true;
        }
      }
      if (c.pos.y < -60) c.settled = true;
      this.writeChunk(c);
      touched.add(c.mesh);
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ internals

  /** Show only the standing blocks. */
  private rebuild(w: Wall) {
    const per = 36;
    const idx: number[] = [];
    for (let i = 0; i < w.alive.length; i++) if (w.alive[i]) for (let j = 0; j < per; j++) idx.push(w.fullIndex[i * per + j]);
    w.mesh.geometry.setIndex(idx);
    w.mesh.visible = idx.length > 0;
  }

  private pool(matKey: string) {
    let p = this.chunkMeshes.get(matKey);
    if (!p) {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      // texture scale roughly matching a real block
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * 0.25);
      const mesh = new THREE.InstancedMesh(geo, mat(matKey).material, MAX_CHUNKS / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = MAX_CHUNKS / 2;
      _m.makeScale(0, 0, 0);
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, _m);
      this.group.add(mesh);
      p = { mesh, free: Array.from({ length: mesh.count }, (_, i) => mesh.count - 1 - i) };
      this.chunkMeshes.set(matKey, p);
    }
    return p;
  }

  private spawnChunks(w: Wall, seg: number, from: THREE.Vector3 | null, power: number) {
    const p = this.pool(w.matKey);
    const n = 3 + (Math.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      let i = p.free.pop();
      if (i === undefined) {
        // recycle the oldest settled chunk of this material
        const old = this.chunks.findIndex((c) => c.mesh === p.mesh && c.settled) ;
        if (old < 0) return;
        i = this.chunks[old].i;
        this.chunks.splice(old, 1);
      }
      const size = new THREE.Vector3(w.size.x * (0.3 + Math.random() * 0.35), w.size.y * (0.35 + Math.random() * 0.4), w.size.z * (0.4 + Math.random() * 0.45));
      const pos = w.centers[seg].clone().add(new THREE.Vector3((Math.random() - 0.5) * w.size.x * 0.5, (Math.random() - 0.5) * w.size.y * 0.5, (Math.random() - 0.5) * w.size.z * 0.5));
      const vel = new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.8, (Math.random() - 0.5) * 1.2);
      if (from) {
        const dir = pos.clone().sub(from);
        const d = Math.max(0.4, dir.length());
        dir.normalize();
        const speed = Math.min(16, (power / 230) * 9 / Math.sqrt(d)) * (0.6 + Math.random() * 0.6);
        vel.addScaledVector(dir, speed);
        vel.y += 1.5 + Math.random() * 3;
      }
      const c: Chunk = {
        i, pos, vel, size, mesh: p.mesh, settled: false,
        rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3),
        spin: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12).multiplyScalar(from ? 1 : 0.3),
      };
      this.chunks.push(c);
      this.writeChunk(c);
    }
    p.mesh.instanceMatrix.needsUpdate = true;
  }

  private writeChunk(c: Chunk) {
    _q.setFromEuler(c.rot);
    _m.compose(c.pos, _q, c.size);
    c.mesh.setMatrixAt(c.i, _m);
  }

  private freeChunk(c: Chunk) {
    _m.makeScale(0, 0, 0);
    c.mesh.setMatrixAt(c.i, _m);
    c.mesh.instanceMatrix.needsUpdate = true;
    for (const p of this.chunkMeshes.values()) if (p.mesh === c.mesh) p.free.push(c.i);
  }
}

/**
 * Drop blocks that have nothing under them: a block stands on the block below, or is held by both of
 * its neighbours on the same row (a lintel over a small hole).
 */
function settle(alive: boolean[], cols: number, rows: number) {
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 1; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const i = r * cols + k;
        if (!alive[i]) continue;
        const below = alive[i - cols];
        const diagL = k > 0 && alive[i - cols - 1];
        const diagR = k < cols - 1 && alive[i - cols + 1];
        const sideL = k > 0 && alive[i - 1];
        const sideR = k < cols - 1 && alive[i + 1];
        const held = below || (diagL && sideL) || (diagR && sideR) || (sideL && sideR && (diagL || diagR));
        if (!held) {
          alive[i] = false;
          changed = true;
        }
      }
  }
}

/** Merge box geometries (same attribute layout) into one indexed geometry, 24 vertices and 36 indices each. */
function mergeBoxes(geos: THREE.BufferGeometry[]) {
  const n = geos.length;
  const pos = new Float32Array(n * 24 * 3);
  const nor = new Float32Array(n * 24 * 3);
  const uv = new Float32Array(n * 24 * 2);
  const index = new Uint32Array(n * 36);
  geos.forEach((g, b) => {
    pos.set(g.getAttribute('position').array as Float32Array, b * 72);
    nor.set(g.getAttribute('normal').array as Float32Array, b * 72);
    uv.set(g.getAttribute('uv').array as Float32Array, b * 48);
    const ix = g.getIndex()!.array;
    for (let j = 0; j < 36; j++) index[b * 36 + j] = ix[j] + b * 24;
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

/**
 * Stand freestanding brick and concrete walls in open ground, where they make useful cover: flat
 * floor under them, room to walk around both sides, away from spawns and objectives.
 */
export function placeCoverWalls(col: CollisionWorld, info: CityInfo, walls: Collapsibles, seed: number, want: number) {
  const rng = new Rng(seed);
  const b = info.bounds;
  const placed: THREE.Vector3[] = [];
  const avoid = [...info.spawns.blue, ...info.spawns.red];
  const keyPts = [...info.objectives.dom, ...info.objectives.sites, ...info.objectives.buy];
  const mats = ['brick', 'brickDark', 'concrete', 'plaster'];
  let tries = 0;
  while (placed.length < want && tries++ < 1500) {
    const axis: 'x' | 'z' = rng.chance(0.5) ? 'x' : 'z';
    const len = SEG_W * rng.pick([5, 6, 7, 8]);
    const tall = rng.chance(0.45);
    const h = tall ? SEG_H * rng.pick([5, 6]) : SEG_H * rng.pick([2, 3]);
    const t = 0.34;
    const cx = Math.round(rng.range(b.minX + 8, b.maxX - 8) * 4) / 4;
    const cz = Math.round(rng.range(b.minZ + 8, b.maxZ - 8) * 4) / 4;
    const y0 = col.floorHeight(cx, cz, 0.3, 4);
    if (!Number.isFinite(y0) || y0 < -2) continue;
    const center = new THREE.Vector3(cx, y0, cz);
    if (avoid.some((p) => p.distanceTo(center) < 14)) continue;
    if (keyPts.some((p) => p.distanceTo(center) < 7)) continue;
    if (placed.some((p) => p.distanceTo(center) < 16)) continue;
    // outdoors only: open sky above
    if (col.raycast(_v.set(cx, y0 + 1, cz), new THREE.Vector3(0, 1, 0), 40)) continue;
    const along = axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const across = axis === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    // flat, walkable ground along the wall and on both sides of it
    let ok = true;
    for (let s = -0.5; s <= 0.5 && ok; s += 0.125)
      for (const side of [-2.4, -1.2, 0, 1.2, 2.4]) {
        const px = cx + along.x * s * (len + 2) + across.x * side;
        const pz = cz + along.z * s * (len + 2) + across.z * side;
        const f = col.floorHeight(px, pz, 0.2, y0 + 1);
        if (Math.abs(f - y0) > 0.12) {
          ok = false;
          break;
        }
      }
    if (!ok) continue;
    // nothing else standing there
    const hx = axis === 'x' ? len / 2 + 1.2 : 2.6, hz = axis === 'x' ? 2.6 : len / 2 + 1.2;
    let blocked = false;
    col.query(cx - hx, cz - hz, cx + hx, cz + hz, (bx) => {
      if (bx.maxY > y0 + 0.15 && bx.minY < y0 + 3) blocked = true;
    });
    if (blocked) continue;
    const a0 = (axis === 'x' ? cx : cz) - len / 2;
    walls.addWall(axis, a0, a0 + len, axis === 'x' ? cz : cx, t, y0, y0 + h, rng.pick(mats), tall ? 0.6 : 0.3, seed + placed.length * 17);
    placed.push(center);
  }
  return placed.length;
}
