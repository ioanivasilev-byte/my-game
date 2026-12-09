// ГЛАВА 10: Синагогата в Назарет (Лука 4:16-30).
import { sfx } from '../audio.js';
import { NAZ } from '../world/nazareth.js';
import { LOOK, HANDS, crowd } from '../data/people.js';

const [SX, SZ] = NAZ.synagogue;
const LECT = [SX, SZ + 0.6];
const HAZ = [SX + 1.8, SZ + 1.2];
const MARY = [NAZ.mary[0] - 2, NAZ.mary[1] + 6];

export default {
  n: 10,
  world: 'nazareth',
  title: 'Глава 10 · Синагогата в Назарет',
  eye: 1.68, hands: HANDS, music: 'day', life: false,
  spawn: { x: 0, z: 80, yaw: 0 },
  next: 'Исус напуска Назарет и се заселва в Капернаум, при езерото.',

  introCine: [
    { fade: true, title: 'Глава 10', sub: 'Синагогата в Назарет', cam: [30, 18, 90], to: [20, 14, 70], look: [0, 2, 0], dur: 6 },
    { cam: [6, 3, 40], look: [0, 1.5, 20], dur: 8,
      text: { k: 'Исус се върнал в Назарет, където бил отраснал. Всички в селото Го познавали от малък.', t: 'Исус се връща в Назарет. Слухът за чудесата Му в Кана и Капернаум е стигнал преди Него. Събота е.', f: 'Назарет. Събота. Всички са чули за чудесата в Капернаум.' } }
  ],

  objectives: [
    { text: 'Влез в синагогата, както правиш всяка събота', done: f => f.inside, at: [SX, SZ + 7] },
    { text: 'Вземи свитъка от служителя', done: f => f.scrollGiven, show: f => f.inside, at: [HAZ[0], HAZ[1] + 1.3] },
    { text: 'Прочети от пророк Исая', done: f => f.read, show: f => f.scrollGiven, at: [LECT[0], LECT[1] + 1.5] },
    { text: 'Отговори на хората', done: f => f.rejected, show: f => f.read, at: [SX - 2, SZ + 4] },
    { text: 'Сбогувай се с майка Си', done: f => f.finished, show: f => f.passed, at: [MARY[0], MARY[1] + 1.5] },
    { text: 'По желание: поздрави майка Си, преди да влезеш', skip: ['t_mary'], done: f => f.t_mary, show: f => !f.inside, at: [MARY[0], MARY[1] + 1.5] },
    { text: 'По желание: разгледай работилницата на Йосиф', done: f => f.shop, show: f => !f.inside, at: [NAZ.workshop[0], NAZ.workshop[1] + 4] },
    { text: 'По желание: поговори с приятеля от детството', skip: ['t_friend'], done: f => f.t_friend, at: [-6, 30] }
  ],

  zones: [
    { id: 'in', x: SX, z: SZ + 7, r: 3, when: f => !f.inside,
      enter: api => api.say([{ name: 'Разказвач', style: 'narr', say: 'Синагогата е пълна. Всички се обръщат. Шепот: „Това е Той! Синът на Йосиф!“' }], () => api.set('inside')) },
    { id: 'shop', x: NAZ.workshop[0], z: NAZ.workshop[1] + 4, r: 3, when: f => !f.shop,
      enter: api => { api.set('shop'); api.say([{ name: 'Разказвач', style: 'narr', say: 'Работилницата е тиха. Тезгяхът, длетата, мирисът на кедрово дърво… Тук Исус е работил години наред, рамо до рамо с Йосиф.' }], () => api.fact('carpenter')); } }
  ],

  npcs: [
    { id: 'hazzan', name: 'Служителят на синагогата', x: HAZ[0], z: HAZ[1], yaw: Math.PI, look: { kind: 'man', beard: true, old: true, robe: '#efe6d2', robe2: '#2f4a8a', head: '#efe6d2' }, mobile: true, solid: true,
      marker: f => f.inside && !f.scrollGiven, start: f => f.scrollGiven ? 'done' : 'a',
      nodes: {
        a: { say: 'Ешуа бен Йосиф! Днес Ти ще четеш от Пророците. Ето свитъкът на пророк Исая.',
          choices: [{ t: 'Вземи свитъка и застани на бемата', set: 'scrollGiven' }] },
        done: { say: 'Чети, равви. Всички слушат.' }
      } },
    { id: 'elder', name: 'Старецът Елиуд', x: SX - 2, z: SZ + 3, yaw: 0.4, look: { kind: 'man', beard: true, old: true, robe: '#6b5541', robe2: '#8a7a62', head: '#d9cdb2' }, mobile: true, solid: true,
      marker: f => f.read && !f.rejected, start: f => f.rejected ? 'done' : f.read ? 'a' : 'early',
      nodes: {
        early: { say: 'Помня Те като малко момче, Ешуа. Седеше на тази пейка и задаваше въпроси.' },
        a: { say: 'Хубаво говори… Но не е ли Този синът на Йосиф? Не познаваме ли майка Му и братята Му?',
          choices: [{ t: '„Истина ви казвам: никой пророк не е приет в отечеството си.“', go: 'b' }] },
        b: { quote: 'LUK.4.24', name: 'Разказвач', style: 'narr', say: 'Исус им напомня как Илия бил пратен при вдовица в Сарепта Сидонска, а Елисей изцелил сириеца Нееман. Хората разбират: Божията милост е и за другите народи. Синагогата избухва в гняв.',
          choices: [{ t: 'Остани спокоен', do: api => rejected(api) }] },
        done: { say: '…' }
      } },
    { id: 'mary', name: 'Мария', x: MARY[0], z: MARY[1], yaw: Math.PI, look: LOOK.mary, mobile: true, solid: true,
      marker: f => (!f.inside && !f.t_mary) || f.passed, start: f => f.passed ? 'end' : f.inside ? 'wait' : 'a',
      nodes: {
        a: { say: { k: 'Сине мой! Добре дошъл у дома. Днес всички ще дойдат в синагогата да Те чуят.', t: 'Сине! Целият Назарет говори за Тебе. Някои се гордеят, а други… завиждат. Пази се.', f: 'Целият Назарет говори за Тебе. Пази се, сине.' }, set: 't_mary' },
        wait: { say: 'Чакам Те, сине.' },
        end: { say: { k: 'Видях всичко. Сърцето ме боли, но знам, че Бог е с Тебе. Иди, сине.', t: 'Видях как Те изведоха. Помня думите на стареца Симеон: „И на тебе самата меч ще прониже душата.“ Иди, сине. Бог е с Тебе.', f: 'Видях всичко. Иди, сине. Бог е с Тебе.' },
          choices: [{ t: 'Прегърни я и тръгни към Капернаум', action: 'finish' }] }
      } },
    { id: 'friend', name: 'Яков, приятелят от детството', x: -6, z: 28.5, yaw: Math.PI, look: { kind: 'man', beard: true, robe: '#5a6b8a', robe2: '#8a6a45' }, mobile: true,
      marker: f => !f.t_friend, start: f => f.t_friend ? 'done' : 'a',
      nodes: {
        a: { say: 'Ешуа! Помниш ли криеницата при извора? Винаги ме намираше пръв!', choices: [{ t: 'Помня! Ти се криеше зад делвите.', set: 't_friend' }, { t: 'Радвам се да те видя, приятелю.', set: 't_friend' }] },
        done: { say: 'Казват, че в Капернаум си изцелил болни… Направи и тук нещо, да видим!' }
      } }
  ],

  spots: [
    { x: LECT[0], z: LECT[1] + 1.5, model: 'none', label: 'Разгъни свитъка', when: f => f.scrollGiven && !f.read,
      act: api => api.activity('scroll', { at: [LECT[0], LECT[1] + 0.2], y: 1.15, yaw: 0, eye: 0.6 }, () => readIsaiah(api)) }
  ],

  setup(api) {
    // хората в синагогата: на пейките и на пода
    crowd(api, { x: SX, z: SZ + 1, n: 18, r1: 3.6, r2: 6.2, face: [SX, SZ + 1], arc: [-1.9, 1.9], poses: ['sit', 'sit', 'sit', null], seed: 10 });
    api.npc('elder').pose = 'sit';
  },

  quiz: [
    { q: 'От коя книга чете Исус в синагогата?', a: ['От Мойсей', 'От пророк Исая', 'От Псалмите'], ok: 1, why: 'Лука 4:17. Исая 61:1-2.' },
    { q: 'Какво казва Исус, след като прочита?', a: ['„Днес се изпълни това писание“', '„Това ще стане след сто години“', '„Не разбирам това“'], ok: 0, why: 'Лука 4:21.' },
    { q: 'Защо хората в Назарет не вярват?', a: ['Защото Го познават от малък', 'Защото е много стар', 'Защото не е чел добре'], ok: 0, why: 'Лука 4:22: „Не е ли Този син Иосифов?“' },
    { q: 'Какво става, когато искат да Го хвърлят от хълма?', a: ['Той бяга', 'Минава посред тях и си отива', 'Скача'], ok: 1, why: 'Лука 4:30.' }
  ]
};

