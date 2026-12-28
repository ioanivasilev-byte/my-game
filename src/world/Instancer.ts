import * as THREE from 'three';
import { IS_TOUCH } from '../core/Device';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

interface Batch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  colors: THREE.Color[];
  castShadow: boolean;
  /** Own far version (null: nothing) shown beyond the usual distance times `reach`. */
  far?: { geometry: THREE.BufferGeometry | null; reach: number };
}

/** Resolves when the mesh simplifier (used to build far LODs) is ready. */
export const lodReady: Promise<void> = MeshoptSimplifier.ready;

/**
 * Triangles worth drawing for one prop seen up close. The scans come with up to 61 000 for a road
 * barrier; the normal map carries that detail, so the outline is all the mesh has to keep.
 */
const NEAR_TRIS = IS_TOUCH ? 4000 : 16000;
/** The same for a prop seen from afar. */
const FAR_TRIS = IS_TOUCH ? 700 : 3000;

/** Batches heavier than this (triangles x instances) are split into map cells and get a far LOD. */
const HEAVY = IS_TOUCH ? 12000 : 20000;
const CELL = 48;

interface Chunk {
  center: THREE.Vector3;
  radius: number;
  hi: THREE.InstancedMesh;
  lo: THREE.InstancedMesh | null;
  /** Set for batches that bring their own far version. */
  reach?: number;
}

/**
 * Per-frame switching between full and simplified instance batches.
 * Detailed scanned props (barriers, lamps, crates) are only drawn at full detail up close.
 */
export class InstanceLod {
  constructor(readonly chunks: Chunk[]) {}
  /** Distance (m) under which full detail is shown. */
  distance = 28;
  /** Grass and the like: not drawn at all beyond a distance. */
  foliage: { mesh: THREE.InstancedMesh; far: number }[] = [];
  update(cam: THREE.Vector3) {
    for (const f of this.foliage) {
      const s = f.mesh.boundingSphere!;
      f.mesh.visible = s.center.distanceTo(cam) - s.radius < f.far;
    }
    for (const c of this.chunks) {
      if (!c.lo && !c.reach) continue;
      const near = c.center.distanceTo(cam) - c.radius < this.distance * (c.reach ?? 1);
      c.hi.visible = near;
      if (c.lo) c.lo.visible = !near;
    }
  }
  get triangles() {
    let hi = 0, lo = 0;
    for (const c of this.chunks) {
      const t = (m: THREE.InstancedMesh) => ((m.geometry.index?.count ?? 0) / 3) * m.count;
      hi += t(c.hi);
      if (c.lo) lo += t(c.lo);
    }
    return { hi, lo };
  }
}

const lodCache = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry | null>>();

