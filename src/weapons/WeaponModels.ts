import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { assets } from '../assets/AssetManager';
import { reticleTexture } from '../assets/ProceduralTextures';

/**
 * Procedurally modelled firearms. Forward is -Z, up is +Y, origin at the pistol grip.
 * Each model exposes animated sub-parts (mag, bolt, slide, pump) and anchor points.
 */

type MatKey = 'metal' | 'metalWorn' | 'polymer' | 'polymerTan' | 'wood' | 'glass' | 'brass' | 'rubber' | 'reticle';
let mats: Record<MatKey, THREE.Material> | null = null;

function materials() {
  if (mats) return mats;
  const wood = assets.textures.get('old_wood_floor');
  const metalTex = assets.textures.get('metal_plate');
  mats = {
    metal: new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.48, metalness: 0.6, normalMap: metalTex?.normal ?? null, normalScale: new THREE.Vector2(0.15, 0.15) }),
    metalWorn: new THREE.MeshStandardMaterial({ color: 0x3e4044, roughness: 0.4, metalness: 0.7 }),
    polymer: new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.72, metalness: 0.05 }),
    polymerTan: new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.75, metalness: 0.02 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a4a24, map: wood?.map ?? null, normalMap: wood?.normal ?? null, roughness: 0.55, metalness: 0 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x223844, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.35, envMapIntensity: 2 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.3, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.95, metalness: 0 }),
    reticle: new THREE.MeshBasicMaterial({ map: reticleTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(4, 1, 1) }),
  };
  return mats;
}

/** Accumulates primitive geometry per material and emits merged meshes. */
class Part {
  private geos = new Map<MatKey, THREE.BufferGeometry[]>();
  constructor(readonly group = new THREE.Group()) {}

  private push(m: MatKey, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const ng = g.index ? g.toNonIndexed() : g;
    for (const a of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(a)) ng.deleteAttribute(a);
    let arr = this.geos.get(m);
    if (!arr) this.geos.set(m, (arr = []));
    arr.push(ng);
  }
  box(m: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, r = 0) {
    const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
    this.push(m, g, x, y, z, rx, ry, rz);
    return this;
  }
  /** Cylinder along Z. */
  cylZ(m: MatKey, r: number, len: number, x: number, y: number, z: number, seg = 16, r2?: number) {
    const g = new THREE.CylinderGeometry(r2 ?? r, r, len, seg);
    g.rotateX(Math.PI / 2);
    this.push(m, g, x, y, z);
    return this;
  }
  cylY(m: MatKey, r: number, len: number, x: number, y: number, z: number, seg = 12) {
    this.push(m, new THREE.CylinderGeometry(r, r, len, seg), x, y, z);
    return this;
  }
  cylX(m: MatKey, r: number, len: number, x: number, y: number, z: number, seg = 12) {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.rotateZ(Math.PI / 2);
    this.push(m, g, x, y, z);
    return this;
  }
  sphere(m: MatKey, r: number, x: number, y: number, z: number) {
    this.push(m, new THREE.SphereGeometry(r, 12, 8), x, y, z);
    return this;
  }
  build(castShadow = false) {
    const mm = materials();
    for (const [k, arr] of this.geos) {
      const g = mergeGeometries(arr);
      if (!g) continue;
      const mesh = new THREE.Mesh(g, mm[k]);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = false;
      this.group.add(mesh);
    }
    this.geos.clear();
    return this.group;
  }
}

export interface WeaponModel {
  root: THREE.Group;
  mag: THREE.Group | null;
  bolt: THREE.Group | null;
  slide: THREE.Group | null;
  pump: THREE.Group | null;
  muzzle: THREE.Object3D;
  ejector: THREE.Object3D;
  /** Point the eye looks through when aiming. */
  sight: THREE.Object3D;
  /** Where the left hand holds the gun. */
  leftHand: THREE.Object3D;
  rightHand: THREE.Object3D;
  /** Magazine well (left-hand target during reload). */
  magWell: THREE.Object3D;
  boltHandle: THREE.Object3D;
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function redDot(p: Part, root: THREE.Group, y: number, z: number) {
  // mount + housing + lens
  p.box('metal', 0.03, 0.012, 0.05, 0, y - 0.028, z);
  // open housing: base, side walls and roof so the shooter can look through it
  p.box('polymer', 0.036, 0.008, 0.062, 0, y - 0.02, z);
  p.box('polymer', 0.006, 0.036, 0.062, 0.016, y - 0.002, z);
  p.box('polymer', 0.006, 0.036, 0.062, -0.016, y - 0.002, z);
  p.box('polymer', 0.036, 0.006, 0.062, 0, y + 0.017, z);
  for (const dz of [-0.032, 0.032]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0185, 0.0035, 8, 24), materials().metal);
    ring.position.set(0, y - 0.0015, z + dz);
    root.add(ring);
  }
  p.box('polymer', 0.012, 0.012, 0.02, 0.022, y, z);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.017, 20), materials().glass);
  lens.position.set(0, y + 0.002, z - 0.03);
  root.add(lens);
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(0.009, 0.009), materials().reticle);
  dot.position.set(0, y + 0.002, z - 0.03);
  dot.renderOrder = 10;
  root.add(dot);
}

