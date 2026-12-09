// ГЛАВА 22: Тайната вечеря (Лука 22:7-20; Йоан 13-14).
import { sfx } from '../audio.js';
import { JERUSALEM } from '../world/jerusalem.js';
import { LOOK, HANDS } from '../data/people.js';

const [UX, UZ] = JERUSALEM.upper;
const DOOR = [UX + 7, UZ + 3], YARD = [UX + 10, UZ + 2];
const BASIN = [UX + 5.5, UZ + 3.2], BREAD = [UX - 0.5, UZ - 1.4], LAMPS = [UX + 6.2, UZ - 4];
// места около ниската маса: задния ред и двете страни
const SEATS = [
  ['peter', 'Петър', UX + 3.6, UZ + 2.2, -Math.PI / 2], ['john', 'Йоан', UX - 1.2, UZ - 3.5, 0], ['james', 'Яков', UX - 2.4, UZ - 3.5, 0],
  ['andrew', 'Андрей', UX + 3.6, UZ + 0.4, -Math.PI / 2], ['philip', 'Филип', UX - 3.6, UZ - 3.5, 0], ['thomas', 'Тома', UX - 4.6, UZ - 0.6, Math.PI / 2],
  ['matthew', 'Матей', UX - 4.6, UZ + 1, Math.PI / 2], ['bart', 'Вартоломей', UX - 4.6, UZ + 2.4, Math.PI / 2], ['jamesA', 'Яков Алфеев', UX + 1.2, UZ - 3.5, 0],
  ['thad', 'Тадей', UX + 2.4, UZ - 3.5, 0], ['simon', 'Симон Зилот', UX + 3.6, UZ - 1.4, -Math.PI / 2], ['judas', 'Юда Искариот', UX + 3.6, UZ - 3, -Math.PI / 2]
];
const LOOKS = { peter: LOOK.peter, john: LOOK.john, james: LOOK.james, andrew: LOOK.andrew, philip: LOOK.philip, thomas: LOOK.thomas, matthew: LOOK.matthew, judas: LOOK.judas };
const GEN = ['#6a5a3a', '#3a5a6a', '#7a4a3a', '#5a6a4a'];
const washed = f => ['peter', 'andrew', 'john'].filter(k => f['w_' + k]).length;

