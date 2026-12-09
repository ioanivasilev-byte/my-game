// ГЛАВА 23: Гетсимания (Матей 26:36-56; Лука 22:39-53; Йоан 18:1-11).
import { sfx } from '../audio.js';
import { JERUSALEM } from '../world/jerusalem.js';
import { LOOK, HANDS } from '../data/people.js';

const [EX, EZ] = JERUSALEM.gethsemane;
const ROCK = [EX, EZ - 4.2], THREE_ = [EX - 2, EZ + 4], EIGHT = [EX - 6, EZ + 16], PRESS = [EX + 8, EZ + 8.6];
const SOLD = [[EX - 3, EZ + 9], [EX - 1, EZ + 10], [EX + 1.5, EZ + 9.6], [EX - 4.5, EZ + 11], [EX + 3, EZ + 11], [EX, EZ + 12]];
const MAL = [EX - 0.6, EZ + 6.6];

export default {
  n: 23,
  world: 'jerusalem', worldOpts: { time: 'night' },
  title: 'Глава 23 · Гетсимания',
  eye: 1.68, hands: HANDS, music: 'night', amb: 'night', life: false, wanderers: false,
  spawn: { x: EX - 8, z: EZ + 26, yaw: 0.3 },
  next: 'Отвеждат Исус вързан в двора на първосвещеника Каиафа. Петър върви отдалеч след Него.',

  introCine: [
    { fade: true, title: 'Глава 23', sub: 'Гетсимания', cam: [EX - 30, 16, EZ + 40], to: [EX - 20, 10, EZ + 30], look: [EX, 1, EZ], dur: 6 },
    { cam: [EX - 10, 2, EZ + 28], look: [EX, 1.5, EZ + 8], dur: 9,
      text: { k: 'Нощта е студена. През потока Кедрон Исус и учениците стигат в маслиновата градина Гетсимания.', t: 'Гетсимания значи „маслобойна“. Градината е на склона на Елеонския хълм, отвъд потока Кедрон. Исус често идва тук с учениците. Юда знае мястото.', f: 'Маслиновата градина Гетсимания. Нощ.' } }
  ],

  objectives: [
    { text: 'Остави учениците да седнат при входа на градината', done: f => f.sat, at: [EIGHT[0] + 1.6, EIGHT[1] - 1.6] },
    { text: 'Вземи Петър, Яков и Йоан по-навътре', done: f => f.three, show: f => f.sat, at: [EIGHT[0] + 3, EIGHT[1] - 1] },
    { text: 'Иди при камъка и се помоли', done: f => f.pray1, show: f => f.three, at: [ROCK[0], ROCK[1] + 1.8] },
    { text: 'Върни се при учениците', done: f => f.wake1, show: f => f.pray1, at: [THREE_[0] + 1.6, THREE_[1]] },
    { text: 'Помоли се отново', done: f => f.pray2, show: f => f.wake1, at: [ROCK[0], ROCK[1] + 1.8] },
    { text: 'Събуди учениците: предателят е близо', done: f => f.torches, show: f => f.pray2, at: [THREE_[0] + 1.6, THREE_[1]] },
    { text: 'Посрещни Юда', done: f => f.kiss, show: f => f.torches, at: [EX - 1, EZ + 7.6] },
    { text: 'Изцели ухото на слугата', done: f => f.finished, show: f => f.kiss, at: [MAL[0] + 1.3, MAL[1] - 0.6] },
    { text: 'По желание: разгледай старата маслобойна', done: f => f.press, at: [PRESS[0], PRESS[1] + 1.4] },
    { text: 'По желание: погледни към спящия град', done: f => f.city, show: f => f.three && !f.torches, at: [EX - 14, EZ - 2] }
  ],

  zones: [
    { id: 'city', x: EX - 14, z: EZ - 2, r: 2.5, when: f => f.three && !f.city && !f.torches,
      enter: api => api.cine([{ cam: [EX - 14, 1.9, EZ - 2], look: [0, 6, -30], dur: 8, text: 'Отвъд Кедрон спи Йерусалим. Пълната пасхална луна осветява Храма. Там, в двореца на първосвещеника, още свети.' }], () => api.set('city')) }
  ],

  spots: [
    { x: ROCK[0], z: ROCK[1] + 1.8, model: 'none', label: 'Коленичи и се помоли', when: f => (f.three && !f.pray1) || (f.wake1 && !f.pray2), act: api => pray(api) },
    { x: PRESS[0], z: PRESS[1] + 1.4, model: 'none', label: 'Разгледай маслобойната', when: f => !f.press,
      act: api => { api.set('press'); api.reward({ id: 'press23', fact: 'olivepress' }); } }
  ],

  npcs: [
    ...[['peter', 'Петър', LOOK.peter], ['james', 'Яков', LOOK.james], ['john', 'Йоан', LOOK.john]].map(([id, name, look], i) => ({
      id, name, look, x: EX - 6 + i * 1.2, z: EZ + 22, yaw: Math.PI, mobile: true,
      marker: f => id === 'peter' && ((f.sat && !f.three) || (f.pray1 && !f.wake1) || (f.pray2 && !f.torches)),
      start: f => id !== 'peter' ? 'idle' : (f.sat && !f.three) ? 'a' : (f.pray1 && !f.wake1) ? 'w1' : (f.pray2 && !f.torches) ? 'w2' : 'idle',
      nodes: {
        a: { name: 'Исус', say: 'Исус казва на тримата:', quote: 'MAT.26.38', set: 'three',
          do: api => ['peter', 'james', 'john'].forEach((k, j) => api.moveNPC(k, [[THREE_[0] - 0.5 + j * 1.1, THREE_[1] + (j % 2) * 0.6]], () => { api.npc(k).pose = 'sit'; }, 1.3)) },
        w1: { name: 'Разказвач', style: 'narr', say: 'Учениците спят. Очите им са натежали от тъга и умора.', next: 'w1b' },
        w1b: { name: 'Исус', say: '„Симоне, спиш ли? Не можа ли един час да бдиш с Мене?“', quote: 'MAT.26.41', set: 'wake1',
          do: api => ['peter', 'james', 'john'].forEach(k => { const n = api.npc(k); n.down = false; n.pose = 'sit'; }) },
        w2: { name: 'Исус', say: '„Още ли спите и почивате? Ето, наближи часът. Станете, да вървим! Ето, приближи се оня, който Ме предава.“',
          do: api => torches(api) },
        idle: { say: f => f.torches ? 'Учителю, светлини! Идват много хора с факли!' : f.three ? 'Ще бдим, Учителю… Ще бдим.' : 'Студено е тази нощ.' }
      }
    })),
    { id: 'andrew', name: 'Андрей', x: EIGHT[0], z: EIGHT[1], yaw: Math.PI, look: LOOK.andrew, mobile: true, marker: f => !f.sat, start: f => f.sat ? 'b' : 'a',
      nodes: {
        a: { name: 'Исус', say: '„Седнете тук, докле отида там да се помоля.“', next: 'b', set: 'sat', do: api => { api.npc('andrew').pose = 'sit'; ['peter', 'james', 'john'].forEach((k, j) => api.moveNPC(k, [[EIGHT[0] + 2 + j, EIGHT[1] - 2.4]], null, 1.3)); } },
        b: { say: 'Ще останем тук, Учителю. Ще пазим входа.' }
      } },
    { id: 'judas', name: 'Юда', x: EX - 30, z: EZ + 10, yaw: Math.PI / 2, look: LOOK.judas, mobile: true, hidden: f => !f.torches, marker: f => f.torches && !f.kiss, start: f => 'a',
      nodes: {
        a: { say: 'Радвай се, Рави! (Юда се приближава и Го целува)', do: () => sfx('step'), choices: [{ t: 'Погледни го', go: 'b' }] },
        b: { name: 'Исус', say: 'Исус му казва тихо:', quote: 'LUK.22.48', next: 'c' },
        c: { name: 'Исус', say: '„Кого търсите?“ – „Исус Назарянина.“ – „Аз съм.“ И те отстъпват назад и падат на земята.', do: () => sfx('thud'), next: 'd' },
        d: { name: 'Разказвач', style: 'narr', say: 'Петър изважда меча си и удря слугата на първосвещеника. Отсича му дясното ухо. Слугата се казва Малх.', set: 'kiss',
          do: api => { sfx('crack'); const m = api.npc('malchus'); m.pose = 'kneel'; api.update(); } }
      } },
    { id: 'malchus', name: 'Малх', x: MAL[0], z: MAL[1], yaw: Math.PI / 2, look: { kind: 'man', robe: '#5a4a3a', robe2: '#3a3028' }, mobile: true, hidden: f => !f.torches,
      marker: f => f.kiss && !f.finished, start: () => 'a',
      nodes: { a: { name: 'Исус', say: '„Оставете, стига!“ Исус пристъпва към ранения слуга.', choices: [{ t: 'Докосни ухото му', do: api => heal(api) }] } } },
    ...SOLD.map(([x, z], i) => ({ id: 's' + i, name: i % 2 ? 'Храмов стражар' : 'Римски войник', x: EX - 28 - i, z: EZ + 9 + i * 0.6, yaw: Math.PI / 2, mobile: true,
      look: i % 2 ? { kind: 'man', beard: true, robe: '#4a4a5a', robe2: '#2a2a30' } : LOOK.soldier, hidden: f => !f.torches,
      start: () => 'a', nodes: { a: { say: 'Не мърдай!' } } }))
  ],

  setup(api) {
    const T = api.THREE, sc = api.scene;
    api._flames = SOLD.map(() => { const f = new T.Mesh(new T.ConeGeometry(0.09, 0.3, 6), new T.MeshBasicMaterial({ color: '#ffb040' })); f.visible = false; sc.add(f); return f; });
    if (api.flags.torches) { SOLD.forEach(([x, z], i) => api.place('s' + i, x, z, Math.PI)); api.place('judas', EX - 1, EZ + 6.8, Math.PI); }
    if (api.flags.sat) api.npc('andrew').pose = 'sit';
  },
  update(api, dt, t) {
    const R = api.world.refs;
    if (api.flags.torches) SOLD.forEach((_, i) => {
      const o = api.npc('s' + i)?.obj; if (!o) return; const l = R.torches[i], f = api._flames[i];
      l.position.set(o.position.x + 0.35, 2.1, o.position.z); f.position.set(o.position.x + 0.35, 2.05, o.position.z); f.visible = true; f.scale.y = 1 + Math.sin(t * 20 + i) * 0.2;
    });
    if (R.angel.intensity > 0 && !api.flags._angel) R.angel.intensity = Math.max(0, R.angel.intensity - dt * 0.5);
  },

  quiz: [
    { q: 'Какво значи „Гетсимания“?', a: ['Маслобойна', 'Голям град', 'Тиха вода'], ok: 0, why: 'От арамейски: „преса за маслини“.' },
    { q: 'Какво моли Исус Отца?', a: ['„Нека Ме отмине тая чаша; но не както Аз искам, а както Ти.“', '„Спаси Ме веднага!“', '„Накажи Юда!“'], ok: 0, why: 'Матей 26:39.' },
    { q: 'Как Юда предава Исус?', a: ['С писмо', 'С целувка', 'С вик'], ok: 1, why: 'Лука 22:48.' },
    { q: 'Какво прави Исус с ухото на слугата?', a: ['Изцелява го', 'Нищо', 'Сърди се'], ok: 0, why: 'Лука 22:51.' }
  ]
};

