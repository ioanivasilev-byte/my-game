// Телефонът: вход, гараж, волан и резултати.
import * as THREE from 'three';
import { BODIES, WHEELS, EXTRAS, COLORS, TRAILS, SPECIAL_COLORS, ALL_COLORS, buildVehicle, displayStats, sanitizeVehicle } from './vehicles.js';
import { loadProfile, saveProfile, owns, price, buy, canAddCar, applyResults, addBadge, AVATARS, BADGES } from './profile.js';
import { TRACKS, SAMPLES, buildTrackData, makeCustomDef, registerTrack, THEME_INFO } from './tracks.js';
import { TrackEditor } from './trackeditor.js';
import { initI18n, getLang, setLang } from './i18n.js';
initI18n();
import { WEAPONS, DROPS } from './combat.js';
import { PhoneView } from './phoneview.js';
import { GameAudio, HORNS } from './audio.js';

// ---------- 3D изглед и звук ----------
const view = new PhoneView(document.getElementById('raceView'));
let view3d = localStorage.getItem('tpr-3d') !== '0';
const audio = new GameAudio({ music: false });
// звукът се отключва при първото докосване (различните телефони реагират на различни събития)
for (const ev of ['pointerdown', 'touchend', 'click']) addEventListener(ev, () => audio.unlock(), true);

// Без увеличаване на страницата: двойно докосване и щипване с два пръста.
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  const tag = e.target?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (!typing && now - lastTouchEnd < 350 && !e.target?.closest?.('button')) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

const $ = (id) => document.getElementById(id);
const screens = ['s-join', 's-garage', 's-wait', 's-race', 's-spec', 's-results', 's-msg', 's-profile', 's-settings', 's-editor'];
function show(id) {
  if (overlayFrom && id !== 's-profile' && id !== 's-settings') {
    // идва ново състояние, докато е отворен профилът/настройките – запомняме го
    overlayFrom = id;
    if (current === 's-profile' || current === 's-settings') return;
  }
  screens.forEach((s) => $(s).classList.toggle('hidden', s !== id));
  current = id;
  const bar = id !== 's-race';
  $('topbar').classList.toggle('hidden', !bar);
  document.body.classList.toggle('has-topbar', bar);
  if (bar) renderTopbar();
  if (id === 's-garage') startPreview(); else stopPreview();
  if (id === 's-race' && view3d) view.start(); else view.stop();
  if (id !== 's-race') audio.engineStop();
}
let current = 's-join';

const params = new URLSearchParams(location.search);
const roomFromUrl = (params.get('room') || '').toUpperCase();
if (roomFromUrl) { $('code').value = roomFromUrl; $('codeWrap').classList.add('hidden'); }
const profile = loadProfile();
$('name').value = profile.name;
let vehicle = profile.cars[profile.carIdx];
let overlayFrom = null;

// ---------- телефонни настройки ----------
const prefs = (() => {
  try { return { vib: true, steer: 'buttons', sens: 1, quality: 'med', lang: 'bg', ...JSON.parse(localStorage.getItem('tpr-settings')) }; }
  catch { return { vib: true, steer: 'buttons', sens: 1, quality: 'med', lang: 'bg' }; }
})();
function savePrefs() { localStorage.setItem('tpr-settings', JSON.stringify(prefs)); }
function vibrate(p) { if (prefs.vib) navigator.vibrate?.(p); }

// ================= Мрежа =================
let ws = null;
let myId = null;
let roomCode = null;
let phase = 'lobby';
let isVip = false;
let racing = false;
let ready = false;
let reconnectTimer = null;
let spectator = false;   // влязъл е като публика
let audience = false;    // пилот, който е финиширал / чака – временно е публика

function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }

function connect(asSpectator = spectator) {
  spectator = asSpectator;
  const name = $('name').value.trim() || 'Играч';
  roomCode = ($('code').value || '').trim().toUpperCase();
  if (roomCode.length !== 4) { $('joinErr').textContent = 'Въведи 4-буквения код от екрана.'; return; }
  profile.name = name;
  saveProfile(profile);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => {
    const savedId = sessionStorage.getItem('tpr-id-' + roomCode);
    send({ t: 'join', code: roomCode, name, id: savedId, spectator, avatar: profile.avatar, scr: params.get('scr') || undefined });
  };
  ws.onmessage = (e) => handle(JSON.parse(e.data));
  ws.onclose = () => {
    if (current === 's-join') return;
    message('📡', 'Връзката прекъсна', 'Опитваме да се свържем отново…');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => connect(spectator), 1500);
  };
}

function handle(m) {
  if (m.custom) registerTrack(m.custom.key, makeCustomDef({ points: m.custom.p, theme: m.custom.t, name: m.custom.n }));
  switch (m.t) {
    case 'error':
      $('joinErr').textContent = m.text;
      show('s-join');
      ws.onclose = null;
      ws.close();
      break;
    case 'joined':
      myId = m.id;
      sessionStorage.setItem('tpr-id-' + roomCode, myId);
      break;
    case 'welcome':
      if (m.spectator) { spectator = true; showSpec(); break; }
      send({ t: 'vehicle', vehicle });
      sendHornClip();
      renderGarage();
      break;
    case 'phase':
      onPhase(m);
      break;
    case 'count':
      phoneCount(m.n);
      break;
    case 'race':
      raceInfo = { track: m.track, laps: m.laps, mode: m.mode };
      myPath = []; myPathNext = 0;
      if (!spectator) {
        view.setup(m, myId);
        const pb = m.mode !== 'elim' ? loadPB() : null;
        view.setGhost(pb);
        if (pb) setTimeout(() => toast(`👻 Твоят рекорд: ${fmt(pb.time)} – бий призрака!`, '#c77dff', [30]), 4200);
      }
      raceCars = new Map(m.cars.map((c) => [c.id, { name: c.name, color: c.vehicle.color }]));
      setupSpecMap(m.track);
      break;
    case 'snap':
      lastSnap = m;
      recordMyPath(m);
      if (current === 's-spec') drawSpecMap();
      if (spectator) break;
      view.onSnap(m);
      if (current === 's-race') {
        const me = view.mySpeed();
        audio.engineSet(Math.abs(me.speed) / 40, me.boost, 0.8);
      }
      break;
    case 'hud':
      updateHud(m);
      break;
    case 'fx':
      onFx(m);
      break;
    case 'results':
      showResults(m);
      break;
    case 'photo':
      photoUrl = m.data;
      $('resPhoto').src = m.data;
      $('resPhotoBox').classList.remove('hidden');
      break;
    case 'energy':
      energy = m;
      renderEnergy();
      break;
    case 'hostgone':
      ws.onclose = null;
      message('📺', 'Главният екран се затвори', 'Сканирай новия QR код, за да влезеш отново.');
      break;
    case 'kicked':
      ws.onclose = null;
      message('👋', 'Премахнат си от играта', '');
      break;
  }
}

