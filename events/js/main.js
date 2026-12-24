// Състояние, интерфейс и сметка.
import * as D from './data.js';
import * as L from './layout.js';
import { createScene } from './scene.js';
import { store, watch, drop, picks, changed, today, nice } from './store.js';
import { CATS, PLACES, byId } from './vendors.js';
import { remember } from './back.js';
import { ev, unseated, programText } from './event.js';

const $ = (id) => document.getElementById(id), KEY = 'venchilo-v1';
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---- състояние и история ---- */
let S = D.initialState(), past = [], future = [], form = {};
function valid(s) { return s && D.VENUES[s.venue] && D.LIGHTS[s.light] && D.PALETTES[s.palette] && D.ALTARS[s.altar] && D.TABLES[s.table] && D.SIZES.includes(s.size) && D.CHAIRS[s.chair] && D.LINENS[s.linen] && D.CENTERS[s.center] && D.MENUS[s.menu] && D.DRINKS[s.drinks] && s.guests >= 50 && s.guests <= 240; }
try { const j = JSON.parse(localStorage.getItem(KEY)); if (valid(j?.S)) { j.S = D.adopt(j.S); S = { ...S, ...j.S, services: { ...S.services, ...j.S.services }, items: { ...S.items, ...j.S.items } }; form = j.form || {}; } } catch { /* без запазване */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ S, form })); } catch { /* без запазване */ } };

let tables = L.tablesFor(S), scene;
const bill = () => D.estimate(S, tables.length, picks(S.guests)), EV = () => D.EVENTS[S.event] || D.EVENTS.wedding;
// В сцената се вижда избраното тук и това, което избраните фирми вече включват
const vis = () => { const c = picks(0).flatMap((p) => p.covers); return { ...S, on: Object.fromEntries(D.FLAGS.map((k) => [k, D.isOn(S, k) || c.includes(k) ? 1 : 0])) }; };
let shown = '';
const show = (opt) => { const v = vis(); shown = JSON.stringify(v.on); scene?.apply(v, tables, opt); };
const onPatch = (k, n = 1) => ({ on: { ...Object.fromEntries(D.FLAGS.map((x) => [x, D.isOn(S, x) ? 1 : 0])), [k]: n } });
function commit(patch, opt = {}) {
  if (!opt.live) { past.push(opt.before || JSON.stringify(S)); if (past.length > 60) past.shift(); future = []; }
  Object.assign(S, patch); refresh(opt);
}
function refresh(opt = {}) { tables = L.tablesFor(S); show(opt); paint(); save(); }
function travel(from, to) { if (!from.length) return; to.push(JSON.stringify(S)); const m = S.mode; S = JSON.parse(from.pop()); refresh({ pop: m !== S.mode }); if (m !== S.mode) scene.cam.home(); }

// При ръчна подредба пазим местата и само добавяме или махаме маси
function resize(patch) {
  const n = { ...S, ...patch };
  if (!S.tables) return patch;
  if (patch.table && patch.table !== S.table) return { ...patch, tables: null };
  const need = L.tablesNeeded(n); let t = clone(S.tables).slice(0, need);
  while (t.length < need) { const p = L.freeSlot(n, t); if (!p) break; t.push(p); }
  return { ...patch, tables: t };
}

/* ---- интерфейс ---- */
const radios = (key, obj, inner, cls = '') => Object.entries(obj).map(([k, v]) => `<button role="radio" class="${cls}" data-set="${key}" data-v="${k}">${inner(v, k)}</button>`).join('');
const chips = (title, key, obj, sw = () => '', unit = '') => `<div><h3>${title}</h3><div class="chips" role="radiogroup" aria-label="${title}">${radios(key, obj, (v, k) => `${sw(v, k)}<span>${v.name}<small>${eur(v.price)}${unit}</small></span>`)}</div></div>`;
const dots = (...c) => `<span class="sw">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</span>`;
const opts = (title, key, obj, unit) => `<div><h3>${title}</h3><div class="opts" role="radiogroup" aria-label="${title}">${radios(key, obj, (v) => `<span>${v.name}</span>${v.note ? `<small>${v.note}</small>` : ''}<em>${eur(v.price)}${unit}</em>`, 'opt')}</div></div>`;

