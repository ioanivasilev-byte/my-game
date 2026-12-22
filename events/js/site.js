// Начална страница, ценоразпис и преминаване между страниците.
// Планерът (и 3D библиотеката) се зарежда чак когато някой го отвори.
import * as D from './data.js';
import { PLACES, byId } from './vendors.js';
import * as L from './layout.js';
import * as Market from './market.js';
import * as Mine from './event.js';
import './film.js';

const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';

/* ---- страници ---- */
const SPOTS = ['styles', 'places', 'extras', 'prices', 'questions'], MINE = Object.keys(Mine.TABS), PAGES = ['planner', 'catalog', 'market', 'firm', 'cart', ...MINE], ys = {};
let plan, wish = null, now, page = 'home';
function show(h, back) {
  let [p, arg] = h.split('/'); if (!PAGES.includes(p) || (['market', 'firm', 'cart'].includes(p) && !Market.open(p, arg))) p = 'home'; else if (p !== 'market') Market.open(p, arg);
  if (p === 'home') Market.open('home'); Mine.open(p);
  const from = page; ys[now] = scrollY; if (from === 'planner' && p !== 'planner') plan?.then((m) => m.leave()); document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  for (const n of ['home', 'planner', 'catalog', 'market', 'firm', 'cart']) $(n).hidden = n !== p; $('mine').hidden = !MINE.includes(p); document.body.classList.toggle('plan', p === 'planner'); page = p; now = h;
  if (p === 'planner') {
    scrollTo(0, 0); plan ||= import('./main.js'); const w = wish; wish = null;
    plan.then((m) => { if (w) m.preset(w); m.sync(); }).catch((e) => { console.error(e); plan = null; $('load').innerHTML = '<p>Планерът не се зареди. Опреснете страницата.</p>'; });
  } else if (p === 'home' && SPOTS.includes(h) && !back) $('s-' + h).scrollIntoView({ behavior: calm || from !== 'home' ? 'auto' : 'smooth' });
  else { if (p === 'catalog') pickInit(); scrollTo({ top: back ? ys[h] || 0 : 0, behavior: calm || from !== p || p !== 'home' ? 'auto' : 'smooth' }); }
}
// Плавно преливане при смяна на страницата
const go = (h, back) => { const p = (x) => PAGES.includes(x?.split('/')[0]) ? x : 'home'; if (calm || !document.startViewTransition || p(h) === p(now)) show(h, back); else document.startViewTransition(() => show(h, back)); };
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== now) go(h, true); });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const d = a.dataset; if (d.tpl || d.venue) wish = { tpl: d.tpl, venue: d.venue, guests: +d.guests || 0 };
  if (a.id === 'pgo') { wish = { adds: [...picked] }; picked.clear(); }
  const h = a.getAttribute('href').slice(1); if (location.hash.slice(1) === h) e.preventDefault(); go(h);
});

/* ---- сравнение ---- */
$('cmpr').addEventListener('input', (e) => $('cmp').style.setProperty('--x', e.target.value + '%'));

/* ---- стилове и места ---- */
$('roll').innerHTML = D.TEMPLATES.map((t) => `<a href="#planner" data-tpl="${t.id}"><img src="img/t-${t.id}.jpg" alt="" loading="lazy"><b>${t.name}</b><span>${D.VENUES[t.venue].name}, ${D.PALETTES[t.palette].name.toLowerCase()}</span></a>`).join('');
const roll = (d) => $('roll').scrollBy({ left: d * $('roll').firstChild.offsetWidth * 1.05, behavior: calm ? 'auto' : 'smooth' });
document.querySelectorAll('[data-roll]').forEach((b) => b.addEventListener('click', () => roll(+b.dataset.roll)));
const PIC = { beach: 'h-pbeach', vineyard: 'h-pvine', mountain: 'h-pmount', hall: 'h-phall' };
const PV = Object.values(PLACES)[0].flatMap((_, n) => Object.entries(PLACES).filter(([, l]) => l[n]).map(([k, l]) => [k, byId(l[n])]));
const from = (v) => { const p = v.packs[0]; return p.price == null ? 'цена по запитване' : `от ${String(p.price.toFixed(p.price % 1 ? 2 : 0)).replace('.', ',')} € / гост`; };
$('places').innerHTML = PV.map(([k, v]) => `<a href="#firm/${v.id}" data-label="${v.name}"><img src="img/${v.photos[0]}" data-art="${PIC[k]}" alt="${v.name}" loading="lazy"><b>${v.name}</b><span>${D.VENUES[k].name}, ${v.city}</span><em>${from(v)}</em></a>`).join('');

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
$('cnt').textContent = Object.keys(D.ITEMS).length + Object.keys(D.SERVICES).length;
$('groups').innerHTML = ALL.map(([, g, n, c]) => { const v = Object.values(c).filter((x) => x.g === g); return `<li><b>${n}</b><span>${v.length} неща, от ${eur(Math.min(...v.map((x) => x.price)))}</span></li>`; }).join('');
const BASE = [
  ['Места', D.VENUES, ''], ['Осветление', D.LIGHTS, ''], ['Менюта', D.MENUS, ' / гост'], ['Напитки', D.DRINKS, ' / гост'],
  ['Маси', Object.fromEntries(Object.entries(D.TABLES).flatMap(([k, t]) => D.SIZES.map((n) => [k + n, { name: `${k === 'round' ? 'Кръгла' : 'Дълга'} за ${n}`, price: t.price[n] }]))), ' / бр.'],
  ['Столове', D.CHAIRS, ' / гост'], ['Покривки', D.LINENS, ' / маса'], ['Букети за масите', D.CENTERS, ' / маса'], ['Олтари', D.ALTARS, ''], ['Цветя по пътеката', D.PALETTES, ''],
];
$('jump').innerHTML = ALL.map(([t, g, n]) => `<button data-jump="${t}-${g}">${n}</button>`).join('') + '<button data-jump="base">Основни избори</button>';
$('clist').innerHTML = ALL.map(([t, g, n, c]) => `<section id="c-${t}-${g}"><h2>${n}</h2><div>${Object.entries(c).filter(([, v]) => v.g === g).map(([k, v]) => `<button role="checkbox" aria-checked="false" data-pick="${t}:${k}"><i></i><span>${v.name}<small data-cs="${t}:${k}"></small></span><b>${eur(v.price)}<small>${unit(v)}</small></b></button>`).join('')}</div></section>`).join('')
  + `<section id="c-base"><h2>Основни избори</h2><p>Тези се избират в самия планер.</p><div class="base">${BASE.map(([n, c, u]) => `<div><h3>${n}</h3>${Object.values(c).map((v) => `<p><span>${v.name}</span><b>${eur(v.price)}<small>${u}</small></b></p>`).join('')}</div>`).join('')}</div></section>`;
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
  if (d.pick) { if (!picked.delete(d.pick)) picked.add(d.pick); pickPaint(); } else if (b.id === 'pclr') { picked.clear(); pickPaint(); } else if (d.jump) $('c-' + d.jump).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
calc(); show(location.hash.slice(1));
