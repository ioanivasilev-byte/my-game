// ГЛАВА 20: Входът в Йерусалим (Матей 21:1-11; Лука 19:28-44).
import { sfx } from '../audio.js';
import { makeDonkey, makePalm } from '../models.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const COLT = [16, 128], OWNER = [18.5, 126.5], TROUGH = [-14, 116];
const KIDS = [[-6.5, 86], [6.5, 80], [-6.5, 74]];
const given = f => KIDS.filter((_, i) => f['k' + i]).length;
let donkey = null;

export default {
  n: 20,
  world: 'jerusalem', worldOpts: { time: 'day' },
  title: 'Глава 20 · Осанна!',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'crowd',
  spawn: { x: 0, z: 142, yaw: 0 },
  next: 'На другата сутрин Исус влиза в Храма. Там Го чакат търговци, свещеници, деца и една бедна вдовица.',

  introCine: [
    { fade: true, title: 'Глава 20', sub: 'Осанна!', cam: [30, 30, 170], to: [10, 22, 150], look: [0, 6, 40], dur: 6 },
    { cam: [-6, 2.5, 148], look: [0, 3, 60], dur: 9,
      text: { k: 'Пет дни преди Пасха. Исус и учениците стигат до Елеонския хълм. Оттам се вижда целият Йерусалим.', t: 'Неделя, пет дни преди Пасха. От Елеонския хълм Йерусалим се вижда цял: стените, покривите и златният Храм. Поклонниците пеят псалми по пътя.', f: 'Неделя преди Пасха. Пред вас е Йерусалим.' } }
  ],

  objectives: [
    { text: 'Отвържи осличето в селото, както каза на учениците', done: f => f.colt, at: [COLT[0] - 1.6, COLT[1]] },
    { text: 'Качи се на осличето', done: f => f.riding, show: f => f.colt, at: [COLT[0] - 1.2, COLT[1] + 0.6] },
    { text: 'Слез по пътя към града', done: f => f.hosanna, show: f => f.riding, at: [0, 106] },
    { text: 'Продължи надолу към града', done: f => f.pharisees, show: f => f.hosanna, at: [0, 98] },
    { text: 'Спри на склона и погледни към града', done: f => f.wept, show: f => f.pharisees, at: [0, 92] },
    { text: 'Влез през южната порта', done: f => f.finished, show: f => f.wept, at: [0, 60] },
    { text: f => `По желание: дай палмово клонче на децата (${given(f)} от 3)`, done: f => given(f) === 3, show: f => f.hosanna, at: f => { const i = KIDS.findIndex((_, k) => !f['k' + k]); return i < 0 ? null : [KIDS[i][0] + (KIDS[i][0] < 0 ? 1.4 : -1.4), KIDS[i][1]]; } },
    { text: 'По желание: напои осличето на коритото', done: f => f.drink, show: f => f.colt, at: [TROUGH[0] + 1.5, TROUGH[1]] }
  ],

  zones: [
    { id: 'hosanna', x: 0, z: 106, r: 5, when: f => f.riding && !f.hosanna, enter: api => hosanna(api) },
    { id: 'phar', x: 0, z: 98, r: 4, when: f => f.hosanna && !f.pharisees,
      enter: api => api.say([
        { name: 'Фарисей', voice: 'man', say: 'Учителю, смъмри учениците Си! Чуваш ли какво викат?' },
        { name: 'Исус', say: 'Исус отговаря:', quote: 'LUK.19.40' }
      ], () => api.set('pharisees')) },
    { id: 'view', x: 0, z: 92, r: 3.5, when: f => f.pharisees && !f.wept, enter: api => weep(api) },
    { id: 'gate', x: 0, z: 61, r: 4, when: f => f.wept && !f.finished, enter: api => gate(api) }
  ],

  spots: [
    { x: COLT[0] - 1.2, z: COLT[1] + 0.6, model: 'none', label: 'Качи се на осличето', when: f => f.colt && !f.riding, act: api => mount(api) },
    { x: TROUGH[0] + 1.5, z: TROUGH[1], model: 'none', label: 'Напой осличето', when: f => f.colt && !f.drink,
      act: api => { api.set('drink'); sfx('pour'); api.toast('Осличето пие жадно и после доволно тръсва уши.'); } },
    ...KIDS.map(([x, z], i) => ({ x: x + (x < 0 ? 1.4 : -1.4), z, model: 'none', label: 'Дай палмово клонче', when: f => f.hosanna && !f['k' + i],
      act: api => { api.set('k' + i); sfx('chime'); api.npc('kid' + i).pose = 'cheer'; api.toast(['„Осанна! Осанна!“ – момиченцето размахва клончето.', '„Ще го пазя цял живот!“', '„Мамо, виж! Царят ми даде клонче!“'][i]); } }))
  ],

  npcs: [
    { id: 'owner', name: 'Стопанинът', x: OWNER[0], z: OWNER[1], yaw: -Math.PI / 2, look: { kind: 'man', beard: true, robe: '#8a6a45', robe2: '#5a4a3a' }, mobile: true,
      marker: f => !f.colt, start: f => f.colt ? 'done' : 'a',
      nodes: {
        a: { say: 'Хей! Защо отвързвате осличето ми? Никой още не е яздил на него!', choices: [{ t: '„Господ има нужда от него.“', go: 'b' }] },
        b: { say: 'Господ… Значи Ти си Онзи, за когото говорят всички! Вземи го. Вземи го с радост!', set: 'colt', do: () => sfx('chime') },
        done: { say: 'Пази го, Учителю. Той е млад и плашлив, но с Тебе ще върви кротко.' }
      } },
    { id: 'peter', name: 'Петър', x: 2, z: 138, yaw: Math.PI, look: LOOK.peter, mobile: true, start: () => 'a',
      nodes: { a: { say: f => f.riding ? 'Слушай ги само! Целият град излиза да Те посрещне!' : 'Ние с Йоан ще постелем дрехите си на гърба му.' } } },
    { id: 'john', name: 'Йоан', x: -2, z: 138, yaw: Math.PI, look: LOOK.john, mobile: true, start: () => 'a',
      nodes: { a: { say: f => f.riding ? 'Пророк Захария е писал за този ден преди петстотин години.' : 'Осличето е там, в селото, вързано до вратата, точно както каза.' } } },
    ...KIDS.map(([x, z], i) => ({ id: 'kid' + i, name: ['Мириам', 'Йона', 'Мика'][i], x, z, yaw: x < 0 ? -Math.PI / 2 : Math.PI / 2, look: LOOK.child,
      start: () => 'a', nodes: { a: { say: f => f['k' + i] ? 'Осанна на Сина Давидов!' : 'И аз искам клонче! Всички големи имат!' } } }))
  ],

  setup(api) {
    const T = api.THREE, sc = api.scene, M = c => new T.MeshStandardMaterial({ color: c, roughness: 0.9 });
    // селото Витфагия: къщичка, кол и вързаното осличе
    const h = new T.Mesh(new T.BoxGeometry(5, 3, 4), M('#cdb38a')); h.position.set(COLT[0] + 5, 1.5, COLT[1] - 2); sc.add(h); api.engine.addCollider(COLT[0] + 5, COLT[1] - 2, 5, 4);
    const post = new T.Mesh(new T.CylinderGeometry(0.07, 0.08, 1.2, 6), M('#6a4a2a')); post.position.set(COLT[0] + 1, 0.6, COLT[1] - 0.8); sc.add(post);
    const tr = new T.Mesh(new T.BoxGeometry(2, 0.5, 0.7), M('#8a8070')); tr.position.set(TROUGH[0], 0.25, TROUGH[1]); sc.add(tr); api.engine.addCollider(TROUGH[0], TROUGH[1], 2, 0.7);
    const w = new T.Mesh(new T.PlaneGeometry(1.8, 0.5), new T.MeshStandardMaterial({ color: '#4a7a8a', roughness: 0.2 })); w.rotation.x = -Math.PI / 2; w.position.set(TROUGH[0], 0.48, TROUGH[1]); sc.add(w);
    donkey = makeDonkey(); donkey.scale.setScalar(1.15); donkey.position.set(COLT[0], 0, COLT[1]); donkey.rotation.y = Math.PI / 2; sc.add(donkey);
    // палми край пътя и клонки по пътя
    for (let z = 70; z < 136; z += 9) for (const s of [-1, 1]) { const p = makePalm(5 + ((z * 7) % 3)); p.position.set(s * (11 + (z % 4)), 0, z + s * 2); sc.add(p); }
    const fr = M('#5a7a2a'), cl = ['#7a2a2a', '#2f5f8f', '#8a6a45', '#6a5a7a', '#c9b48a'];
    for (let i = 0; i < 70; i++) {
      const z = 64 + (i * 37 % 44), x = ((i * 53) % 50) / 10 - 2.5;
      const m = i % 3 ? new T.Mesh(new T.PlaneGeometry(0.35, 1.6), fr) : new T.Mesh(new T.PlaneGeometry(1.1, 1.4), M(cl[i % 5]));
      m.rotation.x = -Math.PI / 2; m.rotation.z = i; m.position.set(x, 0.03 + (i % 7) * 0.002, z); m.visible = !!api.flags.hosanna; m.userData.road = 1; sc.add(m);
    }
    // народът по двете страни на пътя
    const P = [null, 'cheer', 'wave', 'cheer', 'praise'];
    for (let z = 70; z <= 110; z += 8) for (const s of [-1, 1]) crowd(api, { x: s * 7.5, z, n: 4, r1: 0.3, r2: 1.8, face: [0, z], poses: P, seed: z * 3 + s });
  },
  update(api, dt, t) {
    const p = api.engine.player;
    if (api.flags.riding && !api.flags.finished) {
      p.eye = 2.25; api.engine.speedMul = 0.55;
      donkey.position.set(p.x - Math.sin(p.yaw) * 0.3, Math.abs(Math.sin(t * 6)) * 0.03, p.z - Math.cos(p.yaw) * 0.3); donkey.rotation.y = p.yaw;
    }
    const show = !!api.flags.hosanna; api.scene.children.forEach(o => { if (o.userData.road && o.visible !== show) o.visible = show; });
    if (!api.busy) follow(api, ['peter', 'john'], t, 2.2);
  },

  quiz: [
    { q: 'На какво влиза Исус в Йерусалим?', a: ['На кон', 'На осле', 'На колесница'], ok: 1, why: 'Захария 9:9 и Матей 21:7. Магарето е знак на мир, конят – на война.' },
    { q: 'Какво вика народът?', a: ['„Осанна на Сина Давидов!“', '„Да живее кесарят!“', '„Разпни Го!“'], ok: 0, why: 'Матей 21:9.' },
    { q: 'Какво казва Исус на фарисеите?', a: ['„Ако тия млъкнат, камъните ще извикат.“', '„Махайте се!“', '„Прави сте.“'], ok: 0, why: 'Лука 19:40.' },
    { q: 'Какво прави Исус, когато вижда града?', a: ['Смее се', 'Плаче за него', 'Заспива'], ok: 1, why: 'Лука 19:41.' }
  ]
};

