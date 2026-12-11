// Запис на състезанието и избор на най-яките моменти за повторение.
const FRAME_DT = 0.05;

export class Recorder {
  constructor() { this.reset(); }

  reset() {
    this.frames = [];   // { t, cars: {id: [x,z,h,sp,flags,steer]}, dyn, items }
    this.events = [];   // { t, score, label, ids, sfx }
    this.acc = 0;
  }

  record(dt, t, cars, dyn, items) {
    this.acc -= dt;
    if (this.acc > 0) return;
    this.acc = FRAME_DT;
    this.frames.push({ t, cars, dyn, items });
  }

  // ids[0] е главният герой на момента (камерата го следи)
  event(t, score, label, ids, sfx = 'hit') {
    this.events.push({ t, score, label, ids, sfx });
  }

  // До max момента, поне 5 сек един от друг, подредени по време.
  pickClips(max = 3) {
    const sorted = [...this.events].sort((a, b) => b.score - a.score || a.t - b.t);
    const chosen = [];
    const t0 = this.frames[0]?.t ?? 0;
    for (const e of sorted) {
      if (chosen.length >= max) break;
      if (e.t - t0 < 2.5) continue;
      if (chosen.some((c) => Math.abs(c.t - e.t) < 5)) continue;
      chosen.push(e);
    }
    return chosen.sort((a, b) => a.t - b.t);
  }

  // Състояние в момент t (колите – плавно между записите).
  at(t) {
    const f = this.frames;
    if (!f.length) return null;
    let lo = 0, hi = f.length - 1;
    if (t <= f[0].t) return { ...f[0], cars: f[0].cars };
    if (t >= f[hi].t) return f[hi];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (f[mid].t <= t) lo = mid; else hi = mid;
    }
    const a = f[lo], b = f[hi];
    const u = (t - a.t) / (b.t - a.t || 1);
    const cars = {};
    for (const id in a.cars) {
      const A = a.cars[id], B = b.cars[id] || A;
      const dh = Math.atan2(Math.sin(B[2] - A[2]), Math.cos(B[2] - A[2]));
      cars[id] = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + dh * u, A[3], A[4], A[5]];
    }
    return { t, cars, dyn: a.dyn, items: a.items };
  }
}
