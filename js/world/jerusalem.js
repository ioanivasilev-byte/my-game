// Йерусалим: стени, Южната порта, пазарът, Храмът, дворецът на Ирод, къпалнята.
import * as THREE from 'three';
import { makeCave, timeOfDay, lumpGeo, sky, daylight, groundPlane, box, house, wall, rng, room } from './common.js';
import { mat, makeCamel, makePalm, makeOlive } from '../models.js';

export const JERUSALEM = {
  // зони, в които не се строят къщи: улици, площади, Храмът
  open: [
    [-7, 7, -20, 66],      // главната улица (пазарът)
    [-70, 70, 5, 13],      // напречната улица
    [-34, -27, -20, 66],   // западна уличка
    [27, 34, -20, 66],     // източна уличка
    [-70, 70, -20, -3],    // площадът пред Храма
    [38, 62, 18, 42],      // къпалнята
    [-48, 48, -82, -16],   // Храмовият двор
    [8, 18.5, 35, 45],     // пекарната
    [-18.5, -8, 25, 35],   // грънчарницата
    [11, 25.5, 13.5, 25.5], // странноприемницата
    [-66, -38, 20, 38],    // Горницата
    [-66, -38, 41, 62]     // дворът на първосвещеника
  ],
  upper: [-52, 29], caiaphas: [-52, 51], pilate: [-40, -3], golgotha: [-104, 8], tomb: [-106, 38], gethsemane: [104, -20], westGate: [-72, 9]
};

function inOpen(x, z, w, d) {
  return JERUSALEM.open.some(([a, b, c, e]) => x + w / 2 > a && x - w / 2 < b && z + d / 2 > c && z - d / 2 < e);
}

function columnRow(engine, x1, z1, x2, z2, n, h, color = '#efe6d2') {
  const sc = engine.scene;
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0.5 : i / (n - 1);
    const x = x1 + (x2 - x1) * f, z = z1 + (z2 - z1) * f;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, h, 10), mat(color));
    c.position.set(x, h / 2, z); c.castShadow = true; c.receiveShadow = true;
    sc.add(c);
    box(sc, 1.2, 0.4, 1.2, color, x, h + 0.2, z);
    engine.addCollider(x, z, 0.9, 0.9);
  }
}

