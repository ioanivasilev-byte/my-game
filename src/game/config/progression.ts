import type { BuildingType, GameState, Resources } from '../types';

export interface StageDef {
  name: string;
  description: string;
  /** Requirements to reach this stage from the previous one. */
  requirements: { label: string; check: (s: GameState) => [number, number] }[];
}

const count = (s: GameState, t: BuildingType) => s.buildings.filter((b) => b.type === t).length;
const townhallLevel = (s: GameState) => s.buildings.find((b) => b.type === 'townhall')?.level ?? 1;

export const STAGES: StageDef[] = [
  { name: 'Селище', description: 'Малки къщи, ферми и основни производствени сгради.', requirements: [] },
  {
    name: 'Градче',
    description: 'Пазар, работилници, пекарни и училище.',
    requirements: [
      { label: 'Жители', check: (s) => [s.population, 15] },
      { label: 'Къщи', check: (s) => [count(s, 'house'), 4] },
      { label: 'Кметство ниво', check: (s) => [townhallLevel(s), 2] },
    ],
  },
  {
    name: 'Град',
    description: 'Пристанище, площади, фонтани и развита търговия.',
    requirements: [
      { label: 'Жители', check: (s) => [s.population, 40] },
      { label: 'Пазари', check: (s) => [count(s, 'market'), 1] },
      { label: 'Училища', check: (s) => [count(s, 'school'), 1] },
      { label: 'Кметство ниво', check: (s) => [townhallLevel(s), 3] },
    ],
  },
  {
    name: 'Империя',
    description: 'Замък, нови острови и международна търговия.',
    requirements: [
      { label: 'Жители', check: (s) => [s.population, 80] },
      { label: 'Пристанища', check: (s) => [count(s, 'port'), 1] },
      { label: 'Монети', check: (s) => [Math.floor(s.resources.coins), 3000] },
      { label: 'Кметство ниво', check: (s) => [townhallLevel(s), 4] },
    ],
  },
];

/** Territory circles: level -> list of [cx, cz, radius] in world units. */
export const TERRITORY = [
  { name: 'Долината', circles: [[0, 0, 22]] as [number, number, number][], cost: {}, stage: 0 },
  { name: 'Хълмовете', circles: [[0, 0, 33]] as [number, number, number][], cost: { coins: 300, stone: 60 }, stage: 1 },
  { name: 'Целият остров', circles: [[0, 0, 60]] as [number, number, number][], cost: { coins: 900, stone: 150 }, stage: 2 },
  {
    name: 'Източният остров',
    circles: [
      [0, 0, 60],
      [78, 14, 24],
    ] as [number, number, number][],
    cost: { coins: 2500, wood: 400, stone: 300 },
    stage: 3,
  },
] satisfies { name: string; circles: [number, number, number][]; cost: Partial<Resources>; stage: number }[];

export interface TechDef {
  id: string;
  name: string;
  description: string;
  cost: Partial<Resources>;
  /** Required school level (0 = any school). */
  school: number;
  effect: { production?: Partial<Record<BuildingType, number>>; housing?: number; tradeBonus?: number; territoryDiscount?: number; tax?: number };
}