function mount(api) {
  api.cine([
    { cam: [COLT[0] - 3, 1.7, COLT[1] + 3], look: [COLT[0], 1, COLT[1]], dur: 6, do: a => { donkey.rotation.y = 0; a.place('peter', COLT[0] - 1, COLT[1] + 1.4, Math.PI / 2); a.place('john', COLT[0] + 1.2, COLT[1] + 1.4, -Math.PI / 2); },
      text: 'Учениците постилат дрехите си върху осличето, и Исус се качва на него.' },
    { cam: [COLT[0] - 4, 2, COLT[1] - 2], look: [COLT[0], 1.6, COLT[1]], dur: 9, name: 'Разказвач', text: 'Това стана, за да се сбъдне казаното чрез пророка:', quote: 'ZEC.9.9', music: 'holy' }
  ], () => { api.set('riding'); api.engine.setPlayer(COLT[0], COLT[1], Math.PI * 0.75); api.toast('Яздиш бавно. Пътят води надолу към града.'); });
}

function hosanna(api) {
  api.set('hosanna');
  api.cine([
    { cam: [5, 2.6, 96], look: [0, 1.8, 108], dur: 6, sfx: 'crowd', text: { k: 'Хората постилат дрехите си по пътя, режат палмови клони и тичат да Го посрещнат.', t: 'Множеството постила дрехите си по пътя. Други секат клони от дърветата и ги постилат. Народът, който върви отпред и отзад, вика:', f: 'Дрехи и клони по пътя.' } },
    { cam: [-3, 1.9, 100], look: [0, 2, 108], dur: 8, name: 'Народът', voice: 'man', text: 'Хиляди гласове викат заедно:', quote: 'MAT.21.9' }
  ], () => api.toast('Децата искат палмови клончета. Продължи бавно по пътя.'));
}

