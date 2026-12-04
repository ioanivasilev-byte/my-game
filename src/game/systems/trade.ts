import type { GameState, ResourceKey } from '../types';
import { storageCap, techBonus } from './economy';

export type TradeGood = Exclude<ResourceKey, 'coins'>;
export const TRADE_GOODS: TradeGood[] = ['wood', 'food', 'stone'];

const BASE: Record<TradeGood, number> = { wood: 2, food: 1.6, stone: 3.5 };

export function tradeAccess(s: GameState) {
  const market = s.buildings.some((b) => b.type === 'market');
  const ports = s.buildings.filter((b) => b.type === 'port');
  const port = ports.length > 0;
  const international = port && s.stage >= 3;
  return { market, port, international, any: market || port };
}

export function prices(s: GameState, good: TradeGood) {
  const a = tradeAccess(s);
  let spread = 0.55; // sell price as fraction of buy price
  let buyMult = 1.25;
  if (a.port) {
    spread += 0.15;
    buyMult -= 0.15;
  }
  if (a.international) {
    spread += 0.1;
    buyMult -= 0.05;
  }
  const bonus = techBonus(s).tradeBonus;
  spread += bonus;
  buyMult -= bonus * 0.5;
  // Gentle wobble so the market feels alive.
  const wobble = 1 + 0.08 * Math.sin(s.time / 40 + good.length);
  const base = BASE[good] * wobble;
  return { buy: +(base * buyMult).toFixed(2), sell: +(base * buyMult * Math.min(0.95, spread)).toFixed(2) };
}

export function trade(s: GameState, good: TradeGood, amount: number, side: 'buy' | 'sell'): GameState | null {
  if (!tradeAccess(s).any) return null;
  const p = prices(s, good);
  const r = { ...s.resources };
  if (side === 'buy') {
    const space = storageCap(s) - r[good];
    const qty = Math.min(amount, Math.floor(space));
    const cost = Math.ceil(qty * p.buy);
    if (qty <= 0 || cost > r.coins) return null;
    r.coins -= cost;
    r[good] += qty;
  } else {
    const qty = Math.min(amount, Math.floor(r[good]));
    if (qty <= 0) return null;
    r[good] -= qty;
    r.coins += Math.floor(qty * p.sell);
  }
  return { ...s, resources: r, stats: { ...s.stats, tradesMade: s.stats.tradesMade + 1 } };
}
