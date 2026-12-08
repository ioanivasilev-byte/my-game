// 3D двигател: сцена, камера от първо лице, движение, сблъсъци, въвеждане.
import * as THREE from 'three';

export class Engine {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // кинематографичен тон: по-дълбоки сенки и по-меки светлини
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.opt = { sens: 1, invert: false, bob: true, gfx: 'high' };
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 900);
    this.clock = new THREE.Clock();
    this.colliders = [];      // {minX,maxX,minZ,maxZ}
    this.updaters = [];       // функции (dt, t)
    this.player = { x: 0, z: 0, yaw: 0, pitch: 0, eye: 1.6, radius: 0.35 };
    this.keys = {};
    this.move = { x: 0, y: 0 }; // от джойстика
    this.enabled = false;     // дали играчът може да се движи
    this.bob = 0;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this._bindInput(canvas);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // графика: low / mid / high
  applyGfx(level = this.opt.gfx) {
    this.opt.gfx = level;
    const pr = { low: 1, mid: 1.5, high: 2 }[level] || 2, sm = { low: 0, mid: 1024, high: 2048 }[level];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, pr));
    this.renderer.shadowMap.enabled = sm > 0;
    this.scene.traverse(o => {
      if (o.isDirectionalLight && o.castShadow !== undefined) {
        if (sm && o.shadow.mapSize.x !== sm) { o.shadow.mapSize.set(sm, sm); if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } }
      }
      if (o.isMesh && o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach(x => { x.needsUpdate = true; }); }
    });
    this.resize();
  }

  clearWorld() {
    for (const c of [...this.scene.children]) this.scene.remove(c);
    this.colliders = [];
    this.updaters = [];
  }

  addBox(minX, maxX, minZ, maxZ) { this.colliders.push({ minX, maxX, minZ, maxZ }); }
  // сблъсък около обект с център и размери
  addCollider(x, z, w, d) { this.addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2); }

  setPlayer(x, z, yaw) { Object.assign(this.player, { x, z, yaw, pitch: 0 }); }

  _bindInput(canvas) {
    addEventListener('keydown', e => { this.keys[e.code] = true; });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
    this.locked = false;
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.onLockChange && this.onLockChange(this.locked);
    });
    canvas.addEventListener('click', () => {
      if (!this.enabled || this.touch) return;
      try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    });
    document.addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (this.locked) this._look(e.movementX, e.movementY, 0.0022);
      else if (this._drag) this._look(e.movementX, e.movementY, 0.004);
    });
    // резервно оглеждане чрез влачене, ако pointer lock не е позволен
    canvas.addEventListener('mousedown', () => { this._drag = true; });
    addEventListener('mouseup', () => { this._drag = false; });

    // докосване: дясната половина върти камерата
    let lookId = null, lx = 0, ly = 0;
    canvas.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) if (lookId === null && t.clientX > innerWidth * 0.35) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) if (t.identifier === lookId) {
        if (this.enabled) this._look(t.clientX - lx, t.clientY - ly, 0.006);
        lx = t.clientX; ly = t.clientY;
      }
    }, { passive: true });
    canvas.addEventListener('touchend', e => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; });

    // джойстик
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let sid = null, cx = 0, cy = 0;
    const R = 50;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
    stick.addEventListener('pointerdown', e => {
      sid = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      stick.setPointerCapture(sid);
    });
    stick.addEventListener('pointermove', e => {
      if (e.pointerId !== sid) return;
      let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      setKnob(dx, dy); this.move.x = dx / R; this.move.y = -dy / R;
    });
    const end = e => { if (e.pointerId !== sid) return; sid = null; setKnob(0, 0); this.move.x = this.move.y = 0; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  }

  releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  _look(dx, dy, s) {
    const p = this.player, k = s * this.opt.sens;
    p.yaw -= dx * k;
    p.pitch = Math.max(-1.2, Math.min(1.2, p.pitch - dy * k * (this.opt.invert ? -1 : 1)));
  }

  _collide(x, z) {
    const r = this.player.radius;
    for (const b of this.colliders) {
      if (x + r <= b.minX || x - r >= b.maxX || z + r <= b.minZ || z - r >= b.maxZ) continue;
      // избутване по най-късата ос
      const px1 = b.maxX - (x - r), px2 = (x + r) - b.minX;
      const pz1 = b.maxZ - (z - r), pz2 = (z + r) - b.minZ;
      const m = Math.min(px1, px2, pz1, pz2);
      if (m === px1) x += px1; else if (m === px2) x -= px2; else if (m === pz1) z += pz1; else z -= pz2;
    }
    return [x, z];
  }

  _updatePlayer(dt) {
    const p = this.player, k = this.keys;
    let f = 0, s = 0;
    if (this.enabled) {
      if (k.KeyW || k.ArrowUp) f += 1;
      if (k.KeyS || k.ArrowDown) f -= 1;
      if (k.KeyD || k.ArrowRight) s += 1;
      if (k.KeyA || k.ArrowLeft) s -= 1;
      f += this.move.y; s += this.move.x;
    }
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    const speed = ((k.ShiftLeft || k.ShiftRight) ? 8 : 4.6) * (this.speedMul || 1);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const vx = (-sin * f + cos * s) * speed * dt;
    const vz = (-cos * f - sin * s) * speed * dt;
    if (vx || vz) {
      let [x, z] = this._collide(p.x + vx, p.z);
      [x, z] = this._collide(x, z + vz);
      p.x = x; p.z = z;
      const b0 = Math.floor(this.bob / Math.PI);
      this.bob += Math.hypot(vx, vz) * 2.2;
      if (Math.floor(this.bob / Math.PI) !== b0 && this.onStep) this.onStep();
    }
    if (this.camOverride) return;
    const cam = this.camera;
    // малко отместване: точно в (0,0) някои видеокарти рисуват земята черна
    cam.position.set(p.x + 1e-3, p.eye + (this.opt.bob ? Math.sin(this.bob) * 0.04 : 0), p.z + 1e-3);
    cam.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  }

  start(frame) {
    const loop = () => {
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const t = this.clock.elapsedTime;
      this._updatePlayer(dt);
      for (const u of this.updaters) u(dt, t);
      frame && frame(dt, t);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
