// Действия с ръце от първо лице: месене, дялане, рендосване, рязане, мелене, вадене на вода…
// Всяко действие има стъпки. Всяка стъпка иска определено движение:
//   alt    – редувай наляво/надясно (← → / A D, плъзгане с мишката или пръста встрани)
//   push   – бутай напред (↑ / W, плъзгане нагоре)
//   tap    – удар/натискане (интервал, клик, бутон)
//   circle – върти в кръг (кръгове с мишката/пръста, или задръж интервал)
//   hold   – задръж (интервал или бутона), докато лентата се напълни
import * as THREE from 'three';
import { mat } from './models.js';
import { sfx, speak } from './audio.js';

const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function makeHands(skin = '#c99668', sleeve = '#c9b48a') {
  const mk = s => {
    const g = new THREE.Group();
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 8), mat(sleeve)); sl.rotation.x = Math.PI / 2; sl.position.set(0, 0.012, 0.22); g.add(sl);
    const sk = mat(skin);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.035, 0.1), sk); g.add(palm);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.07), sk); f.position.set(-0.03 + i * 0.02, -0.004, -0.08); f.rotation.x = 0.25; g.add(f); }
    const th = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.06), sk); th.position.set(-s * 0.052, 0, -0.025); th.rotation.y = s * 0.6; g.add(th);
    g.traverse(o => { o.castShadow = false; });
    return g;
  };
  return { L: mk(-1), R: mk(1) };
}

