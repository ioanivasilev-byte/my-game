// Телефонът: вход, гараж, волан и резултати.
import * as THREE from 'three';
import { BODIES, WHEELS, EXTRAS, COLORS, buildVehicle, displayStats, sanitizeVehicle } from './vehicles.js';
import { TRACKS, SAMPLES, buildTrackData } from './tracks.js';
import { WEAPONS, DROPS } from './combat.js';
import { PhoneView } from './phoneview.js';
import { GameAudio } from './audio.js';

// ---------- 3D изглед и звук ----------
const view = new PhoneView(document.getElementById('raceView'));
let view3d = localStorage.getItem('tpr-3d') !== '0';
const audio = new GameAudio({ music: false });
addEventListener('pointerdown', () => audio.unlock(), true);

const $ = (id) => document.getElementById(id);
const screens = ['s-join', 's-garage', 's-wait', 's-race', 's-spec', 's-results', 's-msg'];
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
let spectator = false;   // влязъл е като публика
let audience = false;    // пилот, който е финиширал / чака – временно е публика

function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }

function connect(asSpectator = spectator) {
  spectator = asSpectator;
  const name = $('name').value.trim() || 'Играч';
  roomCode = ($('code').value || '').trim().toUpperCase();
  if (roomCode.length !== 4) { $('joinErr').textContent = 'Въведи 4-буквения код от екрана.'; return; }
  localStorage.setItem('tpr-name', name);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => {
    const savedId = sessionStorage.getItem('tpr-id-' + roomCode);
    send({ t: 'join', code: roomCode, name, id: savedId, spectator });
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
      if (!spectator) view.setup(m, myId);
      raceCars = new Map(m.cars.map((c) => [c.id, { name: c.name, color: c.vehicle.color }]));
      setupSpecMap(m.track);
      break;
    case 'snap':
      lastSnap = m;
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
  const w = $('weapon');
  w.textContent = m.weapon ? WEAPONS[m.weapon].icon : '🎁';
  w.classList.toggle('empty', !m.weapon);
  w.classList.toggle('ready', !!m.weapon);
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
  shieldBreak: { text: '🛡️ Щитът те спаси!', color: '#4cc9f0', vib: [60] },
};
const FX_SOUND = { weapon: 'tires', fire: 'turboGo', hitConfirmed: 'finish', shieldBreak: 'bump', thrown: 'whoosh' };
function onFx(m) {
  let f = FX[m.kind];
  if (m.kind === 'lap') f = { text: m.lap === 3 ? '🔔 ПОСЛЕДНА ОБИКОЛКА!' : `Обиколка ${m.lap}`, color: '#ffd60a', vib: [100] };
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
  const el = current === 's-spec' ? $('specToast') : $('toast');
  el.textContent = f.text;
  el.style.color = f.color;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  navigator.vibrate?.(f.vib);
  audio.sfx(m.kind, { gap: 0.1 });
}

function showResults(m) {
  wakeLock?.release?.().catch(() => {});
  audio.engineStop();
  $('vipRes').classList.toggle('hidden', !isVip);
  $('resWait').classList.toggle('hidden', isVip);
  $('resAward').textContent = m.award || '';
  $('resAward').classList.toggle('hidden', !m.award);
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
  $('resTime').textContent = m.finished ? `Време: ${m.time}` : 'Не успя да завършиш навреме';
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

function showSpec() {
  show('s-spec');
  $('specText').textContent = phase === 'race' || phase === 'countdown'
    ? (audience ? '🏁 Ти финишира (или чакаш) – сега си публика. Хвърляй по другите! 😈' : 'Изненадай пилотите! 😈')
    : spectator ? 'Чакаме състезанието… Пилотите си правят колите.' : 'Чакаме…';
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
  navigator.vibrate?.(40);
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
