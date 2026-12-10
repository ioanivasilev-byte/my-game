// Пътят: животът на Исус. Основна логика (менюта, глави, разговори, филмови сцени, свитък, викторина).
import * as THREE from 'three';
import { Engine } from './engine.js';
import { loadAssets } from './assets.js';
import { makePerson, makeScroll, makeMarker, makeLabel, makeItem, SKIN } from './models.js';
import { FACTS } from './data/facts.js';
import { expandLife } from './life.js';
import LIFE_JERUSALEM from './life/jerusalem.js';
import LIFE_NAZARETH from './life/nazareth.js';
import { CHAPTERS, PARTS, isUnlocked } from './data/chapters.js';
import { Cine } from './cine.js';
import { animatePerson } from './anim.js';
import { Activity } from './activity.js';
import { ACTIVITIES } from './activities.js';
import { LOCAL, localKey, whereAt } from './data/places.js';
import { wellSpot } from './world/common.js';
import { mapSVG, placeChapters, placeName, badgesHTML, newBadges } from './map.js';
import { music, ambience, sfx, speak, speakSoft, stopSpeak, hasVoice, voiceInfo, setOptions, listVoices, recVoiceReady, preloadVoice } from './audio.js';
import { karaoke } from './karaoke.js';
import { VERSES, BOOKS } from './data/verses.js';
import { TRANSLATIONS, verseText, verseLink } from './data/translations.js';
import { buildJerusalem } from './world/jerusalem.js';
import { buildNazareth } from './world/nazareth.js';
import { buildBethlehem } from './world/bethlehem.js';
import { buildJordan } from './world/jordan.js';
import { buildGalilee, GAL } from './world/galilee.js';
import { buildJudea, JUD } from './world/judea.js';

const WORLDS = { jerusalem: buildJerusalem, nazareth: buildNazareth, bethlehem: buildBethlehem, jordan: buildJordan, galilee: buildGalilee, judea: buildJudea };
const LIFE = { jerusalem: LIFE_JERUSALEM, nazareth: LIFE_NAZARETH };
const DAYS = {
  0: () => import('./chapters/ch00.js'), 1: () => import('./chapters/ch01.js'), 2: () => import('./chapters/ch02.js'),
  3: () => import('./chapters/ch03.js'), 4: () => import('./chapters/ch04.js'), 5: () => import('./chapters/ch05.js'),
  6: () => import('./chapters/ch06.js'), 7: () => import('./chapters/ch07.js'), 8: () => import('./chapters/ch08.js'),
  9: () => import('./chapters/ch09.js'), 10: () => import('./chapters/ch10.js'), 11: () => import('./chapters/ch11.js'),
  12: () => import('./chapters/ch12.js'), 13: () => import('./chapters/ch13.js'), 14: () => import('./chapters/ch14.js'),
  15: () => import('./chapters/ch15.js'), 16: () => import('./chapters/ch16.js'), 17: () => import('./chapters/ch17.js'),
  18: () => import('./chapters/ch18.js'), 19: () => import('./chapters/ch19.js'), 20: () => import('./chapters/ch20.js'),
  21: () => import('./chapters/ch21.js'), 22: () => import('./chapters/ch22.js'), 23: () => import('./chapters/ch23.js'),
  24: () => import('./chapters/ch24.js'), 25: () => import('./chapters/ch25.js'), 26: () => import('./chapters/ch26.js')
};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ───────── Запис ─────────
const SAVE_KEY = 'put-save-v1';
let save = { settings: null, verses: {}, days: {}, flags: {}, deeds: 0, facts: {}, paid: {} };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) save = Object.assign(save, s); } catch (_) {}
// настройките от старата версия (Пътят към Витлеем) се запазват
try { if (!save.settings) { const o = JSON.parse(localStorage.getItem('ptv-save-v1')); if (o && o.settings) save.settings = { age: o.settings.age, tr: o.settings.tr }; } } catch (_) {}
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };
const S = () => save.settings || { age: 'f', tr: 'syn' };
const SND = () => {
  const o = Object.assign({ music: true, voice: true, dvoice: true, narrV: 'rec', maleV: 'rec', femV: 'auto', rate: 1, vVol: 1, mVol: 1, sVol: 1 }, S().snd || {});
  // по-старите записи нямат записания глас: той става избор по подразбиране веднъж
  if (!o.recV) { if (o.narrV === 'auto') o.narrV = 'rec'; if (o.maleV === 'auto') o.maleV = 'rec'; o.recV = 1; }
  return o;
};
const VIEW = () => Object.assign({ text: 'm', gfx: matchMedia('(pointer:coarse)').matches ? 'mid' : 'high', bright: 1, contrast: 1.08, sens: 1, invert: false, kara: true, bob: true, hints: true }, S().view || {});
const PACE = () => S().pace || 'all';
setOptions(SND());
// прилага настройките за изглед и управление
function applyView() {
  const v = VIEW(), root = document.documentElement;
  root.classList.toggle('txt-l', v.text === 'l'); root.classList.toggle('txt-xl', v.text === 'xl');
  root.classList.toggle('no-kara', !v.kara);
  root.classList.toggle('no-hints', !v.hints);
  $('scene').style.filter = `brightness(${v.bright}) contrast(${v.contrast}) saturate(1.06)`;
  Object.assign(engine.opt, { sens: +v.sens, invert: !!v.invert, bob: !!v.bob });
  engine.applyGfx(v.gfx);
}

