// Каталог и цени. Всичко, което клиентът може да избира, се редактира тук.
// Цените са примерни, в евро, освен където е посочен източник.

export const LIMITS = { min: 50, max: 240 };

export const VENUES = {
  beach:    { name: 'Морски бряг',      note: 'Пясък, палми и хоризонт', price: 4200 },
  vineyard: { name: 'Лозарско имение',  note: 'Редове лозя и кипариси',  price: 3600 },
  mountain: { name: 'Планинска поляна', note: 'Борова гора и върхове',   price: 2900 },
  hall:     { name: 'Бална зала',       note: 'Високи прозорци и полилеи', price: 5200 },
};

// Поводът сменя думите в планера и в офертата
export const EVENTS = {
  wedding: { name: 'Сватба',       of: 'СВАТБА',              seats: 'Церемония', main: 'Прием',   head: 'Младоженци',    who: 'Имена на двойката' },
  baptism: { name: 'Кръщене',      of: 'КРЪЩЕНЕ',             seats: 'Ритуал',    main: 'Обяд',    head: 'Почетна маса',  who: 'Име на детето' },
  birthday:{ name: 'Рожден ден',   of: 'РОЖДЕН ДЕН',          seats: 'Програма',  main: 'Празник', head: 'Рожденик',      who: 'Кой празнува' },
  prom:    { name: 'Бал',          of: 'АБИТУРИЕНТСКИ БАЛ',   seats: 'Изпращане', main: 'Вечеря',  head: 'Абитуриенти',   who: 'Име или клас' },
  company: { name: 'Фирмено',      of: 'ФИРМЕНО СЪБИТИЕ',     seats: 'Презентация', main: 'Вечеря', head: 'Почетна маса', who: 'Фирма' },
};

export const LIGHTS = {
  day:    { name: 'Дневна светлина', short: 'Ден',    price: 0 },
  golden: { name: 'Златен час',      short: 'Залез',  price: 900 },
  night:  { name: 'Вечер на свещи',  short: 'Вечер',  price: 1400 },
};

export const MENUS = {
  classic: { name: 'Традиционно меню',      note: 'Салата, предястие, основно', price: 48 },
  garden:  { name: 'Градинска вечеря',      note: 'Сезонно, на споделени плата', price: 62 },
  tasting: { name: 'Дегустационно меню',    note: 'Пет ястия с напитки към тях', price: 88 },
};

export const DRINKS = {
  soft: { name: 'Безалкохолни',      note: 'Вода, сокове, кафе',        price: 9 },
  wine: { name: 'Вино и ракия',      note: 'Плюс безалкохолните',       price: 22 },
  open: { name: 'Отворен бар',       note: 'Коктейли през цялата вечер', price: 38 },
};

