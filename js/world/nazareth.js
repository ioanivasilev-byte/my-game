// Назарет: малко селце в хълмовете на Галилея. Изворът, синагогата,
// работилницата на Йосиф, домът на Мария, маслиновата горичка, лозето, кошарата.
import * as THREE from 'three';
import { sky, daylight, groundPlane, box, house, rng, room, clutter } from './common.js';
import { mat, makeOlive, makeSheep, makePalm, makeCamel } from '../models.js';

export const NAZ = {
  well: [0, 30], synagogue: [0, -38], workshop: [-24, -10], mary: [24, -8], press: [-30, -26], pen: [30, 44], home: [-18, 19]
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
  [22, 40, 36, 52],     // кошарата
  [-26, -9, 11, 27]     // къщата на Сусана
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
  clutter(sc, { area: [-90, 90, -90, 110], stones: 700, grass: 1100, avoid: (x, z) => inOpen(x, z, 1.5, 1.5) });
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
  room(engine, { x: sx, z: sz, w: 16, d: 18, h: 6.5, door: 's', doorW: 3, color: '#d9c7a0', floor: '#c9b48a' });
  // каменни пейки покрай стените
  for (const [x, z, w, d] of [[sx - 7.2, sz, 1, 15], [sx + 7.2, sz, 1, 15], [sx - 4.6, sz - 8.2, 4.6, 1], [sx + 4.6, sz - 8.2, 4.6, 1]]) { box(sc, w, 0.5, d, '#bfae8a', x, 0.25, z); engine.addCollider(x, z, w, d); }
  // бема (подиум за четене) и аналой
  box(sc, 3.4, 0.35, 2.4, '#a89070', sx, 0.18, sz + 1);
  box(sc, 0.9, 1.1, 0.6, '#6b4a2b', sx, 0.9, sz + 0.6);
  engine.addCollider(sx, sz + 1, 3.4, 2.4);
  // ковчегът със свитъците
  box(sc, 2.4, 2.2, 0.9, '#7a5232', sx, 1.1, sz - 8.3);
  box(sc, 2.2, 1.8, 0.05, '#a8432f', sx, 1.2, sz - 7.84);
  for (let i = 0; i < 3; i++) { const sr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 8), mat('#f3e6c8')); sr.position.set(sx - 0.6 + i * 0.6, 2.45, sz - 8.3); sc.add(sr); }
  // висящи светилници
  for (const [x, z] of [[sx - 3, sz - 3], [sx + 3, sz - 3], [sx - 3, sz + 4], [sx + 3, sz + 4]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffcc66' })); l.position.set(x, 3.6, z); sc.add(l);
    box(sc, 0.02, 2.7, 0.02, '#3b2a1c', x, 5.0, z, { cast: false });
  }
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 5, 8), mat('#e6d8b8'));
    c.position.set(sx - 5.4 + i * 3.6, 2.5, sz + 10.5); c.castShadow = true; sc.add(c);
    engine.addCollider(sx - 5.4 + i * 3.6, sz + 10.5, 0.8, 0.8);
  }
  box(sc, 14, 0.5, 3.6, '#cbb68c', sx, 5.2, sz + 10.3);
  for (const s of [-1, 1]) { box(sc, 4, 0.5, 0.7, '#8b6a45', sx + s * 4, 0.25, sz + 13); }

  // ── Работилницата на Йосиф ──
  const [jx, jz] = NAZ.workshop;
  room(engine, { x: jx - 3.5, z: jz - 1, w: 7, d: 7, h: 4.2, door: 'e', doorPos: -1.5, color: '#d8c39a' });
  // вътре: тезгях, инструменти, недовършена врата, хомот
  box(sc, 2.4, 0.85, 0.9, '#7a5232', jx - 5.6, 0.43, jz - 3.4); engine.addCollider(jx - 5.6, jz - 3.4, 2.4, 0.9);
  for (let i = 0; i < 5; i++) box(sc, 0.08, 0.5, 0.05, i % 2 ? '#9aa0a6' : '#6b4a2b', jx - 6.6 + i * 0.5, 2, jz - 4.4);
  const door2 = box(sc, 1.2, 2.2, 0.1, '#a07a4a', jx - 6.7, 1.1, jz + 1); door2.rotation.y = 0.2; engine.addCollider(jx - 6.7, jz + 1, 0.4, 1.3);
  const yoke = box(sc, 1.8, 0.14, 0.14, '#8b6a45', jx - 3.5, 0.9, jz + 2); engine.addCollider(jx - 3.5, jz + 2, 1.8, 0.4);
  box(sc, 0.1, 0.9, 0.1, '#6b4a2b', jx - 4.2, 0.45, jz + 2); box(sc, 0.1, 0.9, 0.1, '#6b4a2b', jx - 2.8, 0.45, jz + 2);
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

  // ── Къщата на Сусана: обикновен дом с място за животните и ясли ──
  const [hx, hz] = NAZ.home;
  room(engine, { x: hx, z: hz, w: 9, d: 8, h: 3.6, door: 'n', doorPos: 1.5, color: '#d2bd94', floor: '#a88f62' });
  // долна част: животните и яслите (каменно корито)
  box(sc, 2.2, 0.6, 0.7, '#a89878', hx + 3, 0.3, hz + 3.2); engine.addCollider(hx + 3, hz + 3.2, 2.2, 0.7);
  box(sc, 1.9, 0.08, 0.45, '#c9b46a', hx + 3, 0.62, hz + 3.2, { cast: false });
  const goat = makeSheep(); goat.position.set(hx + 3.2, 0, hz + 1.8); goat.rotation.y = 2.6; goat.scale.setScalar(0.9); sc.add(goat); engine.addCollider(hx + 3.2, hz + 1.8, 0.9, 1.2);
  // горна част: семейството (повдигнат под), стан, ръчна мелница, огнище
  box(sc, 5, 0.25, 7.6, '#b8a07a', hx - 2, 0.12, hz, { cast: false });
  for (const s of [-1, 1]) box(sc, 0.12, 2, 0.12, '#4a3423', hx - 4 + s * 0.8, 1, hz - 3);
  box(sc, 1.8, 0.12, 0.12, '#4a3423', hx - 4, 2, hz - 3);
  box(sc, 1.5, 1.6, 0.03, '#2f6f8f', hx - 4, 1.1, hz - 3);
  engine.addCollider(hx - 4, hz - 3, 2, 0.4);
  const mill1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12), mat('#8a8070')); mill1.position.set(hx - 2.5, 0.33, hz + 2.5); sc.add(mill1);
  const mill2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12), mat('#9a9080')); mill2.position.set(hx - 2.5, 0.48, hz + 2.5); sc.add(mill2);
  box(sc, 0.06, 0.3, 0.06, '#4a3423', hx - 2.2, 0.68, hz + 2.5);
  engine.addCollider(hx - 2.5, hz + 2.5, 1, 1);
  const tabun = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#a8603a')); tabun.position.set(hx - 3.6, 0.2, hz + 0.6); sc.add(tabun);
  engine.addCollider(hx - 3.6, hz + 0.6, 1.4, 1.4);
  ['#a8432f', '#c7952f'].forEach((c, i) => box(sc, 1.8, 0.1, 0.9, c, hx - 2.4, 0.3, hz - 1.2 + i * 1.1, { cast: false }));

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

  // козата за доене, вързана при входа на кошарата
  {
  const mg = makeSheep(); mg.scale.set(0.85, 0.95, 0.85); mg.position.set(kx - 8.6, 0, kz - 2.2); mg.rotation.y = Math.PI / 2; mg.name = 'naz-goat';
  mg.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.55); } });
  for (const sx of [-0.08, 0.08]) { const hr = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 5), mat('#4a3a2a')); hr.position.set(sx, 0.98, 0.55); hr.rotation.x = -0.6; mg.add(hr); }
  sc.add(mg); engine.addCollider(kx - 8.6, kz - 2.2, 0.8, 1.2);
  box(sc, 0.08, 1.0, 0.08, '#5a3b1f', kx - 8.6, 0.5, kz - 3.4);
  }
  // маслини около маслобойната
  for (const [x, z] of [[px - 6, pz + 4], [px - 7, pz - 3], [px + 6, pz - 4]]) { const o = makeOlive(1.3); o.position.set(x, 0, z); sc.add(o); engine.addCollider(x, z, 0.8, 0.8); }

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
