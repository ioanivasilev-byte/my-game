import * as THREE from 'three';

interface Batch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  colors: THREE.Color[];
  castShadow: boolean;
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

  build(parent: THREE.Object3D) {
    let calls = 0;
    for (const [name, b] of this.batches) {
      if (!b.matrices.length) continue;
      const im = new THREE.InstancedMesh(b.geometry, b.material, b.matrices.length);
      b.matrices.forEach((m, i) => {
        im.setMatrixAt(i, m);
        im.setColorAt(i, b.colors[i]);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = b.castShadow;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = 'inst:' + name;
      parent.add(im);
      calls++;
    }
    return calls;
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
