import { RESOURCE_KEYS, type Resources } from '../types';

export const RESOURCE_INFO: Record<keyof Resources, { name: string; color: string }> = {
  coins: { name: 'Монети', color: '#e8c15a' },
  wood: { name: 'Дървесина', color: '#b07a45' },
  food: { name: 'Храна', color: '#d7a14a' },
  stone: { name: 'Камък', color: '#a8a8a0' },
};

export function canAfford(r: Resources, cost: Partial<Resources>): boolean {
  return RESOURCE_KEYS.every((k) => (cost[k] ?? 0) <= r[k] + 1e-6);
}

export function pay(r: Resources, cost: Partial<Resources>): Resources {
  const out = { ...r };
  for (const k of RESOURCE_KEYS) out[k] -= cost[k] ?? 0;
  return out;
}

export function refund(r: Resources, cost: Partial<Resources>, f: number): Resources {
  const out = { ...r };
  for (const k of RESOURCE_KEYS) out[k] += Math.floor((cost[k] ?? 0) * f);
  return out;
}

export function addResources(r: Resources, add: Partial<Resources>): Resources {
  const out = { ...r };
  for (const k of RESOURCE_KEYS) out[k] += add[k] ?? 0;
  return out;
}
