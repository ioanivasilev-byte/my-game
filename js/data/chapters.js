// Главите от живота на Исус.
// ready: true = главата е изградена. film: true = само филмова сцена (без ходене).
export const PARTS = [
  { id: 'birth', title: 'Рождество' },
  { id: 'young', title: 'Детството и младостта' },
  { id: 'start', title: 'Началото на служението' },
  { id: 'galilee', title: 'В Галилея' },
  { id: 'road', title: 'Пътят към Йерусалим' },
  { id: 'passion', title: 'Страстната седмица' },
  { id: 'easter', title: 'Възкресението' }
];

export const CHAPTERS = [
  { n: 0,  part: 'birth',   title: 'Пролог: Рождество', place: 'Витлеем', ref: 'Лука 2; Матей 2', ready: true, film: true },
  { n: 1,  part: 'young',   title: 'Детето от Назарет', place: 'Назарет', ref: 'Лука 2:39-40', ready: true },
  { n: 2,  part: 'young',   title: 'В дома на Моя Отец', place: 'Йерусалим', ref: 'Лука 2:41-52', ready: true },
  { n: 3,  part: 'young',   title: 'Дърводелецът', place: 'Назарет', ref: 'Марк 6:3', ready: true },
  { n: 4,  part: 'start',   title: 'Кръщението в Йордан', place: 'Река Йордан', ref: 'Матей 3', ready: true },
  { n: 5,  part: 'start',   title: 'Четиридесет дни в пустинята', place: 'Юдейската пустиня', ref: 'Матей 4:1-11', ready: true },
  { n: 6,  part: 'start',   title: '„Елате след Мене“', place: 'Галилейското море', ref: 'Йоан 1; Лука 5', ready: true },
  { n: 7,  part: 'start',   title: 'Сватбата в Кана', place: 'Кана', ref: 'Йоан 2:1-11', ready: true },
  { n: 8,  part: 'start',   title: 'Никодим през нощта', place: 'Йерусалим', ref: 'Йоан 3', ready: true },
  { n: 9,  part: 'start',   title: 'Жената при кладенеца', place: 'Самария', ref: 'Йоан 4', ready: true },
  { n: 10, part: 'galilee', title: 'Синагогата в Назарет', place: 'Назарет', ref: 'Лука 4:16-30', ready: true },
  { n: 11, part: 'galilee', title: 'Капернаум: Изцеленията', place: 'Капернаум', ref: 'Марк 1-2', ready: true },
  { n: 12, part: 'galilee', title: 'Проповедта на планината', place: 'Галилея', ref: 'Матей 5-7', ready: true },
  { n: 13, part: 'galilee', title: 'Бурята утихва', place: 'Галилейското море', ref: 'Марк 4:35-41', ready: true },
  { n: 14, part: 'galilee', title: 'Пет хляба и две риби', place: 'Галилея', ref: 'Йоан 6:1-14', ready: true },
  { n: 15, part: 'galilee', title: 'Ходене по водата', place: 'Галилейското море', ref: 'Матей 14:22-33', ready: true },
  { n: 16, part: 'galilee', title: 'Притчите', place: 'Галилея', ref: 'Лука 10; 15', ready: true },
  { n: 17, part: 'road',    title: 'Преображението', place: 'Високата планина', ref: 'Матей 17:1-9', ready: true },
  { n: 18, part: 'road',    title: 'Закхей и слепият Вартимей', place: 'Йерихон', ref: 'Лука 19; Марк 10', ready: true },
  { n: 19, part: 'road',    title: '„Лазаре, излез вън!“', place: 'Витания', ref: 'Йоан 11', ready: true },
  { n: 20, part: 'passion', title: 'Влизането в Йерусалим', place: 'Йерусалим', ref: 'Матей 21:1-11', ready: true },
  { n: 21, part: 'passion', title: 'Очистването на Храма', place: 'Йерусалим', ref: 'Матей 21:12-17', ready: true },
  { n: 22, part: 'passion', title: 'Тайната вечеря', place: 'Горницата', ref: 'Йоан 13; Лука 22', ready: true },
  { n: 23, part: 'passion', title: 'Гетсимания', place: 'Елеонската планина', ref: 'Матей 26:36-56', ready: true },
  { n: 24, part: 'passion', title: 'Съдът', place: 'Йерусалим', ref: 'Йоан 18-19', ready: true },
  { n: 25, part: 'passion', title: 'Кръстният път', place: 'Голгота', ref: 'Лука 23; Йоан 19', ready: true },
  { n: 26, part: 'easter',  title: 'Той възкръсна!', place: 'Гробът в градината', ref: 'Йоан 20', ready: true }
];

// Всички готови глави са отворени. С all=false се отварят една след друга.
export function isUnlocked(ch, done, all = true) {
  if (ch.n === 0 || all) return true;
  return !!done[ch.n - 1]?.done;
}
