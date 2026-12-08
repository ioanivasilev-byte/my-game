// ГЛАВА 5: Четиридесет дни в пустинята (Матей 4:1-11, Лука 4:1-13).
// Играчът е Исус: пещера, огън, молитва, глад и трите изкушения, на които Той отговаря с Писанието.
import { sfx } from '../audio.js';
import { JORD } from '../world/jordan.js';

const [CX, CZ] = JORD.camp;
const [SX, SZ] = JORD.stones;
const [PX, PZ] = JORD.pin;
const [MX, MZ] = JORD.mount;
const PIN_EYE = 35.6, MOUNT_EYE = 43.4;
const TEMPTER = { kind: 'man', robe: '#221a20', robe2: '#2b2228', head: '#1a1418', skin: '#3a3036', belt: '#111' };
const ANGEL = { kind: 'man', robe: '#fffdf4', robe2: '#fff8e0', head: '#fffdf4', skin: '#f3e0c8' };
const wrong = (txt, back) => ({ name: 'Разказвач', style: 'narr', say: txt, choices: [{ t: 'Опитай отново', go: back }] });

export default {
  n: 5,
  world: 'jordan',
  title: 'Глава 5 · Четиридесет дни в пустинята',
  eye: 1.68,
  music: 'desert',
  amb: 'desert',
  wanderers: false,
  hands: { skin: '#b07f55', sleeve: '#e9e2d0' },
  spawn: { x: 0, z: -40, yaw: 0 },
  next: 'Исус се връща в Галилея в силата на Духа и намира първите Си ученици.',

  introCine: [
    { fade: true, title: 'Глава 5', sub: 'Четиридесет дни в пустинята', cam: [10, 14, -30], to: [6, 10, -50], look: [CX, 2, CZ], dur: 5 },
    { cam: [0, 3, -34], to: [0, 2.6, -48], look: [CX, 1.5, CZ], dur: 9,
      text: { k: 'След кръщението Святият Дух завел Исус в пустинята. Там нямало нищо: само камъни, жега и тишина.', t: 'Веднага след кръщението Духът отвежда Исус в Юдейската пустиня: голи хълмове, жега денем, студ нощем, диви зверове (Марк 1:13).', f: 'Духът отвежда Исус в пустинята: камъни, жега, тишина и диви зверове (Марк 1:13).' },
      quote: 'MAT.4.1' },
    { fade: true, cam: [0, 1.68, -40], look: [CX, 1.4, CZ], dur: 4,
      text: { k: 'Намери пещерата на север. Там ще прекараш много дни в молитва.', t: 'На север има пещера. Там Исус ще прекара четиридесет дни в пост и молитва.', f: 'Намери пещерата на север.' } }
  ],

  objectives: [
    { text: 'Намери пещерата в пустинята', done: f => f.cave, at: [CX, CZ + 4] },
    { text: 'Запали огън за нощта', opt: true, skip: ['fire'], done: f => f.fire, show: f => f.cave, at: [CX + 1.5, CZ + 2.2] },
    { text: 'Помоли се на Отца', done: f => f.prayed, show: f => f.fire, at: [CX - 1.5, CZ + 1.5] },
    { text: 'Изкушението: камъните', done: f => f.t1, show: f => f.days, at: [SX + 1.5, SZ + 2] },
    { text: 'Изкушението: крилото на Храма', done: f => f.t2, show: f => f.t1, at: f => f.onPin ? [PX + 1, PZ + 1] : null },
    { text: 'Изкушението: високата планина', done: f => f.t3, show: f => f.t2, at: f => f.onMount ? [MX + 0.6, MZ + 0.6] : null },
    { text: 'Ангелите идват', done: f => f.finished, show: f => f.t3, at: [CX + 2, CZ + 5] },
    { text: f => `По желание: намери скрития свитък (${f['got_HEB.4.15'] ? 1 : 0}/1)`, done: f => f['got_HEB.4.15'], show: f => f.cave }
  ],

  scrolls: [{ verse: 'HEB.4.15', x: -38, z: -66 }],

  zones: [
    { id: 'cave', x: CX, z: CZ + 3, r: 6, when: f => !f.cave,
      enter(api) { api.set('cave'); api.fact('desert'); api.toast('Нощта ще е студена. Запали огън пред пещерата.'); } }
  ],

  spots: [
    { x: CX + 1.5, z: CZ + 2.2, model: 'none', label: 'Запали огън', when: f => f.cave && !f.fire,
      act: api => api.activity('fire', { at: [CX + 1.5, CZ + 1.2], y: 0.02, yaw: 0, eye: 0.62 }, () => { api.set('fire'); api.world.refs.fire.intensity = 2.4; sfx('fire'); api.toast('Огънят гори. Сега се помоли.'); }) },
    { x: CX - 1.5, z: CZ + 1.5, model: 'none', label: 'Коленичи и се помоли', when: f => f.fire && !f.prayed,
      act: api => fortyDays(api) }
  ],

  npcs: [
    {
      id: 'tempter', name: 'Изкусителят', x: SX + 1.5, z: SZ - 0.5, yaw: 0, look: TEMPTER, mobile: true,
      hidden: f => !f.days || f.t3,
      marker: f => f.days && !f.t3,
      start: f => !f.t1 ? 'a' : !f.t2 ? 'b' : 'c',
      nodes: {
        a: { say: { k: 'Гладен ли си? Ако си Син Божий, кажи на тези камъни да станат хлябове!', t: 'Четиридесет дни без хляб… Ако си Син Божий, кажи тия камъни да станат хлябове.', f: '„Ако си Син Божий, кажи тия камъни да станат хлябове.“' },
          choices: [
            { t: '„Писано е: не само с хляб живее човек…“', go: 'a_ok' },
            { t: 'Направи хляб от камъните', go: 'a_no' },
            { t: 'Яж, ти си гладен', go: 'a_no' }] },
        a_no: wrong({ k: 'Исус може да направи хляб от камъни. Но Той не използва силата Си за Себе Си. Какво казва Писанието?', t: 'Исус има силата, но не я използва за Себе Си. Той отговаря с Божието слово, както Израил е трябвало да се научи в пустинята.', f: 'Исус не използва силата Си за Себе Си. Той отговаря с Писанието.' }, 'a'),
        a_ok: { name: 'Исус', say: 'Писано е:', quote: 'DEU.8.3',
          choices: [{ t: 'Продължи', set: 't1', do: api => toPinnacle(api) }] },
        b: { say: { k: 'Ако си Син Божий, скочи долу! Нали е писано, че ангелите ще Те хванат?', t: 'Ако си Син Божий, хвърли се долу. Нали е писано: „Ще заповяда на ангелите Си за Тебе, и на ръце ще Те вдигнат“ (Псалом 90:11-12).', f: '„Хвърли се долу. Писано е: ангелите на ръце ще Те вдигнат.“' },
          choices: [
            { t: 'Скочи, за да видят всички', go: 'b_no' },
            { t: '„Писано е още: не изкушавай Господа, твоя Бог.“', go: 'b_ok' },
            { t: 'Поискай от Бога знак', go: 'b_no' }] },
        b_no: wrong({ k: 'Исус вярва на Отца. Не е нужно да Го кара да доказва, че Го обича.', t: 'Изкусителят цитира Писанието изкривено. Исус вярва на Отца и няма нужда да Го „проверява“.', f: 'Да вярваш не значи да „проверяваш“ Бога.' }, 'b'),
        b_ok: { name: 'Исус', say: 'Писано е още:', quote: 'DEU.6.16',
          choices: [{ t: 'Продължи', set: 't2', do: api => toMount(api) }] },
        c: { say: { k: 'Виж всички царства на света! Ще Ти ги дам, ако ми се поклониш.', t: 'Виж: всички царства на света и тяхната слава. Всичко това ще Ти дам, ако паднеш и ми се поклониш.', f: '„Всичко това ще Ти дам, ако паднеш и ми се поклониш.“' },
          choices: [
            { t: 'Поклони се за малко', go: 'c_no' },
            { t: 'Вземи царствата, за да правиш добро', go: 'c_no' },
            { t: '„Махни се, сатано! Само на Бога ще се поклониш.“', go: 'c_ok' }] },
        c_no: wrong({ k: 'Исус не иска власт по лесния път. Той ще стане Цар по пътя на любовта, чак до кръста.', t: 'Предложението звучи като пряк път. Но Исус избира пътя на Отца: служение и кръст, а не власт без Бога.', f: 'Исус избира пътя на Отца, а не власт без Бога.' }, 'c'),
        c_ok: { name: 'Исус', say: 'Махни се от Мене, сатано, защото е писано:', quote: 'DEU.6.13',
          choices: [{ t: 'Продължи', set: 't3', do: api => victory(api) }] }
      }
    },
    {
      id: 'angel', name: 'Ангел', x: CX + 2, z: CZ + 3.4, yaw: Math.PI, look: ANGEL, mobile: true,
      hidden: f => !f.t3,
      marker: f => f.t3 && !f.finished,
      start: () => 'a',
      nodes: {
        a: { say: { k: 'Господи, Отец ни изпрати. Ето вода и хляб. Почини си.', t: 'Господи, Отец ни изпрати да Ти служим. Ето хляб и вода. Изпитанието свърши.', f: 'Отец ни изпрати да Ти служим. Изпитанието свърши.' },
          quote: 'MAT.4.11', do: api => sfx('heaven'),
          choices: [{ t: 'Благодари на Отца и тръгни към Галилея', action: 'finish' }] }
      }
    }
  ],

  setup(api) {
    const t = api.npc('tempter');
    t.obj.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.85; } });
    const a = api.npc('angel');
    a.obj.traverse(o => { if (o.isMesh && o.material.color.getHexString().startsWith('fff')) { o.material = o.material.clone(); o.material.emissive = new api.THREE.Color('#fff0c0'); o.material.emissiveIntensity = 0.6; } });
    // ограничения горе на Храма и на върха на планината
    const e = api.engine;
    e.addBox(PX - 7, PX + 7, PZ - 7, PZ - 4.4); e.addBox(PX - 7, PX + 7, PZ + 4.4, PZ + 7);
    e.addBox(PX - 7, PX - 4.4, PZ - 7, PZ + 7); e.addBox(PX + 4.4, PX + 7, PZ - 7, PZ + 7);
    e.addBox(MX - 5, MX + 5, MZ - 5, MZ - 2); e.addBox(MX - 5, MX + 5, MZ + 2, MZ + 5);
    e.addBox(MX - 5, MX - 2, MZ - 5, MZ + 5); e.addBox(MX + 2, MX + 5, MZ - 5, MZ + 5);
    if (api.flags.fire) api.world.refs.fire.intensity = 2.4;
    // ако играта е затворена горе: връщане при пещерата
    if (api.flags.onPin || api.flags.onMount) { api.flags.onPin = api.flags.onMount = false; e.setPlayer(CX + 1, CZ + 6, 0); }
    if (api.flags.t1 && !api.flags.t3) placeTempter(api);
    if (api.flags.t3) api.world.refs.angels.forEach(x => { x.visible = true; });
  },

  quiz: [
    { q: 'Колко дни прекарва Исус в пустинята?', a: ['7', '12', '40'], ok: 2, why: 'Матей 4:2: „и като пости четиридесет дни и четиридесет нощи, най-сетне огладня.“' },
    { q: 'С какво отговаря Исус на изкусителя?', a: ['С чудо', 'С думи от Писанието', 'Мълчи'], ok: 1, why: 'И трите пъти Исус казва „Писано е…“ и цитира Второзаконие.' },
    { q: 'Какво казва Исус за хляба?', a: ['„Не само с хляб живее човек“', '„Хлябът е най-важен“', '„Дай ми хляб“'], ok: 0, why: 'Матей 4:4, цитат от Второзаконие 8:3.' },
    { q: 'Кой идва при Исус след изкушенията?', a: ['Йоан', 'Ангели', 'Мария'], ok: 1, why: 'Матей 4:11: „ангели дойдоха и Му служеха.“' }
  ]
};