function weep(api) {
  api.cine([
    { cam: [0, 2.4, 93], to: [0, 2.6, 91], look: [0, 6, 0], dur: 7, music: 'sorrow', text: 'От склона Исус гледа града: стените, улиците и Храма, блестящ на слънцето.' },
    { cam: [2, 2.3, 90], look: [0, 2.2, 92], dur: 8, name: 'Разказвач', text: 'Посред радостта на тълпата Исус плаче.', quote: 'LUK.19.41' },
    { cam: [1, 2.3, 92], look: [0, 5, 20], dur: 7, name: 'Исус', text: '„Да беше разбрал и ти поне в този твой ден какво служи за твоя мир! Но сега това е скрито от очите ти.“' }
  ], () => { api.set('wept'); api.reward({ id: 'palm20', fact: 'palms' }); api.toast('Продължи към портата.'); });
}

function gate(api) {
  api.cine([
    { cam: [0, 3, 54], look: [0, 2, 66], dur: 6, sfx: 'crowd', text: 'Когато Исус влиза в Йерусалим, целият град се раздвижва. Хората питат: „Кой е Този?“' },
    { cam: [4, 2, 56], look: [0, 2, 62], dur: 7, name: 'Народът', voice: 'man', text: '„Това е Исус, пророкът от Назарет Галилейски!“' }
  ], () => { api.engine.speedMul = 1; api.engine.player.eye = 1.68; api.finish(); });
}
