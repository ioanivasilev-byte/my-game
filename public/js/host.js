// Главен екран: 3D сцена, симулация на състезанието, лоби и резултати.
import * as THREE from 'three';
import { TRACKS, SAMPLES, nearestIndex } from './tracks.js';
import { buildVehicle, physicsStats, sanitizeVehicle, defaultVehicle, BODIES } from './vehicles.js';
import { buildWorld, disposeWorld, updateObstacles, animateItems, syncCarMesh as syncShared, makeLabel as makeSharedLabel } from './world.js';
import { Director, SHOT_NAMES } from './director.js';
import { GameAudio } from './audio.js';
import { Combat, WEAPONS, DROPS } from './combat.js';
import { Recorder } from './replay.js';
import { PropSync } from './props.js';

const LAPS = 3;
const MAX_PLAYERS = 8;
const CAR_RADIUS = 1.4;
const ITEM_RESPAWN = 7;
const MAX_ENGINE = 5, MAX_TIRES = 5, MAX_TURBO = 3;
const ITEM_INFO = {
  engine: { icon: '⚡', name: 'Двигател', color: '#ff8c1a' },
  tires:  { icon: '🛞', name: 'Гуми',     color: '#52b788' },
  turbo:  { icon: '💨', name: 'Турбо',    color: '#3a86ff' },
  box:    { icon: '🎁', name: 'Кутия',    color: '#ff4fa3' },
};
const BOX_RESPAWN = 4;
// точки като във Формула 1
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4];
const CHAMP_RACES = 3;
// публика: заряди за хвърляне
const MAX_CHARGES = 2;
const CHARGE_TIME = 12;
const BOT_NAMES = ['Бот Пешо', 'Бот Гошо', 'Бот Мими', 'Бот Тошко', 'Бот Ваня', 'Бот Кольо', 'Бот Ели', 'Бот Митко'];

const $ = (id) => document.getElementById(id);

// ================= Мрежа =================
let ws;
const net = {
  to(id, m) { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'to', id, m })); },
  all(m) { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'all', m })); },
};

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'host' }));
  ws.onclose = () => $('disconnected').classList.remove('hidden');
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'room') {
      $('roomCode').textContent = msg.code;
      $('joinUrl').textContent = msg.joinUrl;
      $('qr').src = `/qr.svg?text=${encodeURIComponent(msg.joinUrl)}`;
    } else if (msg.t === 'join') onJoin(msg.id, msg.name, msg.spectator);
    else if (msg.t === 'leave') onLeave(msg.id);
    else if (msg.t === 'msg') onPlayerMsg(msg.id, msg.m);
  };
}

