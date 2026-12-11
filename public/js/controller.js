// Телефонът: вход, гараж, волан и резултати.
import * as THREE from 'three';
import { BODIES, WHEELS, EXTRAS, COLORS, buildVehicle, displayStats, sanitizeVehicle } from './vehicles.js';
import { TRACKS } from './tracks.js';
import { PhoneView } from './phoneview.js';
import { GameAudio } from './audio.js';

// ---------- 3D изглед и звук ----------
const view = new PhoneView(document.getElementById('raceView'));
let view3d = localStorage.getItem('tpr-3d') !== '0';
const audio = new GameAudio({ music: false });
addEventListener('pointerdown', () => audio.unlock(), true);

const $ = (id) => document.getElementById(id);
const screens = ['s-join', 's-garage', 's-wait', 's-race', 's-results', 's-msg'];
function show(id) {
  screens.forEach((s) => $(s).classList.toggle('hidden', s !== id));
  current = id;
  if (id === 's-garage') startPreview(); else stopPreview();
  if (id === 's-race' && view3d) view.start(); else view.stop();
  if (id !== 's-race') audio.engineStop();
}
let current = 's-join';

const params = new URLSearchParams(location.search);
const roomFromUrl = (params.get('room') || '').toUpperCase();
if (roomFromUrl) { $('code').value = roomFromUrl; $('codeWrap').classList.add('hidden'); }
$('name').value = localStorage.getItem('tpr-name') || '';

let vehicle = (() => {
  try { return sanitizeVehicle(JSON.parse(localStorage.getItem('tpr-vehicle'))); } catch { return null; }
})();
const hadSavedVehicle = !!localStorage.getItem('tpr-vehicle');

// ================= Мрежа =================
let ws = null;
let myId = null;
let roomCode = null;
let phase = 'lobby';
let isVip = false;
let racing = false;
let ready = false;
let reconnectTimer = null;

function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }

function connect() {
  const name = $('name').value.trim() || 'Играч';
  roomCode = ($('code').value || '').trim().toUpperCase();
  if (roomCode.length !== 4) { $('joinErr').textContent = 'Въведи 4-буквения код от екрана.'; return; }
  localStorage.setItem('tpr-name', name);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => {
    const savedId = sessionStorage.getItem('tpr-id-' + roomCode);
    send({ t: 'join', code: roomCode, name, id: savedId });
  };
  ws.onmessage = (e) => handle(JSON.parse(e.data));
  ws.onclose = () => {
    if (current === 's-join') return;
    message('📡', 'Връзката прекъсна', 'Опитваме да се свържем отново…');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, 1500);
  };
}

function handle(m) {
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
      if (hadSavedVehicle && vehicle) send({ t: 'vehicle', vehicle });
      else { vehicle = sanitizeVehicle(m.vehicle); }
      renderGarage();
      break;
    case 'phase':
      onPhase(m);
      break;
    case 'count':
      phoneCount(m.n);
      break;
    case 'race':
      view.setup(m, myId);
      break;
    case 'snap':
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
  if (phase === 'lobby') {
    if (prev !== 'lobby') ready = false;
    show(ready ? 's-wait' : 's-garage');
    renderVip(m.track);
  } else if (phase === 'countdown' || phase === 'race') {
    if (racing) {
      if (current !== 's-race') enterRace();
    } else {
      message('🏎️', 'Състезанието вече тече', 'Ще караш в следващото! Междувременно си направи колата.');
    }
  } else if (phase === 'results') {
    $('vipRes').classList.toggle('hidden', !isVip);
    $('resWait').classList.toggle('hidden', isVip);
    if (!racing) message('🏁', 'Състезанието свърши', 'Скоро започва ново!');
  }
}

function message(emoji, title, text) {
  $('msgEmoji').textContent = emoji;
  $('msgTitle').textContent = title;
  $('msgText').textContent = text;
  show('s-msg');
}

$('joinBtn').onclick = () => { audio.unlock(); $('joinErr').textContent = ''; connect(); };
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

function setPart(key, val) {
  vehicle = { ...vehicle, [key]: val };
  localStorage.setItem('tpr-vehicle', JSON.stringify(vehicle));
  send({ t: 'vehicle', vehicle });
  renderGarage();
  navigator.vibrate?.(10);
}