function onPhase(m) {
  const prev = phase;
  phase = m.phase;
  isVip = m.vip;
  racing = m.racing;
  hostSettings = m.settings || hostSettings;
  hostTracks = m.tracks || hostTracks;
  if (m.track) setupSpecMap(m.track);
  if (phase === 'lobby') audience = false;
  if (spectator) {
    if (phase === 'replay') message('🔁', 'Повторение', 'Гледай най-яките моменти на големия екран 📺');
    else if (phase !== 'results') showSpec();
    return;
  }
  if (phase === 'lobby') {
    if (prev !== 'lobby') ready = false;
    show(ready ? 's-wait' : 's-garage');
    renderVip(m.track);
    renderTeams(m);
  } else if (phase === 'countdown' || phase === 'race') {
    if (racing && !audience) {
      if (current !== 's-race') enterRace();
    } else {
      showSpec();
    }
  } else if (phase === 'replay') {
    message('🔁', 'Повторение', 'Гледай най-яките моменти на големия екран 📺',
      isVip ? { label: '⏭ Пропусни', onClick: () => send({ t: 'skip' }) } : null);
  } else if (phase === 'results') {
    $('vipRes').classList.toggle('hidden', !isVip);
    $('resWait').classList.toggle('hidden', isVip);
    if (!racing) message('🏁', 'Състезанието свърши', 'Скоро започва ново!');
  }
}

function message(emoji, title, text, btn = null) {
  $('msgEmoji').textContent = emoji;
  $('msgTitle').textContent = title;
  $('msgText').textContent = text;
  $('msgBtn').classList.toggle('hidden', !btn);
  if (btn) { $('msgBtn').textContent = btn.label; $('msgBtn').onclick = btn.onClick; }
  show('s-msg');
}

$('joinBtn').onclick = () => { audio.unlock(); $('joinErr').textContent = ''; connect(false); };
$('specBtn').onclick = () => { audio.unlock(); $('joinErr').textContent = ''; connect(true); };
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('joinBtn').click(); });

// ================= Гараж =================
function optButton(parent, sel, html, onClick, cls = '') {
  const b = document.createElement('button');
  b.className = 'opt' + (sel ? ' sel' : '') + cls;
  b.innerHTML = html;
  b.onclick = onClick;
  parent.appendChild(b);
  return b;
}

// cat: body | color | extra | trail | horn (wheels са безплатни)
let tryOn = null;
function setPart(key, val) {
  if (!owns(profile, key, val)) {
    // заключено: пробваме го и предлагаме да се купи
    tryOn = { cat: key, key: val };
    renderGarage();
    if (key === 'horn') audio.horn(val, 0.7);
    vibrate(10);
    return;
  }
  tryOn = null;
  vehicle = { ...vehicle, [key]: val };
  profile.cars[profile.carIdx] = vehicle;
  saveProfile(profile);
  send({ t: 'vehicle', vehicle });
  renderGarage();
  vibrate(10);
}
const shownVehicle = () => (tryOn ? { ...vehicle, [tryOn.cat]: tryOn.key } : vehicle);
let shopMode = false;

function itemName(cat, key) {
  if (cat === 'body') return BODIES[key].name;
  if (cat === 'color') return SPECIAL_COLORS[key]?.name || key;
  if (cat === 'extra') return EXTRAS[key].name;
  if (cat === 'trail') return TRAILS[key].name;
  if (cat === 'horn') return HORNS[key].name;
  return key;
}

function renderBuyBar() {
  const bar = $('buyBar');
  bar.classList.toggle('hidden', !tryOn);
  if (!tryOn) return;
  const cost = price(tryOn.cat, tryOn.key);
  const enough = profile.coins >= cost;
  $('buyText').textContent = enough
    ? `🛒 ${itemName(tryOn.cat, tryOn.key)} за ${cost} 🪙?`
    : `${itemName(tryOn.cat, tryOn.key)}: ${cost} 🪙 – трябват ти още ${cost - profile.coins} 🪙`;
  $('buyYes').disabled = !enough;
  $('buyYes').style.opacity = enough ? 1 : 0.4;
}
$('buyYes').onclick = () => {
  if (!tryOn) return;
  const { cat, key } = tryOn;
  if (buy(profile, cat, key)) {
    audio.sfx('finish');
    vibrate([40, 40, 120]);
    tryOn = null;
    setPart(cat, key);
    renderTopbar();
  }
};
$('buyNo').onclick = () => { tryOn = null; renderGarage(); };
$('shopBtn').onclick = () => { shopMode = !shopMode; tryOn = null; renderGarage(); };

function renderCarSlots() {
  const el = $('carSlots');
  el.innerHTML = '';
  profile.cars.forEach((v, i) => {
    const b = document.createElement('button');
    b.className = 'car-slot' + (i === profile.carIdx ? ' sel' : '');
    b.innerHTML = `${BODIES[v.body].emoji}<i style="background:${v.color}"></i>`;
    b.onclick = () => {
      profile.carIdx = i;
      vehicle = profile.cars[i];
      tryOn = null;
      saveProfile(profile);
      send({ t: 'vehicle', vehicle });
      renderGarage();
    };
    if (i === profile.carIdx && profile.cars.length > 1) {
      const del = document.createElement('button');
      del.className = 'del';
      del.textContent = '✕';
      del.onclick = (e) => {
        e.stopPropagation();
        profile.cars.splice(i, 1);
        profile.carIdx = Math.max(0, i - 1);
        vehicle = profile.cars[profile.carIdx];
        saveProfile(profile);
        send({ t: 'vehicle', vehicle });
        renderGarage();
      };
      b.appendChild(del);
    }
    el.appendChild(b);
  });
  if (canAddCar(profile)) {
    const add = document.createElement('button');
    add.className = 'car-slot add';
    add.textContent = '＋';
    add.title = 'Нова кола';
    add.onclick = () => {
      profile.cars.push({ ...vehicle });
      profile.carIdx = profile.cars.length - 1;
      vehicle = profile.cars[profile.carIdx];
      saveProfile(profile);
      renderGarage();
    };
    el.appendChild(add);
  }
}

