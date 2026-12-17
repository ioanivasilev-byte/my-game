import * as THREE from 'three';
import type { Effects } from '../combat/Effects';
import { audio } from '../audio/AudioEngine';

const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Live {
  pos: THREE.Vector3;
  /** Seconds to the next arc. */
  wait: number;
  /** Arcs left in the current fit (live wires spit in short bursts). */
  burst: number;
}

/**
 * Torn live cables: every few seconds the loose end arcs. You see a burst of sparks falling to the floor
 * with a blue-white flash, and hear a crackle. Standing right under one gives a shock.
 */
export class Sparks {
  private live: Live[] = [];
  /** Called when an arc goes off: the game hurts whoever is within reach. */
  onArc: ((pos: THREE.Vector3, reach: number) => void) | null = null;

  constructor(private readonly fx: Effects) {}

  set(points: THREE.Vector3[] | undefined) {
    this.live = (points ?? []).map((p) => ({ pos: p.clone(), wait: rand(0.5, 5), burst: 0 }));
  }

  update(dt: number, listener: THREE.Vector3) {
    for (const s of this.live) {
      s.wait -= dt;
      // a few stray sparks drip between arcs
      if (Math.random() < dt * 1.5 && s.pos.distanceToSquared(listener) < 60 * 60) this.drip(s.pos);
      if (s.wait > 0) continue;
      if (s.burst <= 0) s.burst = Math.random() < 0.5 ? 1 : Math.floor(rand(2, 5));
      s.burst--;
      s.wait = s.burst > 0 ? rand(0.08, 0.35) : rand(2.5, 7);
      if (s.pos.distanceToSquared(listener) > 70 * 70) continue;
      this.arc(s.pos);
    }
  }

  private drip(p: THREE.Vector3) {
    this.fx.additive.spawn({
      x: p.x, y: p.y, z: p.z,
      vx: rand(-0.4, 0.4), vy: rand(-0.5, 0.6), vz: rand(-0.4, 0.4),
      life: rand(0.4, 0.9), size0: 0.035, size1: 0.01, r: 1, g: 0.7, b: 0.35, gravity: 9.8, drag: 0.4,
    });
  }

  private arc(p: THREE.Vector3) {
    const k = Math.max(0.5, this.fx.particleScale);
    for (let i = 0; i < 26 * k; i++) {
      const hot = Math.random() < 0.35;
      this.fx.additive.spawn({
        x: p.x, y: p.y, z: p.z,
        vx: rand(-3.5, 3.5), vy: rand(-1.5, 3.5), vz: rand(-3.5, 3.5),
        life: rand(0.35, 1.1), size0: hot ? 0.07 : 0.045, size1: 0.01,
        r: hot ? 0.75 : 1, g: hot ? 0.85 : 0.72, b: hot ? 1 : 0.35, gravity: 9.8, drag: 0.6,
      });
    }
    // the arc itself: a short blue-white flare
    for (let i = 0; i < 4; i++) {
      this.fx.additive.spawn({ x: p.x + rand(-0.05, 0.05), y: p.y + rand(-0.05, 0.05), z: p.z + rand(-0.05, 0.05), vx: 0, vy: 0, vz: 0, life: 0.09, size0: rand(0.3, 0.5), size1: 0.1, r: 0.7, g: 0.85, b: 1 });
    }
    this.fx.flashLight(p, 0xa8d4ff, 6, 9, 0.12);
    audio.electricArc(p);
    this.onArc?.(p, 1.1);
  }
}