export function buildJerusalem(engine, opts = {}) {
  const sc = engine.scene;
  const r = rng(2024);
  if (['night', 'dark', 'dawn'].includes(opts.time)) timeOfDay(sc, opts.time, 0.0042);
  else if (opts.time === 'evening') {
    sky(sc, { top: '#34407e', horizon: '#f2a066', fog: 0.0048 });
    daylight(sc, { dir: [-90, 35, 20], sun: '#ffb27a', intensity: 1.9, amb: '#9a96c0', ground: '#7a5a3a' });
  } else {
    sky(sc, { top: '#3f7fc4', horizon: '#f4dcb2', fog: 0.0042 });
    daylight(sc, { dir: [70, 110, 50] });
  }
  groundPlane(sc, 700, '#c9ad7c');

  // калдъръм по главната улица и площада
  const paveM = mat('#d6c39c');
  const pave = (x, z, w, d) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paveM); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.02, z); p.receiveShadow = true; sc.add(p); };
  pave(0, 22, 14, 86); pave(0, -11, 140, 16); pave(0, 9, 140, 8);

  // ── Градски стени ──
  const W = '#c8ad7e';
  wall(engine, -72, 64, -6, 64, 8, 2.4, W);
  wall(engine, 6, 64, 72, 64, 8, 2.4, W);
  wall(engine, -72, -82, 72, -82, 8, 2.4, W);
  wall(engine, -72, -82, -72, 3, 8, 2.4, W);   // западната стена с портата (към Голгота)
  wall(engine, -72, 15, -72, 64, 8, 2.4, W);
  for (const z of [0, 18]) { box(sc, 5, 11, 5, '#bfa271', -72, 5.5, z); engine.addCollider(-72, z, 5, 5); }
  box(sc, 3, 3, 12, '#bfa271', -72, 9.5, 9);
  wall(engine, 72, -82, 72, 64, 8, 2.4, W);
  // кули на Южната порта
  for (const s of [-1, 1]) {
    box(sc, 5, 11, 5, '#bfa271', s * 7.5, 5.5, 64);
    engine.addCollider(s * 7.5, 64, 5, 5);
  }
  box(sc, 10, 3, 3, '#bfa271', 0, 9.5, 64);   // арка над портата
  for (const [x, z] of [[-72, 64], [72, 64], [-72, -82], [72, -82]]) { box(sc, 6, 11, 6, '#bfa271', x, 5.5, z); }

  // ── Къщи ──
  for (let gx = -66; gx <= 66; gx += 8.5) {
    for (let gz = -13; gz <= 60; gz += 8.5) {
      const w = 5 + r() * 2.6, d = 5 + r() * 2.6, h = 3.4 + r() * 3.2;
      const x = gx + (r() - 0.5) * 1.2, z = gz + (r() - 0.5) * 1.2;
      if (inOpen(x, z, w + 1, d + 1)) continue;
      if (Math.abs(x) > 68 || z > 61) continue;
      const face = Math.abs(x) < 14 ? (x < 0 ? 'e' : 'w') : (z < 9 ? 's' : 'n');
      house(engine, x, z, w, d, h, r, face);
    }
  }
  // къщи източно от Храма
  for (let gz = -76; gz <= -24; gz += 8.5) for (const gx of [55, 64]) house(engine, gx, gz, 6.5, 6.5, 4 + r() * 2.5, r, 'w');

  // ── Сгради, в които се влиза ──
  buildInteriors(engine);

  // ── Пазарни сергии по главната улица ──
  const awn = ['#a8432f', '#2f6f8f', '#c7952f', '#6f8a3a', '#7a4a7e', '#b5652a'];
  const goods = ['#7b4a8c', '#c98a2f', '#5c8a3a', '#b33a2a', '#d8b26a', '#8a5a2b'];
  let k = 0;
  for (let z = 16; z <= 56; z += 6) {
    for (const s of [-1, 1]) {
      if (r() < 0.18) continue;
      const x = s * 5.6;
      box(sc, 1.6, 0.9, 3.2, '#8b6a45', x, 0.45, z);
      // стоки
      for (let i = 0; i < 3; i++) {
        const g = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 4), mat(goods[(k + i) % goods.length]));
        g.position.set(x, 1.05, z - 1 + i); g.scale.y = 0.6; sc.add(g);
      }
      for (const dz of [-1.5, 1.5]) box(sc, 0.1, 2.6, 0.1, '#5a3b1f', x + s * 0.7, 1.3, z + dz);
      const a = box(sc, 2.2, 0.06, 3.6, awn[k++ % awn.length], x + s * 0.2, 2.65, z);
      a.rotation.z = s * 0.2;
      engine.addCollider(x, z, 1.6, 3.2);
    }
  }
  // кошници и делви
  for (let i = 0; i < 22; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (6.8 + r() * 0.4), z = 15 + r() * 42;
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.7, 7), mat(r() < 0.5 ? '#b0683a' : '#c99a62'));
    j.position.set(x, 0.35, z); j.castShadow = true; sc.add(j);
  }

  // ── Храмът ──
  const marble = '#f1ead9', gold = mat('#e2b547', { emissive: '#5a3a00', emissiveIntensity: 0.25 });
  // стени на двора
  wall(engine, -48, -18, -6, -18, 6, 1.6, '#e4d6b8');
  wall(engine, 6, -18, 48, -18, 6, 1.6, '#e4d6b8');
  wall(engine, -48, -82, -48, -18, 6, 1.6, '#e4d6b8');
  wall(engine, 48, -82, 48, -18, 6, 1.6, '#e4d6b8');
  // Притворът на Соломон (източната колонада) и южната колонада
  columnRow(engine, 41, -76, 41, -24, 12, 6.5);
  box(sc, 8, 0.6, 56, '#e9dfc6', 44.5, 6.8, -50);
  columnRow(engine, -40, -24, -10, -24, 7, 6.5);
  columnRow(engine, 10, -24, 40, -24, 7, 6.5);
  box(sc, 88, 0.6, 7, '#e9dfc6', 0, 6.8, -21);
  // вътрешен двор с ниска ограда
  for (const [x, z, w, d] of [[2, -68, 44, 1], [2, -32, 44, 1], [-20, -50, 1, 37]]) { box(sc, w, 1.4, d, '#e9dfc6', x, 0.7, z); engine.addCollider(x, z, w, d); }
  box(sc, 1, 1.4, 14, '#e9dfc6', 24, 0.7, -61); engine.addCollider(24, -61, 1, 14);
  box(sc, 1, 1.4, 14, '#e9dfc6', 24, 0.7, -39); engine.addCollider(24, -39, 1, 14);
  // самото Светилище (входът гледа на изток)
  box(sc, 24, 14, 12, marble, -4, 7, -50);
  box(sc, 5, 19, 22, marble, 10.5, 9.5, -50);
  engine.addCollider(-4, -50, 24, 12); engine.addCollider(10.5, -50, 5, 22);
  const tr = box(sc, 5.4, 0.8, 22.4, gold, 10.5, 19.2, -50); tr.castShadow = false;
  box(sc, 24.4, 0.6, 12.4, gold, -4, 14.3, -50);
  box(sc, 0.3, 9, 5, '#2a1a10', 13.1, 4.5, -50);          // голямата врата
  box(sc, 0.32, 1.2, 6, gold, 13.15, 9.5, -50);            // златна лоза над вратата
  // жертвеникът
  box(sc, 6, 2.6, 6, '#d9cdb2', 18, 1.3, -50);
  engine.addCollider(18, -50, 6, 6);
  const fire = new THREE.PointLight('#ff9a3c', 3, 12, 1.5); fire.position.set(18, 3.5, -50); sc.add(fire);
  // скеле: Ирод още преустройва Храма
  const wood = mat('#8b6a45');
  for (let i = 0; i < 5; i++) {
    for (const dz of [0, 1.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 15, 5), wood);
      p.position.set(-14 + i * 4, 7.5, -57.5 - dz); sc.add(p);
    }
    for (let y = 3; y < 15; y += 4) box(sc, 4, 0.1, 1.8, wood, -12 + i * 4, y, -58.3);
  }
  engine.addCollider(-4, -58.3, 21, 2.2);

  // ── Дворецът на Ирод (запад, зад стената на двора) ──
  box(sc, 18, 11, 40, '#d2bd94', -59, 5.5, -50);
  engine.addCollider(-59, -50, 18, 40);
  for (const z of [-72, -50, -28]) { box(sc, 7, 17, 7, '#c4aa7c', -59, 8.5, z); }
  // Кула над площада
  box(sc, 8, 15, 8, '#c4aa7c', -40, 7.5, -10);
  engine.addCollider(-40, -10, 8, 8);
  box(sc, 2.6, 4, 0.3, '#2a1a10', -40, 2, -5.9);

  // ── Къпалнята ──
  const pool = new THREE.Mesh(new THREE.BoxGeometry(14, 0.4, 10), mat('#3f7f9a', { flatShading: false }));
  pool.position.set(50, 0.1, 31); sc.add(pool);
  for (const [x, z, w, d] of [[50, 25.6, 15, 0.8], [50, 36.4, 15, 0.8], [42.6, 31, 0.8, 10], [57.4, 31, 0.8, 10]]) box(sc, w, 0.6, d, '#d6c39c', x, 0.3, z);
  engine.addCollider(50, 31, 15.6, 11.6);
  columnRow(engine, 41, 21, 59, 21, 5, 4.5);

  // ── Растителност ──
  for (const [x, z] of [[-10, -6], [10, -6], [60, 22], [40, 40], [-24, 9], [24, 9], [-60, 9], [9.5, 58], [-9.5, 58]]) {
    const p = makePalm(5 + r() * 2); p.position.set(x, 0, z); sc.add(p); engine.addCollider(x, z, 0.6, 0.6);
  }
  // Маслинени дървета и хълмове извън стените
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 90 + r() * 70;
    const o = makeOlive(0.8 + r() * 0.7); o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d + (a > 0.3 && a < 2.8 ? 20 : 0));
    if (Math.abs(o.position.x) < 14 && o.position.z > 64) continue; // пътят към портата
    if ([JERUSALEM.golgotha, JERUSALEM.tomb, JERUSALEM.westGate].some(([x, z]) => Math.hypot(o.position.x - x, o.position.z - z) < 16) || (o.position.x < -70 && Math.abs(o.position.z - 9) < 6)) continue;
    sc.add(o);
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    const h = new THREE.Mesh(new THREE.SphereGeometry(70 + r() * 40, 12, 8), mat(i % 2 ? '#b89c6a' : '#a99064'));
    h.scale.y = 0.28; h.position.set(Math.cos(a) * 300, -6, Math.sin(a) * 300); sc.add(h);
  }

  // ── Кервана пред портата ──
  const c1 = makeCamel(); c1.position.set(10, 0, 74); c1.rotation.y = 0.4; sc.add(c1); engine.addCollider(10, 74, 1.6, 2.4);
  const c2 = makeCamel(); c2.position.set(14, 0, 70); c2.rotation.y = -0.3; sc.add(c2); engine.addCollider(14, 70, 1.6, 2.4);
  // палатка
  const tent = new THREE.Mesh(new THREE.ConeGeometry(3, 3, 4), mat('#6e4b2e'));
  tent.position.set(-10, 1.5, 74); tent.rotation.y = Math.PI / 4; tent.castShadow = true; sc.add(tent);
  engine.addCollider(-10, 74, 4, 4);
  // огнище
  const emb = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.2, 8), mat('#3a2a1c'));
  emb.position.set(-4, 0.1, 76); sc.add(emb);
  const fl = new THREE.PointLight('#ff8a30', 2, 8); fl.position.set(-4, 1, 76); sc.add(fl);
  engine.updaters.push((dt, t) => { fl.intensity = 1.6 + Math.sin(t * 13) * 0.3 + Math.sin(t * 7) * 0.2; });

  const refs = buildPassion(engine, opts);

  // граница на света
  engine.addBox(-200, 200, 150, 152); engine.addBox(-200, 200, -152, -150);
  engine.addBox(150, 152, -200, 200); engine.addBox(-152, -150, -200, 200);

  // пътеки, по които се разхождат жителите
  return {
    spawn: { x: 0, z: 84, yaw: 0 },
    paths: [
      [[0, 60], [0, 14], [0, -8], [-20, -10], [0, -8], [0, 14]],
      [[-2, 52], [2, 20], [0, 9], [-30, 9], [-60, 9], [-30, 9], [0, 9], [2, 20]],
      [[-30, -10], [30, -10], [30, 9], [55, 9], [30, 9], [30, -10]],
      [[0, -14], [0, -26], [25, -28], [30, -60], [25, -28], [0, -26]],
      [[-8, -28], [-30, -30], [-35, -70], [-30, -30]],
      [[30, 9], [45, 18], [56, 18], [45, 18]],
      [[0, 80], [0, 66], [0, 40], [0, 66]]
    ],
    refs
  };
}

