// ГЛАВА 9: Жената при кладенеца (Йоан 4:1-42).
import { wellSpot } from '../world/common.js';
import { sfx } from '../audio.js';
import { JUD } from '../world/judea.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [WX, WZ] = JUD.well;
const SEAT = [WX + 1.6, WZ + 1.4];
const FIELD = [-22, 62];

export default {
  n: 9,
  world: 'judea', worldOpts: { place: 'sychar' },
  title: 'Глава 9 · Жената при кладенеца',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'village', wanderers: false,
  spawn: { x: 0, z: 70, yaw: 0 },
  next: 'Исус се връща в Галилея. В събота ще влезе в синагогата на родния Си Назарет.',
  scrolls: [{ verse: 'JHN.4.42', x: 16, z: 14 }],

  introCine: [
    { fade: true, title: 'Глава 9', sub: 'Жената при кладенеца', cam: [-40, 30, 90], to: [-20, 20, 60], look: [0, 0, 0], dur: 6 },
    { cam: [6, 3, 16], look: [WX, 1, WZ], dur: 8,
      text: { k: 'По пътя за Галилея Исус минал през Самария. Било пладне и много горещо. Исус бил уморен.', t: 'Пътят от Юдея към Галилея минава през Самария. Край град Сихар е кладенецът, изкопан от праотеца Яков. Около шестия час е: пладне, най-горещото време.', f: 'Самария. Пладне. Якововият кладенец край Сихар.' } }
  ],

  objectives: [
    { text: 'Седни да починеш при Якововия кладенец', done: f => f.atWell, at: [SEAT[0], SEAT[1] + 2] },
    { text: 'Поговори с жената, която идва за вода', done: f => f.woman, show: f => f.atWell, at: [WX - 1.5, WZ + 1.5] },
    { text: 'Посрещни учениците, които се връщат с храна', done: f => f.food, show: f => f.woman, at: [6, 15] },
    { text: 'Вдигни очи към нивите', done: f => f.harvest, show: f => f.food, at: FIELD },
    { text: 'Поговори със старейшината на Сихар', done: f => f.finished, show: f => f.harvest, at: [FIELD[0] + 2, FIELD[1] - 4] },
    { text: 'По желание: извади вода и напои уморените ученици', done: f => f.water, show: f => f.food, at: [WX, WZ + 2.2] },
    { text: 'По желание: помогни на пастирчето с агнето', done: f => f.lamb, at: [33, 62] }
  ],

  zones: [
    { id: 'rest', x: SEAT[0], z: SEAT[1] + 2, r: 3.5, when: f => !f.atWell,
      enter: api => api.say([
        { name: 'Петър', say: 'Учителю, седни на сянка при кладенеца. Ние ще отидем в града да купим хляб.' },
        { name: 'Разказвач', style: 'narr', say: 'Учениците тръгват към Сихар. Исус остава сам. Тогава от града идва жена със стомна на рамо.' }
      ], () => {
        api.set('atWell'); api.flags._woman = true;
        ['peter', 'john', 'andrew'].forEach((id, i) => api.moveNPC(id, [[10 + i, 20], [40, 30]], null, 1.8));
        api.moveNPC('woman', [[-20, 10], [WX - 1.5, WZ + 0.4]], () => { api.npc('woman').obj.rotation.y = 1.2; api.update(); }, 1.4); api.update();
      }) },
    { id: 'field', x: FIELD[0], z: FIELD[1], r: 5, when: f => f.food && !f.harvest,
      enter: api => api.cine([
        { cam: [FIELD[0] + 4, 2, FIELD[1] + 6], look: [-45, 1, 70], dur: 6, text: 'Златни ниви се люлеят на вятъра. Ечемикът още не е узрял: до жетвата има четири месеца.' },
        { cam: [FIELD[0] + 6, 3, FIELD[1] - 2], look: [10, 1, 20], lookTo: [FIELD[0], 1, FIELD[1] - 8], dur: 7, do: a => { a.flags._town = true; a.update(); ['elder', 'woman'].forEach((id, i) => a.moveNPC(id, [[FIELD[0] + 2 + i, FIELD[1] - 4]], null, 2)); },
          name: 'Исус', text: '„Не казвате ли, че има още четири месеца и ще дойде жетва? Ето, казвам ви: дигнете очи и вижте нивите, как са побелели за жетва.“', quote: 'JHN.4.35' },
        { cam: [FIELD[0] - 2, 1.8, FIELD[1] + 3], look: [FIELD[0] + 2, 1.4, FIELD[1] - 6], dur: 6, text: 'По пътя през нивите тичат хора от града, облечени в бяло. Жената ги води.' }
      ], () => api.set('harvest')) }
  ],

  spots: [
    { x: WX, z: WZ + 2.2, model: 'none', label: 'Извади вода', when: f => f.food && !f.water,
      act: api => api.activity('well', wellSpot(api.world.refs.well, 0), () => { api.set('water'); api.reward({ id: 'well9', fact: 'samaria' }); }) },
    { x: 33, z: 62, model: 'none', label: 'Погали агнето', when: f => !f.lamb,
      act: api => api.activity('pet', { at: [33, 61.2], y: 0.5, yaw: 0, eye: 0.8 }, () => { api.set('lamb'); api.reward({ id: 'lamb9' }); api.toast('Пастирчето: „Ти познаваш овцете като истински пастир!“'); }) }
  ],

  npcs: [
    { id: 'woman', name: 'Самарянката', x: -40, z: 6, yaw: 1.4, look: { kind: 'woman', robe: '#8a5a7a', robe2: '#c9b48a', head: '#a8432f' }, mobile: true,
      hidden: f => !f._woman && !f.atWell,
      marker: f => f.atWell && !f.woman, start: f => f.harvest ? 'late' : f.woman ? 'done' : 'a',
      nodes: {
        a: { name: 'Исус', say: '„Дай Ми да пия.“', quote: 'JHN.4.7', next: 'b' },
        b: { say: 'Как Ти, Който си юдеин, искаш да пиеш от мене, самарянката? Юдеите не общуват със самаряните.',
          choices: [{ t: '„Ако знаеше дара Божий и Кой ти казва ‘дай Ми да пия’, ти би поискала от Него и Той би ти дал жива вода.“', go: 'c' }] },
        c: { say: 'Господине, нямаш с какво да гребнеш, а кладенецът е дълбок. Нима Ти си по-голям от отца ни Яков?',
          choices: [{ t: '„Който пие от тая вода, пак ще ожаднее…“', go: 'd' }] },
        d: { name: 'Исус', say: 'Исус гледа дълбокия кладенец и казва:', quote: 'JHN.4.14', next: 'e' },
        e: { say: 'Господине, дай ми тая вода, за да не ожаднявам и да не идвам тук да вадя!',
          choices: [{ t: '„Иди, повикай мъжа си и дойди тук.“', go: 'f' }] },
        f: { say: { k: 'Тя свела очи: „Нямам мъж.“ Исус знаел всичко за живота ѝ, но говорел с нея с доброта.', t: '„Нямам мъж.“ Исус ѝ казва, че е имала петима, и сегашният не ѝ е мъж. Знае всичко, но не я отблъсква.', f: '„Нямам мъж.“ Исус знае живота ѝ и не я отблъсква.' },
          next: 'g' },
        g: { say: 'Господине, виждам, че си пророк. Нашите бащи са се покланяли на тази планина, а вие казвате, че мястото е в Йерусалим.',
          choices: [{ t: '„Иде час, когато истинските поклонници ще се покланят на Отца с дух и истина.“', go: 'h' }] },
        h: { name: 'Исус', say: '„Бог е дух.“', quote: 'JHN.4.24', next: 'i' },
        i: { say: 'Зная, че ще дойде Месия, наречен Христос. Когато дойде, ще ни извести всичко.',
          choices: [{ t: '„Аз съм, Който говоря с тебе.“', go: 'j' }] },
        j: { name: 'Разказвач', style: 'narr', quote: 'JHN.4.26',
          say: { k: 'Жената оставила стомната си и изтичала в града: „Елате да видите Човек, Който ми каза всичко, което съм направила!“', t: 'Жената оставя стомната си и тича към града: „Дойдете да видите Човек, Който ми каза всичко, що съм сторила. Да не би Той да е Христос?“', f: 'Тя оставя стомната и тича в града: „Да не би Той да е Христос?“' },
          set: 'woman', do: api => { api.moveNPC('woman', [[-20, 10], [-40, 4]], null, 2.6); ['peter', 'john', 'andrew'].forEach((id, i) => api.moveNPC(id, [[30, 28], [6 + i, 14]], null, 1.8)); } },
        done: { say: 'Трябва да кажа на всички!' },
        late: { say: 'Доведох ги! Целият град иска да Те види!' }
      } },
    { id: 'peter', name: 'Петър', x: 2, z: 64, yaw: Math.PI, look: LOOK.peter, mobile: true,
      marker: f => f.woman && !f.food, start: f => f.food ? 'done' : f.woman ? 'a' : 'early',
      nodes: {
        early: { say: 'Самария… Повечето юдеи заобикалят оттук. Но Ти избра този път.' },
        a: { say: 'Учителю, ела, яж! Донесохме хляб и сушени смокини. Защо говори с онази жена? Тя е самарянка!',
          choices: [{ t: '„Аз имам храна, за която вие не знаете.“', go: 'b' }] },
        b: { name: 'Исус', say: '„Моята храна е да изпълня волята на Онзи, Който Ме е пратил, и да извърша Неговото дело.“', set: 'food', bye: 'Към нивите' },
        done: { say: 'Храна, за която не знаем… Пак говори с притча.' }
      } },
    { id: 'john', name: 'Йоан', x: -2, z: 64, yaw: Math.PI, look: LOOK.john, mobile: true, start: () => 'a', nodes: { a: { say: 'Слънцето пече. Кладенецът е дълбок: над тридесет метра!' } } },
    { id: 'andrew', name: 'Андрей', x: 0, z: 66, yaw: Math.PI, look: LOOK.andrew, mobile: true, start: () => 'a', nodes: { a: { say: 'Самаряните ни гледат с подозрение. Но хлябът им е хубав.' } } },
    { id: 'elder', name: 'Старейшината на Сихар', x: -60, z: 10, yaw: 0, look: { kind: 'man', beard: true, old: true, robe: '#efe6d2', robe2: '#5a6b8a', head: '#efe6d2' }, mobile: true,
      hidden: f => !f._town && !f.harvest,
      marker: f => f.harvest && !f.finished, start: f => 'a',
      nodes: {
        a: { say: 'Учителю, жената ни разказа всичко. Остани при нас! Искаме сами да чуем думите Ти.',
          choices: [{ t: 'Ще останем при вас два дни.', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: 'Два дни Исус учи в Сихар. Мнозина повярват, а накрая казват на жената:', next: 'c' },
        c: { say: 'После казват на жената:', quote: 'JHN.4.42',
          choices: [{ t: 'Благослови ги и тръгни към Галилея', action: 'finish' }] }
      } }
  ],

  setup(api) {
    if (api.flags.atWell && !api.flags.food) ['peter', 'john', 'andrew'].forEach((id, i) => api.place(id, 40, 30 + i));
    crowd(api, { x: -48, z: 18, n: 8, r1: 1, r2: 5, poses: [null, 'talk'], seed: 9 });
    const boy = api.addNPC({ x: 34.5, z: 63.5, yaw: -2, mute: true, look: LOOK.child });
    boy.pose = null;
  },
  update(api, dt, t) { if (!api.flags.atWell || api.flags.food) follow(api, ['peter', 'john', 'andrew'], t); },

  quiz: [
    { q: 'Какво иска Исус от самарянката?', a: ['Хляб', '„Дай Ми да пия“', 'Да Му покаже пътя'], ok: 1, why: 'Йоан 4:7.' },
    { q: 'Каква вода обещава Исус?', a: ['Солена вода', 'Жива вода, след която няма да ожаднееш', 'Вода от Йордан'], ok: 1, why: 'Йоан 4:14.' },
    { q: 'Какво казва Исус за поклонението на Бога?', a: ['Само на тази планина', 'С дух и истина', 'Само в Йерусалим'], ok: 1, why: 'Йоан 4:24.' },
    { q: 'Какво оставя жената, когато тича в града?', a: ['Стомната си', 'Сандалите си', 'Кошницата си'], ok: 0, why: 'Йоан 4:28.' }
  ]
};