// 40 дни: бързи кадри на дните и нощите в пустинята
function fortyDays(api) {
  const dayShot = (d, t, dark, extra = {}) => ({ quick: true, dur: 2.6, dark, cam: [CX + 6, 2.5, CZ + 9], to: [CX + 5, 2.4, CZ + 8], look: [CX, 1, CZ], text: t, title: d, ...extra });
  api.cine([
    { cam: [CX - 1.5, 0.9, CZ + 1.5], look: [CX - 1.5, 30, CZ - 10], dur: 6, dark: 0.2, music: 'holy', sfx: 'pray',
      text: { k: 'Исус коленичи и се моли: „Отче, ето Ме. Ще изпълня Твоята воля.“', t: 'Исус коленичи и се моли. Той пости: не яде нищо, за да бъде изцяло с Отца.', f: 'Исус коленичи, моли се и пости.' } },
    dayShot('Ден 1', 'Сутрин. Тишина. Само вятърът и камъните.', 0),
    dayShot('Ден 7', 'Нощем е студено. Огънят пука.', 0.7, { sfx: 'fire' }),
    dayShot('Ден 15', 'Наблизо минават диви зверове. Исус е спокоен.', 0.2),
    dayShot('Ден 28', 'Жега. Исус се моли и размишлява над Писанието.', 0.05),
    dayShot('Ден 40', 'Четиридесет дни… и Исус огладнял.', 0.45, { music: 'tense' }),
    { cam: [CX + 2, 1.68, CZ + 6], look: [SX + 1.5, 1.3, SZ - 0.5], dur: 6, dark: 0.25,
      do: a => { a.flags.days = true; a.update(); },
      text: { k: 'До камъните стои някой. Тъмен непознат. Той чака.', t: 'Тогава при Него идва изкусителят.', f: 'Тогава идва изкусителят.' } }
  ], () => { api.set('prayed'); api.set('days'); api.engine.setPlayer(CX + 2, CZ + 6, Math.atan2(-(SX + 1.5 - CX - 2), -(SZ - 0.5 - CZ - 6))); api.toast('Изкусителят те чака при камъните.'); });
}

