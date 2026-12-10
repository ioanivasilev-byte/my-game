// ГЛАВА 18: Закхей и слепият Вартимей (Лука 19:1-10; Марк 10:46-52).
import { wellSpot } from '../world/common.js';
import { sfx } from '../audio.js';
import { JUD } from '../world/judea.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [TX, TZ] = JUD.tree;
const BART = [4.5, 52], HOUSE = [-18, -6], MSG = [0, 64];
const DEBT = [[-8, 14], [22, -2], [-30, 4]];
const paid = f => DEBT.filter((_, i) => f['d' + i]).length;

export default {
  n: 18,
  world: 'judea', worldOpts: { place: 'jericho' },
  title: 'Глава 18 · Закхей и слепият Вартимей',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'crowd',
  spawn: { x: 0, z: 72, yaw: 0 },
  next: 'Идва вест от Витания: Лазар, приятелят на Исус, е болен.',

  introCine: [
    { fade: true, title: 'Глава 18', sub: 'Закхей и слепият Вартимей', cam: [40, 20, 90], to: [26, 14, 70], look: [0, 2, 30], dur: 6 },
    { cam: [8, 3, 66], look: [0, 2, 40], dur: 8,
      text: { k: 'По пътя към Йерусалим Исус минал през Йерихон, градът на палмите. Огромна тълпа вървяла с Него.', t: 'Пътят към Йерусалим минава през Йерихон, оазис на 250 м под морското равнище. Поклонници за Пасха изпълват пътя.', f: 'Йерихон, градът на палмите. Множество поклонници.' } }
  ],

  objectives: [
    { text: 'Спри при слепеца, който вика край пътя', done: f => f.bart, at: [BART[0] - 1.4, BART[1]] },
    { text: 'Влез в Йерихон и спри под черничевата смокиня', done: f => f.zac, show: f => f.bart, at: [TX, TZ + 3.5] },
    { text: 'Иди на гости в дома на Закхей', done: f => f.feast, show: f => f.zac, at: [HOUSE[0] + 3, HOUSE[1] + 2] },
    { text: 'Посрещни пратеника от Витания', done: f => f.finished, show: f => f.feast, at: [MSG[0], MSG[1] - 1.5] },
    { text: f => `По желание: занеси парите, които Закхей връща (${paid(f)} от 3)`, done: f => paid(f) === 3, show: f => f.feast, at: f => { const i = DEBT.findIndex((_, k) => !f['d' + k]); return i < 0 ? null : [DEBT[i][0], DEBT[i][1] + 1.4]; } },
    { text: 'По желание: напои камилите на кервана', done: f => f.camels, show: f => f.bart, at: [JUD.well[0], JUD.well[1] + 2.2] }
  ],

  zones: [
    { id: 'cry', x: 0, z: 58, r: 6, when: f => !f.bart,
      enter: api => api.say([{ name: 'Вартимей', voice: 'man', say: 'Исусе, Сине Давидов, помилуй ме!', quote: 'MRK.10.47' },
        { name: 'Човек от тълпата', voice: 'man', say: 'Млъкни, слепецо! Не пречи на Учителя!' },
        { name: 'Вартимей', voice: 'man', say: 'СИНЕ ДАВИДОВ, ПОМИЛУЙ МЕ!' }]) },
    { id: 'tree', x: TX, z: TZ + 3.5, r: 3, when: f => f.bart && !f.zac, enter: api => tree(api) },
    { id: 'house', x: HOUSE[0] + 3, z: HOUSE[1] + 2, r: 3, when: f => f.zac && !f.feast, enter: api => feast(api) }
  ],

  spots: [
    { x: JUD.well[0], z: JUD.well[1] + 2.2, model: 'none', label: 'Извади вода за камилите', when: f => f.bart && !f.camels,
      act: api => api.activity('well', wellSpot(api.world.refs.well, 0), () => { api.set('camels'); api.reward({ id: 'camel18', fact: 'jericho' }); }) },
    ...DEBT.map(([x, z], i) => ({ x, z: z + 1.4, model: 'none', label: 'Върни парите', when: f => f.feast && !f['d' + i],
      act: api => { api.set('d' + i); sfx('coins'); api.toast(['Вдовицата: „Четири пъти повече? Закхей?! Бог е чул молитвите ми!“', 'Земеделецът: „Не вярвам на очите си. Митарят връща парите!“', 'Търговецът: „Значи човек наистина може да се промени…“'][i]); } }))
  ],

  npcs: [
    { id: 'bart', name: 'Вартимей', x: BART[0], z: BART[1], yaw: -Math.PI / 2, look: { kind: 'man', beard: true, robe: '#8a7a62', robe2: '#5a4a3a', head: '#6b5541' }, mobile: true,
      marker: f => !f.bart, start: f => f.bart ? 'done' : 'a',
      nodes: {
        a: { name: 'Разказвач', style: 'narr', say: 'Исус спира и казва: „Повикайте го.“ Слепецът хвърля горната си дреха, скача и идва при Исус.', next: 'b', do: api => { api.npc('bart').pose = null; } },
        b: { name: 'Исус', say: '„Какво искаш да ти сторя?“', quote: 'MRK.10.51', choices: [{ t: 'Докосни очите му', do: api => heal(api) }] },
        done: { say: 'Виждам! Виждам палмите, небето, лицето Ти! Ще вървя след Тебе!' }
      } },
    { id: 'zac', name: 'Закхей', x: TX + 1, z: TZ, yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#7a4a7e', robe2: '#c7952f', belt: '#c7952f', head: '#c7952f' }, mobile: true,
      start: f => f.feast ? 'b' : 'a', nodes: {
        a: { say: 'Ще сляза, Учителю! Веднага!' },
        b: { say: 'Изпратих слугите си с кесиите. Днес ще вървя по улиците с вдигната глава… или поне ще опитам!' } } },
    { id: 'phar', name: 'Мърморещ гражданин', x: TX - 4, z: TZ + 5, yaw: Math.PI / 2, look: LOOK.pharisee, mobile: true,
      start: () => 'a', nodes: { a: { say: f => f.zac ? 'При грешник отиде да гостува! При началника на митарите!' : 'Пак тази тълпа…' } } },
    { id: 'msg', name: 'Пратеникът от Витания', x: 0, z: 110, yaw: Math.PI, look: { kind: 'man', robe: '#6a7a4a', robe2: '#8a6a45' }, mobile: true,
      hidden: f => !f.feast, marker: f => f.feast && !f.finished, start: f => 'a',
      nodes: {
        a: { say: 'Учителю! Пратиха ме Марта и Мария от Витания. Казаха: „Господи, ето, оня, когото обичаш, е болен.“',
          choices: [{ t: '„Тая болест не е за смърт, а за слава Божия.“', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: { k: 'Исус обичал Марта, Мария и Лазар. Но останал още два дни, преди да тръгне.', t: 'Исус обича Марта, сестра ѝ и Лазар. И все пак остава още два дни там, където е. После казва: „Да идем пак в Юдея.“', f: 'Исус остава още два дни, после тръгва към Витания.' },
          choices: [{ t: '„Да идем пак в Юдея.“', action: 'finish' }] }
      } },
    { id: 'peter', name: 'Петър', x: 2, z: 68, yaw: Math.PI, look: LOOK.peter, mobile: true, start: () => 'a', nodes: { a: { say: 'Йерихон! Още един ден път и сме в Йерусалим.' } } },
    ...DEBT.map(([x, z], i) => ({ id: 'debt' + i, name: ['Вдовицата', 'Земеделецът', 'Търговецът'][i], x, z, yaw: Math.PI, mobile: true,
      look: [{ kind: 'woman', robe: '#3a3a3a', robe2: '#5a5a5a', head: '#2a2a2a' }, { kind: 'man', beard: true, robe: '#8a6a45' }, { kind: 'man', beard: true, robe: '#2f6f8f', robe2: '#c7952f' }][i],
      start: () => 'a', nodes: { a: { say: f => f['d' + i] ? 'Благодаря! Благодаря!' : 'Закхей ми взе двойно данъка миналата година…' } } }))
  ],

  setup(api) {
    const z = api.npc('zac'); if (!api.flags.zac) { z.lie = true; z.obj.position.y = 3.1; z.pose = 'peek'; }
    api.npc('bart').pose = api.flags.bart ? null : 'sit';
    if (api.flags.bart) api.place('bart', 3, 66, Math.PI);
    // тълпата по пътя и в града
    crowd(api, { x: -4.5, z: 50, n: 10, r1: 0.5, r2: 6, face: [0, 50], poses: [null, null, 'cheer'], seed: 18 });
    crowd(api, { x: TX - 3, z: TZ + 4, n: 14, r1: 2, r2: 7, face: [TX, TZ], poses: [null, 'cheer', 'talk'], seed: 19 });
    // трапезата у Закхей
    const T = api.THREE, M = c => new T.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const tb = new T.Mesh(new T.BoxGeometry(4, 0.4, 1.2), M('#7a5232')); tb.position.set(HOUSE[0], 0.2, HOUSE[1]); api.scene.add(tb); api.engine.addCollider(HOUSE[0], HOUSE[1], 4, 1.2);
    const can = new T.Mesh(new T.BoxGeometry(7, 0.06, 5), M('#7a4a7e')); can.position.set(HOUSE[0], 2.8, HOUSE[1]); api.scene.add(can);
    for (let i = 0; i < 5; i++) { const d = new T.Mesh(new T.SphereGeometry(0.16, 8, 6), M(['#d9a45a', '#6a1426', '#7b4a8c', '#5c8a3a', '#c98a2f'][i])); d.position.set(HOUSE[0] - 1.6 + i * 0.8, 0.5, HOUSE[1]); api.scene.add(d); }
    crowd(api, { x: HOUSE[0], z: HOUSE[1], n: 6, r1: 1.4, r2: 1.9, face: [HOUSE[0], HOUSE[1]], poses: ['sit'], seed: 20 });
  },
  update(api, dt, t) {
    const z = api.npc('zac'); if (!api.flags.zac && z) { z.obj.position.y = 3.1; }
    if (api.flags.bart) follow(api, ['peter', 'bart'], t);
  },

  quiz: [
    { q: 'Какво вика слепият Вартимей?', a: ['„Исусе, Сине Давидов, помилуй ме!“', '„Дайте ми пари!“', '„Махнете се!“'], ok: 0, why: 'Марк 10:47.' },
    { q: 'Защо Закхей се качва на дървото?', a: ['Да бере плодове', 'Защото е нисък и иска да види Исус', 'Да се скрие от римляните'], ok: 1, why: 'Лука 19:3-4.' },
    { q: 'Какво обещава Закхей?', a: ['Да построи синагога', 'Половината имот на бедните и четирикратно връщане', 'Да напусне Йерихон'], ok: 1, why: 'Лука 19:8.' },
    { q: 'Защо е дошъл Синът Човечески според Исус?', a: ['Да подири и спаси погиналото', 'Да стане богат', 'Да съди Йерихон'], ok: 0, why: 'Лука 19:10.' }
  ]
};

function heal(api) {
  api.activity('heal', { at: [BART[0], BART[1]], y: 0.95, yaw: -Math.PI / 2, eye: 0.9 }, () => {
    api.say([{ name: 'Исус', say: 'Исус му казва:', quote: 'MRK.10.52' }, { name: 'Вартимей', voice: 'man', say: 'Виждам! Слава на Бога! Виждам!' }], () => {
      const b = api.npc('bart'); b.pose = 'praise'; api.set('bart'); sfx('crowd');
    });
  });
}

function tree(api) {
  const z = api.npc('zac');
  api.cine([
    { cam: [TX - 3, 1.6, TZ + 5], look: [TX + 1, 3.2, TZ], dur: 6, text: { k: 'Горе, на клоните на смокинята, седял нисък човек и гледал към Исус.', t: 'Закхей, началникът на митарите, е богат. Но е нисък и тълпата му пречи да види. Изтичал е напред и се е покатерил на черничевата смокиня.', f: 'Закхей е на клоните на смокинята.' } },
    { cam: [TX - 1, 1.5, TZ + 4], look: [TX + 1, 3.1, TZ], dur: 7, name: 'Исус', text: 'Исус спира под дървото, вдига очи и го вика по име:', quote: 'LUK.19.5' },
    { cam: [TX - 4, 1.8, TZ + 6], look: [TX, 1.3, TZ + 1], dur: 6, sfx: 'crowd', do: () => { z.lie = false; z.obj.position.y = 0; z.pose = 'cheer'; api.place('zac', TX + 1, TZ + 1.4, Math.PI); },
      text: { k: 'Закхей слязъл бързо и посрещнал Исус с радост. А хората мърморели: „При грешник отиде!“', t: 'Закхей слиза бързо и Го приема с радост. А всички мърморят: „При грешен човек влезе да гостува!“', f: 'Закхей Го приема с радост. Хората мърморят.' } }
  ], () => { z.pose = null; api.set('zac'); api.moveNPC('zac', [[HOUSE[0] + 2, HOUSE[1] + 1.6]], null, 1.6); });
}

function feast(api) {
  api.cine([
    { cam: [HOUSE[0] + 4, 1.8, HOUSE[1] + 4], look: [HOUSE[0], 1, HOUSE[1]], dur: 6, text: 'Трапезата у Закхей: фурми, смокини, вино, хляб. Около масата: митари и гости.' },
    { cam: [HOUSE[0] + 3.5, 1.5, HOUSE[1] + 2.4], look: [HOUSE[0] + 2, 1.4, HOUSE[1] + 1.6], dur: 8, do: a => { a.npc('zac').pose = 'talk'; },
      name: 'Закхей', voice: 'man', text: 'Закхей се изправя пред всички и казва на Исус:', quote: 'LUK.19.8' },
    { cam: [HOUSE[0] + 5, 1.6, HOUSE[1] + 3], look: [HOUSE[0] + 2, 1.4, HOUSE[1] + 1.6], dur: 8, name: 'Исус', text: '„Днес дойде спасение на тоя дом, защото и той е син Авраамов.“', quote: 'LUK.19.10' }
  ], () => { api.npc('zac').pose = null; api.set('feast'); api.toast('Някой тича по пътя от юг: пратеник от Витания!'); api.moveNPC('msg', [[MSG[0], MSG[1]]], null, 2.4); });
}
