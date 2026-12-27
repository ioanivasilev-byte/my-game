import * as THREE from 'three';
import { Part, materials, type MatKey, type P2 } from './GunParts';
import { gunAssets } from './GunAssets';
import { MORE } from './MoreWeapons';
import { isSidearm } from './WeaponData';

/**
 * Procedurally modelled firearms. Forward is -Z, up is +Y, origin at the pistol grip.
 * Each model exposes animated sub-parts (mag, bolt, slide, pump) and anchor points.
 */

export interface WeaponModel {
  root: THREE.Group;
  mag: THREE.Group | null;
  bolt: THREE.Group | null;
  slide: THREE.Group | null;
  pump: THREE.Group | null;
  /** Hinged feed cover of a belt-fed gun (rotates about X). */
  cover: THREE.Group | null;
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

function plane(root: THREE.Object3D, geo: THREE.BufferGeometry, mat: 'glass' | 'reticle', x: number, y: number, z: number) {
  const m = new THREE.Mesh(geo, materials()[mat]);
  m.position.set(x, y, z);
  if (mat === 'reticle') m.renderOrder = 10;
  root.add(m);
}

/** Engraved markings on the left side of a receiver. */
export function engraving(root: THREE.Group, lines: string[], x: number, y: number, z: number, w = 0.075) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  lines.forEach((t, i) => {
    g.font = `${i ? 600 : 700} ${i ? 24 : 38}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    g.fillText(t, 8, 26 + i * 36);
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshStandardMaterial({ color: 0xd8d4c8, alphaMap: t, transparent: true, opacity: 0.8, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, y, z);
  m.rotation.y = -Math.PI / 2;
  root.add(m);
}

/** Tube red-dot sight on a rail mount; open all the way through. */
export function redDot(p: Part, root: THREE.Group, y: number, z: number) {
  p.box('metal', 0.026, 0.012, 0.05, 0, y - 0.029, z, 0, 0, 0, 0.002);
  p.box('polymer', 0.034, 0.008, 0.064, 0, y - 0.021, z, 0, 0, 0, 0.003);
  for (const s of [-1, 1]) p.box('polymer', 0.006, 0.036, 0.064, s * 0.0165, y - 0.002, z, 0, 0, 0, 0.0025);
  p.box('polymer', 0.036, 0.006, 0.07, 0, y + 0.018, z, 0, 0, 0, 0.0025);
  for (const dz of [-0.033, 0.033]) p.ring('metal', 0.0188, 0.0032, 0, y - 0.0015, z + dz);
  if (p.fine) {
    // brightness dial, windage cap, clamp screw
    p.cylX('metalWorn', 0.008, 0.01, 0.024, y, z, 16);
    p.cylX('dark', 0.004, 0.0005, 0.0293, y, z, 10);
    p.cylY('metalWorn', 0.006, 0.006, 0, y + 0.023, z, 14);
    p.cylX('metalWorn', 0.005, 0.034, 0, y - 0.03, z - 0.012, 6).cylX('metalWorn', 0.005, 0.034, 0, y - 0.03, z + 0.012, 6);
  }
  plane(root, new THREE.CircleGeometry(0.017, 20), 'glass', 0, y + 0.002, z - 0.03);
  plane(root, new THREE.PlaneGeometry(0.009, 0.009), 'reticle', 0, y + 0.002, z - 0.03);
}

/** Pressed-steel box magazine bending forward: `y1` bottom, `bend` how far the bottom swings to the muzzle. */
export function boxMag(p: Part, z: number, half: number, w: number, y0: number, y1: number, bend: number, ribs = 2) {
  const at = (k: number, e: number): P2 => {
    const y = y0 + (y1 - y0) * k, a = (bend * 1.7 * Math.pow(k, 0.7)) / Math.abs(y1 - y0);
    return [z - bend * Math.pow(k, 1.7) + e * Math.cos(a), y + e * Math.sin(a) * (bend ? 1 : 0)];
  };
  const n = bend ? 7 : 1;
  const strip = (e0: number, e1: number, k0: number, k1: number): P2[] => {
    const f: P2[] = [], r: P2[] = [];
    for (let i = 0; i <= n; i++) {
      const k = k0 + ((k1 - k0) * i) / n;
      f.push(at(k, e0));
      r.unshift(at(k, e1));
    }
    return [...f, ...r];
  };
  p.prof('metal', w, strip(-half, half, 0, 1), { r: 0.002, bev: 0.003 });
  if (p.fine) for (let i = 0; i < ribs; i++) {
    const e = ribs === 1 ? 0 : -half * 0.45 + (i * half * 0.9) / (ribs - 1);
    p.prof('metal', w + 0.0028, strip(e - half * 0.13, e + half * 0.13, 0.22, 0.93), { r: 0.001, bev: 0.0014 });
  }
  p.prof('metalWorn', w + 0.004, strip(-half - 0.002, half + 0.002, 0.965, 1.03), { r: 0.002, bev: 0.0015 });
  // top round between the feed lips
  if (p.fine) p.cylZ('brass', 0.0055, half * 1.2, 0, y0 + 0.004, z, 10).cylZ('brass', 0.0055, half * 0.5, 0, y0 + 0.004, z - half * 0.8, 10, 0.0015);
}

/** Soft rubber butt pad with grooves along the back edge from [z,y] to [z,y]. */
export function buttPad(p: Part, a: P2, b: P2, w: number) {
  const t = 0.014;
  p.prof('rubber', w, [a, [a[0] + t, a[1] - 0.003], [b[0] + t, b[1] + 0.003], b], { r: 0.003, bev: 0.003 });
  if (p.fine) for (let i = 1; i < 6; i++) {
    const k = i / 6, z = a[0] + (b[0] - a[0]) * k + t * 0.55, y = a[1] + (b[1] - a[1]) * k;
    p.box('dark', w + 0.0006, 0.002, t * 0.5, 0, y, z);
  }
}

/**
 * Build a firearm. `world`: casts shadows (carried by a soldier, or on show); `fine`: the full model
 * for first person and the armory, otherwise a light one for soldiers seen from metres away.
 */
export function buildWeapon(id: string, world = false, fine = !world): WeaponModel {
  const root = new THREE.Group();
  root.name = 'weapon:' + id;
  const p = new Part(new THREE.Group(), fine);
  const made = fine && !Part.tap && gunAssets.ready(id);
  p.skip = made;
  root.add(p.group);
  let mag: THREE.Group | null = null, bolt: THREE.Group | null = null, slide: THREE.Group | null = null, pump: THREE.Group | null = null, cover: THREE.Group | null = null;
  const muzzle = anchor(root, 0, 0, 0);
  const ejector = anchor(root, 0.03, 0.05, -0.08);
  const sight = anchor(root, 0, 0.08, 0);
  const leftHand = anchor(root, 0, 0, -0.3);
  const rightHand = anchor(root, 0, -0.04, 0.02);
  const magWell = anchor(root, 0, -0.05, -0.15);
  const boltHandle = anchor(root, 0.04, 0.04, -0.15);
  /** A moving group with its own geometry. */
  const moving = (y: number, make: (q: Part) => void) => {
    const g = new THREE.Group();
    g.position.y = y;
    const q = new Part(g, fine);
    q.skip = made;
    make(q);
    q.build(world);
    root.add(g);
    return g;
  };

  if (MORE[id]) {
    ({ mag = null, bolt = null, slide = null } = MORE[id]({ p, root, fine, moving, a: { muzzle, ejector, sight, leftHand, rightHand, magWell, boltHandle } }));
  } else if (id === 'ak') {
    // stamped receiver with the magazine dimple, rivets and pins
    p.prof('metal', 0.042, [[0.062, 0], [0.062, 0.06], [-0.345, 0.06], [-0.345, 0.002], [-0.25, -0.006], [-0.1, -0.006], [-0.085, 0]], { bev: 0.002 });
    p.box('metal', 0.0445, 0.026, 0.075, 0, 0.024, -0.175, 0, 0, 0, 0.004);
    p.pins('metalWorn', 0.0446, 0.0034, [-0.33, 0.012], [-0.33, 0.045], [-0.3, 0.012], [0.05, 0.012], [0.05, 0.042], [-0.105, 0.006], [-0.235, 0.006]);
    p.pins('steel', 0.0446, 0.0026, [-0.03, 0.022], [-0.062, 0.022], [-0.005, 0.03]);
    // ribbed dust cover and the ejection port
    p.box('metal', 0.04, 0.036, 0.29, 0, 0.069, -0.085, 0, 0, 0, 0.0155);
    if (fine) for (const z of [0.035, 0.015, -0.005, -0.18, -0.2]) p.box('metal', 0.0415, 0.037, 0.007, 0, 0.0692, z, 0, 0, 0, 0.0155);
    p.box('dark', 0.004, 0.017, 0.105, 0.0196, 0.066, -0.125);
    // selector lever on the right
    p.prof('metalWorn', 0.0025, [[0.004, 0.018], [-0.008, 0.031], [-0.095, 0.052], [-0.108, 0.053], [-0.106, 0.046], [-0.03, 0.024], [-0.008, 0.012]], { x: 0.0228, bev: 0.0008 });
    p.guard('metal', -0.078, -0.006, -0.004, 0.034);
    p.prof('metalWorn', 0.012, [[-0.1, -0.004], [-0.088, -0.004], [-0.086, -0.024], [-0.094, -0.028]], { r: 0.002 }); // magazine catch
    p.grip('polymer', 0.022, 0.002);
    // walnut stock with a steel butt plate
    p.prof('wood', 0.038, [[0.058, 0.055], [0.1, 0.05], [0.325, 0.048], [0.332, -0.083], [0.315, -0.088], [0.13, 0.004], [0.058, 0.004]], { r: 0.012, bev: 0.009 });
    p.prof('metalWorn', 0.04, [[0.324, 0.05], [0.332, 0.051], [0.339, -0.086], [0.33, -0.088]], { r: 0.003, bev: 0.002 });
    p.prof('metal', 0.03, [[0.05, 0.062], [0.085, 0.062], [0.085, 0.052], [0.05, 0.052]]);
    p.ring('metalWorn', 0.011, 0.0018, -0.021, -0.012, 0.23, true);
    // walnut handguards with grooves, retainer, vents
    p.prof('wood', 0.05, [[-0.348, 0.044], [-0.53, 0.044], [-0.535, 0.002], [-0.47, -0.012], [-0.4, -0.012], [-0.348, -0.002]], { r: 0.01, bev: 0.011 });
    p.box('wood', 0.04, 0.034, 0.165, 0, 0.082, -0.435, 0, 0, 0, 0.014);
    p.slots(0.0506, 0.0035, 0.13, 0.024, -0.44).slots(0.0506, 0.0035, 0.13, 0.012, -0.44);
    p.slots(0.0406, 0.007, 0.018, 0.082, -0.48, -0.44, -0.4);
    p.prof('metal', 0.048, [[-0.53, 0.098], [-0.546, 0.098], [-0.546, -0.004], [-0.53, -0.004]], { r: 0.008 });
    p.prof('metal', 0.034, [[-0.345, 0.1], [-0.36, 0.1], [-0.36, 0.046], [-0.345, 0.046]]);
    // rear sight block with its leaf
    p.prof('metal', 0.032, [[-0.235, 0.06], [-0.235, 0.094], [-0.28, 0.1], [-0.35, 0.092], [-0.35, 0.05]], { r: 0.004 });
    p.prof('metalWorn', 0.016, [[-0.232, 0.099], [-0.232, 0.106], [-0.31, 0.104], [-0.31, 0.098]], { r: 0.001, bev: 0.001 });
    // barrel, gas tube and block, cleaning rod
    p.turn('metal', 0, 0.04, [[-0.54, 0.0105], [-0.62, 0.0105], [-0.622, 0.0092], [-0.9, 0.0086]]);
    p.turn('metalWorn', 0, 0.084, [[-0.54, 0.0112], [-0.555, 0.0112], [-0.557, 0.0095], [-0.67, 0.0095]]);
    p.prof('metal', 0.022, [[-0.66, 0.1], [-0.7, 0.094], [-0.735, 0.054], [-0.735, 0.028], [-0.69, 0.028], [-0.662, 0.066]], { r: 0.006 });
    p.cylZ('metalWorn', 0.0028, 0.35, 0, 0.021, -0.71, 8);
    // front sight tower: ears around the post
    p.prof('metal', 0.022, [[-0.8, 0.03], [-0.8, 0.075], [-0.83, 0.075], [-0.838, 0.03]], { r: 0.004 });
    for (const s of [-1, 1]) p.prof('metal', 0.0035, [[-0.8, 0.07], [-0.806, 0.106], [-0.824, 0.106], [-0.832, 0.07]], { x: s * 0.0095, r: 0.006, bev: 0.0008 });
    p.cylY('steel', 0.0014, 0.026, 0, 0.085, -0.815, 8);
    // slant-cut brake
    p.turn('metal', 0, 0.04, [[-0.89, 0.0125], [-0.905, 0.0142], [-0.965, 0.0142], [-0.98, 0.0122], [-0.98, 0.006]]);
    p.slots(0.0292, 0.008, 0.012, 0.045, -0.925, -0.95);
    p.cylZ('dark', 0.0062, 0.001, 0, 0.04, -0.9806, 12);
    p.rail(0.092, -0.19, -0.02);
    redDot(p, root, 0.131, -0.1);
    sight.position.set(0, 0.133, -0.1);
    mag = moving(0, (q) => boxMag(q, -0.175, 0.034, 0.027, 0.004, -0.225, 0.062));
    magWell.position.set(0, -0.02, -0.18);
    bolt = moving(0, (q) => {
      q.box('steel', 0.005, 0.013, 0.085, 0.0195, 0.066, -0.12, 0, 0, 0, 0.002);
      q.cylX('steel', 0.0055, 0.028, 0.034, 0.063, -0.13, 12).sphere('steel', 0.0065, 0.048, 0.063, -0.13);
    });
    boltHandle.position.set(0.05, 0.063, -0.13);
    muzzle.position.set(0, 0.04, -0.98);
    ejector.position.set(0.03, 0.06, -0.12);
    leftHand.position.set(-0.005, 0.005, -0.43);
  } else if (id === 'smg') {
    // polymer lower, pressed upper with a rail
    p.prof('polymer', 0.044, [[0.062, 0.045], [0.062, 0.006], [0.045, -0.006], [-0.105, -0.006], [-0.118, -0.03], [-0.2, -0.034], [-0.206, -0.004], [-0.3, 0.004], [-0.3, 0.045]], { r: 0.006, bev: 0.005 });
    p.prof('metal', 0.038, [[0.062, 0.04], [0.062, 0.082], [0.05, 0.09], [-0.44, 0.09], [-0.448, 0.08], [-0.448, 0.04]], { r: 0.006, bev: 0.006 });
    p.slots(0.0384, 0.004, 0.2, 0.076, -0.36);
    p.box('dark', 0.004, 0.018, 0.055, 0.0178, 0.062, -0.13).box('steel', 0.002, 0.012, 0.045, 0.0192, 0.061, -0.13);
    p.screws(0.0446, 0.0045, [0.04, 0.02], [-0.095, 0.018], [-0.285, 0.022]);
    p.rail(0.094, -0.24, 0.0);
    p.guard('polymer', -0.082, -0.008, -0.004, 0.036);
    p.grip('polymer', 0.022, 0);
    // fire selector
    p.pins('metalWorn', 0.047, 0.006, [0.012, 0.022]);
    for (const s of [-1, 1]) p.prof('metalWorn', 0.0025, [[0.012, 0.026], [-0.012, 0.031], [-0.012, 0.026], [0.012, 0.018]], { x: s * 0.0238, bev: 0.0008 });
    // vented fore-end, vertical grip
    p.prof('polymer', 0.046, [[-0.3, 0.046], [-0.45, 0.046], [-0.455, 0.012], [-0.43, -0.006], [-0.3, -0.006]], { r: 0.008, bev: 0.008 });
    p.slots(0.0466, 0.007, 0.026, 0.026, -0.33, -0.37, -0.41);
    p.turnY('polymer', 0, -0.36, [[0, 0.018], [-0.02, 0.0145], [-0.045, 0.0165], [-0.075, 0.0155], [-0.09, 0.0175], [-0.096, 0.015], [-0.096, 0]]);
    if (fine) for (const y of [-0.035, -0.043, -0.051, -0.059, -0.067]) p.turnY('polymer', 0, -0.36, [[y, 0.0165], [y - 0.001, 0.0175], [y - 0.004, 0.0175], [y - 0.005, 0.0165]]);
    // barrel and compensator
    p.turn('metal', 0, 0.045, [[-0.45, 0.016], [-0.462, 0.018], [-0.475, 0.016], [-0.478, 0.0105], [-0.535, 0.0105], [-0.538, 0.0165], [-0.545, 0.018], [-0.64, 0.018], [-0.648, 0.0165], [-0.648, 0.006]], 24);
    p.slots(0.0366, 0.006, 0.02, 0.049, -0.57, -0.6);
    p.cylZ('dark', 0.0062, 0.001, 0, 0.045, -0.6486, 12);
    // collapsing wire stock
    for (const s of [-1, 1]) p.cylZ('metalWorn', 0.0045, 0.2, s * 0.017, 0.062, 0.16, 10);
    p.box('metal', 0.044, 0.03, 0.02, 0, 0.06, 0.07, 0, 0, 0, 0.004);
    p.prof('polymer', 0.03, [[0.252, 0.075], [0.262, 0.078], [0.27, -0.045], [0.25, -0.05], [0.24, 0]], { r: 0.008, bev: 0.006 });
    buttPad(p, [0.262, 0.078], [0.27, -0.048], 0.034);
    // holographic sight
    p.box('polymer', 0.034, 0.012, 0.078, 0, 0.107, -0.1, 0, 0, 0, 0.003);
    p.prof('polymer', 0.0045, [[-0.06, 0.11], [-0.064, 0.164], [-0.135, 0.17], [-0.139, 0.11]], { x: 0.0215, r: 0.007, bev: 0.0012 });
    p.prof('polymer', 0.0045, [[-0.06, 0.11], [-0.064, 0.164], [-0.135, 0.17], [-0.139, 0.11]], { x: -0.0215, r: 0.007, bev: 0.0012 });
    p.prof('polymer', 0.047, [[-0.062, 0.162], [-0.064, 0.166], [-0.135, 0.172], [-0.136, 0.167]], { r: 0.001, bev: 0.001 });
    p.box('metal', 0.03, 0.012, 0.03, 0, 0.109, -0.05, 0, 0, 0, 0.002);
    p.pins('metalWorn', 0.036, 0.0045, [-0.08, 0.102], [-0.12, 0.102]);
    if (fine) for (const x of [-0.008, 0.008]) p.cylZ('rubber', 0.004, 0.003, x, 0.109, -0.034, 12);
    plane(root, new THREE.PlaneGeometry(0.036, 0.046), 'glass', 0, 0.14, -0.13);
    plane(root, new THREE.RingGeometry(0.006, 0.0075, 24), 'reticle', 0, 0.14, -0.13);
    plane(root, new THREE.PlaneGeometry(0.004, 0.004), 'reticle', 0, 0.14, -0.13);
    sight.position.set(0, 0.14, -0.1);
    mag = moving(0, (q) => boxMag(q, -0.16, 0.017, 0.024, 0.01, -0.205, 0.018, 1));
    magWell.position.set(0, -0.02, -0.16);
    bolt = moving(0, (q) => {
      q.cylX('metalWorn', 0.005, 0.022, -0.027, 0.076, -0.3, 12).cylX('rubber', 0.0068, 0.014, -0.041, 0.076, -0.3, 14);
    });
    boltHandle.position.set(-0.04, 0.076, -0.3);
    muzzle.position.set(0, 0.045, -0.65);
    ejector.position.set(0.03, 0.06, -0.13);
    leftHand.position.set(0, -0.06, -0.36);
  } else if (id === 'sniper') {
    // tan chassis, thumbhole stock with an adjustable cheek piece
    p.prof('polymerTan', 0.046, [[0.12, 0.034], [-0.57, 0.034], [-0.585, 0.02], [-0.575, -0.012], [-0.25, -0.022], [-0.17, -0.034], [-0.07, -0.034], [-0.055, -0.018], [0.03, -0.018], [0.12, -0.012]], { r: 0.008, bev: 0.007 });
    p.prof('polymerTan', 0.038, [[0.1, 0.032], [0.2, 0.03], [0.325, 0.036], [0.335, -0.088], [0.28, -0.092], [0.18, -0.052], [0.1, -0.014]], { r: 0.012, bev: 0.007, holes: [[[0.145, 0.012], [0.285, 0.014], [0.29, -0.052], [0.2, -0.03], [0.145, -0.012]]] });
    p.box('polymer', 0.034, 0.022, 0.125, 0, 0.062, 0.215, 0, 0, 0, 0.009);
    for (const z of [0.18, 0.25]) p.cylY('metalWorn', 0.004, 0.03, 0, 0.044, z, 10);
    buttPad(p, [0.327, 0.04], [0.337, -0.092], 0.042);
    p.screws(0.0466, 0.005, [-0.02, 0.008], [-0.19, 0.008], [-0.3, 0.012], [0.1, 0.012]);
    p.slots(0.0466, 0.009, 0.042, 0.01, -0.36, -0.42, -0.48, -0.54);
    p.grip('polymer', 0.05, -0.012, 0.034);
    p.guard('metal', -0.052, 0.028, -0.016, 0.036);
    // action, bolt shroud, heavy fluted barrel, three-port brake
    p.turn('metal', 0, 0.055, [[0.075, 0.012], [0.07, 0.0165], [0.035, 0.0185], [0.03, 0.021], [-0.2, 0.021], [-0.204, 0.0175], [-0.3, 0.0165], [-0.34, 0.0145], [-0.8, 0.0115]], 24);
    if (fine) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      p.box('dark', 0.0035, 0.0035, 0.36, Math.cos(a) * 0.0125, 0.055 + Math.sin(a) * 0.0125, -0.55);
    }
    p.box('dark', 0.006, 0.018, 0.075, 0.0178, 0.06, -0.075, 0, 0, 0, 0.002);
    p.prof('metal', 0.032, [[-0.79, 0.072], [-0.8, 0.075], [-0.885, 0.075], [-0.9, 0.068], [-0.9, 0.042], [-0.885, 0.035], [-0.8, 0.035], [-0.79, 0.038]], { r: 0.003, bev: 0.004 });
    p.slots(0.0326, 0.024, 0.011, 0.055, -0.82, -0.845, -0.87);
    p.cylZ('dark', 0.0075, 0.001, 0, 0.055, -0.9006, 12);
    // folded bipod
    p.box('metal', 0.03, 0.02, 0.03, 0, -0.02, -0.55, 0, 0, 0, 0.004);
    for (const s of [-1, 1]) {
      p.cylZ('metal', 0.0055, 0.13, s * 0.015, -0.028, -0.6, 10).cylZ('metalWorn', 0.004, 0.08, s * 0.015, -0.028, -0.7, 10);
      p.cylZ('rubber', 0.0075, 0.02, s * 0.015, -0.028, -0.745, 10);
    }
    // 5-25x scope: ocular, tube, turrets, objective
    p.rail(0.08, -0.22, 0.04);
    p.turn('metal', 0, 0.13, [[0.14, 0.021], [0.14, 0.0245], [0.12, 0.0255], [0.085, 0.0255], [0.08, 0.0235], [0.06, 0.0235], [0.05, 0.0165], [-0.17, 0.0165], [-0.215, 0.0275], [-0.22, 0.029], [-0.31, 0.029], [-0.316, 0.0275], [-0.316, 0.0255]], 28);
    if (fine) for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      p.box('rubber', 0.003, 0.003, 0.028, Math.cos(a) * 0.0255, 0.13 + Math.sin(a) * 0.0255, 0.102, 0, 0, a);
    }
    p.box('metal', 0.036, 0.036, 0.04, 0, 0.13, -0.075, 0, 0, 0, 0.006);
    p.turnY('metal', 0, -0.075, [[0.145, 0.012], [0.15, 0.0125], [0.152, 0.014], [0.17, 0.014], [0.172, 0.0125], [0.172, 0]], 20);
    p.cylX('metal', 0.013, 0.02, 0.026, 0.13, -0.075, 20).cylX('metal', 0.012, 0.014, -0.024, 0.13, -0.075, 20);
    if (fine) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      p.box('metalWorn', 0.0016, 0.016, 0.0016, Math.cos(a) * 0.014, 0.161, -0.075 + Math.sin(a) * 0.014);
    }
    for (const z of [-0.15, 0.015]) {
      p.box('metal', 0.03, 0.032, 0.02, 0, 0.1, z, 0, 0, 0, 0.003).cylZ('metal', 0.0205, 0.02, 0, 0.13, z, 24);
      p.pins('metalWorn', 0.034, 0.0035, [z, 0.095]);
      if (fine) for (const s of [-1, 1]) p.cylX('metalWorn', 0.003, 0.006, s * 0.021, 0.13, z, 8);
    }
    plane(root, new THREE.CircleGeometry(0.026, 24), 'glass', 0, 0.13, -0.312);
    p.cylZ('dark', 0.0255, 0.001, 0, 0.13, -0.29, 24).cylZ('dark', 0.0243, 0.001, 0, 0.13, 0.1385, 24);
    plane(root, new THREE.CircleGeometry(0.021, 24), 'glass', 0, 0.13, 0.1395);
    sight.position.set(0, 0.13, 0.14);
    mag = moving(0, (q) => boxMag(q, -0.12, 0.04, 0.03, -0.01, -0.095, 0, 1));
    magWell.position.set(0, -0.03, -0.12);
    // turns about the bore axis
    bolt = moving(0.055, (q) => {
      q.cylZ('steel', 0.0135, 0.07, 0, 0, 0.03, 16);
      q.prof('steel', 0.009, [[0.004, 0.004], [-0.006, 0.004], [-0.006, -0.004], [0.004, -0.004]], { x: 0.02, r: 0.002, bev: 0.001 });
      q.cylX('steel', 0.0048, 0.04, 0.04, -0.004, 0, 12).sphere('polymer', 0.0125, 0.068, -0.006, 0);
    });
    boltHandle.position.set(0.07, 0.049, 0.0);
    muzzle.position.set(0, 0.055, -0.9);
    ejector.position.set(0.03, 0.07, -0.05);
    leftHand.position.set(0, -0.015, -0.42);
  } else if (id === 'shotgun') {
    // machined receiver, loading port below, shells in a side saddle
    p.prof('metal', 0.042, [[0.045, 0.058], [0.03, 0.07], [-0.2, 0.07], [-0.205, 0.0], [0.03, -0.004], [0.045, 0.012]], { r: 0.007, bev: 0.006 });
    p.box('dark', 0.004, 0.02, 0.075, 0.0197, 0.05, -0.09, 0, 0, 0, 0.0015).box('steel', 0.003, 0.014, 0.065, 0.0208, 0.05, -0.09, 0, 0, 0, 0.001);
    p.box('dark', 0.026, 0.002, 0.1, 0, -0.003, -0.13);
    p.pins('steel', 0.0426, 0.0036, [0.005, 0.014], [-0.06, 0.014]);
    p.box('metal', 0.006, 0.046, 0.15, -0.0235, 0.034, -0.095, 0, 0, 0, 0.002);
    for (let i = 0; i < 5; i++) {
      const z = -0.15 + i * 0.028;
      p.cylY('red', 0.0102, 0.05, -0.036, 0.043, z, 14).cylY('brass', 0.0107, 0.014, -0.036, 0.011, z, 14);
      if (fine) p.box('polymer', 0.015, 0.014, 0.023, -0.034, 0.036, z, 0, 0, 0, 0.004);
    }
    p.guard('polymer', -0.06, 0.012, 0, 0.034);
    p.grip('polymer', 0.036, 0.004);
    p.prof('polymer', 0.036, [[0.04, 0.06], [0.1, 0.05], [0.325, 0.045], [0.332, -0.09], [0.31, -0.094], [0.14, -0.008], [0.04, -0.002]], { r: 0.014, bev: 0.008 });
    if (fine) for (let i = 0; i < 5; i++) p.prof('polymer', 0.0372, [[0.2 + i * 0.018, 0.025], [0.206 + i * 0.018, 0.025], [0.212 + i * 0.018, -0.02], [0.206 + i * 0.018, -0.02]], { r: 0.002, bev: 0.0006 });
    buttPad(p, [0.327, 0.048], [0.334, -0.094], 0.04);
    // barrel under a ventilated rib, magazine tube with its cap and clamp
    p.turn('metal', 0, 0.05, [[-0.2, 0.0165], [-0.24, 0.0165], [-0.25, 0.0135], [-0.75, 0.0128], [-0.752, 0.0142], [-0.76, 0.0142], [-0.76, 0.0095]], 24);
    p.cylZ('dark', 0.0096, 0.001, 0, 0.05, -0.7606, 16);
    p.box('metal', 0.009, 0.0025, 0.54, 0, 0.071, -0.48);
    if (fine) for (let z = -0.73; z < -0.22; z += 0.04) p.box('metal', 0.005, 0.01, 0.012, 0, 0.066, z);
    p.turn('metalWorn', 0, 0.014, [[-0.2, 0.0135], [-0.62, 0.0135], [-0.622, 0.0155], [-0.65, 0.0155], [-0.662, 0.01], [-0.662, 0]], 20);
    p.prof('metal', 0.018, [[-0.6, 0.062], [-0.615, 0.062], [-0.615, 0.004], [-0.6, 0.004]], { r: 0.004 });
    p.sphere('brass', 0.0035, 0, 0.075, -0.745);
    for (const s of [-1, 1]) p.box('metal', 0.0045, 0.008, 0.012, s * 0.006, 0.074, -0.03);
    sight.position.set(0, 0.0765, 0);
    pump = moving(0, (q) => {
      q.prof('polymer', 0.046, [[-0.265, 0.03], [-0.45, 0.03], [-0.458, 0.014], [-0.45, -0.014], [-0.275, -0.014], [-0.262, 0.0]], { r: 0.01, bev: 0.011 });
      if (fine) for (let z = -0.435; z < -0.28; z += 0.0135) q.box('polymer', 0.0485, 0.038, 0.0055, 0, 0.007, z, 0, 0, 0, 0.0026);
      q.box('metalWorn', 0.003, 0.008, 0.08, 0.0172, 0.018, -0.24).box('metalWorn', 0.003, 0.008, 0.08, -0.0172, 0.018, -0.24);
    });
    magWell.position.set(0, -0.01, -0.12);
    boltHandle.position.set(0, 0.012, -0.36);
    muzzle.position.set(0, 0.05, -0.76);
    ejector.position.set(0.03, 0.05, -0.08);
    leftHand.position.set(0, -0.012, -0.36);
  } else if (id === 'lmg') {
    // welded receiver
    p.prof('metal', 0.056, [[0.075, 0.07], [0.07, 0.078], [-0.34, 0.078], [-0.345, 0.0], [-0.25, -0.01], [0.05, -0.01], [0.075, 0.01]], { r: 0.004, bev: 0.003 });
    p.pins('metalWorn', 0.0575, 0.004, [-0.33, 0.012], [-0.33, 0.06], [-0.22, 0.012], [0.055, 0.02], [0.055, 0.058], [-0.03, 0.02], [-0.07, 0.02]);
    p.slots(0.0566, 0.007, 0.19, 0.044, -0.14);
    p.box('dark', 0.004, 0.02, 0.08, 0.027, 0.018, -0.13);
    p.guard('metal', -0.078, -0.004, -0.008, 0.034);
    p.grip('polymer', 0.024, -0.002, 0.034, 0.112);
    // stock with a cheek weld and shoulder rest
    p.prof('polymer', 0.044, [[0.07, 0.068], [0.13, 0.06], [0.33, 0.066], [0.342, -0.088], [0.3, -0.092], [0.2, -0.025], [0.07, -0.006]], { r: 0.014, bev: 0.009, holes: [[[0.21, 0.035], [0.3, 0.036], [0.304, -0.05], [0.225, 0.0]]] });
    buttPad(p, [0.334, 0.07], [0.344, -0.092], 0.05);
    // vented handguard over the gas cylinder, quick-change barrel with a carry handle
    p.prof('polymer', 0.06, [[-0.345, 0.074], [-0.59, 0.074], [-0.6, 0.02], [-0.585, -0.012], [-0.345, -0.012]], { r: 0.01, bev: 0.012 });
    p.slots(0.0608, 0.011, 0.03, 0.028, -0.39, -0.44, -0.49, -0.54);
    if (fine) for (let z = -0.57; z < -0.36; z += 0.014) p.box('polymer', 0.046, 0.006, 0.006, 0, -0.012, z, 0, 0, 0, 0.002);
    p.box('metal', 0.034, 0.012, 0.24, 0, 0.078, -0.46, 0, 0, 0, 0.004);
    p.slots(0.0346, 0.006, 0.018, 0.078, -0.38, -0.42, -0.46, -0.5, -0.54);
    p.turn('metal', 0, 0.05, [[-0.59, 0.0165], [-0.66, 0.0165], [-0.665, 0.0145], [-0.94, 0.013], [-0.96, 0.0125]], 20);
    p.turn('metalWorn', 0, 0.016, [[-0.6, 0.0115], [-0.86, 0.0115], [-0.865, 0.0135], [-0.9, 0.0135], [-0.9, 0]], 16);
    p.prof('metal', 0.024, [[-0.86, 0.068], [-0.905, 0.068], [-0.91, 0.006], [-0.86, 0.006]], { r: 0.005 });
    p.turn('metal', 0, 0.05, [[-1.02, 0.0125], [-1.03, 0.0165], [-1.1, 0.0185], [-1.115, 0.0185], [-1.115, 0.008]], 20);
    p.turn('metal', 0, 0.05, [[-0.95, 0.0122], [-1.03, 0.0122]], 16);
    p.slots(0.036, 0.005, 0.045, 0.05, -1.07);
    if (fine) p.box('dark', 0.005, 0.036, 0.045, 0, 0.05, -1.07);
    p.cylZ('dark', 0.0085, 0.001, 0, 0.05, -1.1156, 12);
    p.prof('metalWorn', 0.008, [[-0.62, 0.062], [-0.628, 0.062], [-0.636, 0.112], [-0.628, 0.118], [-0.622, 0.11]], { r: 0.003, bev: 0.001 });
    p.cylZ('polymer', 0.011, 0.13, 0, 0.118, -0.695, 16);
    for (const s of [-1, 1]) p.prof('metal', 0.0035, [[-0.868, 0.066], [-0.874, 0.108], [-0.892, 0.108], [-0.9, 0.066]], { x: s * 0.0105, r: 0.006, bev: 0.0008 });
    p.cylY('steel', 0.0014, 0.03, 0, 0.085, -0.883, 8);
    // folded bipod
    p.box('metal', 0.044, 0.018, 0.03, 0, -0.002, -0.84, 0, 0, 0, 0.004);
    for (const s of [-1, 1]) p.cylZ('metal', 0.0055, 0.2, s * 0.02, -0.012, -0.73, 10).box('rubber', 0.014, 0.012, 0.022, s * 0.02, -0.014, -0.622, 0, 0, 0, 0.004);
    // feed tray under a hinged top cover carrying the optic
    p.box('dark', 0.05, 0.004, 0.18, 0, 0.079, -0.21);
    cover = new THREE.Group();
    cover.position.set(0, 0.082, -0.02);
    const q = new Part(cover, fine);
    q.prof('metal', 0.056, [[0.01, 0.0], [0.006, 0.016], [-0.02, 0.024], [-0.26, 0.022], [-0.29, 0.01], [-0.292, 0.0]], { r: 0.004, bev: 0.005 });
    if (fine) for (const z of [-0.05, -0.23, -0.25]) q.box('metalWorn', 0.0575, 0.012, 0.005, 0, 0.012, z, 0, 0, 0, 0.002);
    q.pins('metalWorn', 0.062, 0.0055, [0, 0.005]);
    q.rail(0.026, -0.2, 0.0);
    const top = new THREE.Group();
    redDot(q, top, 0.059, -0.1);
    q.build(world);
    cover.add(top);
    root.add(cover);
    sight.position.set(0, 0.143, -0.12);
    // hundred-round box and the belt running into the tray
    mag = moving(0, (b) => {
      b.box('olive', 0.092, 0.115, 0.13, -0.022, -0.078, -0.19, 0, 0, 0, 0.007);
      b.box('olive', 0.096, 0.014, 0.134, -0.022, -0.022, -0.19, 0, 0, 0, 0.004);
      if (fine) for (const s of [-0.03, 0.03]) b.box('olive', 0.0945, 0.07, 0.012, -0.022, -0.082, -0.19 + s, 0, 0, 0, 0.002);
      b.box('metalWorn', 0.004, 0.03, 0.02, -0.07, -0.03, -0.19, 0, 0, 0, 0.0015);
      const n = fine ? 9 : 4;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1), a = k * 1.45;
        const x = -0.058 + Math.sin(a) * 0.05, y = -0.012 + (1 - Math.cos(a * 1.05)) * 0.098;
        b.cylZ('brass', 0.0058, 0.052, x, y, -0.185, 10).cylZ('brass', 0.0045, 0.022, x, y, -0.22, 10, 0.0012);
        if (fine) b.box('metal', 0.014, 0.0135, 0.01, x, y, -0.18, 0, 0, 0, 0.004);
      }
    });
    magWell.position.set(-0.03, -0.02, -0.17);
    bolt = moving(0, (b) => b.box('steel', 0.016, 0.012, 0.022, 0.033, 0.044, -0.2, 0, 0, 0, 0.003).cylX('rubber', 0.008, 0.026, 0.05, 0.044, -0.2, 14));
    boltHandle.position.set(0.055, 0.044, -0.2);
    muzzle.position.set(0, 0.05, -1.12);
    ejector.position.set(0.035, 0.02, -0.12);
    leftHand.position.set(0, -0.005, -0.47);
  } else if (id === 'dmr') {
    // milled receiver
    p.prof('metal', 0.04, [[0.065, 0.005], [0.065, 0.062], [-0.325, 0.062], [-0.325, 0.002], [-0.23, -0.006], [-0.1, -0.006], [-0.085, 0.002]], { r: 0.005, bev: 0.003 });
    p.prof('metal', 0.0415, [[0.0, 0.018], [0.0, 0.034], [-0.1, 0.034], [-0.115, 0.018]], { r: 0.006, bev: 0.0012 });
    p.pins('steel', 0.0424, 0.003, [-0.03, 0.012], [-0.062, 0.012], [0.045, 0.02], [-0.31, 0.02]);
    p.box('metal', 0.037, 0.034, 0.28, 0, 0.068, -0.08, 0, 0, 0, 0.014);
    p.box('dark', 0.004, 0.017, 0.1, 0.0187, 0.066, -0.115);
    p.prof('metalWorn', 0.0025, [[0.004, 0.018], [-0.008, 0.031], [-0.085, 0.05], [-0.098, 0.051], [-0.096, 0.044], [-0.03, 0.024], [-0.008, 0.012]], { x: 0.0215, bev: 0.0008 });
    p.guard('metal', -0.076, 0.004, 0.002, 0.036);
    p.prof('metalWorn', 0.012, [[-0.1, -0.002], [-0.088, -0.002], [-0.086, -0.022], [-0.094, -0.026]], { r: 0.002 });
    // laminated skeleton stock whose lower arm is the grip
    p.prof('wood', 0.036, [[0.05, 0.056], [0.1, 0.06], [0.325, 0.052], [0.336, -0.1], [0.3, -0.104], [0.13, -0.074], [0.092, -0.112], [0.05, -0.108], [0.026, -0.03], [0.006, 0.0], [0.03, 0.01]], {
      r: 0.012, bev: 0.008, holes: [[[0.095, 0.024], [0.285, 0.024], [0.292, -0.062], [0.14, -0.04], [0.082, -0.03]]],
    });
    buttPad(p, [0.328, 0.056], [0.338, -0.104], 0.04);
    p.box('polymer', 0.032, 0.026, 0.12, 0, 0.068, 0.205, 0, 0, 0, 0.011);
    p.box('metalWorn', 0.0375, 0.006, 0.02, 0, 0.06, 0.205);
    // slim walnut fore-end with cooling slots
    p.prof('wood', 0.045, [[-0.328, 0.056], [-0.6, 0.058], [-0.606, 0.03], [-0.595, 0.004], [-0.45, -0.008], [-0.328, -0.002]], { r: 0.01, bev: 0.01 });
    p.slots(0.0456, 0.0075, 0.03, 0.034, -0.4, -0.445, -0.49, -0.535);
    p.box('metalWorn', 0.034, 0.026, 0.27, 0, 0.072, -0.465, 0, 0, 0, 0.011);
    p.slots(0.0346, 0.006, 0.016, 0.074, -0.4, -0.44, -0.48, -0.52, -0.56);
    p.prof('metal', 0.047, [[-0.6, 0.086], [-0.614, 0.086], [-0.614, 0.0], [-0.6, 0.0]], { r: 0.008 });
    p.turn('metal', 0, 0.042, [[-0.61, 0.0115], [-0.7, 0.0115], [-0.705, 0.0098], [-1.08, 0.0088]], 18);
    p.turn('metalWorn', 0, 0.076, [[-0.61, 0.009], [-0.71, 0.009]], 14);
    p.prof('metal', 0.022, [[-0.7, 0.09], [-0.74, 0.086], [-0.76, 0.05], [-0.755, 0.028], [-0.705, 0.028]], { r: 0.006 });
    p.prof('metal', 0.02, [[-0.99, 0.03], [-0.99, 0.07], [-1.018, 0.07], [-1.024, 0.03]], { r: 0.004 });
    for (const s of [-1, 1]) p.prof('metal', 0.0032, [[-0.99, 0.066], [-0.995, 0.098], [-1.012, 0.098], [-1.02, 0.066]], { x: s * 0.0088, r: 0.006, bev: 0.0008 });
    p.cylY('steel', 0.0013, 0.024, 0, 0.08, -1.004, 8);
    p.turn('metal', 0, 0.042, [[-1.075, 0.0105], [-1.085, 0.0128], [-1.16, 0.0128], [-1.168, 0.0115], [-1.168, 0.006]], 18);
    p.slots(0.0264, 0.0035, 0.042, 0.042, -1.125);
    if (fine) p.box('dark', 0.0035, 0.0262, 0.042, 0, 0.042, -1.125);
    p.cylZ('dark', 0.006, 0.001, 0, 0.042, -1.1686, 12);
    // side-mounted 2.5x prism sight with an illuminated chevron
    p.rail(0.09, -0.2, 0.0);
    p.box('metal', 0.026, 0.02, 0.085, 0, 0.108, -0.11, 0, 0, 0, 0.003);
    p.pins('metalWorn', 0.034, 0.005, [-0.09, 0.104], [-0.13, 0.104]);
    // prism housing, hollow so the eye looks through
    for (const s of [-1, 1]) p.prof('polymer', 0.005, [[-0.066, 0.12], [-0.066, 0.158], [-0.08, 0.166], [-0.128, 0.166], [-0.14, 0.158], [-0.14, 0.12]], { x: s * 0.0195, r: 0.004, bev: 0.0015 });
    p.box('polymer', 0.042, 0.005, 0.072, 0, 0.1625, -0.104, 0, 0, 0, 0.002).box('polymer', 0.042, 0.005, 0.074, 0, 0.1215, -0.103, 0, 0, 0, 0.002);
    for (const z of [-0.067, -0.139]) p.ring('polymer', 0.0195, 0.0035, 0, 0.142, z);
    p.turn('polymer', 0, 0.142, [[-0.135, 0.019], [-0.15, 0.0195], [-0.165, 0.0245], [-0.198, 0.0245], [-0.198, 0.0215]], 24);
    p.turn('rubber', 0, 0.142, [[-0.0699, 0.0152], [-0.018, 0.0152], [-0.018, 0.0178], [-0.02, 0.019], [-0.045, 0.019], [-0.05, 0.0165], [-0.07, 0.0165]], 24);
    p.cylY('metalWorn', 0.0085, 0.012, 0, 0.171, -0.105, 16).cylX('metalWorn', 0.0085, 0.012, 0.025, 0.142, -0.105, 16);
    plane(root, new THREE.CircleGeometry(0.021, 24), 'glass', 0, 0.142, -0.194);
    plane(root, new THREE.PlaneGeometry(0.006, 0.006), 'reticle', 0, 0.142, -0.194);
    sight.position.set(0, 0.142, -0.02);
    mag = moving(0, (q) => boxMag(q, -0.17, 0.037, 0.027, 0.004, -0.128, 0.014, 2));
    magWell.position.set(0, -0.02, -0.17);
    bolt = moving(0, (q) => {
      q.box('steel', 0.005, 0.013, 0.08, 0.0185, 0.066, -0.11, 0, 0, 0, 0.002);
      q.cylX('steel', 0.0055, 0.028, 0.034, 0.063, -0.12, 12).sphere('steel', 0.0065, 0.048, 0.063, -0.12);
    });
    boltHandle.position.set(0.05, 0.063, -0.12);
    muzzle.position.set(0, 0.042, -1.17);
    ejector.position.set(0.03, 0.06, -0.1);
    leftHand.position.set(0, -0.005, -0.47);
  } else if (id === 'launcher') {
    // steel tube, wooden heat shield, flared breech
    p.turn('olive', 0, 0.07, [[-0.7, 0.0225], [-0.7, 0.027], [-0.66, 0.027], [-0.655, 0.0245], [-0.3, 0.0245], [-0.295, 0.0275], [-0.28, 0.0275], [-0.275, 0.0245], [0.16, 0.0245], [0.2, 0.034], [0.24, 0.034], [0.3, 0.026], [0.33, 0.03], [0.37, 0.05], [0.374, 0.05], [0.374, 0.046]], 28);
    p.cylZ('dark', 0.0495, 0.002, 0, 0.07, 0.3735, 28).cylZ('dark', 0.0222, 0.002, 0, 0.07, -0.695, 20);
    p.turn('wood', 0, 0.07, [[-0.2, 0.0265], [-0.195, 0.036], [-0.18, 0.038], [0.1, 0.038], [0.115, 0.036], [0.12, 0.0265]], 28);
    for (const z of [-0.155, 0.075]) p.turn('metalWorn', 0, 0.07, [[z - 0.007, 0.0382], [z - 0.006, 0.0394], [z + 0.006, 0.0394], [z + 0.007, 0.0382]], 28);
    // trigger group and fore grip hang below on brackets
    p.prof('metal', 0.026, [[0.09, 0.04], [0.09, 0.012], [-0.045, 0.012], [-0.06, 0.04]], { r: 0.005 });
    p.guard('metal', -0.045, 0.026, 0.014, 0.034);
    p.grip('wood', 0.046, 0.016, 0.032);
    p.prof('metal', 0.022, [[-0.222, 0.05], [-0.222, 0.012], [-0.278, 0.012], [-0.278, 0.05]], { r: 0.004 });
    p.prof('wood', 0.032, [[-0.23, 0.018], [-0.226, -0.075], [-0.24, -0.084], [-0.262, -0.084], [-0.274, -0.07], [-0.272, 0.018]], { r: 0.008, bev: 0.008 });
    if (fine) for (let i = 0; i < 6; i++) p.box('wood', 0.0328, 0.003, 0.03, 0, -0.012 - i * 0.011, -0.25);
    p.pins('metalWorn', 0.0268, 0.004, [0.075, 0.026], [-0.03, 0.026]);
    // optic on the left
    p.prof('metal', 0.006, [[-0.05, 0.05], [-0.05, 0.11], [-0.11, 0.11], [-0.11, 0.05]], { x: -0.041, r: 0.004, bev: 0.001 });
    p.prof('metal', 0.036, [[-0.03, 0.112], [-0.03, 0.146], [-0.11, 0.15], [-0.13, 0.142], [-0.13, 0.112]], { x: -0.058, r: 0.005, bev: 0.005 });
    p.turn('rubber', -0.058, 0.13, [[0.02, 0.013], [0.018, 0.0185], [-0.01, 0.0175], [-0.032, 0.014]], 20);
    p.turn('metal', -0.058, 0.13, [[-0.128, 0.015], [-0.135, 0.018], [-0.16, 0.018], [-0.16, 0.0155]], 20);
    plane(root, new THREE.CircleGeometry(0.0155, 20), 'glass', -0.058, 0.13, -0.158);
    p.cylZ('dark', 0.0178, 0.001, -0.058, 0.13, 0.0175, 20);
    // folding iron sights
    p.prof('metal', 0.012, [[0.128, 0.092], [0.124, 0.128], [0.118, 0.128], [0.114, 0.092]], { r: 0.002, bev: 0.001 });
    for (const s of [-1, 1]) p.box('metal', 0.0035, 0.012, 0.005, s * 0.0045, 0.132, 0.121);
    p.prof('metal', 0.006, [[-0.545, 0.092], [-0.548, 0.132], [-0.552, 0.132], [-0.558, 0.092]], { r: 0.001, bev: 0.001 });
    sight.position.set(0, 0.135, 0.14);
    // the rocket: tail tube, flared body, piezo nose
    mag = moving(0, (q) => {
      q.turn('metalWorn', 0, 0.07, [[-0.6, 0.0], [-0.6, 0.02], [-0.74, 0.02], [-0.745, 0.026]], 20);
      q.turn('olive', 0, 0.07, [[-0.745, 0.026], [-0.79, 0.044], [-0.8, 0.0455], [-0.86, 0.0455], [-0.866, 0.043], [-1.0, 0.017]], 28);
      q.turn('metalWorn', 0, 0.07, [[-0.8, 0.0458], [-0.802, 0.0466], [-0.814, 0.0466], [-0.816, 0.0458]], 28);
      q.turn('steel', 0, 0.07, [[-1.0, 0.017], [-1.004, 0.0125], [-1.04, 0.011], [-1.052, 0.005], [-1.052, 0]], 18);
      if (fine) for (let i = 0; i < 6; i++) q.box('dark', 0.003, 0.003, 0.02, Math.cos(i * 1.047) * 0.0238, 0.07 + Math.sin(i * 1.047) * 0.0238, -0.742);
    });
    magWell.position.set(0, 0.03, -0.75);
    boltHandle.position.set(0, 0.03, -0.25);
    muzzle.position.set(0, 0.07, -1.0);
    ejector.position.set(0, 0.07, 0.37);
    leftHand.position.set(0, -0.035, -0.25);
  } else {
    // polymer-framed service pistol, grip raked back
    p.prof('polymer', 0.0285, [[0.03, 0.02], [-0.142, 0.02], [-0.144, 0.0], [-0.08, -0.003], [-0.066, -0.006], [-0.01, -0.008], [0.004, -0.028], [0.022, -0.104], [0.026, -0.11], [0.066, -0.106], [0.068, -0.098], [0.046, -0.024], [0.044, -0.006], [0.056, 0.008], [0.05, 0.016]], { r: 0.005, bev: 0.005 });
    if (fine) {
      for (let i = 0; i < 11; i++) p.prof('polymer', 0.0305, [[0.0145 + i * 0.00165, -0.034 - i * 0.0058], [0.04 + i * 0.00185, -0.034 - i * 0.0058], [0.0407 + i * 0.00185, -0.037 - i * 0.0058], [0.0152 + i * 0.00165, -0.037 - i * 0.0058]], { r: 0.0005, bev: 0.0007 });
      for (let z = -0.132; z < -0.09; z += 0.0098) p.box('polymer', 0.022, 0.006, 0.0052, 0, -0.003, z, 0, 0, 0, 0.0012);
    }
    p.guard('polymer', -0.078, -0.002, -0.003, 0.034, 0.011);
    p.box('metalWorn', 0.0308, 0.0045, 0.026, 0, 0.015, -0.018, 0, 0, 0, 0.0015);
    p.pins('metalWorn', 0.0302, 0.0032, [-0.062, 0.011], [0.018, 0.0]);
    p.pins('metalWorn', 0.0316, 0.0045, [0.003, -0.022]);
    slide = moving(0, (q) => {
      q.prof('metal', 0.0292, [[0.036, 0.0165], [0.036, 0.05], [0.03, 0.053], [-0.148, 0.053], [-0.154, 0.047], [-0.154, 0.0165]], { r: 0.003, bev: 0.0035 });
      if (fine) for (let i = 0; i < 7; i++) for (const z0 of [0.0, -0.138]) if (z0 === 0 || i < 4) q.prof('dark', 0.0295, [[z0 + i * 0.0045, 0.026], [z0 + i * 0.0045 + 0.0016, 0.026], [z0 + i * 0.0045 + 0.0046, 0.046], [z0 + i * 0.0045 + 0.003, 0.046]], { r: 0.0002, bev: 0.0001 });
      q.box('dark', 0.018, 0.011, 0.034, 0.0062, 0.0482, -0.052).box('steel', 0.0165, 0.0095, 0.033, 0.0058, 0.0486, -0.052, 0, 0, 0, 0.0015); // chamber in the port
      // three-dot sights
      q.prof('metal', 0.0045, [[-0.135, 0.052], [-0.138, 0.0608], [-0.143, 0.0608], [-0.147, 0.052]], { r: 0.001, bev: 0.0006 });
      for (const s of [-1, 1]) q.prof('metal', 0.0062, [[0.026, 0.052], [0.026, 0.0608], [0.02, 0.0608], [0.012, 0.052]], { x: s * 0.0068, r: 0.001, bev: 0.0006 });
      if (fine) {
        for (const s of [-1, 1]) q.sphere('white', 0.0013, s * 0.0068, 0.0572, 0.0258);
        q.sphere('white', 0.0014, 0, 0.0572, -0.1382);
        q.box('metalWorn', 0.012, 0.018, 0.001, 0, 0.034, 0.0362);
      }
    });
    p.turn('steel', 0, 0.038, [[-0.14, 0.0072], [-0.16, 0.0072], [-0.161, 0.0064], [-0.161, 0.0045]], 18);
    p.cylZ('dark', 0.0046, 0.001, 0, 0.038, -0.1612, 12);
    if (fine) p.cylZ('metalWorn', 0.0035, 0.003, 0, 0.026, -0.1545, 10);
    sight.position.set(0, 0.0605, 0.02);
    mag = moving(0, (q) => {
      q.prof('metalWorn', 0.021, [[0.002, -0.004], [0.036, -0.004], [0.06, -0.104], [0.028, -0.108]], { r: 0.002, bev: 0.002 });
      q.prof('polymer', 0.028, [[0.018, -0.108], [0.069, -0.104], [0.071, -0.114], [0.02, -0.119]], { r: 0.003, bev: 0.002 });
      if (fine) q.cylZ('brass', 0.0048, 0.018, 0, 0.0, 0.022, 10).cylZ('brass', 0.0045, 0.009, 0, 0.0, 0.009, 10, 0.002);
    });
    magWell.position.set(0, -0.06, 0.03);
    boltHandle.position.set(0, 0.04, 0.015);
    muzzle.position.set(0, 0.038, -0.17);
    ejector.position.set(0.02, 0.05, -0.05);
    leftHand.position.set(-0.01, -0.05, 0.024);
    rightHand.position.set(0, -0.05, 0.026);
  }
  p.build(world);
  if (made) {
    const home: Record<string, THREE.Object3D | null> = { body: p.group, mag, bolt, slide, pump, cover };
    for (const g of gunAssets.meshes(id)) {
      const mesh = new THREE.Mesh(g.geo, gunMaterial(id, g.mat));
      mesh.castShadow = world;
      home[g.part]?.add(mesh);
    }
  }
  root.updateMatrixWorld(true);
  return { root, mag, bolt, slide, pump, cover, muzzle, ejector, sight, leftHand, rightHand, magWell, boltHandle };
}

const gunMats = new Map<string, THREE.MeshStandardMaterial>();
/** A finish with this gun's own shade, wear and dirt. */
function gunMaterial(id: string, key: MatKey) {
  let m = gunMats.get(id + key);
  if (!m) {
    gunMats.set(id + key, (m = gunAssets.finish((materials()[key] as THREE.MeshStandardMaterial).clone(), id, key)));
    // the painted-on edge highlights used to carry part of the brightness of dark finishes
    if (key === 'metal' || key === 'metalWorn' || key === 'polymer') m.color.multiplyScalar(1.3);
  }
  return m;
}

/** Hand grenades: fragmentation body, smoke canister or flashbang. Upright, about their real size. */
export function buildGrenade(kind: 'frag' | 'smoke' | 'flash' = 'frag') {
  const g = new THREE.Group();
  const p = new Part(g, true);
  const top = kind === 'frag' ? 0.036 : 0.058;
  if (kind === 'frag') {
    // smooth forged sphere with a weld seam and yellow marking
    const pts: P2[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI;
      pts.push([-Math.cos(a) * 0.037, Math.max(0.0001, Math.sin(a) * 0.0335)]);
    }
    p.turnY('olive', 0, 0, pts, 32);
    p.turnY('olive', 0, 0, [[-0.0018, 0.0332], [-0.001, 0.0344], [0.001, 0.0344], [0.0018, 0.0332]], 32);
    p.turnY('brass', 0, 0, [[0.0215, 0.0276], [0.0222, 0.0274], [0.0242, 0.0256], [0.0248, 0.0249]], 32);
  } else {
    const body = kind === 'smoke' ? 'grey' : 'metal', r = kind === 'smoke' ? 0.03 : 0.024;
    p.turnY(body, 0, 0, [[-0.06, 0], [-0.06, r - 0.002], [-0.058, r], [-0.05, r], [-0.0495, r - 0.0015], [-0.047, r - 0.0015], [-0.0465, r], [0.044, r], [0.0445, r - 0.0015], [0.047, r - 0.0015], [0.0475, r], [0.055, r], [0.058, r - 0.003], [0.058, 0]], 28);
    if (kind === 'smoke') p.turnY('red', 0, 0, [[0.012, r + 0.0002], [0.0122, r + 0.0006], [0.026, r + 0.0006], [0.0262, r + 0.0002]], 28).turnY('white', 0, 0, [[-0.03, r + 0.0002], [-0.0298, r + 0.0005], [-0.026, r + 0.0005], [-0.0258, r + 0.0002]], 28);
    else
      for (let i = 0; i < 6; i++) for (const y of [-0.03, -0.004, 0.022]) {
        const a = (i / 6) * Math.PI * 2, c = new THREE.CylinderGeometry(0.0065, 0.0065, 0.002, 14);
        c.rotateX(Math.PI / 2);
        c.translate(0, y, r);
        c.rotateY(a);
        p.add('dark', c);
      }
  }
  // fuze: collar, striker housing, spoon following the body, split pin with its ring
  p.turnY('metalWorn', 0, 0, [[top, 0.013], [top + 0.004, 0.0135], [top + 0.006, 0.0095], [top + 0.02, 0.0095], [top + 0.024, 0.007], [top + 0.024, 0]], 18);
  p.box('steel', 0.012, 0.016, 0.01, 0.004, top + 0.019, 0, 0, 0, 0, 0.002);
  const spoon: [number, number, number, number, number][] = kind === 'frag' ? [[0.015, top + 0.022, 0.024, -0.3, 0.003], [0.032, top + 0.004, 0.034, -1.15, 0.003], [0.0385, top - 0.03, 0.044, -1.62, 0.003]] : [[0.017, top + 0.022, 0.026, -0.3, 0.003], [0.032, top + 0.002, 0.036, -1.35, 0.003], [0.035, top - 0.04, 0.055, -1.57, 0.003]];
  for (const [x, y, l, rz, t] of spoon) p.box('metalWorn', l, t, 0.011, x, y, 0, 0, 0, rz, 0.001);
  p.cylX('steel', 0.0013, 0.03, -0.002, top + 0.014, 0.0, 6);
  p.ring('steel', 0.0125, 0.0013, -0.0165, top + 0.004, 0.012, true);
  p.build(true);
  return g;
}

export function shellCasingGeometry() {
  const pts = [[0, -0.02], [0.0046, -0.02], [0.0048, -0.0185], [0.0038, -0.0175], [0.0048, -0.0165], [0.0047, 0.009], [0.0031, 0.0135], [0.0031, 0.0195], [0.0024, 0.0195], [0.0024, 0.012]];
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 12);
}
export function brassMaterial() {
  return materials().brass;
}
/** A 12-gauge shell lying along Z, brass to the rear. */
export function buildShell() {
  const p = new Part(new THREE.Group(), true);
  p.turn('red', 0, 0, [[-0.034, 0], [-0.034, 0.0075], [-0.032, 0.0098], [0.02, 0.0098]], 18);
  p.turn('brass', 0, 0, [[0.012, 0.01], [0.012, 0.0104], [0.029, 0.0104], [0.03, 0.0114], [0.033, 0.0114], [0.033, 0]], 18);
  return p.build() as THREE.Group;
}

/** Combat knife (blade points -Z, grip at origin). */
export function buildKnife() {
  const g = new THREE.Group();
  const m = materials();
  const add = (pts: [number, number][], w: number, bev: number, mat: THREE.Material) => {
    const e = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: w, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 });
    e.translate(0, 0, -w / 2);
    e.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(e, mat);
    mesh.position.z = -0.02;
    g.add(mesh);
  };
  // black-coated clip-point blade, ground to bright steel along the edge and the clip
  const coat = new THREE.MeshStandardMaterial({ color: 0x33363a, map: (m.metal as THREE.MeshStandardMaterial).map, metalness: 0.7, roughness: 0.42 });
  const bright = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 0.95, roughness: 0.2 });
  add([[0, -0.004], [0.142, -0.003], [0.17, 0.002], [0.186, 0.01], [0.15, 0.013], [0.13, 0.017], [0, 0.017]], 0.003, 0.0012, coat);
  add([[0.012, -0.0135], [0.14, -0.012], [0.17, -0.006], [0.19, 0.004], [0.2, 0.0125], [0.184, 0.0095], [0.168, 0.001], [0.141, -0.004], [0.012, -0.005]], 0.0005, 0.0013, bright);
  add([[0.02, 0.0075], [0.11, 0.0075], [0.115, 0.009], [0.11, 0.0105], [0.02, 0.0105], [0.015, 0.009]], 0.0052, 0.0001, m.dark);
  for (let i = 0; i < 7; i++) add([[0.018 + i * 0.0085, 0.017], [0.0225 + i * 0.0085, 0.0215], [0.0265 + i * 0.0085, 0.017]], 0.0022, 0.0004, coat);
  const p = new Part(g, true);
  p.prof('metal', 0.012, [[-0.024, 0.026], [-0.014, 0.028], [-0.014, -0.028], [-0.024, -0.024]], { r: 0.004 });
  p.prof('rubber', 0.024, [[-0.014, 0.013], [0.04, 0.015], [0.09, 0.013], [0.09, -0.013], [0.06, -0.012], [0.035, -0.017], [0.005, -0.012], [-0.014, -0.014]], { r: 0.006, bev: 0.006 });
  for (let z = 0; z < 0.08; z += 0.011) p.box('dark', 0.0246, 0.02, 0.002, 0, 0, z);
  p.prof('metal', 0.018, [[0.088, 0.013], [0.1, 0.01], [0.1, -0.01], [0.088, -0.013]], { r: 0.004 });
  p.build(true);
  g.traverse((o) => (o.castShadow = o.receiveShadow = true));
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
    sand: ['#c0a273', '#9c7d50', '#d6bf94', '#7b6140'],
    hex: ['#2b3138', '#3d464f', '#1c2025', '#5b6873'],
    topo: ['#1d2a2b', '#6fae9c', '#24383a', '#6fae9c'],
    carbon: ['#17181a', '#2c2e31', '#0e0f10', '#3a3d41'],
    lava: ['#120c0a', '#ff6a1a', '#2a1510', '#ffb347'],
    damascus: ['#8d9298', '#4b4f55', '#b9bec4', '#33363b'],
    ghost: ['#e6e9ec', '#c4cad0', '#f6f8f9', '#8f979f'],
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
  } else if (camo === 'hex' || camo === 'ghost') {
    // honeycomb; rows and columns close on themselves at the edge of the tile
    const R = 128 / 9, W = 256 / 10, H = 256 / 12;
    for (let j = -1; j < 13; j++)
      for (let i = -1; i < 11; i++) {
        const n = (((i + 10) % 10) * 7 + ((j + 12) % 12) * 13) % 11;
        g.fillStyle = cols[n < 5 ? 0 : n < 8 ? 1 : n < 10 ? 2 : 3];
        g.beginPath();
        for (let a = 0; a < 6; a++) g.lineTo((i + (j & 1 ? 0.5 : 0)) * W + Math.sin((a * Math.PI) / 3) * R * 0.95, j * H + Math.cos((a * Math.PI) / 3) * R * 0.95);
        g.fill();
      }
  } else if (camo === 'carbon') {
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const up = (x + y) % 4 < 2, l = g.createLinearGradient(x * 8, y * 8, x * 8 + (up ? 0 : 8), y * 8 + (up ? 8 : 0));
        l.addColorStop(0, cols[2]);
        l.addColorStop(0.5, up ? cols[3] : cols[1]);
        l.addColorStop(1, cols[2]);
        g.fillStyle = l;
        g.fillRect(x * 8, y * 8, 8, 8);
      }
  } else if (camo === 'topo' || camo === 'lava' || camo === 'damascus') {
    // lines of equal height on a wavy ground that repeats seamlessly
    const im = g.getImageData(0, 0, 256, 256), d = im.data, w = (Math.PI * 2) / 256;
    const rgb = cols.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    const waves = Array.from({ length: 9 }, () => [Math.round(r() * 6 - 3), Math.round(r() * 6 - 3), r() * 6.28, 0.5 + r()]);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        let h = 0;
        for (const [a, b, c, k] of waves) h += Math.sin((x * a + y * b) * w + c + Math.sin((y * b - x) * w) * 0.8) * k;
        let c = rgb[0], k = 0, e = rgb[1];
        if (camo === 'lava') {
          k = Math.max(0, 1 - Math.abs(h) * 2.6);
          e = k > 0.72 ? rgb[3] : rgb[1];
          c = Math.sin(h * 5) > 0.3 ? rgb[2] : rgb[0];
        } else {
          const f = Math.abs(((h * (camo === 'topo' ? 1.5 : 2.4)) % 1 + 1) % 1 - 0.5) * 2;
          k = camo === 'topo' ? Math.min(0.85, Math.max(0, (f - 0.72) * 6)) : f;
          if (camo === 'damascus') c = Math.sin(h * 1.7) > 0 ? rgb[0] : rgb[2];
          else if (h > 0) c = rgb[2];
        }
        const o = (y * 256 + x) * 4;
        for (let i = 0; i < 3; i++) d[o + i] = c[i] + (e[i] - c[i]) * k;
      }
    g.putImageData(im, 0, 0);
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
  t.repeat.set(1, 1);
  camoTex.set(camo, t);
  return t;
}

/** The pattern itself, for the buttons in the armory. */
export const camoSwatch = (camo: string) => `url(${(camoTexture(camo).image as HTMLCanvasElement).toDataURL()})`;

/** How much the paint gives back of its swatch colour. */
const PAINT: Record<string, number> = { ghost: 0.36, arctic: 0.4, sand: 0.52, urban: 0.5, champion: 0.5, damascus: 0.7, carbon: 1, hex: 0.85 };

function camoMaterial(camo: string, base: THREE.MeshStandardMaterial) {
  const key = camo + ':' + base.uuid;
  let m = camoMats.get(key);
  if (m) return m;
  if (camo === 'gold') {
    m = new THREE.MeshStandardMaterial({ color: 0xd8aa3c, roughness: 0.42, metalness: 1, roughnessMap: base.roughnessMap, bumpMap: base === materials().wood || base.userData.key === 'wood' ? null : base.bumpMap, bumpScale: base.bumpScale, vertexColors: false });
  } else {
    const [rough, metal] = camo === 'damascus' ? [0.42, 0.9] : camo === 'carbon' ? [0.34, 0.3] : [Math.max(0.55, base.roughness), Math.min(0.25, base.metalness)];
    // real paint gives back half of the light at most; the swatch colours would glare like lamps
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(PAINT[camo] ?? 0.62), map: camoTexture(camo), roughness: rough, metalness: metal, roughnessMap: base.roughnessMap, bumpMap: base.bumpMap, bumpScale: base.bumpScale, vertexColors: true });
  }
  if (camo === 'lava') {
    m.emissive.setHex(0xffffff);
    m.emissiveMap = camoTexture(camo);
    m.emissiveIntensity = 0.3;
  }
  if (base.userData.gun) gunAssets.finish(m, base.userData.gun, base.userData.key, camo === 'gold');
  camoMats.set(key, m);
  return m;
}

/** Add visible attachments and apply a camo to a built weapon. */
export function dressWeapon(m: WeaponModel, id: string, look: Look, world = false) {
  const M = materials();
  if (look.camo !== 'none') {
    const keys = ['metal', 'metalWorn', 'polymer', 'polymerTan', 'wood', 'olive', 'fde'] as const, painted = new Set<THREE.Material>(keys.map((k) => M[k]));
    m.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && (painted.has(mesh.material as THREE.Material) || keys.includes((mesh.material as THREE.Material).userData.key))) mesh.material = camoMaterial(look.camo, mesh.material as THREE.MeshStandardMaterial);
    });
  }
  const pistol = isSidearm(id);
  const mz = m.muzzle.position;
  const p = new Part(m.root, true);
  if (look.att.includes('suppressor')) {
    const len = pistol ? 0.12 : 0.18, r = pistol ? 0.0155 : 0.021, z = mz.z + 0.012;
    const at = (k: number, rr: number): P2 => [z - k, rr];
    p.turn('metal', mz.x, mz.y, [at(0, r * 0.7), at(0.006, r * 0.95), at(0.022, r * 0.95), at(0.024, r), at(len - 0.012, r), at(len - 0.01, r * 0.92), at(len - 0.006, r * 0.92), at(len - 0.004, r), at(len, r * 0.94), at(len, 0.006)], 28);
    for (let i = 0; i < 12; i++) p.box('metalWorn', 0.0022, 0.0022, 0.013, mz.x + Math.cos(i * 0.5236) * r * 0.95, mz.y + Math.sin(i * 0.5236) * r * 0.95, z - 0.014);
    p.cylZ('dark', 0.0062, 0.001, mz.x, mz.y, z - len - 0.0004, 12);
    m.muzzle.position.z -= len - 0.012;
  }
  if (look.att.includes('grip') && !pistol) {
    const lh = m.leftHand.position, y = lh.y - 0.014, z = lh.z + 0.02;
    p.box('metal', 0.024, 0.01, 0.05, lh.x, y, z, 0, 0, 0, 0.002);
    p.turnY('polymer', lh.x, z, [[y, 0.015], [y - 0.02, 0.013], [y - 0.045, 0.0155], [y - 0.075, 0.0145], [y - 0.088, 0.0165], [y - 0.093, 0.014], [y - 0.093, 0]]);
    for (let i = 0; i < 5; i++) p.turnY('polymer', lh.x, z, [[y - 0.032 - i * 0.008, 0.015], [y - 0.033 - i * 0.008, 0.0165], [y - 0.036 - i * 0.008, 0.0165], [y - 0.037 - i * 0.008, 0.015]]);
  }
  if (look.att.includes('laser')) {
    const z = pistol ? mz.z + 0.07 : mz.z + 0.28;
    const y = pistol ? mz.y - 0.052 : mz.y - 0.012;
    const x = pistol ? 0 : 0.028;
    p.box('polymer', 0.02, 0.022, 0.06, x, y, z, 0, 0, 0, 0.003);
    p.cylZ('metalWorn', 0.0075, 0.004, x, y, z - 0.031, 14).cylY('rubber', 0.004, 0.003, x, y + 0.0115, z + 0.015, 12);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.005, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.3) }));
    lens.position.set(x, y, z - 0.0332);
    lens.rotation.y = Math.PI;
    m.root.add(lens);
  }
  p.build(world);
  if (look.att.includes('extmag') && m.mag) {
    m.mag.scale.y *= 1.4;
  }
}
