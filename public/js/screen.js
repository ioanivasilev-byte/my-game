// Екран на друг компютър (онлайн игра): показва собствено „ТВ предаване“
// от снимките, които домакинът праща, и QR код за телефона на този човек.
import { PhoneView } from './phoneview.js';
import { GameAudio } from './audio.js';
import { initI18n } from './i18n.js';
initI18n();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const ROOM = String(params.get('room') || '').toUpperCase();
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const view = new PhoneView($('game'));
view.setQuality('high');
const audio = new GameAudio();

let ws, myCars = new Set(), tv = null, phase = 'lobby', raceCars = [];
let auto = true, shotLeft = 0, shotN = 0;

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'screen', code: ROOM }));
  ws.onclose = () => showMsg('Връзката прекъсна', 'Презареди страницата или започни нова игра.');
  ws.onmessage = (e) => handle(JSON.parse(e.data));
}

function handle(m) {
  switch (m.t) {
    case 'screenOk':
      $('roomCode').textContent = m.code;
      $('qr').src = `/qr.svg?text=${encodeURIComponent(m.joinUrl)}`;
      $('scrTitle').textContent = m.quick ? '🌍 Бърза игра' : '📺 Свързан екран';
      break;
    case 'error': ws.onclose = null; showMsg('Не може да влезеш', m.text); break;
    case 'hostgone': ws.onclose = null; showMsg('Домакинът излезе', 'Компютърът, на който се смяташе състезанието, се изключи.'); break;
    case 'mine': myCars.add(m.id); renderLobby(); break;
    case 'race':
      raceCars = m.cars.map((c) => c.id);
      view.setup(m, null);
      view.start();
      cut(true);
      break;
    case 'snap': view.onSnap(m); break;
    case 'feed': feed(m.text, m.color); break;
    case 'tv': onTv(m); break;
  }
}

function onTv(m) {
  const prev = phase;
  tv = m;
  phase = m.phase;
  $('lobby').classList.toggle('hidden', phase !== 'lobby');
  $('hud').classList.toggle('hidden', phase === 'lobby' || phase === 'results');
  $('results').classList.toggle('hidden', phase !== 'results');
  if (phase === 'lobby') { renderLobby(); if (prev !== 'lobby') { audio.music('lobby'); view.stop(); } }
  if (phase === 'countdown' && prev !== 'countdown') audio.music(null);
  if (phase === 'race' && prev !== 'race') audio.music('race');
  if (phase === 'results' && prev !== 'results') { audio.sfx('victory'); renderResults(); }
  renderHud();
  renderCountdown();
}

function renderLobby() {
  if (!tv) return;
  $('playerCount').textContent = tv.list.length;
  $('playerList').innerHTML = tv.list.map((p) => `<li class="${myCars.has(p.id) ? 'me' : ''}">
    <span class="dot" style="background:${esc(p.color)}"></span>${esc(p.avatar)} ${esc(p.name)}${p.bot ? ' <span class="car">🤖</span>' : ''}
    ${myCars.has(p.id) ? '<span class="status">⭐ ти</span>' : ''}</li>`).join('');
  const humans = tv.list.filter((p) => !p.bot).length;
  $('scrStatus').textContent = tv.quick
    ? (humans ? `Старт след ${tv.quickLeft} с · пистата: ${tv.track}` : 'Търсим играчи…')
    : `Пистата: ${tv.track} · чакаме домакина да стартира`;
  $('scrSub').textContent = myCars.size ? '✅ Телефонът ти е вътре! Направи си колата.' : 'Сканирай с телефона си, за да караш!';
}

function renderHud() {
  if (!tv || phase === 'lobby') return;
  $('leaderboard').innerHTML = tv.list.map((p, i) => `<div class="lb-row${p.fin ? ' done' : ''}">
    <span class="pos">${i + 1}</span><span class="dot" style="background:${esc(p.color)}"></span>
    <span class="nm">${myCars.has(p.id) ? '⭐ ' : ''}${p.ghost ? '👻 ' : ''}${esc(p.name)}</span>
    <span class="lap">${p.fin ? '' : p.lap + '/' + tv.laps}</span></div>`).join('');
  const lead = tv.list[0];
  $('raceInfo').textContent = phase === 'race' && lead ? `Обиколка ${lead.lap}/${tv.laps}` : '';
}

