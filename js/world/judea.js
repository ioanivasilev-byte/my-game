// Села и места по пътя: Сихар в Самария (Якововият кладенец), Йерихон (палми, смокинята, портата),
// Витания (домът на Марта и Мария, гробът в скалата) и върхът на високата планина (Преображението).
// opts.place: sychar | jericho | bethany | tabor; opts.time: day | evening | night
import * as THREE from 'three';
import { groundPlane, box, house, rng, room, clutter, timeOfDay, lumpGeo } from './common.js';
import { mat, makePalm, makeOlive, makeSheep, makeDonkey, makeCamel, makeGlow } from '../models.js';

export const JUD = {
  well: [0, 2], gate: [0, 40], tree: [10, 27], martha: [-17, -8], tomb: [-38, -34], road: [0, 70], summit: [0, 0]
};
const OPEN = [[-5, 5, -10, 100], [-12, 12, -10, 12], [-24, -10, -14, -2], [-50, -26, -44, -20], [5, 16, 20, 34], [-60, 60, 34, 46]];
const inOpen = (x, z, w, d) => OPEN.some(([a, b, c, e]) => x + w / 2 > a && x - w / 2 < b && z + d / 2 > c && z - d / 2 < e);

export function buildJudea(engine, opts = {}) {
  const place = opts.place || 'sychar';
  if (place === 'tabor') return buildSummit(engine, opts);
  const sc = engine.scene, r = rng(place.length * 13), time = opts.time || 'day';
  timeOfDay(sc, time, 0.0045);
  const greens = { sychar: '#a8986a', jericho: '#b8a070', bethany: '#a89a6c', cana: '#a09a64' };
  groundPlane(sc, 420, greens[place]);
  clutter(sc, { area: [-110, 110, -110, 110], stones: 1100, grass: 900, avoid: (x, z) => Math.abs(x) < 4 && z > 0 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(6, 110), mat('#a88c5c')); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, 50); road.receiveShadow = true; sc.add(road);
  const sq = new THREE.Mesh(new THREE.CircleGeometry(12, 24), mat('#c2a878', { tex: 'stone' })); sq.rotation.x = -Math.PI / 2; sq.position.set(0, 0.025, 0); sq.receiveShadow = true; sc.add(sq);

  // кладенецът (Якововият в Сихар е дълбок над 30 м)
  const [wx, wz] = JUD.well;
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.9, 16, 1, true), mat('#b8a280', { tex: 'stone', side: THREE.DoubleSide })); well.position.set(wx, 0.45, wz); well.castShadow = true; sc.add(well);
  const lid = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 16), mat('#a89070', { tex: 'stone' })); lid.rotation.x = -Math.PI / 2; lid.position.set(wx, 0.91, wz); sc.add(lid);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), mat('#0c1418')); hole.rotation.x = -Math.PI / 2; hole.position.set(wx, 0.5, wz); sc.add(hole);
  for (const s of [-1, 1]) box(sc, 0.15, 2.2, 0.15, '#5a4030', wx + s * 1.25, 1.1, wz);
  box(sc, 2.7, 0.14, 0.14, '#5a4030', wx, 2.15, wz);
  engine.addCollider(wx, wz, 2.6, 2.6);
  for (let i = 0; i < 3; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.65, 8), mat('#b0683a')); j.position.set(wx + 2 + i * 0.6, 0.33, wz + 1.6); sc.add(j); }

  // къщите на селото
  for (let gx = -70; gx <= 70; gx += 8.5) for (let gz = -60; gz <= 34; gz += 8.5) {
    const w = 5 + r() * 2.4, d = 5 + r() * 2.4, h = 3 + r() * 2.2;
    const x = gx + (r() - 0.5) * 1.4, z = gz + (r() - 0.5) * 1.4;
    if (inOpen(x, z, w + 1, d + 1) || Math.hypot(x, z) > 64 || r() < 0.25) continue;
    house(engine, x, z, w, d, h, r, Math.abs(x) < 10 ? (x < 0 ? 'e' : 'w') : (z < 0 ? 's' : 'n'));
  }

  const refs = { well };
  if (place === 'sychar') {
    // планината Гаризим и Гевал от двете страни на долината
    for (const [x, z, k] of [[-120, -150, 1.6], [130, -140, 1.4]]) { const m = new THREE.Mesh(lumpGeo(70, 55, 20, x), mat('#8a8458', { flatShading: true })); m.scale.set(k, 1, 1); m.position.set(x, -1, z); sc.add(m); }
    for (let i = 0; i < 30; i++) { const o = makeOlive(0.8 + r() * 0.6); const a = r() * 6.28, d = 70 + r() * 50; o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); sc.add(o); }
    for (let i = 0; i < 8; i++) { const s = makeSheep(); s.position.set(30 + r() * 12, 0, 60 + r() * 10); s.rotation.y = r() * 6; sc.add(s); }
    // нивите „побелели за жетва“ (Йоан 4:35)
    const field = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), mat('#d9c07a', { tex: 'cloth' })); field.rotation.x = -Math.PI / 2; field.position.set(-45, 0.03, 70); sc.add(field);
    const ears = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 0.8, 4), mat('#e0c878'), 1600), m4 = new THREE.Matrix4();
    for (let i = 0; i < 1600; i++) { m4.makeTranslation(-75 + r() * 60, 0.4, 50 + r() * 40); ears.setMatrixAt(i, m4); } sc.add(ears);
  }
  if (place === 'jericho') {
    // градът на палмите: оазис, порта, смокинята на Закхей
    for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = 14 + r() * 90; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (inOpen(x, z, 2, 2) || Math.abs(x) < 6) continue; const p = makePalm(6 + r() * 4); p.position.set(x, 0, z); sc.add(p); if (d < 60) engine.addCollider(x, z, 0.6, 0.6); }
    const [gx, gz] = JUD.gate;
    for (const s of [-1, 1]) { box(sc, 5, 9, 5, mat('#c8ad7e', { tex: 'stone' }), gx + s * 6, 4.5, gz); engine.addCollider(gx + s * 6, gz, 5, 5); box(sc, 40, 6, 2, mat('#c8ad7e', { tex: 'stone' }), gx + s * 28.5, 3, gz); engine.addCollider(gx + s * 28.5, gz, 40, 2); }
    box(sc, 7, 2, 3, '#bfa271', gx, 8, gz);
    // смокинята (черничева смокиня): ниско, широко дърво, по което се катери
    const [tx, tz] = JUD.tree, tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 3.2, 10), mat('#6a5a44', { tex: 'wood' })); trunk.position.y = 1.6; tree.add(trunk);
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 3, 7), mat('#6a5a44', { tex: 'wood' })); b.position.set(Math.cos(i * 1.3) * 1, 3.6, Math.sin(i * 1.3) * 1); b.rotation.set(Math.sin(i * 1.3) * 0.7, 0, -Math.cos(i * 1.3) * 0.7); tree.add(b); }
    for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(1.8 + r(), 9, 7), mat(i % 2 ? '#4f6a34' : '#5d7a3c')); c.position.set(Math.cos(i * 0.7) * 2.4, 4.6 + r() * 1.2, Math.sin(i * 0.7) * 2.4); c.scale.y = 0.7; c.castShadow = true; tree.add(c); }
    tree.position.set(tx, 0, tz); sc.add(tree); engine.addCollider(tx, tz, 1.4, 1.4);
    for (let i = 0; i < 3; i++) { const c = makeCamel(); c.position.set(-14 + i * 3, 0, 58 + i); c.rotation.y = 0.3; sc.add(c); engine.addCollider(-14 + i * 3, 58 + i, 1.6, 2.4); }
    // Мъртво море и планините на Моав на хоризонта
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(lumpGeo(60, 30 + r() * 15, 14, i), mat('#a88a68', { flatShading: true })); m.scale.set(1.6, 1, 1); m.position.set(200 + r() * 40, -2, -200 + i * 55); sc.add(m); }
    refs.tree = tree;
  }
  if (place === 'bethany') {
    // домът на Марта, Мария и Лазар
    const [hx, hz] = JUD.martha;
    room(engine, { x: hx, z: hz, w: 9, d: 7, door: 'e', doorPos: 1, color: '#dcc59a', light: '#ffcc88' });
    box(sc, 2.2, 0.45, 1.1, '#7a5232', hx - 1, 0.22, hz - 1); engine.addCollider(hx - 1, hz - 1, 2.2, 1.1);
    for (const [x, z] of [[hx - 3.2, hz + 1.8], [hx - 3.2, hz - 2.4]]) box(sc, 1.8, 0.25, 0.9, '#8a4a3a', x, 0.12, z, { cast: false });
    // гробът: пещера в скалата, затворена с камък
    const [tx, tz] = JUD.tomb;
    const cliff = new THREE.Mesh(lumpGeo(14, 9, 16, 4), mat('#b49a72', { tex: 'stone', flatShading: true })); cliff.scale.set(1.6, 1, 0.8); cliff.position.set(tx, 0, tz - 9); sc.add(cliff);
    engine.addCollider(tx, tz - 9, 42, 17);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.3, 18), mat('#0d0b09')); mouth.position.set(tx, 1.25, tz - 1.7); sc.add(mouth);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.45, 20), mat('#9a8a6e', { tex: 'stone' })); stone.rotation.x = Math.PI / 2; stone.position.set(tx, 1.45, tz - 1.35); stone.castShadow = true; sc.add(stone);
    engine.addCollider(tx, tz - 1.3, 3, 0.8);
    for (let i = 0; i < 10; i++) { const o = makeOlive(0.8 + r() * 0.5); o.position.set(tx - 18 + r() * 36, 0, tz + 6 + r() * 14); if (Math.abs(o.position.x - tx) < 4) continue; sc.add(o); }
    // Елеонският хълм и Йерусалим в далечината
    const olv = new THREE.Mesh(lumpGeo(90, 30, 18, 2), mat('#8a8a5a', { flatShading: true })); olv.scale.set(2, 1, 1); olv.position.set(-40, -2, -220); sc.add(olv);
    refs.stone = stone; refs.mouth = mouth;
  }
  for (let i = 0; i < 3; i++) { const d = makeDonkey(); d.position.set(8 + i * 2, 0, 52 + i * 2); d.rotation.y = r() * 6; sc.add(d); }

  engine.addBox(-200, 200, 120, 122); engine.addBox(-200, 200, -122, -120);
  engine.addBox(120, 122, -200, 200); engine.addBox(-122, -120, -200, 200);
  return {
    spawn: { x: 0, z: 70, yaw: 0 },
    paths: [
      [[0, 60], [0, 20], [-8, 4], [8, 4], [0, 20]],
      [[-12, 0], [-40, 6], [-60, 4], [-40, 6]],
      [[12, 0], [40, -4], [60, 2], [40, -4]]
    ],
    lines: {
      sychar: ['Тук всички пият от кладенеца на праотеца Яков.', 'Юдеите не говорят със самаряни. А ние се молим на тази планина.', 'Жетвата идва след четири месеца.'],
      jericho: ['Йерихон е градът на палмите. Тук винаги е топло.', 'Закхей е началник на митарите. Много е богат… и много нисък!', 'Слепецът Вартимей проси всеки ден до пътя.'],
      cana: ['Сватбата ще трае цяла седмица!', 'Целият град е поканен.', 'Дано виното стигне за всички гости…'],
      bethany: ['Витания е само на петнадесет стадии от Йерусалим.', 'Лазар е болен… Сестрите му много се тревожат.', 'Марта е най-гостоприемната жена във Витания.']
    }[place],
    refs
  };
}

