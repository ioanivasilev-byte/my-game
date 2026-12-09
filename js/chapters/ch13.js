// ГЛАВА 13: Бурята утихва (Марк 4:35-41).
import { sfx, ambience } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS } from '../data/people.js';

const [LX, LZ] = GAL.lake, YAW = 0.4;
// точка в лодката (lx надясно, lz към кърмата) → координати в света
const B = (lx, lz) => [LX + lx * Math.cos(YAW) + lz * Math.sin(YAW), LZ - lx * Math.sin(YAW) + lz * Math.cos(YAW)];
const STERN = B(0, 2.6), BOW = B(0, -2.4), MID = B(0, 0.4);
const SHORE = [GAL.peterBoat[0] + 1, GAL.shore + 1.4];

export default {
  n: 13,
  world: 'galilee', worldOpts: { time: 'storm', walkWater: true },
  title: 'Глава 13 · Бурята утихва',
  eye: 1.68, hands: HANDS, music: 'tense', amb: 'storm', wanderers: false,
  spawn: { x: SHORE[0], z: SHORE[1] + 2, yaw: 0 },
  next: 'Слухът се разнася: дори вятърът и морето Му се покоряват. Тълпите Го следват навсякъде.',

  introCine: [
    { fade: true, title: 'Глава 13', sub: 'Бурята утихва', cam: [10, 8, 10], to: [4, 6, 0], look: [0, 0, -40], dur: 6 },
    { cam: [SHORE[0] + 4, 2, SHORE[1] + 4], look: [SHORE[0], 1, SHORE[1] - 6], dur: 8,
      text: { k: 'Вечерта Исус казал на учениците: „Да минем на другия бряг.“ Небето ставало все по-тъмно.', t: 'Вечерта на същия ден Исус казва: „Да минем на отвъдния бряг.“ Учениците оставят народа и тръгват. Над хълмовете се трупат черни облаци.', f: '„Да минем на отвъдния бряг“ (Марк 4:35).' } }
  ],

  objectives: [
    { text: 'Качи се в лодката с учениците', done: f => f.aboard, at: SHORE },
    { text: 'Помогни на Андрей да гребе', done: f => f.rowed, show: f => f.aboard, at: MID },
    { text: 'Легни да починеш на възглавницата на кърмата', done: f => f.slept, show: f => f.rowed, at: STERN },
    { text: 'Застани на носа на лодката', done: f => f.calm, show: f => f.woke, at: BOW },
    { text: 'Поговори с учениците', done: f => f.finished, show: f => f.calm, at: B(0.4, -0.6) },
    { text: 'По желание: помогни на Йоан да прибере платното', skip: ['sail'], done: f => f.sail, show: f => f.aboard && !f.slept, at: B(0.6, 1.6) }
  ],

  zones: [
    { id: 'board', x: SHORE[0], z: SHORE[1], r: 2.4, when: f => !f.aboard,
      enter: api => api.cine([
        { cam: [SHORE[0] + 5, 2, SHORE[1] + 2], look: [LX, 1, LZ], dur: 6, sfx: 'wave', text: 'Взимат Го в лодката, както си е. Отплават. Вятърът се усилва.' }
      ], () => { api.engine.setPlayer(MID[0], MID[1] + 0.8, YAW); api.set('aboard'); placeCrew(api); }) }
  ],

  spots: [
    { x: MID[0], z: MID[1], model: 'none', label: 'Греби', when: f => f.aboard && !f.rowed,
      act: api => api.activity('row', { at: MID, y: 0.5, yaw: YAW, eye: 0.85 }, () => { api.set('rowed'); api.say([{ name: 'Андрей', say: 'Благодаря, Учителю! Вълните стават все по-високи… Ти си уморен цял ден. Легни на кърмата, ние ще се справим.' }]); }) },
    { x: B(0.6, 1.6)[0], z: B(0.6, 1.6)[1], model: 'none', label: 'Прибери платното', when: f => f.aboard && !f.sail && !f.slept,
      act: api => api.activity('net', { at: B(0.6, 1.2), y: 0.6, yaw: YAW, eye: 0.9 }, () => { api.set('sail'); api.toast('Йоан: „Добре, че платното е прибрано. Вятърът щеше да го скъса!“'); }) },
    { x: STERN[0], z: STERN[1], model: 'none', label: 'Легни и заспи', when: f => f.rowed && !f.slept, act: api => storm(api) },
    { x: BOW[0], z: BOW[1], model: 'none', label: 'Запрети на вятъра', when: f => f.woke && !f.calm,
      act: api => api.activity('calm', { at: B(0, -3.2), y: 0.6, yaw: YAW, eye: 1.05 }, () => calm(api)) }
  ],

  npcs: [
    { id: 'peter', name: 'Петър', x: SHORE[0] - 1.5, z: SHORE[1] - 0.5, yaw: Math.PI, look: LOOK.peter, mobile: true,
      marker: f => f.calm && !f.finished, start: f => f.calm ? 'end' : f.woke ? 'woke' : 'a',
      nodes: {
        a: { say: 'Вятърът от планините е студен. Но сме рибари, познаваме езерото.' },
        woke: { say: 'Спаси ни, Господи! Загиваме!' },
        end: { say: '(шепне на Йоан) Кой ли е Тоя, че и вятърът и морето Му се покоряват?', quote: 'MRK.4.41',
          choices: [{ t: '„Защо сте тъй страхливи? Как нямате вяра?“', go: 'e2' }] },
        e2: { name: 'Исус', quote: 'MRK.4.40', say: 'Исус ги гледа с обич.', next: 'e3' },
        e3: { say: 'Прости ни, Учителю. Бяхме с Тебе в лодката… и пак се страхувахме.', choices: [{ t: 'Аз съм с вас във всяка буря. Да гребем към брега.', action: 'finish' }] }
      } },
    { id: 'andrew', name: 'Андрей', x: SHORE[0] + 1.5, z: SHORE[1] - 0.5, yaw: Math.PI, look: LOOK.andrew, mobile: true, start: () => 'a', nodes: { a: { say: f => f.calm ? 'Езерото е като огледало…' : 'Дръжте веслата здраво!' } } },
    { id: 'john', name: 'Йоан', x: SHORE[0] + 3, z: SHORE[1] - 0.5, yaw: Math.PI, look: LOOK.john, mobile: true, start: () => 'a', nodes: { a: { say: f => f.calm ? 'Тишина. Чувам дори как капе водата от веслата.' : 'Водата влиза в лодката!' } } },
    { id: 'james', name: 'Яков', x: SHORE[0] - 3, z: SHORE[1] - 0.5, yaw: Math.PI, look: LOOK.james, mobile: true, start: () => 'a', nodes: { a: { say: 'Гребете! Гребете!' } } },
    { id: 'jesus', name: 'Исус', x: 0, z: 90, hidden: f => !f._jes, mute: true, mobile: true, look: LOOK.jesus }
  ],

  setup(api) { if (api.flags.aboard) placeCrew(api); },
  // в лодката: играчът остава между бордовете
  update(api, dt, t) {
    const p = api.engine.player;
    if (api.flags.aboard) {
      const dx = p.x - LX, dz = p.z - LZ;
      let lx = dx * Math.cos(YAW) - dz * Math.sin(YAW), lz = dx * Math.sin(YAW) + dz * Math.cos(YAW);
      lx = Math.max(-0.75, Math.min(0.75, lx)); lz = Math.max(-3.3, Math.min(3.1, lz));
      const nx = LX + lx * Math.cos(YAW) + lz * Math.sin(YAW), nz = LZ - lx * Math.sin(YAW) + lz * Math.cos(YAW);
      p.x = nx; p.z = nz;
    } else if (p.z < GAL.shore - 0.5) p.z = GAL.shore - 0.5;
    const R = api.world.refs;
    if (R.amp > 0.2 && Math.random() < dt * 0.12) { R.flash(); setTimeout(() => sfx('thunder'), 300 + Math.random() * 900); }
  },

  quiz: [
    { q: 'Какво прави Исус, когато започва бурята?', a: ['Гребе', 'Спи на възглавница на кърмата', 'Плува'], ok: 1, why: 'Марк 4:38.' },
    { q: 'Какво казва Исус на вятъра и морето?', a: ['„Млъкни, престани!“', '„Побързай!“', '„Обърни се!“'], ok: 0, why: 'Марк 4:39.' },
    { q: 'Какво питат учениците след чудото?', a: ['„Кога ще стигнем?“', '„Кой ли е Тоя, че и вятърът и морето Му се покоряват?“', '„Къде е рибата?“'], ok: 1, why: 'Марк 4:41.' }
  ]
};