let lastCount = null;
function renderCountdown() {
  const el = $('countdown');
  if (phase !== 'countdown') { el.classList.add('hidden'); lastCount = null; return; }
  const n = Math.ceil(tv.countdown - 0.5);
  if (n === lastCount) return;
  lastCount = n;
  el.classList.remove('hidden');
  el.classList.toggle('go', n <= 0);
  el.innerHTML = `<span>${n > 0 ? n : 'СТАРТ!'}</span>`;
  audio.sfx(n > 0 ? 'beep' : 'go');
}

function renderResults() {
  $('resultsList').innerHTML = tv.list.map((p) => `<li class="${myCars.has(p.id) ? 'me' : ''}">
    <span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.avatar)} ${esc(p.name)}
    <b>${p.time || (p.ghost ? '💀 отпадна' : 'не завърши')}</b></li>`).join('');
}

// ТВ режисьор: най-често следи „твоята“ кола, понякога други и цялото трасе
const CAMS = { chase: '🎥 КАМЕРА ЗАД КОЛАТА', heli: '🚁 ХЕЛИКОПТЕР', track: '🗺️ ИЗГЛЕД НА ТРАСЕТО' };
function cut(first = false) {
  shotN++;
  shotLeft = 6 + Math.random() * 3;
  const mine = raceCars.filter((id) => myCars.has(id));
  const order = tv?.list?.map((p) => p.id).filter((id) => raceCars.includes(id)) || raceCars;
  if (!first && shotN % 4 === 0) { view.camMode = 'track'; view.followId = null; }
  else {
    const pickMine = mine.length && Math.random() < 0.6;
    view.followId = pickMine ? mine[Math.floor(Math.random() * mine.length)] : order[Math.floor(Math.random() * Math.min(3, order.length))];
    view.camMode = Math.random() < 0.25 ? 'heli' : 'chase';
  }
  view.cam.init = false;
  label();
}
function label() {
  const p = tv?.list?.find((q) => q.id === view.followId);
  $('tvCam').textContent = `${CAMS[view.camMode]}${p && view.camMode !== 'track' ? ' · ' + p.name : ''}${auto ? '' : ' · РЪЧНО'}`;
}
setInterval(() => {
  if (phase !== 'race' && phase !== 'countdown') return;
  shotLeft -= 0.25;
  if (auto && shotLeft <= 0) cut();
}, 250);

addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') { audio.setMuted(!audio.muted); return renderSound(); }
  if (!raceCars.length) return;
  const order = tv?.list?.map((p) => p.id) || raceCars;
  if (e.key === 'c' || e.key === 'C') { auto = false; cut(); }
  else if (e.key === '0') { auto = false; view.camMode = 'track'; view.followId = null; label(); }
  else if (e.key === 'a' || e.key === 'A') { auto = true; cut(); }
  else if (/^[1-8]$/.test(e.key) && order[+e.key - 1]) { auto = false; view.followId = order[+e.key - 1]; view.camMode = 'chase'; view.cam.init = false; label(); }
});

function feed(text, color) {
  if (phase === 'lobby') return;
  const el = document.createElement('div');
  el.textContent = text;
  el.style.borderLeftColor = color || '#fff';
  const f = $('feed');
  f.prepend(el);
  while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => el.remove(), 4500);
}

function showMsg(title, text) {
  $('msgTitle').textContent = title;
  $('msgText').textContent = text;
  $('msg').classList.remove('hidden');
}
$('msgQuick').onclick = () => { location.href = '/?quick=1'; };
$('msgHome').onclick = () => { location.href = '/'; };

// звук
function renderSound() {
  $('soundBtn').textContent = !audio.ready ? '🔇 Кликни за звук' : audio.muted ? '🔇 Звукът е спрян – пусни (M)' : '🔊 Звукът е пуснат – спри (M)';
}
for (const ev of ['pointerdown', 'click', 'keydown']) addEventListener(ev, () => { audio.unlock(); if (phase === 'lobby' && !audio.song) audio.music('lobby'); setTimeout(renderSound, 200); }, true);
renderSound();

window.__screen = { view, get tv() { return tv; }, myCars };
if (!/^[A-Z]{4}$/.test(ROOM)) showMsg('Липсва код на стая', 'Отвори главната страница и избери „Влез в стая с код“.');
else connect();
