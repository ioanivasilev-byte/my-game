import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CELL = 48;

/**
 * Merge the static meshes of a decor group (cars, cables, puddles, signs...) into one mesh
 * per material and map cell. Hundreds of small parts become a few dozen draw calls while
 * off-screen cells are still frustum-culled. Returns the number of meshes removed.
 */
export function mergeStatic(group: THREE.Object3D) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; order: number; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  const wp = new THREE.Vector3();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (Array.isArray(m.material) || m.userData.keep) return;
    const g = m.geometry;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    m.getWorldPosition(wp);
    const attrs = Object.keys(g.attributes).sort().join(',');
    const key = [m.material.uuid, attrs, g.index ? 'i' : 'n', m.castShadow ? 1 : 0, m.receiveShadow ? 1 : 0, m.renderOrder, Math.floor(wp.x / CELL), Math.floor(wp.z / CELL)].join('|');
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat: m.material, cast: m.castShadow, recv: m.receiveShadow, order: m.renderOrder, geos: [], meshes: [] }));
    const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const gc = g.clone().applyMatrix4(local);
    b.geos.push(gc);
    b.meshes.push(m);
  });
  let removed = 0;
  for (const b of buckets.values()) {
    if (b.meshes.length < 2) {
      for (const g of b.geos) g.dispose();
      const m = b.meshes[0], owner = m?.userData.car as { pieces: { mesh: THREE.Mesh; start: number; count: number }[] } | undefined;
      if (owner) owner.pieces.push({ mesh: m, start: 0, count: m.geometry.getAttribute('position').count });
      continue;
    }
    const counts = b.geos.map((g) => g.getAttribute('position').count);
    const merged = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    // remember where destructible objects ended up so they can be hidden later
    let start = 0;
    b.meshes.forEach((m, i) => {
      const owner = m.userData.car as { pieces: { mesh: THREE.Mesh; start: number; count: number }[] } | undefined;
      if (owner) owner.pieces.push({ mesh, start, count: counts[i] });
      start += counts[i];
    });
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.renderOrder = b.order;
    mesh.name = 'merged';
    group.add(mesh);
    for (const m of b.meshes) {
      m.parent?.remove(m);
      removed++;
    }
  }
  // drop groups left empty
  const empty: THREE.Object3D[] = [];
  group.traverse((o) => {
    if (o !== group && o.children.length === 0 && !(o as THREE.Mesh).isMesh && o.type === 'Group') empty.push(o);
  });
  for (const e of empty) e.parent?.remove(e);
  return removed;
}

/**
 * Merge the direct mesh children of every node under `root` that share a material, keeping the
 * node hierarchy (so animated parts such as limbs, magazines or bolts still move on their own).
 * Meshes in `details` (hidden at distance) are merged separately; the merged detail meshes are returned.
 */
export function mergeChildren(root: THREE.Object3D, details: Set<THREE.Object3D> = new Set()) {
  const nodes: THREE.Object3D[] = [];
  root.traverse((o) => nodes.push(o));
  const outDetails: THREE.Object3D[] = [];
  for (const node of nodes) {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const c of node.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || m.children.length || m.userData.keep) continue;
      const g = m.geometry;
      const key = [m.material.uuid, Object.keys(g.attributes).sort().join(','), g.index ? 'i' : 'n', m.castShadow ? 1 : 0, m.visible ? 1 : 0, details.has(m) ? 'd' : ''].join('|');
      let l = groups.get(key);
      if (!l) groups.set(key, (l = []));
      l.push(m);
    }
    for (const list of groups.values()) {
      if (list.length < 2) {
        if (details.has(list[0])) outDetails.push(list[0]);
        continue;
      }
      const geos = list.map((m) => {
        m.updateMatrix();
        return m.geometry.clone().applyMatrix4(m.matrix);
      });
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) {
        for (const m of list) if (details.has(m)) outDetails.push(m);
        continue;
      }
      const first = list[0];
      const mesh = new THREE.Mesh(merged, first.material);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.visible = first.visible;
      for (const m of list) node.remove(m);
      node.add(mesh);
      if (details.has(first)) outDetails.push(mesh);
    }
  }
  return outDetails;
}
