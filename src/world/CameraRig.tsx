import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../game/state/store';
import { interaction } from './interaction';
import { heightAt } from './terrain/heightmap';

const HOME = { target: new THREE.Vector3(0, 2, 2), distance: 46, azimuth: Math.PI / 4, polar: 0.92 };

/** Shared so other parts (e.g. focus on a building) can steer the camera. */
export const cameraGoal = {
  target: HOME.target.clone(),
  distance: HOME.distance,
  azimuth: HOME.azimuth,
  polar: HOME.polar,
};

export function focusCamera(x: number, z: number, distance?: number) {
  cameraGoal.target.set(x, Math.max(0, heightAt(x, z)), z);
  if (distance) cameraGoal.distance = distance;
}

/**
 * Isometric-style strategy camera:
 *  - left drag / WASD / arrows: pan     - right drag / Q,E: rotate
 *  - wheel / pinch: zoom                - double click: focus point
 */
export function CameraRig() {
  const { camera, gl } = useThree();
  const cur = useRef({ target: HOME.target.clone(), distance: HOME.distance, azimuth: HOME.azimuth, polar: HOME.polar });
  const keys = useRef(new Set<string>());
  const reset = useStore((s) => s.cameraReset);

  useEffect(() => {
    cameraGoal.target.copy(HOME.target);
    cameraGoal.distance = HOME.distance;
    cameraGoal.azimuth = HOME.azimuth;
    cameraGoal.polar = HOME.polar;
  }, [reset]);

  useEffect(() => {
    const el = gl.domElement;
    let mode: 'pan' | 'rotate' | null = null;
    let sx = 0, sy = 0, lx = 0, ly = 0;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch = 0;

    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      interaction.pointerDown = e.button === 0;
      interaction.dragged = false;
      sx = lx = e.clientX;
      sy = ly = e.clientY;
      mode = e.button === 2 || e.button === 1 || e.shiftKey ? 'rotate' : 'pan';
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) cameraGoal.distance = THREE.MathUtils.clamp(cameraGoal.distance * (pinch / d), 12, 140);
        pinch = d;
        interaction.dragged = true;
        return;
      }
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      if (!interaction.dragged && Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return;
      interaction.dragged = true;
      if (mode === 'rotate') {
        cameraGoal.azimuth -= dx * 0.006;
        cameraGoal.polar = THREE.MathUtils.clamp(cameraGoal.polar - dy * 0.004, 0.45, 1.25);
      } else if (mode === 'pan' && !interaction.painting) {
        const k = cameraGoal.distance * 0.0016;
        const a = cameraGoal.azimuth;
        // screen right / forward on the ground plane
        cameraGoal.target.x += (-dx * Math.cos(a) - dy * Math.sin(a)) * k;
        cameraGoal.target.z += (dx * Math.sin(a) - dy * Math.cos(a)) * k;
        clampTarget();
      }
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = 0;
      if (touches.size === 0) {
        mode = null;
        interaction.pointerDown = false;
        interaction.painting = false;
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraGoal.distance = THREE.MathUtils.clamp(cameraGoal.distance * Math.pow(1.0015, e.deltaY), 12, 140);
    };
    const ctx = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      keys.current.add(e.key.toLowerCase());
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', ctx);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', ctx);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const k = keys.current;
    const speed = cameraGoal.distance * 0.9 * dt;
    const a = cameraGoal.azimuth;
    let fx = 0, fz = 0;
    if (k.has('w') || k.has('arrowup')) fz -= 1;
    if (k.has('s') || k.has('arrowdown')) fz += 1;
    if (k.has('a') || k.has('arrowleft')) fx -= 1;
    if (k.has('d') || k.has('arrowright')) fx += 1;
    if (fx || fz) {
      cameraGoal.target.x += (fx * Math.cos(a) + fz * Math.sin(a)) * speed;
      cameraGoal.target.z += (-fx * Math.sin(a) + fz * Math.cos(a)) * speed;
      clampTarget();
    }
    if (k.has('q')) cameraGoal.azimuth += dt * 1.6;
    if (k.has('e')) cameraGoal.azimuth -= dt * 1.6;
    if (k.has('+') || k.has('=')) cameraGoal.distance = Math.max(12, cameraGoal.distance * (1 - dt));
    if (k.has('-')) cameraGoal.distance = Math.min(140, cameraGoal.distance * (1 + dt));

    // keep the look-at point on the ground
    const gy = Math.max(0, heightAt(cameraGoal.target.x, cameraGoal.target.z));
    cameraGoal.target.y += (gy - cameraGoal.target.y) * Math.min(1, dt * 3);

    const c = cur.current;
    const s = 1 - Math.exp(-dt * 8);
    c.target.lerp(cameraGoal.target, s);
    c.distance += (cameraGoal.distance - c.distance) * s;
    c.azimuth += (cameraGoal.azimuth - c.azimuth) * s;
    c.polar += (cameraGoal.polar - c.polar) * s;
    // flatten a little when zoomed in for a more cinematic view
    const polar = c.polar + THREE.MathUtils.clamp((30 - c.distance) * 0.012, 0, 0.2);
    camera.position.set(
      c.target.x + c.distance * Math.sin(polar) * Math.sin(c.azimuth),
      c.target.y + c.distance * Math.cos(polar),
      c.target.z + c.distance * Math.sin(polar) * Math.cos(c.azimuth),
    );
    const minY = Math.max(0, heightAt(camera.position.x, camera.position.z)) + 2;
    if (camera.position.y < minY) camera.position.y = minY;
    camera.lookAt(c.target);
  });

  return null;
}

function clampTarget() {
  const t = cameraGoal.target;
  const r = Math.hypot(t.x - 20, t.z);
  if (r > 95) {
    t.x = 20 + ((t.x - 20) / r) * 95;
    t.z = (t.z / r) * 95;
  }
}