export default {
  n: 22,
  world: 'jerusalem', worldOpts: { time: 'evening' },
  title: 'Глава 22 · Тайната вечеря',
  eye: 1.68, hands: HANDS, music: 'night', amb: 'village', life: false, wanderers: false,
  spawn: { x: -6, z: 9, yaw: Math.PI / 2 },
  next: 'След вечерята изпяха псалом и излязоха към Елеонския хълм, в градината Гетсимания.',
  scrolls: [{ verse: 'JHN.14.6', x: UX - 5.8, z: UZ + 4 }],

  introCine: [
    { fade: true, title: 'Глава 22', sub: 'Тайната вечеря', cam: [-20, 26, 40], to: [-30, 20, 30], look: [UX, 2, UZ], dur: 6 },
    { cam: [-10, 2.2, 14], look: [-20, 1.6, 9], dur: 9,
      text: { k: 'Денят на Безквасните хлябове. Вечерта ще ядат пасхата. Исус казва на Петър и Йоан: „Ще срещнете човек, който носи стомна с вода. Вървете след него.“', t: 'Първият ден на Безквасните хлябове, когато колят пасхалното агне. Исус праща Петър и Йоан: „Ще ви срещне човек със стомна вода. Вървете след него в къщата, където влезе.“', f: 'Последвай човека със стомната.' } }
  ],

  objectives: [
    { text: 'Намери човека със стомна вода', done: f => f.jar, at: [-14, 9.8] },
    { text: 'Последвай го до горната стая', done: f => f.arrived, show: f => f.jar, at: [YARD[0], YARD[1]] },
    { text: f => `Умий нозете на учениците (${washed(f)} от 3)`, done: f => washed(f) === 3, show: f => f.arrived, at: f => !f.basin ? [BASIN[0] - 1, BASIN[1]] : f.w_peter ? (f.w_andrew ? [UX - 1.2, UZ - 4.4] : [UX + 4.5, UZ + 0.4]) : [UX + 4.5, UZ + 2.2] },
    { text: 'Кажи им за предателя', done: f => f.judas, show: f => washed(f) === 3, at: [UX + 4.5, UZ - 3] },
    { text: 'Вземи хляба, благослови го и го разчупи', done: f => f.bread, show: f => f.judas, at: [BREAD[0], BREAD[1]] },
    { text: 'Вземи чашата', done: f => f.cup, show: f => f.bread, at: [UX - 0.5, UZ - 1.2] },
    { text: 'Поговори с Тома и Филип', done: f => f.finished, show: f => f.cup, at: [UX - 5.5, UZ - 0.6] },
    { text: 'По желание: запали светилниците', done: f => f.lamps, show: f => f.arrived, at: [LAMPS[0], LAMPS[1] + 1] }
  ],

  zones: [
    { id: 'arrive', x: YARD[0], z: YARD[1], r: 3, when: f => f.jar && !f.arrived, enter: api => arrive(api) }
  ],

  spots: [
    { x: BASIN[0] - 1, z: BASIN[1], model: 'none', label: 'Препаши се с кърпата и вземи легена', when: f => f.arrived && !f.basin,
      act: api => { api.set('basin'); api.carry('леген и кърпа'); sfx('pour'); api.toast('Препасваш се с кърпа като слуга. Учениците замлъкват.'); } },
    { x: BREAD[0], z: BREAD[1], model: 'none', label: 'Благослови хляба', when: f => f.judas && !f.bread, act: api => bread(api) },
    { x: UX - 0.5, z: UZ - 1.2, model: 'none', label: 'Вземи чашата', when: f => f.bread && !f.cup, act: api => cup(api) },
    { x: LAMPS[0], z: LAMPS[1] + 1, model: 'none', label: 'Запали светилника', when: f => f.arrived && !f.lamps,
      act: api => { api.set('lamps'); sfx('fire'); api.flags._lamp = true; api.toast('Стаята се изпълва с топла светлина.'); } }
  ],

  npcs: [
    { id: 'jar', name: 'Човекът със стомната', x: -16, z: 9, yaw: -Math.PI / 2, look: { kind: 'man', robe: '#8a7a62', robe2: '#5a4a3a' }, mobile: true,
      marker: f => !f.jar, start: f => f.jar ? 'b' : 'a',
      nodes: {
        a: { say: 'Шалом. Стопанинът ми каза, че ще дойде Учителят с учениците Си. Горната стая е постлана и готова. Вървете след мене.', set: 'jar',
          do: api => api.moveNPC('jar', [[-30.5, 9], [-30.5, 22], [-36, 30], [UX + 11, UZ + 3]], null, 1.3) },
        b: { say: 'Ето, тук. Горе е стаята. Стопанинът я е приготвил за вас.' }
      } },
    ...SEATS.map(([id, name, x, z, yaw], i) => ({
      id, name, x, z, yaw, mobile: true, look: LOOKS[id] || { kind: 'man', beard: true, robe: GEN[i % 4], robe2: GEN[(i + 1) % 4] },
      hidden: f => !f.arrived || (id === 'judas' && f.judas),
      marker: f => (['peter', 'andrew', 'john'].includes(id) && f.basin && !f['w_' + id]) || (id === 'judas' && washed(f) === 3 && !f.judas) || (id === 'thomas' && f.cup && !f.finished),
      start: f => {
        if (['peter', 'andrew', 'john'].includes(id) && f.basin && !f['w_' + id]) return id === 'peter' ? 'p' : 'w';
        if (id === 'judas' && washed(f) === 3 && !f.judas) return 'j';
        if (id === 'thomas' && f.cup) return 't';
        return 'idle';
      },
      nodes: {
        p: { say: 'Господи, Ти ли ще ми умиеш нозете?! Никога няма да ми умиеш нозете!', choices: [{ t: 'Отговори му', go: 'p2' }] },
        p2: { name: 'Исус', say: 'Исус му отговаря:', quote: 'JHN.13.8', next: 'p3' },
        p3: { say: 'Господи, тогава не само нозете ми, но и ръцете и главата!', choices: [{ t: 'Умий нозете му', do: api => wash(api, id) }] },
        w: { say: id === 'john' ? 'Учителю… (Йоан мълчи, очите му са пълни със сълзи)' : 'Ти, Учителю? Като слуга?', choices: [{ t: 'Умий нозете му', do: api => wash(api, id) }] },
        j: { name: 'Исус', say: '„Истина, истина ви казвам, един от вас ще Ме предаде.“', next: 'j2', do: () => sfx('thud') },
        j2: { name: 'Разказвач', style: 'narr', say: 'Учениците се споглеждат. „Да не съм аз, Господи?“ Йоан се навежда и пита тихо: „Кой е?“', next: 'j3' },
        j3: { name: 'Исус', say: 'Исус топва залък и го подава на Юда: „Каквото правиш, прави го по-скоро.“', choices: [{ t: 'Погледни го в очите', go: 'j4' }] },
        j4: { name: 'Разказвач', style: 'narr', say: 'Юда взема залъка и веднага излиза. А беше нощ.',
          do: api => { api.moveNPC('judas', [[UX + 6, UZ + 3], [UX + 11, UZ + 3], [UX + 14, UZ - 6]], () => { api.set('judas'); api.update(); }, 1.6); api.flags._jgo = true; } },
        t: { say: 'Господи, не знаем къде отиваш. Как можем да знаем пътя?', choices: [{ t: '„Аз съм пътят и истината и животът.“', go: 't2' }] },
        t2: { name: 'Филип', voice: 'man', say: 'Господи, покажи ни Отца, и стига ни.', choices: [{ t: '„Който е видял Мене, видял е Отца.“', go: 't3' }] },
        t3: { name: 'Исус', say: '„Мир ви оставям, мира Си ви давам. Да се не смущава сърцето ви, нито да се бои. Станете, да вървим оттук.“',
          choices: [{ t: 'Изпейте псалма и излезте', action: 'finish' }] },
        idle: { say: f => f.cup ? 'Тялото Ти… кръвта Ти… Не разбирам всичко, Учителю, но вярвам.' : 'Пасха! Тази вечер е различна от всички други вечери.' }
      }
    })),
    { id: 'owner', name: 'Стопанинът', x: YARD[0] + 1, z: YARD[1] - 2, yaw: -Math.PI / 2, look: { kind: 'man', beard: true, robe: '#5a4a6a', robe2: '#c9b48a' }, mobile: true,
      start: () => 'a', nodes: { a: { say: 'Мир на дома ми, в който Учителят яде пасхата. Агнето, горчивите билки, безквасният хляб: всичко е готово.' } } }
  ],

  setup(api) {
    SEATS.forEach(([id]) => { const n = api.npc(id); if (n) n.pose = 'sit'; });
    const T = api.THREE, l = new T.PointLight('#ffb862', 0, 10, 1.4); l.position.set(LAMPS[0], 2, LAMPS[1]); api.scene.add(l); api._lamp = l;
    if (api.flags.lamps) l.intensity = 2.4;
  },
  update(api, dt, t) {
    if (api.flags._lamp && api._lamp) api._lamp.intensity = 2.3 + Math.sin(t * 9) * 0.2;
  },

  quiz: [
    { q: 'Кого следват Петър и Йоан, за да намерят стаята?', a: ['Войник', 'Човек със стомна вода', 'Свещеник'], ok: 1, why: 'Лука 22:10.' },
    { q: 'Какво прави Исус преди вечерята?', a: ['Измива нозете на учениците', 'Пее песен', 'Брои парите'], ok: 0, why: 'Йоан 13:5.' },
    { q: 'Каква нова заповед дава Исус?', a: ['„Постете всеки ден“', '„Да любите един другиго“', '„Пазете Храма“'], ok: 1, why: 'Йоан 13:34.' },
    { q: 'Какво казва Исус за хляба?', a: ['„Това е Моето тяло“', '„Това е последният хляб“', '„Хлябът е студен“'], ok: 0, why: 'Лука 22:19.' }
  ]
};

