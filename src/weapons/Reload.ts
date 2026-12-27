import * as THREE from 'three';
import { smoothstep as S } from '../core/math';

/**
 * Magazine changes, one choreography per weapon. Everything is in weapon space (barrel along -Z).
 * The gun is brought up and rolled so that the magazine well and the left hand stay in view.
 */
type V3 = [number, number, number];
interface Steps {
  /** Where the gun goes while the magazine is changed: offset and rotation. */
  pose: [V3, V3];
  /** Direction and distance the magazine is drawn out of the well. */
  out: V3;
  /** Forward swing of the magazine as it unhooks (and hooks back in), about `lug`. */
  rock?: number;
  lug?: V3;
  /** Where the hand fetches the new magazine, from the well. */
  pouch: V3;
  /** The magazine drops free at the press of a button. */
  free?: boolean;
  /** Chambering on an empty gun: which hand, on what, how far, and how the gun lies meanwhile. */
  chamber?: { by: 'right' | 'left' | 'slide'; pose: [V3, V3]; travel: number; lift?: number };
  cover?: boolean;
  rocket?: boolean;
}

const STEPS: Record<string, Steps> = {
  // rock the curved magazine out and in; the right hand runs the handle
  ak: { pose: [[-0.07, 0.1, 0.02], [0.2, 0.22, -0.42]], out: [0, -0.1, -0.02], rock: 0.55, lug: [0, 0, -0.21], pouch: [-0.12, 0, 0.08], chamber: { by: 'right', pose: [[-0.09, 0.05, -0.02], [0.1, 0.12, 0.42]], travel: 0.08 } },
  // straight out, then slap the handle on the left of the fore-end
  smg: { pose: [[-0.06, 0.12, 0], [0.26, 0.2, -0.32]], out: [0, -0.15, 0.01], pouch: [-0.12, 0.01, 0.07], chamber: { by: 'left', pose: [[-0.04, 0.05, 0], [0.06, 0.02, -0.25]], travel: 0.07 } },
  // short box from below; lift, pull and close the bolt
  sniper: { pose: [[-0.06, 0.08, 0.03], [0.22, 0.2, -0.5]], out: [0, -0.09, 0], pouch: [-0.12, -0.01, 0.06], chamber: { by: 'right', pose: [[-0.04, 0.03, 0], [0.05, 0.05, 0.14]], travel: 0.1, lift: 1.1 } },
  dmr: { pose: [[-0.06, 0.09, 0.03], [0.16, 0.26, -0.38]], out: [0, -0.11, -0.01], rock: 0.3, lug: [0, 0, -0.205], pouch: [-0.12, 0, 0.07], chamber: { by: 'right', pose: [[-0.08, 0.04, -0.02], [0.08, 0.14, 0.36]], travel: 0.08 } },
  // cover up, box off, box on, belt laid, cover down
  lmg: { pose: [[-0.06, 0.07, 0.02], [0.14, 0.2, -0.24]], out: [-0.03, -0.12, 0], pouch: [-0.12, 0.04, 0.08], cover: true, chamber: { by: 'right', pose: [[-0.08, 0.05, -0.02], [0.08, 0.1, 0.3]], travel: 0.09 } },
  // the magazine falls out on its own; rack the slide over the top
  pistol: { pose: [[-0.08, 0.155, -0.04], [0.3, 0.24, -0.4]], out: [0, -0.075, 0.019], pouch: [-0.12, 0.05, 0.02], free: true, chamber: { by: 'slide', pose: [[-0.06, 0.06, 0.02], [0.08, 0.3, -0.16]], travel: 0.034 } },
  // straight down; the left hand pulls the T handle at the back of the receiver
  carbine: { pose: [[-0.07, 0.1, 0], [0.22, 0.22, -0.4]], out: [0, -0.13, 0], pouch: [-0.12, 0, 0.08], chamber: { by: 'left', pose: [[-0.05, 0.02, -0.05], [0.08, 0.12, -0.2]], travel: 0.06 } },
  // the well is behind the grip: the gun goes forward and up to bring it into view
  bullpup: { pose: [[-0.08, 0.15, -0.16], [0.3, 0.42, -0.5]], out: [0, -0.12, 0], rock: 0.25, lug: [0, 0, 0.12], pouch: [-0.12, 0, 0.05], chamber: { by: 'left', pose: [[-0.04, 0.05, 0], [0.06, 0.02, -0.25]], travel: 0.07 } },
  pdw: { pose: [[-0.07, 0.17, -0.06], [0.3, 0.26, -0.36]], out: [0, -0.15, 0], pouch: [-0.12, 0.03, 0.03], chamber: { by: 'left', pose: [[-0.04, 0.05, 0], [0.06, 0.02, -0.25]], travel: 0.06 } },
  autoshot: { pose: [[-0.07, 0.1, 0.02], [0.2, 0.22, -0.42]], out: [0, -0.1, -0.02], rock: 0.45, lug: [0, 0, -0.205], pouch: [-0.12, 0, 0.08], chamber: { by: 'right', pose: [[-0.09, 0.05, -0.02], [0.1, 0.12, 0.42]], travel: 0.09 } },
  magnum: { pose: [[-0.08, 0.155, -0.04], [0.3, 0.24, -0.4]], out: [0, -0.075, 0.019], pouch: [-0.12, 0.05, 0.02], free: true, chamber: { by: 'slide', pose: [[-0.06, 0.06, 0.02], [0.08, 0.3, -0.16]], travel: 0.034 } },
  mpistol: { pose: [[-0.08, 0.17, -0.04], [0.3, 0.24, -0.4]], out: [0, -0.09, 0.022], pouch: [-0.12, 0.05, 0.02], free: true, chamber: { by: 'slide', pose: [[-0.06, 0.06, 0.02], [0.08, 0.3, -0.16]], travel: 0.034 } },
  // a new rocket is walked up to the muzzle and pushed home
  launcher: { pose: [[-0.05, 0.05, 0.42], [0.12, 0.3, -0.1]], out: [0, 0, -0.17], lug: [0, 0.07, -0.9], pouch: [-0.16, -0.16, 0.05], rocket: true },
};

