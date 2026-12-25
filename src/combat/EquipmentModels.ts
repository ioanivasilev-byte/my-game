import * as THREE from 'three';
import { buildGrenade } from '../weapons/WeaponModels';
import { CLAYMORE, type GrenadeKind } from './Grenades';

function painted(color: number) {
  const g = buildGrenade();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.material = (m.material as THREE.MeshStandardMaterial).clone();
    (m.material as THREE.MeshStandardMaterial).color.setHex(color);
  });
  return g;
}

/** Plastic explosive block in tan wrap, taped, with a detonator and LED. */
function buildC4() {
  const g = new THREE.Group();
  const tan = new THREE.MeshStandardMaterial({ color: 0xb7a37a, roughness: 0.85 });
  const tape = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.13), tan);
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.075, 0.135), tape);
  t1.position.x = -0.06;
  const t2 = t1.clone();
  t2.position.x = 0.06;
  const det = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.05), tape);
  det.position.set(0, 0.05, 0);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4), tape);
  ant.position.set(0.025, 0.11, 0);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2) }));
  led.position.set(-0.02, 0.068, 0.012);
  led.name = 'led';
  g.add(box, t1, t2, det, ant, led);
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return g;
}

/** Curved olive case on scissor legs. */
function buildClaymore(beams: boolean) {
  const g = new THREE.Group();
  const olive = new THREE.MeshStandardMaterial({ color: 0x4b5638, roughness: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.5, metalness: 0.8 });
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.04), olive);
    half.position.set(s * 0.055, 0.17, 0.01 * 0);
    half.rotation.y = s * 0.22;
    half.position.z = -0.012;
    g.add(half);
    for (const z of [-0.03, 0.03]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 4), metal);
      leg.position.set(s * 0.08, 0.06, z);
      leg.rotation.x = z > 0 ? 0.35 : -0.35;
      g.add(leg);
    }
  }
  const fuze = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 6), metal);
  fuze.position.set(0.03, 0.25, -0.01);
  g.add(fuze);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, CLAYMORE.trigger, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.1, 0.1), transparent: true, opacity: 0.55, depthWrite: false }));
  beam.rotation.x = Math.PI / 2;
  for (const a of beams ? [-0.35, 0.35] : []) {
    const b = beam.clone();
    const holder = new THREE.Group();
    holder.add(b);
    b.position.z = -CLAYMORE.trigger / 2;
    holder.rotation.y = a;
    holder.position.set(0, 0.2, -0.03);
    g.add(holder);
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = (o as THREE.Mesh).material !== beam.material));
  return g;
}

/** Model of a throwable or planted charge, at its size in the world (`beams`: with the claymore's tripwire lasers). */
export function buildEquipment(kind: GrenadeKind, beams = true): THREE.Group {
  if (kind === 'c4') return buildC4();
  if (kind === 'claymore') return buildClaymore(beams);
  const g = kind === 'smoke' ? painted(0x7a7f84) : kind === 'flash' ? painted(0x2c3238) : buildGrenade();
  if (kind === 'smoke') g.scale.setScalar(1.9);
  else if (kind === 'flash') g.scale.set(1.3, 1.9, 1.3);
  else g.scale.setScalar(1.6);
  return g;
}
