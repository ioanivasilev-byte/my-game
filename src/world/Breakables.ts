import * as THREE from 'three';
import type { CBox, CollisionWorld } from './CollisionWorld';
import { mat } from './Materials';
import { worldUV } from './MeshBuilder';
import { createCar, type CarRecord } from './Vehicles';
import type { Combatant } from '../core/types';

export interface GlassPane {
  kind: 'glass';
  mesh: THREE.Mesh;
  box: CBox;
  broken: boolean;
}

export interface BoardedGap {
  kind: 'boards';
  group: THREE.Group;
  box: CBox;
  center: THREE.Vector3;
  health: number;
  broken: boolean;
}

export interface ExplosiveBarrel {
  kind: 'barrel';
  object: THREE.Object3D;
  box: CBox;
  position: THREE.Vector3;
  health: number;
  exploded: boolean;
  fuse: number; // seconds until explosion once ignited (<0 = not ignited)
  lastAttacker: Combatant | null;
}

/** A bricked-up doorway that explosives can blow open. */
export interface BreachWall {
  kind: 'breach';
  mesh: THREE.Mesh;
  box: CBox;
  center: THREE.Vector3;
  /** Unit vector across the wall (debris is thrown both ways). */
  normal: THREE.Vector3;
  health: number;
  broken: boolean;
  debris: THREE.Group;
}

export const BREACH_HP = 260;
export const CAR_HP = 320;

/** Shootable world objects: breakable glass panes and explosive barrels. */
export class Breakables {
  readonly panes: GlassPane[] = [];
  readonly barrels: ExplosiveBarrel[] = [];
  readonly boards: BoardedGap[] = [];
  readonly breaches: BreachWall[] = [];
  readonly cars: CarRecord[] = [];
  readonly group = new THREE.Group();

  constructor(private readonly col: CollisionWorld) {
    this.group.name = 'breakables';
  }

