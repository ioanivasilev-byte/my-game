// Състояние, интерфейс и сметка.
import * as D from './data.js';
import * as L from './layout.js';
import { createScene } from './scene.js';

const $ = (id) => document.getElementById(id), KEY = 'venchilo-v1';
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---- състояние и история ---- */
let S = D.initialState(), past = [], future = [], form = {};
function valid(s) { return s && D.VENUES[s.venue] && D.LIGHTS[s.light] && D.PALETTES[s.palette] && D.ALTARS[s.altar] && D.TABLES[s.table] && D.SIZES.includes(s.size) && D.CHAIRS[s.chair] && D.LINENS[s.linen] && D.CENTERS[s.center] && D.MENUS[s.menu] && D.DRINKS[s.drinks] && s.guests >= 50 && s.guests <= 240; }
try { const j = JSON.parse(localStorage.getItem(KEY)); if (valid(j?.S)) { S = { ...S, ...j.S }; form = j.form || {}; } } catch { /* без запазване */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ S, form })); } catch { /* без запазване */ } };

let tables = L.tablesFor(S), scene;
function commit(patch, opt = {}) {
  if (!opt.live) { past.push(opt.before || JSON.stringify(S)); if (past.length > 60) past.shift(); future = []; }
  Object.assign(S, patch); refresh(opt);
}
function refresh(opt = {}) { tables = L.tablesFor(S); scene?.apply(S, tables, opt); paint(); save(); }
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
const chips = (title, key, obj, sw = () => '') => `<div><h3>${title}</h3><div class="chips" role="radiogroup" aria-label="${title}">${radios(key, obj, (v, k) => sw(v, k) + v.name)}</div></div>`;
const dots = (...c) => `<span class="sw">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</span>`;
const opts = (title, key, obj, unit) => `<div><h3>${title}</h3><div class="opts" role="radiogroup" aria-label="${title}">${radios(key, obj, (v) => `<span>${v.name}</span>${v.note ? `<small>${v.note}</small>` : ''}<em>${eur(v.price)}${unit}</em>`, 'opt')}</div></div>`;
const ICON = { day: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.400M5.6 18.4 7 17M17 7l1.4-1.4"/>', golden: '<path d="M3 17h18M6 20.500h12M7.5 17a4.5 4.5 0 0 1 9 0M12 5v3M4.5 10l2 1.500m13-1.5-2 1.5"/>', night: '<path d="M19.5 14.500A8 8 0 1 1 10 4.600a6.5 6.5 0 0 0 9.5 9.900Z"/>' };

$('venues').innerHTML = Object.entries(D.VENUES).map(([k, v]) => `<button class="pic" role="radio" data-set="venue" data-v="${k}" title="${v.note}"><img src="img/v-${k}.jpg" alt=""><span>${v.name}</span></button>`).join('');
$('tpls').innerHTML = D.TEMPLATES.map((t) => `<button class="pic" role="radio" data-tpl="${t.id}"><img src="img/t-${t.id}.jpg" alt="" loading="lazy"><span>${t.name}</span></button>`).join('');
$('lights').innerHTML = Object.entries(D.LIGHTS).map(([k, v]) => `<button role="radio" data-set="light" data-v="${k}" title="${v.name}" aria-label="${v.name}"><svg viewBox="0 0 24 24">${ICON[k]}</svg><span>${v.short}</span></button>`).join('');
$('mode').innerHTML = radios('mode', { ceremony: { name: 'Церемония' }, reception: { name: 'Прием' } }, (v) => v.name);
$('d-tables').innerHTML = `<div><h3>Форма</h3><div class="seg" role="radiogroup" aria-label="Форма">${radios('table', D.TABLES, (v) => v.name)}</div></div>
 <div><h3>Места на маса</h3><div class="seg" role="radiogroup" aria-label="Места на маса">${D.SIZES.map((n) => `<button role="radio" data-set="size" data-v="${n}">${n}</button>`).join('')}</div></div>
 ${chips('Столове', 'chair', D.CHAIRS, (v) => dots(v.swatch))}${chips('Покривки', 'linen', D.LINENS, (v) => dots(v.hex))}
 <div class="chips"><button data-act="addtable">Добави маса</button><button data-act="auto" id="autoBtn">Подреди наново</button></div>`;
$('d-style').innerHTML = chips('Цветова гама', 'palette', D.PALETTES, (v) => dots(...v.c, v.leaf)) + opts('Украса на масите', 'center', D.CENTERS, ' / маса') + opts('Олтар', 'altar', D.ALTARS, '');
$('d-menu').innerHTML = opts('Меню', 'menu', D.MENUS, ' / гост') + opts('Напитки', 'drinks', D.DRINKS, ' / гост') + `<div><h3>Услуги</h3>${Object.entries(D.SERVICES).map(([k, v]) => `<button class="tog" role="switch" data-svc="${k}"><span>${v.name}</span><em>${eur(v.price)}${v.per ? ' / гост' : ''}</em><i></i></button>`).join('')}</div>`;
$('d-items').innerHTML = `<div>${Object.entries(D.ITEMS).map(([k, v]) => v.max === 1 ? `<button class="tog" role="switch" data-item="${k}"><span>${v.name}</span><em>${eur(v.price)}</em><i></i></button>` : `<div class="tog"><span>${v.name}</span><em>${eur(v.price)}</em><div class="step"><button data-item="${k}" data-d="-1" aria-label="По-малко: ${v.name}">−</button><b data-n="${k}"></b><button data-item="${k}" data-d="1" aria-label="Повече: ${v.name}">+</button></div></div>`).join('')}</div>`;

const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
function paint() {
  document.querySelectorAll('[data-set]').forEach((b) => b.setAttribute('aria-checked', String(S[b.dataset.set]) === b.dataset.v));
  document.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-checked', S.tpl === b.dataset.tpl));
  document.querySelectorAll('[data-svc]').forEach((b) => b.setAttribute('aria-checked', !!S.services[b.dataset.svc]));
  document.querySelectorAll('[data-item]:not([data-d])').forEach((b) => b.setAttribute('aria-checked', !!S.items[b.dataset.item]));
  document.querySelectorAll('[data-n]').forEach((b) => { const k = b.dataset.n; b.textContent = S.items[k]; b.previousElementSibling.disabled = !S.items[k]; b.nextElementSibling.disabled = S.items[k] >= D.ITEMS[k].max; });
  $('guests').value = S.guests; $('guests').style.setProperty('--p', (S.guests - 50) / 190 * 100 + '%'); if (document.activeElement !== $('gnum')) $('gnum').value = S.guests;
  const c = L.seatCounts(S, tables.length), hi = Math.max(...c), lo = Math.min(...c);
  $('seatinfo').textContent = S.mode === 'ceremony' ? `${S.guests} места на церемонията` : `${pl(tables.length, 'маса', 'маси')} по ${lo === hi ? hi : lo + '–' + hi} места`;
  const miss = S.guests - tables.length * S.size; $('warn').hidden = miss <= 0; $('warn').textContent = miss > 0 ? `Още ${pl(miss, 'гост няма', 'гости нямат')} място. Добавете маса или увеличете местата.` : '';
  $('total').textContent = eur(D.estimate(S, tables.length).total);
  $('undo').disabled = !past.length; $('redo').disabled = !future.length; $('autoBtn').disabled = !S.tables && !Object.keys(S.moved).length;
  selBar(scene?.sel);
}
const ITEMNAME = (id) => id.startsWith('couple') ? 'Младоженци' : D.ITEMS[id.replace(/\d+$/, '')].name;
function selBar(id) {
  const el = $('sel'); if (!id || S.mode !== 'reception') { el.hidden = true; return; }
  const t = id.startsWith('table:'), i = +id.slice(6);
  el.innerHTML = `<p>${t ? `Маса ${i + 1}<small>${pl(L.seatCounts(S, tables.length)[i], 'гост', 'гости')}</small>` : ITEMNAME(id)}</p>
   <button data-sel="rot" aria-label="Завърти" title="Завърти"><svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.2-5.100M19 4v4.500h-4.5"/></svg></button>
   <button data-sel="focus" aria-label="Покажи отблизо" title="Покажи отблизо"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/></svg></button>
   ${id.startsWith('couple') ? '' : `<button data-sel="del" aria-label="Махни" title="Махни"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/></svg></button>`}
   <button data-sel="x" aria-label="Затвори" title="Затвори"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;
  el.hidden = false;
}
let tt; function toast(m, ms = 3000) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), ms); }

function setGuests(n, live) { n = Math.max(50, Math.min(240, Math.round(n) || 50)); if (n !== S.guests) commit(resize({ guests: n }), { live }); }
function selAct(a) {
  const id = scene.sel; if (!id) return; if (a === 'x') return scene.select(null); if (a === 'focus') return scene.cam.focus(id);
  const isT = id.startsWith('table:'), i = +id.slice(6);
  if (a === 'del') {
    scene.select(null);
    if (isT) { if (tables.length < 2) return; const t = clone(tables); t.splice(i, 1); commit({ tables: t }); }
    else { const type = id.replace(/\d+$/, ''), k = +id.slice(type.length), moved = { ...S.moved }, last = S.items[type] - 1; if (k !== last && type) { const all = L.itemsFor(S).find((q) => q.id === type + last); moved[id] = { x: all.x, z: all.z, r: all.r }; } delete moved[type + last]; commit({ items: { ...S.items, [type]: last }, moved }); }
    return toast('Махнато. С „Отмени“ го връщате.');
  }
  const t = isT ? tables[i] : L.itemsFor(S).find((q) => q.id === id), old = JSON.stringify(S);
  const step = isT && S.table === 'round' ? Math.PI / S.size : Math.PI / 12, was = { x: t.x, z: t.z, r: t.r };
  move(id, { ...was, r: +(t.r + step).toFixed(4) });
  if (scene.bad(id)) { S = JSON.parse(old); past.pop(); refresh(); toast('Няма място за завъртане тук.'); }
}
function move(id, p) {
  if (id.startsWith('table:')) { const t = clone(tables), first = !S.tables; t[+id.slice(6)] = p; commit({ tables: t }); if (first) toast('Ръчна подредба. Другите маси остават по местата си.'); }
  else commit({ moved: { ...S.moved, [id]: p } });
}

/* ---- оферта ---- */
function offer() {
  const e = D.estimate(S, tables.length); $('oimg').src = scene.snapshot(1200, 600);
  $('osub').textContent = `${D.VENUES[S.venue].name}, ${S.guests} гости, ${pl(tables.length, 'маса', 'маси')}`;
  $('orows').innerHTML = e.rows.map((r) => `<tr><td>${r.label}</td><td>${eur(r.sum)}</td></tr>`).join('');
  $('osum').textContent = eur(e.total); $('oper').textContent = `Около ${eur(e.total / S.guests)} на гост`;
  for (const k of ['names', 'date', 'note']) $('f-' + k).value = form[k] || '';
  $('offer').showModal(); $('offer').scrollTop = 0;
}
function offerText() {
  const e = D.estimate(S, tables.length), d = form.date && form.date.split('-').reverse().join('.');
  return ['ОФЕРТА ЗА СВАТБА', form.names && `Двойка: ${form.names}`, d && `Дата: ${d} г.`, `Място: ${D.VENUES[S.venue].name}`, `Гости: ${S.guests}, ${pl(tables.length, 'маса', 'маси')} (${D.TABLES[S.table].name.toLowerCase()})`, `Цветова гама: ${D.PALETTES[S.palette].name}, покривки: ${D.LINENS[S.linen].name}`, '', ...e.rows.map((r) => `${r.label}: ${eur(r.sum)}`), '', `ОБЩО: ${eur(e.total)}`, form.note && `\nПожелания: ${form.note}`, 'Цените са ориентировъчни.'].filter((x) => x !== undefined && x !== false && x !== '' || x === '').join('\n').replace(/\n(undefined|false)/g, '');
}
$('oform').addEventListener('input', (e) => { form[e.target.name] = e.target.value; save(); });
$('oform').addEventListener('submit', async (e) => {
  e.preventDefault(); const t = offerText();
  try { await navigator.clipboard.writeText(t); $('ostat').textContent = 'Копирано. Поставете текста в имейл, Viber или Messenger.'; }
  catch { $('ostat').textContent = 'Браузърът не позволи копиране. Маркирайте текста:'; const a = document.createElement('textarea'); a.readOnly = true; a.rows = 8; a.value = t; $('ostat').append(a); a.select(); }
});

/* ---- действия ---- */
const ACT = {
  undo: () => travel(past, future), redo: () => travel(future, past),
  'g-': () => setGuests(S.guests - 1), 'g+': () => setGuests(S.guests + 1),
  photo: () => { $('simg').src = scene.snapshot(1600, 1000, false); $('shot').showModal(); },
  help: () => $('help').showModal(), estimate: offer,
  addtable: () => { if (S.mode !== 'reception') { commit({ mode: 'reception' }, { pop: true }); scene.cam.home(); } const p = L.freeSlot(S, tables); if (!p) return toast('Няма повече свободно място. Преместете нещо и опитайте пак.'); commit({ tables: [...clone(tables), p] }); scene.select('table:' + (tables.length - 1)); },
  auto: () => { scene.select(null); commit({ tables: null, moved: {} }, { pop: true }); },
  reset: () => { scene.select(null); commit(D.initialState(), { pop: true }); scene.cam.home(); toast('Започвате отначало. С „Отмени“ се връщате.'); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a'); if (b?.closest('#home')) return; if (!b || !scene) { if (e.target.tagName === 'DIALOG') e.target.close(); return; } const d = b.dataset;
  if (b.id === 'tourBtn') { document.body.classList.add('touring'); scene.startTour(); }
  else if ('close' in d) b.closest('dialog').close();
  else if (d.act) ACT[d.act]();
  else if (d.cam) ({ in: () => scene.cam.zoom(.75), out: () => scene.cam.zoom(1.33), left: () => scene.cam.turn(-Math.PI / 6), right: () => scene.cam.turn(Math.PI / 6), top: scene.cam.top, home: scene.cam.home })[d.cam]();
  else if (d.tour) { if (+d.tour) scene.nextShot(+d.tour); else endTour(); }
  else if (d.sel) selAct(d.sel);
  else if (d.tpl) { const t = D.TEMPLATES.find((x) => x.id === d.tpl); scene.select(null); busy(t.venue, () => commit({ ...D.pick(t), tpl: t.id, tables: null }, { pop: true })); }
  else if (d.svc) commit({ services: { ...S.services, [d.svc]: S.services[d.svc] ? 0 : 1 } });
  else if (d.item) { const k = d.item, n = d.d ? S.items[k] + +d.d : S.items[k] ? 0 : 1; addItem(k, Math.max(0, Math.min(D.ITEMS[k].max, n))); }
  else if (d.set) {
    const k = d.set, v = k === 'size' ? +d.v : d.v; if (S[k] === v) return;
    if (k === 'mode') { scene.select(null); commit({ mode: v }, { pop: true }); scene.cam.home(); }
    else if (k === 'size' || k === 'table') { scene.select(null); commit(resize({ [k]: v })); }
    else if (k === 'venue') busy(v, () => { commit({ venue: v }); scene.cam.home(); });
    else commit({ [k]: v });
  }
});
function addItem(k, n) {
  const moved = { ...S.moved }; if (n < S.items[k]) delete moved[k + n];
  const more = n > S.items[k]; commit({ items: { ...S.items, [k]: n }, moved });
  if (more && S.mode === 'reception') { const id = k + (n - 1); if (scene.bad(id)) { scene.select(id); toast('Тук е тясно. Преместете елемента на свободно място.'); } else toast(`Добавено: ${D.ITEMS[k].name}`); }
}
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
export function preset({ tpl, venue, guests }) {
  const t = D.TEMPLATES.find((x) => x.id === (tpl || D.TEMPLATES.find((q) => q.venue === venue)?.id)); if (!t) return;
  const go = () => { scene?.select(null); commit({ ...D.pick(t), tpl: t.id, mode: 'reception', tables: null, guests: guests || S.guests }, { pop: true }); scene?.cam.home(); };
  if (scene) busy(t.venue, go); else go();
}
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
    seen.add(S.venue); scene.apply(S, tables, { pop: true }); scene.start(); paint();
    requestAnimationFrame(() => requestAnimationFrame(() => $('load').classList.add('off')));
    window.__app = { scene, commit, get S() { return S; }, D };
  } catch (e) { console.error(e); $('load').innerHTML = '<p style="font:16px/1.5 Manrope,sans-serif;max-width:32ch;text-align:center">3D изгледът не тръгна на това устройство. Останалите настройки и сметката работят.</p>'; }
}, 30);