// Добавки без 3D модел. per: 'guest' се умножава по гостите, 'table' по масите; max > 1 = брой по избор
export const GROUPS = {
  food:   'Хапване и напитки',
  ritual: 'Ритуал и традиции',
  music:  'Музика и програма',
  media:  'Снимки и видео',
  beauty: 'Букети и красота',
  paper:  'Покани и подаръци',
  dress:  'Детайли по масите',
  care:   'Организация и транспорт',
  other:  'За други поводи',
};
const s = (g, name, price, per, max) => ({ g, name, price, per, max: max || 1 });
export const SERVICES = {
  prosecco: s('food', 'Просеко за добре дошли', 5, 'guest'),
  canape:   s('food', 'Хапки за посрещане', 8, 'guest'),
  cheese:   s('food', 'Щанд със сирена и мезета', 6, 'guest'),
  sweets:   s('food', 'Сладък бюфет', 7, 'guest'),
  banitsa:  s('food', 'Баница с късмети', 3, 'guest'),
  hot:      s('food', 'Кафе и чай след вечерята', 3, 'guest'),
  late:     s('food', 'Среднощна закуска', 6, 'guest'),
  fountain: s('food', 'Шоколадов фонтан', 290),
  kidmenu:  s('food', 'Детско меню', 26, 0, 60),
  vegan:    s('food', 'Доплащане за веган меню', 6, 0, 60),

  officiant: s('ritual', 'Изнесен ритуал с водещ', 350),
  bread:     s('ritual', 'Посрещане с питка и мед', 120),
  sand:      s('ritual', 'Пясъчна церемония', 60),
  confetti:  s('ritual', 'Конфети и сапунени балони', 2, 'guest'),
  lanterns:  s('ritual', 'Общо запалване на свещи', 2, 'guest'),
  rings:     s('ritual', 'Кутийка за халките с гравиране', 45),

  host:      s('music', 'Водещ', 900),
  violin:    s('music', 'Цигулка за церемонията', 380),
  sax:       s('music', 'Саксофонист', 450),
  folk:      s('music', 'Народен оркестър', 1800),
  gaida:     s('music', 'Гайдар за посрещането', 250),
  dancers:   s('music', 'Фолклорен ансамбъл', 900),
  lesson:    s('music', 'Уроци за първия танц', 220),
  smoke:     s('music', 'Нисък дим за първия танц', 220),
  stagelight: s('music', 'Сценично осветление', 550),
  firework:  s('music', 'Заря', 1500),

  photo:    s('media', 'Фотограф', 1400),
  photo2:   s('media', 'Втори фотограф', 600),
  video:    s('media', 'Видеозаснемане', 1600),
  drone:    s('media', 'Кадри с дрон', 350),
  sameday:  s('media', 'Клип, готов същата вечер', 500),
  story:    s('media', 'Предсватбена фотосесия', 320),
  album:    s('media', 'Печатен албум', 280),
  instant:  s('media', 'Моментни снимки за гостите', 240),
  stream:   s('media', 'Предаване на живо', 450),

  bouquet:  s('beauty', 'Булчински букет', 110),
  toss:     s('beauty', 'Букет за хвърляне', 45),
  boutonn:  s('beauty', 'Бутониера', 12, 0, 30),
  wrist:    s('beauty', 'Гривна за шаферка', 16, 0, 12),
  petals:   s('beauty', 'Розови листа по пътеката', 90),
  makeup:   s('beauty', 'Грим за булката', 180),
  hair:     s('beauty', 'Прическа за булката', 130),
  glam:     s('beauty', 'Грим и прическа за гостенка', 95, 0, 12),

  invite:   s('paper', 'Печатни покани', 4, 'guest'),
  site:     s('paper', 'Онлайн покана с потвърждение', 120),
  favor:    s('paper', 'Подарък за всеки гост', 5, 'guest'),
  book:     s('paper', 'Книга за пожелания', 60),
  fans:     s('paper', 'Ветрила за церемонията', 2, 'guest'),
  slippers: s('paper', 'Кошница с пантофки за танци', 140),

  charger:  s('dress', 'Златни подложни чинии', 2, 'guest'),
  linen:    s('dress', 'Ленени салфетки', 2, 'guest'),
  sash:     s('dress', 'Панделки на столовете', 3, 'guest'),
  namecard: s('dress', 'Картички с имена', 1, 'guest'),
  menucard: s('dress', 'Печатно меню', 1, 'guest'),
  number:   s('dress', 'Номера на масите', 5, 'table'),
  runner:   s('dress', 'Тишлайфер', 9, 'table'),
  morecandle: s('dress', 'Още свещи на масите', 12, 'table'),

  candleset: s('other', 'Свещ и кърпа за кръщене', 65),
  handprint: s('other', 'Рамка с отпечатък на детето', 40),
  animator: s('other', 'Аниматор за деца', 160, 0, 3),
  magic:    s('other', 'Фокусник', 280),
  pinata:   s('other', 'Пинята с лакомства', 45),
  facepaint: s('other', 'Рисуване на лица', 120),
  numbers:  s('other', 'Светещи цифри за годишнина', 90),
  crown:    s('other', 'Корона и лента за абитуриент', 35),
  redcarpet: s('other', 'Червен килим и колчета', 140),
  branding: s('other', 'Брандиране с фирмено лого', 420),
  badges:   s('other', 'Бадж за всеки гост', 2, 'guest'),
  pause:    s('other', 'Кафе пауза', 7, 'guest'),
  translate: s('other', 'Симултанен превод', 680),
  quiz:     s('other', 'Отборна игра с водещ', 390),

  plan:     s('care', 'Координатор на деня', 800),
  fullplan: s('care', 'Пълна организация до деня', 2400),
  bus:      s('care', 'Автобус за гостите', 650, 0, 4),
  retro:    s('care', 'Лимузина с шофьор', 380),
  cardecor: s('care', 'Украса на автомобила', 90),
  suite:    s('care', 'Апартамент за младоженците', 220),
  sitter:   s('care', 'Детегледачка', 180, 0, 4),
  valet:    s('care', 'Паркиране на колите', 480),
  guard:    s('care', 'Охрана', 260, 0, 4),
  medic:    s('care', 'Медицинско лице', 240),
  rain:     s('care', 'Резервна шатра при дъжд', 1900),
  toilets:  s('care', 'Луксозни мобилни тоалетни', 600),
  power:    s('care', 'Генератор', 280),
  clean:    s('care', 'Почистване след събитието', 350),
};