function placeTempter(api) {
  const f = api.flags, t = api.npc('tempter');
  if (f.onPin) { api.place('tempter', PX + 2, PZ - 1.5, -2.2); t.lie = true; t.obj.position.y = PIN_EYE - 1.6; }
  else if (f.onMount) { api.place('tempter', MX + 1, MZ - 0.6, -2); t.lie = true; t.obj.position.y = MOUNT_EYE - 1.6; }
  else { api.place('tempter', SX + 1.5, SZ - 0.5, 0); t.lie = false; }
}

function toPinnacle(api) {
  api.cine([
    { fade: true, music: 'tense', cam: [PX + 22, 30, PZ + 26], to: [PX + 14, 36, PZ + 16], look: [PX, 33, PZ], dur: 7,
      text: { k: 'Тогава изкусителят завел Исус в Йерусалим и Го поставил на най-високото място на Храма.', t: 'Тогава дяволът Го отвежда в светия град и Го поставя на крилото на храма: най-високата точка над пропастта на Кедронската долина.', f: 'Дяволът Го поставя на крилото на храма, високо над Кедронската долина.' } }
  ], () => {
    api.flags.onPin = true; api.update();
    api.engine.player.eye = PIN_EYE; api.engine.setPlayer(PX - 1, PZ + 1.5, -0.8);
    placeTempter(api);
    api.toast('Погледни надолу… После отговори на изкусителя.');
  });
}

