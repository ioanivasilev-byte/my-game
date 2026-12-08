// Витлеем нощем: малкото селце на хълма, странноприемницата, оборът с яслите,
// полето на овчарите и звездата.
import * as THREE from 'three';
import { sky, daylight, groundPlane, box, house, rng, room, clutter } from './common.js';
import { animatePerson } from '../anim.js';
import { mat, makeOlive, makeSheep, makeDonkey, makeOx, makeManger, makeBaby, makeAngel, makeGlow, makeCamel } from '../models.js';

export const BETH = {
  stable: [-16, 22],   // оборът (отворен на юг)
  manger: [-16, 20.6],
  inn: [10, 10],
  field: [46, 62],     // полето на овчарите
  house: [12, -14],    // къщата, в която мъдреците намират Детето
  naz: [-120, -120]    // стаята на Мария в Назарет (сцената на Благовещението)
};

const OPEN = [
  [-4.5, 4.5, -40, 120],  // главната пътека
  [-26, -5, 13, 32],      // оборът и пътеката към него
  [4.5, 16, 3, 17],       // странноприемницата
  [4.5, 22, -24, -4],     // площадчето пред къщата
  [-60, -4, -2, 4]        // западната пътека (към Египет)
];
const inOpen = (x, z, w, d) => OPEN.some(([a, b, c, e]) => x + w / 2 > a && x - w / 2 < b && z + d / 2 > c && z - d / 2 < e);

