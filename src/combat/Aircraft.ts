import * as THREE from 'three';

/** Shared materials for aircraft. */
let mats: { body: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; glass: THREE.MeshPhysicalMaterial; rotor: THREE.MeshStandardMaterial; light: THREE.MeshBasicMaterial } | null = null;
function materials() {
  if (!mats) {
    mats = {
      body: new THREE.MeshStandardMaterial({ color: 0x3b4234, roughness: 0.55, metalness: 0.45 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1d1f1c, roughness: 0.6, metalness: 0.5 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x1a2a33, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7, envMapIntensity: 1.5 }),
      rotor: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8, metalness: 0.2 }),
      light: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2) }),
    };
  }
  return mats;
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

export interface HeliModel {
  root: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  gun: THREE.Object3D;
  body: THREE.Group;
}

/** Procedural attack helicopter (nose points -Z). */
export function buildHelicopter(): HeliModel {
  const m = materials();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // fuselage: lathe profile for a tapered teardrop
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const r = Math.sin(Math.PI * Math.pow(t, 0.8)) * 1.05 + 0.05;
    prof.push(new THREE.Vector2(r, (t - 0.5) * 6.2));
  }
  const fus = mesh(new THREE.LatheGeometry(prof, 18), m.body);
  fus.rotation.x = Math.PI / 2;
  fus.scale.set(0.85, 1, 1.05);
  body.add(fus);
  // tandem cockpit canopy
  const canopy = mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.glass, 0, 0.55, -1.6);
  canopy.scale.set(0.8, 0.9, 2.0);
  body.add(canopy);
  // tail boom
  const boom = mesh(new THREE.CylinderGeometry(0.22, 0.42, 5.5, 10), m.body, 0, 0.25, 5.2);
  boom.rotation.x = Math.PI / 2;
  body.add(boom);
  const fin = mesh(new THREE.BoxGeometry(0.12, 1.6, 0.9), m.body, 0, 1.0, 7.7);
  fin.rotation.x = -0.35;
  body.add(fin);
  const stab = mesh(new THREE.BoxGeometry(2.2, 0.08, 0.6), m.body, 0, 0.35, 7.2);
  body.add(stab);
  // engine housing and stub wings with rocket pods
  body.add(mesh(new THREE.BoxGeometry(1.2, 0.6, 2.4), m.body, 0, 1.05, 0.4));
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.BoxGeometry(1.6, 0.1, 0.8), m.body, side * 1.5, -0.1, 0.1);
    wing.rotation.z = side * -0.12;
    body.add(wing);
    const pod = mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.5, 10), m.dark, side * 2.05, -0.35, 0.05);
    pod.rotation.x = Math.PI / 2;
    body.add(pod);
    // skids
    const skid = mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), m.dark, side * 0.85, -1.25, 0);
    skid.rotation.x = Math.PI / 2;
    body.add(skid);
    for (const z of [-0.9, 0.9]) {
      const strut = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6), m.dark, side * 0.75, -0.9, z);
      strut.rotation.z = side * 0.25;
      body.add(strut);
    }
  }
  // chin gun
  const gun = new THREE.Group();
  gun.position.set(0, -0.75, -2.4);
  gun.add(mesh(new THREE.SphereGeometry(0.25, 10, 8), m.dark));
  const barrel = mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 8), m.dark, 0, 0, -0.55);
  barrel.rotation.x = Math.PI / 2;
  gun.add(barrel);
  body.add(gun);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -1.15);
  gun.add(muzzle);
  // navigation light
  body.add(mesh(new THREE.SphereGeometry(0.07, 6, 4), m.light, 0, 1.85, 7.9));
  // rotors
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.55, 0.2);
  mainRotor.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.35, 8), m.dark));
  for (let i = 0; i < 4; i++) {
    const blade = mesh(new THREE.BoxGeometry(0.28, 0.04, 5.6), m.rotor, 0, 0.12, 0);
    blade.geometry.translate(0, 0, 2.8);
    blade.rotation.y = (i * Math.PI) / 2;
    mainRotor.add(blade);
  }
  // motion-blur disc
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.6, 32), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.12;
  mainRotor.add(disc);
  body.add(mainRotor);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.18, 1.1, 7.8);
  for (let i = 0; i < 2; i++) {
    const b = mesh(new THREE.BoxGeometry(0.03, 1.5, 0.14), m.rotor);
    b.rotation.x = (i * Math.PI) / 2;
    tailRotor.add(b);
  }
  body.add(tailRotor);
  return { root, mainRotor, tailRotor, gun: muzzle, body };
}

/** Procedural strike jet (nose points -Z). */
export function buildJet() {
  const m = materials();
  const g = new THREE.Group();
  const fus = mesh(new THREE.CylinderGeometry(0.55, 0.75, 13, 12), m.dark);
  fus.rotation.x = Math.PI / 2;
  g.add(fus);
  const nose = mesh(new THREE.ConeGeometry(0.55, 3.2, 12), m.dark, 0, 0, -8.1);
  nose.rotation.x = -Math.PI / 2;
  g.add(nose);
  const canopy = mesh(new THREE.SphereGeometry(0.5, 10, 8), m.glass, 0, 0.5, -4.5);
  canopy.scale.set(0.8, 0.7, 2.2);
  g.add(canopy);
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -2);
  wingShape.lineTo(6.5, 2.5);
  wingShape.lineTo(6.5, 3.6);
  wingShape.lineTo(0, 3.6);
  wingShape.lineTo(0, -2);
  const wg = new THREE.ExtrudeGeometry(wingShape, { depth: 0.18, bevelEnabled: false });
  for (const side of [-1, 1]) {
    const w = mesh(wg, m.dark);
    w.rotation.x = Math.PI / 2;
    w.scale.x = side;
    g.add(w);
  }
  const fin = mesh(new THREE.BoxGeometry(0.15, 2.6, 2.2), m.dark, 0, 1.4, 5.3);
  fin.rotation.x = -0.4;
  g.add(fin);
  // afterburner glow
  const glow = mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.5, 0.8) }), 0, 0, 6.55);
  g.add(glow);
  return g;
}
