import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../game/state/store';
import { ModelBuilder } from './models/builder';
import { flagPole } from './models/parts';

function buildShip(): THREE.Group {
  const b = new ModelBuilder();
  // hull: a stretched half-ellipsoid in planks
  const hull = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  hull.scale(3.2, 1.1, 1.05);
  b.add('planks', hull, new THREE.Matrix4().setPosition(0, 0.6, 0), 'local');
  b.block('planks', 5.4, 0.12, 1.9, 0, 0.55, 0);
  b.block('timber', 5.6, 0.18, 0.1, 0, 0.62, 0.98);
  b.block('timber', 5.6, 0.18, 0.1, 0, 0.62, -0.98);
  // stern castle
  b.block('planks', 1.4, 0.9, 1.7, -2.2, 0.62, 0);
  b.block('timber', 1.5, 0.08, 1.8, -2.2, 1.52, 0);
  // masts & sails
  for (const [x, h] of [
    [0.4, 5.2],
    [-1.2, 4.2],
  ] as const) {
    b.cyl('timber', 0.07, 0.1, h, x, 0.6 + h / 2, 0, 8);
    b.cyl('timber', 0.05, 0.05, 2.4, x, 0.6 + h * 0.85, 0, 6, { rx: Math.PI / 2 });
    const sail = new THREE.PlaneGeometry(2.2, h * 0.55, 6, 4);
    const p = sail.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.35 * (1 - Math.pow(p.getX(i) / 1.1, 2)));
    sail.computeVertexNormals();
    b.add('sail', sail, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x + 0.08, 0.6 + h * 0.55, 0), 'local');
  }
  b.cyl('timber', 0.05, 0.06, 2.0, 3.3, 1.0, 0, 6, { rz: -1.2 });
  flagPole(b, -2.6, 1.55, 0, 1.2, 'cloth');
  return b.build();
}

/** Merchant ships sailing around the island once there is a port (more in the Empire age). */
export function Ships() {
  const ports = useStore((s) => s.game.buildings.filter((b) => b.type === 'port').length);
  const stage = useStore((s) => s.game.stage);
  const template = useMemo(buildShip, []);
  const count = ports === 0 ? 0 : Math.min(4, ports + (stage >= 3 ? 2 : 0));
  const ships = useMemo(() => Array.from({ length: 4 }, () => template.clone()), [template]);
  const group = useRef<THREE.Group>(null);

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    ships.forEach((ship, i) => {
      ship.visible = i < count;
      if (!ship.visible) return;
      const radius = 72 + i * 9;
      const a = t * (0.018 + i * 0.003) * (i % 2 ? -1 : 1) + i * 1.7;
      ship.position.set(15 + Math.cos(a) * radius, Math.sin(t * 1.3 + i) * 0.08 - 0.15, Math.sin(a) * radius * 0.8);
      const dir = i % 2 ? -1 : 1;
      ship.rotation.set(Math.sin(t * 0.9 + i) * 0.04, -a + (dir > 0 ? Math.PI : 0), Math.sin(t * 1.1 + i) * 0.03);
    });
  });

  return (
    <group ref={group}>
      {ships.map((s, i) => (
        <primitive key={i} object={s} />
      ))}
    </group>
  );
}
