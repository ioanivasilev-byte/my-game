// Общи части за всички места: небе, светлина, земя, къщи, стени.
import * as THREE from 'three';
import { mat, rockGeo } from '../models.js';
import { boxUV, scaleUV, tex } from '../tex.js';

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function sky(scene, { top = '#4a86c8', horizon = '#f2d9b0', stars = false, fog = 0.006 } = {}) {
  const geo = new THREE.SphereGeometry(600, 24, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vp; void main(){ float h = clamp(vp.y*1.6,0.0,1.0); gl_FragColor = vec4(mix(hor, top, pow(h,0.7)),1.0); }'
  });
  const s = new THREE.Mesh(geo, m);
  s.renderOrder = -1;
  scene.add(s);
  scene.fog = new THREE.FogExp2(new THREE.Color(horizon), fog);
  if (stars) {
    const pts = [], r = rng(7);
    for (let i = 0; i < 1600; i++) {
      const th = r() * Math.PI * 2, ph = Math.acos(r() * 0.95);
      pts.push(Math.sin(ph) * Math.cos(th) * 500, Math.cos(ph) * 500, Math.sin(ph) * Math.sin(th) * 500);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false })));
  }
  return s;
}

export function daylight(scene, { sun = '#fff1d6', amb = '#b8c6dc', ground = '#8a6f4a', intensity = 2.4, dir = [60, 90, 40] } = {}) {
  const env = tex('sky_env');
  if (env) { scene.environment = env; scene.environmentIntensity = Math.min(1, Math.max(0.12, intensity / 2.4)) * 0.55; }
  scene.add(new THREE.HemisphereLight(amb, ground, env ? 0.5 : 0.75));
  const d = new THREE.DirectionalLight(sun, intensity * 1.2);
  d.position.set(...dir);
  d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048);
  const c = d.shadow.camera; c.left = -90; c.right = 90; c.top = 90; c.bottom = -90; c.far = 300;
  d.shadow.bias = -0.0004; d.shadow.normalBias = 0.03;
  scene.add(d);
  return d;
}