function pray(api) {
  const second = api.flags.wake1;
  api.activity('pray', { at: [ROCK[0], ROCK[1] + 1.2], y: 0.5, yaw: 0 }, () => {
    const R = api.world.refs;
    api.cine(second ? [
      { cam: [ROCK[0] + 2, 1.2, ROCK[1] + 3], look: [ROCK[0], 0.8, ROCK[1] + 1], dur: 8, name: 'Исус', text: 'Исус се моли втори път, още по-усърдно: „Отче Мой, ако не може да Ме отмине тая чаша, без да я пия, да бъде Твоята воля.“' }
    ] : [
      { cam: [ROCK[0] + 2.5, 1.3, ROCK[1] + 3.5], look: [ROCK[0], 0.8, ROCK[1] + 1], dur: 8, name: 'Исус', text: 'Исус пада на лицето Си и се моли:', quote: 'MAT.26.39', music: 'sorrow' },
      { cam: [ROCK[0] - 2, 1.6, ROCK[1] + 3], look: [ROCK[0], 2.5, ROCK[1]], dur: 8, do: () => { api.flags._angel = true; R.angel.intensity = 6; sfx('heaven'); },
        text: { k: 'Тогава Му се явил ангел от небето и Го укрепвал. А потта Му била като капки кръв, които капели на земята.', t: 'Яви Му се ангел от небето и Го укрепяваше. И бидейки в борба, молеше се по-усърдно; и потта Му беше като капки кръв (Лука 22:43-44).', f: 'Ангел Го укрепява.' } }
    ], () => {
      api.flags._angel = false; api.set(second ? 'pray2' : 'pray1');
      ['peter', 'james', 'john'].forEach(k => { const n = api.npc(k); n.pose = null; n.down = true; n.downY = 0.25; });
      api.toast(second ? 'Учениците пак спят. В далечината между дърветата мигат светлини…' : 'Връщаш се при учениците.');
    });
  });
}