// ───────── Текст ─────────
let flags = {};
function T(x) {
  if (typeof x === 'function') x = x(flags);
  if (x && typeof x === 'object') x = x[S().age] || x.f;
  const st = S();
  return String(x || '')
    .replace(/\{name\}/g, 'Исус')
    .replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, a) => a);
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
applyView();
engine.onStep = () => sfx('step', 0.5);
const cine = new Cine(engine);
const activity = new Activity(engine);
let day = null;          // текущият ден (модул)
let npcs = [];           // { def, obj, marker, label, path, wp, talking, wander }
let scrolls = [];        // { def, obj, taken }
let playing = false;
let uiOpen = false;      // отворен диалог/прозорец
let focus = null;        // най-близкото нещо за разговор
let beam = null;         // светъл стълб над следващата цел
let waypoint = null;     // място, отбелязано от играча на картата {x, z, name}
let api = null;          // това, което дните могат да правят по сценарий
let spots = [];          // предмети и места за задачите в града
let life = null;         // животът в града за текущото място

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
      b.onclick = () => { st[key] = b.dataset.v; pick(rowId, key); };
    }
  };
  pick('age-choice', 'age');
  st.snd = SND(); st.view = VIEW(); st.pace = PACE();
  for (const b of $('pace-choice').querySelectorAll('button')) {
    const up = () => { for (const x of $('pace-choice').querySelectorAll('button')) x.classList.toggle('sel', x.dataset.v === st.pace); };
    b.onclick = () => { st.pace = b.dataset.v; up(); }; up();
  }
  st.unlock = st.unlock || 'all';
  for (const b of $('unlock-choice').querySelectorAll('button')) {
    const up = () => { for (const x of $('unlock-choice').querySelectorAll('button')) x.classList.toggle('sel', x.dataset.v === st.unlock); };
    b.onclick = () => { st.unlock = b.dataset.v; up(); }; up();
  }
  // гласове
  const fillVoices = () => {
    const vs = listVoices();
    const opt = (sel, cur, auto, recOk) => { $(sel).innerHTML = (recOk ? '<option value="rec">Записан мъжки глас (в играта)</option>' : '') + `<option value="auto">${auto}</option>` + vs.map(v => `<option value="${esc(v.id)}">${esc(v.name)} · ${esc(v.lang)}${v.g === 'm' ? ' · мъжки' : v.g === 'f' ? ' · женски' : ''}</option>`).join(''); $(sel).value = (recOk && cur === 'rec') || vs.some(v => v.id === cur) ? cur : recOk ? 'rec' : 'auto'; };
    opt('v-narr', st.snd.narrV, 'Глас на устройството (мъжки, ако има)', true);
    opt('v-male', st.snd.maleV, 'Глас на устройството (мъжки, ако има)', true);
    opt('v-fem', st.snd.femV, 'Глас на устройството (женски, ако има)');
  };
  fillVoices(); setTimeout(fillVoices, 900); setTimeout(fillVoices, 2500);
  const readSnd = () => Object.assign(st.snd, { narrV: $('v-narr').value, maleV: $('v-male').value, femV: $('v-fem').value, rate: +$('s-rate').value, vVol: +$('s-vvol').value, mVol: +$('s-mvol').value, sVol: +$('s-svol').value });
  $('s-rate').value = st.snd.rate; $('s-vvol').value = st.snd.vVol; $('s-mvol').value = st.snd.mVol; $('s-svol').value = st.snd.sVol;
  for (const b of document.querySelectorAll('.vtest')) b.onclick = () => {
    setOptions(readSnd());
    const t = { narr: 'Много отдавна, в малкото село Назарет, живеело едно момче.', man: 'Шалом, приятелю! Добре дошъл в Галилея.', woman: 'Добро утро, сине! Ела да кажем молитвата.' }[b.dataset.r];
    speak(t, b.dataset.r, null, true);
  };
  for (const id of ['s-mvol', 's-svol', 's-vvol']) $(id).oninput = () => setOptions(readSnd());
  // изглед
  const V = st.view;
  $('s-text').value = V.text; $('s-gfx').value = V.gfx; $('s-bright').value = V.bright; $('s-contrast').value = V.contrast; $('s-sens').value = V.sens;
  $('s-invert').checked = !!V.invert; $('s-kara').checked = !!V.kara; $('s-bob').checked = !!V.bob; $('s-hints').checked = !!V.hints;
  const readView = () => Object.assign(st.view, { text: $('s-text').value, gfx: $('s-gfx').value, bright: +$('s-bright').value, contrast: +$('s-contrast').value, sens: +$('s-sens').value, invert: $('s-invert').checked, kara: $('s-kara').checked, bob: $('s-bob').checked, hints: $('s-hints').checked });
  for (const id of ['s-text', 's-bright', 's-contrast']) $(id).oninput = () => { const old = save.settings; save.settings = { ...S(), view: readView() }; applyView(); save.settings = old; };
  const sndUI = () => {
    for (const b of $('snd-choice').querySelectorAll('button')) {
      const on = !!st.snd[b.dataset.k];
      b.classList.toggle('sel', on); b.querySelector('small').textContent = on ? 'Включено' : 'Изключено';
      b.onclick = () => { st.snd[b.dataset.k] = !st.snd[b.dataset.k]; sndUI(); };
    }
  };
  sndUI();
  const vn = () => { const v = voiceInfo(); $('voice-note').textContent = (recVoiceReady() ? 'Разказвачът, Исус и мъжете говорят със записан мъжки глас, вграден в играта (Meta MMS-TTS, лиценз CC BY-NC 4.0). Жените и децата говорят с гласа на устройството. ' : '') + (v && v.native ? `Всичко се чете на глас с българския глас на устройството (${v.name}).` : v ? `На устройството няма български глас. Временно се използва близък глас (${v.lang}). За най-добър звук добавете български глас от настройките на устройството: Език и въвеждане → Синтез на реч.` : 'На това устройство няма глас за четене. Текстът се показва без глас. Добавете български глас от настройките на устройството: Език и въвеждане → Синтез на реч.'); };
  vn(); setTimeout(vn, 800);
  const sel = $('translation');
  sel.innerHTML = TRANSLATIONS.map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('');
  sel.value = st.tr;
  const note = () => {
    const t = TRANSLATIONS.find(x => x.id === sel.value);
    $('translation-note').textContent = (t ? t.note : '') + (TRANSLATIONS.length < 2 ? ' Скоро: още преводи от YouVersion (Bible app).' : '');
  };
  sel.onchange = note; note();
  $('btn-settings-ok').onclick = () => {
    st.tr = sel.value;
    readSnd(); readView();
    setOptions(st.snd);
    save.settings = st; persist();
    applyView();
    if (playing) { updateObjectives(); if (PACE() === 'main') autoSkip(); }
    $('settings').classList.remove('show');
    if (first) openCalendar();
  };
  $('settings').classList.add('show');
}

// ───────── Главите ─────────
function openCalendar() {
  showScreen('calendar');
  const done = CHAPTERS.filter(e => save.days[e.n]?.done).length;
  $('cal-count').textContent = `Завършени глави: ${done} от ${CHAPTERS.length}`;
  $('doors').innerHTML = PARTS.map(pt => `<div class="part-head">${esc(pt.title)}</div>` + CHAPTERS.filter(e => e.part === pt.id).map(e => {
    const open = isUnlocked(e, save.days, (S().unlock || 'all') === 'all'), isDone = save.days[e.n]?.done;
    let cls = 'door', badge = '';
    if (!e.ready) { cls += ' soon'; badge = 'Подготвя се'; }
    else if (!open) { cls += ' locked'; badge = 'Завърши предишната глава'; }
    else if (isDone) { cls += ' done'; badge = 'Завършена ✓'; }
    else badge = e.film ? 'Гледай!' : 'Играй!';
    if (e.film) cls += ' film';
    return `<button class="${cls}" data-n="${e.n}" ${open && e.ready ? '' : 'aria-disabled="true"'}>
      <span class="d-num">${e.n === 0 ? '★' : e.n}</span>
      <span class="d-title">${esc(e.title)}</span>
      <span class="d-date">${esc(e.place)}</span>
      <span class="d-ref">${esc(e.ref)}</span>
      <span class="d-badge">${badge}</span></button>`;
  }).join('')).join('');
  for (const b of $('doors').querySelectorAll('.door')) b.onclick = () => {
    const e = CHAPTERS.find(x => x.n === +b.dataset.n);
    if (!e.ready) return toast('Тази глава още се подготвя. Скоро!');
    if (!isUnlocked(e, save.days, (S().unlock || 'all') === 'all')) return toast('Първо завърши предишната глава.');
    startDay(e.n);
  };
}

// ───────── Свободна разходка: място без задачи ─────────
const FREE = {
  nazareth: { name: 'Назарет', world: 'nazareth' }, jerusalem: { name: 'Йерусалим', world: 'jerusalem' },
  bethlehem: { name: 'Витлеем', world: 'bethlehem' }, jordan: { name: 'Река Йордан и пустинята', world: 'jordan' },
  galilee: { name: 'Галилейското море и Капернаум', world: 'galilee' }, cana: { name: 'Кана', world: 'judea', o: { place: 'cana' } },
  sychar: { name: 'Сихар в Самария', world: 'judea', o: { place: 'sychar' } }, jericho: { name: 'Йерихон', world: 'judea', o: { place: 'jericho' } },
  bethany: { name: 'Витания', world: 'judea', o: { place: 'bethany' } }, tabor: { name: 'Планината Тавор', world: 'judea', o: { place: 'tabor', time: 'evening' } }
};
const PLACE_FREE = { nazareth: 'nazareth', jerusalem: 'jerusalem', bethlehem: 'bethlehem', jordan: 'jordan', wilderness: 'jordan', capernaum: 'galilee', sea: 'galilee', mount: 'galilee', bethsaida: 'galilee', cana: 'cana', sychar: 'sychar', jericho: 'jericho', bethany: 'bethany', tabor: 'tabor' };
// действия по желание при разходката: [x, z, надпис, действие, настройки, съобщение]
const FREE_ACTS = {
  galilee: [[GAL.fire[0], GAL.fire[1] + 1.4, 'Запали огън на брега', 'fire', { y: 0.2, yaw: 0 }, 'Огънят пука. Рибарите идват да се стоплят.'],
    [GAL.nets[0], GAL.nets[1] + 1.4, 'Изпери и хвърли мрежата', 'net', { y: 0.6, yaw: 0 }, 'Хубав улов! Рибарите се смеят.']],
  nazareth: [[0, 30 + 2.2, 'Извади вода от кладенеца', 'well', {}, 'Водата е студена и бистра.']],
  judea: [[JUD.well[0], JUD.well[1] + 2.2, 'Извади вода от кладенеца', 'well', { y: 0.9, yaw: 0 }, 'Водата е студена и бистра.']]
};
function freeMod(key) {
  const f = FREE[key.slice(5)];
  return {
    n: key, world: f.world, worldOpts: f.o || {}, title: 'Разходка · ' + f.name, eye: 1.68, free: true,
    objectives: [{ text: 'Разгледай свободно: говори с хората и помагай. Изход: пауза → Към главите.', done: () => false }],
    npcs: [], quiz: [],
    spots: (f.o?.place === 'tabor' ? [] : FREE_ACTS[f.world] || []).map(([x, z, label, name, o, msg]) => ({ x, z, model: 'none', label,
      act: api => api.activity(name, name === 'well' && api.world.refs && api.world.refs.well ? wellSpot(api.world.refs.well, 0) : { at: [x, z - 0.8], ...o }, () => { api.toast(msg); sfx('chime'); }) })),
    setup(api) { api.flags.introSeen = true; }
  };
}

