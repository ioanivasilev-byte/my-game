// Каталог и цени. Всичко, което клиентът може да избира, се редактира тук.
// Цените са примерни, в евро.

export const LIMITS = { min: 50, max: 240 };

export const VENUES = {
  beach:    { name: 'Морски бряг',      note: 'Пясък, палми и хоризонт', price: 4200 },
  vineyard: { name: 'Лозарско имение',  note: 'Редове лозя и кипариси',  price: 3600 },
  mountain: { name: 'Планинска поляна', note: 'Борова гора и върхове',   price: 2900 },
  hall:     { name: 'Бална зала',       note: 'Високи прозорци и полилеи', price: 5200 },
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

// per: 'guest' се умножава по броя гости
export const SERVICES = {
  canape: { name: 'Хапки за посрещане', price: 8,  per: 'guest' },
  sweets: { name: 'Сладък бюфет',       price: 7,  per: 'guest' },
  photo:  { name: 'Фотограф',           price: 1400 },
  video:  { name: 'Видеозаснемане',     price: 1600 },
  host:   { name: 'Водещ',              price: 900 },
  plan:   { name: 'Координатор на деня', price: 800 },
  bus:    { name: 'Транспорт за гостите', price: 650 },
};

export const TABLES = {
  round: { name: 'Кръгли', price: 28 },
  long:  { name: 'Дълги',  price: 34 },
};
export const SIZES = [8, 10, 12];

export const CHAIRS = {
  cross:   { name: 'Кросбек',    price: 6,  swatch: '#8a5f3c' },
  chiavari:{ name: 'Киавари',    price: 7,  swatch: '#cfa75a' },
  white:   { name: 'Бял сгъваем', price: 4, swatch: '#f2efe8' },
};

export const LINENS = {
  ivory: { name: 'Слонова кост', hex: '#f3ebdc' },
  white: { name: 'Бяло',         hex: '#fbfaf7' },
  sage:  { name: 'Градински чай', hex: '#a9b49a' },
  rose:  { name: 'Пудра',        hex: '#e2bdb4' },
  wine:  { name: 'Бордо',        hex: '#6d2433' },
};

// Три тона цвят и един за листата
export const PALETTES = {
  blush:  { name: 'Пудра и крем',      c: ['#f1c4c0', '#fbeee2', '#d98f92'], leaf: '#6f8558' },
  ivory:  { name: 'Бяло и зелено',     c: ['#fffaf0', '#f6efdc', '#ffffff'], leaf: '#5d7a4b' },
  wine:   { name: 'Бордо и праскова',  c: ['#8c1f35', '#eaa27e', '#c4485a'], leaf: '#56683f' },
  lilac:  { name: 'Лавандула',         c: ['#b9a2d6', '#e8def2', '#8768ad'], leaf: '#74876a' },
  sunset: { name: 'Теракота',          c: ['#d9703f', '#f2bd72', '#f6dfc0'], leaf: '#7d8350' },
  sea:    { name: 'Синьо и бяло',      c: ['#7f9fcb', '#ffffff', '#c9d9ee'], leaf: '#6b8a6c' },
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

export const ITEMS = {
  dance:   { name: 'Дансинг',          price: 900, max: 1 },
  dj:      { name: 'DJ пулт',          price: 850, max: 1 },
  speaker: { name: 'Озвучителна колона', price: 120, max: 4 },
  bar:     { name: 'Бар',              price: 600, max: 2 },
  cake:    { name: 'Сватбена торта',   price: 480, max: 1 },
  tower:   { name: 'Кула от шампанско', price: 260, max: 1 },
  photo:   { name: 'Фотокът',          price: 380, max: 1 },
  lounge:  { name: 'Лаундж',           price: 420, max: 2 },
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

export function initialState() {
  const t = TEMPLATES[0];
  return {
    ...pick(t), tpl: t.id, mode: 'reception', guests: 160,
    menu: 'garden', drinks: 'wine',
    services: { canape: 1, sweets: 1, photo: 1, video: 0, host: 1, plan: 0, bus: 0 },
    items: { dance: 1, dj: 1, speaker: 2, bar: 1, cake: 1, tower: 1, photo: 0, lounge: 0 },
    tables: null,   // null = автоматична подредба, иначе [{x,z,r}]
    moved: {},      // преместена техника: { dj0: {x,z,r} }
  };
}

export const pick = ({ venue, light, palette, altar, table, size, chair, linen, center }) =>
  ({ venue, light, palette, altar, table, size, chair, linen, center });

export function estimate(s, tableCount) {
  const g = s.guests, rows = [];
  const add = (label, sum) => rows.push({ label, sum });
  add('Наем: ' + VENUES[s.venue].name, VENUES[s.venue].price);
  add(`${MENUS[s.menu].name} × ${g}`, MENUS[s.menu].price * g);
  add(`${DRINKS[s.drinks].name} × ${g}`, DRINKS[s.drinks].price * g);
  for (const [k, v] of Object.entries(SERVICES)) if (s.services[k])
    add(v.per ? `${v.name} × ${g}` : v.name, v.per ? v.price * g : v.price);
  add(`${TABLES[s.table].name} маси с покривки × ${tableCount}`, TABLES[s.table].price * tableCount);
  add(`Столове „${CHAIRS[s.chair].name}“ × ${g}`, CHAIRS[s.chair].price * g);
  add(`${CENTERS[s.center].name} × ${tableCount}`, CENTERS[s.center].price * tableCount);
  add(`${ALTARS[s.altar].name} и цветя по пътеката`, ALTARS[s.altar].price);
  if (LIGHTS[s.light].price) add('Осветление: ' + LIGHTS[s.light].name, LIGHTS[s.light].price);
  for (const [k, v] of Object.entries(ITEMS)) if (s.items[k])
    add(v.max > 1 ? `${v.name} × ${s.items[k]}` : v.name, v.price * s.items[k]);
  return { rows, total: rows.reduce((a, r) => a + r.sum, 0) };
}