export function groundPlane(scene, size, color) {
  const g = new THREE.PlaneGeometry(size, size, 60, 60);
  scaleUV(g, size / 7);
  // лека неравност отвъд града
  const pos = g.attributes.position, r = rng(3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const d = Math.max(Math.abs(x), Math.abs(y));
    if (d > 110) pos.setZ(i, (d - 110) * 0.18 * (0.6 + r() * 0.8));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(color, { tex: 'ground' }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

export function box(scene, w, h, d, color, x, y, z, { cast = true } = {}) {
  const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(w, h, d), w, h, d), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  scene.add(m);
  return m;
}

// по-тъмен/по-светъл вариант на цвят
export function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
const STONE = ['#e6d3ae', '#dcc59a', '#d8c09a', '#e9dcc0', '#cfb489', '#e0caa0'];

// Къща с плосък покрив, врата, прозорчета и понякога горен етаж.
// face: накъде гледа вратата: 'n' 's' 'e' 'w'
export function house(engine, x, z, w, d, h, r, face = 's') {
  const sc = engine.scene;
  const col = STONE[Math.floor(r() * STONE.length)];
  // стени: мазилка или дялан камък
  const wallM = mat(col, { tex: r() < 0.45 ? 'stone' : 'plaster' });
  box(sc, w, h, d, wallM, x, h / 2, z);
  // по-тъмен цокъл: прах и влага по основата
  box(sc, w + 0.06, 0.45, d + 0.06, mat(shade(col, 0.72), { tex: 'stone' }), x, 0.22, z, { cast: false });
  // парапет на покрива с неравен ръб
  const pc = mat(shade(col, 0.93), { tex: 'plaster' });
  box(sc, w + 0.2, 0.35, 0.2, pc, x, h + 0.17, z - d / 2);
  box(sc, w + 0.2, 0.35, 0.2, pc, x, h + 0.17, z + d / 2);
  box(sc, 0.2, 0.35, d, pc, x - w / 2, h + 0.17, z);
  box(sc, 0.2, 0.35, d, pc, x + w / 2, h + 0.17, z);
  // покрив: отъпкана глина
  box(sc, w - 0.1, 0.06, d - 0.1, mat('#8a7458', { tex: 'ground' }), x, h + 0.03, z, { cast: false });
  if (r() < 0.35 && w > 4 && d > 4) box(sc, w * 0.45, 2.4, d * 0.45, wallM, x + (r() - 0.5) * w * 0.3, h + 1.2, z + (r() - 0.5) * d * 0.3);
  // гредите на покрива стърчат от стената
  const beam = mat('#5a3f28', { tex: 'wood' });
  const [bx, bz] = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] }[face];
  const len = bx === 0 ? w : d;
  for (let i = 0; i < Math.floor(len / 0.9); i++) {
    const o = -len / 2 + 0.45 + i * 0.9;
    const m = box(sc, bx === 0 ? 0.14 : 0.5, 0.14, bx === 0 ? 0.5 : 0.14, beam, x + (bx === 0 ? o : bx * (w / 2 + 0.2)), h - 0.25, z + (bx === 0 ? bz * (d / 2 + 0.2) : o), { cast: true });
  }
  // навес от плат
  const dark = mat('#3b2a1c');
  const [nx, nz] = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] }[face];
  const fx = x + nx * (w / 2 + 0.03), fz = z + nz * (d / 2 + 0.03);
  const along = nx === 0;
  const off = (r() - 0.5) * (along ? w : d) * 0.4;
  const dx = fx + (along ? off : 0), dz = fz + (along ? 0 : off);
  box(sc, along ? 1.1 : 0.08, 2.0, along ? 0.08 : 1.1, dark, dx, 1.0, dz, { cast: false });
  // дървена врата, леко открехната, и праг с греда отгоре
  const door = box(sc, along ? 0.55 : 0.06, 1.9, along ? 0.06 : 0.55, mat('#6b4a2b', { tex: 'wood' }), dx + (along ? -0.27 : nx * 0.03), 0.97, dz + (along ? nz * 0.03 : -0.27));
  box(sc, along ? 1.5 : 0.22, 0.18, along ? 0.22 : 1.5, beam, dx, 2.1, dz);
  box(sc, along ? 1.4 : 0.5, 0.12, along ? 0.5 : 1.4, mat('#a89878', { tex: 'stone' }), dx + nx * 0.2, 0.06, dz + nz * 0.2, { cast: false });
  for (let i = 0; i < 2; i++) {
    const o = (i ? 1 : -1) * (along ? w : d) * 0.3;
    if (r() < 0.7) {
      const wx = fx + (along ? o : 0), wz = fz + (along ? 0 : o);
      box(sc, along ? 0.5 : 0.08, 0.5, along ? 0.08 : 0.5, dark, wx, h * 0.72, wz, { cast: false });
      box(sc, along ? 0.7 : 0.16, 0.1, along ? 0.16 : 0.7, beam, wx, h * 0.72 + 0.3, wz);
      box(sc, along ? 0.62 : 0.14, 0.06, along ? 0.14 : 0.62, mat(shade(col, 0.8)), wx, h * 0.72 - 0.28, wz);
    }
  }
  // делви и кошници до вратата
  const potM = mat('#a0643a', { tex: 'plaster' });
  for (let i = 0; i < Math.floor(r() * 3); i++) {
    const side = (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.6), ph = 0.45 + r() * 0.35;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, ph, 12), r() < 0.6 ? potM : mat('#b8964a', { tex: 'cloth' }));
    pot.position.set(dx + (along ? side : nx * 0.35), ph / 2, dz + (along ? nz * 0.35 : side)); pot.castShadow = true; sc.add(pot);
  }
  if (r() < 0.3) {
    const cloth = mat(['#a8432f', '#2f6f8f', '#c7952f', '#6f8a3a'][Math.floor(r() * 4)]);
    const a = box(sc, along ? 2.2 : 1.2, 0.06, along ? 1.2 : 2.2, cloth, fx + nx * 0.6 + (along ? off : 0), 2.3, fz + nz * 0.6 + (along ? 0 : off));
    a.rotation[along ? 'x' : 'z'] = (along ? nz : -nx) * 0.25;
  }
  engine.addCollider(x, z, w, d);
}