// ───────── Карта и значки ─────────
function openMap() {
  showScreen('map');
  const done = CHAPTERS.filter(e => save.days[e.n]?.done).length;
  $('map-count').textContent = `Извървени глави: ${done} от ${CHAPTERS.length}`;
  $('map-svg').innerHTML = mapSVG(save.days, CHAPTERS);
  $('badges').innerHTML = badgesHTML(save);
  const pick = g => {
    for (const x of $('map-svg').querySelectorAll('.mp')) x.classList.toggle('sel', x === g);
    const k = g.dataset.place, list = placeChapters(k, CHAPTERS);
    $('map-place').innerHTML = `<h4>${esc(placeName(k))}</h4>` + (PLACE_FREE[k] ? `<button class="mp-ch mp-free" data-free="${PLACE_FREE[k]}"><b>🚶</b><span>Свободна разходка<br><small>Без задачи: разгледай мястото и хората</small></span></button>` : '') + (list.length ? list.map(c => `<button class="mp-ch ${save.days[c.n]?.done ? 'done' : ''}" data-n="${c.n}"><b>${c.n === 0 ? '★' : c.n}</b><span>${esc(c.title)}<br><small>${esc(c.ref)}</small></span></button>`).join('') : '<p class="muted">Тук няма глава.</p>');
    const fb = $('map-place').querySelector('.mp-free'); if (fb) fb.onclick = () => startDay('free_' + fb.dataset.free);
    for (const b of $('map-place').querySelectorAll('.mp-ch:not(.mp-free)')) b.onclick = () => {
      const e = CHAPTERS.find(x => x.n === +b.dataset.n);
      if (!isUnlocked(e, save.days, (S().unlock || 'all') === 'all')) return toast('Първо завърши предишната глава.');
      startDay(e.n);
    };
    speakSoft(placeName(k));
  };
  for (const g of $('map-svg').querySelectorAll('.mp')) { g.onclick = () => pick(g); g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') pick(g); }; }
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
    n.marker = makeMarker(def.markerColor);
    n.marker.position.set(0, obj.userData.height / obj.scale.y + 0.75, 0);
    obj.add(n.marker);
  }
  npcs.push(n);
  if ((!def.wander || def.solid) && def.path == null && !def.mobile) engine.addCollider(def.x, def.z, 0.7, 0.7);
  return n;
}

// на телефон: цял екран и хоризонтално (където браузърът позволява)
function goLandscape() {
  if (!matchMedia('(pointer:coarse)').matches) return;
  const el = document.documentElement;
  const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} };
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(lock).catch(lock); else lock();
}
const assetsReady = loadAssets();
async function startDay(n) {
  goLandscape();
  showScreen(null);
  $('boot').classList.add('show'); $('boot-msg').textContent = 'Пътуваме…';
  await assetsReady;
  const mod = typeof n === 'string' ? freeMod(n) : (await DAYS[n]()).default;
  day = mod; waypoint = null; lastWhere = '';
  if (save.days[n]?.done) save.flags[n] = {};
  flags = save.flags[n] = save.flags[n] || {};
  engine.clearWorld();
  npcs = []; scrolls = [];
  const world = WORLDS[mod.world](engine, mod.worldOpts || {});
  const lines = mod.lines || world.lines || WANDER_LINES;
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
  // животът в града: хора, работници и задачи по желание
  life = LIFE[mod.world] && mod.life !== false ? expandLife(LIFE[mod.world], mod.lifeSkip || []) : null;
  spots = [];
  for (const sd of mod.spots || []) {
    const o = makeItem(sd.model || 'spark');
    o.position.set(sd.x, sd.y || 0, sd.z); engine.scene.add(o);
    spots.push({ def: sd, obj: o, spot: true });
  }
  if (life) {
    const dayIds = new Set(mod.npcs.map(d => d.id));
    for (const d of life.npcs) if (!dayIds.has(d.id)) addNPC(d, engine.scene);
    for (const sd of life.spots) {
      const o = sd.model ? makeItem(sd.model) : makeItem('spark');
      o.position.set(sd.x, sd.y || 0, sd.z); engine.scene.add(o);
      spots.push({ def: sd, obj: o, spot: true });
    }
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
  if (life && life.setup) life.setup(api);
  const sp = mod.spawn || world.spawn;
  engine.setPlayer(sp.x, sp.z, sp.yaw);
  engine.player.eye = mod.eye || 1.6;
  engine.speedMul = mod.speed || 1;
  $('day-title').textContent = mod.title;
  $('boot').classList.remove('show');
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !engine.touch);
  playing = true;
  const WM = { nazareth: ['day', 'village'], jerusalem: ['temple', 'city'], bethlehem: ['night', 'night'], jordan: ['holy', 'river'], galilee: ['day', 'sea'], judea: ['day', 'village'] };
  const [mu, am] = WM[mod.world] || ['day', 'village'];
  music(mod.music || mu); ambience(mod.amb || am);
  updateObjectives();
  if (mod.film) { pausePlay(); return playCine(mod.film, () => { flags.introSeen = true; endDay(0, 0); }); }
  if (!flags.introSeen) {
    const afterIntro = () => { flags.introSeen = true; persist(); if (mod.intro) runSequence(mod.intro); else resumePlay(); };
    if (mod.introCine) { pausePlay(); playCine(mod.introCine, afterIntro); } else afterIntro();
  } else resumePlay();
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
  for (const o of day.objectives) if (o.opt == null) { const t0 = T(typeof o.text === 'function' ? o.text(flags) : o.text); o.opt = /^По желание/.test(t0); }
  const items = day.objectives.filter(o => !o.show || o.show(flags));
  const li = o => {
    const done = o.done(flags), canSkip = o.opt && o.skip && !done;
    return `<li class="${done ? 'done' : ''}${o.opt ? ' opt' : ''}">${esc(T(o.text).replace(/^По желание:\s*/, ''))}${canSkip ? ` <button class="skip-btn" data-i="${day.objectives.indexOf(o)}">Пропусни</button>` : ''}</li>`;
  };
  const main = items.filter(o => !o.opt), opt = items.filter(o => o.opt);
  $('obj-list').innerHTML = main.map(li).join('') + (opt.length ? `<li class="opt-head">По желание</li>` + opt.map(li).join('') : '');
  const hints = VIEW().hints;
  for (const n of npcs) {
    if (n.def.hidden) n.obj.visible = !n.def.hidden(flags);
    if (n.marker) n.marker.visible = hints && n.obj.visible && !!n.def.marker(flags) && !cine.active;
  }
  for (const s of spots) s.obj.visible = !s.def.when || !!s.def.when(flags);
  if (PACE() === 'main' && !updateObjectives.busy) { updateObjectives.busy = true; autoSkip(); updateObjectives.busy = false; }
  if (life && life.jobs.length) {
    const d = life.jobs.filter(j => flags[j.id + '_done']).length;
    $('obj-list').insertAdjacentHTML('beforeend', `<li class="side">Помогни на хората (по желание): ${d} от ${life.jobs.length}</li>`);
  }
  $('carry').classList.toggle('hidden', !flags.carry);
  $('carry').textContent = flags.carry ? 'Носиш: ' + flags.carry : '';
  $('coins').textContent = `Добри дела: ${save.deeds || 0}`;
  // светъл стълб над първата незавършена цел, която има място
  if (beam) {
    const t = guideTarget(items);
    beam.visible = !!t;
    if (t) beam.position.set(t.x, 30, t.z);
    beam.material.color.set(t && t.own ? '#7fd4ff' : '#ffd04a');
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
    playerNear(x, z, r) { const p = engine.player; return Math.hypot(p.x - x, p.z - z) < r; },
    carry(item) { flags.carry = item || null; updateObjectives(); persist(); },
    mini(opts, onWin) { setTimeout(() => startMini(opts, onWin), 60); },
    reward(j) { setTimeout(() => giveReward(j), 60); },
    cine(shots, cb) { setTimeout(() => { pausePlay(); playCine(shots, () => { updateObjectives(); resumePlay(); cb && cb(api); }); }, 30); },
    get busy() { return uiOpen || cine.active || !!mini || activity.active; },
    // действие с ръце; o: { at:[x,z], y, yaw, eye }. Без място: точно пред играча.
    activity(name, o = {}, cb) {
      setTimeout(() => {
        const p = engine.player;
        const at = o.at || [p.x - Math.sin(p.yaw) * 0.75, p.z - Math.cos(p.yaw) * 0.75];
        pausePlay(); $('hud').classList.add('cine-on');
        const hid = (o.hide || []).map(n => engine.scene.getObjectByName(n)).filter(Boolean);
        hid.forEach(x => { x.visible = false; });
        activity.start(ACTIVITIES[name], { at, y: o.y ?? 0.85, yaw: o.yaw ?? p.yaw, eye: (o.eye ?? 0.55) * (day.eye ? Math.max(0.75, day.eye / 1.6) : 1), hands: day.hands, cam: o.cam, look: o.look, well: o.well, d: o.d }, ok => {
          hid.forEach(x => { x.visible = true; });
          $('hud').classList.remove('cine-on'); updateObjectives(); persist(); resumePlay();
          if (ok) cb && cb(api); else toast('Можеш да опиташ отново по-късно.');
        });
      }, 40);
    },
    fact(id) { showFact(id, 'Знаеш ли?'); },
    pray: () => pray(),
    finish() { setTimeout(() => { flags.finished = true; persist(); pausePlay(); startQuiz(); }, 60); },
    look(shots, cb) { api.cine(shots, cb); }
  };
}

