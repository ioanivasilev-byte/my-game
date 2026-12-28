import { MatchMusic } from './MatchMusic';
import * as THREE from 'three';
import { settings } from '../core/Settings';
import type { Surface } from '../core/types';
import { rand } from '../core/math';

export interface GunSound {
  /** Low-frequency body thump (Hz). */
  thump: number;
  /** Crack noise band center (Hz). */
  crack: number;
  /** Decay time of the main transient (s). */
  decay: number;
  /** Tail length (s). */
  tail: number;
  gain: number;
  /** Mechanical action click after the shot. */
  mech?: number;
}

/**
 * Fully procedural audio: every sound is synthesised with WebAudio at runtime
 * (gunshots, reloads, footsteps, impacts, explosions, ambience, menu music).
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private ambience!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private noise!: AudioBuffer;
  private brown!: AudioBuffer;
  private compressor!: DynamicsCompressorNode;
  readonly listenerPos = new THREE.Vector3();
  private ambienceNodes: AudioNode[] = [];
  private ambientTimer = 0;
  private musicPlayer: MenuMusic | null = null;
  private score: MatchMusic | null = null;

  /** Must be called from a user gesture. */
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.25;
    this.master = ctx.createGain();
    this.sfx = ctx.createGain();
    this.music = ctx.createGain();
    this.ambience = ctx.createGain();
    this.sfx.connect(this.master);
    this.music.connect(this.master);
    this.ambience.connect(this.sfx);
    this.master.connect(this.compressor).connect(ctx.destination);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.6, 2.2);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(this.reverb).connect(this.sfx);
    this.noise = this.makeNoise(2, false);
    this.brown = this.makeNoise(4, true);
    this.applyVolumes();
    settings.subscribe(() => this.applyVolumes());
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const s = settings.get();
    this.master.gain.value = s.masterVolume;
    this.sfx.gain.value = s.sfxVolume;
    this.music.gain.value = s.musicVolume * 0.7;
    if (this.score) this.score.volume = s.matchMusic;
  }

  private makeNoise(seconds: number, brown: boolean) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  private impulse(seconds: number, decay: number) {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // early reflections (urban slap-back) + diffuse tail
        const early = i < ctx.sampleRate * 0.12 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 0.8 : 0;
        d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) + early) * 0.6;
      }
    }
    return buf;
  }

  /** Output node for a sound at a world position (or null = 2D). Returns [input node, distance]. */
  private out(pos: THREE.Vector3 | null, reverbAmount = 0.4, maxDist = 120): [AudioNode, number] | null {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    if (!pos) {
      g.connect(this.sfx);
      const r = ctx.createGain();
      r.gain.value = reverbAmount;
      g.connect(r).connect(this.reverbSend);
      return [g, 0];
    }
    const dist = pos.distanceTo(this.listenerPos);
    if (dist > maxDist) return null;
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 3;
    p.rolloffFactor = 1.1;
    p.maxDistance = maxDist;
    p.positionX.value = pos.x;
    p.positionY.value = pos.y;
    p.positionZ.value = pos.z;
    // distant sounds lose high frequencies
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(900, 18000 - dist * 260);
    g.connect(lp).connect(p).connect(this.sfx);
    const r = ctx.createGain();
    r.gain.value = Math.min(1, reverbAmount + dist / 80);
    lp.connect(r).connect(this.reverbSend);
    return [g, dist];
  }

  updateListener(cam: THREE.Camera) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    cam.getWorldPosition(this.listenerPos);
    const f = _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const u = _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (l.positionX) {
      l.positionX.value = this.listenerPos.x;
      l.positionY.value = this.listenerPos.y;
      l.positionZ.value = this.listenerPos.z;
      l.forwardX.value = f.x;
      l.forwardY.value = f.y;
      l.forwardZ.value = f.z;
      l.upX.value = u.x;
      l.upY.value = u.y;
      l.upZ.value = u.z;
    } else {
      l.setPosition(this.listenerPos.x, this.listenerPos.y, this.listenerPos.z);
      l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
  }

  private noiseSrc(t: number, dur: number, buf = this.noise) {
    const s = this.ctx!.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return s;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  // -------------------------------------------------------------------------
  gunshot(s: GunSound, pos: THREE.Vector3 | null, suppressedDistance = false) {
    if (!this.ctx) return;
    const o = this.out(pos, pos ? 0.5 : 0.3, 220);
    if (!o) return;
    const [dst, dist] = o;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const gainScale = s.gain * (pos ? 1.4 : 1);
    // crack: band-passed noise transient
    const crack = this.noiseSrc(t, s.decay + 0.05);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = s.crack * rand(0.92, 1.08);
    bp.Q.value = 0.7;
    const cg = ctx.createGain();
    this.env(cg, t, 1.4 * gainScale, 0.001, s.decay);
    crack.connect(bp).connect(cg).connect(dst);
    // broadband snap
    const snap = this.noiseSrc(t, 0.03);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const sg = ctx.createGain();
    this.env(sg, t, 0.9 * gainScale * (dist > 40 ? 0.3 : 1), 0.0005, 0.025);
    snap.connect(hp).connect(sg).connect(dst);
    // body thump: pitched-down sine
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(s.thump * 2.2, t);
    osc.frequency.exponentialRampToValueAtTime(s.thump * 0.5, t + 0.12);
    const og = ctx.createGain();
    this.env(og, t, 1.6 * gainScale, 0.002, 0.14);
    osc.connect(og).connect(dst);
    osc.start(t);
    osc.stop(t + 0.2);
    // low tail rumble (environment)
    const tail = this.noiseSrc(t, s.tail, this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const tg = ctx.createGain();
    this.env(tg, t + 0.01, 0.9 * gainScale, 0.02, s.tail);
    tail.connect(lp).connect(tg).connect(dst);
    if (s.mech && !pos) this.click(t + s.mech, 3200, 0.12);
    void suppressedDistance;
  }

  /** Short metallic click (reload parts, bolt, trigger). */
  click(t: number | null, freq: number, gain: number, pos: THREE.Vector3 | null = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const tt = t ?? ctx.currentTime;
    const o = this.out(pos, 0.15, 30);
    if (!o) return;
    const n = this.noiseSrc(tt, 0.05);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 3;
    const g = ctx.createGain();
    this.env(g, tt, gain, 0.001, 0.04);
    n.connect(bp).connect(g).connect(o[0]);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq * 0.7;
    const og = ctx.createGain();
    this.env(og, tt, gain * 0.35, 0.001, 0.06);
    osc.connect(og).connect(o[0]);
    osc.start(tt);
    osc.stop(tt + 0.1);
  }

  /** Reload/action sounds by name. */
  mechanical(kind: 'magOut' | 'magIn' | 'bolt' | 'boltBack' | 'boltForward' | 'shell' | 'pump' | 'slide' | 'equip' | 'empty' | 'pin', pos: THREE.Vector3 | null = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (kind) {
      case 'magOut':
        this.click(t, 1800, 0.35, pos);
        this.click(t + 0.05, 900, 0.2, pos);
        this.slideNoise(t + 0.02, 0.12, 1400, 0.12, pos);
        break;
      case 'magIn':
        this.slideNoise(t, 0.08, 1200, 0.15, pos);
        this.click(t + 0.08, 2400, 0.5, pos);
        this.click(t + 0.1, 1100, 0.3, pos);
        break;
      case 'bolt':
        this.click(t, 2600, 0.4, pos);
        this.slideNoise(t + 0.01, 0.07, 2200, 0.15, pos);
        this.click(t + 0.12, 3000, 0.5, pos);
        break;
      case 'boltBack':
        this.click(t, 1500, 0.35, pos);
        this.slideNoise(t, 0.1, 1800, 0.18, pos);
        break;
      case 'boltForward':
        this.slideNoise(t, 0.07, 2000, 0.15, pos);
        this.click(t + 0.07, 2800, 0.45, pos);
        break;
      case 'shell':
        this.click(t, 1300, 0.35, pos);
        this.slideNoise(t + 0.02, 0.06, 900, 0.12, pos);
        break;
      case 'pump':
        this.slideNoise(t, 0.12, 900, 0.3, pos);
        this.click(t + 0.1, 1200, 0.5, pos);
        this.slideNoise(t + 0.18, 0.1, 1100, 0.25, pos);
        this.click(t + 0.28, 1800, 0.5, pos);
        break;
      case 'slide':
        this.slideNoise(t, 0.07, 2400, 0.2, pos);
        this.click(t + 0.08, 3200, 0.45, pos);
        break;
      case 'equip':
        this.slideNoise(t, 0.15, 600, 0.12, pos);
        this.click(t + 0.12, 1600, 0.25, pos);
        break;
      case 'empty':
        this.click(t, 4200, 0.3, pos);
        break;
      case 'pin':
        this.click(t, 3800, 0.3, pos);
        this.click(t + 0.15, 2000, 0.2, pos);
        break;
    }
  }

  private slideNoise(t: number, dur: number, freq: number, gain: number, pos: THREE.Vector3 | null) {
    const ctx = this.ctx!;
    const o = this.out(pos, 0.1, 30);
    if (!o) return;
    const n = this.noiseSrc(t, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.frequency.linearRampToValueAtTime(freq * 1.4, t + dur);
    bp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(o[0]);
  }

  /** Body sliding over the ground: a long filtered scrape plus cloth rustle. */
  slide(surface: Surface, pos: THREE.Vector3 | null = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.2, 40);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 0.75);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(surface === 'gravel' || surface === 'dirt' ? 2600 : 1500, t);
    f.frequency.exponentialRampToValueAtTime(600, t + 0.7);
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    n.connect(f).connect(g).connect(o[0]);
    this.footstep(surface, pos, 1.1);
  }

  /** Hands and boots on an obstacle: a grab thump, gear rattle, then the landing. */
  vault(surface: Surface, climb: boolean) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(null, 0.15, 40);
    if (!o) return;
    const t = ctx.currentTime;
    const th = ctx.createOscillator();
    th.frequency.setValueAtTime(120, t);
    th.frequency.exponentialRampToValueAtTime(55, t + 0.08);
    const tg = ctx.createGain();
    this.env(tg, t, 0.28, 0.002, 0.1);
    th.connect(tg).connect(o[0]);
    th.start(t);
    th.stop(t + 0.12);
    for (let i = 0; i < 3; i++) {
      const tt = t + 0.05 + i * 0.07;
      const n = this.noiseSrc(tt, 0.05);
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 3500;
      const g = ctx.createGain();
      this.env(g, tt, 0.07, 0.001, 0.04);
      n.connect(f).connect(g).connect(o[0]);
    }
    void surface;
    void climb;
  }

  footstep(surface: Surface, pos: THREE.Vector3 | null, loud = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.12, 40);
    if (!o) return;
    const t = ctx.currentTime;
    const dst = o[0];
    const v = 0.22 * loud * rand(0.8, 1.1);
    // heel thud
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(surface === 'wood' ? 140 : 90, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.06);
    const og = ctx.createGain();
    this.env(og, t, v * (surface === 'wood' ? 1.4 : 0.9), 0.002, 0.07);
    osc.connect(og).connect(dst);
    osc.start(t);
    osc.stop(t + 0.1);
    if (surface === 'water') {
      // a leg pushed through water: a swelling rush, then drops falling back
      for (const [dt, len, fr, k] of [[0, 0.24, 700, 0.9], [0.05, 0.2, 1900, 0.5], [0.17, 0.12, 3400, 0.16]] as const) {
        const n = this.noiseSrc(t + dt, len);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(fr * rand(0.8, 1.1), t + dt);
        f.frequency.linearRampToValueAtTime(fr * 1.7, t + dt + len);
        const g = ctx.createGain();
        this.env(g, t + dt, v * k, 0.03, len * 0.8);
        n.connect(f).connect(g).connect(dst);
      }
      return;
    }
    // surface texture
    const grains = surface === 'gravel' || surface === 'dirt' ? 5 : 1;
    for (let i = 0; i < grains; i++) {
      const tt = t + i * rand(0.008, 0.02);
      const n = this.noiseSrc(tt, 0.06);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      const center: Record<string, number> = { concrete: 1800, asphalt: 1500, metal: 2600, wood: 700, gravel: 3200, dirt: 1400, tile: 3500, glass: 4500, flesh: 800 };
      f.frequency.value = (center[surface] ?? 1800) * rand(0.85, 1.15);
      f.Q.value = surface === 'gravel' ? 1.2 : 0.9;
      const g = ctx.createGain();
      this.env(g, tt, v * (grains > 1 ? 0.5 : 0.8), 0.001, surface === 'gravel' ? 0.03 : 0.05);
      n.connect(f).connect(g).connect(dst);
    }
    if (surface === 'metal') {
      for (const fr of [420, 1130, 1870]) {
        const r = ctx.createOscillator();
        r.frequency.value = fr * rand(0.97, 1.03);
        const rg = ctx.createGain();
        this.env(rg, t, v * 0.18, 0.002, 0.25);
        r.connect(rg).connect(dst);
        r.start(t);
        r.stop(t + 0.3);
      }
    }
  }

  impact(surface: Surface, pos: THREE.Vector3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.2, 60);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 0.08);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = surface === 'metal' ? 3500 : surface === 'wood' ? 900 : surface === 'flesh' ? 500 : 2000;
    const g = ctx.createGain();
    this.env(g, t, surface === 'flesh' ? 0.7 : 0.4, 0.001, 0.07);
    n.connect(f).connect(g).connect(o[0]);
    if (surface === 'metal' || (Math.random() < 0.12 && surface !== 'flesh')) {
      // ricochet whine
      const r = ctx.createOscillator();
      r.type = 'sine';
      const f0 = rand(2500, 4200);
      r.frequency.setValueAtTime(f0, t);
      r.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + 0.35);
      const rg = ctx.createGain();
      this.env(rg, t, 0.08, 0.005, 0.32);
      r.connect(rg).connect(o[0]);
      r.start(t);
      r.stop(t + 0.4);
    }
  }

  /** Supersonic crack of a bullet passing near the listener. */
  whiz(pos: THREE.Vector3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.05, 20);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 0.12);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(5000, t);
    f.frequency.exponentialRampToValueAtTime(1500, t + 0.1);
    f.Q.value = 4;
    const g = ctx.createGain();
    this.env(g, t, 0.5, 0.005, 0.1);
    n.connect(f).connect(g).connect(o[0]);
  }

  explosion(pos: THREE.Vector3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.9, 400);
    if (!o) return;
    const [dst, dist] = o;
    const t = ctx.currentTime + dist / 343;
    const n = this.noiseSrc(t, 2.5, this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 1.8);
    const g = ctx.createGain();
    this.env(g, t, 5, 0.005, 2.2);
    n.connect(lp).connect(g).connect(dst);
    const crack = this.noiseSrc(t, 0.3);
    const cg = ctx.createGain();
    this.env(cg, t, 2.2, 0.001, 0.25);
    crack.connect(cg).connect(dst);
    const sub = ctx.createOscillator();
    sub.frequency.setValueAtTime(75, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.9);
    const sg = ctx.createGain();
    this.env(sg, t, 3.5, 0.005, 1.0);
    sub.connect(sg).connect(dst);
    sub.start(t);
    sub.stop(t + 1.2);
    // debris patter
    for (let i = 0; i < 10; i++) {
      const tt = t + 0.3 + Math.random() * 1.2;
      const d = this.noiseSrc(tt, 0.03);
      const df = ctx.createBiquadFilter();
      df.type = 'bandpass';
      df.frequency.value = rand(1500, 4000);
      const dg = ctx.createGain();
      this.env(dg, tt, 0.15, 0.001, 0.03);
      d.connect(df).connect(dg).connect(dst);
    }
  }

  /** A live cable arcing: a sharp crackle over a mains buzz. */
  /** Masonry giving way: a low rumble and a scatter of falling blocks. */
  crumble(pos: THREE.Vector3, amount: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.5, 140);
    if (!o) return;
    const t = ctx.currentTime + 0.05;
    const dst = o[0];
    const rumble = this.noiseSrc(t, 1.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const rg = ctx.createGain();
    this.env(rg, t, 0.5 + amount * 0.5, 0.02, 1.4);
    rumble.connect(lp).connect(rg).connect(dst);
    const n = 5 + Math.round(amount * 10);
    for (let i = 0; i < n; i++) {
      const tt = t + 0.1 + Math.random() * (0.6 + amount * 0.9);
      const s = this.noiseSrc(tt, 0.08);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = rand(300, 1400);
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      this.env(g, tt, rand(0.15, 0.4), 0.002, rand(0.05, 0.12));
      s.connect(bp).connect(g).connect(dst);
    }
  }

  electricArc(pos: THREE.Vector3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.35, 45);
    if (!o) return;
    const t = ctx.currentTime;
    const dst = o[0];
    for (let i = 0; i < 6; i++) {
      const tt = t + Math.random() * 0.18;
      const n = this.noiseSrc(tt, 0.06);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = rand(1800, 5200);
      bp.Q.value = 0.8;
      const g = ctx.createGain();
      this.env(g, tt, rand(0.25, 0.5), 0.001, rand(0.02, 0.06));
      n.connect(bp).connect(g).connect(dst);
    }
    const buzz = ctx.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(100, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const bg = ctx.createGain();
    this.env(bg, t, 0.12, 0.005, 0.28);
    buzz.connect(lp).connect(bg).connect(dst);
    buzz.start(t);
    buzz.stop(t + 0.4);
  }

  /** A parked car's alarm: two alternating horn tones for a few seconds. */
  carAlarm(pos: THREE.Vector3, seconds = 7) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.2, 90);
    if (!o) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < seconds * 4; i++) {
      const tt = t + i * 0.25;
      osc.frequency.setValueAtTime(i % 2 ? 640 : 900, tt);
      g.gain.setValueAtTime(0.11, tt);
      g.gain.setValueAtTime(0.11, tt + 0.2);
      g.gain.linearRampToValueAtTime(0, tt + 0.24);
    }
    osc.connect(lp).connect(g).connect(o[0]);
    osc.start(t);
    osc.stop(t + seconds + 0.1);
  }

  glassBreak(pos: THREE.Vector3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.3, 70);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 0.4);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const g = ctx.createGain();
    this.env(g, t, 0.8, 0.002, 0.35);
    n.connect(hp).connect(g).connect(o[0]);
    for (let i = 0; i < 14; i++) {
      const tt = t + Math.random() * 0.6;
      const s = ctx.createOscillator();
      s.frequency.value = rand(3000, 7500);
      const sg = ctx.createGain();
      this.env(sg, tt, 0.06, 0.001, rand(0.05, 0.15));
      s.connect(sg).connect(o[0]);
      s.start(tt);
      s.stop(tt + 0.2);
    }
  }

  /** UI / feedback tones. */
  hitmarker(kill: boolean, headshot: boolean) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(null, 0.05)!;
    const tone = (f: number, at: number, d: number, v: number, type: OscillatorType = 'sine') => {
      const s = ctx.createOscillator();
      s.type = type;
      s.frequency.value = f;
      const g = ctx.createGain();
      this.env(g, at, v, 0.002, d);
      s.connect(g).connect(o[0]);
      s.start(at);
      s.stop(at + d + 0.05);
    };
    // a low knock under the tick, so a landed shot is felt and not only heard
    const body = 0.25 + 0.75 * settings.get().hitFeedback;
    const knock = (f0: number, f1: number, d: number, v: number) => {
      const s = ctx.createOscillator();
      s.type = 'sine';
      s.frequency.setValueAtTime(f0, t);
      s.frequency.exponentialRampToValueAtTime(f1, t + d);
      const g = ctx.createGain();
      this.env(g, t, v * body, 0.002, d);
      s.connect(g).connect(o[0]);
      s.start(t);
      s.stop(t + d + 0.05);
    };
    if (kill) knock(190, 48, 0.2, 0.7);
    else knock(headshot ? 260 : 170, headshot ? 110 : 80, 0.07, 0.42);
    if (headshot) tone(3100, t, 0.16, 0.1);
    if (kill) {
      tone(1046, t, 0.12, 0.2, 'triangle');
      tone(1568, t + 0.07, 0.25, 0.18, 'triangle');
      if (headshot) tone(2093, t + 0.14, 0.3, 0.12, 'triangle');
    } else {
      const n = this.noiseSrc(t, 0.03);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = headshot ? 5200 : 3800;
      const g = ctx.createGain();
      this.env(g, t, 0.35, 0.001, 0.03);
      n.connect(f).connect(g).connect(o[0]);
    }
  }

  ui(kind: 'hover' | 'click' | 'back') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(null, 0.1)!;
    const s = ctx.createOscillator();
    s.type = 'triangle';
    s.frequency.setValueAtTime(kind === 'hover' ? 1800 : kind === 'click' ? 900 : 600, t);
    if (kind === 'click') s.frequency.exponentialRampToValueAtTime(1500, t + 0.06);
    const g = ctx.createGain();
    this.env(g, t, kind === 'hover' ? 0.03 : 0.08, 0.002, kind === 'hover' ? 0.04 : 0.1);
    s.connect(g).connect(o[0]);
    s.start(t);
    s.stop(t + 0.15);
  }

  hurt() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(null, 0.05)!;
    const n = this.noiseSrc(t, 0.15, this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    const g = ctx.createGain();
    this.env(g, t, 1.2, 0.002, 0.15);
    n.connect(lp).connect(g).connect(o[0]);
  }


  // ------------------------------------------------------------------ extended effects
  /** Jet fly-over (airstrike inbound). */
  jet(pos: THREE.Vector3 | null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.6, 600);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 4.5, this.brown);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(1400, t + 1.8);
    bp.frequency.exponentialRampToValueAtTime(200, t + 4.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(3.5, t + 1.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.4);
    n.connect(bp).connect(g).connect(o[0]);
    const w = ctx.createOscillator();
    w.type = 'sawtooth';
    w.frequency.setValueAtTime(900, t);
    w.frequency.exponentialRampToValueAtTime(420, t + 4);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.0001, t);
    wg.gain.exponentialRampToValueAtTime(0.06, t + 1.9);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    w.connect(wg).connect(o[0]);
    w.start(t);
    w.stop(t + 4.5);
  }

  /** Small quadcopter buzz while flying the recon drone. */
  droneHum(): { setPos: (p: THREE.Vector3) => void; stop: () => void } | null {
    if (!this.ctx || !this.sfx) return null;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 196;
    const o2 = ctx.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.value = 203;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.4);
    o.connect(lp);
    o2.connect(lp);
    lp.connect(g).connect(this.sfx);
    o.start(t);
    o2.start(t);
    return {
      setPos: () => undefined,
      stop: () => {
        const n = ctx.currentTime;
        g.gain.setTargetAtTime(0.0001, n, 0.1);
        o.stop(n + 0.5);
        o2.stop(n + 0.5);
      },
    };
  }

  /** Flashbang: a sharp crack with a bright, ringing tail. */
  flashbang(pos: THREE.Vector3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 1.4, 250);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 0.6);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    n.connect(hp).connect(g).connect(o[0]);
    const b = ctx.createOscillator();
    b.frequency.setValueAtTime(90, t);
    b.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(2.5, t);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    b.connect(bg).connect(o[0]);
    b.start(t);
    b.stop(t + 0.4);
  }

  /** High-pitched tinnitus after being flashed (intensity 0..1). */
  tinnitus(seconds: number, intensity: number) {
    if (!this.ctx || !this.sfx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 3900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * intensity + 0.001, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + seconds + 0.1);
  }

  /** Rocket motor ignition and the hiss of its flight. */
  rocket(pos: THREE.Vector3 | null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = this.out(pos, 0.9, 300);
    if (!o) return;
    const t = ctx.currentTime;
    const n = this.noiseSrc(t, 1.6, this.brown);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(1800, t);
    bp.frequency.exponentialRampToValueAtTime(500, t + 1.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(2.2, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    n.connect(bp).connect(g).connect(o[0]);
  }

  /** Looping helicopter rotor. Returns a handle to move/stop it. */
  rotor(): { setPos: (p: THREE.Vector3) => void; stop: () => void } | null {
    if (!this.ctx) return null;
    const ctx = this.ctx;
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 12;
    p.rolloffFactor = 1;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(1.4, ctx.currentTime, 0.8);
    const n = ctx.createBufferSource();
    n.buffer = this.brown;
    n.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const am = ctx.createGain();
    am.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 17;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.45;
    lfo.connect(lfoG).connect(am.gain);
    n.connect(lp).connect(am).connect(g).connect(p).connect(this.sfx);
    const whine = ctx.createOscillator();
    whine.type = 'triangle';
    whine.frequency.value = 2300;
    const wg = ctx.createGain();
    wg.gain.value = 0.015;
    whine.connect(wg).connect(g);
    n.start();
    lfo.start();
    whine.start();
    return {
      setPos: (q) => {
        p.positionX.value = q.x;
        p.positionY.value = q.y;
        p.positionZ.value = q.z;
      },
      stop: () => {
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.6);
        const end = ctx.currentTime + 3;
        n.stop(end);
        lfo.stop(end);
        whine.stop(end);
      },
    };
  }

  /** Short stinger for medals / killstreak availability. */
  sting(kind: 'medal' | 'streak' | 'uav' | 'objective' | 'warning') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(null, 0.15)!;
    const notes: Record<typeof kind, [number, number][]> = {
      medal: [[659, 0], [988, 0.07]],
      streak: [[523, 0], [659, 0.09], [784, 0.18], [1046, 0.27]],
      uav: [[1400, 0], [1400, 0.25]],
      objective: [[440, 0], [554, 0.12], [659, 0.24]],
      warning: [[300, 0], [250, 0.2], [300, 0.4], [250, 0.6]],
    };
    for (const [f, at] of notes[kind]) {
      const s = ctx.createOscillator();
      s.type = kind === 'warning' ? 'square' : 'triangle';
      s.frequency.value = f;
      const g = ctx.createGain();
      this.env(g, t + at, kind === 'warning' ? 0.05 : 0.14, 0.004, 0.22);
      s.connect(g).connect(o[0]);
      s.start(t + at);
      s.stop(t + at + 0.3);
    }
  }

  /** Two dull beats felt more than heard; `k` 0..1 how badly hurt. */
  heartbeat(k: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = this.out(null, 0.05)!;
    for (const [at, f, v] of [[0, 62, 0.5], [0.16, 50, 0.36]]) {
      const s = ctx.createOscillator(), g = ctx.createGain();
      s.frequency.setValueAtTime(f, t + at);
      s.frequency.exponentialRampToValueAtTime(f * 0.6, t + at + 0.12);
      this.env(g, t + at, v * (0.4 + 0.6 * Math.max(0, Math.min(1, k))), 0.008, 0.14);
      s.connect(g).connect(o[0]);
      s.start(t + at);
      s.stop(t + at + 0.2);
    }
  }

  whoosh() {
    this.knife(false);
  }

  /** Stock against a body or a wall: a dull knock with the rattle of the gun. */
  butt(body: boolean) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = this.out(null, 0.15)!;
    const n = this.noiseSrc(t, 0.16, this.brown), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass';
    lp.frequency.value = body ? 620 : 1900;
    this.env(g, t, 2.4, 0.002, 0.13);
    n.connect(lp).connect(g).connect(o[0]);
    const k = ctx.createOscillator(), kg = ctx.createGain();
    k.frequency.setValueAtTime(body ? 130 : 210, t);
    k.frequency.exponentialRampToValueAtTime(55, t + 0.1);
    this.env(kg, t, 0.7, 0.002, 0.12);
    k.connect(kg).connect(o[0]);
    k.start(t);
    k.stop(t + 0.2);
    this.click(null, 1500, 0.35);
  }

  /** Knife swing (whoosh) and optional flesh impact. */
  knife(hit: boolean) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(null, 0.1)!;
    const n = this.noiseSrc(t, 0.25);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2;
    bp.frequency.setValueAtTime(800, t);
    bp.frequency.exponentialRampToValueAtTime(3500, t + 0.15);
    const g = ctx.createGain();
    this.env(g, t, 0.5, 0.03, 0.18);
    n.connect(bp).connect(g).connect(o[0]);
    if (hit) {
      const h = this.noiseSrc(t + 0.12, 0.12, this.brown);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const hg = ctx.createGain();
      this.env(hg, t + 0.12, 1.6, 0.002, 0.1);
      h.connect(lp).connect(hg).connect(o[0]);
    }
  }

  /** Distant thunder clap with rumble. */
  thunder(distance: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + distance / 343;
    const o = this.out(null, 0.9)!;
    const n = this.noiseSrc(t, 6, this.brown);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.max(200, 1600 - distance), t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 5);
    const g = ctx.createGain();
    const v = Math.max(0.6, 4 - distance / 400);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.08);
    g.gain.exponentialRampToValueAtTime(v * 0.4, t + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5.8);
    n.connect(lp).connect(g).connect(o[0]);
  }

  private rainNodes: AudioNode[] = [];
  /** Rain bed on/off (intensity 0..1). */
  setRain(intensity: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    for (const n of this.rainNodes) {
      try {
        (n as AudioBufferSourceNode).stop?.();
      } catch {
        /* already stopped */
      }
      n.disconnect();
    }
    this.rainNodes = [];
    if (intensity <= 0) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.value = 0.16 * intensity;
    src.connect(hp).connect(lp).connect(g).connect(this.ambience);
    src.start();
    this.rainNodes.push(src, hp, lp, g);
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Wings of a bird going up: quick beats that get softer. */
  flutter(pos: THREE.Vector3, pitch = 1) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.12, 60);
    if (!o) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    for (let i = 0; i < 9; i++) {
      const t = t0 + (i * rand(0.078, 0.09)) / pitch, n = this.noiseSrc(t, 0.09), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass';
      bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(rand(900, 1300) * pitch, t);
      bp.frequency.exponentialRampToValueAtTime(420 * pitch, t + 0.07);
      this.env(g, t, 0.34 * Math.pow(0.86, i), 0.012, 0.055);
      n.connect(bp).connect(g).connect(o[0]);
    }
  }

  /** A voice through two formants: source pitch and mouth shape move along the call. */
  animal(kind: 'goat' | 'cow' | 'chicken' | 'pigeon' | 'crow' | 'gull', pos: THREE.Vector3) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.3, kind === 'cow' ? 110 : 75);
    if (!o) return;
    const ctx = this.ctx, k = rand(0.92, 1.1);
    const say = (at: number, dur: number, f: [number, number, number], form: [number, number], gain: number, shake = 0, rough = 0, wave: OscillatorType = 'sawtooth') => {
      const t = ctx.currentTime + at, osc = ctx.createOscillator(), g = ctx.createGain(), end = t + dur;
      osc.type = wave;
      osc.frequency.setValueAtTime(f[0] * k, t);
      osc.frequency.linearRampToValueAtTime(f[1] * k, t + dur * 0.35);
      osc.frequency.linearRampToValueAtTime(f[2] * k, end);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + Math.min(0.06, dur * 0.25));
      g.gain.setValueAtTime(gain, t + dur * 0.6);
      g.gain.linearRampToValueAtTime(0.0001, end);
      const body = ctx.createGain();
      if (shake) {
        // the bleat: loudness and pitch tremble together
        const l = ctx.createOscillator(), a = ctx.createGain(), b = ctx.createGain();
        l.frequency.value = shake * k;
        a.gain.value = 0.45;
        b.gain.value = f[1] * 0.045;
        l.connect(a).connect(body.gain);
        l.connect(b).connect(osc.frequency);
        l.start(t);
        l.stop(end);
      }
      form.forEach((q, i) => {
        const bp = ctx.createBiquadFilter(), v = ctx.createGain();
        bp.type = 'bandpass';
        bp.frequency.value = q * k;
        bp.Q.value = i ? 6 : 4;
        v.gain.value = i ? 0.7 : 1;
        osc.connect(bp).connect(v).connect(body);
      });
      if (rough) {
        const n = this.noiseSrc(t, dur), bp = ctx.createBiquadFilter(), v = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
        bp.type = 'bandpass';
        bp.frequency.value = form[0] * k * 1.15;
        bp.Q.value = 1.6;
        v.gain.value = rough;
        l.type = 'sawtooth';
        l.frequency.value = 62 * k;
        lg.gain.value = 0.5;
        l.connect(lg).connect(body.gain);
        l.start(t);
        l.stop(end);
        n.connect(bp).connect(v).connect(body);
      }
      body.connect(g).connect(o[0]);
      osc.start(t);
      osc.stop(end + 0.02);
    };
    if (kind === 'goat') say(0, rand(0.6, 1.0), [330, 365, 300], [780, 1750], 0.5, 9.5, 0.12);
    else if (kind === 'cow') say(0, rand(1.3, 1.9), [105, 150, 118], [330, 760], 0.8, 0, 0.05);
    else if (kind === 'chicken') {
      const n = 2 + Math.floor(rand(0, 4));
      for (let i = 0; i < n; i++) say(i * rand(0.2, 0.34), i === n - 1 ? 0.24 : 0.09, i === n - 1 ? [430, 620, 480] : [400, 440, 330], [950, 2100], 0.3, 0, 0.1);
    } else if (kind === 'pigeon') for (let i = 0; i < 3; i++) say(i * 0.42, i === 1 ? 0.36 : 0.24, [330, 390, 320], [390, 800], 0.32, 26, 0, 'sine');
    else if (kind === 'crow') for (let i = 0, n = 2 + Math.floor(rand(0, 3)); i < n; i++) say(i * 0.42, 0.28, [480, 540, 400], [1250, 2300], 0.34, 0, 0.75);
    else for (let i = 0, n = 3 + Math.floor(rand(0, 3)); i < n; i++) say(i * 0.3, 0.24, [900, 1350, 820], [1500, 2900], 0.26, 0, 0.12);
  }

  /** Spoken callout through a band-limited "radio" voice (Web Speech API). */
  voice(text: string, opts: { pos?: THREE.Vector3 | null; pitch?: number; rate?: number; radio?: boolean } = {}) {
    if (typeof speechSynthesis === 'undefined') return;
    const s = settings.get();
    let vol = s.masterVolume * s.sfxVolume;
    if (opts.pos) {
      const d = opts.pos.distanceTo(this.listenerPos);
      if (d > 45) return;
      vol *= Math.max(0.15, 1 - d / 45);
    }
    if (vol < 0.03) return;
    if (opts.radio && this.ctx) this.click(null, 2400, 0.05);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.volume = Math.min(1, vol);
    u.pitch = opts.pitch ?? 0.8;
    u.rate = opts.rate ?? 1.15;
    if (speechSynthesis.speaking && speechSynthesis.pending) return; // don't queue up a backlog
    speechSynthesis.speak(u);
  }

  // -------------------------------------------------------------------------
  /** Ambient bed: wind gusts and distant city drone, plus random distant events. */
  startAmbience() {
    if (!this.ctx || this.ambienceNodes.length) return;
    const ctx = this.ctx;
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 300;
    lfo.connect(lfoGain).connect(bp.frequency);
    const wg = ctx.createGain();
    wg.gain.value = 0.05;
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.11;
    const l2g = ctx.createGain();
    l2g.gain.value = 0.03;
    lfo2.connect(l2g).connect(wg.gain);
    wind.connect(bp).connect(wg).connect(this.ambience);
    const drone = ctx.createBufferSource();
    drone.buffer = this.brown;
    drone.loop = true;
    const dl = ctx.createBiquadFilter();
    dl.type = 'lowpass';
    dl.frequency.value = 120;
    const dg = ctx.createGain();
    dg.gain.value = 0.12;
    drone.connect(dl).connect(dg).connect(this.ambience);
    wind.start();
    drone.start();
    lfo.start();
    lfo2.start();
    this.ambience.gain.setValueAtTime(0, ctx.currentTime);
    this.ambience.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
    this.ambienceNodes = [wind, drone, lfo, lfo2];
  }

  stopAmbience() {
    for (const n of this.ambienceNodes) (n as AudioScheduledSourceNode).stop?.();
    this.ambienceNodes = [];
  }

  /** Random distant sounds (call each frame during gameplay). */
  updateAmbience(dt: number) {
    if (!this.ctx || !this.ambienceNodes.length) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = rand(6, 16);
    const a = Math.random() * Math.PI * 2;
    const p = this.listenerPos.clone().add(new THREE.Vector3(Math.cos(a) * 150, 10, Math.sin(a) * 150));
    const r = Math.random();
    if (r < 0.4) {
      // distant gunfire burst
      const n = 2 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) setTimeout(() => this.gunshot({ thump: 90, crack: 900, decay: 0.08, tail: 0.9, gain: 0.35 }, p), i * rand(90, 140));
    } else if (r < 0.6) this.explosion(p.multiplyScalar(1.4));
    else this.metalCreak(p);
  }

  private metalCreak(pos: THREE.Vector3) {
    const ctx = this.ctx!;
    const o = this.out(pos, 0.8, 400);
    if (!o) return;
    const t = ctx.currentTime;
    const car = ctx.createOscillator();
    car.type = 'sawtooth';
    car.frequency.setValueAtTime(rand(180, 260), t);
    car.frequency.linearRampToValueAtTime(rand(120, 200), t + 1.5);
    const mod = ctx.createOscillator();
    mod.frequency.value = rand(20, 40);
    const mg = ctx.createGain();
    mg.gain.value = 60;
    mod.connect(mg).connect(car.frequency);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800;
    bp.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + 1.6);
    car.connect(bp).connect(g).connect(o[0]);
    car.start(t);
    mod.start(t);
    car.stop(t + 1.7);
    mod.stop(t + 1.7);
  }

  // -------------------------------------------------------------------------
  playMenuMusic() {
    if (!this.ctx) return;
    if (!this.musicPlayer) this.musicPlayer = new MenuMusic(this.ctx, this.music, this.reverbSend, this.noise);
    this.musicPlayer.start();
  }

  /** Called every frame of a match with how tense it is (0..1); silent when it is not called. */
  matchMusic(dt: number, tension: number) {
    if (!this.ctx) return;
    const v = settings.get().matchMusic;
    if (v <= 0) return;
    if (!this.score) {
      // its own way out: the menu volume and the ringing ears do not touch it
      this.score = new MatchMusic(this.ctx, this.master, this.reverbSend, this.noise);
      this.score.volume = v;
    }
    this.score.update(dt, tension);
  }
  restartMatchMusic() {
    this.score?.restart();
  }

  stopMenuMusic() {
    this.musicPlayer?.stop();
  }

  setMuffled(on: boolean) {
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(on ? settings.get().sfxVolume * 0.35 : settings.get().sfxVolume, this.ctx.currentTime, 0.1);
  }
}

