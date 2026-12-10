// Определенията на действията (виж activity.js). Координатите са спрямо работното място:
// x надясно, y нагоре, z към играча. Началото е горната повърхност на масата/тезгяха.
import * as THREE from 'three';
import { mat } from './models.js';
import { burst } from './activity.js';
import { sfx } from './audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const add = (refs, geo, color, x, y, z, par) => { const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color) : color); m.position.set(x, y, z); m.castShadow = true; (par || refs.rig).add(m); return m; };
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
const lerpC = (m, a, b, k) => { m.color.copy(new THREE.Color(a)).lerp(new THREE.Color(b), k); };

// дървен тезгях под работното място
function bench(refs, w = 1.2, d = 0.6, color = '#7a5232') {
  add(refs, B(w, 0.06, d), color, 0, -0.03, 0);
  for (const [x, z] of [[-w / 2 + 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.06], [-w / 2 + 0.06, d / 2 - 0.06], [w / 2 - 0.06, d / 2 - 0.06]]) add(refs, B(0.06, 0.85, 0.06), color, x, -0.48, z);
}

// ── Хляб ──
const KNEAD = {
  title: 'Омеси хляб', kicker: 'Пекарна',
  build(r) {
    add(r, B(0.7, 0.04, 0.45), '#a07a4a', 0, -0.02, 0);
    r.flour = add(r, B(0.5, 0.005, 0.32), new THREE.MeshLambertMaterial({ color: '#f4efe4', transparent: true, opacity: 0 }), 0, 0.003, 0);
    r.dough = add(r, new THREE.SphereGeometry(0.11, 14, 10), '#ecd9b4', 0, 0.06, 0);
    r.dough.scale.set(1, 0.6, 1); r.sq = 0;
    add(r, C(0.08, 0.06, 0.1), '#b0683a', 0.4, 0.05, -0.12); // купичка с брашно
  },
  steps: [
    { hint: 'Посипи брашно върху дъската', input: 'tap', need: 3, sfx: 'flour',
      stroke: r => { burst(r, 12, '#f4efe4', V(0.08, 0.22, 0), 0.35, 0.012, 0.1); r.flour.material.opacity = Math.min(0.85, r.flour.material.opacity + 0.3); } },
    { hint: 'Меси тестото: натискай с длани, ту с едната, ту с другата', input: 'alt', need: 12, sfx: 'thud',
      stroke: (r, dir) => { r.sq = 1; r.dir = dir; },
      update: (r, s) => { r.sq *= Math.pow(0.05, s.dt); const k = r.sq; r.dough.scale.set(1.05 + 0.3 * k + s.p * 0.15, 0.6 - 0.2 * k, 1 + 0.12 * k); r.dough.position.x = (r.dir || 0) * 0.03 * k; } },
    { hint: 'Оформи кръгла питка', input: 'circle', need: 2,
      update: (r, s) => { r.dough.rotation.y += s.spin * s.dt * 8; r.dough.scale.lerp(V(1.4, 0.33, 1.4), s.p * 0.1); } },
    { hint: 'Сложи питката на дървената лопата за фурната', input: 'push', need: 2, sfx: 'whoosh',
      start: r => { r.peel = add(r, B(0.3, 0.015, 0.3), '#8b6a45', 0, 0.01, -0.3); add(r, B(0.04, 0.03, 0.5), '#8b6a45', 0, 0.01, -0.68); },
      update: (r, s) => { r.dough.position.z += ((-0.3 * s.p) - r.dough.position.z) * s.dt * 6; r.dough.position.y = 0.03; } }
  ],
  doneText: 'Питката е готова за фурната! Мирише на топъл хляб.'
};

// ── Вода от кладенеца: ведрото се спуска в шахтата до водата на дъното и се изкачва обратно ──
const WELL = {
  title: 'Извади вода от кладенеца', kicker: 'Изворът',
  build(r) {
    const o = r.opts || {}, w = o.well;
    r.d = o.d || 0.35; r.wy = w ? w.waterY - w.h : -2.2; r.top = 1.15;
    if (w && w.bucket) { w.bucket.visible = false; w.rope.visible = false; }
    r.bucket = new THREE.Group(); r.rig.add(r.bucket);
    const bk = new THREE.Mesh(C(0.17, 0.13, 0.26, 12), mat('#7a5232', { tex: 'wood' })); r.bucket.add(bk);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 4, 14, Math.PI), mat('#4a4038')); hd.position.y = 0.13; r.bucket.add(hd);
    r.bw = new THREE.Mesh(new THREE.CircleGeometry(0.15, 14), mat('#3f7f9a', { roughness: 0.2 })); r.bw.rotation.x = -Math.PI / 2; r.bw.position.y = 0.1; r.bw.visible = false; r.bucket.add(r.bw);
    r.rope = add(r, C(0.012, 0.012, 1, 5), '#c9b48a', 0, 0, -r.d);
    for (const m of [r.bucket, r.rope]) m.traverse(x => { x.renderOrder = -3; });
    r.jar = add(r, C(0.12, 0.15, 0.35, 10), '#b0683a', 0.42, 0.18, 0.1);
    r.water = add(r, C(0.1, 0.1, 0.01, 10), new THREE.MeshLambertMaterial({ color: '#3f7f9a' }), 0.42, 0.04, 0.1);
    r.by = 0.15; r.bx = 0; r.bz = -r.d;
  },
  steps: [
    { hint: 'Спусни ведрото надолу в кладенеца: задръж', input: 'hold', need: 2,
      update: (r, s) => { r.by = 0.15 + (r.wy + 0.08 - 0.15) * s.p; r.bucket.rotation.z = Math.sin(r.by * 3) * 0.06;
        if (s.p > 0.98 && !r.spl) { r.spl = 1; sfx('splash'); r.opts.well && r.opts.well.splash(); r.bw.visible = true; } } },
    { hint: 'Изтегли въжето: ръка след ръка. Гледай как ведрото се изкачва!', input: 'alt', need: 16, sfx: 'creak',
      start: r => r.view([0, 0.8, -0.42], [0, -3, -r.d]),
      update: (r, s) => { r.by = r.wy + 0.08 + (0.15 - r.wy - 0.08) * s.p; r.bucket.rotation.z = Math.sin(s.p * 40) * 0.05;
        if (Math.random() < 0.25 && r.by < -0.3) burst(r, 1, '#bfe6f0', V(0, r.by - 0.12, -r.d), 0.05, 0.012, -2); },
      hands: (h, s) => { h.L.position.lerp(V(-0.06, 0.2 + (s.dir < 0 ? 0.16 : 0), -0.25), s.dt * 10); h.R.position.lerp(V(0.06, 0.2 + (s.dir > 0 ? 0.16 : 0), -0.25), s.dt * 10); } },
    { hint: 'Излей водата в стомната', input: 'tap', need: 1, sfx: 'pour',
      start: r => r.view([0, 0.85, 0.55], [0.3, 0.05, -0.1]),
      update: (r, s) => { r.bx = 0.32; r.bz = -0.05; r.by = 0.42; r.bucket.rotation.z = -0.3; } }
  ],
  done(r) { r.bx = 0.32; r.bz = -0.05; r.by = 0.42; r.bucket.rotation.z = -1.2; r.bw.visible = false; r.water.position.y = Math.min(0.2, r.water.position.y + 0.004); r.rope.visible = false; r.bucket.position.set(r.bx, r.by, r.bz); },
  cleanup(r) { const w = r.opts && r.opts.well; if (w && w.bucket) { w.bucket.visible = true; w.rope.visible = true; } },
  doneText: 'Стомната е пълна със студена вода от дъното на кладенеца!'
};
for (const st of WELL.steps) {
  const u = st.update;
  st.update = (r, s) => { u(r, s); r.bucket.position.set(r.bx, r.by, r.bz); const top = r.top, len = Math.max(0.05, top - r.by - 0.13); r.rope.scale.y = len; r.rope.position.set(r.bx, top - len / 2, r.bz); };
}

