// ГЛАВА 21: В Храма (Матей 21:12-16; 22:34-40; Марк 12:41-44).
import { sfx } from '../audio.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const TABLES = [[32, -30], [32, -38], [32, -46]], DOVES = [35, -56];
const TREAS = [-30, -28], LAW = [-12, -28], KIDS = [10, -28];
const SICK = [[38, -66], [28, -72]];
const healed = f => SICK.filter((_, i) => f['h' + i]).length;
let objs = [];

export default {
  n: 21,
  world: 'jerusalem', worldOpts: { time: 'day' },
  title: 'Глава 21 · Дом за молитва',
  eye: 1.68, hands: HANDS, music: 'temple', amb: 'crowd',
  spawn: { x: 0, z: 4, yaw: 0 },
  next: 'Наближава вечерта на Пасха. Исус праща Петър и Йоан да приготвят Горницата.',

  introCine: [
    { fade: true, title: 'Глава 21', sub: 'Дом за молитва', cam: [60, 40, 20], to: [40, 30, 0], look: [0, 6, -50], dur: 6 },
    { cam: [26, 2.2, -26], look: [32, 1.2, -40], dur: 9, sfx: 'coins',
      text: { k: 'Във външния двор на Храма шумят търговци: менят пари, продават гълъби и агнета. Под колонадите се пазарят.', t: 'Дворът на езичниците е единственото място, където се молят и чужденците. Но сега там е пазар: среброменачи менят парите на поклонниците срещу храмови сикли, търговци продават гълъби и агнета.', f: 'Дворът на Храма е станал пазар.' } }
  ],

  objectives: [
    { text: 'Влез в двора на Храма', done: f => f.inside, at: [0, -22] },
    { text: 'Иди при среброменачите под източната колонада', done: f => f.tables, show: f => f.inside, at: [29.5, -38] },
    { text: 'Поговори с децата, които пеят', done: f => f.kids, show: f => f.tables, at: [KIDS[0], KIDS[1] + 1.6] },
    { text: 'Седни срещу съкровищницата и гледай', done: f => f.widow, show: f => f.kids, at: [TREAS[0] + 3, TREAS[1] + 1.5] },
    { text: 'Отговори на въпроса на законоучителя', done: f => f.finished, show: f => f.widow, at: [LAW[0], LAW[1] + 1.6] },
    { text: 'По желание: пусни гълъбите от клетките', done: f => f.doves, show: f => f.tables, at: [DOVES[0] - 1.6, DOVES[1]] },
    { text: f => `По желание: изцели болните под колонадата (${healed(f)} от 2)`, done: f => healed(f) === 2, show: f => f.tables, at: f => { const i = SICK.findIndex((_, k) => !f['h' + k]); return i < 0 ? null : [SICK[i][0] - 1.4, SICK[i][1]]; } }
  ],

  zones: [
    { id: 'in', x: 0, z: -22, r: 4, when: f => !f.inside,
      enter: api => api.say([{ name: 'Търговец', voice: 'man', say: 'Гълъби! Чисти гълъби за жертва! Само два сикъла!' },
        { name: 'Среброменач', voice: 'man', say: 'Римски динари? Тук не стават. Давай ги на мене, ще ти дам храмови сикли… срещу малка такса.' }], () => api.set('inside')) },
    { id: 'tables', x: 29.5, z: -38, r: 3, when: f => f.inside && !f.tables, enter: api => tables(api) },
    { id: 'treas', x: TREAS[0] + 3, z: TREAS[1] + 1.5, r: 2.5, when: f => f.kids && !f.widow, enter: api => widow(api) }
  ],

  spots: [
    { x: DOVES[0] - 1.6, z: DOVES[1], model: 'none', label: 'Отвори клетките', when: f => f.tables && !f.doves,
      act: api => { api.set('doves'); sfx('dove'); api.flags._fly = true; api.toast('Гълъбите излитат над колонадата и се издигат към небето.'); } },
    ...SICK.map(([x, z], i) => ({ x: x - 1.4, z, model: 'none', label: i ? 'Изцели куция' : 'Изцели слепия', when: f => f.tables && !f['h' + i],
      act: api => api.activity('heal', { at: [x, z], y: 0.95, yaw: -Math.PI / 2 }, () => { api.set('h' + i); const n = api.npc('sick' + i); n.down = false; n.pose = 'praise'; api.toast(i ? '„Ходя! Тридесет години чаках на тази плоча… и ходя!“' : '„Виждам Храма! Толкова е красив!“'); }) }))
  ],

  npcs: [
    { id: 'kids', name: 'Децата', x: KIDS[0], z: KIDS[1], yaw: 0, look: LOOK.child, marker: f => f.tables && !f.kids, start: f => f.kids ? 'done' : 'a',
      nodes: {
        a: { say: 'Осанна на Сина Давидов! Осанна! (децата пеят и подскачат)', do: () => sfx('crowd'), next: 'b' },
        b: { name: 'Първосвещеник', voice: 'man', say: 'Чуваш ли какво казват тия?', choices: [{ t: 'Отговори му с думите на Псалма', go: 'c' }] },
        c: { name: 'Исус', say: '„Да. Нима не сте чели никога…“', quote: 'MAT.21.16', set: 'kids' },
        done: { say: 'Осанна! Осанна!' }
      } },
    { id: 'priest', name: 'Първосвещеник', x: KIDS[0] - 3, z: KIDS[1] - 2, yaw: 0.6, look: LOOK.priest, start: () => 'a',
      nodes: { a: { say: f => f.tables ? 'С каква власт правиш това? И кой Ти е дал тая власт?' : 'Храмът има ред. Търговията помага на поклонниците.' } } },
    { id: 'widow', name: 'Бедната вдовица', x: TREAS[0] - 2, z: TREAS[1] + 3, yaw: Math.PI / 2, look: { kind: 'woman', robe: '#4a4038', robe2: '#3a3430', head: '#2a2622' }, mobile: true,
      start: () => 'a', nodes: { a: { say: 'Това беше всичко, което имах. Но Бог се грижи за вдовиците. Той ще се погрижи и за мене.' } } },
    { id: 'rich', name: 'Богаташ', x: TREAS[0] + 1, z: TREAS[1] + 2, yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#6a2a4a', robe2: '#c7952f', belt: '#c7952f', head: '#c7952f' }, mobile: true,
      start: () => 'a', nodes: { a: { say: 'Видяхте ли колко пуснах? Тежка кесия! Нека всички знаят.' } } },
    { id: 'law', name: 'Законоучител', x: LAW[0], z: LAW[1], yaw: 0, look: LOOK.pharisee, marker: f => f.widow && !f.finished, start: () => 'a',
      nodes: {
        a: { say: 'Учителю, хубаво отговори на садукеите. Кажи ми и Ти: коя е най-голямата заповед в закона?', choices: [{ t: 'Отговори му', go: 'b' }] },
        b: { name: 'Исус', say: 'Исус му казва:', quote: 'MAT.22.37', next: 'c' },
        c: { name: 'Исус', say: '„Това е първата и най-голяма заповед. А втората е подобна на нея:“', quote: 'MAT.22.39', choices: [{ t: 'Изслушай законоучителя', go: 'd' }] },
        d: { say: 'Добре, Учителю! Да обичаш Бога с цялото си сърце и ближния като себе си е повече от всички жертви. ', next: 'e' },
        e: { name: 'Исус', say: '„Не си далеч от Царството Божие.“',
          choices: [{ t: 'Продължи', go: 'f' }] },
        f: { name: 'Разказвач', style: 'narr', say: { k: 'Вечерта Исус излизал от града. Първосвещениците търсели начин да Го хванат, но се бояли от народа.', t: 'Всеки ден Исус поучава в Храма, а нощем излиза на Елеонския хълм. Първосвещениците и книжниците търсят как да Го погубят, но се боят от народа.', f: 'Първосвещениците търсят как да Го погубят.' },
          choices: [{ t: 'Продължи', action: 'finish' }] }
      } },
    { id: 'peter', name: 'Петър', x: 2, z: 8, yaw: Math.PI, look: LOOK.peter, mobile: true, start: () => 'a', nodes: { a: { say: f => f.tables ? 'Никога не съм Те виждал такъв… Но Ти си прав. Това е домът на Твоя Отец.' : 'Виж колко камъка, Учителю! Какви сгради!' } } },
    { id: 'chg', name: 'Среброменачът', x: 34, z: -38, yaw: -Math.PI / 2, look: { kind: 'man', beard: true, robe: '#5a6a3a', robe2: '#c7952f', head: '#8a6a45' }, mobile: true,
      start: () => 'a', nodes: { a: { say: f => f.tables ? 'Монетите ми! Всичко се разпиля!' : 'Сикли за храмовия данък! Честен курс!' } } },
    ...SICK.map(([x, z], i) => ({ id: 'sick' + i, name: i ? 'Куцият' : 'Слепият', x, z, yaw: -Math.PI / 2, mobile: true, look: { kind: 'man', beard: true, robe: '#7a6a52', robe2: '#5a4a3a' },
      start: f => 'a', nodes: { a: { say: f => f['h' + i] ? 'Слава на Бога на Израил!' : 'Смили се над мене, Сине Давидов!' } } }))
  ],

  setup(api) {
    const T = api.THREE, sc = api.scene, M = c => new T.MeshStandardMaterial({ color: c, roughness: 0.85 });
    objs = [];
    // масите на среброменачите с монети
    TABLES.forEach(([x, z], i) => {
      const g = new T.Group(); g.position.set(x, 0, z);
      const top = new T.Mesh(new T.BoxGeometry(1.1, 0.08, 2), M('#7a5232')); top.position.y = 0.8; g.add(top);
      for (const [a, b] of [[-0.45, -0.85], [0.45, -0.85], [-0.45, 0.85], [0.45, 0.85]]) { const l = new T.Mesh(new T.BoxGeometry(0.08, 0.8, 0.08), M('#5a3a22')); l.position.set(a, 0.4, b); g.add(l); }
      for (let k = 0; k < 8; k++) { const c = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.03 + (k % 3) * 0.04, 10), M(k % 2 ? '#c7952f' : '#b8b8b0')); c.position.set(-0.3 + (k % 3) * 0.3, 0.86, -0.7 + k * 0.2); g.add(c); }
      sc.add(g); objs.push(g); if (!api.flags.tables) api.engine.addCollider(x, z, 1.1, 2);
      if (api.flags.tables) { g.rotation.z = 1.9; g.position.y = 0.5; g.position.x += 0.6; }
    });
    // клетки с гълъби
    const cage = new T.Mesh(new T.BoxGeometry(1.2, 0.9, 1.6), new T.MeshStandardMaterial({ color: '#8a6a3a', wireframe: true })); cage.position.set(DOVES[0], 0.45, DOVES[1]); sc.add(cage); api.engine.addCollider(DOVES[0], DOVES[1], 1.2, 1.6);
    const birds = []; for (let i = 0; i < 7; i++) { const b = new T.Mesh(new T.SphereGeometry(0.11, 6, 4), M('#eeeeea')); b.scale.set(1, 0.8, 1.5); b.position.set(DOVES[0] - 0.4 + (i % 3) * 0.4, 0.3 + Math.floor(i / 3) * 0.3, DOVES[1] - 0.5 + (i % 2) * 0.6); b.userData.ph = i; sc.add(b); birds.push(b); }
    api._birds = birds;
    // съкровищницата: тръбовидни кутии
    for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CylinderGeometry(0.15, 0.4, 1.1, 10), M('#b08a3a')); b.position.set(TREAS[0] + i * 0.9 - 0.9, 0.55, TREAS[1]); sc.add(b); }
    api.engine.addCollider(TREAS[0], TREAS[1], 2.8, 0.6);
    // търговци и поклонници
    crowd(api, { x: -30, z: -48, n: 10, r1: 1, r2: 8, poses: [null, 'pray', 'talk', 'bow'], seed: 211 });
    crowd(api, { x: 30, z: -62, n: 6, r1: 1, r2: 4, poses: [null, 'talk', 'pray'], seed: 212 });
    SICK.forEach((_, i) => { if (!api.flags['h' + i]) { const n = api.npc('sick' + i); if (i) n.pose = 'sit'; else n.pose = 'sit'; } });
  },
  update(api, dt, t) {
    if (api.flags._fly && api._birds) api._birds.forEach(b => { b.position.y += dt * (2 + b.userData.ph * 0.2); b.position.x += Math.sin(t * 3 + b.userData.ph) * dt * 2; b.position.z -= dt * 1.5; if (b.position.y > 40) b.visible = false; });
    if (!api.flags.tables) follow(api, ['peter'], t);
  },

  quiz: [
    { q: 'Как нарича Исус Храма?', a: ['„Дом за молитва“', '„Пазар“', '„Крепост“'], ok: 0, why: 'Матей 21:13 (Исая 56:7).' },
    { q: 'Кой пее „Осанна“ в Храма?', a: ['Свещениците', 'Децата', 'Войниците'], ok: 1, why: 'Матей 21:15-16.' },
    { q: 'Защо вдовицата е дала най-много?', a: ['Пуснала е злато', 'Дала е всичко, което е имала', 'Дала е най-късно'], ok: 1, why: 'Марк 12:43-44.' },
    { q: 'Коя е втората заповед, подобна на първата?', a: ['„Почитай съботата“', '„Обичай ближния си като себе си“', '„Не кради“'], ok: 1, why: 'Матей 22:39.' }
  ]
};