// Наемите са по публикуваните цени на Classic Catering Company и Той и Тя към 22.12.2026.
// Масите са с бяла покривка; дългата е от две маси по 180 см. Кросбек е примерна цена.
export const TABLES = {
  round: { name: 'Кръгли', price: { 8: 25, 10: 25, 12: 25 } },
  long:  { name: 'Дълги',  price: { 8: 28, 10: 28, 12: 28 } },
};
export const SIZES = [8, 10, 12];

export const CHAIRS = {
  cross:   { name: 'Кросбек',    price: 6,  swatch: '#8a5f3c' },
  chiavari:{ name: 'Шивари',     price: 4,  swatch: '#cfa75a' },
  white:   { name: 'Бял сгъваем', price: 2, swatch: '#f2efe8' },
};

export const LINENS = {
  ivory: { name: 'Слонова кост', hex: '#f3ebdc', price: 15 },
  white: { name: 'Бяло',         hex: '#fbfaf7', price: 0 },
  sage:  { name: 'Градински чай', hex: '#a9b49a', price: 15 },
  rose:  { name: 'Пудра',        hex: '#e2bdb4', price: 15 },
  wine:  { name: 'Бордо',        hex: '#6d2433', price: 15 },
};

// Три тона цвят и един за листата
export const PALETTES = {
  blush:  { name: 'Пудра и крем',      c: ['#f1c4c0', '#fbeee2', '#d98f92'], leaf: '#6f8558', price: 420 },
  ivory:  { name: 'Бяло и зелено',     c: ['#fffaf0', '#f6efdc', '#ffffff'], leaf: '#5d7a4b', price: 380 },
  wine:   { name: 'Бордо и праскова',  c: ['#8c1f35', '#eaa27e', '#c4485a'], leaf: '#56683f', price: 460 },
  lilac:  { name: 'Лавандула',         c: ['#b9a2d6', '#e8def2', '#8768ad'], leaf: '#74876a', price: 390 },
  sunset: { name: 'Теракота',          c: ['#d9703f', '#f2bd72', '#f6dfc0'], leaf: '#7d8350', price: 410 },
  sea:    { name: 'Синьо и бяло',      c: ['#7f9fcb', '#ffffff', '#c9d9ee'], leaf: '#6b8a6c', price: 520 },
};

export const CENTERS = {
  low:    { name: 'Нисък букет',      price: 45 },
  tall:   { name: 'Висок букет',      price: 85 },
  candle: { name: 'Свещи и зеленина', price: 32 },
};

export const ALTARS = {
  pavilion: { name: 'Павилион с воали', price: 1500 },
  moon:     { name: 'Кръгла арка',      price: 950 },
  boho:     { name: 'Дървена арка',     price: 700 },
};

// Елементи с 3D модел: виждат се в сцената и се местят
export const ITEM_GROUPS = { tech: 'Сцена, звук и светлина', spots: 'Кътове и щандове', comfort: 'Уют на открито' };
const i = (g, name, price, max) => ({ g, name, price, max: max || 1 });
export const ITEMS = {
  dance:    i('tech', 'Дансинг', 900),
  dj:       i('tech', 'DJ пулт', 850),
  band:     i('tech', 'Сцена с жива група', 2600),
  speaker:  i('tech', 'Озвучителна колона', 120, 4),
  piano:    i('tech', 'Роял', 480),
  screen:   i('tech', 'Екран с прожекция', 260),
  lectern:  i('tech', 'Катедра с микрофон', 75),
  letters:  i('tech', 'Светещи букви ОБИЧ', 390),
  sparks:   i('tech', 'Студен фойерверк', 95, 4),
  bar:      i('spots', 'Бар', 600, 2),
  cake:     i('spots', 'Сватбена торта', 480),
  tower:    i('spots', 'Кула от шампанско', 260),
  coffee:   i('spots', 'Количка за кафе', 420),
  icecream: i('spots', 'Количка за сладолед', 380),
  popcorn:  i('spots', 'Количка за пуканки', 220),
  buffet:   i('spots', 'Блок маса', 180, 3),
  car:      i('spots', 'Ретро автомобил за снимки', 320),
  castle:   i('spots', 'Надуваем замък', 240),
  grill:    i('spots', 'Барбекю на живо', 750),
  photo:    i('spots', 'Фотокът', 380),
  booth:    i('spots', 'Видео платформа 360°', 520),
  balloons: i('spots', 'Арка от балони', 340),
  welcome:  i('spots', 'Табела за посрещане', 85),
  gifts:    i('spots', 'Маса за подаръци', 90),
  kids:     i('spots', 'Детски кът', 360),
  hightop:  i('comfort', 'Коктейлна маса', 28, 8),
  olive:    i('comfort', 'Маслиново дърво в саксия', 35, 6),
  lounge:   i('comfort', 'Лаундж', 420, 2),
  swing:    i('comfort', 'Люлка с цветя', 290),
  firepit:  i('comfort', 'Огнище', 210),
  heater:   i('comfort', 'Газов отоплител', 70, 6),
  parasol:  i('comfort', 'Чадър за сянка', 45, 4),
};

