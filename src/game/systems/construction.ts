import { BUILDINGS, rotatedFootprint, upgradeCost } from '../config/buildings';
import { TERRITORY } from '../config/progression';
import type { Building, BuildingType, GameState, Resources, Rotation } from '../types';
import { CELL, cellInfo } from '../../world/terrain/heightmap';
import { NATURE, cellIdOf } from '../../world/nature/scatter';
import { canAfford, pay, refund } from './resources';

export function footprintCells(type: BuildingType, gx: number, gz: number, rot: number): [number, number][] {
  const [w, d] = rotatedFootprint(type, rot);
  const out: [number, number][] = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([gx + i, gz + j]);
  return out;
}

/** World-space centre of a footprint. */
export function footprintCenter(type: BuildingType, gx: number, gz: number, rot: number): [number, number] {
  const [w, d] = rotatedFootprint(type, rot);
  return [gx * CELL + (w * CELL) / 2, gz * CELL + (d * CELL) / 2];
}

/** Ground height the building model stands on. */
export function baseHeight(type: BuildingType, gx: number, gz: number, rot: number): number {
  const cells = footprintCells(type, gx, gz, rot);
  if (BUILDINGS[type].coastal) {
    let land = 0.2;
    for (const [x, z] of cells) land = Math.max(land, cellInfo(x, z).max);
    return Math.max(0.9, land + 0.1);
  }
  if (BUILDINGS[type].bridge) {
    const ends = [cells[0], cells[cells.length - 1]];
    return Math.max(0.5, ...ends.map(([x, z]) => cellInfo(x, z).max)) + 0.05;
  }
  if (BUILDINGS[type].flat) {
    let s = 0;
    for (const [x, z] of cells) s += cellInfo(x, z).avg;
    return s / cells.length + 0.04;
  }
  let max = -Infinity;
  for (const [x, z] of cells) max = Math.max(max, cellInfo(x, z).max);
  return max;
}

let occCache: { ref: Building[]; map: Map<number, Building> } | null = null;
export function occupancy(buildings: Building[]): Map<number, Building> {
  if (occCache && occCache.ref === buildings) return occCache.map;
  const map = new Map<number, Building>();
  for (const b of buildings) for (const [x, z] of footprintCells(b.type, b.gx, b.gz, b.rot)) map.set(cellIdOf(x, z), b);
  occCache = { ref: buildings, map };
  return map;
}

export function inTerritory(level: number, x: number, z: number): boolean {
  return TERRITORY[level].circles.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) <= r);
}

export interface PlacementCheck {
  ok: boolean;
  reason?: string;
  y: number;
}

export function checkPlacement(s: GameState, type: BuildingType, gx: number, gz: number, rot: number, ignoreCost = false): PlacementCheck {
  const def = BUILDINGS[type];
  const y = baseHeight(type, gx, gz, rot);
  if (def.stage > s.stage) return { ok: false, reason: 'Сградата още не е отключена', y };
  if (def.maxCount && s.buildings.filter((b) => b.type === type).length >= def.maxCount)
    return { ok: false, reason: `Максимум ${def.maxCount} бр.`, y };
  const occ = occupancy(s.buildings);
  const cells = footprintCells(type, gx, gz, rot);
  let water = 0;
  let land = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const [x, z] of cells) {
    const cx = x * CELL + CELL / 2;
    const cz = z * CELL + CELL / 2;
    if (!inTerritory(s.territory, cx, cz)) return { ok: false, reason: 'Извън територията', y };
    const id = cellIdOf(x, z);
    if (occ.has(id)) return { ok: false, reason: 'Мястото е заето', y };
    if (NATURE.blockedCells.has(id)) return { ok: false, reason: 'Скали пречат', y };
    const c = cellInfo(x, z);
    if (c.max < 0.15) water++;
    else if (c.min > 0.25) land++;
    min = Math.min(min, c.min);
    max = Math.max(max, c.max);
  }
  if (def.bridge) {
    const ends = [cells[0], cells[cells.length - 1]].map(([x, z]) => cellInfo(x, z));
    const middle = cells.slice(1, -1).map(([x, z]) => cellInfo(x, z));
    if (ends.some((c) => c.avg < 0.15)) return { ok: false, reason: 'Краищата трябва да са на брега', y };
    if (!middle.some((c) => c.max < 0.15)) return { ok: false, reason: 'Мостът трябва да е над вода', y };
    if (ends.some((c) => c.max > 3)) return { ok: false, reason: 'Брегът е твърде висок', y };
  } else if (def.coastal) {
    if (water < 2 || land < 1) return { ok: false, reason: 'Трябва да е на брега (суша + вода)', y };
    if (max > 3) return { ok: false, reason: 'Брегът е твърде стръмен', y };
  } else {
    if (min < 0.3) return { ok: false, reason: 'Твърде близо до водата', y };
    const tolerance = def.flat ? 0.9 : 1.8 + cells.length * 0.08;
    if (max - min > tolerance) return { ok: false, reason: 'Теренът е твърде стръмен', y };
  }
  if (!ignoreCost && !canAfford(s.resources, def.cost)) return { ok: false, reason: 'Недостатъчно ресурси', y };
  return { ok: true, y };
}

export function placeBuilding(s: GameState, type: BuildingType, gx: number, gz: number, rot: Rotation): GameState | null {
  const check = checkPlacement(s, type, gx, gz, rot);
  if (!check.ok) return null;
  const b: Building = {
    id: `b${s.nextId}`,
    type,
    gx,
    gz,
    rot,
    level: 1,
    variant: Math.floor(Math.random() * 1000),
    builtAt: s.time,
  };
  return { ...s, resources: pay(s.resources, BUILDINGS[type].cost), buildings: [...s.buildings, b], nextId: s.nextId + 1 };
}

export function canUpgrade(s: GameState, b: Building): { ok: boolean; reason?: string; cost: Partial<Resources> } {
  const def = BUILDINGS[b.type];
  const cost = upgradeCost(b.type, b.level);
  if (b.level >= def.maxLevel) return { ok: false, reason: 'Максимално ниво', cost };
  if (b.type === 'townhall' && b.level >= s.stage + 2 && b.level >= 2)
    return { ok: false, reason: 'Нужен е по-висок етап на развитие', cost };
  if (!canAfford(s.resources, cost)) return { ok: false, reason: 'Недостатъчно ресурси', cost };
  return { ok: true, cost };
}

export function upgradeBuilding(s: GameState, id: string): GameState | null {
  const b = s.buildings.find((x) => x.id === id);
  if (!b) return null;
  const u = canUpgrade(s, b);
  if (!u.ok) return null;
  return {
    ...s,
    resources: pay(s.resources, u.cost),
    buildings: s.buildings.map((x) => (x.id === id ? { ...x, level: x.level + 1, builtAt: s.time } : x)),
  };
}

export function demolishBuilding(s: GameState, id: string): GameState | null {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || BUILDINGS[b.type].permanent) return null;
  return { ...s, resources: refund(s.resources, BUILDINGS[b.type].cost, 0.5), buildings: s.buildings.filter((x) => x.id !== id) };
}
