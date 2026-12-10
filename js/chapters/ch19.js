// ГЛАВА 19: Възкресяването на Лазар (Йоан 11).
import { sfx } from '../audio.js';
import { JUD } from '../world/judea.js';
import { LOOK, HANDS, crowd, follow } from '../data/people.js';

const [HX, HZ] = JUD.martha, [TX, TZ] = JUD.tomb;
const DOOR = [HX + 6, HZ + 1.5], STONE = [TX, TZ + 1.8];
const MOURN = [[-26, -2], [-6, -16], [-30, -20]];
const comforted = f => MOURN.filter((_, i) => f['m' + i]).length;

export default {
  n: 19,
  world: 'judea', worldOpts: { place: 'bethany' },
  title: 'Глава 19 · Лазаре, излез вън!',
  eye: 1.68, hands: HANDS, music: 'sorrow', amb: 'village',
  spawn: { x: 0, z: 72, yaw: 0 },
  next: 'Наближава Пасха. Исус тръгва към Йерусалим, а народът вече Го очаква.',

  introCine: [
    { fade: true, title: 'Глава 19', sub: 'Лазаре, излез вън!', cam: [20, 14, 80], to: [10, 8, 60], look: [-10, 1, 10], dur: 6 },
    { cam: [4, 2.2, 66], look: [-10, 1.5, 20], dur: 9,
      text: { k: 'Когато Исус стигнал до Витания, Лазар вече бил в гроба от четири дни. Много хора били дошли да утешават сестрите му.', t: 'Витания е на около три километра от Йерусалим. Лазар е погребан преди четири дни. Много юдеи са дошли да утешат Марта и Мария за брат им.', f: 'Лазар е в гроба от четири дни. Витания е в траур.' } }
  ],

  objectives: [
    { text: 'Марта тича насреща ти: поговори с нея', done: f => f.martha, at: [-2, 50] },
    { text: 'Иди при Мария, която плаче в къщи', done: f => f.mary, show: f => f.martha, at: [DOOR[0] + 1, DOOR[1]] },
    { text: 'Иди при гроба на Лазар', done: f => f.atTomb, show: f => f.mary, at: [STONE[0] + 1, STONE[1] + 3] },
    { text: 'Застани пред гроба и се помоли на Отца', done: f => f.raised, show: f => f.atTomb, at: [STONE[0], STONE[1] + 2] },
    { text: 'Поговори с Лазар', done: f => f.finished, show: f => f.raised, at: [STONE[0] + 1.6, STONE[1] + 1.4] },
    { text: f => `По желание: утеши опечалените (${comforted(f)} от 3)`, done: f => comforted(f) === 3, show: f => f.martha && !f.raised, at: f => { const i = MOURN.findIndex((_, k) => !f['m' + k]); return i < 0 ? null : [MOURN[i][0], MOURN[i][1] + 1.4]; } },
    { text: 'По желание: помогни на Марта да опече хляб за гостите', done: f => f.bread, show: f => f.raised, at: [HX - 1, HZ + 0.6] }
  ],

  zones: [
    { id: 'tomb', x: STONE[0] + 1, z: STONE[1] + 3, r: 3.5, when: f => f.mary && !f.atTomb, enter: api => atTomb(api) }
  ],

  spots: [
    { x: STONE[0], z: STONE[1] + 2, model: 'none', label: 'Помоли се пред гроба', when: f => f.atTomb && !f.raised, act: api => raise(api) },
    { x: HX - 1, z: HZ + 0.6, model: 'none', label: 'Помесѝ тесто с Марта', when: f => f.raised && !f.bread,
      act: api => api.activity('knead', { at: [HX - 1, HZ - 0.2], y: 0.95, yaw: Math.PI }, () => { api.set('bread'); api.reward({ id: 'bread19' }); api.toast('Марта: „Днес ще е най-радостната вечеря в този дом!“'); }) }
  ],

  npcs: [
    { id: 'martha', name: 'Марта', x: -2, z: 48, yaw: Math.PI, look: LOOK.martha, mobile: true,
      marker: f => !f.martha, start: f => f.martha ? 'done' : 'a',
      nodes: {
        a: { say: 'Господи, ако Ти беше тук, брат ми нямаше да умре. Но и сега зная, че каквото поискаш от Бога, Бог ще Ти даде.',
          choices: [{ t: '„Брат ти ще възкръсне.“', go: 'b' }] },
        b: { say: 'Зная, че ще възкръсне при възкресението, в последния ден.', choices: [{ t: 'Кажи ѝ кой си Ти', go: 'c' }] },
        c: { name: 'Исус', say: 'Исус ѝ казва:', quote: 'JHN.11.25', choices: [{ t: '„Вярваш ли това?“', go: 'd' }] },
        d: { say: 'Да, Господи! Аз вярвам, че Ти си Христос, Синът Божий, Който иде на света. Ще отида да повикам Мария.', set: 'martha',
          do: api => { api.moveNPC('martha', [[DOOR[0] + 1.6, DOOR[1] - 1]], null, 2); api.toast('Марта отива в къщи да повика сестра си.'); } },
        done: { say: f => f.raised ? 'Брат ми е жив! Жив е!' : 'Учителят е тук и те вика, Марийо…' }
      } },
    { id: 'mary', name: 'Мария от Витания', x: DOOR[0] + 0.4, z: DOOR[1] + 1.2, yaw: Math.PI / 2, look: LOOK.mary2, mobile: true,
      marker: f => f.martha && !f.mary, start: f => f.mary ? 'done' : 'a',
      nodes: {
        a: { say: 'Господи, ако Ти беше тук, брат ми нямаше да умре… (тя пада в краката Му и плаче)', do: api => { api.npc('mary').pose = 'kneel'; sfx('crowd'); },
          choices: [{ t: '„Къде сте го положили?“', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: 'Мария плаче. Плачат и юдеите, дошли с нея. Исус се натъжава дълбоко.', quote: 'JHN.11.35', set: 'mary',
          do: api => { const m = api.npc('mary'); m.pose = null; api.moveNPC('mary', [[STONE[0] - 2, STONE[1] + 4]], null, 1.4); api.moveNPC('martha', [[STONE[0] + 3, STONE[1] + 4]], null, 1.4); api.toast('„Господи, ела и виж.“ Гробът е зад къщата, в скалата.'); } },
        done: { say: f => f.raised ? 'Ти си възкресението и животът. Сега го видях с очите си.' : 'Ела, Господи… ела и виж.' }
      } },
    { id: 'laz', name: 'Лазар', x: STONE[0] + 1.6, z: STONE[1] + 0.6, yaw: 0, mobile: true,
      look: { kind: 'man', beard: true, robe: '#efe9dc', robe2: '#e8e2d2', head: '#efe9dc', belt: '#d8d0bc' },
      hidden: f => !f.raised, marker: f => f.raised && !f.finished, start: () => 'a',
      nodes: {
        a: { say: 'Учителю… Чух гласа Ти. В тъмнината, в тишината… чух как ме викаш по име. И излязох.',
          choices: [{ t: 'Прегърни приятеля си', go: 'b' }] },
        b: { name: 'Разказвач', style: 'narr', say: { k: 'Мнозина, които видели това, повярвали в Исус. Но някои отишли при фарисеите и им разказали всичко.', t: 'Много от юдеите, които видяха станалото, повярваха в Него. А някои отидоха при фарисеите. От този ден първосвещениците решиха да убият Исус.', f: 'Мнозина повярваха. Първосвещениците решиха да Го убият.' },
          choices: [{ t: 'Продължи', action: 'finish' }] }
      } },
    { id: 'thomas', name: 'Тома', x: 2, z: 66, yaw: Math.PI, look: LOOK.thomas, mobile: true, start: () => 'a',
      nodes: { a: { say: f => f.raised ? 'Видях го… Видях го! Мъртъв четири дни, и излезе!' : 'Казах на другите: „Да идем и ние, да умрем с Него.“ Юдея е опасна за нас.' } } },
    ...MOURN.map(([x, z], i) => ({ id: 'mo' + i, name: ['Съседката', 'Старецът', 'Приятелят на Лазар'][i], x, z, yaw: Math.PI, mobile: true,
      look: [{ kind: 'woman', robe: '#3a3a3a', robe2: '#4a4a4a', head: '#2a2a2a' }, { kind: 'man', beard: true, old: true, robe: '#5a5048' }, { kind: 'man', beard: true, robe: '#4a5a6a' }][i],
      start: f => f['m' + i] ? 'done' : 'a',
      nodes: {
        a: { say: ['Лазар беше добър човек. Винаги имаше хляб за бедните…', 'Четири дни… Вече няма надежда.', 'Той ми беше като брат. Защо Учителят не дойде по-рано?'][i],
          choices: [{ t: ['Сложи ръка на рамото ѝ', 'Седни до него за малко', '„Ще видиш славата Божия.“'][i], set: 'm' + i, go: 'done', do: () => sfx('chime') }] },
        done: { say: ['Благодаря Ти, Учителю. Стана ми по-леко.', 'Може би… може би има надежда.', 'Ще чакам и ще гледам.'][i] }
      } }))
  ],

  setup(api) {
    MOURN.forEach((_, i) => { if (!api.flags['m' + i]) api.npc('mo' + i).pose = 'sit'; });
    crowd(api, { x: STONE[0], z: STONE[1] + 6, n: 12, r1: 3, r2: 7, arc: [-1.2, 1.2], face: [STONE[0], STONE[1]], poses: [null, 'pray', 'kneel'], seed: 191 });
    if (api.flags.raised) { api.world.refs.stone.position.x = TX + 3.2; api.world.refs.stone.position.y = 1.4; }
    if (api.flags.raised || api.flags._roll) { const b = api.world.refs.stoneBox; if (b) b.minX = b.maxX = 1e9; }
  },
  update(api, dt, t) {
    if (!api.flags.martha) follow(api, ['thomas'], t);
    const s = api.world.refs.stone; if (api.flags._roll && api.world.refs.stoneBox) api.world.refs.stoneBox.minX = api.world.refs.stoneBox.maxX = 1e9; if (api.flags._roll && s.position.x < TX + 3.2) { s.position.x += dt * 1.1; s.rotation.y -= dt * 0.8; }
  },

  quiz: [
    { q: 'Колко дни е бил Лазар в гроба?', a: ['Един', 'Три', 'Четири'], ok: 2, why: 'Йоан 11:17.' },
    { q: 'Какво казва Исус на Марта?', a: ['„Аз съм възкресението и животът.“', '„Не плачи.“', '„Ще дойда утре.“'], ok: 0, why: 'Йоан 11:25.' },
    { q: 'Кой е най-краткият стих в Евангелието?', a: ['„Исус се просълзи.“', '„Лазаре, излез вън!“', '„Аз съм пътят.“'], ok: 0, why: 'Йоан 11:35: Исус плаче с плачещите.' },
    { q: 'Какво казва Исус, когато Лазар излиза?', a: ['„Бягайте!“', '„Развържете го, оставете го да ходи.“', '„Върни се в гроба.“'], ok: 1, why: 'Йоан 11:44.' }
  ]
};

function atTomb(api) {
  api.say([
    { name: 'Разказвач', style: 'narr', say: 'Гробът е пещера в скалата. Входът е затворен с голям кръгъл камък.' },
    { name: 'Исус', say: '„Отместете камъка.“' },
    { name: 'Марта', voice: 'woman', say: 'Господи, вече мирише, защото е от четири дни в гроба…' },
    { name: 'Исус', say: '„Не ти ли казах, че ако вярваш, ще видиш славата Божия?“' }
  ], () => { api.set('atTomb'); api.flags._roll = true; sfx('thunder'); api.toast('Мъжете отместват камъка. Застани пред гроба.'); });
}

function raise(api) {
  api.activity('pray', { at: [STONE[0], STONE[1] + 2.2], y: 0.9, yaw: 0 }, () => {
    api.cine([
      { cam: [STONE[0] + 2, 1.6, STONE[1] + 5], look: [STONE[0], 1.4, STONE[1] - 2], dur: 7, name: 'Исус', text: 'Исус вдига очи към небето:', quote: 'JHN.11.41' },
      { cam: [STONE[0] - 1, 1.7, STONE[1] + 3.5], look: [STONE[0], 1.3, STONE[1] - 2.4], dur: 6, name: 'Исус', text: 'Исус извиква със силен глас:', quote: 'JHN.11.43', sfx: 'thunder', music: 'holy' },
      { cam: [STONE[0] + 3, 1.5, STONE[1] + 4], look: [STONE[0], 1.2, STONE[1] - 1.5], dur: 7, sfx: 'crowd',
        do: a => { a.set('raised'); a.update(); a.place('laz', STONE[0] - 0.1, STONE[1] - 5.5, 0); a.moveNPC('laz', [[STONE[0] - 0.1, STONE[1] - 1.4], [STONE[0] + 1.6, STONE[1] + 0.6]], null, 0.9); },
        text: { k: 'И мъртвецът излязъл, повит по ръцете и краката с погребални пелени, а лицето му – обвито с кърпа.', t: 'Умрелият излиза, повит по ръцете и нозете с пелени, и лицето му обвито с кърпа.', f: 'Лазар излиза от гроба.' } },
      { cam: [STONE[0] + 4, 1.7, STONE[1] + 5], look: [STONE[0] + 1.6, 1.3, STONE[1] + 0.6], dur: 6, name: 'Исус', text: 'Исус казва на хората:', quote: 'JHN.11.44',
        do: a => { a.npc('martha').pose = 'praise'; a.npc('mary').pose = 'kneel'; } }
    ], () => { api.reward({ id: 'laz19', fact: 'tombs' }); api.toast('Лазар е жив! Поговори с него.'); });
  });
}