export interface ReloadPose {
  /** How far the gun is up in the reload position. */
  up: number;
  p: THREE.Vector3;
  r: THREE.Vector3;
  mag: THREE.Vector3;
  /** The left hand while it works on the magazine, from the well. */
  hand: THREE.Vector3;
  magRx: number;
  magVis: boolean;
  /** The old magazine has left the hand (or the gun). */
  dropped: boolean;
  left: 'fore' | 'mag' | 'bolt' | 'slide' | 'cover';
  right: 'grip' | 'bolt';
  boltZ: number;
  lift: number;
  /** Feed cover angle. */
  cover: number;
  /** How far the slide is held back. */
  slide: number;
  /** Jolt as the magazine seats. */
  jolt: number;
  magOut: boolean;
  magIn: boolean;
  back: boolean;
  forward: boolean;
  coverUp: boolean;
  coverDown: boolean;
}

export const reloadPose = (): ReloadPose => ({
  up: 0,
  p: new THREE.Vector3(), r: new THREE.Vector3(), mag: new THREE.Vector3(), hand: new THREE.Vector3(), magRx: 0, magVis: true, dropped: false, left: 'fore', right: 'grip',
  boltZ: 0, lift: 0, cover: 0, slide: 0, jolt: 0, magOut: false, magIn: false, back: false, forward: false, coverUp: false, coverDown: false,
});

const _p = new THREE.Vector3();
const _a = new THREE.Vector3();

