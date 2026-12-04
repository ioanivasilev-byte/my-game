import { MISSIONS, STAGES, TECHS, TERRITORY } from '../config/progression';
import type { GameState, Resources } from '../types';
import { techBonus } from './economy';
import { addResources, canAfford, pay } from './resources';

export function stageProgress(s: GameState) {
  const next = STAGES[s.stage + 1];
  if (!next) return null;
  return next.requirements.map((r) => {
    const [cur, target] = r.check(s);
    return { label: r.label, cur, target, done: cur >= target };
  });
}

/** Advances the civilisation stage if all requirements are met. */
export function checkStage(s: GameState): { state: GameState; advanced: boolean } {
  const req = stageProgress(s);
  if (req && req.every((r) => r.done)) return { state: { ...s, stage: s.stage + 1 }, advanced: true };
  return { state: s, advanced: false };
}

export function missionStatus(s: GameState) {
  return MISSIONS.map((m) => {
    const [cur, target] = m.progress(s);
    return { def: m, cur: Math.min(cur, target), target, done: cur >= target, claimed: s.claimedMissions.includes(m.id) };
  });
}

export function claimMission(s: GameState, id: string): GameState | null {
  const m = missionStatus(s).find((x) => x.def.id === id);
  if (!m || !m.done || m.claimed) return null;
  return { ...s, resources: addResources(s.resources, m.def.reward), claimedMissions: [...s.claimedMissions, id] };
}

export function techAvailability(s: GameState, id: string): { ok: boolean; reason?: string } {
  const t = TECHS.find((x) => x.id === id)!;
  if (s.techs.includes(id)) return { ok: false, reason: 'Изследвано' };
  const school = Math.max(0, ...s.buildings.filter((b) => b.type === 'school').map((b) => b.level));
  if (school === 0) return { ok: false, reason: 'Нужно е училище' };
  if (school < t.school) return { ok: false, reason: `Нужно е училище ниво ${t.school}` };
  if (!canAfford(s.resources, t.cost)) return { ok: false, reason: 'Недостатъчно ресурси' };
  return { ok: true };
}

export function research(s: GameState, id: string): GameState | null {
  if (!techAvailability(s, id).ok) return null;
  const t = TECHS.find((x) => x.id === id)!;
  return { ...s, resources: pay(s.resources, t.cost), techs: [...s.techs, id] };
}

export function territoryCost(s: GameState): Partial<Resources> | null {
  const next = TERRITORY[s.territory + 1];
  if (!next) return null;
  const d = 1 - techBonus(s).territoryDiscount;
  const out: Partial<Resources> = {};
  for (const [k, v] of Object.entries(next.cost)) out[k as keyof Resources] = Math.round((v as number) * d);
  return out;
}

export function canExpand(s: GameState): { ok: boolean; reason?: string } {
  const next = TERRITORY[s.territory + 1];
  if (!next) return { ok: false, reason: 'Цялата територия е ваша' };
  if (s.stage < next.stage) return { ok: false, reason: `Нужен е етап „${STAGES[next.stage].name}“` };
  if (!canAfford(s.resources, territoryCost(s)!)) return { ok: false, reason: 'Недостатъчно ресурси' };
  return { ok: true };
}

export function expandTerritory(s: GameState): GameState | null {
  if (!canExpand(s).ok) return null;
  return { ...s, resources: pay(s.resources, territoryCost(s)!), territory: s.territory + 1 };
}
