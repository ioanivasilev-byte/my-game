import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/AssetManager';
import type { CollisionWorld } from './CollisionWorld';

/** Procedurally modelled boxy Eastern-European sedan with extruded body profile, glass, wheels and lights. */

const paintCache = new Map<string, THREE.Material>();
function paint(color: number, rusty: boolean) {
  const key = color + '|' + rusty;
  let m = paintCache.get(key);
  if (!m) {
    const rust = assets.tex('green_metal_rust');
    m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: rusty ? 0.75 : 0.42,
      metalness: 0.35,
      clearcoat: rusty ? 0.05 : 0.45,
      clearcoatRoughness: 0.35,
      roughnessMap: rust.arm,
      normalMap: rusty ? rust.normal : null,
      normalScale: new THREE.Vector2(0.6, 0.6),
    });
    paintCache.set(key, m);
  }
  return m;
}

const shared = {
  glass: null as THREE.Material | null,
  dark: null as THREE.Material | null,
  chrome: null as THREE.Material | null,
  tire: null as THREE.Material | null,
  light: null as THREE.Material | null,
  tail: null as THREE.Material | null,
  char: null as THREE.Material | null,
  rim: null as THREE.Material | null,
};
function materials() {
  if (!shared.glass) {
    shared.glass = new THREE.MeshPhysicalMaterial({ color: 0x1a2226, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.75, envMapIntensity: 1.8 });
    shared.dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.7, metalness: 0.3 });
    shared.chrome = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.2, metalness: 1 });
    shared.tire = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.92, metalness: 0 });
    shared.light = new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.1, metalness: 0.3, emissive: 0x000000 });
    shared.tail = new THREE.MeshStandardMaterial({ color: 0x6a0e0a, roughness: 0.2, metalness: 0.2 });
    const r = assets.tex('green_metal_rust');
    shared.char = new THREE.MeshStandardMaterial({ color: 0x2a2420, map: r.map, normalMap: r.normal, roughness: 0.95, metalness: 0.4 });
    shared.rim = new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.45, metalness: 0.85 });
  }
  return shared as { [K in keyof typeof shared]: THREE.Material };
}

function bodyShape() {
  const s = new THREE.Shape();
  const wr = 0.36;
  s.moveTo(2.12, 0.3);
  s.lineTo(1.66, 0.3);
  s.absarc(1.3, 0.3, wr, 0, Math.PI, false);
  s.lineTo(-0.94, 0.3);
  s.absarc(-1.3, 0.3, wr, 0, Math.PI, false);
  s.lineTo(-2.1, 0.3);
  s.lineTo(-2.16, 0.62);
  s.lineTo(-2.08, 0.84);
  s.lineTo(-1.25, 0.88);
  s.lineTo(0.95, 0.88);
  s.lineTo(1.95, 0.8);
  s.lineTo(2.14, 0.66);
  s.lineTo(2.12, 0.3);
  return s;
}

function cabinShape(inset = 0) {
  const s = new THREE.Shape();
  s.moveTo(-1.22 + inset, 0.86);
  s.lineTo(-0.88 + inset, 1.36 - inset);
  s.lineTo(0.32 - inset, 1.38 - inset);
  s.lineTo(0.92 - inset, 0.86);
  s.lineTo(-1.22 + inset, 0.86);
  return s;
}