/** Picatinny rail segment along Z. */
function rail(p: Part, y: number, z0: number, z1: number, w = 0.022) {
  p.box('metal', w, 0.006, z1 - z0, 0, y, (z0 + z1) / 2);
  for (let z = z0 + 0.006; z < z1; z += 0.01) p.box('metal', w + 0.002, 0.004, 0.005, 0, y + 0.005, z);
}

/** Viewmodel gloved hands + sleeves are built separately; this builds the weapon only. */
export function buildWeapon(id: string, world = false): WeaponModel {
  const root = new THREE.Group();
  root.name = 'weapon:' + id;
  const p = new Part(new THREE.Group());
  root.add(p.group);
  let mag: THREE.Group | null = null, bolt: THREE.Group | null = null, slide: THREE.Group | null = null, pump: THREE.Group | null = null;
  const muzzle = anchor(root, 0, 0, 0);
  const ejector = anchor(root, 0.03, 0.05, -0.08);
  const sight = anchor(root, 0, 0.08, 0);
  const leftHand = anchor(root, 0, 0, -0.3);
  const rightHand = anchor(root, 0, -0.04, 0.02);
  const magWell = anchor(root, 0, -0.05, -0.15);
  const boltHandle = anchor(root, 0.04, 0.04, -0.15);

  if (id === 'ak') {
    // receiver
    p.box('metal', 0.048, 0.07, 0.4, 0, 0.035, -0.14, 0, 0, 0, 0.006);
    p.box('metalWorn', 0.046, 0.022, 0.32, 0, 0.078, -0.11, 0, 0, 0, 0.01); // dust cover
    p.box('metal', 0.05, 0.012, 0.06, 0, 0.0, -0.02); // trigger area
    p.box('metal', 0.006, 0.03, 0.06, 0, -0.022, -0.035); // trigger guard
    p.box('metal', 0.006, 0.022, 0.006, 0, -0.01, -0.02, 0.3); // trigger
    // pistol grip
    p.box('polymer', 0.034, 0.11, 0.04, 0, -0.06, 0.03, 0.32, 0, 0, 0.008);
    // stock (wood)
    p.box('wood', 0.04, 0.07, 0.12, 0, 0.03, 0.12, 0, 0, 0, 0.008);
    p.box('wood', 0.042, 0.11, 0.16, 0, 0.0, 0.25, -0.12, 0, 0, 0.01);
    p.box('rubber', 0.044, 0.13, 0.016, 0, -0.012, 0.335, -0.12);
    // handguard (wood lower + upper)
    p.box('wood', 0.054, 0.058, 0.2, 0, 0.02, -0.44, 0, 0, 0, 0.012);
    p.box('wood', 0.044, 0.03, 0.16, 0, 0.087, -0.43, 0, 0, 0, 0.01);
    p.box('metal', 0.058, 0.012, 0.012, 0, 0.03, -0.345);
    // barrel, gas tube, front sight
    p.cylZ('metal', 0.012, 0.42, 0, 0.04, -0.69);
    p.cylZ('metalWorn', 0.011, 0.2, 0, 0.088, -0.62);
    p.box('metal', 0.03, 0.05, 0.03, 0, 0.065, -0.78);
    p.box('metal', 0.006, 0.03, 0.006, 0, 0.098, -0.78);
    p.cylZ('metal', 0.018, 0.07, 0, 0.04, -0.93, 12); // muzzle brake
    p.box('metal', 0.004, 0.012, 0.03, 0.019, 0.048, -0.93);
    p.box('metal', 0.004, 0.012, 0.03, -0.019, 0.048, -0.93);
    // rear sight + side rail and optic
    p.box('metal', 0.03, 0.016, 0.05, 0, 0.095, -0.24);
    rail(p, 0.096, -0.2, -0.02);
    redDot(p, root, 0.131, -0.1);
    sight.position.set(0, 0.133, -0.1);
    // magazine (curved)
    mag = new THREE.Group();
    const mp = new Part(mag);
    for (let i = 0; i < 5; i++) {
      const a = 0.11 + i * 0.075;
      mp.box('metal', 0.03, 0.05, 0.07, 0, -0.025 - i * 0.042, -0.175 - i * 0.012 - i * i * 0.0025, a, 0, 0, 0.004);
    }
    mp.box('metal', 0.034, 0.012, 0.07, 0, -0.235, -0.24, 0.46);
    mp.build(world);
    mag.position.set(0, 0, 0);
    root.add(mag);
    magWell.position.set(0, -0.02, -0.18);
    // charging handle
    bolt = new THREE.Group();
    const bp = new Part(bolt);
    bp.box('metalWorn', 0.025, 0.014, 0.03, 0.035, 0.055, -0.13);
    bp.cylX('metalWorn', 0.008, 0.02, 0.05, 0.055, -0.13);
    bp.build(world);
    root.add(bolt);
    boltHandle.position.set(0.055, 0.055, -0.13);
    muzzle.position.set(0, 0.04, -0.98);
    ejector.position.set(0.03, 0.06, -0.12);
    leftHand.position.set(-0.005, 0.005, -0.43);
  } else if (id === 'smg') {
    p.box('polymer', 0.05, 0.085, 0.36, 0, 0.03, -0.12, 0, 0, 0, 0.012);
    p.box('metal', 0.04, 0.02, 0.3, 0, 0.083, -0.12, 0, 0, 0, 0.004);
    rail(p, 0.095, -0.24, 0.0);
    p.box('polymer', 0.034, 0.1, 0.04, 0, -0.055, 0.03, 0.25, 0, 0, 0.008);
    p.box('polymer', 0.008, 0.035, 0.07, 0, -0.025, -0.035); // trigger guard
    p.box('polymer', 0.046, 0.05, 0.12, 0, 0.0, -0.38, 0, 0, 0, 0.01); // front grip area
    p.box('polymer', 0.03, 0.07, 0.035, 0, -0.055, -0.36, -0.1, 0, 0, 0.008); // vertical grip
    p.cylZ('metal', 0.016, 0.12, 0, 0.035, -0.5, 14); // shroud
    p.cylZ('metal', 0.02, 0.09, 0, 0.035, -0.6, 14); // suppressor-style compensator
    // folding wire stock
    p.box('metal', 0.008, 0.008, 0.22, 0.02, 0.05, 0.16);
    p.box('metal', 0.008, 0.008, 0.22, -0.02, 0.05, 0.16);
    p.box('metal', 0.008, 0.008, 0.2, 0.02, -0.02, 0.17, 0.3);
    p.box('metal', 0.008, 0.008, 0.2, -0.02, -0.02, 0.17, 0.3);
    p.box('rubber', 0.05, 0.11, 0.016, 0, 0.02, 0.27);
    // holographic sight
    p.box('polymer', 0.044, 0.016, 0.08, 0, 0.11, -0.1, 0, 0, 0, 0.004);
    p.box('polymer', 0.006, 0.05, 0.08, 0.021, 0.14, -0.1);
    p.box('polymer', 0.006, 0.05, 0.08, -0.021, 0.14, -0.1);
    p.box('polymer', 0.048, 0.008, 0.08, 0, 0.168, -0.1);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.042), materials().glass);
    lens.position.set(0, 0.14, -0.13);
    root.add(lens);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.006, 0.0075, 24), materials().reticle);
    ring.position.set(0, 0.14, -0.13);
    root.add(ring);
    const dot = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.004), materials().reticle);
    dot.position.set(0, 0.14, -0.13);
    root.add(dot);
    sight.position.set(0, 0.14, -0.1);
    mag = new THREE.Group();
    const mp = new Part(mag);
    mp.box('metal', 0.026, 0.2, 0.032, 0, -0.1, -0.16, 0.08, 0, 0, 0.004);
    mp.box('polymer', 0.03, 0.014, 0.038, 0, -0.205, -0.17, 0.08);
    mp.build(world);
    root.add(mag);
    magWell.position.set(0, -0.02, -0.16);
    bolt = new THREE.Group();
    const bp = new Part(bolt);
    bp.box('metal', 0.012, 0.014, 0.04, -0.03, 0.06, -0.3);
    bp.build(world);
    root.add(bolt);
    boltHandle.position.set(-0.035, 0.06, -0.3);
    muzzle.position.set(0, 0.035, -0.65);
    ejector.position.set(0.03, 0.05, -0.1);
    leftHand.position.set(0, -0.06, -0.36);
  } else if (id === 'sniper') {
    // chassis/stock (tan)
    p.box('polymerTan', 0.05, 0.07, 0.42, 0, 0.0, -0.08, 0, 0, 0, 0.012);
    p.box('polymerTan', 0.045, 0.12, 0.2, 0, -0.01, 0.22, -0.08, 0, 0, 0.014);
    p.box('polymerTan', 0.04, 0.03, 0.12, 0, 0.065, 0.2, 0, 0, 0, 0.01); // cheek rest
    p.box('rubber', 0.048, 0.14, 0.02, 0, -0.01, 0.33, -0.08);
    p.box('polymerTan', 0.034, 0.1, 0.04, 0, -0.065, 0.06, 0.35, 0, 0, 0.008);
    p.box('polymerTan', 0.052, 0.05, 0.3, 0, 0.0, -0.42, 0, 0, 0, 0.012); // forend
    // receiver + barrel
    p.cylZ('metal', 0.022, 0.24, 0, 0.055, -0.08, 18);
    p.cylZ('metal', 0.014, 0.62, 0, 0.055, -0.5, 14, 0.011);
    p.box('metal', 0.03, 0.03, 0.08, 0, 0.055, -0.85, 0, 0, 0, 0.004); // brake
    for (const z of [-0.83, -0.86]) p.box('metal', 0.034, 0.012, 0.008, 0, 0.055, z);
    // bipod folded
    p.box('metal', 0.008, 0.008, 0.2, 0.012, -0.03, -0.62);
    p.box('metal', 0.008, 0.008, 0.2, -0.012, -0.03, -0.62);
    // scope
    rail(p, 0.082, -0.22, 0.04);
    p.cylZ('metal', 0.02, 0.32, 0, 0.13, -0.08, 20);
    p.cylZ('metal', 0.03, 0.09, 0, 0.13, -0.27, 20, 0.02);
    p.cylZ('metal', 0.026, 0.07, 0, 0.13, 0.1, 20);
    p.cylY('metal', 0.014, 0.03, 0, 0.158, -0.08);
    p.cylX('metal', 0.013, 0.03, 0.025, 0.13, -0.08);
    p.box('metal', 0.03, 0.04, 0.02, 0, 0.1, -0.18);
    p.box('metal', 0.03, 0.04, 0.02, 0, 0.1, 0.0);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.027, 20), materials().glass);
    lens.position.set(0, 0.13, -0.316);
    root.add(lens);
    sight.position.set(0, 0.13, 0.14);
    mag = new THREE.Group();
    const mp = new Part(mag);
    mp.box('metal', 0.03, 0.07, 0.08, 0, -0.06, -0.12, 0, 0, 0, 0.004);
    mp.build(world);
    root.add(mag);
    magWell.position.set(0, -0.03, -0.12);
    bolt = new THREE.Group();
    const bp = new Part(bolt);
    bp.cylX('metalWorn', 0.006, 0.06, 0.05, 0.055, 0.0);
    bp.sphere('metal', 0.012, 0.08, 0.055, 0.0);
    bp.build(world);
    root.add(bolt);
    boltHandle.position.set(0.08, 0.055, 0.0);
    muzzle.position.set(0, 0.055, -0.9);
    ejector.position.set(0.03, 0.07, -0.05);
    leftHand.position.set(0, -0.015, -0.42);
  } else if (id === 'shotgun') {
    p.box('metal', 0.048, 0.07, 0.24, 0, 0.03, -0.08, 0, 0, 0, 0.008);
    p.box('polymer', 0.034, 0.1, 0.04, 0, -0.055, 0.04, 0.3, 0, 0, 0.008);
    p.box('polymer', 0.04, 0.07, 0.14, 0, 0.02, 0.12, 0, 0, 0, 0.008);
    p.box('polymer', 0.044, 0.12, 0.16, 0, -0.01, 0.25, -0.12, 0, 0, 0.012);
    p.box('rubber', 0.046, 0.14, 0.02, 0, -0.02, 0.335, -0.12);
    p.cylZ('metal', 0.016, 0.56, 0, 0.05, -0.47, 16); // barrel
    p.cylZ('metalWorn', 0.014, 0.44, 0, 0.01, -0.42, 14); // tube mag
    p.box('metal', 0.036, 0.02, 0.02, 0, 0.03, -0.7);
    p.sphere('brass', 0.005, 0, 0.07, -0.73); // bead
    p.box('metal', 0.004, 0.012, 0.04, 0, 0.073, -0.04); // rear notch
    sight.position.set(0, 0.075, 0);
    pump = new THREE.Group();
    const pp = new Part(pump);
    pp.box('polymer', 0.05, 0.05, 0.18, 0, 0.012, -0.36, 0, 0, 0, 0.012);
    for (let z = -0.43; z < -0.29; z += 0.025) pp.box('polymer', 0.053, 0.008, 0.008, 0, 0.012, z);
    pp.build(world);
    root.add(pump);
    magWell.position.set(0, -0.01, -0.06);
    boltHandle.position.set(0, 0.012, -0.36);
    muzzle.position.set(0, 0.05, -0.76);
    ejector.position.set(0.03, 0.05, -0.08);
    leftHand.position.set(0, -0.012, -0.36);
  } else if (id === 'lmg') {
    // heavy receiver with feed tray cover
    p.box('metal', 0.06, 0.085, 0.42, 0, 0.035, -0.13, 0, 0, 0, 0.008);
    p.box('metalWorn', 0.064, 0.026, 0.24, 0, 0.09, -0.12, 0, 0, 0, 0.006); // feed cover
    p.box('metal', 0.012, 0.03, 0.03, 0.03, 0.1, -0.03); // cover latch
    rail(p, 0.106, -0.22, 0.0);
    redDot(p, root, 0.141, -0.12);
    sight.position.set(0, 0.143, -0.12);
    // pistol grip, trigger guard, skeleton stock with butt pad
    p.box('polymer', 0.036, 0.115, 0.042, 0, -0.065, 0.03, 0.3, 0, 0, 0.008);
    p.box('metal', 0.006, 0.03, 0.07, 0, -0.02, -0.03);
    p.box('polymer', 0.046, 0.075, 0.14, 0, 0.025, 0.14, 0, 0, 0, 0.01);
    p.box('polymer', 0.048, 0.13, 0.14, 0, -0.005, 0.27, -0.1, 0, 0, 0.012);
    p.box('rubber', 0.05, 0.15, 0.018, 0, -0.012, 0.345, -0.1);
    p.box('metal', 0.012, 0.012, 0.2, 0, -0.06, 0.25, 0.25); // monopod tube
    // ribbed handguard + heavy barrel with carry handle
    p.box('polymer', 0.066, 0.07, 0.26, 0, 0.03, -0.47, 0, 0, 0, 0.012);
    for (let z = -0.58; z < -0.36; z += 0.035) p.box('polymer', 0.07, 0.012, 0.012, 0, 0.066, z);
    p.cylZ('metal', 0.017, 0.5, 0, 0.04, -0.82, 16);
    p.cylZ('metalWorn', 0.024, 0.08, 0, 0.04, -1.08, 14); // flash hider
    for (let k = 0; k < 4; k++) p.box('metal', 0.005, 0.03, 0.06, Math.cos(k * 1.57) * 0.02, 0.04 + Math.sin(k * 1.57) * 0.02, -1.08);
    p.box('metal', 0.012, 0.05, 0.012, 0, 0.09, -0.74); // carry handle posts
    p.box('metal', 0.012, 0.05, 0.012, 0, 0.09, -0.62);
    p.box('polymer', 0.02, 0.016, 0.16, 0, 0.12, -0.68, 0, 0, 0, 0.005);
    p.box('metal', 0.03, 0.045, 0.025, 0, 0.075, -0.95); // front sight block
    // folded bipod
    for (const x of [0.018, -0.018]) p.box('metal', 0.009, 0.009, 0.26, x, -0.015, -0.78);
    p.box('metal', 0.05, 0.02, 0.03, 0, -0.0, -0.92);
    // 100-round box with hanging belt
    mag = new THREE.Group();
    const mp = new Part(mag);
    mp.box('polymer', 0.1, 0.13, 0.13, -0.03, -0.075, -0.17, 0, 0, 0, 0.012);
    mp.box('polymerTan', 0.102, 0.018, 0.132, -0.03, -0.02, -0.17, 0, 0, 0, 0.004);
    mp.box('metal', 0.02, 0.04, 0.05, -0.085, -0.07, -0.17); // latch
    for (let i = 0; i < 6; i++) mp.cylX('brass', 0.006, 0.05, 0.03, 0.02 + i * 0.006, -0.19 + i * 0.012, 8);
    mp.build(world);
    root.add(mag);
    magWell.position.set(-0.03, -0.02, -0.17);
    bolt = new THREE.Group();
    const bp = new Part(bolt);
    bp.box('metalWorn', 0.03, 0.016, 0.03, 0.045, 0.04, -0.2);
    bp.build(world);
    root.add(bolt);
    boltHandle.position.set(0.06, 0.04, -0.2);
    muzzle.position.set(0, 0.04, -1.12);
    ejector.position.set(0.035, 0.03, -0.12);
    leftHand.position.set(0, -0.005, -0.47);
  } else if (id === 'dmr') {
    // long receiver with wood furniture (classic marksman look)
    p.box('metal', 0.046, 0.07, 0.38, 0, 0.035, -0.12, 0, 0, 0, 0.006);
    p.box('metalWorn', 0.044, 0.022, 0.3, 0, 0.078, -0.1, 0, 0, 0, 0.008);
    p.box('wood', 0.036, 0.11, 0.045, 0, -0.06, 0.035, 0.28, 0, 0, 0.01); // grip
    p.box('metal', 0.006, 0.03, 0.06, 0, -0.022, -0.035);
    // thumbhole skeleton stock with cheek riser
    p.box('wood', 0.04, 0.05, 0.26, 0, 0.055, 0.2, 0.05, 0, 0, 0.01);
    p.box('wood', 0.04, 0.04, 0.24, 0, -0.06, 0.22, -0.22, 0, 0, 0.01);
    p.box('wood', 0.042, 0.15, 0.04, 0, -0.005, 0.32, -0.05, 0, 0, 0.01);
    p.box('rubber', 0.044, 0.16, 0.016, 0, -0.005, 0.345, -0.05);
    p.box('polymer', 0.03, 0.025, 0.1, 0, 0.09, 0.2, 0, 0, 0, 0.008);
    // handguard, long thin barrel, flash hider
    p.box('wood', 0.05, 0.055, 0.28, 0, 0.025, -0.47, 0, 0, 0, 0.012);
    p.box('wood', 0.04, 0.026, 0.22, 0, 0.083, -0.45, 0, 0, 0, 0.008);
    p.cylZ('metal', 0.011, 0.56, 0, 0.042, -0.83, 14, 0.0095);
    p.cylZ('metal', 0.015, 0.08, 0, 0.042, -1.12, 12);
    for (const z of [-1.1, -1.13]) p.box('metal', 0.032, 0.006, 0.008, 0, 0.042, z);
    p.box('metal', 0.026, 0.045, 0.024, 0, 0.068, -0.95);
    // side-mount 2.5x prism sight with illuminated chevron
    rail(p, 0.095, -0.22, 0.0);
    p.box('metal', 0.03, 0.02, 0.09, 0, 0.11, -0.11);
    p.cylZ('polymer', 0.02, 0.07, 0, 0.142, -0.16, 18, 0.024);
    p.box('polymer', 0.046, 0.044, 0.07, 0, 0.142, -0.1, 0, 0, 0, 0.008);
    p.cylZ('polymer', 0.017, 0.04, 0, 0.142, -0.045, 18);
    p.cylY('metal', 0.008, 0.016, 0, 0.17, -0.1);
    const plens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), materials().glass);
    plens.position.set(0, 0.142, -0.196);
    root.add(plens);
    const chev = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.006), materials().reticle);
    chev.position.set(0, 0.142, -0.196);
    chev.renderOrder = 10;
    root.add(chev);
    sight.position.set(0, 0.142, -0.02);
    mag = new THREE.Group();
    const mp = new Part(mag);
    mp.box('metal', 0.03, 0.12, 0.075, 0, -0.06, -0.17, 0.06, 0, 0, 0.004);
    mp.box('polymer', 0.034, 0.014, 0.08, 0, -0.125, -0.175, 0.06);
    mp.build(world);
    root.add(mag);
    magWell.position.set(0, -0.02, -0.17);
    bolt = new THREE.Group();
    const bp = new Part(bolt);
    bp.box('metalWorn', 0.025, 0.014, 0.03, 0.035, 0.055, -0.12);
    bp.cylX('metalWorn', 0.007, 0.02, 0.05, 0.055, -0.12);
    bp.build(world);
    root.add(bolt);
    boltHandle.position.set(0.055, 0.055, -0.12);
    muzzle.position.set(0, 0.042, -1.17);
    ejector.position.set(0.03, 0.06, -0.1);
    leftHand.position.set(0, -0.005, -0.47);
  } else if (id === 'launcher') {
    // olive launch tube over the shoulder with grip, trigger group and optic
    p.cylZ('polymerTan', 0.042, 0.95, 0, 0.07, -0.2, 20);
    p.cylZ('metal', 0.05, 0.06, 0, 0.07, 0.29, 20, 0.044); // rear venturi bell
    p.cylZ('metal', 0.046, 0.04, 0, 0.07, -0.69, 20); // muzzle ring
    p.cylZ('rubber', 0.045, 0.12, 0, 0.07, 0.05, 20); // heat shield
    p.box('polymer', 0.034, 0.11, 0.04, 0, -0.03, 0.05, 0.28, 0, 0, 0.008); // rear grip
    p.box('polymer', 0.03, 0.09, 0.035, 0, -0.02, -0.25, 0.1, 0, 0, 0.008); // fore grip
    p.box('metal', 0.006, 0.03, 0.06, 0, 0.01, 0.0); // trigger guard
    p.box('metal', 0.04, 0.02, 0.18, 0, 0.025, -0.1);
    // optic on the left
    p.box('metal', 0.02, 0.04, 0.04, -0.045, 0.1, -0.08);
    p.cylZ('polymer', 0.016, 0.12, -0.06, 0.13, -0.08, 14);
    p.cylZ('rubber', 0.019, 0.03, -0.06, 0.13, -0.01, 14);
    // iron sights
    p.box('metal', 0.012, 0.03, 0.01, 0, 0.125, 0.12);
    p.box('metal', 0.006, 0.028, 0.006, 0, 0.125, -0.55);
    sight.position.set(0, 0.135, 0.14);
    // rocket (the "magazine"): warhead sticking out of the front
    mag = new THREE.Group();
    const mp = new Part(mag);
    mp.cylZ('polymerTan', 0.05, 0.16, 0, 0.07, -0.78, 18, 0.042);
    mp.cylZ('metalWorn', 0.05, 0.08, 0, 0.07, -0.9, 18, 0.03);
    mp.cylZ('metal', 0.03, 0.06, 0, 0.07, -0.97, 14, 0.008);
    mp.build(world);
    root.add(mag);
    magWell.position.set(0, 0.03, -0.75);
    boltHandle.position.set(0, 0.03, -0.25);
    muzzle.position.set(0, 0.07, -1.0);
    ejector.position.set(0, 0.07, 0.32);
    leftHand.position.set(0, -0.04, -0.25);
  } else {
    // pistol
    p.box('polymer', 0.028, 0.026, 0.17, 0, 0.008, -0.056, 0, 0, 0, 0.003); // frame
    p.box('metal', 0.025, 0.01, 0.168, 0, 0.019, -0.056); // slide rails
    p.box('polymer', 0.022, 0.008, 0.055, 0, -0.008, -0.108, 0, 0, 0, 0.002); // accessory rail
    for (let z = -0.13; z < -0.088; z += 0.012) p.box('polymer', 0.024, 0.004, 0.005, 0, -0.013, z);
    p.box('polymer', 0.03, 0.112, 0.046, 0, -0.05, 0.016, 0.22, 0, 0, 0.009); // grip
    for (let i = 0; i < 9; i++) p.box('rubber', 0.0312, 0.003, 0.034, 0, -0.024 - i * 0.008, 0.021 - i * 0.0018, 0.22); // grip texture
    p.box('polymer', 0.022, 0.014, 0.022, 0, 0.004, 0.036, -0.35, 0, 0, 0.004); // beavertail
    // open trigger guard around a curved trigger
    p.box('polymer', 0.01, 0.005, 0.05, 0, -0.038, -0.04, 0, 0, 0, 0.002);
    p.box('polymer', 0.01, 0.036, 0.005, 0, -0.021, -0.066, 0.18, 0, 0, 0.002);
    p.box('metalWorn', 0.006, 0.014, 0.006, 0, -0.011, -0.032, -0.15);
    p.box('metalWorn', 0.006, 0.012, 0.005, 0, -0.022, -0.033, 0.3);
    // slide stop, take-down lever, magazine release
    p.box('metalWorn', 0.0305, 0.005, 0.03, 0, 0.014, -0.028);
    p.cylX('metalWorn', 0.004, 0.0305, 0, 0.012, -0.066, 10);
    p.cylX('metalWorn', 0.005, 0.032, 0, -0.014, -0.004, 10);
    slide = new THREE.Group();
    const sp = new Part(slide);
    sp.box('metal', 0.028, 0.032, 0.19, 0, 0.036, -0.06, 0, 0, 0, 0.004);
    for (let z = 0.0; z < 0.03; z += 0.005) sp.box('metalWorn', 0.0288, 0.025, 0.0018, 0, 0.036, z, 0.12);
    for (let z = -0.142; z < -0.122; z += 0.005) sp.box('metalWorn', 0.0288, 0.025, 0.0018, 0, 0.036, z, 0.12);
    sp.box('brass', 0.02, 0.012, 0.03, 0.0046, 0.0465, -0.05, 0, 0, 0, 0.002); // chamber in the ejection port
    sp.box('metalWorn', 0.006, 0.01, 0.006, 0, 0.034, 0.037); // striker plate
    sp.box('metal', 0.006, 0.008, 0.008, 0, 0.056, -0.145);
    sp.box('metal', 0.016, 0.008, 0.008, 0, 0.056, 0.02);
    sp.cylZ('metal', 0.006, 0.01, 0, 0.036, -0.157, 10);
    sp.build(world);
    root.add(slide);
    sight.position.set(0, 0.06, 0.02);
    mag = new THREE.Group();
    const mp = new Part(mag);
    mp.box('metal', 0.024, 0.1, 0.035, 0, -0.05, 0.016, 0.22);
    mp.box('polymer', 0.028, 0.012, 0.04, 0, -0.105, 0.03, 0.22);
    mp.build(world);
    root.add(mag);
    magWell.position.set(0, -0.06, 0.02);
    boltHandle.position.set(0, 0.036, 0.01);
    muzzle.position.set(0, 0.036, -0.17);
    ejector.position.set(0.02, 0.045, -0.05);
    leftHand.position.set(-0.01, -0.05, 0.02);
    rightHand.position.set(0, -0.05, 0.02);
  }
  p.build(world);
  if (world) root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
  return { root, mag, bolt, slide, pump, muzzle, ejector, sight, leftHand, rightHand, magWell, boltHandle };
}

