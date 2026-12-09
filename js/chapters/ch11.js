// ГЛАВА 11: Капернаум: изцеленията (Марк 1:21-45; 2:1-17).
import { sfx } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [SX, SZ] = GAL.syn, [PX, PZ] = GAL.peter, [BX, BZ] = GAL.booth;
const BED = [PX + 3.6, PZ - 2.6];
const DOOR = [PX - 2.5, PZ + 5.5];
const SICK = [[PX - 6, PZ + 7], [PX + 2, PZ + 8]];
const LEPER = [-4, 40];

export default {
  n: 11,
  world: 'galilee',
  title: 'Глава 11 · Капернаум: изцеленията',
  eye: 1.68, hands: HANDS, music: 'day', amb: 'sea',
  spawn: { x: 2, z: 30, yaw: -0.6 },
  next: 'Тълпите растат. Исус ще се изкачи на хълма над езерото и ще проговори на всички.',

  introCine: [
    { fade: true, title: 'Глава 11', sub: 'Капернаум: изцеленията', cam: [70, 20, 40], to: [56, 14, 30], look: [30, 1, 10], dur: 6 },
    { cam: [SX + 6, 3, SZ + 16], look: [SX, 3, SZ], dur: 8,
      text: { k: 'Исус живее в Капернаум, в къщата на Петър. В събота Той отива в синагогата да учи хората.', t: 'Капернаум става „Неговият град“. В събота Исус влиза в синагогата и учи. Хората се удивляват, защото учи като имащ власт, а не като книжниците.', f: 'Капернаум, „Неговият град“. Събота.' } }
  ],

  objectives: [
    { text: 'Поучавай в синагогата', done: f => f.taught, at: [SX, SZ + 3] },
    { text: 'Иди в къщата на Петър', done: f => f.home, show: f => f.taught, at: [DOOR[0], DOOR[1] - 1] },
    { text: 'Изцели тъщата на Петър', done: f => f.mil, show: f => f.home, at: [BED[0] - 1.3, BED[1] + 0.3] },
    { text: 'Поучавай хората, събрани в къщата', done: f => f.paralytic, show: f => f.mil, at: [PX - 1, PZ + 1] },
    { text: 'Иди при митницата на брега', done: f => f.levi, show: f => f.paralytic, at: [BX, BZ + 2] },
    { text: 'Отговори на фарисеите на трапезата у Левий', done: f => f.finished, show: f => f.levi, at: [BX + 3, BZ + 5] },
    { text: f => `По желание: изцели болните пред вратата (${(f.s0 ? 1 : 0) + (f.s1 ? 1 : 0)} от 2)`, skip: ['s0', 's1'], done: f => f.s0 && f.s1, show: f => f.mil, at: f => !f.s0 ? [SICK[0][0], SICK[0][1] + 1.3] : [SICK[1][0], SICK[1][1] + 1.3] },
    { text: 'По желание: чуй молбата на прокажения край пътя', done: f => f.leper, show: f => f.taught, at: [LEPER[0], LEPER[1] + 1.5] }
  ],

  zones: [
    { id: 'syn', x: SX, z: SZ + 3, r: 3, when: f => !f.taught, enter: api => synagogue(api) },
    { id: 'home', x: DOOR[0], z: DOOR[1] - 1, r: 2.2, when: f => f.taught && !f.home,
      enter: api => api.say([{ name: 'Петър', say: 'Учителю, тъща ми лежи с треска. Цяла нощ гори. Моля Те, виж я!' }], () => api.set('home')) },
    { id: 'para', x: PX - 1, z: PZ + 1, r: 2.2, when: f => f.mil && !f.paralytic, enter: api => paralytic(api) }
  ],

  spots: [
    { x: BED[0] - 1.3, z: BED[1] + 0.3, model: 'none', label: 'Хвани я за ръка', when: f => f.home && !f.mil,
      act: api => api.activity('heal', { at: [BED[0], BED[1] + 0.2], y: 0.55, yaw: Math.PI / 2, eye: 0.8 }, () => {
        const m = api.npc('mil'); m.down = false; m.pose = 'work'; api.place('mil', BED[0] - 1, BED[1] - 1, 0);
        api.say([{ name: 'Разказвач', style: 'narr', quote: 'MRK.1.31', say: 'Исус я хваща за ръка и я изправя.' },
          { name: 'Тъщата на Петър', voice: 'woman', say: 'Огънят изчезна! Чувствам се като млада! Седнете, ще ви приготвя да ядете!' },
          { name: 'Разказвач', style: 'narr', say: 'Привечер, след залез, когато съботата свършва, целият град се събира пред вратата. Носят болни и страдащи.' }], () => { api.set('mil'); api.fact('capernaum'); });
      }) },
    ...SICK.map(([x, z], i) => ({ x, z: z + 1.3, model: 'none', label: 'Положи ръце върху болния', when: f => f.mil && !f['s' + i],
      act: api => api.activity('heal', { at: [x, z + 0.2], y: 0.55, yaw: 0, eye: 0.8 }, () => { api.set('s' + i); const n = api.npc('sick' + i); n.down = false; n.pose = 'praise'; api.reward({ id: 'sick11_' + i }); }) }))
  ],

  npcs: [
    { id: 'peter', name: 'Петър', x: SX - 3, z: SZ + 16, yaw: 0, look: LOOK.peter, mobile: true, start: f => 'a',
      nodes: { a: { say: f => f.mil ? 'Целият град е пред вратата ми! Никога не съм виждал такова нещо.' : 'Учителю, след синагогата ела у нас. Жена ми ще приготви обяд.' } } },
    { id: 'andrew', name: 'Андрей', x: SX - 5, z: SZ + 16, yaw: 0, look: LOOK.andrew, mobile: true, start: () => 'a', nodes: { a: { say: 'В синагогата всички говорят за Тебе.' } } },
    { id: 'mil', name: 'Тъщата на Петър', x: BED[0], z: BED[1], yaw: Math.PI / 2, look: { kind: 'woman', robe: '#7a5a3a', robe2: '#c9b48a', head: '#d9cdb2' }, mobile: true,
      start: f => 'a', nodes: { a: { say: f => f.mil ? 'Ял ли си, Учителю? Има риба и хляб.' : 'Горещо ми е… Всичко ме боли…' } } },
    ...SICK.map(([x, z], i) => ({ id: 'sick' + i, name: i ? 'Слепият Йоаким' : 'Болното момче', x, z, yaw: 0, mobile: true,
      look: i ? { kind: 'man', beard: true, old: true, robe: '#6b5541', robe2: '#8a7a62' } : { kind: 'child', robe: '#8a7a62' },
      hidden: f => !f.mil, start: f => 'a', nodes: { a: { say: f => f['s' + i] ? 'Слава на Бога! Слава на Бога!' : i ? 'Не виждам нищо от години… Но чувам гласа Ти.' : 'Мама казва, че Ти можеш да ми помогнеш…' } } })),
    { id: 'leper', name: 'Прокаженият', x: LEPER[0], z: LEPER[1], yaw: 0, look: { kind: 'man', beard: true, robe: '#a89a80', robe2: '#8a7a62', head: '#8a7a62' }, mobile: true,
      marker: f => f.taught && !f.leper, start: f => f.leper ? 'done' : 'a',
      nodes: {
        a: { say: { k: '(Той вика отдалеч) Не се приближавай! Болен съм от проказа… Но ако искаш, можеш да ме очистиш!', t: '„Нечист! Нечист!“ Така трябва да викам. Никой не ме е докосвал от години. Ако искаш, можеш да ме очистиш.', f: '„Ако искаш, можеш да ме очистиш.“' },
          choices: [{ t: 'Докосни го: „Искам, очисти се!“', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', quote: 'MRK.1.41', say: 'Исус протяга ръка и го докосва. Веднага проказата изчезва.', set: 'leper', do: api => { api.npc('leper').pose = 'praise'; api.reward({ id: 'leper11' }); } },
        done: { say: 'Ръката Ти ме докосна… Отивам при свещеника, както е по Закона!' }
      } },
    { id: 'levi', name: 'Левий (Матей)', x: BX, z: BZ - 1, yaw: 0, look: LOOK.matthew, mobile: true, solid: true,
      marker: f => f.paralytic && !f.levi, start: f => f.levi ? 'feast' : 'a',
      nodes: {
        a: { say: 'Данък за рибата, данък за пътя, данък за моста… Всеки минава оттук и всеки ме мрази. Какво искаш, Учителю?',
          choices: [{ t: '„Върви след Мене.“', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', quote: 'MRK.2.14', say: 'Левий оставя монетите на масата.', set: 'levi', do: api => { api.flags._feast = true; api.update(); } },
        feast: { say: 'Поканих всички приятели митари на трапеза в Твоя чест! Ела, Учителю!' }
      } },
    { id: 'phar', name: 'Книжник от фарисеите', x: BX + 3, z: BZ + 6.5, yaw: Math.PI, look: LOOK.pharisee, mobile: true, solid: true,
      hidden: f => !f._feast && !f.levi,
      marker: f => f.levi && !f.finished, start: f => 'a',
      nodes: {
        a: { say: 'Защо вашият Учител яде и пие с митари и грешници?', choices: [{ t: '„Не здравите имат нужда от лекар, а болните.“', go: 'b' }] },
        b: { name: 'Исус', quote: 'MRK.2.17', say: 'Исус гледа митарите около трапезата:',
          choices: [{ t: 'Седни на трапезата с Левий и приятелите му', action: 'finish' }] }
      } }
  ],

  setup(api) {
    const m = api.npc('mil'); m.down = true; m.downY = 0.34;
    SICK.forEach((_, i) => { const n = api.npc('sick' + i); if (!api.flags['s' + i]) { n.down = !!i; n.pose = i ? null : 'sit'; } });
    if (api.flags.mil) { m.down = false; api.place('mil', BED[0] - 1, BED[1] - 1, 0); }
    api.npc('leper').pose = 'kneel';
    api.npc('levi').pose = 'sit';
    crowd(api, { x: PX - 2, z: PZ + 10, n: 14, r1: 2, r2: 6, face: [DOOR[0], DOOR[1]], arc: [-2, 2], poses: [null, null, 'kneel'], seed: 11 });
    // трапезата у Левий
    const T = api.THREE; const tb = new T.Mesh(new T.BoxGeometry(4, 0.4, 1.2), new T.MeshStandardMaterial({ color: '#7a5232' })); tb.position.set(BX + 3, 0.2, BZ + 4.6); api.scene.add(tb); api.engine.addCollider(BX + 3, BZ + 4.6, 4, 1.2);
    crowd(api, { x: BX + 3, z: BZ + 4.6, n: 6, r1: 1.4, r2: 1.9, face: [BX + 3, BZ + 4.6], poses: ['sit'], seed: 12 });
    // носилката се спуска през покрива
    const bed = api.world.refs.bed;
    api.engine.updaters.push(dt => { if (bed.userData.lower) { bed.position.y = Math.max(0.35, bed.position.y - dt * 0.7); bed.userData.ropes.forEach(r => { r.scale.y = 3.4 - bed.position.y + 0.5; r.position.y = (3.4 - bed.position.y + 0.5) / 2; }); } });
  },
  update(api, dt, t) { if (api.flags.taught) follow(api, ['peter', 'andrew'], t); },

  quiz: [
    { q: 'Как Исус изцелява тъщата на Петър?', a: ['Хваща я за ръка и я изправя', 'Дава ѝ билки', 'Казва ѝ да отиде в Йерусалим'], ok: 0, why: 'Марк 1:31.' },
    { q: 'Как приятелите довеждат парализирания до Исус?', a: ['През прозореца', 'Спускат го през покрива', 'Чакат на улицата'], ok: 1, why: 'Марк 2:4. Вярата им намира път!' },
    { q: 'Какво казва Исус първо на парализирания?', a: ['„Чедо, прощават ти се греховете“', '„Върви си“', '„Чакай до утре“'], ok: 0, why: 'Марк 2:5.' },
    { q: 'Кой е Левий, когото Исус кани?', a: ['Свещеник', 'Митар (бирник), бъдещият евангелист Матей', 'Рибар'], ok: 1, why: 'Марк 2:14; Матей 9:9.' }
  ]
};

function synagogue(api) {
  api.cine([
    { cam: [SX + 5, 2.4, SZ + 4], look: [SX, 1.5, SZ - 2], dur: 7, sfx: 'crowd',
      text: { k: 'Исус учел в синагогата и всички се чудели. Той говорел така, сякаш знаел всичко за Бога!', t: 'Хората се удивляват на учението Му: „Той ги учеше като имащ власт, а не като книжниците“ (Марк 1:22).', f: 'Учи като имащ власт, а не като книжниците.' } },
    { cam: [SX - 4, 1.8, SZ + 2], look: [SX + 2, 1.4, SZ - 1], dur: 7,
      text: { k: 'Един човек викал страшно, защото в него имало зъл дух. Исус казал: „Излез от него!“ И човекът се успокоил.', t: 'Човек с нечист дух крещи. Исус му запрещава: „Млъкни и излез от него!“ Човекът се успокоява. Всички се питат: „Какво е това? Ново учение с власт!“', f: '„Млъкни и излез от него!“ (Марк 1:25)' } }
  ], () => { api.set('taught'); api.toast('Слухът за Исус се разнася из цяла Галилея.'); });
}

function paralytic(api) {
  const bed = api.world.refs.bed;
  const man = api.addNPC({ id: 'para', name: 'Парализираният', x: PX, z: PZ, yaw: 0, mute: true, mobile: true, look: { kind: 'man', beard: true, robe: '#c9b48a', robe2: '#8a7a62' } });
  man.obj.visible = false;
  api.cine([
    { cam: [PX - 4, 1.6, PZ + 3], look: [PX, 1.4, PZ - 1], dur: 6, sfx: 'crowd', text: 'Къщата е пълна. Хората стоят дори пред вратата. Исус им говори Божието слово.' },
    { cam: [PX - 2, 1.4, PZ + 1], look: [PX, 3.2, PZ], dur: 6, sfx: 'stone', do: () => { bed.visible = true; bed.position.y = 3.4; },
      text: { k: 'Изведнъж от тавана започнала да пада пръст! Някой разкривал покрива!', t: 'Изведнъж от покрива пада пръст. Четирима мъже разкриват покрива точно над Исус…', f: 'Четирима разкриват покрива над Исус.' } },
    { cam: [PX - 2.5, 1.5, PZ + 2], look: [PX, 1.2, PZ], dur: 7, do: () => { bed.userData.lower = true; },
      text: { k: 'Спуснали болния приятел с въжета точно пред Исус!', t: 'Спускат с въжета постелката, на която лежи парализиран човек.', f: 'Спускат парализирания пред Исус.' } },
    { cam: [PX + 1.5, 1.6, PZ + 1.5], look: [PX, 0.6, PZ], dur: 7, name: 'Исус', text: 'Исус вижда вярата им и казва:', quote: 'MRK.2.5' },
    { cam: [PX - 3, 1.6, PZ - 1], look: [PX + 2, 1.4, PZ + 2], dur: 6, name: 'Книжниците', voice: 'man', text: '(шепнат) „Той богохулства! Кой може да прощава грехове освен един Бог?“' },
    { cam: [PX + 1.5, 1.6, PZ + 2.2], look: [PX, 1, PZ], dur: 7, name: 'Исус', text: '„Кое е по-лесно: да кажа ‘прощават ти се греховете’ или да кажа ‘стани и ходи’? Но за да знаете, че Синът Човечески има власт да прощава грехове…“' },
    { cam: [PX + 2, 1.5, PZ + 2.5], look: [PX, 1.2, PZ], dur: 7, sfx: 'heaven', quote: 'MRK.2.11',
      do: () => { bed.userData.lower = false; bed.visible = false; man.obj.visible = true; man.pose = 'praise'; },
      text: { k: 'Човекът станал, взел постелката си и излязъл пред всички!', t: 'Той веднага става, взема постелката и излиза пред всички. Всички славят Бога: „Такова нещо никога не сме виждали!“', f: 'Той става, взема постелката и излиза пред всички.' } }
  ], () => { api.place('para', PX - 3, PZ + 9); api.set('paralytic'); api.toast('Исус излиза на брега. Там е митницата на Левий.'); });
}