// ================= Сцена =================
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 3000);
const hemi = new THREE.HemisphereLight('#cfe8ff', '#5a5040', 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4dd', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
sun.shadow.camera.far = 600;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ================= Състояние =================
const state = {
  phase: 'lobby',           // lobby | countdown | race | replay | results
  mode: 'single',           // single | champ
  champ: null,              // { order: [писти], round, points: Map(id -> точки), names }
  finalRanking: null,
  leaderId: null,
  trackKey: 'valley',
  track: null,              // данни от buildTrackData
  world: null,              // THREE.Group на пистата
  obstacles: [],
  items: [],
  time: 0,
  raceTime: 0,
  countdown: 0,
  finishOrder: [],
  endTimer: -1,
  vipId: null,
};
const players = new Map(); // id -> player
const spectators = new Map(); // id -> { id, name, charges, regen, hits, connected }

// ================= Звук =================
const audio = new GameAudio({ music: true });
audio.music('lobby');
const vol = (p) => (p.bot ? 0.45 : 1);
function renderSoundBtn() {
  const b = $('soundBtn');
  b.textContent = !audio.ctx ? '🔇 Кликни за звук' : audio.muted ? '🔇 Звук: изкл. (M)' : '🔊 Звук: вкл. (M)';
  b.classList.toggle('off', !audio.ready || audio.muted);
}
let justUnlocked = false;
addEventListener('pointerdown', () => { justUnlocked = !audio.ctx; audio.unlock(); renderSoundBtn(); setTimeout(renderSoundBtn, 300); }, true);
addEventListener('keydown', (e) => {
  const first = !audio.ctx;
  audio.unlock();
  if ((e.key === 'm' || e.key === 'м') && !first) audio.setMuted(!audio.muted);
  renderSoundBtn();
}, true);
$('soundBtn').onclick = () => {
  // първото натискане само включва звука
  if (!justUnlocked) audio.setMuted(!audio.muted);
  justUnlocked = false;
  renderSoundBtn();
};
renderSoundBtn();
let botCounter = 0;

// ================= Писта =================
function loadTrack(key) {
  state.trackKey = key;
  disposeWorld(scene, state.w);
  const w = buildWorld(scene, key, { hemi });
  state.w = w;
  state.track = w.data;
  state.world = w.world;
  state.obstacles = w.obstacles;
  state.items = w.items;

  drawMinimapBase();
  placeCarsOnGrid();
  renderTrackCards();
}

// ================= Играчи =================
function newPlayer(id, name, bot = false) {
  const vehicle = defaultVehicle();
  const p = {
    id, name, bot, vehicle, ready: bot, connected: true,
    input: { steer: 0, gas: false, brake: false },
    racing: false,
    mesh: null, label: null,
    car: null,
    botLane: 0, botSkill: 0.88 + Math.random() * 0.12, botThink: 0,
  };
  players.set(id, p);
  rebuildMesh(p);
  return p;
}

function rebuildMesh(p) {
  const old = p.mesh;
  p.mesh = buildVehicle(p.vehicle);
  p.label = makeLabel(p);
  p.mesh.add(p.label);
  if (old) {
    p.mesh.position.copy(old.position);
    p.mesh.rotation.copy(old.rotation);
    scene.remove(old);
  }
  scene.add(p.mesh);
  p.mesh.visible = state.phase === 'lobby' || p.racing;
  if (p.car) p.car.stats = physicsStats(p.vehicle);
}

function makeLabel(p) { return makeSharedLabel(p.name, p.vehicle.color); }

function onJoin(id, name, spectator = false) {
  if (spectator || spectators.has(id)) return onSpectatorJoin(id, name);
  let p = players.get(id);
  if (p) { // повторно свързване
    p.connected = true;
    p.name = name;
  } else {
    if (humanCount() + botCount() >= MAX_PLAYERS) removeOneBot();
    p = newPlayer(id, name);
    feed(`${name} влезе в играта`, p.vehicle.color);
    audio.sfx('join');
  }
  if (!state.vipId || !players.get(state.vipId)?.connected) state.vipId = id;
  net.to(id, { t: 'welcome', vehicle: p.vehicle, name: p.name });
  if (p.racing && state.phase !== 'lobby') net.to(id, raceInitMsg());
  if (state.phase === 'lobby') placeCarsOnGrid();
  sendPhase();
  renderLobby();
}

function onSpectatorJoin(id, name) {
  let s = spectators.get(id);
  if (s) { s.connected = true; s.name = name; }
  else {
    s = { id, name, charges: 1, regen: 0, hits: 0, connected: true };
    spectators.set(id, s);
    feed(`🍿 ${name} е в публиката`, '#ffd60a');
    audio.sfx('join');
  }
  net.to(id, { t: 'welcome', spectator: true, name });
  if (state.phase !== 'lobby') net.to(id, raceInitMsg());
  sendPhase();
  renderLobby();
}

function onLeave(id) {
  if (spectators.has(id)) {
    spectators.get(id).connected = false;
    if (state.phase === 'lobby') spectators.delete(id);
    renderLobby();
    return;
  }
  const p = players.get(id);
  if (!p) return;
  if (state.phase === 'lobby' || !p.racing) {
    scene.remove(p.mesh);
    players.delete(id);
  } else {
    p.connected = false; // колата спира, но остава в класирането
    p.input = { steer: 0, gas: false, brake: false };
  }
  if (state.vipId === id) {
    const next = [...players.values()].find((q) => !q.bot && q.connected);
    state.vipId = next ? next.id : null;
  }
  if (state.phase === 'lobby') placeCarsOnGrid();
  sendPhase();
  renderLobby();
}

function onPlayerMsg(id, m) {
  if (spectators.has(id)) return onSpectatorMsg(spectators.get(id), m);
  const p = players.get(id);
  if (!p) return;
  switch (m.t) {
    case 'vehicle':
      p.vehicle = sanitizeVehicle(m.vehicle);
      rebuildMesh(p);
      if (state.phase === 'lobby') placeCarsOnGrid();
      renderLobby();
      break;
    case 'ready':
      p.ready = !!m.ready;
      renderLobby();
      break;
    case 'input':
      p.input.steer = Math.max(-1, Math.min(1, Number(m.steer) || 0));
      p.input.gas = !!m.gas;
      p.input.brake = !!m.brake;
      break;
    case 'turbo':
      useTurbo(p);
      break;
    case 'weapon':
      fireWeapon(p);
      break;
    case 'drop':
      // финиширалите и чакащите също могат да хвърлят
      if (!p.racing || p.car?.finished) throwDrop(thrower(p), m);
      break;
    case 'skip':
      if (id === state.vipId && state.phase === 'replay') endReplay();
      break;
    case 'pickTrack':
      if (id === state.vipId && state.phase === 'lobby' && TRACKS[m.key]) {
        loadTrack(m.key);
        sendPhase();
      }
      break;
    case 'start':
      if (id === state.vipId && state.phase === 'lobby') startRace();
      break;
    case 'again':
      if (id === state.vipId && state.phase === 'results') nextRace();
      break;
    case 'mode':
      if (id === state.vipId && state.phase === 'lobby') setMode(m.mode);
      break;
    case 'toLobby':
      if (id === state.vipId && state.phase === 'results') toLobby();
      break;
  }
}

function onSpectatorMsg(s, m) {
  if (m.t === 'drop') throwDrop(s, m);
}

// всеки, който хвърля (зрител или играч извън състезанието), има заряди
function thrower(p) {
  if (!p.thrower) p.thrower = { id: p.id, name: p.name, charges: 1, regen: 0, hits: 0, connected: true, player: true };
  p.thrower.connected = p.connected;
  return p.thrower;
}

function throwDrop(s, m) {
  if (state.phase !== 'race' || !DROPS[m.kind] || s.charges <= 0) return;
  const idx = Number(m.idx);
  if (!Number.isFinite(idx)) return;
  if (!combat.drop({ id: s.id, name: s.name }, m.kind, idx, Math.random() * 2 - 1)) return;
  s.charges--;
  s.drops = (s.drops || 0) + 1;
  feed(`🍿 ${s.name} хвърли ${DROPS[m.kind].icon} ${DROPS[m.kind].name}!`, '#ffd60a');
  sendEnergy(s);
}

function allThrowers() {
  const list = [...spectators.values()];
  for (const p of players.values()) if (p.thrower) list.push(p.thrower);
  return list;
}

function sendEnergy(s) {
  if (s.connected) net.to(s.id, { t: 'energy', charges: s.charges, max: MAX_CHARGES, regen: Math.round(s.regen * 100) / 100 });
}

let energyTimer = 0;
function updateEnergy(dt) {
  energyTimer -= dt;
  const send = energyTimer <= 0;
  if (send) energyTimer = 0.5;
  // заряди имат зрителите и играчите, които не карат или са финиширали
  for (const p of players.values()) if (!p.bot && (!p.racing || p.car?.finished)) thrower(p);
  for (const s of allThrowers()) {
    if (s.charges < MAX_CHARGES) {
      s.regen += dt / CHARGE_TIME;
      if (s.regen >= 1) { s.regen = 0; s.charges++; }
    } else s.regen = 0;
    if (send) {
      const p = players.get(s.id);
      if (!p || !p.racing || p.car?.finished) sendEnergy(s);
    }
  }
}

const humanCount = () => [...players.values()].filter((p) => !p.bot).length;
const botCount = () => [...players.values()].filter((p) => p.bot).length;

function addBot() {
  if (players.size >= MAX_PLAYERS || state.phase !== 'lobby') return;
  const used = new Set([...players.values()].map((p) => p.name));
  const name = BOT_NAMES.find((n) => !used.has(n)) || `Бот ${++botCounter}`;
  const p = newPlayer(`bot${++botCounter}`, name, true);
  p.vehicle.extra = ['none', 'spoiler', 'crown', 'horns', 'flag', 'duck'][Math.floor(Math.random() * 6)];
  rebuildMesh(p);
  placeCarsOnGrid();
  renderLobby();
}

function removeOneBot() {
  const bot = [...players.values()].reverse().find((p) => p.bot);
  if (bot) { scene.remove(bot.mesh); players.delete(bot.id); }
}

function sendPhase() {
  const base = {
    t: 'phase', phase: state.phase, track: state.trackKey, laps: LAPS, mode: state.mode,
    round: state.champ ? state.champ.round + 1 : 0, rounds: CHAMP_RACES,
  };
  players.forEach((p) => {
    if (!p.bot) net.to(p.id, { ...base, vip: p.id === state.vipId, racing: p.racing });
  });
  spectators.forEach((s) => { if (s.connected) net.to(s.id, { ...base, vip: false, racing: false, spectator: true }); });
}

// ================= Лоби UI =================
function renderTrackCards() {
  const wrap = $('trackCards');
  wrap.innerHTML = '';
  for (const [key, t] of Object.entries(TRACKS)) {
    const el = document.createElement('div');
    el.className = 'track-card' + (key === state.trackKey ? ' selected' : '');
    el.innerHTML = `<div class="emoji">${t.emoji}</div><div class="name">${t.name}</div><div class="desc">${t.desc}</div>`;
    el.onclick = () => { if (state.phase === 'lobby') { loadTrack(key); sendPhase(); } };
    wrap.appendChild(el);
  }
}

function renderLobby() {
  const list = $('playerList');
  list.innerHTML = '';
  for (const p of players.values()) {
    const li = document.createElement('li');
    const status = p.bot ? '🤖' : p.ready ? '✅ готов' : '🔧 гараж';
    const crown = p.id === state.vipId ? '👑 ' : '';
    li.innerHTML = `<span class="dot" style="background:${p.vehicle.color}"></span>
      <span>${crown}${escapeHtml(p.name)} <span class="car">${BODIES[p.vehicle.body].emoji}</span></span>
      <span class="status">${status}</span>`;
    const kick = document.createElement('button');
    kick.className = 'kick'; kick.textContent = '✕'; kick.title = 'Премахни';
    kick.onclick = () => {
      if (p.bot) { scene.remove(p.mesh); players.delete(p.id); placeCarsOnGrid(); renderLobby(); }
      else ws.send(JSON.stringify({ t: 'kick', id: p.id }));
    };
    li.appendChild(kick);
    list.appendChild(li);
  }
  $('playerCount').textContent = `${players.size}/${MAX_PLAYERS}`;
  const specs = [...spectators.values()].filter((sp) => sp.connected);
  $('specCount').textContent = specs.length
    ? `🍿 Публика (${specs.length}): ${specs.map((sp) => sp.name).join(', ')}`
    : '🍿 Публиката влиза от същия QR код и хвърля изненади по пистата!';
  const humans = humanCount();
  const notReady = [...players.values()].filter((p) => !p.bot && !p.ready).length;
  $('startBtn').disabled = players.size === 0;
  $('addBot').disabled = players.size >= MAX_PLAYERS;
  $('lobbyHint').textContent = players.size === 0
    ? 'Чакаме играчи… Сканирай QR кода!'
    : humans === 0
      ? 'Само ботове? Сканирай QR кода, за да караш и ти!'
      : notReady > 0
        ? `${notReady} още си правят колата… 👑 водачът може да стартира от телефона.`
        : 'Всички са готови! Натисни СТАРТ (или 👑 от телефона).';
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

$('addBot').onclick = addBot;
$('startBtn').onclick = () => startRace();
$('againBtn').onclick = () => nextRace();
$('lobbyBtn').onclick = () => toLobby();

// ================= Старт / подреждане =================
function gridSlot(k) {
  const data = state.track;
  const mps = data.length / SAMPLES;
  const row = Math.floor(k / 2);
  const idx = (SAMPLES - Math.round((7 + row * 8) / mps)) % SAMPLES;
  const side = k % 2 === 0 ? 1 : -1;
  const d = side * data.halfWidth * 0.4 + (row % 2 ? -1 : 1) * 0.8;
  const pos = data.pts[idx].clone().addScaledVector(data.normals[idx], d);
  const angle = Math.atan2(data.tangents[idx].x, data.tangents[idx].z);
  return { pos, angle, idx };
}

function placeCarsOnGrid() {
  if (!state.track) return;
  let k = 0;
  for (const p of players.values()) {
    const slot = gridSlot(k++);
    p.mesh.position.copy(slot.pos);
    p.mesh.rotation.set(0, slot.angle, 0);
    p.mesh.visible = true;
  }
}

// двигателят се чува според колата, която камерата показва
function updateEngineSound() {
  if (state.phase !== 'race' && state.phase !== 'countdown') return;
  const shot = director.shot;
  const p = shot?.target || ranking()[0];
  if (!p?.car) return;
  const close = shot?.target ? 1 : 0.5;
  audio.engineSet(Math.abs(p.car.speed) / 40, p.car.turboTime > 0 || p.car.boost > 0, close);
}

function startRace() {
  if (players.size === 0) return;
  audio.music(null);
  state.phase = 'countdown';
  state.countdown = 3.5;
  state.raceTime = 0;
  state.finishOrder = [];
  state.endTimer = -1;
  state.finalRanking = null;
  state.leaderId = null;
  if (state.mode === 'champ' && !state.champ) setupChamp();
  if (state.champ && state.trackKey !== state.champ.order[state.champ.round]) loadTrack(state.champ.order[state.champ.round]);
  combat.reset();
  recorder.reset();
  props.clear();
  replayDyn = [];
  $('hud').classList.remove('replaying');
  for (const p of players.values()) if (p.thrower) { p.thrower.hits = 0; p.thrower.drops = 0; }
  spectators.forEach((sp) => { sp.hits = 0; sp.drops = 0; sp.charges = 1; sp.regen = 0; });
  state.items.forEach((it) => { it.active = true; it.timer = 0; it.mesh.visible = true; });
  let k = 0;
  // разбъркан стартов ред
  const order = [...players.values()].sort(() => Math.random() - 0.5);
  for (const p of order) {
    const slot = gridSlot(k++);
    p.racing = true;
    p.mesh.visible = true;
    p.input = { steer: 0, gas: false, brake: false };
    p.car = {
      x: slot.pos.x, z: slot.pos.z, heading: slot.angle, speed: 0, vx: 0, vz: 0,
      idx: slot.idx, lapsDone: -1, finished: false, finishTime: 0, place: 0,
      stun: 0, spin: 0, spinDir: 1, oilCd: 0, boost: 0, turboTime: 0, hitCd: 0,
      engine: 0, tires: 0, turbo: 0, collected: 0, weapon: null, weaponT: 0, shield: 0,
      stats: physicsStats(p.vehicle),
      wheelSpin: 0, lean: 0, lastHudSent: 0,
    };
    p.mesh.position.copy(slot.pos);
    p.mesh.rotation.set(0, slot.angle, 0);
  }
  $('lobby').classList.add('hidden');
  $('results').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('feed').innerHTML = '';
  director.reset();
  sendPhase();
  net.all(raceInitMsg());
  players.forEach((p) => { delete p.thrower; });
}

function raceInitMsg() {
  return {
    t: 'race', track: state.trackKey, laps: LAPS, time: state.time,
    phases: state.obstacles.map((o) => o.phase),
    cars: racers().map((p) => ({ id: p.id, name: p.name, vehicle: p.vehicle })),
  };
}

// Снимка на състезанието за 3D изгледа на телефоните (~20 пъти в секунда).
let snapTimer = 0;
const r2 = (v) => Math.round(v * 100) / 100;
function sendSnapshot(dt) {
  snapTimer -= dt;
  if (snapTimer > 0) return;
  snapTimer = 0.05;
  const c = racers().map((p) => [p.id, ...carTuple(p)]);
  const it = state.items.map((i) => (i.active ? 1 : 0)).join('');
  net.all({ t: 'snap', tm: r2(state.time), c, it, o: combat.snapshot() });
}

function toLobby() {
  state.phase = 'lobby';
  state.champ = null;
  combat.reset();
  props.clear();
  replayDyn = [];
  $('hud').classList.remove('replaying');
  for (const [id, sp] of spectators) if (!sp.connected) spectators.delete(id);
  audio.engineStop();
  audio.music('lobby');
  director.reset();
  director.lock = null;
  players.forEach((p) => { if (p.label) p.label.visible = true; });
  for (const [id, p] of players) {
    if (!p.bot && !p.connected) { scene.remove(p.mesh); players.delete(id); continue; }
    p.racing = false;
    p.car = null;
    p.ready = p.bot;
  }
  placeCarsOnGrid();
  $('results').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  renderLobby();
  sendPhase();
}

function showResults() {
  state.phase = 'results';
  audio.music(null);
  audio.song = null;
  audio.engineStop();
  audio.sfx('victory');
  setTimeout(() => { if (state.phase === 'results') audio.music('lobby'); }, 3500);
  director.lock = null;
  director.cut(director.choose());
  const ranked = (state.finalRanking || ranking()).filter((p) => p.car);
  const ch = state.champ;
  // точки за шампионата
  if (state.mode === 'champ' && ch && !ch.scored?.has(ch.round)) {
    ch.scored = ch.scored || new Set();
    ch.scored.add(ch.round);
    ranked.forEach((p, i) => {
      ch.points.set(p.id, (ch.points.get(p.id) || 0) + (POINTS[i] || 0));
      ch.names.set(p.id, { name: p.name, color: p.vehicle.color, bot: p.bot });
    });
  }
  const champLast = !!ch && ch.round >= CHAMP_RACES - 1;
  const standings = ch ? [...ch.points.entries()].sort((a, b) => b[1] - a[1]) : [];

  $('resultsTitle').textContent = ch
    ? (champLast ? '🏆 Шампионатът приключи!' : `🏁 Състезание ${ch.round + 1} от ${CHAMP_RACES}`)
    : '🏆 Резултати';
  const list = $('resultList');
  list.innerHTML = '';
  const medals = ['🥇', '🥈', '🥉'];
  ranked.forEach((p, i) => {
    const c = p.car;
    const time = c.finished ? formatTime(c.finishTime) : 'не завърши';
    const li = document.createElement('li');
    li.innerHTML = `<span class="medal">${medals[i] || i + 1 + '.'}</span>
      <span class="dot" style="background:${p.vehicle.color}"></span>
      <span class="nm">${escapeHtml(p.name)}</span>
      <span class="ups">⚡${c.engine} 🛞${c.tires}</span>
      <span class="time">${time}</span>
      ${ch ? `<span class="pts">+${POINTS[i] || 0}</span>` : ''}`;
    list.appendChild(li);
  });

  // класиране в шампионата
  const box = $('champBox');
  box.classList.toggle('hidden', !ch);
  if (ch) {
    const champ = standings[0] && ch.names.get(standings[0][0]);
    box.innerHTML = `<h2>${champLast && champ ? `👑 Шампион: ${escapeHtml(champ.name)}!` : 'Класиране в шампионата'}</h2>
      <ol class="standings">${standings.map(([id, pts], i) => {
        const n = ch.names.get(id);
        return `<li><span class="pos">${i + 1}</span><span class="dot" style="background:${n.color}"></span>
          <span class="nm">${escapeHtml(n.name)}</span><span class="pts">${pts} т.</span></li>`;
      }).join('')}</ol>
      ${champLast ? '' : `<p class="next">Следва: ${TRACKS[ch.order[ch.round + 1]].emoji} ${TRACKS[ch.order[ch.round + 1]].name}</p>`}`;
  }

  // награда за публиката
  const best = allThrowers().filter((t) => t.hits > 0).sort((a, b) => b.hits - a.hits)[0];
  const award = best ? `😈 Най-зловреден зрител: ${best.name} (${best.hits} ${best.hits === 1 ? 'попадение' : 'попадения'})` : '';
  $('audienceAward').textContent = award;
  $('audienceAward').classList.toggle('hidden', !best);

  const nextLabel = !ch ? 'Още едно! 🔁' : champLast ? 'Нов шампионат 🏆' : 'Следваща писта ▶';
  $('againBtn').textContent = nextLabel;

  ranked.forEach((p, i) => {
    if (p.bot) return;
    const c = p.car;
    const standing = ch ? standings.findIndex(([id]) => id === p.id) + 1 : 0;
    net.to(p.id, {
      t: 'results', place: i + 1, total: ranked.length, finished: c.finished,
      time: c.finished ? formatTime(c.finishTime) : '',
      champ: ch ? { points: POINTS[i] || 0, total: ch.points.get(p.id) || 0, standing, last: champLast,
        champion: standings[0] ? ch.names.get(standings[0][0]).name : '' } : null,
      nextLabel, award,
    });
  });
  spectators.forEach((sp) => {
    if (sp.connected) net.to(sp.id, { t: 'results', spectator: true, hits: sp.hits, award, winner: ranked[0]?.name || '' });
  });
  $('hud').classList.add('hidden');
  $('results').classList.remove('hidden');
  sendPhase();
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(2).padStart(5, '0');
  return `${m}:${s}`;
}

// ================= Физика =================
function racers() { return [...players.values()].filter((p) => p.racing && p.car); }

function progress(p) {
  const c = p.car;
  if (c.finished) return 1000 - c.place;
  return c.lapsDone + c.idx / SAMPLES;
}

function ranking() {
  return racers().sort((a, b) => progress(b) - progress(a));
}

function useTurbo(p) {
  const c = p.car;
  if (!c || state.phase !== 'race' || c.finished || c.turbo <= 0 || c.turboTime > 0) return;
  c.turbo--;
  c.turboTime = 2.2;
  if (!p.bot) net.to(p.id, { t: 'fx', kind: 'turboGo' });
  audio.sfx('turboGo', { vol: vol(p), gap: 0.2 });
}

function stepCar(p, dt) {
  const c = p.car;
  const data = state.track;
  const st = c.stats;
  const racing = state.phase === 'race';

  c.stun = Math.max(0, c.stun - dt);
  c.spin = Math.max(0, c.spin - dt);
  c.oilCd = Math.max(0, c.oilCd - dt);
  c.hitCd = Math.max(0, c.hitCd - dt);
  c.boost = Math.max(0, c.boost - dt);
  c.turboTime = Math.max(0, c.turboTime - dt);
  c.shield = Math.max(0, (c.shield || 0) - dt);

  let inp = p.input;
  if (!racing || c.finished || c.stun > 0 || c.spin > 0 || !p.connected) inp = { steer: 0, gas: false, brake: false };
  if (c.finished) inp = { steer: p.bot ? 0 : p.input.steer, gas: false, brake: false };

  // повърхност
  let mud = 1;
  for (const o of state.obstacles) {
    if (o.type === 'mud' && dist2(c.x, c.z, o.x, o.z) < o.r * o.r) mud = 1 - 0.55 * st.mudResist;
  }

  let maxS = st.maxSpeed * (1 + 0.08 * c.engine) * (p.bot ? p.botSkill : 1);
  if (c.boost > 0) maxS *= 1.3;
  if (c.turboTime > 0) maxS *= 1.55;
  maxS *= mud;
  const acc = st.accel * (1 + 0.1 * c.tires);
  const turn = st.turnRate * (1 + 0.06 * c.tires);
  const grip = st.grip * data.def.grip * (1 + 0.06 * c.tires);

  if (inp.gas) c.speed += acc * dt * (c.turboTime > 0 ? 2.5 : 1);
  else if (inp.brake) c.speed -= (c.speed > 0 ? 45 : 16) * dt;
  else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 9 * dt);
  if (c.boost > 0 || c.turboTime > 0) c.speed += (maxS - c.speed) * 2.5 * dt;
  if (c.speed > maxS) c.speed = Math.max(maxS, c.speed - 35 * dt);
  if (c.speed < -12) c.speed = -12;

  const steerFactor = Math.max(-1, Math.min(1, c.speed / 8));
  c.heading -= inp.steer * turn * steerFactor * dt;
  if (c.spin > 0) {
    c.heading += c.spinDir * 9 * dt;
    c.speed *= 1 - 1.2 * dt;
  }
  if (c.stun > 0) c.speed *= 1 - 2 * dt;

  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  const k = 1 - Math.exp(-grip * dt * (c.spin > 0 ? 0.15 : 1));
  c.vx += (fx * c.speed - c.vx) * k;
  c.vz += (fz * c.speed - c.vz) * k;
  c.x += c.vx * dt;
  c.z += c.vz * dt;

  // стени на пистата
  const prev = c.idx;
  c.idx = nearestIndex(data, c.x, c.z, c.idx);
  const P = data.pts[c.idx], N = data.normals[c.idx];
  const lat = (c.x - P.x) * N.x + (c.z - P.z) * N.z;
  const lim = data.halfWidth - 1.0;
  if (Math.abs(lat) > lim) {
    const sgn = Math.sign(lat);
    const over = Math.abs(lat) - lim;
    c.x -= N.x * over * sgn;
    c.z -= N.z * over * sgn;
    const vn = c.vx * N.x + c.vz * N.z;
    if (vn * sgn > 0) {
      c.vx -= N.x * vn * 1.4;
      c.vz -= N.z * vn * 1.4;
      c.speed *= 0.93;
    }
  }

  // обиколки
  const di = c.idx - prev;
  if (di < -SAMPLES / 2) onLineCrossed(p, +1);
  else if (di > SAMPLES / 2) onLineCrossed(p, -1);

  if (racing && !c.finished) {
    obstacleCollisions(p);
    combat.collide(p);
    itemPickups(p);
  }
}

function onLineCrossed(p, dir) {
  const c = p.car;
  c.lapsDone += dir;
  if (dir > 0 && c.lapsDone >= LAPS && !c.finished && state.phase === 'race') {
    c.finished = true;
    c.finishTime = state.raceTime;
    state.finishOrder.push(p.id);
    c.place = state.finishOrder.length;
    feed(`🏁 ${p.name} финишира ${c.place}-${c.place === 1 ? 'ви' : c.place === 2 ? 'ри' : 'ти'}!`, p.vehicle.color);
    if (!p.bot) net.to(p.id, { t: 'fx', kind: 'finish', place: c.place });
    audio.sfx('finish', { gap: 0.5 });
    if (c.place === 1) {
      audio.sfx('cheer');
      recorder.event(state.time, 9.5, `🏁 ${p.name} печели!`, [p.id], 'finish');
    }
    director.event('finish', p);
    if (state.endTimer < 0) state.endTimer = 25; // останалите имат 25 сек да завършат
  } else if (dir > 0 && c.lapsDone > 0 && c.lapsDone < LAPS) {
    if (!p.bot) net.to(p.id, { t: 'fx', kind: 'lap', lap: c.lapsDone + 1 });
    if (c.lapsDone === LAPS - 1) feed(`${p.name}: последна обиколка!`, p.vehicle.color);
    if (c.lapsDone === LAPS - 1 && audio.song !== 'final') { audio.music('final'); audio.sfx('lap'); }
  }
}

function dist2(ax, az, bx, bz) { return (ax - bx) ** 2 + (az - bz) ** 2; }

const HIT_NAMES = {
  rocket: '🚀 ракета', bomb: '💣 бомба', cow: '🐄 крава', barrel: '🛢️ бъчви', direct: 'пряко попадение', oil: '🌀 масло',
};

// Щитът поема един удар. Връща true, ако щитът е спрял удара.
function shieldBlocks(p) {
  const c = p.car;
  if (!(c.shield > 0)) return false;
  c.shield = 0;
  spawnBurst(c.x, c.z, '#4cc9f0');
  if (!p.bot) net.to(p.id, { t: 'fx', kind: 'shieldBreak' });
  audio.sfx('bump', { vol: vol(p), gap: 0.1 });
  feed(`🛡️ Щитът спаси ${p.name}!`, p.vehicle.color);
  return true;
}

// src: { owner: играч с оръжие } или { by: зрител } – за точките и повторенията
function hit(p, kind, nx, nz, power, src = null) {
  const c = p.car;
  if (c.hitCd > 0) return false;
  c.hitCd = 0.4;
  if (kind !== 'slider' && kind !== 'barrel' && shieldBlocks(p)) return false;
  const big = kind === 'hammer' || kind === 'rocket' || kind === 'bomb' || kind === 'direct';
  c.vx += nx * power;
  c.vz += nz * power;
  c.speed *= big ? 0.15 : 0.5;
  c.stun = big ? (kind === 'direct' ? 1.1 : 0.85) : kind === 'cow' ? 0.5 : 0.25;
  if (!p.bot) net.to(p.id, { t: 'fx', kind: 'hit' });
  audio.sfx(big ? 'hit' : 'bump', { vol: vol(p), gap: 0.12 });
  if (kind === 'hammer') {
    feed(`💥 ${p.name} отнесе чука!`, p.vehicle.color);
    director.event('hammer', p);
    recorder.event(state.time, 6 + (p.bot ? 0 : 1), `💥 ${p.name} отнесе чука!`, [p.id]);
  }
  if (src) credit(p, kind, src);
  return true;
}

function spinOut(p, src = null) {
  const c = p.car;
  if (c.oilCd > 0) return false;
  c.oilCd = 2;
  if (shieldBlocks(p)) return true;
  c.spin = 0.9 * c.stats.oilResist;
  c.spinDir = Math.random() < 0.5 ? -1 : 1;
  if (!p.bot) net.to(p.id, { t: 'fx', kind: 'oil' });
  audio.sfx('oil', { vol: vol(p), gap: 0.3 });
  if (src) credit(p, 'oil', src);
  return true;
}

function credit(victim, kind, src) {
  const what = HIT_NAMES[kind] || kind;
  if (src.by) {
    // зрител
    const s = spectators.get(src.by.id) || players.get(src.by.id)?.thrower;
    if (s) s.hits++;
    feed(`🍿 ${src.by.name} уцели ${victim.name} (${what})!`, '#ffd60a');
    net.to(src.by.id, { t: 'fx', kind: 'hitConfirmed', victim: victim.name });
    recorder.event(state.time, 8 + (victim.bot ? 0 : 1), `🍿 ${src.by.name} уцели ${victim.name}!`, [victim.id]);
    audio.sfx('cheer', { vol: 0.5, gap: 1 });
  } else if (src.owner && src.owner !== victim) {
    const o = src.owner;
    feed(`${what.split(' ')[0]} ${o.name} уцели ${victim.name}!`, o.vehicle.color);
    if (!o.bot) net.to(o.id, { t: 'fx', kind: 'hitConfirmed', victim: victim.name });
    recorder.event(state.time, 7 + (victim.bot && o.bot ? 0 : 1), `${what.split(' ')[0]} ${o.name} уцели ${victim.name}!`, [victim.id, o.id]);
  }
}

function fireWeapon(p) {
  const c = p.car;
  if (!c || state.phase !== 'race' || c.finished || !c.weapon) return;
  const w = combat.useWeapon(p);
  if (!w) return;
  if (!p.bot) net.to(p.id, { t: 'fx', kind: 'fire', weapon: w });
  audio.sfx(w === 'rocket' ? 'turboGo' : w === 'shield' ? 'tires' : 'click', { vol: vol(p), gap: 0.1 });
  if (w === 'rocket') feed(`🚀 ${p.name} изстреля ракета!`, p.vehicle.color);
  if (w === 'shield') feed(`🛡️ ${p.name} пусна щит`, p.vehicle.color);
}

function obstacleCollisions(p) {
  const c = p.car;
  for (const o of state.obstacles) {
    switch (o.type) {
      case 'hammer': {
        const hx = o.x + o.n.x * o.headD, hz = o.z + o.n.z * o.headD;
        const r = 1.9 + CAR_RADIUS;
        const d2 = dist2(c.x, c.z, hx, hz);
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 1;
          let nx = (c.x - hx) / d, nz = (c.z - hz) / d;
          c.x = hx + nx * r; c.z = hz + nz * r;
          // удар по посока на люлеенето
          const swing = Math.sign(o.headV) || 1;
          nx += o.n.x * swing * 1.5; nz += o.n.z * swing * 1.5;
          const l = Math.hypot(nx, nz);
          hit(p, 'hammer', nx / l, nz / l, 22 / c.stats.mass);
        }
        break;
      }
      case 'slider': {
        // локални координати спрямо центъра на пистата в тази точка
        const rx = c.x - o.x, rz = c.z - o.z;
        const lat = rx * o.n.x + rz * o.n.z;
        const lon = rx * o.t.x + rz * o.t.z;
        const outer = o.side * (o.hw + 1);
        const inner = o.side * (o.hw - o.ext);
        const lo = Math.min(outer, inner) - CAR_RADIUS, hi = Math.max(outer, inner) + CAR_RADIUS;
        const halfL = 1.6 + CAR_RADIUS;
        if (lat > lo && lat < hi && Math.abs(lon) < halfL) {
          const pushLat = o.side > 0 ? lo - lat : hi - lat; // към свободната страна
          const pushLon = (lon > 0 ? halfL : -halfL) - lon;
          if (Math.abs(pushLat) < Math.abs(pushLon)) {
            c.x += o.n.x * pushLat; c.z += o.n.z * pushLat;
            hit(p, 'slider', o.n.x * -o.side, o.n.z * -o.side, 10 / c.stats.mass);
          } else {
            c.x += o.t.x * pushLon; c.z += o.t.z * pushLon;
            const s = Math.sign(pushLon);
            const vl = c.vx * o.t.x + c.vz * o.t.z;
            c.vx -= o.t.x * vl * 1.3; c.vz -= o.t.z * vl * 1.3;
            hit(p, 'slider', o.t.x * s, o.t.z * s, 4);
          }
        }
        break;
      }
      case 'barrels': {
        for (const b of o.barrels) {
          const r = b.r + CAR_RADIUS;
          const d2 = dist2(c.x, c.z, b.x, b.z);
          if (d2 < r * r) {
            const d = Math.sqrt(d2) || 1;
            const nx = (c.x - b.x) / d, nz = (c.z - b.z) / d;
            c.x = b.x + nx * r; c.z = b.z + nz * r;
            const vn = c.vx * nx + c.vz * nz;
            if (vn < 0) { c.vx -= nx * vn * 1.5; c.vz -= nz * vn * 1.5; }
            hit(p, 'barrel', nx, nz, 3);
          }
        }
        break;
      }
      case 'oil': {
        if (c.oilCd <= 0 && dist2(c.x, c.z, o.x, o.z) < o.r * o.r && Math.abs(c.speed) > 6) spinOut(p);
        break;
      }
      case 'boost': {
        if (dist2(c.x, c.z, o.x, o.z) < o.r * o.r) {
          if (c.boost <= 0) {
            if (!p.bot) net.to(p.id, { t: 'fx', kind: 'boost' });
            audio.sfx('boost', { vol: vol(p), gap: 0.25 });
          }
          c.boost = 1.3;
        }
        break;
      }
    }
  }
}

