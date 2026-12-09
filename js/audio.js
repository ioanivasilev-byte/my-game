import { splitParts, norm, hashKey } from './voicekey.js';
// Звук: музика и звуци, създадени с Web Audio (без файлове), и глас на разказвача
// чрез вградения в устройството синтезатор на говор (Web Speech, български глас).

let ctx = null, master, musicBus, sfxBus, ambBus, wet;
let opts = { music: true, voice: true, dvoice: true, narrV: 'rec', maleV: 'rec', femV: 'auto', rate: 1, vVol: 1, mVol: 1, sVol: 1 };
let theme = null, themeNodes = [], themeTimer = 0, ambNodes = [], ambName = null;

function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  // проста реверберация: импулс от затихващ шум
  wet = ctx.createConvolver();
  const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  wet.buffer = ir;
  const wg = ctx.createGain(); wg.gain.value = 0.35; wet.connect(wg); wg.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.32 * opts.mVol; musicBus.connect(master); musicBus.connect(wet);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8 * opts.sVol; sfxBus.connect(master); sfxBus.connect(wet);
  ambBus = ctx.createGain(); ambBus.gain.value = 0.35 * opts.sVol; ambBus.connect(master);
  return true;
}
// звукът може да започне само след действие на играча
let speechUnlocked = false;
const unlock = () => {
  if (init() && ctx.state === 'suspended') ctx.resume();
  // iOS/Android пускат синтеза на реч само след първото докосване
  if (!speechUnlocked && 'speechSynthesis' in window) { speechUnlocked = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (_) {} }
};
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

let noiseBuf = null;
function noise() {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s;
}
const note = n => 440 * Math.pow(2, (n - 69) / 12);
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

// ───────── Музика ─────────
// Всяка тема: акорди (MIDI ноти), гама за мелодията, колко често свири, тембър.
const THEMES = {
  night:  { chords: [[53, 60, 65, 69], [50, 57, 62, 65], [46, 58, 62, 65], [48, 55, 60, 64]], scale: [65, 67, 69, 72, 74, 77], every: 1.4, p: 0.45, len: 7, voice: 'soft' },
  day:    { chords: [[43, 55, 62, 67], [48, 55, 60, 64], [45, 57, 60, 64], [50, 57, 62, 66]], scale: [67, 69, 71, 74, 76, 79, 81], every: 0.55, p: 0.5, len: 6, voice: 'lyre' },
  angels: { chords: [[48, 60, 64, 67, 72], [53, 60, 65, 69, 72], [55, 62, 67, 71, 74], [48, 60, 64, 67, 76]], scale: [72, 76, 79, 84], every: 0.9, p: 0.5, len: 5, voice: 'choir' },
  holy:   { chords: [[50, 62, 66, 69], [55, 62, 67, 71], [47, 59, 62, 66], [52, 59, 64, 67]], scale: [74, 78, 81, 83, 86], every: 1.2, p: 0.35, len: 7, voice: 'choir' },
  tense:  { chords: [[38, 50, 53, 57], [38, 50, 51, 55], [36, 48, 51, 55], [38, 50, 53, 58]], scale: [62, 63, 65, 67, 70], every: 1.6, p: 0.3, len: 7, voice: 'dark' },
  temple: { chords: [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [48, 55, 60, 67]], scale: [62, 64, 65, 67, 69, 72, 74], every: 0.7, p: 0.45, len: 6, voice: 'lyre' },
  desert: { chords: [[40, 47, 52], [40, 47, 53], [38, 45, 50], [40, 47, 52]], scale: [64, 65, 68, 69, 71, 72], every: 1.8, p: 0.3, len: 8, voice: 'dark' },
  sorrow: { chords: [[45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62], [40, 52, 55, 59]], scale: [69, 71, 72, 74, 76], every: 1.5, p: 0.35, len: 8, voice: 'soft' }
};

