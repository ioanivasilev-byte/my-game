import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { useStore } from '../../game/state/store';
import { buildingTransform } from '../Buildings';
import { getTemplate, modelKey } from '../models';

const PUFFS = 8;
const MAX_EMITTERS = 60;

const vert = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute vec3 aEmitter;
attribute float aSeed;
varying float vAlpha;
void main() {
  float life = fract(uTime * 0.16 + aSeed);
  vec3 p = aEmitter + vec3(life * 1.8 + sin(uTime * 0.7 + aSeed * 20.0) * 0.18, life * 3.4, life * 0.7);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = (0.35 + life * 1.9);
  gl_PointSize = size * uScale / -mv.z;
  vAlpha = smoothstep(0.0, 0.12, life) * (1.0 - life) * 0.42;
}
`;

const frag = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.1, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.82, 0.8, 0.77), a);
}
`;

/** Soft chimney smoke rendered as GPU-animated point sprites (one draw call). */
export function Smoke() {
  const buildings = useStore((s) => s.game.buildings);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
      }),
    [],
  );
  const geometry = useMemo(() => {
    const emitters: THREE.Vector3[] = [];
    for (const b of buildings) {
      const pts = getTemplate(modelKey(b.type, b.level, b.variant)).userData.smoke as THREE.Vector3[] | undefined;
      if (!pts?.length) continue;
      const t = buildingTransform(b);
      for (const p of pts) emitters.push(p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), t.ry).add(new THREE.Vector3(t.x, t.y, t.z)));
    }
    const list = emitters.slice(0, MAX_EMITTERS);
    const n = list.length * PUFFS;
    const em = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    list.forEach((p, e) => {
      for (let k = 0; k < PUFFS; k++) {
        const i = e * PUFFS + k;
        em.set([p.x, p.y, p.z], i * 3);
        seed[i] = k / PUFFS + ((e * 0.37) % 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(em.slice(), 3));
    g.setAttribute('aEmitter', new THREE.BufferAttribute(em, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, [buildings]);

  useFrame((s, dt) => {
    material.uniforms.uTime.value += dt;
    const fov = (s.camera as THREE.PerspectiveCamera).fov ?? 38;
    material.uniforms.uScale.value = (s.size.height * s.gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
  });

  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} renderOrder={5} />;
}