function itemPickups(p) {
  const c = p.car;
  for (const it of state.items) {
    if (!it.active) continue;
    if (dist2(c.x, c.z, it.x, it.z) > (2.3 + CAR_RADIUS * 0.5) ** 2) continue;
    let ok = false;
    if (it.type === 'box' && !c.weapon) {
      c.weapon = combat.randomWeapon(p);
      c.weaponT = 1 + Math.random() * 3; // кога ботът ще го използва
      ok = true;
    }
    if (it.type === 'engine' && c.engine < MAX_ENGINE) { c.engine++; ok = true; }
    if (it.type === 'tires' && c.tires < MAX_TIRES) { c.tires++; ok = true; }
    if (it.type === 'turbo' && c.turbo < MAX_TURBO) { c.turbo++; ok = true; }
    if (!ok) continue;
    c.collected++;
    it.active = false;
    it.timer = it.type === 'box' ? BOX_RESPAWN : ITEM_RESPAWN;
    it.mesh.visible = false;
    spawnBurst(it.x, it.z, ITEM_INFO[it.type].color);
    if (it.type === 'box') {
      if (!p.bot) net.to(p.id, { t: 'fx', kind: 'weapon', weapon: c.weapon });
      audio.sfx('tires', { vol: vol(p) * 0.7, gap: 0.1 });
    } else {
      feed(`${ITEM_INFO[it.type].icon} ${p.name} взе ${ITEM_INFO[it.type].name}!`, p.vehicle.color);
      if (!p.bot) net.to(p.id, { t: 'fx', kind: it.type });
      audio.sfx(it.type, { vol: vol(p), gap: 0.1 });
    }
  }
}

