// Начална страница, ценоразпис и преминаване между страниците.
// Планерът (и 3D библиотеката) се зарежда чак когато някой го отвори.
import * as D from './data.js';
import { PLACES, byId } from './vendors.js';
import * as L from './layout.js';
import * as Market from './market.js';
import * as Mine from './event.js';
import './sync.js';
import './film.js';
import { remember, lastPage, dropToPage, back as pop } from './back.js';

const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';

/* ---- страници ---- */
const INFO = ['places', 'styles', 'prices', 'questions'], MINE = Object.keys(Mine.TABS), PAGES = ['planner', 'rooms', 'catalog', 'market', 'firm', 'cart', ...INFO, ...MINE], ys = {};
let plan, rooms, wish = null, now, page = 'home';
function show(h, back) {
  let [p, arg] = h.split('/'); if (!PAGES.includes(p) || (['market', 'firm', 'cart'].includes(p) && !Market.open(p, arg))) p = 'home'; else if (p !== 'market') Market.open(p, arg);
  if (p === 'home') Market.open('home'); Mine.open(p);
  const from = page; ys[now] = scrollY; if (from === 'planner' && p !== 'planner') plan?.then((m) => m.leave()); if (from === 'rooms' && p !== 'rooms') rooms?.then((m) => m.leave()); document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  for (const n of ['home', 'planner', 'rooms', 'catalog', 'market', 'firm', 'cart']) $(n).hidden = n !== p; for (const n of INFO) $('pg-' + n).hidden = n !== p; $('mine').hidden = !MINE.includes(p);
  const top = { catalog: 'prices', firm: 'market', rooms: 'places', cart: 'market' }[p] || (MINE.includes(p) ? 'event' : p); document.querySelectorAll('.nav nav a, #menu a, #bar a').forEach((a) => { if (a.getAttribute('href') === '#' + top) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); document.body.classList.toggle('plan', p === 'planner'); document.body.classList.toggle('in3d', p === 'rooms'); page = p; now = h;
  if (p === 'planner') {
    scrollTo(0, 0); plan ||= import('./main.js'); const w = wish; wish = null;
    plan.then((m) => { if (w) m.preset(w); m.sync(); }).catch((e) => { console.error(e); plan = null; $('load').innerHTML = '<p>Планерът не се зареди. Опреснете страницата.</p>'; });
  } else if (p === 'rooms') {
    scrollTo(0, 0); rooms ||= import('./rooms.js');
    rooms.then((m) => { if (page === 'rooms') m.open(arg || now.split('/')[1]); }).catch((e) => { console.error(e); rooms = null; $('r-load').textContent = 'Местата не се заредиха. Опреснете страницата.'; });
  } else { if (p === 'catalog') pickInit(); scrollTo({ top: back ? ys[h] || 0 : 0, behavior: calm || from !== p || p !== 'home' ? 'auto' : 'smooth' }); }
}
// Плавно преливане при смяна на страницата
let aim; // накъде сме тръгнали; now се сменя чак след преливането
const go = (h, back) => { aim = h; const p = (x) => PAGES.includes(x?.split('/')[0]) ? x : 'home'; if (calm || !document.startViewTransition || p(h) === p(now)) show(h, back); else document.startViewTransition(() => show(h, back)); };
const same = (a, b) => (a || 'home') === (b || 'home');
// Бутонът на браузъра и нашата стрелка вървят по една и съща следа
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (same(h, aim)) return; if (lastPage() != null && same(lastPage(), h)) dropToPage(); else remember({ h: aim }); go(h, true); });
function goBack() {
  const e = pop(); if (e?.f) return e.f(); const h = e ? e.h || 'home' : 'home'; go(h, true);
  try { history.replaceState(null, '', '#' + h); } catch { location.hash = h; }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-back]')) return goBack(); if (e.target.closest('[data-menu]')) return $('menu').showModal(); if (e.target.id === 'menu' || e.target.closest('[data-mclose]')) return $('menu').close();
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const d = a.dataset; if (d.tpl || d.venue) wish = { tpl: d.tpl, venue: d.venue, guests: +d.guests || 0 };
  if (a.id === 'pgo') { wish = { adds: [...picked] }; picked.clear(); }
  const h = a.getAttribute('href').slice(1); if (location.hash.slice(1) === h) e.preventDefault(); if (!same(h, aim)) remember({ h: aim }); go(h);
});

