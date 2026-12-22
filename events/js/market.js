// Пазарът: списък с филтри, страница на фирма, сравнение и избраните фирми.
import { EVENTS } from './data.js';
import { CATS, CHECKED, CITIES, REAL, VENDORS, busy, byId, packSum } from './vendors.js';
import { store, changed, watch, choose, drop, inCart, plan, planTotal, setGuests, today, iso, nice } from './store.js';

const $ = (id) => document.getElementById(id);
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MONTHS = ['Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни', 'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'];
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20Z"/></svg>';
const F = { q: '', cat: '', event: '', city: '', max: 0, sort: 'top', free: true, fav: false, real: false };
let page = '', firm = null, cal = null, G = 160;

const price = (p) => p.price == null ? '<small>Цена по запитване</small>' : `${p.price % 1 ? p.price.toFixed(2).replace('.', ',') + '\u00a0€' : eur(p.price)}${p.per ? '<small> / гост</small>' : ''}`;
const none = (v) => v.packs.every((p) => p.price == null), sumOf = (p) => p.price == null ? 'по запитване' : eur(packSum(p, G));
const least = (v) => v.packs.reduce((a, p) => packSum(p, G) < packSum(a, G) ? p : a);
const star = (v) => v.real ? '' : `<span class="star" title="Примерна оценка">★ ${v.rating.toFixed(1).replace('.', ',')} <small>(${v.votes})</small></span>`;
const pic = (v, n = 0, lazy = true) => `<span class="ph${n ? ' b' : ''}"><img src="img/m-${v.img || v.id}.jpg" alt=""${lazy ? ' loading="lazy"' : ''}></span>`;
const where = (v) => v.city + (v.travels ? ', идва и другаде' : '');
const when = (v) => !store.date ? '' : v.real ? '<span>Питайте за датата</span>' : busy(v.id, store.date) ? `<span class="no">Заето на ${nice(store.date)}</span>` : `<span class="ok">Свободно на ${nice(store.date)}</span>`;
const tag = (v) => v.real ? '' : '<i class="tag">Пример</i>';
const favBtn = (v) => `<button class="fav" data-fav="${v.id}" aria-pressed="${store.favs.includes(v.id)}" aria-label="Любими: ${v.name}">${HEART}</button>`;
const card = (v) => { const p = least(v), c = inCart(v.id); return `<article class="vc"><a href="#firm/${v.id}">${pic(v)}<b>${v.name}</b></a>${tag(v)}${favBtn(v)}
  <p class="meta">${CATS[v.cat].name}, ${v.city}</p><p class="meta">${star(v)}${when(v)}</p>
  <div class="row"><strong>${v.packs.length > 1 && !none(v) ? '<small>от </small>' : ''}${price(p)}</strong>${c ? '<span class="ok">Избрано</span>' : `<label class="cp"><input type="checkbox" data-cmp="${v.id}"${store.cmp.includes(v.id) ? ' checked' : ''}> Сравни</label>`}</div></article>`; };

/* ---- списък ---- */
const opt = (o, first) => `<option value="">${first}</option>` + o.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
$('f-event').innerHTML = opt(Object.entries(EVENTS).map(([k, e]) => [k, e.name]), 'Всякакъв');
$('f-city').innerHTML = opt(CITIES.map((c) => [c, c]), 'Цялата страна');
$('f-max').innerHTML = opt([300, 600, 1000, 2500, 5000].map((n) => [n, `до ${eur(n)}`]), 'Без значение');
$('homecats').innerHTML = Object.entries(CATS).map(([k, c]) => { const l = VENDORS.filter((v) => v.cat === k); return `<a href="#market/${k}">${pic(l[0])}<b>${c.name}</b></a>`; }).join('');
function found(skipCat) {
  const q = F.q.toLowerCase().split(/\s+/).filter(Boolean);
  return VENDORS.filter((v) => (skipCat || !F.cat || v.cat === F.cat) && (!F.event || v.events.includes(F.event)) && (!F.city || v.city === F.city || v.travels)
    && (!F.max || (!none(v) && packSum(least(v), G) <= F.max)) && (!F.real || v.real) && (!F.fav || store.favs.includes(v.id)) && (!F.free || !store.date || !busy(v.id, store.date))
    && (!q.length || q.every((w) => `${v.name} ${CATS[v.cat].name} ${v.city} ${v.about} ${v.packs.map((p) => p.n + ' ' + p.inc.join(' ')).join(' ')}`.toLowerCase().includes(w))));
}
function list() {
  const all = found(true), s = F.sort, near = (v) => F.city && v.city === F.city ? 1 : 0;
  const l = found().sort((a, b) => s === 'cheap' ? none(a) - none(b) || packSum(least(a), G) - packSum(least(b), G) : s === 'rich' ? packSum(least(b), G) - packSum(least(a), G) : (s === 'top' && !!b.real - !!a.real) || near(b) - near(a) || (s === 'rate' ? b.rating - a.rating || b.votes - a.votes : b.rating * Math.log(b.votes + 1) - a.rating * Math.log(a.votes + 1)));
  $('mcats').innerHTML = [['', { name: 'Всички фирми' }], ...Object.entries(CATS)].map(([k, c]) => `<a href="#market${k ? '/' + k : ''}"${k === F.cat ? ' aria-current="page"' : ''}>${c.name}<small>${all.filter((v) => !k || v.cat === k).length}</small></a>`).join('');
  $('mh').textContent = F.cat ? CATS[F.cat].name : 'Фирми за вашето събитие';
  $('mn').textContent = `${l.length} ${l.length === 1 ? 'фирма' : 'фирми'}${store.date && F.free ? `, без заетите на ${nice(store.date)}` : ''}`;
  $('mlist').innerHTML = l.map(card).join('') || `<div class="none"><p>${F.fav && !store.favs.length ? 'Още нямате любими фирми. Докоснете сърцето върху снимката на някоя.' : 'Няма фирма, която да отговаря на всичко това.'}</p><button class="ghost" data-clear>Изчисти филтрите</button></div>`;
  $('f-q').value !== F.q && ($('f-q').value = F.q); for (const k of ['event', 'city', 'max']) $('f-' + k).value = F[k] || ''; $('f-date').min = today(); $('f-date').value = store.date; $('f-sort').value = F.sort; $('f-free').checked = F.free; $('f-fav').checked = F.fav; $('f-real').checked = F.real; $('f-free').disabled = !store.date;
}