// бутон за част: заключените показват цена
function partButton(parent, cat, key, html, selected, extraCls = '') {
  const locked = !owns(profile, cat, key);
  if (shopMode && !locked) return null;
  const isTry = tryOn && tryOn.cat === cat && tryOn.key === key;
  const lockHtml = cat === 'color' ? '<span class="price">🔒</span>' : `<span class="price">🔒 ${price(cat, key)} 🪙</span>`;
  const b = optButton(parent, selected && !tryOn, html + (locked ? lockHtml : ''),
    () => setPart(cat, key), (locked ? ' locked' : '') + (isTry ? ' try' : '') + extraCls);
  return b;
}

function renderGarage() {
  if (!vehicle) return;
  renderCarSlots();
  $('shopBtn').classList.toggle('on', shopMode);
  $('shopBtn').textContent = shopMode ? '🔧 Обратно в гаража' : '🛒 Магазин';
  $('shopHint').textContent = shopMode
    ? `Имаш ${profile.coins} 🪙. Докосни нещо, за да го пробваш.`
    : '🔒 Заключените неща се купуват с монети 🪙 от състезанията.';
  const ob = $('o-body'); ob.innerHTML = '';
  for (const [k, b] of Object.entries(BODIES)) partButton(ob, 'body', k, `<span class="e">${b.emoji}</span>${b.name}`, vehicle.body === k);
  const oc = $('o-color'); oc.innerHTML = '';
  for (const c of ALL_COLORS) {
    const b = partButton(oc, 'color', c, '', vehicle.color === c);
    if (!b) continue;
    b.style.background = SPECIAL_COLORS[c]?.metal ? `linear-gradient(135deg, ${c}, #fff 50%, ${c})` : c;
    if (SPECIAL_COLORS[c]?.neon) b.style.boxShadow = `0 0 12px ${c}`;
    b.setAttribute('aria-label', SPECIAL_COLORS[c]?.name || c);
  }
  const ow = $('o-wheels'); ow.innerHTML = '';
  if (!shopMode) for (const [k, w] of Object.entries(WHEELS)) optButton(ow, vehicle.wheels === k, `${w.name}<small>${w.desc}</small>`, () => setPart('wheels', k));
  const oe = $('o-extra'); oe.innerHTML = '';
  const extraEmoji = { none: '➖', spoiler: '🪽', crown: '👑', horns: '🐂', flag: '🚩', duck: '🦆', party: '🥳', tophat: '🎩', unicorn: '🦄', antenna: '📡', propeller: '🚁' };
  for (const [k, x] of Object.entries(EXTRAS)) partButton(oe, 'extra', k, `<span class="e">${extraEmoji[k]}</span>${x.name}`, vehicle.extra === k);
  const ot = $('o-trail'); ot.innerHTML = '';
  for (const [k, t] of Object.entries(TRAILS)) partButton(ot, 'trail', k, `<span class="e">${t.emoji}</span>${t.name}`, vehicle.trail === k);
  const oh = $('o-horn'); oh.innerHTML = '';
  for (const [k, h] of Object.entries(HORNS)) {
    if (k === 'custom' && !localStorage.getItem('tpr-horn-rec')) continue;
    partButton(oh, 'horn', k, `<span class="e">${h.emoji}</span>${h.name}`, (vehicle.horn || 'classic') === k);
  }
  // в режим магазин скриваме празните раздели
  for (const id of ['o-body', 'o-color', 'o-wheels', 'o-extra', 'o-trail', 'o-horn']) {
    const empty = !$(id).children.length;
    $(id).classList.toggle('hidden', empty);
    $(id).previousElementSibling.classList.toggle('hidden', empty);
  }
  $('o-horn').nextElementSibling.classList.toggle('hidden', shopMode);
  const s = displayStats(shownVehicle());
  const row = (label, v) => `<span>${label}</span><div class="bar"><i style="width:${(v / 5) * 100}%"></i></div>`;
  $('stats').innerHTML = row('Скорост', s.speed) + row('Ускорение', s.accel) + row('Завиване', s.handling) + row('Тежест', s.weight);
  renderBuyBar();
  previewDirty = true;
}

$('readyBtn').onclick = () => {
  ready = true;
  send({ t: 'ready', ready: true });
  vibrate(30);
  show('s-wait');
};
$('backGarage').onclick = () => {
  ready = false;
  send({ t: 'ready', ready: false });
  show('s-garage');
};

function renderVip(trackKey) {
  $('vipBox').classList.toggle('hidden', !isVip);
  $('waitText').textContent = isVip ? 'Избери писта и натисни СТАРТ, когато всички са готови.' : 'Чакаме 👑 водача да стартира…';
  const tp = $('trackPick');
  tp.innerHTML = '';
  const list = hostTracks || Object.entries(TRACKS).map(([key, t]) => ({ key, name: t.name, emoji: t.emoji }));
  for (const t of list) {
    optButton(tp, t.key === trackKey, `<span class="e">${t.emoji}</span>${t.name}`, () => send({ t: 'pickTrack', key: t.key }));
  }
}
$('vipStart').onclick = () => send({ t: 'start' });
$('vipAgain').onclick = () => send({ t: 'again' });
$('vipLobby').onclick = () => send({ t: 'toLobby' });