function tables(api) {
  api.say([{ name: 'Разказвач', style: 'narr', say: 'Исус вижда мерилата, монетите и клетките. Вижда поклонниците, които плащат двойно. Вижда как чужденците нямат къде да се молят.' }], () => {
    api.activity('tables', { at: [TABLES[1][0], TABLES[1][1]], y: 0.8, yaw: -Math.PI / 2 }, () => {
      sfx('coins');
      objs.forEach(g => { g.rotation.z = 1.9; g.position.y = 0.5; g.position.x += 0.6; });
      api.cine([
        { cam: [27, 1.8, -34], look: [32, 0.8, -40], dur: 6, sfx: 'coins', text: 'Масите падат. Монетите се търкалят по плочите. Търговците отстъпват.' },
        { cam: [26, 1.7, -40], look: [31, 1.5, -38], dur: 8, name: 'Исус', text: 'Исус казва високо, така че да Го чуе целият двор:', quote: 'MAT.21.13' }
      ], () => { api.set('tables'); api.npc('chg').pose = 'crouch'; api.reward({ id: 'temple21', fact: 'money' }); api.toast('След това при Него идват слепи и куци. Децата пеят.'); });
    });
  });
}

function widow(api) {
  api.cine([
    { cam: [TREAS[0] + 4, 1.4, TREAS[1] + 3], look: [TREAS[0], 0.9, TREAS[1]], dur: 6, sfx: 'coins', do: a => { a.moveNPC('rich', [[TREAS[0] + 0.3, TREAS[1] + 0.7]], () => a.moveNPC('rich', [[TREAS[0] + 6, TREAS[1] + 6]], null, 1.2), 1); },
      text: 'Исус сяда срещу съкровищницата. Богати хора пускат много пари. Монетите звънят шумно в медните фунии.' },
    { cam: [TREAS[0] + 3, 1.3, TREAS[1] + 2.5], look: [TREAS[0] - 0.6, 0.9, TREAS[1] + 0.6], dur: 7, do: a => a.moveNPC('widow', [[TREAS[0] - 0.6, TREAS[1] + 0.7]], () => a.moveNPC('widow', [[TREAS[0] - 4, TREAS[1] + 4]], null, 0.9), 0.9),
      text: 'Една бедна вдовица пуска две лепти: най-малките монети. Едва се чуват.' },
    { cam: [TREAS[0] + 4.5, 1.5, TREAS[1] + 3.5], look: [TREAS[0] + 3, 1.3, TREAS[1] + 1.5], dur: 8, name: 'Исус', text: 'Исус повиква учениците Си:', quote: 'MRK.12.43' }
  ], () => api.set('widow'));
}