// Върхът на високата планина: малко плато, облаци под нас, далечни долини.
function buildSummit(engine, opts) {
  const sc = engine.scene, r = rng(17);
  timeOfDay(sc, opts.time || 'evening', 0.0025);
  const top = new THREE.Mesh(new THREE.CircleGeometry(30, 40), mat('#8f8a62', { tex: 'ground' })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; sc.add(top);
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(30, 60, 80, 40, 1, true), mat('#7a7050', { tex: 'stone', flatShading: true })); edge.position.y = -40.02; sc.add(edge);
  clutter(sc, { area: [-28, 28, -28, 28], stones: 300, grass: 500, avoid: (x, z) => Math.hypot(x, z) > 28, grassColor: '#8a9a4a' });
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 6 + r() * 20, s = 0.4 + r() * 1.4; const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat('#9a9070', { tex: 'stone', flatShading: true })); m.position.set(Math.cos(a) * d, s * 0.3, Math.sin(a) * d); sc.add(m); if (s > 1) engine.addCollider(m.position.x, m.position.z, s * 1.3, s * 1.3); }
  for (let i = 0; i < 6; i++) { const o = makeOlive(0.7); const a = i * 1.1; o.position.set(Math.cos(a) * 24, 0, Math.sin(a) * 24); sc.add(o); }
  const valley = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat('#7d8a52', { tex: 'ground' })); valley.rotation.x = -Math.PI / 2; valley.position.y = -80; sc.add(valley);
  for (let i = 0; i < 16; i++) { const h = new THREE.Mesh(lumpGeo(60 + r() * 50, 40 + r() * 30, 14, i), mat(i % 2 ? '#7d8a52' : '#8a8a5a', { flatShading: true })); const a = r() * 6.28, d = 220 + r() * 200; h.position.set(Math.cos(a) * d, -80, Math.sin(a) * d); sc.add(h); }
  // облаци под платото
  const cm = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });
  for (let i = 0; i < 40; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(8 + r() * 10, 10, 8), cm); const a = r() * 6.28, d = 50 + r() * 160; c.position.set(Math.cos(a) * d, -14 - r() * 20, Math.sin(a) * d); c.scale.y = 0.35; sc.add(c); }
  // светлият облак и сиянието (Матей 17:5)
  const cloud = new THREE.Group();
  for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(3 + r() * 2, 12, 9), new THREE.MeshBasicMaterial({ color: '#fffdf2', transparent: true, opacity: 0.7, depthWrite: false })); c.position.set(Math.cos(i) * 4, 4 + r() * 2, Math.sin(i) * 4); c.scale.y = 0.5; cloud.add(c); }
  cloud.visible = false; sc.add(cloud);
  const glow = makeGlow('#fffbe8', 9); glow.position.set(0, 1.2, -8); glow.visible = false; sc.add(glow);
  const light = new THREE.PointLight('#fff6dc', 0, 30, 1); light.position.set(0, 3, -8); sc.add(light);
  engine.addBox(-200, -24, -200, 200); engine.addBox(24, 200, -200, 200); engine.addBox(-24, 24, 24, 200); engine.addBox(-24, 24, -200, -24);
  engine.updaters.push((dt, t) => { if (cloud.visible) cloud.rotation.y = t * 0.1; if (glow.visible) glow.scale.setScalar(1 + Math.sin(t * 2) * 0.05); });
  return { spawn: { x: 0, z: 20, yaw: 0 }, paths: [], lines: ['…'], refs: { cloud, glow, light } };
}