function carCollisions() {
  const list = racers();
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i].car, b = list[j].car;
      const r = CAR_RADIUS * 2;
      const d2 = dist2(a.x, a.z, b.x, b.z);
      if (d2 >= r * r || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = (b.x - a.x) / d, nz = (b.z - a.z) / d;
      const ma = a.stats.mass, mb = b.stats.mass;
      const overlap = r - d;
      a.x -= nx * overlap * (mb / (ma + mb)); a.z -= nz * overlap * (mb / (ma + mb));
      b.x += nx * overlap * (ma / (ma + mb)); b.z += nz * overlap * (ma / (ma + mb));
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        const jImp = (-(1.4) * rv) / (1 / ma + 1 / mb);
        a.vx -= (jImp / ma) * nx; a.vz -= (jImp / ma) * nz;
        b.vx += (jImp / mb) * nx; b.vz += (jImp / mb) * nz;
        a.speed = Math.min(a.speed, a.vx * Math.sin(a.heading) + a.vz * Math.cos(a.heading) + 3);
        b.speed = Math.min(b.speed, b.vx * Math.sin(b.heading) + b.vz * Math.cos(b.heading) + 3);
      }
    }
  }
}

// ================= Ботове =================
function botThink(p, dt) {
  const c = p.car;
  const data = state.track;
  c.botThinkT = (c.botThinkT || 0) - dt;
  if (c.botThinkT <= 0) {
    c.botThinkT = 0.5 + Math.random() * 0.6;
    // търси предмет напред по пистата
    let lane = 0;
    for (const it of state.items) {
      if (!it.active) continue;
      const ii = nearestIndex(data, it.x, it.z);
      const ahead = (ii - c.idx + SAMPLES) % SAMPLES;
      if (ahead > 10 && ahead < 140 && Math.random() < 0.75) { lane = it.d; break; }
    }
    p.botLane = lane + (Math.random() - 0.5) * 2;
  }
  const look = Math.round(14 + Math.max(0, c.speed) * 0.55);
  const ti = (c.idx + look) % SAMPLES;
  const T = data.pts[ti].clone().addScaledVector(data.normals[ti], p.botLane);
  const target = Math.atan2(T.x - c.x, T.z - c.z);
  let diff = target - c.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  p.input.steer = Math.max(-1, Math.min(1, -diff * 2.2));
  p.input.gas = !(Math.abs(diff) > 0.8 && c.speed > 22);
  p.input.brake = Math.abs(diff) > 1.1 && c.speed > 18;
  if (c.turbo > 0 && Math.abs(diff) < 0.08 && Math.random() < 0.01) useTurbo(p);
  if (c.weapon) {
    c.weaponT -= dt;
    if (c.weaponT <= 0) fireWeapon(p);
  }
}