function buildInteriors(engine) {
  const sc = engine.scene;
  const wood = mat('#7a5232'), dk = mat('#4a3423');
  // Пекарната на Барух
  room(engine, { x: 13.5, z: 40, w: 8, d: 8, door: 'w', doorPos: 3, color: '#e2cfa6' });
  const oven = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#b0683a'));
  oven.position.set(15.8, 0, 37.8); oven.castShadow = true; sc.add(oven);
  box(sc, 0.7, 0.5, 0.1, new THREE.MeshBasicMaterial({ color: '#ff8a30' }), 15.8, 0.35, 39.05, { cast: false });
  const glow = new THREE.PointLight('#ff8a30', 2.5, 7, 1.5); glow.position.set(15.8, 0.8, 39.6); sc.add(glow);
  engine.updaters.push((dt, t) => { glow.intensity = 2.2 + Math.sin(t * 9) * 0.4; });
  engine.addCollider(15.8, 37.8, 2.6, 2.6);
  box(sc, 2.4, 0.9, 1, wood, 12, 0.45, 37); engine.addCollider(12, 37, 2.4, 1);       // корито за месене
  box(sc, 2.2, 0.15, 0.8, '#f0e6d2', 12, 0.95, 37);                                     // тесто
  for (let i = 0; i < 3; i++) box(sc, 3, 0.08, 0.5, wood, 16.7, 0.8 + i * 0.6, 43.4);  // рафтове
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), mat('#d9a45a')); b.scale.y = 0.45; b.position.set(15.5 + (i % 3) * 0.8, 0.92 + Math.floor(i / 3) * 0.6, 43.4); sc.add(b); }
  engine.addCollider(16.7, 43.4, 3, 0.6);
  for (let i = 0; i < 3; i++) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.7, 7), mat('#e6d8b8')); sk.position.set(10.3, 0.35, 42.5 - i * 0.8); sc.add(sk); }
  engine.addCollider(10.3, 41.7, 0.8, 2.4);

  // Грънчарницата
  room(engine, { x: -13.5, z: 30, w: 8, d: 8, door: 'e', doorPos: 1, color: '#d6bf94' });
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 14), mat('#8a6a45'));
  wheel.position.set(-14.5, 0.75, 27.8); sc.add(wheel);
  box(sc, 0.2, 0.7, 0.2, dk, -14.5, 0.35, 27.8);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.4, 10), mat('#a8603a')); pot.position.set(-14.5, 1, 27.8); sc.add(pot);
  engine.updaters.push((dt, t) => { wheel.rotation.y = t * 3; pot.rotation.y = t * 3; });
  engine.addCollider(-14.5, 27.8, 1.2, 1.2);
  const kiln = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 1.8, 10), mat('#8f5a38')); kiln.position.set(-15.8, 0.9, 32.5); kiln.castShadow = true; sc.add(kiln);
  engine.addCollider(-15.8, 32.5, 2.2, 2.2);
  for (let i = 0; i < 2; i++) box(sc, 0.5, 0.08, 3, wood, -17.1, 0.9 + i * 0.7, 29);
  for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.35, 8), mat(i % 2 ? '#b0683a' : '#c99a62')); p.position.set(-17.1, 1.12 + Math.floor(i / 4) * 0.7, 27.9 + (i % 4) * 0.75); sc.add(p); }
  engine.addCollider(-17.1, 29, 0.6, 3);
  const clay = new THREE.Mesh(new THREE.SphereGeometry(0.6, 7, 5), mat('#8a5a3a')); clay.scale.y = 0.5; clay.position.set(-11, 0.2, 27.2); sc.add(clay);

  // Странноприемницата на Гад
  room(engine, { x: 18.25, z: 19.5, w: 12, d: 10, door: 'n', doorPos: 0, color: '#d9c39a', floor: '#a88a5c' });
  for (const [x, z] of [[15, 18], [21.5, 18], [15, 22.5]]) {
    box(sc, 2, 0.75, 1.1, wood, x, 0.38, z); engine.addCollider(x, z, 2, 1.1);
    for (const s of [-1, 1]) box(sc, 1.6, 0.42, 0.35, dk, x, 0.21, z + s * 0.85);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffcc66' })); lamp.position.set(x, 0.85, z); sc.add(lamp);
  }
  // постелки за спане покрай стената
  ['#a8432f', '#2f6f8f', '#c7952f'].forEach((c, i) => box(sc, 0.9, 0.12, 1.8, c, 23.6, 0.08, 19.2 + i * 2, { cast: false }));
  const hearth = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.3, 8), mat('#5a4a3a')); hearth.position.set(23, 0.15, 16.4); sc.add(hearth);
  engine.addCollider(23, 16.4, 1.4, 1.4);
  for (let i = 0; i < 5; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.8, 7), mat('#b0683a')); j.position.set(12.8 + i * 0.6, 0.4, 24); sc.add(j); }
  engine.addCollider(14, 24, 3.2, 0.6);
}

