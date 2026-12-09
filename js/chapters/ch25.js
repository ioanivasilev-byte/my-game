// ГЛАВА 25: Пътят на кръста (Лука 23:26-56; Йоан 19:17-42; Марк 15:33-39).
import { sfx } from '../audio.js';
import { JERUSALEM } from '../world/jerusalem.js';
import { LOOK, HANDS, crowd } from '../data/people.js';

const [PX, PZ] = JERUSALEM.pilate, [GX, GZ] = JERUSALEM.golgotha, [TX, TZ] = JERUSALEM.tomb, [WX, WZ] = JERUSALEM.westGate;
const SIMON = [-54, 7], WOMEN = [WX + 7, WZ - 3.4], MARY = [-48, 4.2], FOOT = [GX + 6, GZ + 1];

export default {
  n: 25,
  world: 'jerusalem', worldOpts: { time: 'dark' },
  title: 'Глава 25 · Голгота',
  eye: 1.68, hands: HANDS, music: 'sorrow', amb: 'night', life: false, wanderers: false, speed: 0.42,
  spawn: { x: PX - 1, z: PZ + 5, yaw: Math.PI / 2 },
  next: 'Мина съботата. В неделя рано сутринта, когато беше още тъмно, жените тръгнаха към гроба…',

  introCine: [
    { fade: true, title: 'Глава 25', sub: 'Голгота', cam: [PX - 10, 12, PZ + 22], to: [PX - 16, 9, PZ + 18], look: [GX, 3, GZ], dur: 6 },
    { cam: [PX + 3, 1.9, PZ + 8], look: [PX - 1, 1.4, PZ + 5], dur: 9,
      text: { k: 'Исус носи кръста Си. Слаб е след нощта без сън и след бичуването. Пътят към Голгота минава през западната порта.', t: 'Осъденият сам носи напречната греда на кръста си, през града, пред очите на всички. Исус е изтощен: цяла нощ е бил разпитван и бит. Пътят води през западната порта към хълма Голгота.', f: 'Исус носи кръста към Голгота.' } }
  ],

  objectives: [
    { text: 'Понеси кръста към западната порта', done: f => f.simon, at: [SIMON[0], SIMON[1]] },
    { text: 'Спри при плачещите жени до портата', done: f => f.women, show: f => f.simon, at: [WOMEN[0], WOMEN[1] + 1.4] },
    { text: 'Изкачи се до Голгота', done: f => f.cross, show: f => f.women, at: [FOOT[0], FOOT[1]] },
    { text: 'По желание: погледни майка Си в тълпата', skip: ['t_mary'], done: f => f.t_mary, show: f => !f.simon, at: [MARY[0], MARY[1] + 1.4] },
    { text: 'По желание: благодари на Симон Киринеец', skip: ['t_simon'], done: f => f.t_simon, show: f => f.simon && !f.cross, at: [WX + 2, WZ + 1] }
  ],

  zones: [
    { id: 'simon', x: SIMON[0], z: SIMON[1], r: 3, when: f => !f.simon, enter: api => simon(api) },
    { id: 'women', x: WOMEN[0], z: WOMEN[1] + 1.4, r: 3, when: f => f.simon && !f.women, enter: api => women(api) },
    { id: 'foot', x: FOOT[0], z: FOOT[1], r: 3.5, when: f => f.women && !f.cross, enter: api => cross(api) }
  ],

  spots: [],

  npcs: [
    { id: 'mary', name: 'Мария, майка Му', x: MARY[0], z: MARY[1], yaw: Math.PI, look: LOOK.mary, mobile: true, marker: f => !f.t_mary && !f.simon, start: () => 'a',
      nodes: { a: { set: 't_mary', say: '(Мария не може да каже нищо. Тя само гледа Сина Си. Тридесет и три години по-рано Симеон ѝ беше казал: „И на тебе самата меч ще прониже душата.“)' } } },
    { id: 'john', name: 'Йоан', x: MARY[0] + 1, z: MARY[1] + 0.4, yaw: Math.PI, look: LOOK.john, mobile: true, start: () => 'a',
      nodes: { a: { say: 'Ще бъда до нея, Учителю. Няма да я оставя.' } } },
    { id: 'simon', name: 'Симон Киринеец', x: SIMON[0] - 3, z: SIMON[1] + 3, yaw: Math.PI / 2, mobile: true, look: { kind: 'man', beard: true, robe: '#6a5a3a', robe2: '#4a3a2a', head: '#8a6a45' },
      marker: f => f.simon && !f.t_simon && !f.cross, start: () => 'a',
      nodes: { a: { set: 't_simon', say: f => f.simon ? 'Идвах от нивата… Не знаех кой си. Но сега, като нося кръста Ти, нещо в мене се променя. Ще разкажа на синовете си, Александър и Руф.' : 'Какво става тук?' } } },
    { id: 'woman', name: 'Жените на Йерусалим', x: WOMEN[0], z: WOMEN[1], yaw: 0, look: { kind: 'woman', robe: '#5a4a5a', robe2: '#3a3040', head: '#2a2a2a' }, mobile: true, start: () => 'a',
      nodes: { a: { say: '(жените плачат и бият гърди)' } } },
    { id: 'cent', name: 'Стотникът', x: PX + 1, z: PZ + 6.5, yaw: -Math.PI / 2, look: LOOK.soldier, mobile: true, start: () => 'a', nodes: { a: { say: 'Върви!' } } },
    ...[0, 1].map(i => ({ id: 'g' + i, name: 'Войник', x: PX + 2 + i, z: PZ + 4 + i, yaw: -Math.PI / 2, mobile: true, look: LOOK.soldier, start: () => 'a', nodes: { a: { say: 'Мълчи и върви.' } } }))
  ],

  setup(api) {
    api.carry('кръста');
    crowd(api, { x: -30, z: 15, n: 10, r1: 2, r2: 4.5, face: [-30, 9], poses: [null, 'point', 'pray', 'talk'], seed: 251 });
    crowd(api, { x: -48, z: 0, n: 6, r1: 2, r2: 3.5, face: [-48, 8], poses: [null, 'pray', 'kneel'], seed: 252 });
    crowd(api, { x: WOMEN[0] + 1, z: WOMEN[1] - 1, n: 5, r1: 0.6, r2: 2, face: [WOMEN[0], WOMEN[1] + 3], poses: ['kneel', 'pray', null], seed: 253 });
    crowd(api, { x: GX + 8, z: GZ + 10, n: 12, r1: 2, r2: 6, face: [GX - 6, GZ], poses: [null, 'point', 'kneel'], seed: 254 });
    if (api.flags.simon) api.engine.speedMul = 0.7;
  },
  update(api, dt, t) {
    if (api.flags.cross) return;
    const p = api.engine.player;
    ['cent', 'g0', 'g1'].forEach((id, i) => { const g = api.npc(id); if (g && !g.script && Math.hypot(g.obj.position.x - p.x, g.obj.position.z - p.z) > 3.5) api.moveNPC(id, [[p.x + 2 + i * 0.8, p.z + (i - 1) * 1.4]], null, 1.3); });
    if (api.flags.simon) { const s = api.npc('simon'); if (s && !s.script && Math.hypot(s.obj.position.x - p.x, s.obj.position.z - p.z) > 2.5) api.moveNPC('simon', [[p.x + 1.4, p.z - 0.8]], null, 1.4); }
  },

  quiz: [
    { q: 'Кой помага на Исус да носи кръста?', a: ['Петър', 'Симон Киринеец', 'Пилат'], ok: 1, why: 'Лука 23:26.' },
    { q: 'Какво казва Исус за онези, които Го разпъват?', a: ['„Отче, прости им, защото не знаят какво правят.“', '„Накажи ги!“', 'Нищо'], ok: 0, why: 'Лука 23:34.' },
    { q: 'Какво обещава Исус на разкаялия се разбойник?', a: ['„Днес ще бъдеш с Мене в рая.“', '„Ще слезеш от кръста.“', '„Ще станеш цар.“'], ok: 0, why: 'Лука 23:43.' },
    { q: 'На кого Исус поверява майка Си?', a: ['На Петър', 'На Йоан, ученика, когото обичаше', 'На Пилат'], ok: 1, why: 'Йоан 19:26-27.' }
  ]
};

