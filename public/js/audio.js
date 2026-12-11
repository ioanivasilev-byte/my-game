// Звук и музика, синтезирани с Web Audio (без звукови файлове).
// Браузърите пускат звук само след докосване/клик – затова unlock()
// се вика при първото действие на потребителя.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Клаксони (синтезирани). custom = записан с микрофона на телефона.
export const HORNS = {
  classic: { name: 'Класически', emoji: '📯' },
  truck:   { name: 'Камион',     emoji: '🚛' },
  duck:    { name: 'Патица',     emoji: '🦆' },
  clown:   { name: 'Клоун',      emoji: '🤡' },
  cow:     { name: 'Крава',      emoji: '🐄' },
  laser:   { name: 'Лазер',      emoji: '👾' },
  fanfare: { name: 'Фанфари',    emoji: '🎺' },
  custom:  { name: 'Моят глас',  emoji: '🎤' },
};

// сила на звука по групи (0..1) – от настройките
function loadVolumes() {
  try { return { music: 1, sfx: 1, engine: 1, ...JSON.parse(localStorage.getItem('tpr-volumes')) }; } catch { return { music: 1, sfx: 1, engine: 1 }; }
}

// ---------- Песни ----------
// Акорди: [основен тон (MIDI), минор?]. Мелодия: MIDI ноти по осмини (null = пауза).
const SONGS = {
  lobby: {
    bpm: 96,
    chords: [[48, false], [45, true], [41, false], [43, false]], // C Am F G
    drums: { kick: [0, 8], snare: [], hat: [2, 6, 10, 14], open: [] },
    bassSteps: [0, 8],
    pad: true,
    arp: true,
    melody: null,
  },
  race: {
    bpm: 140,
    chords: [[45, true], [41, false], [48, false], [43, false]], // Am F C G
    drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [2, 6, 10, 14] },
    bassSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    pad: false,
    arp: false,
    melody: [
      [69, null, 72, 74, 76, null, 74, 72],
      [72, null, 69, 72, 77, null, 76, 74],
      [76, null, 72, 76, 79, null, 77, 76],
      [74, null, 71, 74, 79, null, 74, 71],
    ],
    melodyEvery: 2, // мелодията свири всеки втори цикъл
  },
  final: {
    bpm: 154,
    chords: [[45, true], [41, false], [48, false], [43, false]],
    drums: { kick: [0, 4, 8, 12, 14], snare: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], open: [2, 6, 10, 14] },
    bassSteps: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14],
    pad: false,
    arp: true,
    melody: [
      [81, 79, 76, 79, 81, null, 84, 81],
      [77, 76, 72, 76, 77, null, 81, 79],
      [79, 76, 72, 76, 79, null, 84, 83],
      [79, 74, 71, 74, 79, null, 83, 86],
    ],
    melodyEvery: 1,
  },
};

export class GameAudio {
  constructor({ music = true } = {}) {
    this.ctx = null;
    this.withMusic = music;
    // всеки път започваме със звук (запазеното „изключено“ объркваше хората)
    this.muted = false;
    this.song = null;
    this.wantSong = null;
    this.step = 0;
    this.loop = 0;
    this.nextTime = 0;
    this.timer = null;
    this.engine = null;
    this.lastSfx = {};
    this.volumes = loadVolumes();
  }

  setVolumes(v) {
    this.volumes = { ...this.volumes, ...v };
    localStorage.setItem('tpr-volumes', JSON.stringify(this.volumes));
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(0.45 * this.volumes.music, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(1.1 * this.volumes.sfx, t, 0.05);
    this.engineBus.gain.setTargetAtTime(this.volumes.engine, t, 0.05);
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  unlock() {
    // iPhone: звукът да се чува и когато страничният бутон е на „тихо“
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1.15;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.45 * this.volumes.music;
      this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 1.1 * this.volumes.sfx;
      this.sfxBus.connect(this.master);
      this.engineBus = ctx.createGain();
      this.engineBus.gain.value = this.volumes.engine;
      this.engineBus.connect(this.master);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.timer = setInterval(() => this.schedule(), 25);
    }
    if (this.ctx.state !== 'running') {
      this.ctx.resume();
      // кратък тих звук – някои телефони отключват звука едва след първия изсвирен буфер
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
      src.start(0);
    }
    if (this.wantSong && this.song !== this.wantSong) this.music(this.wantSong);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1.15, this.ctx.currentTime, 0.05);
  }

