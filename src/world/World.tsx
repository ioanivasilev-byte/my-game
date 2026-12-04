import { Environment, Sky } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../game/state/store';
import { Buildings } from './Buildings';
import { CameraRig, cameraGoal } from './CameraRig';
import { Smoke } from './effects/Smoke';
import { loadModelOverrides, prewarm } from './models';
import { Nature } from './nature/Nature';
import { interaction } from './interaction';
import { Ghost, GroundPicker } from './Placement';
import { Ships } from './Ships';
import { Ocean } from './terrain/Ocean';
import { Terrain } from './terrain/Terrain';
import { Villagers } from './Villagers';

const SUN_DIR = new THREE.Vector3(0.55, 0.62, 0.35).normalize();

/** Sun whose shadow frustum follows the camera target for crisp shadows. */
function Sun() {
  const light = useRef<THREE.DirectionalLight>(null);
  const quality = useStore((s) => s.settings.quality);
  const { scene } = useThree();
  const size = quality === 'high' ? 4096 : quality === 'medium' ? 2048 : 1024;
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    scene.add(l.target);
    return () => {
      scene.remove(l.target);
    };
  }, [scene, size]);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    const t = cameraGoal.target;
    const span = THREE.MathUtils.clamp(cameraGoal.distance * 0.9, 24, 90);
    const cam = l.shadow.camera as THREE.OrthographicCamera;
    if (cam.right !== span) {
      cam.left = -span;
      cam.right = span;
      cam.top = span;
      cam.bottom = -span;
      cam.updateProjectionMatrix();
    }
    // snap to texel grid to avoid shimmering
    const texel = (span * 2) / size;
    const sx = Math.round(t.x / texel) * texel;
    const sz = Math.round(t.z / texel) * texel;
    l.target.position.set(sx, 0, sz);
    l.position.set(sx + SUN_DIR.x * 120, SUN_DIR.y * 120, sz + SUN_DIR.z * 120);
  });
  return (
    <directionalLight
      key={size}
      ref={light}
      shadow-mapSize={[size, size]}
      intensity={2.6}
      color="#fff1dc"
      castShadow
      shadow-bias={-0.0004}
      shadow-normalBias={0.04}
      shadow-camera-near={10}
      shadow-camera-far={300}
    />
  );
}

function Effects() {
  const quality = useStore((s) => s.settings.quality);
  if (quality === 'low') return null;
  return (
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={1.6} intensity={quality === 'high' ? 2.2 : 1.6} distanceFalloff={0.6} quality={quality === 'high' ? 'medium' : 'performance'} halfRes={quality !== 'high'} />
      <SMAA />
      <Vignette offset={0.3} darkness={0.45} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  );
}

/** Exposes renderer statistics for automated performance checks (dev only). */
function DevStats() {
  useFrame(({ gl }) => {
    if (import.meta.env.DEV) (window as unknown as { __gl: object }).__gl = { ...gl.info.render, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures };
  });
  return null;
}

function Prewarm() {
  useEffect(() => {
    loadModelOverrides().then((n) => {
      if (n > 0) useStore.setState((s) => ({ modelsVersion: s.modelsVersion + 1 }));
    });
    prewarm(['house-0', 'house-1', 'house-2', 'farm', 'sawmill', 'quarry', 'warehouse', 'road', 'well', 'lantern', 'fence', 'market', 'bakery', 'workshop', 'school-1', 'windmill', 'house-town', 'plaza', 'port', 'fountain', 'house-manor', 'castle-1']);
  }, []);
  return null;
}

export function World() {
  const quality = useStore((s) => s.settings.quality);
  const sunPos = useMemo(() => SUN_DIR.clone().multiplyScalar(400).toArray(), []);
  return (
    <Canvas
      shadows="soft"
      dpr={quality === 'high' ? [1, 2] : quality === 'medium' ? [1, 1.5] : 1}
      camera={{ fov: 38, near: 0.5, far: 1500, position: [40, 40, 40] }}
      gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: quality === 'low' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping }}
      onPointerMissed={(e) => {
        if (e.button === 0 && !useStore.getState().placing) {
          // only a click on empty ground deselects (not a camera drag)
          if (!interaction.dragged) useStore.getState().select(null);
        }
      }}
    >
      <color attach="background" args={['#b8c9d4']} />
      <fog attach="fog" args={['#b8c9d4', 160, 520]} />
      <Sky distance={4500} sunPosition={sunPos as [number, number, number]} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.8} />
      <Environment resolution={128} frames={1} environmentIntensity={0.55}>
        <Sky sunPosition={sunPos as [number, number, number]} turbidity={6} rayleigh={1.2} />
        <mesh rotation-x={-Math.PI / 2} position-y={-5}>
          <planeGeometry args={[400, 400]} />
          <meshBasicMaterial color="#5c6a48" />
        </mesh>
      </Environment>
      <hemisphereLight args={['#cfe0f0', '#5d5440', 0.55]} />
      <Sun />
      <CameraRig />
      <GroundPicker />
      <Suspense fallback={null}>
        <Terrain />
        <Ocean sunDir={SUN_DIR} />
        <Nature />
        <Buildings />
        <Smoke />
        <Villagers />
        <Ships />
        <Ghost />
      </Suspense>
      <Prewarm />
      <DevStats />
      <Effects />
    </Canvas>
  );
}