// ================= Оръжия, публика, запис =================
const combat = new Combat({
  state,
  racers: () => racers(),
  ranking: () => ranking(),
  hit: (p, kind, nx, nz, power, src) => hit(p, kind, nx, nz, power, src),
  spin: (p, src) => spinOut(p, src),
  onBoom: (x, z) => { audio.sfx('hit', { gap: 0.05 }); spawnBurst(x, z, '#ff9f1c'); },
  onDropLanded: (o) => { audio.sfx('bump', { gap: 0.05 }); combat.landingHits(o); },
});
const recorder = new Recorder();
const props = new PropSync(scene);
let replayDyn = [];

function carTuple(p) {
  const k = p.car;
  const flags = (k.stun > 0 ? 1 : 0) | (k.spin > 0 ? 2 : 0) | (k.turboTime > 0 ? 4 : 0) | (k.boost > 0 ? 8 : 0)
    | (k.finished ? 16 : 0) | (k.shield > 0 ? 32 : 0);
  return [r2(k.x), r2(k.z), r2(k.heading), r2(k.speed), flags, r2(p.input.steer)];
}

// ================= Повторения =================
const replay = { clips: [], i: -1, rt: 0, end: 0, clip: null, played: false, target: null };

function finishRace() {
  state.finalRanking = ranking();
  audio.engineStop();
  director.lock = null;
  const clips = recorder.pickClips(3);
  combat.reset();
  if (!clips.length) return showResults();
  state.phase = 'replay';
  replay.clips = clips;
  replay.i = -1;
  $('hud').classList.add('replaying');
  sendPhase();
  nextClip();
}

