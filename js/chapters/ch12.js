// ГЛАВА 12: Проповедта на планината (Матей 5-7).
import { sfx } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [RX, RZ] = GAL.mount;
const P = { widow: [-52, 50], child: [-64, 49], farmer: [-71, 56], bro: [-55, 61], builder: [-47, 57], lamp: [-66, 62] };
const at = k => [P[k][0], P[k][1] + 1.5];
const MAIN = ['t_widow', 't_child', 't_farmer'];

export default {
  n: 12,
  world: 'galilee',
  title: 'Глава 12 · Проповедта на планината',
  eye: 1.68, hands: HANDS, music: 'holy', amb: 'crowd',
  spawn: { x: -20, z: 50, yaw: Math.PI / 2 },
  next: 'Вечерта Исус казва: „Да минем на отвъдния бряг.“ Над езерото се събират облаци.',

  introCine: [
    { fade: true, title: 'Глава 12', sub: 'Проповедта на планината', cam: [-30, 16, 90], to: [-40, 12, 75], look: [RX, 0, GAL.meadow[1]], dur: 6 },
    { cam: [RX + 12, 4, GAL.meadow[1] + 14], look: [RX, 1, GAL.meadow[1]], dur: 8,
      text: { k: 'От всички градове дошли хора: от Галилея, от Йерусалим, дори отвъд Йордан. Седнали на тревата да слушат Исус.', t: 'Множество народ идва от Галилея, Декапол, Йерусалим, Юдея и отвъд Йордан. Исус се качва на хълма и сяда, а учениците Му се приближават.', f: 'Множество народ. Исус се качва на хълма и сяда.' } }
  ],

  objectives: [
    { text: 'Иди при камъка на хълма и седни', done: f => f.up, at: [RX, RZ + 2.5] },
    { text: f => `Отговори на хората, които питат (${MAIN.filter(k => f[k]).length} от 3)`, done: f => MAIN.every(k => f[k]), show: f => f.up, at: f => at(!f.t_widow ? 'widow' : !f.t_child ? 'child' : 'farmer') },
    { text: 'Завърши проповедта', done: f => f.finished, show: f => MAIN.every(k => f[k]), at: [RX + 1.5, RZ + 2.5] },
    { text: 'По желание: помири двамата скарани братя', skip: ['t_bro'], done: f => f.t_bro, show: f => f.up, at: at('bro') },
    { text: 'По желание: поговори със строителя', skip: ['t_builder'], done: f => f.t_builder, show: f => f.up, at: at('builder') },
    { text: 'По желание: запали светилника и го сложи на светилника', done: f => f.lamp, show: f => f.up, at: at('lamp') }
  ],

  zones: [
    { id: 'up', x: RX, z: RZ + 2.5, r: 3, when: f => !f.up,
      enter: api => api.cine([
        { cam: [RX + 2, 1.3, RZ + 1], look: [RX, 1, GAL.meadow[1] + 10], dur: 6, text: 'Хиляди лица. Деца, старци, рибари, войници, вдовици. Всички чакат.' },
        { cam: [RX - 3, 2, RZ + 10], look: [RX, 1.3, RZ], dur: 9, do: a => { a.flags._jes = true; a.update(); const j = a.npc('jesus'); j.pose = 'sit'; },
          name: 'Исус', text: 'Исус отваря уста и ги учи:', quote: 'MAT.5.3' }
      ], () => { api.flags._jes = false; api.npc('jesus').obj.visible = false; api.set('up'); api.toast('Хората започват да задават въпроси. Отиди при тях.'); }) }
  ],

  spots: [
    { x: P.lamp[0], z: P.lamp[1] + 1.5, model: 'none', label: 'Запали светилника', when: f => f.up && !f.lamp,
      act: api => api.activity('fire', { at: [P.lamp[0], P.lamp[1] + 0.8], y: 0.1, yaw: 0, eye: 0.7 }, () => { api.set('lamp'); api.say([{ name: 'Исус', say: '„Не палят светилник, за да го сложат под шиника, а на светилника, и свети на всички в къщи.“', quote: 'MAT.5.14' }]); }) }
  ],

  npcs: [
    { id: 'widow', name: 'Вдовицата Рут', x: P.widow[0], z: P.widow[1], yaw: Math.PI, look: { kind: 'woman', robe: '#3a3a3a', robe2: '#5a5a5a', head: '#2a2a2a' }, mobile: true, solid: true,
      marker: f => f.up && !f.t_widow, start: f => f.t_widow ? 'done' : 'a',
      nodes: {
        a: { say: 'Учителю, мъжът ми почина. Нямам нищо. Хората казват, че Бог ме е забравил. Как може да съм блажена?',
          choices: [{ t: '„Блажени плачещите, защото те ще се утешат.“', go: 'b' }, { t: '„Блажени кротките, защото те ще наследят земята.“', go: 'b' }] },
        b: { name: 'Исус', say: 'Бог не те е забравил. Царството Му е отворено най-вече за тези, които знаят, че имат нужда от Него.', set: 't_widow', do: api => api.npc('widow').pose = 'pray' },
        done: { say: 'Блажени… Никой не ми е казвал такава дума.' }
      } },
    { id: 'child', name: 'Малката Мириам', x: P.child[0], z: P.child[1], yaw: Math.PI, look: { kind: 'child', robe: '#c7952f', robe2: '#a8432f', head: '#e9dfc8' }, mobile: true,
      marker: f => f.up && !f.t_child, start: f => f.t_child ? 'done' : 'a',
      nodes: {
        a: { say: 'Учителю, как да се моля? Аз не знам дългите молитви като свещениците.',
          choices: [{ t: '„Когато се молите, не говорете излишно. Молете се така:“', go: 'b' }] },
        b: { name: 'Исус', say: 'Исус учи всички да се молят:', quote: 'MAT.6.9', next: 'c' },
        c: { say: '„…хляба наш насъщен дай ни днес; и прости нам дълговете ни, както и ние прощаваме на длъжниците си…“ Ще я казвам всяка вечер!', set: 't_child', do: api => api.npc('child').pose = 'pray' },
        done: { say: 'Отче наш, Който си на небесата…' }
      } },
    { id: 'farmer', name: 'Земеделецът Ави', x: P.farmer[0], z: P.farmer[1], yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#8a6a45', robe2: '#6b5541' }, mobile: true, solid: true,
      marker: f => f.up && !f.t_farmer, start: f => f.t_farmer ? 'done' : 'a',
      nodes: {
        a: { say: 'Тази година няма дъжд. Не спя нощем: какво ще ядат децата ми? Какво ще обличат?',
          choices: [{ t: 'Погледни птиците над езерото', go: 'b' }] },
        b: { name: 'Исус', say: 'Исус посочва ято птици, което се вие над тревата и лилиите:', quote: 'MAT.6.26', next: 'c', do: () => sfx('dove') },
        c: { name: 'Исус', say: 'Не се грижете за утрешния ден. Отец ви знае от какво имате нужда.', quote: 'MAT.6.33', set: 't_farmer' },
        done: { say: 'Птиците… Те не сеят, а Бог ги храни. Ще се опитам да се доверя.' }
      } },
    { id: 'bro', name: 'Братята Симеон и Леви', x: P.bro[0], z: P.bro[1], yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#5a6b8a', robe2: '#8a6a45' }, mobile: true, solid: true,
      marker: f => f.up && !f.t_bro, start: f => f.t_bro ? 'done' : 'a',
      nodes: {
        a: { say: 'Той ми взе нивата при делбата! Не съм му говорил от година! И сега седи до мен…',
          choices: [{ t: '„Иди първо се помири с брат си, и тогава дойди и принеси дара си.“', go: 'b' }, { t: '„Обичайте враговете си, благославяйте ония, които ви кълнат.“', go: 'b' }] },
        b: { name: 'Исус', say: 'Исус слага ръце на раменете на двамата братя.', quote: 'MAT.5.9', next: 'c' },
        c: { say: 'Братко… прости ми. Нивата не струва колкото една година без тебе.', set: 't_bro', do: api => api.reward({ id: 'bro12' }) },
        done: { say: 'Днес ще вечеряме заедно, за пръв път от година.' }
      } },
    { id: 'builder', name: 'Строителят Йоав', x: P.builder[0], z: P.builder[1], yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#6a5a4a', robe2: '#9a8a6a' }, mobile: true, solid: true,
      marker: f => f.up && !f.t_builder, start: f => f.t_builder ? 'done' : 'a',
      nodes: {
        a: { say: 'Аз строя къщи. Хубави думи казваш, Учителю, но думите са като пясък. Какво остава?',
          choices: [{ t: 'Разкажи му за двете къщи', go: 'b' }] },
        b: { name: 'Исус', say: '„Падна дъжд, придойдоха реки, духнаха ветрове и нападнаха на тая къща, и тя не падна, защото беше основана на камък.“', quote: 'MAT.7.24', next: 'c' },
        c: { name: 'Исус', say: 'А правилото е просто:', quote: 'MAT.7.12', set: 't_builder' },
        done: { say: 'Да слушам и да изпълнявам. Тогава къщата стои.' }
      } },
    { id: 'peter', name: 'Петър', x: RX + 2, z: RZ + 3, yaw: 0, look: LOOK.peter, mobile: true, solid: true,
      marker: f => MAIN.every(k => f[k]) && !f.finished, start: f => MAIN.every(k => f[k]) ? 'end' : 'a',
      nodes: {
        a: { say: 'Учителю, никога не съм виждал толкова народ. Слушат Те като омагьосани.' },
        end: { say: { k: 'Хората казват, че никой не е говорил като Тебе. Слънцето залязва. Да слизаме към езерото?', t: 'Народът се чуди на учението Ти, защото ги учиш като имащ власт. Слънцето залязва, Учителю.', f: 'Народът се чуди на учението Ти.' },
          choices: [{ t: 'Благослови народа и слез към езерото', action: 'finish' }] }
      } },
    { id: 'jesus', name: 'Исус', x: RX, z: RZ + 0.2, yaw: 0, hidden: f => !f._jes, mute: true, mobile: true, look: LOOK.jesus }
  ],

  setup(api) {
    crowd(api, { x: GAL.meadow[0], z: GAL.meadow[1] + 3, n: 46, r1: 5, r2: 22, face: [RX, RZ], arc: [-1.3, 1.3], poses: ['sit', 'sit', 'sit', 'kneel', null], seed: 12 });
    for (const k of ['widow', 'child', 'farmer', 'bro', 'builder']) api.npc(k).pose = 'sit';
    api.addNPC({ x: P.bro[0] + 0.9, z: P.bro[1] + 0.2, yaw: Math.PI, mute: true, solid: true, look: { kind: 'man', beard: true, robe: '#8a6a45', robe2: '#5a6b8a' } }).pose = 'sit';
    // светилник на поставка
    const T = api.THREE; const st = new T.Mesh(new T.CylinderGeometry(0.06, 0.12, 1.2, 8), new T.MeshStandardMaterial({ color: '#8a6a2a' })); st.position.set(P.lamp[0], 0.6, P.lamp[1]); api.scene.add(st);
  },

  quiz: [
    { q: 'Какво значи „блажени“?', a: ['Нещастни', 'Истински щастливи', 'Богати'], ok: 1, why: 'Блажени са тези, които Бог прави щастливи, дори когато светът мисли обратното.' },
    { q: 'Как започва молитвата, на която Исус учи?', a: ['„Отче наш“', '„Царю мой“', '„Господи помилуй“'], ok: 0, why: 'Матей 6:9.' },
    { q: 'Кого показва Исус, когато учи да не се тревожим?', a: ['Рибите', 'Птиците небесни', 'Лъвовете'], ok: 1, why: 'Матей 6:26.' },
    { q: 'На какво е построил къщата си мъдрият човек?', a: ['На пясък', 'На камък', 'На вода'], ok: 1, why: 'Матей 7:24.' }
  ]
};
