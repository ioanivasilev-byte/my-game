// Галилейското езеро и Капернаум. Север: езерото с лодките. Изток: Капернаум със синагогата,
// къщата на Петър (с отвор в покрива) и митницата. Запад: зелената поляна и хълмът на проповедта.
// opts.time: day | evening | night | storm; opts.walkWater: може да се ходи по водата.
import * as THREE from 'three';
import { waterMat, groundPlane, box, house, rng, room, clutter, timeOfDay, makeBoat, lumpGeo, rain } from './common.js';
import { mat, makePalm, makeOlive, makeSheep, makeDonkey } from '../models.js';

export const GAL = {
  shore: -10,
  peterBoat: [-6, -15], jamesBoat: [-20, -14], lake: [0, -70],
  fire: [-22, -4], nets: [8, -6],
  peter: [26, 22], syn: [46, 7], booth: [14, 5],
  mount: [-60, 42], meadow: [-60, 55],
  spawn: [0, 64]
};
const OPEN = [[-6, 6, -12, 100], [-110, 100, -14, 3], [17, 35, 12, 32], [34, 58, -4, 20], [9, 19, 0, 10], [8, 90, 9, 13], [-120, -20, 10, 100]];
const inOpen = (x, z, w, d) => OPEN.some(([a, b, c, e]) => x + w / 2 > a && x - w / 2 < b && z + d / 2 > c && z - d / 2 < e);