function padChord(ch, t, len, voice) {
  for (const n of ch) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = voice === 'choir' ? 1400 : voice === 'dark' ? 600 : 900;
    const types = voice === 'choir' ? ['sawtooth', 'sawtooth'] : ['sine', 'triangle'];
    for (const [i, ty] of types.entries()) {
      const o = ctx.createOscillator(); o.type = ty; o.frequency.value = note(n) * (i ? 1.004 : 0.997);
      if (voice === 'choir') { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5 + Math.random(); lg.gain.value = 3; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + len + 3); }
      o.connect(f); o.start(t); o.stop(t + len + 3);
    }
    if (voice === 'choir') { const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 800; bp.gain.value = 8; f.connect(bp); bp.connect(g); } else f.connect(g);
    const peak = (voice === 'choir' ? 0.05 : 0.07) / Math.sqrt(ch.length);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 2.2);
    g.gain.setValueAtTime(peak, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 2.8);
    g.connect(musicBus);
  }
}
function pluck(n, t, voice) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = voice === 'lyre' ? 'triangle' : 'sine'; o.frequency.value = note(n);
  f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(500, t + 1);
  o.connect(f); f.connect(g); g.connect(musicBus);
  env(g, t, 0.01, voice === 'lyre' ? 0.12 : 0.08, voice === 'lyre' ? 1.4 : 2.2);
  o.start(t); o.stop(t + 3);
}
function scheduleTheme() {
  if (!ctx || !theme) return;
  const th = THEMES[theme.name];
  const t = Math.max(ctx.currentTime + 0.05, theme.next);
  const ch = th.chords[theme.i++ % th.chords.length];
  padChord(ch, t, th.len, th.voice);
  for (let x = 0; x < th.len; x += th.every) if (Math.random() < th.p) pluck(th.scale[Math.floor(Math.random() * th.scale.length)], t + x + Math.random() * 0.1, th.voice === 'choir' ? 'soft' : th.voice);
  theme.next = t + th.len;
  themeTimer = setTimeout(scheduleTheme, (theme.next - ctx.currentTime - 1.5) * 1000);
}
// настроението на текста следва музиката: нощ, свято, тревожно, пустиня, ден
const MOOD = { night: 'night', angels: 'holy', holy: 'holy', tense: 'tense', sorrow: 'tense', desert: 'desert', day: 'day', temple: 'day' };
export function music(name) {
  if (name !== undefined && document.documentElement) document.documentElement.dataset.mood = MOOD[name] || (name ? 'day' : document.documentElement.dataset.mood || 'day');
  if (!init() || (theme && theme.name === name)) return;
  clearTimeout(themeTimer);
  theme = name && opts.music && THEMES[name] ? { name, i: 0, next: 0 } : null;
  if (theme) scheduleTheme();
}

// ───────── Звуци от средата (вечни, докато не се сменят) ─────────
export function ambience(name) {
  if (!init() || ambName === name) return;
  for (const n of ambNodes) try { n.stop(); } catch (_) {}
  ambNodes = []; ambName = name;
  if (!name || !opts.music) return;
  const t = ctx.currentTime;
  const loopNoise = (type, freq, q, vol, lfoF = 0, lfoA = 0) => {
    const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    if (lfoF) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = lfoF; lg.gain.value = lfoA; l.connect(lg); lg.connect(g.gain); l.start(t); ambNodes.push(l); }
    s.connect(f); f.connect(g); g.connect(ambBus); s.start(t); ambNodes.push(s);
  };
  if (name === 'night') {
    // щурци: висок тон, прекъсван бързо
    const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), l2 = ctx.createOscillator(), l2g = ctx.createGain();
    o.frequency.value = 4400; l.type = 'square'; l.frequency.value = 22; lg.gain.value = 0.012; l2.frequency.value = 0.6; l2g.gain.value = 0.012;
    l.connect(lg); lg.connect(g.gain); l2.connect(l2g); l2g.connect(g.gain); g.gain.value = 0.0;
    o.connect(g); g.connect(ambBus); [o, l, l2].forEach(x => { x.start(t); ambNodes.push(x); });
    loopNoise('lowpass', 300, 0.5, 0.05, 0.1, 0.03);
  } else if (name === 'village') {
    loopNoise('lowpass', 400, 0.7, 0.05, 0.13, 0.03);
    birds();
  } else if (name === 'city') {
    loopNoise('bandpass', 600, 0.8, 0.12, 0.3, 0.05);
    loopNoise('bandpass', 1300, 1.2, 0.04, 0.7, 0.02);
  } else if (name === 'river') {
    loopNoise('lowpass', 900, 0.6, 0.18, 0.25, 0.06);
    loopNoise('bandpass', 2500, 2, 0.04, 1.3, 0.03);
    birds();
  } else if (name === 'sea') {
    loopNoise('lowpass', 520, 0.5, 0.2, 0.12, 0.12);
    loopNoise('bandpass', 1800, 1.5, 0.03, 0.17, 0.025);
    birds();
  } else if (name === 'storm') {
    loopNoise('lowpass', 380, 0.4, 0.36, 0.21, 0.18);
    loopNoise('bandpass', 900, 2.5, 0.12, 0.33, 0.09);
    loopNoise('highpass', 5000, 0.4, 0.05, 0.6, 0.03);
  } else if (name === 'crowd') {
    loopNoise('bandpass', 700, 0.9, 0.16, 0.2, 0.06);
    loopNoise('bandpass', 1500, 1.4, 0.05, 0.5, 0.03);
    birds();
  } else if (name === 'desert') {
    loopNoise('bandpass', 500, 1.5, 0.12, 0.08, 0.08);
    loopNoise('bandpass', 1400, 3, 0.03, 0.05, 0.025);
  }
}
let birdT = 0;
function birds() {
  clearTimeout(birdT);
  const chirp = () => {
    if (!ambName || !['village', 'river', 'sea', 'crowd'].includes(ambName)) return;
    const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2200 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(base, t + i * 0.12); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + i * 0.12 + 0.08);
      env(g, t + i * 0.12, 0.01, 0.035, 0.08); o.connect(g); g.connect(ambBus); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.2);
    }
    birdT = setTimeout(chirp, 2500 + Math.random() * 6000);
  };
  birdT = setTimeout(chirp, 1500);
}