/* ---- сравнение ---- */
$('cmpr').addEventListener('input', (e) => $('cmp').style.setProperty('--x', e.target.value + '%'));

/* ---- стилове и места ---- */
$('roll').innerHTML = D.TEMPLATES.map((t) => `<a href="#planner" data-tpl="${t.id}"><img src="img/t-${t.id}.jpg" alt="" loading="lazy"><b>${t.name}</b><span>${D.VENUES[t.venue].name}, ${D.PALETTES[t.palette].name.toLowerCase()}</span></a>`).join('');
const PIC = { beach: 'h-pbeach', vineyard: 'h-pvine', mountain: 'h-pmount', hall: 'h-phall' };
const PV = Object.values(PLACES)[0].flatMap((_, n) => Object.entries(PLACES).filter(([, l]) => l[n]).map(([k, l]) => [k, byId(l[n])]));
const from = (v) => { const p = v.packs[0]; return p.price == null ? 'цена по запитване' : `от ${String(p.price.toFixed(p.price % 1 ? 2 : 0)).replace('.', ',')} € / гост`; };
$('places').innerHTML = PV.map(([k, v]) => `<a href="#firm/${v.id}"><img src="img/${v.photos[0]}" data-art="${PIC[k]}" alt="${v.name}" loading="lazy"><b>${v.name}</b><span>${D.VENUES[k].name}, ${v.city}</span><em>${from(v)}</em></a>`).join('');

/* ---- сметка ---- */
let tpl = 'seaset', shown = 0, ct;
function count(to) { cancelAnimationFrame(ct); const a = shown, t0 = performance.now(); if (calm || !a) { shown = to; $('h-sum').textContent = eur(to); return; } const f = (t) => { const k = Math.min(1, (t - t0) / 450); shown = a + (to - a) * (1 - (1 - k) ** 3); $('h-sum').textContent = eur(shown); if (k < 1) ct = requestAnimationFrame(f); }; ct = requestAnimationFrame(f); }
$('h-t').innerHTML = ['seaset', 'vine', 'hall', 'pine'].map((id) => `<button role="radio" data-pk="${id}"><img src="img/t-${id}.jpg" alt=""><span>${D.TEMPLATES.find((t) => t.id === id).name}</span></button>`).join('');
function calc() {
  const g = +$('h-g').value, s = { ...D.initialState(), ...D.pick(D.TEMPLATES.find((t) => t.id === tpl)), guests: g }, { rows, total } = D.estimate(s, L.tablesNeeded(s));
  const parts = [['Храна и напитки', [D.GROUPS.food]], ['Място и светлина', ['Място и светлина']], ['Маси и столове', ['Маси и столове']], ['Цветя и украса', ['Цветя и украса']]].map(([l, gs]) => [l, rows.filter((q) => gs.includes(q.group)).reduce((x, q) => x + q.sum, 0)]);
  parts.push(['Техника и хора', total - parts.reduce((x, q) => x + q[1], 0)]);
  $('h-n').textContent = g; $('h-g').style.setProperty('--p', (g - 50) / 1.9 + '%'); count(total); $('h-per').textContent = `около ${eur(total / g)} на гост`;
  const mx = Math.max(...parts.map((p) => p[1])); $('h-bars').innerHTML = parts.map(([l, v]) => `<div><span>${l}</span><b>${eur(v)}</b><i style="width:${v / mx * 100}%"></i></div>`).join('');
  document.querySelectorAll('[data-pk]').forEach((b) => b.setAttribute('aria-checked', b.dataset.pk === tpl)); Object.assign($('h-go').dataset, { tpl, guests: g });
}
$('h-g').addEventListener('input', calc);
$('h-t').addEventListener('click', (e) => { const b = e.target.closest('[data-pk]'); if (b) { tpl = b.dataset.pk; calc(); } });

