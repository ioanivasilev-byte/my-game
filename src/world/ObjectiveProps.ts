import * as THREE from 'three';
import type { Team } from '../core/types';

export const TEAM_HEX: Record<Team | 'neutral', number> = { blue: 0x4c9bff, red: 0xff4a3d, neutral: 0xd8dde2 };

function labelTexture(text: string, opts: { w?: number; h?: number; font?: string; color?: string; bg?: string; stroke?: string } = {}) {
  const w = opts.w ?? 256, h = opts.h ?? 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (opts.bg) {
    g.fillStyle = opts.bg;
    g.fillRect(0, 0, w, h);
  }
  g.font = opts.font ?? `bold ${Math.round(h * 0.7)}px Oswald, Impact, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (opts.stroke) {
    g.lineWidth = 6;
    g.strokeStyle = opts.stroke;
    g.strokeText(text, w / 2, h / 2 + 4);
  }
  g.fillStyle = opts.color ?? '#fff';
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Domination zone: pole with a waving flag and a glowing ground ring. */
export class FlagProp {
  readonly root = new THREE.Group();
  private cloth: THREE.Mesh;
  private ring: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private clothMat: THREE.MeshStandardMaterial;
  private light: THREE.PointLight;
  private t = Math.random() * 10;

  constructor(label: string, radius: number) {
    const metal = new THREE.MeshStandardMaterial({ color: 0x6b6f73, metalness: 0.8, roughness: 0.4 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.2, 10), metal);
    pole.position.y = 2.1;
    pole.castShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.25, 14), new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.8 }));
    base.position.y = 0.12;
    base.castShadow = base.receiveShadow = true;
    const cg = new THREE.PlaneGeometry(1.5, 0.95, 12, 6);
    cg.translate(0.75, 0, 0);
    this.clothMat = new THREE.MeshStandardMaterial({ color: TEAM_HEX.neutral, roughness: 0.9, side: THREE.DoubleSide, map: labelTexture(label, { color: '#ffffff', stroke: 'rgba(0,0,0,0.5)' }) });
    this.cloth = new THREE.Mesh(cg, this.clothMat);
    this.cloth.position.set(0.04, 3.6, 0);
    this.cloth.castShadow = true;
    this.ringMat = new THREE.MeshBasicMaterial({ color: TEAM_HEX.neutral, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.18, radius, 64), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    this.light = new THREE.PointLight(TEAM_HEX.neutral, 6, 9, 2);
    this.light.position.y = 3.2;
    this.root.add(pole, base, this.cloth, this.ring, this.light);
  }

  setTeam(team: Team | null) {
    const c = TEAM_HEX[team ?? 'neutral'];
    this.clothMat.color.setHex(c);
    this.ringMat.color.setHex(c);
    this.light.color.setHex(c);
  }

  update(dt: number, progress: number, contested: boolean) {
    this.t += dt;
    const pos = this.cloth.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, Math.sin(this.t * 4 + x * 3.2) * 0.09 * x);
    }
    pos.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
    this.ringMat.opacity = contested ? 0.3 + Math.abs(Math.sin(this.t * 8)) * 0.5 : 0.35 + Math.abs(progress) * 0.3;
  }
}

/** Painted bomb-site letter with a ring. */
export function buildSiteMarker(label: string, radius: number) {
  const g = new THREE.Group();
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: labelTexture(label, { color: 'rgba(242,169,59,0.85)' }), transparent: true, depthWrite: false }),
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.04;
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.12, radius, 64), new THREE.MeshBasicMaterial({ color: 0xf2a93b, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  // a stack of crates at the site gives cover and makes it readable
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a4a32, roughness: 0.85 });
  for (const [x, z, s] of [[1.6, 1.2, 1], [2.4, 1.0, 0.8], [1.9, 1.3, 0.7]] as const) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), wood);
    c.position.set(x, s / 2 + (s === 0.7 ? 1 : 0), z);
    c.castShadow = c.receiveShadow = true;
    g.add(c);
  }
  g.add(decal, ring);
  return g;
}

/** Demolition charge with a blinking LED. */
export class BombProp {
  readonly root = new THREE.Group();
  private led: THREE.MeshBasicMaterial;
  private light: THREE.PointLight;
  private t = 0;
  constructor() {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.28), new THREE.MeshStandardMaterial({ color: 0x3d4234, roughness: 0.7 }));
    body.position.y = 0.08;
    body.castShadow = true;
    const blocks = new THREE.MeshStandardMaterial({ color: 0xb8a88a, roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.24), blocks);
      b.position.set(-0.13 + i * 0.13, 0.2, 0);
      body.add(b);
    }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }));
    panel.position.set(0.1, 0.09, 0.05);
    body.add(panel);
    this.led = new THREE.MeshBasicMaterial({ color: 0xff2010 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.led);
    led.position.set(0.16, 0.11, 0.05);
    body.add(led);
    const wire = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.008, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xaa2222 }));
    wire.position.set(-0.05, 0.25, 0.1);
    body.add(wire);
    this.light = new THREE.PointLight(0xff2010, 0, 4, 2);
    this.light.position.y = 0.4;
    this.root.add(body, this.light);
  }
  /** `rate` = blinks per second. */
  update(dt: number, armed: boolean, rate: number) {
    this.t += dt;
    const on = armed && Math.sin(this.t * rate * Math.PI * 2) > 0.3;
    this.led.color.setHex(on ? 0xff3020 : 0x301010);
    this.light.intensity = on ? 3 : 0;
  }
}

/** Wall-buy station: weapon crate with a floating holographic price tag. */
export function buildBuyStation(name: string, price: number) {
  const g = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.7), new THREE.MeshStandardMaterial({ color: 0x3f4a35, roughness: 0.75, metalness: 0.2 }));
  crate.position.y = 0.38;
  crate.castShadow = crate.receiveShadow = true;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.06, 0.74), new THREE.MeshStandardMaterial({ color: 0x2e3627, roughness: 0.7, metalness: 0.3 }));
  lid.position.y = 0.78;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.31, 0.08, 0.71), new THREE.MeshStandardMaterial({ color: 0xf2a93b, roughness: 0.6 }));
  stripe.position.y = 0.55;
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.5),
    new THREE.MeshBasicMaterial({ map: labelTexture(`${name}  $${price}`, { w: 512, h: 128, font: 'bold 56px Oswald, Impact, sans-serif', color: '#ffcf7a', bg: 'rgba(10,14,18,0.55)' }), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  tag.position.y = 1.55;
  tag.name = 'tag';
  const glow = new THREE.PointLight(0xffb050, 4, 5, 2);
  glow.position.y = 1.3;
  g.add(crate, lid, stripe, tag, glow);
  return g;
}

/** Kill Confirmed: a pair of steel dog tags on a chain, floating and turning over a team-coloured glow. */
const tagShape = () => {
  const s = new THREE.Shape();
  const w = 0.13, h = 0.23, r = 0.11;
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  const hole = new THREE.Path();
  hole.absarc(0, h - 0.055, 0.022, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
};
let tagGeo: { plate: THREE.BufferGeometry; chain: THREE.BufferGeometry; ring: THREE.BufferGeometry } | null = null;
const tagMats: Partial<Record<Team, { plate: THREE.Material; ring: THREE.Material }>> = {};

export class DogTagProp {
  readonly root = new THREE.Group();
  private spin = new THREE.Group();
  private t = Math.random() * 6;

  constructor(team: Team) {
    tagGeo ??= {
      plate: new THREE.ExtrudeGeometry(tagShape(), { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 8 }),
      chain: new THREE.TorusGeometry(0.13, 0.008, 6, 28),
      ring: new THREE.RingGeometry(0.42, 0.52, 36).rotateX(-Math.PI / 2),
    };
    const m = (tagMats[team] ??= {
      plate: new THREE.MeshStandardMaterial({ color: TEAM_HEX[team], metalness: 0.55, roughness: 0.35, emissive: TEAM_HEX[team], emissiveIntensity: 0.4 }),
      ring: new THREE.MeshBasicMaterial({ color: TEAM_HEX[team], transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
    });
    const a = new THREE.Mesh(tagGeo.plate, m.plate);
    a.position.set(-0.03, 0, 0.02);
    a.rotation.z = 0.14;
    const b = new THREE.Mesh(tagGeo.plate, m.plate);
    b.position.set(0.05, -0.03, -0.03);
    b.rotation.z = -0.2;
    const chain = new THREE.Mesh(tagGeo.chain, m.plate);
    chain.position.y = 0.3;
    chain.scale.y = 1.35;
    this.spin.add(a, b, chain);
    this.spin.position.y = 0.95;
    const ring = new THREE.Mesh(tagGeo.ring, m.ring);
    ring.position.y = 0.04;
    this.root.add(this.spin, ring);
  }

  /** `left`: seconds until it disappears (blinks at the end). */
  update(dt: number, left: number) {
    this.t += dt;
    this.spin.rotation.y = this.t * 1.8;
    this.spin.position.y = 0.95 + Math.sin(this.t * 2.2) * 0.07;
    this.root.visible = left > 5 || Math.sin(this.t * 14) > -0.3;
  }
}