export function buildBethlehem(engine) {
  const sc = engine.scene;
  const r = rng(24);
  sky(sc, { top: '#070b24', horizon: '#26305e', stars: true, fog: 0.007 });
  daylight(sc, { dir: [-40, 80, 30], sun: '#a8b8ff', intensity: 0.9, amb: '#6a78b8', ground: '#3a3428' });
  groundPlane(sc, 400, '#5f5a3e');
  clutter(sc, { area: [-90, 90, -70, 120], stones: 500, grass: 1200, grassColor: '#6e7042', avoid: (x, z) => inOpen(x, z, 1.5, 1.5) });
  // пътека
  const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 160), mat('#8a7a5a'));
  path.rotation.x = -Math.PI / 2; path.position.set(0, 0.02, 40); path.receiveShadow = true; sc.add(path);

  // ── Къщите на селото ──
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 9 + r() * 30;
    const x = Math.cos(a) * d, z = Math.sin(a) * d - 4;
    const w = 4 + r() * 3, dd = 4 + r() * 3;
    if (inOpen(x, z, w + 2, dd + 2)) continue;
    house(engine, x, z, w, dd, 3 + r() * 1.5, r, x > 0 ? 'w' : 'e');
  }
  // странноприемницата: голяма къща с двор, пълна с хора
  const [ix, iz] = BETH.inn;
  house(engine, ix + 2, iz, 7, 10, 5, rng(5), 'w');
  const innLamp = new THREE.PointLight('#ffb35a', 2.5, 10, 1.4); innLamp.position.set(ix - 2.4, 2.6, iz); sc.add(innLamp);
  box(sc, 0.3, 0.3, 0.3, mat('#ffcf7a', { emissive: '#ff9a3c', emissiveIntensity: 1 }), ix - 1.7, 2.6, iz);

  // къщата за мъдреците
  const [hx, hz] = BETH.house;
  house(engine, hx + 2, hz, 6, 7, 3.8, rng(9), 'w');

  // ── Оборът ──
  // Оборът е постройка за животните: ниски каменни стени, дървени греди, покрив от
  // слама и дъски, под от слама. Отворен откъм пътеката.
  const [sx, sz] = BETH.stable;
  const stone = mat('#9a8a6a'), wood = mat('#6b4a2b'), thatch = mat('#b8964a');
  const W = 9, D = 6.5;
  box(sc, W, 2.4, 0.5, stone, sx, 1.2, sz - D / 2); engine.addCollider(sx, sz - D / 2, W, 0.5);          // задна стена
  for (const s of [-1, 1]) { box(sc, 0.5, 1.6, D, stone, sx + s * W / 2, 0.8, sz); engine.addCollider(sx + s * W / 2, sz, 0.5, D); }
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) {
    box(sc, 0.22, 3, 0.22, wood, sx + x, 1.5, sz + D / 2);
    box(sc, 0.18, 2.6, 0.18, wood, sx + x, 1.3, sz - D / 2 + 0.3);
  }
  box(sc, W + 0.4, 0.22, 0.22, wood, sx, 3, sz + D / 2);
  const roof = box(sc, W + 1.2, 0.18, D + 1.4, thatch, sx, 3.25, sz);
  roof.rotation.x = -0.12;
  for (let i = 0; i < 6; i++) box(sc, 0.12, 0.12, D + 1.2, wood, sx - W / 2 + i * W / 5, 3.08, sz, { cast: false });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('#c9a65a'));
  floor.rotation.x = -Math.PI / 2; floor.position.set(sx, 0.04, sz); sc.add(floor);
  // слама на купчини
  for (const [x, z] of [[-3.6, -2], [3.4, -1.8], [3.7, 1.5]]) {
    const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), thatch);
    h.scale.set(1.3, 0.5, 1); h.position.set(sx + x, 0.3, sz + z); sc.add(h);
  }
  const manger = makeManger();
  manger.position.set(BETH.manger[0], 0, BETH.manger[1]); sc.add(manger);
  engine.addCollider(BETH.manger[0], BETH.manger[1], 1.2, 0.6);
  const baby = makeBaby(); baby.position.set(BETH.manger[0], 0.68, BETH.manger[1]); baby.visible = false; sc.add(baby);
  const babyGlow = makeGlow('#fff2c0', 2.2); babyGlow.position.set(BETH.manger[0], 0.8, BETH.manger[1]); babyGlow.visible = false; sc.add(babyGlow);
  const ox = makeOx(); ox.position.set(sx - 3, 0, sz - 1.2); ox.rotation.y = 0.9; sc.add(ox);
  const donkey = makeDonkey(); donkey.position.set(sx + 3, 0, sz - 1.4); donkey.rotation.y = -0.8; sc.add(donkey);
  // фенер
  box(sc, 0.25, 0.35, 0.25, mat('#ffcf7a', { emissive: '#ff9a3c', emissiveIntensity: 1 }), sx + W / 6, 2.2, sz - D / 2 + 0.55);
  const lamp = new THREE.PointLight('#ffb35a', 3, 14, 1.3); lamp.position.set(sx + 1, 2.3, sz + 1.5); sc.add(lamp);
  // ясла за пътя: донката, с която идват Мария и Йосиф
  const travelDonkey = makeDonkey(); travelDonkey.visible = false; sc.add(travelDonkey);

  // ── Звездата ──
  const star = makeGlow('#fff0b0', 26); star.position.set(sx + 10, 95, sz - 40); sc.add(star);
  const starHouse = makeGlow('#fff0b0', 22); starHouse.position.set(hx + 6, 80, hz - 30); starHouse.visible = false; sc.add(starHouse);

  // ── Полето на овчарите ──
  const [fx, fz] = BETH.field;
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2, d = 3 + r() * 9;
    const sh = makeSheep(); sh.position.set(fx + Math.cos(a) * d, 0, fz + Math.sin(a) * d); sh.rotation.y = r() * 6; sc.add(sh);
  }
  // ниска каменна кошара
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 1.6 + 0.8;
    box(sc, 1.6, 0.8, 0.6, stone, fx + Math.cos(a) * 13, 0.4, fz + Math.sin(a) * 13).rotation.y = -a;
  }
  // огън
  const fire = new THREE.Group();
  for (let i = 0; i < 5; i++) { const l = box(sc, 0.1, 0.1, 0.9, wood, 0, 0.1, 0); l.rotation.y = i * 1.2; fire.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 6), new THREE.MeshBasicMaterial({ color: '#ffb347' }));
  flame.position.y = 0.45; fire.add(flame);
  fire.position.set(fx - 4, 0, fz - 3); sc.add(fire);
  const fireLight = new THREE.PointLight('#ff9a3c', 3, 16, 1.3); fireLight.position.set(fx - 4, 1.4, fz - 3); sc.add(fireLight);
  engine.updaters.push((dt, t) => { fireLight.intensity = 2.6 + Math.sin(t * 13) * 0.4 + Math.sin(t * 7.3) * 0.3; flame.scale.y = 1 + Math.sin(t * 11) * 0.15; });

  // ангелът и небесното множество
  const angel = makeAngel(); angel.position.set(fx - 3, 3.2, fz - 8); angel.visible = false; sc.add(angel);
  const angelLight = new THREE.PointLight('#fff2c8', 0, 40, 1); angelLight.position.set(fx - 4, 5, fz - 10); sc.add(angelLight);
  const host = new THREE.Group(); host.visible = false; sc.add(host);
  for (let i = 0; i < 60; i++) {
    const g = makeGlow('#fff6d0', 2 + r() * 2.5);
    g.position.set(fx - 4 + (r() - 0.5) * 70, 12 + r() * 30, fz - 20 - r() * 40);
    g.userData.ph = r() * 6; host.add(g);
  }
  // ── Назарет: стаята на Мария (за Благовещението) ──
  const [nx, nz] = BETH.naz;
  room(engine, { x: nx, z: nz, w: 7, d: 6, h: 3.2, door: 's', doorPos: 1.6, color: '#d8c39a', floor: '#a88f62' });
  for (const s2 of [-1, 1]) box(sc, 0.1, 1.9, 0.1, '#4a3423', nx - 1.6 + s2 * 0.7, 0.95, nz - 2.2);
  box(sc, 1.5, 0.1, 0.1, '#4a3423', nx - 1.6, 1.9, nz - 2.2); box(sc, 1.25, 1.4, 0.03, '#a8432f', nx - 1.6, 1.05, nz - 2.2);
  box(sc, 0.5, 0.45, 0.5, '#7a5232', nx - 1.2, 0.22, nz - 1.2);
  box(sc, 1.8, 0.1, 1, '#c7952f', nx + 1.8, 0.06, nz - 1.6, { cast: false });
  const nLamp = new THREE.PointLight('#ffb35a', 2.2, 9, 1.4); nLamp.position.set(nx + 1.4, 1.6, nz - 2.4); sc.add(nLamp);
  box(sc, 0.18, 0.08, 0.12, mat('#ffcf7a', { emissive: '#ff9a3c', emissiveIntensity: 1 }), nx + 1.4, 1.3, nz - 2.6);
  box(sc, 1.2, 0.1, 0.4, '#7a5232', nx + 1.4, 1.22, nz - 2.75);
  const gabriel = makeAngel(); gabriel.position.set(nx + 1.2, 0.15, nz - 0.6); gabriel.rotation.y = -2.4; gabriel.visible = false; sc.add(gabriel);
  const gLight = new THREE.PointLight('#fff2c8', 0, 12, 1); gLight.position.set(nx + 1.2, 2.2, nz - 0.2); sc.add(gLight);

  engine.updaters.push((dt, t) => {
    if (angel.visible) { angel.position.y = 3.2 + Math.sin(t * 1.2) * 0.15; animatePerson(angel, 'praise', t, dt); }
    if (gabriel.visible) { gabriel.position.y = 0.15 + Math.sin(t * 1.3) * 0.06; animatePerson(gabriel, 'talk', t, dt); }
    if (host.visible) for (const g of host.children) g.material.opacity = 0.6 + Math.sin(t * 2 + g.userData.ph) * 0.4;
    star.material.rotation = t * 0.05;
  });

  // мъдреците: камили пред къщата (показват се по-късно)
  const magi = new THREE.Group(); magi.visible = false; sc.add(magi);
  [[hx - 6, hz + 6], [hx - 8, hz + 3], [hx - 9, hz - 1]].forEach(([x, z], i) => {
    const c = makeCamel(); c.position.set(x, 0, z); c.rotation.y = -1.3 + i * 0.2; magi.add(c);
  });

  // маслинови дървета и хълмове наоколо
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 220, z = (r() - 0.5) * 220;
    if (Math.hypot(x, z + 4) < 42 || Math.hypot(x - fx, z - fz) < 18 || Math.abs(x) < 6) continue;
    const t = makeOlive(0.8 + r() * 0.6); t.position.set(x, 0, z); sc.add(t);
  }
  engine.addBox(-200, 200, 150, 152); engine.addBox(-200, 200, -152, -150);
  engine.addBox(150, 152, -200, 200); engine.addBox(-152, -150, -200, 200);

  return {
    spawn: { x: 0, z: 60, yaw: 0 },
    paths: [],
    refs: { baby, babyGlow, angel, angelLight, host, star, starHouse, magi, travelDonkey, donkey, gabriel, gLight }
  };
}
