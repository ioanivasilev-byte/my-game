// „Моят ден“: общ списък с гости и сядане по маси, програма, задачи и табло.
// Кой къде седи се пази в подредбата на планера (S.names), за да е едно и също и в 3D. Останалото е в EV_KEY. Всичко е само в този браузър.
import * as D from './data.js';
import * as L from './layout.js';
import { store, watch, changed, plan, patch, planTotal, setGuests, today, nice } from './store.js';
import { CATS, VENDORS, byId } from './vendors.js';
import { remember } from './back.js';
import { PROGRAMS, TASKS, ROLES } from './eventdata.js';

const $ = (id) => document.getElementById(id), EV_KEY = 'venchilo-event';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, uid = () => Math.random().toString(36).slice(2, 9);
const eur = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';
export const ev = { names: '', place: '', guests: [], program: null, mail: {}, crew: [], done: {}, own: [], board: [], seen: [], draft: '' };
try { const j = JSON.parse(localStorage.getItem(EV_KEY)); if (j) for (const k in ev) if (j[k] != null) ev[k] = j[k]; } catch { /* без запазване */ }
export const saveEv = () => save();
// Отговор от линка за гости: намира човека по име или го добавя. Всеки отговор се брои веднъж.
export function addReply(r) {
  if (ev.seen.includes(r.id)) return; ev.seen.push(r.id);
  [r.name, ...r.others.split(/[\n,;]+/)].map(clean).filter(Boolean).forEach((n, i) => {
    let g = ev.guests.find((x) => key(x.n) === key(n)); if (!g) ev.guests.push(g = { id: 'r' + r.id + '-' + i, n, st: 'w', m: '' });
    g.st = r.coming ? 'y' : 'n'; if (!i && r.note) g.m = clean(r.note); if (g.st === 'n' && room().at.has(key(g.n))) seat(g.n, null);
  });
  save(); draw();
}
function save() { try { localStorage.setItem(EV_KEY, JSON.stringify(ev)); return true; } catch { return false; } }

export const TABS = { event: 1, tasks: 1, guests: 1, program: 1, invite: 1, board: 1 };
let tab = '', active = 0, filter = 'all', query = '', undo = [], gview = 'list', pview = 'edit';

