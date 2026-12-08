// Филмови сцени: камерата се движи сама, разказвачът говори, появяват се стихове.
// Кадър (shot):
//   cam:[x,y,z] to:[x,y,z]   откъде и докъде се движи камерата
//   look:[x,y,z] lookTo:[x,y,z]  накъде гледа (в началото / в края)
//   dur: секунди  text / name / quote  надпис отдолу
//   title / sub    голям надпис в средата (заглавие)
//   do(api)        какво да се случи в началото на кадъра (хора тръгват и т.н.)
//   fade: true     кадърът започва от черно
import * as THREE from 'three';
import { speak, stopSpeak, music, sfx, ambience } from './audio.js';
import { karaoke } from './karaoke.js';

const $ = id => document.getElementById(id);
const ease = t => t * t * (3 - 2 * t);
const lerp3 = (a, b, t, out) => out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);

export class Cine {
  constructor(engine) {
    this.engine = engine;
    this.run = null;
    this._p = new THREE.Vector3(); this._l = new THREE.Vector3();
    $('btn-cine-next').onclick = () => this.next();
    $('btn-cine-skip').onclick = () => this.skipAll();
  }
  get active() { return !!this.run; }

  // ctx: { html(shot) -> HTML за надписа, api }
  play(shots, ctx, done) {
    this.run = { shots, ctx, done, i: -1, t: 0, len: 0 };
    this.engine.camOverride = true;
    $('cine').classList.remove('hidden');
    this.next();
  }

  next() {
    const r = this.run;
    if (!r) return;
    stopSpeak();
    r.i++;
    if (r.i >= r.shots.length) return this.finish();
    const s = r.shots[r.i];
    r.t = 0;
    if (s.do) s.do(r.ctx.api);
    if (s.music !== undefined) music(s.music);
    if (s.amb !== undefined) ambience(s.amb);
    if (s.sfx) setTimeout(() => sfx(s.sfx), (s.sfxAt || 0) * 1000);
    const html = s.text || s.quote ? r.ctx.html(s) : '';
    const plain = html.replace(/<cite>.*?<\/cite>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const chars = plain.length;
    // време за четене: около 15 знака в секунда, но не по-малко от кадъра
    r.len = s.quick ? s.dur : Math.max(s.dur || 5, chars ? 2.5 + chars / 15 : 0, s.title ? 4 : 0);
    // ако има български глас, кадърът продължава, докато разказвачът свърши
    const myI = r.i;
    r.speaking = false;
    $('cine-text').innerHTML = html;
    let k = null;
    const role = s.voice || (/^Исус/.test(s.name || '') ? 'jesus' : s.name ? 'man' : 'narr');
    if (plain && s.quick) speak(plain, s.voice || 'narr');
    else if (plain) r.speaking = speak(plain, role, () => {
      k && k.all();
      if (this.run !== r || r.i !== myI) return;
      r.speaking = false; r.len = Math.max(s.dur || 3, r.t + 0.8);
    }, false, i => k && k.word(i, plain.length));
    if (!plain && s.title) r.speaking = speak(s.title + (s.sub ? '. ' + s.sub : ''), 'narr', () => { if (this.run === r && r.i === myI) { r.speaking = false; r.len = Math.max(s.dur || 3, r.t + 0.6); } });
    if (plain && !s.quick) k = karaoke($('cine-text'), r.speaking);
    $('cine-cap').dataset.role = role;
    $('cine-cap').classList.remove('in'); void $('cine-cap').offsetWidth; $('cine-cap').classList.add('in');
    if (r.speaking) r.len = Math.max(s.dur || 5, 1);
    if (s.quick) { r.len = s.dur || 1; r.speaking = false; }
    $('cine-cap').classList.toggle('hidden', !html);
    $('cine-name').textContent = s.name || '';
    $('cine-title').classList.toggle('hidden', !s.title);
    $('cine-title-t').textContent = s.title || '';
    $('cine-title-s').textContent = s.sub || '';
    $('cine-fade').style.transition = 'none';
    $('cine-fade').style.opacity = s.fade ? 1 : (s.dark || 0);
    if (s.fade) requestAnimationFrame(() => requestAnimationFrame(() => { $('cine-fade').style.transition = 'opacity 1.6s'; $('cine-fade').style.opacity = 0; }));
    $('cine-bar').style.width = '0%';
    this._apply(s, 0);
  }

  _apply(s, k) {
    if (!s.cam) return;
    const cam = this.engine.camera;
    lerp3(s.cam, s.to || s.cam, ease(k), this._p);
    lerp3(s.look, s.lookTo || s.look, ease(k), this._l);
    cam.position.copy(this._p);
    cam.lookAt(this._l);
  }

  tick(dt) {
    const r = this.run;
    if (!r) return;
    const s = r.shots[r.i];
    r.t += dt;
    const camLen = Math.max(s.dur || 5, 1);
    this._apply(s, Math.min(1, r.t / Math.min(camLen, r.len)));
    $('cine-bar').style.width = Math.min(100, r.t / r.len * 100).toFixed(1) + '%';
    if (r.t >= r.len && !s.hold && !r.speaking) this.next();
  }

  skipAll() {
    const r = this.run;
    if (!r) return;
    // изпълни останалите действия, за да е светът в правилното състояние
    for (let i = r.i + 1; i < r.shots.length; i++) if (r.shots[i].do) r.shots[i].do(r.ctx.api);
    this.finish();
  }

  finish() {
    stopSpeak();
    const r = this.run;
    this.run = null;
    this.engine.camOverride = false;
    $('cine').classList.add('hidden');
    r && r.done && r.done();
  }
}
