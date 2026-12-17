import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

interface Batch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  colors: THREE.Color[];
  castShadow: boolean;
}

/** Resolves when the mesh simplifier (used to build far LODs) is ready. */
export const lodReady: Promise<void> = MeshoptSimplifier.ready;

/** Batches heavier than this (triangles x instances) are split into map cells and get a far LOD. */
const HEAVY = 20000;
const CELL = 48;

interface Chunk {
  center: THREE.Vector3;
  radius: number;
  hi: THREE.InstancedMesh;
  lo: THREE.InstancedMesh | null;
}

/**
 * Per-frame switching between full and simplified instance batches.
 * Detailed scanned props (barriers, lamps, crates) are only drawn at full detail up close.
 */
export class InstanceLod {
  constructor(readonly chunks: Chunk[]) {}
  /** Distance (m) under which full detail is shown. */
  distance = 28;
  update(cam: THREE.Vector3) {
    for (const c of this.chunks) {
      if (!c.lo) continue;
      const near = c.center.distanceTo(cam) - c.radius < this.distance;
      c.hi.visible = near;
      c.lo.visible = !near;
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

const lodCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();

/** Simplified copy of an indexed geometry sharing its vertex buffers, or null when not worth it. */
function simplified(geo: THREE.BufferGeometry): THREE.BufferGeometry | null {
  if (lodCache.has(geo)) return lodCache.get(geo)!;
  let out: THREE.BufferGeometry | null = null;
  const idx = geo.index;
  const pos = geo.attributes.position;
  if (idx && pos && idx.count / 3 >= 1200) {
    const positions = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      positions[i * 3] = pos.getX(i);
      positions[i * 3 + 1] = pos.getY(i);
      positions[i * 3 + 2] = pos.getZ(i);
    }
    const indices = new Uint32Array(idx.count);
    for (let i = 0; i < idx.count; i++) indices[i] = idx.getX(i);
    const target = Math.max(1200, Math.floor((idx.count * 0.2) / 3) * 3);
    const [res] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.02, []);
    if (res.length < idx.count * 0.7) {
      out = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes)) out.setAttribute(k, a);
      out.setIndex(new THREE.BufferAttribute(res, 1));
      out.boundingBox = geo.boundingBox;
      out.boundingSphere = geo.boundingSphere;
    }
  }
  lodCache.set(geo, out);
  return out;
}

/** Collects many copies of the same mesh and emits InstancedMeshes (one draw call per batch). */
export class Instancer {
  private batches = new Map<string, Batch>();
  private modelParts = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; local: THREE.Matrix4 }[]>();

  register(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, castShadow = true) {
    if (!this.batches.has(name)) this.batches.set(name, { geometry, material, matrices: [], colors: [], castShadow });
  }

  has(name: string) {
    return this.batches.has(name);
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
      const tris = (b.geometry.index ? b.geometry.index.count : b.geometry.attributes.position.count) / 3;
      if (tris * n < HEAVY) {
        parent.add(this.mesh(name, b, b.geometry, b.matrices.map((_, i) => i)));
        continue;
      }
      const lo = simplified(b.geometry);
      const cells = new Map<string, number[]>();
      b.matrices.forEach((m, i) => {
        const k = Math.floor(m.elements[12] / CELL) + ',' + Math.floor(m.elements[14] / CELL);
        let c = cells.get(k);
        if (!c) cells.set(k, (c = []));
        c.push(i);
      });
      for (const ids of cells.values()) {
        const hi = this.mesh(name, b, b.geometry, ids);
        parent.add(hi);
        let loMesh: THREE.InstancedMesh | null = null;
        if (lo) {
          loMesh = this.mesh(name + ':lod', b, lo, ids);
          loMesh.visible = false;
          parent.add(loMesh);
        }
        const sphere = hi.boundingSphere!;
        chunks.push({ center: sphere.center.clone(), radius: sphere.radius, hi, lo: loMesh });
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
