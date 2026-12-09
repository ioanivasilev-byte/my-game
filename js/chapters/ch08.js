// ГЛАВА 8: Никодим през нощта (Йоан 3:1-21).
import { sfx } from '../audio.js';
import { JERUSALEM } from '../world/jerusalem.js';
import { LOOK, HANDS, follow } from '../data/people.js';

const YARD = [-41.5, 30];
const BEG = [4, 58];

export default {
  n: 8,
  world: 'jerusalem', worldOpts: { time: 'night' },
  title: 'Глава 8 · Никодим през нощта',
  eye: 1.68, hands: HANDS, music: 'night', amb: 'night', life: false, wanderers: false,
  spawn: { x: 0, z: 78, yaw: 0 },
  next: 'След празника Исус тръгва обратно към Галилея, през Самария.',

  introCine: [
    { fade: true, title: 'Глава 8', sub: 'Никодим през нощта', cam: [0, 22, 110], to: [0, 18, 96], look: [0, 4, 0], dur: 6 },
    { cam: [6, 3, 70], look: [0, 4, 62], dur: 8,
      text: { k: 'Наближава Пасха. В Йерусалим са дошли хиляди хора. Нощта е тиха и звездна.', t: 'Пасха събира в Йерусалим поклонници от целия свят. Нощем градът утихва; само стражата обикаля по стените.', f: 'Пасха в Йерусалим. Нощ.' } },
    { fade: true, cam: [0, 1.68, 78], look: [0, 1.6, 60], dur: 4, text: 'Учениците Те чакат в къщата, където сте отседнали, в западната част на града.' }
  ],

  objectives: [
    { text: 'Влез в града и иди в двора на къщата, където сте отседнали', done: f => f.home, at: [YARD[0] + 2, YARD[1] - 4] },
    { text: 'Посрещни нощния гост', done: f => f.nico, show: f => f.home, at: [YARD[0], YARD[1] + 1.5] },
    { text: 'Поговори с Йоан', done: f => f.finished, show: f => f.nico, at: [YARD[0] + 2.5, YARD[1] - 1] },
    { text: 'По желание: дай хляб на просяка при портата', done: f => f.beggar, at: [BEG[0], BEG[1] + 1.5] },
    { text: 'По желание: поговори с поклонниците', skip: ['t_pilg'], done: f => f.t_pilg, at: [-20, 10.5] },
    { text: 'По желание: помоли се под звездите', done: f => f.stars, show: f => f.home, at: [YARD[0] + 3, YARD[1] + 5] }
  ],

  zones: [
    { id: 'home', x: YARD[0] + 2, z: YARD[1] - 4, r: 5, when: f => !f.home,
      enter: api => api.say([
        { name: 'Йоан', say: 'Учителю, най-сетне! Другите спят. Аз не мога: в града всички говорят за Тебе.' },
        { name: 'Йоан', say: 'Чакай… някой идва по уличката. Загърнат е с плащ, сякаш не иска да го познаят.' }
      ], () => { api.set('home'); api.flags._nico = true; api.moveNPC('nico', [[-36, 12], [-38, 24], [YARD[0], YARD[1] + 1]], n => { api.npc('nico').obj.rotation.y = 0; api.update(); }, 1.2); api.update(); }) }
  ],

  spots: [
    { x: YARD[0] + 3, z: YARD[1] + 5, model: 'none', label: 'Помоли се под звездите', when: f => f.home && !f.stars,
      act: api => { api.set('stars'); api.pray(); } }
  ],

  npcs: [
    { id: 'john', name: 'Йоан', x: YARD[0] + 2.5, z: YARD[1] - 2, yaw: Math.PI, look: LOOK.john, mobile: true, solid: true,
      marker: f => f.nico && !f.finished, start: f => f.nico ? 'end' : 'a',
      nodes: {
        a: { say: 'Тихо е тази нощ. Само щурците пеят.' },
        end: { say: { k: 'Учителю, Никодим е важен учител. Но си отиде замислен. Мислиш ли, че ще повярва?', t: 'Никодим е от Синедриона… Мислиш ли, че ще повярва? Ти му каза толкова много.', f: 'Мислиш ли, че Никодим ще повярва?' },
          choices: [{ t: 'Семето е посято. Утре тръгваме за Галилея, през Самария.', action: 'finish' }] }
      } },
    { id: 'nico', name: 'Никодим', x: -36, z: 2, yaw: 0, look: { kind: 'man', beard: true, old: true, robe: '#2a3050', robe2: '#c9b48a', head: '#3a3a5a' }, mobile: true, solid: true,
      hidden: f => !f._nico && !f.nico,
      marker: f => f.home && !f.nico, start: f => f.nico ? 'done' : 'a',
      nodes: {
        a: { say: 'Никодим сваля плаща от главата си и казва тихо:', quote: 'JHN.3.2',
          choices: [{ t: '„Ако някой не се роди свише, не може да види царството Божие.“', go: 'b' }] },
        b: { quote: 'JHN.3.3', noGive: false, say: 'Как може човек да се роди, когато е стар? Нима може втори път да влезе в утробата на майка си?',
          choices: [{ t: '„Ако някой не се роди от вода и Дух, не може да влезе в царството Божие.“', go: 'c' }] },
        c: { name: 'Разказвач', style: 'narr', say: 'В този миг полъх на вятъра минава през двора. Пламъкът на светилника трепва, листата на маслината шумолят.', do: () => sfx('whoosh'),
          choices: [{ t: '„Вятърът духа, където иска…“', go: 'd' }] },
        d: { name: 'Исус', say: 'Ето, Никодиме:', quote: 'JHN.3.8', next: 'e' },
        e: { say: 'Как може да бъде това? Аз съм учител в Израил, а не разбирам…',
          choices: [{ t: '„Бог толкова възлюби света…“', go: 'f' }] },
        f: { name: 'Исус', say: 'Исус гледа звездите и казва:', quote: 'JHN.3.16', next: 'g' },
        g: { say: { k: 'Никодим дълго мълчи. После тихо казва: „Благодаря Ти, Учителю. Ще мисля за това.“', t: 'Ще мисля над думите Ти, Учителю. Цял живот изучавам Закона, но тази нощ чух нещо ново.', f: 'Ще мисля над думите Ти, Учителю.' },
          set: 'nico', do: api => { api.moveNPC('nico', [[-38, 24], [-36, 12], [-36, 2]], null, 1.1); api.fact('nicodemus'); } },
        done: { say: 'Мир на Тебе, Учителю.' }
      } },
    { id: 'beggar', name: 'Просякът Нафтали', x: BEG[0], z: BEG[1], yaw: Math.PI, look: { kind: 'man', beard: true, old: true, robe: '#6b5541', robe2: '#4a3a2a' }, mobile: true,
      marker: f => !f.beggar, start: f => f.beggar ? 'done' : 'a',
      nodes: {
        a: { say: 'Милост, добри човече… Не съм ял от вчера. Всички бързат за празника.', choices: [{ t: 'Дай му хляб и сядай за малко при него', set: 'beggar', do: api => api.reward({ id: 'beggar8' }) }] },
        done: { say: 'Бог да Те благослови! Никой не сяда при просяк…' }
      } },
    { id: 'pilg', name: 'Поклонник от Египет', x: -20, z: 9, yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#efe6d2', robe2: '#2f6f8f' }, mobile: true,
      marker: f => !f.t_pilg, start: f => f.t_pilg ? 'done' : 'a',
      nodes: {
        a: { say: 'Вървяхме цял месец от Александрия, за да празнуваме Пасха в Йерусалим! Чух, че вчера някакъв Учител изгонил търговците от Храма.',
          choices: [{ t: 'Храмът е дом за молитва за всички народи.', set: 't_pilg' }, { t: 'Добре дошъл в града на Давид.', set: 't_pilg' }] },
        done: { say: 'Утре ще принесем агнето. Колко звезди има тази нощ!' }
      } }
  ],

  setup(api) {
    const T = api.THREE;
    // светилник в двора, нощни поклонници край огньовете
    const l = new T.PointLight('#ffb862', 2.6, 10, 1.4); l.position.set(YARD[0], 2, YARD[1]); api.scene.add(l);
    for (const [x, z] of [[-20, 6], [20, 7], [-4, 30], [0, 70]]) { const f = new T.PointLight('#ff9040', 2.4, 9, 1.5); f.position.set(x, 0.8, z); api.scene.add(f);
      for (let i = 0; i < 3; i++) { const p = api.addNPC({ x: x + Math.cos(i * 2.1) * 1.4, z: z + Math.sin(i * 2.1) * 1.4, yaw: i * 2.1 + Math.PI, mute: true, look: { kind: i === 2 ? 'woman' : 'man', beard: true, robe: ['#6b5541', '#5a6b8a', '#8a6a45'][i] } }); p.pose = 'sit'; } }
  },

  quiz: [
    { q: 'Кога идва Никодим при Исус?', a: ['На обяд', 'През нощта', 'В събота сутрин'], ok: 1, why: 'Йоан 3:2: „Той дойде при Иисуса през нощта.“' },
    { q: 'Какво казва Исус, че трябва да стане с човека?', a: ['Да стане богат', 'Да се роди свише (отново)', 'Да живее в Храма'], ok: 1, why: 'Йоан 3:3.' },
    { q: 'С какво сравнява Исус Святия Дух?', a: ['С вятъра', 'С камък', 'С огън в пещ'], ok: 0, why: 'Йоан 3:8: „Вятърът духа, дето иска…“' },
    { q: 'Довърши: „Защото Бог толкова възлюби света, че…“', a: ['…даде Своя Единороден Син', '…изпрати потоп', '…построи Храма'], ok: 0, why: 'Йоан 3:16.' }
  ]
};