/** Pose at progress `t` (0..1). `empty`: the last round is gone, so the weapon is charged at the end. */
export function reloadAt(id: string, t: number, empty: boolean, o: ReloadPose) {
  const w = STEPS[id] ?? STEPS.ak;
  const ch = empty ? w.chamber : undefined;
  const share = ch ? (id === 'lmg' ? 0.8 : 0.7) : 1;
  const u0 = Math.min(1, t / share), v = ch ? Math.max(0, (t - share) / (1 - share)) : 0;
  // --- the gun
  const up = S(0, 0.13, u0) * (ch ? 1 - S(0, 0.3, v) : 1 - S(0.84, 1, u0));
  o.up = up;
  o.p.set(...w.pose[0]).multiplyScalar(up);
  o.r.set(...w.pose[1]).multiplyScalar(up);
  if (ch) {
    const k = S(0, 0.3, v) * (1 - S(0.72, 1, v));
    o.p.addScaledVector(_p.set(...ch.pose[0]), k);
    o.r.addScaledVector(_p.set(...ch.pose[1]), k);
    o.up = Math.max(up, k * (ch.by === 'slide' ? 1.7 : 1));
  }
  o.left = 'fore';
  o.right = 'grip';
  o.cover = 0;
  o.coverUp = o.coverDown = false;
  // --- the feed cover brackets the rest
  let u = u0;
  if (w.cover) {
    o.cover = 1.25 * S(0.09, 0.17, u0) * (1 - S(0.86, 0.93, u0));
    if ((u0 > 0.03 && u0 < 0.17) || (u0 > 0.82 && u0 < 0.95)) o.left = 'cover';
    o.coverUp = u0 > 0.1;
    o.coverDown = u0 > 0.9;
    u = Math.min(1, Math.max(0, (u0 - 0.13) / 0.7));
  }
  // --- the magazine
  const come = S(0.5, 0.66, u), seat = S(0.68, 0.76, u);
  const inHand = u > (w.free || w.rocket ? 0.14 : 0.04) && u < 0.8;
  if (o.left !== 'cover' && inHand) o.left = 'mag';
  _a.set(...w.out);
  if (w.rocket) {
    const slide = S(0.62, 0.8, u);
    o.mag.set(...w.pouch).multiplyScalar(1 - S(0.3, 0.58, u)).addScaledVector(_a, 1 - slide);
    o.magRx = 0.3 * (1 - S(0.3, 0.58, u));
    o.magVis = u > 0.2;
    o.dropped = false;
    if (u > 0.8 && u < 0.86) o.left = 'mag';
  } else if (u < 0.46) {
    const pull = w.free ? 1 : S(0.14, 0.25, u), away = w.free ? S(0.14, 0.42, u) : S(0.25, 0.4, u);
    o.mag.copy(_a).multiplyScalar(w.free ? away : pull).addScaledVector(_p.set(...w.pouch), away);
    o.magRx = (w.rock ?? 0) * S(0.12, 0.2, u);
    o.dropped = u > (w.free ? 0.12 : 0.38);
    if (w.free && !o.dropped) o.mag.set(0, 0, 0);
    o.magVis = !o.dropped;
  } else {
    o.mag.copy(_a).multiplyScalar(1 - seat).addScaledVector(_p.set(...w.pouch), 1 - come);
    o.magRx = (w.rock ?? 0) * (1 - S(0.68, 0.78, u));
    o.magVis = true;
    o.dropped = true;
  }
  o.hand.copy(o.mag);
  // the new magazine is drawn up out of its pouch into the hand
  if (u >= 0.46 || w.rocket) o.mag.addScaledVector(_p.set(0, -0.2, 0.06), 1 - (w.rocket ? S(0.2, 0.32, u) : S(0.46, 0.55, u)));
  if (w.lug) {
    // swing about the front lug, not the grip
    _p.set(...w.lug);
    _a.copy(_p).applyAxisAngle(_X, o.magRx);
    o.mag.add(_p).sub(_a);
  }
  o.jolt = S(0.72, 0.76, u) * (1 - S(0.76, 0.86, u));
  o.magOut = u > (w.free ? 0.1 : 0.15);
  o.magIn = u > 0.71;
  // --- chambering
  o.boltZ = o.lift = 0;
  o.back = o.forward = false;
  o.slide = empty && w.chamber?.by === 'slide' ? 0.03 : 0;
  if (ch) {
    const back = S(0.32, 0.47, v) * (1 - S(0.56, 0.64, v));
    o.boltZ = back * ch.travel;
    if (ch.lift) o.lift = ch.lift * S(0.2, 0.32, v) * (1 - S(0.62, 0.72, v));
    if (v > 0.06 && v < 0.74) {
      if (ch.by === 'right') o.right = 'bolt';
      else o.left = ch.by === 'slide' ? 'slide' : 'bolt';
    }
    if (ch.by === 'slide') o.slide = v < 0.56 ? 0.03 + 0.004 * S(0.32, 0.47, v) : 0.034 * (1 - S(0.56, 0.62, v));
    o.back = v > 0.34;
    o.forward = v > 0.56;
  }
  return o;
}

const _X = new THREE.Vector3(1, 0, 0);