// Права стена по оста X или Z.
export function wall(engine, x1, z1, x2, z2, h = 7, t = 2, color = '#cdb487') {
  const sc = engine.scene;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const w = Math.abs(x2 - x1) || t, d = Math.abs(z2 - z1) || t;
  box(sc, w, h, d, color, cx, h / 2, cz);
  // зъбци
  const len = Math.max(w, d), n = Math.floor(len / 2.4);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n - 0.5;
    box(sc, w === t ? t : 1.2, 0.8, d === t ? t : 1.2, color, cx + (w === t ? 0 : f * w), h + 0.4, cz + (d === t ? 0 : f * d));
  }
  engine.addCollider(cx, cz, w, d);
}

// Сграда, в която може да се влезе: четири стени с врата, покрив, под и светлина.
// door: 'n' 's' 'e' 'w'; doorPos: отместване на вратата по стената.
export function room(engine, { x, z, w, d, h = 3.4, door = 's', doorPos = 0, doorW = 1.8, color = '#dcc59a', floor = '#b89a6a', light = null, hole = null }) {
  const sc = engine.scene, t = 0.3, dh = 2.5;
  const wallM = mat(color);
  const seg = (cx, cz, sw, sd) => { box(sc, sw, h, sd, wallM, cx, h / 2, cz); engine.addCollider(cx, cz, sw, sd); };
  const sides = {
    n: { cz: z - d / 2, along: 'x' }, s: { cz: z + d / 2, along: 'x' },
    w: { cx: x - w / 2, along: 'z' }, e: { cx: x + w / 2, along: 'z' }
  };
  for (const [k, sd] of Object.entries(sides)) {
    const len = sd.along === 'x' ? w : d;
    if (k !== door) {
      if (sd.along === 'x') seg(x, sd.cz, w + t, t); else seg(sd.cx, z, t, d + t);
      continue;
    }
    // две части около вратата и праг над нея
    const a = -len / 2, b = len / 2, g1 = doorPos - doorW / 2, g2 = doorPos + doorW / 2;
    for (const [p1, p2] of [[a, g1], [g2, b]]) {
      const l = p2 - p1, c = (p1 + p2) / 2;
      if (l <= 0.05) continue;
      if (sd.along === 'x') seg(x + c, sd.cz, l + (p1 === a || p2 === b ? t / 2 : 0), t); else seg(sd.cx, z + c, t, l);
    }
    if (sd.along === 'x') box(sc, doorW, h - dh, t, wallM, x + doorPos, dh + (h - dh) / 2, sd.cz);
    else box(sc, t, h - dh, doorW, wallM, sd.cx, dh + (h - dh) / 2, z + doorPos);
  }
  // покрив и парапет
  if (!hole) box(sc, w + 0.5, 0.3, d + 0.5, wallM, x, h + 0.15, z);
  else { // покрив с отвор (hole = [ширина, дълбочина])
    const [hw, hd] = hole, W = w + 0.5, D = d + 0.5;
    box(sc, (W - hw) / 2, 0.3, D, wallM, x - (W + hw) / 4, h + 0.15, z); box(sc, (W - hw) / 2, 0.3, D, wallM, x + (W + hw) / 4, h + 0.15, z);
    box(sc, hw, 0.3, (D - hd) / 2, wallM, x, h + 0.15, z - (D + hd) / 4); box(sc, hw, 0.3, (D - hd) / 2, wallM, x, h + 0.15, z + (D + hd) / 4);
  }
  box(sc, w + 0.5, 0.35, 0.2, wallM, x, h + 0.45, z - d / 2 - 0.15);
  box(sc, w + 0.5, 0.35, 0.2, wallM, x, h + 0.45, z + d / 2 + 0.15);
  // под и тавански греди
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(floor));
  fl.rotation.x = -Math.PI / 2; fl.position.set(x, 0.03, z); fl.receiveShadow = true; sc.add(fl);
  for (let i = -1; i <= 1; i++) box(sc, 0.18, 0.18, d, '#6b4a2b', x + i * w / 3, h - 0.12, z, { cast: false });
  if (light) { const l = new THREE.PointLight(light, 2.2, Math.max(w, d) * 1.5, 1.2); l.position.set(x, h - 0.7, z); sc.add(l); }
  return { x, z, w, d, h };
}

