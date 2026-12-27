import { grip, type Grip } from './SoldierRig';

/** How a weapon is held. Directions are in weapon space: barrel along -Z, up +Y, right +X. */
export interface Grips {
  right: Grip;
  left: Grip;
  /** Left hand around the magazine. */
  mag: Grip;
  /** Distance from the shoulder to the weapon's origin. */
  pull: number;
  /** Extra height (weapons carried on the shoulder). */
  high?: number;
}

const right = grip([-0.12, -0.16, -1], [-0.05, 1, -0.14], 0.088, [0.034, -0.032, 0.004], [0.6, 0.95, -0.95]);
const sidearm = grip([-0.12, -0.14, -1], [-0.05, 1, -0.12], 0.09, [0.032, -0.036, 0.016], [0.6, 0.95, -0.95]);
/** Palm up under the fore-end, fingers up the far side. */
const under = grip([0.72, 0.12, -0.68], [-0.7, 0.1, -0.72], 0.075, [0, -0.032, 0], [0.62, 0.62, -0.55]);
const mag = grip([0.45, 0.25, -0.85], [-0.3, 0.9, 0.2], 0.085, [-0.03, -0.07, 0.01], [0.7, 0.75, 0.6]);
const wrap = grip([0.25, 0.1, -1], [0.05, 1, 0.1], 0.08, [-0.04, -0.035, 0], [0.95, 0.95, -0.95]);

/** Thumb and fingertips on a bolt or charging handle. */
export const pinch = grip([-0.3, -0.1, -1], [-0.1, 1, 0], 0.12, [0.012, -0.03, 0], [0.55, 0.8, 0.55]);
export const pinchLeft = grip([0.5, -0.1, -0.85], [-0.2, 1, -0.2], 0.12, [-0.03, 0, 0.01], [0.55, 0.8, 0.55]);
/** Left hand over the top of a pistol slide, gripping its rear serrations. */
export const overSlide = grip([0.8, -0.42, -0.42], [-0.1, 0.35, 0.93], 0.085, [-0.045, 0.02, 0.012], [0.85, 0.85, 0.5]);
/** Fist around a handle along Z, thumb toward -Z. */
export const fist = grip([1, 0.05, 0], [0, 0, -1], 0.08, [0, -0.028, 0], [0.95, 0.95, 0.6]);
/** Ball in the left hand, held from below. */
export const ball = grip([0.35, 0.75, -0.55], [-0.6, 0.6, 0.5], 0.09, [-0.012, -0.03, 0.02], [0.55, 0.55, 0.45]);

const RIFLE: Grips = { right, left: under, mag, pull: 0.3 };
const GRIPS: Record<string, Grips> = {
  smg: { right, left: under, mag, pull: 0.27 },
  pdw: { right, left: wrap, mag, pull: 0.29 },
  pistol: { right: sidearm, left: wrap, mag, pull: 0.48 },
  magnum: { right: sidearm, left: wrap, mag, pull: 0.47 },
  mpistol: { right: sidearm, left: wrap, mag, pull: 0.47 },
  launcher: { right, left: wrap, mag, pull: 0.22, high: 0.08 },
};
export const gripsFor = (id: string): Grips => GRIPS[id] ?? RIFLE;