// Филмова сцена: надписите минават през същия текст (възраст, стихове).
function playCine(shots, done) {
  $('hud').classList.add('cine-on');
  cine.play(shots, { api, html: s => {
    let h = s.text ? esc(T(s.text)) : '';
    if (s.quote) { h += quoteHTML(s.quote); giveVerse(s.quote, true); }
    return h;
  } }, () => { $('hud').classList.remove('cine-on'); persist(); done && done(); });
}

let toastT = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop');
  speakSoft(msg);
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), Math.max(3200, msg.length * 75));
}

function giveVerse(key, quiet) {
  if (save.verses[key]) return;
  save.verses[key] = true; persist();
  if (!quiet) sfx('verse');
  if (!quiet) toast(`Нов стих в свитъка: ${refOf(key)}`);
}

// ───────── Задачи по желание: могат да се пропуснат ─────────
function skipObjective(o) {
  if (!o || !o.skip) return;
  const sk = typeof o.skip === 'function' ? o.skip : f => { for (const k of o.skip) f[k] = true; };
  sk(flags, api);
  if (flags.carry && o.dropCarry !== false && o.skipCarry) flags.carry = null;
  persist(); updateObjectives();
  toast('Пропуснато. Продължи с главната задача.');
}
function autoSkip() {
  if (!day || PACE() !== 'main') return;
  let any = false;
  for (const o of day.objectives) if (o.opt && o.skip && (!o.show || o.show(flags)) && !o.done(flags)) {
    const sk = typeof o.skip === 'function' ? o.skip : f => { for (const k of o.skip) f[k] = true; };
    sk(flags, api); any = true;
  }
  if (any) { persist(); updateObjectives(); }
}
document.addEventListener('click', e => { const b = e.target.closest('.skip-btn'); if (b && day) { e.preventDefault(); skipObjective(day.objectives[+b.dataset.i]); } });

// ───────── Глас + текст ─────────
const plainOf = html => html.replace(/<cite>.*?<\/cite>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, c => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }[c] || ' ')).replace(/\s+/g, ' ').trim();
let lastSay = null;
// чете текста на елемента и светва думите заедно с гласа
function sayEl(el, role = 'narr', extra = '') {
  const text = (extra ? extra + ' ' : '') + plainOf(el.innerHTML);
  lastSay = { el, role, extra };
  let k = null;
  const talking = speak(text, role, () => k && k.all(), false, i => k && k.word(Math.max(0, i - extra.length), text.length - extra.length));
  k = karaoke(el, talking);
  return talking;
}
function sayText(text, role = 'narr') { lastSay = { text, role }; return speak(text, role); }
function replay() { if (!lastSay) return; if (lastSay.el) sayEl(lastSay.el, lastSay.role, lastSay.extra); else speak(lastSay.text, lastSay.role, null, true); }
document.addEventListener('click', e => { if (e.target.closest('.say-btn')) { e.preventDefault(); e.stopPropagation(); replay(); } }, true);
const ROLE_BY_NAME = n => /^Исус/.test(n) ? 'jesus' : /Изкусител/.test(n) ? 'tempter' : /^Ангел|Гавриил/.test(n) ? 'angel' : /Глас от небето/.test(n) ? 'god' : /^Разказвач|^Молитва/.test(n) ? 'narr' : null;

// ───────── Разговори ─────────
let dlgDone = null;
const roleOf = look => !look ? 'narr' : look.kind === 'child' ? 'child' : look.kind === 'woman' ? 'woman' : look.old ? 'old' : 'man';
function renderLine(name, html, choices, role = 'narr') {
  $('dialog').classList.remove('hidden');
  role = ROLE_BY_NAME(name) || role;
  $('dlg-name').textContent = name;
  $('dlg-name').dataset.role = role;
  $('dlg-text').innerHTML = html;
  sayEl($('dlg-text'), role);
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
  stopSpeak();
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
    if (i >= list.length) { dlgDone = null; stopSpeak(); $('dialog').classList.add('hidden'); updateObjectives(); persist(); resumePlay(); done && done(); return; }
    const node = list[i++];
    if (node.set) flags[node.set] = true;
    const who = node.name && npcs.find(n => n.def.name === node.name);
    renderLine(node.name || 'Разказвач', lineHTML(node), [{ label: i < list.length ? 'Продължи' : (node.last || 'Да тръгваме!'), fn: step }], node.voice || (who ? roleOf(who.def.look) : 'narr'));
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
    renderLine(n.def.name, esc(T(n.def.line)), [{ label: T(n.def.reply || 'Мир и на теб!'), fn: closeDialog }], roleOf(n.def.look));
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
    renderLine(node.name || n.def.name, html, ch, node.voice || (node.style === 'narr' || node.name === 'Разказвач' ? 'narr' : node.name && node.name !== n.def.name ? 'man' : (n.def.voice || roleOf(n.def.look))));
  };
  show(n.def.start(flags));
}

