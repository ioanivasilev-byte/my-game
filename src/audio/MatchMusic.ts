/**
 * Score of a match, written on the fly: a drone and a heartbeat while it is quiet, then drums, a driving bass and
 * strings as the fight closes in. Every sound is a short one-shot scheduled a moment ahead, so that nothing is left
 * running: the music simply ends when `update` is no longer called (pause, end of the match).
 */
const STEP = 60 / 104 / 4;
/** Roots of the four-bar phrases (E minor, with the flat second for unease). */
const PHRASES = [[40, 40, 43, 41], [40, 38, 36, 41], [45, 43, 40, 41]];

export class MatchMusic {
  private next = 0;
  private step = 0;
  private phrase = 0;
  /** What is heard now, 0..1; follows `want` slowly down and quickly up. */
  level = 0;
  private out: GainNode;
  private send: GainNode;

  constructor(private ctx: AudioContext, dest: AudioNode, reverb: AudioNode, private noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.connect(dest);
    this.send = ctx.createGain();
    this.send.gain.value = 0.35;
    this.send.connect(reverb);
  }

  set volume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
    this.send.gain.setTargetAtTime(v * 0.35, this.ctx.currentTime, 0.1);
  }

  restart() {
    this.step = 0;
    this.phrase = Math.floor(Math.random() * PHRASES.length);
    this.level = 0;
    this.next = 0;
  }

  update(dt: number, want: number) {
    this.level += (want - this.level) * (1 - Math.exp(-dt * (want > this.level ? 1.6 : 0.22)));
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.06;
    while (this.next < now + 0.28) {
      this.play(this.next, this.step % 64, this.level);
      this.next += STEP;
      if (++this.step % 64 === 0 && Math.random() < 0.6) this.phrase = (this.phrase + 1) % PHRASES.length;
    }
  }

  private play(t: number, s: number, k: number) {
    const bar = s >> 4, b = s & 15, root = PHRASES[this.phrase][bar];
    const on = (from: number, full: number) => Math.min(1, Math.max(0, (k - from) / (full - from)));
    // --- always: a low drone, two detuned voices for each bar
    if (b === 0) {
      const v = 0.05 + 0.03 * k;
      this.tone(root - 12, t, STEP * 17, v, 'sawtooth', 160 + 260 * k, 0.9, -6);
      this.tone(root - 12, t, STEP * 17, v, 'sawtooth', 160 + 260 * k, 0.9, 7);
      if (bar % 2 === 0) this.tone(root + 19, t, STEP * 30, 0.012 + 0.012 * k, 'triangle', 1800, 1.4, 4);
    }
    // --- a slow heartbeat until the drums take over
    if (k < 0.45 && (b === 0 || b === 3)) this.drum(t, 62, 34, 0.26, (b ? 0.12 : 0.2) * (1 - on(0.3, 0.45)));
    // --- pulse
    const bass = on(0.18, 0.45);
    if (bass && b % 2 === 0) this.tone(root - (b === 14 ? 2 : 0), t, STEP * 1.5, 0.075 * bass * (b % 4 ? 0.7 : 1), 'sawtooth', 260 + 700 * k, 0.006);
    // --- drums
    const drums = on(0.38, 0.6);
    if (drums) {
      if (b === 0 || b === 6 || b === 10) this.drum(t, 128, 42, 0.3, 0.42 * drums);
      if (b === 4 || b === 12) this.hit(t, 1700, 0.16, 0.13 * drums);
      if (bar === 3 && b >= 12) this.drum(t, 190 - (b - 12) * 22, 70, 0.18, 0.24 * drums);
    }
    const hats = on(0.5, 0.72);
    if (hats && (b % 2 === 1 || k > 0.8)) this.hit(t, 7800, 0.035, 0.035 * hats * (b % 4 === 2 ? 1.5 : 1));
    // --- strings, short bows on a minor figure
    const strings = on(0.6, 0.85);
    if (strings && b % 2 === 0) {
      const fig = [0, 0, 3, 0, 7, 0, 3, 1];
      this.tone(root + 24 + fig[b >> 1], t, STEP * 1.3, 0.03 * strings, 'sawtooth', 2600, 0.012, 5);
      this.tone(root + 12 + fig[b >> 1], t, STEP * 1.3, 0.03 * strings, 'sawtooth', 1700, 0.012, -5);
    }
    // --- brass swell into every phrase at full tilt
    if (k > 0.78 && bar === 3 && b === 8) for (const n of [0, 7, 12]) this.tone(root + n, t, STEP * 8, 0.035, 'sawtooth', 1500, STEP * 7);
  }

  private tone(note: number, t: number, d: number, v: number, type: OscillatorType, cut: number, attack: number, detune = 0) {
    if (v < 0.002) return;
    const c = this.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = type;
    o.frequency.value = 440 * Math.pow(2, (note - 69) / 12);
    o.detune.value = detune;
    lp.type = 'lowpass';
    lp.frequency.value = cut;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + Math.min(attack, d * 0.9));
    g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(lp).connect(g);
    g.connect(this.out);
    if (d > 1) g.connect(this.send);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private drum(t: number, from: number, to: number, d: number, v: number) {
    if (v < 0.004) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + d * 0.5);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private hit(t: number, freq: number, d: number, v: number) {
    if (v < 0.002) return;
    const c = this.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise;
    f.type = freq > 5000 ? 'highpass' : 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.7;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    n.connect(f).connect(g).connect(this.out);
    n.start(t, Math.random() * 1.5, d + 0.02);
  }
}
