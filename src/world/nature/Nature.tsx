import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useStore } from '../../game/state/store';
import { footprintCells } from '../../game/systems/construction';
import { worldUV } from '../models/builder';
import { getMaterials } from '../models/materials';
import { heightAt, slopeAt } from '../terrain/heightmap';
import { noise2, rng } from '../terrain/noise';
import { NATURE, cellIdOf } from './scatter';

// ------------------------------------------------------------ geometry makers

function colorize(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => [number, number, number]) {
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const c = fn(p);
    col.set(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function lumpy(g: THREE.BufferGeometry, amount: number, freq: number, seed: number) {
  const pos = g.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = noise2(p.x * freq + seed, p.z * freq + p.y * freq * 0.7, seed) * amount;
    p.multiplyScalar(1 + n);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Painted cluster of leaves with alpha, used on crown cards. */
function leafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const r = rng(21);
  // opaque swatch in the corner, used by the solid crown cores
  ctx.fillStyle = '#26331c';
  ctx.fillRect(0, 0, 14, 14);
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 105;
    const x = 128 + Math.cos(a) * d;
    const y = 128 + Math.sin(a) * d;
    const l = 22 + r() * 26;
    ctx.fillStyle = `hsl(${88 + r() * 25}, ${35 + r() * 25}%, ${l}%)`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 5 + r() * 5, 10 + r() * 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,10,0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 12);
    ctx.stroke();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Crown made of a dark core plus many alpha-tested leaf cards spread over the
 * blob surfaces. Card normals point away from the blob centre so the crown is
 * lit like a soft volume rather than flat polygons.
 */
function cardCrown(spots: number[][], cardsPerUnit: number, seed: number, stretchY = 1) {
  const r = rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const [cx, cy, cz, s] of spots) {
    const n = Math.round(cardsPerUnit * s * s * 10);
    for (let i = 0; i < n; i++) {
      const d = new THREE.Vector3(r() * 2 - 1, (r() * 2 - 1) * 0.9 + 0.15, r() * 2 - 1).normalize();
      const centre = new THREE.Vector3(cx + d.x * s * 0.8, cy + d.y * s * 0.8 * stretchY, cz + d.z * s * 0.8);
      const size = s * (0.75 + r() * 0.35);
      // card plane roughly tangent to the sphere, randomly twisted
      const t1 = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
      t1.applyAxisAngle(d, r() * Math.PI);
      const t2 = new THREE.Vector3().crossVectors(d, t1).normalize();
      // tilt the card so it is not perfectly tangent
      t2.lerp(d, 0.35).normalize();
      const lo = 0.07;
      const corners = [
        [-1, -1, lo, lo],
        [1, -1, 1, lo],
        [1, 1, 1, 1],
        [-1, -1, lo, lo],
        [1, 1, 1, 1],
        [-1, 1, lo, 1],
      ];
      const shade = 0.55 + Math.max(0, d.y) * 0.45 + r() * 0.15;
      for (const [a, b, u, v] of corners) {
        const p = centre.clone().addScaledVector(t1, a * size * 0.5).addScaledVector(t2, b * size * 0.5);
        pos.push(p.x, p.y, p.z);
        const nn = p.clone().sub(new THREE.Vector3(cx, cy, cz)).normalize().lerp(d, 0.5).normalize();
        nor.push(nn.x, nn.y, nn.z);
        uv.push(u, v);
        col.push(shade, shade, shade);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** UVs pointing at the opaque swatch of the leaf texture. */
function solidUV(g: THREE.BufferGeometry) {
  const n = g.attributes.position.count;
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = 0.02;
    uv[i * 2 + 1] = 0.98;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function prep(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) out.deleteAttribute(k);
  return out;
}

function oakGeometry() {
  const r = rng(5);
  const trunk = new THREE.CylinderGeometry(0.12, 0.2, 2.0, 7);
  trunk.translate(0, 1.0, 0);
  const b1 = new THREE.CylinderGeometry(0.05, 0.09, 1.1, 5);
  b1.translate(0, 0.55, 0);
  b1.rotateZ(0.7);
  b1.translate(0.05, 1.4, 0);
  const b2 = b1.clone().rotateY(2.4);
  const wood = mergeGeometries([trunk, b1, b2].map(prep))!;
  const blobs: THREE.BufferGeometry[] = [];
  const spots = [
    [0, 2.6, 0, 1.15],
    [0.7, 2.25, 0.2, 0.8],
    [-0.6, 2.3, -0.3, 0.85],
    [0.1, 2.3, 0.7, 0.75],
    [-0.2, 2.35, -0.75, 0.72],
    [0.3, 3.15, -0.1, 0.7],
  ];
  for (const [x, y, z, s] of spots) {
    const g = lumpy(new THREE.IcosahedronGeometry(s * 0.78, 1), 0.25, 1.8, r() * 50);
    g.translate(x, y, z);
    blobs.push(prep(g));
  }
  const core = colorize(mergeGeometries(blobs)!, () => [0.35, 0.38, 0.3]);
  const cards = cardCrown(spots, 4.2, 11);
  return { wood, crown: mergeGeometries([solidUV(core), cards])! };
}

function pineGeometry() {
  const trunk = new THREE.CylinderGeometry(0.07, 0.16, 3.6, 6);
  trunk.translate(0, 1.8, 0);
  const tiers: THREE.BufferGeometry[] = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const rad = 1.25 * (1 - t * 0.75);
    const g = new THREE.ConeGeometry(rad, 1.3 - t * 0.3, 10, 2, true);
    // jagged, drooping branch tips
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k);
      if (y < 0) {
        const a = Math.atan2(pos.getZ(k), pos.getX(k));
        const j = 1 + 0.22 * Math.sin(a * 5 + i) + 0.1 * Math.sin(a * 13);
        pos.setX(k, pos.getX(k) * j);
        pos.setZ(k, pos.getZ(k) * j);
        pos.setY(k, y - 0.12 * j);
      }
    }
    g.computeVertexNormals();
    g.translate(0, 1.2 + i * 0.62, 0);
    tiers.push(prep(g));
  }
  const crown = colorize(mergeGeometries(tiers)!, (p) => {
    const v = 0.5 + Math.min(1, p.y / 4) * 0.5;
    return [v, v, v];
  });
  return { wood: prep(trunk), crown };
}

function birchGeometry() {
  const r = rng(9);
  const trunk = new THREE.CylinderGeometry(0.06, 0.11, 2.8, 6);
  trunk.translate(0, 1.4, 0);
  const blobs: THREE.BufferGeometry[] = [];
  const spots = [
    [0, 2.9, 0, 0.75],
    [0.35, 2.4, 0.1, 0.55],
    [-0.3, 2.5, -0.2, 0.55],
    [0, 3.4, 0, 0.5],
  ];
  for (const [x, y, z, s] of spots) {
    const g = lumpy(new THREE.IcosahedronGeometry(s * 0.75, 1), 0.3, 2.2, r() * 50);
    g.scale(1, 1.3, 1);
    g.translate(x, y, z);
    blobs.push(prep(g));
  }
  const core = colorize(mergeGeometries(blobs)!, () => [0.4, 0.42, 0.32]);
  solidUV(core);
  return { wood: prep(trunk), crown: mergeGeometries([core, cardCrown(spots, 5, 13, 1.3)])! };
}

function rockGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const pos = g.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = noise2(p.x * 1.6 + seed, p.z * 1.6 + p.y, seed) * 0.35 + noise2(p.x * 4, p.y * 4 + seed, seed + 3) * 0.08;
    p.multiplyScalar(1 + n);
    p.y *= 0.65;
    // flatten facets a bit for a chiselled look
    p.x = Math.round(p.x * 6) / 6 * 0.3 + p.x * 0.7;
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  const out = g.toNonIndexed();
  out.computeVertexNormals();
  worldUV(out);
  return out;
}

// --------------------------------------------------------------- materials

const windUniform = { value: 0 };

let leafTex: THREE.Texture | null = null;
function swayMaterial(color: string, amount: number, cards = false) {
  if (cards && !leafTex) leafTex = leafTexture();
  const m = new THREE.MeshStandardMaterial(
    cards
      ? { color, roughness: 0.85, vertexColors: true, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide }
      : { color, roughness: 0.88, vertexColors: true },
  );
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float sway = sin(uWind * 1.3 + ip.x * 0.35 + ip.z * 0.27) + 0.4 * sin(uWind * 2.7 + ip.z);
        transformed.x += sway * ${amount.toFixed(3)} * max(0.0, position.y - 0.6);
        transformed.z += sway * ${(amount * 0.6).toFixed(3)} * max(0.0, position.y - 0.6);`,
      );
  };
  return m;
}

function grassBladeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const r = rng(4);
  for (let i = 0; i < 26; i++) {
    const x = 10 + r() * 108;
    const h = 60 + r() * 64;
    const lean = (r() - 0.5) * 30;
    const g = ctx.createLinearGradient(0, 128, 0, 128 - h);
    g.addColorStop(0, '#3a4a20');
    g.addColorStop(1, r() < 0.3 ? '#a8a060' : '#7d8f44');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 2.5, 128);
    ctx.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h);
    ctx.quadraticCurveTo(x + lean * 0.3 + 2, 128 - h * 0.6, x + 2.5, 128);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- component

const dummy = new THREE.Object3D();

export function Nature() {
  const buildings = useStore((s) => s.game.buildings);
  const quality = useStore((s) => s.settings.quality);

  const assets = useMemo(() => {
    const mats = getMaterials();
    const bark = new THREE.MeshStandardMaterial({ map: mats.timber.map, normalMap: mats.timber.normalMap, color: '#8a7a68', roughness: 0.95 });
    const birchBark = new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: 0.8 });
    const rockMat = mats.stone.clone();
    rockMat.color = new THREE.Color('#c8c2b8');
    return {
      oak: oakGeometry(),
      pine: pineGeometry(),
      birch: birchGeometry(),
      rock: rockGeometry(7),
      bush: (() => {
        const spots = [
          [0, 0.45, 0, 0.6],
          [0.4, 0.35, 0.2, 0.42],
          [-0.35, 0.35, -0.15, 0.45],
        ];
        const core = colorize(lumpy(new THREE.IcosahedronGeometry(0.5, 1), 0.3, 2.5, 4), () => [0.35, 0.38, 0.3]);
        core.translate(0, 0.4, 0);
        solidUV(core);
        return mergeGeometries([core, cardCrown(spots, 6, 31)])!;
      })(),
      bark,
      birchBark,
      rockMat,
      oakLeaves: swayMaterial('#b8c8a0', 0.035, true),
      pineLeaves: swayMaterial('#2c4228', 0.02),
      birchLeaves: swayMaterial('#d8e0a0', 0.05, true),
      bushMat: swayMaterial('#a8b890', 0.03, true),
      leafDepth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.45, map: leafTex }),
      grassMat: new THREE.MeshStandardMaterial({ map: grassBladeTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }),
    };
  }, []);

  // Grass tufts on open meadows.
  const grassSpots = useMemo(() => {
    const r = rng(77);
    const out: { x: number; z: number; y: number; s: number; rot: number; cell: number }[] = [];
    for (let i = 0; i < 40000 && out.length < 7000; i++) {
      const x = (r() - 0.5) * 190;
      const z = (r() - 0.5) * 190;
      const h = heightAt(x, z);
      if (h < 0.9 || slopeAt(x, z) > 0.6 || h > 8) continue;
      if (noise2(x * 0.07, z * 0.07, 12) < -0.15) continue;
      out.push({ x, z, y: h, s: 0.35 + r() * 0.45, rot: r() * Math.PI, cell: cellIdOf(Math.floor(x / 2), Math.floor(z / 2)) });
    }
    return out;
  }, []);
  const grassGeo = useMemo(() => {
    const a = new THREE.PlaneGeometry(1, 0.7);
    a.translate(0, 0.35, 0);
    const b = a.clone().rotateY(Math.PI / 2);
    return mergeGeometries([a, b])!;
  }, []);

  const refs = {
    oakWood: useRef<THREE.InstancedMesh>(null),
    oakCrown: useRef<THREE.InstancedMesh>(null),
    pineWood: useRef<THREE.InstancedMesh>(null),
    pineCrown: useRef<THREE.InstancedMesh>(null),
    birchWood: useRef<THREE.InstancedMesh>(null),
    birchCrown: useRef<THREE.InstancedMesh>(null),
    rocks: useRef<THREE.InstancedMesh>(null),
    bushes: useRef<THREE.InstancedMesh>(null),
    grass: useRef<THREE.InstancedMesh>(null),
  };

  const counts = useMemo(() => {
    const c = { oak: 0, pine: 0, birch: 0 };
    for (const t of NATURE.trees) c[t.kind]++;
    return c;
  }, []);

  // (Re)write instance matrices; vegetation under buildings is cleared away.
  useEffect(() => {
    const occupied = new Set<number>();
    for (const b of buildings) for (const [x, z] of footprintCells(b.type, b.gx, b.gz, b.rot)) occupied.add(cellIdOf(x, z));
    const idx = { oak: 0, pine: 0, birch: 0 };
    const color = new THREE.Color();
    const r = rng(3);
    for (const t of NATURE.trees) {
      const hidden = occupied.has(t.cell);
      dummy.position.set(t.x, t.y - 0.1, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(hidden ? 0 : t.scale * (t.kind === 'pine' ? 1.25 : 1.1));
      dummy.updateMatrix();
      const i = idx[t.kind]++;
      const wood = refs[`${t.kind}Wood` as const].current;
      const crown = refs[`${t.kind}Crown` as const].current;
      wood?.setMatrixAt(i, dummy.matrix);
      crown?.setMatrixAt(i, dummy.matrix);
      const v = 0.8 + r() * 0.35;
      crown?.setColorAt(i, color.setRGB(v, v * (0.95 + r() * 0.1), v * 0.9));
    }
    for (const k of Object.keys(refs) as (keyof typeof refs)[]) {
      const m = refs[k].current;
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    const rocks = refs.rocks.current;
    if (rocks) {
      NATURE.rocks.forEach((rk, i) => {
        dummy.position.set(rk.x, rk.y, rk.z);
        dummy.rotation.set(rk.tilt, rk.rotY, rk.tilt * 0.5);
        dummy.scale.setScalar(occupied.has(rk.cell) ? 0 : rk.scale);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      });
      rocks.instanceMatrix.needsUpdate = true;
      rocks.computeBoundingSphere();
    }
    const bushes = refs.bushes.current;
    if (bushes) {
      NATURE.bushes.forEach((bs, i) => {
        dummy.position.set(bs.x, bs.y - 0.1, bs.z);
        dummy.rotation.set(0, bs.rot, 0);
        dummy.scale.set(bs.scale, bs.scale * 0.75, bs.scale);
        if (occupied.has(bs.cell)) dummy.scale.setScalar(0);
        dummy.updateMatrix();
        bushes.setMatrixAt(i, dummy.matrix);
        const v = 0.75 + r() * 0.4;
        bushes.setColorAt(i, color.setRGB(v, v, v * 0.85));
      });
      bushes.instanceMatrix.needsUpdate = true;
      if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
      bushes.computeBoundingSphere();
    }
    const grass = refs.grass.current;
    if (grass) {
      grassSpots.forEach((g, i) => {
        dummy.position.set(g.x, g.y - 0.05, g.z);
        dummy.rotation.set(0, g.rot, 0);
        dummy.scale.setScalar(occupied.has(g.cell) ? 0 : g.s * 1.2);
        dummy.updateMatrix();
        grass.setMatrixAt(i, dummy.matrix);
      });
      grass.instanceMatrix.needsUpdate = true;
      grass.computeBoundingSphere();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildings, quality]);

  useFrame((_, dt) => {
    windUniform.value += dt;
  });

  const grassCount = quality === 'low' ? 0 : quality === 'medium' ? Math.floor(grassSpots.length / 2) : grassSpots.length;

  return (
    <group>
      <instancedMesh ref={refs.oakWood} args={[assets.oak.wood, assets.bark, counts.oak]} castShadow receiveShadow />
      <instancedMesh customDepthMaterial={assets.leafDepth} ref={refs.oakCrown} args={[assets.oak.crown, assets.oakLeaves, counts.oak]} castShadow receiveShadow />
      <instancedMesh ref={refs.pineWood} args={[assets.pine.wood, assets.bark, counts.pine]} castShadow />
      <instancedMesh ref={refs.pineCrown} args={[assets.pine.crown, assets.pineLeaves, counts.pine]} castShadow receiveShadow />
      <instancedMesh ref={refs.birchWood} args={[assets.birch.wood, assets.birchBark, counts.birch]} castShadow />
      <instancedMesh customDepthMaterial={assets.leafDepth} ref={refs.birchCrown} args={[assets.birch.crown, assets.birchLeaves, counts.birch]} castShadow receiveShadow />
      <instancedMesh ref={refs.rocks} args={[assets.rock, assets.rockMat, NATURE.rocks.length]} castShadow receiveShadow />
      <instancedMesh customDepthMaterial={assets.leafDepth} ref={refs.bushes} args={[assets.bush, assets.bushMat, NATURE.bushes.length]} castShadow receiveShadow />
      {grassCount > 0 && (
        <instancedMesh key={grassCount} ref={refs.grass} args={[grassGeo, assets.grassMat, grassCount]} receiveShadow />
      )}
    </group>
  );
}
