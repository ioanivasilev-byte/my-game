// Пътят към Витлеем: основна логика (менюта, календар, ден, разговори, свитък, викторина).
import * as THREE from 'three';
import { Engine } from './engine.js';
import { makePerson, makeScroll, makeMarker, makeLabel, SKIN } from './models.js';
import { CALENDAR, isUnlocked } from './data/calendar.js';
import { VERSES, BOOKS } from './data/verses.js';
import { TRANSLATIONS, verseText, verseLink } from './data/translations.js';
import { buildJerusalem } from './world/jerusalem.js';
import { buildNazareth } from './world/nazareth.js';

const WORLDS = { jerusalem: buildJerusalem, nazareth: buildNazareth };
const DAYS = {
  1: () => import('./days/day01.js'), 2: () => import('./days/day02.js'), 3: () => import('./days/day03.js'),
  4: () => import('./days/day04.js'), 5: () => import('./days/day05.js')
};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ───────── Запис ─────────
const SAVE_KEY = 'ptv-save-v1';
let save = { settings: null, verses: {}, days: {}, flags: {} };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) save = Object.assign(save, s); } catch (_) {}
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };
const S = () => save.settings || { hero: 'boy', name: 'Яков', age: 'f', tr: 'syn' };

// ───────── Текст ─────────
let flags = {};
function T(x) {
  if (typeof x === 'function') x = x(flags);
  if (x && typeof x === 'object') x = x[S().age] || x.f;
  const st = S();
  return String(x || '')
    .replace(/\{name\}/g, st.name)
    .replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, a, b) => st.hero === 'girl' ? b : a);
}
function refOf(key) {
  const [b, c, v] = key.split('.');
  return `${BOOKS[b] || b} ${c}:${v}`;
}
function quoteHTML(key) {
  const link = verseLink(key, S().tr);
  const tr = TRANSLATIONS.find(t => t.id === S().tr) || TRANSLATIONS[0];
  return `<span class="q">„${esc(verseText(key, S().tr))}“<cite>${esc(refOf(key))} · ${esc(tr.title)}${link ? ` · <a href="${esc(link)}" target="_blank" rel="noopener">Отвори в Bible app</a>` : ''}</cite></span>`;
}

// ───────── Двигател ─────────
const engine = new Engine($('scene'));
let day = null;          // текущият ден (модул)
let npcs = [];           // { def, obj, marker, label, path, wp, talking, wander }
let scrolls = [];        // { def, obj, taken }
let playing = false;
let uiOpen = false;      // отворен диалог/прозорец
let focus = null;        // най-близкото нещо за разговор
let beam = null;         // светъл стълб над следващата цел
let api = null;          // това, което дните могат да правят по сценарий

function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
}

// ───────── Настройки ─────────
function openSettings(first) {
  const st = { ...S() };
  $('settings-title').textContent = first ? 'Преди да тръгнем' : 'Настройки';
  const pick = (rowId, key) => {
    for (const b of $(rowId).querySelectorAll('button')) {
      b.classList.toggle('sel', b.dataset.v === st[key]);
      b.onclick = () => {
        st[key] = b.dataset.v;
        if (key === 'hero' && ['Яков', 'Рахил', ''].includes($('hero-name').value.trim())) $('hero-name').value = st.hero === 'girl' ? 'Рахил' : 'Яков';
        pick(rowId, key);
      };
    }
  };
  pick('hero-choice', 'hero'); pick('age-choice', 'age');
  $('hero-name').value = st.name;
  const sel = $('translation');
  sel.innerHTML = TRANSLATIONS.map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('');
  sel.value = st.tr;
  const note = () => {
    const t = TRANSLATIONS.find(x => x.id === sel.value);
    $('translation-note').textContent = (t ? t.note : '') + (TRANSLATIONS.length < 2 ? ' Скоро: още преводи от YouVersion (Bible app).' : '');
  };
  sel.onchange = note; note();
  $('btn-settings-ok').onclick = () => {
    st.name = $('hero-name').value.trim() || (st.hero === 'girl' ? 'Рахил' : 'Яков');
    st.tr = sel.value;
    save.settings = st; persist();
    $('settings').classList.remove('show');
    if (first) openCalendar();
  };
  $('settings').classList.add('show');
}