// ── Хомот: дялане, рендосване, шлифоване ──
function beam(r, len = 0.9) {
  r.beam = add(r, B(len, 0.12, 0.14), '#8b6a45', 0, 0.06, 0);
  r.groove = add(r, B(0.32, 0.001, 0.142), '#5a3b1f', 0, 0.121, 0);
  r.groove.visible = false;
}
function tools(r) {
  // длето в лявата ръка, чук в дясната
  r.chisel = new THREE.Group();
  add(r, B(0.02, 0.02, 0.12), '#9aa0a6', 0, -0.03, -0.06, r.chisel).rotation.x = 0.9;
  add(r, C(0.016, 0.016, 0.1, 6), '#6b4a2b', 0, 0.02, 0.0, r.chisel).rotation.x = 0.9;
  r.hands.L.add(r.chisel);
  r.mallet = new THREE.Group();
  add(r, B(0.1, 0.06, 0.06), '#7a5232', 0, 0.02, -0.08, r.mallet);
  add(r, C(0.012, 0.012, 0.14, 6), '#6b4a2b', 0, 0, -0.02, r.mallet).rotation.x = Math.PI / 2;
  r.hands.R.add(r.mallet);
  r.plane = new THREE.Group();
  add(r, B(0.08, 0.06, 0.22), '#9a7a4a', 0, 0.03, 0, r.plane); add(r, B(0.03, 0.05, 0.03), '#6b4a2b', 0, 0.08, 0.06, r.plane);
  r.plane.visible = false; r.rig.add(r.plane);
  r.stone = add(r, B(0.08, 0.04, 0.06), '#8a8278', 0, -0.02, -0.04, r.hands.R); r.stone.visible = false;
}
const carve = { hint: 'Издълбай извивката: удряй длетото с чука', input: 'tap', need: 6, sfx: 'chop',
  start: r => { r.groove.visible = true; },
  stroke: (r, d, p) => { burst(r, 6, '#c8a46a', V(-0.02, 0.14, 0), 0.6, 0.02, 1.2); r.groove.scale.y = 1; r.groove.geometry.dispose(); r.groove.geometry = B(0.32, 0.001 + p * 0.05, 0.142); r.groove.position.y = 0.121 - p * 0.025; },
  hands: (h, s) => { h.L.position.lerp(V(-0.04, 0.2, 0.06), s.dt * 10); h.L.rotation.x = -0.6; h.R.position.lerp(V(0.06, 0.3 + s.ph * 0.18, 0.1), s.dt * 18); h.R.rotation.x = -0.3 - s.ph * 0.6; } };
const planeSt = (need = 8) => ({ hint: 'Изрендосай дървото: бутай рендето напред', input: 'push', need, sfx: 'plane',
  start: r => { if (r.chisel) { r.chisel.visible = false; r.mallet.visible = false; r.hands.L.rotation.x = 0; r.hands.R.rotation.x = 0; } r.plane.visible = true; },
  stroke: (r, d, p) => { burst(r, 4, '#e0c088', V(0, 0.2, -0.1), 0.3, 0.03, 0.9); if (!r.bm) r.beam.material = r.bm = r.beam.material.clone(); lerpC(r.bm, '#8b6a45', '#d9b884', p); },
  update: (r, s) => { r.plane.position.set(0, 0.12, 0.12 - s.ph * 0.35); },
  hands: (h, s) => { const z = 0.12 - s.ph * 0.35; h.L.position.lerp(V(-0.05, 0.22, z + 0.06), s.dt * 16); h.R.position.lerp(V(0.05, 0.22, z + 0.12), s.dt * 16); } });
const sand = { hint: 'Изглади с камък, докато стане като коприна', input: 'alt', need: 8, sfx: 'flour',
  start: r => { r.plane.visible = false; r.stone.visible = true; },
  hands: (h, s) => { h.R.position.lerp(V(s.dir * 0.2, 0.15, 0.02), s.dt * 8); h.L.position.lerp(V(-0.3, 0.14, 0.14), s.dt * 6); } };

const YOKE = {
  title: 'Направи хомот с Йосиф', kicker: 'Работилницата',
  build(r) { bench(r); beam(r); tools(r); },
  steps: [carve, planeSt(8), sand],
  doneText: 'Хомотът е гладък и лек. Воловете няма да се нараняват!'
};
const PLANE = {
  title: 'Изрендосай дъската', kicker: 'Работилницата',
  build(r) { bench(r); beam(r, 1.0); r.beam.scale.set(1, 0.4, 2); r.beam.position.y = 0.025; tools(r); r.chisel.visible = false; r.mallet.visible = false; },
  steps: [planeSt(10), { hint: 'Прокарай длан по дъската: гладка ли е?', input: 'tap', need: 3,
    hands: (h, s) => { h.R.position.lerp(V(-0.35 + s.p * 0.7, 0.09, 0.02), s.dt * 5); h.L.position.lerp(V(-0.3, 0.1, 0.2), s.dt * 5); } }],
  doneText: 'Гладка като коприна!'
};

// ── Рязане с трион ──
const SAW = {
  title: 'Отрежи дъската', kicker: 'Работилницата',
  build(r) {
    bench(r);
    r.board = add(r, B(0.9, 0.04, 0.3), '#b58a55', 0, 0.02, 0);
    r.piece = add(r, B(0.3, 0.04, 0.3), '#b58a55', 0.6, 0.02, 0);
    r.line = add(r, B(0.004, 0.001, 0.3), '#2b1d12', 0.45, 0.041, 0);
    r.saw = new THREE.Group();
    add(r, B(0.004, 0.09, 0.45), '#b8bcc0', 0, 0, -0.2, r.saw); add(r, B(0.03, 0.08, 0.1), '#6b4a2b', 0, 0.03, 0.06, r.saw);
    r.saw.position.set(0.45, 0.09, 0.1); r.rig.add(r.saw); r.cut = 0;
  },
  steps: [
    { hint: 'Режи по линията: напред и назад', input: 'alt', need: 14, sfx: 'saw',
      stroke: (r, d, p) => { r.cut = p; burst(r, 3, '#e0c088', V(0.45, 0.05, 0.16), 0.15, 0.008, 0.2); },
      update: (r, s) => { r.saw.position.z += ((s.dir > 0 ? 0.0 : 0.22) - r.saw.position.z) * s.dt * 12; r.saw.position.y = 0.09 - r.cut * 0.06; },
      hands: (h, s) => { h.R.position.lerp(V(0.45, 0.16, 0.2 + (s.dir > 0 ? 0 : 0.22)), s.dt * 12); h.L.position.lerp(V(0.1, 0.07, 0.05), s.dt * 6); } },
    { hint: 'Хвани отрязаното парче', input: 'tap', need: 1,
      update: (r, s) => { r.saw.visible = false; } }
  ],
  done(r) { r.piece.position.y = Math.max(-0.4, r.piece.position.y - 0.01); r.piece.rotation.z = Math.min(0.8, r.piece.rotation.z + 0.03); },
  doneText: 'Право и точно, както учи Йосиф!'
};

// ── Мелене на жито с ръчна мелница ──
const GRIND = {
  title: 'Смели житото', kicker: 'Ръчната мелница',
  build(r) {
    add(r, C(0.26, 0.28, 0.06, 18), '#8a8278', 0, -0.03, 0);
    r.pile = add(r, new THREE.TorusGeometry(0.25, 0.04, 6, 18), '#f1e8d6', 0, 0.0, 0); r.pile.rotation.x = Math.PI / 2; r.pile.scale.set(1, 1, 0.1);
    r.upper = new THREE.Group(); r.upper.position.set(0, 0.04, 0); r.rig.add(r.upper);
    add(r, C(0.22, 0.22, 0.07, 18), '#9a9288', 0, 0, 0, r.upper);
    add(r, C(0.035, 0.035, 0.075, 8), '#3a3430', 0, 0.002, 0, r.upper);
    add(r, C(0.018, 0.018, 0.14, 6), '#6b4a2b', 0.16, 0.09, 0, r.upper);
    r.ang = 0; r.gt = 0;
  },
  steps: [
    { hint: 'Сипи жито в отвора на камъка', input: 'tap', need: 3, sfx: 'flour',
      stroke: r => burst(r, 10, '#d9b45a', V(0, 0.2, 0), 0.1, 0.012, 0.1) },
    { hint: 'Върти горния камък за дръжката', input: 'circle', need: 3,
      update: (r, s) => { r.ang += s.spin * s.dt * 9 + (s.held ? s.dt * 3 : 0); r.upper.rotation.y = r.ang; r.pile.scale.z = 0.1 + s.p * 2; r.gt -= s.dt; if ((s.spin > 0.15 || s.held) && r.gt < 0) { sfx('grind'); r.gt = 0.45; } },
      hands: (h, s, r) => { const a = r.upper.rotation.y; h.R.position.lerp(V(Math.cos(a) * 0.16, 0.18, -Math.sin(a) * 0.16), s.dt * 14); h.L.position.lerp(V(-0.3, 0.06, 0.12), s.dt * 6); } }
  ],
  doneText: 'Меко бяло брашно за хляба на цялото семейство!'
};

