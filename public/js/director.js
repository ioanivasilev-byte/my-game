// ТВ режисьор: сменя камерите като в телевизионно предаване на Формула 1.
// Кадри: общ план на групата, изглед на цялото трасе, камера зад колата,
// камера от колата, хеликоптер и камери край пистата с телеобектив.
import * as THREE from 'three';
import { SAMPLES, nearestIndex } from './tracks.js';

export const SHOT_NAMES = {
  pack: 'ОБЩ ПЛАН',
  aerial: 'ИЗГЛЕД НА ТРАСЕТО',
  chase: 'КАМЕРА ЗАД КОЛАТА',
  onboard: 'ОТ КОЛАТА',
  heli: 'ХЕЛИКОПТЕР',
  trackside: 'КАМЕРА НА ПИСТАТА',
  grid: 'СТАРТОВА РЕШЕТКА',
};

const PLAYER_SHOTS = ['chase', 'trackside', 'heli', 'onboard'];
const SHOT_WEIGHTS = { chase: 3, trackside: 3.5, heli: 2, onboard: 2 };
const WIPE_DELAY = 0.22;

const rand = (a, b) => a + Math.random() * (b - a);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function weighted(list) {
  const total = list.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * total;
  for (const x of list) { r -= x.w; if (r <= 0) return x.v; }
  return list[list.length - 1].v;
}

export class Director {
  /**
   * ctx: {
   *   track(): данни за пистата, phase(): фаза, time(): време,
   *   ranked(): играчи по класиране, progress(p): напредък в обиколки,
   *   onCut(shot, prev): извиква се при смяна на кадъра,
   *   onWipe(): анимация на прехода
   * }
   */
  constructor(camera, ctx) {
    this.camera = camera;
    this.ctx = ctx;
    this.shot = null;
    this.pending = null;
    this.lock = null;           // null | player | 'aerial'
    this.sinceOverview = 0;
    this.lastShown = new Map(); // id -> време на последен показ
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.focus = new THREE.Vector3();
    this.focusSize = 90;
    this.heading = 0;
    this.snap = true;
    this.boundsFor = null;
    this.bounds = null;
  }

  reset() {
    this.shot = null;
    this.pending = null;
    this.sinceOverview = 0;
    this.lastShown.clear();
  }

  // ---------- управление от клавиатурата ----------
  next() { this.cut(this.choose(), true); }
  lockOn(p) { this.lock = p; this.cut(this.choose(), true); }
  lockAerial() { this.lock = 'aerial'; this.cut({ type: 'aerial', dur: 9999 }, true); }
  unlock() { this.lock = null; this.cut(this.choose(), true); }

  // ---------- събития от играта ----------
  event(kind, p) {
    if (this.lock || this.ctx.phase() !== 'race') return;
    const t = this.ctx.time();
    const age = this.shot ? t - this.shot.started : 99;
    if (kind === 'finish') {
      if (p.car.place === 1 || !p.bot) {
        this.cut({ type: 'chase', target: p, dur: 5, finish: true });
      }
    } else if (kind === 'hammer') {
      if (this.shot?.target === p) return;
      if (age > 2.5 && (!p.bot || Math.random() < 0.3)) {
        this.cut({ type: 'heli', target: p, dur: 4, hammer: true });
      }
    }
  }

  // ---------- избор на кадър ----------
  choose() {
    const ctx = this.ctx;
    const phase = ctx.phase();
    const all = ctx.ranked();
    if (phase === 'countdown') return { type: 'grid', dur: 9999 };
    if (phase === 'replay') {
      const target = ctx.replayTarget?.();
      return target ? { type: 'heli', target, dur: 9999, replay: true } : { type: 'aerial', dur: 9999 };
    }
    if (phase === 'results') {
      return all.length ? { type: 'heli', target: all[0], dur: 9999, winner: true } : { type: 'aerial', dur: 9999 };
    }
    if (this.lock === 'aerial') return { type: 'aerial', dur: 9999 };
    if (this.lock && this.lock.car) {
      const prevType = this.shot?.type;
      const type = weighted(PLAYER_SHOTS.filter((s) => s !== prevType).map((s) => ({ v: s, w: SHOT_WEIGHTS[s] })));
      return { type, target: this.lock, dur: rand(6, 9) };
    }

    const active = all.filter((p) => !p.car.finished);
    if (!active.length) return { type: 'aerial', dur: 8 };

    // от време на време – общ план или цялото трасе
    this.sinceOverview++;
    if (this.sinceOverview >= 3 && Math.random() < 0.75) {
      this.sinceOverview = 0;
      return Math.random() < 0.5 ? { type: 'aerial', dur: rand(5, 7) } : { type: 'pack', dur: rand(6, 8) };
    }

    const t = ctx.time();
    const length = ctx.track().length;

    // битки: две коли една до друга в класирането и на малко разстояние
    const battles = [];
    for (let i = 0; i < all.length - 1; i++) {
      const a = all[i], b = all[i + 1];
      if (a.car.finished || b.car.finished) continue;
      const gap = (ctx.progress(a) - ctx.progress(b)) * length;
      if (gap < 28) {
        const humans = (a.bot ? 0 : 1) + (b.bot ? 0 : 1);
        battles.push({ v: { front: a, rear: b, place: i + 1, gap }, w: 1 + humans * 3 + (all.length - i) * 0.3 });
      }
    }
    const prevType = this.shot?.type;
    const pickType = (opts) => weighted(opts.filter((s) => s !== prevType).map((s) => ({ v: s, w: SHOT_WEIGHTS[s] })));

    if (battles.length && Math.random() < 0.55) {
      const battle = weighted(battles);
      return { type: pickType(['chase', 'trackside', 'heli']), target: battle.rear, battle, dur: rand(6, 8) };
    }

    // играч: хората са с предимство, както и тези, които отдавна не са показвани
    const cands = active.map((p, i) => {
      const since = t - (this.lastShown.get(p.id) ?? -30);
      let w = 1 + Math.min(30, since) * 0.15;
      if (!p.bot) w += 3;
      if (i === 0) w += 2;
      if (this.shot?.target === p) w *= 0.15;
      return { v: p, w };
    });
    const target = weighted(cands);
    return { type: pickType(PLAYER_SHOTS), target, dur: rand(5.5, 8) };
  }

