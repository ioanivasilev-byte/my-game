import type { BuildingCategory, BuildingType, Resources } from '../types';

export interface BuildingDef {
  type: BuildingType;
  name: string;
  category: BuildingCategory;
  description: string;
  /** Footprint in grid cells (width along X, depth along Z) before rotation. */
  footprint: [number, number];
  cost: Partial<Resources>;
  /** Minimum civilisation stage needed (0 = Settlement). */
  stage: number;
  maxLevel: number;
  maxCount?: number;
  /** Residents housed at level 1. */
  housing?: number;
  /** Workers needed at level 1. */
  workers?: number;
  /** Produced per second at full staffing, level 1. */
  produces?: Partial<Resources>;
  /** Consumed per second at full staffing, level 1. */
  consumes?: Partial<Resources>;
  /** Extra storage capacity for wood / food / stone. */
  storage?: number;
  /** Attractiveness that speeds up population growth. */
  appeal?: number;
  /** Must touch the sea (port). */
  coastal?: boolean;
  /** Can be painted by dragging (roads). */
  paintable?: boolean;
  /** Spans water: both ends on land, water in between. */
  bridge?: boolean;
  /** Cannot be demolished. */
  permanent?: boolean;
  /** Does not block villagers / small decor. */
  flat?: boolean;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  townhall: {
    type: 'townhall',
    name: 'Кметство',
    category: 'public',
    description: 'Сърцето на селището. Събира данъци, дава подслон на първите заселници и съхранява ресурси.',
    footprint: [3, 3],
    cost: { coins: 0 },
    stage: 0,
    maxLevel: 4,
    maxCount: 1,
    housing: 5,
    storage: 200,
    produces: { coins: 0.6 },
    appeal: 4,
    permanent: true,
  },
  house: {
    type: 'house',
    name: 'Къща',
    category: 'housing',
    description: 'Жилище за жителите. Подобренията превръщат каменната къщурка в градска къща и имение.',
    footprint: [2, 2],
    cost: { coins: 20, wood: 30, stone: 10 },
    stage: 0,
    maxLevel: 3,
    housing: 5,
  },
  farm: {
    type: 'farm',
    name: 'Ферма',
    category: 'production',
    description: 'Хамбар с ниви с пшеница. Произвежда храна за населението.',
    footprint: [3, 3],
    cost: { coins: 30, wood: 40 },
    stage: 0,
    maxLevel: 3,
    workers: 3,
    produces: { food: 2.2 },
  },
  sawmill: {
    type: 'sawmill',
    name: 'Дъскорезница',
    category: 'production',
    description: 'Дърводелци секат и обработват трупи. Произвежда дървесина.',
    footprint: [2, 2],
    cost: { coins: 60, stone: 10 },
    stage: 0,
    maxLevel: 3,
    workers: 3,
    produces: { wood: 1.4 },
  },
  quarry: {
    type: 'quarry',
    name: 'Каменоломна',
    category: 'production',
    description: 'Каменари добиват и дялат камък за строежите.',
    footprint: [2, 2],
    cost: { coins: 50, wood: 20 },
    stage: 0,
    maxLevel: 3,
    workers: 3,
    produces: { stone: 0.8 },
  },
  warehouse: {
    type: 'warehouse',
    name: 'Склад',
    category: 'production',
    description: 'Голям каменен склад. Увеличава капацитета за дървесина, храна и камък.',
    footprint: [2, 3],
    cost: { coins: 50, wood: 60, stone: 40 },
    stage: 0,
    maxLevel: 3,
    storage: 400,
  },
  market: {
    type: 'market',
    name: 'Пазар',
    category: 'public',
    description: 'Калдъръмен площад със сергии. Генерира монети и отключва търговията.',
    footprint: [3, 3],
    cost: { coins: 150, wood: 80, stone: 60 },
    stage: 1,
    maxLevel: 3,
    workers: 4,
    produces: { coins: 3 },
    appeal: 3,
  },
  bakery: {
    type: 'bakery',
    name: 'Пекарна',
    category: 'production',
    description: 'Хлебарите изпичат хляб в каменна пещ. Превръща дървесина в много храна и малко монети.',
    footprint: [2, 2],
    cost: { coins: 80, wood: 50, stone: 40 },
    stage: 1,
    maxLevel: 3,
    workers: 2,
    consumes: { wood: 0.4 },
    produces: { food: 3, coins: 0.5 },
  },
  workshop: {
    type: 'workshop',
    name: 'Работилница',
    category: 'production',
    description: 'Ковачи и зидари произвеждат строителни материали (камък) от дървесина и труд.',
    footprint: [2, 2],
    cost: { coins: 100, wood: 60, stone: 30 },
    stage: 1,
    maxLevel: 3,
    workers: 3,
    consumes: { wood: 0.3 },
    produces: { stone: 1.4 },
  },
  school: {
    type: 'school',
    name: 'Училище',
    category: 'public',
    description: 'Отключва технологиите. Подобрението на училището отключва по-напреднали изследвания.',
    footprint: [3, 2],
    cost: { coins: 200, wood: 80, stone: 100 },
    stage: 1,
    maxLevel: 3,
    workers: 2,
    appeal: 3,
  },
  windmill: {
    type: 'windmill',
    name: 'Вятърна мелница',
    category: 'production',
    description: 'Мели зърно на брашно. Допълнителна храна без нужда от много работници.',
    footprint: [2, 2],
    cost: { coins: 90, wood: 70, stone: 30 },
    stage: 1,
    maxLevel: 3,
    workers: 1,
    produces: { food: 1.6 },
    appeal: 1,
  },
  port: {
    type: 'port',
    name: 'Пристанище',
    category: 'special',
    description: 'Дървен кей с кран и склад. Трябва да докосва морето. Отключва изгодна и международна търговия.',
    footprint: [3, 3],
    cost: { coins: 400, wood: 150, stone: 120 },
    stage: 2,
    maxLevel: 3,
    maxCount: 2,
    workers: 4,
    produces: { coins: 4 },
    coastal: true,
  },
  castle: {
    type: 'castle',
    name: 'Замък',
    category: 'special',
    description: 'Каменна крепост с кули – седалище на империята. Огромни данъци и престиж.',
    footprint: [4, 4],
    cost: { coins: 2000, wood: 300, stone: 600 },
    stage: 3,
    maxLevel: 2,
    maxCount: 1,
    workers: 6,
    housing: 10,
    produces: { coins: 12 },
    storage: 600,
    appeal: 10,
  },
  road: {
    type: 'road',
    name: 'Калдъръм',
    category: 'decor',
    description: 'Калдъръмена улица. Задръжте и плъзнете мишката, за да строите поредица от плочи.',
    footprint: [1, 1],
    cost: { stone: 2 },
    stage: 0,
    maxLevel: 1,
    paintable: true,
    appeal: 0.1,
    flat: true,
  },
  plaza: {
    type: 'plaza',
    name: 'Каменен площад',
    category: 'decor',
    description: 'Плочник от дялан камък за площади.',
    footprint: [2, 2],
    cost: { stone: 10, coins: 5 },
    stage: 1,
    maxLevel: 1,
    appeal: 0.6,
    flat: true,
  },
  well: {
    type: 'well',
    name: 'Каменен кладенец',
    category: 'decor',
    description: 'Кладенец с дървен покрив. Увеличава привлекателността.',
    footprint: [1, 1],
    cost: { stone: 20, wood: 10 },
    stage: 0,
    maxLevel: 1,
    appeal: 1.5,
  },
  lantern: {
    type: 'lantern',
    name: 'Фенер',
    category: 'decor',
    description: 'Кован фенер на дървен стълб.',
    footprint: [1, 1],
    cost: { wood: 5, coins: 5 },
    stage: 0,
    maxLevel: 1,
    appeal: 0.4,
  },
  fence: {
    type: 'fence',
    name: 'Дървена ограда',
    category: 'decor',
    description: 'Дървена ограда. Плъзнете за поредица.',
    footprint: [1, 1],
    cost: { wood: 3 },
    stage: 0,
    maxLevel: 1,
    paintable: true,
    appeal: 0.1,
  },
  stall: {
    type: 'stall',
    name: 'Пазарна сергия',
    category: 'decor',
    description: 'Сергия с платнен навес и стоки.',
    footprint: [1, 1],
    cost: { wood: 15, coins: 10 },
    stage: 1,
    maxLevel: 1,
    appeal: 0.8,
  },
  bridge: {
    type: 'bridge',
    name: 'Каменен мост',
    category: 'decor',
    description: 'Каменен сводест мост над реката. Двата края трябва да са на сушата, средата – над водата.',
    footprint: [1, 5],
    cost: { stone: 60, coins: 40 },
    stage: 1,
    maxLevel: 1,
    appeal: 1.5,
    bridge: true,
  },
  fountain: {
    type: 'fountain',
    name: 'Фонтан',
    category: 'decor',
    description: 'Каменен фонтан за градския площад.',
    footprint: [2, 2],
    cost: { stone: 60, coins: 100 },
    stage: 2,
    maxLevel: 1,
    appeal: 4,
  },
};