// ───────── Ефекти ─────────
export function sfx(name, vol = 1) {
  if (!init() || !opts.music || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const nz = (type, freq, q, a, peak, d, sweep) => {
    const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + a + d);
    s.connect(f); f.connect(g); g.connect(sfxBus); env(g, t, a, peak * vol, d); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  };
  const tone = (type, f1, f2, a, peak, d, at = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f1, t + at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + at + a + d);
    o.connect(g); g.connect(sfxBus); g.gain.setValueAtTime(0.0001, t);
    g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(peak * vol, t + at + a); g.gain.exponentialRampToValueAtTime(0.0001, t + at + a + d);
    o.start(t + at); o.stop(t + at + a + d + 0.05);
  };
  switch (name) {
    case 'step': nz('lowpass', 500 + Math.random() * 300, 0.7, 0.005, 0.12, 0.09); break;
    case 'thud': tone('sine', 120, 55, 0.005, 0.35, 0.18); nz('lowpass', 400, 1, 0.005, 0.12, 0.1); break;
    case 'flour': nz('highpass', 3000, 0.5, 0.02, 0.08, 0.35); break;
    case 'plane': nz('bandpass', 1800, 2, 0.03, 0.35, 0.35, 3800); break;
    case 'saw': nz('bandpass', 2600, 3, 0.02, 0.3, 0.2, 1800); break;
    case 'chop': tone('triangle', 260, 140, 0.002, 0.4, 0.12); nz('bandpass', 1500, 1, 0.002, 0.25, 0.06); break;
    case 'knock': tone('sine', 180, 120, 0.002, 0.4, 0.15); break;
    case 'grind': nz('lowpass', 220, 1, 0.05, 0.4, 0.45); break;
    case 'splash': nz('lowpass', 1600, 0.5, 0.01, 0.4, 0.7, 300); break;
    case 'pour': nz('bandpass', 900, 1.5, 0.1, 0.18, 1.0, 1400); break;
    case 'creak': tone('sawtooth', 140, 110, 0.03, 0.06, 0.25); break;
    case 'whoosh': nz('bandpass', 600, 1.2, 0.15, 0.25, 0.4, 2400); break;
    case 'giggle': for (let i = 0; i < 5; i++) tone('sine', 950 + Math.random() * 300, 1300 + Math.random() * 200, 0.01, 0.12, 0.07, i * 0.11); break;
    case 'laugh': for (let i = 0; i < 6; i++) tone('triangle', 520 - i * 25, 420 - i * 25, 0.01, 0.1, 0.1, i * 0.13); break;
    case 'bleat': { tone('sawtooth', 380, 300, 0.05, 0.08, 0.6); break; }
    case 'chime': [72, 76, 79, 84].forEach((n, i) => tone('sine', note(n), 0, 0.01, 0.12, 1.2, i * 0.09)); break;
    case 'verse': [79, 84].forEach((n, i) => tone('sine', note(n), 0, 0.01, 0.07, 1.6, i * 0.15)); break;
    case 'fire': for (let i = 0; i < 4; i++) setTimeout(() => sfx('crack', 0.6), Math.random() * 600); break;
    case 'crack': nz('highpass', 2000, 0.5, 0.001, 0.15, 0.03); break;
    case 'dove': nz('bandpass', 500, 2, 0.05, 0.3, 0.35, 900); tone('sine', 420, 380, 0.05, 0.06, 0.5, 0.2); break;
    case 'heaven': [48, 55, 60, 64, 67, 72].forEach(n => tone('sawtooth', note(n), 0, 1.5, 0.025, 4)); break;
    case 'drink': for (let i = 0; i < 3; i++) tone('sine', 300, 180, 0.01, 0.12, 0.12, i * 0.35); break;
    case 'pray': [60, 64, 67, 71].forEach((n, i) => tone('sine', note(n), 0, 0.6, 0.04, 2.5, i * 0.05)); break;
    case 'thunder': nz('lowpass', 180, 0.5, 0.02, 0.9, 2.4, 60); tone('sine', 55, 35, 0.05, 0.3, 1.8); break;
    case 'wave': nz('lowpass', 700, 0.6, 0.4, 0.35, 1.4, 250); break;
    case 'rooster': [0, 0.18, 0.38].forEach((a, i) => tone('sawtooth', i === 2 ? 880 : 640, i === 2 ? 520 : 760, 0.04, 0.07, i === 2 ? 0.7 : 0.15, a)); break;
    case 'coins': for (let i = 0; i < 7; i++) tone('triangle', 2400 + Math.random() * 1600, 0, 0.002, 0.08, 0.18, i * 0.06 + Math.random() * 0.04); break;
    case 'crowd': nz('bandpass', 800, 0.7, 0.3, 0.35, 1.6); for (let i = 0; i < 6; i++) tone('triangle', 300 + Math.random() * 300, 380 + Math.random() * 300, 0.1, 0.03, 0.5, Math.random() * 0.8); break;
    case 'hammer': tone('square', 160, 90, 0.002, 0.25, 0.1); nz('bandpass', 2600, 2, 0.002, 0.2, 0.05); break;
    case 'stone': tone('square', 90, 60, 0.002, 0.08, 0.12); nz('lowpass', 900, 1, 0.002, 0.2, 0.1); break;
  }
}

