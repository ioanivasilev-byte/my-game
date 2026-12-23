// Споделен ден: двата телефона пазят едно и също в базата. Който има тайния линк, може да променя.
import { call, online, site } from './api.js';
import { merge } from './merge.js';
import { store, patch, plan, changed, nice } from './store.js';
import * as D from './data.js';
import { ev, saveEv, draw, addReply } from './event.js';

const $ = (id) => document.getElementById(id), KEY = 'gd-day', clone = (x) => JSON.parse(JSON.stringify(x));
let day = null, base = null, busy = false, bad = 0, asked = 0;
try { day = JSON.parse(localStorage.getItem(KEY)); base = day?.base; } catch { /* без запазване */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...day, base })); } catch { /* без запазване */ } };

function card() {
  const e = D.EVENTS[plan().event] || D.EVENTS.wedding;
  return { names: ev.names, event: plan().event, of: e.name, date: store.date ? nice(store.date) : '', place: ev.place, program: (ev.program || []).filter((x) => x.pub).map((x) => ({ t: x.t, n: x.n, p: x.p })) };
}
// Качените собствени снимки остават само в телефона: големи са
function local() { const { draft, board, ...e } = ev; return clone({ plan: plan(), market: { cart: store.cart.map(({ v, p }) => ({ v, p })), favs: store.favs, date: store.date }, event: { ...e, board: board.filter((b) => !b.src.startsWith('data:')) }, card: card() }); }
function apply(d) {
  const own = ev.board.filter((b) => b.src.startsWith('data:')), seen = new Set(); for (const [k, l] of Object.entries(d.plan.names || {})) { d.plan.names[k] = l.filter((n) => { const q = n.toLocaleLowerCase('bg'); return !seen.has(q) && seen.add(q); }); if (!d.plan.names[k].length) delete d.plan.names[k]; }
  Object.assign(ev, d.event, { draft: ev.draft, board: [...own, ...d.event.board] }); saveEv();
  store.cart = d.market.cart.map((c) => ({ ...c, placed: store.cart.find((x) => x.v === c.v)?.placed ?? 1 })); store.favs = d.market.favs; store.date = d.market.date;
  if (JSON.stringify(plan()) !== JSON.stringify(d.plan)) patch(d.plan); else changed(); draw();
}
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range';
const differs = (a, b) => JSON.stringify({ ...a, card: 0 }, sortKeys) !== JSON.stringify({ ...b, card: 0 }, sortKeys);
function sortKeys(_, v) { return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v; }

async function tick(force) {
  if (!day || busy) return; busy = true;
  try {
    let mine = local(); const dirty = differs(mine, base) || JSON.stringify(mine.card) !== JSON.stringify(base.card);
    if (dirty) {
      for (let i = 0; i < 4; i++) {
        const r = await call('day_save', { token: day.token, data: mine, base: day.rev }); if (!r) return gone();
        day.rev = r.rev; if (r.ok) { base = mine; break; }
        if (typing()) { day.rev = 0; break; } // ще се слее, щом човекът спре да пише
        const now = local(), m = merge(base, now, r.data); base = r.data; if (differs(m, now)) apply(clone(m)); mine = local();
      }
      keep();
    }
    if (force || Date.now() - asked > 7000) {
      asked = Date.now(); const r = await call('day_get', { token: day.token, since: day.rev }); if (!r) return gone(); day.invite = r.invite;
      if (r.data && !typing()) { const now = local(), m = merge(base, now, r.data); base = r.data; day.rev = r.rev; if (differs(m, now)) apply(clone(m)); }
      for (const x of r.replies) addReply(x); keep();
    }
    bad = 0;
  } catch (e) { bad++; if (bad === 1) console.warn('sync', e.message); } finally { busy = false; paint(); }
}
function gone() { day = null; localStorage.removeItem(KEY); paint(); }

async function create() { const data = local(), r = await call('day_create', { data }); day = { token: r.token, invite: r.invite, rev: r.rev }; base = data; keep(); paint(); }
const root = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const dayLink = () => `${root()}?k=${encodeURIComponent(site)}#den/${day.token}`, inviteLink = () => `${root()}pokana.html#${day.invite}`;
async function give(url, text, o) {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text} ${url}`); o.textContent = 'Копирано. Поставете го във Viber, Messenger или имейл.'; } catch { o.textContent = url; }
}
function paint() {
  $('sh-say').textContent = !day ? 'Планирате заедно? Отворете същия ден и на другия телефон.' : bad > 1 ? 'Няма връзка. Промените са запазени тук и ще се изпратят после.' : 'Свързан е. Промените се виждат и на другия телефон.';
  $('sh-go').textContent = day ? 'Изпрати линка пак' : 'Изпрати линк'; const n = (ev.seen || []).length; $('iv-n').textContent = n ? `Получени отговори: ${n}. Вече са в списъка с гости.` : '';
}
// Ново устройство: линкът носи тайния код след #
async function join(token) {
  const r = await call('day_get', { token, since: 0 }); if (!r) return $('sh-say').textContent = 'Този линк вече не работи. Поискайте нов.';
  const mineNow = ev.guests.length || ev.program || ev.names || store.cart.length;
  if (day?.token !== token && mineNow && !confirm('Да отворим ли споделения ден? Той ще замени това, което сте правили на този телефон.')) return;
  if (mineNow) try { localStorage.setItem('gd-backup', JSON.stringify(local())); } catch { /* без копие */ }
  day = { token, invite: r.invite, rev: r.rev }; base = r.data; apply(clone(r.data)); keep(); paint(); tick(true);
}
if (online) {
  document.body.classList.add('online');
  const h = location.hash.match(/^#den\/(\w{40,})$/); if (h) { history.replaceState(null, '', '#event'); setTimeout(() => join(h[1]).catch(() => { $('sh-say').textContent = 'Няма връзка. Отворете линка пак.'; }), 0); }
  const act = (id, say, f) => $(id).addEventListener('click', async () => { const b = $(id); b.disabled = true; try { if (!day) await create(); else await tick(true); await f($(say)); } catch { $(say).textContent = 'Няма връзка. Опитайте пак.'; } b.disabled = false; });
  act('sh-go', 'sh-ok', (o) => give(dayLink(), 'Нашият ден в Golden Day:', o));
  act('iv-go', 'iv-ok', (o) => give(inviteLink(), `${ev.names ? ev.names + ' ви канят.' : 'Каним ви на нашия празник.'} Отговорете тук:`, o));
  setInterval(() => document.visibilityState === 'visible' && tick(), 1500);
  document.addEventListener('visibilitychange', () => tick(document.visibilityState === 'visible')); addEventListener('online', () => tick(true));
  paint(); tick(true);
}