  // ---------- Музика ----------
  music(name) {
    if (!this.withMusic) return;
    this.wantSong = name;
    if (!this.ctx) return;
    if (this.song === name) return;
    this.song = name;
    this.step = 0;
    this.loop = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.song) return;
    const song = SONGS[this.song];
    const stepDur = 60 / song.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this.playStep(song, this.step, this.nextTime, stepDur);
      this.step++;
      if (this.step >= 64) { this.step = 0; this.loop++; }
      this.nextTime += stepDur;
    }
  }

  playStep(song, step, t, sd) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const [root, minor] = song.chords[bar];
    const triad = [0, minor ? 3 : 4, 7];
    const out = this.musicBus;
    if (song.drums.kick.includes(s)) this.kick(t, out, 0.9);
    if (song.drums.snare.includes(s)) this.snare(t, out, 0.45);
    if (song.drums.hat.includes(s)) this.hat(t, out, song.drums.open.includes(s) ? 0.12 : 0.05, song.drums.open.includes(s));
    if (song.bassSteps.includes(s)) {
      const oct = song.bpm > 120 && s % 4 === 2 ? 12 : 0;
      this.bass(t, midi(root - 12 + oct), sd * (song.bpm > 120 ? 1.6 : 7), out);
    }
    if (song.pad && s === 0) this.pad(t, triad.map((i) => midi(root + 12 + i)), sd * 16, out);
    if (song.arp && s % 2 === 0) {
      const seq = [0, 1, 2, 1, 2, 3, 2, 1];
      const idx = seq[(s / 2) % 8];
      const n = idx === 3 ? root + 24 : root + 12 + triad[idx];
      this.pluck(t, midi(n + 12), sd * 1.5, out, song.bpm > 120 ? 0.035 : 0.05);
    }
    if (song.melody && s % 2 === 0 && this.loop % (song.melodyEvery || 1) === (song.melodyEvery > 1 ? 1 : 0)) {
      const n = song.melody[bar][s / 2];
      if (n) this.lead(t, midi(n), sd * 1.8, out);
    }
  }

  // ---------- Инструменти ----------
  env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  tone(type, f, t, dur, vol, out, attack = 0.005) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    this.env(g, t, vol, attack, dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  noiseHit(t, dur, vol, out, filterType, freq, q = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    const g = this.ctx.createGain();
    this.env(g, t, vol, 0.003, dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
    return f;
  }

  kick(t, out, vol) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    this.env(g, t, vol, 0.002, 0.28);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.3);
  }

  snare(t, out, vol) {
    this.noiseHit(t, 0.16, vol, out, 'bandpass', 1900, 0.8);
    this.tone('triangle', 190, t, 0.08, vol * 0.5, out);
  }

  hat(t, out, vol, open) {
    this.noiseHit(t, open ? 0.12 : 0.035, vol, out, 'highpass', 7500);
  }

  bass(t, f, dur, out) {
    const o = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(900, t);
    flt.frequency.exponentialRampToValueAtTime(250, t + dur);
    flt.Q.value = 5;
    this.env(g, t, 0.22, 0.005, dur);
    o.connect(flt).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  pad(t, freqs, dur, out) {
    for (const f of freqs) {
      this.tone('triangle', f, t, dur, 0.05, out, 0.25);
      this.tone('sine', f * 2, t, dur, 0.015, out, 0.3);
    }
  }

  pluck(t, f, dur, out, vol) { this.tone('triangle', f, t, dur, vol, out); }

  lead(t, f, dur, out) {
    this.tone('square', f, t, dur, 0.045, out, 0.01);
    this.tone('sawtooth', f * 1.005, t, dur, 0.02, out, 0.01);
  }

  // ---------- Звукови ефекти ----------
  can(name, gap = 0.06) {
    if (!this.ready) return false;
    const now = this.ctx.currentTime;
    if (this.lastSfx[name] && now - this.lastSfx[name] < gap) return false;
    this.lastSfx[name] = now;
    return true;
  }

  sfx(name, opt = {}) {
    if (!this.can(name, opt.gap)) return;
    const t = this.ctx.currentTime + 0.01;
    const out = this.sfxBus;
    const v = opt.vol ?? 1;
    switch (name) {
      case 'beep': this.tone('square', 523, t, 0.2, 0.18 * v, out); break;
      case 'go':
        this.tone('square', 1046, t, 0.6, 0.18 * v, out);
        this.tone('square', 523, t, 0.6, 0.1 * v, out);
        break;
      case 'engine': case 'tires': case 'turbo': {
        const notes = name === 'engine' ? [60, 64, 67, 72] : name === 'tires' ? [62, 66, 69, 74] : [64, 68, 71, 76];
        notes.forEach((n, i) => this.tone(name === 'tires' ? 'triangle' : 'square', midi(n + 12), t + i * 0.055, 0.14, 0.12 * v, out));
        if (name === 'turbo') this.sweep(t, 400, 2500, 0.35, 0.15 * v, out);
        break;
      }
      case 'turboGo':
        this.sweep(t, 250, 3500, 0.7, 0.3 * v, out);
        this.kick(t, out, 0.6 * v);
        break;
      case 'boost': {
        const o = this.tone('sine', 300, t, 0.3, 0.2 * v, out);
        o.frequency.exponentialRampToValueAtTime(1000, t + 0.25);
        break;
      }
      case 'hit':
        this.kick(t, out, 1 * v);
        this.noiseHit(t, 0.45, 0.4 * v, out, 'lowpass', 1400);
        break;
      case 'bump':
        this.kick(t, out, 0.45 * v);
        break;
      case 'oil': {
        const o = this.tone('sine', 500, t, 0.7, 0.18 * v, out, 0.02);
        o.frequency.exponentialRampToValueAtTime(140, t + 0.65);
        const lfo = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        lfo.frequency.value = 14;
        lg.gain.value = 60;
        lfo.connect(lg).connect(o.frequency);
        lfo.start(t); lfo.stop(t + 0.7);
        break;
      }
      case 'lap':
        this.tone('sine', 880, t, 0.7, 0.18 * v, out);
        this.tone('sine', 1320, t + 0.12, 0.7, 0.12 * v, out);
        break;
      case 'finish':
        [72, 76, 79, 84].forEach((n, i) => this.tone('square', midi(n), t + i * 0.12, i === 3 ? 0.9 : 0.15, 0.13 * v, out));
        [60, 64, 67].forEach((n) => this.tone('triangle', midi(n), t + 0.36, 0.9, 0.1 * v, out));
        break;
      case 'victory': {
        const seq = [[67, 0], [67, 0.15], [67, 0.3], [72, 0.45], [76, 0.9], [79, 1.2], [84, 1.5]];
        seq.forEach(([n, d], i) => this.tone('square', midi(n), t + d, i === seq.length - 1 ? 1.4 : 0.25, 0.12 * v, out));
        [48, 52, 55, 60].forEach((n) => this.tone('triangle', midi(n), t + 1.5, 1.6, 0.08 * v, out, 0.05));
        this.cheer(t + 0.2, 0.25 * v);
        break;
      }
      case 'cheer': this.cheer(t, 0.3 * v); break;
      case 'whoosh': this.sweep(t, 1800, 300, 0.35, 0.08 * v, out); break;
      case 'click': this.tone('triangle', 900, t, 0.04, 0.12 * v, out); break;
      case 'join':
        this.tone('triangle', midi(76), t, 0.12, 0.15 * v, out);
        this.tone('triangle', midi(83), t + 0.09, 0.2, 0.15 * v, out);
        break;
      case 'onTv':
        this.tone('sine', midi(84), t, 0.15, 0.12 * v, out);
        this.tone('sine', midi(88), t + 0.1, 0.25, 0.12 * v, out);
        break;
    }
  }

  // ---------- Клаксони ----------
  horn(kind, vol = 1, clip = null) {
    if (!this.can('horn', 0.35)) return;
    const t = this.ctx.currentTime + 0.01;
    const out = this.sfxBus;
    const v = vol;
    if (kind === 'custom' && clip) {
      const src = this.ctx.createBufferSource();
      src.buffer = clip;
      const g = this.ctx.createGain();
      g.gain.value = 1.4 * v;
      src.connect(g).connect(out);
      src.start(t);
      src.stop(t + Math.min(2.5, clip.duration));
      return;
    }
    const slide = (type, f1, f2, start, dur, vv) => {
      const o = this.tone(type, f1, t + start, dur, vv * v, out, 0.01);
      if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + start + dur);
      return o;
    };
    switch (kind) {
      case 'truck':
        slide('sawtooth', 147, 147, 0, 0.75, 0.12); slide('sawtooth', 185, 185, 0, 0.75, 0.1); slide('square', 220, 220, 0, 0.75, 0.05);
        break;
      case 'duck':
        for (const st of [0, 0.22]) {
          const o = slide('sawtooth', 700, 380, st, 0.16, 0.13);
          const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2;
          o.disconnect(); const g = this.ctx.createGain(); this.env(g, t + st, 0.25 * v, 0.01, 0.16);
          o.connect(f).connect(g).connect(out);
        }
        break;
      case 'clown':
        slide('square', 300, 900, 0, 0.25, 0.08); slide('square', 900, 250, 0.25, 0.3, 0.08);
        break;
      case 'cow': {
        const o = slide('sawtooth', 190, 120, 0, 0.9, 0.14);
        o.disconnect();
        const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
        const g = this.ctx.createGain(); this.env(g, t, 0.3 * v, 0.08, 0.9);
        o.connect(f).connect(g).connect(out);
        break;
      }
      case 'laser':
        slide('square', 1800, 200, 0, 0.18, 0.08); slide('square', 1800, 200, 0.2, 0.18, 0.08);
        break;
      case 'fanfare':
        [[67, 0], [72, 0.12], [76, 0.24], [79, 0.36]].forEach(([n, d], i) => this.tone('square', midi(n), t + d, i === 3 ? 0.45 : 0.11, 0.11 * v, out));
        break;
      default: // classic
        slide('square', 392, 392, 0, 0.42, 0.09); slide('square', 494, 494, 0, 0.42, 0.07);
    }
  }

  // записан клаксон: base64 -> AudioBuffer
  async decodeClip(b64) {
    if (!this.ctx || !b64) return null;
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return await this.ctx.decodeAudioData(bytes.buffer);
    } catch { return null; }
  }

  sweep(t, f1, f2, dur, vol, out) {
    const flt = this.noiseHit(t, dur, vol, out, 'bandpass', f1, 2);
    flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
  }

  cheer(t, vol) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    // „вълни“ в шума на публиката
    const lfo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lfo.frequency.value = 7;
    lg.gain.value = 300;
    lfo.connect(lg).connect(f.frequency);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t); src.stop(t + 3);
    lfo.start(t); lfo.stop(t + 3);
  }

  // ---------- Двигател ----------
  // level: 0..1.5 (скорост спрямо максималната), boost: турбо/ускорение, vol: сила
  engineSet(level, boost = false, vol = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    if (!this.engine) {
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
      const o2 = ctx.createOscillator(); o2.type = 'square';
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 3;
      const g = ctx.createGain(); g.gain.value = 0;
      o1.connect(flt); o2.connect(flt); flt.connect(g).connect(this.engineBus);
      o1.start(); o2.start();
      this.engine = { o1, o2, flt, g };
    }
    const e = this.engine;
    const t = ctx.currentTime;
    const f = 42 + Math.max(0, level) * 105 * (boost ? 1.15 : 1);
    e.o1.frequency.setTargetAtTime(f, t, 0.06);
    e.o2.frequency.setTargetAtTime(f * 0.501, t, 0.06);
    e.flt.frequency.setTargetAtTime(350 + level * 900 + (boost ? 800 : 0), t, 0.08);
    e.g.gain.setTargetAtTime((0.05 + Math.min(1, level) * 0.06) * vol, t, 0.1);
  }

  engineStop() {
    if (!this.engine) return;
    this.engine.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
  }
}
