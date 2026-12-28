import * as THREE from 'three';
import { underground } from './Materials';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { IS_TOUCH } from '../core/Device';

/**
 * Coachwork for everything that drives, sails or flies: curved panels, lofts, swept trims and wheels.
 * Colour lives in the vertices, so all vehicles share a handful of materials and merge into few draw calls.
 */
export type VMat = 'paint' | 'matte' | 'metal' | 'glass' | 'lamp' | 'glow' | 'burnt';
export type P3 = [number, number, number];
export type P2 = [number, number];

let mats: Record<VMat, THREE.Material> | null = null;

/** Weathered finish: dust blotches, vertical dirt runs, stone chips and fine scratches. */
function finish(rough: boolean) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 77;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = rough ? '#8c8c8c' : '#f2f2f0';
  g.fillRect(0, 0, S, S);
  const blot = (x: number, y: number, s: number, col: string) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox + s < 0 || x + ox - s > S || y + oy + s < 0 || y + oy - s > S) continue;
      const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
      q.addColorStop(0, col);
      q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = q;
      g.fillRect(x + ox - s, y + oy - s, s * 2, s * 2);
    }
  };
  for (let i = 0; i < 90; i++) blot(r() * S, r() * S, 20 + r() * 80, rough ? `rgba(235,235,235,${0.05 + r() * 0.12})` : `rgba(96,82,62,${0.03 + r() * 0.08})`);
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S, l = 30 + r() * 150;
    g.fillStyle = rough ? `rgba(230,230,230,${0.05 + r() * 0.1})` : `rgba(70,58,44,${0.03 + r() * 0.08})`;
    g.fillRect(x, y, 1 + r() * 4, l);
    g.fillRect(x, y - S, 1 + r() * 4, l);
  }
  for (let i = 0; i < 420; i++) {
    g.fillStyle = rough ? 'rgba(240,240,240,0.5)' : r() < 0.6 ? 'rgba(92,58,36,0.55)' : 'rgba(255,255,255,0.5)';
    const s = 0.6 + r() * r() * 2.4;
    g.fillRect(r() * S, r() * S, s, s);
  }
  for (let i = 0; i < 60; i++) {
    const x = r() * S, y = r() * S, a = (r() - 0.5) * 0.7, l = 8 + r() * 60;
    g.strokeStyle = rough ? 'rgba(220,220,220,0.35)' : `rgba(255,255,255,${0.15 + r() * 0.3})`;
    g.lineWidth = 0.5 + r() * 0.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (!rough) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sheet metal after a fire: bare rust in several shades, pale ash and black soot, with scale and runs. */
function burntTexture() {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 4711;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#5a4638';
  g.fillRect(0, 0, S, S);
  const cols = ['34,28,25', '122,72,42', '96,56,36', '128,122,116', '56,46,41', '140,88,54'];
  for (let i = 0; i < 700; i++) {
    const x = r() * S, y = r() * S, s = 4 + r() * r() * r() * 110, k = cols[Math.floor(r() * cols.length)], a = 0.08 + r() * 0.2;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox + s < 0 || x + ox - s > S || y + oy + s < 0 || y + oy - s > S) continue;
      const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
      q.addColorStop(0, `rgba(${k},${a})`);
      q.addColorStop(1, `rgba(${k},0)`);
      g.fillStyle = q;
      g.fillRect(x + ox - s, y + oy - s, s * 2, s * 2);
    }
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${cols[Math.floor(r() * cols.length)]},${0.2 + r() * 0.4})`;
    const s = 0.7 + r() * 2.2;
    g.fillRect(r() * S, r() * S, s, s);
  }
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '40,30,26' : '160,92,50'},${0.08 + r() * 0.14})`;
    g.fillRect(r() * S, r() * S, 1 + r() * 3, 20 + r() * 90);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function vehicleMaterials() {
  if (mats) return mats;
  const map = finish(false), rough = finish(true);
  mats = {
    paint: new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 0.62, metalness: 0.18, vertexColors: true, envMapIntensity: 1.25 }),
    matte: new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.05, vertexColors: true }),
    metal: new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 0.62, metalness: 0.88, vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.62, vertexColors: true, envMapIntensity: 2 }),
    lamp: new THREE.MeshStandardMaterial({ roughness: 0.14, metalness: 0.25, vertexColors: true, envMapIntensity: 1.6 }),
    burnt: new THREE.MeshStandardMaterial({ map: burntTexture(), roughness: 0.92, metalness: 0.25, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), vertexColors: true }),
  };
  return mats;
}