/** Grenade model. */
export function buildGrenade() {
  const g = new THREE.Group();
  const m = materials();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), new THREE.MeshStandardMaterial({ color: 0x3d4a32, roughness: 0.6, metalness: 0.3 }));
  body.scale.y = 1.2;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.025, 10), m.metal);
  top.position.y = 0.045;
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.06, 0.008), m.metalWorn);
  lever.position.set(0.02, 0.03, 0);
  lever.rotation.z = -0.2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.002, 6, 12), m.metalWorn);
  ring.position.set(-0.018, 0.055, 0);
  g.add(body, top, lever, ring);
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
  return g;
}

export function shellCasingGeometry() {
  return new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 8);
}
export function brassMaterial() {
  return materials().brass;
}

/** Combat knife (blade points -Z, grip at origin). */
export function buildKnife() {
  const g = new THREE.Group();
  const m = materials();
  const blade = new THREE.Shape();
  blade.moveTo(0, -0.012);
  blade.lineTo(0.15, -0.01);
  blade.quadraticCurveTo(0.19, -0.004, 0.205, 0.012);
  blade.lineTo(0.15, 0.014);
  blade.lineTo(0, 0.014);
  blade.closePath();
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
  bg.translate(0, 0, -0.002);
  bg.rotateY(Math.PI / 2);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.85, roughness: 0.32 });
  const bm = new THREE.Mesh(bg, steel);
  bm.position.z = -0.02;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.012), m.metal);
  guard.position.z = -0.018;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.11, 10), m.polymer);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.04;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), m.metal);
  pommel.position.z = 0.098;
  g.add(bm, guard, grip, pommel);
  return g;
}

