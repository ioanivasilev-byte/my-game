// ГЛАВА 17: Преображението (Матей 17:1-9; Лука 9:28-36).
import { sfx } from '../audio.js';
import { LOOK, HANDS } from '../data/people.js';

const PRAY = [0, -6], FIRE = [7, 10], EDGE = [19, -9];
const D = { peter: [-2.5, 2], james: [0, 3.2], john: [2.5, 2] };

export default {
  n: 17,
  world: 'judea', worldOpts: { place: 'tabor', time: 'evening' },
  title: 'Глава 17 · Преображението',
  eye: 1.68, hands: HANDS, music: 'holy', amb: 'desert', wanderers: false,
  spawn: { x: 0, z: 20, yaw: 0 },
  next: 'Исус слиза от планината и твърдо се отправя към Йерусалим. Пътят минава през Йерихон.',

  introCine: [
    { fade: true, title: 'Глава 17', sub: 'Преображението', cam: [60, 20, 60], to: [40, 14, 40], look: [0, 0, 0], dur: 6 },
    { cam: [6, 3, 22], look: [0, 1, 0], dur: 8,
      text: { k: 'Исус взел Петър, Яков и Йоан и се качил с тях на висока планина. Било тихо, над облаците.', t: 'След шест дни Исус взема Петър, Яков и брат му Йоан и ги извежда насаме на висока планина. Преданието казва, че това е Тавор.', f: 'Шест дни по-късно. Висока планина. Петър, Яков и Йоан.' } }
  ],

  objectives: [
    { text: 'Изкачи се до върха с тримата ученици', done: f => f.top, at: [0, 6] },
    { text: 'Отдели се и се помоли на Отца', done: f => f.shone, show: f => f.top, at: [PRAY[0], PRAY[1] + 1.8] },
    { text: 'Докосни учениците: „Станете и не бойте се“', done: f => f.finished, show: f => f.shone, at: [D.peter[0], D.peter[1] + 1.4] },
    { text: 'По желание: запали огън за нощта', done: f => f.fire, show: f => f.top, at: [FIRE[0], FIRE[1] + 1.2] },
    { text: 'По желание: погледни долината от ръба на върха', skip: ['view'], done: f => f.view, show: f => f.top, at: EDGE }
  ],

  zones: [
    { id: 'top', x: 0, z: 6, r: 4, when: f => !f.top,
      enter: api => api.say([{ name: 'Петър', say: 'Уф… Върхът! Краката ми треперят. Учителю, Ти никога ли не се уморяваш?' },
        { name: 'Йоан', say: 'Виж: облаците са под нас. Цялата Галилея е като на длан.' }], () => { api.set('top'); Object.keys(D).forEach(k => { api.npc(k).pose = 'sit'; }); }) },
    { id: 'view', x: EDGE[0], z: EDGE[1], r: 3, when: f => f.top && !f.view,
      enter: api => { api.set('view'); api.look([{ cam: [EDGE[0], 2, EDGE[1]], look: [200, -60, -200], dur: 6, text: 'Долината Изреел, Назарет на хълма, а далеч на север, снежният връх Ермон.' }], () => api.fact('tabor')); } }
  ],

  spots: [
    { x: PRAY[0], z: PRAY[1] + 1.8, model: 'none', label: 'Помоли се', when: f => f.top && !f.shone, act: api => transfig(api) },
    { x: FIRE[0], z: FIRE[1] + 1.2, model: 'none', label: 'Запали огън', when: f => f.top && !f.fire,
      act: api => api.activity('fire', { at: [FIRE[0], FIRE[1] + 0.4], y: 0.1, yaw: 0, eye: 0.7 }, () => { api.set('fire'); sfx('fire'); api.toast('Яков: „Добре, че ни стопли. Тук горе вятърът е студен.“'); }) }
  ],

  npcs: [
    { id: 'peter', name: 'Петър', x: D.peter[0], z: D.peter[1], yaw: Math.PI, look: LOOK.peter, mobile: true, solid: true,
      marker: f => f.shone && !f.finished, start: f => f.shone ? 'a' : 'early',
      nodes: {
        early: { say: 'Ще поседим тук, докато се молиш.' },
        a: { name: 'Исус', say: 'Исус се приближава, докосва ги и казва:', quote: 'MAT.17.7', next: 'b' },
        b: { say: 'Учителю… Видях Мойсей и Илия! И облака, и гласа… Защо да не останем тук завинаги?',
          choices: [{ t: '„Никому не казвайте за видението, докле Синът Човечески не възкръсне от мъртвите.“', go: 'c' }] },
        c: { name: 'Разказвач', style: 'narr', say: { k: 'Те слезли от планината. Учениците пазели тайната в сърцата си.', t: 'Те не разбират какво значи „да възкръсне от мъртвите“. Но слизат с Него. Пътят води към Йерусалим.', f: 'Слизат от планината. Пътят води към Йерусалим.' },
          choices: [{ t: 'Слез с тях от планината', action: 'finish' }] }
      } },
    { id: 'james', name: 'Яков', x: D.james[0], z: D.james[1], yaw: Math.PI, look: LOOK.james, mobile: true, solid: true, start: () => 'a', nodes: { a: { say: f => f.shone ? 'Не мога да спра да треперя… Гласът…' : 'Тук горе е толкова тихо.' } } },
    { id: 'john', name: 'Йоан', x: D.john[0], z: D.john[1], yaw: Math.PI, look: LOOK.john, mobile: true, solid: true, start: () => 'a', nodes: { a: { say: f => f.shone ? 'Лицето Ти светеше като слънцето. Никога няма да забравя.' : 'Ще се моля и аз, Учителю.' } } },
    { id: 'jesus', name: 'Исус', x: PRAY[0], z: PRAY[1], hidden: f => !f._jes, mute: true, mobile: true, look: { kind: 'man', beard: true, hair: '#3a2618', robe: '#ffffff', robe2: '#fffbe8', skin: '#d8b08a', plain: true } },
    { id: 'moses', name: 'Мойсей', x: PRAY[0] - 3, z: PRAY[1] - 1, yaw: 0.8, hidden: f => !f._vis, mute: true, mobile: true, look: { kind: 'man', beard: true, old: true, robe: '#e9e2d0', robe2: '#d9c79a', head: '#efe6d2' } },
    { id: 'elijah', name: 'Илия', x: PRAY[0] + 3, z: PRAY[1] - 1, yaw: -0.8, hidden: f => !f._vis, mute: true, mobile: true, look: { kind: 'man', beard: true, robe: '#c9b48a', robe2: '#8a6a45', head: '#d9cdb2' } }
  ],

  setup(api) { if (api.flags.top) Object.keys(D).forEach(k => { api.npc(k).pose = api.flags.shone ? 'kneel' : 'sit'; }); },

  quiz: [
    { q: 'Кои трима ученици са с Исус на планината?', a: ['Петър, Яков и Йоан', 'Андрей, Филип и Тома', 'Матей, Юда и Симон'], ok: 0, why: 'Матей 17:1.' },
    { q: 'Кой се явява и говори с Исус?', a: ['Авраам и Давид', 'Мойсей и Илия', 'Йоан Кръстител и Захария'], ok: 1, why: 'Матей 17:3. Законът и Пророците.' },
    { q: 'Какво казва гласът от облака?', a: ['„Него слушайте“', '„Бягайте“', '„Построете Храм“'], ok: 0, why: 'Матей 17:5.' },
    { q: 'Какво иска да направи Петър?', a: ['Три сени (шатри)', 'Огън', 'Да слезе веднага'], ok: 0, why: 'Матей 17:4.' }
  ]
};