// ───────── Календар ─────────
function openCalendar() {
  showScreen('calendar');
  const now = new Date();
  const done = CALENDAR.filter(e => save.days[e.n]?.done).length;
  $('cal-count').textContent = `Изминати дни: ${done} от ${CALENDAR.length}`;
  $('doors').innerHTML = CALENDAR.map(e => {
    const open = isUnlocked(e, now), isDone = save.days[e.n]?.done;
    let cls = 'door', badge = '';
    if (!open) { cls += ' locked'; badge = `Отваря се на ${e.date} декември`; }
    else if (isDone) { cls += ' done'; badge = 'Изигран ✓'; }
    else if (!e.ready) { cls += ' soon'; badge = 'Подготвя се'; }
    else badge = 'Отвори!';
    if (e.special) cls += ' special';
    return `<button class="${cls}" data-n="${e.n}" ${open && e.ready ? '' : 'aria-disabled="true"'}>
      <span class="d-num">${e.date}</span>
      <span class="d-title">${open ? esc(e.title) : '…'}</span>
      <span class="d-date">${esc(e.place)}</span>
      <span class="d-badge">${badge}</span></button>`;
  }).join('');
  for (const b of $('doors').querySelectorAll('.door')) b.onclick = () => {
    const e = CALENDAR.find(x => x.n === +b.dataset.n);
    if (!isUnlocked(e)) return toast(`Тази вратичка се отваря на ${e.date} декември.`);
    if (!e.ready) return toast('Този ден още се подготвя. Скоро!');
    startDay(e.n);
  };
}

// ───────── Ден ─────────
const WANDER_LINES = [
  'Шалом! Мир на теб!', 'Цените на пазара пак се вдигнаха…', 'Видя ли новите порти на Храма? Ирод не жали злато.',
  'Бързам за молитва в Храма. Мир на теб!', 'Казват, че в Галилея пак имало размирици.', 'Откъде си? По дрехите ти личи, че си от път.',
  'Внимавай с римските войници. Не обичат да ги закачат.', 'Хубав ден! Дано Бог ни прати дъжд за нивите.'
];
const ROBES = ['#8a6a45', '#a8432f', '#2f6f8f', '#6f8a3a', '#7a4a7e', '#b5652a', '#c9b48a', '#5a6b8a'];

function addNPC(def, scene) {
  const obj = makePerson(def.look);
  obj.position.set(def.x, 0, def.z);
  obj.rotation.y = def.yaw || 0;
  scene.add(obj);
  const n = { def, obj, wp: 0, homeYaw: def.yaw || 0 };
  if (def.name) {
    n.label = makeLabel(def.name.split(',')[0]);
    n.label.position.set(0, obj.userData.height / obj.scale.y + 0.35, 0);
    n.label.visible = false;
    obj.add(n.label);
  }
  if (def.marker) {
    n.marker = makeMarker();
    n.marker.position.set(0, obj.userData.height / obj.scale.y + 0.75, 0);
    obj.add(n.marker);
  }
  npcs.push(n);
  if ((!def.wander || def.solid) && def.path == null && !def.mobile) engine.addCollider(def.x, def.z, 0.7, 0.7);
  return n;
}

async function startDay(n) {
  showScreen(null);
  $('boot').classList.add('show'); $('boot-msg').textContent = 'Пътуваме…';
  const mod = (await DAYS[n]()).default;
  day = mod;
  if (save.days[n]?.done) save.flags[n] = {};
  flags = save.flags[n] = save.flags[n] || {};
  engine.clearWorld();
  npcs = []; scrolls = [];
  const world = WORLDS[mod.world](engine, mod.worldOpts || {});
  const lines = world.lines || WANDER_LINES;
  // жители, които се разхождат
  const r = Math.random;
  (mod.wanderers === false ? [] : world.paths).forEach((p, i) => {
    for (let k = 0; k < 2; k++) {
      const kind = r() < 0.45 ? 'woman' : r() < 0.85 ? 'man' : 'child';
      const wp = Math.floor(r() * p.length);
      const def = {
        wander: true, path: i, x: p[wp][0], z: p[wp][1],
        name: kind === 'woman' ? 'Жителка на града' : kind === 'child' ? 'Дете от града' : 'Жител на града',
        look: { kind, beard: kind === 'man' && r() < 0.7, robe: ROBES[Math.floor(r() * ROBES.length)], robe2: ROBES[Math.floor(r() * ROBES.length)], skin: SKIN[Math.floor(r() * SKIN.length)] },
        line: lines[Math.floor(r() * lines.length)]
      };
      const nn = addNPC(def, engine.scene); nn.wp = wp; nn.path = p;
    }
  });
  for (const d of mod.npcs) {
    const nn = addNPC(d, engine.scene);
    if (d.path != null) { nn.path = world.paths[d.path]; nn.wp = 0; }
  }
  for (const s of mod.scrolls || []) {
    const o = makeScroll(); o.position.set(s.x, 1.1, s.z); engine.scene.add(o);
    scrolls.push({ def: s, obj: o, taken: !!flags['got_' + s.verse] });
    o.visible = !flags['got_' + s.verse];
  }
  beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 60, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd04a', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 30; beam.visible = false;
  engine.scene.add(beam);
  api = makeApi(world);
  if (mod.setup) mod.setup(api);
  const sp = mod.spawn || world.spawn;
  engine.setPlayer(sp.x, sp.z, sp.yaw);
  $('day-title').textContent = mod.title;
  $('boot').classList.remove('show');
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !engine.touch);
  playing = true;
  updateObjectives();
  if (!flags.introSeen) runSequence(mod.intro, () => { flags.introSeen = true; persist(); });
  else resumePlay();
}

