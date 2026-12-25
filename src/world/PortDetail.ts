import * as THREE from 'three';
import { mat } from './Materials';
import { Rng } from '../core/math';
import { IS_TOUCH } from '../core/Device';

/**
 * Ship detail for the port: painted hull skins with plating, waterline, rust runs and the name,
 * lifeboats on davits, radar masts and tyre fenders. Decoration only; collision lives in PortMap.
 */

export interface HullPaint {
  /** Colour above the boot-top. */
  top: string;
  /** Antifouling below the waterline. */
  bottom: string;
  name: string;
  /** World height of the waterline. */
  water: number;
  seed: number;
}

/** Plan-view outline (x, z), counter-clockwise seen from above. */
export type Outline = [number, number][];

function hullTexture(perimeter: number, y0: number, y1: number, p: HullPaint, names: { u: number; mirror: boolean }[]) {
  const W = IS_TOUCH ? 2048 : 4096, H = W / 8;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = new Rng(p.seed);
  const vy = (y: number) => H - ((y - y0) / (y1 - y0)) * H;
  const ux = (u: number) => (u / perimeter) * W;
  const wl = vy(p.water);
  g.fillStyle = p.top;
  g.fillRect(0, 0, W, H);
  g.fillStyle = p.bottom;
  g.fillRect(0, wl, W, H - wl);
  // boot-top stripe just above the water, worn
  g.fillStyle = '#16181a';
  g.fillRect(0, wl - H * 0.05, W, H * 0.05);
  // plate seams
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = W / 1400;
  for (let u = 0; u < perimeter; u += 3.2) {
    g.beginPath();
    g.moveTo(ux(u), 0);
    g.lineTo(ux(u), H);
    g.stroke();
  }
  for (let y = y0 + 1.4; y < y1; y += 1.4) {
    g.beginPath();
    g.moveTo(0, vy(y));
    g.lineTo(W, vy(y));
    g.stroke();
  }
  // weathering: blotches and rust runs from the deck edge and scuppers
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${r.next() < 0.5 ? '60,40,28' : '255,255,255'},${r.range(0.03, 0.08)})`;
    g.fillRect(r.range(0, W), r.range(0, H), r.range(4, 30), r.range(3, 14));
  }
  for (let i = 0; i < 90; i++) {
    const x = r.range(0, W), len = r.range(H * 0.15, H * 0.7), w = r.range(1, 4);
    const grd = g.createLinearGradient(0, 0, 0, len);
    grd.addColorStop(0, 'rgba(120,62,30,0.75)');
    grd.addColorStop(1, 'rgba(120,62,30,0)');
    g.fillStyle = grd;
    g.fillRect(x, r.range(0, H * 0.08), w, len);
  }
  // draft marks and the name
  g.fillStyle = 'rgba(235,235,230,0.9)';
  g.font = `bold ${H * 0.07}px Arial`;
  for (const n of names) for (let k = 0; k < 4; k++) {
    g.save();
    g.translate(ux(n.u) + W * 0.05, vy(p.water - 0.4 + k * 0.6));
    if (n.mirror) g.scale(-1, 1);
    g.fillText(String(4 + k * 2), 0, 0);
    g.restore();
  }
  g.font = `900 ${H * 0.2}px Arial Black, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const n of names) {
    g.save();
    g.translate(ux(n.u), vy(y1 - (y1 - y0) * 0.22));
    // the texture runs right-to-left on some faces: paint the name mirrored there so it reads from outside
    if (n.mirror) g.scale(-1, 1);
    g.fillStyle = 'rgba(235,235,230,0.95)';
    g.fillText(p.name, 0, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * A painted hull skin: vertical plating following the outline from y0 to y1, mapped with one long texture.
 * `names` are fractions of the perimeter where the name is painted.
 */
export function hullSkin(parent: THREE.Object3D, outline: Outline, y0: number, y1: number, paint: HullPaint, names: number[], lean?: (x: number, z: number, v: number) => [number, number]) {
  const pts = [...outline, outline[0]];
  let per = 0;
  for (let i = 1; i < pts.length; i++) per += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  // columns of the outline, each leaning in toward the keel by "lean" (v = 0 at the bottom, 1 at the deck)
  const rows = lean ? 7 : 1;
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    if (i) u += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    for (let k = 0; k <= rows; k++) {
      const v = k / rows, [px, pz] = lean ? lean(x, z, v) : [x, z];
      pos.push(px, y0 + (y1 - y0) * v, pz);
      uv.push(u / per, v);
      if (i && k) {
        const a = (i - 1) * (rows + 1) + k - 1, b = i * (rows + 1) + k - 1;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  }
  // where each name goes, and whether the texture runs backwards there as seen from outside
  let cx = 0, cz = 0;
  for (const [x, z] of outline) { cx += x; cz += z; }
  cx /= outline.length;
  cz /= outline.length;
  const placed = names.map((f) => {
    let left = f * per;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (left <= len || i === pts.length - 2) {
        const tx = (bx - ax) / len, tz = (bz - az) / len;
        // outward normal: the perpendicular pointing away from the centre
        let nx = tz, nz = -tx;
        if (nx * (ax - cx) + nz * (az - cz) < 0) { nx = -nx; nz = -nz; }
        // looking at the face (direction −n), "right" is (−n) × up = (nz, 0, −nx)
        return { u: f * per, mirror: tx * nz + tz * -nx < 0 };
      }
      left -= len;
    }
    return { u: f * per, mirror: false };
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map: hullTexture(per, y0, y1, paint, placed), roughness: 0.62, metalness: 0.35, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.keep = true;
  m.userData.ownTexture = true;
  parent.add(m);
  return m;
}

/** A flat deck plate following an outline at height y. */
export function deckPlate(parent: THREE.Object3D, outline: Outline, y: number, matKey = 'darkMetal') {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(s);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(matKey).material);
  m.position.y = y;
  m.receiveShadow = true;
  parent.add(m);
}

/** A bulwark (low steel wall) along a polyline, both faces visible. */
export function bulwark(parent: THREE.Object3D, line: Outline, y0: number, h: number, color?: number) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const b = pos.length / 3;
    pos.push(ax, y0, az, bx, y0, bz, bx, y0 + h, bz, ax, y0 + h, az);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const material = (mat('paintedMetal').material as THREE.MeshStandardMaterial).clone();
  material.side = THREE.DoubleSide;
  if (color !== undefined) material.color.setHex(color);
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.userData.keep = true;
  parent.add(m);
}

/** Old tyres hung along a hull side as fenders. */
export function tyreFenders(parent: THREE.Object3D, x0: number, x1: number, z: number, y: number, step = 1.6) {
  const rubber = mat('rubber').material;
  const geo = new THREE.TorusGeometry(0.38, 0.15, 8, 16);
  for (let x = x0; x <= x1; x += step) {
    const t = new THREE.Mesh(geo, rubber);
    t.position.set(x, y, z);
    t.castShadow = true;
    parent.add(t);
  }
}