export class Activity {
  constructor(engine) {
    this.engine = engine; this.run = null;
    this.ptr = null;
    const pd = e => { if (!this.run || e.target.closest('#act-x')) return; this.ptr = { x: e.clientX, y: e.clientY, ax: 0, ay: 0, ang: null }; if (e.target.closest('#act-pad')) return; this.input('down'); };
    const pm = e => {
      const r = this.run; if (!r || !this.ptr) return;
      const st = r.def.steps[r.i];
      const dx = e.clientX - this.ptr.x, dy = e.clientY - this.ptr.y;
      this.ptr.x = e.clientX; this.ptr.y = e.clientY;
      if (st.input === 'alt') { this.ptr.ax += dx; if (Math.abs(this.ptr.ax) > 55) { this.input(this.ptr.ax > 0 ? 'right' : 'left'); this.ptr.ax = 0; } }
      if (st.input === 'push') { this.ptr.ay += dy; if (this.ptr.ay < -60) { this.input('up'); this.ptr.ay = 0; } else if (this.ptr.ay > 40) this.ptr.ay = 0; }
      if (st.input === 'circle') {
        const cx = innerWidth / 2, cy = innerHeight * 0.55;
        const a = Math.atan2(e.clientY - cy, e.clientX - cx);
        if (this.ptr.ang != null) { let d = a - this.ptr.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 1) this.spin(Math.abs(d)); }
        this.ptr.ang = a;
      }
    };
    const pu = () => { this.ptr = null; this.input('up-release'); };
    addEventListener('pointerdown', pd); addEventListener('pointermove', pm); addEventListener('pointerup', pu);
    addEventListener('keydown', e => {
      if (!this.run) return;
      const m = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'down', KeyE: 'down', Enter: 'down' }[e.code];
      if (e.code === 'Escape') { e.preventDefault(); return this.cancel(); }
      if (m) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.input(m); }
    }, true);
    addEventListener('keyup', e => { if (this.run && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter')) this.input('up-release'); }, true);
    // бутони за докосване
    for (const [id, m] of [['act-l', 'left'], ['act-r', 'right'], ['act-u', 'up']]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); this.input(m); });
    $('act-a').addEventListener('pointerdown', e => { e.preventDefault(); this.input('down'); });
    $('act-x').onclick = () => this.cancel();
  }
  get active() { return !!this.run; }

  // def: от ACTIVITIES; o: { at:[x,z], y, yaw, eye, hands:{skin,sleeve} }, done(ok)
  start(def, o, done) {
    const sc = this.engine.scene;
    const rig = new THREE.Group();
    rig.position.set(o.at[0], o.y ?? 0.9, o.at[1]); rig.rotation.y = o.yaw || 0;
    sc.add(rig);
    const hands = makeHands(o.hands?.skin, o.hands?.sleeve);
    hands.L.position.set(-0.16, 0.12, 0.22); hands.R.position.set(0.16, 0.12, 0.22);
    rig.add(hands.L, hands.R);
    const refs = { rig, hands, THREE, mat, sc, opts: o };
    def.build(refs);
    rig.updateMatrixWorld(true);
    const eye = o.eye ?? 0.55;
    this.camPos = rig.localToWorld(o.cam ? V(...o.cam) : V(0, eye, 0.62)); this.camLook = rig.localToWorld(o.look ? V(...o.look) : V(0, 0, -0.1));
    this.camPosT = this.camPos.clone(); this.camLookT = this.camLook.clone();
    // действието може само да мести камерата (плавно): refs.view([x,y,z], [x,y,z]) в местни координати
    refs.view = (c, l) => { this.camPosT = rig.localToWorld(V(...c)); this.camLookT = rig.localToWorld(V(...l)); };
    this.engine.camOverride = true;
    const cam = this.engine.camera; cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    this.run = { def, refs, i: -1, p: 0, t: 0, dir: 1, ph: 0, held: false, done, spinV: 0, parts: [] };
    $('act-title').textContent = def.title;
    $('act-kicker').textContent = def.kicker || 'Направи го сам';
    $('act').classList.remove('hidden');
    this.nextStep();
  }

  nextStep() {
    const r = this.run;
    r.i++; r.p = 0; r.first = undefined;
    const steps = r.def.steps;
    $('act-steps').innerHTML = steps.map((s, i) => `<span class="${i < r.i ? 'ok' : i === r.i ? 'now' : ''}">${i + 1}</span>`).join('');
    if (r.i >= steps.length) {
      $('act-hint').textContent = r.def.doneText || 'Готово!';
      speak(r.def.doneText || 'Готово!');
      $('act-bar').style.width = '100%';
      $('act-pad').classList.add('hidden');
      sfx('chime');
      r.finishing = 1.6;
      return;
    }
    const st = steps[r.i];
    const how = { alt: 'редувай ← и → (или плъзгай встрани)', push: 'натискай ↑ (или плъзгай нагоре)', tap: 'натискай интервал (или кликни)', circle: 'върти мишката/пръста в кръг (или задръж интервал)', hold: 'задръж интервал (или бутона)' }[st.input];
    $('act-hint').innerHTML = `<b>${st.hint}</b><br><small>${this.engine.touch ? how.replace(/\(.*\)/, '').replace(/интервал/, 'бутона ●') : how}</small>`;
    $('act-pad').classList.remove('hidden');
    $('act-pad').dataset.input = st.input;
    speak((r.i === 0 ? r.def.title + '. ' : '') + st.hint + '.');
    st.start && st.start(r.refs);
  }

  input(m) {
    const r = this.run;
    if (!r || r.finishing) return;
    const st = r.def.steps[r.i];
    if (m === 'up-release') { r.held = false; return; }
    let ok = false;
    if (st.input === 'alt' && (m === 'left' || m === 'right')) { const d = m === 'left' ? -1 : 1; if (d !== r.dir || r.first !== false) { ok = true; r.dir = d; r.first = false; } }
    if (st.input === 'push' && m === 'up') { ok = true; r.ph = 1; }
    if (st.input === 'tap' && (m === 'down' || m === 'up')) { ok = true; r.ph = 1; }
    if ((st.input === 'circle' || st.input === 'hold') && m === 'down') r.held = true;
    if (ok) this.advance(1 / st.need, m);
  }
  spin(a) { const r = this.run; if (!r || r.finishing) return; const st = r.def.steps[r.i]; if (st.input !== 'circle') return; r.spinV = Math.min(1, r.spinV + a * 0.4); this.advance(a / (Math.PI * 2) / st.need); }

  advance(d, m) {
    const r = this.run;
    const st = r.def.steps[r.i];
    r.p = Math.min(1, r.p + d);
    if (st.stroke) st.stroke(r.refs, r.dir, r.p, m);
    if (st.sfx && d >= 0.02) sfx(st.sfx);
    $('act-bar').style.width = (r.p * 100).toFixed(1) + '%';
    if (r.p >= 1) { st.end && st.end(r.refs); this.nextStep(); }
  }

  tick(dt, t) {
    const r = this.run;
    if (!r) return;
    r.t += dt;
    if (r.def.tick) r.def.tick(r.refs, r.t, dt);
    if (this.camPosT) { const k = Math.min(1, dt * 2.2); this.camPos.lerp(this.camPosT, k); this.camLook.lerp(this.camLookT, k); }
    const cam = this.engine.camera; cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    if (r.finishing) {
      r.finishing -= dt;
      r.def.done && r.def.done(r.refs, t);
      if (r.finishing <= 0) this.end(true);
      return;
    }
    const st = r.def.steps[r.i];
    // задържане и въртене с интервал
    if (st.input === 'hold' && r.held) this.advance(dt / st.need);
    if (st.input === 'circle' && r.held) { r.spinV = Math.min(1, r.spinV + dt); this.advance(dt * 0.6 / st.need); }
    r.spinV *= Math.pow(0.2, dt);
    r.ph *= Math.pow(0.02, dt);
    if (st.update) st.update(r.refs, { p: r.p, t, dt, dir: r.dir, ph: r.ph, spin: r.spinV, held: r.held });
    // общо движение на ръцете, ако стъпката не ги движи сама
    const h = r.refs.hands;
    if (!st.hands) {
      const L = h.L.position, R = h.R.position;
      if (st.input === 'alt') { L.lerp(V(-0.12 + r.dir * 0.05, 0.08 + (r.dir < 0 ? -0.03 : 0.02), 0.12), dt * 10); R.lerp(V(0.12 + r.dir * 0.05, 0.08 + (r.dir > 0 ? -0.03 : 0.02), 0.12), dt * 10); }
      else if (st.input === 'push') { L.lerp(V(-0.08, 0.1, 0.18 - r.ph * 0.3), dt * 14); R.lerp(V(0.08, 0.1, 0.18 - r.ph * 0.3), dt * 14); }
      else if (st.input === 'tap') { R.lerp(V(0.14, 0.1 + r.ph * 0.18, 0.12), dt * 16); L.lerp(V(-0.14, 0.08, 0.12), dt * 8); }
      else if (st.input === 'circle') { const a = t * (2 + r.spinV * 8); R.lerp(V(Math.cos(a) * 0.1, 0.12, 0.06 + Math.sin(a) * 0.08), dt * 12); L.lerp(V(-0.18, 0.1, 0.16), dt * 6); }
      else if (st.input === 'hold') { const k = r.held ? 1 : 0; L.lerp(V(-0.1, 0.1 - k * 0.04, 0.12), dt * 8); R.lerp(V(0.1, 0.1 - k * 0.04, 0.12), dt * 8); }
    } else st.hands(h, { p: r.p, t, dt, dir: r.dir, ph: r.ph, spin: r.spinV, held: r.held }, r.refs);
    // летящи частици (трески, брашно, капки)
    for (const pt of r.refs.parts || []) if (pt.parent) {
      pt.userData.v.y -= dt * 2.5; pt.position.addScaledVector(pt.userData.v, dt); pt.rotation.x += dt * 6;
      if ((pt.userData.life -= dt) <= 0) pt.parent.remove(pt);
    }
  }

  cancel() { if (this.run) this.end(false); }
  end(ok) {
    const r = this.run;
    this.run = null;
    this.engine.scene.remove(r.refs.rig);
    if (r.def.cleanup) r.def.cleanup(r.refs);
    this.engine.camOverride = false;
    $('act').classList.add('hidden');
    r.done && r.done(ok);
  }
}

// частици: малки парченца, които излитат (трески, брашно, пръски)
export function burst(refs, n, color, at, spread = 0.6, size = 0.02, up = 1.2) {
  refs.parts = refs.parts || [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.5, size * 1.6), mat(color));
    m.position.copy(at); m.userData.v = V((Math.random() - 0.5) * spread, up * (0.4 + Math.random() * 0.8), (Math.random() - 0.3) * spread);
    m.userData.life = 0.9 + Math.random() * 0.5;
    refs.rig.add(m); refs.parts.push(m);
  }
}
