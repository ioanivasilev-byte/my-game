import * as THREE from 'three';
import { Part } from './GunParts';

let watch: THREE.Group | null = null;

/** Field watch with a woven strap, built around the wrist of the arm model (back of the hand toward +X, hand toward -Y). */
export function buildWatch() {
  if (watch) return watch.clone();
  const p = new Part(new THREE.Group());
  const y = 0.043, rx = 0.0232, rz = 0.0284, cz = -0.0045;
  // strap: an oval band lying on the skin
  const oval = (grow: number) => Array.from({ length: 40 }, (_, i) => new THREE.Vector2(Math.cos((i / 40) * Math.PI * 2) * (rx + grow), -Math.sin((i / 40) * Math.PI * 2) * (rz + grow)));
  const shape = new THREE.Shape(oval(0.0021));
  shape.holes.push(new THREE.Path(oval(-0.001)));
  const strap = new THREE.ExtrudeGeometry(shape, { depth: 0.017, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 1 });
  strap.rotateX(-Math.PI / 2);
  strap.translate(0, y - 0.0085, cz);
  p.add('rubber', strap);
  // case, bezel with minute marks, crown and pushers, lugs
  const X = rx + 0.0008;
  p.cylX('polymer', 0.0192, 0.0068, X + 0.0034, y, cz, 36);
  p.cylX('metal', 0.0182, 0.0022, X + 0.0076, y, cz, 36).cylX('dark', 0.0146, 0.0012, X + 0.0083, y, cz, 32);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.box('white', 0.0006, i % 3 ? 0.0018 : 0.0032, 0.0008, X + 0.0089, y + Math.cos(a) * 0.0118, cz + Math.sin(a) * 0.0118, a);
    p.box('metalWorn', 0.0024, 0.0026, 0.0014, X + 0.0076, y + Math.cos(a + 0.26) * 0.0179, cz + Math.sin(a + 0.26) * 0.0179, a + 0.26);
  }
  p.box('white', 0.0005, 0.0085, 0.001, X + 0.0092, y + 0.003, cz + 0.0021, 0.6).box('white', 0.0005, 0.0062, 0.0013, X + 0.0091, y + 0.001, cz - 0.0024, -1.2);
  p.box('red', 0.0005, 0.0105, 0.0005, X + 0.0094, y - 0.004, cz - 0.001, 0.25);
  for (const o of [-0.009, 0, 0.009]) p.cylY('metalWorn', o ? 0.0016 : 0.0024, 0.0035, X + 0.0036, y - Math.sqrt(0.0192 ** 2 - o * o) - 0.001, cz + o, 12);
  for (const s of [-1, 1]) p.box('polymer', 0.005, 0.017, 0.008, X + 0.0012, y, cz + s * 0.0185, 0, -s * 0.5, 0, 0.0015);
  watch = p.build(true) as THREE.Group;
  return watch.clone();
}