function resumePlay() {
  uiOpen = false;
  engine.enabled = true;
  if (!engine.touch && !engine.locked) $('click-hint').classList.remove('hidden');
}
function pausePlay() {
  uiOpen = true;
  engine.enabled = false;
  engine.releaseLock();
  $('click-hint').classList.add('hidden');
  $('prompt').classList.add('hidden');
}
engine.onLockChange = locked => {
  if (locked) $('click-hint').classList.add('hidden');
  else if (playing && !uiOpen && !engine.touch) $('click-hint').classList.remove('hidden');
};

function updateObjectives() {
  if (!day) return;
  const items = day.objectives.filter(o => !o.show || o.show(flags));
  $('obj-list').innerHTML = items.map(o => `<li class="${o.done(flags) ? 'done' : ''}">${esc(T(o.text))}</li>`).join('');
  for (const n of npcs) {
    if (n.def.hidden) n.obj.visible = !n.def.hidden(flags);
    if (n.marker) n.marker.visible = n.obj.visible && !!n.def.marker(flags);
  }
  // светъл стълб над първата незавършена цел, която има място
  if (beam) {
    const goal = items.find(o => !o.done(flags) && o.at);
    const at = goal && (typeof goal.at === 'function' ? goal.at(flags) : goal.at);
    beam.visible = !!at;
    if (at) beam.position.set(at[0], 30, at[1]);
  }
}

// Действия, които сценариите на дните могат да използват.
function makeApi(world) {
  const byId = id => npcs.find(n => n.def.id === id);
  return {
    THREE, engine, world, scene: engine.scene,
    get flags() { return flags; },
    set(k, v = true) { flags[k] = v; updateObjectives(); persist(); },
    npc: byId,
    place(id, x, z, yaw) { const n = byId(id); if (!n) return; n.obj.position.set(x, 0, z); if (yaw != null) n.obj.rotation.y = yaw; n.script = null; },
    moveNPC(id, pts, cb, speed = 1.3) { const n = byId(id); if (!n) return; n.script = { pts, i: 0, cb, speed }; },
    addNPC(def) { const n = addNPC(def, engine.scene); updateObjectives(); return n; },
    say(list, cb) { runSequence(list, cb); },
    toast, update: updateObjectives,
    playerNear(x, z, r) { const p = engine.player; return Math.hypot(p.x - x, p.z - z) < r; }
  };
}

let toastT = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3200);
}

function giveVerse(key) {
  if (save.verses[key]) return;
  save.verses[key] = true; persist();
  toast(`Нов стих в свитъка: ${refOf(key)}`);
}

// ───────── Разговори ─────────
let dlgDone = null;
function renderLine(name, html, choices) {
  $('dialog').classList.remove('hidden');
  $('dlg-name').textContent = name;
  $('dlg-text').innerHTML = html;
  const box = $('dlg-choices');
  box.innerHTML = '';
  choices.forEach((c, i) => {
    const b = document.createElement('button');
    b.textContent = `${i + 1}. ${c.label}`;
    b.onclick = c.fn;
    box.appendChild(b);
  });
  box.querySelector('button')?.focus({ preventScroll: true });
}
function closeDialog() {
  $('dialog').classList.add('hidden');
  updateObjectives(); persist();
  const cb = dlgDone; dlgDone = null;
  for (const n of npcs) if (n.talking) { n.talking = false; }
  if (cb) cb(); else resumePlay();
}