function transfig(api) {
  const R = api.world.refs, jes = api.npc('jesus');
  api.cine([
    { fade: true, cam: [4, 1.8, 6], look: [PRAY[0], 1.4, PRAY[1]], dur: 6, do: a => { a.flags._jes = true; a.update(); jes.pose = 'pray'; },
      text: 'Исус се отделя и коленичи да се моли. Учениците, уморени, едва държат очите си отворени.' },
    { cam: [3, 1.6, 2], look: [PRAY[0], 1.5, PRAY[1]], dur: 8, sfx: 'heaven', music: 'angels',
      do: () => { jes.pose = 'praise'; R.glow.visible = true; R.light.intensity = 6; },
      text: 'И докато се моли:', quote: 'MAT.17.2' },
    { cam: [0, 1.7, 6], look: [PRAY[0], 1.4, PRAY[1] - 1], dur: 7, do: a => { a.flags._vis = true; a.update(); },
      text: { k: 'До Исус се появили Мойсей и Илия, великите Божии пророци, и говорели с Него.', t: 'Явяват се Мойсей и Илия, в слава, и говорят с Него за Неговото „излизане“, което ще стане в Йерусалим (Лука 9:31).', f: 'Мойсей и Илия говорят с Него за това, което ще стане в Йерусалим.' } },
    { cam: [D.peter[0] + 2, 1.4, D.peter[1] + 2], look: [D.peter[0], 1, D.peter[1]], dur: 7, do: a => { a.npc('peter').pose = 'talk'; },
      name: 'Петър', text: 'Петър, без да знае какво говори, казва:', quote: 'MAT.17.4' },
    { cam: [0, 2.4, 10], look: [PRAY[0], 4, PRAY[1]], dur: 9, sfx: 'heaven', do: () => { R.cloud.visible = true; R.cloud.position.set(PRAY[0], 0, PRAY[1]); },
      name: 'Глас от небето', voice: 'god', text: 'Светъл облак ги осенява и от облака се чува глас:', quote: 'MAT.17.5' },
    { cam: [5, 2.2, 7], look: [0, 0.6, 2], dur: 6, do: a => { Object.keys(D).forEach(k => { a.npc(k).pose = 'kneel'; }); },
      text: { k: 'Учениците се уплашили и паднали с лице на земята.', t: 'Учениците падат по лице на земята и много се уплашват.', f: 'Учениците падат по лице.' } },
    { fade: true, cam: [3, 1.6, 6], look: [PRAY[0], 1.4, PRAY[1]], dur: 6, music: 'holy',
      do: a => { a.flags._vis = false; R.cloud.visible = false; R.glow.visible = false; R.light.intensity = 0; a.update(); },
      text: 'Когато вдигат очи, не виждат никого, освен Исус. Сам.' }
  ], () => { api.flags._jes = false; jes.obj.visible = false; api.engine.setPlayer(PRAY[0], PRAY[1] + 3, 0); api.set('shone'); });
}