/** Generative dark ambient / synth score for the main menu. */
class MenuMusic {
  private playing = false;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private out: GainNode;
  private pad: { oscs: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null;
  // D minor progression: Dm - Bb - F - C(sus)
  private chords = [[50, 53, 57, 62], [46, 50, 53, 58], [41, 48, 53, 57], [48, 50, 55, 60]];
  private bass = [38, 34, 41, 36];

  constructor(private ctx: AudioContext, dest: AudioNode, reverb: AudioNode, private noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    const send = ctx.createGain();
    send.gain.value = 0.6;
    this.out.connect(send).connect(reverb);
  }

  private mtof(m: number) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  start() {
    if (this.playing) return;
    this.playing = true;
    const ctx = this.ctx;
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 3);
    // sustained pad voices
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lg = ctx.createGain();
    lg.gain.value = 500;
    lfo.connect(lg).connect(filter.frequency);
    lfo.start();
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    filter.connect(gain).connect(this.out);
    const oscs: OscillatorNode[] = [];
    for (let i = 0; i < 8; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = (i % 2 ? 1 : -1) * 9;
      o.frequency.value = this.mtof(this.chords[0][i % 4]);
      o.connect(filter);
      o.start();
      oscs.push(o);
    }
    oscs.push(lfo);
    this.pad = { oscs, gain, filter };
    this.nextTime = ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    const ctx = this.ctx;
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
    if (this.timer) clearInterval(this.timer);
    const pad = this.pad;
    setTimeout(() => pad?.oscs.forEach((o) => o.stop()), 1400);
    this.pad = null;
  }

