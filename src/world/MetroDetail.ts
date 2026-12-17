import * as THREE from 'three';
import { mat } from './Materials';
import { Rng } from '../core/math';

/**
 * Detail for the metro: the look of the train cars (curved roofs, cabs with lights, handrails, straps,
 * ceiling lights, graffiti, wheels) and the cabling in the tunnels, including torn live ends that spark.
 * Everything here is decoration only; collision comes from the boxes in MetroMap.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

let shared: {
  copper: THREE.Material;
  panelLit: THREE.Material;
  head: THREE.Material;
  tail: THREE.Material;
  sign: THREE.Material;
  graffiti: THREE.Material[];
} | null = null;

function mats() {
  if (shared) return shared;
  const emit = (color: number, intensity: number) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.6 });
  shared = {
    copper: new THREE.MeshStandardMaterial({ color: 0xc07a45, metalness: 1, roughness: 0.35, emissive: 0x401800, emissiveIntensity: 0.4 }),
    panelLit: emit(0xe6efff, 1.6),
    head: emit(0xfff1c8, 3),
    tail: emit(0xff2a1a, 2.2),
    sign: emit(0xff9a2a, 1.4),
    graffiti: [0, 1, 2, 3].map((i) => new THREE.MeshStandardMaterial({ map: graffitiTex(i), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.7 })),
  };
  return shared;
}

/** Spray-painted tags for the outside of the cars. */
function graffitiTex(seed: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d')!;
  const r = new Rng(seed * 31 + 7);
  const palettes = [['#e8412c', '#ffd23f', '#101010'], ['#2bb3e6', '#f2f2f2', '#1b1b40'], ['#8ee04a', '#f04aa8', '#101010'], ['#f2f2f2', '#c03030', '#202020']];
  const [fill, hi, line] = palettes[seed % palettes.length];
  const words = ['BLKOUT', 'ZONA', 'DEPO', 'NOVA', 'KRAI', 'METRO'];
  const word = words[(seed * 3 + 1) % words.length];
  g.translate(256, 104);
  g.rotate(r.range(-0.12, 0.12));
  g.font = `900 ${r.range(92, 118)}px Impact, Arial Black, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 22;
  g.strokeStyle = line;
  g.strokeText(word, 0, 0);
  g.lineWidth = 8;
  g.strokeStyle = hi;
  g.strokeText(word, 0, 0);
  g.fillStyle = fill;
  g.fillText(word, 0, 0);
  // drips and overspray
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = fill;
    g.globalAlpha = 0.8;
    g.fillRect(r.range(70, 440), r.range(120, 150), 3, r.range(10, 40));
  }
  g.globalAlpha = 0.12;
  for (let i = 0; i < 400; i++) {
    g.fillStyle = i % 2 ? fill : hi;
    g.fillRect(r.range(30, 480), r.range(20, 175), 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, cast = false) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = cast;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}

/** A rod between two points. */
function rod(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 6) {
  const len = a.distanceTo(b);
  const geo = new THREE.CylinderGeometry(r, r, len, seg);
  const o = new THREE.Mesh(geo, m);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  parent.add(o);
  return o;
}

export interface CarOpts {
  /** Cab at the west / east end (windshield and lights). */
  cabW?: boolean;
  cabE?: boolean;
  /** Ceiling lights still working. */
  lit?: boolean;
  seed?: number;
}

/** Dress one walk-through car: floor at y, walls ±w from the track centre z, roof at y + 2.8. */
export function metroCar(parent: THREE.Object3D, x0: number, x1: number, z: number, w: number, y: number, o: CarOpts = {}) {
  const M = mats();
  const steel = mat('rail').material;
  const dark = mat('darkMetal').material;
  const paint = mat('paintedMetal').material;
  const rubber = mat('rubber').material;
  const len = x1 - x0;
  const r = new Rng(o.seed ?? Math.round(x0 * 13 + z * 7));
  // curved roof shell
  const s = new THREE.Shape();
  const R = w + 0.06, h = 0.38;
  s.moveTo(-R, 0);
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI - (i / 16) * Math.PI;
    s.lineTo(Math.cos(a) * R, Math.sin(a) * h);
  }
  s.lineTo(R - 0.06, 0);
  for (let i = 16; i >= 0; i--) {
    const a = Math.PI - (i / 16) * Math.PI;
    s.lineTo(Math.cos(a) * (R - 0.06), Math.sin(a) * (h - 0.05));
  }
  s.closePath();
  const roof = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 4 });
  roof.rotateY(Math.PI / 2);
  mesh(parent, roof, paint, x0, y + 2.8, z, true);
  // roof vents and the pantograph-less roof box
  for (let x = x0 + 2; x < x1 - 2; x += 4.5) mesh(parent, new THREE.BoxGeometry(1.4, 0.18, 0.9), dark, x, y + 3.2, z, true);
  // underfloor equipment boxes and wheels on the bogies
  for (const bx of [x0 + 2.5, x1 - 2.5]) {
    for (const dx of [-0.85, 0.85]) for (const sz of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 14);
      wheel.rotateX(Math.PI / 2);
      mesh(parent, wheel, dark, bx + dx, y - 0.88, z + sz * 0.72);
    }
  }
  for (let x = x0 + 4.5; x < x1 - 4.5; x += 2.2) mesh(parent, new THREE.BoxGeometry(1.6, 0.5, 1.8), dark, x + 0.8, y - 0.45, z);
  // inside: poles by the doors, overhead rails, straps
  for (let a = x0 + 2.9; a < x1 - 1; a += 4.9) {
    rod(parent, V(a, y, z), V(a, y + 2.45, z), 0.022, steel);
  }
  for (const sz of [-1, 1]) {
    rod(parent, V(x0 + 0.4, y + 2.05, z + sz * 0.75), V(x1 - 0.4, y + 2.05, z + sz * 0.75), 0.016, steel);
    for (let x = x0 + 0.8; x < x1 - 0.6; x += 0.7) {
      if (r.next() < 0.18) continue; // torn off
      mesh(parent, new THREE.BoxGeometry(0.03, 0.22, 0.012), rubber, x, y + 1.92, z + sz * 0.75);
      const ring = new THREE.TorusGeometry(0.045, 0.01, 5, 10);
      mesh(parent, ring, mat('rubber').material, x, y + 1.78, z + sz * 0.75);
    }
    // grab bars at the seat ends
    for (const a of [0.6, 4.2, 9.1, 13.9]) {
      const xa = x0 + a;
      if (xa > x1 - 1) continue;
      rod(parent, V(xa, y + 0.48, z + sz * (w - 0.55)), V(xa, y + 1.9, z + sz * (w - 0.3)), 0.016, steel);
    }
  }
  // ceiling light strip, some panels dead or hanging
  for (let x = x0 + 1.2; x < x1 - 1; x += 1.9) {
    const dead = !o.lit || r.next() < 0.3;
    const p = mesh(parent, new THREE.BoxGeometry(1.4, 0.04, 0.32), dead ? mat('frameWhite').material : M.panelLit, x, y + 2.46, z);
    if (dead && r.next() < 0.35) {
      p.rotation.z = r.range(0.25, 0.5) * (r.next() < 0.5 ? 1 : -1);
      p.position.y -= 0.18;
    }
  }
  // outside: door seals, a line of rivets as a darker belt, graffiti
  for (const sz of [-1, 1]) {
    const face = z + sz * (w + 0.012);
    for (let i = 0; i < 2; i++) {
      if (r.next() < 0.35) continue;
      const g = new THREE.PlaneGeometry(r.range(2.6, 3.6), r.range(0.9, 1.2));
      const gm = mesh(parent, g, M.graffiti[r.int(0, 3)], x0 + r.range(1.5, len - 1.5), y + r.range(0.35, 0.6), face);
      gm.rotation.y = sz > 0 ? 0 : Math.PI;
      gm.renderOrder = 1;
    }
    mesh(parent, new THREE.BoxGeometry(len, 0.06, 0.02), dark, (x0 + x1) / 2, y + 2.52, face);
  }
  // cabs: windshield panes either side of the end door, headlights, destination sign
  for (const [on, ex, sx] of [[o.cabW, x0, -1], [o.cabE, x1, 1]] as const) {
    if (!on) continue;
    const fx = ex + sx * 0.05;
    for (const pz of [-0.95, 0.95]) {
      const pane = mesh(parent, new THREE.BoxGeometry(0.03, 0.9, 0.8), mat('windowDark').material, fx, y + 1.55, z + pz);
      pane.castShadow = false;
      const lamp = new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12);
      lamp.rotateZ(Math.PI / 2);
      mesh(parent, lamp, sx < 0 ? M.head : M.tail, fx + sx * 0.02, y + 0.7, z + pz * 1.05);
    }
    mesh(parent, new THREE.BoxGeometry(0.04, 0.22, 1.1), M.sign, fx, y + 2.28, z);
    mesh(parent, new THREE.BoxGeometry(0.25, 0.3, 2.4), dark, ex + sx * 0.12, y + 0.1, z, true); // coupler/buffer beam
  }
}

/** Gangway bellows between two cars. */
export function gangway(parent: THREE.Object3D, x: number, z: number, y: number) {
  const rubber = mat('rubber').material;
  for (let i = -2; i <= 2; i++) mesh(parent, new THREE.BoxGeometry(0.08, 2.3, 1.5), rubber, x + i * 0.1, y + 1.15, z);
}

/** A sagging cable between two points (thicker than the street power lines). */
export function sagCable(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, sag: number, r = 0.022) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 5, false);
  const m = new THREE.Mesh(geo, mat('rubber').material);
  parent.add(m);
}

/** Bundles of cables along a tunnel wall, hung from brackets. `side` points from the wall into the tunnel. */
export function cableRun(parent: THREE.Object3D, x0: number, x1: number, wallZ: number, side: number, y: number, rng: Rng) {
  const dark = mat('darkMetal').material;
  const step = 3;
  for (let x = x0; x <= x1; x += step) {
    mesh(parent, new THREE.BoxGeometry(0.06, 0.06, 0.32), dark, x, y + 0.04, wallZ + side * 0.16);
    mesh(parent, new THREE.BoxGeometry(0.06, 0.5, 0.05), dark, x, y + 0.25, wallZ + side * 0.02);
  }
  for (let k = 0; k < 3; k++) {
    const off = wallZ + side * (0.08 + k * 0.08);
    for (let x = x0; x + step <= x1 + 0.01; x += step) {
      // now and then a cable has come off its bracket and hangs in a long loop
      const loose = rng.next() < 0.08;
      sagCable(parent, V(x, y + 0.06 - k * 0.03, off), V(x + step, y + 0.06 - k * 0.03, off), loose ? rng.range(0.6, 1.2) : rng.range(0.05, 0.14), 0.02 + k * 0.006);
    }
  }
}

/**
 * A torn cable hanging from `top`, swinging down to a frayed copper end at `end`.
 * Returns the point where it sparks.
 */
export function danglingCable(parent: THREE.Object3D, top: THREE.Vector3, end: THREE.Vector3, rng: Rng) {
  const M = mats();
  const mid = top.clone().lerp(end, 0.5);
  mid.x += rng.range(-0.3, 0.3);
  mid.z += rng.range(-0.3, 0.3);
  const pts = [top, top.clone().lerp(mid, 0.5).setY(top.y - 0.25), mid, end.clone().add(V(rng.range(-0.1, 0.1), 0.25, rng.range(-0.1, 0.1))), end];
  const curve = new THREE.CatmullRomCurve3(pts);
  for (const [r, dz] of [[0.028, 0], [0.018, 0.05]] as const) {
    const geo = new THREE.TubeGeometry(curve, 20, r, 6, false);
    geo.translate(dz, 0, dz);
    const m = new THREE.Mesh(geo, mat('rubber').material);
    m.castShadow = true;
    parent.add(m);
  }
  // the mount it tore from
  mesh(parent, new THREE.BoxGeometry(0.22, 0.12, 0.22), mat('darkMetal').material, top.x, top.y + 0.04, top.z);
  // frayed copper strands
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tip = end.clone().add(V(Math.cos(a) * 0.05, -rng.range(0.05, 0.12), Math.sin(a) * 0.05));
    rod(parent, end, tip, 0.005, M.copper, 4);
  }
  return end.clone().add(V(0, -0.08, 0));
}