// ── Грънчарското колело ──
const POTTERY = {
  title: 'Направи гърне на колелото', kicker: 'Грънчарницата',
  build(r) {
    r.wheel = add(r, C(0.3, 0.3, 0.04, 20), '#7a5232', 0, -0.02, 0);
    add(r, B(0.05, 0.01, 0.02), '#5a3b1f', 0.25, 0.001, 0, r.wheel);
    r.clay = add(r, C(0.1, 0.12, 0.12, 14), '#b0683a', 0, 0.06, 0);
    r.spinA = 0;
  },
  steps: [
    { hint: 'Завърти колелото', input: 'circle', need: 2,
      update: (r, s) => { r.spinA += (s.spin + (s.held ? 0.5 : 0)) * s.dt * 14; r.wheel.rotation.y = r.spinA; r.clay.rotation.y = r.spinA; } },
    { hint: 'Оформи гърнето с мокри ръце', input: 'hold', need: 2.5,
      update: (r, s) => { r.spinA += s.dt * 9; r.wheel.rotation.y = r.spinA; r.clay.rotation.y = r.spinA; r.clay.scale.set(1 - s.p * 0.15, 1 + s.p * 1.6, 1 - s.p * 0.15); r.clay.position.y = 0.06 + s.p * 0.1; },
      hands: (h, s) => { const y = 0.1 + s.p * 0.12; h.L.position.lerp(V(-0.12, y, 0.02), s.dt * 8); h.R.position.lerp(V(0.12, y, 0.02), s.dt * 8); } },
    { hint: 'Отрежи гърнето от колелото с конец', input: 'tap', need: 1, sfx: 'whoosh' }
  ],
  doneText: 'Хубаво гърне! Сега ще изсъхне и ще се изпече в пещта.'
};

// ── Погали овцата ──
const PET = {
  title: 'Погали овцата', kicker: 'Кошарата',
  build(r) {
    r.sheep = new THREE.Group(); r.rig.add(r.sheep);
    const w = add(r, new THREE.IcosahedronGeometry(0.32, 1), '#efe9dc', 0, -0.05, -0.15, r.sheep); w.scale.set(1, 0.85, 1.3);
    r.head = add(r, B(0.16, 0.2, 0.22), '#3a2e26', 0, 0.1, 0.25, r.sheep);
    for (const s of [-1, 1]) add(r, B(0.1, 0.03, 0.05), '#3a2e26', s * 0.1, 0.16, 0.22, r.sheep);
    r.sheep.rotation.y = 0.5;
  },
  steps: [{ hint: 'Погали я нежно по вълната', input: 'alt', need: 6, sfx: 'flour',
    stroke: (r, d, p) => { if (p >= 1) sfx('bleat'); },
    update: (r, s) => { r.head.rotation.x = Math.sin(s.t * 2) * 0.15; r.head.rotation.y = s.p * 0.4; },
    hands: (h, s) => { h.R.position.lerp(V(s.dir * 0.12, 0.25, -0.1), s.dt * 6); h.L.position.lerp(V(-0.3, 0.05, 0.2), s.dt * 6); } }],
  doneText: 'Овчицата притваря очи от удоволствие. „Добрият пастир познава овцете си.“'
};


// ── Врата за вдовицата: дъски, свредел с лък, дървени клинове ──
const DOOR = {
  title: 'Направи врата', kicker: 'Работилницата',
  build(r) {
    bench(r, 1.3, 0.8);
    r.boards = [-0.22, 0, 0.22].map((x, i) => add(r, B(0.2, 0.03, 0.7), i === 1 ? '#a57c4a' : '#b58a55', x + (i - 1) * 0.25, 0.015, 0));
    r.cross = [-0.22, 0.22].map(z => { const c = add(r, B(0.68, 0.035, 0.09), '#8b6a45', 0, 0.05, z); c.visible = false; return c; });
    r.drill = new THREE.Group();
    add(r, C(0.008, 0.008, 0.2, 6), '#6b4a2b', 0, 0.1, 0, r.drill);
    const bow = add(r, B(0.32, 0.015, 0.015), '#7a5232', 0.12, 0.1, 0.06, r.drill); bow.rotation.y = 0.3;
    r.drill.position.set(-0.2, 0.06, -0.22); r.drill.visible = false; r.rig.add(r.drill);
    r.pegs = [];
    tools(r); r.chisel.visible = false; r.mallet.visible = false;
  },
  steps: [
    { hint: 'Подреди дъските плътно една до друга', input: 'push', need: 3, sfx: 'thud',
      stroke: (r, d, p) => { r.boards.forEach((b, i) => { b.position.x = (i - 1) * (0.2 + 0.25 * (1 - p)); }); },
      hands: (h, s) => { h.L.position.lerp(V(-0.42, 0.08, 0.05), s.dt * 8); h.R.position.lerp(V(0.42, 0.08, 0.05), s.dt * 8); } },
    { hint: 'Сложи напречните греди и пробий дупки: движи лъка на свредела напред-назад', input: 'alt', need: 12, sfx: 'saw',
      start: r => { r.cross.forEach(c => { c.visible = true; }); r.drill.visible = true; },
      stroke: (r, d, p) => { burst(r, 3, '#e0c088', V(r.drill.position.x, 0.07, r.drill.position.z), 0.2, 0.01, 0.4); const k = Math.floor(p * 3.99); r.drill.position.x = -0.2 + (k % 2) * 0.4; r.drill.position.z = k < 2 ? -0.22 : 0.22; },
      update: (r, s) => { r.drill.children[0].rotation.y += s.dt * 30 * s.dir; r.drill.children[1].position.x = 0.12 + s.dir * 0.08; },
      hands: (h, s, r) => { const p = r.drill.position; h.R.position.lerp(V(p.x + 0.14 + s.dir * 0.1, 0.16, p.z + 0.08), s.dt * 14); h.L.position.lerp(V(p.x, 0.26, p.z), s.dt * 10); } },
    { hint: 'Забий дървените клинове с чука', input: 'tap', need: 4, sfx: 'knock',
      start: r => { r.drill.visible = false; r.mallet.visible = true; },
      stroke: (r, d, p) => { const k = r.pegs.length; if (k < 4) { const peg = add(r, C(0.012, 0.012, 0.05, 6), '#5a3b1f', -0.2 + (k % 2) * 0.4, 0.07, k < 2 ? -0.22 : 0.22); r.pegs.push(peg); } burst(r, 4, '#c8a46a', V(0, 0.08, 0), 0.4, 0.01, 0.5); },
      hands: (h, s) => { h.L.position.lerp(V(-0.3, 0.1, 0.15), s.dt * 6); h.R.position.lerp(V(0.1, 0.22 + s.ph * 0.16, 0.05), s.dt * 18); h.R.rotation.x = -0.3 - s.ph * 0.5; } }
  ],
  doneText: 'Здрава врата! Ще пази дома на вдовицата.'
};