  cut(shot, instant = false) {
    if (!shot) return;
    if (instant || !this.shot) {
      this.apply(shot);
    } else {
      this.pending = { shot, at: this.ctx.time() + WIPE_DELAY };
      this.ctx.onWipe();
    }
  }

  apply(shot) {
    const prev = this.shot;
    const t = this.ctx.time();
    shot.started = t;
    shot.camNo = shot.type === 'aerial' || shot.type === 'pack' ? 1 : Math.floor(rand(2, 15));
    shot.a0 = Math.random() * Math.PI * 2;
    if (prev?.target?.label) prev.target.label.visible = true;
    if (shot.target) {
      this.lastShown.set(shot.target.id, t);
      if (shot.type === 'onboard' && shot.target.label) shot.target.label.visible = false;
      this.heading = shot.target.car.heading;
    }
    if (shot.type === 'trackside') this.setupTrackside(shot);
    this.shot = shot;
    this.pending = null;
    this.snap = true;
    this.ctx.onCut(shot, prev);
  }

  setupTrackside(shot) {
    const data = this.ctx.track();
    const c = shot.target.car;
    const mps = data.length / SAMPLES;
    const ai = (c.idx + Math.round(rand(55, 85) / mps)) % SAMPLES;
    const side = Math.random() < 0.5 ? 1 : -1;
    const p = data.pts[ai], n = data.normals[ai];
    shot.anchorIdx = ai;
    shot.camPos = new THREE.Vector3(
      p.x + n.x * side * (data.halfWidth + 5),
      rand(2.5, 6),
      p.z + n.z * side * (data.halfWidth + 5)
    );
    shot.dur = 9;
  }

  // ---------- кадър по кадър ----------
  update(dt) {
    const ctx = this.ctx;
    const data = ctx.track();
    if (!data) return;
    const t = ctx.time();

    if (this.pending && t >= this.pending.at) this.apply(this.pending.shot);

    const s = this.shot;
    const targetGone = s?.target && (!s.target.racing || !s.target.car);
    const expired = s && t - s.started > s.dur;
    const tracksideDone = s?.type === 'trackside' && this.tracksidePassed(s);
    if (!this.pending && (!s || targetGone || expired || tracksideDone)) {
      this.cut(this.choose(), !s);
    }
    if (!this.shot) return;

    const shot = this.shot;
    let fov = 50;
    const k = this.snap ? 1 : 1 - Math.exp(-dt * 6);
    const desired = new THREE.Vector3();
    const look = new THREE.Vector3();
    const c = shot.target?.car;

    if (c) {
      const dh = wrapAngle(c.heading - this.heading);
      this.heading += dh * (this.snap ? 1 : 1 - Math.exp(-dt * (shot.type === 'onboard' ? 10 : 4)));
    }
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);