function placeCrew(api) {
  [['peter', B(-0.5, -1.2), Math.PI + YAW], ['andrew', B(0.5, 0.9), Math.PI + YAW], ['john', B(-0.5, 1.4), YAW], ['james', B(0.5, -0.4), YAW]].forEach(([id, [x, z], y]) => api.place(id, x, z, y));
  api.npc('andrew').pose = 'work'; api.npc('james').pose = 'work';
}

function storm(api) {
  const R = api.world.refs, jes = api.npc('jesus');
  api.cine([
    { fade: true, cam: [STERN[0] + 3, 2.4, STERN[1] + 4], look: [STERN[0], 0.6, STERN[1]], dur: 6,
      do: a => { a.flags._jes = true; jes.obj.visible = true; a.place('jesus', STERN[0], STERN[1], YAW); jes.down = true; jes.downY = 0.45; },
      text: { k: 'Исус бил много уморен и заспал на кърмата, на една възглавница.', t: 'Исус заспива на кърмата, на възглавница. Цял ден е поучавал народа.', f: 'Исус спи на кърмата, на възглавница.' } },
    { cam: [LX + 9, 3, LZ + 6], look: [LX, 0.5, LZ], dur: 6, sfx: 'thunder', do: () => { R.flash(); sfx('wave'); },
      text: { k: 'Изведнъж се надигнала страшна буря! Вълните заливали лодката.', t: 'Надига се голяма буря. Вълните се плискат в лодката, тя вече се пълни с вода.', f: 'Голяма буря. Лодката се пълни с вода.' } },
    { cam: [B(0.9, 0.6)[0], 1.5, B(0.9, 0.6)[1]], look: [STERN[0], 0.6, STERN[1]], dur: 6, do: a => { const pe = a.npc('peter'); a.place('peter', B(-0.4, 1.8)[0], B(-0.4, 1.8)[1], YAW); pe.pose = 'kneel'; },
      name: 'Петър', text: 'Учениците будят Исус и викат:', quote: 'MRK.4.38' }
  ], () => {
    jes.down = false; jes.obj.visible = false; api.flags._jes = false;
    api.engine.setPlayer(STERN[0] - 0.2, STERN[1] - 0.4, YAW);
    api.set('slept'); api.set('woke'); api.toast('Стани. Иди на носа на лодката.');
  });
}

function calm(api) {
  const R = api.world.refs;
  R.calm(); ambience('sea');
  api.cine([
    { cam: [LX + 12, 4, LZ + 2], look: [LX, 0.3, LZ], dur: 7, music: 'holy', text: 'Исус застава на носа на лодката и запрещава на вятъра.', quote: 'MRK.4.39' },
    { cam: [LX - 6, 1.4, LZ + 8], look: [LX, 0.5, LZ - 4], dur: 6, text: { k: 'Изведнъж всичко утихнало. Вятърът спрял. Водата станала гладка като огледало.', t: 'Вятърът стихва. Настава голяма тишина. Само капки се стичат от веслата.', f: 'Голяма тишина.' } }
  ], () => { api.npc('peter').pose = null; api.set('calm'); api.fact('storm'); });
}
