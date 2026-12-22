// Начална страница и преминаване между нея и планера.
// Планерът (и 3D библиотеката) се зарежда чак когато някой го отвори.
import * as D from './data.js';
import * as L from './layout.js';

const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';

/* ---- страници ---- */
const SPOTS = ['styles', 'places', 'prices', 'questions'];
let plan, wish = null, homeY = 0, now;
function show(h) {
  const p = h === 'planner';
  if (p) {
    if (now !== 'planner') homeY = scrollY;
    $('home').hidden = true; $('planner').hidden = false; document.body.classList.add('plan'); scrollTo(0, 0);
    plan ||= import('./main.js'); const w = wish; wish = null;
    plan.then((m) => { if (w) m.preset(w); }).catch(() => { plan = null; $('load').innerHTML = '<p>Планерът не се зареди. Опреснете страницата.</p>'; });
  } else {
    plan?.then((m) => m.leave()); document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $('planner').hidden = true; $('home').hidden = false; document.body.classList.remove('plan');
    if (SPOTS.includes(h)) $('s-' + h).scrollIntoView({ behavior: calm || now === 'planner' ? 'auto' : 'smooth' });
    else scrollTo({ top: now === 'planner' ? homeY : 0, behavior: calm || now === 'planner' ? 'auto' : 'smooth' });
  }
  now = h;
}
const route = () => show(location.hash.slice(1));
addEventListener('hashchange', () => { if (location.hash.slice(1) !== now) route(); });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const d = a.dataset; if (d.tpl || d.venue) wish = { tpl: d.tpl, venue: d.venue, guests: +d.guests || 0 };
  const h = a.getAttribute('href').slice(1); if (location.hash.slice(1) === h) e.preventDefault(); show(h);
});

/* ---- корица ---- */
document.querySelectorAll('[data-hl]').forEach((b) => b.addEventListener('click', async () => {
  const k = b.dataset.hl, box = $('hero').querySelector('.pics'); let im = box.querySelector(`[data-l=${k}]`);
  document.querySelectorAll('[data-hl]').forEach((x) => x.setAttribute('aria-checked', x === b));
  if (!im) { im = new Image(); im.dataset.l = k; im.alt = ''; im.src = `img/h-${k}.jpg`; box.append(im); await im.decode().catch(() => {}); im.offsetWidth; }
  const want = document.querySelector('[data-hl][aria-checked=true]').dataset.hl;
  box.querySelectorAll('img').forEach((x) => x.classList.toggle('on', x.dataset.l === want));
}));

/* ---- сравнение ---- */
$('cmpr').addEventListener('input', (e) => $('cmp').style.setProperty('--x', e.target.value + '%'));

/* ---- стилове и места ---- */
$('roll').innerHTML = D.TEMPLATES.map((t) => `<a href="#planner" data-tpl="${t.id}"><img src="img/t-${t.id}.jpg" alt="" loading="lazy"><b>${t.name}</b><span>${D.VENUES[t.venue].name}, ${D.PALETTES[t.palette].name.toLowerCase()}</span></a>`).join('');
const roll = (d) => $('roll').scrollBy({ left: d * $('roll').firstChild.offsetWidth * 1.05, behavior: calm ? 'auto' : 'smooth' });
document.querySelectorAll('[data-roll]').forEach((b) => b.addEventListener('click', () => roll(+b.dataset.roll)));
const PIC = { beach: 'h-pbeach', vineyard: 'h-pvine', mountain: 'h-pmount', hall: 'h-phall' };
$('places').innerHTML = Object.entries(D.VENUES).map(([k, v]) => `<a href="#planner" data-venue="${k}"><img src="img/${PIC[k]}.jpg" alt="" loading="lazy"><b>${v.name}</b><span>${v.note}</span><em>наем ${eur(v.price)}</em></a>`).join('');

/* ---- сметка ---- */
let tpl = 'seaset';
$('h-t').innerHTML = ['seaset', 'vine', 'hall', 'pine'].map((id) => `<button role="radio" data-pk="${id}"><img src="img/t-${id}.jpg" alt=""><span>${D.TEMPLATES.find((t) => t.id === id).name}</span></button>`).join('');
function calc() {
  const g = +$('h-g').value, s = { ...D.initialState(), ...D.pick(D.TEMPLATES.find((t) => t.id === tpl)), guests: g }, { rows, total } = D.estimate(s, L.tablesNeeded(s));
  const per = (D.MENUS[s.menu].price + D.DRINKS[s.drinks].price + 15) * g, venue = D.VENUES[s.venue].price, n = L.tablesNeeded(s);
  const furn = D.TABLES[s.table].price * n + D.CHAIRS[s.chair].price * g, deco = D.CENTERS[s.center].price * n + D.ALTARS[s.altar].price + D.LIGHTS[s.light].price;
  const parts = [['Храна и напитки', per], ['Място', venue], ['Маси и столове', furn], ['Цветя и светлина', deco], ['Хора и техника', total - per - venue - furn - deco]];
  $('h-n').textContent = g; $('h-g').style.setProperty('--p', (g - 50) / 1.9 + '%'); $('h-sum').textContent = eur(total); $('h-per').textContent = `около ${eur(total / g)} на гост`;
  const mx = Math.max(...parts.map((p) => p[1])); $('h-bars').innerHTML = parts.map(([l, v]) => `<div><span>${l}</span><b>${eur(v)}</b><i style="width:${v / mx * 100}%"></i></div>`).join('');
  document.querySelectorAll('[data-pk]').forEach((b) => b.setAttribute('aria-checked', b.dataset.pk === tpl)); Object.assign($('h-go').dataset, { tpl, guests: g });
}
$('h-g').addEventListener('input', calc);
$('h-t').addEventListener('click', (e) => { const b = e.target.closest('[data-pk]'); if (b) { tpl = b.dataset.pk; calc(); } });
calc(); route();