function lineHTML(node) {
  let h = esc(T(node.say));
  if (node.style === 'write') h = `<span class="write">${h}</span>`;
  else if (node.style === 'narr') h = `<span class="narr">${h}</span>`;
  if (node.quote) { h += quoteHTML(node.quote); if (!node.noGive) giveVerse(node.quote); }
  return h;
}

function runSequence(list, done) {
  pausePlay();
  let i = 0;
  const step = () => {
    if (i >= list.length) { dlgDone = null; $('dialog').classList.add('hidden'); updateObjectives(); persist(); resumePlay(); done && done(); return; }
    const node = list[i++];
    if (node.set) flags[node.set] = true;
    renderLine(node.name || 'Разказвач', lineHTML(node), [{ label: i < list.length ? 'Продължи' : (node.last || 'Да тръгваме!'), fn: step }]);
  };
  step();
}

function talkTo(n) {
  pausePlay();
  n.talking = true;
  // обръща се към играча
  const p = engine.player;
  n.obj.rotation.y = Math.atan2(p.x - n.obj.position.x, p.z - n.obj.position.z);
  if (!n.def.nodes) {
    renderLine(n.def.name, esc(T(n.def.line)), [{ label: T(n.def.reply || 'Мир и на теб!'), fn: closeDialog }]);
    if (n.def.onTalk) n.def.onTalk(api);
    return;
  }
  const show = id => {
    const node = n.def.nodes[id];
    if (node.set) flags[node.set] = true;
    if (node.do) node.do(api);
    const html = lineHTML(node);
    updateObjectives();
    const ch = (node.choices || []).filter(c => !c.if || c.if(flags)).map(c => ({
      label: T(c.t),
      fn: () => {
        if (c.set) flags[c.set] = true;
        if (c.do) c.do(api);
        if (c.action === 'finish') { flags.finished = true; persist(); $('dialog').classList.add('hidden'); n.talking = false; return startQuiz(); }
        if (c.go) show(c.go); else closeDialog();
      }
    }));
    if (!ch.length) ch.push({ label: node.next ? 'Продължи' : T(node.bye || 'Довиждане'), fn: () => node.next ? show(node.next) : closeDialog() });
    renderLine(node.name || n.def.name, html, ch);
  };
  show(n.def.start(flags));
}

// ───────── Свитъци ─────────
function showVerseCard(key, kicker, onOk) {
  pausePlay();
  const v = VERSES[key];
  $('v-kicker').textContent = kicker;
  $('v-text').textContent = `„${verseText(key, S().tr)}“`;
  $('v-ref').textContent = refOf(key);
  $('v-explain').textContent = T(v.explain);
  $('verse').classList.remove('hidden');
  $('btn-verse-ok').focus({ preventScroll: true });
  $('btn-verse-ok').onclick = () => { $('verse').classList.add('hidden'); onOk && onOk(); resumePlay(); };
}

function pickScroll(s) {
  s.taken = true; s.obj.visible = false;
  flags['got_' + s.def.verse] = true;
  flags.scrolls = (flags.scrolls || 0) + 1;
  showVerseCard(s.def.verse, 'Намери изгубен свитък!', () => { giveVerse(s.def.verse); updateObjectives(); });
}

function openBook() {
  const was = uiOpen;
  if (playing) pausePlay();
  const keys = Object.keys(VERSES);
  const got = keys.filter(k => save.verses[k]).length;
  $('book-count').textContent = `Събрани стихове: ${got} от ${keys.length}. Скритите стихове се намират из градовете.`;
  const byDay = {};
  for (const k of keys) (byDay[VERSES[k].day] = byDay[VERSES[k].day] || []).push(k);
  $('book-list').innerHTML = Object.entries(byDay).map(([d, ks]) => {
    const e = CALENDAR.find(x => x.n === +d);
    return `<div class="book-day">${e.date} декември · ${esc(e.title)}</div>` + ks.map(k => save.verses[k]
      ? `<div class="book-item"><blockquote>„${esc(verseText(k, S().tr))}“</blockquote><div class="v-ref">${esc(refOf(k))}</div><p class="note">${esc(T(VERSES[k].explain))}</p></div>`
      : `<div class="book-item missing"><div class="v-ref">${VERSES[k].hidden ? 'Скрит свитък' : 'Още не е открит'}</div><p class="note">Продължи пътя, за да го откриеш.</p></div>`).join('');
  }).join('');
  $('book').classList.remove('hidden');
  $('btn-book-close').focus({ preventScroll: true });
  $('btn-book-close').onclick = () => { $('book').classList.add('hidden'); if (playing && !was) resumePlay(); else if (playing) uiOpen = was; };
}