// ───────── Глас ─────────
// Предпочита български глас. Ако няма, използва близък кирилски (македонски, сръбски, руски, украински).
// Мъжките герои говорят с мъжки глас, женските и децата с женски (ако устройството има такива).
let bgVoice = null, voiceNative = false, allVoices = [];
const LANGS = /^(bg|mk|sr|ru|uk)/i;
const MALE = /ivan|borislav|борислав|иван|\bmale\b|мъж|dmitr|pavel|maxim|yuri|юри|дмитр|павел|максим|nikola|aleksandar|милош|milos|ostap|stefan/i;
const FEMALE = /kalina|калина|female|жен|daria|дария|milena|милена|irina|ирина|svetlana|светлана|katya|катя|elena|елена|natasha|наташа|marija|мария|polina|lesya|anna|анна|google/i;
export const voiceGender = v => MALE.test(v.name) ? 'm' : FEMALE.test(v.name) ? 'f' : '?';
function loadVoices() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  if (!vs.length) return;
  allVoices = vs;
  const best = re => vs.find(v => re.test(v.lang) && /google|natural|online|enhanced|premium/i.test(v.name)) || vs.find(v => re.test(v.lang));
  const bg = best(/^bg/i);
  voiceNative = !!bg;
  bgVoice = bg || best(/^mk/i) || best(/^sr/i) || best(/^ru/i) || best(/^uk/i) || null;
}
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; setTimeout(loadVoices, 800); setTimeout(loadVoices, 2500); }
export const hasVoice = () => { loadVoices(); return !!bgVoice; };
export const voiceInfo = () => { loadVoices(); return bgVoice ? { name: bgVoice.name, lang: bgVoice.lang, native: voiceNative } : null; };
export const isSpeaking = () => recBusy || ('speechSynthesis' in window && speechSynthesis.speaking);
// гласовете, подходящи за български текст (първо българските)
export function listVoices() {
  loadVoices();
  const ok = allVoices.filter(v => LANGS.test(v.lang));
  ok.sort((a, b) => (/^bg/i.test(b.lang) - /^bg/i.test(a.lang)) || a.name.localeCompare(b.name));
  return ok.map(v => ({ id: v.voiceURI, name: v.name, lang: v.lang, g: voiceGender(v) }));
}
const byId = id => allVoices.find(v => v.voiceURI === id);
const MALE_ROLES = new Set(['man', 'old', 'jesus', 'god', 'tempter', 'angel']);
function voiceFor(role) {
  const pref = role === 'narr' ? opts.narrV : MALE_ROLES.has(role) ? opts.maleV : opts.femV;
  if (pref && pref !== 'auto' && byId(pref)) return byId(pref);
  const want = role === 'narr' || MALE_ROLES.has(role) ? 'm' : 'f';
  const pool = listVoices().map(v => byId(v.id));
  const bgPool = pool.filter(v => /^bg/i.test(v.lang));
  return bgPool.find(v => voiceGender(v) === want) || (want === 'f' ? bgPool.find(v => voiceGender(v) !== 'm') : null) || bgPool[0] ||
    pool.find(v => voiceGender(v) === want) || bgVoice;
}

