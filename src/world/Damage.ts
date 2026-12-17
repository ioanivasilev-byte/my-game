import * as THREE from 'three';
import type { CollisionWorld } from './CollisionWorld';
import { mat } from './Materials';
import { Rng } from '../core/math';

/**
 * Battle damage on the buildings.
 * - Dressing: when a map is built, its walls get shell holes with exposed rebar, bullet scars, cracks,
 *   soot above burnt openings and rust streaks, with rubble heaped below the worst of it. Placement follows
 *   the collision boxes of visible walls, so every map gets it without hand placing.
 * - Live: explosions blacken the walls around them and throw chunks of concrete that stay on the ground.
 */

/**
 * Visible masonry boxes, noted while a map is built (walls are often drawn as visual boxes with a separate,
 * invisible collider), so damage lands on what the player actually sees.
 */
interface Surf { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
const surfaces: Surf[] = [];
const MASONRY = new Set(['concrete', 'concreteDark', 'panelGrey', 'panelBeige', 'panelBlue', 'brick', 'brickDark', 'plaster', 'plasterGreen', 'plasterBlue', 'plasterYellow']);
export function noteSurface(key: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  if (!MASONRY.has(key) || y1 - y0 < 1.2) return;
  if (Math.max(x1 - x0, z1 - z0) < 1.2) return;
  // thin shells (train cars, cladding) are not masonry, except plain concrete linings
  if (Math.min(Math.abs(x1 - x0), Math.abs(z1 - z0)) < 0.1 && !key.startsWith('concrete')) return;
  surfaces.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1) });
}
/** Start noting surfaces afresh (a new map is about to be built). */
export function resetSurfaces() {
  surfaces.length = 0;
}
/** Surfaces that walls are made of, for the soot an explosion leaves. */
const BLAST_SURF = new Set(['concrete', 'brick', 'plaster', 'tile']);

type Kind = 'hole' | 'bullets' | 'cracks' | 'soot' | 'streak' | 'scorch';
const KINDS: Kind[] = ['hole', 'bullets', 'cracks', 'soot', 'streak', 'scorch'];

