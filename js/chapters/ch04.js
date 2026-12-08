// ГЛАВА 4: Кръщението в Йордан (Матей 3, Лука 3, Йоан 1:29).
import { sfx } from '../audio.js';
import { JORD } from '../world/jordan.js';

const [FX, FZ] = JORD.ford;
const [JX, JZ] = JORD.john;
const JOHN = { kind: 'man', beard: true, hair: '#2b1d12', robe: '#7a5a32', robe2: '#5a4024', belt: '#3a2614', skin: '#a8754a' };
const JESUS = { kind: 'man', beard: true, hair: '#3a2618', robe: '#e9e2d0', robe2: '#c9b48a', skin: '#b07f55' };
const P = { mitar: [8, -2], voin: [-9, 2], old: [14, 8] };
const talked = f => ['mitar', 'voin', 'old'].filter(k => f['t_' + k]).length;

export default {
  n: 4,
  world: 'jordan',
  title: 'Глава 4 · Кръщението',
  eye: 1.68,
  music: 'holy',
  hands: { skin: '#b07f55', sleeve: '#e9e2d0' },
  spawn: { x: 0, z: 58, yaw: 0 },
  next: 'Духът отвежда Исус в пустинята.',

  introCine: [
    { fade: true, title: 'Глава 4', sub: 'Кръщението в Йордан', cam: [30, 18, 50], to: [22, 12, 30], look: [0, 0, -20], dur: 5 },
    { cam: [16, 6, 10], to: [8, 4, 0], look: [JX, 1.2, JZ], dur: 10,
      text: { k: 'Край река Йордан се събрали много хора. Всички искали да чуят Йоан, пророка от пустинята.', t: 'Край Йордан, във Витания отвъд Йордан, се събират хора от Йерусалим, от цяла Юдея и от околността на реката. Слушат Йоан и се кръщават, като изповядват греховете си.', f: 'Хора от цяла Юдея идват при Йордан, слушат Йоан и се кръщават.' },
      quote: 'MAT.3.2' },
    { fade: true, cam: [0, 1.68, 58], look: [0, 1.5, 40], dur: 4,
      text: { k: 'Исус също идва от Галилея. Слез по пътя към реката.', t: 'Исус идва от Назарет. Пътят слиза към реката, където е станът на хората.', f: 'Исус идва от Галилея. Слез към реката.' } }
  ],

  objectives: [
    { text: 'Слез по пътя към реката', done: f => f.heard, at: [0, 10] },
    { opt: true, skip: ['t_mitar', 't_voin'], text: f => `Поговори с хората в стана (${talked(f)} от 2)`, done: f => talked(f) >= 2, show: f => f.heard, at: f => !f.t_mitar ? [P.mitar[0], P.mitar[1] + 1.5] : !f.t_voin ? [P.voin[0], P.voin[1] + 1.5] : [P.old[0], P.old[1] + 1.5] },
    { text: 'Иди при Йоан', done: f => f.baptized, show: f => f.heard, at: [JX + 1, JZ + 2] },
    { text: 'Поговори с Йоан след кръщението', done: f => f.finished, show: f => f.baptized, at: [FX + 1, FZ + 7] },
    { text: 'По желание: помогни на рибаря с мрежата', done: f => f.net, show: f => f.heard, at: [15, -12.4] },
    { text: 'По желание: помогни на жената с прането', done: f => f.laundry, show: f => f.heard, at: [-14, -12.4] },
    { text: 'По желание: донеси вода на стареца', skip: f => { f.oldDone = true; if (f.carry === 'мях с вода') f.carry = null; }, done: f => f.oldDone, show: f => f.t_old },
    { text: f => `По желание: намери скрития свитък (${f['got_ISA.42.1'] ? 1 : 0}/1)`, done: f => f['got_ISA.42.1'], show: f => f.heard }
  ],

  scrolls: [{ verse: 'ISA.42.1', x: -40, z: 14 }],

  zones: [
    { id: 'heard', x: 0, z: 10, r: 9, when: f => !f.heard,
      enter(api) {
        api.cine([
          { cam: [JX + 5, 2, JZ + 8], to: [JX + 4, 1.9, JZ + 6], look: [JX, 1.6, JZ], dur: 6, do: a => { a.npc('john').pose = 'point'; },
            name: 'Йоан', voice: 'old', text: { k: '„Покайте се! Обърнете се към Бога! Царството Божие е близо!“', t: '„Покайте се, защото се приближи царството небесно! Пригответе пътя на Господа!“', f: '„Покайте се, защото се приближи царството небесно!“' } },
          { cam: [JX + 7, 1.8, JZ + 3], look: [JX + 3, 1.4, JZ + 3], dur: 5, do: a => { a.npc('john').pose = 'talk'; },
            name: 'Човек от тълпата', voice: 'man', text: 'А ние какво да правим?' },
          { cam: [JX + 3, 1.7, JZ + 5], look: [JX, 1.6, JZ], dur: 7,
            name: 'Йоан', voice: 'old', text: { k: 'Който има две дрехи, да даде едната на този, който няма. И с храната да прави така.', t: 'Йоан отговаря на всеки според живота му:', f: 'Йоан отговаря:' }, quote: 'LUK.3.11' }
        ], () => { api.npc('john').pose = null; api.set('heard'); api.fact('jordan'); api.toast('Поговори с хората в стана: какво ги е довело тук?'); });
      } }
  ],

  spots: [
    { x: 15, z: -12.4, model: 'none', label: 'Помогни на рибаря с мрежата', when: f => f.heard && !f.net,
      act: api => api.activity('net', { at: [15, -13.6], y: 0.4, yaw: 0, eye: 0.9 }, () => { api.set('net'); api.reward({ id: 'net' }); api.toast('Рибарят Андрей: „Благодаря, приятелю! Ще ги изпечем на огъня.“'); }) },
    { x: -14, z: -12.4, model: 'none', label: 'Помогни на жената да изпере', when: f => f.heard && !f.laundry,
      act: api => api.activity('laundry', { at: [-14, -13.4], y: 0.12, yaw: 0, eye: 0.6 }, () => { api.set('laundry'); api.reward({ id: 'laundry' }); api.toast('Жената: „Бог да те благослови, добри човече!“'); }) },
    { x: 5, z: -12.6, model: 'none', label: 'Напълни меха с вода', when: f => f.t_old && !f.oldDone && f.carry !== 'мях с вода',
      act: api => api.activity('wash', { at: [5, -14.2], y: 0.12, yaw: 0, eye: 0.62 }, () => { api.carry('мях с вода'); api.toast('Мехът е пълен. Занеси го на стареца.'); }) },
    { x: -6, z: -12.6, model: 'none', label: 'Влез в реката и се измий', when: f => f.heard,
      act: api => api.activity('wash', { at: [-6, -14.2], y: 0.12, yaw: 0, eye: 0.62 }, () => api.toast('Водата на Йордан е студена и чиста.')) }
  ],

  npcs: [
    {
      id: 'john', name: 'Йоан Кръстител', x: JX, z: JZ, yaw: Math.atan2(0, 1), look: JOHN, mobile: true, solid: true,
      marker: f => f.heard && !f.baptized || (f.baptized && !f.finished),
      start: f => f.baptized ? 'after' : f.heard ? 'a' : 'early',
      nodes: {
        early: { say: { k: 'Покайте се! Обърнете сърцата си към Бога!', t: 'Покайте се! Секирата вече лежи при корена на дърветата.', f: 'Покайте се! Царството небесно е близо.' } },
        a: { name: 'Разказвач', style: 'narr', say: { k: 'Йоан вижда Исус да идва към него. Той спира насред думите си и посочва:', t: 'Йоан вдига поглед и вижда Исус. Посочва Го на хората около себе си:', f: 'Йоан вижда Исус да идва и Го посочва:' },
          do: api => { api.npc('john').pose = 'point'; }, quote: 'JHN.1.29', next: 'b' },
        b: { say: { k: 'Ти ли идваш при мен да Те кръстя? Аз трябва да се кръстя от Тебе!', t: 'Аз имам нужда да се кръстя от Тебе, а Ти ли идваш при мене?', f: 'Аз имам нужда да се кръстя от Тебе!' },
          quote: 'MAT.3.14', choices: [{ t: '„Остави сега: тъй ни подобава да изпълним всяка правда.“', go: 'c' }] },
        c: { name: 'Исус', say: 'Исус отговаря:', quote: 'MAT.3.15',
          choices: [{ t: 'Влез в реката с Йоан', do: api => baptism(api) }] },
        after: { say: { k: 'Видях Духа да слиза от небето като гълъб и да остава на Него. Това е Синът Божий!', t: 'Аз не Го познавах, но Онзи, Който ме прати да кръщавам, ми каза: „Над Когото видиш Духа да слиза, Той е.“ И аз видях и свидетелствам: Този е Синът Божий (Йоан 1:33-34).', f: 'Видях Духа да слиза като гълъб и свидетелствам: Този е Синът Божий (Йоан 1:34).' },
          choices: [{ t: 'Духът Ме води към пустинята', action: 'finish' }] }
      }
    },
    {
      id: 'mitar', name: 'Митар (бирник)', x: P.mitar[0], z: P.mitar[1], yaw: Math.PI, mobile: true,
      look: { kind: 'man', beard: true, robe: '#2f5a6a', robe2: '#c7952f', belt: '#8a6a20', head: '#2f5a6a' },
      marker: f => f.heard && !f.t_mitar,
      start: f => f.t_mitar ? 'done' : 'a',
      nodes: {
        a: { say: { k: 'Аз събирам данъци за римляните. Всички ме мразят, защото взимах повече пари. Попитах Йоан какво да правя.', t: 'Аз съм бирник. Събирам данъци за Рим и, да си призная, взимах повече, отколкото трябва. Попитах Йоан какво да правя. Знаеш ли какво ми каза? „Не искайте повече от определеното“ (Лука 3:13).', f: 'Бирник съм. Йоан ми каза: „Не искайте повече от определеното“ (Лука 3:13).' },
          choices: [{ t: 'Бог те приема, когато се обърнеш към Него.', set: 't_mitar' }, { t: 'Добре е, че искаш да се промениш.', set: 't_mitar' }] },
        done: { say: 'Днес ще се кръстя. Искам нов живот.' }
      }
    },
    {
      id: 'voin', name: 'Войник', x: P.voin[0], z: P.voin[1], yaw: Math.PI, mobile: true,
      look: { kind: 'man', robe: '#8a2a2a', robe2: '#9a8a6a', belt: '#3a2a1a', head: '#9aa0a6' },
      marker: f => f.heard && !f.t_voin,
      start: f => f.t_voin ? 'done' : 'a',
      nodes: {
        a: { say: { k: 'Аз съм войник. Йоан ми каза да не обиждам хората и да съм доволен от заплатата си.', t: 'Аз съм войник. И ние питахме Йоан: „А ние какво да правим?“ Той каза: „Никого не насилвайте, никого не клеветете и задоволявайте се с заплатата си“ (Лука 3:14).', f: 'Йоан ни каза: „Никого не насилвайте и задоволявайте се с заплатата си“ (Лука 3:14).' },
          choices: [{ t: 'Силата е, за да пазиш слабите.', set: 't_voin' }, { t: 'Мир на тебе, войнико.', set: 't_voin' }] },
        done: { say: 'Мир и на Тебе, учителю.' }
      }
    },
    {
      id: 'old', name: 'Старецът Ефрем', x: P.old[0], z: P.old[1], yaw: Math.PI, mobile: true,
      look: { kind: 'man', beard: true, old: true, robe: '#6b5541', robe2: '#8a7a62', head: '#d9cdb2' },
      marker: f => (f.heard && !f.t_old) || f.carry === 'мях с вода',
      start: f => f.oldDone ? 'done' : f.carry === 'мях с вода' ? 'water' : f.t_old ? 'wait' : 'a',
      nodes: {
        a: { say: { k: 'Вървях три дни от Йерихон. Краката ме болят и не мога да сляза до реката. Жаден съм…', t: 'Вървях три дни от Йерихон, за да видя пророка. Сега краката не ме държат, а реката е там долу. Ще ми донесеш ли вода, синко?', f: 'Три дни пеша от Йерихон. Не мога да сляза до реката. Ще ми донесеш ли вода?' },
          choices: [{ t: 'Ще ти донеса, татко.', set: 't_old' }, { t: 'Почини си. Веднага се връщам.', set: 't_old' }] },
        wait: { say: 'Реката е точно на север, по пътеката.' },
        water: { say: { k: 'Благодаря ти, синко! Студена и сладка вода. Бог да те благослови!', t: 'Ах… студена вода от Йордан. „Чашата студена вода“ не се забравя пред Бога, синко. Благодаря.', f: 'Студена вода от Йордан. Благодаря, синко.' },
          set: 'oldDone', do: api => { api.carry(null); sfx('drink'); api.reward({ id: 'water', fact: 'john' }); } },
        done: { say: 'Сега имам сили да чуя пророка.' }
      }
    },
    { id: 'jesus', name: 'Исус', x: 0, z: 90, hidden: f => !f._jes, mute: true, mobile: true, look: JESUS }
  ],

  setup(api) {
    // тълпата на брега слуша Йоан
    const R = Math.random;
    const robes = ['#8a6a45', '#5a6b8a', '#a8432f', '#6b5541', '#c7952f', '#4a6a4a', '#7a5a7a'];
    for (let i = 0; i < 14; i++) {
      const a = -0.5 + i / 13 * 2.2, d = 4.5 + (i % 3) * 1.3;
      const x = JX + Math.sin(a) * d * 1.2 + 1, z = JZ + Math.cos(a) * d;
      const n = api.addNPC({ x, z, yaw: Math.atan2(JX - x, JZ - z), mute: true, solid: true, look: { kind: i % 4 === 0 ? 'woman' : i % 7 === 3 ? 'child' : 'man', beard: i % 2 === 0, robe: robes[i % robes.length], robe2: robes[(i + 3) % robes.length] } });
      n.pose = i % 3 === 0 ? 'kneel' : i % 3 === 1 ? 'sit' : null;
    }
    api.addNPC({ x: 16.6, z: -12.8, yaw: -0.6, mute: true, look: { kind: 'man', beard: true, robe: '#7a6a52', robe2: '#5a4a3a', head: '#c9b48a' } }).pose = 'work';
    api.addNPC({ x: -15.6, z: -12.8, yaw: 0.6, mute: true, look: { kind: 'woman', robe: '#8a4a3a', robe2: '#c9b48a', head: '#c9b48a' } }).pose = 'kneel';
    // хора във водата, които чакат кръщение
    [[3.5, -18], [5.5, -19.5], [-4.5, -18.6]].forEach(([x, z], i) => { const n = api.addNPC({ x, z, yaw: Math.PI * (i % 2 ? 0.8 : 1.2), mute: true, look: { kind: 'man', beard: true, robe: '#e9dfc8', robe2: '#d9cdb2' } }); n.pose = 'pray'; });
    if (api.flags.baptized) api.place('john', FX + 1, FZ + 5.5, Math.PI);
  },

  quiz: [
    { q: 'Как нарича Йоан Исус, когато Го вижда?', a: ['„Учителю“', '„Агнецът Божий“', '„Царю на Израил“'], ok: 1, why: 'Йоан 1:29: „Ето Агнецът Божий, Който взема върху Си греха на света.“' },
    { q: 'Какво слиза върху Исус след кръщението?', a: ['Огън', 'Духът, като гълъб', 'Облак'], ok: 1, why: 'Лука 3:22: „Дух Светий слезе върху Него в телесен вид като гълъб.“' },
    { q: 'Какво казва гласът от небето?', a: ['„Ти си Моят възлюбен Син“', '„Иди в Египет“', '„Не бой се“'], ok: 0, why: 'Лука 3:22: „Ти си Моят възлюбен Син, в Тебе е Моето благоволение!“' },
    { q: 'Какво казва Йоан на хората, които имат две дрехи?', a: ['Да ги продадат', 'Да дадат едната на този, който няма', 'Да ги изперат в реката'], ok: 1, why: 'Лука 3:11. Покаянието се вижда в делата.' }
  ]
};

