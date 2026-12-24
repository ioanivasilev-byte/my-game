// Пазарът: списък с филтри, страница на фирма, сравнение и избраните фирми.
import { pin, isPinned } from './event.js';
import { call, online } from './api.js';
import { EVENTS, VENUES, TABLES, PALETTES } from './data.js';
import { ART, CATS, CHECKED, CITIES, COVER, VENDORS, byId, sceneOf, packSum } from './vendors.js';
import { store, changed, watch, choose, drop, inCart, plan, planTotal, setGuests, today, iso, nice } from './store.js';
// места, които могат да се разгледат отвътре
const IN3D = { copsa: [['copsa', 'Разгледайте залата в 3D']], yastrebets: [['tent', 'Шатрата в 3D'], ['forest', 'Гората в 3D']], salla: [['salla', 'Разгледайте двора в 3D']] };

const $ = (id) => document.getElementById(id);
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20Z"/></svg>';
const F = { q: '', cat: '', event: '', city: '', max: 0, sort: 'top', fav: false };
let cmpOn = false, land = true, page = '', firm = null, G = 160;

const price = (p) => p.price == null ? '<small>Цена по запитване</small>' : `${p.price % 1 ? p.price.toFixed(2).replace('.', ',') + '\u00a0€' : eur(p.price)}${p.per ? '<small> / гост</small>' : ''}`;
const none = (v) => v.packs.every((p) => p.price == null), sumOf = (p) => p.price == null ? 'по запитване' : eur(packSum(p, G));
const least = (v) => v.packs.reduce((a, p) => packSum(p, G) < packSum(a, G) ? p : a);
const art = (c, n = 0, lazy = true) => `<span class="ph art${n ? ' b' : ''}"><img src="img/${ART[c]}.jpg" alt=""${lazy ? ' loading="lazy"' : ''}></span>`;
// Без файл (напр. копие на сайта без img/firms) остава илюстрацията
const pic = (v, n = 0, lazy = true) => v.photos[n] ? `<span class="ph"><img src="img/${v.photos[n]}" data-art="${ART[v.cat]}" alt="Снимка от сайта на ${v.name}"${lazy ? ' loading="lazy"' : ''}></span>` : art(v.cat, n, lazy);
document.addEventListener('error', (e) => { const i = e.target, a = i.dataset?.art; if (a) { delete i.dataset.art; i.alt = ''; i.parentNode.classList.add('art'); i.src = `img/${a}.jpg`; } }, true);
const where = (v) => v.city + (v.travels ? ', идва и другаде' : '');
const favBtn = (v) => `<button class="fav" data-fav="${v.id}" aria-pressed="${store.favs.includes(v.id)}" aria-label="Любими: ${v.name}">${HEART}</button>`;
const card = (v) => { const p = least(v), c = inCart(v.id); return `<article class="vc"><a href="#firm/${v.id}">${pic(v)}<b>${v.name}</b></a>${favBtn(v)}
  <p class="meta">${CATS[v.cat].name}, ${v.city}</p>
  <div class="row"><strong>${v.packs.length > 1 && !none(v) ? '<small>от </small>' : ''}${price(p)}</strong>${c ? '<span class="ok">Избрано</span>' : `<label class="cp"><input type="checkbox" data-cmp="${v.id}"${store.cmp.includes(v.id) ? ' checked' : ''}> Сравни</label>`}</div></article>`; };