// ───────── Викторина ─────────
function startQuiz() {
  pausePlay();
  const qs = day.quiz;
  let i = 0, score = 0;
  const show = () => {
    const q = qs[i];
    $('quiz-step').textContent = `Въпрос ${i + 1} от ${qs.length}`;
    $('quiz-q').textContent = q.q;
    $('quiz-fb').textContent = '';
    $('btn-quiz-next').classList.add('hidden');
    $('quiz-a').innerHTML = '';
    q.a.forEach((a, j) => {
      const b = document.createElement('button');
      b.textContent = a;
      b.onclick = () => {
        if ($('quiz-a').dataset.answered) return;
        $('quiz-a').dataset.answered = '1';
        const right = j === q.ok;
        if (right) score++;
        b.classList.add(right ? 'right' : 'wrong');
        $('quiz-a').children[q.ok].classList.add('right');
        $('quiz-fb').textContent = (right ? 'Браво! ' : 'Не съвсем. ') + q.why;
        $('btn-quiz-next').classList.remove('hidden');
        $('btn-quiz-next').focus({ preventScroll: true });
      };
      $('quiz-a').appendChild(b);
    });
    delete $('quiz-a').dataset.answered;
  };
  $('btn-quiz-next').onclick = () => { i++; if (i < qs.length) show(); else endDay(score, qs.length); };
  $('quiz').classList.remove('hidden');
  show();
}

function endDay(score, total) {
  $('quiz').classList.add('hidden');
  save.days[day.n] = { done: true, score: Math.max(score, save.days[day.n]?.score || 0) };
  persist();
  updateObjectives();
  $('pause-title').textContent = `${T('Браво, {name}!')} Ден ${day.n} е изминат`;
  $('pause-text').textContent = `Отговори правилно на ${score} от ${total} въпроса. ${day.next || ''}. Можеш да продължиш да се разхождаш или да се върнеш към календара.`;
  $('btn-resume').textContent = 'Остани в града';
  $('pause').classList.remove('hidden');
}

function openPause() {
  if (!playing || !$('dialog').classList.contains('hidden')) return;
  pausePlay();
  $('pause-title').textContent = 'Пауза';
  $('pause-text').textContent = T('Почини си, {name}. Пътят те очаква.');
  $('btn-resume').textContent = 'Продължи';
  $('pause').classList.remove('hidden');
}
$('btn-resume').onclick = () => { $('pause').classList.add('hidden'); resumePlay(); };
$('btn-to-cal').onclick = () => { $('pause').classList.add('hidden'); leaveDay(); };
function leaveDay() {
  playing = false; engine.enabled = false; engine.releaseLock(); persist();
  $('hud').classList.add('hidden');
  openCalendar();
}