// Дребни детайли по земята: камъчета и туфи суха трева (InstancedMesh: бързо дори на телефон).
export function clutter(scene, { area = [-120, 120, -120, 120], stones = 500, grass = 700, avoid = () => false, seed = 5, grassColor = '#9a9a52' } = {}) {
  const r = rng(seed), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const place = (inst, n, size, yOff) => {
    let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const x = area[0] + r() * (area[1] - area[0]), z = area[2] + r() * (area[3] - area[2]);
      if (avoid(x, z)) continue;
      const s = size * (0.4 + r() * 1.2);
      e.set(r() * 0.4, r() * 6.3, r() * 0.4); q.setFromEuler(e); sc.set(s, s * (0.6 + r() * 0.8), s); v.set(x, yOff * s, z);
      m4.compose(v, q, sc); inst.setMatrixAt(k++, m4);
    }
    inst.count = k; inst.instanceMatrix.needsUpdate = true; scene.add(inst);
  };
  const st = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.12, 1), mat('#b3a690', { tex: 'stone' }), stones);
  place(st, stones, 1, 0.2);
  const gg = new THREE.ConeGeometry(0.12, 0.35, 5, 1, true); gg.translate(0, 0.17, 0);
  const gr = new THREE.InstancedMesh(gg, mat(grassColor, { side: THREE.DoubleSide }), grass);
  place(gr, grass, 1, 0);
}

// Небе и светлина според часа: day | evening | night | storm | dark (затъмнение посред бял ден) | dawn
export function timeOfDay(scene, time = 'day', fog = 0.005) {
  const T = {
    day:     { sky: { top: '#4a86c8', horizon: '#f2dcb2' }, l: { dir: [60, 95, 40] } },
    evening: { sky: { top: '#34407e', horizon: '#f2a066' }, l: { dir: [-90, 30, 20], sun: '#ffb27a', intensity: 1.8, amb: '#9a96c0', ground: '#6a5a3a' } },
    dawn:    { sky: { top: '#5a6aa8', horizon: '#f6c08a' }, l: { dir: [90, 22, -10], sun: '#ffc89a', intensity: 1.6, amb: '#a8a8c8', ground: '#6a5a3a' } },
    night:   { sky: { top: '#070b24', horizon: '#26305e', stars: true }, l: { dir: [-40, 80, 30], sun: '#a8b8ff', intensity: 0.9, amb: '#6a78b8', ground: '#3a3428' } },
    storm:   { sky: { top: '#141a24', horizon: '#3a4450' }, l: { dir: [-40, 80, -60], sun: '#8a98b0', intensity: 0.8, amb: '#5a6678', ground: '#1a1e22' }, fog: 0.016 },
    dark:    { sky: { top: '#16121a', horizon: '#4a3a34' }, l: { dir: [40, 80, 20], sun: '#a08a7a', intensity: 0.7, amb: '#6a5e66', ground: '#2a2220' }, fog: 0.012 }
  }[time] || null;
  const c = T || { sky: {}, l: {} };
  sky(scene, { ...c.sky, fog: c.fog || fog });
  return daylight(scene, c.l);
}

