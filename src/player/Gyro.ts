import * as THREE from 'three';
import { Store } from '../core/Store';
import { settings } from '../core/Settings';

export type GyroStatus = 'off' | 'waiting' | 'on' | 'denied' | 'unsupported';
export const gyroState = new Store<{ status: GyroStatus }>({ status: 'off' });

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _d = new THREE.Quaternion();
const RAD = Math.PI / 180;

/** Aim by tilting the phone. Works on orientation changes between events, so it has no drift or gimbal problems. */
class Gyro {
  /** Turn since the last frame, radians: yaw left and pitch up are positive. */
  private yaw = 0;
  private pitch = 0;
  private prev = new THREE.Quaternion();
  private hasPrev = false;
  private listening = false;
  private timer = 0;
  private lastTake = 0;

  /** Must run inside a tap: iPhones ask for permission. */
  async enable() {
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (!D) return gyroState.set({ status: 'unsupported' });
    try {
      if (typeof D.requestPermission === 'function' && (await D.requestPermission()) !== 'granted') return gyroState.set({ status: 'denied' });
    } catch {
      return gyroState.set({ status: 'denied' });
    }
    if (!settings.get().gyro) return;
    if (!this.listening) {
      this.listening = true;
      window.addEventListener('deviceorientation', this.onOrient);
      gyroState.set({ status: 'waiting' });
      // desktops and frames without the permission never send an event
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        if (gyroState.get().status === 'waiting') gyroState.set({ status: 'unsupported' });
      }, 2500);
    }
  }

  disable() {
    window.clearTimeout(this.timer);
    window.removeEventListener('deviceorientation', this.onOrient);
    this.listening = this.hasPrev = false;
    this.yaw = this.pitch = 0;
    gyroState.set({ status: 'off' });
  }

  private onOrient = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    if (gyroState.get().status !== 'on') gyroState.set({ status: 'on' });
    _q.setFromEuler(_e.set(e.beta * RAD, e.gamma * RAD, e.alpha * RAD, 'ZXY'));
    if (this.hasPrev) {
      // rotation since the last event, in the phone's own axes (x right, y up, z out of the screen in portrait)
      _d.copy(this.prev).invert().multiply(_q);
      const s = _d.w < 0 ? -2 : 2;
      const wx = _d.x * s, wy = _d.y * s;
      if (Math.hypot(wx, wy) < 0.6) {
        const legacy = (window as unknown as { orientation?: number }).orientation;
        const a = (screen.orientation?.angle ?? legacy ?? 0) * RAD;
        const c = Math.cos(a), n = Math.sin(a);
        // nobody is reading (menu, pause): don't let the turn pile up
        if (performance.now() - this.lastTake > 250) this.yaw = this.pitch = 0;
        this.pitch += c * wx - n * wy;
        this.yaw += n * wx + c * wy;
      }
    }
    this.prev.copy(_q);
    this.hasPrev = true;
  };

  /** Take the turn collected since the last call. */
  take(out: { yaw: number; pitch: number }) {
    out.yaw = this.yaw;
    out.pitch = this.pitch;
    this.yaw = this.pitch = 0;
    this.lastTake = performance.now();
  }
}

export const gyro = new Gyro();