// ---------- 3D преглед в гаража ----------
let previewRenderer = null, previewScene, previewCam, previewCar = null, previewDirty = true, previewRaf = 0;
function startPreview() {
  const canvas = $('preview');
  if (!previewRenderer) {
    previewRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    previewRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
    previewScene = new THREE.Scene();
    previewCam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    previewScene.add(new THREE.HemisphereLight('#ffffff', '#334455', 1.6));
    const d = new THREE.DirectionalLight('#ffffff', 2);
    d.position.set(4, 8, 6);
    previewScene.add(d);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshStandardMaterial({ color: '#1d3557' }));
    floor.rotation.x = -Math.PI / 2;
    previewScene.add(floor);
  }
  cancelAnimationFrame(previewRaf);
  const loop = (t) => {
    previewRaf = requestAnimationFrame(loop);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * previewRenderer.getPixelRatio())) {
      previewRenderer.setSize(w, h, false);
      previewCam.aspect = w / h;
      previewCam.updateProjectionMatrix();
    }
    if (previewDirty && vehicle) {
      if (previewCar) previewScene.remove(previewCar);
      previewCar = buildVehicle(shownVehicle());
      previewScene.add(previewCar);
      previewDirty = false;
    }
    if (previewCar) {
      previewCar.rotation.y = t * 0.0006;
      const prop = previewCar.userData.car.getObjectByName('propeller');
      if (prop) prop.rotation.y = t * 0.01;
    }
    previewCam.position.set(0, 3.2, 8.5);
    previewCam.lookAt(0, 0.9, 0);
    previewRenderer.render(previewScene, previewCam);
  };
  previewRaf = requestAnimationFrame(loop);
}
function stopPreview() { cancelAnimationFrame(previewRaf); }

// ================= Волан =================
const input = { left: false, right: false, gas: false, brake: false };
let autoGas = localStorage.getItem('tpr-autogas') !== '0';
let lastSent = '';

function sendInput() {
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (prefs.steer === 'tilt' && !steer) steer = Math.round(tiltSteer * 10) / 10;
  const gas = input.brake ? false : (autoGas || input.gas);
  const key = `${steer}|${gas}|${input.brake}`;
  if (key === lastSent) return;
  lastSent = key;
  send({ t: 'input', steer, gas, brake: input.brake });
}
// периодично повторение, ако нещо се е загубило
setInterval(() => { if (current === 's-race') { lastSent = ''; sendInput(); } }, 500);

function bindHold(id, key) {
  const el = $(id);
  const pointers = new Set();
  const update = () => {
    input[key] = pointers.size > 0;
    el.classList.toggle('down', input[key]);
    sendInput();
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    pointers.add(e.pointerId);
    vibrate(8);
    update();
  });
  const up = (e) => { pointers.delete(e.pointerId); update(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindHold('left', 'left');
bindHold('right', 'right');
bindHold('gas', 'gas');
bindHold('brake', 'brake');

$('weapon').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  send({ t: 'weapon' });
});

$('turbo').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  send({ t: 'turbo' });
});

function renderAutoGas() {
  $('autoGas').classList.toggle('on', autoGas);
  $('gas').classList.toggle('auto', autoGas);
  $('gas').textContent = autoGas ? 'АВТО' : 'ГАЗ';
}
$('autoGas').onclick = () => {
  autoGas = !autoGas;
  localStorage.setItem('tpr-autogas', autoGas ? '1' : '0');
  renderAutoGas();
  lastSent = '';
  sendInput();
};
renderAutoGas();

function renderToggles() {
  $('s-race').classList.toggle('view3d', view3d);
  $('viewToggle').classList.toggle('on', view3d);
  $('soundToggle').classList.toggle('on', !audio.muted);
  $('soundToggle').textContent = audio.muted ? '🔇' : '🔊';
}
$('viewToggle').onclick = () => {
  view3d = !view3d;
  localStorage.setItem('tpr-3d', view3d ? '1' : '0');
  renderToggles();
  if (current === 's-race' && view3d) view.start(); else view.stop();
};
$('soundToggle').onclick = () => {
  audio.setMuted(!audio.muted);
  if (audio.muted) audio.engineStop();
  renderToggles();
};
renderToggles();

// клавиатура (за тест от компютър)
const keyMap = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake' };
addEventListener('keydown', (e) => {
  if (current !== 's-race') return;
  if (e.key === ' ') { send({ t: 'turbo' }); return; }
  if (e.key === 'e' || e.key === 'Shift') { send({ t: 'weapon' }); return; }
  const k = keyMap[e.key];
  if (k) { input[k] = true; sendInput(); }
});
addEventListener('keyup', (e) => {
  const k = keyMap[e.key];
  if (k) { input[k] = false; sendInput(); }
});

let wakeLock = null;
async function enterRace() {
  show('s-race');
  Object.keys(input).forEach((k) => { input[k] = false; });
  lastSent = '';
  sendInput();
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* не е задължително */ }
}

function phoneCount(n) {
  const el = $('phoneCount');
  if (current !== 's-race') return;
  el.classList.remove('hidden');
  el.textContent = n > 0 ? n : 'GO!';
  audio.sfx(n > 0 ? 'beep' : 'go', { gap: 0.3 });
  vibrate(n > 0 ? 60 : 250);
  if (n <= 0) setTimeout(() => el.classList.add('hidden'), 700);
}

function updateHud(m) {
  $('rPos').textContent = m.pos;
  $('rTotal').textContent = '/' + m.total;
  $('rLap').textContent = m.finished ? '🏁' : `${m.lap}/${m.laps}`;
  $('rEng').textContent = '⚡' + m.engine;
  $('rTir').textContent = '🛞' + m.tires;
  $('rTurbo').textContent = m.turbo;
  const t = $('turbo');
  t.classList.toggle('empty', m.turbo === 0 && !m.turboActive);
  t.classList.toggle('active', !!m.turboActive);
  const w = $('weapon');
  lapsTotal = m.laps;
  if (m.ghost) {
    w.textContent = '👻';
    w.classList.add('boo');
    w.classList.toggle('wait', !m.booReady);
    w.classList.remove('empty', 'ready');
  } else {
    w.classList.remove('boo', 'wait');
    w.textContent = m.weapon ? WEAPONS[m.weapon].icon : '🎁';
    w.classList.toggle('empty', !m.weapon);
    w.classList.toggle('ready', !!m.weapon);
  }
  $('ghostBanner').classList.toggle('hidden', !m.ghost);
  if (m.mode === 'elim' && !m.finished) $('rLap').textContent = `${m.lap}/${m.laps} · 💀${m.alive}`;
}
let lapsTotal = 3;