const indoor = new Map<VMat, THREE.Material>();
function indoorMaterial(m: VMat) {
  const src = vehicleMaterials()[m];
  if (!(src instanceof THREE.MeshStandardMaterial)) return src;
  if (!indoor.has(m)) indoor.set(m, underground(src.clone()));
  return indoor.get(m)!;
}

const _c = new THREE.Color(), _k = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
const noise = (x: number, y: number, z: number) => 0.5 + 0.25 * Math.sin(x * 2.7 + y * 4.1) + 0.25 * Math.sin(z * 3.7 - x * 1.9 + y * 2.3);

export interface KitOpts {
  /** Burnt out: scorched, rusty and grey with ash, no glass. */
  burned?: boolean;
  /** Road dirt creeping up from the ground to this height, and how much. */
  dirt?: [height: number, amount: number, color?: number];
  /** Stands below ground: hardly mirrors the sky. */
  indoor?: boolean;
  /** Metres per repeat of the finish. */
  scale?: number;
}
interface GridOpts {
  /** Also build the mirror image across z = 0. */
  mirror?: boolean;
  flip?: boolean;
  skip?: (i: number, j: number) => boolean;
  /** Colour of single cells or vertices. */
  tint?: (x: number, y: number, z: number) => number;
}

/** Number of segments: phones get coarser curves. */
export const seg = (n: number) => (IS_TOUCH ? Math.max(6, Math.round((n * 0.7) / 2) * 2) : n);

export class Kit {
  private geos = new Map<VMat, THREE.BufferGeometry[]>();
  /** Placement applied to everything added from now on. */
  readonly at = new THREE.Matrix4();
  constructor(readonly o: KitOpts = {}) {}

  /** Place following parts at a spot, turned around the vertical axis. */
  place(x = 0, y = 0, z = 0, ry = 0) {
    this.at.makeRotationY(ry).setPosition(x, y, z);
    return this;
  }

  add(m: VMat, color: number, src: THREE.BufferGeometry, tint?: (x: number, y: number, z: number) => number) {
    if (this.o.burned) {
      if (m === 'glass' || m === 'glow') return this;
      m = 'burnt';
    }
    let g = src;
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    if (!g.index) g = mergeVertices(g, 1e-4);
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute, n = P.count;
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), col = new Uint8Array(n * 4);
    const sc = 1 / (this.o.scale ?? (this.o.burned ? 2.4 : 1.6)), nm = new THREE.Matrix3().getNormalMatrix(this.at), dirt = this.o.dirt;
    for (let i = 0; i < n; i++) {
      const lx = P.getX(i), ly = P.getY(i), lz = P.getZ(i);
      _n.fromBufferAttribute(N, i);
      const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
      uv[i * 2] = (ax > az && ax > ay ? lz : lx) * sc;
      uv[i * 2 + 1] = (ay > ax && ay > az ? lz : ly) * sc;
      _c.setHex(tint ? tint(lx, ly, lz) : color);
      if (this.o.burned) {
        // the texture carries the rust; the original shade, height and hollows only make it lighter or sootier
        const k = noise(lx * 1.7, ly * 1.7, lz * 1.7), dark = (_c.r + _c.g + _c.b) / 3 < 0.03;
        const v = (dark ? 0.32 : 0.62) + 0.45 * k + 0.25 * Math.max(0, _n.y) - 0.25 * Math.max(0, 1 - Math.max(0, ly) / 0.6);
        _c.setRGB(v, v * (0.92 + 0.08 * k), v * (0.86 + 0.14 * k));
      } else if (dirt && m !== 'glass' && m !== 'glow') {
        const t = Math.max(0, 1 - Math.max(0, ly) / dirt[0]);
        if (t > 0) _c.lerp(_k.setHex(dirt[2] ?? 0x5d5140), t * dirt[1] * (0.6 + 0.8 * noise(lx, ly, lz)));
      }
      col[i * 4] = Math.min(255, _c.r * 255);
      col[i * 4 + 1] = Math.min(255, _c.g * 255);
      col[i * 4 + 2] = Math.min(255, _c.b * 255);
      col[i * 4 + 3] = 255;
      _v.set(lx, ly, lz).applyMatrix4(this.at).toArray(pos, i * 3);
      _n.applyMatrix3(nm).normalize();
      nor[i * 4] = _n.x * 127;
      nor[i * 4 + 1] = _n.y * 127;
      nor[i * 4 + 2] = _n.z * 127;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    out.setIndex(Array.from(g.index!.array));
    let l = this.geos.get(m);
    if (!l) this.geos.set(m, (l = []));
    l.push(out);
    return this;
  }