export const BUILD_MENU: { category: BuildingCategory; label: string; types: BuildingType[] }[] = [
  { category: 'housing', label: 'Жилищни', types: ['house'] },
  {
    category: 'production',
    label: 'Производствени',
    types: ['farm', 'sawmill', 'quarry', 'warehouse', 'bakery', 'workshop', 'windmill'],
  },
  { category: 'public', label: 'Обществени', types: ['market', 'school'] },
  { category: 'special', label: 'Специални', types: ['port', 'castle'] },
  { category: 'decor', label: 'Улици и декор', types: ['road', 'plaza', 'well', 'lantern', 'fence', 'stall', 'bridge', 'fountain'] },
];

export const LEVEL_MULT = [1, 1.6, 2.3, 3];
export const HOUSING_BY_LEVEL: Record<string, number[]> = {
  house: [5, 9, 14],
  townhall: [5, 8, 12, 16],
  castle: [10, 20],
};

export function upgradeCost(type: BuildingType, level: number): Partial<Resources> {
  const def = BUILDINGS[type];
  const base = type === 'townhall' ? { coins: 250, wood: 100, stone: 80 } : def.cost;
  const f = 1.5 * Math.pow(1.7, level - 1);
  const out: Partial<Resources> = {};
  for (const [k, v] of Object.entries(base)) {
    if (v) out[k as keyof Resources] = Math.round(v * f);
  }
  return out;
}

export function rotatedFootprint(type: BuildingType, rot: number): [number, number] {
  const [w, d] = BUILDINGS[type].footprint;
  return rot % 2 === 0 ? [w, d] : [d, w];
}
