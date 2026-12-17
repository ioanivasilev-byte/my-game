import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from './Materials';
import type { CollisionWorld, CBox } from './CollisionWorld';
import type { Surface } from '../core/types';
import { IS_TOUCH } from '../core/Device';
import { noteSurface } from './Damage';

/** Phones pay more per draw call than per triangle: bigger chunks there. */
const CHUNK = IS_TOUCH ? 64 : 32;

/**
 * Accumulates static geometry per material and spatial chunk, assigns world-space UVs,
 * and merges into a small number of draw calls (frustum-culled per chunk).
 */
export class MeshBuilder {
  private buckets = new Map<string, THREE.BufferGeometry[]>();
  private noShadow = new Set<string>();

  add(matKey: string, geo: THREE.BufferGeometry, opts: { castShadow?: boolean; uv?: boolean } = {}) {
    if (geo.index) geo = geo.toNonIndexed();
    // strip attributes we don't merge
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') geo.deleteAttribute(a);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    if (opts.uv !== false || !geo.getAttribute('uv')) worldUV(geo, mat(matKey).scale);
    geo.computeBoundingBox();
    const c = geo.boundingBox!.getCenter(_v);
    const key = `${matKey}|${Math.floor(c.x / CHUNK)}|${Math.floor(c.z / CHUNK)}|${opts.castShadow === false ? 0 : 1}`;
    let arr = this.buckets.get(key);
    if (!arr) this.buckets.set(key, (arr = []));
    arr.push(geo);
  }

  /** Axis aligned box from min/max corners. */
  box(matKey: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, castShadow = true) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    if (w < 1e-3 || h < 1e-3 || d < 1e-3) return;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.add(matKey, g, { castShadow });
  }

  /** Transformed geometry helper. */
  addTransformed(matKey: string, geo: THREE.BufferGeometry, m: THREE.Matrix4, opts: { castShadow?: boolean; uv?: boolean } = {}) {
    const g = geo.clone();
    g.applyMatrix4(m);
    this.add(matKey, g, opts);
  }

  build(parent: THREE.Object3D) {
    let calls = 0;
    for (const [key, geos] of this.buckets) {
      const [matKey, , , shadow] = key.split('|');
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat(matKey).material);
      mesh.castShadow = shadow === '1' && !this.noShadow.has(matKey);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.name = 'static:' + key;
      parent.add(mesh);
      calls++;
      for (const g of geos) g.dispose();
    }
    this.buckets.clear();
    return calls;
  }
}

/** Planar UV projection from world position by dominant normal axis. */
export function worldUV(geo: THREE.BufferGeometry, scale: number) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u: number, v: number;
    if (ny >= nx && ny >= nz) {
      u = x;
      v = z;
    } else if (nx >= nz) {
      u = z * Math.sign(nor.getX(i) || 1);
      v = y;
    } else {
      u = -x * Math.sign(nor.getZ(i) || 1);
      v = y;
    }
    uv[i * 2] = u / scale;
    uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const _v = new THREE.Vector3();

/** Convenience facade that writes both visuals and collision. */
export class WorldBuilder {
  constructor(readonly mb: MeshBuilder, readonly col: CollisionWorld) {}

  /** Visual + collision box by min/max corners. */
  solid(matKey: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, surface?: Surface, castShadow = true): CBox {
    this.mb.box(matKey, x0, y0, z0, x1, y1, z1, castShadow);
    noteSurface(matKey, x0, y0, z0, x1, y1, z1);
    return this.col.add(x0, y0, z0, x1, y1, z1, surface ?? mat(matKey).surface);
  }
  visual(matKey: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, castShadow = true) {
    noteSurface(matKey, x0, y0, z0, x1, y1, z1);
    this.mb.box(matKey, x0, y0, z0, x1, y1, z1, castShadow);
  }
  collider(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, surface: Surface = 'concrete') {
    return this.col.add(x0, y0, z0, x1, y1, z1, surface);
  }
}