function toMount(api) {
  api.cine([
    { fade: true, cam: [MX + 40, 30, MZ + 50], to: [MX + 20, 40, MZ + 26], look: [MX, 40, MZ], dur: 7,
      text: { k: 'После изкусителят завел Исус на много висока планина и Му показал всички царства на света.', t: 'После го отвежда на твърде висока планина и Му показва всички царства на света и тяхната слава.', f: 'После Го отвежда на висока планина и Му показва всички царства на света.' } }
  ], () => {
    api.flags.onPin = false; api.flags.onMount = true; api.update();
    api.engine.player.eye = MOUNT_EYE; api.engine.setPlayer(MX - 0.6, MZ + 0.8, -0.5);
    placeTempter(api);
  });
}

function victory(api) {
  const R = api.world.refs;
  api.cine([
    { fade: true, music: 'holy', cam: [MX + 6, MOUNT_EYE + 1, MZ + 6], look: [MX + 1, MOUNT_EYE - 0.4, MZ - 0.6], dur: 6, sfx: 'whoosh',
      do: a => { a.npc('tempter').obj.visible = false; },
      text: { k: 'Изкусителят изчезнал. Исус победил с Божието слово.', t: 'Тогава дяволът Го оставя „до някое време“ (Лука 4:13). Исус е победил: не с чудеса, а с верност към Отца.', f: 'Дяволът Го оставя „до някое време“ (Лука 4:13).' } },
    { fade: true, music: 'angels', cam: [CX + 7, 2.2, CZ + 10], to: [CX + 5, 2, CZ + 8], look: [CX + 1, 1.3, CZ + 2], dur: 7, sfx: 'heaven',
      do: a => { R.angels.forEach(x => { x.visible = true; }); a.update(); },
      text: { k: 'И ето, ангели дошли и започнали да Му служат.', t: 'И ето, ангели дойдоха и Му служеха.', f: 'И ангели дойдоха и Му служеха.' } }
  ], () => {
    api.flags.onMount = false; api.engine.player.eye = 1.68;
    api.engine.setPlayer(CX + 2, CZ + 8, 0);
    api.update();
  });
}
