import * as THREE from 'three';
import type { CBox, CollisionWorld } from './CollisionWorld';
import { mat } from './Materials';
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

/** Shootable world objects: breakable glass panes and explosive barrels. */
export class Breakables {
  readonly panes: GlassPane[] = [];
  readonly barrels: ExplosiveBarrel[] = [];
  readonly boards: BoardedGap[] = [];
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
