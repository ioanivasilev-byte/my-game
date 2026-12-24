// Общи данни за пазара и планера: избрани фирми, любими, сравнение и дата. Пази се в браузъра.
import * as D from './data.js';
import * as L from './layout.js';
import { byId, packSum } from './vendors.js';

const KEY = 'venchilo-market', PLAN = 'venchilo-v1', subs = [];
export const store = { cart: [], favs: [], cmp: [], date: '', guestHook: null };
try {
  const j = JSON.parse(localStorage.getItem(KEY)) || {};
  store.cart = (j.cart || []).filter((c) => byId(c.v)?.packs[c.p]); for (const k of ['favs', 'cmp']) store[k] = (j[k] || []).filter(byId); store.date = j.date || '';
} catch { /* без запазване */ }
export const today = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
export const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const nice = (s) => s.split('-').reverse().join('.');
if (store.date < today()) store.date = '';

export function changed() {
  try { const { cart, favs, cmp, date } = store; localStorage.setItem(KEY, JSON.stringify({ cart, favs, cmp, date })); } catch { /* без запазване */ }
  subs.forEach((f) => f());
}
export const watch = (f) => subs.push(f);
export const inCart = (v) => store.cart.find((c) => c.v === v);
export function choose(v, p) { const c = inCart(v); if (c?.p === p) store.cart = store.cart.filter((x) => x !== c); else if (c) Object.assign(c, { p, placed: 0 }); else store.cart.push({ v, p, placed: 0 }); changed(); }
export function drop(i) { store.cart.splice(i, 1); changed(); }

// Редовете, които сметката на планера добавя вместо примерните цени
export const picks = (guests) => store.cart.map((c, i) => { const v = byId(c.v), p = v.packs[c.p]; return { i, label: `${v.name}: „${p.n}“${p.price == null ? ' (по запитване)' : p.per ? ' × ' + guests : ''}`, sum: packSum(p, guests), covers: p.covers }; });

// Подредбата от планера, дори той още да не е отварян
export function plan() {
  const b = D.initialState(); let S = b;
  try { const s = D.adopt(JSON.parse(localStorage.getItem(PLAN))?.S); if (s?.guests) S = { ...b, ...s, services: { ...b.services, ...s.services }, items: { ...b.items, ...s.items } }; } catch { /* по подразбиране */ }
  return S;
}
export const planTotal = () => { const S = plan(); return D.estimate(S, S.tables?.length || L.tablesNeeded(S), picks(S.guests)).total; };
// Промяна в подредбата от друга страница: през планера, ако е отворен, иначе направо в паметта
export function patch(p) {
  if (store.patchHook) store.patchHook(p);
  else { let j = {}; try { j = JSON.parse(localStorage.getItem(PLAN)) || {}; localStorage.setItem(PLAN, JSON.stringify({ ...j, S: { ...plan(), ...p } })); } catch { /* без запазване */ } }
  changed();
}
export function setGuests(n) {
  n = Math.max(50, Math.min(240, Math.round(n) || 50));
  if (store.guestHook) store.guestHook(n);
  else { const S = { ...plan(), guests: n, tables: null }; let j = {}; try { j = JSON.parse(localStorage.getItem(PLAN)) || {}; localStorage.setItem(PLAN, JSON.stringify({ ...j, S })); } catch { /* без запазване */ } }
  changed(); return n;
}