/** Copy of an indexed geometry with about `tris` triangles sharing its vertex buffers, or null when not worth it. `error` is relative to its size. */
export function simplified(geo: THREE.BufferGeometry, tris: number, error: number): THREE.BufferGeometry | null {
  let known = lodCache.get(geo);
  if (!known) lodCache.set(geo, (known = new Map()));
  if (known.has(tris)) return known.get(tris)!;
  let out: THREE.BufferGeometry | null = null;
  const idx = geo.index;
  const pos = geo.attributes.position;
  if (idx && pos && idx.count / 3 >= Math.max(1200, tris * 1.4)) {
    const positions = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      positions[i * 3] = pos.getX(i);
      positions[i * 3 + 1] = pos.getY(i);
      positions[i * 3 + 2] = pos.getZ(i);
    }
    const indices = new Uint32Array(idx.count);
    for (let i = 0; i < idx.count; i++) indices[i] = idx.getX(i);
    const [res] = MeshoptSimplifier.simplify(indices, positions, 3, tris * 3, error, []);
    if (res.length < idx.count * 0.7) {
      out = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes)) out.setAttribute(k, a);
      out.setIndex(new THREE.BufferAttribute(res, 1));
      out.boundingBox = geo.boundingBox;
      out.boundingSphere = geo.boundingSphere;
    }
  }
  known.set(tris, out);
  return out;
}

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** Collects many copies of the same mesh and emits InstancedMeshes (one draw call per batch). */
export class Instancer {
  private batches = new Map<string, Batch>();
  private modelParts = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; local: THREE.Matrix4 }[]>();

  register(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, castShadow = true, far?: Batch['far']) {
    if (!this.batches.has(name)) this.batches.set(name, { geometry, material, matrices: [], colors: [], castShadow, far });
  }

  has(name: string) {
    return this.batches.has(name);
  }

  /** Where copies of a batch stand. */
  placed(name: string) {
    return this.batches.get(name)?.matrices ?? [];
  }

  add(name: string, m: THREE.Matrix4, color?: THREE.Color) {
    const b = this.batches.get(name);
    if (!b) throw new Error('Unknown instance batch ' + name);
    b.matrices.push(m.clone());
    b.colors.push(color ?? WHITE);
  }

  /** Register every mesh of a model (e.g. a GLTF scene) as instance batches. */
  registerModel(name: string, root: THREE.Object3D, castShadow = true) {
    if (this.modelParts.has(name)) return;
    root.updateMatrixWorld(true);
    const parts: { geometry: THREE.BufferGeometry; material: THREE.Material; local: THREE.Matrix4 }[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const material = Array.isArray(m.material) ? m.material[0] : m.material;
        parts.push({ geometry: m.geometry, material, local: m.matrixWorld.clone() });
      }
    });
    parts.forEach((p, i) => this.register(`${name}#${i}`, p.geometry, p.material, castShadow));
    this.modelParts.set(name, parts);
  }

  addModel(name: string, m: THREE.Matrix4) {
    const parts = this.modelParts.get(name);
    if (!parts) return;
    parts.forEach((p, i) => this.add(`${name}#${i}`, _m.multiplyMatrices(m, p.local)));
  }

  hasModel(name: string) {
    return this.modelParts.has(name);
  }

  private mesh(name: string, b: Batch, geo: THREE.BufferGeometry, ids: number[]) {
    const im = new THREE.InstancedMesh(geo, b.material, ids.length);
    ids.forEach((id, i) => {
      im.setMatrixAt(i, b.matrices[id]);
      im.setColorAt(i, b.colors[id]);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = b.castShadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    im.name = 'inst:' + name;
    return im;
  }

  /**
   * Emit the instanced meshes. Light batches stay one draw call each; heavy ones are split
   * into map cells (so the off-screen ones are frustum-culled) with a simplified far version.
   * Call after `lodReady` resolved.
   */
  build(parent: THREE.Object3D) {
    const chunks: Chunk[] = [];
    for (const [name, b] of this.batches) {
      const n = b.matrices.length;
      if (!n) continue;
      // the far version is made from the full mesh, then the near one replaces it
      const near = b.far ? b.geometry : (simplified(b.geometry, NEAR_TRIS, 0.006) ?? b.geometry);
      const lo = b.far ? b.far.geometry : simplified(b.geometry, Math.min(FAR_TRIS, Math.ceil(triCount(b.geometry) * 0.2)), 0.03);
      const tris = triCount(near);
      if (!b.far && tris * n < HEAVY) {
        parent.add(this.mesh(name, b, near, b.matrices.map((_, i) => i)));
        continue;
      }
      const cells = new Map<string, number[]>();
      b.matrices.forEach((m, i) => {
        const k = Math.floor(m.elements[12] / CELL) + ',' + Math.floor(m.elements[14] / CELL);
        let c = cells.get(k);
        if (!c) cells.set(k, (c = []));
        c.push(i);
      });
      for (const ids of cells.values()) {
        const hi = this.mesh(name, b, near, ids);
        parent.add(hi);
        let loMesh: THREE.InstancedMesh | null = null;
        if (lo) {
          loMesh = this.mesh(name + ':lod', b, lo, ids);
          loMesh.visible = false;
          parent.add(loMesh);
        }
        const sphere = hi.boundingSphere!;
        chunks.push({ center: sphere.center.clone(), radius: sphere.radius, hi, lo: loMesh, reach: b.far?.reach });
      }
    }
    return new InstanceLod(chunks);
  }
}

const WHITE = new THREE.Color(1, 1, 1);
const _m = new THREE.Matrix4();

export function trs(x: number, y: number, z: number, rotY = 0, s = 1, rotX = 0, rotZ = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')),
    new THREE.Vector3(s, s, s),
  );
}
