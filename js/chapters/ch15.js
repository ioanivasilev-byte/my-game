// ГЛАВА 15: Ходене по водата (Матей 14:22-33).
import { sfx, ambience } from '../audio.js';
import { GAL } from '../world/galilee.js';
import { LOOK, HANDS } from '../data/people.js';

const [RX, RZ] = GAL.mount, [LX, LZ] = GAL.lake, YAW = 0.4;
const B = (lx, lz) => [LX + lx * Math.cos(YAW) + lz * Math.sin(YAW), LZ - lx * Math.sin(YAW) + lz * Math.cos(YAW)];
const SHORE = [-2, GAL.shore + 1];
const MEET = [LX + 1, LZ + 12];

export default {
  n: 15,
  world: 'galilee', worldOpts: { time: 'night', walkWater: true },
  title: 'Глава 15 · Ходене по водата',
  eye: 1.68, hands: HANDS, music: 'night', amb: 'sea', wanderers: false,
  spawn: { x: RX + 3, z: RZ + 6, yaw: 0.5 },
  next: 'Скоро Исус ще разказва притчи на народа: за семето, за изгубената овца, за блудния син.',

  introCine: [
    { fade: true, title: 'Глава 15', sub: 'Ходене по водата', cam: [RX + 20, 14, RZ + 20], to: [RX + 14, 10, RZ + 12], look: [0, 0, -60], dur: 6 },
    { cam: [RX + 6, 3, RZ + 8], look: [LX, 0, LZ], dur: 8,
      text: { k: 'Исус изпратил учениците с лодката напред. Народът си отишъл. Исус останал сам на планината да се моли.', t: 'Исус кара учениците да влязат в лодката и да минат напред. Разпуска народа. Звездите изгряват над езерото, а лодката вече е далеч навътре.', f: 'Учениците са в лодката. Исус е сам на планината.' } }
  ],

  objectives: [
    { text: 'Помоли се насаме на планината', done: f => f.prayed, at: [RX, RZ + 2.2] },
    { text: 'Слез до брега на езерото', done: f => f.shore, show: f => f.prayed, at: SHORE },
    { text: 'Тръгни по водата към лодката', done: f => f.met, show: f => f.shore, at: MEET },
    { text: 'Хвани Петър за ръката', done: f => f.saved, show: f => f.sinking, at: f => { const p = f._pp || MEET; return p; } },
    { text: 'Качи се в лодката при учениците', done: f => f.finished, show: f => f.saved, at: B(0.3, 2.6) },
    { text: 'По желание: погледни лодката от хълма', skip: ['view'], done: f => f.view, show: f => !f.shore, at: [RX + 4, RZ - 3] }
  ],

  zones: [
    { id: 'view', x: RX + 4, z: RZ - 3, r: 2.5, when: f => !f.view,
      enter: api => { api.set('view'); api.look([{ cam: [RX + 4, 2, RZ - 3], look: [LX, 0, LZ], dur: 6, text: 'Далеч на езерото мъждука фенерът на лодката. Вятърът е насреща. Учениците гребат с всички сили.' }], () => api.fact('watch')); } },
    { id: 'shore', x: SHORE[0], z: SHORE[1], r: 3, when: f => f.prayed && !f.shore,
      enter: api => api.say([{ name: 'Разказвач', style: 'narr', say: { k: 'Минала е полунощ. Вятърът духа насреща и учениците се мъчат с веслата. Исус стъпва на водата…', t: 'Четвъртата стража на нощта: между три и шест сутринта. Лодката е на много стадии от брега, блъскана от вълните, защото вятърът е насрещен. Исус тръгва към тях, ходейки по езерото.', f: 'Четвъртата стража. Исус тръгва към тях по водата.' } }], () => { api.set('shore'); api.toast('Стъпи на водата и върви към светлината на лодката.'); }) },
    { id: 'meet', x: MEET[0], z: MEET[1], r: 6, when: f => f.shore && !f.met, enter: api => meet(api) }
  ],

  spots: [
    { x: RX, z: RZ + 2.2, model: 'none', label: 'Помоли се', when: f => !f.prayed,
      act: api => { api.pray(); api.say([{ name: 'Разказвач', style: 'narr', quote: 'MAT.14.23', say: 'Исус се моли дълго, насаме с Отца.' }], () => api.set('prayed')); } }
  ],

  npcs: [
    { id: 'peter', name: 'Петър', x: B(-0.4, -0.8)[0], z: B(-0.4, -0.8)[1], yaw: Math.PI + YAW, look: LOOK.peter, mobile: true,
      marker: f => f.saved && !f.finished, start: f => f.saved ? 'end' : 'a',
      nodes: {
        a: { say: 'Призрак ли е това?!' },
        end: { say: 'Учителю… Докато гледах Тебе, вървях. Като видях вълните, потънах.', choices: [{ t: 'Аз съм с тебе, Петре. Гледай към Мене.', go: 'e2' }] },
        e2: { name: 'Разказвач', style: 'narr', say: 'Щом влизат в лодката, вятърът утихва. Учениците падат на колене.', quote: 'MAT.14.33', choices: [{ t: 'Към брега на Генисарет', action: 'finish' }] }
      } },
    { id: 'john', name: 'Йоан', x: B(0.5, 0.6)[0], z: B(0.5, 0.6)[1], yaw: Math.PI + YAW, look: LOOK.john, mobile: true, start: () => 'a', nodes: { a: { say: 'Ти вървиш по водата… като по суша!' } } },
    { id: 'andrew', name: 'Андрей', x: B(-0.5, 1.4)[0], z: B(-0.5, 1.4)[1], yaw: YAW, look: LOOK.andrew, mobile: true, start: () => 'a', nodes: { a: { say: 'Гребахме цяла нощ…' } } },
    { id: 'james', name: 'Яков', x: B(0.5, -1.6)[0], z: B(0.5, -1.6)[1], yaw: YAW, look: LOOK.james, mobile: true, start: () => 'a', nodes: { a: { say: 'Вятърът спря в мига, в който се качи!' } } }
  ],

  setup(api) {
    ['andrew', 'james'].forEach(id => { api.npc(id).pose = 'work'; });
    const T = api.THREE, l = new T.PointLight('#ffb862', 3, 18, 1.4); const [x, z] = B(0, -2.6); l.position.set(x, 2.2, z); api.scene.add(l);
    if (api.flags.saved) { const [px, pz] = B(-0.4, 0.2); api.place('peter', px, pz, YAW); }
  },
  update(api, dt, t) {
    const p = api.engine.player, f = api.flags;
    if (!f.shore && p.z < GAL.shore - 0.5) p.z = GAL.shore - 0.5;
    if (f.shore && !f._wet && p.z < GAL.shore - 2) { f._wet = true; sfx('wave'); api.toast('Водата е твърда под краката Ти, като камък.'); }
  },

  quiz: [
    { q: 'Какво си помислят учениците, когато виждат Исус по водата?', a: ['Че е рибар', 'Че е призрак', 'Че е ангел'], ok: 1, why: 'Матей 14:26.' },
    { q: 'Какво казва Исус, за да ги успокои?', a: ['„Дерзайте; Аз съм, не бойте се!“', '„Гребете по-силно!“', '„Скачайте във водата!“'], ok: 0, why: 'Матей 14:27.' },
    { q: 'Защо Петър започва да потъва?', a: ['Защото е тежък', 'Защото вижда силния вятър и се уплашва', 'Защото не може да плува'], ok: 1, why: 'Матей 14:30.' },
    { q: 'Какво казват учениците в лодката накрая?', a: ['„Наистина Ти си Син Божий“', '„Да се връщаме“', '„Това беше сън“'], ok: 0, why: 'Матей 14:33.' }
  ]
};