function arrive(api) {
  api.cine([
    { cam: [YARD[0] + 2, 2, YARD[1] + 3], look: [DOOR[0], 2, DOOR[1]], dur: 6, text: 'Вечерта Исус идва с дванадесетте. Стълбите водят нагоре, към голямата стая.' },
    { fade: true, cam: [UX + 5, 2.3, UZ + 3.5], look: [UX - 1, 0.6, UZ - 1], dur: 8, do: a => { a.set('arrived'); a.update(); },
      text: { k: 'Масата е подредена: безквасен хляб, горчиви билки, вино. Учениците се настаняват около масата.', t: 'Ниската маса е подредена за пасхата: безквасни питки, горчиви билки, печено агне и чаши с вино. Учениците се облягат около нея. Но по пътя са спорили кой от тях е най-голям.', f: 'Пасхата е готова. Учениците са около масата.' } },
    { cam: [UX + 4, 1.6, UZ + 1], look: [BASIN[0], 0.4, BASIN[1]], dur: 6, text: 'До вратата стоят легенът и стомната. Обикновено слугата мие нозете на гостите. Тази вечер няма слуга.' }
  ], () => { api.engine.setPlayer(UX + 5.4, UZ + 1.6, Math.PI / 2); api.toast('Стани от трапезата и вземи легена.'); });
}