const FX = {
  engine:  { text: '+⚡ ДВИГАТЕЛ!', color: '#ff8c1a', vib: [40, 30, 40] },
  tires:   { text: '+🛞 ГУМИ!',     color: '#52b788', vib: [40, 30, 40] },
  turbo:   { text: '+💨 ТУРБО!',    color: '#4cc9f0', vib: [40, 30, 40] },
  turboGo: { text: '💨💨💨',         color: '#ff9f1c', vib: [200] },
  onTv:    { text: '📺 Ти си на екрана!', color: '#ffffff', vib: [30, 30, 30] },
  boost:   { text: '⏩ БУУСТ!',      color: '#4cc9f0', vib: [60] },
  hit:     { text: '💥 БАМ!',        color: '#ff6b6b', vib: [150, 50, 150] },
  oil:     { text: '🌀 Масло!',      color: '#b388ff', vib: [80, 40, 80, 40, 80] },
  shieldBreak: { text: '🛡️ Щитът те спаси!', color: '#4cc9f0', vib: [60] },
  eliminated: { text: '💀 Отпадна! Сега си призрак 👻', color: '#c77dff', vib: [300, 100, 300] },
  fall:    { text: '🕳️ Пропадна!',  color: '#ff8c1a', vib: [200, 60, 200] },
  spooked: { text: '👻 Призрак те изплаши!', color: '#c77dff', vib: [80, 40, 80] },
  trackChange: { text: '🪨 Трасето се промени!', color: '#ff8c1a', vib: [60, 40, 60] },
};
const FX_SOUND = {
  weapon: 'tires', fire: 'turboGo', hitConfirmed: 'finish', shieldBreak: 'bump', thrown: 'whoosh',
  eliminated: 'hit', fall: 'hit', spooked: 'oil', boo: 'oil', trackChange: 'bump',
};
function onFx(m) {
  let f = FX[m.kind];
  if (m.kind === 'lap') f = { text: m.lap === lapsTotal ? '🔔 ПОСЛЕДНА ОБИКОЛКА!' : `Обиколка ${m.lap}`, color: '#ffd60a', vib: [100] };
  if (m.kind === 'trackChange') f = { ...FX.trackChange, text: m.stage === 1 ? '🪨 Свлачище! Внимавай – трасето се промени!' : '🕳️ Пътят пропадна! Заобиколи дупките!' };
  if (m.kind === 'boo') f = { text: m.scared ? `👻 БУ! Изплаши ${m.scared}!` : '👻 БУ!', color: '#c77dff', vib: [40] };
  if (m.kind === 'finish') {
    f = { text: `🏁 ${m.place}-во място!`, color: '#ffd60a', vib: [100, 50, 100, 50, 300] };
    // след финала ставаш публика и можеш да хвърляш по другите
    setTimeout(() => {
      if (phase === 'race' && current === 's-race') { audience = true; showSpec(); }
    }, 2500);
  }
  if (m.kind === 'weapon') f = { text: `🎁 ${WEAPONS[m.weapon].icon} ${WEAPONS[m.weapon].name}!`, color: '#ff4fa3', vib: [30, 30, 60] };
  if (m.kind === 'fire') f = m.weapon === 'shield' ? { text: '🛡️ Щит!', color: '#4cc9f0', vib: [40] } : null;
  if (m.kind === 'hitConfirmed') f = { text: `🎯 Уцели ${m.victim}!`, color: '#ffd60a', vib: [50, 30, 50, 30, 150] };
  if (FX_SOUND[m.kind]) audio.sfx(FX_SOUND[m.kind], { gap: 0.1 });
  if (!f) return;
  toast(f.text, f.color, f.vib);
  audio.sfx(m.kind, { gap: 0.1 });
}

function toast(text, color, vib) {
  const el = current === 's-spec' ? $('specToast') : $('toast');
  el.textContent = text;
  el.style.color = color;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  if (vib) vibrate(vib);
}

function showResults(m) {
  wakeLock?.release?.().catch(() => {});
  audio.engineStop();
  $('vipRes').classList.toggle('hidden', !isVip);
  $('resWait').classList.toggle('hidden', isVip);
  $('resAward').textContent = m.award || '';
  $('resAward').classList.toggle('hidden', !m.award);
  $('resTeam').textContent = m.teamLine || '';
  $('resTeam').classList.toggle('hidden', !m.teamLine);
  $('resPhotoBox').classList.add('hidden');
  let recText = m.record ? `🏆 Нов рекорд на пистата: ${m.record}!` : '';
  const pb = !m.spectator && m.rawTime && m.mode !== 'elim' && savePB(m);
  if (pb) recText = (recText ? recText + ' ' : '') + `👻 Нов личен рекорд: ${fmt(m.rawTime)}!`;
  const gain = applyResults(profile, m);
  if (pb && addBadge(profile, 'record')) gain.badges.push('record');
  $('resCoins').innerHTML = `+${gain.total} 🪙 <small>${gain.earned.map(([k, c]) => `${k} +${c}`).join(' · ')}</small>`
    + gain.badges.map((b) => `<small>🎖️ Нова значка: ${BADGES[b].icon} ${BADGES[b].name}!</small>`).join('');
  $('resCoins').classList.remove('hidden');
  if (gain.badges.length) setTimeout(() => audio.sfx('victory'), 600);
  renderTopbar();
  $('resRecord').textContent = recText;
  $('resRecord').classList.toggle('hidden', !recText);
  if (m.spectator) {
    $('resEmoji').textContent = '🍿';
    $('resPlace').textContent = m.winner ? `Победител: ${m.winner}` : 'Край на състезанието';
    $('resTime').textContent = `Твоите попадения: ${m.hits}`;
    $('resChamp').classList.add('hidden');
    show('s-results');
    return;
  }
  const emoji = m.place === 1 ? '🏆' : m.place === 2 ? '🥈' : m.place === 3 ? '🥉' : '🏁';
  $('resEmoji').textContent = emoji;
  $('resPlace').textContent = `${m.place}-во място от ${m.total}`;
  $('resTime').textContent = m.finished ? `Време: ${m.time}` : m.ghost ? '💀 Отпадна – но беше страшен призрак!' : 'Не успя да завършиш навреме';
  const ch = m.champ;
  $('resChamp').classList.toggle('hidden', !ch);
  if (ch) {
    $('resChamp').innerHTML = `🏆 Шампионат: <b>+${ch.points} т.</b> · общо <b>${ch.total} т.</b> · ${ch.standing}-во място`
      + (ch.last ? `<br>👑 Шампион: <b>${escapeText(ch.champion)}</b>` : '');
  }
  if (m.nextLabel) $('vipAgain').textContent = m.nextLabel;
  if (m.place === 1 || (ch && ch.last && ch.standing === 1)) audio.sfx('victory');
  show('s-results');
}