  addGlass(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat('glass').material);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.renderOrder = 2;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    const pane: GlassPane = { kind: 'glass', mesh, box: null as unknown as CBox, broken: false };
    pane.box = this.col.add(x0, y0, z0, x1, y1, z1, 'glass', pane);
    this.panes.push(pane);
    return pane;
  }

  breakGlass(p: GlassPane) {
    if (p.broken) return false;
    p.broken = true;
    p.box.enabled = false;
    p.mesh.visible = false;
    return true;
  }

  /** Planks nailed across a doorway; blocks movement and bullets until destroyed. */
  addBoards(axis: 'x' | 'z', a0: number, a1: number, c: number, y0: number, y1: number) {
    const g = new THREE.Group();
    const m = mat('wood').material;
    const w = a1 - a0;
    const n = Math.max(4, Math.round((y1 - y0) / 0.38));
    for (let i = 0; i < n; i++) {
      const y = y0 + 0.25 + (i / (n - 1)) * (y1 - y0 - 0.45);
      const len = w + 0.3;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2 + Math.random() * 0.06, 0.035), m);
      plank.position.set(0, y, 0);
      plank.rotation.z = (Math.random() - 0.5) * 0.35;
      plank.castShadow = plank.receiveShadow = true;
      g.add(plank);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(w, y1 - y0) * 0.95, 0.18, 0.03), m);
    cross.position.set(0, (y0 + y1) / 2, 0.04);
    cross.rotation.z = Math.atan2(y1 - y0, w) * (Math.random() < 0.5 ? 1 : -1);
    cross.castShadow = true;
    g.add(cross);
    const mid = (a0 + a1) / 2;
    if (axis === 'x') g.position.set(mid, 0, c);
    else {
      g.position.set(c, 0, mid);
      g.rotation.y = Math.PI / 2;
    }
    this.group.add(g);
    const gap: BoardedGap = { kind: 'boards', group: g, box: null as unknown as CBox, center: new THREE.Vector3(axis === 'x' ? mid : c, (y0 + y1) / 2, axis === 'x' ? c : mid), health: 160, broken: false };
    gap.box = axis === 'x' ? this.col.add(a0, y0, c - 0.08, a1, y1, c + 0.08, 'wood', gap) : this.col.add(c - 0.08, y0, a0, c + 0.08, y1, a1, 'wood', gap);
    this.boards.push(gap);
    return gap;
  }

  /** Damage boards; returns true when they break. */
  damageBoards(b: BoardedGap, amount: number) {
    if (b.broken) return false;
    b.health -= amount;
    // planks fall off one by one as health drops
    const left = Math.ceil((Math.max(0, b.health) / 160) * b.group.children.length);
    b.group.children.forEach((c, i) => (c.visible = i < left));
    if (b.health > 0) return false;
    b.broken = true;
    b.box.enabled = false;
    b.group.visible = false;
    return true;
  }

  /** Brick infill filling a wall opening; only explosives break it. */
  addBreach(axis: 'x' | 'z', a0: number, a1: number, c: number, t: number, y0: number, y1: number, matKey: string) {
    const lo = c - t / 2 + 0.03, hi = c + t / 2 - 0.03;
    const [x0, z0, x1, z1] = axis === 'x' ? [a0, lo, a1, hi] : [lo, a0, hi, a1];
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const md = mat(matKey);
    worldUV(geo, md.scale);
    const mesh = new THREE.Mesh(geo, md.material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    // rubble left behind once it is blown (hidden until then)
    const debris = new THREE.Group();
    debris.visible = false;
    const center = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const normal = axis === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const len = a1 - a0;
    for (let i = 0; i < 26; i++) {
      const s = 0.12 + Math.random() * 0.22;
      const g = new THREE.BoxGeometry(s * 1.6, s * 0.7, s);
      const side = Math.random() < 0.5 ? -1 : 1;
      const along = (Math.random() - 0.5) * (len + 0.8);
      const out = side * (0.2 + Math.random() * 1.6);
      const px = axis === 'x' ? center.x + along : center.x + out;
      const pz = axis === 'x' ? center.z + out : center.z + along;
      g.rotateY(Math.random() * 3);
      g.rotateX((Math.random() - 0.5) * 0.8);
      g.translate(px, y0 + s * 0.3, pz);
      worldUV(g, md.scale);
      const m = new THREE.Mesh(g, md.material);
      m.castShadow = true;
      debris.add(m);
    }
    this.group.add(debris);
    const w: BreachWall = { kind: 'breach', mesh, box: null as unknown as CBox, center, normal, health: BREACH_HP, broken: false, debris };
    w.box = this.col.add(x0, y0, z0, x1, y1, z1, 'concrete', w);
    this.breaches.push(w);
    return w;
  }

  /** Damage a bricked-up doorway; returns true when it gives way. */
  damageBreach(w: BreachWall, amount: number) {
    if (w.broken) return false;
    w.health -= amount;
    if (w.health > 0) return false;
    w.broken = true;
    w.box.enabled = false;
    w.mesh.visible = false;
    w.debris.visible = true;
    return true;
  }

  /** A parked car that can catch fire and explode. */
  addCar(rec: CarRecord) {
    this.cars.push(rec);
  }

  /** Swap a car for a burnt-out wreck (the original is hidden even after static merging). */
  wreckCar(c: CarRecord) {
    if (c.destroyed) return;
    c.destroyed = true;
    c.object.traverse((o) => (o.visible = false));
    for (const p of c.pieces) {
      const pos = p.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (!p.saved) p.saved = (pos.array as Float32Array).slice(p.start * 3, (p.start + p.count) * 3);
      const x = pos.getX(p.start), y = pos.getY(p.start), z = pos.getZ(p.start);
      for (let i = p.start; i < p.start + p.count; i++) pos.setXYZ(i, x, y, z);
      pos.needsUpdate = true;
    }
    const wreck = createCar({ burned: true, style: c.style });
    wreck.position.set(c.x, c.y, c.z);
    wreck.quaternion.copy(c.object.quaternion);
    this.group.add(wreck);
    c.wreck = wreck;
    c.burn = 30;
  }

  addBarrel(object: THREE.Object3D, x: number, y: number, z: number) {
    object.position.set(x, y, z);
    this.group.add(object);
    const b: ExplosiveBarrel = { kind: 'barrel', object, box: null as unknown as CBox, position: new THREE.Vector3(x, y, z), health: 40, exploded: false, fuse: -1, lastAttacker: null };
    b.box = this.col.add(x - 0.28, y, z - 0.28, x + 0.28, y + 0.88, z + 0.28, 'metal', b);
    this.barrels.push(b);
    return b;
  }

  /** Remove everything (map change). */
  clear() {
    this.panes.length = 0;
    this.barrels.length = 0;
    this.boards.length = 0;
    this.breaches.length = 0;
    this.cars.length = 0;
    for (const c of [...this.group.children]) this.group.remove(c);
  }

  /** Restore everything (match restart). */
  reset() {
    for (const p of this.panes) {
      p.broken = false;
      p.box.enabled = true;
      p.mesh.visible = true;
    }
    for (const g of this.boards) {
      g.broken = false;
      g.health = 160;
      g.box.enabled = true;
      g.group.visible = true;
      for (const c of g.group.children) c.visible = true;
    }
    for (const w of this.breaches) {
      w.broken = false;
      w.health = BREACH_HP;
      w.box.enabled = true;
      w.mesh.visible = true;
      w.debris.visible = false;
    }
    for (const c of this.cars) {
      c.health = CAR_HP;
      c.fuse = -1;
      (c as { alarmed?: boolean; windows?: number }).alarmed = false;
      (c as { alarmed?: boolean; windows?: number }).windows = 0;
      c.lastAttacker = null;
      if (!c.destroyed) continue;
      c.destroyed = false;
      c.object.traverse((o) => (o.visible = true));
      for (const p of c.pieces) {
        if (!p.saved) continue;
        const pos = p.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        (pos.array as Float32Array).set(p.saved, p.start * 3);
        pos.needsUpdate = true;
      }
      if (c.wreck) this.group.remove(c.wreck);
      c.wreck = null;
      c.burn = 0;
    }
    for (const b of this.barrels) {
      b.exploded = false;
      b.fuse = -1;
      b.health = 40;
      b.lastAttacker = null;
      b.box.enabled = true;
      b.object.visible = true;
    }
  }
}
