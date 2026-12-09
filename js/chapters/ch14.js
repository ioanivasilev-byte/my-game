// ГЛАВА 14: Пет хляба и две риби (Йоан 6:1-15; Марк 6:30-44).
import { sfx } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [RX, RZ] = GAL.mount, [MX, MZ] = GAL.meadow;
const GROUPS = [[MX - 12, MZ + 4], [MX + 2, MZ + 10], [MX + 12, MZ + 2], [MX - 4, MZ + 20]];
const fed = f => GROUPS.filter((_, i) => f['g' + i]).length;
const FIRE = [RX + 6, RZ + 1];

export default {
  n: 14,
  world: 'galilee', worldOpts: { time: 'evening' },
  title: 'Глава 14 · Пет хляба и две риби',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'crowd',
  spawn: { x: -24, z: 48, yaw: Math.PI / 2 },
  next: 'Исус изпраща учениците с лодката напред, а Сам остава да се моли на планината.',

  introCine: [
    { fade: true, title: 'Глава 14', sub: 'Пет хляба и две риби', cam: [-20, 18, 95], to: [-35, 14, 80], look: [MX, 0, MZ], dur: 6 },
    { cam: [MX + 16, 4, MZ + 18], look: [MX, 1, MZ], dur: 9,
      text: { k: 'Хиляди хора тръгнали след Исус. Той ги учил и лекувал цял ден. Вече се свечерявало, а наоколо нямало хляб.', t: 'Пет хиляди мъже, освен жените и децата. Исус ги вижда „като овце без пастир“ и се смилява. Денят преваля, а мястото е пусто.', f: 'Пет хиляди мъже, освен жени и деца. Мястото е пусто, денят преваля.' } }
  ],

  objectives: [
    { text: 'Отиди при множеството на поляната', done: f => f.arrived, at: [MX + 16, MZ - 2] },
    { text: 'Попитай Филип откъде да купим хляб', done: f => f.philip, show: f => f.arrived, at: [MX + 14, MZ - 5.5] },
    { text: 'Виж какво е намерил Андрей', done: f => f.loaves, show: f => f.philip, at: [RX + 2, RZ + 4.5] },
    { text: 'Благослови и разчупи хляба', done: f => f.blessed, show: f => f.loaves, at: [RX, RZ + 2.2] },
    { text: f => `Раздай хляба на хората (${fed(f)} от 4 групи)`, done: f => fed(f) === 4, show: f => f.blessed, at: f => { const i = GROUPS.findIndex((_, k) => !f['g' + k]); return i < 0 ? null : [GROUPS[i][0], GROUPS[i][1] - 3]; } },
    { text: 'Кажи на учениците да съберат останалото', done: f => f.gathered, show: f => fed(f) === 4, at: [MX + 14, MZ - 5.5] },
    { text: 'Изпрати учениците към лодката', done: f => f.finished, show: f => f.gathered, at: [RX + 2, RZ + 4.5] },
    { text: 'По желание: изпечи рибите на огъня', done: f => f.fish, show: f => f.loaves, at: [FIRE[0], FIRE[1] + 1.2] }
  ],

  zones: [
    { id: 'arr', x: MX + 16, z: MZ - 2, r: 4, when: f => !f.arrived,
      enter: api => api.say([{ name: 'Петър', say: 'Учителю, мястото е пусто, а часът е късен. Пусни народа да отидат по селата и да си купят храна.' }], () => api.set('arrived')) }
  ],

  spots: [
    { x: RX, z: RZ + 2.2, model: 'none', label: 'Благослови хляба', when: f => f.loaves && !f.blessed,
      act: api => api.activity('break', { at: [RX, RZ + 1.2], y: 0.75, yaw: 0, eye: 0.7 }, () => {
        api.say([{ name: 'Разказвач', style: 'narr', say: 'Исус поглежда към небето, благодари, разчупва хлябовете и ги дава на учениците.', quote: 'JHN.6.11' }], () => { api.set('blessed'); api.carry('кошница с хляб и риба'); });
      }) },
    ...GROUPS.map(([x, z], i) => ({ x, z: z - 3, model: 'none', label: 'Раздай хляб', when: f => f.blessed && !f['g' + i],
      act: api => { api.set('g' + i); sfx('chime'); api.toast(['„Хлябът не свършва! Колкото и да чупим!“', '„Слава на Бога! Децата ядат до насита!“', '„Откъде е всичко това?“', '„Хлябът е топъл, като току-що изпечен!“'][i]); if (fed(api.flags) === 4) api.carry(null); } })),
    { x: FIRE[0], z: FIRE[1] + 1.2, model: 'none', label: 'Изпечи рибите', when: f => f.loaves && !f.fish,
      act: api => api.activity('fire', { at: [FIRE[0], FIRE[1] + 0.4], y: 0.1, yaw: 0, eye: 0.7 }, () => { api.set('fish'); sfx('fire'); api.reward({ id: 'fish14' }); }) }
  ],

  npcs: [
    { id: 'philip', name: 'Филип', x: MX + 14, z: MZ - 7, yaw: Math.PI, look: LOOK.philip, mobile: true, solid: true,
      marker: f => (f.arrived && !f.philip) || (fed(f) === 4 && !f.gathered), start: f => fed(f) === 4 ? 'gather' : f.philip ? 'wait' : f.arrived ? 'a' : 'early',
      nodes: {
        early: { say: 'Толкова народ! Чак от градовете пеша са дошли.' },
        a: { name: 'Исус', say: '„Откъде да купим хляб, за да се нахранят тия?“ (Исус пита така, за да изпита Филип, защото знае какво ще направи.)', next: 'b' },
        b: { say: 'За двеста динария хляб не ще им стигне, всеки да получи поне по малко! Това е заплатата за почти година работа!', set: 'philip', do: api => api.toast('Андрей вика отдалеч, от камъка на хълма.') },
        wait: { say: 'Какво е намерил Андрей?' },
        gather: { say: 'Всички ядоха и се наситиха! Учителю, какво да правим с останалото?',
          choices: [{ t: '„Съберете останалите късове, за да не се изгуби нищо.“', go: 'g2' }] },
        g2: { name: 'Разказвач', style: 'narr', quote: 'JHN.6.12', say: 'Учениците тръгват с кошници между хората.', do: api => gather(api) }
      } },
    { id: 'andrew', name: 'Андрей', x: RX + 2, z: RZ + 3, yaw: 0, look: LOOK.andrew, mobile: true, solid: true,
      marker: f => (f.philip && !f.loaves) || (f.gathered && !f.finished), start: f => f.gathered ? 'end' : f.loaves ? 'wait' : f.philip ? 'a' : 'early',
      nodes: {
        early: { say: 'Изморени са, Учителю. Някои са дошли с болни на ръце.' },
        a: { say: 'Тук има едно момче. Казва се Йоил. Майка му му е дала обяд за из път… Но какво е това за толкова народ?', quote: 'JHN.6.9', next: 'b' },
        b: { name: 'Момчето Йоил', voice: 'child', say: 'Вземи ги, Учителю. Всичките! Аз мога да не ям.', choices: [{ t: '„Накарайте хората да насядат.“', set: 'loaves', do: api => { api.npc('boy').pose = 'praise'; api.toast('Хората сядат на зелената трева, по групи от по петдесет и по сто.'); } }] },
        wait: { say: 'Хората насядаха по групи. Чакат.' },
        end: { say: { k: 'Хората викат, че Ти си великият пророк! Искат да Те направят цар!', t: 'Учителю, хората казват: „Това е наистина Пророкът, Който трябва да дойде на света!“ Някои искат да Те вземат насила и да Те провъзгласят за цар!', f: 'Искат насила да Те направят цар.' },
          choices: [{ t: 'Качете се в лодката и минете напред. Аз ще разпусна народа и ще се помоля.', action: 'finish' }] }
      } },
    { id: 'boy', name: 'Момчето Йоил', x: RX + 3.2, z: RZ + 3.4, yaw: -0.8, look: LOOK.child, mobile: true,
      start: () => 'a', nodes: { a: { say: f => f.blessed ? 'Моите пет хляба… нахраниха всички! Ще разкажа на мама!' : 'Имам пет ечемични хляба и две риби.' } } },
    { id: 'peter', name: 'Петър', x: MX + 18, z: MZ - 4, yaw: Math.PI, look: LOOK.peter, mobile: true, start: () => 'a',
      nodes: { a: { say: f => f.blessed ? 'Чупя и чупя, а в кошницата пак има! Как е възможно?' : 'Да пуснем народа, преди да е мръкнало.' } } }
  ],

  setup(api) {
    GROUPS.forEach(([x, z], i) => crowd(api, { x, z, n: 12, r1: 1.2, r2: 3.6, poses: ['sit', 'sit', 'kneel'], seed: 40 + i }));
    crowd(api, { x: MX - 2, z: MZ + 8, n: 24, r1: 18, r2: 30, face: [RX, RZ], arc: [-1, 1], poses: ['sit', 'sit', null], seed: 50 });
    const T = api.THREE;
    for (let i = 0; i < 7; i++) { const s = new T.Mesh(new T.DodecahedronGeometry(0.18, 0), new T.MeshStandardMaterial({ color: '#6a6050' })); s.position.set(FIRE[0] + Math.cos(i) * 0.5, 0.1, FIRE[1] + Math.sin(i) * 0.5); api.scene.add(s); }
  },
  update(api, dt, t) { if (!api.flags.loaves) follow(api, ['peter'], t); },

  quiz: [
    { q: 'Колко хляба и колко риби има момчето?', a: ['Два хляба и пет риби', 'Пет хляба и две риби', 'Седем хляба и три риби'], ok: 1, why: 'Йоан 6:9.' },
    { q: 'Какво прави Исус, преди да раздаде хляба?', a: ['Благодари', 'Продава го', 'Крие го'], ok: 0, why: 'Йоан 6:11: „като благодари, раздаде“.' },
    { q: 'Колко кошници остават?', a: ['Една', 'Седем', 'Дванадесет'], ok: 2, why: 'Йоан 6:13: дванадесет кошници.' },
    { q: 'Какво казва по-късно Исус за Себе Си?', a: ['„Аз съм хлябът на живота“', '„Аз съм пекар“', '„Аз съм царят на Галилея“'], ok: 0, why: 'Йоан 6:35.' }
  ]
};

