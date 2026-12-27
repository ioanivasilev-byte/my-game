import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { reticleTexture } from '../assets/ProceduralTextures';

/** Building blocks shared by the firearms, grenades and mines: materials with real surface wear and a mesh accumulator. */
export type MatKey = 'metal' | 'metalWorn' | 'fde' | 'steel' | 'polymer' | 'polymerTan' | 'olive' | 'wood' | 'glass' | 'brass' | 'rubber' | 'dark' | 'red' | 'grey' | 'white' | 'reticle';
let mats: Record<MatKey, THREE.Material> | null = null;

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void, srgb = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  let seed = w * 31 + h * 7 + 5;
  draw(c.getContext('2d')!, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Phosphated steel: mottled finish, handling smudges and hairline scratches. */
const steelTexture = (srgb: boolean) =>
  canvas(512, 512, (g, r) => {
    g.fillStyle = srgb ? '#b4b4b6' : '#c4c4c4';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const x = r() * 512, y = r() * 512, s = 14 + r() * 50, k = r() < 0.5 ? '0,0,0' : '255,255,255';
      const q = g.createRadialGradient(x, y, 0, x, y, s);
      q.addColorStop(0, `rgba(${k},0.035)`);
      q.addColorStop(1, `rgba(${k},0)`);
      g.fillStyle = q;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
      g.fillRect(r() * 512, r() * 512, 1.5, 1.5);
    }
    for (let i = 0; i < 90; i++) {
      const x = r() * 512, y = r() * 512, a = (r() - 0.5) * 1.1, l = 6 + r() * r() * 70;
      // scratches are brighter in colour, smoother in roughness
      g.strokeStyle = srgb ? `rgba(255,255,255,${0.35 + r() * 0.6})` : `rgba(60,60,60,${0.2 + r() * 0.4})`;
      g.lineWidth = 0.5 + r() * 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  }, srgb);

/** Fine moulded grain of glass-filled polymer. */
const grainTexture = () =>
  canvas(256, 256, (g, r) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const v = Math.floor(70 + r() * 120);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(r() * 256, r() * 256, 2, 2);
    }
  });