/* ---- списък ---- */
const opt = (o, first) => `<option value="">${first}</option>` + o.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
$('f-event').innerHTML = opt(Object.entries(EVENTS).map(([k, e]) => [k, e.name]), 'Всякакъв');
$('f-city').innerHTML = opt(CITIES.map((c) => [c, c]), 'Цялата страна');
$('f-max').innerHTML = opt([300, 600, 1000, 2500, 5000].map((n) => [n, `до ${eur(n)}`]), 'Без значение');
// първо шестте най-търсени вида, другите се отварят с бутон
const TOP = ['venue', 'photo', 'video', 'music', 'decor', 'cake'];
$('homecats').innerHTML = [...TOP, ...Object.keys(CATS).filter((k) => !TOP.includes(k))].map((k) => { const c = CATS[k]; const [id, n] = COVER[k], v = byId(id); return `<a href="#market/${k}">${pic({ ...v, cat: k }, n)}<b>${c.name}</b><small>${v.name}</small></a>`; }).join('');
function found() {
  const q = F.q.toLowerCase().split(/\s+/).filter(Boolean);
  return VENDORS.filter((v) => (!F.cat || v.cat === F.cat) && (!F.event || v.events.includes(F.event)) && (!F.city || v.city === F.city || v.travels)
    && (!F.max || (!none(v) && packSum(least(v), G) <= F.max)) && (!F.fav || store.favs.includes(v.id))
    && (!q.length || q.every((w) => `${v.name} ${CATS[v.cat].name} ${v.city} ${v.about} ${v.packs.map((p) => p.n + ' ' + p.inc.join(' ')).join(' ')}`.toLowerCase().includes(w))));
}
function list() {
  $('mland').hidden = !land; $('mfull').hidden = land;
  const s = F.sort, near = (v) => F.city && v.city === F.city ? 1 : 0;
  const l = found().sort((a, b) => s === 'cheap' ? none(a) - none(b) || packSum(least(a), G) - packSum(least(b), G) : s === 'rich' ? packSum(least(b), G) - packSum(least(a), G) : near(b) - near(a));
  $('mh').textContent = land ? 'Фирми' : F.cat ? CATS[F.cat].name : F.q ? 'Резултати' : 'Всички фирми';
  $('mn').textContent = `${l.length} ${l.length === 1 ? 'фирма' : 'фирми'}`;
  $('mlist').innerHTML = l.map(card).join('') || `<div class="none"><p>${F.fav && !store.favs.length ? 'Още нямате любими фирми. Докоснете сърцето върху снимката на някоя.' : 'Няма фирма, която да отговаря на всичко това.'}</p><button class="ghost" data-clear>Изчисти филтрите</button></div>`;
  $('f-q').value !== F.q && ($('f-q').value = F.q); for (const k of ['event', 'city', 'max']) $('f-' + k).value = F[k] || ''; $('f-sort').value = F.sort; $('f-fav').checked = F.fav;
  const n = ['event', 'city', 'max', 'fav'].filter((k) => F[k]).length + (F.sort !== 'top'); $('f-n').textContent = n ? ` (${n})` : '';
  const on = cmpOn || store.cmp.length > 0; $('mlist').classList.toggle('cmpon', on); $('cmpon').setAttribute('aria-pressed', on); $('cmpon').textContent = on ? 'Спри сравнението' : 'Сравни фирми'; $('cmpon').hidden = l.length < 2;
}

