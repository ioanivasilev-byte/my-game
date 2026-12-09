// ГЛАВА 24: Пред Каиафа и Пилат (Марк 14:53-72; Лука 22:54-62; Йоан 18:28-19:16).
import { sfx } from '../audio.js';
import { JERUSALEM } from '../world/jerusalem.js';
import { LOOK, HANDS, crowd } from '../data/people.js';

const [CX, CZ] = JERUSALEM.caiaphas, [PX, PZ] = JERUSALEM.pilate;
const STAND = [CX, CZ - 3.6], FIRE = [CX + 4, CZ + 2], GAB = [PX, PZ + 3.6];

export default {
  n: 24,
  world: 'jerusalem', worldOpts: { time: 'dawn' },
  title: 'Глава 24 · „Ето Човекът!“',
  eye: 1.68, hands: HANDS, music: 'tense', amb: 'night', life: false, wanderers: false, speed: 0.6,
  spawn: { x: CX - 1, z: CZ + 6, yaw: 0 },
  next: 'Исус понася кръста Си и излиза към мястото, наречено Лобно, а на еврейски Голгота.',

  introCine: [
    { fade: true, title: 'Глава 24', sub: '„Ето Човекът!“', cam: [CX + 16, 10, CZ + 16], to: [CX + 10, 7, CZ + 12], look: [CX, 1, CZ], dur: 6 },
    { cam: [CX + 6, 2, CZ + 7], look: [CX, 1.6, CZ - 2], dur: 9,
      text: { k: 'Вързан, Исус е отведен в двора на първосвещеника Каиафа. Посред нощ са се събрали старейшините и книжниците.', t: 'Нощем, противно на собствения им закон, членовете на синедриона се събират в двора на Каиафа. Търсят свидетелство против Исус, за да Го осъдят на смърт.', f: 'Нощен съд в двора на Каиафа.' } }
  ],

  objectives: [
    { text: 'Застани пред съвета', done: f => f.council, at: [STAND[0], STAND[1] + 0.6] },
    { text: 'Слез при огъня в двора', done: f => f.peter, show: f => f.council, at: [FIRE[0] - 1.6, FIRE[1] + 1.2] },
    { text: 'Застани пред Пилат на Гаввата', done: f => f.pilate, show: f => f.dawn, at: [GAB[0], GAB[1]] },
    { text: 'Изслушай присъдата', done: f => f.finished, show: f => f.pilate, at: [GAB[0] + 1, GAB[1] + 0.6] },
    { text: 'По желание: погледни Йоан до портата', skip: ['t_john'], done: f => f.t_john, show: f => f.council && !f.dawn, at: [CX + 2.4, CZ + 7.6] },
    { text: 'По желание: изслушай пратеника на Пилатовата жена', skip: ['t_wife'], done: f => f.t_wife, show: f => f.pilate, at: [PX + 6, PZ + 4] }
  ],

  zones: [
    { id: 'stand', x: STAND[0], z: STAND[1] + 0.6, r: 2.2, when: f => !f.council, enter: api => council(api) },
    { id: 'fire', x: FIRE[0] - 1.6, z: FIRE[1] + 1.2, r: 2.2, when: f => f.council && !f.peter, enter: api => denial(api) },
    { id: 'gab', x: GAB[0], z: GAB[1], r: 2, when: f => f.dawn && !f.pilate, enter: api => pilate(api) }
  ],

  spots: [],

  npcs: [
    { id: 'caiaphas', name: 'Каиафа', x: CX, z: CZ - 6.2, yaw: 0, look: { ...LOOK.priest, robe: '#3a4a8a', robe2: '#c7952f', head: '#e8e2d2' }, start: () => 'a',
      nodes: { a: { say: f => f.council ? 'Отведете Го. На разсъмване ще Го предадем на римляните.' : 'Нищо ли не отговаряш?' } } },
    { id: 'john', name: 'Йоан', x: CX + 2.4, z: CZ + 7, yaw: Math.PI, look: LOOK.john, mobile: true, hidden: f => f.dawn, marker: f => f.council && !f.t_john, start: () => 'a',
      nodes: { a: { set: 't_john', say: 'Учителю… (Йоан не казва нищо. Само остава, макар всички други да избягаха.)' } } },
    { id: 'peter', name: 'Петър', x: FIRE[0] + 1, z: FIRE[1] + 0.8, yaw: -Math.PI / 2, look: LOOK.peter, mobile: true, hidden: f => f.dawn, start: () => 'a',
      nodes: { a: { say: f => f.peter ? '(Петър покрива лицето си с ръце.)' : 'Студено е… просто се грея.' } } },
    { id: 'maid', name: 'Слугинята', x: FIRE[0] - 0.6, z: FIRE[1] + 1.5, yaw: 2.4, look: { kind: 'woman', robe: '#7a6a5a', robe2: '#5a4a3a' }, mobile: true, hidden: f => f.dawn, start: () => 'a',
      nodes: { a: { say: 'И ти беше с Исус Галилеянина!' } } },
    { id: 'pilate', name: 'Пилат', x: PX, z: PZ - 0.6, yaw: 0, mobile: true, look: { kind: 'man', robe: '#f0ebe0', robe2: '#8a1a1a', belt: '#c7952f', head: null }, start: () => 'a',
      nodes: { a: { say: f => f.pilate ? 'Аз не намирам в Него никаква вина.' : 'Каква обвинение донасяте против Тоя Човек?' } } },
    { id: 'wife', name: 'Пратеникът', x: PX + 6, z: PZ + 2.8, yaw: Math.PI, mobile: true, look: { kind: 'man', robe: '#e8e0cc', robe2: '#6a5a7a' }, hidden: f => !f.pilate, marker: f => !f.t_wife, start: () => 'a',
      nodes: { a: { set: 't_wife', say: 'Нося вест за управителя от жена му: „Нищо да нямаш с Тоя Праведник, защото днес насън много пострадах заради Него.“' } } },
    ...[0, 1].map(i => ({ id: 'g' + i, name: 'Стражар', x: CX - 1 + i * 2, z: CZ + 7.6, yaw: Math.PI, mobile: true, look: { kind: 'man', beard: true, robe: '#4a4a5a', robe2: '#2a2a30' }, start: () => 'a', nodes: { a: { say: 'Върви!' } } }))
  ],

  setup(api) {
    const p = api.npc('pilate'); p.lie = true; p.obj.position.y = 1.1;
    api.npc('caiaphas').lie = true; api.npc('caiaphas').obj.position.y = 1.2;
    // съветът по стълбите
    crowd(api, { x: CX, z: CZ - 5.4, n: 10, r1: 2, r2: 5, arc: [-1.1, 1.1], face: [STAND[0], STAND[1]], poses: [null, 'talk', 'point'], seed: 241 });
    // народът пред Гаввата
    crowd(api, { x: PX, z: PZ + 12, n: 26, r1: 3, r2: 9, face: [PX, PZ], poses: [null, 'point', 'cheer', 'talk'], seed: 242 });
    if (api.flags.peter) api.npc('maid').pose = 'point';
  },
  update(api, dt, t) {
    if (!api.flags.dawn) {
      const p = api.engine.player; [0, 1].forEach(i => { const g = api.npc('g' + i); if (g && !g.script && Math.hypot(g.obj.position.x - p.x, g.obj.position.z - p.z) > 3) api.moveNPC('g' + i, [[p.x - 1 + i * 2, p.z + 1.8]], null, 1.4); });
    }
  },

  quiz: [
    { q: 'Какво отговаря Исус на Каиафа на въпроса „Ти ли си Христос?“', a: ['„Аз съм.“', 'Нищо', '„Не зная.“'], ok: 0, why: 'Марк 14:62.' },
    { q: 'Какво става, след като Петър се отрича трети път?', a: ['Пропява петел и Исус поглежда Петър', 'Започва буря', 'Петър избягва в Галилея'], ok: 0, why: 'Лука 22:60-61.' },
    { q: 'Какво казва Исус на Пилат за Своето царство?', a: ['„Моето царство не е от тоя свят.“', '„Ще превзема Рим.“', '„Нямам царство.“'], ok: 0, why: 'Йоан 18:36.' },
    { q: 'Какво казва Пилат, когато извежда Исус с трънения венец?', a: ['„Ето Човекът!“', '„Освободете Го!“', '„Това е цар!“'], ok: 0, why: 'Йоан 19:5.' }
  ]
};