/** Oiled walnut, grain along U. */
const woodTexture = () =>
  canvas(1024, 256, (g, r) => {
    g.fillStyle = '#6a4123';
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 420; i++) {
      const y = r() * 256, a = 2 + r() * 7, f = 1 + Math.floor(r() * 3), ph = r() * 6.3, dark = r() < 0.62;
      g.strokeStyle = dark ? `rgba(38,16,6,${0.08 + r() * 0.3})` : `rgba(176,106,52,${0.06 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * r() * 5;
      for (const oy of [-256, 0, 256]) {
        g.beginPath();
        for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + oy + Math.sin((x / 1024) * Math.PI * 2 * f + ph) * a);
        g.stroke();
      }
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(24,10,4,${0.15 + r() * 0.35})`;
      g.fillRect(r() * 1024, r() * 256, 4 + r() * 16, 0.9);
    }
    // dents and handling marks
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(20,8,3,${0.15 + r() * 0.25})`;
      g.beginPath();
      g.ellipse(r() * 1024, r() * 256, 2 + r() * 9, 1 + r() * 2, r() * 3, 0, 7);
      g.fill();
    }
  }, true);

export function materials() {
  if (mats) return mats;
  const map = steelTexture(true), rough = steelTexture(false), grain = grainTexture(), wood = woodTexture();
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  mats = {
    metal: std({ color: 0x474a4f, map, roughnessMap: rough, roughness: 0.62, metalness: 0.62, vertexColors: true }),
    metalWorn: std({ color: 0x6d7074, map, roughnessMap: rough, roughness: 0.52, metalness: 0.75, vertexColors: true }),
    fde: std({ color: 0xa58a62, map, roughnessMap: rough, roughness: 0.66, metalness: 0.3, bumpMap: grain, bumpScale: 0.12, vertexColors: true }),
    steel: std({ color: 0xa3a6a8, map, roughnessMap: rough, roughness: 0.38, metalness: 0.92 }),
    polymer: std({ color: 0x292a2c, bumpMap: grain, bumpScale: 0.35, roughness: 0.74, metalness: 0.03, vertexColors: true }),
    polymerTan: std({ color: 0x8d7c5c, bumpMap: grain, bumpScale: 0.35, roughness: 0.78, metalness: 0.02, vertexColors: true }),
    olive: std({ color: 0x454c30, map, bumpMap: grain, bumpScale: 0.25, roughness: 0.66, metalness: 0.15, vertexColors: true }),
    wood: std({ color: 0xc4b2a2, map: wood, bumpMap: wood, bumpScale: 0.18, roughness: 0.46, metalness: 0, vertexColors: true }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x223844, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.35, envMapIntensity: 2 }),
    brass: std({ color: 0xb08a3c, roughness: 0.3, metalness: 1 }),
    rubber: std({ color: 0x141414, bumpMap: grain, bumpScale: 0.5, roughness: 0.95, metalness: 0 }),
    dark: std({ color: 0x060606, roughness: 0.9, metalness: 0.1 }),
    red: std({ color: 0x8e1c18, roughness: 0.5, metalness: 0 }),
    grey: std({ color: 0x7a7f84, map, roughness: 0.6, metalness: 0.3 }),
    white: std({ color: 0xc9c9c2, roughness: 0.7, metalness: 0 }),
    reticle: new THREE.MeshBasicMaterial({ map: reticleTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(4, 1, 1) }),
  };
  return mats;
}

/** How much brighter the finish is where it is rubbed off the edges. */
const WEAR: Partial<Record<MatKey, number>> = { fde: 1.45, metal: 4.2, metalWorn: 2.6, polymer: 1.7, polymerTan: 1.25, wood: 1.35, olive: 1.6 };
export type P2 = [number, number];

interface ProfileOpts {
  /** Corner radius of the outline. */
  r?: number;
  /** Edge bevel. */
  bev?: number;
  /** Sideways offset of the centre. */
  x?: number;
  holes?: P2[][];
}

function outline<T extends THREE.Path>(path: T, pts: P2[], r: number): T {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ka = Math.min(0.48, r / la), kb = Math.min(0.48, r / lb);
    const s: P2 = [p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka], e: P2 = [p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb];
    if (i) path.lineTo(s[0], s[1]);
    else path.moveTo(s[0], s[1]);
    if (r > 0) path.quadraticCurveTo(p[0], p[1], e[0], e[1]);
  }
  path.closePath();
  return path;
}

/** Accumulates geometry per material and emits merged meshes. `fine` adds the detail only seen up close. */
export class Part {
  /** Set by tools/weapons/export.html to read every single shape a gun is made of. */
  static tap: ((group: THREE.Object3D, m: MatKey, g: THREE.BufferGeometry) => void) | null = null;
  /** Leave the shapes out: the finished model from Blender stands in for them. */
  skip = false;
  private geos = new Map<MatKey, THREE.BufferGeometry[]>();
  constructor(readonly group: THREE.Object3D = new THREE.Group(), readonly fine = true) {}

  /** Add any geometry, already placed; edges are rubbed and the texture laid on at real-world scale. */
  add(m: MatKey, src: THREE.BufferGeometry, crease = 0.7) {
    if (this.skip) return this;
    const g = src.index ? src.toNonIndexed() : src;
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a);
    const P = g.attributes.position as THREE.BufferAttribute, n = P.count;
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const out = crease ? toCreasedNormals(g, crease) : g;
    const N = out.attributes.normal as THREE.BufferAttribute, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 3) {
      const ax = Math.abs(N.getX(i) + N.getX(i + 1) + N.getX(i + 2)), ay = Math.abs(N.getY(i) + N.getY(i + 1) + N.getY(i + 2)), az = Math.abs(N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2));
      for (let j = i; j < i + 3; j++) {
        const x = P.getX(j), y = P.getY(j), z = P.getZ(j);
        uv[j * 2] = (az > ax && az > ay ? x : z) * 5;
        uv[j * 2 + 1] = (ay > ax && ay >= az ? x : y) * 5;
      }
    }
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    Part.tap?.(this.group, m, out);
    let arr = this.geos.get(m);
    if (!arr) this.geos.set(m, (arr = []));
    arr.push(out);
    return this;
  }

  /** Brighten the faces picked by `edge` (from the flat face normal), unevenly along their length. */
  private rub(m: MatKey, g: THREE.BufferGeometry, edge: (x: number, y: number, z: number) => boolean) {
    const w = WEAR[m];
    if (!w || !this.fine) return g;
    const P = g.attributes.position as THREE.BufferAttribute, c = new Float32Array(P.count * 3).fill(1);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < P.count; i += 3) {
      a.fromBufferAttribute(P, i);
      b.fromBufferAttribute(P, i + 1).sub(a);
      d.fromBufferAttribute(P, i + 2).sub(a);
      b.cross(d).normalize();
      if (!edge(Math.abs(b.x), Math.abs(b.y), Math.abs(b.z))) continue;
      for (let j = i; j < i + 3; j++) {
        const h = Math.abs(Math.sin(P.getX(j) * 911 + P.getY(j) * 727 + P.getZ(j) * 353));
        c.fill(1 + (w - 1) * (0.35 + 0.65 * h), j * 3, j * 3 + 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }

  private place(m: MatKey, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, crease = 0.7) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    return this.add(m, g, crease);
  }

  box(m: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, r = 0) {
    let g: THREE.BufferGeometry = r > 0 ? new RoundedBoxGeometry(w, h, d, this.fine ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
    if (g.index) g = g.toNonIndexed();
    if (r > 0) this.rub(m, g, (a, b, c) => Math.max(a, b, c) < 0.93);
    return this.place(m, g, x, y, z, rx, ry, rz, r > 0 ? 0.7 : 0);
  }

  /** Side view cut out of a plate `w` wide: points are [z, y], the muzzle toward -z. */
  prof(m: MatKey, w: number, pts: P2[], o: ProfileOpts = {}) {
    const bev = this.fine ? Math.min(o.bev ?? 0.0025, w * 0.4) : 0;
    const shape = outline(new THREE.Shape(), pts, o.r ?? 0.003);
    for (const h of o.holes ?? []) shape.holes.push(outline(new THREE.Path(), h, o.r ?? 0.003));
    let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: w - bev * 2, steps: 1, curveSegments: this.fine ? 4 : 1, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1 });
    if (g.index) g = g.toNonIndexed();
    g.translate(0, 0, -(w / 2 - bev));
    this.rub(m, g, (_a, _b, c) => c > 0.15 && c < 0.95);
    g.rotateY(-Math.PI / 2);
    g.translate(o.x ?? 0, 0, 0);
    return this.add(m, g, 0.6);
  }

  /** Turned on a lathe around an axis along Z: points are [z, radius]. */
  turn(m: MatKey, x: number, y: number, pts: P2[], seg = 20) {
    const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), this.fine ? seg : Math.min(8, seg));
    // the lathe axis is Y; keep the winding outward whichever way the points run
    if (pts[0][0] > pts[pts.length - 1][0]) g.index!.array.reverse();
    g.rotateX(Math.PI / 2);
    g.translate(x, y, 0);
    return this.add(m, g, 0.6);
  }

  /** Turned around a vertical axis: points are [y, radius]. */
  turnY(m: MatKey, x: number, z: number, pts: P2[], seg = 16) {
    const g = new THREE.LatheGeometry(pts.map(([y, r]) => new THREE.Vector2(r, y)), this.fine ? seg : Math.min(8, seg));
    if (pts[0][0] > pts[pts.length - 1][0]) g.index!.array.reverse();
    g.translate(x, 0, z);
    return this.add(m, g, 0.6);
  }

  /** Cylinder along Z. */
  cylZ(m: MatKey, r: number, len: number, x: number, y: number, z: number, seg = 16, r2 = r) {
    return this.place(m, new THREE.CylinderGeometry(r2, r, len, this.fine ? seg : Math.min(8, seg)), x, y, z, Math.PI / 2);
  }
  cylY(m: MatKey, r: number, len: number, x: number, y: number, z: number, seg = 12, rx = 0, rz = 0) {
    return this.place(m, new THREE.CylinderGeometry(r, r, len, this.fine ? seg : Math.min(6, seg)), x, y, z, rx, 0, rz);
  }
  cylX(m: MatKey, r: number, len: number, x: number, y: number, z: number, seg = 12) {
    return this.place(m, new THREE.CylinderGeometry(r, r, len, this.fine ? seg : Math.min(6, seg)), x, y, z, 0, 0, Math.PI / 2);
  }
  sphere(m: MatKey, r: number, x: number, y: number, z: number, sy = 1) {
    const g = new THREE.SphereGeometry(r, this.fine ? 16 : 8, this.fine ? 12 : 6);
    g.scale(1, sy, 1);
    return this.place(m, g, x, y, z, 0, 0, 0, 0);
  }
  /** Ring around Z (or X with `side`). */
  ring(m: MatKey, r: number, t: number, x: number, y: number, z: number, side = false) {
    return this.place(m, new THREE.TorusGeometry(r, t, this.fine ? 8 : 4, this.fine ? 24 : 10), x, y, z, 0, side ? Math.PI / 2 : 0, 0, 0);
  }

  // ---- things most guns have
  /** Pins or rivets right through a part `w` wide, showing on both sides. */
  pins(m: MatKey, w: number, r: number, ...at: P2[]) {
    if (this.fine) for (const [z, y] of at) this.cylX(m, r, w, 0, y, z, 10);
    return this;
  }
  /** Slotted screws on both sides. */
  screws(w: number, r: number, ...at: P2[]) {
    if (this.fine)
      for (const [z, y] of at) {
        this.cylX('metalWorn', r, w, 0, y, z, 12);
        this.box('dark', w + 0.0004, r * 0.35, r * 1.6, 0, y, z, 0.6 + z * 40);
      }
    return this;
  }
  /** Dark slots on both sides. */
  slots(w: number, h: number, d: number, y: number, ...zs: number[]) {
    if (this.fine) for (const z of zs) this.box('dark', w, h, d, 0, y, z, 0, 0, 0, Math.min(h, d) * 0.45);
    return this;
  }
  /** Bow from zf (front) to zb (back) hanging `drop` below y, and the trigger inside it. */
  guard(m: MatKey, zf: number, zb: number, y: number, drop: number, w = 0.012) {
    const t = 0.0038;
    this.prof(m, w, [[zf, y], [zb, y], [zb + 0.002, y - drop * 0.8], [zb - 0.012, y - drop], [zf + 0.01, y - drop], [zf, y - drop * 0.7]], {
      r: 0.008, bev: 0.0012,
      holes: [[[zf + t, y - t * 0.6], [zb - t, y - t * 0.6], [zb - t, y - drop * 0.78], [zb - 0.013, y - drop + t], [zf + 0.012, y - drop + t], [zf + t, y - drop * 0.68]]],
    });
    const z = zb - (zb - zf) * 0.42;
    return this.prof('metalWorn', 0.007, [[z - 0.004, y], [z + 0.005, y], [z + 0.003, y - drop * 0.4], [z - 0.004, y - drop * 0.8], [z - 0.009, y - drop * 0.82], [z - 0.005, y - drop * 0.42]], { r: 0.003, bev: 0.001 });
  }
  /** Pistol grip raked back, hanging from [z, y], with a textured panel. */
  grip(m: MatKey, z: number, y: number, w = 0.032, len = 0.108) {
    const k = len / 0.108;
    this.prof(m, w, [[z - 0.02, y], [z + 0.026, y + 0.004], [z + 0.03, y - 0.018 * k], [z + 0.05, y - 0.098 * k], [z + 0.046, y - len], [z + 0.004, y - len - 0.003], [z + 0.004, y - 0.08 * k], [z - 0.004, y - 0.05 * k], [z - 0.008, y - 0.022 * k]], { r: 0.008, bev: 0.007 });
    if (this.fine) for (let i = 0; i < 10; i++) this.prof(m, w + 0.0016, [[z + 0.004 + i * 0.0018, y - 0.03 * k - i * 0.0062], [z + 0.025 + i * 0.0018, y - 0.03 * k - i * 0.0062], [z + 0.0257 + i * 0.0018, y - 0.0332 * k - i * 0.0062], [z + 0.0047 + i * 0.0018, y - 0.0332 * k - i * 0.0062]], { r: 0.0005, bev: 0.0006 });
    return this;
  }
  /** Picatinny rail along Z. */
  rail(y: number, z0: number, z1: number, w = 0.021) {
    this.box('metal', w * 0.76, 0.006, z1 - z0, 0, y, (z0 + z1) / 2);
    if (!this.fine) return this.box('metal', w, 0.004, z1 - z0, 0, y + 0.005, (z0 + z1) / 2);
    for (let z = z0 + 0.004; z < z1; z += 0.0098) this.box('metal', w, 0.0052, 0.0052, 0, y + 0.0045, z, 0, 0, 0, 0.0012);
    return this;
  }

  build(castShadow = false) {
    const mm = materials();
    for (const [k, arr] of this.geos) {
      const g = mergeGeometries(arr);
      if (!g) continue;
      const mesh = new THREE.Mesh(g, mm[k]);
      mesh.castShadow = castShadow;
      this.group.add(mesh);
    }
    this.geos.clear();
    return this.group;
  }
}