function nextClip() {
  replay.i++;
  if (replay.i >= replay.clips.length) return endReplay();
  const clip = replay.clips[replay.i];
  replay.clip = clip;
  replay.rt = clip.t - 2.5;
  replay.end = clip.t + 1.5;
  replay.played = false;
  replay.target = players.get(clip.ids[0]) || racers()[0];
  applyReplayFrame(0);
  const r = Math.random();
  const type = r < 0.55 ? 'chase' : 'heli'; // камерата на пистата често стои зад кутиите 🎁
  director.cut({ type, target: replay.target, dur: 9999, replay: true }, replay.i === 0);
  $('replayCaption').textContent = clip.label;
  $('replayCount').textContent = `${replay.i + 1}/${replay.clips.length}`;
}

function endReplay() {
  if (state.phase !== 'replay') return;
  $('hud').classList.remove('replaying');
  replayDyn = [];
  showResults();
}

function updateReplay(dt) {
  replay.rt += dt * 0.5; // забавен каданс
  applyReplayFrame(dt * 0.5);
  if (!replay.played && replay.rt >= replay.clip.t) {
    replay.played = true;
    audio.sfx(replay.clip.sfx || 'hit');
  }
  if (replay.rt >= replay.end) nextClip();
}

function applyReplayFrame(dt) {
  const f = recorder.at(replay.rt);
  if (!f) return;
  for (const p of racers()) {
    const d = f.cars[p.id];
    if (!d) continue;
    const c = p.car;
    c.x = d[0]; c.z = d[1]; c.heading = d[2]; c.speed = d[3];
    const flags = d[4];
    c.stun = flags & 1 ? (replay.rt % 1) + 0.01 : 0;
    c.spin = flags & 2 ? 1 : 0;
    c.turboTime = flags & 4 ? 1 : 0;
    c.boost = flags & 8 ? 1 : 0;
    c.shield = flags & 32 ? 1 : 0;
    c.vx = Math.sin(c.heading) * c.speed; c.vz = Math.cos(c.heading) * c.speed;
    c.idx = nearestIndex(state.track, c.x, c.z, c.idx);
    syncShared(p, c, d[5], dt);
  }
  replayDyn = f.dyn;
  state.items.forEach((it, i) => { it.mesh.visible = f.items[i] !== '0'; });
}

// ================= Шампионат =================
function setMode(mode) {
  state.mode = mode === 'champ' ? 'champ' : 'single';
  state.champ = null;
  renderModeButtons();
  renderLobby();
  sendPhase();
}