// ------------------------------------------------------------------ attachments & camos
type Look = { att: string[]; camo: string };
const camoMats = new Map<string, THREE.MeshStandardMaterial>();
const camoTex = new Map<string, THREE.Texture>();

function camoTexture(camo: string) {
  let t = camoTex.get(camo);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let seed = camo.length * 977;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pal: Record<string, string[]> = {
    woodland: ['#4b5232', '#2d3220', '#6b5a3a', '#1c1c16'],
    urban: ['#8c8f92', '#5d6064', '#2f3134', '#b9bbbd'],
    digital: ['#56604a', '#7b8066', '#353c2e', '#a29c7e'],
    tiger: ['#b06a24', '#1a1612', '#c88a3e', '#1a1612'],
    arctic: ['#d8dde2', '#9aa3ab', '#6a737b', '#f2f4f6'],
    crimson: ['#1c0a0b', '#7a1a1e', '#3a0e10', '#a32a2a'],
    champion: ['#0d0d0f', '#b8862b', '#1e1a12', '#e9c46a'],
  };
  const cols = pal[camo] ?? pal.woodland;
  g.fillStyle = cols[0];
  g.fillRect(0, 0, 256, 256);
  if (camo === 'digital') {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = cols[1 + Math.floor(r() * 3)];
      const s = 8;
      g.fillRect(Math.floor(r() * 32) * s, Math.floor(r() * 32) * s, s * (1 + Math.floor(r() * 3)), s * (1 + Math.floor(r() * 2)));
    }
  } else if (camo === 'tiger') {
    g.fillStyle = cols[1];
    for (let i = 0; i < 26; i++) {
      const y = r() * 256;
      g.beginPath();
      g.moveTo(-10, y);
      for (let x = 0; x <= 270; x += 18) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 10 + (r() - 0.5) * 14);
      g.lineTo(270, y + 6 + r() * 6);
      for (let x = 270; x >= -10; x -= 18) g.lineTo(x, y + 8 + Math.sin(x * 0.05 + i) * 6);
      g.fill();
    }
  } else {
    for (let i = 0; i < 70; i++) {
      g.fillStyle = cols[1 + (i % 3)];
      g.beginPath();
      const x = r() * 256, y = r() * 256, rad = 14 + r() * 30;
      for (let a = 0; a < Math.PI * 2; a += 0.6) g.lineTo(x + Math.cos(a) * rad * (0.6 + r() * 0.6), y + Math.sin(a) * rad * (0.5 + r() * 0.5));
      g.fill();
    }
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.5, 1.5);
  camoTex.set(camo, t);
  return t;
}

