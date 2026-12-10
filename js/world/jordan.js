// Река Йордан край Витания отвъд Йордан (Йоан 1:28) и Юдейската пустиня на север.
// Юг: пътят, станът на хората, дошли да слушат Йоан. Река: бродът за кръщението.
// Север: камениста пустиня, пещера, висока планина. В скрит ъгъл: покривът на Храма („крилото“).
import * as THREE from 'three';
import { makeCave, waterMat, sky, daylight, groundPlane, box, rng, clutter } from './common.js';
import { animatePerson } from '../anim.js';
import { mat, makePalm, makeOlive, makeSheep, makeDonkey, makeAngel, makeGlow, makePerson } from '../models.js';

export const JORD = {
  river: -20,          // средата на реката (по z)
  ford: [0, -20],      // бродът, където Йоан кръщава
  john: [-3, -11.5],   // камъкът, от който Йоан проповядва
  camp: [-12, -92],    // пещерата в пустинята
  stones: [-4, -96],
  mount: [70, -150],   // високата планина
  pin: [-160, 160]     // покривът на Храма (скрита сцена)
};

export function buildJordan(engine) {
  const sc = engine.scene;
  const r = rng(31);
  sky(sc, { top: '#5d93c9', horizon: '#ecd6ae', fog: 0.0055 });
  daylight(sc, { dir: [50, 90, 30], sun: '#fff0d0', intensity: 2.5, amb: '#c4ccd8', ground: '#9a7a4a' });
  groundPlane(sc, 420, '#b99c68');
  clutter(sc, { area: [-110, 110, -170, 90], stones: 1400, grass: 900, avoid: (x, z) => Math.abs(z + 20) < 6.5 || (Math.abs(x) < 3 && z > -10) });
  const RZ = JORD.river;

  // ── Пустинята на север: по-светла и камениста ──
  const des = new THREE.Mesh(new THREE.PlaneGeometry(300, 170), mat('#c8a874'));
  des.rotation.x = -Math.PI / 2; des.position.set(0, 0.015, RZ - 12 - 85); des.receiveShadow = true; sc.add(des);
  // зелените брегове
  for (const dz of [-9.5, 9.5]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(400, 7), mat('#6f7d3e'));
    b.rotation.x = -Math.PI / 2; b.position.set(0, 0.025, RZ + dz); b.receiveShadow = true; sc.add(b);
  }
  // реката
  // Йордан: зеленикаво-кафява, бавна вода, която тече на изток (към Мъртво море на юг)
  const wm = waterMat(engine, { color: '#3e6a5e', sky: '#8fb4c6', flow: [0.55, 0.06], scale: 0.85, amp: 0.3, opacity: 0.8 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 12.6, 80, 4), wm);
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0.12, RZ); sc.add(water);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(400, 12), mat('#4d5a3a', { tex: 'stone' }));
  // камъчета по дъното, които се виждат през водата при брода
  for (let i = 0; i < 160; i++) { const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + r() * 0.16, 0), mat(r() < 0.5 ? '#7d7260' : '#5f5a48')); st.scale.y = 0.45; st.position.set((r() - 0.5) * 40, 0.05, RZ + (r() - 0.5) * 11); sc.add(st); }
  // пяна и отблясъци покрай бреговете
  const foamM = new THREE.MeshBasicMaterial({ color: '#e8efe6', transparent: true, opacity: 0.22, depthWrite: false });
  for (const dz of [-6.05, 6.05]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(400, 0.35), foamM); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.14, RZ + dz); sc.add(f); }
  engine.updaters.push((dt, t) => { foamM.opacity = 0.16 + Math.sin(t * 1.3) * 0.06; });
  bed.rotation.x = -Math.PI / 2; bed.position.set(0, 0.03, RZ); sc.add(bed);
  // тръстика и тамариски по бреговете (бродът остава свободен)
  const reed = mat('#7f8f45'), reed2 = mat('#a6a35a');
  for (let i = 0; i < 420; i++) {
    const x = (r() - 0.5) * 300, side = r() < 0.5 ? -1 : 1, z = RZ + side * (5.6 + r() * 2.5);
    if (Math.abs(x) < 7) continue;
    const h = 1 + r() * 1.4;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, h, 3), r() < 0.5 ? reed : reed2);
    m.position.set(x, h / 2, z); m.rotation.z = (r() - 0.5) * 0.3; sc.add(m);
  }
  for (let i = 0; i < 50; i++) {
    const x = (r() - 0.5) * 300, side = r() < 0.5 ? -1 : 1, z = RZ + side * (9 + r() * 6);
    if (Math.abs(x) < 14) continue;
    const t = r() < 0.35 ? makePalm(5 + r() * 3) : makeOlive(0.9 + r() * 0.5); t.position.set(x, 0, z); sc.add(t);
  }
  // камъкът на Йоан
  const [jx, jz] = JORD.john;
  const jr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), mat('#a89474')); jr.scale.set(1.3, 0.45, 1); jr.position.set(jx, 0.2, jz - 0.4); sc.add(jr);

  // ── Станът на юг: шатри, огнища, магарета ──
  const tentC = ['#6b4a2b', '#8a6a45', '#5a4636', '#7a5a3a', '#4a3a2a'];
  for (let i = 0; i < 16; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (10 + r() * 30), z = 4 + r() * 30;
    const w = 3 + r() * 2, d = 3 + r() * 2;
    const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.1, w * 0.7, 2.3, 4, 1, true), mat(tentC[i % tentC.length], { side: THREE.DoubleSide }));
    tent.position.set(x, 1.15, z); tent.rotation.y = Math.PI / 4 + r() * 0.3; tent.castShadow = true; sc.add(tent);
    engine.addCollider(x, z, w * 0.9, d * 0.9);
  }
  for (let i = 0; i < 4; i++) {
    const d = makeDonkey(); d.position.set(14 + i * 2.5, 0, 36 + (i % 2) * 2); d.rotation.y = r() * 6; sc.add(d);
    const s = makeSheep(); s.position.set(-16 - i * 1.8, 0, 38 + (i % 2) * 1.6); sc.add(s);
  }
  // пътят от юг
  const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 110), mat('#a88c5c'));
  path.rotation.x = -Math.PI / 2; path.position.set(0, 0.02, 45); path.receiveShadow = true; sc.add(path);

  // ── Пустинята: скали, хълмове, пещера, планина ──
  const rockM = [mat('#b49468', { flatShading: true, tex: 'stone' }), mat('#9c7e58', { flatShading: true, tex: 'stone' }), mat('#c4a57a', { flatShading: true, tex: 'stone' })];
  for (let i = 0; i < 160; i++) {
    const x = (r() - 0.5) * 280, z = RZ - 16 - r() * 150;
    if (Math.abs(x) < 3 && z > -60) continue;
    if (Math.hypot(x - JORD.camp[0], z - JORD.camp[1]) < 9) continue;
    const s = 0.4 + r() * 2.2;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockM[i % 3]);
    m.position.set(x, s * 0.3, z); m.rotation.set(r() * 3, r() * 3, 0); m.castShadow = true; sc.add(m);
    if (s > 1.2) engine.addCollider(x, z, s * 1.4, s * 1.4);
  }
  const lump = (rad, h, segs = 14) => {
    const g = new THREE.SphereGeometry(1, segs, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + (Math.sin(an * 5 + rad) * 0.08 + Math.sin(an * 11 + h) * 0.05) * (1 - y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, Math.pow(y, 1.5) * (1 + Math.sin(an * 7 + rad) * 0.12 * (1 - y) + Math.sin(an * 13) * 0.05)); }
    g.scale(rad, h, rad); g.computeVertexNormals(); return g;
  };
  for (let i = 0; i < 16; i++) {
    const x = (r() - 0.5) * 360, z = -150 - r() * 50, h = 10 + r() * 22;
    const hill = new THREE.Mesh(lump(22 + r() * 26, h), rockM[i % 3]);
    hill.scale.set(1.6 + r() * 1.4, 0.7 + r() * 0.4, 1); hill.rotation.y = r() * Math.PI;
    hill.position.set(x, -1, z); sc.add(hill);
  }
  // високата планина (третото изкушение)
  const [mx, mz] = JORD.mount;
  const mount = new THREE.Mesh(lump(46, 41.8, 22), rockM[1]); mount.scale.set(1.7, 1, 1); mount.rotation.y = 0.5; mount.position.set(mx, 0, mz); sc.add(mount);
  // пещерата: скален навес
  const [cx, cz] = JORD.camp;
  // входът е на 1,5 м зад огнището; вътре има зала, в която може да се влезе
  const cave = makeCave(engine, cx, cz - 1.6, { Ro: 7.5, Ri: 4.6, ky: 0.72, archW: 1.1, archH: 2.5, color: '#a3855c', light: 0.9, seed: 5 });
  // постеля от кожи и стомна вътре
  { const [bx, bz] = cave.inside(-1.5, -0.8); const bed = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 2), mat('#6b4a2e', { tex: 'cloth' })); bed.position.set(bx, 0.07, bz); sc.add(bed);
    const [jx, jz] = cave.inside(1.8, -1.4); const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 10), mat('#b0683a')); jar.position.set(jx, 0.28, jz); sc.add(jar); }
  const fire = new THREE.PointLight('#ff9a4a', 0, 10, 1.5); fire.position.set(cx + 1.5, 0.8, cz + 1); sc.add(fire);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), rockM[1]); s.position.set(cx + 1.5 + Math.cos(i) * 0.5, 0.1, cz + 1 + Math.sin(i) * 0.5); sc.add(s); }
  // камъните като хлябове (първото изкушение)
  const [sx, sz] = JORD.stones;
  const stones = new THREE.Group(); sc.add(stones);
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.22 + r() * 0.08, 8, 6), mat('#c9ad7d'));
    s.scale.y = 0.55; s.position.set(sx + (r() - 0.5) * 3, 0.1, sz + (r() - 0.5) * 3); s.castShadow = true; stones.add(s);
  }

  // ── Скритата сцена: крилото на Храма над Йерусалим ──
  const [px, pz] = JORD.pin;
  const pin = new THREE.Group(); sc.add(pin);
  const wallM = mat('#e8dcc0'), goldM = mat('#d6b154', { emissive: '#7a5a10', emissiveIntensity: 0.3 });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(10, 34, 10), wallM); tower.position.set(px, 17, pz); pin.add(tower);
  for (const [dx, dz] of [[-4.6, 0], [4.6, 0], [0, -4.6], [0, 4.6]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.6 : 10, 0.9, dz ? 0.6 : 10), goldM); p.position.set(px + dx, 34.45, pz + dz); pin.add(p); }
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 14 + r() * 60, w = 4 + r() * 5, h = 3 + r() * 5;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat(['#e6d3ae', '#dcc59a', '#cfb489'][i % 3])); b.position.set(px + Math.cos(a) * d, h / 2 - 12, pz + Math.sin(a) * d); pin.add(b);
  }
  const valley = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), mat('#8f7a52')); valley.rotation.x = -Math.PI / 2; valley.position.set(px, -12, pz); pin.add(valley);

  // ── Небесни знаци ──
  // гълъбът
  const dove = new THREE.Group();
  const white = mat('#ffffff', { emissive: '#fff6d8', emissiveIntensity: 0.8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), white); body.scale.set(1, 0.8, 1.7); dove.add(body);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.2), white); w.geometry.translate(s * 0.25, 0, 0); w.position.set(s * 0.08, 0.04, 0); dove.add(w); wings.push(w);
  }
  dove.add(makeGlow('#fff6d8', 2.2));
  dove.visible = false; sc.add(dove);
  // светлина от небето
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 60, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff4c8', transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.position.set(JORD.ford[0], 30, JORD.ford[1]); sc.add(beam);
  const heaven = new THREE.PointLight('#fff2c8', 0, 30, 1); heaven.position.set(JORD.ford[0], 6, JORD.ford[1]); sc.add(heaven);
  // изкусителят: тъмна фигура без лице
  const tempter = makePerson({ kind: 'man', robe: '#221a20', robe2: '#2b2228', head: '#1a1418', skin: '#3a3036' });
  tempter.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.88; } });
  const shade = makeGlow('#3a2030', 5); shade.material.blending = THREE.NormalBlending; shade.material.opacity = 0.5; shade.position.y = 1.2; tempter.add(shade);
  tempter.visible = false; sc.add(tempter);
  // ангелите, които Му служат
  const angels = [makeAngel(), makeAngel()];
  angels.forEach((a, i) => { a.visible = false; a.position.set(cx - 1 + i * 4, 0, cz + 3); a.rotation.y = i ? -2.4 : 2.4; sc.add(a); });

  engine.updaters.push((dt, t) => {
    water.position.y = 0.12 + Math.sin(t * 0.8) * 0.015;
    if (dove.visible) { wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * 9) * 0.6; }); if (dove.userData.to) { const p = dove.position, q = dove.userData.to; p.lerp(q, Math.min(1, dt * 0.55)); } }
    if (beam.material.opacity !== beam.userData.target && beam.userData.target != null) beam.material.opacity += (beam.userData.target - beam.material.opacity) * Math.min(1, dt * 1.5);
    if (fire.intensity > 0) fire.intensity = 2.2 + Math.sin(t * 13) * 0.3 + Math.sin(t * 7.3) * 0.3;
    if (tempter.visible) animatePerson(tempter, tempter.userData.pose || 'talk', t, dt, 3);
    for (const a of angels) if (a.visible) animatePerson(a, 'bow', t, dt, 5);
  });

  // граници
  engine.addBox(-200, 200, 150, 152); engine.addBox(-200, 200, -182, -180);
  engine.addBox(150, 152, -200, 200); engine.addBox(-152, -150, -200, 200);

  return {
    spawn: { x: 0, z: 60, yaw: 0 },
    paths: [
      [[-8, 0], [-2, -8], [6, -6], [12, 6], [4, 12], [-6, 8]],
      [[-20, 10], [-14, -6], [-24, -8], [-30, 6]],
      [[18, 20], [24, -6], [30, 8], [22, 30]]
    ],
    lines: [
      'Чу ли Йоан? Казва, че Царството Божие е близо!', 'Дойдох чак от Йерусалим, за да се кръстя.', 'Йоан носи дреха от камилска козина и яде акриди и див мед.',
      'Някои казват, че Йоан е пророк Илия, дошъл отново.', 'Той не се страхува дори от фарисеите!', 'Водата е студена, но сърцето ми е леко.',
      'Покайте се, казва той. Обърнете се към Бога.', 'Пазете се от пустинята на север: там няма вода.'
    ],
    refs: { water, dove, beam, heaven, tempter, angels, fire, stones, pin }
  };
}