export const TECHS: TechDef[] = [
  { id: 'rotation', name: 'Сеитбообращение', description: 'Фермите и мелниците произвеждат +30% храна.', cost: { coins: 250 }, school: 1, effect: { production: { farm: 0.3, windmill: 0.3 } } },
  { id: 'tools', name: 'Стоманени триони', description: 'Дъскорезниците произвеждат +35% дървесина.', cost: { coins: 250, wood: 50 }, school: 1, effect: { production: { sawmill: 0.35 } } },
  { id: 'masonry', name: 'Каменоделство', description: 'Каменоломните и работилниците произвеждат +35% камък.', cost: { coins: 300, stone: 50 }, school: 1, effect: { production: { quarry: 0.35, workshop: 0.35 } } },
  { id: 'bread', name: 'Хлебопекарство', description: 'Пекарните произвеждат +40%.', cost: { coins: 300, food: 100 }, school: 1, effect: { production: { bakery: 0.4 } } },
  { id: 'architecture', name: 'Архитектура', description: 'Жилищата побират +25% жители.', cost: { coins: 600, stone: 150 }, school: 2, effect: { housing: 0.25 } },
  { id: 'coinage', name: 'Монетосечене', description: 'Пазарите и данъците носят +30% монети.', cost: { coins: 700 }, school: 2, effect: { production: { market: 0.3 }, tax: 0.3 } },
  { id: 'navigation', name: 'Мореплаване', description: 'По-добри цени при търговия (+15%) и пристанищата +30%.', cost: { coins: 900, wood: 200 }, school: 2, effect: { production: { port: 0.3 }, tradeBonus: 0.15 } },
  { id: 'cartography', name: 'Картография', description: 'Разширяването на територията е с 30% по-евтино.', cost: { coins: 800 }, school: 3, effect: { territoryDiscount: 0.3 } },
];

export interface MissionDef {
  id: string;
  title: string;
  progress: (s: GameState) => [number, number];
  reward: Partial<Resources>;
}

const productionTypes: BuildingType[] = ['farm', 'sawmill', 'quarry', 'bakery', 'workshop', 'windmill'];

export const MISSIONS: MissionDef[] = [
  { id: 'houses3', title: 'Построй 3 къщи', progress: (s) => [count(s, 'house'), 3], reward: { coins: 100, wood: 50 } },
  { id: 'farm1', title: 'Построй ферма', progress: (s) => [count(s, 'farm'), 1], reward: { food: 80, coins: 50 } },
  { id: 'pop10', title: 'Достигни 10 жители', progress: (s) => [s.population, 10], reward: { coins: 150, stone: 40 } },
  { id: 'food100', title: 'Произведи 100 храна', progress: (s) => [Math.floor(s.stats.produced.food), 100], reward: { coins: 120, wood: 60 } },
  { id: 'roads20', title: 'Положи 20 калдъръмени плочи', progress: (s) => [count(s, 'road'), 20], reward: { coins: 100, stone: 40 } },
  { id: 'prod5', title: 'Построй 5 производствени сгради', progress: (s) => [s.buildings.filter((b) => productionTypes.includes(b.type)).length, 5], reward: { coins: 250, stone: 80 } },
  { id: 'pop20', title: 'Достигни 20 жители', progress: (s) => [s.population, 20], reward: { coins: 300, food: 100 } },
  { id: 'market', title: 'Построй пазар', progress: (s) => [count(s, 'market'), 1], reward: { coins: 200, wood: 100 } },
  { id: 'coins1000', title: 'Натрупай 1000 монети', progress: (s) => [Math.floor(s.resources.coins), 1000], reward: { stone: 150, wood: 150 } },
  { id: 'school', title: 'Построй училище', progress: (s) => [count(s, 'school'), 1], reward: { coins: 300 } },
  { id: 'territory', title: 'Разшири територията', progress: (s) => [s.territory, 1], reward: { coins: 200, stone: 100 } },
  { id: 'trade5', title: 'Направи 5 търговски сделки', progress: (s) => [s.stats.tradesMade, 5], reward: { coins: 250 } },
  { id: 'port', title: 'Построй пристанище', progress: (s) => [count(s, 'port'), 1], reward: { coins: 600, wood: 200 } },
  { id: 'pop50', title: 'Достигни 50 жители', progress: (s) => [s.population, 50], reward: { coins: 800, stone: 200 } },
  { id: 'castle', title: 'Построй замък', progress: (s) => [count(s, 'castle'), 1], reward: { coins: 2000 } },
  { id: 'island', title: 'Колонизирай източния остров', progress: (s) => [s.territory, 3], reward: { coins: 3000, wood: 500, stone: 500 } },
];