// ───────── Всеки кадър ─────────
const fwd = new THREE.Vector3();
engine.start((dt, t) => {
  if (!playing) return;
  const p = engine.player;
  if (day.update) day.update(api, dt, t);
  for (const z of day.zones || []) {
    if (flags['zone_' + z.id] || uiOpen || (z.when && !z.when(flags))) continue;
    if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) { flags['zone_' + z.id] = true; persist(); z.enter(api); }
  }
  if (beam && beam.visible) {
    // стълбът изчезва, когато играчът е стигнал до него
    const near = Math.hypot(p.x - beam.position.x, p.z - beam.position.z) < 3.5;
    beam.material.opacity = near ? 0 : 0.16 + Math.sin(t * 2) * 0.06;
  }
  for (const n of npcs) {
    const o = n.obj;
    if (!o.visible) { if (n.label) n.label.visible = false; continue; }
    if (n.script && !n.talking) {
      const s = n.script, [tx, tz] = s.pts[s.i];
      const dx = tx - o.position.x, dz = tz - o.position.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { s.i++; if (s.i >= s.pts.length) { n.script = null; s.cb && s.cb(api); } }
      else {
        const sp = Math.min(d, s.speed * dt);
        o.position.x += dx / d * sp; o.position.z += dz / d * sp;
        o.rotation.y = Math.atan2(dx, dz);
        o.position.y = Math.abs(Math.sin(t * 7)) * 0.04;
      }
    }
    if (n.marker && n.marker.visible) { n.marker.position.y = o.userData.height / o.scale.y + 0.75 + Math.sin(t * 3) * 0.08; n.marker.rotation.y = t * 2; }
    const dpl = Math.hypot(p.x - o.position.x, p.z - o.position.z);
    if (n.label) n.label.visible = dpl > 2.2 && dpl < 9;
    if (n.path && !n.talking && !n.script) {
      const [tx, tz] = n.path[n.wp];
      const dx = tx - o.position.x, dz = tz - o.position.z, d = Math.hypot(dx, dz);
      if (d < 0.4) n.wp = (n.wp + 1) % n.path.length;
      else if (dpl > 1.4) {
        const sp = (n.def.look.kind === 'child' ? 1.6 : 1.15) * dt;
        o.position.x += dx / d * sp; o.position.z += dz / d * sp;
        const target = Math.atan2(dx, dz);
        let da = target - o.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
        o.rotation.y += da * Math.min(1, dt * 6);
        o.position.y = Math.abs(Math.sin(t * 7 + n.wp)) * 0.04;
      }
    }
  }
  for (const s of scrolls) if (!s.taken) { s.obj.rotation.y = t * 1.5; s.obj.position.y = 1.1 + Math.sin(t * 2) * 0.12; }

  // какво има пред играча
  focus = null;
  if (!uiOpen) {
    engine.camera.getWorldDirection(fwd);
    let best = 3.2;
    const check = (x, z, what) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > best) return;
      const dot = (dx * fwd.x + dz * fwd.z) / (d * Math.hypot(fwd.x, fwd.z) || 1);
      if (dot > 0.55 || d < 1.2) { best = d; focus = what; }
    };
    for (const n of npcs) if (n.obj.visible && !n.def.mute) check(n.obj.position.x, n.obj.position.z, n);
    for (const s of scrolls) if (!s.taken) check(s.obj.position.x, s.obj.position.z, s);
  }
  const pr = $('prompt');
  if (focus && !uiOpen) {
    const isScroll = !!focus.def.verse;
    pr.innerHTML = (engine.touch ? '' : '<kbd>E</kbd> ') + (isScroll ? 'Вземи свитъка' : 'Говори с ' + esc(focus.def.name.split(',')[0]));
    pr.classList.remove('hidden');
    $('btn-act').textContent = isScroll ? 'Вземи' : 'Говори';
  } else pr.classList.add('hidden');
  $('btn-act').classList.toggle('hidden', !focus || uiOpen);
});

function act() {
  if (!focus || uiOpen || !playing) return;
  if (focus.def.verse) pickScroll(focus); else talkTo(focus);
}

// ───────── Клавиши и бутони ─────────
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (!$('dialog').classList.contains('hidden')) {
    const btns = $('dlg-choices').querySelectorAll('button');
    const k = parseInt(e.key, 10);
    if (k >= 1 && k <= btns.length) { e.preventDefault(); btns[k - 1].click(); }
    return;
  }
  if (!playing) return;
  if (e.code === 'KeyE') act();
  else if (e.code === 'KeyQ') { if ($('book').classList.contains('hidden')) { if (!uiOpen) openBook(); } else $('btn-book-close').click(); }
  else if (e.code === 'KeyP' || (e.code === 'Escape' && !engine.locked && !uiOpen)) openPause();
});
$('btn-act').onclick = act;
$('btn-book').onclick = () => openBook();
$('btn-pause').onclick = openPause;
$('btn-calendar').onclick = openCalendar;
$('btn-settings').onclick = () => openSettings(false);
$('btn-book-menu').onclick = () => openBook();
$('btn-cal-back').onclick = () => showScreen('menu');

// за проверка от конзолата
window.ptv = { engine, THREE, flags: () => flags, get day() { return day; }, get npcs() { return npcs; }, get api() { return api; } };

// ───────── Старт ─────────
$('boot').classList.remove('show');
if (!save.settings) { showScreen('menu'); openSettings(true); }
else showScreen('menu');
