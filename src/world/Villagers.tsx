import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS } from '../game/config/buildings';
import { useStore } from '../game/state/store';
import { rng } from './terrain/noise';
import { CELL, heightAt } from './terrain/heightmap';
import { buildingTransform } from './Buildings';

const MAX = 90;
const TUNICS = ['#6b4a2e', '#4a5a3a', '#8a6a3a', '#7a3a30', '#4a5568', '#b8a88a', '#5a4a6a', '#3a4a4a'];

interface Walker {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  wait: number;
  speed: number;
  phase: number;
  carrying: boolean;
}

/** Simple wandering townsfolk walking between doors, streets and workplaces. */
export function Villagers() {
  const population = useStore((s) => s.game.population);
  const buildings = useStore((s) => s.game.buildings);
  const body = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const load = useRef<THREE.InstancedMesh>(null);
  const walkers = useRef<Walker[]>([]);
  const r = useMemo(() => rng(42), []);

  const geos = useMemo(() => {
    const torso = new THREE.CylinderGeometry(0.11, 0.17, 0.5, 8);
    torso.translate(0, 0.45, 0);
    const legs = new THREE.CylinderGeometry(0.1, 0.09, 0.22, 6);
    legs.translate(0, 0.11, 0);
    const arms = new THREE.BoxGeometry(0.42, 0.07, 0.08);
    arms.translate(0, 0.58, 0);
    const b = mergeGeometries([torso, legs.toNonIndexed(), arms.toNonIndexed()].map((g) => (g.index ? g.toNonIndexed() : g)))!;
    const h = new THREE.SphereGeometry(0.09, 10, 8);
    h.translate(0, 0.8, 0);
    const hat = new THREE.CylinderGeometry(0.06, 0.13, 0.07, 8);
    hat.translate(0, 0.88, 0);
    const hh = mergeGeometries([h.toNonIndexed(), hat.toNonIndexed()])!;
    const sack = new THREE.BoxGeometry(0.22, 0.16, 0.18);
    sack.translate(0, 0.62, -0.14);
    return { b, hh, sack };
  }, []);
  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
      head: new THREE.MeshStandardMaterial({ color: '#c99a78', roughness: 0.8 }),
      load: new THREE.MeshStandardMaterial({ color: '#a88a5a', roughness: 1 }),
    }),
    [],
  );

  // Interesting places: building doors, plazas and streets.
  const spots = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (const b of buildings) {
      const t = buildingTransform(b);
      if (b.type === 'road' || b.type === 'plaza') {
        out.push(new THREE.Vector3(t.x, 0, t.z));
        continue;
      }
      if (BUILDINGS[b.type].category === 'decor') continue;
      const off = new THREE.Vector3(0, 0, (BUILDINGS[b.type].footprint[1] * CELL) / 2 + 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.ry);
      out.push(new THREE.Vector3(t.x + off.x, 0, t.z + off.z));
    }
    if (out.length === 0) out.push(new THREE.Vector3(0, 0, 4));
    return out;
  }, [buildings]);

  useEffect(() => {
    const want = Math.min(MAX, population);
    const w = walkers.current;
    while (w.length < want) {
      const s = spots[Math.floor(r() * spots.length)];
      w.push({
        pos: s.clone().add(new THREE.Vector3((r() - 0.5) * 2, 0, (r() - 0.5) * 2)),
        target: s.clone(),
        wait: r() * 3,
        speed: 0.9 + r() * 0.5,
        phase: r() * 10,
        carrying: r() < 0.3,
      });
    }
    w.length = want;
    const col = new THREE.Color();
    w.forEach((_, i) => {
      body.current?.setColorAt(i, col.set(TUNICS[i % TUNICS.length]));
    });
    if (body.current?.instanceColor) body.current.instanceColor.needsUpdate = true;
  }, [population, spots, r]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((state, rawDt) => {
    const speed = useStore.getState().speed;
    const dt = Math.min(rawDt, 0.05) * (speed === 0 ? 0 : Math.min(2, speed));
    const w = walkers.current;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < w.length; i++) {
      const v = w[i];
      const dx = v.target.x - v.pos.x;
      const dz = v.target.z - v.pos.z;
      const dist = Math.hypot(dx, dz);
      let moving = false;
      if (v.wait > 0) v.wait -= dt;
      else if (dist < 0.15) {
        v.wait = 1 + r() * 5;
        const s = spots[Math.floor(r() * spots.length)];
        v.target.set(s.x + (r() - 0.5) * 1.2, 0, s.z + (r() - 0.5) * 1.2);
        v.carrying = r() < 0.3;
      } else {
        const step = Math.min(dist, v.speed * dt);
        v.pos.x += (dx / dist) * step;
        v.pos.z += (dz / dist) * step;
        moving = true;
      }
      const bob = moving ? Math.abs(Math.sin(t * 9 + v.phase)) * 0.05 : 0;
      dummy.position.set(v.pos.x, Math.max(0.05, heightAt(v.pos.x, v.pos.z)) + bob, v.pos.z);
      if (dist > 0.01) dummy.rotation.set(moving ? Math.sin(t * 9 + v.phase) * 0.06 : 0, Math.atan2(dx, dz), 0);
      dummy.scale.setScalar(1.15);
      dummy.updateMatrix();
      body.current?.setMatrixAt(i, dummy.matrix);
      head.current?.setMatrixAt(i, dummy.matrix);
      if (!v.carrying) dummy.scale.setScalar(0);
      dummy.updateMatrix();
      load.current?.setMatrixAt(i, dummy.matrix);
    }
    for (const m of [body.current, head.current, load.current]) {
      if (!m) continue;
      m.count = w.length;
      m.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={body} args={[geos.b, mats.body, MAX]} castShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={head} args={[geos.hh, mats.head, MAX]} castShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={load} args={[geos.sack, mats.load, MAX]} castShadow frustumCulled={false} raycast={() => null} />
    </group>
  );
}
