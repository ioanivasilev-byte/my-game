// ПРОЛОГ: Рождество. Филмова сцена във Витлеем: пътят, „няма място“, оборът,
// овчарите и ангелите, мъдреците, бягството в Египет.
import { BETH } from '../world/bethlehem.js';
import { makeBaby, mat } from '../models.js';

const [SX, SZ] = BETH.stable, [MX, MZ] = BETH.manger, [FX, FZ] = BETH.field, [HX, HZ] = BETH.house, [IX, IZ] = BETH.inn;
const STAR = [SX + 10, 95, SZ - 40];

const MARY = { kind: 'woman', robe: '#3d5a8a', robe2: '#e9e2d0', head: '#3d5a8a', skin: '#c99668' };
const JOSEPH = { kind: 'man', beard: true, robe: '#8a6a45', robe2: '#6d5234', head: '#c9b48a', skin: '#b07f55' };
const SHEP = [
  { kind: 'man', beard: true, old: true, robe: '#6b5541', head: '#d9cdb2' },
  { kind: 'man', beard: true, robe: '#8a7a5a', head: '#a89a7a' },
  { kind: 'child', robe: '#7a6448', head: '#c9b48a' }
];
const MAGI = [
  { kind: 'man', beard: true, old: true, robe: '#6a2f7e', robe2: '#e2b547', head: '#e2b547', skin: '#d6a57c' },
  { kind: 'man', beard: true, robe: '#8a1f2a', robe2: '#2f6f8f', head: '#f4f1ea', skin: '#8d6040' },
  { kind: 'man', beard: true, robe: '#2f6a4a', robe2: '#c7952f', head: '#c7952f', skin: '#b07f55' }
];

// помощни: коленичи / изправи (снижаване в земята изглежда като коленичене отдалеч)
const kneel = (n, on = true) => { n.obj.position.y = on ? -0.5 : 0; n.kneel = on; };
const put = (api, id, x, z, yaw) => { api.place(id, x, z, yaw); const n = api.npc(id); n.obj.visible = true; return n; };
const face = (x1, z1, x2, z2) => Math.atan2(x2 - x1, z2 - z1);

