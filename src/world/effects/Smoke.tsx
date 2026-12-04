import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../../game/state/store';
import { buildingTransform } from '../Buildings';
import { getTemplate, modelKey } from '../models';

const PUFFS = 7;
const MAX = 420;
const dummy = new THREE.Object3D();

/** Chimney smoke drawn as a single instanced mesh of soft puffs. */
export function Smoke() {
  const buildings = useStore((s) => s.game.buildings);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const emitters = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (const b of buildings) {
      const pts = getTemplate(modelKey(b.type, b.level, b.variant)).userData.smoke as THREE.Vector3[] | undefined;
      if (!pts?.length) continue;
      const t = buildingTransform(b);
      for (const p of pts) out.push(p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), t.ry).add(new THREE.Vector3(t.x, t.y, t.z)));
    }
    return out.slice(0, Math.floor(MAX / PUFFS));
  }, [buildings]);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.25, 1), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#cfcac2', transparent: true, opacity: 0.35, depthWrite: false, roughness: 1 }), []);

  useFrame((s) => {
    const m = mesh.current;
    if (!m) return;
    const time = s.clock.elapsedTime;
    let i = 0;
    for (let e = 0; e < emitters.length; e++) {
      const p = emitters[e];
      for (let k = 0; k < PUFFS; k++) {
        const life = (time * 0.25 + k / PUFFS + e * 0.37) % 1;
        dummy.position.set(p.x + life * 1.6 + Math.sin(time + k + e) * 0.15, p.y + life * 3.2, p.z + life * 0.6);
        const sc = 0.5 + life * 2.2;
        dummy.scale.setScalar(life < 0.08 ? sc * (life / 0.08) : sc * (1 - Math.max(0, life - 0.8) * 4));
        dummy.updateMatrix();
        m.setMatrixAt(i++, dummy.matrix);
      }
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geo, mat, MAX]} frustumCulled={false} raycast={() => null} />;
}
