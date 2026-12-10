// ГЛАВА 26: Възкресение (Матей 28; Йоан 20; Лука 24; Деяния 1).
import { sfx } from '../audio.js';
import { JERUSALEM } from '../world/jerusalem.js';
import { LOOK, HANDS, follow } from '../data/people.js';

const [TX, TZ] = JERUSALEM.tomb, [UX, UZ] = JERUSALEM.upper, [EX, EZ] = JERUSALEM.gethsemane;
const MAGD = [TX + 5, TZ + 5], YARD = [UX + 10, UZ + 2], FISH = [UX - 0.5, UZ - 1.4];
const APOS = [['peter', LOOK.peter, UX + 3.6, UZ + 1.2], ['john', LOOK.john, UX - 1.2, UZ - 3.5], ['james', LOOK.james, UX - 2.4, UZ - 3.5], ['andrew', LOOK.andrew, UX + 3.6, UZ - 0.6],
  ['philip', LOOK.philip, UX - 4.6, UZ + 0.4], ['matthew', LOOK.matthew, UX - 4.6, UZ + 1.8]];
const NAMES = { peter: 'Петър', john: 'Йоан', james: 'Яков', andrew: 'Андрей', philip: 'Филип', matthew: 'Матей' };

export default {
  n: 26,
  world: 'jerusalem', worldOpts: { time: 'dawn' },
  title: 'Глава 26 · Той възкръсна!',
  eye: 1.68, hands: HANDS, music: 'holy', amb: 'day', life: false, wanderers: false,
  spawn: { x: TX + 2.6, z: TZ + 0.6, yaw: -Math.PI / 2 },
  next: 'Край. „И ето, Аз съм с вас през всички дни до свършека на света.“ Благодарим ти, че извървя Пътя.',
  scrolls: [{ verse: '1CO.15.20', x: TX + 12, z: TZ - 8 }],

  introCine: [
    { fade: true, title: 'Глава 26', sub: 'Той възкръсна!', cam: [TX + 12, 3, TZ + 6], to: [TX + 9, 2.6, TZ + 4], look: [TX - 1.2, 1.2, TZ], dur: 7,
      text: { k: 'Първият ден на седмицата. Още е тъмно. Пред гроба стоят римски стражи.', t: 'Неделя, рано сутринта. Гробът е запечатан, а пред него стоят стражи, за да не откраднат учениците тялото.', f: 'Неделя, преди изгрев.' } },
    { cam: [TX + 6, 1.8, TZ + 3], look: [TX - 1.2, 1.4, TZ], dur: 8, sfx: 'thunder', music: 'angels',
      do: a => { const R = a.world.refs; R.stone.position.z = TZ + 2.8; if (R.stoneBox) R.stoneBox.minX = R.stoneBox.maxX = 1e9; R.angel.position.set(TX - 0.5, 3, TZ + 2.6); R.angel.intensity = 6; R.shroud.visible = true; a.flags._glow = true; },
      text: { k: 'Изведнъж земята се разтресла. Ангел Господен слязъл от небето, отвалил камъка и седнал на него. Стражите треперели от страх и паднали като мъртви.', t: 'Става голям трус. Ангел Господен слиза от небето, отваля камъка от входа и сяда върху него. Видът му е като светкавица, а дрехата му – бяла като сняг. Стражите треперят и стават като мъртви.', f: 'Трус. Ангел отваля камъка.' } },
    { cam: [TX + 1.8, 1.6, TZ + 0.2], look: [TX - 8, 0.7, TZ], dur: 7, text: 'Гробът е празен. Остават само ленените плащеници, сгънати на мястото си.' }
  ],

  objectives: [
    { text: 'Излез в градината', done: f => f.garden, at: [TX + 8, TZ + 2] },
    { text: 'Отиди при жената, която плаче при гроба', done: f => f.magd, show: f => f.women, at: [MAGD[0] + 1.4, MAGD[1]] },
    { text: 'Иди в горната стая, където учениците се крият', done: f => f.peace, show: f => f.magd, at: [YARD[0], YARD[1]] },
    { text: 'Седни на трапезата с учениците', done: f => f.fish, show: f => f.peace, at: [FISH[0], FISH[1]] },
    { text: 'Осем дни по-късно: покажи раните Си на Тома', done: f => f.thomas, show: f => f.week, at: [UX - 5.6, UZ - 0.6] },
    { text: 'Изведи учениците на Елеонския хълм', done: f => f.finished, show: f => f.thomas, at: [EX - 4, EZ + 20] },
    { text: 'По желание: влез в гроба и виж сгънатите плащеници', done: f => f.shroud, at: [TX - 6.3, TZ] },
    { text: 'По желание: разходи се из градината при изгрев', done: f => f.walk, show: f => f.garden && !f.peace, at: [TX + 14, TZ + 9] }
  ],

  zones: [
    { id: 'garden', x: TX + 8, z: TZ + 2, r: 3, when: f => !f.garden, enter: api => womenCome(api) },
    { id: 'walk', x: TX + 14, z: TZ + 9, r: 3, when: f => f.garden && !f.walk,
      enter: api => { api.set('walk'); sfx('dove'); api.toast('Слънцето изгрява над градината. Птиците пеят. Цветята се отварят. Нов ден, нов свят.'); } },
    { id: 'yard', x: YARD[0], z: YARD[1], r: 3, when: f => f.magd && !f.peace, enter: api => peace(api) },
    { id: 'olives', x: EX - 4, z: EZ + 20, r: 4, when: f => f.thomas && !f.finished, enter: api => ascend(api) }
  ],

  spots: [
    { x: TX - 6.3, z: TZ, model: 'none', label: 'Виж плащениците', when: f => !f.shroud,
      act: api => { api.set('shroud'); api.reward({ id: 'tomb26', fact: 'gardentomb' }); } },
    { x: FISH[0], z: FISH[1], model: 'none', label: 'Яж печена риба с тях', when: f => f.peace && !f.fish,
      act: api => api.activity('break', { at: FISH, y: 0.45, yaw: 0, eye: 0.9 }, () => api.say([
        { name: 'Разказвач', style: 'narr', say: 'Учениците Му дават къс печена риба. Той я взема и яде пред тях. Те се радват и се чудят.' },
        { name: 'Исус', say: '„Тъй е писано, и тъй трябваше да пострада Христос и да възкръсне от мъртвите в третия ден. И вие сте свидетели на това.“' }
      ], () => { api.set('fish'); week(api); })) }
  ],

  npcs: [
    { id: 'angelN', name: 'Ангелът', x: TX - 0.2, z: TZ + 2.8, yaw: -Math.PI / 2, look: { kind: 'man', robe: '#fbfaf5', robe2: '#ffffff', head: '#ffffff', belt: '#e8d8a0' }, mobile: true,
      hidden: f => f.magd, start: () => 'a', nodes: { a: { say: 'Не бойте се! Вървете и кажете на учениците Му!' } } },
    { id: 'magd', name: 'Мария Магдалина', x: MAGD[0], z: MAGD[1], yaw: Math.PI, look: LOOK.magdalene, mobile: true,
      hidden: f => !f.women, marker: f => f.women && !f.magd, start: f => f.magd ? 'done' : 'a',
      nodes: {
        a: { say: '(Мария плаче, без да Те погледне) Господине, ако ти си Го взел, кажи ми къде си Го положил, и аз ще Го взема…', choices: [{ t: 'Наречи я по име', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: 'Исус я нарича по име. Тя се обръща и Го познава.', quote: 'JHN.20.16', next: 'c', do: api => { api.npc('magd').pose = 'kneel'; sfx('heaven'); } },
        c: { name: 'Исус', say: '„Не Ме докосвай, защото още не съм възлязъл при Отца Си. Но иди при братята Ми и им кажи: Възлизам при Моя Отец и вашия Отец, при Моя Бог и вашия Бог.“', set: 'magd',
          do: api => { api.npc('magd').pose = 'praise'; api.toast('Мария тича към града. Учениците са в горната стая, зад заключени врати.'); } },
        done: { say: 'Видях Господа! Видях Го! Тичам да кажа на всички!' }
      } },
    ...APOS.map(([id, look, x, z]) => ({ id, name: NAMES[id], look, x, z, yaw: x > UX ? -Math.PI / 2 : x < UX - 4 ? Math.PI / 2 : 0, mobile: true,
      hidden: f => !f.peace, start: () => 'a',
      nodes: { a: { say: f => ({ peter: f.week ? 'Господи, Ти знаеш всичко. Ти знаеш, че Те обичам.' : 'Аз Те изоставих, Господи… А Ти ми казваш „мир“.', john: 'Гробът беше празен. Видях и повярвах.', james: 'Мир! Той ни каза „мир“!', andrew: 'Като вечерта на брега, когато за пръв път ни повика…', philip: 'Ръцете Ти… Наистина си Ти!', matthew: 'Ще запиша всичко това. Всяка дума.' })[id] } } })),
    { id: 'thomas', name: 'Тома', x: UX - 4.6, z: UZ - 0.6, yaw: Math.PI / 2, look: LOOK.thomas, mobile: true,
      hidden: f => !f.week, marker: f => f.week && !f.thomas, start: f => f.thomas ? 'done' : 'a',
      nodes: {
        a: { say: '(Тома замръзва) Аз казах… казах, че докато не видя раните от гвоздеите и не сложа пръста си в тях, няма да повярвам…',
          choices: [{ t: '„Дай си пръста тук и виж ръцете Ми. Не бъди невярващ, а вярващ.“', go: 'b' }] },
        b: { name: 'Тома', say: 'Тома пада на колене:', quote: 'JHN.20.28', do: api => { api.npc('thomas').pose = 'kneel'; }, next: 'c' },
        c: { name: 'Исус', say: 'Исус му казва:', quote: 'JHN.20.29', set: 'thomas',
          do: api => { api.npc('thomas').pose = null; api.toast('Изведи учениците от града, към Витания, на Елеонския хълм.'); } },
        done: { say: 'Господ мой и Бог мой!' }
      } }
  ],

  setup(api) {
    const R = api.world.refs;
    R.stone.position.z = TZ + 2.8; R.shroud.visible = true; if (R.stoneBox) R.stoneBox.minX = R.stoneBox.maxX = 1e9;
    R.angel.position.set(TX - 0.5, 3, TZ + 2.6); R.angel.intensity = api.flags.magd ? 0 : 3;
    if (api.flags.magd) api.place('magd', UX + 8, UZ + 3, Math.PI);
    APOS.forEach(([id]) => { const n = api.npc(id); if (n) n.pose = 'sit'; });
    if (api.flags.week) api.npc('thomas').pose = 'sit';
  },
  update(api, dt, t) {
    const R = api.world.refs;
    if (!api.flags.magd) R.angel.intensity = 3 + Math.sin(t * 1.5) * 0.6; else if (R.angel.intensity > 0) R.angel.intensity = Math.max(0, R.angel.intensity - dt);
    if (api.flags.thomas && !api.flags.finished) follow(api, APOS.map(a => a[0]).concat('thomas'), t, 2.4);
  },

  quiz: [
    { q: 'Какво казва ангелът на жените при гроба?', a: ['„Няма Го тук: Той възкръсна!“', '„Елате утре.“', '„Тялото е откраднато.“'], ok: 0, why: 'Матей 28:6.' },
    { q: 'Как Мария Магдалина познава Исус?', a: ['По дрехата', 'Когато Той я нарича по име', 'По гласа на ангела'], ok: 1, why: 'Йоан 20:16.' },
    { q: 'Какво казва Исус, когато влиза при учениците?', a: ['„Мир вам!“', '„Защо се криете?“', '„Сбогом.“'], ok: 0, why: 'Йоан 20:19.' },
    { q: 'Какво обещава Исус на учениците преди да се възнесе?', a: ['„Аз съм с вас през всички дни до свършека на света.“', '„Ще се върна след година.“', '„Забравете Ме.“'], ok: 0, why: 'Матей 28:20.' }
  ]
};

function womenCome(api) {
  api.set('garden');
  api.cine([
    { cam: [TX + 10, 1.8, TZ + 8], look: [TX, 1.4, TZ + 2], dur: 7, do: a => { a.set('women'); a.update(); a.place('magd', TX + 3, TZ + 4.5, -Math.PI / 2); },
      text: 'Жените идват с благовонни мазила. Питат се: „Кой ще ни отвали камъка от гроба?“ Но камъкът е отвален.' },
    { cam: [TX + 4, 1.7, TZ + 5], look: [TX - 0.2, 1.6, TZ + 2.8], dur: 9, name: 'Ангелът', voice: 'angel', text: 'Ангелът им казва: „Не бойте се! Зная, че търсите Исус, разпнатия.“', quote: 'MAT.28.6' },
    { cam: [TX + 8, 1.7, TZ + 7], look: [MAGD[0], 1.2, MAGD[1]], dur: 6, do: a => { a.place('magd', MAGD[0], MAGD[1], Math.PI); a.npc('magd').pose = 'kneel'; },
      text: 'Другите жени тичат към града. Само Мария Магдалина остава в градината и плаче.' }
  ], () => api.toast('Някой плаче в градината. Отиди при нея.'));
}

function peace(api) {
  api.cine([
    { cam: [YARD[0] + 3, 2.4, YARD[1] + 4], look: [UX + 7, 2, UZ + 3], dur: 6, text: 'Вечерта на същия ден. Вратите са заключени, защото учениците се боят. Но Исус застава посред тях.' },
    { fade: true, cam: [UX + 5.5, 2.2, UZ + 3.5], look: [UX - 1, 1, UZ - 1], dur: 7, name: 'Исус', text: 'Исус им казва:', quote: 'JHN.20.19',
      do: a => { a.set('peace'); a.update(); APOS.forEach(([id]) => { a.npc(id).pose = 'kneel'; }); } },
    { cam: [UX + 4, 1.7, UZ + 1], look: [UX, 1.2, UZ - 1], dur: 8, sfx: 'heaven',
      text: { k: 'Исус им показва ръцете и ребрата Си. Учениците се зарадвали, като видели Господа.', t: 'Той им показва ръцете и ребрата Си. Учениците се зарадваха, като видяха Господа. „Както Ме прати Отец, тъй и Аз ви пращам.“ И като каза това, духна и им каза: „Приемете Духа Светаго.“', f: 'Учениците се радват.' } }
  ], () => { api.engine.setPlayer(UX + 5, UZ + 1.4, Math.PI / 2); APOS.forEach(([id]) => { api.npc(id).pose = 'sit'; }); api.toast('Тома не е с тях. Седни на трапезата.'); });
}

function week(api) {
  api.cine([{ fade: true, cam: [UX + 5, 2.2, UZ + 3.5], look: [UX - 4, 1, UZ], dur: 7, do: a => { a.set('week'); a.update(); a.npc('thomas').pose = 'sit'; },
    text: { k: 'Осем дни по-късно учениците пак са заедно. Този път Тома е с тях. Той не повярва на думите им.', t: 'Учениците казват на Тома: „Видяхме Господа!“ А той отговаря: „Ако не видя на ръцете Му раните от гвоздеите, няма да повярвам.“ След осем дни те пак са вътре, и Тома с тях.', f: 'Осем дни по-късно. Тома е там.' } }], () => {});
}

function ascend(api) {
  api.cine([
    { fade: true, cam: [EX - 10, 3, EZ + 30], look: [EX - 4, 2, EZ + 20], dur: 8, music: 'angels',
      text: { k: 'Четиридесет дни Исус се явявал на учениците и им говорил за Божието царство. Сега ги извежда на Елеонския хълм.', t: 'Четиридесет дни след страданието Си Исус се явява на учениците и им говори за Царството Божие. Сега ги извежда навън, към Витания, на Елеонския хълм.', f: '40 дни по-късно, на Елеонския хълм.' } },
    { cam: [EX - 7, 1.8, EZ + 24], look: [EX - 4, 2, EZ + 20], dur: 10, name: 'Исус', text: '„Идете, научете всички народи, като ги кръщавате в името на Отца и Сина и Светия Дух.“', quote: 'MAT.28.20' },
    { cam: [EX - 4, 1.7, EZ + 20], to: [EX - 4, 30, EZ + 22], look: [EX - 4, 1, EZ + 24], lookTo: [EX - 4, 0, EZ + 22], dur: 9, sfx: 'heaven',
      do: a => APOS.forEach(([id]) => { a.npc(id).pose = 'praise'; }),
      text: { k: 'И като ги благославял, се отделил от тях и се възнесъл на небето. Облак Го скрил от очите им.', t: 'Докато ги благославя, Той се отделя от тях и се възнася на небето. Облак Го скрива от погледа им. А те се връщат в Йерусалим с голяма радост.', f: 'Исус се възнася на небето.' } },
    { fade: true, cam: [0, 40, 120], to: [0, 60, 160], look: [0, 0, -20], dur: 10, music: 'holy',
      text: { k: 'Учениците се върнали в Йерусалим с голяма радост. Оттам разказали на целия свят: Той възкръсна!', t: 'Учениците се връщат в Йерусалим с голяма радост. От този град вестта тръгва по целия свят: Христос възкръсна!', f: 'Христос възкръсна!' } }
  ], () => api.finish());
}
