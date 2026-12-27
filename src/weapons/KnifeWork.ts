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
const TAKEDOWN: Key[][] = [
  [[0, 0.3, -0.5, -0.26, 0.4, 0, 0], [0.17, 0.23, -0.2, -0.24, 0.12, 0.22, -0.35], [0.285, 0.035, -0.155, -0.56, 0.06, 0.12, -0.2], [0.34, 0.03, -0.15, -0.57, 0.1, 0.1, -0.5], [0.46, 0.17, -0.18, -0.32, 0.2, 0.2, -0.4], [0.555, 0.02, -0.12, -0.57, 0.12, 0.08, 0.1], [0.62, 0.02, -0.115, -0.56, 0.2, 0.08, 0.3], [0.72, 0.17, -0.12, -0.38, 0.55, 0.35, 0.05], [0.88, 0.17, -0.13, -0.38, 0.55, 0.3, 0], [1, 0.26, -0.55, -0.3, 0.3, 0, 0]],
  // from above into the collar, then the side
  [[0, 0.28, -0.5, -0.26, 0.6, 0, 0], [0.17, 0.2, 0.04, -0.3, 0.8, 0.2, 0], [0.285, 0.05, -0.05, -0.55, -0.3, 0.15, 0], [0.35, 0.05, -0.08, -0.55, -0.42, 0.15, 0.1], [0.46, 0.21, -0.14, -0.34, 0.1, 0.75, -0.9], [0.555, 0.06, -0.15, -0.55, 0.05, 0.6, -1.1], [0.62, 0.06, -0.15, -0.54, 0.1, 0.6, -1.3], [0.72, 0.17, -0.12, -0.38, 0.55, 0.35, 0.05], [0.88, 0.17, -0.13, -0.38, 0.55, 0.3, 0], [1, 0.26, -0.55, -0.3, 0.3, 0, 0]],
];

/** Hammer grip of the right hand, thumb toward the blade. */
export const hammer = grip([-0.22, -0.72, -0.62], [0, 0.3, -1], 0.086, [0.032, 0.004, 0.036], [1.15, 1.15, 1.7]);
/** Left hand open and ready, then clenched in the victim's vest. */
export const seizeOpen = grip([0.22, 0.12, -1], [0.55, 0.8, 0.1], 0, [0, 0, 0], [0.2, 0.22, 0.05]);
export const seizeShut = grip([0.3, -0.15, -1], [0.45, 0.85, 0.05], 0, [0, 0, 0], [1.1, 1.1, 1.5]);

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

export function knifeAt(t: number, takedown: boolean, variant: number, o: KnifePose) {
  const set = takedown ? TAKEDOWN : SLASH, K = set[variant % set.length];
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
    const out = S(0.02, 0.17, t), back = S(0.64, 0.86, t), pull = S(0.3, 0.45, t) * 0.05;
    o.left.set(-0.24 + 0.12 * out - 0.12 * back, -0.42 + 0.27 * out - 0.3 * back - pull * 0.6, -0.22 - 0.24 * out + 0.16 * back + pull);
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