export const TEMPLATES = [
  { id: 'seaset',   name: 'Залез край морето',  venue: 'beach',    light: 'golden', palette: 'blush',  altar: 'pavilion', table: 'round', size: 10, chair: 'cross',    linen: 'ivory', center: 'low' },
  { id: 'vine',     name: 'Вечер сред лозята',  venue: 'vineyard', light: 'golden', palette: 'wine',   altar: 'boho',     table: 'long',  size: 12, chair: 'cross',    linen: 'ivory', center: 'candle' },
  { id: 'hall',     name: 'Класика в залата',   venue: 'hall',     light: 'day',    palette: 'ivory',  altar: 'moon',     table: 'round', size: 10, chair: 'chiavari', linen: 'white', center: 'tall' },
  { id: 'pine',     name: 'Поляна под върха',   venue: 'mountain', light: 'day',    palette: 'ivory',  altar: 'boho',     table: 'long',  size: 10, chair: 'cross',    linen: 'white', center: 'low' },
  { id: 'azure',    name: 'Синьо лято',         venue: 'beach',    light: 'day',    palette: 'sea',    altar: 'pavilion', table: 'round', size: 8,  chair: 'white',    linen: 'white', center: 'low' },
  { id: 'lav',      name: 'Лавандулово имение', venue: 'vineyard', light: 'day',    palette: 'lilac',  altar: 'moon',     table: 'round', size: 10, chair: 'chiavari', linen: 'ivory', center: 'low' },
  { id: 'stars',    name: 'Под звездите',       venue: 'mountain', light: 'night',  palette: 'sunset', altar: 'moon',     table: 'round', size: 10, chair: 'cross',    linen: 'sage',  center: 'candle' },
  { id: 'ball',     name: 'Бал на свещи',       venue: 'hall',     light: 'night',  palette: 'wine',   altar: 'pavilion', table: 'round', size: 12, chair: 'chiavari', linen: 'rose',  center: 'tall' },
];

// Какво се брои в сметката. Всичко започва изключено: 3D сцената показва само избраното.
export const FLAGS = ['venue', 'tables', 'chair', 'center', 'altar', 'flowers', 'menu', 'drinks'];
export const FLAG = { venue: 'venue', table: 'tables', size: 'tables', linen: 'tables', chair: 'chair', center: 'center', altar: 'altar', palette: 'flowers', menu: 'menu', drinks: 'drinks' };
export const isOn = (s, k) => !s.on || !!s.on[k];
const flags = (l) => Object.fromEntries(FLAGS.map((k) => [k, l.includes(k) ? 1 : 0]));
// Готов стил: място, маси, столове и украса. Храната и добавките остават, както са
export const styled = (s, t) => ({ ...pick(t), tpl: t.id, on: { ...flags(FLAGS), menu: isOn(s, 'menu') ? 1 : 0, drinks: isOn(s, 'drinks') ? 1 : 0 } });

const zero = (o) => Object.fromEntries(Object.keys(o).map((k) => [k, 0]));
export function initialState() {
  const t = TEMPLATES[0];
  return {
    event: 'wedding', ...pick(t), light: 'day', linen: 'white', tpl: '', on: flags([]), mode: 'reception', guests: LIMITS.min,
    menu: 'garden', drinks: 'wine',
    services: zero(SERVICES),
    items: zero(ITEMS),
    custom: [],     // свои позиции: [{n, p}]
    names: {}, tnames: {},      // имена по маси: { 0: ['Мария', …] }
    budget: 0,
    tables: null,   // null = автоматична подредба, иначе [{x,z,r}]
    moved: {},      // преместена техника: { dj0: {x,z,r} }
  };
}

