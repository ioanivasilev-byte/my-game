import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../core/math';
import { airlinerParts } from '../combat/Aircraft';

/**
 * The airliner's look: a round fuselage skin with real door openings, painted livery (cheat lines,
 * windows, panel seams, weathering), interior lining, swept wings, engines, the tail and the landing
 * gear. Decoration only: AirportMap builds the colliders that match it.
 */

export interface ShellHole {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Which side: +1 north (z above the centre line), -1 south. */
  side: 1 | -1;
}

export interface Body {
  x0: number;
  x1: number;
  zc: number;
  /** Radius along the length. */
  r: (x: number) => number;
  /** Centre height along the length. */
  cy: (x: number) => number;
  /** Mid-body values (for the livery). */
  r0: number;
  cy0: number;
}

const AROUND = 48;
const STEP = 0.25;

/** Tube geometry with the hole quads left out. */
function tube(b: Body, holes: ShellHole[]) {
  const nx = Math.ceil((b.x1 - b.x0) / STEP);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nx; i++) {
    const x = b.x0 + ((b.x1 - b.x0) * i) / nx;
    const r = Math.max(0.02, b.r(x)), cy = b.cy(x);
    for (let j = 0; j <= AROUND; j++) {
      const phi = (j / AROUND) * Math.PI * 2;
      const c = Math.cos(phi), s = Math.sin(phi);
      pos.push(x, cy - r * c, b.zc + r * s);
      nor.push(0, -c, s);
      uv.push(i / nx, j / AROUND);
    }
  }
  const row = AROUND + 1;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < AROUND; j++) {
      const a = i * row + j, bb = (i + 1) * row + j, c = (i + 1) * row + j + 1, d = i * row + j + 1;
      // quad centre: is it inside an opening?
      const cx = (pos[a * 3] + pos[c * 3]) / 2, cyq = (pos[a * 3 + 1] + pos[c * 3 + 1]) / 2, cz = (pos[a * 3 + 2] + pos[c * 3 + 2]) / 2;
      const side = cz > b.zc ? 1 : -1;
      if (holes.some((h) => h.side === side && cx > h.x0 && cx < h.x1 && cyq > h.y0 && cyq < h.y1)) continue;
      idx.push(a, bb, d, bb, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Livery painted onto the tube's UV space: u along the body, v around it. */
function liveryTexture(b: Body, holes: ShellHole[], windows: number[], seed: number) {
  const W = 4096, H = 512;
  const cvs = document.createElement('canvas');
  cvs.width = W;
  cvs.height = H;
  const g = cvs.getContext('2d')!;
  const rng = new Rng(seed);
  const px = (x: number) => ((x - b.x0) / (b.x1 - b.x0)) * W;
  // each canvas row is one angle around the body; work out its height on the mid body
  const yOfRow = (row: number) => {
    const v = 1 - (row + 0.5) / H;
    return b.cy0 - b.r0 * Math.cos(v * Math.PI * 2);
  };
  for (let row = 0; row < H; row++) {
    const y = yOfRow(row);
    let col = '#efefea';
    if (y < b.cy0 - 0.55) col = '#aeb3b8';
    if (y > b.cy0 - 0.25 && y < b.cy0 - 0.13) col = '#1d3557';
    if (y > b.cy0 + 0.62 && y < b.cy0 + 0.7) col = '#c1272d';
    g.fillStyle = col;
    g.fillRect(0, row, W, 1);
  }
  // rows covering a height band (both sides of the body)
  const band = (y0: number, y1: number, fn: (r0: number, r1: number) => void) => {
    let start = -1;
    for (let row = 0; row <= H; row++) {
      const inside = row < H && yOfRow(row) > y0 && yOfRow(row) < y1;
      if (inside && start < 0) start = row;
      if (!inside && start >= 0) {
        fn(start, row);
        start = -1;
      }
    }
  };
  // passenger windows
  g.fillStyle = '#15191d';
  band(b.cy0 + 0.08, b.cy0 + 0.45, (r0, r1) => {
    for (const x of windows) {
      const w = px(x + 0.13) - px(x - 0.13);
      g.beginPath();
      g.roundRect(px(x - 0.13), r0, w, r1 - r0, Math.min(w, r1 - r0) * 0.35);
      g.fill();
    }
  });
  // closed door outlines on the sides without an opening
  g.strokeStyle = 'rgba(40,44,50,0.7)';
  g.lineWidth = 3;
  band(b.cy0 - 1.0, b.cy0 + 0.95, (r0, r1) => {
    for (const h of holes) g.strokeRect(px(h.x0), r0, px(h.x1) - px(h.x0), r1 - r0);
  });
  // panel seams and rivet lines
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 1.5;
  for (let x = Math.ceil(b.x0); x < b.x1; x += 1.6) {
    g.beginPath();
    g.moveTo(px(x), 0);
    g.lineTo(px(x), H);
    g.stroke();
  }
  // grime: exhaust streaks under the wings, dirt on the belly, faded patches
  for (let i = 0; i < 500; i++) {
    const dark = rng.next() < 0.7;
    g.fillStyle = dark ? `rgba(40,36,30,${rng.range(0.03, 0.09)})` : `rgba(255,255,255,${rng.range(0.04, 0.1)})`;
    g.fillRect(rng.range(0, W), rng.range(0, H), rng.range(8, 70), rng.range(2, 10));
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Text on a transparent plane (airline name, registration). */
function textPlane(text: string, w: number, h: number, color: string, font: string) {
  const cvs = document.createElement('canvas');
  cvs.width = 1024;
  cvs.height = Math.round((1024 * h) / w);
  const g = cvs.getContext('2d')!;
  g.fillStyle = color;
  g.font = font.replace('{px}', String(Math.round(cvs.height * 0.78)));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, cvs.width / 2, cvs.height / 2 + cvs.height * 0.04);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }));
}

