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

  addBarrel(object: THREE.Object3D, x: number, y: number, z: number) {
    object.position.set(x, y, z);
    this.group.add(object);
    const b: ExplosiveBarrel = { kind: 'barrel', object, box: null as unknown as CBox, position: new THREE.Vector3(x, y, z), health: 40, exploded: false, fuse: -1, lastAttacker: null };
    b.box = this.col.add(x - 0.28, y, z - 0.28, x + 0.28, y + 0.88, z + 0.28, 'metal', b);
    this.barrels.push(b);
    return b;
  }

  /** Restore everything (match restart). */
  reset() {
    for (const p of this.panes) {
      p.broken = false;
      p.box.enabled = true;
      p.mesh.visible = true;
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