    switch (shot.type) {
      case 'grid': {
        const mps = data.length / SAMPLES;
        const u = Math.min(1, (t - shot.started) / 3.2);
        const hw = data.halfWidth;
        const i0 = 0;
        const i1 = (SAMPLES - Math.round(40 / mps)) % SAMPLES;
        const a = data.pts[i0].clone().lerp(data.pts[i1], u);
        const n = data.normals[i0];
        desired.set(a.x + n.x * (hw + 3), 3.5, a.z + n.z * (hw + 3));
        const li = (SAMPLES - Math.round(18 / mps)) % SAMPLES;
        look.set(data.pts[li].x, 0.8, data.pts[li].z);
        fov = 55;
        this.focus.copy(data.pts[li]);
        this.focusSize = 80;
        this.pos.copy(desired);
        this.look.copy(look);
        break;
      }
      case 'aerial': {
        const b = this.trackBounds(data);
        const a = shot.a0 + (t - shot.started) * 0.05;
        desired.set(b.cx + Math.sin(a) * b.size * 0.4, b.size * 1.05, b.cz + Math.cos(a) * b.size * 0.4);
        look.set(b.cx, 0, b.cz);
        this.focus.set(b.cx, 0, b.cz);
        this.focusSize = b.size * 0.6;
        this.pos.copy(desired);
        this.look.copy(look);
        break;
      }
      case 'pack': {
        this.packShot(dt, desired, look);
        this.pos.lerp(desired, this.snap ? 1 : 1 - Math.exp(-dt * 2.5));
        this.look.lerp(look, this.snap ? 1 : 1 - Math.exp(-dt * 2.5));
        break;
      }
      case 'chase': {
        desired.set(c.x - fx * 10, 4.2, c.z - fz * 10);
        look.set(c.x + fx * 8, 1.2, c.z + fz * 8);
        this.pos.lerp(desired, k);
        this.look.lerp(look, k);
        fov = 58;
        this.setFocus(c, 70);
        break;
      }
      case 'onboard': {
        desired.set(c.x - fx * 1.6, 3.4, c.z - fz * 1.6);
        look.set(c.x + fx * 25, 1.6, c.z + fz * 25);
        this.pos.copy(desired);
        this.look.copy(look);
        fov = 72;
        this.setFocus(c, 70);
        break;
      }
      case 'heli': {
        const a = shot.a0 + (t - shot.started) * 0.3;
        const r = shot.winner ? 16 : 24;
        desired.set(c.x + Math.cos(a) * r, shot.winner ? 9 : 19, c.z + Math.sin(a) * r);
        look.set(c.x, 1, c.z);
        this.pos.copy(desired);
        this.look.lerp(look, this.snap ? 1 : 1 - Math.exp(-dt * 10));
        fov = 45;
        this.setFocus(c, 70);
        break;
      }
      case 'trackside': {
        this.pos.copy(shot.camPos);
        look.set(c.x, 1.1, c.z);
        this.look.lerp(look, this.snap ? 1 : 1 - Math.exp(-dt * 9));
        // телеобектив: колкото по-далече е колата, толкова повече приближаваме
        const d = this.pos.distanceTo(this.look);
        fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(7.5 / Math.max(1, d))), 7, 60);
        this.setFocus(c, 70);
        break;
      }
    }

    const wasSnap = this.snap;
    this.snap = false;
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    const newFov = shot.type === 'trackside' || wasSnap
      ? fov
      : this.camera.fov + (fov - this.camera.fov) * Math.min(1, dt * 8);
    if (Math.abs(this.camera.fov - newFov) > 0.001) {
      this.camera.fov = newFov;
      this.camera.updateProjectionMatrix();
    }
  }

  setFocus(c, size) {
    this.focus.set(c.x, 0, c.z);
    this.focusSize = size;
  }

  tracksidePassed(shot) {
    const c = shot.target.car;
    const ahead = (c.idx - shot.anchorIdx + SAMPLES) % SAMPLES;
    return ahead > 45 && ahead < SAMPLES / 2;
  }

  trackBounds(data) {
    if (this.boundsFor !== data) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of data.pts) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
      }
      this.bounds = { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, size: Math.max(maxX - minX, maxZ - minZ) };
      this.boundsFor = data;
    }
    return this.bounds;
  }

  // групата около водача, гледана отзад и отгоре
  packShot(dt, desired, look) {
    const data = this.ctx.track();
    const all = this.ctx.ranked();
    const use = all.filter((p) => !p.car.finished);
    const list = use.length ? use : all;
    if (!list.length) return;
    const leader = list[0].car;
    let minX = leader.x, maxX = leader.x, minZ = leader.z, maxZ = leader.z;
    for (const p of list) {
      const c = p.car;
      if ((c.x - leader.x) ** 2 + (c.z - leader.z) ** 2 > 110 * 110) continue;
      minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
      minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
    }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const spread = Math.max(maxX - minX, maxZ - minZ);
    const dist = Math.max(38, Math.min(200, 34 + spread * 1.05));
    const tan = data.tangents[nearestIndex(data, cx, cz)];
    const angle = Math.atan2(tan.x, tan.z);
    if (this.snap) this.packAngle = angle;
    this.packAngle += wrapAngle(angle - this.packAngle) * Math.min(1, dt * 1.2);
    const bx = -Math.sin(this.packAngle), bz = -Math.cos(this.packAngle);
    desired.set(cx + bx * dist * 0.55, dist * 0.75, cz + bz * dist * 0.55);
    look.set(cx - bx * dist * 0.12, 0, cz - bz * dist * 0.12);
    this.focus.set(cx, 0, cz);
    this.focusSize = Math.max(90, dist * 1.1);
  }
}
