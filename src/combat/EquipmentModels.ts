import * as THREE from 'three';
import { Part } from '../weapons/GunParts';
import { buildGrenade } from '../weapons/WeaponModels';
import { CLAYMORE, type GrenadeKind } from './Grenades';

/** Lettering pressed or printed on a case. */
function label(lines: string[], w: number, h: number, color: string, size: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.font = `700 ${size}px "Roboto Mono", monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, 256, (c.height * (i + 0.5)) / lines.length, 480));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
}

/** Two demolition blocks in olive wrap, taped together, with a radio detonator, wires and LED. */
function buildC4() {
  const g = new THREE.Group();
  const p = new Part(g, true);
  for (const z of [-0.0335, 0.0335]) {
    p.box('polymerTan', 0.24, 0.062, 0.064, 0, 0, z, 0, 0, 0, 0.007);
    for (const s of [-1, 1]) p.box('olive', 0.012, 0.0635, 0.0655, s * 0.112, 0, z, 0, 0, 0, 0.006); // folded wrapper ends
  }
  for (const x of [-0.066, 0.066]) p.box('rubber', 0.026, 0.066, 0.135, x, 0, 0, 0, 0, 0, 0.007);
  p.box('polymer', 0.078, 0.026, 0.056, 0, 0.044, 0, 0, 0, 0, 0.004);
  p.box('dark', 0.034, 0.002, 0.018, 0.014, 0.0572, 0.012).box('metalWorn', 0.012, 0.005, 0.008, 0.018, 0.058, -0.014, 0, 0, 0, 0.001);
  p.cylY('rubber', 0.0045, 0.02, 0.031, 0.066, -0.02, 10).cylY('metalWorn', 0.0018, 0.09, 0.031, 0.115, -0.02, 6);
  // wires loop from the detonator into the blocks
  for (const [m, x, z] of [['red', -0.034, 0.03], ['dark', -0.026, 0.034], ['white', 0.034, 0.03]] as const) {
    const s = Math.sign(x), c = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.046, 0.027), new THREE.Vector3(x + s * 0.012, 0.058, z + 0.012), new THREE.Vector3(x + s * 0.052, 0.05, z + 0.006), new THREE.Vector3(x + s * 0.058, 0.026, z)]);
    p.add(m, new THREE.TubeGeometry(c, 16, 0.0019, 6), 0);
  }
  p.build(true);
  const l = label(['CHARGE DEMOLITION', 'M112  1¼ LB  C-4'], 0.075, 0.03, '#d8c24a', 44);
  l.position.set(0, -0.002, 0.0672);
  g.add(l);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2) }));
  led.position.set(-0.022, 0.058, 0.012);
  led.name = 'led';
  g.add(led);
  return g;
}

/** Curved olive case on two pairs of folding legs; the convex side faces -Z. */
function buildClaymore(beams: boolean) {
  const g = new THREE.Group();
  const p = new Part(g, true);
  const band = (r0: number, r1: number, half: number, y: number, h: number, bev: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, Math.PI / 2 - half, Math.PI / 2 + half, false);
    s.absarc(0, 0, r0, Math.PI / 2 + half, Math.PI / 2 - half, true);
    const e = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, curveSegments: 14, bevelEnabled: true, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 2 });
    e.rotateX(-Math.PI / 2);
    e.translate(0, y + bev, 0.17);
    return e;
  };
  p.add('olive', band(0.166, 0.2, 0.6, 0.105, 0.13, 0.005));
  p.add('olive', band(0.163, 0.203, 0.61, 0.108, 0.012, 0.003)).add('olive', band(0.163, 0.203, 0.61, 0.22, 0.012, 0.003));
  for (const s of [-1, 1]) {
    const x = s * 0.082;
    for (const k of [-1, 1]) {
      const a = k * 0.42;
      p.box('metalWorn', 0.007, 0.125, 0.0028, x, 0.052, -0.004 + Math.tan(a) * -0.055 * -1, -a, 0, 0, 0.001);
    }
    p.cylX('metalWorn', 0.004, 0.014, x, 0.106, -0.004, 10);
    // detonator wells on top
    p.turnY('metalWorn', s * 0.05, -0.012, [[0.232, 0.009], [0.244, 0.009], [0.246, 0.0065], [0.258, 0.0065], [0.258, 0]], 14);
  }
  p.prof('metal', 0.012, [[-0.02, 0.234], [-0.004, 0.234], [-0.006, 0.252], [-0.018, 0.252]], { r: 0.002 }); // peep sight
  const wire = new THREE.CatmullRomCurve3([new THREE.Vector3(0.05, 0.257, -0.012), new THREE.Vector3(0.06, 0.285, 0.0), new THREE.Vector3(0.095, 0.24, 0.04), new THREE.Vector3(0.1, 0.1, 0.06), new THREE.Vector3(0.07, 0.006, 0.08)]);
  p.add('dark', new THREE.TubeGeometry(wire, 24, 0.0018, 6), 0);
  p.build(true);
  // embossed warning, bent to the case
  const l = label(['FRONT TOWARD', 'ENEMY'], 0.19, 0.075, '#8d9668', 66);
  l.geometry = new THREE.CylinderGeometry(0.2006, 0.2006, 0.075, 16, 1, true, Math.PI - 0.47, 0.94);
  l.position.set(0, 0.17, 0.17);
  g.add(l);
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
  const g = buildGrenade(kind);
  g.scale.setScalar(1.5);
  return g;
}