function setupChamp() {
  const keys = Object.keys(TRACKS);
  const start = keys.indexOf(state.trackKey);
  const order = [];
  for (let i = 0; i < CHAMP_RACES; i++) order.push(keys[(start + i) % keys.length]);
  state.champ = { order, round: 0, points: new Map(), names: new Map() };
}

function nextRace() {
  const ch = state.champ;
  if (state.mode === 'champ' && ch) {
    if (ch.round < CHAMP_RACES - 1) {
      ch.round++;
      loadTrack(ch.order[ch.round]);
    } else {
      state.champ = null; // нов шампионат
    }
  }
  startRace();
}

function renderModeButtons() {
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('selected', b.dataset.mode === state.mode));
}
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { if (state.phase === 'lobby') setMode(b.dataset.mode); }; });

// ================= Ефекти =================
const bursts = [];
function spawnBurst(x, z, color) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, transparent: true });
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), m);
    s.position.set(x, 1.5, z);
    s.userData.v = new THREE.Vector3((Math.random() - 0.5) * 14, 6 + Math.random() * 8, (Math.random() - 0.5) * 14);
    g.add(s);
  }
  scene.add(g);
  bursts.push({ g, m, life: 1 });
}

function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt * 1.2;
    b.m.opacity = Math.max(0, b.life);
    b.g.children.forEach((s) => {
      s.userData.v.y -= 25 * dt;
      s.position.addScaledVector(s.userData.v, dt);
      s.rotation.x += dt * 8;
    });
    if (b.life <= 0) {
      scene.remove(b.g);
      b.g.children.forEach((s) => s.geometry.dispose());
      bursts.splice(i, 1);
    }
  }
}

function feed(text, color = '#fff') {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.borderLeftColor = color;
  const f = $('feed');
  f.prepend(el);
  while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => el.remove(), 4500);
}

// ================= Обновяване на света =================
function updateWorld(dt) {
  const replaying = state.phase === 'replay';
  updateObstacles(state.obstacles, replaying ? replay.rt : state.time);
  if (replaying) { animateItems(state.items, state.time); return; }
  for (const it of state.items) {
    if (!it.active) {
      it.timer -= dt;
      if (it.timer <= 0) { it.active = true; it.mesh.visible = true; }
    }
  }
  animateItems(state.items, state.time);
}

function syncCarMesh(p, dt) {
  syncShared(p, p.car, p.input.steer, dt);
}

// ================= Камера / ТВ режисьор =================
const director = new Director(camera, {
  track: () => state.track,
  phase: () => state.phase,
  time: () => state.time,
  ranked: () => ranking(),
  progress: (p) => progress(p),
  replayTarget: () => replay.target,
  onCut: (shot, prev) => onCut(shot, prev),
  onWipe: () => {
    audio.sfx('whoosh', { gap: 0.3 });
    const w = $('wipe');
    w.classList.remove('go');
    void w.offsetWidth;
    w.classList.add('go');
  },
});

function updateCamera(dt) {
  const data = state.track;
  if (!data) return;
  if (state.phase === 'lobby') {
    // показваме стартовата решетка и бавно обикаляме
    const slot = gridSlot(Math.max(0, players.size - 1));
    const start = data.pts[0];
    const center = start.clone().lerp(slot.pos, 0.5);
    const a = state.time * 0.12;
    const r = 34 + players.size * 2;
    camera.position.set(center.x + Math.cos(a) * r, 16 + players.size, center.z + Math.sin(a) * r);
    camera.lookAt(center.x, 1, center.z);
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
    setSun(center, 90);
    return;
  }
  director.update(dt);
  setSun(director.focus, director.focusSize);
  // имената над колите да са с еднакъв размер и при телеобектив
  const k = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(25));
  players.forEach((p) => p.label?.scale.set(0.16 * k, 0.04 * k, 1));
}

function setSun(center, size) {
  sun.position.set(center.x + 60, 140, center.z + 40);
  sun.target.position.copy(center);
  const sh = Math.round(Math.max(70, Math.min(320, size)) / 10) * 10;
  if (sun.shadow.camera.right !== sh) {
    sun.shadow.camera.left = -sh; sun.shadow.camera.right = sh;
    sun.shadow.camera.top = sh; sun.shadow.camera.bottom = -sh;
    sun.shadow.camera.updateProjectionMatrix();
  }
}

// ---------- ТВ графики ----------
const ord = (n) => `${n}-${n === 1 ? 'во' : n === 2 ? 'ро' : n === 7 || n === 8 ? 'мо' : 'то'}`;

function onCut(shot, prev) {
  $('tvCam').textContent = state.phase === 'replay' ? `ПОВТОРЕНИЕ · ${SHOT_NAMES[shot.type]}` : `КАМЕРА ${shot.camNo} · ${SHOT_NAMES[shot.type]}`;
  $('tvBadge').classList.toggle('locked', !!director.lock);
  const p = shot.target;
  if (p && !p.bot && p !== prev?.target && state.phase === 'race') net.to(p.id, { t: 'fx', kind: 'onTv' });
  renderLowerThird();
  const lt = $('lowerThird');
  lt.classList.remove('in');
  void lt.offsetWidth;
  lt.classList.add('in');
}

function playerLine(p, pos) {
  const c = p.car;
  const lap = Math.min(LAPS, Math.max(1, c.lapsDone + 1));
  const kmh = Math.round(Math.hypot(c.vx, c.vz) * 3.6);
  const ups = `${c.engine ? '⚡' + c.engine : ''} ${c.tires ? '🛞' + c.tires : ''} ${c.turbo ? '💨' + c.turbo : ''}`.trim();
  return `<div class="lt-row">
    <div class="lt-pos">${pos}</div>
    <div class="lt-stripe" style="background:${p.vehicle.color}"></div>
    <div class="lt-main">
      <div class="lt-name">${escapeHtml(p.name)}</div>
      <div class="lt-sub">${BODIES[p.vehicle.body].name} · ${c.finished ? 'финишира 🏁' : `обиколка ${lap}/${LAPS}`} · ${kmh} км/ч</div>
    </div>
    ${ups ? `<div class="lt-ups">${ups}</div>` : ''}
  </div>`;
}

function renderLowerThird() {
  const shot = director.shot;
  const lt = $('lowerThird');
  if (!shot || state.phase === 'lobby') { lt.innerHTML = ''; return; }
  const ranked = ranking();
  const posOf = (p) => ranked.indexOf(p) + 1;
  let html = '';
  if (state.phase === 'replay' && replay.clip) {
    html = `<div class="lt-head">🔁 ${escapeHtml(replay.clip.label)}</div>`
      + (replay.target?.car ? playerLine(replay.target, (state.finalRanking || ranked).indexOf(replay.target) + 1) : '');
  } else if (shot.battle) {
    const { front, rear } = shot.battle;
    const place = posOf(front);
    const gapM = Math.max(0, (progress(front) - progress(rear)) * state.track.length);
    const sp = Math.max(8, Math.hypot(rear.car.vx, rear.car.vz));
    html = `<div class="lt-head battle">⚔️ БИТКА ЗА ${ord(place).toUpperCase()} МЯСТО</div>
      ${playerLine(front, place)}
      <div class="lt-gap">+${(gapM / sp).toFixed(1)} сек</div>
      ${playerLine(rear, posOf(rear))}`;
  } else if (shot.target) {
    const head = shot.winner ? '🏆 ПОБЕДИТЕЛ' : shot.finish ? '🏁 ФИНИШ!' : shot.hammer ? '💥 УДАР!' : '';
    html = (head ? `<div class="lt-head">${head}</div>` : '') + playerLine(shot.target, posOf(shot.target));
  } else if (shot.type === 'grid') {
    html = `<div class="lt-head">${TRACKS[state.trackKey].emoji} ${TRACKS[state.trackKey].name.toUpperCase()}</div>
      <div class="lt-row"><div class="lt-main"><div class="lt-name">${ranked.length} пилоти · ${LAPS} обиколки</div></div></div>`;
  } else {
    const leader = ranked.find((p) => !p.car.finished) || ranked[0];
    html = `<div class="lt-head">${TRACKS[state.trackKey].emoji} ${TRACKS[state.trackKey].name.toUpperCase()} · ВОДИ</div>`
      + (leader ? playerLine(leader, posOf(leader)) : '');
  }
  lt.innerHTML = html;
}

