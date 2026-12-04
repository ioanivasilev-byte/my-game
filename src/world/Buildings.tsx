import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { rotatedFootprint } from '../game/config/buildings';
import { selectedBuilding, useStore } from '../game/state/store';
import { baseHeight, footprintCenter } from '../game/systems/construction';
import type { Building } from '../game/types';
import { interaction } from './interaction';
import { getTemplate, instantiate, modelKey } from './models';
import { CELL } from './terrain/heightmap';

export function buildingTransform(b: Building) {
  const [cx, cz] = footprintCenter(b.type, b.gx, b.gz, b.rot);
  return { x: cx, y: baseHeight(b.type, b.gx, b.gz, b.rot), z: cz, ry: (-b.rot * Math.PI) / 2 };
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });

const BuildingObject = memo(function BuildingObject({ b }: { b: Building }) {
  const key = modelKey(b.type, b.level, b.variant);
  const model = useMemo(() => {
    const m = instantiate(b.type, b.level, b.variant);
    m.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.raycast = () => null;
    });
    return m;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = buildingTransform(b);
  const group = useRef<THREE.Group>(null);
  const born = useRef<number | null>(null);
  const spinners = useMemo(() => {
    const out: { o: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
    model.traverse((o) => {
      if (o.userData.spin) out.push({ o, axis: o.userData.spin.axis, speed: o.userData.spin.speed });
    });
    return out;
  }, [model]);
  const isNew = useStore.getState().game.time - b.builtAt < 1.5;
  const [fw, fd] = rotatedFootprint(b.type, b.rot);
  const top = (model.userData.top as number) ?? 2;

  useFrame((state, dt) => {
    for (const s of spinners) s.o.rotation[s.axis] += s.speed * dt * Math.max(0.2, useStore.getState().speed);
    const g = group.current;
    if (!g || !isNew) return;
    if (born.current === null) born.current = state.clock.elapsedTime;
    const k = Math.min(1, (state.clock.elapsedTime - born.current) / 0.9);
    const e = 1 - Math.pow(1 - k, 3);
    g.scale.set(0.9 + 0.1 * e, Math.max(0.02, e), 0.9 + 0.1 * e);
  });

  return (
    <group ref={group} position={[t.x, t.y, t.z]} scale={isNew ? [1, 0.02, 1] : [1, 1, 1]}>
      <primitive object={model} rotation-y={t.ry} />
      <mesh
        material={hitMat}
        position-y={top / 2 - 0.2}
        onClick={(e) => {
          if (interaction.dragged || useStore.getState().placing) return;
          e.stopPropagation();
          useStore.getState().select(b.id);
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <boxGeometry args={[fw * CELL * 0.95, Math.max(0.4, top + 0.4), fd * CELL * 0.95]} />
      </mesh>
    </group>
  );
});

function SelectionMarker() {
  const b = useStore(selectedBuilding);
  const ref = useRef<THREE.Group>(null);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: '#f4d27a', transparent: true, opacity: 0.9, depthTest: false }), []);
  const fill = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f4d27a', transparent: true, opacity: 0.18, depthWrite: false }), []);
  useFrame((s) => {
    const k = 0.6 + 0.4 * Math.sin(s.clock.elapsedTime * 4);
    mat.opacity = 0.5 + 0.5 * k;
    fill.opacity = 0.1 + 0.12 * k;
  });
  const geo = useMemo(() => {
    if (!b) return null;
    const [w, d] = rotatedFootprint(b.type, b.rot);
    const top = (getTemplate(modelKey(b.type, b.level, b.variant)).userData.top as number) ?? 2;
    return { edges: new THREE.EdgesGeometry(new THREE.BoxGeometry(w * CELL + 0.2, top + 0.3, d * CELL + 0.2)), w, d, top };
  }, [b]);
  if (!b || !geo) return null;
  const t = buildingTransform(b);
  return (
    <group ref={ref} position={[t.x, t.y, t.z]}>
      <lineSegments geometry={geo.edges} material={mat} position-y={geo.top / 2} renderOrder={10} raycast={() => null} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.1} material={fill} raycast={() => null}>
        <planeGeometry args={[geo.w * CELL + 0.2, geo.d * CELL + 0.2]} />
      </mesh>
    </group>
  );
}

export function Buildings() {
  const buildings = useStore((s) => s.game.buildings);
  const models = useStore((s) => s.modelsVersion);
  return (
    <group>
      {buildings.map((b) => (
        <BuildingObject key={`${b.id}:${modelKey(b.type, b.level, b.variant)}:${models}`} b={b} />
      ))}
      <SelectionMarker />
    </group>
  );
}
