// Назарет: малко селце в хълмовете на Галилея. Изворът, синагогата,
// работилницата на Йосиф, домът на Мария, маслиновата горичка, лозето, кошарата.
import * as THREE from 'three';
import { sky, daylight, groundPlane, box, house, rng } from './common.js';
import { mat, makeOlive, makeSheep, makePalm, makeCamel } from '../models.js';

export const NAZ = {
  well: [0, 30], synagogue: [0, -38], workshop: [-24, -10], mary: [24, -8], press: [-30, -26], pen: [30, 44]
};

const OPEN = [
  [-5, 5, -30, 90],     // главната пътека
  [-44, 44, 1, 9],      // напречната пътека
  [-9, 9, 21, 39],      // площадчето при извора
  [-12, 12, -52, -26],  // синагогата
  [-34, -12, -18, 1],   // работилницата на Йосиф
  [14, 34, -18, 2],     // домът на Мария
  [10, 30, -14, 4],
  [-40, -20, -32, -18], // маслобойната
  [22, 40, 36, 52]      // кошарата
];
const inOpen = (x, z, w, d) => OPEN.some(([a, b, c, e]) => x + w / 2 > a && x - w / 2 < b && z + d / 2 > c && z - d / 2 < e);

export function buildNazareth(engine, opts = {}) {
  const sc = engine.scene;
  const r = rng(77);
  if (opts.time === 'evening') {
    sky(sc, { top: '#2f3a78', horizon: '#f0a070', fog: 0.006 });
    daylight(sc, { dir: [-90, 30, -20], sun: '#ffb27a', intensity: 1.8, amb: '#9a96c0', ground: '#6a5a3a' });
  } else {
    sky(sc, { top: '#4a8ad0', horizon: '#e9e2c0', fog: 0.0055 });
    daylight(sc, { dir: [60, 100, 40] });
  }
  groundPlane(sc, 700, '#b4a271');
  // тревисти петна
  const grass = mat('#93975a');
  for (let i = 0; i < 40; i++) {
    const g = new THREE.Mesh(new THREE.CircleGeometry(4 + r() * 8, 7), grass);
    g.rotation.x = -Math.PI / 2; g.position.set((r() - 0.5) * 200, 0.01, (r() - 0.5) * 200);
    if (inOpen(g.position.x, g.position.z, 2, 2)) continue;
    g.receiveShadow = true; sc.add(g);
  }
  // пътеки
  const pathM = mat('#cdb88c');
  const lane = (x, z, w, d) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pathM); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.02, z); p.receiveShadow = true; sc.add(p); };
  lane(0, 30, 6, 120); lane(0, 5, 88, 5);

  // ── Изворът ──
  const [wx, wz] = NAZ.well;
  const stone = mat('#bfae8a');
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.9, 12), stone);
  ring.position.set(wx, 0.45, wz); ring.castShadow = true; sc.add(ring);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.35, 12), mat('#3f7f9a', { flatShading: false }));
  water.rotation.x = -Math.PI / 2; water.position.set(wx, 0.8, wz); sc.add(water);
  box(sc, 4, 0.5, 1, '#bfae8a', wx + 3.4, 0.25, wz);   // корито
  for (const s of [-1, 1]) box(sc, 0.25, 2.2, 0.25, '#6b5541', wx + s * 1.5, 1.1, wz);
  box(sc, 3.4, 0.2, 0.2, '#6b5541', wx, 2.2, wz);
  engine.addCollider(wx, wz, 3.4, 3.4); engine.addCollider(wx + 3.4, wz, 4, 1);
  for (let i = 0; i < 5; i++) {
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.65, 7), mat(i % 2 ? '#b0683a' : '#c99a62'));
    j.position.set(wx - 3 + i * 0.6, 0.33, wz + 3); j.castShadow = true; sc.add(j);
  }

  // ── Синагогата ──
  const [sx, sz] = NAZ.synagogue;
  box(sc, 16, 6.5, 18, '#d9c7a0', sx, 3.25, sz);
  box(sc, 16.6, 0.5, 18.6, '#cbb68c', sx, 6.7, sz);
  engine.addCollider(sx, sz, 16, 18);
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 5, 8), mat('#e6d8b8'));
    c.position.set(sx - 5.4 + i * 3.6, 2.5, sz + 10.5); c.castShadow = true; sc.add(c);
    engine.addCollider(sx - 5.4 + i * 3.6, sz + 10.5, 0.8, 0.8);
  }
  box(sc, 14, 0.5, 3.6, '#cbb68c', sx, 5.2, sz + 10.3);
  box(sc, 3, 4, 0.2, '#3b2a1c', sx, 2, sz + 9.05);
  for (const s of [-1, 1]) { box(sc, 4, 0.5, 0.7, '#8b6a45', sx + s * 4, 0.25, sz + 13); }

  // ── Работилницата на Йосиф ──
  const [jx, jz] = NAZ.workshop;
  house(engine, jx - 3, jz - 1, 7, 7, 4.2, r, 'e');
  const wood = mat('#8b6a45'), dk = mat('#5a3b1f');
  for (const [x, z] of [[jx + 1.5, jz - 3.5], [jx + 6.5, jz - 3.5], [jx + 1.5, jz + 3.5], [jx + 6.5, jz + 3.5]]) box(sc, 0.25, 3, 0.25, dk, x, 1.5, z);
  box(sc, 5.6, 0.2, 7.6, '#9a7a4a', jx + 4, 3.05, jz);                    // навес
  box(sc, 2.6, 0.9, 1, wood, jx + 4, 0.45, jz);                           // тезгях
  engine.addCollider(jx + 4, jz, 2.6, 1);
  for (let i = 0; i < 4; i++) box(sc, 3, 0.08, 0.35, '#c8a46a', jx + 4, 0.95 + i * 0.09, jz - 0.1);  // дъски
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 3, 7), mat('#7a5a38'));
    l.rotation.z = Math.PI / 2; l.position.set(jx + 4, 0.22 + (i > 2 ? 0.38 : 0), jz + 2.5 + (i % 3) * 0.42 - (i > 2 ? 0.2 : 0)); l.castShadow = true; sc.add(l);
  }
  engine.addCollider(jx + 4, jz + 2.9, 3, 1.4);
  // рало и колело, направени от Йосиф
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 5, 12), dk);
  wheel.position.set(jx + 6.2, 0.62, jz - 2.6); wheel.rotation.y = 1.2; sc.add(wheel);
  box(sc, 0.15, 0.15, 2.2, wood, jx + 2.2, 0.6, jz - 2.4).rotation.x = 0.4;

  // ── Домът на Мария ──
  const [mx, mz] = NAZ.mary;
  house(engine, mx + 4, mz - 4, 7, 6, 4, r, 's');
  // двор с ниска ограда (входът е от запад)
  const cw = '#cdb68e';
  box(sc, 0.5, 1.2, 6, cw, mx - 6, 0.6, mz + 5);
  engine.addCollider(mx - 6, mz + 5, 0.5, 6);
  box(sc, 14, 1.2, 0.5, cw, mx + 1, 0.6, mz + 8); engine.addCollider(mx + 1, mz + 8, 14, 0.5);
  box(sc, 0.5, 1.2, 9, cw, mx + 8, 0.6, mz + 3.5); engine.addCollider(mx + 8, mz + 3.5, 0.5, 9);
  const ol = makeOlive(1.1); ol.position.set(mx + 5, 0, mz + 5); sc.add(ol); engine.addCollider(mx + 5, mz + 5, 0.6, 0.6);
  // стан за тъкане
  for (const s of [-1, 1]) box(sc, 0.12, 2, 0.12, dk, mx - 2 + s * 0.8, 1, mz + 1);
  box(sc, 1.8, 0.12, 0.12, dk, mx - 2, 2, mz + 1);
  box(sc, 1.5, 1.6, 0.03, mat('#c75b4a'), mx - 2, 1.1, mz + 1);
  engine.addCollider(mx - 2, mz + 1, 2, 0.4);
  // стълба към покрива
  const lad = box(sc, 0.6, 4.6, 0.1, dk, mx + 0.2, 2.1, mz - 0.6); lad.rotation.x = -0.25;

  // ── Маслобойната ──
  const [px, pz] = NAZ.press;
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2, 0.8, 14), stone);
  basin.position.set(px, 0.4, pz); sc.add(basin);
  const mill = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.5, 12), mat('#a89878'));
  mill.rotation.z = Math.PI / 2; mill.position.set(px + 0.7, 1.25, pz); sc.add(mill);
  box(sc, 4.5, 0.2, 0.2, wood, px + 1, 1.25, pz);
  engine.addCollider(px, pz, 4, 4);
  engine.updaters.push((dt, t) => { mill.parent && (mill.position.x = px + Math.cos(t * 0.3) * 0.7, mill.position.z = pz + Math.sin(t * 0.3) * 0.7, mill.rotation.y = -t * 0.3); });

  // ── Къщи ──
  for (let gx = -54; gx <= 54; gx += 8.2) {
    for (let gz = -60; gz <= 64; gz += 8.2) {
      const x = gx + (r() - 0.5) * 2.4, z = gz + (r() - 0.5) * 2.4;
      const d0 = Math.hypot(x * 0.9, z);
      if (d0 > 58 || r() < 0.3) continue;
      const w = 4.6 + r() * 2.4, d = 4.6 + r() * 2.4, h = 3 + r() * 1.6;
      if (inOpen(x, z, w + 1.5, d + 1.5)) continue;
      const face = Math.abs(x) < 12 ? (x < 0 ? 'e' : 'w') : (z < 5 ? 's' : 'n');
      house(engine, x, z, w, d, h, r, face);
    }
  }

  // ── Маслинова горичка (запад) и лозе (изток) ──
  for (let i = 0; i < 26; i++) {
    const x = -62 - r() * 26, z = -40 + r() * 70;
    const o = makeOlive(0.9 + r() * 0.5); o.position.set(x, 0, z); sc.add(o); engine.addCollider(x, z, 0.6, 0.6);
  }
  const vine = mat('#6f8a3a');
  for (let row = 0; row < 7; row++) {
    const z = 10 + row * 4;
    box(sc, 0.08, 1.4, 0.08, dk, 62, 0.7, z); box(sc, 0.08, 1.4, 0.08, dk, 82, 0.7, z);
    box(sc, 20, 0.04, 0.04, dk, 72, 1.35, z);
    for (let k = 0; k < 10; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), vine); b.position.set(63 + k * 2, 0.9, z); b.scale.y = 0.8; sc.add(b); }
    engine.addCollider(72, z, 20, 0.6);
  }
  // тераси на хълмовете
  for (let i = 0; i < 6; i++) { box(sc, 50, 0.9, 0.8, '#b8a27a', 0, 0.45, -70 - i * 5); }
  engine.addBox(-25, 25, -72, -70);

  // ── Кошарата ──
  const [kx, kz] = NAZ.pen;
  for (const [x, z, w, d] of [[kx, kz - 6, 14, 0.5], [kx, kz + 6, 14, 0.5], [kx + 7, kz, 0.5, 12], [kx - 7, kz + 3.5, 0.5, 5]]) { box(sc, w, 1, d, '#a89070', x, 0.5, z); engine.addCollider(x, z, w, d); }
  const sheep = [];
  for (let i = 0; i < 9; i++) {
    const s = makeSheep(); s.position.set(kx - 4 + r() * 9, 0, kz - 4 + r() * 8); s.rotation.y = r() * 6; sc.add(s); sheep.push(s);
  }
  engine.updaters.push((dt, t) => sheep.forEach((s, i) => { s.rotation.y += Math.sin(t * 0.3 + i) * dt * 0.3; s.children[1].position.y = 0.72 + Math.max(0, Math.sin(t * 0.7 + i * 2)) * 0.1 - 0.05; }));

  // палми и дървета из селото
  for (const [x, z] of [[8, 26], [-8, 34], [12, 12], [-14, -18], [36, -26], [-40, 10]]) { const p = makePalm(5 + r() * 2); p.position.set(x, 0, z); sc.add(p); engine.addCollider(x, z, 0.6, 0.6); }

  // ── Хълмовете на Галилея ──
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    const h = new THREE.Mesh(new THREE.SphereGeometry(60 + r() * 40, 12, 8), mat(i % 2 ? '#9a9a62' : '#a8a06c'));
    h.scale.y = 0.45; h.position.set(Math.cos(a) * 190, -8, Math.sin(a) * 190); sc.add(h);
  }
  for (let i = 0; i < 60; i++) {
    const a = r() * Math.PI * 2, d = 100 + r() * 50;
    const o = makeOlive(0.7 + r() * 0.6); o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    if (Math.abs(o.position.x) < 10 && o.position.z > 60) continue;
    sc.add(o);
  }

  // кервана при входа на селото
  const c1 = makeCamel(); c1.position.set(10, 0, 68); c1.rotation.y = 0.5; sc.add(c1); engine.addCollider(10, 68, 1.6, 2.4);
  const c2 = makeCamel(); c2.position.set(13, 0, 63); c2.rotation.y = -0.2; sc.add(c2); engine.addCollider(13, 63, 1.6, 2.4);
  engine.addBox(-150, 150, 128, 130); engine.addBox(-150, 150, -130, -128);
  engine.addBox(128, 130, -150, 150); engine.addBox(-130, -128, -150, 150);

  return {
    spawn: { x: 0, z: 84, yaw: 0 },
    lines: [
      'Шалом! Отдалеч ли идеш?', 'Тук всички се познаваме. Ти си нов, нали?', 'Дано маслините тази година дадат много масло.',
      'В събота ще чуеш как се чете Писанието в синагогата.', 'Изворът никога не пресъхва. Слава на Бога!', 'Внимавай с козите на стария Йоаш, бодат!',
      'Йосиф дърводелецът ми направи нова врата. Здрава като скала!', 'Галилея е малка, но е най-зелената земя в Израил.'
    ],
    paths: [
      [[0, 70], [0, 34], [-6, 30], [0, 26], [0, 5], [0, -22], [0, 5], [0, 26]],
      [[-40, 5], [0, 5], [40, 5], [0, 5]],
      [[0, 26], [4, 24], [0, 5], [-12, 5], [0, 5]],
      [[10, 5], [12, -6], [10, 5], [30, 5]],
      [[-10, 5], [-14, 0], [-10, 5], [-30, 5]],
      [[0, 60], [20, 52], [20, 40], [0, 40]]
    ]
  };
}