// клавиши за ръчна режисура
addEventListener('keydown', (e) => {
  if (state.phase === 'replay' && (e.key === ' ' || e.key === 'Enter')) { endReplay(); return; }
  if (state.phase !== 'race') return;
  const k = e.key.toLowerCase();
  if (k === 'c' || k === 'с') director.next();
  else if (k === 'a' || k === 'а') director.unlock();
  else if (k === '0') director.lockAerial();
  else if (/^[1-8]$/.test(k)) {
    const p = ranking()[Number(k) - 1];
    if (p) director.lockOn(p);
  }
});

// ================= HUD / миникарта =================
let minimapBase = null, mmTransform = null;
function drawMinimapBase() {
  const cv = $('minimap');
  const g = cv.getContext('2d');
  const pts = state.track.pts;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 20;
  const sc = Math.min((cv.width - pad * 2) / (maxX - minX), (cv.height - pad * 2) / (maxZ - minZ));
  const ox = (cv.width - (maxX - minX) * sc) / 2, oz = (cv.height - (maxZ - minZ) * sc) / 2;
  mmTransform = (x, z) => [ox + (x - minX) * sc, oz + (z - minZ) * sc];
  g.clearRect(0, 0, cv.width, cv.height);
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 12;
  g.beginPath();
  pts.forEach((p, i) => { const [x, y] = mmTransform(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.closePath(); g.stroke();
  g.strokeStyle = '#5c677d'; g.lineWidth = 7; g.stroke();
  const [sx, sy] = mmTransform(pts[0].x, pts[0].z);
  g.fillStyle = '#fff'; g.fillRect(sx - 5, sy - 5, 10, 10);
  minimapBase = g.getImageData(0, 0, cv.width, cv.height);
}

function drawMinimap() {
  const cv = $('minimap');
  const g = cv.getContext('2d');
  if (!minimapBase) return;
  g.putImageData(minimapBase, 0, 0);
  for (const it of state.items) {
    if (!it.active) continue;
    const [x, y] = mmTransform(it.x, it.z);
    g.fillStyle = ITEM_INFO[it.type].color;
    g.fillRect(x - 2, y - 2, 4, 4);
  }
  for (const p of ranking().reverse()) {
    const [x, y] = mmTransform(p.car.x, p.car.z);
    g.fillStyle = p.vehicle.color;
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, p.bot ? 5 : 7, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

let hudTimer = 0;
function updateHud(dt) {
  hudTimer -= dt;
  if (hudTimer > 0) return;
  hudTimer = 0.2;
  const ranked = ranking();
  const lb = $('leaderboard');
  lb.innerHTML = ranked.map((p, i) => {
    const c = p.car;
    const lap = Math.min(LAPS, Math.max(1, c.lapsDone + 1));
    return `<div class="lb-row${c.finished ? ' done' : ''}">
      <span class="pos">${i + 1}</span>
      <span class="dot" style="background:${p.vehicle.color}"></span>
      <span class="nm">${escapeHtml(p.name)}</span>
      <span class="ups">${'⚡'.repeat(Math.min(c.engine, 5))}${c.tires ? ' 🛞' + c.tires : ''}${c.turbo ? ' 💨' + c.turbo : ''}</span>
      <span class="lap">${c.finished ? '' : lap + '/' + LAPS}</span>
    </div>`;
  }).join('');
  renderLowerThird();
  $('hud').classList.toggle('legend-off', state.raceTime > 12);
  const leader = ranked[0];
  const lap = leader ? Math.min(LAPS, Math.max(1, leader.car.lapsDone + 1)) : 1;
  $('raceInfo').textContent = state.endTimer >= 0
    ? `Край след ${Math.ceil(state.endTimer)} сек`
    : `Обиколка ${lap}/${LAPS} · ${formatTime(state.raceTime)}`;

  ranked.forEach((p, i) => {
    if (p.bot || !p.connected) return;
    const c = p.car;
    net.to(p.id, {
      t: 'hud', pos: i + 1, total: ranked.length,
      lap: Math.min(LAPS, Math.max(1, c.lapsDone + 1)), laps: LAPS,
      engine: c.engine, tires: c.tires, turbo: c.turbo, turboActive: c.turboTime > 0,
      weapon: c.weapon, shield: c.shield > 0,
      speed: Math.round(Math.hypot(c.vx, c.vz) * 3.6), finished: c.finished,
    });
  });
}

// ================= Главен цикъл =================
const countdownEl = $('countdown');
let lastCount = null;
function updateCountdown(dt) {
  state.countdown -= dt;
  const n = Math.ceil(state.countdown - 0.5);
  const label = n > 0 ? String(n) : 'СТАРТ!';
  if (label !== lastCount) {
    lastCount = label;
    countdownEl.classList.remove('hidden');
    countdownEl.classList.toggle('go', n <= 0);
    countdownEl.innerHTML = `<span>${label}</span>`;
    net.all({ t: 'count', n: Math.max(0, n) });
    audio.sfx(n > 0 ? 'beep' : 'go', { gap: 0.3 });
    if (n <= 0) audio.music('race');
  }
  if (state.countdown <= 0.5 && state.phase === 'countdown') {
    state.phase = 'race';
    sendPhase();
    director.cut({ type: 'pack', dur: 6 });
  }
}

let last = performance.now();
let acc = 0;
const STEP = 1 / 120;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  updateWorld(dt);

  if (state.phase === 'replay') {
    updateReplay(dt);
  } else if (state.phase === 'countdown' || state.phase === 'race' || state.phase === 'results') {
    if (state.phase === 'countdown' || (state.phase === 'race' && state.countdown > -1)) updateCountdown(dt);
    if (state.countdown < -0.5 && !countdownEl.classList.contains('hidden')) { countdownEl.classList.add('hidden'); lastCount = null; }

    if (state.phase === 'race') {
      state.raceTime += dt;
      for (const p of racers()) if (p.bot && !p.car.finished) botThink(p, dt);
    }
    acc += dt;
    while (acc >= STEP) {
      for (const p of racers()) stepCar(p, STEP);
      carCollisions();
      acc -= STEP;
    }
    for (const p of racers()) syncCarMesh(p, dt);
    if (state.phase === 'race') {
      combat.update(dt);
      updateEnergy(dt);
      const cars = {};
      for (const p of racers()) cars[p.id] = carTuple(p);
      recorder.record(dt, state.time, cars, combat.snapshot(), state.items.map((i) => (i.active ? 1 : 0)).join(''));
      // смяна на лидера – момент за повторението
      const leader = ranking()[0];
      if (leader && leader.id !== state.leaderId) {
        if (state.leaderId && state.raceTime > 8 && !leader.car.finished) {
          recorder.event(state.time, 5 + (leader.bot ? 0 : 1), `⚔️ ${leader.name} поема лидерството!`, [leader.id], 'whoosh');
        }
        state.leaderId = leader.id;
      }
    }
    sendSnapshot(dt);
    updateEngineSound();

    if (state.phase === 'race') {
      updateHud(dt);
      drawMinimap();
      const rs = racers();
      const humansLeft = rs.some((p) => !p.bot && p.connected && !p.car.finished);
      if (state.endTimer >= 0) {
        state.endTimer -= dt;
        if (state.endTimer <= 0 || rs.every((p) => p.car.finished) || (!humansLeft && rs.some((p) => !p.bot))) finishRace();
      } else if (rs.every((p) => p.car.finished)) finishRace();
    }
  }

  props.sync(state.phase === 'replay' ? replayDyn : combat.snapshot(), state.time);
  updateBursts(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}

// ================= Старт =================
loadTrack('valley');
renderLobby();
renderModeButtons();
connect();
requestAnimationFrame(frame);

// за тестове от конзолата
window.__game = {
  state, players, spectators, addBot, startRace, toLobby, loadTrack, showResults, finishRace, nextRace, setMode,
  director, ranking, combat, recorder,
};