function meet(api) {
  const pe = api.npc('peter'), P = api.engine.player;
  api.cine([
    { cam: [B(1.5, -3)[0], 1.8, B(1.5, -3)[1]], look: [MEET[0], 1.2, MEET[1]], dur: 6, sfx: 'wave',
      do: a => { ['john', 'andrew', 'james', 'peter'].forEach(id => { a.npc(id).pose = 'cheer'; }); },
      name: 'Учениците', voice: 'man', text: { k: '„Призрак! Призрак!“ Учениците викали от страх.', t: '„Призрак е!“ И от страх извикват.', f: '„Призрак е!“' } },
    { cam: [MEET[0] + 2, 1.6, MEET[1] + 3], look: [LX, 1.4, LZ], dur: 6, name: 'Исус', text: 'Исус веднага им проговаря:', quote: 'MAT.14.27' },
    { cam: [B(1.4, -1)[0], 1.7, B(1.4, -1)[1]], look: [pe.obj.position.x, 1.5, pe.obj.position.z], dur: 6, do: () => { ['john', 'andrew', 'james'].forEach(id => { api.npc(id).pose = 'kneel'; }); pe.pose = 'talk'; },
      name: 'Петър', text: '„Господи, ако си Ти, повели ми да дойда при Тебе по водата.“' },
    { cam: [MEET[0] + 3, 1.4, MEET[1] - 2], look: [pe.obj.position.x, 1.2, pe.obj.position.z], dur: 7, name: 'Исус', text: '„Дойди.“', quote: 'MAT.14.29',
      do: () => { pe.pose = null; api.moveNPC('peter', [[(P.x + LX) / 2 + 1, (P.z + LZ) / 2]], null, 0.9); } },
    { cam: [MEET[0] + 3, 1.2, MEET[1] - 4], look: [(P.x + LX) / 2 + 1, 0.8, (P.z + LZ) / 2], dur: 6, sfx: 'wave',
      do: () => { pe.script = null; pe.obj.position.set((P.x + LX) / 2 + 1, -0.8, (P.z + LZ) / 2); pe.lie = true; pe.pose = 'praise'; },
      name: 'Петър', text: { k: 'Но Петър видял високите вълни, уплашил се и започнал да потъва: „Господи, спаси ме!“', t: 'Но като вижда силния вятър, се уплашва, започва да потъва и извиква: „Господи, спаси ме!“', f: '„Господи, спаси ме!“' } }
  ], () => { api.flags._pp = [pe.obj.position.x, pe.obj.position.z + 1.2]; api.set('met'); api.set('sinking'); api.toast('Бързо! Протегни ръка към Петър!'); setTimeout(() => save(api), 400); });
}

function save(api) {
  api.mini({ title: 'Хвани Петър!', hint: 'Протегни ръка и го издърпай от водата', verb: 'Дърпай', presses: 14, time: 12 }, () => {
    const pe = api.npc('peter'); pe.lie = false; pe.obj.position.y = 0; pe.pose = null;
    api.say([{ name: 'Исус', say: 'Исус протяга ръка, хваща го и му казва:', quote: 'MAT.14.31' }], () => {
      const [px, pz] = B(-0.4, 0.2); api.place('peter', px, pz, YAW);
      api.engine.setPlayer(B(0.3, 2.9)[0], B(0.3, 2.9)[1], YAW);
      ambience('sea'); sfx('chime'); api.set('saved');
    });
  });
}
