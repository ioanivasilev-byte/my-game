import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BUILDINGS, rotatedFootprint } from '../game/config/buildings';
import { useStore } from '../game/state/store';
import { checkPlacement, footprintCenter } from '../game/systems/construction';
import { interaction, pickGround } from './interaction';
import { instantiate } from './models';
import { CELL } from './terrain/heightmap';

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

/** Cell of the footprint corner so that the footprint is centred under the cursor. */
function cursorCell(p: THREE.Vector3, w: number, d: number) {
  return [Math.round(p.x / CELL - w / 2), Math.round(p.z / CELL - d / 2)] as const;
}

/** Tracks the ground point under the cursor and handles build clicks / road painting. */
export function GroundPicker() {
  const { camera, gl } = useThree();

  useEffect(() => {
    const el = gl.domElement;
    let pending: PointerEvent | null = null;
    const update = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      interaction.hover = pickGround(raycaster.ray);
    };
    const tryPlace = () => {
      const st = useStore.getState();
      if (!st.placing || !interaction.hover) return false;
      const [w, d] = rotatedFootprint(st.placing, st.placingRot);
      const [gx, gz] = cursorCell(interaction.hover, w, d);
      const key = `${gx},${gz}`;
      if (key === interaction.lastPainted) return false;
      const ok = checkPlacement(st.game, st.placing, gx, gz, st.placingRot);
      if (!ok.ok) {
        if (!BUILDINGS[st.placing].paintable) st.toast(ok.reason ?? 'Не може да се строи тук', 'bad');
        return false;
      }
      interaction.lastPainted = key;
      return st.place(gx, gz);
    };
    const move = (e: PointerEvent) => {
      pending = e;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      update(e);
      interaction.lastPainted = '';
      const st = useStore.getState();
      if (st.placing && BUILDINGS[st.placing].paintable) {
        interaction.painting = true;
        tryPlace();
      }
    };
    const up = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const st = useStore.getState();
      if (st.placing && !BUILDINGS[st.placing].paintable && !interaction.dragged) {
        update(e);
        if (tryPlace() && !e.shiftKey && st.placing !== 'house') {
          // keep building the same type only for houses / with shift
          useStore.getState().startPlacing(null);
        }
      }
      interaction.painting = false;
    };
    let raf = 0;
    const loop = () => {
      if (pending) {
        update(pending);
        pending = null;
        if (interaction.painting) tryPlace();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
    };
  }, [camera, gl]);
  return null;
}

/** Semi-transparent preview of the building being placed: green = OK, red = blocked. */
export function Ghost() {
  const placing = useStore((s) => s.placing);
  const rot = useStore((s) => s.placingRot);
  const group = useRef<THREE.Group>(null);
  const ghostMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#58d46a', transparent: true, opacity: 0.55, depthWrite: false, emissive: '#1f6a2a', emissiveIntensity: 0.4 }),
    [],
  );
  const padMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#58d46a', transparent: true, opacity: 0.35, depthWrite: false }), []);
  const model = useMemo(() => {
    if (!placing) return null;
    const g = instantiate(placing, 1, 7);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.material = ghostMat;
        m.castShadow = false;
        m.raycast = () => null;
      }
    });
    return g;
  }, [placing, ghostMat]);
  const last = useRef('');
  const label = useRef<HTMLDivElement | null>(null);

  useFrame(() => {
    const g = group.current;
    if (!g || !placing) return;
    const p = interaction.hover;
    g.visible = !!p;
    if (!p) return;
    const [w, d] = rotatedFootprint(placing, rot);
    const [gx, gz] = cursorCell(p, w, d);
    const st = useStore.getState();
    const key = `${gx},${gz},${rot},${st.game.buildings.length},${Math.floor(st.game.time)}`;
    if (key === last.current) return;
    last.current = key;
    const chk = checkPlacement(st.game, placing, gx, gz, rot);
    const [cx, cz] = footprintCenter(placing, gx, gz, rot);
    g.position.set(cx, chk.y, cz);
    g.rotation.y = (-rot * Math.PI) / 2;
    const col = chk.ok ? '#58d46a' : '#e0473c';
    ghostMat.color.set(col);
    ghostMat.emissive.set(chk.ok ? '#1f6a2a' : '#6a1f1a');
    padMat.color.set(col);
    if (label.current) {
      label.current.textContent = chk.ok ? '' : chk.reason ?? '';
      label.current.style.display = chk.ok ? 'none' : 'block';
    }
  });

  // Escape / R shortcuts
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!useStore.getState().placing) return;
      if (e.key === 'Escape') useStore.getState().startPlacing(null);
      if (e.key.toLowerCase() === 'r') useStore.getState().rotatePlacing();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  if (!placing || !model) return null;
  const [w, d] = BUILDINGS[placing].footprint;
  return (
    <group ref={group}>
      <primitive object={model} />
      <Html center position-y={(model.userData.top ?? 2) + 1} style={{ pointerEvents: 'none' }}>
        <div ref={label} className="ghost-label" />
      </Html>
      <mesh rotation-x={-Math.PI / 2} position-y={0.08} material={padMat} raycast={() => null}>
        <planeGeometry args={[w * CELL, d * CELL]} />
      </mesh>
    </group>
  );
}