// ───────── Свитъци ─────────
// картичката се чете цялата: препратка, стих, обяснение
function sayCard() {
  const ref = $('v-ref').textContent, txt = $('v-text').textContent, ex = $('v-explain').textContent;
  const all = `${$('verse').dataset.kind === 'fact' ? 'Знаеш ли? ' + txt + '.' : ref + '. ' + txt} ${ex}`;
  lastSay = { text: all, role: 'narr' };
  let k = null;
  const pre = ($('verse').dataset.kind === 'fact' ? 'Знаеш ли? ' + txt + '.' : ref + '. ' + txt).length + 1;
  const talking = speak(all, 'narr', () => k && k.all(), false, i => k && k.word(Math.max(0, i - pre), all.length - pre));
  k = karaoke($('v-explain'), talking);
}
function showVerseCard(key, kicker, onOk) {
  pausePlay();
  const v = VERSES[key];
  $('v-kicker').textContent = kicker;
  $('v-text').textContent = `„${verseText(key, S().tr)}“`;
  $('v-ref').textContent = refOf(key);
  $('v-explain').textContent = T(v.explain);
  $('verse').classList.remove('hidden');
  $('verse').dataset.kind = 'verse';
  sayCard();
  $('btn-verse-ok').focus({ preventScroll: true });
  $('btn-verse-ok').onclick = () => { stopSpeak(); $('verse').classList.add('hidden'); onOk && onOk(); resumePlay(); };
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
  $('book-count').textContent = `Събрани стихове: ${got} от ${keys.length}. Някои стихове са скрити из местата.`;
  const byDay = {};
  for (const k of keys) (byDay[VERSES[k].ch] = byDay[VERSES[k].ch] || []).push(k);
  $('book-list').innerHTML = Object.entries(byDay).map(([d, ks]) => {
    const e = CHAPTERS.find(x => x.n === +d);
    return `<div class="book-day">${e.n ? 'Глава ' + e.n : 'Пролог'} · ${esc(e.title.replace('Пролог: ', ''))}</div>` + ks.map(k => save.verses[k]
      ? `<div class="book-item"><blockquote>„${esc(verseText(k, S().tr))}“</blockquote><div class="v-ref">${esc(refOf(k))}</div><p class="note">${esc(T(VERSES[k].explain))}</p></div>`
      : `<div class="book-item missing"><div class="v-ref">${VERSES[k].hidden ? 'Скрит свитък' : 'Още не е открит'}</div><p class="note">Продължи пътя, за да го откриеш.</p></div>`).join('');
  }).join('') + (() => {
    const ids = Object.keys(FACTS), have = ids.filter(id => save.facts[id]).length;
    return `<div class="book-day">Знаеш ли? Картички за живота тогава (${have} от ${ids.length}) · Добри дела: ${save.deeds || 0}</div>` + ids.map(id => save.facts[id]
      ? `<div class="book-item"><div class="v-ref">${esc(FACTS[id].title)} <small class="note">· ${esc(FACTS[id].world)}</small></div><p class="note">${esc(T(FACTS[id].text))}</p></div>`
      : `<div class="book-item missing"><div class="v-ref">? ? ?</div><p class="note">Помагай на хората (${esc(FACTS[id].world)}) или разгледай местата, за да откриеш тази картичка.</p></div>`).join('');
  })();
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
    sayText(`Въпрос ${i + 1}. ${q.q} ` + q.a.map((a, j) => `${['Първо', 'Второ', 'Трето', 'Четвърто'][j]}: ${a}.`).join(' '));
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
        sfx(right ? 'chime' : 'thud');
        sayText($('quiz-fb').textContent);
        $('btn-quiz-next').classList.remove('hidden');
        $('btn-quiz-next').focus({ preventScroll: true });
      };
      $('quiz-a').appendChild(b);
    });
    delete $('quiz-a').dataset.answered;
  };
  $('btn-quiz-next').onclick = () => { stopSpeak(); i++; if (i < qs.length) show(); else endDay(score, qs.length); };
  $('quiz').classList.remove('hidden');
  show();
}

function endDay(score, total) {
  $('quiz').classList.add('hidden');
  const before = JSON.parse(JSON.stringify({ days: save.days, verses: save.verses, facts: save.facts, deeds: save.deeds }));
  save.days[day.n] = { done: true, score: Math.max(score, save.days[day.n]?.score || 0), total };
  const got = newBadges(before, save);
  if (got.length) setTimeout(() => toast('Нова значка: ' + got.map(b => b.icon + ' ' + b.t).join(', ') + '!'), 1500);
  persist();
  updateObjectives();
  const ch = CHAPTERS.find(c => c.n === day.n), nx = CHAPTERS.find(c => c.n === day.n + 1);
  $('pause-title').textContent = ch.film ? 'Краят на пролога' : `Глава ${day.n} е завършена`;
  $('pause-text').textContent = (total ? `Отговори правилно на ${score} от ${total} въпроса. ` : '') + (day.next || '') +
    (nx ? (nx.ready ? ` Следва: „${nx.title}“.` : ` Следващата глава („${nx.title}“) още се подготвя.`) : '');
  $('btn-resume').textContent = 'Остани тук';
  $('btn-resume').classList.toggle('hidden', !!ch.film);
  $('btn-next-ch').classList.toggle('hidden', !(nx && nx.ready));
  $('btn-next-ch').onclick = () => { stopSpeak(); $('pause').classList.add('hidden'); playing = false; $('hud').classList.add('hidden'); startDay(nx.n); };
  $('pause').classList.remove('hidden');
  music(null); sfx('chime');
  sayEl($('pause-text'), 'narr', $('pause-title').textContent + '.');
}

function openPause() {
  if (!playing || !$('dialog').classList.contains('hidden')) return;
  pausePlay();
  $('pause-title').textContent = 'Пауза';
  $('pause-text').textContent = 'Почини си. Пътят те очаква.';
  $('btn-resume').textContent = 'Продължи';
  $('btn-resume').classList.remove('hidden');
  $('btn-next-ch').classList.add('hidden');
  $('pause').classList.remove('hidden');
}
$('btn-resume').onclick = () => { $('pause').classList.add('hidden'); resumePlay(); };
$('btn-to-cal').onclick = () => { $('pause').classList.add('hidden'); leaveDay(); };
function leaveDay() {
  music(null); ambience(null); stopSpeak();
  playing = false; engine.enabled = false; engine.releaseLock(); persist();
  $('hud').classList.add('hidden');
  openCalendar();
}

// ───────── Малка игра: натискай бързо ─────────
let mini = null;
function startMini(opts, onWin) {
  pausePlay();
  mini = { p: 0, t: opts.time || 14, step: 1 / (opts.presses || 18), onWin, opts, over: false };
  $('mini-title').textContent = opts.title;
  $('mini-hint').textContent = opts.hint + (engine.touch ? '' : ' (интервал или E)');
  $('btn-mini').textContent = opts.verb + '!';
  $('btn-mini').classList.remove('hidden');
  $('mini-end').classList.add('hidden');
  $('mini').classList.remove('hidden');
  $('btn-mini').focus({ preventScroll: true });
}
function miniPress() {
  if (!mini || mini.over) return;
  mini.p = Math.min(1, mini.p + mini.step);
  $('mini-bar').style.width = (mini.p * 100).toFixed(1) + '%';
  if (mini.p >= 1) { miniEnd(true); return; }
  $('btn-mini').animate([{ transform: 'scale(0.94)' }, { transform: 'scale(1)' }], { duration: 120 });
}
function miniEnd(win) {
  mini.over = true;
  $('btn-mini').classList.add('hidden');
  $('mini-end').classList.remove('hidden');
  $('mini-msg').textContent = win ? 'Браво! Справи се!' : 'Почти! Опитай пак: натискай по-бързо.';
  $('btn-mini-again').classList.toggle('hidden', win);
  $('btn-mini-ok').textContent = win ? 'Продължи' : 'По-късно';
  $('btn-mini-ok').onclick = () => { const m = mini; mini = null; $('mini').classList.add('hidden'); resumePlay(); if (win) m.onWin(); };
  $('btn-mini-again').onclick = () => { const m = mini; startMini(m.opts, m.onWin); };
}
$('btn-mini').addEventListener('pointerdown', e => { e.preventDefault(); miniPress(); });
$('btn-mini').addEventListener('click', e => { if (e.detail === 0) miniPress(); });
function miniTick(dt) {
  if (!mini || mini.over) return;
  mini.t -= dt;
  mini.p = Math.max(0, mini.p - dt * 0.04);
  $('mini-bar').style.width = (mini.p * 100).toFixed(1) + '%';
  $('mini-time').textContent = `Остават ${Math.max(0, Math.ceil(mini.t))} секунди`;
  if (mini.p >= 1) miniEnd(true); else if (mini.t <= 0) miniEnd(false);
}