function gather(api) {
  api.cine([
    { cam: [MX + 10, 3, MZ + 14], look: [MX, 0.8, MZ + 4], dur: 6, text: 'Учениците минават между групите. Кошниците се пълнят: една, две, пет…' },
    { cam: [RX + 4, 1.6, RZ + 6], look: [RX + 2, 0.4, RZ + 3], dur: 7, do: a => baskets(a),
      text: { k: 'Дванадесет пълни кошници! Повече, отколкото имали в началото!', t: 'Събират дванадесет кошници с къшеи от петте ечемични хляба. Повече, отколкото е имало в началото.', f: 'Дванадесет пълни кошници.' }, quote: 'JHN.6.35' }
  ], () => { api.set('gathered'); api.fact('barley'); });
}

function baskets(api) {
  const T = api.THREE;
  for (let i = 0; i < 12; i++) {
    const b = new T.Mesh(new T.CylinderGeometry(0.32, 0.25, 0.4, 10), new T.MeshStandardMaterial({ color: '#a08a5a' }));
    b.position.set(RX + 1 + (i % 6) * 0.75, 0.2, RZ + 4.5 + Math.floor(i / 6) * 0.8); api.scene.add(b);
    const br = new T.Mesh(new T.SphereGeometry(0.26, 8, 5), new T.MeshStandardMaterial({ color: '#d9a45a' })); br.scale.y = 0.4; br.position.set(b.position.x, 0.42, b.position.z); api.scene.add(br);
  }
}
