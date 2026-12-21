import * as THREE from 'three';
import type { Combatant } from '../core/types';
import type { Game } from '../core/Game';
import type { Input } from '../core/Input';
import type { GameSettings } from '../core/Settings';

const _eye = new THREE.Vector3();
const _to = new THREE.Vector3();

/** Help for thumbs: the look slows down over an enemy and follows them a little, and the trigger can pull itself. */
export class TouchAim {
  private target: Combatant | null = null;
  private scan = 0;
  private onTarget = 0;
  private pulse = 0;

  /** Pull toward / slow down near the closest visible enemy to the crosshair. Returns the look speed multiplier. */
  assist(g: Game, input: Input, dt: number, strength: number, zoom: number): number {
    if (strength <= 0) return 1;
    const p = g.player;
    p.eyePosition(_eye);
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.1;
      this.target = null;
      let best = 0.14 / zoom;
      for (const c of g.combatants) {
        if (!c.alive || c.team === p.team) continue;
        const a = this.offset(c, p.yaw, p.pitch);
        if (a.dist > 70 || a.dist < 1 || a.ang > best) continue;
        if (!g.world.lineOfSight(_eye, _to)) continue;
        best = a.ang;
        this.target = c;
      }
    }
    const t = this.target;
    if (!t || !t.alive) return 1;
    const a = this.offset(t, p.yaw, p.pitch);
    // size of a soldier as seen from here
    const body = Math.atan2(0.75, a.dist);
    const near = 1 - THREE.MathUtils.smoothstep(a.ang, body, body + 0.09 / zoom);
    if (near <= 0) return 1;
    // only while the player is doing something: never aim for them
    const active = input.stickActive || input.buttons[0] || input.buttons[2] || Math.abs(input.mouseDX) + Math.abs(input.mouseDY) > 0.5;
    if (active && a.ang > body * 0.35) {
      const k = Math.min(1, dt * 2.6 * strength * near);
      p.yaw += a.dyaw * k;
      p.pitch += a.dpitch * k * 0.6;
    }
    return 1 - 0.55 * strength * near;
  }

  private offset(c: Combatant, yaw: number, pitch: number) {
    c.eyePosition(_to);
    _to.y -= 0.3; // chest
    const dx = _to.x - _eye.x, dy = _to.y - _eye.y, dz = _to.z - _eye.z;
    const h = Math.hypot(dx, dz);
    let dyaw = Math.atan2(-dx, -dz) - yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    const dpitch = Math.atan2(dy, h) - pitch;
    return { dyaw, dpitch, ang: Math.hypot(dyaw * Math.cos(pitch), dpitch), dist: Math.hypot(h, dy) };
  }

  /** Automatic fire: true while the trigger should be held. */
  trigger(g: Game, dt: number, enemyInSight: boolean): boolean {
    const w = g.weapons.weapon;
    const t = g.aimTarget;
    const dist = t ? t.position.distanceTo(g.player.position) : 1e9;
    const reach = w.category === 'SHOTGUN' ? 14 : w.scope || w.category === 'DMR' ? 160 : g.weapons.ads > 0.6 ? 80 : 32;
    // scoped rifles only fire through the scope; launchers never fire on their own
    const ok = enemyInSight && dist < reach && w.category !== 'LAUNCHER' && (!w.scope || g.weapons.ads > 0.95);
    this.onTarget = ok ? this.onTarget + dt : 0;
    if (this.onTarget < 0.12) {
      this.pulse = 0;
      return false;
    }
    if (w.auto) return true;
    // single-shot weapons need the trigger released between shots
    this.pulse += dt;
    return this.pulse % 0.24 < 0.12;
  }

  reset() {
    this.target = null;
    this.onTarget = this.pulse = 0;
  }
}
