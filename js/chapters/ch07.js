// ГЛАВА 7: Сватбата в Кана (Йоан 2:1-11).
import { wellSpot } from '../world/common.js';
import { sfx } from '../audio.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const JARS = [7, -6], STEW = [-6, -5], MARY = [3, 5], CANOPY = [0, -9], OVEN = [-9, 6];

export default {
  n: 7,
  world: 'judea', worldOpts: { place: 'cana', time: 'evening' },
  title: 'Глава 7 · Сватбата в Кана',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'crowd',
  spawn: { x: 0, z: 60, yaw: 0 },
  next: 'След сватбата Исус отива в Йерусалим за празника Пасха.',

  introCine: [
    { fade: true, title: 'Глава 7', sub: 'Сватбата в Кана', cam: [20, 12, 30], to: [12, 8, 18], look: [0, 1, 0], dur: 6 },
    { cam: [8, 3, 10], to: [5, 2.5, 6], look: [0, 1.4, -6], dur: 9,
      text: { k: 'В Кана имало сватба. Гостите пеели, танцували и се веселили. Поканени били Исус, майка Му Мария и учениците.', t: 'Сватбите в Галилея траят до седмица. Целият град е поканен. Тук са Мария, Исус и Неговите ученици.', f: 'На третия ден имаше сватба в Кана Галилейска. Там е Мария; поканени са и Исус, и учениците Му.' } }
  ],

  objectives: [
    { text: 'Влез в двора на сватбата', done: f => f.arrived, at: [0, 12] },
    { text: 'Иди при майка Си Мария', done: f => f.mary, show: f => f.arrived, at: [MARY[0], MARY[1] + 1.5] },
    { text: 'Кажи на слугите какво да правят', done: f => f.told, show: f => f.mary, at: [JARS[0] - 1, JARS[1] + 2.5] },
    { text: 'Напълни каменните делви с вода', done: f => f.filled, show: f => f.told, at: [JARS[0], JARS[1] + 1.4] },
    { text: 'Нека слугата занесе на устроителя на пира', done: f => f.wine, show: f => f.filled, at: [JARS[0] - 1, JARS[1] + 2.5] },
    { text: 'Върни се при Мария', done: f => f.finished, show: f => f.wine, at: [MARY[0], MARY[1] + 1.5] },
    { text: 'По желание: поздрави младоженците', skip: ['t_groom'], done: f => f.t_groom, show: f => f.arrived, at: [CANOPY[0], CANOPY[1] + 2.5] },
    { text: 'По желание: помогни на жените да омесят хляб за гостите', done: f => f.bread, show: f => f.arrived, at: [OVEN[0], OVEN[1] + 1.4] },
    { text: 'По желание: извади вода от кладенеца за гостите', done: f => f.water, show: f => f.arrived, at: [0, 4.2] }
  ],

  zones: [
    { id: 'arrive', x: 0, z: 12, r: 6, when: f => !f.arrived,
      enter: api => api.cine([
        { cam: [6, 2, 12], look: [0, 1.2, -4], dur: 6, sfx: 'crowd', text: { k: 'Музика, песни и танци! Хората се радват на младоженците.', t: 'Флейти, тъпанчета и песни. Мъжете танцуват в кръг; жените пеят и пляскат.', f: 'Флейти, песни и танци в кръг.' } },
        { cam: [2, 1.7, 2], look: [MARY[0], 1.5, MARY[1]], dur: 5, text: 'Мария помага на домакините. Изведнъж лицето ѝ става сериозно…' }
      ], () => api.set('arrived')) }
  ],

  spots: [
    { x: JARS[0], z: JARS[1] + 1.4, model: 'none', label: 'Напълни делвите', when: f => f.told && !f.filled,
      act: api => api.activity('jars', { at: [JARS[0], JARS[1] + 0.6], y: 0.85, yaw: 0, eye: 0.75 }, () => { api.set('filled'); api.toast('Шест каменни делви, пълни догоре. Кажи на слугата да налее.'); }) },
    { x: OVEN[0], z: OVEN[1] + 1.4, model: 'none', label: 'Омеси хляб', when: f => f.arrived && !f.bread,
      act: api => api.activity('knead', { at: [OVEN[0], OVEN[1] + 0.6], y: 0.85, yaw: 0 }, () => { api.set('bread'); api.reward({ id: 'bread7' }); }) },
    { x: 0, z: 4.2, model: 'none', label: 'Извади вода', when: f => f.arrived && !f.water,
      act: api => api.activity('well', wellSpot(api.world.refs.well, 0), () => { api.set('water'); api.reward({ id: 'well7' }); }) }
  ],

  npcs: [
    { id: 'mary', name: 'Мария', x: MARY[0], z: MARY[1], yaw: 0, look: LOOK.mary, mobile: true, solid: true,
      marker: f => (f.arrived && !f.mary) || (f.wine && !f.finished),
      start: f => f.wine ? 'end' : f.mary ? 'wait' : f.arrived ? 'a' : 'early',
      nodes: {
        early: { say: 'Сине мой! Радвам се, че дойде. И учениците Ти са добре дошли.' },
        a: { say: { k: 'Сине, свърши им виното! Ще бъде голям срам за младоженците.', t: 'Нямат вино. Сватбата едва е започнала, а виното свърши. Ще бъдат посрамени пред целия град.', f: '„Нямат вино.“' }, quote: 'JHN.2.3',
          choices: [{ t: '„Какво искаш от Мене, жено? Часът Ми още не е дошъл.“', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: 'Мария не спори. Тя се обръща към слугите и им казва:', next: 'c' },
        c: { say: 'Каквото ви каже Той, това направете.', quote: 'JHN.2.5', set: 'mary', do: api => api.toast('Слугите стоят до каменните делви за умиване.') },
        wait: { say: 'Те ще направят каквото им кажеш.' },
        end: { say: { k: 'Сине, Ти зарадва всички! Учениците Ти повярваха в Тебе.', t: 'Видях лицата на учениците Ти. Днес те повярваха. Часът Ти наближава, нали?', f: 'Учениците Ти повярваха.' },
          choices: [{ t: 'Да тръгнем заедно към Капернаум', action: 'finish' }] }
      } },
    { id: 'servant', name: 'Слугата Ахия', x: JARS[0] - 1, z: JARS[1] + 1.6, yaw: Math.PI, look: { kind: 'man', robe: '#8a7a62', robe2: '#6b5541' }, mobile: true,
      marker: f => (f.mary && !f.told) || (f.filled && !f.wine),
      start: f => f.wine ? 'done' : f.filled ? 'pour' : f.mary ? 'a' : 'early',
      nodes: {
        early: { say: 'Тичаме цял ден: вода, хляб, вино… Само че виното свършва.' },
        a: { say: 'Майка Ти ни каза да направим каквото кажеш, Учителю. Какво ще заповядаш?',
          choices: [{ t: '„Напълнете делвите с вода.“', set: 'told', do: api => api.toast('Шестте делви събират по две-три мери: стотици литри.') }] },
        pour: { say: 'Напълнихме ги догоре. А сега?',
          choices: [{ t: '„Налейте сега и занесете на устроителя на пира.“', do: api => wedding(api) }] },
        done: { say: 'Аз гребах вода от кладенеца… Аз знам откъде е това вино!' }
      } },
    { id: 'steward', name: 'Устроителят на пира', x: STEW[0], z: STEW[1], yaw: 0.6, look: { kind: 'man', beard: true, robe: '#7a4a7e', robe2: '#c7952f', belt: '#c7952f' }, mobile: true,
      start: f => f.wine ? 'b' : 'a', nodes: {
        a: { say: 'Всичко трябва да е наред! Гостите не бива да усетят нищо.' },
        b: { say: 'Никога не съм пил такова вино! Откъде ли го е взел младоженецът?' } } },
    { id: 'groom', name: 'Младоженецът', x: CANOPY[0] - 0.7, z: CANOPY[1], yaw: 0, look: { kind: 'man', beard: true, robe: '#efe6d2', robe2: '#c7952f', head: '#c7952f' }, mobile: true,
      marker: f => f.arrived && !f.t_groom, start: f => f.wine ? 'b' : 'a', nodes: {
        a: { say: 'Благодаря, че дойде, Учителю! Днес е най-щастливият ден в живота ми.', choices: [{ t: 'Бог да благослови дома ви с любов и деца.', set: 't_groom' }, { t: 'Радвам се с вас!', set: 't_groom' }] },
        b: { say: 'Устроителят ме похвали за виното… а аз нищо не знам! Ти ли?' } } },
    { id: 'bride', name: 'Невестата', x: CANOPY[0] + 0.7, z: CANOPY[1], yaw: 0, look: { kind: 'woman', robe: '#efe6d2', robe2: '#a8432f', head: '#f0e0c0' }, mobile: true,
      start: () => 'a', nodes: { a: { say: 'Шалом! Добре дошъл на нашата сватба.' } } },
    { id: 'peter', name: 'Петър', x: 2, z: 54, yaw: Math.PI, look: LOOK.peter, mobile: true, start: () => 'a', nodes: { a: { say: 'Сватба! Отдавна не съм виждал толкова радост.' } } },
    { id: 'john', name: 'Йоан', x: -2, z: 54, yaw: Math.PI, look: LOOK.john, mobile: true, start: () => 'a', nodes: { a: { say: 'Майка Ти Мария ни посрещна като свои синове.' } } }
  ],

  setup(api) {
    const T = api.THREE, sc = api.scene;
    const M = c => new T.MeshStandardMaterial({ color: c, roughness: 0.85 });
    // балдахин над младоженците, маси, светилници, каменните делви
    const can = new T.Mesh(new T.BoxGeometry(4, 0.05, 3), M('#e8dcc0')); can.position.set(CANOPY[0], 2.6, CANOPY[1]); sc.add(can);
    for (const [x, z] of [[-1.9, -1.4], [1.9, -1.4], [-1.9, 1.4], [1.9, 1.4]]) { const p = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2.6, 6), M('#7a5232')); p.position.set(CANOPY[0] + x, 1.3, CANOPY[1] + z); sc.add(p); }
    for (const [x, z] of [[-6, 0], [6, 0], [-4, -4], [4, -3]]) {
      const t = new T.Mesh(new T.BoxGeometry(3, 0.4, 1), M('#7a5232')); t.position.set(x, 0.2, z); sc.add(t); api.engine.addCollider(x, z, 3, 1);
      for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 0.05, 8), M('#d9a45a')); b.position.set(x - 1 + i, 0.43, z); sc.add(b); }
    }
    for (let i = 0; i < 6; i++) { const j = new T.Mesh(new T.CylinderGeometry(0.28, 0.22, 0.95, 12), M('#d9cdb2')); j.position.set(JARS[0] - 1.5 + i * 0.6, 0.48, JARS[1]); j.castShadow = true; sc.add(j); }
    api.engine.addCollider(JARS[0], JARS[1], 3.8, 0.8);
    for (const [x, z] of [[-5, 3], [5, 3], [0, -6], [-7, -6], [7, -6]]) { const l = new T.PointLight('#ffb862', 1.6, 9, 1.5); l.position.set(x, 2.2, z); sc.add(l); }
    const ov = new T.Mesh(new T.SphereGeometry(0.9, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), M('#b0683a')); ov.position.set(OVEN[0], 0, OVEN[1] - 0.6); sc.add(ov);
    api.engine.addCollider(OVEN[0], OVEN[1] - 0.6, 1.8, 1.8);
    // танцуващи и седнали гости
    crowd(api, { x: 10, z: 9, n: 10, r1: 2.5, r2: 3.5, poses: ['cheer', 'cheer', 'wave'], seed: 7 });
    crowd(api, { x: 0, z: -2, n: 14, r1: 5, r2: 9, face: [0, -2], arc: [Math.PI * 0.6, Math.PI * 1.4], poses: ['sit', 'sit', 'talk'], seed: 8 });
    ['groom', 'bride'].forEach(id => { api.npc(id).pose = null; });
  },
  update(api, dt, t) { follow(api, ['peter', 'john'], t); },

  quiz: [
    { q: 'Какво казва Мария на Исус на сватбата?', a: ['„Нямат хляб“', '„Нямат вино“', '„Да си вървим“'], ok: 1, why: 'Йоан 2:3.' },
    { q: 'Какво казва Мария на слугите?', a: ['„Бързо, донесете вино!“', '„Каквото ви каже Той, това направете“', '„Скрийте делвите“'], ok: 1, why: 'Йоан 2:5. Добър съвет и днес.' },
    { q: 'С какво напълнили слугите делвите?', a: ['С вино', 'С мляко', 'С вода'], ok: 2, why: 'Йоан 2:7. Водата станала най-хубавото вино.' },
    { q: 'Кое поред е това чудо на Исус?', a: ['Първото', 'Десетото', 'Последното'], ok: 0, why: 'Йоан 2:11: „Тъй постави Иисус начало на чудесата.“' }
  ]
};