export default {
  n: 0,
  world: 'bethlehem',
  title: 'Пролог · Рождество',
  wanderers: false,
  life: false,
  objectives: [],
  next: 'Детето Исус ще расте в Назарет. Сега ти ще живееш Неговия живот.',

  npcs: [
    { id: 'mary', x: 1, z: 74, yaw: Math.PI, mute: true, mobile: true, look: MARY },
    { id: 'joseph', x: -0.8, z: 73, yaw: Math.PI, mute: true, mobile: true, look: JOSEPH },
    { id: 'inn', x: IX - 1.9, z: IZ, yaw: -Math.PI / 2, mute: true, mobile: true, look: { kind: 'man', beard: true, robe: '#a8432f', head: '#e9dfc8' } },
    ...SHEP.map((look, i) => ({ id: 'sh' + i, x: FX - 6 + i * 1.6, z: FZ - 1 + (i % 2), yaw: Math.PI, mute: true, mobile: true, look })),
    ...MAGI.map((look, i) => ({ id: 'mg' + i, x: HX - 5, z: HZ + 3 - i * 2, yaw: -Math.PI / 2, mute: true, mobile: true, look }))
  ],

  setup(api) {
    const R = api.world.refs;
    for (const id of ['mg0', 'mg1', 'mg2']) api.npc(id).obj.visible = false;
    // донката върви до Йосиф
    api.engine.updaters.push(() => {
      const j = api.npc('joseph');
      if (!R.travelDonkey.visible || !j) return;
      const o = j.obj;
      R.travelDonkey.position.set(o.position.x + Math.cos(o.rotation.y) * 1.0, 0, o.position.z - Math.sin(o.rotation.y) * 1.0);
      R.travelDonkey.rotation.y = o.rotation.y + Math.PI;
    });
    R.travelDonkey.visible = true;
  },

  film: [
    { fade: true, title: 'Пътят', sub: 'Животът на Исус: от яслите до празния гроб', cam: [34, 26, 100], to: [26, 20, 84], look: [-10, 40, -20], dur: 6 },
    { cam: [22, 14, 80], to: [10, 8, 74], look: STAR, lookTo: [-6, 22, 0], dur: 8,
      text: { k: 'Много отдавна, повече от две хиляди години назад, хората чакали едно обещание от Бог.', t: 'Векове наред пророците на Израил обещавали, че Бог ще изпрати Спасител, Месия. Народът чакал.', f: 'Векове наред пророците обещавали, че Бог ще изпрати Спасител. Народът чакал.' },
      quote: 'ISA.9.2' },
    { cam: [6, 2.2, 62], to: [3, 2, 58], look: [0, 1.2, 72], dur: 9,
      do: api => { api.moveNPC('mary', [[1, 52], [1.5, 30], [1.5, 16]], null, 1.0); api.moveNPC('joseph', [[-0.8, 51], [-0.6, 30], [-0.5, 16]], null, 1.0); },
      text: { k: 'В малкото село Назарет живеела девойка на име Мария. Един ден ангел Гавриил ѝ казал:', t: 'В Назарет, в Галилея, живеела девойка на име Мария, сгодена за дърводелеца Йосиф. Ангел Гавриил ѝ донесъл неочаквана вест:', f: 'В Назарет живеела Мария, сгодена за дърводелеца Йосиф. Ангел Гавриил ѝ донесъл вест:' },
      quote: 'LUK.1.31' },
    { cam: [-5, 2.4, 50], to: [-4, 2.6, 40], look: [0, 1.3, 46], lookTo: [0, 1.3, 30], dur: 9,
      text: { k: 'Така се сбъднало казаното от пророка много години по-рано:', t: 'Мария се съгласила: „Да ми бъде според думата ти.“ Матей пише, че така се сбъдва казаното от пророк Исая:', f: 'Мария отговорила: „Да ми бъде според думата ти.“ Така се сбъдва казаното от пророк Исая:' },
      quote: 'ISA.7.14' },
    { cam: [5, 3, 34], to: [5, 2.6, 26], look: [0, 1.5, 18], dur: 9,
      text: { k: 'Римският император Август заповядал всички да се запишат в родния си град. Йосиф бил от рода на цар Давид, затова с Мария тръгнали за Витлеем, града на Давид.', t: 'Император Август разпоредил преброяване. Всеки трябвало да се запише в града на рода си. Йосиф бил от дома на Давид, затова тръгнал с бременната Мария от Назарет до Витлеем: около 150 км пеша.', f: 'Император Август разпоредил преброяване. Йосиф, от рода на Давид, тръгнал с Мария към Витлеем: около 150 км пеша.' } },
    { cam: [2.2, 1.9, 14.5], to: [2.8, 1.8, 12.5], look: [IX - 1.9, 1.5, IZ], dur: 7,
      do: api => { api.moveNPC('joseph', [[IX - 4.4, IZ + 0.6]], n => { api.npc('joseph').obj.rotation.y = Math.PI / 2; }, 1.4); api.moveNPC('mary', [[IX - 5.6, IZ + 2.4]], null, 1.2); },
      name: 'Стопанинът', text: 'Съжалявам, няма място! Целият град е пълен с хора за преброяването. Може би в обора отзад, при животните…' },
    { cam: [-2, 4, 38], to: [-6, 3, 34], look: [SX, 1.5, SZ], dur: 9,
      do: api => {
        api.moveNPC('joseph', [[0, 18], [-2, 28], [SX + 1, SZ + 5], [SX + 1.3, SZ + 1]], null, 1.6);
        api.moveNPC('mary', [[0.5, 19], [-1, 29], [SX - 0.5, SZ + 5.5], [SX - 1.2, SZ + 1.2]], null, 1.5);
      },
      text: { k: 'Нямало място за тях в странноприемницата. Затова отишли в обора, където спели животните.', t: 'Витлеем бил препълнен. Единственото място за Мария и Йосиф бил оборът: постройката, където държали животните. Там, при вола и магарето, в сламата.', f: 'Витлеем бил препълнен. Единственото място останал оборът, при животните.' } },
    { fade: true, cam: [SX, 1.5, SZ + 5.5], to: [SX - 0.3, 1.25, SZ + 2.6], look: [MX, 0.6, MZ], dur: 10,
      do: api => {
        const R = api.world.refs;
        R.travelDonkey.visible = false; R.baby.visible = true; R.babyGlow.visible = true;
        kneel(put(api, 'mary', MX - 1.0, MZ + 0.9, face(MX - 1, MZ + 0.9, MX, MZ)));
        put(api, 'joseph', MX + 1.4, MZ + 1.3, face(MX + 1.4, MZ + 1.3, MX, MZ));
      },
      text: { k: 'И в онази нощ, в обора, се родил Исус, Синът на Бог.', t: 'И там, в обора, в онази тиха нощ, се родил Исус: Синът на Бога, станал човек. Не в дворец, а в обор.', f: 'И там, в обора, се родил Исус: Синът на Бога, станал човек.' },
      quote: 'LUK.2.7' },
    { cam: [MX + 0.6, 1.0, MZ + 1.5], to: [MX + 0.2, 0.95, MZ + 1.0], look: [MX, 0.7, MZ], dur: 8,
      text: { k: 'Пророкът бил казал, че това дете ще бъде Цар на мира.', t: 'Пророк Исая го беше казал седемстотин години по-рано:', f: 'Исая го беше казал векове по-рано:' },
      quote: 'ISA.9.6' },
    { fade: true, cam: [FX + 8, 2.4, FZ + 10], to: [FX + 4, 2, FZ + 6], look: [FX - 4, 1, FZ - 3], dur: 8,
      text: { k: 'Наблизо, в полето, овчари пазели овцете си през нощта.', t: 'В полето край Витлеем овчари пазели стадата си през нощта. Овчарите били прости хора, които мнозина гледали отвисоко.', f: 'В полето край Витлеем овчари пазели стадата си през нощта.' } },
    { cam: [FX + 2, 1.4, FZ + 4], to: [FX + 1, 1.2, FZ + 3], look: [FX - 3, 3.6, FZ - 8], dur: 10,
      do: api => {
        const R = api.world.refs; R.angel.visible = true; R.angelLight.intensity = 8;
        for (let i = 0; i < 3; i++) { const n = api.npc('sh' + i); n.obj.rotation.y = Math.PI; }
      },
      name: 'Ангел Господен', text: { k: 'Изведнъж ангел се явил пред тях и всичко засияло. Овчарите много се изплашили. Но ангелът казал:', t: 'Ангел Господен застанал пред тях и Божията слава ги осияла. Овчарите се изплашили. А ангелът казал:', f: 'Ангел застанал пред тях и Божията слава ги осияла. Ангелът казал:' },
      quote: 'LUK.2.10-11' },
    { cam: [FX + 1, 1.2, FZ + 3], to: [FX + 1, 1.2, FZ + 3], look: [FX - 3, 3.6, FZ - 8], lookTo: [FX - 4, 30, FZ - 40], dur: 9,
      do: api => { api.world.refs.host.visible = true; },
      text: { k: 'И изведнъж много, много ангели запели в небето:', t: 'И внезапно с ангела се явило многобройно небесно войнство, което славело Бога:', f: 'И с ангела се явило многобройно небесно войнство, което пеело:' },
      quote: 'LUK.2.14' },
    { fade: true, cam: [MX - 0.4, 1.9, MZ - 0.9], to: [MX - 0.4, 1.7, MZ - 0.6], look: [SX, 1.1, SZ + 4.5], dur: 9,
      do: api => {
        const R = api.world.refs; R.angel.visible = false; R.host.visible = false; R.angelLight.intensity = 0;
        [[SX - 1.6, SZ + 3.4], [SX + 0.2, SZ + 3.9], [SX + 1.9, SZ + 3.3]].forEach(([x, z], i) => kneel(put(api, 'sh' + i, x, z, face(x, z, MX, MZ)), i !== 1));
      },
      text: { k: 'Овчарите побързали и намерили Мария, Йосиф и Бебето, легнало в яслите. После разказали на всички какво са видели, и всички се чудели.', t: 'Овчарите побързали към Витлеем и намерили Мария, Йосиф и Младенеца, легнал в яслите. После разказали на всички какво им било казано. „А Мария пазеше всички тия думи и ги слагаше в сърцето си“ (Лука 2:19).', f: 'Овчарите побързали и намерили Мария, Йосиф и Младенеца в яслите. После разказали на всички. А Мария пазела всичко в сърцето си (Лука 2:19).' } },
    { fade: true, cam: [HX - 18, 5, HZ + 16], to: [HX - 12, 3, HZ + 9], look: [HX, 2, HZ], dur: 9,
      do: api => {
        const R = api.world.refs;
        R.baby.visible = false; R.babyGlow.visible = false; R.star.visible = false; R.starHouse.visible = true; R.magi.visible = true;
        for (let i = 0; i < 3; i++) put(api, 'sh' + i, FX - 6 + i * 1.6, FZ, Math.PI);
        for (let i = 0; i < 3; i++) kneel(api.npc('sh' + i), false);
        const m = put(api, 'mary', HX - 1.4, HZ + 0.6, -Math.PI / 2); kneel(m, false);
        if (!m.obj.userData.baby) { const b = makeBaby(); b.position.set(0.05, 1.22, 0.3); b.rotation.y = 0.3; m.obj.add(b); m.obj.userData.baby = b; }
        put(api, 'joseph', HX - 1.2, HZ - 1.4, -Math.PI / 2);
        for (let i = 0; i < 3; i++) put(api, 'mg' + i, HX - 9, HZ + 4 - i * 2, Math.PI / 2);
        api.moveNPC('mg0', [[HX - 4.2, HZ + 1.6]], null, 1.1); api.moveNPC('mg1', [[HX - 4.4, HZ]], null, 1.1); api.moveNPC('mg2', [[HX - 4.2, HZ - 1.6]], null, 1.1);
      },
      text: { k: 'По-късно отдалеч, от Изток, дошли мъдреци. Те видели нова звезда в небето и тръгнали да търсят новородения Цар. Цар Ирод ги изпратил във Витлеем, защото така пишело в Писанието:', t: 'По-късно (може би месеци след това) в Йерусалим пристигнали мъдреци (влъхви) от Изток: „Къде е роденият Цар на юдеите? Видяхме Неговата звезда.“ Цар Ирод се смутил и попитал книжниците къде трябва да се роди Христос. Те отговорили с думите на пророк Михей:', f: 'По-късно от Изток дошли мъдреци: „Къде е роденият Цар на юдеите?“ Книжниците отговорили на цар Ирод с думите на пророк Михей:' },
      quote: 'MIC.5.2' },
    { cam: [HX - 6.5, 1.7, HZ + 3.5], to: [HX - 6, 1.5, HZ + 2], look: [HX - 1.4, 1.2, HZ + 0.3], dur: 10,
      do: api => {
        for (let i = 0; i < 3; i++) { const n = api.npc('mg' + i); n.script = null; n.obj.position.set(HX - 4.2, 0, HZ + 1.6 - i * 1.6); n.obj.rotation.y = Math.PI / 2; kneel(n, true); }
        if (!api.world.refs.gifts) {
          const g = new api.THREE.Group();
          [['#e2b547', 0], ['#b0683a', 0.7], ['#7a4a7e', -0.7]].forEach(([c, dz]) => { const b = new api.THREE.Mesh(new api.THREE.BoxGeometry(0.4, 0.3, 0.4), mat(c, { emissive: c, emissiveIntensity: 0.25 })); b.position.set(0, 0.15, dz); g.add(b); });
          g.position.set(HX - 2.8, 0, HZ + 0.4); api.scene.add(g); api.world.refs.gifts = g;
        }
      },
      text: { k: 'Звездата спряла над къщата, където било Детето. Мъдреците много се зарадвали.', t: 'Звездата вървяла пред тях и спряла над мястото, където беше Детето. Матей пише „в къщата“: семейството вече не е в обора.', f: 'Звездата спряла над къщата, където беше Детето. Мъдреците се зарадвали много.' },
      quote: 'MAT.2.11' },
    { fade: true, cam: [HX - 8, 2.4, HZ - 0.5], to: [HX - 7, 2.0, HZ - 1], look: [HX - 2.6, 0.6, HZ - 2.2], dur: 9,
      do: api => {
        const R = api.world.refs;
        R.magi.visible = false; if (R.gifts) R.gifts.visible = false;
        for (let i = 0; i < 3; i++) api.npc('mg' + i).obj.visible = false;
        api.npc('mary').obj.visible = false;
        const j = put(api, 'joseph', HX - 2.4, HZ - 2.4, 0); j.obj.rotation.x = -Math.PI / 2; j.obj.position.y = 0.25;
        R.angel.visible = true; R.angel.position.set(HX - 3.4, 1.4, HZ - 1); R.angel.rotation.y = Math.PI * 0.8; R.angelLight.position.set(HX - 3.4, 3, HZ - 2); R.angelLight.intensity = 5;
      },
      text: { k: 'Но злият цар Ирод искал да навреди на Детето. През нощта ангел казал на Йосиф насън: „Стани, вземи Детето и майка Му и бягай в Египет!“', t: 'Ирод не искал да се поклони, а да убие Детето. Ангел Господен се явил на Йосиф насън: „Стани, вземи Младенеца и майка Му и бягай в Египет.“', f: 'Ирод замислил да погуби Детето. Ангел се явил на Йосиф насън: „Стани и бягай в Египет!“' },
      quote: 'MAT.2.14' },
    { cam: [-1, 2.6, 6], to: [-13, 2.6, 6], look: [-6, 1.2, 0], lookTo: [-21, 1.2, 0], dur: 10,
      do: api => {
        const R = api.world.refs;
        R.angel.visible = false; R.angelLight.intensity = 0;
        const j = put(api, 'joseph', -6, 0.6, -Math.PI / 2); j.obj.rotation.x = 0; j.obj.position.y = 0;
        put(api, 'mary', -4.6, -0.6, -Math.PI / 2);
        R.travelDonkey.visible = true;
        api.moveNPC('joseph', [[-60, 0.6]], null, 1.5); api.moveNPC('mary', [[-58.6, -0.6]], null, 1.5);
      },
      text: { k: 'Йосиф станал още същата нощ и отвел семейството в Египет. А когато Ирод умрял, те се върнали и заживели в малкото село Назарет.', t: 'Още същата нощ семейството тръгнало на юг, към Египет. Когато Ирод умрял, ангел отново казал на Йосиф да се върне. Те се заселили в Назарет, в Галилея. Там Исус ще расте.', f: 'Още същата нощ семейството тръгнало към Египет. След смъртта на Ирод се върнали и се заселили в Назарет.' } },
    { fade: true, cam: [0, 30, 60], look: STAR, dur: 6, title: 'Глава 1', sub: 'Детето от Назарет. Сега ти си Исус.' }
  ],

  quiz: []
};
