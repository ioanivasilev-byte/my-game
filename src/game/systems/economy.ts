import { BUILDINGS, HOUSING_BY_LEVEL, LEVEL_MULT } from '../config/buildings';
import { TECHS } from '../config/progression';
import { RESOURCE_KEYS, type Building, type BuildingType, type GameState, type Resources, type TickReport } from '../types';

export const BASE_STORAGE = 300;
export const FOOD_PER_CITIZEN = 0.09;
export const TAX_PER_CITIZEN = 0.05;

const zero = (): Resources => ({ coins: 0, wood: 0, food: 0, stone: 0 });

export function techBonus(s: GameState) {
  const production: Partial<Record<BuildingType, number>> = {};
  let housing = 0;
  let tradeBonus = 0;
  let territoryDiscount = 0;
  let tax = 0;
  for (const t of TECHS) {
    if (!s.techs.includes(t.id)) continue;
    for (const [k, v] of Object.entries(t.effect.production ?? {})) production[k as BuildingType] = (production[k as BuildingType] ?? 0) + (v ?? 0);
    housing += t.effect.housing ?? 0;
    tradeBonus += t.effect.tradeBonus ?? 0;
    territoryDiscount += t.effect.territoryDiscount ?? 0;
    tax += t.effect.tax ?? 0;
  }
  return { production, housing, tradeBonus, territoryDiscount, tax };
}

export function housingOf(b: Building, housingBonus: number): number {
  const def = BUILDINGS[b.type];
  if (!def.housing) return 0;
  const table = HOUSING_BY_LEVEL[b.type];
  const base = table ? table[Math.min(b.level, table.length) - 1] : def.housing * LEVEL_MULT[b.level - 1];
  return Math.round(base * (1 + housingBonus));
}

export function jobsOf(b: Building): number {
  const w = BUILDINGS[b.type].workers ?? 0;
  return w ? w + (b.level - 1) * Math.ceil(w / 2) : 0;
}

export interface Staffing {
  /** building id -> ratio 0..1 */
  ratio: Map<string, number>;
  jobs: number;
  employed: number;
}

export function computeStaffing(s: GameState): Staffing {
  let free = s.population;
  let jobs = 0;
  const ratio = new Map<string, number>();
  for (const b of s.buildings) {
    const j = jobsOf(b);
    if (!j) continue;
    jobs += j;
    const take = Math.min(free, j);
    free -= take;
    ratio.set(b.id, take / j);
  }
  return { ratio, jobs, employed: s.population - free };
}

export function storageCap(s: GameState): number {
  let cap = BASE_STORAGE;
  for (const b of s.buildings) {
    const st = BUILDINGS[b.type].storage;
    if (st) cap += st * b.level;
  }
  return cap;
}

export function housingCap(s: GameState): number {
  const bonus = techBonus(s).housing;
  return s.buildings.reduce((a, b) => a + housingOf(b, bonus), 0);
}

export function appealOf(s: GameState): number {
  return s.buildings.reduce((a, b) => a + (BUILDINGS[b.type].appeal ?? 0) * (BUILDINGS[b.type].maxLevel > 1 ? b.level : 1), 0);
}

/** Per-building production per second (already multiplied by staffing, level and tech). */
export function buildingOutput(s: GameState, b: Building, staff: number, bonus = techBonus(s)) {
  const def = BUILDINGS[b.type];
  const needsWorkers = (def.workers ?? 0) > 0;
  const f = (needsWorkers ? staff : 1) * LEVEL_MULT[b.level - 1];
  const tech = 1 + (bonus.production[b.type] ?? 0);
  const produces: Partial<Resources> = {};
  const consumes: Partial<Resources> = {};
  for (const k of RESOURCE_KEYS) {
    if (def.produces?.[k]) produces[k] = def.produces[k]! * f * tech;
    if (def.consumes?.[k]) consumes[k] = def.consumes[k]! * f;
  }
  if (b.type === 'townhall' && produces.coins) produces.coins *= 1 + bonus.tax;
  return { produces, consumes };
}

export interface SimResult {
  state: GameState;
  report: TickReport;
  events: string[];
}

/** Advance the simulation by dt seconds of game time. Pure function. */
export function simulate(prev: GameState, dt: number): SimResult {
  const s: GameState = { ...prev, resources: { ...prev.resources }, stats: { ...prev.stats, produced: { ...prev.stats.produced } } };
  const events: string[] = [];
  const bonus = techBonus(s);
  const staffing = computeStaffing(s);
  const cap = storageCap(s);
  const housing = housingCap(s);
  const appeal = appealOf(s);
  const rate = zero();

  for (const b of s.buildings) {
    const def = BUILDINGS[b.type];
    if (!def.produces) continue;
    const { produces, consumes } = buildingOutput(s, b, staffing.ratio.get(b.id) ?? 0, bonus);
    // Inputs limit production.
    let f = 1;
    for (const k of RESOURCE_KEYS) {
      const need = (consumes[k] ?? 0) * dt;
      if (need > 0) f = Math.min(f, Math.max(0, s.resources[k]) / need);
    }
    for (const k of RESOURCE_KEYS) {
      const c = (consumes[k] ?? 0) * f;
      const p = (produces[k] ?? 0) * f;
      s.resources[k] += (p - c) * dt;
      s.stats.produced[k] += p * dt;
      rate[k] += p - c;
    }
  }

  // Taxes and food consumption.
  const tax = s.population * TAX_PER_CITIZEN * (1 + bonus.tax);
  const eat = s.population * FOOD_PER_CITIZEN;
  s.resources.coins += tax * dt;
  s.resources.food -= eat * dt;
  rate.coins += tax;
  rate.food -= eat;
  s.stats.coinsEarned += Math.max(0, rate.coins) * dt;

  // Storage caps.
  for (const k of ['wood', 'food', 'stone'] as const) s.resources[k] = Math.min(cap, s.resources[k]);
  for (const k of RESOURCE_KEYS) s.resources[k] = Math.max(0, s.resources[k]);

  // Population.
  let growthPerMin = 0;
  if (s.resources.food <= 0.01) {
    s.growthProgress = 0;
    s.starvation += dt;
    if (s.starvation > 12 && s.population > 1) {
      s.population -= 1;
      s.starvation = 0;
      events.push('Гладът прогони един жител! Произведете повече храна.');
    }
  } else {
    s.starvation = 0;
    if (s.population > housing) {
      s.growthProgress -= dt / 4;
      if (s.growthProgress <= -1) {
        s.population -= 1;
        s.growthProgress = 0;
        events.push('Жител напусна поради липса на жилище.');
      }
    } else if (s.population < housing) {
      const perSec = (1 / 7) * (1 + Math.min(1.5, appeal / 30)) * (s.resources.food > 20 ? 1 : 0.4);
      growthPerMin = perSec * 60;
      s.growthProgress = Math.max(0, s.growthProgress) + perSec * dt;
      if (s.growthProgress >= 1) {
        s.growthProgress -= 1;
        s.population += 1;
      }
    } else {
      s.growthProgress = 0;
    }
  }
  s.stats.peakPopulation = Math.max(s.stats.peakPopulation, s.population);
  s.time += dt;

  return {
    state: s,
    events,
    report: {
      delta: rate,
      housing,
      jobs: staffing.jobs,
      employed: staffing.employed,
      storage: cap,
      appeal,
      growthPerMin,
    },
  };
}
