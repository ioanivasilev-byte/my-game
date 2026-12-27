import * as THREE from 'three';
import { grip } from '../enemies/SoldierRig';
import { smoothstep as S } from '../core/math';

/** Knife moves as key poses in front of the camera: time, position, blade rotation (blade along -Z, edge down). */
type Key = [number, number, number, number, number, number, number];

const SLASH: Key[][] = [
  // across, right to left
  [[0, 0.3, -0.5, -0.28, 0.4, 0, 0], [0.16, 0.3, -0.05, -0.38, 0.45, -0.45, -0.7], [0.3, 0.15, -0.07, -0.46, 0.2, 0.55, -0.95], [0.44, -0.03, -0.13, -0.42, 0.05, 1.25, -1.1], [0.64, -0.03, -0.18, -0.38, 0.1, 1.15, -1], [1, 0.16, -0.55, -0.3, 0.3, 0, -0.3]],
  // backhand, low left to high right
  [[0, 0.1, -0.5, -0.28, 0.4, 0.4, 0], [0.16, -0.17, -0.21, -0.32, 0.2, 1.2, 1.2], [0.3, 0.06, -0.08, -0.46, 0.35, 0.85, 1], [0.44, 0.24, 0, -0.4, 0.6, 0.1, 0.9], [0.64, 0.24, -0.05, -0.36, 0.6, 0.15, 0.7], [1, 0.28, -0.55, -0.3, 0.3, 0, 0]],
  // overhead, straight down the middle
  [[0, 0.28, -0.5, -0.28, 0.6, 0, 0], [0.17, 0.17, 0.1, -0.33, 1.25, 0.1, -0.15], [0.3, 0.1, -0.03, -0.45, 0.35, 0.7, -0.35], [0.42, 0.02, -0.19, -0.44, -0.45, 0.85, -0.3], [0.64, 0.04, -0.21, -0.4, -0.35, 0.8, -0.2], [1, 0.18, -0.55, -0.3, 0.2, 0, 0]],
];
/** Seize, stab into the body, wrench out, stab again, let go, flip the knife over in the hand. */
const FRONT: Key[][] = [
  [[0, 0.3, -0.5, -0.26, 0.4, 0, 0], [0.17, 0.23, -0.2, -0.24, 0.12, 0.22, -0.35], [0.285, 0.035, -0.155, -0.56, 0.06, 0.12, -0.2], [0.34, 0.03, -0.15, -0.57, 0.1, 0.1, -0.5], [0.46, 0.17, -0.18, -0.32, 0.2, 0.2, -0.4], [0.555, 0.02, -0.12, -0.57, 0.12, 0.08, 0.1], [0.62, 0.02, -0.115, -0.56, 0.2, 0.08, 0.3], [0.72, 0.17, -0.12, -0.38, 0.55, 0.35, 0.05], [0.88, 0.17, -0.13, -0.38, 0.55, 0.3, 0], [1, 0.26, -0.55, -0.3, 0.3, 0, 0]],
  // from above into the collar, then the side
  [[0, 0.28, -0.5, -0.26, 0.6, 0, 0], [0.17, 0.2, 0.04, -0.3, 0.8, 0.2, 0], [0.285, 0.05, -0.05, -0.55, -0.3, 0.15, 0], [0.35, 0.05, -0.08, -0.55, -0.42, 0.15, 0.1], [0.46, 0.21, -0.14, -0.34, 0.1, 0.75, -0.9], [0.555, 0.06, -0.15, -0.55, 0.05, 0.6, -1.1], [0.62, 0.06, -0.15, -0.54, 0.1, 0.6, -1.3], [0.72, 0.17, -0.12, -0.38, 0.55, 0.35, 0.05], [0.88, 0.17, -0.13, -0.38, 0.55, 0.3, 0], [1, 0.26, -0.55, -0.3, 0.3, 0, 0]],
];
/** From behind: pulled back by the collar, the edge drawn across from the far side, then the point into the back. */
const BACK: Key[][] = [
  [[0, 0.3, -0.5, -0.26, 0.4, 0, 0], [0.15, 0.27, -0.03, -0.34, 0.3, 0.55, -1.1], [0.225, -0.1, -0.035, -0.54, 0.12, 1.2, -1.45], [0.285, 0.0, -0.04, -0.52, 0.1, 1.05, -1.5], [0.37, 0.23, -0.05, -0.38, 0.15, 0.3, -1.25], [0.46, 0.21, -0.2, -0.3, 0.1, 0.2, -0.5], [0.555, 0.05, -0.17, -0.57, 0.05, 0.1, 0.1], [0.63, 0.05, -0.165, -0.56, 0.12, 0.1, 0.35], [0.72, 0.17, -0.12, -0.38, 0.55, 0.35, 0.05], [0.88, 0.17, -0.13, -0.38, 0.55, 0.3, 0], [1, 0.26, -0.55, -0.3, 0.3, 0, 0]],
];
/** From a crouch: up under the vest, wrenched out, then up again under the chin. */
const LOW: Key[][] = [
  [[0, 0.26, -0.55, -0.26, 0.3, 0, 0], [0.17, 0.17, -0.36, -0.27, 0.35, 0.15, 0.2], [0.285, 0.03, -0.13, -0.54, 0.75, 0.1, 0.1], [0.35, 0.03, -0.12, -0.54, 0.85, 0.1, 0.4], [0.46, 0.13, -0.18, -0.36, 0.6, 0.15, 0.1], [0.555, 0.03, -0.03, -0.55, 1.05, 0.08, 0], [0.62, 0.03, -0.02, -0.54, 1.12, 0.08, -0.2], [0.72, 0.17, -0.12, -0.38, 0.55, 0.35, 0.05], [0.88, 0.17, -0.13, -0.38, 0.55, 0.3, 0], [1, 0.26, -0.55, -0.3, 0.3, 0, 0]],
];
/** What the knife does: a slash through the air, or a kill from the front, from behind or from a crouch. */
export type KnifeStyle = 'slash' | 'front' | 'back' | 'low';
const MOVES: Record<KnifeStyle, Key[][]> = { slash: SLASH, front: FRONT, back: BACK, low: LOW };
/** Where the left hand takes hold, and how far it pulls. */
const HOLD: Record<KnifeStyle, [number, number, number, number]> = { slash: [0, 0, 0, 0], front: [-0.12, -0.15, -0.46, 0.05], back: [-0.13, -0.075, -0.47, 0.1], low: [-0.13, -0.1, -0.47, 0.07] };

