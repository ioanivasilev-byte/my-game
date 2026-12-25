import * as THREE from 'three';
import type { Combatant, DamageInfo, HitZone, Team } from '../../core/types';
import { damp } from '../../core/math';

const HEAD_Y = 1.6, HEAD_R = 0.135;
let shared: { plate: THREE.BufferGeometry; back: THREE.BufferGeometry; stand: THREE.BufferGeometry; face: THREE.Material; wood: THREE.Material; steel: THREE.Material; hole: THREE.BufferGeometry; holeMat: THREE.Material } | null = null;

/** Printed silhouette on a plywood board, with the scoring zones drawn in. */
function parts() {
  if (shared) return shared;
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0);
  s.lineTo(-0.2, 0.78);
  s.lineTo(-0.27, 0.86);
  s.lineTo(-0.27, 1.26);
  s.quadraticCurveTo(-0.26, 1.4, -0.1, 1.43);
  s.lineTo(-0.07, 1.5);
  s.absarc(0, HEAD_Y, HEAD_R, Math.PI * 1.2, -Math.PI * 0.2, true);
  s.lineTo(0.07, 1.5);
  s.lineTo(0.1, 1.43);
  s.quadraticCurveTo(0.26, 1.4, 0.27, 1.26);
  s.lineTo(0.27, 0.86);
  s.lineTo(0.2, 0.78);
  s.lineTo(0.2, 0);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 768;
  const x = c.getContext('2d')!;
  // texture covers x -0.32..0.32, y 0..1.92
  const px = (v: number) => ((v + 0.32) / 0.64) * 256, py = (v: number) => 768 - (v / 1.92) * 768;
  x.fillStyle = '#c9b48c';
  x.fillRect(0, 0, 256, 768);
  x.fillStyle = 'rgba(90,60,30,0.16)';
  for (let i = 0; i < 40; i++) x.fillRect((i * 53) % 256, 0, 1 + (i % 3), 768);
  x.save();
  x.translate(128, 0);
  x.scale(0.9, 1);
  x.translate(-128, 0);
  x.fillStyle = '#26292b';
  x.beginPath();
  x.ellipse(128, py(HEAD_Y), 47, 47, 0, 0, 7);
  x.fill();
  x.fillRect(px(-0.23), py(1.38), px(0.23) - px(-0.23), py(0.02) - py(1.38));
  x.restore();
  x.strokeStyle = '#e8e2d0';
  x.lineWidth = 3;
  for (const r of [24, 46, 68]) {
    x.beginPath();
    x.ellipse(128, py(1.15), r, r, 0, 0, 7);
    x.stroke();
  }
  x.beginPath();
  x.ellipse(128, py(HEAD_Y), 24, 24, 0, 0, 7);
  x.stroke();
  x.fillStyle = '#c4402c';
  for (const y of [1.15, HEAD_Y]) {
    x.beginPath();
    x.ellipse(128, py(y), 9, 9, 0, 0, 7);
    x.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const plate = new THREE.ShapeGeometry(s, 10);
  const p = plate.getAttribute('position'), uv = plate.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 0.32) / 0.64, p.getY(i) / 1.92);
  // the face looks at the firing line (-X)
  plate.rotateY(-Math.PI / 2);
  const back = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 10 });
  back.rotateY(-Math.PI / 2);
  back.translate(0.034, 0, 0);
  const stand = new THREE.BoxGeometry(0.34, 0.1, 0.62);
  stand.translate(0.05, 0.05, 0);
  const hole = new THREE.CircleGeometry(0.016, 7);
  hole.rotateY(-Math.PI / 2);
  shared = {
    plate, back, stand, hole,
    face: new THREE.MeshStandardMaterial({ map, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8f764e, roughness: 0.95 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x34383a, roughness: 0.6, metalness: 0.7 }),
    holeMat: new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 1 }),
  };
  return shared;
}

let nextId = 5000;