// Подредба от времето, когато планерът тръгваше с готови неща: махаме каквото човекът не е избирал сам
const WAS = { services: { canape: 1, sweets: 1, photo: 1, host: 1 }, items: { dance: 1, dj: 1, speaker: 2, bar: 1, cake: 1, tower: 1 }, menu: 'garden', drinks: 'wine' };
export function adopt(s) {
  if (!s || s.on) return s; const t = TEMPLATES[0], st = s.tpl && s.tpl !== t.id, dif = (...k) => st || k.some((x) => s[x] !== t[x]);
  const drop = (o, w) => Object.fromEntries(Object.entries(o || {}).map(([k, n]) => [k, w[k] === n ? 0 : n]));
  const on = { venue: dif('venue'), tables: dif('table', 'size', 'linen') || !!s.tables, chair: dif('chair'), center: dif('center'), altar: dif('altar'), flowers: dif('palette'), menu: s.menu !== WAS.menu, drinks: s.drinks !== WAS.drinks };
  return { ...s, on: flags(FLAGS.filter((k) => on[k])), tpl: st ? s.tpl : '', light: dif('light') ? s.light : 'day', linen: dif('linen') ? s.linen : 'white', services: drop(s.services, WAS.services), items: drop(s.items, WAS.items) };
}

export const pick = ({ venue, light, palette, altar, table, size, chair, linen, center }) =>
  ({ venue, light, palette, altar, table, size, chair, linen, center });

// Колко струва една добавка при текущия брой гости и маси
export const cost = (v, n, guests, tables) => v.price * n * (v.per === 'guest' ? guests : v.per === 'table' ? tables : 1);

// picks: избрани пакети от фирми [{label, sum, covers, i}]; заместват нашата примерна цена за същото нещо
export function estimate(s, tableCount, picks = []) {
  const g = s.guests, rows = [], covered = new Set(picks.flatMap((p) => p.covers)), on = (k) => isOn(s, k);
  const add = (group, label, sum, rm) => { if (rm && covered.has(rm)) return; rows.push({ group, label, sum, rm: FLAGS.includes(rm) ? 'on:' + rm : rm === 'linen' ? '' : rm }); };
  if (on('venue')) add('Място и светлина', 'Наем: ' + VENUES[s.venue].name, VENUES[s.venue].price, 'venue');
  if (LIGHTS[s.light].price) add('Място и светлина', 'Осветление: ' + LIGHTS[s.light].name, LIGHTS[s.light].price, 'light');
  if (on('tables')) add('Маси и столове', `${TABLES[s.table].name} маси за ${s.size} × ${tableCount}`, TABLES[s.table].price[s.size] * tableCount, 'tables');
  if (on('tables') && LINENS[s.linen].price) add('Маси и столове', `Покривки „${LINENS[s.linen].name}“ × ${tableCount}`, LINENS[s.linen].price * tableCount, 'linen');
  if (on('chair')) add('Маси и столове', `Столове „${CHAIRS[s.chair].name}“ × ${g}`, CHAIRS[s.chair].price * g, 'chair');
  if (on('center')) add('Цветя и украса', `${CENTERS[s.center].name} × ${tableCount}`, CENTERS[s.center].price * tableCount, 'center');
  if (on('altar')) add('Цветя и украса', 'Олтар: ' + ALTARS[s.altar].name, ALTARS[s.altar].price, 'altar');
  if (on('flowers')) add('Цветя и украса', `Цветя по пътеката, ${PALETTES[s.palette].name.toLowerCase()}`, PALETTES[s.palette].price, 'flowers');
  if (on('menu')) add(GROUPS.food, `${MENUS[s.menu].name} × ${g}`, MENUS[s.menu].price * g, 'menu');
  if (on('drinks')) add(GROUPS.food, `${DRINKS[s.drinks].name} × ${g}`, DRINKS[s.drinks].price * g, 'drinks');
  const list = (groups, cat, st, kind) => { for (const gr in groups) for (const [k, v] of Object.entries(cat)) if (v.g === gr && st[k]) {
    const q = v.per === 'guest' ? g : v.per === 'table' ? tableCount : st[k];
    add(groups[gr], q > 1 ? `${v.name} × ${q}` : v.name, cost(v, st[k], g, tableCount), kind + k);
  } };
  list({ food: GROUPS.food }, SERVICES, s.services, 'svc:');
  list(ITEM_GROUPS, ITEMS, s.items, 'item:');
  const { food, ...rest } = GROUPS; list(rest, SERVICES, s.services, 'svc:');
  picks.forEach((p) => rows.push({ group: 'Избрани фирми', label: p.label, sum: p.sum, rm: 'cart:' + p.i }));
  (s.custom || []).forEach((c, n) => add('Свои позиции', c.n, c.p, 'own:' + n));
  return { rows, total: rows.reduce((a, r) => a + r.sum, 0) };
}