// ── Огън в пустинята: свредел с лък, искра, клонки ──
const FIRE = {
  title: 'Запали огън', kicker: 'Пещерата',
  build(r) {
    add(r, B(0.5, 0.03, 0.12), '#8b6a45', 0, 0.015, 0);
    r.tinder = add(r, new THREE.SphereGeometry(0.06, 6, 4), '#c9b07a', 0.05, 0.04, 0.1); r.tinder.scale.y = 0.5;
    r.spindle = add(r, C(0.01, 0.01, 0.22, 6), '#6b4a2b', 0, 0.13, 0);
    r.bow = add(r, B(0.42, 0.015, 0.015), '#7a5232', 0.18, 0.13, 0.08); r.bow.rotation.y = 0.2;
    r.sticks = new THREE.Group(); r.sticks.visible = false; r.rig.add(r.sticks);
    for (let i = 0; i < 6; i++) { const s = add(r, C(0.012, 0.012, 0.3, 5), '#5a3b1f', 0.05, 0.1, 0.1, r.sticks); s.rotation.set(0.5, i, 0.5); }
    r.flame = add(r, new THREE.ConeGeometry(0.07, 0.2, 6), mat('#ffb347', { emissive: '#ff7a1a', emissiveIntensity: 1.5 }), 0.05, 0.12, 0.1); r.flame.visible = false;
  },
  steps: [
    { hint: 'Търкай лъка напред-назад, докато задими', input: 'alt', need: 16, sfx: 'saw',
      stroke: (r, d, p) => { if (p > 0.4) burst(r, 2, '#8a8580', V(0, 0.03, 0), 0.08, 0.02, 0.5); },
      update: (r, s) => { r.spindle.rotation.y += s.dt * 40 * s.dir; r.bow.position.x += ((0.18 + s.dir * 0.12) - r.bow.position.x) * s.dt * 14; },
      hands: (h, s, r) => { h.R.position.lerp(V(r.bow.position.x + 0.15, 0.17, 0.12), s.dt * 14); h.L.position.lerp(V(0, 0.28, 0), s.dt * 8); } },
    { hint: 'Духни леко в искрата', input: 'tap', need: 3, sfx: 'whoosh',
      stroke: (r, d, p) => { burst(r, 6, '#ff9a3c', V(0.05, 0.05, 0.1), 0.15, 0.015, 0.6); r.tinder.material = mat(p > 0.6 ? '#ff8a3a' : '#d9a060', { emissive: '#ff5a10', emissiveIntensity: p }); },
      hands: (h, s) => { h.L.position.lerp(V(-0.08, 0.06, 0.22), s.dt * 6); h.R.position.lerp(V(0.18, 0.06, 0.22), s.dt * 6); } },
    { hint: 'Сложи сухи клонки, задръж ги внимателно', input: 'hold', need: 1.5, sfx: 'fire',
      start: r => { r.sticks.visible = true; r.spindle.visible = false; r.bow.visible = false; },
      update: (r, s) => { if (s.p > 0.3) { r.flame.visible = true; r.flame.scale.setScalar(0.5 + s.p + Math.sin(s.t * 20) * 0.1); } } }
  ],
  done(r, t) { r.flame.visible = true; r.flame.scale.setScalar(1.4 + Math.sin(t * 20) * 0.15); if (Math.random() < 0.2) burst(r, 1, '#ffb347', V(0.05, 0.2, 0.1), 0.05, 0.02, 0.8); },
  doneText: 'Огънят гори. Нощта в пустинята е студена.'
};

// ── Измий се в реката ──
const WASH = {
  title: 'Влез в реката', kicker: 'Йордан',
  build(r) {
    r.water = add(r, B(2.4, 0.02, 1.6), mat('#3f7f92', { transparent: true, opacity: 0.75 }), 0, 0, -0.3);
  },
  steps: [
    { hint: 'Загреби вода с двете шепи', input: 'hold', need: 1.2, sfx: 'splash',
      hands: (h, s) => { const y = 0.02 + (1 - s.p) * 0.1; h.L.position.lerp(V(-0.06, y, 0.05), s.dt * 6); h.R.position.lerp(V(0.06, y, 0.05), s.dt * 6); } },
    { hint: 'Измий лицето си', input: 'push', need: 3, sfx: 'splash',
      stroke: r => burst(r, 10, '#bfe6f0', V(0, 0.3, 0.4), 0.3, 0.015, 0.6),
      hands: (h, s) => { const y = 0.1 + s.ph * 0.4; h.L.position.lerp(V(-0.06, y, 0.1 + s.ph * 0.4), s.dt * 14); h.R.position.lerp(V(0.06, y, 0.1 + s.ph * 0.4), s.dt * 14); } }
  ],
  doneText: 'Водата на Йордан е студена и чиста.'
};

// ── Доене на козата ──
const MILK = {
  title: 'Издой козата', kicker: 'Кошарата',
  build(r) {
    const goat = new THREE.Group();
    add(r, B(0.5, 0.34, 1.0), '#e9e2d6', 0, 0.48, -0.25, goat);
    for (const [x, z] of [[-0.17, -0.65], [0.17, -0.65], [-0.17, 0.15], [0.17, 0.15]]) add(r, C(0.035, 0.03, 0.42, 6), '#d9d0c0', x, 0.2, z, goat);
    r.udder = add(r, new THREE.SphereGeometry(0.11, 10, 8), '#e8b8a8', 0, 0.28, 0.08, goat);
    for (const s of [-1, 1]) add(r, C(0.018, 0.012, 0.08, 6), '#e0a090', s * 0.05, 0.18, 0.1, goat);
    r.rig.add(goat);
    r.pail = add(r, C(0.13, 0.11, 0.2, 14), '#8a6a45', 0, 0.02, 0.12);
    r.milk = add(r, C(0.12, 0.12, 0.01, 14), '#f8f4ea', 0, -0.07, 0.12);
  },
  steps: [
    { hint: 'Погали козата, за да се успокои', input: 'alt', need: 4, sfx: 'bleat',
      hands: (h, s) => { h.R.position.lerp(V(s.dir * 0.12, 0.62, -0.2), s.dt * 8); h.L.position.lerp(V(-0.3, 0.3, 0.2), s.dt * 5); } },
    { hint: 'Дои: стискай ту с лявата, ту с дясната ръка', input: 'alt', need: 14, sfx: 'pour',
      stroke: (r, d, p) => { burst(r, 3, '#ffffff', V(d * 0.05, 0.12, 0.11), 0.02, 0.008, -0.5); r.milk.position.y = -0.07 + p * 0.15; },
      hands: (h, s) => { const a = s.dir < 0, y = 0.17; h.L.position.lerp(V(-0.06, a ? y - 0.04 : y, 0.12), s.dt * 14); h.R.position.lerp(V(0.06, a ? y : y - 0.04, 0.12), s.dt * 14); } }
  ],
  doneText: 'Пълна кофа прясно мляко!'
};

// ── Бране на маслини ──
const OLIVES = {
  title: 'Обери маслините', kicker: 'Маслиновата горичка',
  build(r) {
    r.branch = new THREE.Group();
    add(r, C(0.025, 0.04, 1.2, 6), '#6b5541', 0, 0, 0, r.branch).rotation.z = Math.PI / 2;
    r.fruit = [];
    for (let i = 0; i < 16; i++) {
      const x = -0.55 + Math.random() * 1.1, y = -0.05 - Math.random() * 0.12;
      const lf = add(r, B(0.12, 0.01, 0.03), '#7d8f5a', x, y + 0.03, (Math.random() - 0.5) * 0.1, r.branch); lf.rotation.z = Math.random() * 2;
      r.fruit.push(add(r, new THREE.SphereGeometry(0.022, 6, 5), i % 3 ? '#4a5a2a' : '#2a2030', x, y, (Math.random() - 0.5) * 0.1, r.branch));
    }
    r.branch.position.set(0, 0.55, -0.35); r.rig.add(r.branch);
    r.basket = add(r, C(0.2, 0.15, 0.18, 14), '#b8964a', 0, -0.35, 0.05);
    r.stick = add(r, C(0.012, 0.012, 1.2, 5), '#8b6a45', 0.25, 0.3, 0.1); r.stick.rotation.x = -0.9;
    r.fallen = 0;
  },
  steps: [
    { hint: 'Удряй клона с пръта, за да паднат маслините', input: 'tap', need: 6, sfx: 'knock',
      stroke: (r, d, p) => { const n = Math.floor(p * r.fruit.length * 0.75); for (; r.fallen < n; r.fallen++) r.fruit[r.fallen].userData.fall = 0.001; },
      update: (r, s) => { r.branch.rotation.x = Math.sin(s.t * 30) * 0.04 * s.ph; r.stick.rotation.x = -0.9 - s.ph * 0.5; for (const f of r.fruit) if (f.userData.fall) { f.userData.fall += s.dt * 2; f.position.y -= f.userData.fall * s.dt * 3; if (f.position.y < -0.9) f.visible = false; } },
      hands: (h, s) => { h.R.position.lerp(V(0.22, 0.22 + s.ph * 0.1, 0.25), s.dt * 14); h.L.position.lerp(V(0.12, 0.12, 0.35), s.dt * 10); } },
    { hint: 'Събери останалите с ръце в кошницата', input: 'tap', need: 4, sfx: 'flour',
      start: r => { r.stick.visible = false; },
      stroke: (r, d, p) => { for (const f of r.fruit) if (!f.userData.fall) { f.userData.fall = 0.001; break; } },
      update: (r, s) => { for (const f of r.fruit) if (f.userData.fall) { f.userData.fall += s.dt * 2; f.position.y -= f.userData.fall * s.dt * 3; if (f.position.y < -0.9) f.visible = false; } },
      hands: (h, s) => { h.R.position.lerp(V(0.1 - s.ph * 0.1, 0.48 - s.ph * 0.4, -0.3 + s.ph * 0.3), s.dt * 12); h.L.position.lerp(V(-0.2, 0.0, 0.2), s.dt * 6); } }
  ],
  doneText: 'Кошницата е пълна. Ще станат на чисто масло.'
};