/** A falling plate shaped like a soldier. It is a Combatant, so every weapon, the hit marker and aim assist treat it as one. */
export class Target implements Combatant {
  readonly id = nextId++;
  readonly team: Team = 'red';
  readonly isPlayer = false;
  readonly dummy = true;
  kills = 0;
  deaths = 0;
  armor = 0;
  health = 100;
  alive = true;
  readonly velocity = new THREE.Vector3();
  readonly root = new THREE.Group();
  private readonly plate = new THREE.Group();
  private readonly holes: THREE.Mesh[] = [];
  private hy = 1.15;
  private hz = 0;
  private fold = 0;
  private wobble = 0;
  private downFor = 0;
  /** Seconds until a fallen target stands up again; 0 = stays down. */
  rise = 1.7;
  /** Side to side travel (m) and speed (m/s). */
  slide: { span: number; speed: number; z0: number } | null = null;
  private slideT = 0;

  constructor(readonly name: string, readonly position: THREE.Vector3, up = true) {
    const p = parts();
    this.plate.add(new THREE.Mesh(p.plate, p.face), new THREE.Mesh(p.back, p.wood));
    this.plate.position.y = 0.08;
    const stand = new THREE.Mesh(p.stand, p.steel);
    this.root.add(this.plate, stand);
    this.root.traverse((o) => (o.castShadow = o.receiveShadow = true));
    this.root.position.copy(position);
    if (!up) this.drop(true);
  }

  raise() {
    this.health = 100;
    this.alive = true;
    for (const h of this.holes) this.plate.remove(h);
    this.holes.length = 0;
  }

  drop(now = false) {
    this.alive = false;
    this.downFor = 0;
    if (now) {
      this.fold = 1;
      this.plate.rotation.z = -Math.PI / 2;
    }
  }

  eyePosition(out: THREE.Vector3) {
    return out.set(this.position.x, this.position.y + HEAD_Y + 0.08, this.position.z);
  }

  raycastHitboxes(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): { dist: number; zone: HitZone } | null {
    if (Math.abs(d.x) < 1e-4) return null;
    const t = (this.position.x - o.x) / d.x;
    if (t < 0 || t > maxDist) return null;
    const y = o.y + d.y * t - this.position.y - 0.08, z = o.z + d.z * t - this.position.z;
    let zone: HitZone | null = null;
    if (Math.hypot(y - HEAD_Y, z) < HEAD_R + 0.01) zone = 'head';
    else if (Math.abs(z) < 0.275 && y > 0.84 && y < 1.43) zone = y > 1.0 ? 'chest' : 'stomach';
    else if (Math.abs(z) < 0.205 && y > 0 && y <= 0.84) zone = 'limb';
    if (!zone) return null;
    this.hy = y;
    this.hz = z;
    return { dist: t, zone };
  }

  applyDamage(info: DamageInfo) {
    if (!this.alive) return;
    this.health -= info.amount;
    this.wobble = 1;
    if (!info.explosive && !info.melee) {
      const p = parts();
      const h = this.holes.length >= 10 ? this.holes.shift()! : new THREE.Mesh(p.hole, p.holeMat);
      h.position.set(-0.004, this.hy, this.hz);
      this.plate.add(h);
      this.holes.push(h);
    }
    if (this.health <= 0) {
      this.deaths++;
      this.drop();
    }
  }

  update(dt: number) {
    if (this.slide && this.alive) {
      this.slideT += dt;
      const s = this.slide, w = s.speed / (s.span / 2);
      this.position.z = s.z0 + Math.sin(this.slideT * w) * (s.span / 2);
      this.velocity.z = Math.cos(this.slideT * w) * s.speed;
      this.root.position.z = this.position.z;
    }
    if (!this.alive && this.rise > 0) {
      this.downFor += dt;
      if (this.downFor > this.rise) this.raise();
    }
    this.fold = damp(this.fold, this.alive ? 0 : 1, this.alive ? 13 : 16, dt);
    this.wobble = Math.max(0, this.wobble - dt * 3.2);
    this.plate.rotation.z = -this.fold * (Math.PI / 2) - Math.sin(this.wobble * 22) * 0.05 * this.wobble * (1 - this.fold);
  }
}