let geoCache: Record<string, THREE.BufferGeometry> | null = null;
function geometries() {
  if (geoCache) return geoCache;
  const W = 1.62;
  const body = new THREE.ExtrudeGeometry(bodyShape(), { depth: W - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 10 });
  body.translate(0, 0, -(W - 0.12) / 2);
  const glass = new THREE.ExtrudeGeometry(cabinShape(0), { depth: W - 0.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
  glass.translate(0, 0, -(W - 0.3) / 2);
  // roof + pillars
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateZ(rz);
    g.translate(x, y, z);
    parts.push(g.toNonIndexed());
  };
  box(1.24, 0.06, W - 0.22, -0.28, 1.4, 0);
  for (const z of [-(W - 0.3) / 2 - 0.03, (W - 0.3) / 2 + 0.03]) {
    box(0.08, 0.62, 0.06, -1.05, 1.11, z, -0.6); // C pillar
    box(0.07, 0.6, 0.06, 0.64, 1.11, z, 0.72); // A pillar
    box(0.07, 0.5, 0.06, -0.25, 1.12, z, 0); // B pillar
  }
  const roof = mergeGeometries(parts)!;
  // trim: bumpers, grille, mirrors, door seams
  const trimParts: THREE.BufferGeometry[] = [];
  const tb = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    trimParts.push(g.toNonIndexed());
  };
  tb(0.12, 0.14, W + 0.04, 2.2, 0.42, 0);
  tb(0.12, 0.14, W + 0.04, -2.2, 0.42, 0);
  tb(0.04, 0.18, 0.9, 2.17, 0.62, 0); // grille
  tb(0.12, 0.08, 0.08, 0.7, 0.98, W / 2 + 0.08); // mirrors
  tb(0.12, 0.08, 0.08, 0.7, 0.98, -W / 2 - 0.08);
  tb(0.02, 0.5, W + 0.005, 0.85, 0.58, 0); // door seams
  tb(0.02, 0.5, W + 0.005, -0.3, 0.58, 0);
  tb(2.2, 0.04, W + 0.01, -0.1, 0.45, 0); // rubbing strip
  const trim = mergeGeometries(trimParts)!;
  const lights: THREE.BufferGeometry[] = [];
  for (const z of [-0.55, 0.55]) {
    const g = new THREE.BoxGeometry(0.06, 0.16, 0.3);
    g.translate(2.16, 0.64, z);
    lights.push(g.toNonIndexed());
  }
  const head = mergeGeometries(lights)!;
  const tails: THREE.BufferGeometry[] = [];
  for (const z of [-0.6, 0.6]) {
    const g = new THREE.BoxGeometry(0.06, 0.14, 0.34);
    g.translate(-2.17, 0.66, z);
    tails.push(g.toNonIndexed());
  }
  const tail = mergeGeometries(tails)!;
  const tire = new THREE.TorusGeometry(0.24, 0.1, 10, 22);
  const rim = new THREE.CylinderGeometry(0.17, 0.17, 0.16, 16);
  rim.rotateX(Math.PI / 2);
  geoCache = { body, glass, roof, trim, head, tail, tire, rim };
  return geoCache;
}

export interface CarOpts {
  color?: number;
  burned?: boolean;
  rusty?: boolean;
  doorOpen?: boolean;
  /** Ground height (default 0). */
  y?: number;
}

export function createCar(o: CarOpts = {}) {
  const g = geometries();
  const m = materials();
  const group = new THREE.Group();
  const bodyMat = o.burned ? m.char : paint(o.color ?? 0x7a8a6a, !!o.rusty);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  add(g.body, bodyMat);
  add(g.roof, bodyMat);
  if (!o.burned) add(g.glass, m.glass);
  else {
    const gl = add(g.glass, m.dark);
    gl.scale.set(0.98, 0.99, 0.96);
  }
  add(g.trim, o.burned ? m.char : m.dark);
  add(g.head, o.burned ? m.char : m.light);
  add(g.tail, o.burned ? m.char : m.tail);
  // wheels
  for (const [x, z] of [[1.3, 0.74], [1.3, -0.74], [-1.3, 0.74], [-1.3, -0.74]]) {
    if (o.burned) {
      const r = add(g.rim, m.char);
      r.position.set(x, 0.18, z);
    } else {
      const t = add(g.tire, m.tire);
      t.position.set(x, 0.32, z);
      const r = add(g.rim, m.rim);
      r.position.set(x, 0.32, z);
    }
  }
  if (o.burned) {
    group.rotation.z = 0.03;
    group.position.y = -0.12;
  }
  // Low detail version for distance
  const low = new THREE.Group();
  const lb = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.6, 1.6), bodyMat);
  lb.position.y = 0.6;
  const lc = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 1.4), o.burned ? m.char : m.glass);
  lc.position.set(-0.2, 1.12, 0);
  low.add(lb, lc);
  low.children.forEach((c) => ((c as THREE.Mesh).castShadow = true));
  const lod = new THREE.LOD();
  lod.addLevel(group, 0);
  lod.addLevel(low, 70);
  return lod;
}

/** A parked car that explosions (or enough gunfire) can set alight and blow up. */
export interface CarRecord {
  kind: 'car';
  object: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  rotY: number;
  health: number;
  /** Seconds until it explodes once burning (<0 = not burning). */
  fuse: number;
  destroyed: boolean;
  lastAttacker: import('../core/types').Combatant | null;
  /** Vertex ranges of this car inside statically merged meshes. */
  pieces: { mesh: THREE.Mesh; start: number; count: number; saved?: Float32Array }[];
  wreck: THREE.Object3D | null;
  /** Seconds the wreck keeps burning. */
  burn: number;
}

/** Cars placed while building the current map (collected by the game into Breakables). */
export const placedCars: CarRecord[] = [];