$('venues').innerHTML = Object.entries(D.VENUES).map(([k, v]) => `<button class="pic" role="radio" data-set="venue" data-v="${k}" title="${v.note}"><img src="img/v-${k}.jpg" alt=""><span>${v.name}<small>${eur(v.price)}</small></span></button>`).join('');
$('tpls').innerHTML = D.TEMPLATES.map((t) => `<button class="pic" role="radio" data-tpl="${t.id}"><img src="img/t-${t.id}.jpg" alt="" loading="lazy"><span>${t.name}<small data-tp="${t.id}"></small></span></button>`).join('');
$('lights').innerHTML = radios('light', D.LIGHTS, (v) => `${v.short}<small>${eur(v.price)}</small>`);
$('mode').innerHTML = radios('mode', { ceremony: {}, reception: {} }, () => '');
$('event').innerHTML = radios('event', D.EVENTS, (v) => `<span>${v.name}</span>`);
$('d-tables').innerHTML = `<div><h3>Форма</h3><div class="seg" role="radiogroup" aria-label="Форма">${radios('table', D.TABLES, (v, k) => `${v.name}<small data-shape="${k}"></small>`)}</div></div>
 <div><h3>Места на маса</h3><div class="seg" role="radiogroup" aria-label="Места на маса">${D.SIZES.map((n) => `<button role="radio" data-set="size" data-v="${n}">${n} места<small data-size="${n}"></small></button>`).join('')}</div></div>`;
$('d-tables2').innerHTML = `${chips('Столове', 'chair', D.CHAIRS, (v) => dots(v.swatch), ' / гост')}${chips('Покривки', 'linen', D.LINENS, (v) => dots(v.hex), ' / маса')}
 <div class="chips"><button data-act="addtable">Добави маса</button><button data-act="auto" id="autoBtn">Подреди наново</button></div>`;
$('d-style').innerHTML = chips('Цветова гама', 'palette', D.PALETTES, (v) => dots(...v.c, v.leaf)) + opts('Украса на масите', 'center', D.CENTERS, ' / маса') + opts('Олтар', 'altar', D.ALTARS, '');
$('d-menu').innerHTML = opts('Меню', 'menu', D.MENUS, ' / гост') + opts('Напитки', 'drinks', D.DRINKS, ' / гост');
const UNIT = { guest: ' / гост', table: ' / маса' };
// Ред за добавка: ключ или брояч, единична цена и колко прави при текущите гости
const tog = (kind, k, v) => { const pr = `<span>${v.name}<small>${eur(v.price)}${UNIT[v.per] || (v.max > 1 ? ' / бр.' : '')}<b data-sum="${kind}:${k}"></b></small></span>`;
  return v.max === 1 ? `<button class="tog" role="switch" data-tog="${kind}:${k}">${pr}<i></i></button>`
    : `<div class="tog" data-row="${kind}:${k}">${pr}<div class="step"><button data-tog="${kind}:${k}" data-d="-1" aria-label="По-малко: ${v.name}">−</button><b data-n="${kind}:${k}"></b><button data-tog="${kind}:${k}" data-d="1" aria-label="Повече: ${v.name}">+</button></div></div>`; };
const box = (kind, g, name, cat) => `<details class="ex" data-grp="${kind}:${g}"><summary><span>${name}<em></em></span></summary><div class="in"><div>${Object.entries(cat).filter(([, v]) => v.g === g).map(([k, v]) => tog(kind, k, v)).join('')}</div>${firmsFor(g)}</div></details>`;
const firmsFor = (g) => { const c = Object.entries(CATS).filter(([, c]) => c.planner.includes(g)); return c.length ? `<p class="ff">Намерете фирма: ${c.map(([k, x]) => `<a href="#market/${k}">${x.name}</a>`).join('')}</p>` : ''; };
$('extras').innerHTML = Object.entries(D.ITEM_GROUPS).map(([g, n]) => box('item', g, n, D.ITEMS)).join('') + Object.entries(D.GROUPS).map(([g, n]) => box('svc', g, n, D.SERVICES)).join('');
// Шестте най-чести отпред, всичко останало е в „Всички добавки“
const POP = ['svc:photo', 'svc:video', 'svc:host', 'item:dj', 'item:cake', 'item:photo'];
$('pop').innerHTML = POP.map((x) => { const [t, k] = x.split(':'); return tog(t, k, t === 'item' ? D.ITEMS[k] : D.SERVICES[k]); }).join('');
$('alln').textContent = `${Object.keys(D.ITEMS).length + Object.keys(D.SERVICES).length} неща по групи`;
const CAT = { item: D.ITEMS, svc: D.SERVICES }, bag = (kind) => kind === 'item' ? S.items : S.services;