  private schedule() {
    const ctx = this.ctx;
    const stepDur = 60 / 84 / 2; // 8th notes at 84 bpm
    while (this.nextTime < ctx.currentTime + 0.3) {
      const t = this.nextTime;
      const bar = Math.floor(this.step / 16) % 4;
      const s = this.step % 16;
      if (s === 0 && this.pad) {
        const chord = this.chords[bar];
        this.pad.oscs.slice(0, 8).forEach((o, i) => o.frequency.setTargetAtTime(this.mtof(chord[i % 4] + (i >= 4 ? 12 : 0)), t, 0.4));
      }
      // pulsing bass
      if (s % 2 === 0) this.note(this.mtof(this.bass[bar]), t, stepDur * 0.9, 0.12, 'sawtooth', 300);
      // kick on 1 and 9, snare-ish on 5 and 13
      if (this.step >= 32) {
        if (s === 0 || s === 8 || s === 11) this.kick(t);
        if (s === 4 || s === 12) this.snare(t);
        if (s % 2 === 1) this.hat(t);
      }
      // sparse arpeggio
      if (this.step >= 64 && (s === 3 || s === 7 || s === 10 || s === 14)) {
        const ch = this.chords[bar];
        this.note(this.mtof(ch[(s >> 2) % 4] + 24), t, 0.6, 0.04, 'triangle', 4000);
      }
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 256;
    }
  }

  private note(f: number, t: number, d: number, v: number, type: OscillatorType, cutoff: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff * 2, t);
    lp.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(lp).connect(g).connect(this.out);
    o.start(t);
    o.stop(t + d + 0.05);
  }

  private kick(t: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.35);
  }

  private snare(t: number) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    n.connect(f).connect(g).connect(this.out);
    n.start(t, Math.random());
    n.stop(t + 0.25);
  }

  private hat(t: number) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 8000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f).connect(g).connect(this.out);
    n.start(t, Math.random());
    n.stop(t + 0.06);
  }
}

const _f = new THREE.Vector3();
const _u = new THREE.Vector3();

export const audio = new AudioEngine();
