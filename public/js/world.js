// Общ код за 3D света, ползван и от главния екран, и от телефоните:
// построяване на пистата, движение на препятствията и анимация на колите.
import * as THREE from 'three';
import { TRACKS, buildTrackData, trackPoint } from './tracks.js';
import { Scenery } from './scenery.js';

/**
 * Построява пистата в сцената.
 * opts: { hemi, phases (масив фази на препятствията), decor (0..1 гъстота на декора) }
 */
export function buildWorld(scene, key, opts = {}) {
  const def = TRACKS[key];
  const data = buildTrackData(def);
  const world = new THREE.Group();
  scene.add(world);

  const theme = Scenery.themes[def.theme];
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.Fog(theme.sky, opts.fogNear ?? 250, opts.fogFar ?? 900);
  if (opts.hemi) {
    opts.hemi.color.set(theme.hemiSky);
    opts.hemi.groundColor.set(theme.hemiGround);
  }

  Scenery.buildGround(world, data, theme);
  Scenery.buildRoad(world, data, theme);
  Scenery.buildStart(world, data);
  Scenery.buildDecor(world, data, theme, opts.decor ?? 1);

  const obstacles = def.obstacles.map((o, i) => makeObstacle(o, data, def, opts.phases?.[i]));
  obstacles.forEach((o) => world.add(o.mesh));

  const items = def.items.map((it) => {
    const tp = trackPoint(data, it.s, it.d);
    const mesh = Scenery.itemMesh(it.type);
    mesh.position.copy(tp.pos);
    world.add(mesh);
    return { ...it, x: tp.pos.x, z: tp.pos.z, mesh, active: true, timer: 0 };
  });

  // промени по трасето на всяка обиколка (скрити до съответния етап)
  const events = lapEvents(data, def).map((e) => {
    const ob = makeObstacle(e, data, def, 0);
    ob.mesh.visible = false;
    world.add(ob.mesh);
    return ob;
  });

  return { key, def, data, world, obstacles, items, events, theme };
}

// Детерминирано избира места без препятствия и предмети:
// етап 1 (2-ра обиколка) – свлачища и нова рампа; етап 2 (последна) – срутен мост.
export function lapEvents(data, def) {
  const used = [...def.obstacles, ...def.items].map((o) => o.s);
  const free = (s) => s > 0.08 && s < 0.95 && used.every((u) => Math.abs(u - s) > 0.035);
  const pick = (target) => {
    let best = null;
    for (let s = 0.06; s < 0.96; s += 0.005) {
      if (!free(s)) continue;
      if (!best || Math.abs(s - target) < Math.abs(best - target)) best = s;
    }
    if (best !== null) used.push(best);
    return best;
  };
  const ev = [];
  const add = (stage, type, target, side) => {
    const s = pick(target);
    if (s !== null) ev.push({ stage, type, s: Math.round(s * 1000) / 1000, side, d: 0 });
  };
  add(1, 'rocks', 0.25, 1);
  add(1, 'rocks', 0.62, -1);
  add(1, 'ramp', 0.45, 0);
  add(2, 'pit', 0.35, -1);
  add(2, 'pit', 0.8, 1);
  return ev;
}

// показва промените до дадения етап
export function setLapStage(events, stage) {
  for (const e of events) {
    const on = stage >= e.stage;
    if (on && !e.mesh.visible) e.shownAt = undefined;
    e.mesh.visible = on;
  }
}

export function disposeWorld(scene, w) {
  if (!w) return;
  scene.remove(w.world);
  w.world.traverse((o) => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
  });
}