// Рибарска лодка от Галилея (около 8 м): корпус, пейки, мачта, прибрано платно.
export function makeBoat(len = 8) {
  const g = new THREE.Group();
  const wood = mat('#6b4a2e', { tex: 'wood', side: THREE.DoubleSide }), dk = mat('#4a3220', { tex: 'wood' });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), wood);
  hull.scale.set(1.15, 0.85, len / 2); hull.position.y = 0.85; hull.castShadow = true; g.add(hull);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 28), dk); rim.rotation.x = Math.PI / 2; rim.scale.set(1.15, len / 2, 1); rim.position.y = 0.86; g.add(rim);
  for (const z of [-len * 0.22, 0, len * 0.22]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.32), dk); b.position.set(0, 0.62, z); g.add(b); }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6, 8), dk); mast.position.set(0, 3.4, -len * 0.12); mast.castShadow = true; g.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6), dk); yard.rotation.z = Math.PI / 2; yard.position.set(0, 5.6, -len * 0.12); g.add(yard);
  const sail = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.2, 8), mat('#e0d4b8', { tex: 'cloth' })); sail.rotation.z = Math.PI / 2; sail.position.set(0, 5.35, -len * 0.12); g.add(sail);
  const oarM = dk;
  for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.12), oarM); o.position.set(s * 1.9, 0.75, len * 0.1); o.rotation.z = s * 0.35; g.add(o); }
  g.userData.sail = sail;
  return g;
}

// Хълмове на хоризонта (меки, неравни купчини)
export function lumpGeo(rad, h, segs = 14, seed = 1) {
  const g = new THREE.SphereGeometry(1, segs, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + (Math.sin(an * 5 + seed) * 0.08 + Math.sin(an * 11 + seed * 2) * 0.05) * (1 - y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.scale(rad, h, rad); g.computeVertexNormals(); return g;
}

// Дъжд около камерата (за бурята)
export function rain(engine, n = 2200) {
  const pts = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pts[i * 3] = (Math.random() - 0.5) * 60; pts[i * 3 + 1] = Math.random() * 25; pts[i * 3 + 2] = (Math.random() - 0.5) * 60; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color: '#b8c4d4', size: 0.09, transparent: true, opacity: 0.6 }));
  m.frustumCulled = false; engine.scene.add(m);
  engine.updaters.push(dt => {
    const c = engine.camera.position; m.position.set(c.x, 0, c.z);
    for (let i = 0; i < n; i++) { let y = pts[i * 3 + 1] - dt * 22; if (y < 0) y += 25; pts[i * 3 + 1] = y; pts[i * 3] += dt * 4; if (pts[i * 3] > 30) pts[i * 3] -= 60; }
    g.attributes.position.needsUpdate = true;
  });
  return m;
}