function escapeText(t) {
  const d = document.createElement('div');
  d.textContent = t;
  return d.innerHTML;
}

// ================= Публика =================
let raceCars = new Map();
let lastSnap = null;
let specTrack = null;
let dropKind = 'cow';
let energy = { charges: 0, max: 2, regen: 0 };

let hostSettings = {};
let hostTracks = null;
function showSpec() {
  show('s-spec');
  $('specText').textContent = hostSettings.audience === false
    ? '🍿 Домакинът изключи хвърлянето този път – гледай и се забавлявай!'
    : phase === 'race' || phase === 'countdown'
      ? (audience ? '🏁 Ти финишира (или чакаш) – сега си публика. Хвърляй по другите! 😈' : 'Изненадай пилотите! 😈')
      : spectator ? 'Чакаме състезанието… Пилотите си правят колите.' : 'Чакаме…';
  $('dropPick').classList.toggle('hidden', hostSettings.audience === false);
  renderDropPick();
  renderEnergy();
  requestAnimationFrame(drawSpecMap);
}

function setupSpecMap(key) {
  if (!key || specTrack?.key === key) return;
  const data = buildTrackData(TRACKS[key]);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of data.pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  specTrack = { key, data, minX, maxX, minZ, maxZ };
}

function specTransform(cv) {
  const t = specTrack;
  const pad = 26 * devicePixelRatio;
  const sc = Math.min((cv.width - pad * 2) / (t.maxX - t.minX), (cv.height - pad * 2) / (t.maxZ - t.minZ));
  const ox = (cv.width - (t.maxX - t.minX) * sc) / 2, oz = (cv.height - (t.maxZ - t.minZ) * sc) / 2;
  return (x, z) => [ox + (x - t.minX) * sc, oz + (z - t.minZ) * sc];
}

