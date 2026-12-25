import { logicalKey } from '../core/Keys';
import { Store } from '../core/Store';
import { settings } from '../core/Settings';
import { net } from './Net';
import { lobby } from './Lobby';

/**
 * Team voice chat over WebRTC.
 * Audio goes straight between players (peer to peer); only the short connection handshake travels through
 * the room channel, as ordinary game messages, so it works with Supabase and with the Node relay alike.
 * Every pair of teammates that joined voice gets one connection: the player with the lower id makes the
 * offer, so two players never offer to each other at once. ICE candidates are gathered before an offer or
 * answer is sent (one message each way instead of a stream of candidates).
 * The microphone is only opened after the player presses JOIN VOICE and the browser asks for permission.
 * Without permission (or without a microphone) the player still hears their team.
 */

export type VoiceMode = 'ptt' | 'open';

interface VoiceState {
  /** In voice: connected to teammates' audio. */
  joined: boolean;
  /** The microphone is open (permission given). */
  mic: boolean;
  /** Transmitting right now. */
  talking: boolean;
  mode: VoiceMode;
  /** Ids of players heard speaking right now. */
  speaking: number[];
  /** Ids of teammates connected by voice. */
  peers: number[];
  error: string;
  /** Joining (waiting for microphone permission). */
  busy: boolean;
}

const STORE_KEY = 'blackout.voice.v1';
const savedMode = (): VoiceMode => {
  try {
    return localStorage.getItem(STORE_KEY) === 'open' ? 'open' : 'ptt';
  } catch {
    return 'ptt';
  }
};

export const voiceState = new Store<VoiceState>({ joined: false, mic: false, talking: false, mode: savedMode(), speaking: [], peers: [], error: '', busy: false });

const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];

interface Peer {
  id: number;
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  level: number;
  made: number;
  energy: number;
  duration: number;
}

class VoiceChat {
  private stream: MediaStream | null = null;
  private peers = new Map<number, Peer>();
  /** Players (other than us) known to be in voice. */
  private inVoice = new Set<number>();
  private ctx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private pttKey = false;
  private pttTouch = false;
  private meter = 0;
  private ticks = 0;
  private buf = new Uint8Array(256);

  get supported() {
    return typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  constructor() {
    net.on((from, d) => {
      if (d.k === 'vc') void this.onSignal(from, d as unknown as Signal);
    });
    // teams can change in the lobby; players come and go
    lobby.subscribe(() => this.reconcile());
    net.state.subscribe(() => {
      if (!net.inRoom) {
        this.inVoice.clear();
        if (voiceState.get().joined) this.leave();
      } else this.reconcile();
    });
    window.addEventListener('keydown', (e) => {
      if (logicalKey(e.code) !== 'KeyB' || e.repeat || isTyping(e)) return;
      this.pttKey = true;
      this.updateTx();
    });
    window.addEventListener('keyup', (e) => {
      if (logicalKey(e.code) !== 'KeyB') return;
      this.pttKey = false;
      this.updateTx();
    });
    window.addEventListener('blur', () => {
      this.pttKey = this.pttTouch = false;
      this.updateTx();
    });
    settings.subscribe(() => this.applyVolume());
  }

  // ------------------------------------------------------------------ public

  /** Join team voice. Must be called from a tap or click: it asks for the microphone and starts audio. */
  async join() {
    if (!this.supported) return voiceState.set({ error: 'Voice chat is not supported in this browser' });
    if (!net.inRoom || voiceState.get().joined || voiceState.get().busy) return;
    voiceState.set({ busy: true, error: '' });
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
    let error = '';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.localAnalyser = this.ctx.createAnalyser();
      this.localAnalyser.fftSize = 512;
      src.connect(this.localAnalyser);
    } catch (e) {
      this.stream = null;
      const name = (e as Error)?.name;
      error = name === 'NotAllowedError' ? 'Microphone blocked: you can hear your team but not talk. Allow the microphone in the browser settings.' : 'No microphone found: listening only.';
    }
    voiceState.set({ joined: true, mic: !!this.stream, busy: false, error });
    this.updateTx();
    net.send('others', { k: 'vc', op: 'hi' });
    this.reconcile();
    this.tick();
  }

  leave() {
    if (!voiceState.get().joined) return;
    if (net.inRoom) net.send('others', { k: 'vc', op: 'bye' });
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.localAnalyser = null;
    voiceState.set({ joined: false, mic: false, talking: false, speaking: [], peers: [], error: '' });
  }

  setMode(mode: VoiceMode) {
    voiceState.set({ mode });
    try {
      localStorage.setItem(STORE_KEY, mode);
    } catch {
      /* storage off */
    }
    this.updateTx();
  }

  /** Hold-to-talk from the touch button. */
  touchTalk(on: boolean) {
    this.pttTouch = on;
    this.updateTx();
  }

  // ------------------------------------------------------------------ connections

  private teamOf(id: number) {
    const s = lobby.get();
    return s.coop ? 'blue' : (s.teams[id] ?? 'blue');
  }
  private mate(id: number) {
    return id !== net.myId && this.teamOf(id) === this.teamOf(net.myId) && net.state.get().players.some((p) => p.id === id);
  }

  /** Connect to teammates in voice, drop everyone else. */
  private reconcile() {
    if (!voiceState.get().joined) return;
    for (const id of [...this.peers.keys()]) if (!this.mate(id) || !this.inVoice.has(id)) this.drop(id);
    for (const id of this.inVoice) if (this.mate(id) && !this.peers.has(id) && net.myId < id) void this.offer(id);
    this.publishPeers();
  }