/* ---- гости и маси ---- */
const key = (n) => n.trim().replace(/\s+/g, ' ').toLocaleLowerCase('bg'), clean = (n) => n.trim().replace(/^\s*(\d+[.)]|[-•*])\s*/, '').replace(/\s+/g, ' ').slice(0, 60);
const STATUS = { w: 'Чака', y: 'Идва', n: 'Няма да дойде' };
function room() {
  const S = plan(), n = S.tables?.length || L.tablesFor(S).length, caps = L.seatCounts(S, n), names = S.names || {}, at = new Map();
  for (let i = 0; i < n; i++) (names[i] || []).forEach((x) => at.set(key(x), i));
  return { S, n, caps, names, at, titles: S.tnames || {} };
}
// Имената, писани направо на маса в планера, влизат и в общия списък
function pull() {
  const have = new Set(ev.guests.map((g) => key(g.n))); let add = 0;
  for (const l of Object.values(plan().names || {})) for (const x of l) if (!have.has(key(x))) { have.add(key(x)); ev.guests.push({ id: uid(), n: x, st: 'w', m: '' }); add++; }
  if (add) save();
}
export function unseated() { const { at } = room(); return ev.guests.filter((g) => g.st !== 'n' && !at.has(key(g.n))).map((g) => g.n); }
export function addGuests(text) {
  const have = new Set(ev.guests.map((g) => key(g.n))), dup = []; let n = 0;
  for (const raw of text.split(/[\n,;]+/)) { const x = clean(raw); if (!x) continue; if (have.has(key(x))) dup.push(x); else { have.add(key(x)); ev.guests.push({ id: uid(), n: x, st: 'w', m: '' }); n++; } }
  save(); return { n, dup };
}
function setNames(names, keep = true) { if (keep) { undo.push(JSON.stringify(plan().names || {})); if (undo.length > 40) undo.shift(); } patch({ names }); }
const strip = (names, n) => { const o = {}; for (const [i, l] of Object.entries(names)) { const r = l.filter((x) => key(x) !== key(n)); if (r.length) o[i] = r; } return o; };
function seat(n, i) { const names = strip(room().names, n); if (i != null) names[i] = [...(names[i] || []), n]; setNames(names); }
function fill() {
  const r = room(), names = {}; for (let i = 0; i < r.n; i++) if (r.names[i]) names[i] = [...r.names[i]];
  let i = 0, left = 0; for (const n of unseated()) { while (i < r.n && (names[i]?.length || 0) >= r.caps[i]) i++; if (i < r.n) (names[i] ||= []).push(n); else left++; }
  setNames(names); say(left ? `Настанихме колкото се побраха. За ${pl(left, 'гост', 'гости')} няма място.` : 'Всички имат място. Разместете когото искате.');
}
const initials = (n) => n.split(' ').map((x) => x[0]).slice(0, 2).join('').toLocaleUpperCase('bg');
export function ring(list, cap, long, center, live = true) {
  const half = Math.ceil(cap / 2), T = live ? 'button' : 'span', all = Array.from({ length: Math.max(cap, 1) }, (_, i) => {
    const a = i / cap * 2 * Math.PI - Math.PI / 2, x = long ? (i % half + .5) / half * 100 : 50 + 41 * Math.cos(a), y = long ? (i < half ? 14 : 80) : 48 + 41 * Math.sin(a), n = list[i];
    return `<${T} class="st${n ? ' on' : ''}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"${live ? (n ? ` data-do="up:${esc(n)}" aria-label="Освободи мястото на ${esc(n)}"` : ' data-do="pick" aria-label="Свободно място"') : ''}><i>${n ? esc(initials(n)) : ''}</i>${n ? `<small>${esc(n.split(' ')[0])}</small>` : ''}</${T}>`;
  }).join('');
  return `<div class="ring${long ? ' long' : ''}"><div class="top">${center}</div>${all}</div>`;
}
const mark = (k) => document.querySelectorAll(`[data-do^="${k.split(':')[0]}:"]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === k));
function guestsPage() {
  pull(); const r = room(), y = ev.guests.filter((g) => g.st === 'y').length, no = ev.guests.filter((g) => g.st === 'n').length, come = ev.guests.length - no, seated = ev.guests.filter((g) => r.at.has(key(g.n))).length;
  $('m-guests').dataset.view = gview; mark('gview:' + gview); $('g-ex').textContent = gview === 'list' ? 'Напишете всички, които ще поканите. Масите са на следващата стъпка.' : 'Изберете маса и докоснете име. Гостът сяда на нея.';
  if (active >= r.n) active = 0; const on = r.names[active] || [], cap = r.caps[active], over = on.length > cap;
  $('g-sum').innerHTML = [[ev.guests.length, 'в списъка'], [seated, 'с място'], [come - seated, 'без маса'], [y, 'потвърдили']].map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('');
  $('g-tabs').innerHTML = Array.from({ length: r.n }, (_, i) => { const k = (r.names[i] || []).length; return `<button data-do="table:${i}" aria-pressed="${i === active}" class="${k >= r.caps[i] ? 'full' : ''}"><b>${esc(r.titles[i] || 'Маса ' + (i + 1))}</b><small>${k} от ${r.caps[i]}</small></button>`; }).join('');
  $('g-ring').innerHTML = ring(on, Math.max(cap, on.length), r.S.table !== 'round', `<b>${active + 1}</b><span>${over ? 'Повече имена от столове' : on.length === cap ? 'Пълна' : `Още ${pl(cap - on.length, 'място', 'места')}`}</span>`);
  if (document.activeElement !== $('g-title')) $('g-title').value = r.titles[active] || ''; $('g-title').placeholder = `Маса ${active + 1}, например „Приятели“`;
  const q = key(query), f = { all: () => true, free: (g) => g.st !== 'n' && !r.at.has(key(g.n)), y: (g) => g.st === 'y', w: (g) => g.st === 'w', n: (g) => g.st === 'n' };
  const list = ev.guests.filter((g) => f[filter](g) && (!q || key(g.n + ' ' + g.m).includes(q)));
  document.querySelectorAll('#g-f button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === 'f:' + filter));
  $('g-list').innerHTML = list.map((g) => { const i = r.at.get(key(g.n)); return `<li class="${i === active ? 'here' : ''}${g.st === 'n' ? ' no' : ''}"><button class="who" data-do="sit:${g.id}"${g.st === 'n' ? ' disabled' : ''}><b>${esc(g.n)}</b><small>${i == null ? (g.st === 'n' ? STATUS.n : 'без маса') : esc(r.titles[i] || 'Маса ' + (i + 1))}${g.m ? ', ' + esc(g.m) : ''}</small></button><button class="sts ${g.st}" data-do="st:${g.id}" aria-label="Отговор на ${esc(g.n)}: ${STATUS[g.st]}. Смени">${g.st === 'n' ? 'Не' : STATUS[g.st]}</button><button class="ed" data-do="edit:${g.id}" aria-label="Редактирай ${esc(g.n)}"><svg viewBox="0 0 24 24"><path d="m5 19 1-4L16 5l3 3L9 18z"/></svg></button></li>`; }).join('') || `<li class="none">${ev.guests.length ? (filter === 'free' && !q ? 'Всички имат място.' : 'Няма такива гости.') : gview === 'seat' ? 'Списъкът е празен. Първо напишете имената в „1. Списък“.' : 'Списъкът е празен. Напишете първите имена горе.'}</li>`;
  $('m-guests').classList.toggle('zero', !ev.guests.length); $('g-tools').hidden = !ev.guests.length; $('g-back').disabled = !undo.length; $('g-fill').disabled = come <= seated;
  const want = Math.max(50, Math.min(240, come)), m = $('g-match'); m.hidden = gview === 'list' || come < 50 || want === r.S.guests;
  m.innerHTML = `Планерът е за ${r.S.guests} гости, а в списъка очаквате ${come}. <button class="ghost" data-do="match:${want}">Направи планера за ${want}</button>`;
  if (document.activeElement !== $('g-new')) $('g-new').value = ev.draft;
}
function seatText() { const r = room(), out = ['ГОСТИ ПО МАСИ']; for (let i = 0; i < r.n; i++) if (r.names[i]?.length) out.push('', `Маса ${i + 1}${r.titles[i] ? ` (${r.titles[i]})` : ''}`, ...r.names[i].map((x) => { const g = ev.guests.find((q) => key(q.n) === key(x)); return '  ' + x + (g?.m ? `, ${g.m}` : ''); })); const u = unseated(); if (u.length) out.push('', 'Без маса', ...u.map((x) => '  ' + x)); return out.join('\n'); }
function editGuest(id) {
  const g = ev.guests.find((x) => x.id === id), r = room(), d = $('g-dlg'); d.dataset.id = id; $('gd-n').value = g.n; $('gd-m').value = g.m; $('gd-s').value = g.st; $('gd-e').textContent = '';
  $('gd-t').innerHTML = '<option value="">Без маса</option>' + Array.from({ length: r.n }, (_, i) => `<option value="${i}">${esc(r.titles[i] ? `${i + 1}. ${r.titles[i]}` : 'Маса ' + (i + 1))} (${(r.names[i] || []).length} от ${r.caps[i]})</option>`).join(''); $('gd-t').value = r.at.get(key(g.n)) ?? ''; d.showModal();
}

/* ---- програма ---- */
const evType = () => D.EVENTS[plan().event] ? plan().event : 'wedding', mins = (t) => { const [h, m] = (t || '12:00').split(':').map(Number); return (h < 5 ? h + 24 : h) * 60 + m; };
const order = () => ev.program.sort((a, b) => mins(a.t) - mins(b.t)), load = (p) => { ev.program = p.rows.map(([t, n, p2, w, pub]) => ({ id: uid(), t, n, p: p2, w: w ? w.split(' ') : [], pub: !!pub })); save(); };
const crew = () => [...store.cart.map((c) => { const v = byId(c.v); return { id: v.id, n: v.name, cat: v.cat, tel: v.links.tel, mail: ev.mail[v.id] || '' }; }), ...ev.crew.map((c) => ({ ...c, own: 1 }))];
const roles = (w) => w.map((k) => ROLES[k]).filter(Boolean).join(', ');
const head = () => [`${D.EVENTS[evType()].name}${ev.names ? ': ' + ev.names : ''}`, store.date && `Дата: ${nice(store.date)} г.`, ev.place && `Място: ${ev.place}`, `Гости: ${plan().guests}`].filter(Boolean);
const line = (x, w) => `${x.t}  ${x.n}${x.p ? ` (${x.p})` : ''}${w && x.w.length ? `. Участват: ${roles(x.w)}` : ''}`;
export function programText(who) {
  if (!ev.program) return ''; order(); const mine = who ? ev.program.filter((x) => x.w.includes(who.cat)) : [];
  return ['ПРОГРАМА ЗА ДЕНЯ', ...head(), '', ...(mine.length ? [`Вашите моменти, ${who.n}:`, ...mine.map((x) => line(x)), '', 'Целият ден:'] : []), ...ev.program.map((x) => line(x, true)), '', 'Моля, потвърдете, че сте я получили.'].join('\n');
}
function inviteText() { return [ev.names ? `${ev.names} ви канят на ${{ wedding: 'своята сватба', baptism: 'кръщене', birthday: 'рожден ден', prom: 'бал', company: 'фирмено събитие' }[evType()]}` : 'Каним ви на нашия празник', '', ...head().slice(1, -1), ...(ev.program?.some((x) => x.pub) ? ['', ...order().filter((x) => x.pub).map((x) => `${x.t}  ${x.n}${x.p ? ` (${x.p})` : ''}`)] : []), '', 'Моля, отговорете дали ще дойдете и дали имате изисквания към менюто.'].join('\n'); }
function programPage() {
  const T = PROGRAMS[evType()] || PROGRAMS.wedding; $('p-tpl').innerHTML = T.map((p, i) => `<button data-do="tpl:${i}"><b>${p.name}</b><span>${p.rows[0][0]} до ${p.rows.at(-1)[0]}, ${p.rows.length} момента</span></button>`).join('');
  $('p-start').querySelector('summary').textContent = ev.program ? 'Сменете с друга примерна програма' : 'Тръгнете от примерна програма'; $('p-start').open = !ev.program; $('p-start').hidden = !!ev.program && pview === 'send'; $('p-vw').hidden = $('p-body').hidden = !ev.program; if (!ev.program) return; order(); mark('pview:' + pview); $('p-body').dataset.view = pview;
  $('p-list').innerHTML = ev.program.map((x) => `<li data-id="${x.id}"><input type="time" data-f="t" value="${esc(x.t)}" aria-label="Час"><div><input class="ti" data-f="n" value="${esc(x.n)}" placeholder="Какво се случва" aria-label="Какво се случва"><input data-f="p" value="${esc(x.p)}" placeholder="Място или бележка" aria-label="Място или бележка"><details><summary>${x.w.length ? esc(roles(x.w)) : 'Кой участва'}${x.pub ? '' : ' (скрито от гостите)'}</summary><div class="rl">${Object.entries(ROLES).map(([k, n]) => `<label><input type="checkbox" data-r="${k}"${x.w.includes(k) ? ' checked' : ''}>${n}</label>`).join('')}<label class="pb"><input type="checkbox" data-r="pub"${x.pub ? ' checked' : ''}>Вижда се в поканата за гостите</label></div></details></div><button class="rm" data-do="pdel:${x.id}" aria-label="Махни ${esc(x.n)}">×</button></li>`).join('');
  crewList();
}
function crewList() {
  const c = crew(); $('p-crew').innerHTML = c.map((x) => `<li><div><b>${esc(x.n)}</b><small>${esc(ROLES[x.cat] || '')}${x.tel ? `, <a href="tel:${esc(x.tel)}">${esc(x.tel)}</a>` : ''}</small></div><button class="ghost" data-do="pcopy:${esc(x.id)}">Копирай лично</button>${x.own ? `<button class="rm" data-do="cdel:${esc(x.id)}" aria-label="Махни ${esc(x.n)}">×</button>` : ''}<input type="email" data-mail="${esc(x.id)}" value="${esc(x.mail)}" placeholder="Имейл на екипа" aria-label="Имейл на ${esc(x.n)}"></li>`).join('') || '<li class="none">Още няма екипи. Изберете <a href="#market">фирми</a> или добавете контакт отдолу.</li>'; mailBtn();
}
function mailBtn() { const m = crew().map((x) => x.mail).filter((x) => /^[^\s@?&,]+@[^\s@?&,]+\.[^\s@?&,]+$/.test(x)), a = $('p-mail'); a.href = `mailto:?bcc=${m.map(encodeURIComponent).join(',')}&subject=${encodeURIComponent('Програма за деня' + (ev.names ? ': ' + ev.names : ''))}&body=${encodeURIComponent(programText()).replace(/%0A/g, '%0D%0A')}`; a.hidden = !m.length; a.textContent = `Изпрати имейл до ${m.length === 1 ? 'един екип' : `всички ${m.length} екипа`}`; }

/* ---- задачи ---- */
function dueOf(m) { if (!store.date) return null; const [y, mo, d] = store.date.split('-').map(Number), x = new Date(y, mo - 1 - Math.floor(m), 1), last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(d, last)); x.setDate(x.getDate() - Math.round(m % 1 * 30)); return x; }
const taskList = () => { const w = evType() === 'wedding'; return [...TASKS.filter((t) => w || !t.w), ...ev.own.map((t) => ({ ...t, own: 1 }))]; };
const auto = (t) => t.cat && store.cart.find((c) => byId(c.v).cat === t.cat), done = (t) => !!(ev.done[t.id] ?? auto(t));
const WHEN = (m) => m >= 1 ? `${pl(m, 'месец', 'месеца')} по-рано` : m >= .4 ? 'Две седмици по-рано' : m >= .2 ? 'Последната седмица' : 'В самия ден';
function tasksPage() {
  const l = taskList(), n = l.filter(done).length, now = new Date(); $('t-n').textContent = `${n} от ${l.length} готови`; $('t-bar').style.width = n / l.length * 100 + '%'; $('t-date').hidden = !!store.date;
  const was = [...document.querySelectorAll('#t-list details')].filter((d) => d.open).map((d) => d.dataset.m), first = Math.max(...l.filter((t) => !done(t)).map((t) => t.m)); $('t-list').innerHTML = [...new Set(l.map((t) => t.m))].sort((a, b) => b - a).map((m) => { const d = dueOf(m), late = d && d < now && l.some((t) => t.m === m && !done(t)); const k = l.filter((t) => t.m === m); return `<details data-m="${m}"${(was.length ? was.includes(String(m)) : m === first) ? ' open' : ''}><summary><h2>${WHEN(m)}<em>${k.filter(done).length} от ${k.length}</em>${d ? `<small class="${late ? 'late' : ''}">${late ? 'Срокът мина: ' : 'до '}${d.toLocaleDateString('bg-BG', { day: 'numeric', month: 'long', year: 'numeric' })}</small>` : ''}</h2></summary><ul>${l.filter((t) => t.m === m).map((t) => { const a = auto(t); return `<li class="${done(t) ? 'ok' : ''}"><label><input type="checkbox" data-t="${esc(t.id)}"${done(t) ? ' checked' : ''}><span>${esc(t.t)}${a ? `<small>${esc(byId(a.v).name)}</small>` : ''}</span></label>${t.own ? `<button class="rm" data-do="tdel:${esc(t.id)}" aria-label="Махни">×</button>` : t.cat ? `<a href="#market/${t.cat}">Фирми</a>` : t.to ? `<a href="#${t.to}">Отвори</a>` : ''}</li>`; }).join('')}</ul></details>`; }).join('');
}

/* ---- табло ---- */
const SUG = [...D.TEMPLATES.map((t) => [`img/t-${t.id}.jpg`, t.name, 'planner']), ...VENDORS.filter((v) => v.photos.length).map((v) => [`img/${v.photos[0]}`, v.name, 'firm/' + v.id])];
const pinned = (src) => ev.board.some((b) => b.src === src);
export function pin(src, n, to) { if (pinned(src)) ev.board = ev.board.filter((b) => b.src !== src); else ev.board.unshift({ id: uid(), src, n, to, note: '' }); save(); draw(); }
export const isPinned = pinned;
function boardPage() {
  $('b-grid').innerHTML = ev.board.map((b) => `<figure><img src="${esc(b.src)}" alt="${esc(b.n)}" loading="lazy"><button class="rm" data-do="bdel:${esc(b.id)}" aria-label="Махни снимката">×</button><figcaption><input data-bn="${esc(b.id)}" value="${esc(b.note)}" placeholder="Какво ви харесва тук?" aria-label="Бележка към снимката">${b.to ? `<a href="#${esc(b.to)}">${esc(b.n)}</a>` : ''}</figcaption></figure>`).join('') || '<p class="none">Таблото е празно. Качете своя снимка или изберете от сайта.</p>';
  $('b-sug').innerHTML = SUG.map(([s, n], i) => `<button data-do="pin:${i}" aria-pressed="${pinned(s)}"><img src="${s}" alt="" loading="lazy"><span>${esc(n)}</span></button>`).join('');
}
async function upload(files) {
  let bad = 0; for (const f of files) { try { const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ev.board.unshift({ id: uid(), src: c.toDataURL('image/jpeg', .72), n: 'Моя снимка', to: '', note: '' }); if (!save()) { ev.board.shift(); save(); say('Няма повече място в браузъра. Махнете някоя качена снимка.'); break; } } catch { bad++; } }
  draw(); if (bad) say('Някои файлове не са снимки и не ги добавихме.');
}

/* ---- общо ---- */
function eventPage() {
  const r = room(), l = taskList(), left = store.date ? Math.round((new Date(store.date + 'T00:00') - new Date(today() + 'T00:00')) / 864e5) : null, seated = ev.guests.filter((g) => r.at.has(key(g.n))).length, next = l.filter((t) => !done(t)).sort((a, b) => b.m - a.m)[0];
  $('e-names').textContent = ev.names || (evType() === 'wedding' ? 'Вашата сватба' : D.EVENTS[evType()].name); $('e-left').textContent = left == null ? 'Изберете дата и броенето започва' : left === 0 ? 'Днес е денят' : `${left === 1 ? 'Остава' : 'Остават'} ${pl(left, 'ден', 'дни')}`;
  for (const [i, v] of [['e-n', ev.names], ['e-d', store.date], ['e-p', ev.place], ['e-t', evType()]]) if (document.activeElement !== $(i)) $(i).value = v; $('e-d').min = today(); $('e-nl').textContent = D.EVENTS[evType()].who;
  const rows = [    ['guests', 'Направете списък с гостите', 'Пишете имената на едно място и ги настанявате по маси.', ev.guests.length ? `${ev.guests.length} в списъка, ${seated} с място` : 'Още е празен'],
    ['program', 'Напишете програмата', 'Тръгвате от примерна и я пращате на екипите.', ev.program ? `${pl(ev.program.length, 'момент', 'момента')}, от ${order()[0]?.t || ''}` : 'Още няма'],
    ['tasks', 'Вижте какво е за вършене', 'Списък със задачи и срокове според датата.', next ? `Следва: ${next.t.toLocaleLowerCase('bg')}` : 'Всичко е готово'],
    ['invite', 'Поканете гостите', 'Готов текст с датата, мястото и програмата.', ev.names && store.date ? 'Готова за копиране' : 'Попълнете имена и дата горе'],
    ['board', 'Съберете идеи', 'Снимки, които да покажете на декоратора.', ev.board.length ? pl(ev.board.length, 'снимка', 'снимки') : 'Още няма']], li = ([h, n, t, s]) => `<li><a href="#${h}"><b>${n}</b><span>${t}</span><em>${esc(s)}</em></a></li>`;
  $('e-go').innerHTML = rows.slice(0, 3).map(li).join(''); $('e-go2').innerHTML = rows.slice(3).map(li).join('');
}
function invitePage() {
  $('e-inv').textContent = inviteText();
}

/* ---- общи ---- */
let st; function say(t) { const o = $('m-say'); o.textContent = t; o.hidden = false; clearTimeout(st); st = setTimeout(() => { o.hidden = true; }, 4200); }
async function copy(t, ok = 'Копирано. Поставете текста във Viber, Messenger или имейл.') { try { await navigator.clipboard.writeText(t); say(ok); } catch { $('m-txt').value = t; $('m-copy').showModal(); $('m-txt').select(); } }
let quiet = false; // без прерисуване, докато пръстът е върху друг бутон
export function draw() { if (tab && !quiet) ({ event: eventPage, invite: invitePage, guests: guestsPage, program: programPage, tasks: tasksPage, board: boardPage })[tab](); }
export function open(p) { tab = TABS[p] ? p : ''; $('m-say').hidden = true; if (!tab) return; for (const k in TABS) { $('m-' + k).hidden = k !== tab; } draw(); }
watch(draw);
$('e-t').innerHTML = Object.entries(D.EVENTS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
$('pc-r').innerHTML = Object.entries(ROLES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');

let armed = '', at; // второ докосване за потвърждение, когато нещо ще се изгуби
const sure = (k, t) => { if (armed === k) { armed = ''; return true; } armed = k; clearTimeout(at); at = setTimeout(() => { armed = ''; }, 4200); say(t); return false; };
const setG = (v) => { gview = v; query = $('g-q').value = ''; filter = v === 'seat' ? 'free' : 'all'; guestsPage(); scrollTo(0, 0); }, setP = (v) => { pview = v; programPage(); scrollTo(0, 0); };
const DO = {
  table: (i) => { active = +i; guestsPage(); document.querySelector(`#g-tabs [aria-pressed=true]`)?.focus({ preventScroll: true }); },
  gview: (v) => { const was = gview; if (v !== was) remember({ f: () => setG(was) }); setG(v); }, pview: (v) => { const was = pview; if (v !== was) remember({ f: () => setP(was) }); setP(v); },
  sit: (id) => { if (gview === 'list') return editGuest(id); const g = ev.guests.find((x) => x.id === id), r = room(), i = r.at.get(key(g.n)); if (i === active) return seat(g.n, null); if ((r.names[active] || []).length >= r.caps[active]) return say(`Маса ${active + 1} е пълна. Изберете друга маса.`); seat(g.n, active); if ((r.names[active] || []).length + 1 >= r.caps[active]) say(`Маса ${active + 1} се напълни.`); },
  up: (...n) => seat(n.join(':'), null), pick: () => { filter = 'free'; guestsPage(); $('g-list').scrollIntoView({ block: 'center' }); say('Докоснете име и гостът сяда на тази маса.'); },
  st: (id) => { const g = ev.guests.find((x) => x.id === id); g.st = { w: 'y', y: 'n', n: 'w' }[g.st]; save(); if (g.st === 'n' && room().at.has(key(g.n))) seat(g.n, null); else draw(); },
  edit: editGuest, f: (k) => { filter = k; guestsPage(); }, fill, back: () => { if (undo.length) setNames(JSON.parse(undo.pop()), false); }, seats: () => copy(seatText()), match: (n) => { setGuests(+n); say(`Планерът вече е за ${n} гости.`); },
  gdel: () => { const id = $('g-dlg').dataset.id, g = ev.guests.find((x) => x.id === id); if (!sure('g' + id, `Натиснете пак, за да изтриете ${g.n}.`)) { $('gd-e').textContent = 'Натиснете пак, за да го изтриете от списъка.'; return; } $('g-dlg').close(); ev.guests = ev.guests.filter((x) => x !== g); save(); setNames(strip(room().names, g.n), false); undo = []; draw(); },
  tpl: (i) => { if (ev.program && !sure('tpl' + i, 'Това ще замени сегашната програма. Натиснете пак, за да продължите.')) return; load((PROGRAMS[evType()] || PROGRAMS.wedding)[i]); pview = 'edit'; programPage(); scrollTo(0, 0); },
  padd: () => { const l = ev.program.at(-1), id = uid(); ev.program.push({ id, t: l?.t || '18:00', n: '', p: '', w: [], pub: true }); save(); programPage(); document.querySelector(`[data-id="${id}"] .ti`).focus(); },
  pdel: (id) => { ev.program = ev.program.filter((x) => x.id !== id); save(); programPage(); }, shift: (m) => { for (const x of ev.program) { const v = (mins(x.t) + +m + 1440) % 1440; x.t = `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; } save(); programPage(); },
  pcopy: (id) => copy(programText(crew().find((x) => x.id === id))), pall: () => copy(programText()), cdel: (id) => { ev.crew = ev.crew.filter((x) => x.id !== id); save(); crewList(); },
  tdel: (id) => { ev.own = ev.own.filter((x) => x.id !== id); save(); tasksPage(); }, bdel: (id) => { ev.board = ev.board.filter((x) => x.id !== id); save(); boardPage(); }, pin: (i) => pin(...SUG[i]), inv: () => copy(inviteText()), close: () => document.querySelector('#mine dialog[open]')?.close(),
};
$('mine').addEventListener('click', (e) => { if (e.target.tagName === 'DIALOG') return e.target.close(); const b = e.target.closest('[data-do]'); if (!b) return; const [k, ...a] = b.dataset.do.split(':'); DO[k](...a); });
$('mine').addEventListener('submit', (e) => {
  e.preventDefault(); const id = e.target.id;
  if (id === 'g-add') { const { n, dup } = addGuests($('g-new').value); $('g-new').value = ev.draft = ''; save(); filter = 'all'; guestsPage(); $('g-msg').textContent = [n ? `Добавихме ${pl(n, 'име', 'имена')}.` : '', dup.length ? `Вече ${dup.length === 1 ? 'е' : 'са'} в списъка: ${dup.join(', ')}.` : ''].join(' ').trim() || 'Напишете поне едно име.'; }
  else if (id === 'g-form') { const g = ev.guests.find((x) => x.id === $('g-dlg').dataset.id), n = clean($('gd-n').value), t = $('gd-t').value; if (!n) return; if (ev.guests.some((x) => x !== g && key(x.n) === key(n))) { $('gd-e').textContent = 'Вече има гост с това име. Добавете например фамилия.'; return; }
    const r = room(), old = key(g.n), was = r.at.get(old), names = strip(r.names, g.n); Object.assign(g, { n, m: $('gd-m').value.trim(), st: $('gd-s').value }); save();
    if (t !== '' && g.st !== 'n') names[+t] = +t === was ? r.names[was].map((x) => key(x) === old ? n : x) : [...(names[+t] || []), n];
    setNames(names, false); undo = []; $('g-dlg').close(); draw(); }
  else if (id === 'pc-form') { const n = $('pc-n').value.trim(); if (!n) return; ev.crew.push({ id: 'c' + uid(), n, cat: $('pc-r').value, tel: '', mail: $('pc-m').value.trim() }); save(); e.target.reset(); crewList(); }
  else if (id === 't-form') { const t = $('t-new').value.trim(); if (!t) return; ev.own.push({ id: 'o' + uid(), t, m: +$('t-m').value }); save(); $('t-new').value = ''; tasksPage(); }
});
$('mine').addEventListener('input', (e) => {
  const el = e.target, d = el.dataset, li = el.closest('[data-id]');
  if (el.id === 'g-new') { ev.draft = el.value; save(); } else if (el.id === 'g-q') { query = el.value; guestsPage(); }
  else if (el.id === 'e-n') { ev.names = el.value.trim(); save(); eventPage(); } else if (el.id === 'e-p') { ev.place = el.value.trim(); save(); eventPage(); }
  else if (d.f && li) { ev.program.find((x) => x.id === li.dataset.id)[d.f] = el.value; save(); mailBtn(); }
  else if (d.mail) { const c = ev.crew.find((x) => x.id === d.mail); if (c) c.mail = el.value.trim(); else ev.mail[d.mail] = el.value.trim(); save(); mailBtn(); }
  else if (d.bn) { ev.board.find((x) => x.id === d.bn).note = el.value; save(); }
});
$('mine').addEventListener('change', (e) => {
  const el = e.target, d = el.dataset, li = el.closest('[data-id]');
  if (el.id === 'e-d') { store.date = el.value >= today() ? el.value : ''; changed(); } else if (el.id === 'e-t') patch({ event: el.value });
  else if (el.id === 'g-title') { const t = { ...room().titles }, v = el.value.trim().slice(0, 40); if (v) t[active] = v; else delete t[active]; quiet = true; patch({ tnames: t }); quiet = false; document.querySelector(`[data-do="table:${active}"] b`).textContent = v || 'Маса ' + (active + 1); }
  else if (d.r && li) { const x = ev.program.find((q) => q.id === li.dataset.id); if (d.r === 'pub') x.pub = el.checked; else x.w = Object.keys(ROLES).filter((k) => k === d.r ? el.checked : x.w.includes(k)); save(); li.querySelector('summary').textContent = (roles(x.w) || 'Кой участва') + (x.pub ? '' : ' (скрито от гостите)'); mailBtn(); }
  else if (d.t) { ev.done[d.t] = el.checked; save(); tasksPage(); document.querySelector(`[data-t="${d.t}"]`)?.focus({ preventScroll: true }); }
  else if (el.id === 'b-file') { upload([...el.files]); el.value = ''; }
});
$('mine').addEventListener('focusout', (e) => { if (e.target.dataset.f !== 't') return; const ids = () => [...$('p-list').children].map((x) => x.dataset.id).join(); const was = ids(); order(); if (was !== ev.program.map((x) => x.id).join()) setTimeout(() => { const l = $('p-list'); ev.program.forEach((x) => l.append(l.querySelector(`[data-id="${x.id}"]`) || '')); }, 400); save(); });