/* ---- фирма ---- */
function calendar(v) {
  const [y, m] = cal, n = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7, t = today(); let h = '<i></i>'.repeat(lead);
  for (let d = 1; d <= n; d++) { const s = iso(y, m, d), b = busy(v.id, s), past = s < t; h += `<button data-day="${s}"${b || past ? ' disabled' : ''} class="${b && !past ? 'b' : ''}" aria-pressed="${s === store.date}" aria-label="${nice(s)}${b ? ', заето' : ''}">${d}</button>`; }
  const now = new Date();
  return `<div class="calh"><button data-mon="-1" aria-label="Предишен месец"${y === now.getFullYear() && m === now.getMonth() ? ' disabled' : ''}>‹</button><b>${MONTHS[m]} ${y}</b><button data-mon="1" aria-label="Следващ месец">›</button></div><div class="cal">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'].map((x) => `<span>${x}</span>`).join('')}${h}</div><p class="fine">Зачертаните дни са заети. Изберете ден и той важи за всички фирми.</p>`;
}
const ext = (h, t, c = 'ghost') => `<a class="${c}" href="${h}"${h.startsWith('tel:') ? '' : ' target="_blank" rel="noopener"'}>${t}</a>`;
function contact(v) {
  const { tel, ...l } = v.links;
  return `<div><h2>Връзка с фирмата</h2><div class="lnk">${ext(v.web, 'Към сайта им', 'gold')}${tel ? ext('tel:' + tel, tel) : ''}${Object.entries(l).map(([n, h]) => ext(h, n)).join('')}</div>
    <p class="dimp src">Пакетите и цените са от сайта на фирмата към ${nice(CHECKED)}. Тя още не е потвърдила този профил, затова проверете цената и свободните дати при нея.</p></div>`;
}
function firmPage() {
  const v = firm, c = inCart(v.id); cal ||= store.date ? [+store.date.slice(0, 4), +store.date.slice(5, 7) - 1] : [new Date().getFullYear(), new Date().getMonth()];
  $('firmbox').innerHTML = `<p class="crumb"><a href="#market">Фирми</a><a href="#market/${v.cat}">${CATS[v.cat].name}</a></p>
  <div class="gal">${v.photos?.length ? v.photos.map((f) => `<span class="ph"><img src="img/${f}" alt="Снимка на ${v.name}"></span>`).join('') : pic(v, 0, false) + pic(v, 1, false)}</div>${v.real && !v.photos.length ? `<p class="dimp cred">Илюстрации от нашия планер. <a href="${v.web}" target="_blank" rel="noopener">Вижте истинските им снимки на сайта на ${v.name}</a></p>` : ''}
  <div class="fcols"><div>
    <div class="row fh"><h1>${v.name}</h1>${favBtn(v)}</div>${v.real ? '' : '<p class="demo">Измислена фирма, сложена за пример.</p>'}
    <p class="meta">${star(v)}<span>${where(v)}</span>${when(v)}</p><p class="lead">${v.about}</p>
    <p class="meta">Работи за: ${v.events.map((e) => EVENTS[e].name.toLowerCase()).join(', ')}</p>
    <h2>Пакети</h2>${v.packs.map((p, i) => { const on = c?.p === i; return `<div class="pack${on ? ' on' : ''}"><div><h3>${p.n}</h3><ul>${p.inc.map((x) => `<li>${x}</li>`).join('')}</ul></div><div><strong>${price(p)}</strong>${p.per && p.price != null ? `<small>${eur(packSum(p, G))} за ${G} гости</small>` : ''}<button class="${on ? 'ghost' : 'gold'}" data-pack="${i}">${on ? 'Махни' : c ? 'Смени с този' : 'Избери'}</button></div></div>`; }).join('')}
    ${v.notes ? `<h2>Добре е да знаете</h2><ul class="notes">${v.notes.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
    ${c ? '<p class="after"><a class="gold" href="#cart">Към избраните фирми</a><a class="ghost" href="#planner">Виж в планера</a></p>' : ''}
  </div>${v.real ? contact(v) : `<div><h2>Свободни дати</h2><div id="calbox">${calendar(v)}</div>
    <h2>Отзиви</h2><p class="dimp">Тук ще пишат само клиенти, които са работили с фирмата през сайта. Оценката горе е примерна.</p></div>`}</div>
  <h2 class="alsoh">Още от „${CATS[v.cat].name}“</h2><div class="vgrid">${VENDORS.filter((x) => x.cat === v.cat && x !== v).map(card).join('')}</div>`;
}

/* ---- избрани ---- */
const NEED = ['venue', 'catering', 'photo', 'video', 'decor', 'music', 'host', 'cake', 'beauty', 'car', 'paper', 'plan'];
function cartPage() {
  const S = plan(), sum = store.cart.reduce((a, c) => a + packSum(byId(c.v).packs[c.p], G), 0), have = new Set(store.cart.map((c) => byId(c.v).cat));
  const bad = store.cart.filter((c) => store.date && busy(c.v, store.date)).length, miss = NEED.filter((k) => !have.has(k));
  $('clines').innerHTML = store.cart.map((c, i) => { const v = byId(c.v), p = v.packs[c.p]; return `<li><a href="#firm/${v.id}">${pic(v)}</a><div><a href="#firm/${v.id}"><b>${v.name}${v.real ? '' : ' (пример)'}</b></a><span>${CATS[v.cat].name}, пакет „${p.n}“</span>${when(v)}</div><strong>${sumOf(p)}</strong><button class="rm" data-drop="${i}" aria-label="Махни ${v.name}">×</button></li>`; }).join('') || '<li class="none"><p>Още не сте избрали фирма.</p><a class="gold" href="#market">Разгледай фирмите</a></li>';
  $('cartgo').hidden = !store.cart.length; if (document.activeElement !== $('c-g')) $('c-g').value = G; $('c-date').min = today(); $('c-date').value = store.date;
  $('csum').textContent = eur(sum); $('call').textContent = eur(planTotal()); $('cwarn').hidden = !bad; $('cwarn').textContent = bad === 1 ? 'Една от фирмите е заета на тази дата.' : `${bad} от фирмите са заети на тази дата.`;
  $('cmiss').innerHTML = miss.length ? `<h2>Още не сте избрали</h2><p class="dimp">Докато няма фирма, планерът смята с примерна цена.</p><div class="chips">${miss.map((k) => `<a href="#market/${k}">${CATS[k].name}</a>`).join('')}</div>` : '';
  $('c-ev').textContent = EVENTS[S.event]?.name || 'Сватба';
}
function askText() {
  const S = plan(), out = [`ЗАПИТВАНЕ: ${EVENTS[S.event]?.name || 'Сватба'}`, store.date ? `Дата: ${nice(store.date)}` : 'Дата: още не е избрана', `Гости: ${G}`];
  for (const c of store.cart) { const v = byId(c.v), p = v.packs[c.p]; out.push('', `${v.name} (${CATS[v.cat].name}, ${v.city})`, `Пакет „${p.n}“: ${sumOf(p)}`, v.real ? `Контакт: ${[v.links.tel, v.web].filter(Boolean).join(', ')}` : 'Измислена фирма за пример', `Включва: ${p.inc.join(', ')}`); }
  const w = $('c-note').value.trim(); if (w) out.push('', 'Бележка: ' + w); return out.join('\n');
}

/* ---- сравнение ---- */
function cmpBar() { const n = store.cmp.length; $('cmpbar').hidden = !n || page !== 'market'; $('cmpn').textContent = n === 1 ? 'Една фирма за сравнение. Изберете още една.' : `${n} фирми за сравнение`; $('cmpgo').disabled = n < 2; }
function cmpOpen() {
  const l = store.cmp.map(byId), r = (n, f) => `<tr><th scope="row">${n}</th>${l.map((v) => `<td>${f(v)}</td>`).join('')}</tr>`;
  $('cmpt').innerHTML = `<thead><tr><td></td>${l.map((v) => `<th scope="col"><a href="#firm/${v.id}">${pic(v)}${v.name}${v.real ? '' : ' (пример)'}</a></th>`).join('')}</tr></thead><tbody>${r('Вид', (v) => CATS[v.cat].name)}${r('Оценка', (v) => star(v) || 'още няма')}${r('Град', where)}${store.date ? r('Дата', when) : ''}${r('Пакети', (v) => v.packs.map((p) => `<p><b>${p.n}</b><br>${price(p)}<br><small>${p.inc.join(', ')}</small></p>`).join(''))}</tbody>`;
  $('cmpt').style.minWidth = 70 + l.length * 124 + 'px'; $('cmpd').showModal();
}

export function draw() { G = plan().guests; const n = store.cart.length; document.querySelectorAll('.cartn').forEach((b) => { b.textContent = n; b.hidden = !n; }); if (page === 'market') list(); if (page === 'firm') firmPage(); if (page === 'cart') cartPage(); cmpBar(); }
// Връща false, ако няма такава фирма или категория
export function open(p, arg) {
  if (p === 'market') { if (arg && !CATS[arg]) return false; F.cat = arg || ''; }
  if (p === 'firm') { const v = byId(arg); if (!v) return false; if (v !== firm) cal = null; firm = v; }
  page = p; draw(); return true;
}
watch(draw);

let t; $('f-q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; list(); }, 120); });
$('mform').addEventListener('submit', (e) => { e.preventDefault(); F.q = $('f-q').value; list(); });
$('hq').addEventListener('submit', (e) => { e.preventDefault(); Object.assign(F, { q: $('hq-i').value.trim() }); location.hash = 'market'; });
document.addEventListener('change', (e) => {
  const el = e.target, k = el.id.slice(2);
  if (el.dataset.cmp) { const id = el.dataset.cmp; if (store.cmp.includes(id)) store.cmp = store.cmp.filter((x) => x !== id); else if (store.cmp.length > 2) { store.cmp = [...store.cmp.slice(1), id]; } else store.cmp.push(id); changed(); document.querySelector(`[data-cmp="${id}"]`)?.focus({ preventScroll: true }); }
  else if (el.id === 'c-g') el.value = setGuests(+el.value);
  else if (el.id === 'c-date' || (k === 'date' && el.closest('#mform'))) { store.date = el.value >= today() ? el.value : ''; cal = null; changed(); }
  else if (el.form?.id === 'mform' && el.id !== 'f-q') { F[k] = el.type === 'checkbox' ? el.checked : k === 'max' ? +el.value : el.value; list(); }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.fav) { store.favs = store.favs.includes(d.fav) ? store.favs.filter((x) => x !== d.fav) : [...store.favs, d.fav]; changed(); document.querySelector(`.page:not([hidden]) [data-fav="${d.fav}"]`)?.focus({ preventScroll: true }); }
  else if (d.pack) { choose(firm.id, +d.pack); document.querySelector(`[data-pack="${d.pack}"]`)?.focus({ preventScroll: true }); }
  else if (d.drop) drop(+d.drop);
  else if (d.day) { store.date = store.date === d.day ? '' : d.day; changed(); document.querySelector(`[data-day="${d.day}"]`)?.focus({ preventScroll: true }); }
  else if (d.mon) { const x = new Date(cal[0], cal[1] + +d.mon, 1); cal = [x.getFullYear(), x.getMonth()]; $('calbox').innerHTML = calendar(firm); document.querySelector(`[data-mon="${d.mon}"]:not(:disabled)`)?.focus({ preventScroll: true }); }
  else if ('clear' in d) { Object.assign(F, { q: '', event: '', city: '', max: 0, fav: false, real: false }); store.date = ''; changed(); }
  else if (b.id === 'cmpgo') cmpOpen(); else if (b.id === 'cmpclr') { store.cmp = []; changed(); } else if (b.closest('#cmpd') && 'close' in d) $('cmpd').close();
});
$('askf').addEventListener('submit', async (e) => {
  e.preventDefault(); const x = askText(), o = $('askst');
  try { await navigator.clipboard.writeText(x); o.textContent = 'Копирано. Поставете текста в съобщение или имейл.'; }
  catch { o.textContent = 'Браузърът не позволи копиране. Маркирайте текста:'; const a = document.createElement('textarea'); a.readOnly = true; a.rows = 9; a.value = x; o.append(a); a.select(); }
});
$('nreal').textContent = new Set(REAL.map((v) => v.web)).size; draw();