function renderGarage() {
  if (!vehicle) return;
  const ob = $('o-body'); ob.innerHTML = '';
  for (const [k, b] of Object.entries(BODIES)) {
    optButton(ob, vehicle.body === k, `<span class="e">${b.emoji}</span>${b.name}`, () => setPart('body', k));
  }
  const oc = $('o-color'); oc.innerHTML = '';
  for (const c of COLORS) {
    const b = optButton(oc, vehicle.color === c, '', () => setPart('color', c));
    b.style.background = c;
    b.setAttribute('aria-label', c);
  }
  const ow = $('o-wheels'); ow.innerHTML = '';
  for (const [k, w] of Object.entries(WHEELS)) {
    optButton(ow, vehicle.wheels === k, `${w.name}<small>${w.desc}</small>`, () => setPart('wheels', k));
  }
  const oe = $('o-extra'); oe.innerHTML = '';
  const extraEmoji = { none: '➖', spoiler: '🪽', crown: '👑', horns: '🐂', flag: '🚩', duck: '🦆' };
  for (const [k, x] of Object.entries(EXTRAS)) {
    optButton(oe, vehicle.extra === k, `<span class="e">${extraEmoji[k]}</span>${x.name}`, () => setPart('extra', k));
  }
  const s = displayStats(vehicle);
  const row = (label, v) => `<span>${label}</span><div class="bar"><i style="width:${(v / 5) * 100}%"></i></div>`;
  $('stats').innerHTML = row('Скорост', s.speed) + row('Ускорение', s.accel) + row('Завиване', s.handling) + row('Тежест', s.weight);
  previewDirty = true;
}

$('readyBtn').onclick = () => {
  ready = true;
  send({ t: 'ready', ready: true });
  navigator.vibrate?.(30);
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
  for (const [k, t] of Object.entries(TRACKS)) {
    optButton(tp, k === trackKey, `<span class="e">${t.emoji}</span>${t.name}`, () => send({ t: 'pickTrack', key: k }));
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
      previewCar = buildVehicle(vehicle);
      previewScene.add(previewCar);
      previewDirty = false;
    }
    if (previewCar) previewCar.rotation.y = t * 0.0006;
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
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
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
    navigator.vibrate?.(8);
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
  navigator.vibrate?.(n > 0 ? 60 : 250);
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
}

const FX = {
  engine:  { text: '+⚡ ДВИГАТЕЛ!', color: '#ff8c1a', vib: [40, 30, 40] },
  tires:   { text: '+🛞 ГУМИ!',     color: '#52b788', vib: [40, 30, 40] },
  turbo:   { text: '+💨 ТУРБО!',    color: '#4cc9f0', vib: [40, 30, 40] },
  turboGo: { text: '💨💨💨',         color: '#ff9f1c', vib: [200] },
  onTv:    { text: '📺 Ти си на екрана!', color: '#ffffff', vib: [30, 30, 30] },
  boost:   { text: '⏩ БУУСТ!',      color: '#4cc9f0', vib: [60] },
  hit:     { text: '💥 БАМ!',        color: '#ff6b6b', vib: [150, 50, 150] },
  oil:     { text: '🌀 Масло!',      color: '#b388ff', vib: [80, 40, 80, 40, 80] },
};
function onFx(m) {
  let f = FX[m.kind];
  if (m.kind === 'lap') f = { text: m.lap === 3 ? '🔔 ПОСЛЕДНА ОБИКОЛКА!' : `Обиколка ${m.lap}`, color: '#ffd60a', vib: [100] };
  if (m.kind === 'finish') f = { text: `🏁 ${m.place}-во място!`, color: '#ffd60a', vib: [100, 50, 100, 50, 300] };
  if (!f) return;
  const el = $('toast');
  el.textContent = f.text;
  el.style.color = f.color;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  navigator.vibrate?.(f.vib);
  audio.sfx(m.kind, { gap: 0.1 });
}

function showResults(m) {
  const emoji = m.place === 1 ? '🏆' : m.place === 2 ? '🥈' : m.place === 3 ? '🥉' : '🏁';
  $('resEmoji').textContent = emoji;
  $('resPlace').textContent = `${m.place}-во място от ${m.total}`;
  $('resTime').textContent = m.finished ? `Време: ${m.time}` : 'Не успя да завършиш навреме';
  $('vipRes').classList.toggle('hidden', !isVip);
  $('resWait').classList.toggle('hidden', isVip);
  wakeLock?.release?.().catch(() => {});
  audio.engineStop();
  if (m.place === 1) audio.sfx('victory');
  show('s-results');
}

// автоматично влизане, ако вече знаем името и стаята
if (roomFromUrl && $('name').value) {
  // нека играчът потвърди името си с едно натискане
  $('joinBtn').focus();
}