function council(api) {
  api.say([
    { name: 'Свидетел', voice: 'man', say: 'Чухме Го да казва: „Ще разруша тоя храм, направен с ръце, и в три дни ще съградя друг.“' },
    { name: 'Друг свидетел', voice: 'man', say: 'Не, не беше така… Той каза… не помня точно.' },
    { name: 'Разказвач', style: 'narr', say: 'Свидетелствата им не са съгласни. Исус мълчи.' },
    { name: 'Каиафа', voice: 'man', say: 'Нищо ли не отговаряш? Заклевам Те в живия Бог: Ти ли си Христос, Синът на Благословения?' }
  ], () => api.cine([
    { cam: [STAND[0] + 2, 1.7, STAND[1] + 2.5], look: [CX, 2.4, CZ - 6.2], dur: 9, name: 'Исус', text: 'Исус отговаря:', quote: 'MRK.14.62', music: 'tense' },
    { cam: [CX - 2, 2.6, CZ - 1], look: [CX, 2.2, CZ - 6.2], dur: 7, sfx: 'crack', do: a => { a.npc('caiaphas').pose = 'point'; },
      text: 'Първосвещеникът раздира дрехите си: „Защо ни са още свидетели? Чухте богохулството! Какво мислите?“ И всички казват: „Повинен е на смърт.“' }
  ], () => { api.npc('caiaphas').pose = null; api.set('council'); api.toast('Стражарите Те свалят по стълбите в двора. Там, до огъня, е Петър.'); }));
}

