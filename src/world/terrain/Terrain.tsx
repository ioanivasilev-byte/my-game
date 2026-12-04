import { useMemo } from 'react';
import * as THREE from 'three';
import { useStore } from '../../game/state/store';
import { TERRITORY } from '../../game/config/progression';
import { heightAt, slopeAt, WORLD_HALF } from './heightmap';
import { fbm } from './noise';

const SEGMENTS = 300;
const COLOR_RES = 1024;

/** Bakes a colour map (sand / grass / meadow / dirt / rock) from height and slope. */
function bakeColorMap(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = COLOR_RES;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(COLOR_RES, COLOR_RES);
  const size = WORLD_HALF * 2;
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const sandWet = [118, 104, 82];
  const sand = [196, 178, 140];
  const grassA = [62, 80, 38];
  const grassB = [88, 98, 50];
  const meadow = [118, 112, 66];
  const dirt = [104, 86, 62];
  const rock = [112, 108, 100];
  const rockDark = [78, 76, 72];
  const seabed = [70, 92, 88];
  for (let j = 0; j < COLOR_RES; j++) {
    for (let i = 0; i < COLOR_RES; i++) {
      const x = (i / COLOR_RES) * size - WORLD_HALF;
      const z = (j / COLOR_RES) * size - WORLD_HALF;
      const h = heightAt(x, z);
      const s = slopeAt(x, z);
      const n1 = fbm(x * 0.08, z * 0.08, 3, 5);
      const n2 = fbm(x * 0.4, z * 0.4, 2, 8);
      let col: number[];
      if (h < -0.2) col = mix(seabed, sandWet, clamp((h + 3) / 2.8));
      else if (h < 0.35) col = mix(sandWet, sand, clamp((h + 0.2) / 0.5));
      else {
        const g = mix(grassA, grassB, clamp(0.5 + n1 * 1.2));
        const m = mix(g, meadow, clamp(n2 * 1.5 - 0.1) * 0.6);
        col = mix(sand, m, clamp((h - 0.35) / 0.55 + n2 * 0.4));
        col = mix(col, dirt, clamp(fbm(x * 0.05 + 30, z * 0.05, 3, 13) * 2 - 0.5) * 0.5);
        const rockT = clamp((s - 0.45) * 2.5 + (h - 7) * 0.25 + n2 * 0.3);
        col = mix(col, mix(rock, rockDark, clamp(0.5 + n2)), rockT);
      }
      const k = 1 + n2 * 0.08;
      const p = (j * COLOR_RES + i) * 4;
      img.data[p] = col[0] * k;
      img.data[p + 1] = col[1] * k;
      img.data[p + 2] = col[2] * k;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Fine tiling detail texture (grass blades / grit) multiplied in the shader. */
function detailTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 90 + Math.random() * 90;
    ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`;
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - 2 - Math.random() * 5);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export interface TerrainUniforms {
  uGrid: { value: number };
  uTerr: { value: THREE.Vector3[] };
  uTerrCount: { value: number };
  uDetail: { value: THREE.Texture };
}

export function Terrain() {
  const territory = useStore((s) => s.game.territory);
  const placing = useStore((s) => s.placing);
  const showGrid = useStore((s) => s.settings.showGrid);

  const { geometry, material, uniforms } = useMemo(() => {
    const g = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, SEGMENTS, SEGMENTS);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    const uniforms: TerrainUniforms = {
      uGrid: { value: 0 },
      uTerr: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
      uTerrCount: { value: 0 },
      uDetail: { value: detailTexture() },
    };
    const m = new THREE.MeshStandardMaterial({ map: bakeColorMap(), roughness: 0.95, metalness: 0 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWorldPos;
          uniform float uGrid;
          uniform vec3 uTerr[3];
          uniform int uTerrCount;
          uniform sampler2D uDetail;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float d1 = texture2D(uDetail, vWorldPos.xz * 0.45).r;
          float d2 = texture2D(uDetail, vWorldPos.xz * 0.11).r;
          diffuseColor.rgb *= 0.5 + d1 * 0.55 + d2 * 0.45;
          float inside = 0.0;
          float edge = 0.0;
          for (int i = 0; i < 3; i++) {
            if (i >= uTerrCount) break;
            float dist = length(vWorldPos.xz - uTerr[i].xy) - uTerr[i].z;
            inside = max(inside, step(dist, 0.0));
            edge = max(edge, 1.0 - smoothstep(0.0, 0.35, abs(dist)));
          }
          if (uGrid > 0.5 && vWorldPos.y > 0.15) {
            vec2 g = abs(fract(vWorldPos.xz / 2.0 - 0.5) - 0.5) * 2.0;
            float line = 1.0 - smoothstep(0.0, 0.035, min(g.x, g.y));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.86, 0.66), line * 0.22 * inside);
            diffuseColor.rgb *= mix(0.55, 1.0, inside);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.85, 0.45), edge * (0.12 + uGrid * 0.5) * step(0.15, vWorldPos.y));`,
        );
    };
    return { geometry: g, material: m, uniforms };
  }, []);

  // Keep shader uniforms in sync with game state.
  const circles = TERRITORY[territory].circles;
  uniforms.uGrid.value = placing || showGrid ? 1 : 0;
  uniforms.uTerrCount.value = circles.length;
  circles.forEach(([x, z, r], i) => uniforms.uTerr.value[i].set(x, z, r));

  return <mesh geometry={geometry} material={material} receiveShadow name="terrain" />;
}