/** Hammer grip of the right hand, thumb toward the blade. */
export const hammer = grip([-0.22, -0.72, -0.62], [0, 0.3, -1], 0.086, [0.032, 0.004, 0.036], [1.15, 1.15, 1.7]);
/** Left hand open and ready, then clenched in the victim's vest. */
export const seizeOpen = grip([0.22, 0.12, -1], [0.55, 0.8, 0.1], 0, [0, 0, 0], [0.2, 0.22, 0.05]);
export const seizeShut = grip([0.3, -0.15, -1], [0.45, 0.85, 0.05], 0, [0, 0, 0], [1.1, 1.1, 1.5]);

/** Left palm flat on whatever is being vaulted. */
export const plant = grip([0.35, -0.3, -1], [1, 0.1, 0.35], 0, [0, 0, 0], [0.12, 0.14, 0.1]);

/** Blow with the butt: the gun is drawn back, swung round and driven forward. Offset and rotation of the gun at `t`. */
const BUTT: Key[] = [[0, 0, 0, 0, 0, 0, 0], [0.24, 0.05, 0.03, 0.11, 0.25, 0.75, 0.5], [0.42, -0.2, 0.085, -0.3, 0.1, 2.15, 0.1], [0.52, -0.19, 0.07, -0.28, 0.1, 2.08, 0.08], [0.74, -0.03, 0.02, 0.02, 0.1, 0.7, 0.2], [1, 0, 0, 0, 0, 0, 0]];
/** The gun turned to both sides in front of the face, and set back. */
const LOOK: Key[] = [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.09, 0.075, 0.02, 0.3, 0.62, -0.5], [0.38, -0.1, 0.085, 0.01, 0.36, 0.78, -0.62], [0.52, -0.075, 0.09, 0, 0.3, 0.05, 0.45], [0.82, -0.07, 0.095, 0, 0.24, -0.38, 0.95], [1, 0, 0, 0, 0, 0, 0]];
export interface GunMove {
  p: THREE.Vector3;
  r: THREE.Vector3;
}
export const gunMove = (): GunMove => ({ p: new THREE.Vector3(), r: new THREE.Vector3() });
export function gunMoveAt(kind: 'butt' | 'look', t: number, o: GunMove) {
  const K = kind === 'butt' ? BUTT : LOOK;
  let i = 0;
  while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], u = S(0, 1, (t - a[0]) / (b[0] - a[0])), m = (k: number) => a[k] + (b[k] - a[k]) * u;
  o.p.set(m(1), m(2), m(3));
  o.r.set(m(4), m(5), m(6));
  return o;
}