// ───────── Награди и „Знаеш ли?“ ─────────
function giveReward(j) {
  const key = `${day.n}:${j.id}`;
  const first = !save.paid[key];
  if (first) { save.paid[key] = true; save.deeds = (save.deeds || 0) + 1; }
  persist(); updateObjectives();
  if (j.fact) showFact(j.fact, first ? 'Добро дело +1' : 'Благодарност');
  else toast(first ? 'Добро дело +1. Благодаря ти!' : 'Благодаря ти!');
}
function showFact(id, kicker) {
  const f = FACTS[id];
  if (!f) return;
  const isNew = !save.facts[id];
  save.facts[id] = true; persist();
  pausePlay();
  $('v-kicker').textContent = `${kicker} · Знаеш ли?${isNew ? ' Нова картичка' : ''}`;
  $('v-text').textContent = f.title;
  $('v-ref').textContent = f.world;
  $('v-explain').textContent = T(f.text);
  $('btn-verse-ok').textContent = 'Запази картичката';
  $('verse').classList.remove('hidden');
  $('verse').dataset.kind = 'fact';
  sayCard();
  $('btn-verse-ok').focus({ preventScroll: true });
  $('btn-verse-ok').onclick = () => { $('verse').classList.add('hidden'); $('btn-verse-ok').textContent = 'Запази в свитъка'; resumePlay(); };
}

// ───────── Всеки кадър ─────────
const fwd = new THREE.Vector3();
engine.start((dt, t) => {
  miniTick(dt);
  cine.tick(dt);
  activity.tick(dt, t);
  if (!playing) return;
  const p = engine.player;
  if (day.update) day.update(api, dt, t);
  for (const z of day.zones || []) {
    if (flags['zone_' + z.id] || uiOpen || (z.when && !z.when(flags))) continue;
    if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) { flags['zone_' + z.id] = true; persist(); z.enter(api); }
  }
  if (life) for (const z of life.zones) {
    if (save.facts[z.fact] || uiOpen) continue;
    if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) showFact(z.fact, 'Откри ново място!');
  }
  for (const s of spots) if (s.obj.visible) {
    for (const c of s.obj.children) if (c.userData.spark) { c.rotation.y = t * 2; c.position.y = (s.def.model === 'sheep' ? 1.4 : 1.0) + Math.sin(t * 3) * 0.08; }
    if (s.obj.userData.wings) s.obj.userData.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * 14) * 0.5; });
    if (s.def.model === 'sheep') s.obj.rotation.y = Math.sin(t * 0.4 + s.def.x) * 1.2;
  }
  tickGuide(p, t);
  if (beam && beam.visible) {
    // стълбът изчезва, когато играчът е стигнал до него
    const near = Math.hypot(p.x - beam.position.x, p.z - beam.position.z) < 3.5;
    beam.material.opacity = near ? 0 : 0.16 + Math.sin(t * 2) * 0.06;
  }
  for (const n of npcs) {
    const o = n.obj;
    if (!o.visible) { if (n.label) n.label.visible = false; continue; }
    n.moving = false;
    if (n.script && !n.talking) {
      const s = n.script, [tx, tz] = s.pts[s.i];
      const dx = tx - o.position.x, dz = tz - o.position.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { s.i++; if (s.i >= s.pts.length) { n.script = null; s.cb && s.cb(api); } }
      else {
        const sp = Math.min(d, s.speed * dt);
        o.position.x += dx / d * sp; o.position.z += dz / d * sp;
        o.rotation.y = Math.atan2(dx, dz);
        o.position.y = Math.abs(Math.sin(t * 7.5)) * 0.035;
        n.moving = true;
      }
    }
    if (n.anim) n.anim(n, t, dt);
    if (n.marker && n.marker.visible) { n.marker.position.y = o.userData.height / o.scale.y + 0.75 + Math.sin(t * 3) * 0.08; n.marker.rotation.y = t * 2; }
    const dpl = Math.hypot(p.x - o.position.x, p.z - o.position.z);
    if (n.label) n.label.visible = !cine.active && !uiOpen && dpl > 2.2 && dpl < 9;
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
        o.position.y = Math.abs(Math.sin(t * 7.5 + n.wp)) * 0.035;
        n.moving = true;
      }
    }
    if (!n.moving && !n.lie) o.position.y = 0;
    if (n.down || o.rotation.x) { o.rotation.x = n.down ? -Math.PI / 2 : 0; if (n.down) o.position.y = n.downY ?? 0.32; }
    if (dpl < 40 || cine.active) animatePerson(o, n.pose || (n.moving ? 'walk' : n.talking ? 'talk' : 'idle'), t, dt, n.seed || (n.seed = Math.random() * 10));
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
    for (const s of spots) if (s.obj.visible) check(s.obj.position.x, s.obj.position.z, s);
  }
  const pr = $('prompt');
  if (focus && !uiOpen) {
    const isScroll = !!focus.def.verse;
    const label = focus.spot ? focus.def.label : isScroll ? 'Вземи свитъка' : (focus.def.job && focus.marker && focus.marker.visible ? 'Помогни на ' : 'Говори с ') + focus.def.name.split(',')[0];
    pr.innerHTML = (engine.touch ? '' : '<kbd>E</kbd> ') + esc(label);
    pr.classList.remove('hidden');
    $('btn-act').textContent = focus.spot || isScroll ? 'Вземи' : 'Говори';
  } else pr.classList.add('hidden');
  $('btn-act').classList.toggle('hidden', !focus || uiOpen);
});

function act() {
  if (!focus || uiOpen || !playing) return;
  if (focus.spot) { focus.def.act(api); updateObjectives(); persist(); }
  else if (focus.def.verse) pickScroll(focus); else talkTo(focus);
}

// ───────── Молитва ─────────
// Исус често се оттегля да се моли (Марк 1:35). Играчът може да спре и да се помоли навсякъде.
const PRAYERS = [
  { t: 'Господ е мой Пастир; няма да остана в нужда.', r: 'Псалом 23:1 (в Синодалния превод 22:1)' },
  { t: 'Бог е нашето прибежище и сила, винаги готов Помощник в беди.', r: 'Псалом 46:1 (Синод. 45:2)' },
  { t: 'Твоето слово е светилник на нозете ми и светлина на пътеката ми.', r: 'Псалом 119:105 (Синод. 118:105)' },
  { t: 'Благославяй, душо моя, Господа, и не забравяй ни едно от Неговите благодеяния.', r: 'Псалом 103:2 (Синод. 102:2)' },
  { t: 'Слушай, Израилю: Господ, Бог наш, е Господ един.', r: 'Второзаконие 6:4' },
  { t: 'Ще вдигна очи към планините: откъде ще дойде помощта ми? Помощта ми е от Господа, Който сътвори небето и земята.', r: 'Псалом 121:1-2 (Синод. 120:1-2)' }
];
let prayI = 0;
function pray() {
  if (!playing || uiOpen || cine.active || activity.active) return;
  const p = engine.player, eye = p.eye;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const pr = PRAYERS[prayI++ % PRAYERS.length];
  sfx('pray');
  save.prayers = (save.prayers || 0) + 1; persist();
  api.cine([{ cam: [p.x, eye, p.z], to: [p.x, eye - 0.05, p.z], look: [p.x + fx * 5, eye, p.z + fz * 5], lookTo: [p.x + fx * 5, eye + 3.5, p.z + fz * 5], dur: 6, dark: 0.25, name: 'Молитва', text: `„${pr.t}“ (${pr.r})` }]);
}