function wash(api, id) {
  const n = api.npc(id), p = n.obj.position;
  api.activity('feet', { at: [p.x, p.z], y: 0.35, yaw: n.obj.rotation.y + Math.PI, eye: 0.85 }, () => {
    api.set('w_' + id);
    if (washed(api.flags) === 3) {
      api.carry(null);
      api.say([{ name: 'Исус', say: '„Разбирате ли какво ви сторих? Като Аз, Господ и Учител, ви умих нозете, и вие сте длъжни да миете нозете един другиму.“' },
        { name: 'Исус', say: 'И им казва:', quote: 'JHN.13.34' }], () => api.toast('Исус се връща на мястото Си. Духът Му е смутен.'));
    }
  });
}

function bread(api) {
  api.activity('break', { at: BREAD, y: 0.45, yaw: 0, eye: 0.9 }, () => {
    api.cine([{ cam: [UX + 1.5, 1.2, UZ + 0.6], look: [BREAD[0], 0.5, BREAD[1] - 1], dur: 8, name: 'Исус', text: 'Исус взема хляб, благодари, разчупва го и им дава:', quote: 'LUK.22.19', music: 'holy' }], () => api.set('bread'));
  });
}

function cup(api) {
  const c = api.world.refs?.cup;
  if (c) c.position.y = 0.9;
  api.cine([
    { cam: [UX + 1.2, 1.1, UZ + 0.4], look: [UX - 0.5, 0.9, UZ - 2.2], dur: 9, name: 'Исус', text: 'Също и чашата след вечерята:', quote: 'LUK.22.20' },
    { cam: [UX + 5, 2.2, UZ + 3], look: [UX - 1, 0.6, UZ - 1], dur: 7, text: { k: 'Чашата минава от ръка на ръка. Никой не говори.', t: 'Чашата минава от ученик на ученик. В тишината се чува само пукането на светилниците.', f: 'Чашата минава от ръка на ръка.' } }
  ], () => { if (c) c.position.y = 0.46; api.set('cup'); api.reward({ id: 'supper22', fact: 'passover' }); });
}