function camoMaterial(camo: string, base: THREE.MeshStandardMaterial) {
  const key = camo + ':' + base.uuid;
  let m = camoMats.get(key);
  if (m) return m;
  if (camo === 'gold') {
    m = new THREE.MeshStandardMaterial({ color: 0xd8aa3c, roughness: 0.24, metalness: 1, normalMap: base.normalMap, normalScale: base.normalScale });
  } else {
    m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: camoTexture(camo), roughness: Math.max(0.55, base.roughness), metalness: Math.min(0.25, base.metalness), normalMap: base.normalMap, normalScale: base.normalScale });
  }
  camoMats.set(key, m);
  return m;
}

/** Add visible attachments and apply a camo to a built weapon. */
export function dressWeapon(m: WeaponModel, id: string, look: Look, world = false) {
  const M = materials();
  if (look.camo !== 'none') {
    const painted = new Set<THREE.Material>([M.metal, M.metalWorn, M.polymer, M.polymerTan, M.wood]);
    m.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && painted.has(mesh.material as THREE.Material)) mesh.material = camoMaterial(look.camo, mesh.material as THREE.MeshStandardMaterial);
    });
  }
  const pistol = id === 'pistol';
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = world;
    m.root.add(mesh);
    return mesh;
  };
  const mz = m.muzzle.position;
  if (look.att.includes('suppressor')) {
    const len = pistol ? 0.12 : 0.18, rad = pistol ? 0.016 : 0.022;
    const can = add(new THREE.CylinderGeometry(rad, rad, len, 18), M.metal, mz.x, mz.y, mz.z - len / 2 + 0.005);
    can.rotation.x = Math.PI / 2;
    for (const dz of [0.012, len - 0.012]) {
      const ring = add(new THREE.CylinderGeometry(rad + 0.002, rad + 0.002, 0.008, 18), M.metalWorn, mz.x, mz.y, mz.z - dz);
      ring.rotation.x = Math.PI / 2;
    }
    m.muzzle.position.z -= len;
  }
  if (look.att.includes('grip') && !pistol) {
    const lh = m.leftHand.position;
    add(new THREE.CylinderGeometry(0.014, 0.016, 0.085, 12), M.polymer, lh.x, lh.y - 0.06, lh.z + 0.02);
    add(new THREE.BoxGeometry(0.024, 0.01, 0.05), M.metal, lh.x, lh.y - 0.018, lh.z + 0.02);
  }
  if (look.att.includes('laser')) {
    const z = pistol ? mz.z + 0.07 : mz.z + 0.28;
    const y = pistol ? mz.y - 0.04 : mz.y - 0.012;
    const x = pistol ? 0 : 0.028;
    add(new THREE.BoxGeometry(0.02, 0.022, 0.06), M.polymer, x, y, z);
    const lens = add(new THREE.CircleGeometry(0.005, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.3) }), x, y, z - 0.031);
    lens.rotation.y = Math.PI;
  }
  if (look.att.includes('extmag') && m.mag) {
    m.mag.scale.y *= 1.4;
  }
}