// ───────── Жива вода: вълнички, отблясъци от слънцето и небе в далечината ─────────
const WT = { value: 0 };
export function waterMat(engine, { color = '#2f6f82', sky = '#a9c8d8', flow = [0.6, 0], scale = 1, amp = 0.35, opacity = 0.86, glow = 0, rough = 0.14 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const U = { uTime: WT, uFlow: { value: new THREE.Vector2(...flow) }, uScale: { value: scale }, uAmp: { value: amp }, uSky: { value: new THREE.Color(sky) }, uGlow: { value: glow } };
  m.userData.u = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vWPos; uniform float uTime, uScale, uAmp, uGlow; uniform vec2 uFlow; uniform vec3 uSky;
      vec2 wg(vec2 p, vec2 d, float f, float s) { return d * f * cos(dot(d, p) * f + uTime * s); }
      ` + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 p = vWPos.xz * uScale - uFlow * uTime;
        vec2 g = wg(p, normalize(vec2(1.0, 0.35)), 1.1, 1.3) * 0.5 + wg(p, normalize(vec2(-0.6, 1.0)), 1.7, 1.7) * 0.32
               + wg(p, normalize(vec2(0.2, -1.0)), 2.9, 2.3) * 0.18 + wg(p, normalize(vec2(-1.0, -0.4)), 5.3, 3.1) * 0.1
               + wg(p * 1.9 + 3.0, normalize(vec2(0.8, 0.9)), 7.7, 4.0) * 0.06;
        vec3 nW = normalize(vec3(-g.x * uAmp, 1.0, -g.y * uAmp));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
        outgoingLight = mix(outgoingLight, uSky, clamp(fr * 0.85, 0.0, 0.85));
        outgoingLight += uSky * uGlow * (0.35 + 0.65 * fr);
        diffuseColor.a = mix(diffuseColor.a, 1.0, fr);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'water1';
  if (engine && !engine._waterTick) { engine._waterTick = true; }
  if (engine) engine.updaters.push((dt, t) => { WT.value = t; });
  return m;
}

// ───────── Кладенец с истинска шахта: дупка надолу, вода на дъното ─────────
// Шахтата и всичко в нея се рисуват преди земята, после „маска“ с формата на отвора закрива земята там.
export const WELL_DEPTH = 7;
export function makeWell(engine, x, z, { rI = 0.9, h = 0.85, depth = WELL_DEPTH, yaw = 0, frame = true, color = '#b8a684' } = {}) {
  const sc = engine.scene, g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; sc.add(g);
  const rO = rI + 0.35, stone = mat(color, { tex: 'stone' });
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(rO, rO + 0.06, h, 24, 1, true), stone); outer.position.y = h / 2; outer.castShadow = outer.receiveShadow = true; g.add(outer);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(rI, rI, h, 24, 1, true), mat(color, { tex: 'stone', side: THREE.BackSide })); inner.position.y = h / 2; g.add(inner);
  const rim = new THREE.Mesh(new THREE.RingGeometry(rI - 0.02, rO + 0.04, 28), mat('#a8977a', { tex: 'stone', side: THREE.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.y = h; rim.receiveShadow = true; g.add(rim);
  // шахтата: камъкът потъмнява надолу
  const sg = new THREE.CylinderGeometry(rI, rI * 0.96, depth, 24, 10, true), pos = sg.attributes.position, cols = [];
  for (let i = 0; i < pos.count; i++) { const k = 0.25 + 0.75 * Math.pow((pos.getY(i) + depth / 2) / depth, 1.6); cols.push(k, k * 0.96, k * 0.9); }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const shaft = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: '#8c7c62', map: stone.map, vertexColors: true, roughness: 1, side: THREE.BackSide, emissive: '#3a3020', emissiveIntensity: 0.6 }));
  shaft.position.y = -depth / 2 + 0.01; shaft.renderOrder = -3; g.add(shaft);
  const wy = -depth + 0.35;
  const water = new THREE.Mesh(new THREE.CircleGeometry(rI * 0.97, 28), waterMat(engine, { color: '#1d3b44', sky: '#7fa6b8', scale: 3, amp: 0.25, opacity: 1, glow: 0.5, rough: 0.08 }));
  water.rotation.x = -Math.PI / 2; water.position.y = wy; water.renderOrder = -3; g.add(water);
  const mask = new THREE.Mesh(new THREE.CircleGeometry(rI, 28), new THREE.MeshBasicMaterial({ colorWrite: false }));
  mask.rotation.x = -Math.PI / 2; mask.position.y = 0.06; mask.renderOrder = -1; g.add(mask);
  // кръгчета по водата (когато ведрото цопне)
  const rip = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32), new THREE.MeshBasicMaterial({ color: '#cfe6ee', transparent: true, opacity: 0, depthWrite: false }));
  rip.rotation.x = -Math.PI / 2; rip.position.y = wy + 0.01; rip.renderOrder = -2; g.add(rip);
  // въже и ведро, когато никой не вади вода
  let bucket = null, rope = null;
  if (frame) {
    const wood = mat('#6b5541', { tex: 'wood' });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.3, 0.2), wood); p.position.set(s * (rO + 0.05), 1.15, 0); p.castShadow = true; g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2 * rO + 0.5, 10), wood); bar.rotation.z = Math.PI / 2; bar.position.y = 2.05; bar.castShadow = true; g.add(bar);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 14), wood); wheel.position.y = 1.9; g.add(wheel);
    rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5), mat('#c9b48a')); g.add(rope);
    bucket = new THREE.Group();
    const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 12, 1, true), mat('#7a5232', { tex: 'wood', side: THREE.DoubleSide })); bk.castShadow = true; bucket.add(bk);
    const bb = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), mat('#5a3b1f')); bb.rotation.x = -Math.PI / 2; bb.position.y = -0.12; bucket.add(bb);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 4, 14, Math.PI), mat('#4a4038')); hd.position.y = 0.13; bucket.add(hd);
    bucket.position.set(0.25, 1.15, 0); g.add(bucket);
    rope.position.set(0.25, 1.6, 0); rope.scale.y = 0.6;
    for (const o of [bucket, rope]) o.traverse(m => { m.renderOrder = -3; });
  }
  engine.addCollider(x, z, 2 * rO + 0.3, 2 * rO + 0.3);
  let ripT = 9;
  engine.updaters.push((dt, t) => { ripT += dt; const k = ripT / 1.6; rip.material.opacity = k < 1 ? 0.55 * (1 - k) : 0; rip.scale.setScalar(0.1 + Math.min(k, 1) * 0.85); });
  return { group: g, water, bucket, rope, waterY: wy, h, rI, splash: () => { ripT = 0; } };
}

// къде застава Исус, за да вади вода (yaw: от коя страна; 0 = от юг)
export function wellSpot(w, yaw = 0) {
  const d = w.rI + 0.42, [x, , z] = w.group.position.toArray();
  return { at: [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d], y: w.h, yaw, cam: [0, 0.75, -0.5], look: [0, -6, -d - 0.05], well: w, d };
}

// ───────── Пещера с вход, в която може да се влезе ─────────
// (x, z): входът; yaw: накъде гледа входът (0 = на юг, +z). Отвътре: куполна зала, тунел до нея и под.
export function makeCave(engine, x, z, { yaw = 0, Ro = 6, Ri = 3.6, ky = 0.8, archW = 0.9, archH = 2.25, color = '#9c8460', light = 0.7, seed = 3 } = {}) {
  const sc = engine.scene, g = new THREE.Group();
  const dir = [Math.sin(yaw), Math.cos(yaw)];
  const cx = x - dir[0] * Ro, cz = z - dir[1] * Ro;
  g.position.set(cx, 0, cz); g.rotation.y = yaw; sc.add(g);
  const rock = mat(color, { tex: 'noise', flatShading: true, side: THREE.DoubleSide });
  const rockIn = new THREE.MeshStandardMaterial({ color: shade(color, 0.8), map: rock.map, roughness: 1, flatShading: true, side: THREE.DoubleSide, emissive: '#2a2016', emissiveIntensity: 0.35 });
  const nz = (a, b) => Math.sin(a * 3.1 + seed) * Math.cos(b * 2.3 + seed * 1.7) * 0.5 + Math.sin(a * 7.3 + b * 5.1 + seed) * 0.3 + Math.sin(a * 13.7 - b * 9.2 + seed * 3) * 0.2;
  // купол без отвор пред входа
  const dome = (R, k, m, amp) => {
    const geo = new THREE.SphereGeometry(R, 56, 22, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const a = Math.atan2(v.x, v.z), b = Math.asin(Math.min(1, v.y / R));
      const nearHole = v.z > 0 && Math.abs(v.x) < archW + 1.2 && v.y < archH + 1.2;
      const s = 1 + (nearHole ? 0 : nz(a, b) * amp) * (v.y > 0.05 ? 1 : 0.3);
      p.setXYZ(i, v.x * s, v.y * k * s, v.z * s);
    }
    const keep = [], uv = geo.attributes.uv, nk = [];
    for (let t = 0; t < p.count; t += 3) {
      let mx = 0, my = 0, mz = 0; for (let j = 0; j < 3; j++) { mx += p.getX(t + j) / 3; my += p.getY(t + j) / 3; mz += p.getZ(t + j) / 3; }
      if (mz > 0 && Math.abs(mx) < archW && my < archH) continue;
      for (let j = 0; j < 3; j++) { keep.push(p.getX(t + j), p.getY(t + j), p.getZ(t + j)); nk.push(uv.getX(t + j) * R / 2, uv.getY(t + j) * R / 4); }
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(nk, 2)); out.computeVertexNormals();
    const o = new THREE.Mesh(out, m); g.add(o); return o;
  };
  const outer = dome(Ro, 0.78, rock, 0.28); outer.scale.set(1.15, 1, 1); outer.castShadow = true; outer.receiveShadow = true;
  const inner = dome(Ri, ky, rockIn, 0.07); inner.receiveShadow = true;
  // тунелът от външната до вътрешната стена
  const z0 = Math.sqrt(Math.max(0.1, Ri * Ri - archW * archW)) - 0.25, z1 = Ro + 0.15, L = z1 - z0, zm = (z0 + z1) / 2;
  const tg = new THREE.CylinderGeometry(1, 1, L, 18, Math.max(2, Math.round(L * 2)), true, -Math.PI / 2, Math.PI);
  { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), k = 1 + Math.sin(vy * 4.1 + vx * 3 + seed) * 0.06 + Math.sin(vy * 9.7 - vz * 5 + seed) * 0.04; p.setXYZ(i, vx * k, vy, vz * k); } tg.computeVertexNormals(); }
  const tun = new THREE.Mesh(tg, rockIn); tun.rotation.x = -Math.PI / 2; tun.scale.set(archW + 0.1, 1, archH + 0.1); tun.position.set(0, 0, zm); tun.castShadow = true; g.add(tun);
  // неравни скали около входа
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI - Math.PI / 2, rr = archW + 0.95 + (i % 3) * 0.2, sz = 0.45 + (i % 4) * 0.14;
    const b = new THREE.Mesh(rockGeo(sz, i), rock);
    b.position.set(Math.sin(a) * rr, Math.max(0.2, Math.cos(a) * (archH + sz + 0.15)), Ro + 0.1 - Math.abs(Math.sin(a)) * 0.3); b.rotation.set(i, i * 2, 0); b.castShadow = true; g.add(b);
  }
  // подът
  const floorM = mat(shade(color, 0.7), { tex: 'noise' });
  const fl = new THREE.Mesh(new THREE.CircleGeometry(Ri * 0.99, 32), floorM); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.03; fl.receiveShadow = true; g.add(fl);
  const tf = new THREE.Mesh(new THREE.PlaneGeometry(2 * archW, L), floorM); tf.rotation.x = -Math.PI / 2; tf.position.set(0, 0.035, zm); tf.receiveShadow = true; g.add(tf);
  // приглушена светлина вътре, за да се вижда
  const lamp = new THREE.PointLight('#ffcf9a', light, Ri * 2.6, 1.6); lamp.position.set(0, Ri * ky * 0.7, -Ri * 0.2); g.add(lamp);
  // стени за сблъсък: пръстен около залата (без входа) и стените на тунела
  const W = (lx, lz) => [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
  const rC = Math.min(Ri - 0.25, Math.sqrt(Math.max(1, Ri * Ri - Math.pow(1.95 / ky, 2))));
  const step = 0.55;
  for (let a = 0; a < Math.PI * 2; a += step / (rC + 0.3)) {
    const lx = Math.sin(a) * (rC + 0.3), lz = Math.cos(a) * (rC + 0.3);
    if (lz > 0 && Math.abs(lx) < archW + 0.1) continue;
    const [wx, wz] = W(lx, lz); engine.addCollider(wx, wz, 0.6, 0.6);
  }
  for (let lz = rC; lz < Ro + 0.3; lz += 0.45) for (const s of [-1, 1]) { const [wx, wz] = W(s * (archW + 0.3), lz); engine.addCollider(wx, wz, 0.55, 0.55); }
  // отвън: масивът на скалата
  for (let a = 0.35; a < Math.PI * 2 - 0.35; a += 0.4) { const [wx, wz] = W(Math.sin(a) * (Ro - 0.8), Math.cos(a) * (Ro - 0.8)); engine.addCollider(wx, wz, 1.6, 1.6); }
  return { group: g, center: [cx, cz], entrance: [x, z], dir, lamp, inside: (lx, lz) => W(lx, lz) };
}