/** Place a car with collision. rotY in radians. */
export function placeCar(parent: THREE.Object3D, col: CollisionWorld, x: number, z: number, rotY: number, o: CarOpts = {}) {
  const car = createCar(o);
  const y = o.y ?? 0;
  car.position.set(x, y, z);
  car.rotation.y = rotY;
  parent.add(car);
  const rec: CarRecord | undefined = o.burned ? undefined : { kind: 'car', object: car, x, y, z, rotY, health: 320, fuse: -1, destroyed: false, lastAttacker: null, pieces: [], wreck: null, burn: 0 };
  if (rec) {
    placedCars.push(rec);
    car.traverse((m) => (m.userData.car = rec));
  }
  // colliders: approximate with two boxes oriented to nearest axis
  const alongX = Math.abs(Math.cos(rotY)) > 0.7;
  const L = 4.3, W = 1.7;
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  // for diagonal cars use a slightly smaller square
  if (Math.abs(Math.cos(rotY)) > 0.92 || Math.abs(Math.sin(rotY)) > 0.92) {
    col.add(x - hx, y, z - hz, x + hx, y + 0.92, z + hz, 'metal', rec);
    const fx = Math.cos(rotY), fz = -Math.sin(rotY);
    const cx = x - fx * 0.15, cz = z - fz * 0.15;
    const chx = alongX ? 1.1 : 0.72, chz = alongX ? 0.72 : 1.1;
    col.add(cx - chx, y + 0.92, cz - chz, cx + chx, y + 1.42, cz + chz, 'metal', rec);
  } else {
    col.add(x - 1.6, y, z - 1.6, x + 1.6, y + 1.3, z + 1.6, 'metal', rec);
  }
  return car;
}

/** Burned-out city bus shell. */
export function createBus(parent: THREE.Object3D, col: CollisionWorld, x: number, z: number, alongX: boolean, y = 0) {
  const m = materials();
  const group = new THREE.Group();
  const L = 11, W = 2.5, H = 3.0;
  const rust = assets.tex('green_metal_rust');
  const shell = new THREE.MeshStandardMaterial({ color: 0x6e5a40, map: rust.map, normalMap: rust.normal, roughness: 0.9, metalness: 0.5 });
  const parts: THREE.BufferGeometry[] = [];
  const b = (w: number, h: number, d: number, px: number, py: number, pz: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(px, py, pz);
    parts.push(g.toNonIndexed());
  };
  b(L, 1.0, 0.08, 0, 0.9, W / 2); // lower sides
  b(L, 1.0, 0.08, 0, 0.9, -W / 2);
  b(L, 0.35, 0.08, 0, H - 0.17, W / 2); // top band
  b(L, 0.35, 0.08, 0, H - 0.17, -W / 2);
  for (let i = 0; i <= 7; i++) {
    const px = -L / 2 + (i * L) / 7;
    b(0.12, H - 1.4, 0.08, px, 1.4 + (H - 1.75) / 2, W / 2);
    b(0.12, H - 1.4, 0.08, px, 1.4 + (H - 1.75) / 2, -W / 2);
  }
  b(L, 0.08, W, 0, H, 0); // roof
  b(0.08, H - 0.4, W, -L / 2, 0.4 + (H - 0.4) / 2, 0);
  b(0.08, 1.0, W, L / 2, 0.9, 0);
  b(L, 0.1, W, 0, 0.45, 0); // floor
  const shellGeo = mergeGeometries(parts)!;
  const sm = new THREE.Mesh(shellGeo, shell);
  sm.castShadow = sm.receiveShadow = true;
  group.add(sm);
  const wheels = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14);
  wheels.rotateX(Math.PI / 2);
  for (const px of [-3.5, 3.5])
    for (const pz of [-1.1, 1.1]) {
      const w = new THREE.Mesh(wheels, m.char);
      w.position.set(px, 0.32, pz);
      group.add(w);
    }
  group.position.set(x, y, z);
  group.rotation.y = alongX ? 0 : Math.PI / 2;
  group.rotation.z = 0.02;
  parent.add(group);
  const hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2;
  // walls of bus as colliders: lower body solid, roof
  if (alongX) {
    col.add(x - hx, y + 0, z + W / 2 - 0.1, x + hx, y + 1.4, z + W / 2 + 0.05, 'metal');
    col.add(x - hx, y + 0, z - W / 2 - 0.05, x + hx, y + 1.4, z - W / 2 + 0.1, 'metal');
    col.add(x - hx - 0.05, y + 0, z - hz, x - hx + 0.1, y + H, z + hz, 'metal');
    col.add(x - hx, y + H - 0.1, z - hz, x + hx, y + H + 0.05, z + hz, 'metal');
    col.add(x - hx, y + 0, z - hz, x + hx, y + 0.5, z + hz, 'metal');
  } else {
    col.add(x - hx, y + 0, z - hz, x + hx, y + 1.4, z + hz, 'metal');
    col.add(x - hx, y + H - 0.1, z - hz, x + hx, y + H + 0.05, z + hz, 'metal');
  }
  return group;
}
