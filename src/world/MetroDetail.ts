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

/**
 * A spray-painted piece: a soft cloud, fat overlapping letters with a colour fade, dark outline, highlights,
 * runs that start at the letters, and scrubbed patches where the car shows through.
 */
function graffitiTex(seed: number) {
  const W = 1024, H = 288, c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = new Rng(seed * 31 + 7);
  const [top, low, line, cloud] = [['#d9b25a', '#a8402c', '#15110f', '120,150,160'], ['#b9c8cc', '#3f6f8c', '#10141c', '150,70,60'], ['#a9b860', '#3f6a48', '#121410', '190,180,150'], ['#c9c4bc', '#7c7a78', '#141414', '110,40,36']][seed % 4];
  const word = ['ZONA', 'KRAI', 'DEPO', 'NOVA'][seed % 4];
  // each spray dot is soft: overspray thins out towards the rim
  const mist = (x: number, y: number, q: number, col: string, a: number) => {
    const k = g.createRadialGradient(x, y, 0, x, y, q);
    k.addColorStop(0, `rgba(${col},${a})`);
    k.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = k;
    g.fillRect(x - q, y - q, q * 2, q * 2);
  };
  for (let i = 0; i < 60; i++) mist(r.range(150, W - 150), r.range(100, H - 100), r.range(40, 95), cloud, 0.13);
  const size = 190, step = 176, x0 = W / 2 - ((word.length - 1) * step) / 2;
  const put = word.split('').map((ch, i) => ({ ch, x: x0 + i * step + r.range(-8, 8), y: H / 2 - 6 + r.range(-12, 12), a: r.range(-0.13, 0.13), s: r.range(0.94, 1.08) }));
  g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const each = (f: (ch: string) => void) => {
    for (const p of put) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.scale(p.s * 1.12, p.s);
      f(p.ch);
      g.restore();
    }
  };
  // runs first: the letters cover where they start
  for (let i = 0; i < 9; i++) {
    const p = r.pick(put), x = p.x + r.range(-50, 50), y = p.y + 50, l = r.range(25, 70);
    g.strokeStyle = r.next() < 0.5 ? line : low;
    g.lineWidth = r.range(2, 4);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, Math.min(H - 6, y + l));
    g.stroke();
  }
  g.shadowColor = line;
  g.shadowBlur = 10;
  each((ch) => { g.lineWidth = 34; g.strokeStyle = line; g.strokeText(ch, 5, 6); });
  g.shadowBlur = 0;
  const fill = g.createLinearGradient(0, -80, 0, 80);
  fill.addColorStop(0, top);
  fill.addColorStop(0.45, top);
  fill.addColorStop(0.75, low);
  each((ch) => { g.lineWidth = 12; g.strokeStyle = line; g.strokeText(ch, 0, 0); g.fillStyle = fill; g.fillText(ch, 0, 0); });
  // bubbles and glints
  g.globalAlpha = 0.5;
  for (const p of put) for (let i = 0; i < 2; i++) { g.fillStyle = '#f0ece2'; g.beginPath(); g.ellipse(p.x + r.range(-40, 30), p.y - r.range(20, 60), r.range(5, 13), 3.5, -0.4, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  // worn off: long wipes, chips and a thin film of dirt
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${r.range(0.3, 1)})`; g.fillRect(r.range(0, W), r.range(0, H), r.range(1, 7), r.range(1, 4)); }
  for (let i = 0; i < 16; i++) mist(r.range(100, W - 100), r.range(30, H - 30), r.range(20, 70), '0,0,0', 0.4);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(58,50,40,0.24)';
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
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
  /** Ceiling lights still working. */
  lit?: boolean;
  /** Left edges of the 1.4 m doorways: graffiti keeps clear of them. */
  doors?: number[];
  seed?: number;
}

/** Lamps, overhead rails, straps and graffiti of one walk-through car (the body is in RailCars). */
export function metroCar(parent: THREE.Object3D, x0: number, x1: number, z: number, w: number, y: number, o: CarOpts = {}) {
  const M = mats();
  const steel = mat('rail').material;
  const rubber = mat('rubber').material;
  const len = x1 - x0;
  const r = new Rng(o.seed ?? Math.round(x0 * 13 + z * 7));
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
  // outside: a piece now and then, always on a solid panel between two doorways, below the windows
  for (const sz of [-1, 1]) {
    const face = z + sz * (w + 0.033);
    let from = 0;
    for (const d of [...(o.doors ?? []).map((k) => k - x0), len]) {
      const room = d - from - 0.3, mid = (from + d) / 2;
      from = d + 1.4;
      if (room < 1.7 || r.next() < 0.5) continue;
      const pw = Math.min(room, 2.75), gm = mesh(parent, new THREE.PlaneGeometry(pw, (pw * 288) / 1024), M.graffiti[r.int(0, 3)], x0 + mid, y + 0.42, face);
      gm.rotation.y = sz > 0 ? 0 : Math.PI;
      gm.renderOrder = 1;
    }
  }
}

/** Gangway bellows between two cars: folded rubber on the sides and overhead, open to walk through. */
export function gangway(parent: THREE.Object3D, x: number, z: number, y: number) {
  const rubber = mat('rubber').material, steel = mat('darkMetal').material;
  for (let i = -2; i <= 2; i++) {
    const k = i % 2 ? 0.05 : 0, px = x + i * 0.11;
    for (const s of [-1, 1]) mesh(parent, new THREE.BoxGeometry(0.075, 2.34, 0.1), rubber, px, y + 1.15, z + s * (0.72 + k));
    mesh(parent, new THREE.BoxGeometry(0.075, 0.1, 1.54 + k * 2), rubber, px, y + 2.29 + k, z);
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) mesh(parent, new THREE.BoxGeometry(0.05, 2.45, 0.09), steel, x + e * 0.24, y + 1.18, z + s * 0.84);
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
