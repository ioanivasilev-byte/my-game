import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { heightAt, WORLD_HALF } from './heightmap';

/** Terrain height baked to a texture so the water shader can draw shore foam and shallows. */
function heightTexture() {
  const N = 256;
  // Heights -8..12 m packed into 8 bits (≈ 8 cm precision is plenty for foam).
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const h = heightAt((i / (N - 1)) * WORLD_HALF * 2 - WORLD_HALF, (j / (N - 1)) * WORLD_HALF * 2 - WORLD_HALF);
      data[(j * N + i) * 4] = Math.round(Math.min(1, Math.max(0, (h + 8) / 20)) * 255);
      data[(j * N + i) * 4 + 3] = 255;
    }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const vert = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vFog;

vec3 wave(vec2 p, vec2 dir, float freq, float amp, float speed, inout vec3 n) {
  float ph = dot(dir, p) * freq + uTime * speed;
  float s = sin(ph), c = cos(ph);
  n.xz -= dir * amp * freq * c;
  return vec3(0.0, amp * s, 0.0);
}

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 n = vec3(0.0, 1.0, 0.0);
  vec3 off = vec3(0.0);
  off += wave(wp.xz, normalize(vec2(1.0, 0.3)), 0.22, 0.12, 1.1, n);
  off += wave(wp.xz, normalize(vec2(-0.4, 1.0)), 0.35, 0.07, 1.5, n);
  off += wave(wp.xz, normalize(vec2(0.7, -0.6)), 0.6, 0.03, 2.1, n);
  wp.xyz += off;
  vWorld = wp.xyz;
  vNormalW = normalize(n);
  vec4 mv = viewMatrix * wp;
  vFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const frag = /* glsl */ `
uniform float uTime;
uniform sampler2D uHeight;
uniform float uHalf;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vFog;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

void main() {
  vec2 uv = (vWorld.xz + uHalf) / (2.0 * uHalf);
  float ground = -8.0;
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ground = texture2D(uHeight, uv).r * 20.0 - 8.0;
  float depth = max(0.0, vWorld.y - ground);

  // small ripples
  vec2 q = vWorld.xz * 0.9;
  float r1 = noise(q + uTime * vec2(0.4, 0.2));
  float r2 = noise(q * 2.3 - uTime * vec2(0.3, 0.5));
  vec3 n = normalize(vNormalW + vec3((r1 - 0.5) * 0.25, 0.0, (r2 - 0.5) * 0.25));

  vec3 view = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, view), 0.0), 4.0);
  vec3 water = mix(uShallow, uDeep, smoothstep(0.0, 4.5, depth));
  // sea bed visible through shallow water
  water = mix(vec3(0.55, 0.52, 0.4), water, smoothstep(0.0, 1.2, depth));
  vec3 col = mix(water, uSky, clamp(fres * 0.7 + 0.06, 0.0, 0.8));

  vec3 h = normalize(uSunDir + view);
  float spec = pow(max(dot(n, h), 0.0), 220.0) * 2.2;
  col += vec3(1.0, 0.95, 0.85) * spec;

  // shore foam
  float foamBand = 1.0 - smoothstep(0.0, 0.45, depth);
  float foamNoise = noise(vWorld.xz * 3.0 + uTime * 0.5) * 0.6 + noise(vWorld.xz * 9.0 - uTime * 0.3) * 0.4;
  float pulse = 0.5 + 0.5 * sin(uTime * 1.2 - depth * 9.0 + foamNoise * 3.0);
  float foam = foamBand * smoothstep(0.55, 0.85, foamNoise * 0.7 + pulse * 0.45) * 0.85;
  col = mix(col, vec3(0.93, 0.95, 0.95), clamp(foam, 0.0, 0.9));

  float alpha = mix(0.55, 0.95, smoothstep(0.0, 2.5, depth));
  alpha = max(alpha, foam);

  float f = smoothstep(uFogNear, uFogFar, vFog);
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

export function Ocean({ sunDir }: { sunDir: THREE.Vector3 }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uHeight: { value: heightTexture() },
          uHalf: { value: WORLD_HALF },
          uSunDir: { value: sunDir.clone().normalize() },
          uDeep: { value: new THREE.Color('#1a4d5e').convertSRGBToLinear() },
          uShallow: { value: new THREE.Color('#3f9a94').convertSRGBToLinear() },
          uSky: { value: new THREE.Color('#9fc0d6').convertSRGBToLinear() },
          uFogColor: { value: new THREE.Color('#b8c9d4').convertSRGBToLinear() },
          uFogNear: { value: 160 },
          uFogFar: { value: 520 },
        },
      }),
    [sunDir],
  );
  const geometry = useMemo(() => {
    // Dense near the island, coarse far away.
    const g = new THREE.PlaneGeometry(WORLD_HALF * 2 + 40, WORLD_HALF * 2 + 40, 220, 220);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const far = useMemo(() => {
    const g = new THREE.RingGeometry(WORLD_HALF + 15, 900, 64, 4);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt;
  });
  return (
    <group>
      <mesh geometry={geometry} material={material} position={[0, 0, 0]} renderOrder={1} />
      <mesh geometry={far} material={material} position={[0, -0.02, 0]} renderOrder={1} />
    </group>
  );
}