// ── Писане на восъчна дъсчица ──
const WRITE = {
  title: 'Напиши буквите', kicker: 'Училището в синагогата',
  build(r) {
    bench(r, 0.8, 0.5, '#6b4a2b');
    add(r, B(0.4, 0.02, 0.28), '#7a5232', 0, 0.01, 0.05);
    r.wax = add(r, B(0.36, 0.005, 0.24), '#c9a24a', 0, 0.023, 0.05);
    r.stylus = add(r, C(0.006, 0.002, 0.16, 5), '#3a2a17', 0.05, 0.08, 0.08); r.stylus.rotation.x = 0.5;
    r.lines = [];
  },
  steps: [
    { hint: 'Изпиши буквите: движи стилуса наляво и надясно', input: 'alt', need: 12, sfx: 'saw',
      stroke: (r, d, p) => { const k = r.lines.length, row = Math.floor(k / 6), col = k % 6; if (row < 3) r.lines.push(add(r, B(0.03, 0.002, 0.004), '#6b4a14', -0.12 + col * 0.05, 0.027, -0.03 + row * 0.06)); },
      update: (r, s) => { const k = r.lines.length; r.stylus.position.set(-0.1 + (k % 6) * 0.05 + s.dir * 0.015, 0.08, -0.02 + Math.floor(k / 6) * 0.06); },
      hands: (h, s, r) => { h.R.position.lerp(V(r.stylus.position.x + 0.03, 0.1, r.stylus.position.z + 0.08), s.dt * 12); h.L.position.lerp(V(-0.22, 0.04, 0.12), s.dt * 6); } },
    { hint: 'Покажи дъсчицата на учителя', input: 'push', need: 1, sfx: 'chime' }
  ],
  doneText: '„Шема Исраел“: първите думи са написани!'
};

// ── Рибарска мрежа ──
const NET = {
  title: 'Хвърли мрежата', kicker: 'Брегът',
  build(r) {
    r.water = add(r, B(3, 0.02, 2.4), mat('#3f7f92', { transparent: true, opacity: 0.8 }), 0, -0.4, -1.2);
    r.net = add(r, new THREE.CircleGeometry(0.4, 16), mat('#d9cdb2', { wireframe: true }), 0, 0.1, 0.1); r.net.rotation.x = -Math.PI / 2;
    r.fish = [];
    for (let i = 0; i < 5; i++) { const f = add(r, new THREE.SphereGeometry(0.05, 8, 5), '#a8b4b8', (Math.random() - 0.5) * 0.6, -0.35, -1.2 + (Math.random() - 0.5) * 0.4); f.scale.set(0.6, 0.5, 1.8); f.visible = false; r.fish.push(f); }
  },
  steps: [
    { hint: 'Хвърли мрежата далеч във водата', input: 'push', need: 2, sfx: 'whoosh',
      stroke: (r, d, p) => { if (p >= 1) { sfx('splash'); burst(r, 14, '#bfe6f0', V(0, -0.35, -1.2), 0.5, 0.02, 0.8); } },
      update: (r, s) => { const k = Math.min(1, s.p); r.net.position.set(0, 0.1 + Math.sin(k * Math.PI) * 0.4 - k * 0.45, 0.1 - k * 1.3); r.net.scale.setScalar(1 + k * 1.5); },
      hands: (h, s) => { h.L.position.lerp(V(-0.1, 0.15 + s.ph * 0.2, 0.15 - s.ph * 0.2), s.dt * 12); h.R.position.lerp(V(0.1, 0.15 + s.ph * 0.2, 0.15 - s.ph * 0.2), s.dt * 12); } },
    { hint: 'Изтегли мрежата: ръка след ръка', input: 'alt', need: 12, sfx: 'splash',
      start: r => { r.fish.forEach(f => { f.visible = true; }); },
      update: (r, s) => { const k = s.p; r.net.position.set(0, -0.35 + k * 0.3, -1.2 + k * 1.2); r.net.scale.setScalar(2.5 - k * 1.4); r.fish.forEach((f, i) => { f.position.z = r.net.position.z + Math.sin(i * 2) * 0.2; f.position.y = r.net.position.y + 0.02; f.rotation.y = Math.sin(s.t * 12 + i) * 0.5; }); } }
  ],
  doneText: 'Пет риби! Рибарят се смее от радост.'
};

// ── Пране в реката ──
const LAUNDRY = {
  title: 'Изпери дрехите', kicker: 'Реката',
  build(r) {
    r.water = add(r, B(2.4, 0.02, 1.4), mat('#3f7f92', { transparent: true, opacity: 0.8 }), 0, -0.02, -0.4);
    r.stone = add(r, new THREE.DodecahedronGeometry(0.28, 1), '#a89474', 0, -0.12, 0); r.stone.scale.y = 0.5;
    r.cloth = add(r, B(0.42, 0.015, 0.3), '#c8b89a', 0, 0.035, 0.02);
  },
  steps: [
    { hint: 'Натопи дрехата във водата', input: 'hold', need: 1, sfx: 'splash',
      update: (r, s) => { r.cloth.position.set(0, 0.035 - s.p * 0.08, 0.02 - s.p * 0.35); } },
    { hint: 'Търкай дрехата върху камъка', input: 'alt', need: 12, sfx: 'flour',
      start: r => { r.cloth.position.set(0, 0.035, 0.02); },
      stroke: (r, d, p) => { burst(r, 4, '#ffffff', V(0, 0.06, 0.02), 0.15, 0.012, 0.3); r.cloth.material = mat(p > 0.5 ? '#efe7d6' : '#ddd2bb'); },
      update: (r, s) => { r.cloth.position.x = s.dir * 0.06; },
      hands: (h, s) => { h.L.position.lerp(V(-0.1 + s.dir * 0.06, 0.07, 0.04), s.dt * 14); h.R.position.lerp(V(0.1 + s.dir * 0.06, 0.07, 0.04), s.dt * 14); } },
    { hint: 'Изстискай водата', input: 'circle', need: 1.5, sfx: 'pour',
      stroke: r => burst(r, 6, '#bfe6f0', V(0, 0.15, 0.1), 0.05, 0.01, -0.4),
      update: (r, s) => { r.cloth.position.set(0, 0.2, 0.1); r.cloth.rotation.y += s.dt * 4 * s.spin; r.cloth.scale.set(1 - s.p * 0.6, 1 + s.p * 2, 1 - s.p * 0.3); } }
  ],
  doneText: 'Дрехите са чисти и ухаят на река.'
};