// Кръщението: филмова сцена от трето лице, после отново от първо.
function baptism(api) {
  const R = api.world.refs;
  const jes = api.npc('jesus'), john = api.npc('john');
  api.cine([
    { fade: true, music: 'holy', cam: [7, 2.2, -9], to: [6, 2, -11], look: [FX, 1, FZ + 1], dur: 7,
      do: a => {
        a.flags._jes = true; jes.obj.visible = true; a.place('jesus', FX + 0.5, FZ + 6.5, Math.PI); a.place('john', FX - 1.4, FZ + 4.5, Math.PI);
        a.moveNPC('jesus', [[FX + 0.4, FZ + 0.6]], () => { jes.obj.rotation.y = -Math.PI / 2; }, 0.8); a.moveNPC('john', [[FX - 0.8, FZ + 0.8]], () => { john.obj.rotation.y = Math.PI / 2; }, 0.8);
      },
      text: { k: 'Исус и Йоан влизат заедно в реката. Водата им стига до кръста.', t: 'Исус влиза във водата на Йордан, както всички останали. Йоан Го следва.', f: 'Исус влиза в Йордан, а Йоан Го следва.' } },
    { cam: [3.2, 1.3, FZ + 3.8], look: [FX, 0.9, FZ + 0.6], dur: 5, sfx: 'splash',
      do: a => { jes.script = null; john.script = null; a.place('jesus', FX + 0.4, FZ + 0.6, -Math.PI / 2); a.place('john', FX - 0.8, FZ + 0.8, Math.PI / 2); john.pose = 'hold'; jes.pose = 'pray'; jes.lie = true; jes.obj.position.y = -1.25; },
      text: { k: 'Йоан Го потапя във водата…', t: 'Йоан Го потапя във водата на Йордан…', f: 'Йоан Го потапя във водата…' } },
    { cam: [2.6, 1.1, FZ + 3.2], look: [FX, 1.6, FZ + 0.6], lookTo: [FX, 10, FZ], dur: 7, sfx: 'heaven', music: 'angels',
      do: a => { jes.obj.position.y = 0; jes.lie = false; jes.pose = 'praise'; john.pose = 'kneel'; R.beam.userData.target = 0.35; R.heaven.intensity = 8; sfx('splash'); },
      text: { k: 'Когато Исус излязъл от водата, небето се отворило!', t: 'Щом Исус излиза от водата, докато се моли, небето се отваря.', f: 'Исус излиза от водата и, докато се моли, небето се отваря.' } },
    { cam: [4, 1.6, FZ + 5], look: [FX, 6, FZ], lookTo: [FX, 2.4, FZ + 0.6], dur: 6, sfx: 'dove',
      do: () => { R.dove.visible = true; R.dove.position.set(FX, 26, FZ - 6); R.dove.userData.to = new api.THREE.Vector3(FX + 0.4, 2.5, FZ + 0.6); },
      text: { k: 'И Святият Дух слязъл върху Него като гълъб.', t: 'И Светият Дух слиза върху Него в телесен вид, като гълъб.', f: 'Духът слиза върху Него като гълъб.' } },
    { cam: [4.5, 1.5, FZ + 5.5], look: [FX + 0.4, 2, FZ + 0.6], dur: 9,
      name: 'Глас от небето', voice: 'god', text: { k: 'И глас от небето казал: „Ти си Моят любим Син. Радвам се на Тебе!“', t: '„Ти си Моят възлюбен Син, в Тебе е Моето благоволение!“', f: '„Ти си Моят възлюбен Син, в Тебе е Моето благоволение!“' }, quote: 'LUK.3.22' },
    { fade: true, cam: [18, 9, 8], to: [16, 8, 4], look: [FX, 1, FZ], dur: 7,
      text: { k: 'Отец, Синът и Святият Дух: в този ден Бог се показал на хората. Затова празникът се казва Богоявление.', t: 'Отец говори от небето, Синът стои във водата, Духът слиза като гълъб. Затова Църквата нарича този празник Богоявление.', f: 'Отец, Син и Свети Дух: Богоявление.' } }
  ], () => {
    api.flags._jes = false; jes.obj.visible = false; jes.pose = null;
    R.dove.visible = false; R.beam.userData.target = 0; R.heaven.intensity = 0;
    john.pose = null; api.place('john', FX + 1, FZ + 5.5, Math.PI);
    api.engine.setPlayer(FX + 0.6, FZ + 7.5, 0);
    api.set('baptized'); api.update();
    api.toast('Поговори с Йоан.');
  });
}
