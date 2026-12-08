// Общи части за всички места: небе, светлина, земя, къщи, стени.
import * as THREE from 'three';
import { mat } from '../models.js';
import { boxUV, scaleUV } from '../tex.js';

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
  scene.add(new THREE.HemisphereLight(amb, ground, 0.75));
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
export function room(engine, { x, z, w, d, h = 3.4, door = 's', doorPos = 0, doorW = 1.8, color = '#dcc59a', floor = '#b89a6a', light = null }) {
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
  box(sc, w + 0.5, 0.3, d + 0.5, wallM, x, h + 0.15, z);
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
