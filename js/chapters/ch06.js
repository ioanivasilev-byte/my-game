// ГЛАВА 6: „Елате след Мене“ (Йоан 1:35-51; Лука 5:1-11; Марк 1:16-20).
import { sfx } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [BX, BZ] = GAL.peterBoat;
const SHORE = [BX, GAL.shore + 1.2];
const ZEB = [GAL.jamesBoat[0] + 1, GAL.shore + 2];

export default {
  n: 6,
  world: 'galilee',
  title: 'Глава 6 · „Елате след Мене“',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'sea',
  spawn: { x: 0, z: 62, yaw: 0 },
  next: 'Учениците вървят с Исус. Скоро ще бъдат поканени на сватба в Кана.',

  introCine: [
    { fade: true, title: 'Глава 6', sub: '„Елате след Мене“', cam: [30, 14, 30], to: [10, 10, 10], look: [0, 0, -40], dur: 6 },
    { cam: [-10, 3, 4], to: [-4, 2.5, -2], look: [BX, 1, BZ], dur: 9,
      text: { k: 'Исус дошъл при Галилейското езеро. Там живеят рибари. Те ловят риба нощем с лодки и мрежи.', t: 'Галилейското езеро е дълго около 21 км. В Капернаум и околните села живеят рибари. Ловят нощем, а денем перат и кърпят мрежите.', f: 'Исус се връща в Галилея. Капернаум на брега на езерото ще стане Неговият дом.' } },
    { fade: true, cam: [0, 1.68, 62], look: [0, 1.5, 40], dur: 4,
      text: { k: 'Двама млади мъже вървят след Исус. Те са ученици на Йоан Кръстител.', t: 'Двама ученици на Йоан Кръстител тръгват след Исус, след като Йоан Го нарича „Агнецът Божий“.', f: 'Двама от учениците на Йоан вървят след Исус.' } }
  ],

  objectives: [
    { text: 'Обърни се към двамата, които вървят след теб', done: f => f.t_andrew, at: [2, 52] },
    { text: 'Иди на брега при Симон', done: f => f.named, show: f => f.t_andrew, at: [SHORE[0] + 1.2, SHORE[1]] },
    { text: 'Поучавай народа от лодката на Симон', done: f => f.taught, show: f => f.named, at: [SHORE[0] + 1.2, SHORE[1]] },
    { text: 'Хвърлете мрежите навътре в езерото', done: f => f.caught, show: f => f.taught, at: [SHORE[0], SHORE[1] - 0.6] },
    { text: 'Повикай Яков и Йоан, които кърпят мрежите', done: f => f.called, show: f => f.caught, at: [ZEB[0] + 1, ZEB[1] + 1.5] },
    { text: 'Срещни Филип и Натанаил под смокинята', done: f => f.nath, show: f => f.called, at: [-14, 22.5] },
    { text: 'Кажи на учениците накъде тръгвате', done: f => f.finished, show: f => f.nath, at: [-12, 25] },
    { text: 'По желание: хвърли мрежата от брега с рибарите', done: f => f.net, show: f => f.t_andrew, at: [GAL.nets[0], GAL.nets[1] - 2] },
    { text: 'По желание: запали огъня и изпечи риба', done: f => f.fire, show: f => f.caught, at: [GAL.fire[0] + 1.2, GAL.fire[1]] },
    { text: f => `По желание: намери скрития свитък (${f['got_JHN.1.46'] ? 1 : 0}/1)`, done: f => f['got_JHN.1.46'], show: f => f.named }
  ],

  scrolls: [{ verse: 'JHN.1.46', x: -66, z: 30 }],

  spots: [
    { x: GAL.nets[0], z: GAL.nets[1] - 2, model: 'none', label: 'Хвърли мрежата с рибарите', when: f => f.t_andrew && !f.net,
      act: api => api.activity('net', { at: [GAL.nets[0], GAL.shore + 0.4], y: 0.4, yaw: 0, eye: 0.95 }, () => { api.set('net'); api.reward({ id: 'net6' }); api.toast('Рибарите се смеят: „Имаш ръка на рибар!“'); }) },
    { x: GAL.fire[0] + 1.2, z: GAL.fire[1], model: 'none', label: 'Запали огъня', when: f => f.caught && !f.fire,
      act: api => api.activity('fire', { at: [GAL.fire[0], GAL.fire[1] + 0.8], y: 0.1, yaw: 0, eye: 0.7 }, () => { api.set('fire'); sfx('fire'); api.toast('Мирише на печена риба. Рибарите сядат около огъня.'); }) },
    { x: SHORE[0], z: SHORE[1] - 0.6, model: 'none', label: 'Хвърлете мрежите навътре', when: f => f.taught && !f.caught,
      act: api => catchFish(api) }
  ],

  npcs: [
    { id: 'andrew', name: 'Андрей', x: 2, z: 50, yaw: Math.PI, look: LOOK.andrew, mobile: true,
      marker: f => !f.t_andrew, start: f => f.t_andrew ? 'later' : 'a',
      nodes: {
        a: { name: 'Исус', say: 'Исус се обръща и ги пита: „Какво търсите?“', next: 'b' },
        b: { say: 'Равви, (което значи Учителю), къде живееш?', choices: [{ t: '„Дойдете и вижте.“', go: 'c' }] },
        c: { name: 'Разказвач', style: 'narr', say: { k: 'Те прекарали целия ден с Исус. После Андрей изтичал да намери брат си Симон.', t: 'Около десетия час (четири следобед) те остават при Него. Андрей първо намира брат си Симон: „Намерихме Месия!“', f: 'Остават при Него. Андрей намира Симон: „Намерихме Месия!“' },
          quote: 'JHN.1.39', set: 't_andrew', do: api => { api.moveNPC('andrew', [[0, 20], [0, -2], [SHORE[0] + 2, SHORE[1]]], null, 2.4); } },
        later: { say: 'Симон, брат ми, е при лодката си. Ела!' }
      } },
    { id: 'peter', name: 'Симон', x: SHORE[0], z: SHORE[1], yaw: Math.PI, look: LOOK.peter, mobile: true, solid: true,
      marker: f => (f.t_andrew && !f.named) || (f.named && !f.taught),
      start: f => f.caught ? 'after' : f.named ? 'boat' : f.t_andrew ? 'a' : 'early',
      nodes: {
        early: { say: 'Цяла нощ ловихме, а нищо не хванахме. Сега перем мрежите.' },
        a: { name: 'Разказвач', style: 'narr', say: 'Андрей води брат си при Исус. Исус поглежда Симон дълго и казва:', next: 'b' },
        b: { name: 'Исус', say: '„Ти си Симон, син Йонин; ти ще се наречеш Кифа.“', quote: 'JHN.1.42', next: 'c' },
        c: { say: 'Петър… Камък? Аз съм прост рибар, Учителю. Но… щом Ти казваш.', set: 'named', choices: [{ t: 'Виж колко народ идва да слуша. Дай Ми лодката си.', go: 'boat' }] },
        boat: { say: 'Качи се, Учителю! Ще отблъсна лодката малко от брега, за да Те чуват всички.', choices: [{ t: 'Качи се в лодката и поучавай', do: api => teach(api) }, { t: 'Почакай малко', go: 'wait' }] },
        wait: { say: 'Народът чака, Учителю.' },
        after: { say: 'Господи… аз съм грешен човек. Но ще вървя след Тебе, където и да отидеш.' }
      } },
    { id: 'james', name: 'Яков', x: ZEB[0], z: ZEB[1], yaw: Math.PI, look: LOOK.james, mobile: true, solid: true,
      marker: f => f.caught && !f.called, start: f => f.called ? 'done' : f.caught ? 'a' : 'early',
      nodes: {
        early: { say: 'Кърпим мрежите с баща ни Зеведей. Тази нощ се скъсаха на два места.' },
        a: { say: 'Видяхме улова на Симон! Лодките едва не потънаха. Кой си Ти, Учителю?',
          choices: [{ t: '„Вървете след Мене и ще ви направя ловци на човеци.“', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: { k: 'Яков и Йоан веднага оставили мрежите и баща си в лодката и тръгнали след Исус.', t: 'Яков и брат му Йоан оставят баща си Зеведей с наемниците в лодката и тръгват след Исус.', f: 'Те оставят баща си Зеведей и тръгват след Исус.' },
          quote: 'MRK.1.17', set: 'called', do: api => { api.npc('zebedee').pose = 'wave'; } },
        done: { say: 'Ще Те следваме, Учителю.' }
      } },
    { id: 'john', name: 'Йоан', x: ZEB[0] - 1.6, z: ZEB[1] + 0.4, yaw: Math.PI, look: LOOK.john, mobile: true, solid: true,
      start: f => 'a', nodes: { a: { say: 'Аз съм Йоан, по-малкият брат на Яков. Баща ни казва, че съм много нетърпелив!' } } },
    { id: 'zebedee', name: 'Зеведей', x: ZEB[0] + 1.6, z: ZEB[1] - 0.6, yaw: Math.PI, look: { kind: 'man', beard: true, old: true, robe: '#6b5541', robe2: '#8a7a62' }, mobile: true,
      start: f => 'a', nodes: { a: { say: { k: 'Синовете ми ще вървят с Тебе. Бог да ви пази!', t: 'Мрежите ще почакат. Щом синовете ми са избрали Тебе, Бог да ви пази.', f: 'Бог да ви пази, синове.' } } } },
    { id: 'philip', name: 'Филип', x: -12, z: 21, yaw: 0, look: LOOK.philip, mobile: true,
      marker: f => f.called && !f.nath, start: f => f.nath ? 'done' : f.called ? 'a' : 'early',
      nodes: {
        early: { say: 'Аз съм Филип от Витсаида, градът на Андрей и Петър.' },
        a: { name: 'Исус', say: '„Върви след Мене.“', next: 'b' },
        b: { say: 'Ще дойда, Учителю! Натанаиле! Намерихме Този, за Когото писаха Мойсей и пророците: Исус, сина на Йосиф, от Назарет!', next: 'c' },
        c: { name: 'Натанаил', voice: 'man', say: 'От Назарет? Може ли от Назарет да излезе нещо добро?', next: 'd' },
        d: { name: 'Исус', say: '„Ето истински израилтянин, у когото няма лукавство. Видях те под смокинята, преди Филип да те повика.“', next: 'e' },
        e: { name: 'Натанаил', voice: 'man', say: 'Учителю! Ти си Синът Божий, Ти си Царят на Израил!', set: 'nath', do: api => api.npc('nath').pose = 'kneel' },
        done: { say: 'Вървим с Тебе, Учителю.' }
      } },
    { id: 'nath', name: 'Натанаил', x: -15.5, z: 20, yaw: 0.8, look: { kind: 'man', beard: true, robe: '#4a5a7a', robe2: '#c9b48a' }, mobile: true,
      start: f => 'a', nodes: { a: { say: f => f.nath ? 'Ще видя и по-големи неща… Така каза Той.' : 'Почивам си под смокинята. Тук е хладно.' } } },
    { id: 'jesus', name: 'Исус', x: 0, z: 90, hidden: f => !f._jes, mute: true, mobile: true, look: LOOK.jesus },
  ],

  setup(api) {
    crowd(api, { x: -2, z: 4, n: 16, r1: 3, r2: 10, face: [BX, BZ], arc: [-1.4, 1.4], seed: 6 });
    // смокинята на Натанаил
    const T = api.THREE, tree = new T.Group();
    const tr = new T.Mesh(new T.CylinderGeometry(0.25, 0.4, 2.2, 8), new T.MeshStandardMaterial({ color: '#6a5a44' })); tr.position.y = 1.1; tree.add(tr);
    for (let i = 0; i < 6; i++) { const c = new T.Mesh(new T.SphereGeometry(1.4, 8, 6), new T.MeshStandardMaterial({ color: i % 2 ? '#4f6a34' : '#5d7a3c' })); c.position.set(Math.cos(i) * 1.3, 2.6 + (i % 2) * 0.5, Math.sin(i) * 1.3); c.scale.y = 0.7; tree.add(c); }
    tree.position.set(-17, 0, 19); api.scene.add(tree);
    api.npc('nath').pose = 'sit';
    api.npc('zebedee').pose = 'work'; api.npc('john').pose = 'work';
    if (api.flags.called) ['james', 'john'].forEach((id, i) => api.place(id, -10 + i * 1.5, 26));
  },
  update(api, dt, t) { if (api.flags.named) follow(api, api.flags.called ? ['peter', 'andrew', 'james', 'john'] : ['peter', 'andrew'], t); },

  zones: [
    { id: 'go', x: -12, z: 25, r: 4, when: f => f.nath && !f.finished,
      enter: api => api.say([{ name: 'Андрей', say: 'Учителю, къде отиваме сега?' },
        { name: 'Исус', say: 'В Кана Галилейска има сватба. Поканени сме и Аз, и майка Ми, и вие.' },
        { name: 'Петър', say: 'Сватба! Тогава да тръгваме!', last: 'Тръгни към Кана' }], () => api.finish()) }
  ],

  quiz: [
    { q: 'Какво казва Исус на първите двама ученици, които питат къде живее?', a: ['„Елате и вижте“', '„Не сега“', '„В Йерусалим“'], ok: 0, why: 'Йоан 1:39: „Дойдете и вижте.“' },
    { q: 'Какво ново име дава Исус на Симон?', a: ['Йоан', 'Кифа (Петър), което значи „камък“', 'Израил'], ok: 1, why: 'Йоан 1:42: „Ти ще се наречеш Кифа.“' },
    { q: 'Какво казва Петър, преди да хвърли мрежата през деня?', a: ['„Тук няма риба“', '„По Твоята дума ще хвърля мрежата“', '„Ще хвърля утре“'], ok: 1, why: 'Лука 5:5. Петър се доверява на думата на Исус.' },
    { q: 'Какви „ловци“ ще направи Исус от рибарите?', a: ['Ловци на птици', 'Ловци на човеци', 'Ловци на съкровища'], ok: 1, why: 'Марк 1:17: „ще ви направя ловци на човеци.“' }
  ]
};

// Поучаване от лодката: Исус се вижда отстрани, в лодката на Симон.
function teach(api) {
  const jes = api.npc('jesus'), pe = api.npc('peter');
  api.cine([
    { fade: true, cam: [BX + 8, 3, BZ + 14], look: [BX, 1.2, BZ], dur: 7,
      do: a => { a.flags._jes = true; jes.obj.visible = true; a.place('jesus', BX, BZ + 1.2, Math.PI); jes.pose = 'talk'; a.place('peter', BX + 0.6, BZ - 1.8, 0); pe.pose = 'sit'; },
      text: { k: 'Исус седнал в лодката и поучавал народа. Водата носела гласа Му далеч.', t: 'Исус сяда в лодката (така учат равините) и поучава народа на брега. Водата носи гласа Му като амфитеатър.', f: 'Исус седи в лодката и поучава народа на брега.' } },
    { cam: [BX - 3, 1.5, BZ + 4], look: [BX, 1.3, BZ + 1.2], dur: 6, name: 'Исус', text: '„Царството Божие е близо. Покайте се и вярвайте в Евангелието!“' },
    { cam: [BX + 2, 1.6, BZ + 3], look: [BX + 0.6, 1.2, BZ - 1.8], dur: 5, name: 'Исус', text: '„Симоне, отплавай навътре и хвърлете мрежите си за улов.“' },
    { cam: [BX + 2.5, 1.5, BZ + 1], look: [BX + 0.6, 1.3, BZ - 1.8], dur: 7, do: () => { pe.pose = 'talk'; },
      name: 'Петър', text: 'Петър отговаря:', quote: 'LUK.5.5' }
  ], () => {
    api.flags._jes = false; jes.obj.visible = false; pe.pose = null; api.place('peter', SHORE[0] - 1.4, SHORE[1] + 0.4, Math.PI);
    api.engine.setPlayer(SHORE[0] + 0.6, SHORE[1] + 1, 0);
    api.set('taught'); api.toast('Помогни на Симон да изтегли мрежите.');
  });
}

function catchFish(api) {
  api.activity('haul', { at: [SHORE[0], GAL.shore + 0.2], y: 0.55, yaw: 0, eye: 0.95 }, () => {
    const pe = api.npc('peter');
    api.cine([
      { cam: [BX + 6, 2.4, BZ + 6], look: [BX, 0.5, BZ], dur: 6, sfx: 'splash', do: () => { api.world.refs.boats.peter.rotation.z = 0.15; },
        text: { k: 'Толкова много риба! Мрежите започнали да се късат. Повикали другарите си от другата лодка.', t: 'Уловът е толкова голям, че мрежите се късат. Викат другарите си от другата лодка и пълнят двете лодки, докато почнат да потъват.', f: 'Мрежите се късат. Двете лодки се пълнят догоре.' } },
      { cam: [SHORE[0] + 2, 1.5, SHORE[1] + 3], look: [SHORE[0] - 1.4, 0.8, SHORE[1] + 0.4], dur: 6, do: () => { pe.pose = 'kneel'; },
        name: 'Петър', text: '„Излез от мене, Господи, защото съм грешен човек!“' },
      { cam: [SHORE[0] - 0.2, 1.6, SHORE[1] + 2.2], look: [SHORE[0] - 1.4, 0.9, SHORE[1] + 0.4], dur: 7,
        name: 'Исус', text: 'Исус го вдига и му казва:', quote: 'LUK.5.10' }
    ], () => { pe.pose = null; api.set('caught'); api.toast('Яков и Йоан, синовете на Зеведей, гледат от брега.'); });
  });
}
