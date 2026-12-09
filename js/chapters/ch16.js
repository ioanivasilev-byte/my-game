// ГЛАВА 16: Притчите (Лука 10:25-37; 15; Матей 13; Марк 10:13-16).
import { sfx } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const LAW = [6, 3], WOUND = [5, 100], SHEP = [-86, 78], LOST = [-112, 112], KIDS = [-8, 34], COIN = [-26, 30], FATHER = [-3, 82], SOWER = [-40, 22];

export default {
  n: 16,
  world: 'galilee',
  title: 'Глава 16 · Притчите',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'sea',
  spawn: { x: 0, z: 14, yaw: 0 },
  next: 'Исус взема Петър, Яков и Йоан и се изкачва с тях на висока планина.',

  introCine: [
    { fade: true, title: 'Глава 16', sub: 'Притчите', cam: [24, 10, 24], to: [14, 7, 14], look: [0, 1, -4], dur: 6 },
    { cam: [8, 2.5, 8], look: [0, 1.2, -2], dur: 8,
      text: { k: 'Исус разказвал истории, наречени притчи. В тях имало овце, семена, монети… А всяка история учела нещо за Бога.', t: 'Исус говори на народа с притчи: кратки истории от всекидневието, в които всеки може да открие истината за Божието царство.', f: 'Исус говори на народа с притчи.' } }
  ],

  objectives: [
    { text: 'Отговори на законника', done: f => f.law, at: [LAW[0], LAW[1] + 1.5] },
    { text: 'Помогни на ранения пътник край пътя', done: f => f.helped, show: f => f.law, at: [WOUND[0], WOUND[1] - 1.4] },
    { text: 'Чуй тревогата на пастира', done: f => f.t_shep, show: f => f.helped, at: [SHEP[0], SHEP[1] + 1.5] },
    { text: 'Намери изгубената овца сред скалите', done: f => f.found, show: f => f.t_shep, at: [LOST[0], LOST[1] + 1.4] },
    { text: 'Върни овцата на пастира', done: f => f.sheep, show: f => f.found, at: [SHEP[0], SHEP[1] + 1.5] },
    { text: 'Благослови децата', done: f => f.kids, show: f => f.sheep, at: [KIDS[0], KIDS[1] + 1.5] },
    { text: 'Отговори на учениците', done: f => f.finished, show: f => f.kids, at: [KIDS[0] + 3, KIDS[1] - 2] },
    { text: 'По желание: помогни на жената да намери изгубената драхма', done: f => f.coin, show: f => f.law, at: [COIN[0], COIN[1] + 1.2] },
    { text: 'По желание: поговори с бащата, който чака на пътя', skip: ['t_father'], done: f => f.t_father, show: f => f.law, at: [FATHER[0], FATHER[1] - 1.5] },
    { text: 'По желание: поговори със сеяча', skip: ['t_sower'], done: f => f.t_sower, at: [SOWER[0], SOWER[1] + 1.5] }
  ],

  spots: [
    { x: WOUND[0], z: WOUND[1] - 1.4, model: 'none', label: 'Превържи раните му', when: f => f.law && !f.helped,
      act: api => api.activity('heal', { at: [WOUND[0], WOUND[1] - 0.4], y: 0.55, yaw: 0, eye: 0.8 }, () => {
        const w = api.npc('wound'); w.down = false; w.pose = 'sit';
        api.say([{ name: 'Ранният пътник', voice: 'man', say: 'Разбойници… Взеха всичко. Минаха двама, но не спряха. А Ти спря.' },
          { name: 'Исус', say: '„Иди и ти прави също тъй“: това не са само думи за законника.', quote: 'LUK.10.37' }], () => { api.set('helped'); api.reward({ id: 'wound16' }); });
      }) },
    { x: LOST[0], z: LOST[1] + 1.4, model: 'none', label: 'Вдигни овцата', when: f => f.t_shep && !f.found,
      act: api => api.activity('lift', { at: [LOST[0], LOST[1] + 0.6], y: 0.55, yaw: 0, eye: 0.85 }, () => { api.set('found'); api.carry('изгубената овца'); sfx('bleat'); }) },
    { x: COIN[0], z: COIN[1] + 1.2, model: 'none', label: 'Помогни в търсенето', when: f => f.law && !f.coin,
      act: api => api.activity('broom', { at: [COIN[0], COIN[1] + 0.4], y: 0.65, yaw: 0, eye: 0.7 }, () => { api.set('coin'); api.say([{ name: 'Жената Сара', voice: 'woman', say: 'Намерихме я! Съседки, елате, радвайте се с мене!' }, { name: 'Исус', say: '„Така, казвам ви, бива радост пред Божиите Ангели и за един грешник, който се кае“ (Лука 15:10).' }]); }) }
  ],

  npcs: [
    { id: 'law', name: 'Законникът', x: LAW[0], z: LAW[1], yaw: Math.PI, look: LOOK.pharisee, mobile: true, solid: true,
      marker: f => !f.law, start: f => f.law ? 'done' : 'a',
      nodes: {
        a: { say: 'Учителю, какво да направя, за да наследя живот вечен?', choices: [{ t: '„Какво е писано в закона? Как четеш?“', go: 'b' }] },
        b: { say: '„Възлюби Господа, твоя Бог, от все сърце… и ближния си като себе си.“ Но… кой е моят ближен?', choices: [{ t: 'Разкажи му притча', go: 'c' }] },
        c: { name: 'Исус', say: 'Един човек слизал от Йерусалим за Йерихон и паднал в ръцете на разбойници. Свещеник минал и отминал. Левит минал и отминал.', quote: 'LUK.10.33', next: 'd' },
        d: { name: 'Исус', say: 'Превързал раните му, качил го на добичето си и го завел в странноприемница. „Кой от тия трима ти се вижда ближен на изпадналия в ръцете на разбойниците?“', next: 'e' },
        e: { say: '…Онзи, който му стори милост.', choices: [{ t: '„Иди и ти прави също тъй.“', set: 'law', do: api => api.toast('По пътя на юг лежи ранен пътник…') }] },
        done: { say: 'Самарянин… Ближен… Трябва да помисля.' }
      } },
    { id: 'wound', name: 'Ранният пътник', x: WOUND[0], z: WOUND[1], yaw: 0, look: { kind: 'man', beard: true, robe: '#a89a80', robe2: '#8a3a2a' }, mobile: true,
      start: f => 'a', nodes: { a: { say: f => f.helped ? 'Ще разказвам за Тебе на всички в Йерихон.' : '…вода… моля…' } } },
    { id: 'shep', name: 'Пастирът Елдад', x: SHEP[0], z: SHEP[1], yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#6b5541', robe2: '#c9b48a', head: '#c9b48a' }, mobile: true, solid: true,
      marker: f => (f.helped && !f.t_shep) || (f.found && !f.sheep), start: f => f.sheep ? 'done' : f.found ? 'back' : f.t_shep ? 'wait' : 'a',
      nodes: {
        a: { say: 'Имах сто овце. Преброих ги три пъти: деветдесет и девет! Малката с черната муцуна я няма. Сигурно е сред скалите на запад…', choices: [{ t: 'Остави деветдесет и деветте. Ще я намерим.', set: 't_shep' }] },
        wait: { say: 'Чуваш ли? Тя блее някъде там, далеч на запад!' },
        back: { say: 'Ти си я намерил! И я носиш на раменете си!', choices: [{ t: 'Дай му овцата', go: 'joy' }] },
        joy: { say: 'Радвайте се с мене, защото намерих изгубената си овца!', quote: 'LUK.15.6', set: 'sheep', do: api => { api.carry(null); api.reward({ id: 'sheep16', fact: 'parables' }); } },
        done: { say: 'Всяка овца има име. Всяка.' }
      } },
    { id: 'mother', name: 'Майката Хана', x: KIDS[0], z: KIDS[1], yaw: Math.PI, look: { kind: 'woman', robe: '#a8432f', robe2: '#c9b48a' }, mobile: true, solid: true,
      marker: f => f.sheep && !f.kids, start: f => f.kids ? 'done' : 'a',
      nodes: {
        a: { name: 'Петър', say: 'Жени, не пречете на Учителя! Той е уморен. Отведете децата!', next: 'b' },
        b: { name: 'Исус', say: 'Исус се натъжава и казва на учениците:', quote: 'MRK.10.14',
          choices: [{ t: 'Прегърни децата и ги благослови', set: 'kids', do: api => { api.addKidsJoy(); sfx('giggle'); } }] },
        done: { say: 'Той сложи ръце на главите им и ги благослови. Никога няма да го забравят.' }
      } },
    { id: 'peter', name: 'Петър', x: KIDS[0] + 3, z: KIDS[1] - 3.5, yaw: 0, look: LOOK.peter, mobile: true, solid: true,
      marker: f => f.kids && !f.finished, start: f => f.kids ? 'end' : 'a',
      nodes: {
        a: { say: 'Учителю, защо им говориш с притчи?' },
        end: { say: 'Учителю, защо говориш на народа с притчи? Ние не винаги разбираме…',
          choices: [{ t: '„На вас е дадено да знаете тайните на царството. Който има уши да слуша, нека слуша.“', go: 'e2' }] },
        e2: { say: 'Ще слушаме, Учителю. Където и да отидеш.', choices: [{ t: 'Към високата планина', action: 'finish' }] }
      } },
    { id: 'coinw', name: 'Жената Сара', x: COIN[0] + 1.2, z: COIN[1] - 0.6, yaw: Math.PI, look: { kind: 'woman', robe: '#5a6b8a', robe2: '#c9b48a' }, mobile: true,
      start: f => 'a', nodes: { a: { say: f => f.coin ? 'Намерих я! Десетата монета от сватбената ми огърлица!' : 'Имах десет драхми, а сега са девет! Претърсих цялата къща…' } } },
    { id: 'father', name: 'Старецът Иаир', x: FATHER[0], z: FATHER[1], yaw: 0, look: { kind: 'man', beard: true, old: true, robe: '#5a4a3a', robe2: '#8a7a62' }, mobile: true,
      marker: f => f.law && !f.t_father, start: f => f.t_father ? 'done' : 'a',
      nodes: {
        a: { say: 'Синът ми поиска наследството си и замина в далечна страна. Всеки ден излизам на пътя и гледам… Ще се върне ли?', choices: [{ t: 'Разкажи му притчата за блудния син', go: 'b' }] },
        b: { name: 'Исус', say: 'Синът изпаднал в глад, пасял свини и си казал: „Ще стана, ще ида при баща си.“', quote: 'LUK.15.20', next: 'c' },
        c: { say: 'Ще тичам… Да, ще тичам като него. И няма да чакам извинения.', set: 't_father' },
        done: { say: 'Ще чакам на пътя. С отворени ръце.' }
      } },
    { id: 'sower', name: 'Сеячът Амос', x: SOWER[0], z: SOWER[1], yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#8a6a45', robe2: '#c9b48a' }, mobile: true,
      marker: f => !f.t_sower, start: f => f.t_sower ? 'done' : 'a',
      nodes: {
        a: { say: 'Сея като баща си и дядо си. Едно зърно пада на пътя, друго сред камъните, трето в тръните… Само част пада на добра почва.', choices: [{ t: 'И Божието слово е като семе', go: 'b' }] },
        b: { name: 'Исус', say: 'Исус разказва:', quote: 'MAT.13.3', next: 'c' },
        c: { say: 'Значи сърцето е нивата… Тогава трябва да вадя камъните и тръните и от него.', set: 't_sower' },
        done: { say: 'Добрата почва дава тридесет, шестдесет и сто пъти повече!' }
      } }
  ],

  setup(api) {
    crowd(api, { x: 2, z: 2, n: 14, r1: 3, r2: 9, face: [LAW[0], LAW[1]], arc: [-2.6, -0.4], poses: ['sit', null], seed: 16 });
    const w = api.npc('wound'); if (!api.flags.helped) { w.down = true; } else w.pose = 'sit';
    const T = api.THREE, sc = api.scene, M = c => new T.MeshStandardMaterial({ color: c, roughness: 0.9 });
    // скалите и изгубената овца
    for (let i = 0; i < 9; i++) { const s = new T.Mesh(new T.DodecahedronGeometry(1 + (i % 3) * 0.5, 0), M('#8a7e6a')); s.position.set(LOST[0] - 4 + (i % 3) * 3.5, 0.4, LOST[1] - 3 + Math.floor(i / 3) * 1.6); if (Math.hypot(s.position.x - LOST[0], s.position.z - LOST[1]) < 1.6) continue; sc.add(s); }
    if (!api.flags.found) { const sh = new T.Group(); const b = new T.Mesh(new T.SphereGeometry(0.4, 10, 8), M('#eee8dc')); b.scale.set(1, 0.8, 1.4); b.position.y = 0.5; sh.add(b); const h = new T.Mesh(new T.SphereGeometry(0.16, 8, 6), M('#2a2420')); h.position.set(0, 0.65, 0.55); sh.add(h); sh.position.set(LOST[0], 0, LOST[1]); sh.name = 'lostSheep'; sc.add(sh); }
    // стадото на пастира
    for (let i = 0; i < 12; i++) { const s = new T.Group(); const b = new T.Mesh(new T.SphereGeometry(0.4, 8, 6), M('#e9e2d6')); b.scale.set(1, 0.8, 1.4); b.position.y = 0.5; s.add(b); s.position.set(SHEP[0] - 3 + (i % 4) * 1.6, 0, SHEP[1] - 3 - Math.floor(i / 4) * 1.4); s.rotation.y = i; sc.add(s); }
    // децата и майките
    for (let i = 0; i < 6; i++) { const k = api.addNPC({ id: 'kid' + i, x: KIDS[0] - 2 + (i % 3) * 1.3, z: KIDS[1] + 1.6 + Math.floor(i / 3) * 1, yaw: Math.PI, mute: true, mobile: true, look: { kind: 'child', robe: ['#c7952f', '#a8432f', '#2f6f8f', '#6f8a3a', '#7a4a7e', '#e9dfc8'][i] } }); }
    api.addKidsJoy = () => { for (let i = 0; i < 6; i++) { const k = api.npc('kid' + i); k.pose = 'cheer'; api.moveNPC('kid' + i, [[KIDS[0] - 1 + (i % 3) * 1.1, KIDS[1] - 0.2 + Math.floor(i / 3) * 0.6]], () => { k.pose = 'cheer'; }, 1.6); } };
    // дворът на Сара
    const fl = new T.Mesh(new T.PlaneGeometry(4, 3), M('#8a7a5a')); fl.rotation.x = -Math.PI / 2; fl.position.set(COIN[0], 0.03, COIN[1]); sc.add(fl);
    api.npc('father').pose = null;
  },
  update(api, dt, t) {
    if (api.flags.found && !api.flags.sheep) { const s = api.scene.getObjectByName('lostSheep'); if (s) s.visible = false; }
    follow(api, ['peter'], t, 3);
  },

  quiz: [
    { q: 'Кой помага на ранения в притчата?', a: ['Свещеникът', 'Левитът', 'Самарянинът'], ok: 2, why: 'Лука 10:33.' },
    { q: 'Какво прави пастирът, когато една овца се изгуби?', a: ['Казва: „Имам още 99“', 'Оставя 99-те и я търси, докато я намери', 'Купува нова'], ok: 1, why: 'Лука 15:4.' },
    { q: 'Какво прави бащата, когато вижда блудния син отдалеч?', a: ['Затваря вратата', 'Затичва се и го прегръща', 'Кара му се'], ok: 1, why: 'Лука 15:20.' },
    { q: 'Какво казва Исус за децата?', a: ['„Оставете децата да дохождат при Мене“', '„Децата да си играят навън“', '„Децата не разбират“'], ok: 0, why: 'Марк 10:14.' }
  ]
};