  private makePeer(id: number) {
    this.drop(id);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio();
    audio.autoplay = true;
    (audio as HTMLAudioElement & { playsInline: boolean }).playsInline = true;
    const peer: Peer = { id, pc, audio, level: 0, made: performance.now(), energy: 0, duration: 0 };
    if (this.stream) for (const t of this.stream.getAudioTracks()) pc.addTrack(t, this.stream);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      audio.srcObject = stream;
      this.applyVolume();
      void audio.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        // try once more from scratch (the offerer restarts)
        this.drop(id);
        if (net.myId < id && this.mate(id) && this.inVoice.has(id)) window.setTimeout(() => void this.offer(id), 1500);
      }
      this.publishPeers();
    };
    this.peers.set(id, peer);
    this.updateTx();
    return peer;
  }

  private drop(id: number) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    p.pc.ontrack = p.pc.onconnectionstatechange = null;
    p.pc.close();
    p.audio.srcObject = null;
    this.publishPeers();
  }

  private async offer(id: number) {
    const peer = this.makePeer(id);
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    await gathered(peer.pc);
    if (this.peers.get(id) !== peer) return;
    net.send(id, { k: 'vc', op: 'offer', sdp: peer.pc.localDescription?.sdp });
  }

  private async onSignal(from: number, d: Signal) {
    if (from === net.myId) return;
    switch (d.op) {
      case 'hi':
      case 'here':
        this.inVoice.add(from);
        // tell a newcomer we are in voice too, so the lower id of the two can call
        if (d.op === 'hi' && voiceState.get().joined) net.send(from, { k: 'vc', op: 'here' });
        this.reconcile();
        break;
      case 'bye':
        this.inVoice.delete(from);
        this.drop(from);
        break;
      case 'offer': {
        this.inVoice.add(from);
        if (!voiceState.get().joined || !this.mate(from) || typeof d.sdp !== 'string') return;
        const peer = this.makePeer(from);
        await peer.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        await gathered(peer.pc);
        if (this.peers.get(from) !== peer) return;
        net.send(from, { k: 'vc', op: 'answer', sdp: peer.pc.localDescription?.sdp });
        break;
      }
      case 'answer': {
        const peer = this.peers.get(from);
        if (!peer || typeof d.sdp !== 'string' || peer.pc.signalingState !== 'have-local-offer') return;
        await peer.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
        break;
      }
    }
  }

  // ------------------------------------------------------------------ audio

  private updateTx() {
    const s = voiceState.get();
    const talking = !!this.stream && s.joined && (s.mode === 'open' || this.pttKey || this.pttTouch);
    for (const t of this.stream?.getAudioTracks() ?? []) t.enabled = talking;
    if (talking !== s.talking) voiceState.set({ talking });
  }

  private applyVolume() {
    const v = Math.min(1, Math.max(0, settings.get().masterVolume * settings.get().voiceVolume));
    for (const p of this.peers.values()) p.audio.volume = v;
  }

  private level(an: AnalyserNode | null) {
    if (!an) return 0;
    an.getByteTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) {
      const x = (this.buf[i] - 128) / 128;
      sum += x * x;
    }
    return Math.sqrt(sum / this.buf.length);
  }

  /** Who is speaking, for the HUD (about 10 times a second). */
  private tick = () => {
    if (!voiceState.get().joined) return;
    const speaking: number[] = [];
    this.ticks++;
    for (const p of this.peers.values()) {
      // the received level comes from the connection's own statistics: reliable on every browser, and it
      // also proves that audio is really arriving
      if (this.ticks % 3 === 0)
        void p.pc
          .getStats()
          .then((stats) =>
            stats.forEach((r) => {
              if (r.type !== 'inbound-rtp' || r.kind !== 'audio' || typeof r.totalAudioEnergy !== 'number') return;
              // energy over the last interval (audioLevel alone can stay stale after the speaker stops)
              const dE = r.totalAudioEnergy - p.energy;
              const dT = r.totalSamplesDuration - p.duration;
              p.energy = r.totalAudioEnergy;
              p.duration = r.totalSamplesDuration;
              if (dT > 0) p.level = Math.sqrt(Math.max(0, dE) / dT);
            }),
          )
          .catch(() => {});
      if (p.level > 0.01) speaking.push(p.id);
    }
    const me = voiceState.get().talking ? this.level(this.localAnalyser) : 0;
    this.meter = Math.max(me, this.meter * 0.6);
    if (this.meter > 0.02) speaking.push(net.myId);
    const prev = voiceState.get().speaking;
    if (prev.length !== speaking.length || prev.some((x, i) => x !== speaking[i])) voiceState.set({ speaking });
    window.setTimeout(this.tick, 100);
  };

  private publishPeers() {
    const peers = [...this.peers.values()].filter((p) => p.pc.connectionState === 'connected').map((p) => p.id);
    const prev = voiceState.get().peers;
    if (prev.length !== peers.length || prev.some((x, i) => x !== peers[i])) voiceState.set({ peers });
  }
}

interface Signal {
  op: 'hi' | 'here' | 'bye' | 'offer' | 'answer';
  sdp?: string;
}

/** Wait until the connection has gathered its ICE candidates (or 3 seconds, whichever is first). */
function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const t = window.setTimeout(done, 3000);
    function done() {
      window.clearTimeout(t);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    }
    function check() {
      if (pc.iceGatheringState === 'complete') done();
    }
    pc.addEventListener('icegatheringstatechange', check);
  });
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

export const voice = new VoiceChat();
if (import.meta.env.DEV) (window as unknown as { __voice: unknown }).__voice = { voice, voiceState, net };
