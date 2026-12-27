import * as THREE from 'three';
import { Part } from './GunParts';

const made = new Map<string, THREE.Group>();
type M = Parameters<Part['box']>[0];
/** strap, case, bezel, face, marks, hands; `square` for a digital one. */
const KINDS: Record<string, { strap: M; body: M; bezel: M; face: M; marks: M; hands: M; square?: boolean; links?: boolean; size?: number }> = {
  field: { strap: 'rubber', body: 'polymer', bezel: 'metal', face: 'dark', marks: 'white', hands: 'white' },
  digital: { strap: 'rubber', body: 'polymer', bezel: 'metal', face: 'olive', marks: 'white', hands: 'dark', square: true },
  pilot: { strap: 'wood', body: 'steel', bezel: 'steel', face: 'white', marks: 'dark', hands: 'dark', size: 1.06 },
  diver: { strap: 'steel', body: 'steel', bezel: 'red', face: 'dark', marks: 'white', hands: 'white', links: true, size: 1.04 },
  gold: { strap: 'brass', body: 'brass', bezel: 'brass', face: 'white', marks: 'brass', hands: 'dark', links: true },
};

/** Wrist watch with its strap, built around the wrist of the arm model (back of the hand toward +X, hand toward -Y). */
export function buildWatch(kind = 'field') {
  const have = made.get(kind);
  if (have) return have.clone();
  const w = KINDS[kind] ?? KINDS.field, k = w.size ?? 1;
  const p = new Part(new THREE.Group());
  const y = 0.043, rx = 0.0232, rz = 0.0284, cz = -0.0045;
  // strap: an oval band lying on the skin
  const oval = (grow: number) => Array.from({ length: 40 }, (_, i) => new THREE.Vector2(Math.cos((i / 40) * Math.PI * 2) * (rx + grow), -Math.sin((i / 40) * Math.PI * 2) * (rz + grow)));
  const shape = new THREE.Shape(oval(0.0021));
  shape.holes.push(new THREE.Path(oval(-0.001)));
  const rows = w.links ? 3 : 1;
  for (let r = 0; r < rows; r++) {
    const h = 0.017 / rows - (w.links ? 0.0012 : 0);
    const strap = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 1 });
    strap.rotateX(-Math.PI / 2);
    strap.translate(0, y - 0.0085 + (r * 0.017) / rows + (w.links ? 0.0006 : 0), cz);
    p.add(w.strap, strap);
  }
  const X = rx + 0.0008;
  if (w.square) {
    p.box(w.body, 0.0085, 0.036, 0.034, X + 0.0036, y, cz, 0, 0, 0, 0.004).box(w.bezel, 0.002, 0.029, 0.028, X + 0.0081, y, cz, 0, 0, 0, 0.0025);
    p.box(w.face, 0.0008, 0.017, 0.022, X + 0.0092, y - 0.002, cz, 0, 0, 0, 0.001);
    // 08:47 in seven-segment figures (the top of the dial is toward the hand's thumb side)
    const seg: Record<string, string> = { 0: 'abcdef', 4: 'bcfg', 7: 'abc', 8: 'abcdefg' };
    [...'0847'].forEach((n, i) => {
      const z0 = cz + 0.0078 - i * 0.0048 - (i > 1 ? 0.0012 : 0), y0 = y - 0.002, sx = X + 0.0097, q = 0.0014, v = 0.0031;
      const put = (dy: number, dz: number, hy: number, hz: number) => p.box(w.hands, 0.0004, hy, hz, sx, y0 + dy, z0 + dz);
      for (const s of seg[n]) {
        if (s === 'a') put(v * 2, 0, 0.0007, 0.0028);
        if (s === 'g') put(0, 0, 0.0007, 0.0028);
        if (s === 'd') put(-v * 2, 0, 0.0007, 0.0028);
        if (s === 'b') put(v, -q, 0.0052, 0.0007);
        if (s === 'c') put(-v, -q, 0.0052, 0.0007);
        if (s === 'f') put(v, q, 0.0052, 0.0007);
        if (s === 'e') put(-v, q, 0.0052, 0.0007);
      }
    });
    p.box(w.marks, 0.0004, 0.0016, 0.012, X + 0.0093, y + 0.0105, cz);
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.box('metalWorn', 0.004, 0.005, 0.0024, X + 0.0036, y + a * 0.009, cz + b * 0.0178, 0, 0, 0, 0.0006);
    const g = p.build(true) as THREE.Group;
    made.set(kind, g);
    return g.clone();
  }
  // case, bezel with minute marks, crown and pushers, lugs
  p.cylX(w.body, 0.0192 * k, 0.0068, X + 0.0034, y, cz, 36);
  p.cylX(w.bezel, 0.0182 * k, 0.0022, X + 0.0076, y, cz, 36).cylX(w.face, 0.0146 * k, 0.0012, X + 0.0083, y, cz, 32);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.box(w.marks, 0.0006, i % 3 ? 0.0018 : 0.0032, 0.0008, X + 0.0089, y + Math.cos(a) * 0.0118 * k, cz + Math.sin(a) * 0.0118 * k, a);
    p.box('metalWorn', 0.0024, 0.0026, 0.0014, X + 0.0076, y + Math.cos(a + 0.26) * 0.0179 * k, cz + Math.sin(a + 0.26) * 0.0179 * k, a + 0.26);
  }
  p.box(w.hands, 0.0005, 0.0085, 0.001, X + 0.0092, y + 0.003, cz + 0.0021, 0.6).box(w.hands, 0.0005, 0.0062, 0.0013, X + 0.0091, y + 0.001, cz - 0.0024, -1.2);
  p.box('red', 0.0005, 0.0105, 0.0005, X + 0.0094, y - 0.004, cz - 0.001, 0.25);
  for (const o of [-0.009, 0, 0.009]) p.cylY('metalWorn', o ? 0.0016 : 0.0024, 0.0035, X + 0.0036, y - Math.sqrt((0.0192 * k) ** 2 - o * o) - 0.001, cz + o, 12);
  for (const s of [-1, 1]) p.box(w.body, 0.005, 0.017, 0.008, X + 0.0012, y, cz + s * 0.0185, 0, -s * 0.5, 0, 0.0015);
  const g = p.build(true) as THREE.Group;
  made.set(kind, g);
  return g.clone();
}
