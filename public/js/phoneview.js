// 3D изглед на телефона: камера в трето лице зад твоята кола.
// Главният екран изпраща ~20 снимки в секунда (позиции на колите),
// а телефонът ги показва плавно между снимките.
import * as THREE from 'three';
import { buildVehicle } from './vehicles.js';
import { PropSync } from './props.js';
import { buildWorld, disposeWorld, updateObstacles, animateItems, syncCarMesh, makeLabel, setLapStage, updateEvents, setGhostLook } from './world.js';
import { Weather } from './weather.js';

const INTERP_DELAY = 0.1; // секунди назад във времето за плавност при чуждите коли
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class PhoneView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = null;
    this.running = false;
    this.w = null;
    this.cars = new Map();   // id -> { p: {mesh, label, fx}, c: {...}, snaps: [] }
    this.myId = null;
    this.timeOffset = null;  // hostTime - localTime
    this.items = '';
    this.cam = { heading: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), init: false };
    this.quality = 'med';
    // за екрана на друг компютър: кой е следен и каква камера
    this.followId = null;
    this.camMode = 'chase'; // chase | heli | track
  }

  // графика: ниска / средна / висока
  setQuality(q) {
    this.quality = ['low', 'med', 'high'].includes(q) ? q : 'med';
    if (this.renderer) this.renderer.setPixelRatio(this.pixelRatio());
  }
  pixelRatio() { return Math.min(devicePixelRatio, { low: 0.8, med: 1.5, high: 2 }[this.quality]); }

  ensureRenderer() {
    if (this.renderer) return;
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(this.pixelRatio());
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1600);
    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#5a5040', 1.4);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#fff4dd', 1.8);
    sun.position.set(60, 140, 40);
    this.scene.add(sun);
    this.weather = new Weather(this.scene, { hemi: this.hemi, sun, drops: { low: 250, med: 700, high: 1200 }[this.quality] });
    this.props = new PropSync(this.scene);
    this.dyn = [];
  }

  // msg: { track, phases, time, cars: [{id, name, vehicle}] }
  setup(msg, myId) {
    this.ensureRenderer();
    this.myId = myId;
    disposeWorld(this.scene, this.w);
    this.cars.forEach((k) => {
      this.scene.remove(k.p.mesh);
      k.p.trail?.parts.forEach((q) => this.scene.remove(q.mesh));
    });
    this.cars.clear();
    this.w = buildWorld(this.scene, msg.track, {
      hemi: this.hemi, phases: msg.phases, decor: { low: 0.12, med: 0.35, high: 0.7 }[this.quality],
      fogNear: 120, fogFar: { low: 380, med: 520, high: 700 }[this.quality],
    });
    this.weather.setBase(this.w.theme, 1.8);
    this.weather.set(msg.w || 'sun', true);
    this.lapStage = msg.ls || 0;
    setLapStage(this.w.events, this.lapStage);
    this.rt = 0; this.rtAt = 0;
    for (const car of msg.cars) {
      const mesh = buildVehicle(car.vehicle);
      const mine = car.id === myId;
      const team = car.team === 0 ? '🔴 ' : car.team === 1 ? '🔵 ' : '';
      const label = makeLabel(mine ? 'ТИ' : team + car.name, car.vehicle.color, mine);
      mesh.add(label);
      label.visible = !mine;
      this.scene.add(mesh);
      this.cars.set(car.id, {
        p: { mesh, label },
        c: { x: 0, z: 0, heading: 0, speed: 0, stun: 0, spin: 0, turboTime: 0, boost: 0, lean: 0, wheelSpin: 0 },
        steer: 0,
        snaps: [],
        mine,
      });
    }
    this.props.clear();
    this.dyn = [];
    this.timeOffset = msg.time - performance.now() / 1000;
    this.cam.init = false;
    this.trackBox = null;
  }

  onSnap(msg) {
    const local = performance.now() / 1000;
    const off = msg.tm - local;
    // по-голямото отместване = най-малко закъснение по мрежата
    if (this.timeOffset === null || off > this.timeOffset) this.timeOffset = off;
    else this.timeOffset += (off - this.timeOffset) * 0.02;
    for (const [id, x, z, h, sp, flags, steer] of msg.c) {
      const k = this.cars.get(id);
      if (!k) continue;
      k.snaps.push({ t: msg.tm, x, z, h, sp, flags, steer });
      if (k.snaps.length > 12) k.snaps.shift();
    }
    if (msg.o) this.dyn = msg.o;
    if (msg.w && this.weather && msg.w !== this.weather.kind) this.weather.set(msg.w);
    if (msg.ls !== undefined && msg.ls !== this.lapStage && this.w) { this.lapStage = msg.ls; setLapStage(this.w.events, msg.ls); }
    if (msg.rt !== undefined) { this.rt = msg.rt; this.rtAt = msg.tm; }
    if (msg.it !== this.items && this.w) {
      this.items = msg.it;
      this.w.items.forEach((it, i) => { it.mesh.visible = msg.it[i] !== '0'; });
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  // скорост на моята кола (за звука на двигателя)
  mySpeed() {
    const k = this.cars.get(this.myId);
    const s = k?.snaps[k.snaps.length - 1];
    return s ? { speed: s.sp, boost: (s.flags & 12) !== 0 } : { speed: 0, boost: false };
  }

  frame(dt) {
    if (!this.w) return;
    this.resize();
    const hostNow = performance.now() / 1000 + (this.timeOffset ?? 0);
    const renderT = hostNow - INTERP_DELAY;

    updateObstacles(this.w.obstacles, hostNow);
    animateItems(this.w.items, hostNow);

    for (const k of this.cars.values()) {
      const n = k.snaps.length;
      if (!n) continue;
      let x, z, h, sp, flags, steer;
      if (k.mine) {
        // моята кола: последната снимка + малко напред по посоката (без забавяне)
        const s = k.snaps[n - 1];
        const ahead = Math.min(0.05, Math.max(0, hostNow - s.t));
        x = s.x + Math.sin(s.h) * s.sp * ahead;
        z = s.z + Math.cos(s.h) * s.sp * ahead;
        h = s.h; sp = s.sp; flags = s.flags; steer = s.steer;
        const c = k.c;
        const kk = 1 - Math.exp(-dt * 18);
        if (!k.ready || (x - c.x) ** 2 + (z - c.z) ** 2 > 100) { c.x = x; c.z = z; c.heading = h; k.ready = true; }
        else {
          c.x += (x - c.x) * kk; c.z += (z - c.z) * kk;
          c.heading += wrap(h - c.heading) * kk;
        }
      } else {
        // чужда кола: между двете снимки около renderT
        let a = k.snaps[0], b = k.snaps[n - 1];
        for (let i = 0; i < n - 1; i++) {
          if (k.snaps[i].t <= renderT && k.snaps[i + 1].t >= renderT) { a = k.snaps[i]; b = k.snaps[i + 1]; break; }
        }
        const u = b.t > a.t ? Math.max(0, Math.min(1, (renderT - a.t) / (b.t - a.t))) : 1;
        x = a.x + (b.x - a.x) * u;
        z = a.z + (b.z - a.z) * u;
        h = a.h + wrap(b.h - a.h) * u;
        sp = b.sp; flags = b.flags; steer = b.steer;
        k.c.x = x; k.c.z = z; k.c.heading = h;
      }
      const c = k.c;
      c.speed = sp;
      const wob = (performance.now() / 1000) % 1 + 0.01;
      c.stun = flags & 1 ? wob : 0;
      c.spin = flags & 2 ? 1 : 0;
      c.turboTime = flags & 4 ? 1 : 0;
      c.boost = flags & 8 ? 1 : 0;
      c.shield = flags & 32 ? 1 : 0;
      const ghost = !!(flags & 64);
      if (ghost !== !!k.ghost) { k.ghost = ghost; setGhostLook(k.p.mesh, ghost); }
      syncCarMesh(k.p, c, steer, dt);
    }

    this.props.sync(this.dyn, hostNow, dt, 14);
    updateEvents(this.w.events, hostNow);
    this.updateGhost(hostNow);
    this.updateCamera(dt);
    this.weather.update(dt, this.camera, [...this.cars.values()].map((k) => k.p));
    // изглед на цялото трасе отгоре: мъглата се отдръпва
    if (this.scene.fog && this.camMode === 'track' && this.trackBox) {
      this.scene.fog.near = Math.max(this.scene.fog.near, this.trackBox.r * 2.2);
      this.scene.fog.far = Math.max(this.scene.fog.far, this.trackBox.r * 5);
    }
    this.renderer.render(this.scene, this.camera);
  }

  // цялото трасе отгоре, бавно въртене
  trackCamera(dt) {
    if (!this.trackBox) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of this.w.data.pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
      this.trackBox = { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, r: Math.max(maxX - minX, maxZ - minZ) / 2 };
    }
    const b = this.trackBox, a = performance.now() / 14000;
    this.camera.position.set(b.cx + Math.cos(a) * b.r * 0.9, b.r * 1.15, b.cz + Math.sin(a) * b.r * 0.9);
    this.camera.lookAt(b.cx, 0, b.cz);
    this.cam.init = false;
  }

  // личен рекорд: полупрозрачна кола по записания път
  setGhost(pb) {
    if (this.ghost) { this.scene.remove(this.ghost.mesh); this.ghost = null; }
    if (!pb?.path?.length) return;
    const mesh = buildVehicle(pb.vehicle);
    setGhostLook(mesh, true);
    const label = makeLabel(`👻 Рекорд ${Math.floor(pb.time / 60)}:${(pb.time % 60).toFixed(1).padStart(4, '0')}`, '#c77dff');
    mesh.add(label);
    mesh.visible = false;
    this.scene.add(mesh);
    this.ghost = { pb, mesh };
  }

  updateGhost(hostNow) {
    const g = this.ghost;
    if (!g) return;
    const t = this.rt + Math.max(0, hostNow - this.rtAt) - 0.1;
    const path = g.pb.path, step = g.pb.step || 0.1;
    const i = Math.floor(t / step);
    g.mesh.visible = this.rt > 0 && i >= 0 && i < path.length - 1;
    if (!g.mesh.visible) return;
    const a = path[i], b = path[i + 1];
    const u = t / step - i;
    const dh = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]));
    g.mesh.position.set(a[0] + (b[0] - a[0]) * u, 0, a[1] + (b[1] - a[1]) * u);
    g.mesh.rotation.y = a[2] + dh * u;
  }

  updateCamera(dt) {
    if (this.camMode === 'track' && this.w) return this.trackCamera(dt);
    const k = this.cars.get(this.followId ?? this.myId);
    if (!k || !k.snaps.length) return this.w && this.trackCamera(dt);
    const c = k.c;
    const cam = this.cam;
    const finished = (k.snaps[k.snaps.length - 1].flags & 16) || this.camMode === 'heli';
    if (!cam.init) { cam.heading = c.heading; }
    // камерата следва посоката малко по-бавно – усещане за скорост в завоите
    cam.heading += wrap(c.heading - cam.heading) * (1 - Math.exp(-dt * 5));
    const fx = Math.sin(cam.heading), fz = Math.cos(cam.heading);
    const speedK = Math.min(1, Math.abs(c.speed) / 45);
    let desired, look;
    if (finished) {
      const a = performance.now() / 2500;
      desired = new THREE.Vector3(c.x + Math.cos(a) * 12, 6, c.z + Math.sin(a) * 12);
      look = new THREE.Vector3(c.x, 1, c.z);
    } else {
      // вертикален телефон: камерата по-назад и по-високо, за да се вижда пътят
      const portrait = this.camera.aspect < 1;
      const back = (8 + speedK * 2) * (portrait ? 1.45 : 1);
      desired = new THREE.Vector3(c.x - fx * back, 3.6 + speedK * 0.6 + (portrait ? 2.2 : 0), c.z - fz * back);
      look = new THREE.Vector3(c.x + fx * 7, 1.3, c.z + fz * 7);
    }
    if (!cam.init) { cam.pos.copy(desired); cam.look.copy(look); cam.init = true; }
    const kk = 1 - Math.exp(-dt * 10);
    cam.pos.lerp(desired, kk);
    cam.look.lerp(look, kk);
    this.camera.position.copy(cam.pos);
    this.camera.lookAt(cam.look);
    const fov = 62 + speedK * 10 + (c.turboTime || c.boost ? 8 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }
}
