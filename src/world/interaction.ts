import * as THREE from 'three';
import { heightAt } from './terrain/heightmap';

/** Mutable, non-React interaction state shared between the camera, picker and ghost. */
export const interaction = {
  hover: null as THREE.Vector3 | null,
  /** Set while the user paints roads so the camera does not pan. */
  painting: false,
  /** Set by the camera when the current press turned into a drag. */
  dragged: false,
  pointerDown: false,
  lastPainted: '',
};

/** Intersect a ray with the terrain (or sea surface) by marching the heightfield. */
export function pickGround(ray: THREE.Ray): THREE.Vector3 | null {
  const p = new THREE.Vector3();
  const surface = (x: number, z: number) => Math.max(heightAt(x, z), 0);
  let prevT = 0;
  // Start where the ray enters a slab above the tallest hills.
  const top = 20;
  if (ray.origin.y > top && ray.direction.y < 0) prevT = (ray.origin.y - top) / -ray.direction.y;
  const step = 0.6;
  for (let t = prevT; t < prevT + 800; t += step) {
    ray.at(t, p);
    if (p.y <= surface(p.x, p.z)) {
      // refine
      let lo = t - step;
      let hi = t;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        ray.at(mid, p);
        if (p.y <= surface(p.x, p.z)) hi = mid;
        else lo = mid;
      }
      ray.at(hi, p);
      return p;
    }
    if (p.y < -10) return null;
  }
  return null;
}