// Местата от Страстната седмица: Горницата, дворът на Каиафа, мястото на Пилат,
// Голгота, гробът в градината и Гетсиманската градина.
function buildPassion(engine, opts) {
  const sc = engine.scene, r = rng(33), wood = mat('#6b4a2e', { tex: 'wood' });
  const lamp = (x, y, z, i = 1.6, d = 7) => { const l = new THREE.PointLight('#ffb862', i, d, 1.5); l.position.set(x, y, z); sc.add(l); const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffd27a' })); f.position.set(x, y - 0.25, z); sc.add(f); return l; };
  // ── Горницата: голяма постлана стая ──
  const [ux, uz] = JERUSALEM.upper;
  room(engine, { x: ux, z: uz, w: 14, d: 10, h: 3.8, door: 'e', doorPos: 3, color: '#e2cfa6', floor: '#a88a5c' });
  // ниска маса във формата на П и възглавници около нея
  box(sc, 7, 0.4, 1.2, wood, ux - 0.5, 0.2, uz - 2.4); box(sc, 1.2, 0.4, 4.6, wood, ux - 3.5, 0.2, uz); box(sc, 1.2, 0.4, 4.6, wood, ux + 2.5, 0.2, uz);
  for (const [x, z, w, d] of [[ux - 0.5, uz - 2.4, 7, 1.2], [ux - 3.5, uz, 1.2, 4.6], [ux + 2.5, uz, 1.2, 4.6]]) engine.addCollider(x, z, w, d);
  const cush = ['#8a2a2a', '#2f5a6a', '#7a5a2a', '#5a3a6a'];
  for (let i = 0; i < 13; i++) { const a = i / 12; const [x, z] = a < 0.33 ? [ux - 3.8 + a * 3 * 6.6, uz - 3.5] : a < 0.66 ? [ux - 4.6, uz - 2 + (a - 0.33) * 3 * 4] : [ux + 3.6, uz - 2 + (a - 0.66) * 3 * 4]; box(sc, 0.8, 0.2, 0.8, cush[i % 4], x, 0.1, z, { cast: false }); }
  const breadM = mat('#d9a45a'), wineM = mat('#5a1020', { roughness: 0.3 });
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), breadM); b.position.set(ux - 3 + i * 1.3, 0.43, uz - 2.4); sc.add(b); }
  const cup = new THREE.Group(); cup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.1, 10), mat('#b0683a'))); const wn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 10), wineM); wn.position.y = 0.04; cup.add(wn); cup.position.set(ux - 0.5, 0.46, uz - 2.2); sc.add(cup);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.2, 14), mat('#a8603a')); basin.position.set(ux + 5.5, 0.1, uz + 3.2); sc.add(basin);
  for (const [x, z] of [[ux - 4, uz - 3], [ux + 3, uz - 3], [ux - 0.5, uz + 1]]) lamp(x, 2.4, z, opts.time === 'night' ? 2.2 : 0.8);
  // ── Дворът на Каиафа: открит двор с огън, стълби към залата ──
  const [cx, cz] = JERUSALEM.caiaphas;
  wall(engine, cx - 13, cz - 9, cx + 13, cz - 9, 4, 0.6, '#d2bd94'); wall(engine, cx - 13, cz + 9, cx - 2, cz + 9, 4, 0.6, '#d2bd94'); wall(engine, cx + 2, cz + 9, cx + 13, cz + 9, 4, 0.6, '#d2bd94');
  wall(engine, cx - 13, cz - 9, cx - 13, cz + 9, 4, 0.6, '#d2bd94'); wall(engine, cx + 13, cz - 9, cx + 13, cz + 9, 4, 0.6, '#d2bd94');
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(26, 18), mat('#cbb68c', { tex: 'stone' })); yard.rotation.x = -Math.PI / 2; yard.position.set(cx, 0.03, cz); sc.add(yard);
  for (let i = 0; i < 4; i++) box(sc, 8, 0.3, 1, '#d6c39c', cx, 0.15 + i * 0.3, cz - 7.8 + i * 0.6);
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.4, 0.6, 10), mat('#3a2e26')); brazier.position.set(cx + 4, 0.3, cz + 2); sc.add(brazier); engine.addCollider(cx + 4, cz + 2, 1.2, 1.2);
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 10), new THREE.MeshBasicMaterial({ color: '#ff6a20' })); coals.position.set(cx + 4, 0.62, cz + 2); sc.add(coals);
  const fireL = lamp(cx + 4, 1.2, cz + 2, opts.time === 'night' ? 3.5 : 1, 12);
  // ── Пилат: каменна площадка (Гаввата) пред кулата Антония ──
  const [plx, plz] = JERUSALEM.pilate;
  box(sc, 10, 1.1, 4, mat('#d8c8a4', { tex: 'stone' }), plx, 0.55, plz); engine.addCollider(plx, plz, 10, 4);
  for (let i = 0; i < 3; i++) box(sc, 4, 0.35, 0.6, '#d0bf9a', plx, 0.18 + i * 0.35, plz + 2.6 - i * 0.3);
  const seat = new THREE.Group(); seat.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 1), mat('#efe6d2'))); const bk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.2), mat('#efe6d2')); bk.position.set(0, 0.6, -0.45); seat.add(bk); seat.position.set(plx, 1.4, plz - 0.6); sc.add(seat);
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), mat('#8a6a2a')); st.position.set(plx + s * 4.5, 2.6, plz - 1.5); sc.add(st); const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), mat('#8a1a1a', { side: THREE.DoubleSide })); fl.position.set(plx + s * 4.5 + 0.45, 3.4, plz - 1.5); sc.add(fl); }
  // ── Голгота: скалист хълм извън западната порта ──
  const [gx, gz] = JERUSALEM.golgotha;
  const hill = new THREE.Mesh(lumpGeo(11, 4.2, 16, 5), mat(opts.time === 'dark' ? '#7a6a58' : '#a89274', { tex: 'stone', flatShading: true })); hill.position.set(gx - 6, 0, gz); sc.add(hill);
  engine.addCollider(gx - 6, gz, 13, 13);
  const crosses = [];
  for (const [dx, dz, k] of [[-6, 0, 1], [-6, -3.6, 0.9], [-6, 3.6, 0.9]]) {
    const c = new THREE.Group(); const v = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.6 * k, 0.24), wood); v.position.y = 2.3 * k; c.add(v);
    const h = new THREE.Mesh(new THREE.BoxGeometry(2.4 * k, 0.24, 0.22), wood); h.position.y = 3.7 * k; c.add(h);
    c.position.set(gx + dx, 4.0, gz + dz); c.rotation.y = Math.PI / 2; c.visible = false; sc.add(c); crosses.push(c);
  }
  // ── Гробът в градината: скален склон, вход и голям кръгъл камък ──
  const [tx, tz] = JERUSALEM.tomb;
  // гробът, изсечен в скалата: вход от изток, тунел и зала с каменна пейка
  const cave = makeCave(engine, tx - 1.55, tz, { yaw: Math.PI / 2, Ro: 6, Ri: 3.1, ky: 0.85, archW: 0.75, archH: 2.05, color: '#b8a07a', light: 0.55, seed: 11 });
  for (const s of [-1, 1]) { const c2 = new THREE.Mesh(lumpGeo(8, 6.5, 14, 8 + s), mat('#b8a07a', { tex: 'stone', flatShading: true })); c2.scale.set(0.8, 1, 1.2); c2.position.set(tx - 9, 0, tz + s * 11); sc.add(c2); engine.addCollider(tx - 9, tz + s * 11, 10, 13); }
  const [bx, bz] = cave.inside(-1.7, 0);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 2.2), mat('#a8926e', { tex: 'stone' })); bench.position.set(bx, 0.35, bz); bench.rotation.y = Math.PI / 2; sc.add(bench);
  const mouth = new THREE.Group();
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.4, 22), mat('#9a8a6e', { tex: 'stone' })); stone.rotation.z = Math.PI / 2; stone.position.set(tx - 1.2, 1.2, tz); stone.castShadow = true; sc.add(stone);
  engine.addCollider(tx - 1.2, tz, 0.6, 2.6); const stoneBox = engine.colliders[engine.colliders.length - 1];
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.5), mat('#f4efe2', { tex: 'cloth' })); shroud.position.set(bx, 0.74, bz); shroud.visible = false; sc.add(shroud);
  for (let i = 0; i < 26; i++) { const x = tx + 2 + r() * 18, z = tz - 12 + r() * 26; if (Math.abs(z - tz) < 3 && x < tx + 8) continue; const o = r() < 0.5 ? makeOlive(0.7 + r() * 0.4) : makePalm(4 + r() * 2); o.position.set(x, 0, z); sc.add(o); }
  const flM = mat('#f0e6f0'), flM2 = mat('#e0c040');
  for (let i = 0; i < 120; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 4), i % 2 ? flM : flM2); f.position.set(tx + 1 + r() * 14, 0.12, tz - 10 + r() * 20); sc.add(f); }
  // ── Гетсимания: маслини и камък за молитва ──
  const [ex, ez] = JERUSALEM.gethsemane;
  for (let i = 0; i < 34; i++) { const a = r() * 6.28, d = 3 + r() * 24; const x = ex + Math.cos(a) * d, z = ez + Math.sin(a) * d; if (Math.hypot(x - ex, z - ez + 6) < 4) continue; const o = makeOlive(0.9 + r() * 0.6); o.position.set(x, 0, z); o.rotation.y = r() * 6; sc.add(o); engine.addCollider(x, z, 0.8, 0.8); }
  const prayRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), mat('#9a9078', { tex: 'stone', flatShading: true })); prayRock.scale.set(1.4, 0.6, 1); prayRock.position.set(ex, 0.3, ez - 6); sc.add(prayRock); engine.addCollider(ex, ez - 6, 2.4, 1.6);
  const press = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.5, 16), mat('#a89a80', { tex: 'stone' })); press.position.set(ex + 8, 0.25, ez + 6); sc.add(press); engine.addCollider(ex + 8, ez + 6, 2.4, 2.4);
  const angel = new THREE.PointLight('#fff2c8', 0, 12, 1); angel.position.set(ex, 4, ez - 6); sc.add(angel);
  // факлите на стражата (запалват се в главата)
  const torches = [];
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight('#ff9040', 0, 9, 1.5); l.position.set(ex - 30, 2, ez + 10); sc.add(l); torches.push(l); }
  engine.updaters.push((dt, t) => { fireL.intensity = (opts.time === 'night' ? 3.5 : 1) + Math.sin(t * 11) * 0.4; for (const l of torches) if (l.intensity > 0) l.intensity = 2 + Math.sin(t * 13 + l.id) * 0.4; });
  return { cup, crosses, stone, stoneBox, mouth, shroud, angel, torches, seat, tombIn: [bx + 1.4, bz] };
}