function denial(api) {
  api.cine([
    { cam: [FIRE[0] - 3, 1.6, FIRE[1] + 3], look: [FIRE[0] + 0.4, 1.2, FIRE[1] + 1], dur: 6, name: 'Слугинята', voice: 'woman', text: '„И ти беше с Исус Назарянина!“ – „Не зная, нито разбирам какво казваш.“', do: a => { a.npc('maid').pose = 'point'; } },
    { cam: [FIRE[0] + 3, 1.6, FIRE[1] + 3], look: [FIRE[0] + 1, 1.3, FIRE[1] + 0.8], dur: 6, name: 'Слуга', voice: 'man', text: '„И ти си от тях!“ – „Човече, не съм!“' },
    { cam: [FIRE[0] + 2, 1.5, FIRE[1] - 1], look: [FIRE[0] + 1, 1.3, FIRE[1] + 0.8], dur: 7, name: 'Роднина на Малх', voice: 'man', text: '„Не те ли видях аз в градината с Него? И говорът ти те издава!“ Петър започва да се кълне: „Не познавам Тоя Човек!“' },
    { cam: [FIRE[0] - 1, 1.7, FIRE[1] + 2], look: [FIRE[0] + 1, 1.5, FIRE[1] + 0.8], dur: 9, sfx: 'rooster', name: 'Разказвач', text: 'И веднага, докато той още говори, пропява петел.', quote: 'LUK.22.61' },
    { cam: [FIRE[0] + 6, 1.8, FIRE[1] + 4], look: [CX + 1, 1.2, CZ + 8], dur: 6, do: a => a.moveNPC('peter', [[CX + 1, CZ + 9], [CX + 1, CZ + 16]], null, 2.2), text: 'Петър излиза навън и плаче горко.' }
  ], () => {
    api.set('peter');
    api.cine([{ fade: true, cam: [PX + 8, 3, PZ + 16], to: [PX + 4, 2.5, PZ + 12], look: [PX, 1.5, PZ], dur: 8, text: { k: 'Призори Го отвеждат вързан при римския управител Понтий Пилат. Само той може да осъди на смърт.', t: 'Рано сутринта целият синедрион решава да предаде Исус на Пилат. Римляните не позволяват на юдеите сами да изпълняват смъртни присъди.', f: 'Призори Го водят при Пилат.' } }],
      () => { api.set('dawn'); api.update(); api.engine.setPlayer(PX - 1, PZ + 9, 0); });
  });
}

function pilate(api) {
  api.say([
    { name: 'Пилат', voice: 'man', say: 'Ти ли си Царят на юдеите? Твоят народ и първосвещениците Те предадоха на мене. Какво си сторил?' },
    { name: 'Исус', say: 'Исус отговаря:', quote: 'JHN.18.36' },
    { name: 'Пилат', voice: 'man', say: 'Тъй че Ти си цар?' },
    { name: 'Исус', say: '„Ти казваш, че съм цар.“', quote: 'JHN.18.37' },
    { name: 'Пилат', voice: 'man', say: 'Що е истина? (Пилат се обръща към народа) Аз не намирам в Него никаква вина.' }
  ], () => { api.set('pilate'); verdict(api); });
}

function verdict(api) {
  api.cine([
    { cam: [PX + 6, 2.8, PZ + 6], look: [PX, 1, PZ + 12], dur: 7, sfx: 'crowd', text: 'Пилат пита народа: „Кого искате да ви пусна за празника: Варава или Исус, наречен Христос?“ Тълпата вика: „Варава!“' },
    { cam: [PX - 5, 2, PZ + 5], look: [PX, 1.6, PZ + 2], dur: 8, music: 'sorrow',
      text: { k: 'Войниците сплитат венец от тръни и обличат Исус в багреница, като се присмиват: „Радвай се, царю юдейски!“', t: 'Пилат заповядва да бичуват Исус. Войниците сплитат венец от тръни, слагат го на главата Му и Го обличат в пурпурна дреха. Удрят Го и се подиграват: „Радвай се, царю юдейски!“', f: 'Венец от тръни и пурпурна дреха.' } },
    { cam: [PX + 2.5, 2.2, PZ + 8], look: [PX, 2, PZ], dur: 8, name: 'Пилат', voice: 'man', text: 'Пилат извежда Исус пред народа и казва:', quote: 'JHN.19.5', do: a => { a.npc('pilate').pose = 'point'; } },
    { cam: [PX - 4, 2.6, PZ + 4], look: [PX, 1, PZ + 12], dur: 6, sfx: 'crowd', text: '„Разпни Го! Разпни Го!“ Пилат взема вода и измива ръцете си пред народа: „Невинен съм за кръвта на Тоя Праведник.“' }
  ], () => { api.npc('pilate').pose = null; api.reward({ id: 'trial24', fact: 'sanhedrin' }); api.say([{ name: 'Разказвач', style: 'narr', say: 'Тогава Пилат Го предаде да бъде разпнат.', last: 'Продължи' }], () => api.finish()); });
}