export interface AirlinerParts {
  body: Body;
  holes: ShellHole[];
  windows: number[];
  /** Wing planform (x, distance from the centre line), top height. */
  wing: [number, number][];
  wingTop: number;
  /** Engine centres (x, z offset), radius and length. */
  engines: { x: number; o: number }[];
  gear: { x: number; o: number; wheels: number; r: number }[];
}

export function airlinerVisual(parent: THREE.Object3D, p: AirlinerParts, seed = 7) {
  const b = p.body;
  const g = new THREE.Group();
  g.name = 'airliner';
  // ---- fuselage skin and lining
  const skin = tube(b, p.holes);
  const livery = liveryTexture(b, p.holes, p.windows, seed);
  const outer = new THREE.Mesh(skin, new THREE.MeshStandardMaterial({ map: livery, roughness: 0.42, metalness: 0.25 }));
  outer.castShadow = outer.receiveShadow = true;
  const inner = new THREE.Mesh(skin, new THREE.MeshStandardMaterial({ color: 0x9c988f, roughness: 0.9, metalness: 0, side: THREE.BackSide }));
  inner.receiveShadow = true;
  for (const m of [outer, inner]) m.userData.keep = true;
  outer.userData.ownTexture = true;
  g.add(outer, inner);
  // door frames: a thin dark rim around each opening
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.5, metalness: 0.6 });
  for (const h of p.holes) {
    const yMid = (h.y0 + h.y1) / 2;
    const off = Math.sqrt(Math.max(0, b.r0 * b.r0 - (yMid - b.cy0) ** 2));
    const z = b.zc + h.side * off;
    for (const [x0, x1, y0, y1] of [
      [h.x0 - 0.06, h.x0, h.y0, h.y1],
      [h.x1, h.x1 + 0.06, h.y0, h.y1],
      [h.x0 - 0.06, h.x1 + 0.06, h.y1, h.y1 + 0.06],
    ] as const) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.16), rimMat);
      rim.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
      g.add(rim);
    }
  }
  // ---- name and registration on both sides
  for (const side of [1, -1] as const) {
    const holder = new THREE.Object3D();
    holder.position.set(0, 0, b.zc);
    holder.rotation.y = side > 0 ? 0 : Math.PI;
    const yName = b.cy0 + 1.05;
    const tilt = Math.asin(Math.min(0.95, (yName - b.cy0) / b.r0));
    const name = textPlane('AEROVIA', 8.5, 1.15, '#1d3557', 'italic 800 {px}px Arial, sans-serif');
    name.position.set(side > 0 ? 1.5 : -1.5, yName, Math.cos(tilt) * b.r0 + 0.02);
    name.rotation.x = -tilt;
    const reg = textPlane('LZ-AVB', 2.4, 0.45, '#2a2f36', '700 {px}px Arial, sans-serif');
    reg.position.set(side > 0 ? -12.5 : 12.5, b.cy0 + 0.55, Math.cos(Math.asin(0.55 / b.r0)) * b.r0 + 0.02);
    reg.rotation.x = -Math.asin(0.55 / b.r0);
    holder.add(name, reg);
    g.add(holder);
  }
  // ---- everything outside the painted tube
  airlinerParts(g, { zc: b.zc, x0: b.x0, x1: b.x1, r: b.r, cy: b.cy, wing: p.wing, wingTop: p.wingTop, engines: p.engines, gear: p.gear });
  parent.add(g);
  return g;
}

/** Rows of airline seats (cushion, backrest, armrests), as one mesh. Returns the row positions. */
export function seatRows(parent: THREE.Object3D, rows: number[], zc: number, floorY: number, blockZ: [number, number][], color = 0x2c3e6b) {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    if (rz) b.rotateZ(rz);
    b.translate(x, y, z);
    parts.push(b);
  };
  for (const x of rows)
    for (const [z0, z1] of blockZ) {
      const n = Math.max(1, Math.round((z1 - z0) / 0.5));
      const sw = (z1 - z0) / n;
      for (let k = 0; k < n; k++) {
        const z = zc + z0 + sw * (k + 0.5);
        box(0.48, 0.14, sw - 0.06, x, floorY + 0.45, z);
        box(0.12, 0.72, sw - 0.06, x - 0.27, floorY + 0.82, z, -0.12);
        box(0.1, 0.18, sw - 0.1, x - 0.3, floorY + 1.24, z);
      }
      for (let k = 0; k <= n; k++) box(0.42, 0.06, 0.05, x, floorY + 0.64, zc + z0 + sw * k);
      box(0.1, 0.42, z1 - z0, x + 0.05, floorY + 0.2, zc + (z0 + z1) / 2);
    }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 }));
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