function torches(api) {
  api.set('torches'); api.update();
  ['peter', 'james', 'john'].forEach(k => { const n = api.npc(k); n.down = false; n.pose = null; });
  api.world.refs.torches.forEach(l => { l.intensity = 2; });
  SOLD.forEach(([x, z], i) => api.moveNPC('s' + i, [[x, z]], () => { api.npc('s' + i).obj.rotation.y = Math.PI; }, 2.2));
  api.moveNPC('judas', [[EX - 1, EZ + 6.8]], () => { api.npc('judas').obj.rotation.y = Math.PI; }, 2);
  sfx('crowd');
  api.toast('Между маслините идва тълпа с факли, мечове и тояги. Отпред върви Юда.');
}

function heal(api) {
  api.activity('heal', { at: MAL, y: 1.05, yaw: -Math.PI / 2 }, () => {
    api.say([
      { name: 'Разказвач', style: 'narr', say: 'Исус изцелява слугата, който е дошъл да Го хване.', quote: 'LUK.22.51' },
      { name: 'Исус', say: '„Прибери меча си в ножницата. Чашата, която Ми даде Отец, нима няма да я пия?“' }
    ], () => api.cine([
      { cam: [EX + 3, 1.8, EZ + 12], look: [EX - 1, 1.3, EZ + 7], dur: 7, sfx: 'step', text: { k: 'Войниците вързват Исус. А учениците Го оставят и избягват.', t: 'Тогава войниците, хилядникът и стражата вземат Исус и Го вързват. А всички ученици Го оставят и побягват.', f: 'Вързват Исус. Учениците бягат.' },
        do: a => ['peter', 'james', 'john', 'andrew'].forEach((k, j) => a.moveNPC(k, [[EX + 20 + j * 3, EZ + 30]], null, 4)) }
    ], () => api.finish()));
  });
}