function wedding(api) {
  const sv = api.npc('servant'), st = api.npc('steward');
  api.cine([
    { cam: [JARS[0] + 2, 1.6, JARS[1] + 3], look: [JARS[0] - 1, 0.9, JARS[1]], dur: 6, sfx: 'pour', do: () => { sv.pose = 'hold'; },
      text: { k: 'Слугата налял от делвата… и водата вече била вино!', t: 'Слугата гребва от делвата. Това, което тече в чашата, вече не е вода.', f: 'Водата е станала вино.' } },
    { cam: [STEW[0] + 3, 1.7, STEW[1] + 3], look: [STEW[0], 1.5, STEW[1]], dur: 7, do: a => { a.place('servant', STEW[0] + 0.9, STEW[1] + 0.6, -2.2); st.pose = 'hold'; },
      name: 'Устроителят на пира', voice: 'man', text: 'Устроителят опитва, учудва се и вика младоженеца:', quote: 'JHN.2.10' },
    { fade: true, cam: [10, 5, 14], to: [8, 4, 10], look: [0, 1, -2], dur: 8, sfx: 'crowd',
      text: 'Сватбата продължава с радост.', quote: 'JHN.2.11' }
  ], () => { sv.pose = null; st.pose = 'talk'; api.place('servant', JARS[0] - 1, JARS[1] + 1.6, Math.PI); api.set('wine'); sfx('chime'); });
}