function readIsaiah(api) {
  api.cine([
    { cam: [SX + 2.6, 1.7, SZ + 4.4], look: [SX, 1.5, LECT[1]], dur: 9, do: a => { a.flags._jes = true; a.update(); },
      name: 'Исус', text: 'Исус чете на глас:', quote: 'LUK.4.18' },
    { cam: [SX - 4, 1.4, SZ + 6], look: [SX, 1.4, SZ + 1], dur: 6,
      text: { k: 'Исус навил свитъка и седнал. Всички в синагогата Го гледали и чакали.', t: 'Исус навива свитъка, връща го на служителя и сяда, както седи учителят. Очите на всички са вперени в Него.', f: 'Исус навива свитъка и сяда. Всички очи са вперени в Него.' } },
    { cam: [SX + 1, 1.5, SZ + 3.6], look: [SX, 1.3, LECT[1]], dur: 6, name: 'Исус', text: '„Днес се изпълни това писание, което чухте.“', quote: 'LUK.4.21' }
  ], () => { api.flags._jes = false; api.set('read'); api.toast('Шепот минава по пейките. Старецът Елиуд пръв проговаря.'); });
}

function rejected(api) {
  setTimeout(() => api.cine([
    { cam: [SX + 4, 2, SZ + 6], look: [SX, 1.4, SZ + 1], dur: 5, sfx: 'crowd', music: 'tense',
      text: { k: 'Хората се разгневили. Изкарали Исус от синагогата и Го повели към ръба на хълма.', t: 'Всички в синагогата се изпълват с гняв. Стават, изтласкват Го извън града и Го водят до стръмнината на хълма, на който е построен Назарет.', f: 'Изтласкват Го извън града, до стръмнината на хълма.' } },
    { fade: true, cam: [40, 6, -50], to: [38, 5, -46], look: [48, 0, -60], dur: 6, text: 'Ръбът на скалата. Долу е долината. Тълпата крещи.' },
    { cam: [36, 1.7, -44], look: [44, 1.6, -52], dur: 8, music: 'holy',
      text: { k: 'Но Исус минал спокойно през тях и си отишъл. Никой не посмял да Го спре.', t: 'Но Той минава посред тях и си отива. Часът Му още не е дошъл.', f: 'Той минава посред тях и си отива.' }, quote: 'LUK.4.30' }
  ], () => {
    api.set('rejected'); api.set('passed');
    api.engine.setPlayer(MARY[0] + 1, MARY[1] + 8, Math.PI);
    api.toast('Мария те чака пред дома си.');
  }), 50);
}