// ───────── Карта на мястото, „Къде съм“ и пътеводител ─────────
const gm = { zoom: 70, img: null };
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 800);
const atOf = o => { const a = typeof o.at === 'function' ? o.at(flags) : o.at; return a ? { x: a[0], z: a[1] } : null; };
const curKey = () => day ? localKey(day.world, day.worldOpts || {}) : null;
function visibleGoals() {
  if (!day) return [];
  return day.objectives.filter(o => (!o.show || o.show(flags)) && !o.done(flags) && o.at && atOf(o))
    .map(o => ({ ...atOf(o), name: T(typeof o.text === 'function' ? o.text(flags) : o.text).replace(/^По желание:\s*/, ''), opt: o.opt }));
}
function guideTarget(items) {
  if (waypoint) return { ...waypoint, own: true };
  const goal = (items || []).find(o => !o.done(flags) && o.at);
  const a = goal && atOf(goal);
  return a ? { ...a, name: T(typeof goal.text === 'function' ? goal.text(flags) : goal.text).replace(/^По желание:\s*/, '') } : null;
}
let whereT = 0, lastWhere = '';
function tickGuide(p, t) {
  if (t - whereT > 0.4) {
    whereT = t;
    const k = curKey(), W = LOCAL[k], s = W && whereAt(k, p.x, p.z);
    const txt = W ? W.name + (s ? ' · ' + s.name : '') : '';
    if (txt !== lastWhere) {
      lastWhere = txt; $('where').textContent = txt;
      $('where').classList.remove('pop'); void $('where').offsetWidth; if (s) $('where').classList.add('pop');
    }
  }
  const tg = beam && beam.visible && guideTarget(day.objectives.filter(o => !o.show || o.show(flags)));
  const show = !!tg && VIEW().hints && !cine.active && !uiOpen;
  $('guide').classList.toggle('hidden', !show);
  if (!tg) return;
  const dx = tg.x - p.x, dz = tg.z - p.z, d = Math.hypot(dx, dz);
  if (waypoint && d < 3.5) { toast('Стигна: ' + waypoint.name); sfx('chime'); waypoint = null; updateObjectives(); return; }
  if (!show) return;
  let rel = Math.atan2(-Math.sin(p.yaw), -Math.cos(p.yaw)) - Math.atan2(dx, dz);
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  $('guide-arrow').style.transform = `rotate(${rel}rad)`;
  $('guide-txt').textContent = `${tg.name.length > 34 ? tg.name.slice(0, 33) + '…' : tg.name} · ${Math.round(d)} м`;
  $('guide').classList.toggle('own', !!tg.own);
}