function makeObstacle(o, data, def, phase) {
  const tp = trackPoint(data, o.s, o.d || 0);
  const hw = data.halfWidth;
  const ob = {
    ...o, x: tp.pos.x, z: tp.pos.z, t: tp.tangent.clone(), n: tp.normal.clone(), angle: tp.angle,
    phase: phase ?? Math.random() * 6,
  };
  if (o.type === 'slider') {
    // буталото излиза от страната, където има предмет (иначе отляво)
    const item = def.items.find((it) => Math.abs(it.s - o.s) < 0.01);
    ob.side = item && item.d ? Math.sign(item.d) : 1;
    ob.hw = hw;
    const c = trackPoint(data, o.s, 0);
    ob.x = c.pos.x; ob.z = c.pos.z;
  }
  if (o.type === 'hammer') {
    const c = trackPoint(data, o.s, 0);
    ob.x = c.pos.x; ob.z = c.pos.z;
    ob.amp = hw - 1.8;
  }
  if (o.type === 'rocks' || o.type === 'pit') {
    const c = trackPoint(data, o.s, 0);
    ob.x = c.pos.x; ob.z = c.pos.z;
    ob.hw = hw;
    ob.ext = hw * (o.type === 'pit' ? 1.15 : 1.05); // колко от пътя е затворено
    ob.halfL = o.type === 'pit' ? 7 : 3;
  }
  if (o.type === 'ramp') { o.type = 'boost'; ob.type = 'boost'; ob.ramp = true; ob.r = 4.2; }
  if (o.type === 'oil') ob.r = 3.3;
  if (o.type === 'boost') ob.r = 3.2;
  if (o.type === 'barrels') {
    ob.barrels = [-1.7, 0, 1.7].map((k) => {
      const p = trackPoint(data, o.s, (o.d || 0) + k);
      return { x: p.pos.x, z: p.pos.z, r: 0.9 };
    });
  }
  ob.mesh = Scenery.obstacleMesh(ob);
  return ob;
}

// Движение на чуковете и буталата – детерминирано по времето t,
// за да изглеждат еднакво на главния екран и на телефоните.
export function updateObstacles(obstacles, t) {
  for (const o of obstacles) {
    if (o.type === 'hammer') {
      const ph = t * o.speed + o.phase;
      o.headD = Math.sin(ph) * o.amp;
      o.headV = Math.cos(ph) * o.speed;
    }
    if (o.type === 'slider') {
      o.ext = (0.5 + 0.5 * Math.sin(t * o.speed + o.phase)) * o.hw * 1.45;
    }
    Scenery.animateObstacle(o, t);
  }
}

export function updateEvents(events, t) {
  for (const o of events) if (o.mesh.visible) Scenery.animateObstacle(o, t);
}

export function animateItems(items, t) {
  for (const it of items) Scenery.animateItem(it.mesh, t);
}

// c: { x, z, heading, speed, stun, spin, turboTime, boost, lean, wheelSpin }
export function syncCarMesh(p, c, steer, dt) {
  const m = p.mesh;
  m.position.set(c.x, 0, c.z);
  m.rotation.y = c.heading;
  const car = m.userData.car;
  // накланяне в завоите и подскачане при удар
  const targetLean = -steer * Math.min(1, Math.abs(c.speed) / 30) * 0.08;
  c.lean += (targetLean - c.lean) * Math.min(1, dt * 8);
  car.rotation.z = c.lean;
  car.position.y = c.stun > 0 ? Math.abs(Math.sin(c.stun * 12)) * 0.6 : 0;
  c.wheelSpin += c.speed * dt / (m.userData.wheelRadius || 0.4);
  m.userData.wheels.forEach((w) => { w.rotation.x = c.wheelSpin; });
  const flame = car.getObjectByName('flame');
  if (flame) {
    const on = c.turboTime > 0 || c.boost > 0 ? 1.8 : 0.6 + Math.min(1, Math.abs(c.speed) / 40) * 0.6;
    flame.scale.setScalar(on * (0.85 + Math.random() * 0.3));
  }
  Scenery.updateCarFx(p, c, null, dt);
}

export function makeLabel(name, color, highlight = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = highlight ? 'rgba(255,214,10,0.95)' : 'rgba(13,27,42,0.85)';
  g.beginPath(); g.roundRect(4, 8, 248, 48, 20); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.arc(32, 32, 12, 0, Math.PI * 2); g.fill();
  g.fillStyle = highlight ? '#111' : '#fff';
  const text = name.slice(0, 22);
  let size = 28;
  g.font = `bold ${size}px Segoe UI, sans-serif`;
  while (size > 16 && g.measureText(text).width > 190) { size -= 2; g.font = `bold ${size}px Segoe UI, sans-serif`; }
  g.textBaseline = 'middle';
  g.fillText(text, 54, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false }));
  s.scale.set(0.16, 0.04, 1);
  s.position.set(0, 4, 0);
  s.renderOrder = 10;
  return s;
}

// полупрозрачна кола (призрак)
export function setGhostLook(mesh, on) {
  mesh.traverse((o) => {
    if (!o.isMesh || o.userData.noGhost) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (m.userData.ghostBase === undefined) m.userData.ghostBase = { transparent: m.transparent, opacity: m.opacity };
      const b = m.userData.ghostBase;
      m.transparent = on ? true : b.transparent;
      m.opacity = on ? Math.min(b.opacity, 0.3) : b.opacity;
      m.depthWrite = !on;
      m.needsUpdate = true;
    });
  });
}