function drawSpecMap() {
  const cv = $('specMap');
  if (!specTrack || current !== 's-spec') return;
  const w = Math.round(cv.clientWidth * devicePixelRatio), h = Math.round(cv.clientHeight * devicePixelRatio);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d');
  const tf = specTransform(cv);
  const dpr = devicePixelRatio;
  g.clearRect(0, 0, w, h);
  g.lineJoin = 'round';
  g.beginPath();
  specTrack.data.pts.forEach((p, i) => { const [x, y] = tf(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.closePath();
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 26 * dpr; g.stroke();
  g.strokeStyle = '#5c677d'; g.lineWidth = 18 * dpr; g.stroke();
  const [sx, sy] = tf(specTrack.data.pts[0].x, specTrack.data.pts[0].z);
  g.fillStyle = '#fff'; g.fillRect(sx - 6 * dpr, sy - 6 * dpr, 12 * dpr, 12 * dpr);
  if (!lastSnap) return;
  g.font = `${18 * dpr}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const icons = { cow: '🐄', barrel: '🛢️', oil: '🌀', rocket: '🚀', bomb: '💣', boom: '💥' };
  for (const [, kind, x, z, y] of lastSnap.o || []) {
    const [px, py] = tf(x, z);
    if (y > 0.3) { g.globalAlpha = 0.5; }
    g.fillText(icons[kind] || '•', px, py);
    g.globalAlpha = 1;
  }
  g.font = `bold ${12 * dpr}px sans-serif`;
  for (const [id, x, z] of lastSnap.c) {
    const info = raceCars.get(id);
    const [px, py] = tf(x, z);
    g.fillStyle = info?.color || '#fff';
    g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr;
    g.beginPath(); g.arc(px, py, 8 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
    if (info) {
      g.fillStyle = '#fff';
      g.fillText(info.name.slice(0, 8), px, py - 16 * dpr);
    }
  }
}

function renderDropPick() {
  const el = $('dropPick');
  el.innerHTML = '';
  for (const [k, d] of Object.entries(DROPS)) {
    optButton(el, dropKind === k, `<span class="e">${d.icon}</span>${d.name}`, () => { dropKind = k; renderDropPick(); });
  }
}

function renderEnergy() {
  const max = energy.max || 2;
  $('charges').textContent = '●'.repeat(energy.charges) + '○'.repeat(Math.max(0, max - energy.charges));
  $('chargeBar').style.width = `${energy.charges >= max ? 100 : Math.round(energy.regen * 100)}%`;
}

$('specMap').addEventListener('pointerdown', (e) => {
  if (!specTrack || phase !== 'race') {
    specToast('Изчакай състезанието да започне!', '#fff');
    return;
  }
  if (energy.charges <= 0) {
    specToast('⏳ Зарежда се… изчакай малко', '#ffd60a');
    return;
  }
  const cv = $('specMap');
  const r = cv.getBoundingClientRect();
  const px = (e.clientX - r.left) * devicePixelRatio, py = (e.clientY - r.top) * devicePixelRatio;
  const tf = specTransform(cv);
  let best = -1, bestD = Infinity;
  specTrack.data.pts.forEach((p, i) => {
    const [x, y] = tf(p.x, p.z);
    const d = (x - px) ** 2 + (y - py) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  if (Math.sqrt(bestD) > 40 * devicePixelRatio) {
    specToast('Докосни върху пистата 👆', '#fff');
    return;
  }
  send({ t: 'drop', kind: dropKind, idx: best });
  energy.charges--;
  renderEnergy();
  audio.sfx('whoosh');
  vibrate(40);
  specToast(`${DROPS[dropKind].icon} Пада!`, '#ffd60a');
});

function specToast(text, color) {
  const el = $('specToast');
  el.textContent = text;
  el.style.color = color;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

// автоматично влизане, ако вече знаем името и стаята
if (roomFromUrl && $('name').value) {
  // нека играчът потвърди името си с едно натискане
  $('joinBtn').focus();
}

// ================= Клаксон =================
function playMyHorn() {
  audio.unlock();
  const kind = vehicle?.horn || 'classic';
  if (kind === 'custom') {
    if (!myHornBuf) audio.decodeClip(localStorage.getItem('tpr-horn-rec')).then((b) => { myHornBuf = b; audio.horn('custom', 0.7, b); });
    else audio.horn('custom', 0.7, myHornBuf);
  } else audio.horn(kind, 0.7);
}
let myHornBuf = null;
$('hornBtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  send({ t: 'horn' });
  playMyHorn();
  vibrate(20);
});
addEventListener('keydown', (e) => { if (current === 's-race' && (e.key === 'h' || e.key === 'х')) { send({ t: 'horn' }); playMyHorn(); } });

function sendHornClip() {
  const data = localStorage.getItem('tpr-horn-rec');
  if (data) send({ t: 'hornClip', data });
}

// запис с микрофона (работи само на https или localhost)
const canRecord = !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
$('recInfo').textContent = canRecord
  ? 'До 2 секунди – викни, пей или мяучи!'
  : 'Записът с микрофон работи само в онлайн версията (https).';
$('recBtn').disabled = !canRecord;
let recorderMic = null;
$('recBtn').onclick = async () => {
  if (recorderMic) { recorderMic.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const rec = new MediaRecorder(stream);
    recorderMic = rec;
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      recorderMic = null;
      $('recBtn').classList.remove('recording');
      $('recBtn').textContent = '🎤 Запиши отново';
      const blob = new Blob(chunks, { type: rec.mimeType });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      const b64 = btoa(bin);
      if (b64.length > 380000) { $('recInfo').textContent = 'Записът е твърде дълъг – опитай по-кратко.'; return; }
      try { localStorage.setItem('tpr-horn-rec', b64); } catch { $('recInfo').textContent = 'Няма място за записа.'; return; }
      myHornBuf = null;
      $('recInfo').textContent = '✅ Записано! Избран е „Моят глас“.';
      sendHornClip();
      setPart('horn', 'custom');
      playMyHorn();
    };
    rec.start();
    $('recBtn').classList.add('recording');
    $('recBtn').textContent = '⏺ Записва… (натисни за стоп)';
    setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 2000);
  } catch {
    $('recInfo').textContent = 'Няма достъп до микрофона.';
  }
};

// ================= Отбори =================
const TEAM_INFO = [{ name: 'Червени', icon: '🔴' }, { name: 'Сини', icon: '🔵' }];
function renderTeams(m) {
  $('teamBox').classList.toggle('hidden', !m.teams);
  if (!m.teams) return;
  const tp = $('teamPick');
  tp.innerHTML = '';
  TEAM_INFO.forEach((t, i) => optButton(tp, m.team === i, `<span class="e">${t.icon}</span>${t.name}`, () => send({ t: 'team', team: i })));
}

// ================= Личен рекорд (призрак на телефона) =================
let raceInfo = null;
let myPath = [], myPathNext = 0;
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const pbKey = () => raceInfo ? `tpr-pb2-${raceInfo.track}-${raceInfo.laps}` : '';
function loadPB() {
  try { return JSON.parse(localStorage.getItem(pbKey())); } catch { return null; }
}
function recordMyPath(m) {
  if (phase !== 'race' || spectator || !raceInfo) return;
  const me = m.c.find((c) => c[0] === myId);
  if (!me || m.rt < myPathNext) return;
  while (myPathNext <= m.rt) {
    myPath.push([Math.round(me[1] * 10) / 10, Math.round(me[2] * 10) / 10, Math.round(me[3] * 100) / 100]);
    myPathNext += 0.1;
  }
}
function savePB(m) {
  const old = loadPB();
  if (old && old.time <= m.rawTime) return false;
  if (myPath.length < 20) return false;
  try { localStorage.setItem(pbKey(), JSON.stringify({ time: m.rawTime, path: myPath, step: 0.1, vehicle })); } catch { return false; }
  return true;
}

// ================= Снимка =================
let photoUrl = null;
$('shareBtn').onclick = async () => {
  if (!photoUrl) return;
  const blob = await (await fetch(photoUrl)).blob();
  const file = new File([blob], 'turbo-party-race.jpg', { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Turbo Party Race', text: 'Вижте финала ни! 🏁' }); return; } catch { /* отказано */ }
  }
  const a = document.createElement('a');
  a.href = photoUrl;
  a.download = 'turbo-party-race.jpg';
  a.click();
};

// ================= Горна лента, профил, настройки =================
function renderTopbar() {
  $('tbAvatar').textContent = profile.avatar;
  $('tbName').textContent = profile.name || 'Профил';
  $('tbCoins').textContent = profile.coins;
}
function openOverlay(id) {
  if (current !== 's-profile' && current !== 's-settings') overlayFrom = current;
  screens.forEach((x) => $(x).classList.toggle('hidden', x !== id));
  current = id;
  stopPreview();
  if (id === 's-profile') renderProfile();
  if (id === 's-settings') renderSettings();
}
function closeOverlay() {
  const back = overlayFrom || 's-join';
  overlayFrom = null;
  show(back);
  if (back === 's-garage') renderGarage();
}
$('tbProfile').onclick = () => openOverlay('s-profile');
$('tbSettings').onclick = () => openOverlay('s-settings');
document.querySelectorAll('.back-btn').forEach((b) => { b.onclick = closeOverlay; });

function renderProfile() {
  $('pName').value = profile.name;
  const ap = $('avatarPick');
  ap.innerHTML = '';
  for (const a of AVATARS) {
    const b = document.createElement('button');
    b.textContent = a;
    b.className = a === profile.avatar ? 'sel' : '';
    b.onclick = () => {
      profile.avatar = a;
      saveProfile(profile);
      send({ t: 'avatar', avatar: a });
      renderProfile();
      renderTopbar();
      vibrate(10);
    };
    ap.appendChild(b);
  }
  const st = profile.stats;
  const rows = [
    ['Състезания', st.races], ['Победи', st.wins], ['На подиума', st.podiums], ['Попадения', st.hits],
    ['Попадения от публиката', st.specHits], ['Шампионати', st.champs], ['Монети', profile.coins], ['Покупки', st.bought],
  ];
  $('statGrid').innerHTML = rows.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
  $('badgeGrid').innerHTML = Object.entries(BADGES).map(([k, b]) =>
    `<div class="badge ${profile.badges.includes(k) ? '' : 'off'}"><span>${b.icon}</span>${b.name}</div>`).join('');
}
$('pNameSave').onclick = () => {
  const n = $('pName').value.trim().slice(0, 12);
  if (!n) return;
  profile.name = n;
  $('name').value = n;
  saveProfile(profile);
  send({ t: 'rename', name: n });
  renderTopbar();
  vibrate(20);
  $('pNameSave').textContent = '✅';
  setTimeout(() => { $('pNameSave').textContent = 'Запази'; }, 1200);
};

// ---------- настройки ----------
function seg(el, options, value, onPick) {
  el.innerHTML = '';
  for (const [k, label] of options) {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = k === value ? 'on' : '';
    b.onclick = () => { onPick(k); renderSettings(); vibrate(10); };
    el.appendChild(b);
  }
}
function renderSettings() {
  $('volSfx').value = Math.round(audio.volumes.sfx * 100);
  $('volEngine').value = Math.round(audio.volumes.engine * 100);
  $('vibToggle').textContent = prefs.vib ? 'ВКЛ' : 'ИЗКЛ';
  $('vibToggle').classList.toggle('on', prefs.vib);
  seg($('steerMode'), [['buttons', '◀ ▶ Бутони'], ['tilt', '📱 Накланяне']], prefs.steer, async (k) => {
    if (k === 'tilt' && !(await enableTilt())) return;
    prefs.steer = k; savePrefs(); applySteerMode();
  });
  $('sensRow').classList.toggle('hidden', prefs.steer !== 'tilt');
  $('invertRow').classList.toggle('hidden', prefs.steer !== 'tilt');
  $('invertToggle').textContent = prefs.invert ? 'ВКЛ' : 'ИЗКЛ';
  $('invertToggle').classList.toggle('on', !!prefs.invert);
  $('sens').value = Math.round(prefs.sens * 100);
  $('tiltNote').textContent = tiltNote;
  seg($('quality'), [['low', 'Ниска'], ['med', 'Средна'], ['high', 'Висока']], prefs.quality, (k) => {
    prefs.quality = k; savePrefs(); view.setQuality(k);
  });
  seg($('langPick'), [['bg', 'Български'], ['en', 'English']], getLang(), (k) => { prefs.lang = k; savePrefs(); applyLang(); });
}
$('volSfx').oninput = () => audio.setVolumes({ sfx: $('volSfx').value / 100 });
$('volEngine').oninput = () => audio.setVolumes({ engine: $('volEngine').value / 100 });
$('vibToggle').onclick = () => { prefs.vib = !prefs.vib; savePrefs(); renderSettings(); vibrate(30); };
$('invertToggle').onclick = () => { prefs.invert = !prefs.invert; savePrefs(); renderSettings(); };
$('sens').oninput = () => { prefs.sens = $('sens').value / 100; savePrefs(); };

// ---------- управление с накланяне ----------
let tiltNote = '';
let tiltSteer = 0;
let tiltOn = false;
async function enableTilt() {
  if (!('DeviceMotionEvent' in window)) { tiltNote = 'Този телефон не поддържа накланяне.'; return false; }
  try {
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      const r = await DeviceMotionEvent.requestPermission();
      if (r !== 'granted') { tiltNote = 'Няма разрешение за сензора за движение.'; return false; }
    }
  } catch {
    tiltNote = 'На iPhone накланянето работи само в онлайн версията (https).';
    return false;
  }
  tiltNote = 'Дръж телефона като волан и го накланяй наляво-надясно.';
  startTilt();
  return true;
}
function startTilt() {
  if (tiltOn) return;
  tiltOn = true;
  addEventListener('devicemotion', (e) => {
    const g = e.accelerationIncludingGravity;
    if (!g || prefs.steer !== 'tilt') return;
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0);
    // хоризонтално: волан по оста Y, вертикално: по оста X
    let v = angle === 90 ? g.y : angle === -90 || angle === 270 ? -g.y : -g.x;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) v = -v;
    if (prefs.invert) v = -v;
    v = v / 9.8; // -1..1
    const dead = 0.06;
    v = Math.abs(v) < dead ? 0 : (v - Math.sign(v) * dead);
    tiltSteer = Math.max(-1, Math.min(1, v * 2.4 * prefs.sens));
    sendInput();
  });
}
function applySteerMode() {
  $('s-race').classList.toggle('tilt', prefs.steer === 'tilt');
  if (prefs.steer === 'tilt') startTilt();
}
applySteerMode();
view.setQuality(prefs.quality);
function applyLang() { setLang(prefs.lang); }
renderTopbar();
show('s-join');

// ================= Редактор на писти (за 👑 водача) =================
let phoneEditor = null, phoneEdResult = null;
$('drawBtn').onclick = () => {
  show('s-editor');
  if (!phoneEditor) {
    phoneEditor = new TrackEditor($('edCanvas'), (r) => {
      phoneEdResult = r;
      $('edStatus').textContent = r.ok ? `✅ Готово! Дължина: ${Math.round(r.data.length)} м.` : r.reason;
      $('edStatus').className = 'ed-status ' + (r.ok ? 'ok' : r.reason ? 'bad' : '');
      $('edSave').disabled = !r.ok;
    });
  } else { phoneEditor.resize(); phoneEditor.clear(); }
  renderEdThemes();
};
function renderEdThemes() {
  const el = $('edThemes');
  el.innerHTML = '';
  for (const [k, t] of Object.entries(THEME_INFO)) {
    optButton(el, phoneEditor.theme === k, `<span class="e">${t.emoji}</span>${t.name}`, () => { phoneEditor.setTheme(k); renderEdThemes(); });
  }
}
$('edSave').onclick = () => {
  if (!phoneEdResult?.ok) return;
  send({ t: 'customTrack', points: phoneEdResult.def.points, theme: phoneEditor.theme, name: $('edName').value.trim() || `${profile.name} – писта` });
  vibrate([30, 30, 80]);
  show('s-wait');
};
$('edBack').onclick = () => show(phase === 'lobby' ? 's-wait' : current);