// ------------------------------------------------------------------ textures
const texCache = new Map<Kind, THREE.Texture>();
function tex(kind: Kind) {
  let t = texCache.get(kind);
  if (t) return t;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = new Rng(kind.length * 977 + kind.charCodeAt(0));
  const jag = (cx: number, cy: number, rad: number, n: number, j: number) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = rad * (1 - j / 2 + r.next() * j);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  };
  const crack = (x: number, y: number, len: number, w: number, a: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < len; s += 6) {
      a += (r.next() - 0.5) * 0.9;
      x += Math.cos(a) * 6;
      y += Math.sin(a) * 6;
      g.lineTo(x, y);
      if (r.next() < 0.08 && w > 0.8) {
        const [sx, sy] = [x, y];
        g.stroke();
        crack(sx, sy, len * 0.4, w * 0.6, a + (r.next() < 0.5 ? 1 : -1) * 0.9);
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(sx, sy);
      }
    }
    g.stroke();
  };
  const holeAt = (cx: number, cy: number, rad: number) => {
    g.fillStyle = 'rgba(150,145,136,0.9)';
    jag(cx, cy, rad * 1.9, 14, 0.7);
    g.fill();
    g.fillStyle = 'rgba(40,36,33,1)';
    jag(cx, cy, rad, 10, 0.5);
    g.fill();
    g.fillStyle = 'rgba(8,7,6,1)';
    jag(cx, cy, rad * 0.45, 8, 0.4);
    g.fill();
  };
  if (kind === 'hole') {
    // a shell hole through the wall: chipped rim, dark core and bent rebar
    // chipped plaster/concrete around the hole: dusty, uneven, fading out at the edge
    const rim = g.createRadialGradient(128, 128, 50, 128, 128, 124);
    rim.addColorStop(0, 'rgba(118,111,103,0.9)');
    rim.addColorStop(0.7, 'rgba(104,98,91,0.55)');
    rim.addColorStop(1, 'rgba(90,85,80,0)');
    g.fillStyle = rim;
    jag(128, 128, 120, 44, 0.5);
    g.fill();
    for (let i = 0; i < 260; i++) {
      const a = r.next() * Math.PI * 2, d = r.range(55, 118);
      g.fillStyle = `rgba(${r.next() < 0.5 ? '70,66,62' : '140,134,126'},${r.range(0.2, 0.6)})`;
      g.fillRect(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r.range(1, 5), r.range(1, 5));
    }
    g.fillStyle = 'rgba(62,58,54,1)';
    jag(128, 128, 86, 34, 0.45);
    g.fill();
    g.fillStyle = 'rgba(12,11,10,1)';
    jag(128, 128, 62, 26, 0.45);
    g.fill();
    g.strokeStyle = 'rgba(92,58,36,1)';
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.lineWidth = 3.2;
      g.beginPath();
      const y = 80 + i * 32 + r.range(-6, 6);
      g.moveTo(40, y);
      g.quadraticCurveTo(128, y + r.range(-26, 26), 216, y + r.range(-10, 10));
      g.stroke();
    }
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      const x = 90 + i * 38 + r.range(-6, 6);
      g.moveTo(x, 46);
      g.quadraticCurveTo(x + r.range(-30, 30), 128, x + r.range(-8, 8), 210);
      g.stroke();
    }
    g.strokeStyle = 'rgba(30,27,25,0.8)';
    for (let i = 0; i < 9; i++) crack(128 + Math.cos(i * 0.7) * 100, 128 + Math.sin(i * 0.7) * 100, 50, 1.4, i * 0.7);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(${r.next() < 0.5 ? '170,165,155' : '60,56,52'},${r.range(0.4, 0.9)})`;
      g.fillRect(r.range(10, 246), r.range(10, 246), r.range(1, 4), r.range(1, 4));
    }
  } else if (kind === 'bullets') {
    g.strokeStyle = 'rgba(25,22,20,0.7)';
    const n = 7 + Math.floor(r.next() * 6);
    for (let i = 0; i < n; i++) {
      const x = r.range(30, 226), y = r.range(30, 226), rad = r.range(4, 8);
      holeAt(x, y, rad);
      for (let k = 0; k < 3; k++) crack(x, y, r.range(14, 34), 1, r.next() * Math.PI * 2);
    }
  } else if (kind === 'cracks') {
    g.strokeStyle = 'rgba(28,25,22,0.85)';
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) crack(r.range(40, 216), r.range(20, 60), 220, 2.4, Math.PI / 2 + r.range(-0.5, 0.5));
    g.fillStyle = 'rgba(120,115,108,0.35)';
    for (let i = 0; i < 5; i++) {
      jag(r.range(50, 206), r.range(50, 206), r.range(10, 22), 9, 0.6);
      g.fill();
    }
  } else if (kind === 'soot') {
    // smoke stain rising from an opening: dense at the bottom, licking upward
    const grd = g.createLinearGradient(0, S, 0, 0);
    grd.addColorStop(0, 'rgba(10,9,8,0.92)');
    grd.addColorStop(0.45, 'rgba(14,13,12,0.6)');
    grd.addColorStop(1, 'rgba(20,19,18,0)');
    for (let i = 0; i < 26; i++) {
      g.fillStyle = grd;
      g.beginPath();
      const x = 128 + r.range(-70, 70), w = r.range(30, 70), top = r.range(10, 120);
      g.ellipse(x, (top + S) / 2, w / 2, (S - top) / 2, 0, 0, Math.PI * 2);
      g.globalAlpha = 0.25;
      g.fill();
    }
    g.globalAlpha = 1;
    const fade = g.createLinearGradient(0, 0, S, 0);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.2, 'rgba(0,0,0,0)');
    fade.addColorStop(0.8, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = fade;
    g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'source-over';
  } else if (kind === 'streak') {
    // rust and rain streaks running down from a ledge
    for (let i = 0; i < 22; i++) {
      const x = r.range(20, 236), len = r.range(80, 250), w = r.range(2, 9);
      const grd = g.createLinearGradient(0, 0, 0, len);
      const rust = r.next() < 0.55;
      grd.addColorStop(0, rust ? 'rgba(96,58,34,0.65)' : 'rgba(30,30,28,0.55)');
      grd.addColorStop(1, 'rgba(60,50,40,0)');
      g.fillStyle = grd;
      g.fillRect(x, 0, w, len);
    }
  } else {
    // blast scorch on a wall
    const grd = g.createRadialGradient(128, 128, 4, 128, 128, 125);
    grd.addColorStop(0, 'rgba(6,5,5,0.95)');
    grd.addColorStop(0.5, 'rgba(14,12,11,0.7)');
    grd.addColorStop(1, 'rgba(20,18,16,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(5,5,5,0.6)';
    for (let i = 0; i < 14; i++) crack(128, 128, r.range(40, 110), 1.6, r.next() * Math.PI * 2);
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(kind, t);
  return t;
}

// ------------------------------------------------------------------ the system
const STATIC_CAP = 70; // per kind
const LIVE_CAP = 40;
const RUBBLE_CAP = 900;

export class Damage {
  readonly group = new THREE.Group();
  private decals = new Map<Kind, THREE.InstancedMesh>();
  private live: THREE.InstancedMesh;
  private liveIdx = 0;
  private rubble: THREE.InstancedMesh[] = [];
  private rubbleStatic = 0;
  private rubbleIdx = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(private readonly world: CollisionWorld) {
    this.group.name = 'damage';
    const plane = new THREE.PlaneGeometry(1, 1);
    for (const k of KINDS) {
      const material = new THREE.MeshStandardMaterial({ map: tex(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.95, metalness: 0 });
      const im = new THREE.InstancedMesh(plane, material, STATIC_CAP);
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = true;
      im.renderOrder = 1;
      this.decals.set(k, im);
      this.group.add(im);
    }
    this.live = new THREE.InstancedMesh(plane, this.decals.get('scorch')!.material as THREE.Material, LIVE_CAP);
    this.live.count = 0;
    this.live.frustumCulled = false;
    this.live.renderOrder = 1;
    this.group.add(this.live);
  }

  /** Rubble meshes need the map materials, which exist only once assets are loaded. */
  private ensureRubble() {
    if (this.rubble.length) return;
    const rng = new Rng(77);
    const chunk = (detail: number) => {
      const geo = new THREE.IcosahedronGeometry(1, detail);
      const p = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * rng.range(0.7, 1.25), p.getY(i) * rng.range(0.45, 0.8), p.getZ(i) * rng.range(0.7, 1.25));
      geo.computeVertexNormals();
      return geo;
    };
    const geos = [chunk(0), chunk(0), new THREE.BoxGeometry(1, 0.5, 0.48)];
    const mats = [mat('concreteDark').material, mat('concrete').material, mat('brickDark').material];
    geos.forEach((geo, i) => {
      const im = new THREE.InstancedMesh(geo, mats[i], RUBBLE_CAP / 3);
      im.count = 0;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      this.rubble.push(im);
      this.group.add(im);
    });
  }

  /** Forget everything (map change). */
  clear() {
    for (const im of this.decals.values()) im.count = 0;
    this.live.count = 0;
    this.liveIdx = 0;
    for (const im of this.rubble) im.count = 0;
    this.rubbleStatic = 0;
    this.rubbleIdx = 0;
  }

  /** Back to the map's own damage (new match): live scorch and thrown rubble go. */
  reset() {
    this.live.count = 0;
    this.liveIdx = 0;
    const per = Math.ceil(this.rubbleStatic / 3);
    for (const im of this.rubble) im.count = Math.min(im.count, per);
    this.rubbleIdx = 0;
  }

  private put(im: THREE.InstancedMesh, i: number, p: THREE.Vector3, n: THREE.Vector3, size: number, aspect: number, spin: number) {
    // face the wall's normal, keep "up" up for streaks and soot
    const z = n.clone().normalize();
    const x = new THREE.Vector3().crossVectors(this.up, z);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    const rot = new THREE.Matrix4().makeBasis(x, y, z);
    this.q.setFromRotationMatrix(rot);
    if (spin) this.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin));
    this.s.set(size, size * aspect, 1);
    this.m.compose(p.clone().addScaledVector(z, 0.012), this.q, this.s);
    im.setMatrixAt(i, this.m);
    im.instanceMatrix.needsUpdate = true;
  }

  private add(kind: Kind, p: THREE.Vector3, n: THREE.Vector3, size: number, aspect = 1, spin = 0) {
    const im = this.decals.get(kind)!;
    if (im.count >= STATIC_CAP) return false;
    this.put(im, im.count, p, n, size, aspect, spin);
    im.count++;
    return true;
  }

  private addRubble(x: number, z: number, y: number, size: number, rng: Rng) {
    this.ensureRubble();
    const im = this.rubble[rng.int(0, this.rubble.length - 1)];
    const cap = RUBBLE_CAP / 3;
    let i = im.count;
    if (i >= cap) {
      // full: recycle the oldest thrown chunk, never the map's own piles
      const keep = Math.ceil(this.rubbleStatic / 3);
      i = keep + (this.rubbleIdx++ % Math.max(1, cap - keep));
    } else im.count++;
    this.q.setFromEuler(new THREE.Euler(rng.range(-0.4, 0.4), rng.range(0, Math.PI * 2), rng.range(-0.4, 0.4)));
    this.s.set(size, size, size);
    this.m.compose(new THREE.Vector3(x, y + size * 0.25, z), this.q, this.s);
    im.setMatrixAt(i, this.m);
    im.instanceMatrix.needsUpdate = true;
  }

  /** A heap of broken concrete at a spot. */
  private pile(x: number, z: number, y: number, radius: number, n: number, rng: Rng) {
    for (let i = 0; i < n; i++) {
      const a = rng.next() * Math.PI * 2, d = Math.sqrt(rng.next()) * radius;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const gy = this.world.floorHeight(px, pz, 0.05, y + 0.8);
      if (Math.abs(gy - y) > 0.6) continue;
      // big pieces in the middle, gravel at the edge
      this.addRubble(px, pz, gy, rng.range(0.06, 0.22) * (1.4 - d / radius), rng);
    }
  }

  /** Scatter the map's battle damage over its walls. `amount` scales with the graphics preset. */
  dress(seed: number, amount: number, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }) {
    this.clear();
    this.ensureRubble();
    const rng = new Rng(seed);
    const walls: { b: Surf; faces: { n: THREE.Vector3; w: number }[] }[] = [];
    let total = 0;
    for (const b of surfaces) {
      const h = b.y1 - b.y0;
      if (h < 2.2) continue;
      if (b.x1 < bounds.minX || b.x0 > bounds.maxX || b.z1 < bounds.minZ || b.z0 > bounds.maxZ) continue;
      const sx = b.x1 - b.x0, sz = b.z1 - b.z0;
      const faces: { n: THREE.Vector3; w: number }[] = [];
      if (sz >= 1.6) faces.push({ n: new THREE.Vector3(1, 0, 0), w: sz }, { n: new THREE.Vector3(-1, 0, 0), w: sz });
      if (sx >= 1.6) faces.push({ n: new THREE.Vector3(0, 0, 1), w: sx }, { n: new THREE.Vector3(0, 0, -1), w: sx });
      if (!faces.length) continue;
      walls.push({ b, faces });
      total += faces.reduce((a, f) => a + f.w * Math.min(h, 12), 0);
    }
    surfaces.length = 0;
    if (!walls.length) return;
    const inside = (x: number, y: number, z: number, self: Surf) => {
      for (const w of walls) {
        const o = w.b;
        if (o !== self && x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1 && z > o.z0 && z < o.z1) return true;
      }
      return false;
    };
    // roughly one mark per 28 m² of wall, capped
    const want = Math.min(STATIC_CAP * 4, Math.round((total / 28) * amount));
    const pickWall = () => {
      let t = rng.next() * total;
      for (const w of walls) {
        const h = Math.min(w.b.y1 - w.b.y0, 12);
        for (const f of w.faces) {
          t -= f.w * h;
          if (t <= 0) return { w, f };
        }
      }
      return { w: walls[walls.length - 1], f: walls[walls.length - 1].faces[0] };
    };
    const dir = new THREE.Vector3();
    let placed = 0;
    for (let tries = 0; tries < want * 6 && placed < want; tries++) {
      const { w, f } = pickWall();
      const b = w.b;
      const top = Math.min(b.y1 - 0.4, b.y0 + 12);
      const kindRoll = rng.next();
      const kind: Kind = kindRoll < 0.14 ? 'hole' : kindRoll < 0.42 ? 'bullets' : kindRoll < 0.6 ? 'cracks' : kindRoll < 0.78 ? 'soot' : 'streak';
      let y: number;
      if (kind === 'streak') y = top - rng.range(0.2, 1.2);
      else if (kind === 'hole') y = b.y0 + rng.range(0.6, Math.max(0.7, Math.min(4, top - b.y0)));
      else y = b.y0 + rng.range(0.4, Math.max(0.5, top - b.y0));
      const along = rng.range(0.5, f.w - 0.5);
      const p = new THREE.Vector3();
      if (f.n.x !== 0) p.set(f.n.x > 0 ? b.x1 : b.x0, y, b.z0 + along);
      else p.set(b.x0 + along, y, f.n.z > 0 ? b.z1 : b.z0);
      // the face must be open to the air here: not covered by another visible box or a collider
      if (inside(p.x + f.n.x * 0.05, y, p.z + f.n.z * 0.05, b)) continue;
      if (inside(p.x + f.n.x * 0.5, y, p.z + f.n.z * 0.5, b)) continue;
      const from = p.clone().addScaledVector(f.n, 0.7);
      dir.copy(f.n).negate();
      const hit = this.world.raycast(from, dir, 0.69);
      if (hit && hit.dist < 0.6) continue;
      const size = kind === 'hole' ? rng.range(0.9, 1.7) : kind === 'bullets' ? rng.range(0.7, 1.3) : kind === 'cracks' ? rng.range(1.2, 2.6) : kind === 'soot' ? rng.range(1.6, 2.8) : rng.range(1.2, 2.4);
      const aspect = kind === 'soot' ? 1.5 : kind === 'streak' ? 1.6 : 1;
      const spin = kind === 'soot' || kind === 'streak' ? 0 : rng.range(0, Math.PI * 2);
      const at = kind === 'soot' ? p.clone().setY(y + size * aspect * 0.35) : kind === 'streak' ? p.clone().setY(y - size * aspect * 0.4) : p;
      if (!this.add(kind, at, f.n, size, aspect, spin)) continue;
      placed++;
      // the worst holes drop rubble at the foot of the wall
      if (kind === 'hole' || (kind === 'cracks' && rng.next() < 0.25)) {
        const gx = p.x + f.n.x * 0.7, gz = p.z + f.n.z * 0.7;
        const gy = this.world.floorHeight(gx, gz, 0.1, y + 0.2);
        if (y - gy < 5) this.pile(gx, gz, gy, rng.range(0.6, 1.3), Math.round(rng.range(6, 14) * amount), rng);
      }
    }
    this.rubbleStatic = this.rubble.reduce((a, im) => a + im.count, 0);
  }

  /** An explosion: soot on the walls around it and chunks of concrete on the ground. */
  explosion(pos: THREE.Vector3) {
    const rng = new Rng((pos.x * 73856093) ^ (pos.z * 19349663) ^ Math.floor(performance.now()));
    const dir = new THREE.Vector3();
    const o = pos.clone().setY(pos.y + 0.4);
    let marks = 0;
    for (let i = 0; i < 10 && marks < 3; i++) {
      const a = (i / 10) * Math.PI * 2 + rng.range(0, 0.4);
      dir.set(Math.cos(a), rng.range(-0.1, 0.35), Math.sin(a)).normalize();
      const hit = this.world.raycast(o, dir, 4);
      if (!hit || !BLAST_SURF.has(hit.box.surface)) continue;
      const n = hit.normal.clone();
      if (Math.abs(n.y) > 0.5) continue;
      this.put(this.live, this.liveIdx % LIVE_CAP, hit.point, n, rng.range(2, 3.2) * (1 - hit.dist / 6), 1, rng.range(0, 6.28));
      this.liveIdx++;
      this.live.count = Math.min(LIVE_CAP, this.liveIdx);
      marks++;
    }
    const gy = this.world.floorHeight(pos.x, pos.z, 0.2, pos.y + 0.5);
    for (let i = 0; i < 9; i++) {
      const a = rng.next() * Math.PI * 2, d = rng.range(0.5, 2.6);
      const x = pos.x + Math.cos(a) * d, z = pos.z + Math.sin(a) * d;
      const y = this.world.floorHeight(x, z, 0.05, gy + 0.8);
      if (Math.abs(y - gy) < 0.8) this.addRubble(x, z, y, rng.range(0.05, 0.14), rng);
    }
  }
}
