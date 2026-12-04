import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getMaterials, type MatName } from './materials';

type UVMode = 'world' | 'local' | 'keep';

const tmpN = new THREE.Vector3();
const tmpP = new THREE.Vector3();

/** Box-projected UVs in metres, so textures keep a constant real-world scale. */
export function worldUV(g: THREE.BufferGeometry) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    tmpP.fromBufferAttribute(pos, i);
    tmpN.fromBufferAttribute(nor, i);
    const ax = Math.abs(tmpN.x);
    const ay = Math.abs(tmpN.y);
    const az = Math.abs(tmpN.z);
    if (ay >= ax && ay >= az) {
      uv[i * 2] = tmpP.x;
      uv[i * 2 + 1] = tmpP.z;
    } else if (ax >= az) {
      uv[i * 2] = tmpP.z * Math.sign(tmpN.x || 1);
      uv[i * 2 + 1] = tmpP.y;
    } else {
      uv[i * 2] = -tmpP.x * Math.sign(tmpN.z || 1);
      uv[i * 2 + 1] = tmpP.y;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function scaleUV(g: THREE.BufferGeometry, su: number, sv: number) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

function normalise(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  out.groups = [];
  return out;
}

export interface Spinner {
  object: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  speed: number;
}

/**
 * Collects primitive parts per material and merges them into one mesh per
 * material, keeping draw calls low (≈ one per material per building).
 */
export class ModelBuilder {
  private parts = new Map<MatName, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private children: { name: string; builder: ModelBuilder; matrix: THREE.Matrix4; spin?: Spinner['axis']; speed?: number }[] = [];
  /** Chimney tops (building space) for smoke particles. */
  smoke: THREE.Vector3[] = [];
  /** Lamp positions for night glow / decoration. */
  lamps: THREE.Vector3[] = [];
  /** Height of the tallest point, used for selection boxes. */
  top = 0;

  get matrix() {
    return this.stack[this.stack.length - 1];
  }

  push(m: THREE.Matrix4) {
    this.stack.push(this.matrix.clone().multiply(m));
    return this;
  }
  pop() {
    this.stack.pop();
    return this;
  }
  /** Run `fn` with a local transform (translation + Y rotation). */
  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    this.push(m);
    fn();
    this.pop();
  }

  add(mat: MatName, g: THREE.BufferGeometry, local?: THREE.Matrix4, uv: UVMode = 'world') {
    let geo = normalise(g);
    if (uv === 'local') worldUV(geo);
    if (local) geo.applyMatrix4(local);
    geo.applyMatrix4(this.matrix);
    if (uv === 'world') worldUV(geo);
    geo.computeBoundingBox();
    this.top = Math.max(this.top, geo.boundingBox!.max.y);
    const list = this.parts.get(mat) ?? [];
    list.push(geo);
    this.parts.set(mat, list);
    return this;
  }

  box(mat: MatName, w: number, h: number, d: number, x: number, y: number, z: number, o: { ry?: number; rx?: number; rz?: number; uv?: UVMode } = {}) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new THREE.Vector3(1, 1, 1),
    );
    return this.add(mat, new THREE.BoxGeometry(w, h, d), m, o.uv ?? (o.rx || o.rz ? 'local' : 'world'));
  }

  /** Box given by min-y (bottom) instead of centre. */
  block(mat: MatName, w: number, h: number, d: number, x: number, y0: number, z: number, ry = 0) {
    return this.box(mat, w, h, d, x, y0 + h / 2, z, { ry });
  }

  cyl(mat: MatName, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 12, o: { rx?: number; rz?: number; ry?: number; uvScale?: boolean; open?: boolean } = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, o.open ?? false);
    if (o.uvScale !== false) scaleUV(g, Math.PI * 2 * Math.max(rt, rb), h);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new THREE.Vector3(1, 1, 1),
    );
    return this.add(mat, g, m, 'keep');
  }

  cone(mat: MatName, r: number, h: number, x: number, y0: number, z: number, seg = 16, ry = 0) {
    const g = new THREE.ConeGeometry(r, h, seg, 1, true);
    scaleUV(g, Math.PI * 2 * r, Math.hypot(r, h));
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y0 + h / 2, z);
    return this.add(mat, g, m, 'keep');
  }

  sphere(mat: MatName, r: number, x: number, y: number, z: number, o: { seg?: number; sy?: number; half?: boolean } = {}) {
    const seg = o.seg ?? 12;
    const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.6), 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI);
    scaleUV(g, Math.PI * 2 * r, Math.PI * r);
    const m = new THREE.Matrix4().makeScale(1, o.sy ?? 1, 1).setPosition(x, y, z);
    return this.add(mat, g, m, 'keep');
  }

  /**
   * Planar convex polygon (counter-clockwise when seen from the front).
   * UVs run along `uDir` and up the face, in metres. Optionally adds a
   * back face in another material (e.g. wooden soffits under eaves).
   */
  poly(mat: MatName, pts: THREE.Vector3[], uDir: THREE.Vector3, back?: MatName) {
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
    const u = uDir.clone().sub(n.clone().multiplyScalar(uDir.dot(n))).normalize();
    let v = new THREE.Vector3().crossVectors(n, u);
    if (v.y < -1e-4) v = v.negate();
    const build = (flip: boolean, offset: number) => {
      const pos: number[] = [];
      const nor: number[] = [];
      const uv: number[] = [];
      const nn = flip ? n.clone().negate() : n;
      const push = (p: THREE.Vector3) => {
        const q = p.clone().addScaledVector(n, offset);
        pos.push(q.x, q.y, q.z);
        nor.push(nn.x, nn.y, nn.z);
        const d = p.clone().sub(pts[0]);
        uv.push(d.dot(u), d.dot(v));
      };
      for (let i = 1; i < pts.length - 1; i++) {
        if (flip) {
          push(pts[0]);
          push(pts[i + 1]);
          push(pts[i]);
        } else {
          push(pts[0]);
          push(pts[i]);
          push(pts[i + 1]);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    };
    this.add(mat, build(false, 0), undefined, 'keep');
    if (back) this.add(back, build(true, -0.06), undefined, 'keep');
    return this;
  }

  /** A child part with its own transform that can be animated (e.g. windmill sails). */
  child(name: string, x: number, y: number, z: number, fn: (b: ModelBuilder) => void, spin?: { axis: Spinner['axis']; speed: number }, ry = 0) {
    const b = new ModelBuilder();
    fn(b);
    const m = this.matrix.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
    this.children.push({ name, builder: b, matrix: m, spin: spin?.axis, speed: spin?.speed });
    this.top = Math.max(this.top, y + b.top);
  }

  build(shadows = true): THREE.Group {
    const group = new THREE.Group();
    const mats = getMaterials();
    for (const [mat, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mats[mat]);
      mesh.castShadow = shadows && mat !== 'glass' && mat !== 'water';
      mesh.receiveShadow = true;
      mesh.name = mat;
      group.add(mesh);
    }
    for (const c of this.children) {
      const sub = c.builder.build(shadows);
      sub.name = c.name;
      sub.applyMatrix4(c.matrix);
      if (c.spin) sub.userData.spin = { axis: c.spin, speed: c.speed };
      group.add(sub);
    }
    group.userData.smoke = this.smoke;
    group.userData.lamps = this.lamps;
    group.userData.top = this.top;
    return group;
  }
}
