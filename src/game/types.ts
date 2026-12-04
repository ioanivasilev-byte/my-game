export type ResourceKey = 'coins' | 'wood' | 'food' | 'stone';
export type Resources = Record<ResourceKey, number>;
export const RESOURCE_KEYS: ResourceKey[] = ['coins', 'wood', 'food', 'stone'];

export type BuildingType =
  | 'townhall'
  | 'house'
  | 'farm'
  | 'sawmill'
  | 'quarry'
  | 'warehouse'
  | 'market'
  | 'bakery'
  | 'workshop'
  | 'school'
  | 'windmill'
  | 'port'
  | 'castle'
  | 'road'
  | 'plaza'
  | 'well'
  | 'fountain'
  | 'lantern'
  | 'fence'
  | 'stall'
  | 'bridge';

export type BuildingCategory = 'housing' | 'production' | 'public' | 'special' | 'decor';

/** Rotation in quarter turns. */
export type Rotation = 0 | 1 | 2 | 3;

export interface Building {
  id: string;
  type: BuildingType;
  /** Grid cell of the footprint's min corner (after rotation). */
  gx: number;
  gz: number;
  rot: Rotation;
  level: number;
  /** Visual variant seed (house styles etc.). */
  variant: number;
  /** Game time (s) when placed, used for the construction animation. */
  builtAt: number;
}

export interface GameStats {
  produced: Resources;
  coinsEarned: number;
  tradesMade: number;
  peakPopulation: number;
}

export interface GameState {
  version: number;
  /** Total elapsed game time in seconds. */
  time: number;
  resources: Resources;
  population: number;
  buildings: Building[];
  stage: number; // 0..3
  territory: number; // 0..3
  techs: string[];
  claimedMissions: string[];
  stats: GameStats;
  growthProgress: number;
  starvation: number;
  nextId: number;
}

export interface TickReport {
  delta: Resources; // per second, net
  housing: number;
  jobs: number;
  employed: number;
  storage: number;
  appeal: number;
  growthPerMin: number;
}