// ── Покрив от глина ──
const ROOF = {
  title: 'Поправи покрива', kicker: 'Покривът',
  build(r) {
    add(r, B(1.6, 0.06, 1.1), '#8b6a45', 0, -0.03, -0.2);
    for (let i = 0; i < 7; i++) add(r, C(0.03, 0.03, 1.1, 6), '#6b4a2b', -0.7 + i * 0.23, 0.03, -0.2).rotation.x = Math.PI / 2;
    r.mud = add(r, B(1.5, 0.04, 1.0), '#9a7a52', 0, 0.06, -0.2); r.mud.scale.set(0.05, 1, 0.05);
    r.roller = new THREE.Group();
    add(r, C(0.09, 0.09, 0.5, 12), '#9c9080', 0, 0, 0, r.roller).rotation.z = Math.PI / 2;
    r.roller.position.set(0, 0.17, 0.25); r.roller.visible = false; r.rig.add(r.roller);
  },
  steps: [
    { hint: 'Размажи глината с ръце между гредите', input: 'alt', need: 12, sfx: 'thud',
      stroke: (r, d, p) => { r.mud.scale.set(0.05 + p * 0.95, 1, 0.05 + p * 0.95); burst(r, 3, '#8a6a42', V(d * 0.2, 0.08, -0.1), 0.2, 0.015, 0.3); },
      hands: (h, s) => { h.L.position.lerp(V(-0.15 + s.dir * 0.15, 0.1, -0.05), s.dt * 10); h.R.position.lerp(V(0.15 + s.dir * 0.15, 0.1, -0.05), s.dt * 10); } },
    { hint: 'Изглади с каменния валяк: бутай напред', input: 'push', need: 5, sfx: 'stone',
      start: r => { r.roller.visible = true; },
      update: (r, s) => { r.roller.position.z = 0.25 - s.ph * 0.6; r.roller.rotation.x -= s.dt * 6 * s.ph; },
      hands: (h, s, r) => { const z = r.roller.position.z + 0.12; h.L.position.lerp(V(-0.18, 0.2, z), s.dt * 16); h.R.position.lerp(V(0.18, 0.2, z), s.dt * 16); } }
  ],
  doneText: 'Покривът е гладък. Дъждът няма да тече вътре.'
};

// ── Изцеление: ръцете върху болния ──
const HEAL = {
  title: 'Положи ръце', kicker: 'Изцеление',
  build(r) {
    r.mat = add(r, B(0.9, 0.06, 1.6), mat('#a8432f', { tex: 'cloth' }), 0, -0.25, -0.5);
    r.body = add(r, B(0.42, 0.18, 1.2), mat('#c9b48a', { tex: 'cloth' }), 0, -0.13, -0.55);
    r.head = add(r, new THREE.SphereGeometry(0.11, 12, 10), mat('#c99668', { tex: 'skin' }), 0, -0.1, 0.12);
    r.glow = add(r, new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0, depthWrite: false }), 0, -0.02, 0.05);
  },
  steps: [
    { hint: 'Хвани ръката му', input: 'push', need: 1, sfx: 'whoosh',
      hands: (h, s) => { h.R.position.lerp(V(0.12, -0.05, -0.15), s.dt * 6); h.L.position.lerp(V(-0.18, 0.08, 0.15), s.dt * 5); } },
    { hint: 'Помоли се на Отца: задръж', input: 'hold', need: 2, sfx: 'pray',
      update: (r, s) => { r.glow.material.opacity = s.p * 0.6; r.glow.scale.setScalar(1 + s.p * 2.5); },
      hands: (h, s) => { h.L.position.lerp(V(-0.06, 0.02, 0.08), s.dt * 5); h.R.position.lerp(V(0.06, 0.02, 0.08), s.dt * 5); } }
  ],
  done(r, t) { r.glow.material.opacity *= 0.97; r.head.position.y = Math.min(0.15, r.head.position.y + 0.006); r.body.rotation.x = Math.min(0.5, r.body.rotation.x + 0.01); burst(r, 1, '#fff2c0', V(0, 0.1, 0), 0.3, 0.012, 0.6); },
  doneText: 'Стани! Болестта си отиде.'
};

