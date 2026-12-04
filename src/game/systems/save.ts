import type { GameState } from '../types';

export const SAVE_VERSION = 1;
const KEY = 'tiny-empire.save.v1';
const AUTO_KEY = 'tiny-empire.autosave.v1';

export function newGame(): GameState {
  return {
    version: SAVE_VERSION,
    time: 0,
    resources: { coins: 500, wood: 100, food: 100, stone: 50 },
    population: 5,
    buildings: [{ id: 'b0', type: 'townhall', gx: -2, gz: -2, rot: 0, level: 1, variant: 0, builtAt: -100 }],
    stage: 0,
    territory: 0,
    techs: [],
    claimedMissions: [],
    stats: { produced: { coins: 0, wood: 0, food: 0, stone: 0 }, coinsEarned: 0, tradesMade: 0, peakPopulation: 5 },
    growthProgress: 0,
    starvation: 0,
    nextId: 1,
  };
}

function isValid(x: unknown): x is GameState {
  const g = x as GameState;
  return !!g && typeof g === 'object' && g.version === SAVE_VERSION && Array.isArray(g.buildings) && typeof g.resources?.coins === 'number';
}

function read(key: string): { state: GameState; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!isValid(data.state)) return null;
    return { state: { ...newGame(), ...data.state }, savedAt: data.savedAt ?? 0 };
  } catch {
    return null;
  }
}

export function saveGame(s: GameState, auto = false): boolean {
  try {
    localStorage.setItem(auto ? AUTO_KEY : KEY, JSON.stringify({ savedAt: Date.now(), state: s }));
    return true;
  } catch {
    return false;
  }
}

export function loadManual() {
  return read(KEY);
}

/** Most recent of the manual save and the autosave. */
export function loadLatest() {
  const a = read(KEY);
  const b = read(AUTO_KEY);
  if (!a) return b;
  if (!b) return a;
  return a.savedAt >= b.savedAt ? a : b;
}

export function hasSave() {
  return !!loadLatest();
}