export interface KnifePose {
  /** The hand's hold on the handle. */
  p: THREE.Vector3;
  q: THREE.Quaternion;
  /** The knife itself, which leaves the hand for a moment in the flip. */
  kp: THREE.Vector3;
  kq: THREE.Quaternion;
  /** Left wrist, and whether it has hold of somebody. */
  left: THREE.Vector3;
  holding: boolean;
  /** Right hand open while the knife is in the air. */
  open: number;
  /** How far the firearm is out of the way. */
  stow: number;
}
export const knifePose = (): KnifePose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), kp: new THREE.Vector3(), kq: new THREE.Quaternion(), left: new THREE.Vector3(), holding: false, open: 0, stow: 0 });

export function knifeAt(t: number, style: KnifeStyle, variant: number, o: KnifePose) {
  const takedown = style !== 'slash', set = MOVES[style], K = set[variant % set.length];
  let i = 0;
  while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], z = K[Math.max(0, i - 1)], c = K[Math.min(K.length - 1, i + 2)];
  const d = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / d)), u2 = u * u, u3 = u2 * u;
  // cubic through the keys, so that the blade never stops in mid-air
  const at = (k: 1 | 2 | 3) => {
    const m0 = i ? ((b[k] - z[k]) / (b[0] - z[0])) * d : 0, m1 = i < K.length - 2 ? ((c[k] - a[k]) / (c[0] - a[0])) * d : 0;
    return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1;
  };
  o.p.set(at(1), at(2), at(3));
  o.q.setFromEuler(_e.set(a[4], a[5], a[6], 'YXZ')).slerp(_q.setFromEuler(_e.set(b[4], b[5], b[6], 'YXZ')), u);
  o.kp.copy(o.p);
  o.kq.copy(o.q);
  o.open = 0;
  if (takedown) {
    const f = S(0.7, 0.88, t);
    if (f > 0 && f < 1) {
      o.kp.y += Math.sin(f * Math.PI) * 0.17;
      o.open = Math.sin(f * Math.PI);
      o.kq.multiply(_q.setFromAxisAngle(_X, f * Math.PI * 2));
    }
    const out = S(0.02, 0.17, t), back = S(0.64, 0.86, t), [hx, hy, hz, far] = HOLD[style], pull = S(style === 'back' ? 0.16 : 0.3, 0.45, t) * far;
    o.left.set(-0.24 + (hx + 0.24) * out - 0.12 * back, -0.42 + (hy + 0.42) * out - (hy + 0.45) * back - pull * 0.6, -0.22 + (hz + 0.22) * out + 0.16 * back + pull);
    o.holding = t > 0.15 && t < 0.66;
    o.stow = S(0, 0.1, t) * (1 - S(0.86, 1, t));
  } else {
    const k = S(0, 0.2, t) * (1 - S(0.7, 0.95, t));
    o.left.set(-0.2 - 0.03 * k, -0.46 + 0.2 * k, -0.3);
    o.holding = false;
    o.stow = S(0, 0.14, t) * (1 - S(0.74, 1, t));
  }
  return o;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _X = new THREE.Vector3(1, 0, 0);