const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
function paint() {
  document.querySelectorAll('[data-set]').forEach((b) => b.setAttribute('aria-checked', String(S[b.dataset.set]) === b.dataset.v && (!D.FLAG[b.dataset.set] || D.isOn(S, D.FLAG[b.dataset.set]))));
  document.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-checked', S.tpl === b.dataset.tpl));
  document.querySelectorAll('[data-tog]:not([data-d])').forEach((b) => { const [t, k] = b.dataset.tog.split(':'); b.setAttribute('aria-checked', !!bag(t)[k]); });
  document.querySelectorAll('[data-n]').forEach((b) => { const [t, k] = b.dataset.n.split(':'), n = bag(t)[k] || 0; b.textContent = n; b.previousElementSibling.disabled = !n; b.nextElementSibling.disabled = n >= CAT[t][k].max; });
  document.querySelectorAll('[data-sum]').forEach((b) => { const [t, k] = b.dataset.sum.split(':'), v = CAT[t][k], n = bag(t)[k]; b.textContent = n && (v.per || n > 1) ? ` = ${eur(D.cost(v, n, S.guests, tables.length))}` : ''; });
  document.querySelectorAll('[data-grp]').forEach((d) => { const [t, g] = d.dataset.grp.split(':'); let n = 0, m = 0; for (const [k, v] of Object.entries(CAT[t])) if (v.g === g && bag(t)[k]) { n++; m += D.cost(v, bag(t)[k], S.guests, tables.length); } d.querySelector('em').textContent = n ? `${n} ${n === 1 ? 'избрано' : 'избрани'}, ${eur(m)}` : ''; });
  document.querySelectorAll('[data-size]').forEach((b) => { b.textContent = eur(D.TABLES[S.table].price[b.dataset.size]) + ' / маса'; });
  document.querySelectorAll('[data-shape]').forEach((b) => { b.textContent = eur(D.TABLES[b.dataset.shape].price[S.size]) + ' / маса'; });
  document.querySelectorAll('[data-tp]').forEach((b) => { const q = { ...S, ...D.styled(S, D.TEMPLATES.find((t) => t.id === b.dataset.tp)) }; b.textContent = eur(D.estimate(q, L.tablesNeeded(q), picks(S.guests)).total); });
  $('mode').children[0].textContent = EV().seats; $('mode').children[1].textContent = EV().main;
  $('alike').innerHTML = 'Подобни истински места: ' + PLACES[S.venue].map((id) => `<a href="#firm/${id}">${byId(id).name}</a>`).join(' ');
  $('nofirm').hidden = !!store.cart.length; $('firms').innerHTML = picks(S.guests).map((p) => `<li><span>${p.label}</span><b>${eur(p.sum)}</b><button data-rm="cart:${p.i}" aria-label="Махни ${p.label}">×</button></li>`).join('');
  $('own').innerHTML = S.custom.map((c, i) => `<li><span>${esc(c.n)}</span><b>${eur(c.p)}</b><button data-rm="own:${i}" aria-label="Махни ${esc(c.n)}">×</button></li>`).join('');
  $('guests').value = S.guests; $('guests').style.setProperty('--p', (S.guests - 50) / 190 * 100 + '%'); if (document.activeElement !== $('gnum')) $('gnum').value = S.guests;
  const c = L.seatCounts(S, tables.length), hi = Math.max(...c), lo = Math.min(...c);
  $('seatinfo').textContent = S.mode === 'ceremony' ? `${S.guests} места на церемонията`  : !vis().on.tables ? 'Още няма избрани маси' : `${pl(tables.length, 'маса', 'маси')} по ${lo === hi ? hi : lo + '–' + hi} места`;
  const miss = S.guests - tables.length * S.size; $('warn').hidden = miss <= 0 || !vis().on.tables; $('warn').textContent = miss > 0 ? `Още ${pl(miss, 'гост няма', 'гости нямат')} място. Добавете маса или увеличете местата.` : '';
  const total = bill().total, left = S.budget - total; $('total').textContent = eur(total);
  if (document.activeElement !== $('budget')) $('budget').value = S.budget || ''; $('bud').hidden = !S.budget; $('bud').classList.toggle('over', left < 0);
  if (S.budget) { $('bud').querySelector('i').style.width = Math.min(100, total / S.budget * 100) + '%'; $('bud').querySelector('span').textContent = left < 0 ? `${eur(-left)} над бюджета` : `Остават ${eur(left)}`; }
  $('undo').disabled = !past.length; $('redo').disabled = !future.length; $('autoBtn').disabled = !S.tables && !Object.keys(S.moved).length;
  selBar(scene?.sel);
}
const ITEMNAME = (id) => id.startsWith('couple') ? EV().head : D.ITEMS[id.replace(/\d+$/, '')].name;
function selBar(id) {
  const el = $('sel'); if (!id || S.mode !== 'reception') { el.hidden = true; return; }
  const t = id.startsWith('table:'), i = +id.slice(6);
  const type = id.replace(/\d+$/, ''), nm = t && (S.names[i] || []).length;
  el.innerHTML = `<p>${t ? `${esc(S.tnames?.[i] || `Маса ${i + 1}`)}<small>${pl(L.seatCounts(S, tables.length)[i], 'гост', 'гости')}${nm ? `, ${nm} с име` : ''}</small>` : `${ITEMNAME(id)}${D.ITEMS[type] ? `<small>${eur(D.ITEMS[type].price)}</small>` : ''}`}</p>
   ${t ? '<button data-sel="names" aria-label="Гости на масата" title="Гости на масата"><svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3"/><path d="M3 19c0-3.3 2.7-5.5 6-5.500s6 2.2 6 5.500M16 6a3 3 0 0 1 0 5.500M17 14c2.5.500 4 2.3 4 5"/></svg></button>' : ''}
   <button data-sel="rot" aria-label="Завърти" title="Завърти"><svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.2-5.100M19 4v4.500h-4.5"/></svg></button>
   <button data-sel="focus" aria-label="Покажи отблизо" title="Покажи отблизо"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/></svg></button>
   ${id.startsWith('couple') ? '' : `<button data-sel="del" aria-label="Махни" title="Махни"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/></svg></button>`}
   <button data-sel="x" aria-label="Затвори" title="Затвори"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;
  el.hidden = false;
}
let tt; function toast(m, ms = 3000) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), ms); }

function setGuests(n, live) { n = Math.max(50, Math.min(240, Math.round(n) || 50)); if (n !== S.guests) commit(resize({ guests: n }), { live }); }
function selAct(a) {
  const id = scene.sel; if (!id) return; if (a === 'x') return scene.select(null); if (a === 'focus') return scene.cam.focus(id); if (a === 'names') return seatDialog(+id.slice(6));
  const isT = id.startsWith('table:'), i = +id.slice(6);
  if (a === 'del') {
    scene.select(null);
    if (isT) { if (tables.length < 2) return; const t = clone(tables); t.splice(i, 1); const names = {}; for (const [k, v] of Object.entries(S.names)) if (+k !== i) names[+k > i ? k - 1 : k] = v; const tnames = {}; for (const [k, v] of Object.entries(S.tnames || {})) if (+k !== i) tnames[+k > i ? k - 1 : k] = v; commit({ tables: t, names, tnames }); }
    else commit(dropItem(id.replace(/\d+$/, ''), +id.match(/\d+$/)[0]));
    return toast('Махнато. С „Отмени“ го връщате.');
  }
  const t = isT ? tables[i] : L.itemsFor(S).find((q) => q.id === id), old = JSON.stringify(S);
  const step = isT && S.table === 'round' ? Math.PI / S.size : Math.PI / 12, was = { x: t.x, z: t.z, r: t.r };
  move(id, { ...was, r: +(t.r + step).toFixed(4) });
  if (scene.bad(id)) { S = JSON.parse(old); past.pop(); refresh(); toast('Няма място за завъртане тук.'); }
}
// Маха точно избраното копие: последното заема неговото място
function dropItem(type, k = S.items[type] - 1) {
  const moved = { ...S.moved }, last = S.items[type] - 1, l = L.itemsFor(S).find((q) => q.id === type + last);
  if (k !== last) moved[type + k] = { x: l.x, z: l.z, r: l.r }; delete moved[type + last];
  return { items: { ...S.items, [type]: last }, moved };
}
function seatDialog(i) {
  const cap = L.seatCounts(S, tables.length)[i], f = $('f-seat'); $('seath').textContent = `Маса ${i + 1}${S.tnames?.[i] ? `: ${S.tnames[i]}` : ''}`; f.value = (S.names[i] || []).join('\n');
  const n = () => f.value.split('\n').map((x) => x.trim()).filter(Boolean), cnt = () => { const k = n().length; $('seatn').textContent = `${k} от ${cap} места${k > cap ? '. Имената са повече от столовете.' : ''}`; };
  const free = () => { const has = new Set(n()), u = unseated().filter((x) => !has.has(x)); $('seatfree').innerHTML = u.length ? `<p class="small">Без маса от общия списък:</p><div class="free">${u.map((x) => `<button type="button">${esc(x)}</button>`).join('')}</div>` : ''; };
  $('seatfree').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.value = [...n(), b.textContent].join('\n'); cnt(); free(); } };
  free(); f.oninput = cnt; cnt(); $('seat').onclose = () => { const v = n(), names = { ...S.names }; if (v.length) names[i] = v; else delete names[i]; if (JSON.stringify(names) !== JSON.stringify(S.names)) commit({ names }); }; $('seat').showModal();
}
function move(id, p) {
  if (id.startsWith('table:')) { const t = clone(tables), first = !S.tables; t[+id.slice(6)] = p; commit({ tables: t }); if (first) toast('Ръчна подредба. Другите маси остават по местата си.'); }
  else commit({ moved: { ...S.moved, [id]: p } });
}

/* ---- оферта ---- */
function offerRows() {
  const e = bill(); let g = '';
  $('orows').innerHTML = e.rows.map((q) => { let h = ''; if (q.group !== g) { g = q.group; h = `<tr class="g"><th>${g}</th><td>${eur(e.rows.filter((x) => x.group === g).reduce((a, x) => a + x.sum, 0))}</td><td></td></tr>`; } return `${h}<tr><td>${esc(q.label)}</td><td>${eur(q.sum)}</td><td>${q.rm ? `<button data-rm="${q.rm}" aria-label="Махни ${esc(q.label)}">×</button>` : ''}</td></tr>`; }).join('');
  if (!e.rows.length) $('orows').innerHTML = '<tr><td>Още нищо не е избрано. Затворете и започнете от мястото.</td><td></td><td></td></tr>'; $('osum').textContent = eur(e.total); { const f = picks(S.guests).reduce((a, p) => a + p.sum, 0) + S.custom.reduce((a, c) => a + c.p, 0); $('oreal').textContent = e.total > f ? `${f ? `${eur(f)} са от избраните фирми и вашите цени. ` : ''}${eur(e.total - f)} са примерни, докато не изберете фирма.` : ''; } $('oper').textContent = `Около ${eur(e.total / S.guests)} на гост${S.budget ? `, бюджет ${eur(S.budget)}` : ''}`;
}
function remove(what) {
  const [t, k] = what.split(':');
  if (t === 'cart') drop(+k); else if (t === 'on') { scene?.select(null); commit(onPatch(k, 0)); } else if (t === 'light') commit({ light: 'day' }); else if (t === 'own') commit({ custom: S.custom.filter((_, i) => i !== +k) });
  else if (t === 'svc') commit({ services: { ...S.services, [k]: 0 } }); else { scene?.select(null); const moved = { ...S.moved }; for (const id in moved) if (id.replace(/\d+$/, '') === k) delete moved[id]; commit({ items: { ...S.items, [k]: 0 }, moved }); }
  if ($('offer').open) offerRows();
}
function offer() {
  $('oimg').src = scene.snapshot(1200, 600);
  $('osub').textContent = [D.isOn(S, 'venue') && D.VENUES[S.venue].name, `${S.guests} гости`, vis().on.tables && pl(tables.length, 'маса', 'маси')].filter(Boolean).join(', ');
  offerRows();
  for (const k of ['names', 'note']) $('f-' + k).value = form[k] || (k === 'names' ? ev.names : ''); $('f-when').min = today(); $('f-when').value = store.date; $('f-who').textContent = EV().who;
  $('offer').showModal(); $('offer').scrollTop = 0;
}
function offerText() {
  const e = bill(), d = store.date && nice(store.date), out = []; let g = '';
  for (const q of e.rows) { if (q.group !== g) out.push('', (g = q.group).toUpperCase()); out.push(`${q.label}: ${eur(q.sum)}`); }
  const seats = Object.entries(S.names).filter(([k]) => +k < tables.length).map(([k, v]) => `Маса ${+k + 1}${S.tnames?.[k] ? ` (${S.tnames[k]})` : ''}: ${v.join(', ')}`);
  return [`ОФЕРТА: ${EV().of}`, form.names || ev.names ? `${EV().who}: ${form.names || ev.names}` : null, d ? `Дата: ${d} г.` : null, D.isOn(S, 'venue') ? `Място: ${D.VENUES[S.venue].name}` : null, `Гости: ${S.guests}${vis().on.tables ? `, ${pl(tables.length, 'маса', 'маси')} (${D.TABLES[S.table].name.toLowerCase()})` : ''}`, D.isOn(S, 'flowers') ? `Цветова гама: ${D.PALETTES[S.palette].name}` : null, D.isOn(S, 'tables') ? `Покривки: ${D.LINENS[S.linen].name}` : null, ...out, '', `ОБЩО: ${eur(e.total)}`, S.budget ? `Бюджет: ${eur(S.budget)}` : null, ...(seats.length ? ['', 'ГОСТИ ПО МАСИ', ...seats] : []), ...(ev.program ? ['', programText().split('\n').slice(0, -2).join('\n')] : []), form.note ? `\nПожелания: ${form.note}` : null, 'Цените са ориентировъчни.'].filter((x) => x || x === '').join('\n');
}
$('oform').addEventListener('input', (e) => { if (e.target.name === 'date') { store.date = e.target.value >= today() ? e.target.value : ''; changed(); } else { form[e.target.name] = e.target.value; save(); } });
$('oform').addEventListener('submit', async (e) => {
  e.preventDefault(); const t = offerText();
  try { await navigator.clipboard.writeText(t); $('ostat').textContent = 'Копирано. Поставете текста в имейл, Viber или Messenger.'; }
  catch { $('ostat').textContent = 'Браузърът не позволи копиране. Маркирайте текста:'; const a = document.createElement('textarea'); a.readOnly = true; a.rows = 8; a.value = t; $('ostat').append(a); a.select(); }
});

/* ---- действия ---- */
const STEPS = ['Място', 'Гости', 'Стил', 'Храна', 'Добавки', 'Край']; let step = 0;
function goStep(i, focus, track) {
  if (track && i !== step) { const was = step; remember({ f: () => goStep(was, true) }); }
  step = i; document.querySelectorAll('.stp').forEach((s) => { s.hidden = +s.dataset.step !== i; }); document.querySelector('.scrollin').scrollTop = 0;
  $('stn').innerHTML = STEPS.map((n, k) => `<button data-go="${k}"${k === i ? ' aria-current="step"' : ''}>${n}</button>`).join(''); const on = $('stn').children[i]; $('stn').scrollLeft = on.offsetLeft - $('stn').offsetLeft - 60;
  $('next').textContent = i < 5 ? `Напред: ${STEPS[i + 1].toLowerCase()}` : 'Виж офертата'; if (focus) document.querySelector(`.stp[data-step="${i}"] h2`).focus({ preventScroll: true });
}
goStep(0);
const ACT = {
  next: () => step < 5 ? goStep(step + 1, true, true) : offer(),
  undo: () => travel(past, future), redo: () => travel(future, past),
  'g-': () => setGuests(S.guests - 1), 'g+': () => setGuests(S.guests + 1),
  photo: () => { $('simg').src = scene.snapshot(1600, 1000, false); $('shot').showModal(); },
  help: () => $('help').showModal(), estimate: offer,
  addtable: () => { if (S.mode !== 'reception') { commit({ mode: 'reception' }, { pop: true }); scene.cam.home(); } if (!D.isOn(S, 'tables')) return commit(onPatch('tables'), { pop: true }); const p = L.freeSlot(S, tables); if (!p) return toast('Няма повече свободно място. Преместете нещо и опитайте пак.'); commit({ tables: [...clone(tables), p] }); scene.select('table:' + (tables.length - 1)); },
  auto: () => { scene.select(null); commit({ tables: null, moved: spread(S.items) }, { pop: true }); },
  reset: () => { scene.select(null); commit(D.initialState(), { pop: true }); scene.cam.home(); toast('Започвате отначало. С „Отмени“ се връщате.'); },
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('#vmore summary')) $('vmore').open = false;
  const b = e.target.closest('button,a'); if (b?.closest('.page,#menu,#bar')) return; if (b?.dataset.go) return goStep(+b.dataset.go, false, true); if (b?.id === 'next' && step < 5) return ACT.next(); if (!b || !scene) { if (e.target.tagName === 'DIALOG') e.target.close(); return; } const d = b.dataset;
  if (b.id === 'tourBtn') { document.body.classList.add('touring'); scene.startTour(); }
  else if ('close' in d) b.closest('dialog').close();
  else if (d.act) ACT[d.act]();
  else if (d.cam) ({ in: () => scene.cam.zoom(.75), out: () => scene.cam.zoom(1.33), left: () => scene.cam.turn(-Math.PI / 6), right: () => scene.cam.turn(Math.PI / 6), top: scene.cam.top, home: scene.cam.home })[d.cam]();
  else if (d.tour) { if (+d.tour) scene.nextShot(+d.tour); else endTour(); }
  else if (d.sel) selAct(d.sel);
  else if (d.tpl) { const t = D.TEMPLATES.find((x) => x.id === d.tpl); scene.select(null); busy(t.venue, () => commit({ ...D.styled(S, t), tables: null }, { pop: true })); }
  else if (d.rm) remove(d.rm);
  else if (d.tog) { const [t, k] = d.tog.split(':'), v = CAT[t][k], was = bag(t)[k] || 0, n = Math.max(0, Math.min(v.max, d.d ? was + +d.d : was ? 0 : 1)); if (n !== was) (t === 'item' ? setItem : setSvc)(k, n, was); }
  else if (d.set) {
    const k = d.set, v = k === 'size' ? +d.v : d.v, fl = D.FLAG[k], lit = !fl || D.isOn(S, fl); if (S[k] === v && !fl) return;
    if (fl) {
      const a = bill().total, off = S[k] === v && lit; if (off && (k === 'size' || k === 'linen')) return;
      const say = () => { const m = bill().total - a; toast(off ? `Махнато: −${eur(-m)}` : m ? `Сметката: ${m > 0 ? '+' : '−'}${eur(Math.abs(m))}` : 'Избрано', 1800); };
      if (k === 'size' || k === 'table') scene.select(null);
      const p = off ? onPatch(fl, 0) : { ...(k === 'size' || k === 'table' ? resize({ [k]: v }) : { [k]: v }), ...onPatch(fl) };
      if (k === 'venue' && S.venue !== v) busy(v, () => { commit(p); scene.cam.home(); say(); }); else { commit(p, { pop: fl === 'tables' && lit === off }); say(); }
      return;
    }
    if (k === 'mode') { scene.select(null); commit({ mode: v }, { pop: true }); scene.cam.home(); }
    else { commit({ [k]: v }); if (k === 'light') toast(`${D.LIGHTS[v].name}: ${eur(D.LIGHTS[v].price)}`); }
  }
});
const diff = (v, d) => { const m = eur(Math.abs(D.cost(v, d, S.guests, tables.length))); return `${v.name}: ${d > 0 ? '+' : '−'}${m}`; };
function setSvc(k, n, was) { commit({ services: { ...S.services, [k]: n } }); toast(diff(D.SERVICES[k], n - was), 1800); }
function setItem(k, n, was) {
  if (n < was) { if (scene?.sel === k + (was - 1)) scene.select(null); commit(dropItem(k)); return toast(diff(D.ITEMS[k], -1), 1800); }
  const q = { ...S, items: { ...S.items, [k]: n } }, id = k + (n - 1), at = L.findSpot(q, tables, id);
  if (!at) return toast('Няма свободно място за това. Преместете или махнете нещо.');
  commit({ items: q.items, moved: { ...S.moved, [id]: at }, mode: 'reception' }, { pop: S.mode !== 'reception' });
  if (scene) { scene.select(id); if (!scene.seen(id)) scene.cam.focus(id); }
  toast(diff(D.ITEMS[k], 1), 2200);
}
// Намира място за всички елементи наведнъж, без да се застъпват
function spread(items) {
  const q = { ...S, tables: null, moved: {}, items: Object.fromEntries(Object.keys(items).map((k) => [k, 0])) }, base = L.tablesFor({ ...q });
  for (const [k, n] of Object.entries(items)) for (let i = 0; i < n; i++) { q.items[k] = i + 1; const at = L.findSpot(q, base, k + i); if (at) q.moved[k + i] = at; }
  return q.moved;
}
$('budget').addEventListener('change', (e) => { const v = Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0); commit({ budget: v }); });
$('ownf').addEventListener('submit', (e) => { e.preventDefault(); const n = $('own-n').value.trim(), p = Math.round(+$('own-p').value.replace(/\s/g, '').replace(',', '.')); if (!n || !(p >= 0)) return toast('Напишете име и цена.'); commit({ custom: [...S.custom, { n, p }] }); e.target.reset(); $('own-n').focus({ preventScroll: true }); });
let opened = null;
$('find').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase(), ds = [...document.querySelectorAll('.ex')]; if (q && !opened) opened = ds.map((d) => d.open);
  let hit = 0; ds.forEach((d, i) => { let any = false; d.querySelectorAll('.tog').forEach((t) => { const ok = !q || t.querySelector('span').firstChild.textContent.toLowerCase().includes(q); t.hidden = !ok; any ||= ok; }); d.hidden = !any; hit += any; d.open = q ? any : opened ? opened[i] : d.open; });
  $('pop').hidden = !!q; if (q) $('allx').open = true; if (!q) opened = null; $('nofind').hidden = !!hit;
});
const seen = new Set();
function busy(v, f) { if (seen.has(v)) return f(); seen.add(v); $('load').classList.remove('off'); setTimeout(() => { f(); requestAnimationFrame(() => requestAnimationFrame(() => $('load').classList.add('off'))); }, 60); }
function endTour() { document.body.classList.remove('touring'); $('cap').hidden = true; scene.stopTour(); }

let before; $('guests').addEventListener('input', (e) => { before ??= JSON.stringify(S); setGuests(+e.target.value, true); });
$('guests').addEventListener('change', () => { if (before && before !== JSON.stringify(S)) { past.push(before); future = []; paint(); } before = null; });
$('gnum').addEventListener('change', (e) => { setGuests(parseInt(e.target.value, 10)); e.target.value = S.guests; });
addEventListener('keydown', (e) => {
  if (!document.body.classList.contains('plan') || document.querySelector('dialog[open]')) return; if (scene?.touring) { if (e.key === 'Escape') endTour(); if (e.key === 'ArrowRight') scene.nextShot(1); if (e.key === 'ArrowLeft') scene.nextShot(-1); return; }
  if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? ACT.redo() : ACT.undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); ACT.redo(); }
  else if (e.key === 'Escape') scene?.select(null); else if ((e.key === 'Delete' || e.key === 'Backspace') && scene?.sel && !scene.sel.startsWith('couple')) selAct('del');
  else if (e.target.id === 'c') { const f = { ArrowLeft: () => scene.cam.turn(-.26), ArrowRight: () => scene.cam.turn(.26), '+': () => scene.cam.zoom(.8), '=': () => scene.cam.zoom(.8), '-': () => scene.cam.zoom(1.25) }[e.key]; if (f) { e.preventDefault(); f(); } }
});

// Извиква се от началната страница: отваря планера с избрания стил, място или брой гости
export function preset({ tpl, venue, guests, adds }) {
  if (adds) {
    const services = { ...S.services }, items = { ...S.items }; let q = clone(S), full = 0;
    for (const a of adds) { const [t, k] = a.split(':'); if (t === 'svc') services[k] ||= 1; else if (!items[k]) { q.items[k] = 1; const at = L.findSpot(q, tables, k + 0); if (at) { items[k] = 1; q.moved[k + 0] = at; } else { q.items[k] = 0; full++; } } }
    commit({ services, items, moved: q.moved, mode: 'reception' }, { pop: true }); toast(full ? 'Добавено, но за част от елементите няма място.' : `Добавено: ${adds.length}`); return;
  }
  if (!tpl && !D.VENUES[venue]) { if (guests) setGuests(guests); return; }
  const t = D.TEMPLATES.find((x) => x.id === tpl), v = t ? t.venue : venue;
  const go = () => { scene?.select(null); commit({ ...(t ? D.styled(S, t) : { venue, ...onPatch('venue') }), mode: 'reception', tables: null, guests: guests || S.guests }, { pop: true }); scene?.cam.home(); };
  if (scene) busy(v, go); else go();
}
// Елементите, които идват с избрана фирма (бар, роял, замък), застават в сцената веднъж
export function sync() {
  const fresh = store.cart.filter((c) => !c.placed); if (!fresh.length) return paint();
  const adds = picks(0).filter((_, i) => !store.cart[i].placed).flatMap((p) => p.covers).filter((k) => k.startsWith('item:') && !S.items[k.slice(5)]);
  fresh.forEach((c) => { c.placed = 1; }); if (adds.length) preset({ adds }); changed();
}
watch(() => { if (JSON.stringify(vis().on) !== shown) show(); paint(); }); store.guestHook = (n) => setGuests(n); store.patchHook = (p) => commit(p);
export function leave() { if (scene?.touring) endTour(); }

/* ---- старт ---- */
paint();
setTimeout(() => {
  try {
    scene = createScene($('c'), {
      select: (id) => { selBar(id); if (id && matchMedia('(pointer:coarse)').matches && !selAct.told) { selAct.told = 1; toast('Сега я влачете. Столовете се местят с нея.'); } },
      move, blocked: () => toast('Мястото е заето. Върнахме елемента обратно.'),
      tour: (c, i, n) => { $('cap').hidden = false; $('cap').querySelector('p').textContent = c; $('cap').querySelector('span').textContent = `${i + 1} от ${n}`; },
    });
    seen.add(S.venue); show({ pop: true }); scene.start(); paint();
    requestAnimationFrame(() => requestAnimationFrame(() => $('load').classList.add('off')));
    window.__app = { scene, commit, get S() { return S; }, D };
  } catch (e) { console.error(e); $('load').innerHTML = '<p style="font:16px/1.5 Manrope,sans-serif;max-width:32ch;text-align:center">3D изгледът не тръгна на това устройство. Останалите настройки и сметката работят.</p>'; }
}, 30);