/* ---- фирма ---- */
const ext = (h, t, c = 'ghost') => `<a class="${c}" href="${h}"${h.startsWith('tel:') ? '' : ' target="_blank" rel="noopener"'}>${t}</a>`;
function contact(v) {
  const { tel, ...l } = v.links;
  return `<div><h2>Връзка с фирмата</h2><div class="lnk">${ext(v.web, 'Към сайта им', 'gold')}${tel ? ext('tel:' + tel, tel) : ''}${Object.entries(l).map(([n, h]) => ext(h, n)).join('')}</div>
    <p class="dimp src">Пакетите и цените са от сайта на фирмата към ${nice(CHECKED)}. Тя още не е потвърдила този профил, затова проверете цената и свободните дати при нея.</p></div>`;
}
function firmPage() {
  const v = firm, c = inCart(v.id);
  $('firmbox').innerHTML = `<p class="crumb"><a href="#market">Фирми</a><a href="#market/${v.cat}">${CATS[v.cat].name}</a></p>
  <div class="gal${v.photos.length === 1 ? ' one' : ''}">${pic(v, 0, false)}${v.photos.length === 1 ? '' : v.photos.length ? v.photos.slice(1).map((_, i) => pic(v, i + 1, false)).join('') : pic(v, 1, false)}</div><p class="dimp cred">${v.photos.length ? 'Снимки: ' : 'Илюстрации от нашия планер. Истинските снимки са при '}<a href="${v.web}" target="_blank" rel="noopener">${v.name}</a></p>
  ${v.photos.length ? `<p><button class="ghost" data-pin="${v.id}" aria-pressed="${isPinned('img/' + v.photos[0])}">${isPinned('img/' + v.photos[0]) ? 'В таблото е' : 'Запази снимката в таблото'}</button></p>` : ''}
  <div class="fcols"><div>
    <div class="row fh"><h1>${v.name}</h1>${favBtn(v)}</div>
    <p class="meta"><span>${where(v)}</span></p><p class="lead">${v.about}</p>
    <p class="meta">Работи за: ${v.events.map((e) => EVENTS[e].name.toLowerCase()).join(', ')}</p>
    ${IN3D[v.id] ? `<div class="r-go">${IN3D[v.id].map(([k, n]) => `<a class="dark" href="#rooms/${k}">${n}</a>`).join('')}</div>` : ''}
    ${sceneOf(v.id) ? `<p class="after"><a class="ghost" href="#planner" data-venue="${sceneOf(v.id)}">Подредете подобно място в планера</a></p>` : ''}
    <h2>Пакети</h2>${v.packs.map((p, i) => { const on = c?.p === i; return `<div class="pack${on ? ' on' : ''}"><div><h3>${p.n}</h3><ul>${p.inc.map((x) => `<li>${x}</li>`).join('')}</ul></div><div><strong>${price(p)}</strong>${p.per && p.price != null ? `<small>${eur(packSum(p, G))} за ${G} гости</small>` : ''}<button class="${on ? 'ghost' : 'gold'}" data-pack="${i}">${on ? 'Махни' : c ? 'Смени с този' : 'Избери'}</button></div></div>`; }).join('')}
    ${v.notes.length ? `<h2>Добре е да знаете</h2><ul class="notes">${v.notes.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
    ${c ? '<p class="after"><a class="gold" href="#cart">Към избраните фирми</a><a class="ghost" href="#planner">Виж в планера</a></p>' : ''}
  </div>${contact(v)}</div>
  <h2 class="alsoh">Още от „${CATS[v.cat].name}“</h2><div class="vgrid">${VENDORS.filter((x) => x.cat === v.cat && x !== v).map(card).join('')}</div>`;
}

/* ---- избрани ---- */
const NEED = ['venue', 'catering', 'photo', 'video', 'decor', 'music', 'host', 'cake', 'beauty', 'car', 'paper', 'plan'];
function cartPage() {
  const S = plan(), sum = store.cart.reduce((a, c) => a + packSum(byId(c.v).packs[c.p], G), 0), have = new Set(store.cart.map((c) => byId(c.v).cat));
  const miss = NEED.filter((k) => !have.has(k));
  $('clines').innerHTML = store.cart.map((c, i) => { const v = byId(c.v), p = v.packs[c.p]; return `<li><a href="#firm/${v.id}">${pic(v)}</a><div><a href="#firm/${v.id}"><b>${v.name}</b></a><span>${CATS[v.cat].name}, пакет „${p.n}“</span></div><strong>${sumOf(p)}</strong><button class="ghost askb" data-ask="${i}">Запитване</button><button class="rm" data-drop="${i}" aria-label="Махни ${v.name}">×</button></li>`; }).join('') || '<li class="none"><p>Още не сте избрали фирма.</p><a class="gold" href="#market">Разгледай фирмите</a></li>';
  $('cartgo').hidden = !store.cart.length; if (document.activeElement !== $('c-g')) $('c-g').value = G; $('c-date').min = today(); $('c-date').value = store.date;
  $('csum').textContent = eur(sum); $('call').textContent = eur(planTotal());
  $('cmiss').innerHTML = miss.length ? `<h2>Още не сте избрали</h2><p class="dimp">Те не са в сметката, докато не ги добавите.</p><div class="chips">${miss.map((k) => `<a href="#market/${k}">${CATS[k].name}</a>`).join('')}</div>` : '';
  $('c-ev').textContent = EVENTS[S.event]?.name || 'Сватба';
}
function askText(one) {
  const S = plan(), out = [`ЗАПИТВАНЕ: ${EVENTS[S.event]?.name || 'Сватба'}`, store.date ? `Дата: ${nice(store.date)}` : 'Дата: още не е избрана', `Гости: ${G}`];
  const has = (k) => !S.on || S.on[k], look = [has('venue') && VENUES[S.venue].name, has('tables') && `${TABLES[S.table].name.toLowerCase()} маси по ${S.size}`, has('flowers') && `цветове „${PALETTES[S.palette].name}“`].filter(Boolean); if (look.length) out.push(`Подредба: ${look.join(', ')}`);
  for (const c of one ? [one] : store.cart) { const v = byId(c.v), p = v.packs[c.p]; out.push('', `${v.name} (${CATS[v.cat].name}, ${v.city})`, `Пакет „${p.n}“: ${sumOf(p)}`, `Контакт: ${[v.links.tel, v.web].filter(Boolean).join(', ')}`, `Включва: ${p.inc.join(', ')}`); }
  const w = $('c-note').value.trim(); if (w) out.push('', 'Бележка: ' + w); return out.join('\n');
}

/* ---- сравнение ---- */
function cmpBar() { const n = store.cmp.length; $('cmpbar').hidden = !n || page !== 'market'; $('cmpn').textContent = n === 1 ? 'Една фирма за сравнение. Изберете още една.' : `${n} фирми за сравнение`; $('cmpgo').disabled = n < 2; }
function cmpOpen() {
  const l = store.cmp.map(byId), r = (n, f) => `<tr><th scope="row">${n}</th>${l.map((v) => `<td>${f(v)}</td>`).join('')}</tr>`;
  $('cmpt').innerHTML = `<thead><tr><td></td>${l.map((v) => `<th scope="col"><a href="#firm/${v.id}">${pic(v)}${v.name}</a></th>`).join('')}</tr></thead><tbody>${r('Вид', (v) => CATS[v.cat].name)}${r('Град', where)}${r('Пакети', (v) => v.packs.map((p) => `<p><b>${p.n}</b><br>${price(p)}<br><small>${p.inc.join(', ')}</small></p>`).join(''))}</tbody>`;
  $('cmpt').style.minWidth = 70 + l.length * 124 + 'px'; $('cmpd').showModal();
}

export function draw() { G = plan().guests; const n = store.cart.length; document.querySelectorAll('.cartn').forEach((b) => { b.textContent = n; b.hidden = !n; }); if (page === 'market') list(); if (page === 'firm') firmPage(); if (page === 'cart') cartPage(); cmpBar(); }
// Връща false, ако няма такава фирма или категория
export function open(p, arg) {
  if (p === 'market') { if (arg && arg !== 'all' && !CATS[arg]) return false; F.cat = arg === 'all' ? '' : arg || ''; land = !arg; if (land) Object.assign(F, { q: '', event: '', city: '', max: 0, fav: false }); }
  if (p === 'firm') { const v = byId(arg); if (!v) return false; firm = v; }
  if (p === 'market' && F.pre != null) { F.q = F.pre; F.pre = null; } page = p; draw(); return true;
}
watch(draw);

let t; $('f-q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; list(); }, 120); });
$('mform').addEventListener('submit', (e) => { e.preventDefault(); F.q = $('f-q').value; list(); });
$('hq').addEventListener('submit', (e) => { e.preventDefault(); const q = $('hq-i').value.trim(); location.hash = 'market/all'; F.pre = q; });
document.addEventListener('change', (e) => {
  const el = e.target, k = el.id.slice(2);
  if (el.dataset.cmp) { const id = el.dataset.cmp; if (store.cmp.includes(id)) store.cmp = store.cmp.filter((x) => x !== id); else if (store.cmp.length > 2) { store.cmp = [...store.cmp.slice(1), id]; } else store.cmp.push(id); changed(); document.querySelector(`[data-cmp="${id}"]`)?.focus({ preventScroll: true }); }
  else if (el.id === 'c-g') el.value = setGuests(+el.value);
  else if (el.id === 'c-date') { store.date = el.value >= today() ? el.value : ''; changed(); }
  else if (el.form?.id === 'mform' && el.id !== 'f-q') { F[k] = el.type === 'checkbox' ? el.checked : k === 'max' ? +el.value : el.value; list(); }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.fav) { store.favs = store.favs.includes(d.fav) ? store.favs.filter((x) => x !== d.fav) : [...store.favs, d.fav]; changed(); document.querySelector(`.page:not([hidden]) [data-fav="${d.fav}"]`)?.focus({ preventScroll: true }); }
  else if (d.pack) { choose(firm.id, +d.pack); document.querySelector(`[data-pack="${d.pack}"]`)?.focus({ preventScroll: true }); }
  else if (d.pin) { const v = byId(d.pin); pin('img/' + v.photos[0], v.name, 'firm/' + v.id); firmPage(); document.querySelector('[data-pin]')?.focus({ preventScroll: true }); }
  else if (d.ask) { const o = $('askst'), x = askText(store.cart[+d.ask]); copyAsk(x, o); }
  else if (d.drop) drop(+d.drop);
  else if ('clear' in d) { Object.assign(F, { q: '', event: '', city: '', max: 0, fav: false }); list(); }
  else if (b.id === 'morecats') { $('homecats').classList.remove('few'); b.hidden = true; }
  else if (b.id === 'cmpon') { cmpOn = b.getAttribute('aria-pressed') !== 'true'; if (!cmpOn) store.cmp = []; changed(); }
  else if (b.id === 'cmpgo') cmpOpen(); else if (b.id === 'cmpclr') { cmpOn = false; store.cmp = []; changed(); } else if (b.closest('#cmpd') && 'close' in d) $('cmpd').close();
});
async function copyAsk(x, o) {
  try { await navigator.clipboard.writeText(x); o.textContent = 'Копирано. Поставете текста в съобщение или имейл до фирмата.'; }
  catch { o.textContent = 'Браузърът не позволи копиране. Маркирайте текста:'; const a = document.createElement('textarea'); a.readOnly = true; a.rows = 9; a.value = x; o.append(a); a.select(); }
  o.scrollIntoView({ block: 'nearest' });
}
$('askf').addEventListener('submit', async (e) => {
  e.preventDefault(); const o = $('askst'); if (!online) return copyAsk(askText(), o);
  const n = $('c-name').value.trim(), c = $('c-tel').value.trim(); if (n.length < 2 || c.length < 5) { o.textContent = 'Напишете име и телефон или имейл, за да ви отговорим.'; (n.length < 2 ? $('c-name') : $('c-tel')).focus(); return; }
  const b = e.submitter || e.target.querySelector('.gold'); b.disabled = true; o.textContent = 'Изпращам…';
  try { await call('inquiry_send', { name: n, contact: c, body: askText(), total: Math.round(planTotal()) }); o.textContent = 'Изпратено. Ще ви отговорим на ' + c + '.'; } catch { o.textContent = 'Не се изпрати. Проверете връзката и опитайте пак.'; }
  b.disabled = false;
});
$('askcp').addEventListener('click', () => copyAsk(askText(), $('askst'))); if (online) $('askst').textContent = 'Получаваме го ние от Golden Day и ви отговаряме. Фирмите още не го виждат.';
$('nreal').textContent = new Set(VENDORS.map((v) => new URL(v.web).host)).size; draw();