const ROLES = {
  narr: { pitch: 0.95, rate: 0.95 }, man: { pitch: 0.82, rate: 0.98 }, old: { pitch: 0.7, rate: 0.88 },
  woman: { pitch: 1.18, rate: 1.0 }, child: { pitch: 1.5, rate: 1.05 }, god: { pitch: 0.55, rate: 0.82 }, angel: { pitch: 1.05, rate: 0.9 },
  jesus: { pitch: 0.9, rate: 0.92 }, tempter: { pitch: 0.6, rate: 0.9 }
};
// дълъг текст се чете на изречения: някои браузъри прекъсват след ~15 секунди
function chunks(text) {
  const parts = text.match(/[^.!?…;:]+[.!?…;:]*[»“"']*\s*/g) || [text];
  const out = [];
  for (const p of parts) { if (out.length && out[out.length - 1].length + p.length < 160) out[out.length - 1] += p; else out.push(p); }
  return out.map(x => x).filter(x => x.trim());
}
let speakId = 0;
// role: narr | man | woman | child | old | god | angel | jesus | tempter. Връща true, ако ще говори.
// onword(i): позицията (в знаци) на думата, която се чете в момента.
// ───────── Записан мъжки глас ─────────
// Изреченията са записани предварително (tools/voice-*) и са събрани в пакети voice/*.mp3.
// manifest: { packs: [имена], m: { ключ: [пакет, отместване, дължина] } }
let rec = null, recCtx = null, recSrc = null, recBusy = false;
const packs = {};
fetch('voice/manifest.json').then(r => r.ok ? r.json() : null).then(j => { rec = j; }).catch(() => {});
export const recVoiceReady = () => !!rec;
const ROLE_RATE = { narr: 1, jesus: 0.97, man: 1.04, old: 0.9, god: 0.82, tempter: 0.86, angel: 1.05 };
function wantsRec(role) {
  if (!rec) return false;
  const pref = role === 'narr' ? opts.narrV : MALE_ROLES.has(role) ? opts.maleV : null;
  return pref === 'rec';
}
const clipFor = part => rec && rec.m[hashKey(norm(part))];
const pack = pi => packs[pi] || (packs[pi] = fetch('voice/' + rec.packs[pi] + '.mp3').then(r => { if (!r.ok) throw new Error('pack'); return r.arrayBuffer(); }).catch(e => { delete packs[pi]; throw e; }));
async function loadClip(c) {
  const [pi, off, len] = c;
  const buf = await pack(pi);
  if (!recCtx) { init(); recCtx = ctx || new (window.AudioContext || window.webkitAudioContext)(); }
  return await recCtx.decodeAudioData(buf.slice(off, off + len));
}
// зарежда отрано пакетите с изреченията от текста
export function preloadVoice(text) { if (!rec || !text) return; for (const p of splitParts(text)) { const c = clipFor(p); if (c) pack(c[0]).catch(() => {}); } }
function speakRec(id, clean, role, fin, onword) {
  const parts = splitParts(clean);
  let pos = 0, i = 0;
  const next = async () => {
    if (id !== speakId) return;
    if (i >= parts.length) return fin();
    const part = parts[i++]; let start = clean.indexOf(part, pos); if (start < 0) start = pos; pos = start + part.length;
    const c = clipFor(part);
    if (!c) {
      // изречение без запис (с име или число от кода): чете го гласът на устройството, ако има такъв
      if (hasVoice()) {
        const u = new SpeechSynthesisUtterance(part), v = voiceFor(role) || bgVoice; u.voice = v; u.lang = v.lang; u.pitch = (ROLES[role] || ROLES.narr).pitch; u.rate = (opts.rate || 1) * 0.95; u.volume = opts.vVol ?? 1;
        u.onstart = () => { if (onword && id === speakId) onword(start); };
        u.onend = u.onerror = () => next(); speechSynthesis.speak(u);
      } else { if (onword) onword(start); setTimeout(next, 400 + part.length * 55); }
      return;
    }
    let b = null; try { b = await loadClip(c); } catch (_) {}
    if (id !== speakId) return;
    if (!b) { if (onword) onword(start); setTimeout(next, 300 + part.length * 55); return; }
    if (recCtx.state !== 'running') { try { await Promise.race([recCtx.resume(), new Promise(r => setTimeout(r, 400))]); } catch (_) {} }
    if (id !== speakId) return;
    if (recCtx.state !== 'running') { if (onword) onword(start); setTimeout(next, 300 + part.length * 55); return; }
    const src = recCtx.createBufferSource(), g = recCtx.createGain();
    const rate = (ROLE_RATE[role] || 1) * Math.min(1.25, Math.max(0.8, opts.rate || 1));
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = opts.vVol ?? 1;
    src.connect(g); g.connect(recCtx.destination);
    recSrc = src;
    const dur = b.duration / rate, t0 = performance.now();
    let tm = null;
    if (onword) tm = setInterval(() => { if (id !== speakId) return clearInterval(tm); onword(start + Math.floor(Math.min(1, (performance.now() - t0) / 1000 / dur) * part.length)); }, 90);
    let over = false;
    const end = () => { if (over) return; over = true; clearInterval(tm); clearTimeout(guard); if (recSrc === src) recSrc = null; next(); };
    const guard = setTimeout(end, dur * 1000 + 1500);
    src.onended = end;
    src.start();
  };
  next();
}

export function speak(text, role = 'narr', onend, force, onword) {
  stopSpeak();
  if (!force && !(role === 'narr' ? opts.voice : opts.dvoice)) return false;
  if (!text) return false;
  const useRec = wantsRec(role);
  if (!useRec && !hasVoice()) return false;
  const id = ++speakId;
  const clean = text.replace(/[„“"«»]/g, ' ');
  if (useRec) {
    let done = false;
    const fin = () => { if (done || id !== speakId) return; done = true; recBusy = false; if (onword) onword(clean.length); if (onend) onend(); };
    recBusy = true;
    speakRec(id, clean, role, fin, onword);
    return true;
  }

  const list = chunks(clean);
  const r = ROLES[role] || ROLES.narr;
  const voice = voiceFor(role) || bgVoice;
  // истински мъжки глас не се снижава толкова, колкото женски, който „играе“ мъж
  const realMale = voiceGender(voice) === 'm', wantMale = role === 'narr' || MALE_ROLES.has(role);
  const pitch = realMale && wantMale ? Math.min(1.1, r.pitch + 0.22) : realMale && !wantMale ? r.pitch + 0.3 : r.pitch;
  let done = false, off = 0;
  const fin = () => { if (done || id !== speakId) return; done = true; onword && onword(clean.length); onend && onend(); };
  const safety = setTimeout(fin, 3000 + clean.length * 110);
  list.forEach((part, k) => {
    const u = new SpeechSynthesisUtterance(part);
    const start = off; off += part.length;
    u.voice = voice; u.lang = voice.lang; u.pitch = pitch; u.rate = r.rate * (opts.rate || 1); u.volume = opts.vVol ?? 1;
    u.onstart = () => { if (id === speakId && onword) onword(start); };
    u.onboundary = e => { if (id === speakId && onword) onword(start + e.charIndex); };
    if (k === list.length - 1) { u.onend = () => { clearTimeout(safety); fin(); }; u.onerror = () => { clearTimeout(safety); fin(); }; }
    speechSynthesis.speak(u);
  });
  return true;
}
// чете само ако в момента никой не говори (подсказки, съобщения)
export function speakSoft(text, role = 'narr') { if (isSpeaking()) return false; return speak(text, role); }
export function stopSpeak() { speakId++; if ('speechSynthesis' in window) speechSynthesis.cancel(); recBusy = false; if (recSrc) { try { recSrc.onended = null; recSrc.stop(); } catch (_) {} recSrc = null; } }

export function setOptions(o) {
  Object.assign(opts, o);
  if (ctx) { musicBus.gain.value = 0.32 * opts.mVol; sfxBus.gain.value = 0.8 * opts.sVol; ambBus.gain.value = 0.35 * opts.sVol; }
  if (!opts.music) { music(null); ambience(null); }
  if (!opts.voice && !opts.dvoice) stopSpeak();
}
export const audioOpts = () => opts;