function simon(api) {
  api.cine([
    { cam: [SIMON[0] + 3, 1.2, SIMON[1] + 2.5], look: [SIMON[0], 0.6, SIMON[1]], dur: 6, sfx: 'thud', text: 'Кръстът е твърде тежък. Исус пада на камъните на улицата.' },
    { cam: [SIMON[0] - 2, 1.7, SIMON[1] + 3], look: [SIMON[0] - 1, 1.4, SIMON[1] + 1], dur: 9, name: 'Разказвач', text: 'Войниците хващат един минувач, който идва от нивата:', quote: 'LUK.23.26',
      do: a => a.place('simon', SIMON[0] - 1, SIMON[1] + 1, Math.PI / 2) }
  ], () => { api.set('simon'); api.carry(null); api.engine.speedMul = 0.7; api.toast('Симон носи кръста след Тебе. Продължи към портата.'); });
}

function women(api) {
  api.say([
    { name: 'Разказвач', style: 'narr', say: 'След Него върви голямо множество народ и жени, които плачат и ридаят за Него.' },
    { name: 'Исус', say: '„Дъщери Йерусалимски, не плачете за Мене, а плачете за себе си и за децата си.“' }
  ], () => { api.set('women'); api.reward({ id: 'cross25', fact: 'golgotha' }); });
}