function snapMap() {
  const r = engine.renderer, el = r.domElement, p = engine.player, sc = engine.scene;
  const W = el.width, H = el.height, sq = Math.min(W, H), h = gm.zoom;
  Object.assign(ortho, { left: -h * W / sq, right: h * W / sq, top: h * H / sq, bottom: -h * H / sq });
  ortho.position.set(p.x, 400, p.z); ortho.up.set(0, 0, -1); ortho.lookAt(p.x, 0, p.z); ortho.updateProjectionMatrix();
  const fog = sc.fog, bv = beam && beam.visible, exp = r.toneMappingExposure;
  sc.fog = null; if (beam) beam.visible = false; r.toneMappingExposure = exp * 1.15;
  const hidden = [];
  for (const n of npcs) for (const x of [n.marker, n.label]) if (x && x.visible) { x.visible = false; hidden.push(x); }
  r.render(sc, ortho);
  const cv = $('gm-canvas'), N = Math.min(sq, 1000);
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.drawImage(el, (W - sq) / 2, (H - sq) / 2, sq, sq, 0, 0, N, N);
  gm.img = g.getImageData(0, 0, N, N); gm.c = { x: p.x, z: p.z };
  sc.fog = fog; if (beam) beam.visible = bv; r.toneMappingExposure = exp;
  for (const x of hidden) x.visible = true;
}
const toPx = (x, z) => { const N = $('gm-canvas').width, k = N / (2 * gm.zoom); return [(x - gm.c.x) * k + N / 2, (z - gm.c.z) * k + N / 2]; };
function drawMap() {
  const cv = $('gm-canvas'), g = cv.getContext('2d'), N = cv.width, sc = N / 600;
  g.putImageData(gm.img, 0, 0);
  g.fillStyle = 'rgba(40,28,10,.12)'; g.fillRect(0, 0, N, N);
  const inside = ([u, v]) => u > -20 && v > -20 && u < N + 20 && v < N + 20;
  const label = (txt, u, v, col = '#fff6dc', size = 15) => {
    g.font = `600 ${size * sc}px system-ui, sans-serif`; g.textAlign = 'center'; g.lineWidth = 4 * sc; g.strokeStyle = 'rgba(30,20,8,.85)';
    g.strokeText(txt, u, v); g.fillStyle = col; g.fillText(txt, u, v);
  };
  // назованите места
  for (const s of (LOCAL[curKey()] || {}).spots || []) { const q = toPx(s.x, s.z); if (inside(q)) label(s.name, q[0], q[1], '#fff6dc', 14); }
  // хора, които чакат Исус (със знак над главата)
  for (const n of npcs) if (n.marker && n.marker.visible && n.obj.visible) {
    const q = toPx(n.obj.position.x, n.obj.position.z); if (!inside(q)) continue;
    g.fillStyle = '#ffd04a'; g.strokeStyle = '#3a2408'; g.lineWidth = 2 * sc; g.beginPath(); g.arc(q[0], q[1], 6 * sc, 0, 7); g.fill(); g.stroke();
    label(n.def.name.split(',')[0], q[0], q[1] - 11 * sc, '#ffe08a', 12);
  }
  // задачите
  visibleGoals().forEach((o, i) => {
    let [u, v] = toPx(o.x, o.z); u = Math.max(14 * sc, Math.min(N - 14 * sc, u)); v = Math.max(14 * sc, Math.min(N - 14 * sc, v));
    g.fillStyle = o.opt ? '#d8cfb8' : '#ffc83a'; g.strokeStyle = '#2a1a06'; g.lineWidth = 2.5 * sc;
    g.beginPath(); g.arc(u, v, 12 * sc, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#2a1a06'; g.font = `700 ${14 * sc}px system-ui`; g.textAlign = 'center'; g.fillText(String(i + 1), u, v + 5 * sc);
  });
  // отбелязаното място
  if (waypoint) {
    const [u, v] = toPx(waypoint.x, waypoint.z);
    g.strokeStyle = '#7fd4ff'; g.lineWidth = 4 * sc; g.beginPath(); g.arc(u, v, 16 * sc, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(u, v - 26 * sc); g.lineTo(u, v + 26 * sc); g.moveTo(u - 26 * sc, v); g.lineTo(u + 26 * sc, v); g.stroke();
  }
  // Исус: стрелка по посоката на гледане
  const p = engine.player, [u, v] = toPx(p.x, p.z);
  g.save(); g.translate(u, v); g.rotate(-p.yaw);
  g.fillStyle = '#fff'; g.strokeStyle = '#b8860b'; g.lineWidth = 3 * sc;
  g.beginPath(); g.moveTo(0, -16 * sc); g.lineTo(10 * sc, 11 * sc); g.lineTo(0, 5 * sc); g.lineTo(-10 * sc, 11 * sc); g.closePath(); g.fill(); g.stroke();
  g.restore();
  label('Ти си тук', u, v + 30 * sc, '#ffffff', 14);
  // мащаб
  const m = gm.zoom >= 100 ? 50 : gm.zoom >= 50 ? 20 : 10, len = m * N / (2 * gm.zoom);
  g.fillStyle = 'rgba(255,246,220,.9)'; g.fillRect(14 * sc, N - 22 * sc, len, 5 * sc); label(m + ' м', 14 * sc + len / 2, N - 28 * sc, '#fff6dc', 12);
  g.font = `700 ${16 * sc}px system-ui`; label('С', N - 22 * sc, 26 * sc, '#fff6dc', 16);
}
function gmGoals() {
  const goals = visibleGoals(), k = curKey(), W = LOCAL[k];
  $('gm-goals').innerHTML = goals.length
    ? goals.map((o, i) => `<li><button class="gm-goal ${o.opt ? 'opt' : ''}" data-i="${i}"><b>${i + 1}</b><span>${esc(o.name)}</span></button></li>`).join('')
    : '<li class="muted">Няма задачи с място на картата.</li>';
  $('gm-places').innerHTML = (W ? W.spots : []).map((s, i) => `<button class="gm-pl" data-i="${i}">${esc(s.name)}</button>`).join('');
  for (const b of $('gm-goals').querySelectorAll('.gm-goal')) b.onclick = () => setWaypoint(goals[+b.dataset.i]);
  for (const b of $('gm-places').querySelectorAll('.gm-pl')) b.onclick = () => setWaypoint(W.spots[+b.dataset.i]);
  $('gm-clear').classList.toggle('hidden', !waypoint);
  $('gm-mark').textContent = waypoint ? 'Отбелязано: ' + waypoint.name + ` (${Math.round(Math.hypot(waypoint.x - engine.player.x, waypoint.z - engine.player.z))} м)` : 'Нищо не е отбелязано. Лъчът показва следващата главна задача.';
}
function setWaypoint(o) {
  waypoint = o ? { x: o.x, z: o.z, name: o.name } : null;
  if (o) { sfx('chime'); speakSoft && speakSoft('Отбелязах: ' + o.name); }
  updateObjectives(); gmGoals(); drawMap();
}
function openGameMap() {
  if (!playing || cine.active || activity.active || mini) return;
  if (uiOpen && $('gmap').classList.contains('hidden')) return;
  pausePlay();
  const k = curKey(), W = LOCAL[k];
  $('gm-title').textContent = W ? W.name : 'Карта';
  const s = W && whereAt(k, engine.player.x, engine.player.z);
  $('gm-here').textContent = s ? 'Сега си при: ' + s.name : 'Ти си в ' + (W ? W.name : '');
  $('gm-holy').innerHTML = mapSVG(save.days, CHAPTERS, W && W.holy);
  $('gmap').classList.remove('hidden');
  snapMap(); drawMap(); gmGoals();
}
function closeGameMap() { if ($('gmap').classList.contains('hidden')) return; $('gmap').classList.add('hidden'); resumePlay(); }
$('btn-gmap').onclick = openGameMap;
$('gm-close').onclick = closeGameMap;
$('gm-clear').onclick = () => setWaypoint(null);
$('gm-in').onclick = () => { gm.zoom = Math.max(25, gm.zoom / 1.5); snapMap(); drawMap(); };
$('gm-out').onclick = () => { gm.zoom = Math.min(240, gm.zoom * 1.5); snapMap(); drawMap(); };
$('gm-canvas').addEventListener('click', e => {
  const cv = $('gm-canvas'), r = cv.getBoundingClientRect();
  const u = (e.clientX - r.left) / r.width * cv.width, v = (e.clientY - r.top) / r.height * cv.height;
  const k = 2 * gm.zoom / cv.width, x = gm.c.x + (u - cv.width / 2) * k, z = gm.c.z + (v - cv.height / 2) * k;
  // натиснато близо до задача, човек или място → вземи неговото име
  const near = 14 * k * (cv.width / 600) * 1.6;
  const cand = [...visibleGoals(), ...npcs.filter(n => n.marker && n.marker.visible && n.obj.visible).map(n => ({ x: n.obj.position.x, z: n.obj.position.z, name: n.def.name.split(',')[0] }))];
  const hit = cand.find(o => Math.hypot(o.x - x, o.z - z) < Math.max(near, 3));
  const s = whereAt(curKey(), x, z);
  setWaypoint(hit || { x, z, name: s ? s.name : 'Отбелязаното място' });
});

// ───────── Текстът може да се скрие (гласът продължава да чете) ─────────
function setCaps(off) {
  document.documentElement.classList.toggle('caps-off', off);
  try { localStorage.setItem('put-caps-off', off ? '1' : ''); } catch (e) {}
  for (const b of document.querySelectorAll('.cap-toggle, #btn-cine-caps')) b.textContent = off ? 'Покажи текста' : 'Скрий текста';
}
setCaps(!!(() => { try { return localStorage.getItem('put-caps-off'); } catch (e) { return ''; } })());
const toggleCaps = () => setCaps(!document.documentElement.classList.contains('caps-off'));
for (const b of document.querySelectorAll('.cap-toggle, #btn-cine-caps')) b.addEventListener('click', e => { e.stopPropagation(); toggleCaps(); });

// ───────── Клавиши и бутони ─────────
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'KeyT' && !e.repeat) { toggleCaps(); return; }
  if (mini) { if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) { e.preventDefault(); miniPress(); } return; }
  if (!$('dialog').classList.contains('hidden')) {
    const btns = $('dlg-choices').querySelectorAll('button');
    const k = parseInt(e.key, 10);
    if (k >= 1 && k <= btns.length) { e.preventDefault(); btns[k - 1].click(); }
    return;
  }
  if (activity.active) return;
  if (cine.active) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); cine.next(); } else if (e.code === 'Escape') cine.skipAll(); return; }
  if (!playing) return;
  if (e.code === 'Escape' && !$('gmap').classList.contains('hidden')) { closeGameMap(); return; }
  if (e.code === 'KeyE') act();
  else if (e.code === 'KeyR') pray();
  else if (e.code === 'KeyM') { if ($('gmap').classList.contains('hidden')) openGameMap(); else closeGameMap(); }
  else if (e.code === 'KeyQ') { if ($('book').classList.contains('hidden')) { if (!uiOpen) openBook(); } else $('btn-book-close').click(); }
  else if (e.code === 'KeyP' || (e.code === 'Escape' && !engine.locked && !uiOpen)) openPause();
});
$('btn-act').onclick = act;
$('btn-book').onclick = () => openBook();
$('btn-pray').onclick = () => pray();
$('btn-pause').onclick = openPause;
$('btn-calendar').onclick = openCalendar;
// стих за деня: всеки ден друг, от събраните (или от всички, ако още няма събрани)
function showVotd() {
  const all = Object.keys(VERSES).filter(k => !VERSES[k].hidden), got = all.filter(k => save.verses[k]);
  const pool = got.length >= 3 ? got : all, d = Math.floor(Date.now() / 864e5);
  const k = pool[(d * 7919) % pool.length];
  $('votd').innerHTML = `<small>Стих за деня</small>„${esc(verseText(k, S().tr))}“<span>${esc(refOf(k))} 🔊</span>`;
  $('votd').onclick = () => speak(verseText(k, S().tr) + ' ' + refOf(k) + '.', 'narr', null, true);
}
showVotd();
$('btn-map').onclick = openMap;
$('btn-map-back').onclick = () => showScreen('menu');
$('btn-cal-map').onclick = openMap;
$('btn-settings').onclick = () => openSettings(false);
$('btn-book-menu').onclick = () => openBook();
$('btn-cal-back').onclick = () => showScreen('menu');

// за проверка от конзолата
window.ptv = { engine, THREE, cine, activity, flags: () => flags, get day() { return day; }, get npcs() { return npcs; }, get api() { return api; }, spotsVisible: () => spots.filter(s => s.obj.visible).map(s => ({ x: s.obj.position.x, z: s.obj.position.z })) };

// ───────── Старт ─────────
$('boot').classList.remove('show');
if (!save.settings) { showScreen('menu'); openSettings(true); }
else showScreen('menu');