  /** A curved panel: `f(u, v)` over nu × nv cells, seen from the side where u × v points. */
  grid(m: VMat, color: number, nu: number | number[], nv: number | number[], f: (u: number, v: number) => P3, o: GridOpts = {}) {
    const us = Array.isArray(nu) ? nu : Array.from({ length: nu + 1 }, (_, i) => i / nu);
    const vs = Array.isArray(nv) ? nv : Array.from({ length: nv + 1 }, (_, i) => i / nv);
    for (const side of o.mirror ? [1, -1] : [1]) {
      const pos: number[] = [], idx: number[] = [], R = vs.length;
      for (const u of us) for (const v of vs) {
        const p = f(u, v);
        pos.push(p[0], p[1], p[2] * side);
      }
      const fl = (side < 0) !== !!o.flip;
      for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < R - 1; j++) {
        if (o.skip?.(i, j)) continue;
        const a = i * R + j, b = a + R, c = b + 1, d = a + 1;
        if (fl) idx.push(a, c, b, a, d, c);
        else idx.push(a, b, c, a, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      this.add(m, color, g, o.tint);
    }
    return this;
  }

  /** Skin over closed rings of equal length; optional flat end caps. */
  loft(m: VMat, color: number, rings: P3[][], o: { caps?: boolean; flip?: boolean; tint?: GridOpts['tint'] } = {}) {
    const n = rings[0].length;
    const us = rings.map((_, i) => i), vs = Array.from({ length: n + 1 }, (_, i) => i);
    this.grid(m, color, us, vs, (u, v) => rings[u][v % n], { flip: o.flip, tint: o.tint });
    if (o.caps)
      for (const [ring, first] of [[rings[0], true], [rings[rings.length - 1], false]] as const) {
        const c: P3 = [0, 0, 0];
        for (const p of ring) for (let k = 0; k < 3; k++) c[k] += p[k] / n;
        const pos = [...c, ...ring.flat()], idx: number[] = [];
        for (let i = 0; i < n; i++) {
          const a = 1 + i, b = 1 + ((i + 1) % n);
          if (first !== !!o.flip) idx.push(0, a, b);
          else idx.push(0, b, a);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        this.add(m, color, g, o.tint);
      }
    return this;
  }

  /** Box by centre and size, optionally rounded and turned. */
  box(m: VMat, color: number, w: number, h: number, d: number, x: number, y: number, z: number, r = 0, rx = 0, ry = 0, rz = 0) {
    // a rounded box costs nine times a plain one: skip roundings too small to see (sooner on phones)
    if (r <= (IS_TOUCH ? 0.03 : 0.011)) r = 0;
    const g: THREE.BufferGeometry = r > 0 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.02, h / 2.02, d / 2.02)) : new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return this.add(m, color, g);
  }
  /** Box by corners. */
  bar(m: VMat, color: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 0) {
    return this.box(m, color, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r);
  }
  /** Cylinder or cone along an axis. */
  cyl(m: VMat, color: number, axis: 'x' | 'y' | 'z', r: number, len: number, x: number, y: number, z: number, n = 12, r2 = r, open = false) {
    const g = new THREE.CylinderGeometry(r2, r, len, seg(n), 1, open);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    return this.add(m, color, g);
  }
  /** Tube between two points. */
  rod(m: VMat, color: number, a: P3, b: P3, r: number, n = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(r, r, len, IS_TOUCH ? Math.min(n, r < 0.03 ? 4 : 6) : n, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.add(m, color, g);
  }
  /** Bent pipe or cable through points. */
  pipe(m: VMat, color: number, pts: P3[], r: number, n = 6, steps = pts.length * 4) {
    return this.add(m, color, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), IS_TOUCH ? Math.max(3, Math.round(steps * 0.6)) : steps, r, IS_TOUCH && r < 0.03 ? 4 : n, false));
  }
  /** Turned body around an axis; points are [along, radius]. With `keep`, points run in the given order (rim to centre faces +axis). */
  lathe(m: VMat, color: number, axis: 'x' | 'y' | 'z', pts: P2[], x: number, y: number, z: number, n = 16, keep = false) {
    // keep the surface facing outward whichever way the points run
    const up = keep || pts[0][0] <= pts[pts.length - 1][0];
    const g: THREE.BufferGeometry = new THREE.LatheGeometry(pts.map(([a, r]) => new THREE.Vector2(r, a)), seg(n));
    if (!up) {
      const ix = g.index!.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
      const N = g.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    }
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    return this.add(m, color, g);
  }
  sphere(m: VMat, color: number, r: number, x: number, y: number, z: number, s: P3 = [1, 1, 1], n = 12) {
    const g = new THREE.SphereGeometry(r, seg(n), Math.max(4, seg(n) / 2));
    g.scale(...s);
    g.translate(x, y, z);
    return this.add(m, color, g);
  }
  /** Flat outline in the x–y plane with thickness along z, bevelled. */
  plate(m: VMat, color: number, pts: P2[], z0: number, z1: number, bevel = 0.01, holes: P2[][] = []) {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, z0 + bevel);
    return this.add(m, color, g);
  }
  /** Trim swept along a ground plan (x, z): `section` is [outward, height]; walking the path anticlockwise seen from above, outward is on the right. */
  sweep(m: VMat, color: number, plan: P2[], section: P2[], o: { closed?: boolean; tint?: GridOpts['tint'] } = {}) {
    const n = plan.length;
    const nrm = plan.map((p, i): P2 => {
      const a = plan[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = plan[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [-dz / l, dx / l];
    });
    const us = Array.from({ length: o.closed ? n + 1 : n }, (_, i) => i), vs = section.map((_, i) => i);
    return this.grid(m, color, us, vs, (u, v) => {
      const i = u % n, [off, y] = section[v];
      return [plan[i][0] + nrm[i][0] * off, y, plan[i][1] + nrm[i][1] * off];
    }, { tint: o.tint });
  }

  /** Road wheel: tyre with rounded shoulders, dished rim and nuts. `side` ±1 is the outer face along z. */
  wheel(x: number, y: number, z: number, r: number, w: number, side: number, style: 'car' | 'steel' | 'truck' | 'plane' = 'car', rim = 0x8b8f92) {
    const h = w / 2, ri = r * (style === 'car' ? 0.62 : 0.56);
    if (!this.o.burned) {
      this.lathe('matte', 0x191919, 'z', [[-h, ri], [-h * 0.98, r * 0.9], [-h * 0.72, r * 0.985], [-h * 0.3, r], [h * 0.3, r], [h * 0.72, r * 0.985], [h * 0.98, r * 0.9], [h, ri]], x, y, z, 24);
    }
    const f = side * h;
    const dish: P2[] = style === 'truck' ? [[f * 0.95, ri], [f * 0.2, ri * 0.9], [f * 0.25, ri * 0.55], [f * 1.05, ri * 0.45], [f * 1.1, 0.001]] : [[f * 1.02, ri], [f * 0.8, ri * 0.92], [f * 0.62, ri * 0.8], [f * 0.86, ri * 0.42], [f * 0.95, 0.001]];
    this.lathe('metal', rim, 'z', side > 0 ? dish : dish.reverse(), x, y, z, 20, true);
    this.cyl('matte', 0x0d0d0d, 'z', ri * 0.98, w * 0.2, x, y, z - side * h * 0.35, 14);
    const holes = style === 'truck' ? 8 : style === 'plane' ? 6 : 8;
    for (let i = 0; i < holes; i++) {
      const a = (i / holes) * Math.PI * 2;
      this.cyl('matte', 0x0b0b0b, 'z', ri * 0.13, 0.012, x + Math.cos(a) * ri * 0.66, y + Math.sin(a) * ri * 0.66, z + f * (style === 'truck' ? 0.36 : 0.76), 6);
      if (i % 2 === 0) this.cyl('metal', 0x3a3a3a, 'z', ri * 0.05, 0.02, x + Math.cos(a) * ri * 0.27, y + Math.sin(a) * ri * 0.27, z + f * (style === 'truck' ? 1.08 : 0.94), 6);
    }
    return this;
  }

  /** A window or lamp glass between four corners (seen from outside: bottom left, bottom right, top right, top left) with a rubber frame. */
  pane(c: [P3, P3, P3, P3], out: P3, color = 0x10181c, frame = 0.035, m: VMat = 'lamp') {
    const f = (u: number, v: number, d: number): P3 => {
      const p: P3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) p[k] = (c[0][k] * (1 - u) + c[1][k] * u) * (1 - v) + (c[3][k] * (1 - u) + c[2][k] * u) * v + out[k] * d;
      return p;
    };
    if (frame > 0) {
      const w = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]), h = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1], c[3][2] - c[0][2]);
      const a = frame / w, b = frame / h;
      this.grid('matte', 0x0c0c0c, [-a, 0.001, 0.999, 1 + a], [-b, 0.001, 0.999, 1 + b], (u, v) => f(u, v, u < 0 || u > 1 || v < 0 || v > 1 ? 0.004 : 0.016), { skip: (i, j) => i === 1 && j === 1 });
    }
    return this.grid(m, color, 1, 1, (u, v) => f(u, v, 0.009));
  }

  /** One mesh per material, added to `parent`. */
  build(parent: THREE.Object3D = new THREE.Group()) {
    for (const [m, l] of this.geos) {
      const g = mergeGeometries(l, false)!;
      for (const x of l) x.dispose();
      const o = new THREE.Mesh(g, this.o.indoor ? indoorMaterial(m) : vehicleMaterials()[m]);
      o.castShadow = m !== 'glass' && m !== 'glow' && m !== 'lamp';
      o.receiveShadow = true;
      parent.add(o);
    }
    this.geos.clear();
    return parent;
  }
}

/** Move every kit-built mesh under `from` into `to`, in place, so it can be merged with the rest of the map. */
export function adoptVehicles(from: THREE.Object3D, to: THREE.Object3D) {
  const own = new Set<THREE.Material>(Object.values(vehicleMaterials())), found: THREE.Object3D[] = [];
  from.updateMatrixWorld(true);
  from.traverse((o) => own.has((o as THREE.Mesh).material as THREE.Material) && found.push(o));
  for (const o of found) to.attach(o);
}