function cross(api) {
  const R = api.world.refs;
  api.cine([
    { fade: true, cam: [GX + 22, 5, GZ + 18], look: [GX - 6, 5, GZ], dur: 8, music: 'sorrow', do: () => R.crosses.forEach(c => { c.visible = true; }),
      text: { k: 'На хълма Голгота разпънаха Исус. И двама разбойници с Него: единия отдясно, другия отляво.', t: 'Около девет часа сутринта Го разпъват. Над главата Му е надписът: „Исус Назарянин, Цар Юдейски“, на еврейски, гръцки и латински. С Него разпъват двама разбойници.', f: 'Разпъват Исус между двама разбойници.' } },
    { cam: [GX + 14, 3, GZ + 6], look: [GX - 6, 6.5, GZ], dur: 9, name: 'Исус', text: 'Исус се моли за онези, които Го разпъват:', quote: 'LUK.23.34' },
    { cam: [GX + 12, 3.4, GZ - 4], look: [GX - 6, 6.5, GZ - 2], dur: 9, name: 'Исус', text: 'Единият разбойник казва: „Исусе, спомни си за мене, когато дойдеш в царството Си!“ Исус му отговаря:', quote: 'LUK.23.43' },
    { cam: [GX + 10, 2.2, GZ + 4], look: [GX - 2, 3, GZ + 1], dur: 9, name: 'Исус', text: 'Под кръста стоят майка Му и Йоан. Исус им казва:', quote: 'JHN.19.26',
      do: a => { a.place('mary', GX + 1, GZ + 2, -Math.PI / 2); a.place('john', GX + 1.2, GZ + 3, -Math.PI / 2); a.npc('mary').pose = 'kneel'; } },
    { cam: [GX + 24, 6, GZ + 14], look: [GX - 6, 5, GZ], dur: 8, sfx: 'thunder', text: { k: 'От пладне до три часа тъмнина покрила цялата земя.', t: 'От шестия до деветия час, тоест от пладне до три следобед, тъмнина покрива цялата земя. Слънцето помръква.', f: 'Тъмнина от пладне до три.' } },
    { cam: [GX + 12, 3, GZ + 3], look: [GX - 6, 6.5, GZ], dur: 9, name: 'Исус', text: 'Исус извиква със силен глас:', quote: 'JHN.19.30', sfx: 'thunder' },
    { cam: [GX + 6, 1.8, GZ + 6], look: [GX + 3, 1.7, GZ + 2], dur: 9, name: 'Стотникът', voice: 'man', text: 'Земята се тресе. Завесата в Храма се раздира на две. Римският стотник, който стои срещу кръста, казва:', quote: 'MRK.15.39', sfx: 'stone',
      do: a => { a.place('cent', GX + 3, GZ + 2, -Math.PI / 2); a.npc('cent').pose = 'kneel'; } },
    { fade: true, cam: [TX + 10, 2.5, TZ + 6], look: [TX - 1.5, 1, TZ], dur: 9, music: 'holy',
      text: { k: 'Вечерта Йосиф от Ариматея и Никодим свалят тялото на Исус. Обвиват Го в чисто платно с благоуханни мазила и Го полагат в нов гроб, изсечен в скалата.', t: 'Вечерта Йосиф от Ариматея, тайният ученик, моли Пилат за тялото. Никодим донася смирна и алое, около тридесет килограма. Те обвиват тялото в плащеници и Го полагат в нов гроб в градината. Тя е близо до Голгота.', f: 'Погребват Исус в нов гроб в градината.' } },
    { cam: [TX + 6, 1.6, TZ + 3], look: [TX - 1.2, 1.2, TZ], dur: 7, sfx: 'stone', text: 'Привалват голям камък на входа на гроба. Мария Магдалина и другата Мария седят срещу гроба и плачат.' }
  ], () => { api.set('cross'); api.finish(); });
}