// ── Благословия и разчупване на хляба ──
const BREAK = {
  title: 'Благослови и разчупи хляба', kicker: 'Хлябът',
  build(r) {
    add(r, C(0.32, 0.26, 0.08, 18), mat('#8a6a45', { tex: 'wood' }), 0, -0.04, 0);
    r.L = add(r, C(0.14, 0.14, 0.06, 14, 1), '#d9a45a', -0.002, 0.03, 0); r.L.scale.x = 0.5;
    r.R = add(r, C(0.14, 0.14, 0.06, 14, 1), '#d9a45a', 0.002, 0.03, 0); r.R.scale.x = 0.5;
    r.L.position.x = -0.07; r.R.position.x = 0.07; r.glow = add(r, new THREE.SphereGeometry(0.25, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff4d0', transparent: true, opacity: 0, depthWrite: false }), 0, 0.3, 0);
  },
  steps: [
    { hint: 'Вдигни хляба и благослови: задръж', input: 'hold', need: 1.8, sfx: 'pray',
      update: (r, s) => { const y = 0.03 + s.p * 0.35; r.L.position.y = y; r.R.position.y = y; r.glow.material.opacity = s.p * 0.4; },
      hands: (h, s) => { const y = 0.05 + s.p * 0.35; h.L.position.lerp(V(-0.09, y, 0.02), s.dt * 8); h.R.position.lerp(V(0.09, y, 0.02), s.dt * 8); } },
    { hint: 'Разчупи хляба: дърпай ту наляво, ту надясно', input: 'alt', need: 6, sfx: 'crack',
      stroke: (r, d, p) => { burst(r, 4, '#c08a4a', V(0, 0.36, 0), 0.08, 0.01, 0.2); r.L.position.x = -0.07 - p * 0.12; r.R.position.x = 0.07 + p * 0.12; },
      hands: (h, s, r) => { h.L.position.lerp(V(r.L.position.x - 0.03, 0.38, 0.02), s.dt * 12); h.R.position.lerp(V(r.R.position.x + 0.03, 0.38, 0.02), s.dt * 12); } },
    { hint: 'Подай хляба напред', input: 'push', need: 2, sfx: 'whoosh',
      update: (r, s) => { r.R.position.z = -s.p * 0.5; r.L.position.z = -s.p * 0.5; } }
  ],
  doneText: 'Хлябът е благословен и разчупен.'
};

// ── Пълната мрежа: изтегли улова в лодката ──
const HAUL = {
  title: 'Изтегли пълната мрежа', kicker: 'Езерото',
  build(r) {
    add(r, B(1.2, 0.08, 0.2), mat('#5a4030', { tex: 'wood' }), 0, -0.04, 0.05);
    r.water = add(r, B(3, 0.02, 2.4), mat('#3d7a8e', { transparent: true, opacity: 0.85 }), 0, -0.45, -1.2);
    r.net = add(r, new THREE.SphereGeometry(0.34, 14, 10), mat('#d9cdb2', { wireframe: true }), 0, -0.55, -0.9);
    r.fish = [];
    for (let i = 0; i < 30; i++) { const f = add(r, new THREE.SphereGeometry(0.045, 7, 5), i % 3 ? '#a8b4b8' : '#c8c0a0', 0, 0, 0, r.net); f.position.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6); f.scale.set(0.6, 0.5, 1.8); r.fish.push(f); }
  },
  steps: [
    { hint: 'Мрежата е тежка! Дърпай: ръка след ръка', input: 'alt', need: 16, sfx: 'splash',
      stroke: (r, d, p) => { burst(r, 5, '#bfe6f0', V(0, -0.4, -0.9 + p * 0.6), 0.4, 0.015, 0.5); r.net.position.set(d * 0.03, -0.55 + p * 0.45, -0.9 + p * 0.6); },
      update: (r, s, t) => { r.fish.forEach((f, i) => { f.rotation.y = Math.sin(s.p * 20 + i) * 0.8; }); },
      hands: (h, s) => { h.L.position.lerp(V(-0.08, 0.05 + (s.dir < 0 ? 0.15 : 0), -0.05), s.dt * 12); h.R.position.lerp(V(0.08, 0.05 + (s.dir > 0 ? 0.15 : 0), -0.05), s.dt * 12); } },
    { hint: 'Изсипи рибата в лодката', input: 'push', need: 1, sfx: 'splash',
      update: (r, s) => { r.net.position.set(0, -0.1, 0.3 * s.p); r.net.rotation.x = s.p * 1.2; } }
  ],
  doneText: 'Толкова риба, че мрежата започва да се къса!'
};

// ── Умиване на нозете ──
const FEET = {
  title: 'Умий нозете', kicker: 'Горницата',
  build(r) {
    r.basin = add(r, C(0.32, 0.24, 0.16, 18), mat('#a8603a'), 0, -0.55, -0.1);
    r.water = add(r, C(0.29, 0.29, 0.01, 18), mat('#7aa8b8', { transparent: true, opacity: 0.8 }), 0, -0.49, -0.1);
    for (const x of [-0.08, 0.08]) { const f = add(r, B(0.09, 0.07, 0.26), mat('#b07f55', { tex: 'skin' }), x, -0.45, -0.12); f.name = 'foot'; }
    r.jug = add(r, C(0.07, 0.1, 0.25, 10), '#b0683a', 0.25, -0.2, 0.1);
    r.towel = add(r, B(0.5, 0.02, 0.18), mat('#efe6d2', { tex: 'cloth' }), -0.22, -0.3, 0.2);
  },
  steps: [
    { hint: 'Излей вода от каната', input: 'hold', need: 1.4, sfx: 'pour',
      update: (r, s) => { r.jug.position.set(0.1, -0.15, -0.1); r.jug.rotation.z = s.p * 1.6; if (Math.random() < 0.4) burst(r, 1, '#bfe6f0', V(0.05, -0.2, -0.1), 0.02, 0.01, -0.3); },
      hands: (h, s) => { h.R.position.lerp(V(0.12, -0.12, -0.08), s.dt * 8); h.L.position.lerp(V(-0.1, -0.3, 0), s.dt * 6); } },
    { hint: 'Измий нозете с ръце', input: 'circle', need: 1.6, sfx: 'splash',
      stroke: r => burst(r, 3, '#bfe6f0', V(0, -0.42, -0.1), 0.1, 0.01, 0.3) },
    { hint: 'Подсуши с кърпата', input: 'alt', need: 6, sfx: 'flour',
      start: r => { r.towel.position.set(0, -0.38, -0.12); },
      update: (r, s) => { r.towel.position.x = s.dir * 0.06; },
      hands: (h, s) => { h.L.position.lerp(V(-0.08 + s.dir * 0.06, -0.36, -0.1), s.dt * 12); h.R.position.lerp(V(0.08 + s.dir * 0.06, -0.36, -0.1), s.dt * 12); } }
  ],
  doneText: '„Ако Аз, Господ и Учител, умих нозете ви, и вие сте длъжни да миете нозете един на друг“ (Йоан 13:14).'
};

// ── Каменните делви в Кана ──
const JARS = {
  title: 'Напълни делвите', kicker: 'Кана',
  build(r) {
    r.jars = [];
    for (let i = 0; i < 3; i++) { const j = add(r, C(0.17, 0.13, 0.55, 14), mat('#d9cdb2', { tex: 'stone' }), -0.4 + i * 0.4, -0.3, -0.25); r.jars.push(j); }
    r.lv = []; for (let i = 0; i < 3; i++) { const l = add(r, C(0.15, 0.15, 0.01, 14), mat('#7aa8b8'), -0.4 + i * 0.4, -0.56, -0.25); r.lv.push(l); }
    r.bucket = add(r, C(0.1, 0.08, 0.16, 10), '#7a5232', 0.35, 0.05, 0.1);
  },
  steps: [0, 1, 2].map(k => ({ hint: k ? 'Още една делва: лей до горе' : 'Налей вода в делвата: лей до горе', input: 'hold', need: 1.2, sfx: 'pour',
    update: (r, s) => { r.bucket.position.set(-0.4 + k * 0.4 + 0.1, 0.12, -0.25); r.bucket.rotation.z = 1.4; r.lv[k].position.y = -0.56 + s.p * 0.5; if (Math.random() < 0.5) burst(r, 1, '#bfe6f0', V(-0.4 + k * 0.4, 0.05, -0.25), 0.02, 0.01, -0.3); },
    hands: (h, s) => { h.R.position.lerp(V(-0.3 + k * 0.4, 0.12, -0.2), s.dt * 8); h.L.position.lerp(V(-0.45 + k * 0.4, 0.05, -0.2), s.dt * 8); } })),
  done(r) { for (const l of r.lv) { l.material = mat('#6a1426', { roughness: 0.3 }); } },
  doneText: 'Делвите са пълни догоре. Сега почерпи и занеси на устроителя на пира.'
};

// ── Гребане ──
const ROW = {
  title: 'Греби', kicker: 'Лодката',
  build(r) {
    for (const s of [-1, 1]) { const o = add(r, B(0.05, 0.05, 1.6), mat('#5a4030', { tex: 'wood' }), s * 0.28, 0, -0.3); o.rotation.y = s * 0.2; r[s < 0 ? 'oL' : 'oR'] = o; }
    r.water = add(r, B(4, 0.02, 3), mat('#3d7a8e', { transparent: true, opacity: 0.85 }), 0, -0.5, -1);
  },
  steps: [
    { hint: 'Греби: дърпай веслата към себе си и пак напред', input: 'alt', need: 14, sfx: 'splash',
      stroke: (r, d) => burst(r, 6, '#bfe6f0', V(d * 0.6, -0.45, -0.9), 0.3, 0.015, 0.5),
      update: (r, s) => { const a = s.dir * 0.35; r.oL.rotation.y = 0.2 + a; r.oR.rotation.y = -0.2 - a; r.water.position.z = -1 + ((s.p * 6) % 1); },
      hands: (h, s) => { const z = 0.1 + s.dir * 0.12; h.L.position.lerp(V(-0.26, 0.02, z), s.dt * 10); h.R.position.lerp(V(0.26, 0.02, z), s.dt * 10); } }
  ],
  doneText: 'Лодката се плъзга по водата.'
};

// ── Изгубената драхма: запали светилника и помети ──
const BROOM = {
  title: 'Намери изгубената драхма', kicker: 'Притчата',
  build(r) {
    add(r, B(2, 0.02, 1.6), mat('#8a7a5a', { tex: 'ground' }), 0, -0.6, -0.4);
    r.lamp = add(r, C(0.06, 0.08, 0.05, 10), '#b0683a', -0.3, -0.05, 0.05);
    r.flame = add(r, new THREE.SphereGeometry(0.02, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffcc55' }), -0.3, 0, 0.05); r.flame.visible = false;
    r.broom = add(r, C(0.015, 0.015, 0.9, 6), '#8a6a45', 0.1, -0.2, -0.1); r.broom.rotation.x = 0.7;
    r.coin = add(r, C(0.03, 0.03, 0.006, 12), mat('#d6d0c0', { metalness: 0.8, roughness: 0.3 }), 0.25, -0.585, -0.5);
    r.dust = add(r, B(0.5, 0.01, 0.4), '#a8946a', 0.2, -0.585, -0.5);
  },
  steps: [
    { hint: 'Запали светилника', input: 'tap', need: 2, sfx: 'crack',
      end: r => { r.flame.visible = true; } },
    { hint: 'Мети внимателно: наляво и надясно', input: 'alt', need: 10, sfx: 'flour',
      stroke: (r, d, p) => { burst(r, 4, '#a8946a', V(0.2, -0.55, -0.5), 0.2, 0.012, 0.2); r.dust.scale.set(1 - p * 0.95, 1, 1 - p * 0.95); r.broom.position.x = 0.1 + d * 0.1; } },
    { hint: 'Ето я! Вдигни монетата', input: 'push', need: 1, sfx: 'coins',
      update: (r, s) => { r.coin.position.set(0.25, -0.585 + s.p * 0.6, -0.5 + s.p * 0.4); } }
  ],
  doneText: '„Радвайте се с мене, защото намерих изгубената драхма!“ (Лука 15:9)'
};

// ── Изгубената овца: вдигни я на рамене ──
const LIFT = {
  title: 'Вдигни овцата', kicker: 'Притчата',
  build(r) {
    r.sheep = new THREE.Group();
    add(r, new THREE.SphereGeometry(0.28, 12, 9), mat('#eee8dc', { tex: 'cloth' }), 0, 0, 0, r.sheep).scale.set(1, 0.8, 1.5);
    add(r, new THREE.SphereGeometry(0.11, 10, 8), '#3a3230', 0, 0.08, 0.42, r.sheep);
    r.sheep.position.set(0, -0.35, -0.4); r.rig.add(r.sheep);
    add(r, B(1.6, 0.4, 1), mat('#8a7e6a', { tex: 'stone', flatShading: true }), 0, -0.7, -0.6);
  },
  steps: [
    { hint: 'Освободи я от тръните: дърпай внимателно', input: 'alt', need: 6, sfx: 'bleat',
      stroke: r => burst(r, 3, '#5a6a3a', V(0, -0.3, -0.4), 0.2, 0.012, 0.3) },
    { hint: 'Вдигни я на раменете си: задръж', input: 'hold', need: 1.6, sfx: 'whoosh',
      update: (r, s) => { r.sheep.position.set(0, -0.35 + s.p * 0.75, -0.4 + s.p * 0.35); r.sheep.rotation.y = s.p * 1.5; },
      hands: (h, s) => { const y = -0.2 + s.p * 0.6; h.L.position.lerp(V(-0.2, y, -0.2 + s.p * 0.2), s.dt * 8); h.R.position.lerp(V(0.2, y, -0.2 + s.p * 0.2), s.dt * 8); } }
  ],
  doneText: '„Радвайте се с мене, защото намерих изгубената си овца!“ (Лука 15:6)'
};

// ── Масите на менячите ──
const TABLES = {
  title: 'Преобърни масите', kicker: 'Храмът',
  build(r) {
    r.table = new THREE.Group(); r.rig.add(r.table);
    add(r, B(1.1, 0.06, 0.6), mat('#7a5232', { tex: 'wood' }), 0, -0.05, -0.3, r.table);
    for (const [x, z] of [[-0.5, -0.55], [0.5, -0.55], [-0.5, -0.05], [0.5, -0.05]]) add(r, B(0.06, 0.8, 0.06), '#5a3a22', x, -0.45, z, r.table);
    r.coins = []; for (let i = 0; i < 14; i++) { const c = add(r, C(0.025, 0.025, 0.006, 10), mat('#d6b154', { metalness: 0.7, roughness: 0.3 }), -0.4 + Math.random() * 0.8, 0, -0.5 + Math.random() * 0.4, r.table); r.coins.push(c); }
  },
  steps: [
    { hint: 'Хвани ръба на масата', input: 'hold', need: 0.8,
      hands: (h, s) => { h.L.position.lerp(V(-0.3, 0.0, 0.0), s.dt * 8); h.R.position.lerp(V(0.3, 0.0, 0.0), s.dt * 8); } },
    { hint: '„Не правете дома на Моя Отец търговски дом!“ Бутни масата', input: 'push', need: 2, sfx: 'coins',
      update: (r, s) => { r.table.rotation.x = -s.p * 1.6; r.table.position.y = -s.p * 0.2; r.coins.forEach((c, i) => { c.position.y = -s.p * (0.5 + (i % 4) * 0.1); c.position.z = -0.5 - s.p * (0.3 + (i % 5) * 0.1); }); } }
  ],
  doneText: '„Домът Ми ще се нарече дом за молитва“ (Матей 21:13).'
};

// ── Свитъкът на пророк Исая ──
const SCROLL = {
  title: 'Разгъни свитъка', kicker: 'Синагогата',
  build(r) {
    add(r, B(0.9, 0.05, 0.5), mat('#6b4a2b', { tex: 'wood' }), 0, -0.03, 0);
    r.sheet = add(r, B(0.1, 0.005, 0.34), mat('#efe0bc', { tex: 'cloth' }), 0, 0.01, 0);
    r.rl = add(r, C(0.035, 0.035, 0.42, 10), '#e6d2a6', -0.05, 0.04, 0); r.rl.rotation.x = Math.PI / 2;
    r.rr = add(r, C(0.035, 0.035, 0.42, 10), '#e6d2a6', 0.05, 0.04, 0); r.rr.rotation.x = Math.PI / 2;
    r.lines = [];
    for (let i = 0; i < 9; i++) { const l = add(r, B(0.6, 0.002, 0.012), '#3a2a1a', 0, 0.014, -0.13 + i * 0.032); l.scale.x = 0.01; r.lines.push(l); }
  },
  steps: [
    { hint: 'Разгъни свитъка: дърпай ту лявата, ту дясната пръчка', input: 'alt', need: 8, sfx: 'flour',
      update: (r, s) => { const w = 0.1 + s.p * 0.6; r.sheet.scale.x = w / 0.1; r.rl.position.x = -w / 2; r.rr.position.x = w / 2; r.lines.forEach(l => { l.scale.x = Math.max(0.01, s.p * 0.95); }); },
      hands: (h, s, r) => { h.L.position.lerp(V(r.rl.position.x - 0.02, 0.06, 0.02), s.dt * 10); h.R.position.lerp(V(r.rr.position.x + 0.02, 0.06, 0.02), s.dt * 10); } },
    { hint: 'Намери мястото: „Дух Господен е върху Мене…“ Задръж', input: 'hold', need: 1.6, sfx: 'verse',
      update: (r, s) => { r.lines.forEach((l, i) => { l.material = mat(i === 3 && s.p > 0.3 ? '#a8432f' : '#3a2a1a'); }); } }
  ],
  doneText: 'Исая, глава 61. Всички очи в синагогата гледат към Тебе.'
};

// ── „Млъкни, утихни!“: вълните се успокояват ──
const CALM = {
  title: 'Запрети на вятъра и на морето', kicker: 'Бурята',
  build(r) {
    const g = new THREE.PlaneGeometry(6, 4, 30, 20); g.rotateX(-Math.PI / 2);
    r.sea = add(r, g, mat('#2a3e4a', { transparent: true, opacity: 0.9, roughness: 0.3 }), 0, -0.6, -1.6);
    r.base = Float32Array.from(g.attributes.position.array); r.amp = 0.35;
    add(r, B(1.3, 0.08, 0.2), mat('#4a3220', { tex: 'wood' }), 0, -0.05, 0.05);
  },
  steps: [
    { hint: 'Застани и протегни ръка над водата', input: 'push', need: 1, sfx: 'whoosh',
      hands: (h, s) => { h.R.position.lerp(V(0.1, 0.35, -0.35), s.dt * 6); h.L.position.lerp(V(-0.2, 0.05, 0.1), s.dt * 5); } },
    { hint: '„Млъкни, престани!“ Задръж', input: 'hold', need: 2.6, sfx: 'wave',
      update: (r, s) => { r.amp = 0.35 * (1 - s.p) + 0.01; },
      hands: (h, s) => { h.R.position.lerp(V(0.1 + s.p * 0.1, 0.4, -0.4), s.dt * 6); h.L.position.lerp(V(-0.1 - s.p * 0.1, 0.4, -0.4), s.dt * 6); } }
  ],
  tick(r, t) { const p = r.sea.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(r.base[i * 3] * 2 + t * 2.4) * r.amp + Math.cos(r.base[i * 3 + 2] * 3 + t * 3) * r.amp * 0.6); p.needsUpdate = true; },
  done(r) { r.amp *= 0.95; },
  doneText: 'Настана голяма тишина.'
};

// ── Молитва на колене ──
const PRAY = {
  title: 'Помоли се', kicker: 'Молитва',
  build(r) { add(r, new THREE.DodecahedronGeometry(0.5, 1), mat('#9a9078', { tex: 'stone', flatShading: true }), 0, -0.55, -0.9); },
  steps: [
    { hint: 'Събери ръцете си за молитва', input: 'push', need: 1, sfx: 'pray',
      hands: (h, s) => { h.R.position.lerp(V(0.05, 0.05, -0.38), s.dt * 5); h.L.position.lerp(V(-0.05, 0.05, -0.38), s.dt * 5); } },
    { hint: 'Задръж и се моли на Отца', input: 'hold', need: 3,
      hands: (h, s) => { h.R.position.lerp(V(0.04, 0.08 + s.p * 0.04, -0.36), s.dt * 5); h.L.position.lerp(V(-0.04, 0.08 + s.p * 0.04, -0.36), s.dt * 5); } }
  ],
  doneText: '„Отче…“'
};

export const ACTIVITIES = { pray: PRAY, calm: CALM, scroll: SCROLL, heal: HEAL, break: BREAK, haul: HAUL, feet: FEET, jars: JARS, row: ROW, broom: BROOM, lift: LIFT, tables: TABLES, milk: MILK, olives: OLIVES, write: WRITE, net: NET, laundry: LAUNDRY, roof: ROOF, door: DOOR, fire: FIRE, wash: WASH, knead: KNEAD, well: WELL, yoke: YOKE, plane: PLANE, saw: SAW, grind: GRIND, pottery: POTTERY, pet: PET };