export function buildGalilee(engine, opts = {}) {
  const sc = engine.scene, r = rng(55), time = opts.time || 'day';
  const sun = timeOfDay(sc, time, 0.0045);
  const night = time === 'night' || time === 'storm';
  const gnd = groundPlane(sc, 520, '#a99a6a');
  { // дъното на езерото: земята слиза под водата
    const gp = gnd.geometry.attributes.position;
    for (let i = 0; i < gp.count; i++) { const wz = -gp.getY(i); if (wz < GAL.shore + 1) gp.setZ(i, -2.5); }
    gnd.geometry.computeVertexNormals();
  }
  clutter(sc, { area: [-120, 100, -8, 110], stones: 900, grass: 1400, grassColor: '#8a9a4a', avoid: (x, z) => Math.abs(x) < 5 });

  // ── Езерото ──
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(520, 12), mat('#cbb48a', { tex: 'stone' }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.02, GAL.shore + 3); sand.receiveShadow = true; sc.add(sand);
  const wg = new THREE.PlaneGeometry(520, 260, 110, 55); wg.rotateX(-Math.PI / 2);
  const wm = waterMat(engine, time === 'storm' ? { color: '#24363f', sky: '#5d6b74', amp: 0.9, scale: 0.6, flow: [1.4, 0.9], opacity: 0.95 }
    : night ? { color: '#14233a', sky: '#33456e', amp: 0.4, scale: 0.5, flow: [0.2, 0.1], opacity: 0.95 }
    : time === 'evening' ? { color: '#2f5e6c', sky: '#e6b48a', amp: 0.35, scale: 0.5, flow: [0.25, 0.1], opacity: 0.9 }
    : { color: '#2f6e82', sky: '#b9d4e4', amp: 0.35, scale: 0.5, flow: [0.25, 0.12], opacity: 0.9 });
  const water = new THREE.Mesh(wg, wm); water.position.set(0, 0.1, GAL.shore - 130); water.receiveShadow = true; sc.add(water);
  const base = Float32Array.from(wg.attributes.position.array);
  // отсрещният бряг: Голанските възвишения
  for (let i = 0; i < 12; i++) {
    const h = new THREE.Mesh(lumpGeo(40 + r() * 40, 18 + r() * 20, 14, i), mat(i % 2 ? '#7a7550' : '#8a8058', { flatShading: true }));
    h.scale.set(1.8, 1, 1); h.position.set(-300 + i * 55 + r() * 20, -2, -300 - r() * 40); sc.add(h);
  }
  // западните хълмове (зад поляната)
  for (let i = 0; i < 7; i++) {
    const h = new THREE.Mesh(lumpGeo(30 + r() * 25, 14 + r() * 12, 14, i + 9), mat(i % 2 ? '#7d8a4a' : '#8f9656', { flatShading: true }));
    h.position.set(-195 - r() * 30, -1, -10 + i * 25); sc.add(h);
    const h2 = h.clone(); h2.position.set(-90 + i * 30, -1, 195 + r() * 30); sc.add(h2);
  }

  // ── Лодките ──
  const boats = {};
  const putBoat = (k, x, z, yaw, inWater = true) => { const b = makeBoat(); b.position.set(x, inWater ? -0.35 : -0.1, z); b.rotation.y = yaw; if (!inWater) b.rotation.z = 0.12; sc.add(b); boats[k] = b; return b; };
  putBoat('peter', GAL.peterBoat[0], GAL.peterBoat[1], 0.2);
  putBoat('james', GAL.jamesBoat[0], GAL.jamesBoat[1], -0.3);
  putBoat('beach', 16, -8.5, 1.3, false); engine.addCollider(16, -8.5, 8, 3);
  putBoat('lake', GAL.lake[0], GAL.lake[1], 0.4);
  putBoat('far1', 60, -110, 1.1); putBoat('far2', -70, -140, 2.2);
  // мрежи, сушени на колове, кошове с риба, огън на брега
  const netM = mat('#8a7a5a', { transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const x = GAL.nets[0] - 6 + i * 4, z = GAL.nets[1] + 2;
    for (const s of [-1, 1]) box(sc, 0.12, 2.2, 0.12, '#5a4030', x + s * 1.6, 1.1, z);
    const n = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8, 6, 4), netM); n.position.set(x, 1.2, z); sc.add(n);
    engine.addCollider(x, z, 3.4, 0.4);
  }
  for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.45, 10), mat('#a08a5a', { tex: 'cloth' })); k.position.set(-2 + i * 1.1, 0.23, -7); sc.add(k); }
  const [fx, fz] = GAL.fire;
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mat('#6a6050')); s.position.set(fx + Math.cos(i) * 0.6, 0.1, fz + Math.sin(i) * 0.6); sc.add(s); }
  const fire = new THREE.PointLight('#ff9a4a', night ? 3 : 1.2, 12, 1.5); fire.position.set(fx, 0.8, fz); sc.add(fire);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 7), new THREE.MeshBasicMaterial({ color: '#ffae4a', transparent: true, opacity: 0.85 })); flame.position.set(fx, 0.45, fz); sc.add(flame);

  // ── Капернаум ──
  const road = new THREE.Mesh(new THREE.PlaneGeometry(8, 110), mat('#a88c5c'));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.025, 48); road.receiveShadow = true; sc.add(road);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(90, 4), mat('#9e8a62'));
  street.rotation.x = -Math.PI / 2; street.position.set(50, 0.025, 11); sc.add(street);
  const basalt = ['#5e5a54', '#6a645a', '#57524c'];
  for (let gx = 12; gx <= 86; gx += 8.5) for (let gz = 4; gz <= 74; gz += 8.5) {
    const w = 5 + r() * 2.4, d = 5 + r() * 2.4, h = 3 + r() * 1.6;
    const x = gx + (r() - 0.5) * 1.2, z = gz + (r() - 0.5) * 1.2;
    if (inOpen(x, z, w + 1, d + 1)) continue;
    house(engine, x, z, w, d, h, r, z < 11 ? 'n' : 's');
  }
  // къщи от тъмен базалт, типични за Капернаум (още няколко на запад от пътя)
  for (const [x, z] of [[-14, 8], [-14, 18], [-24, 6]]) { box(sc, 6, 3.2, 6, mat(basalt[Math.floor(r() * 3)], { tex: 'stone' }), x, 1.6, z); engine.addCollider(x, z, 6, 6); }
  // къщата на Петър: стаята с отвор в покрива
  const [px, pz] = GAL.peter;
  room(engine, { x: px, z: pz, w: 10, d: 8, h: 3.2, door: 's', doorPos: -2.5, color: '#6e675c', floor: '#8a7a5a', light: '#ffcc88', hole: [2.2, 2.6] });
  for (const [x, z] of [[px + 3.6, pz - 2.6], [px + 3.6, pz - 0.6]]) { box(sc, 1.9, 0.3, 0.9, '#a8432f', x, 0.15, z, { cast: false }); }
  for (let i = 0; i < 4; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.65, 8), mat('#b0683a')); j.position.set(px - 4.4, 0.33, pz - 3 + i * 0.6); sc.add(j); }
  engine.addCollider(px - 4.4, pz - 2, 0.6, 2.6);
  // стълба към покрива отвън
  for (let i = 0; i < 6; i++) box(sc, 1.2, 0.2, 0.6, '#8a7a62', px + 5.6, 0.3 + i * 0.5, pz + 3 - i * 0.6);
  // носилката (за парализирания)
  const bed = new THREE.Group();
  bed.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 2), mat('#c9b48a', { tex: 'cloth' })));
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.4), mat('#6b4a2b')); p.position.x = s * 0.48; bed.add(p); }
  const ropes = [];
  for (const [x, z] of [[-0.45, -1], [0.45, -1], [-0.45, 1], [0.45, 1]]) { const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), mat('#c9b48a')); rp.position.set(x, 0.5, z); bed.add(rp); ropes.push(rp); }
  bed.position.set(px, 3.4, pz); bed.visible = false; bed.userData.ropes = ropes; sc.add(bed);

  // синагогата от бял варовик, с колонада
  const [sx, sz] = GAL.syn;
  room(engine, { x: sx, z: sz, w: 18, d: 12, h: 7, door: 's', doorW: 3, color: '#eee4cc', floor: '#d6c8a6', light: '#fff0cc' });
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 6, 10), mat('#f2ead6', { tex: 'stone' })); c.position.set(sx - 8 + i * 3.2, 3, sz + 7.8); c.castShadow = true; sc.add(c); engine.addCollider(sx - 8 + i * 3.2, sz + 7.8, 0.8, 0.8); }
  box(sc, 19, 0.6, 2.4, '#ece2c8', sx, 6.3, sz + 7.6);
  for (const s of [-1, 1]) box(sc, 1, 0.5, 10, '#d6c8a6', sx + s * 8, 0.25, sz);
  box(sc, 0.9, 1.1, 0.6, '#6b4a2b', sx, 0.55, sz - 2);
  box(sc, 2.4, 2.2, 0.9, '#7a5232', sx, 1.1, sz - 5.4);

  // митницата на Левий (Матей): навес и маса
  const [bx, bz] = GAL.booth;
  box(sc, 3.4, 0.9, 1.2, '#7a5232', bx, 0.45, bz); engine.addCollider(bx, bz, 3.4, 1.2);
  for (const [x, z] of [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]]) box(sc, 0.12, 2.6, 0.12, '#5a4030', bx + x, 1.3, bz + z);
  box(sc, 3.8, 0.08, 2.6, mat('#2f5a6a', { tex: 'cloth' }), bx, 2.6, bz);
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8), mat('#d6b154', { metalness: 0.6 })); c.position.set(bx - 0.6 + i * 0.25, 0.92 + (i % 2) * 0.02, bz + 0.1); sc.add(c); }

  // ── Поляната на проповедта ──
  const meadow = new THREE.Mesh(new THREE.CircleGeometry(48, 40), mat('#7e9446', { tex: 'cloth' }));
  meadow.rotation.x = -Math.PI / 2; meadow.position.set(GAL.meadow[0], 0.03, GAL.meadow[1]); meadow.receiveShadow = true; sc.add(meadow);
  const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 5, 4), mat('#f0e0e8'), 900), fl2 = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 5, 4), mat('#c83a3a'), 500);
  const m4 = new THREE.Matrix4();
  for (const [im, n] of [[fl, 900], [fl2, 500]]) { for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 46; m4.makeTranslation(GAL.meadow[0] + Math.cos(a) * d, 0.15, GAL.meadow[1] + Math.sin(a) * d); im.setMatrixAt(i, m4); } sc.add(im); }
  const [mx, mz] = GAL.mount;
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), mat('#8a8070', { tex: 'stone', flatShading: true })); rock.scale.set(1.4, 0.45, 1); rock.position.set(mx, 0.25, mz); sc.add(rock);
  // „хълмът“: мек склон зад поляната
  const hill = new THREE.Mesh(lumpGeo(30, 9, 20, 3), mat('#7a8c44', { tex: 'cloth' })); hill.position.set(mx - 10, -1, mz - 36); sc.add(hill);
  engine.addCollider(mx - 10, mz - 36, 50, 40);
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 50 + r() * 30; const o = makeOlive(0.8 + r() * 0.5); o.position.set(mx + Math.cos(a) * d, 0, GAL.meadow[1] + Math.sin(a) * d); if (o.position.z < 6 || o.position.x > -8) continue; sc.add(o); }
  for (let i = 0; i < 9; i++) { const s = makeSheep(); s.position.set(-95 + r() * 20, 0, 70 + r() * 20); s.rotation.y = r() * 6; sc.add(s); }

  // палми и маслини край пътя и брега
  for (let i = 0; i < 20; i++) { const x = (r() < 0.5 ? -1 : 1) * (8 + r() * 80), z = -3 + r() * 6; if (Math.abs(x - 16) < 6 || Math.abs(x - GAL.fire[0]) < 3) continue; const p = makePalm(5 + r() * 3); p.position.set(x, 0, z); sc.add(p); engine.addCollider(x, z, 0.6, 0.6); }
  for (const [x, z] of [[8, 40], [-8, 46], [9, 70], [-9, 30]]) { const o = makeOlive(1); o.position.set(x, 0, z); sc.add(o); engine.addCollider(x, z, 1, 1); }
  const don = makeDonkey(); don.position.set(-7, 0, 22); don.rotation.y = 1; sc.add(don); engine.addCollider(-7, 22, 1, 2);

  let drops = null;
  if (time === 'storm') drops = rain(engine);

  let amp = time === 'storm' ? 0.55 : 0.06, fr = time === 'storm' ? 1.6 : 0.8, calming = false, flash = 0;
  const flashL = new THREE.HemisphereLight('#dfe8ff', '#334', 0); sc.add(flashL);
  engine.updaters.push((dt, t) => {
    const p = wg.attributes.position;
    if (calming) { amp += (0.03 - amp) * Math.min(1, dt * 0.8); fr += (0.6 - fr) * Math.min(1, dt * 0.8); if (sc.fog) sc.fog.density += (0.004 - sc.fog.density) * Math.min(1, dt); sun.intensity += (1.3 - sun.intensity) * Math.min(1, dt * 0.5); }
    if (flash > 0) { flash -= dt; flashL.intensity = Math.max(0, flash) * 6; } else flashL.intensity = 0;
    for (let i = 0; i < p.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; p.setY(i, Math.sin(x * 0.15 + t * fr) * amp + Math.cos(z * 0.21 + t * fr * 1.3) * amp * 0.7); }
    p.needsUpdate = true;
    const rough = amp > 0.2 ? 1 : 0.15;
    for (const b of Object.values(boats)) if (b.position.y < -0.2) { b.rotation.z = Math.sin(t * 1.3 + b.position.x) * 0.04 * (1 + rough * 4); b.rotation.x = Math.sin(t * 0.9 + b.position.z) * 0.03 * (1 + rough * 4); }
    fire.intensity = (night ? 3 : 1.2) + Math.sin(t * 13) * 0.3; flame.scale.y = 1 + Math.sin(t * 17) * 0.15;
  });

  // граници: брегът (освен ако се ходи по водата) и краят на света
  if (!opts.walkWater) engine.addBox(-260, 260, -400, GAL.shore - 1.2);
  engine.addBox(-200, 200, 150, 152); engine.addBox(-200, 200, -402, -400);
  engine.addBox(110, 112, -400, 200); engine.addBox(-152, -150, -400, 200);

  return {
    spawn: { x: GAL.spawn[0], z: GAL.spawn[1], yaw: 0 },
    paths: [
      [[0, 60], [0, 30], [0, 2], [20, 0], [40, 0], [20, 0], [0, 2], [0, 30]],
      [[8, 11], [30, 11], [60, 11], [80, 11], [60, 11], [30, 11]],
      [[-10, 0], [-30, -2], [-50, 0], [-30, -2]],
      [[2, 40], [-20, 44], [-40, 50], [-20, 44]]
    ],
    lines: [
      'Тази нощ ловът беше добър: пълни кошове!', 'Капернаум е малък, но всички минават оттук: и керваните, и римляните.',
      'Вятърът от хълмовете понякога вдига страшни вълни на езерото.', 'Казват, че в синагогата е говорил един учител от Назарет…',
      'Рибата от това езеро се суши и стига чак до Йерусалим.', 'Шалом! Добре дошъл в Капернаум.', 'Митарят пак иска пари. Всички го избягват.'
    ],
    refs: { water, boats, fire, bed, rock, sun, drops, calm() { calming = true; if (drops) drops.visible = false; }, flash() { flash = 0.35; }, get amp() { return amp; } }
  };
}