/* ---- ценоразпис ---- */
const ALL = [...Object.entries(D.ITEM_GROUPS).map(([g, n]) => ['item', g, n, D.ITEMS]), ...Object.entries(D.GROUPS).map(([g, n]) => ['svc', g, n, D.SERVICES])], CAT = { item: D.ITEMS, svc: D.SERVICES };
const UNIT = { guest: ' / гост', table: ' / маса' }, unit = (v) => UNIT[v.per] || (v.max > 1 ? ' / бр.' : ''), picked = new Set(); let guests = 160, size = 10;
const BASE = [
  ['Места', D.VENUES, ''], ['Осветление', D.LIGHTS, ''], ['Менюта', D.MENUS, ' / гост'], ['Напитки', D.DRINKS, ' / гост'],
  ['Маси', Object.fromEntries(Object.entries(D.TABLES).flatMap(([k, t]) => D.SIZES.map((n) => [k + n, { name: `${k === 'round' ? 'Кръгла' : 'Дълга'} за ${n}`, price: t.price[n] }]))), ' / бр.'],
  ['Столове', D.CHAIRS, ' / гост'], ['Покривки', D.LINENS, ' / маса'], ['Букети за масите', D.CENTERS, ' / маса'], ['Олтари', D.ALTARS, ''], ['Цветя по пътеката', D.PALETTES, ''],
];
$('clist').innerHTML = ALL.map(([t, g, n, c]) => `<details id="c-${t}-${g}"><summary><h2>${n}</h2><small>${Object.values(c).filter((v) => v.g === g).length} неща</small></summary><div>${Object.entries(c).filter(([, v]) => v.g === g).map(([k, v]) => `<button role="checkbox" aria-checked="false" data-pick="${t}:${k}"><i></i><span>${v.name}<small data-cs="${t}:${k}"></small></span><b>${eur(v.price)}<small>${unit(v)}</small></b></button>`).join('')}</div></details>`).join('')
  + `<details id="c-base"><summary><h2>Маси, меню и украса</h2></summary><p>Тези се избират в самия планер.</p><div class="base">${BASE.map(([n, c, u]) => `<div><h3>${n}</h3>${Object.values(c).map((v) => `<p><span>${v.name}</span><b>${eur(v.price)}<small>${u}</small></b></p>`).join('')}</div>`).join('')}</div></details>`;
const money = (id) => { const [t, k] = id.split(':'); return D.cost(CAT[t][k], 1, guests, Math.ceil(guests / size)); };
function pickInit() { try { const q = JSON.parse(localStorage.getItem('venchilo-v1'))?.S; if (q?.guests) { guests = q.guests; size = q.size; } } catch { /* по подразбиране */ } $('cg').value = guests; pickPaint(); }
function pickPaint() {
  $('cgn').textContent = guests; $('cg').style.setProperty('--p', (guests - 50) / 1.9 + '%');
  document.querySelectorAll('[data-cs]').forEach((b) => { const [t, k] = b.dataset.cs.split(':'); b.textContent = CAT[t][k].per ? `общо ${eur(money(b.dataset.cs))}` : ''; });
  document.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-checked', picked.has(b.dataset.pick)));
  $('pickbar').hidden = !picked.size; $('pn').textContent = `${picked.size} ${picked.size === 1 ? 'избрано' : 'избрани'}`; $('ps').textContent = eur([...picked].reduce((x, id) => x + money(id), 0));
}
$('cg').addEventListener('input', (e) => { guests = +e.target.value; pickPaint(); });
$('catalog').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.pick) { if (!picked.delete(d.pick)) picked.add(d.pick); pickPaint(); } else if (b.id === 'pclr') { picked.clear(); pickPaint(); } });
calc(); aim = location.hash.slice(1); show(aim);
