// Low-poly модели, построени с код: хора, камили, дървета, свитъци.
import * as THREE from 'three';
import { GEO, EXTRA } from './assets.js';
import { tex } from './tex.js';

const matCache = new Map();
// Материал с лека текстура (шум, плат, дърво, камък…), за да не изглеждат повърхностите като пластмаса.
// opts.tex: 'noise' | 'stone' | 'plaster' | 'wood' | 'cloth' | 'ground' | 'skin' | null
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    const { tex: tn = 'noise', ...rest } = opts;
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: false, ...rest });
    if (tn && !rest.map && !rest.wireframe) {
      m.map = tex(tn);
      const nm = m.map && m.map.userData.normal;
      if (nm && tn !== 'skin') { m.normalMap = nm; const k = tn === 'cloth' ? 0.35 : tn === 'plaster' ? 0.7 : 1.0; m.normalScale.set(k, k); }
    }
    matCache.set(key, m);
  }
  return matCache.get(key);
}

function mesh(geo, m, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = cast; o.receiveShadow = true;
  return o;
}

export const SKIN = ['#e0b48a', '#c99668', '#b07f55', '#d6a57c', '#8d6040'];

/**
 * Човек със „скелет“: ръцете, главата и горната част на тялото могат да се движат.
 * look: { robe, robe2, head (кърпа), skin, kind: 'man'|'woman'|'child'|'soldier'|'priest', beard, old }
 * userData.rig = { robe, upper, armL, armR, head } – виж js/anim.js
 */
export function makePerson(look = {}) {
  if (GEO.p_m_robe) return makePersonMH(look);
  if (GEO.head_m) return makePersonHQ(look);
  const g = new THREE.Group();
  const kind = look.kind || 'man';
  const skin = mat(look.skin || SKIN[0], { tex: 'skin', roughness: 0.75 });
  const robe = mat(look.robe || '#8a6a45', { tex: 'cloth' });
  const robe2 = mat(look.robe2 || look.robe || '#6d5234', { tex: 'cloth' });
  const dark = c => { const x = new THREE.Color(c); x.multiplyScalar(0.55); return '#' + x.getHexString(); };

  // дреха (долната част) с гънки; центърът е долу, за да може да се „сгъва“ при коленичене
  const rg = new THREE.CylinderGeometry(0.235, 0.41, 1.2, 28, 6, true);
  { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); const an = Math.atan2(z, x); const k = 1 + Math.sin(an * 9) * 0.035 * (0.6 - y) + Math.sin(an * 4 + 1) * 0.02; p.setX(i, x * k); p.setZ(i, z * k); } rg.computeVertexNormals(); }
  rg.translate(0, 0.6, 0);
  robe.side = THREE.DoubleSide;
  const robeM = mesh(rg, robe, 0, 0, 0);
  g.add(robeM);
  // ивици по туниката (типични за времето), сандали
  if (kind !== 'woman' && kind !== 'soldier' && !look.plain) for (const sx of [-0.09, 0.09]) { const st = mesh(new THREE.BoxGeometry(0.035, 1.1, 0.01), mat(look.stripe || dark(look.robe || '#8a6a45'), { tex: 'cloth' }), sx, 0.62, 0.315 + 0.06); st.rotation.x = -0.14; robeM.add(st); }
  for (const sx of [-0.1, 0.1]) { const f = mesh(new THREE.BoxGeometry(0.1, 0.06, 0.24), mat('#4a3020', { tex: 'wood' }), sx, 0.03, 0.2); g.add(f); const toe = mesh(new THREE.SphereGeometry(0.045, 8, 6), skin, sx, 0.07, 0.27); toe.scale.set(1, 0.5, 1.2); g.add(toe); }
  const upper = new THREE.Group(); g.add(upper);
  // торс и рамене (заоблени)
  const torso = mesh(new THREE.CylinderGeometry(0.27, 0.235, 0.4, 20), robe2, 0, 1.38, 0); torso.scale.z = 0.82; upper.add(torso);
  for (const sx of [-1, 1]) { const sh = mesh(new THREE.SphereGeometry(0.11, 12, 10), robe2, sx * 0.25, 1.54, 0); sh.scale.set(1, 0.7, 0.9); upper.add(sh); }
  upper.add(mesh(new THREE.TorusGeometry(0.245, 0.035, 6, 24), mat(look.belt || '#5a3b1f', { tex: 'wood' }), 0, 1.18, 0)).rotation.x = Math.PI / 2;
  upper.children[upper.children.length - 1].scale.set(1, 0.82, 1);
  // плащ (химатион), преметнат през лявото рамо
  if ((kind === 'man' || kind === 'priest') && !look.noMantle) {
    const mg = new THREE.CylinderGeometry(0.29, 0.33, 0.72, 20, 1, true, -0.4, Math.PI * 1.25);
    const m = mesh(mg, mat(look.mantle || dark(look.robe2 || look.robe || '#6d5234'), { tex: 'cloth', side: THREE.DoubleSide }), 0, 1.25, 0);
    m.rotation.set(0.12, Math.PI * 0.75, 0.32); upper.add(m);
  }
  // ръце: въртят се от рамото; ръкавът се разширява към китката
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.3, 1.52, 0);
    const ag = new THREE.CylinderGeometry(0.075, 0.1, 0.58, 14, 1, true); ag.translate(0, -0.29, 0);
    sh.add(mesh(ag, mat(look.robe2 || look.robe || '#6d5234', { tex: 'cloth', side: THREE.DoubleSide }), 0, 0, 0));
    sh.add(mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.12, 10), skin, 0, -0.6, 0.01));
    const hand = mesh(new THREE.SphereGeometry(0.06, 12, 10), skin, 0, -0.68, 0.02); hand.scale.set(0.8, 1.15, 0.55); sh.add(hand);
    const th = mesh(new THREE.SphereGeometry(0.022, 8, 6), skin, -sx * 0.045, -0.66, 0.04); th.scale.set(1, 1.8, 1); sh.add(th);
    sh.rotation.z = sx * 0.12;
    sh.userData.hand = hand;
    upper.add(sh); arms.push(sh);
  }
  // глава: върти се от шията
  const head = new THREE.Group(); head.position.set(0, 1.6, 0); upper.add(head);
  const H = (o) => { o.position.y -= 1.6; head.add(o); return o; };
  H(mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.14, 12), skin, 0, 1.61, 0));
  const skull = H(mesh(new THREE.SphereGeometry(0.15, 24, 18), skin, 0, 1.77, 0)); skull.scale.set(0.9, 1.1, 0.98);
  // лице: нос, вежди, очи, уста, уши
  const nose = H(mesh(new THREE.ConeGeometry(0.026, 0.07, 8), skin, 0, 1.765, 0.155)); nose.rotation.x = Math.PI / 2 + 0.3;
  const hairC = look.hair || (look.old ? '#cfc8bb' : kind === 'child' ? '#3a2616' : '#2b1d12');
  const white = mat('#f2eee6'), iris = mat('#2a1a0e');
  for (const sx of [-1, 1]) {
    const e = H(mesh(new THREE.SphereGeometry(0.02, 10, 8), white, sx * 0.05, 1.8, 0.128, false)); e.scale.set(1.2, 0.8, 0.6);
    H(mesh(new THREE.SphereGeometry(0.011, 8, 6), iris, sx * 0.05, 1.8, 0.141, false));
    const br = H(mesh(new THREE.BoxGeometry(0.055, 0.012, 0.02), mat(hairC), sx * 0.052, 1.833, 0.137, false)); br.rotation.z = -sx * 0.12;
    const ear = H(mesh(new THREE.SphereGeometry(0.03, 8, 6), skin, sx * 0.137, 1.77, 0)); ear.scale.set(0.5, 1, 0.8);
  }
  H(mesh(new THREE.BoxGeometry(0.05, 0.01, 0.015), mat('#7a3a2a'), 0, 1.715, 0.138, false));
  if (look.beard) {
    const bc = mat(look.old ? '#d8d2c6' : hairC, { tex: 'cloth' });
    const bg = new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
    const b = H(mesh(bg, bc, 0, 1.75, 0.025)); b.scale.set(0.98, look.old ? 1.6 : 1.25, 1.0);
    const mu = H(mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12, Math.PI), bc, 0, 1.728, 0.138)); mu.rotation.z = 0;
  }
  // коса отстрани под кърпата
  if (kind !== 'soldier') { const hg = new THREE.SphereGeometry(0.158, 18, 12, Math.PI / 2 + 1.15, Math.PI * 2 - 2.3, 0, Math.PI * 0.62); const hr = H(mesh(hg, mat(hairC, { tex: 'cloth' }), 0, 1.775, -0.005)); hr.scale.set(0.95, 1.1, 1.02); }
  if (kind === 'soldier') {
    H(mesh(new THREE.SphereGeometry(0.17, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#b8893a', { roughness: 0.4, metalness: 0.6 }), 0, 1.8, 0));
    H(mesh(new THREE.BoxGeometry(0.05, 0.12, 0.34), mat('#9c2f22'), 0, 2.0, 0));
    upper.add(mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.42, 16), mat('#8a7a5a', { roughness: 0.5, metalness: 0.5 }), 0, 1.38, 0));
    upper.add(mesh(new THREE.BoxGeometry(0.08, 0.9, 0.6), mat('#9c2f22', { tex: 'cloth' }), 0.45, 1.0, 0.1));
    upper.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.1, 6), mat('#5a3b1f', { tex: 'wood' }), -0.42, 1.05, 0.1));
    upper.add(mesh(new THREE.ConeGeometry(0.04, 0.18, 6), mat('#9aa0a6', { roughness: 0.3, metalness: 0.8 }), -0.42, 2.18, 0.1));
  } else if (kind === 'priest') {
    H(mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.16, 18), mat('#f4f1ea', { tex: 'cloth' }), 0, 1.93, 0));
    upper.add(mesh(new THREE.BoxGeometry(0.3, 0.32, 0.03), mat('#2c5aa0', { tex: 'cloth' }), 0, 1.35, 0.25));
  } else if (kind !== 'child' || look.head) {
    // кърпа за глава, която пада по раменете
    const hc = mat(look.head || (kind === 'woman' ? '#c9b48a' : '#e9dfc8'), { tex: 'cloth', side: THREE.DoubleSide });
    const cap = H(mesh(new THREE.SphereGeometry(0.175, 20, 12, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.6), hc, 0, 1.78, -0.01)); cap.scale.set(0.95, 1.1, 1.02);
    upper.add(mesh(new THREE.CylinderGeometry(0.18, kind === 'woman' ? 0.34 : 0.28, kind === 'woman' ? 0.6 : 0.34, 20, 2, true, Math.PI * 0.25, Math.PI * 1.5), hc, 0, kind === 'woman' ? 1.5 : 1.63, -0.02));
    if (kind !== 'woman') {
      const band = H(mesh(new THREE.TorusGeometry(0.162, 0.018, 6, 20), mat('#4a3423', { tex: 'cloth' }), 0, 1.87, 0));
      band.rotation.x = Math.PI / 2;
    }
  } else if (!look.hair) {
    H(mesh(new THREE.SphereGeometry(0.158, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#2b1d12', { tex: 'cloth' }), 0, 1.78, -0.015));
  }
  const sc = kind === 'child' ? 0.68 : (look.scale || 1);
  g.scale.setScalar(sc);
  g.userData.height = 2.0 * sc;
  g.userData.rig = { robe: robeM, upper, armL: arms[0], armR: arms[1], head };
  return g;
}


// ───────── Цял човек от MakeHuman (през Blender): тялото, дрехата, ръцете и главата са от едно тяло ─────────
function makePersonMH(look = {}) {
  const g = new THREE.Group();
  const kind = look.kind || 'man';
  const fem = kind === 'woman', child = kind === 'child';
  const K = fem ? 'f' : child ? 'c' : look.old ? 'o' : 'm';
  const X = EXTRA['p_' + K + '_robe'] || {};
  const P = n => GEO['p_' + K + '_' + n];
  const part = (n, m, cast = true) => { const o = new THREE.Mesh(P(n), m); o.castShadow = cast; o.receiveShadow = true; return o; };
  const skin = mat(look.skin || SKIN[0], { tex: 'skin', roughness: 0.6 });
  const robeC = look.robe || '#8a6a45', robe2C = look.robe2 || look.robe || '#6d5234';
  const robe = mat(robeC, { tex: 'cloth', side: THREE.DoubleSide, roughness: 0.95 });
  const robe2 = mat(robe2C, { tex: 'cloth', side: THREE.DoubleSide, roughness: 0.95 });
  const hairC = look.hair || (look.old ? '#cfc8bb' : child ? '#3a2616' : '#2b1d12');
  const hairM = mat(hairC, { tex: '', roughness: 1 });
  const soldier = kind === 'soldier', priest = kind === 'priest';
  // долната дреха и стъпалата
  const robeM = part('robe', soldier ? mat('#9c2f22', { tex: 'cloth', side: THREE.DoubleSide }) : robe); g.add(robeM);
  g.add(part('feet', skin)); g.add(part('sole', mat('#4a3020', { tex: 'wood' })));
  // горната част: торс с колан, ръце, глава
  const upper = new THREE.Group(); g.add(upper);
  upper.add(part('torso', soldier ? mat('#8a7a5a', { roughness: 0.45, metalness: 0.55 }) : robe2));
  if (X.waist) { const belt = mesh(new THREE.TorusGeometry(X.waist[1] * 0.97, 0.018, 6, 32), mat(look.belt || (soldier ? '#5a3b1f' : '#5a3b1f'), { tex: 'wood' }), 0, X.waist[0] + 0.01, 0.02); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.72, 1); upper.add(belt); }
  const arms = [];
  for (const sd of ['r', 'l']) {
    const p = X['shoulder_' + sd] || [sd === 'l' ? 0.19 : -0.19, 1.42, 0];
    const sh = new THREE.Group(); sh.position.set(p[0], p[1], p[2]);
    sh.add(part('sleeve_' + sd, soldier ? mat('#9c2f22', { tex: 'cloth', side: THREE.DoubleSide }) : robe2));
    const hand = part('hand_' + sd, skin); sh.add(hand); sh.userData.hand = hand;
    upper.add(sh); arms.push(sh);
  }
  const hp = X.head || [0, 1.53, 0.05];
  const head = new THREE.Group(); head.position.set(hp[0], hp[1], hp[2]); upper.add(head);
  head.add(part('head', skin));
  head.add(part('eyew', mat('#efe9df', { roughness: 0.3 }), false));
  head.add(part('eyei', mat(look.eyes || '#2a1a0e', { roughness: 0.2 }), false));
  head.add(part('brows', hairM, false));
  if ((K === 'm' || K === 'o') && look.beard && P('beard')) { head.add(part('beard', hairM)); head.add(part('must', hairM, false)); }
  const capC = look.head || (fem ? '#c9b48a' : '#e9dfc8');
  const hb = P('head').boundingBox || (P('head').computeBoundingBox(), P('head').boundingBox);
  if (soldier) {
    head.add(part('hair', hairM));
    const r = (hb.max.x - hb.min.x) * 0.62;
    const hel = mesh(new THREE.SphereGeometry(r, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#b8893a', { roughness: 0.35, metalness: 0.65 }), 0, hb.max.y - r * 0.85, 0); hel.scale.set(1, 1, 1.15); head.add(hel);
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.08, 0.22), mat('#9c2f22'), 0, hb.max.y + 0.05, 0));
    const sp = X.shoulder_r || [-0.19, 1.42, 0];
    upper.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.1, 6), mat('#5a3b1f', { tex: 'wood' }), sp[0] - 0.12, 1.0, 0.1));
    upper.add(mesh(new THREE.ConeGeometry(0.04, 0.18, 6), mat('#9aa0a6', { roughness: 0.3, metalness: 0.8 }), sp[0] - 0.12, 2.13, 0.1));
  } else if (priest) {
    head.add(part('hair', hairM));
    const r = (hb.max.x - hb.min.x) * 0.55;
    head.add(mesh(new THREE.CylinderGeometry(r, r * 0.95, 0.11, 22), mat('#f4f1ea', { tex: 'cloth' }), 0, hb.max.y - 0.02, 0));
    upper.add(mesh(new THREE.BoxGeometry(0.24, 0.26, 0.02), mat('#2c5aa0', { tex: 'cloth' }), 0, (X.waist ? X.waist[0] : 1.2) + 0.17, 0.17));
  } else if (fem) {
    head.add(part('hair', hairM));
    head.add(part('veil', mat(capC, { tex: 'cloth', side: THREE.DoubleSide })));
  } else if (child && !look.head) {
    head.add(part('hair', hairM));
  } else {
    head.add(part('hair', hairM));
    head.add(part('hood', mat(capC, { tex: 'cloth', side: THREE.DoubleSide })));
    if (P('band')) head.add(part('band', mat('#4a3423', { tex: 'cloth' })));
  }
  const sc = look.scale || 1;
  g.scale.setScalar(sc);
  g.userData.height = (hp[1] + 0.27) * sc;
  g.userData.rig = { robe: robeM, upper, armL: arms[0], armR: arms[1], head };
  return g;
}

// ───────── Хора от моделите в Blender: истинско лице, ръце, стъпала, дрехи ─────────
const bm = (name, m, cast = true) => { const o = new THREE.Mesh(GEO[name], m); o.castShadow = cast; o.receiveShadow = true; return o; };
function makePersonHQ(look = {}) {
  const g = new THREE.Group();
  const kind = look.kind || 'man';
  const fem = kind === 'woman', child = kind === 'child';
  const skin = mat(look.skin || SKIN[0], { tex: 'skin', roughness: 0.62 });
  const robeC = look.robe || '#8a6a45', robe2C = look.robe2 || look.robe || '#6d5234';
  const robe = mat(robeC, { tex: 'cloth', side: THREE.DoubleSide, roughness: 0.95 });
  const robe2 = mat(robe2C, { tex: 'cloth', side: THREE.DoubleSide, roughness: 0.95 });
  const dark = c => { const x = new THREE.Color(c); x.multiplyScalar(0.55); return '#' + x.getHexString(); };
  const hairC = look.hair || (look.old ? '#cfc8bb' : child ? '#3a2616' : '#2b1d12');
  const hairM = mat(hairC, { tex: '', roughness: 1 });
  // долната дреха
  const robeM = bm('robe', robe); g.add(robeM);
  if (!fem && kind !== 'soldier' && !look.plain) for (const sx of [-0.085, 0.085]) { const st = mesh(new THREE.BoxGeometry(0.03, 1.12, 0.008), mat(look.stripe || dark(robeC), { tex: 'cloth' }), sx, 0.6, 0.27); st.rotation.x = -0.13; robeM.add(st); }
  // стъпала и сандали
  for (const sx of [-0.1, 0.1]) { const f = bm('foot', skin); f.position.set(sx, 0, 0.12); g.add(f); const sd = bm('sandal', mat('#4a3020', { tex: 'wood' })); sd.position.set(sx, 0, 0.12); g.add(sd); }
  const upper = new THREE.Group(); g.add(upper);
  upper.add(bm(fem ? 'torso_f' : 'torso_m', robe2));
  const belt = mesh(new THREE.TorusGeometry(0.235, 0.028, 6, 28), mat(look.belt || '#5a3b1f', { tex: 'wood' }), 0, 1.17, 0); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.78, 1); upper.add(belt);
  // плащ през рамото
  if ((kind === 'man' || kind === 'priest') && !look.noMantle) {
    const mg = new THREE.CylinderGeometry(0.27, 0.32, 0.72, 24, 1, true, -0.4, Math.PI * 1.25);
    const m = mesh(mg, mat(look.mantle || dark(robe2C), { tex: 'cloth', side: THREE.DoubleSide }), 0, 1.25, 0);
    m.rotation.set(0.12, Math.PI * 0.75, 0.32); upper.add(m);
  }
  // ръце: ръкав, китка, длан с пръсти
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.29, 1.51, 0);
    sh.add(bm('sleeve', robe2));
    sh.add(mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.12, 12), skin, 0, -0.6, 0.005));
    const hand = bm('hand', skin); hand.position.set(0, -0.62, 0.01); hand.scale.set(sx, 1, 1); sh.add(hand);
    sh.rotation.z = sx * 0.1; sh.userData.hand = hand;
    upper.add(sh); arms.push(sh);
  }
  // глава: шия, лице, очи, вежди, коса, брада
  const head = new THREE.Group(); head.position.set(0, 1.6, 0); upper.add(head);
  const hk = fem ? 'f' : child ? 'c' : (look.old && GEO.head_o) ? 'o' : 'm';
  head.add(bm('head_' + hk, skin));
  head.add(bm('eyes_' + hk + '_white', mat('#efe9df', { roughness: 0.3 }), false));
  head.add(bm('eyes_' + hk + '_iris', mat(look.eyes || '#2a1a0e', { roughness: 0.2 }), false));
  head.add(bm('eyes_' + hk + '_brows', hairM, false));
  if (look.beard && !fem && !child) {
    head.add(bm(look.old ? 'beard_old' : 'beard', hairM));
    head.add(bm(look.old && GEO.mustache_old ? 'mustache_old' : 'mustache', hairM, false));
  }
  const capC = look.head || (fem ? '#c9b48a' : '#e9dfc8');
  if (kind === 'soldier') {
    head.add(bm('hair_m', hairM));
    const hel = mesh(new THREE.SphereGeometry(0.108, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#b8893a', { roughness: 0.35, metalness: 0.65 }), 0, 0.2, 0.005); hel.scale.set(1, 1, 1.15); head.add(hel);
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.08, 0.22), mat('#9c2f22'), 0, 0.34, 0));
    upper.add(mesh(new THREE.CylinderGeometry(0.265, 0.24, 0.42, 18), mat('#8a7a5a', { roughness: 0.45, metalness: 0.55 }), 0, 1.38, 0));
    upper.add(mesh(new THREE.BoxGeometry(0.08, 0.9, 0.6), mat('#9c2f22', { tex: 'cloth' }), 0.45, 1.0, 0.1));
    upper.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.1, 6), mat('#5a3b1f', { tex: 'wood' }), -0.42, 1.05, 0.1));
    upper.add(mesh(new THREE.ConeGeometry(0.04, 0.18, 6), mat('#9aa0a6', { roughness: 0.3, metalness: 0.8 }), -0.42, 2.18, 0.1));
  } else if (kind === 'priest') {
    head.add(bm('hair_m', hairM));
    head.add(mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.11, 22), mat('#f4f1ea', { tex: 'cloth' }), 0, 0.29, 0.0));
    upper.add(mesh(new THREE.BoxGeometry(0.28, 0.3, 0.03), mat('#2c5aa0', { tex: 'cloth' }), 0, 1.36, 0.21));
  } else if (fem) {
    head.add(bm('hair_f', hairM));
    head.add(bm('veil_f', mat(capC, { tex: 'cloth', side: THREE.DoubleSide })));
  } else if (child && !look.head) {
    head.add(bm('hair_c', hairM));
  } else {
    head.add(bm(child ? 'hair_c' : 'hair_m', hairM));
    head.add(bm('hood_m', mat(capC, { tex: 'cloth', side: THREE.DoubleSide })));
    if (!child) head.add(bm('band', mat('#4a3423', { tex: 'cloth' })));
  }
  const sc = child ? 0.68 : (look.scale || 1);
  g.scale.setScalar(sc);
  g.userData.height = 2.0 * sc;
  g.userData.rig = { robe: robeM, upper, armL: arms[0], armR: arms[1], head };
  return g;
}

// Камък от Blender (неравен, с пукнатини); иначе прост многостен
const rockCache = new Map();
export function rockGeo(s = 1, i = 0) {
  if (!GEO.rock0) return new THREE.DodecahedronGeometry(s, 0);
  const k = 'r' + (i & 3) + ':' + s.toFixed(2);
  if (!rockCache.has(k)) { const g = GEO['rock' + (i & 3)].clone(); g.scale(s * 0.85, s * 0.85, s * 0.85); rockCache.set(k, g); }
  return rockCache.get(k);
}

export function makeCamel() {
  const g = new THREE.Group();
  const c = mat('#b98d55'), d = mat('#8b6438');
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.7, 1.7), c, 0, 1.55, 0));
  g.add(mesh(new THREE.SphereGeometry(0.42, 8, 6), c, 0, 2.0, 0.05));
  const neck = mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.0, 6), c, 0, 2.0, -1.0);
  neck.rotation.x = -0.6; g.add(neck);
  g.add(mesh(new THREE.BoxGeometry(0.26, 0.26, 0.55), c, 0, 2.4, -1.4));
  for (const [x, z] of [[-0.25, -0.65], [0.25, -0.65], [-0.25, 0.65], [0.25, 0.65]]) g.add(mesh(new THREE.CylinderGeometry(0.07, 0.06, 1.25, 5), d, x, 0.62, z));
  // товар
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.4, 0.5), mat('#7a4a7e'), 0, 1.75, 0.55));
  return g;
}

export function makePalm(h = 6) {
  if (GEO.palm_trunk) { const g = new THREE.Group(); const t = new THREE.Mesh(GEO.palm_trunk, mat('#7d6248', { tex: 'wood' })); t.castShadow = true; g.add(t); const f = new THREE.Mesh(GEO.palm_fronds, mat('#56803a', { side: THREE.DoubleSide, roughness: 0.8 })); f.castShadow = true; g.add(f); g.scale.setScalar(h / 6); g.rotation.y = Math.random() * 6.28; return g; }
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.14, 0.24, h, 6), mat('#8b6a45'), 0, h / 2, 0);
  g.add(trunk);
  const leaf = mat('#5f8a3a');
  for (let i = 0; i < 7; i++) {
    const l = mesh(new THREE.BoxGeometry(0.35, 0.05, 2.4), leaf, 0, h, 0);
    l.geometry.translate(0, 0, 1.1);
    l.rotation.y = i / 7 * Math.PI * 2;
    l.rotation.x = 0.45;
    g.add(l);
  }
  return g;
}

export function makeOlive(s = 1) {
  if (GEO.olive_trunk) { const g = new THREE.Group(); const t = new THREE.Mesh(GEO.olive_trunk, mat('#6b5a48', { tex: 'wood' })); t.castShadow = true; g.add(t); const l = new THREE.Mesh(GEO.olive_leaves, mat('#7a8c58', { flatShading: true, roughness: 0.85 })); l.castShadow = true; l.receiveShadow = true; g.add(l); g.scale.setScalar(s); g.rotation.y = Math.random() * 6.28; return g; }
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.25, 1.6, 6), mat('#6b5541'), 0, 0.8, 0));
  const lm = mat('#7d8f5a');
  for (const [x, y, z, r] of [[0, 2.0, 0, 1.0], [0.6, 1.8, 0.2, 0.7], [-0.5, 1.9, -0.3, 0.75]]) g.add(mesh(new THREE.IcosahedronGeometry(r, 0), lm, x, y, z));
  g.scale.setScalar(s);
  return g;
}

export function makeScroll() {
  const g = new THREE.Group();
  const p = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 10), mat('#f3e6c8', { emissive: '#7a5a10', emissiveIntensity: 0.6 }), 0, 0, 0);
  p.rotation.z = Math.PI / 2;
  g.add(p);
  for (const s of [-1, 1]) {
    const k = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 6), mat('#7d5527'), s * 0.31, 0, 0);
    k.rotation.z = Math.PI / 2; g.add(k);
  }

  return g;
}

// златен знак над хора, които имат какво ново да кажат
export function makeMarker(color = '#ffd04a') {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color });
  const a = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), m);
  a.scale.set(1, 1.6, 1);
  g.add(a);
  return g;
}

// табелка с текст (име над главата)
export function makeLabel(text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '600 44px Lora, Georgia, serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 40;
  c.width = w; c.height = 70;
  ctx.font = font;
  ctx.fillStyle = 'rgba(11,15,38,0.75)';
  ctx.beginPath(); ctx.roundRect(0, 0, w, 70, 30); ctx.fill();
  ctx.fillStyle = '#f3e6c8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, 37);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(w / 70 * 0.32, 0.32, 1);
  sp.renderOrder = 10;
  return sp;
}

export function makeSheep() {
  const g = new THREE.Group();
  const w = mat('#efe9dc'), d = mat('#3a2e26');
  g.add(mesh(new THREE.IcosahedronGeometry(0.45, 0), w, 0, 0.62, 0));
  g.children[0].scale.set(0.9, 0.8, 1.25);
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.26, 0.3), d, 0, 0.78, 0.55));
  for (const [x, z] of [[-0.18, -0.3], [0.18, -0.3], [-0.18, 0.3], [0.18, 0.3]]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 4), d, x, 0.2, z));
  return g;
}

// Малки предмети за задачите в града.
export function makeItem(kind) {
  const g = new THREE.Group();
  if (kind === 'jar' && GEO.jar) {
    g.add(new THREE.Mesh(GEO.jar, mat('#b0683a', { tex: 'stone', roughness: 0.85 })));
  } else if (kind === 'jar') {
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.7, 8), mat('#b0683a'), 0, 0.35, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.16, 8), mat('#9a5a30'), 0, 0.76, 0));
  } else if (kind === 'oil') {
    g.add(mesh(new THREE.SphereGeometry(0.2, 8, 6), mat('#8a5a2b'), 0, 0.2, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.18, 6), mat('#6b4520'), 0, 0.45, 0));
  } else if (kind === 'bread') {
    g.add(mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.25, 10), mat('#a07a45'), 0, 0.13, 0));
    for (let i = 0; i < 3; i++) { const b = mesh(new THREE.SphereGeometry(0.17, 8, 5), mat('#d9a45a'), (i - 1) * 0.2, 0.3, 0); b.scale.y = 0.5; g.add(b); }
  } else if (kind === 'chisel') {
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.35), mat('#9aa0a6'), 0, 0.05, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), mat('#6b4a2b'), 0, 0.05, 0.25)).children;
    g.children[1].rotation.x = Math.PI / 2;
  } else if (kind === 'dove') {
    const b = mesh(new THREE.SphereGeometry(0.15, 8, 6), mat('#f2f0ea'), 0, 0.2, 0); b.scale.z = 1.5; g.add(b);
    g.add(mesh(new THREE.SphereGeometry(0.08, 6, 5), mat('#f2f0ea'), 0, 0.3, 0.2));
    g.add(mesh(new THREE.ConeGeometry(0.025, 0.06, 4), mat('#d9a45a'), 0, 0.3, 0.3)).children;
    g.children[2].rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const wng = mesh(new THREE.BoxGeometry(0.3, 0.02, 0.18), mat('#e4e0d6'), s * 0.15, 0.25, 0); g.add(wng); g.userData.wings = (g.userData.wings || []).concat(wng); }
  } else if (kind === 'sheep') {
    g.add(makeSheep());
  } else if (kind === 'basket' && GEO.basket) {
    g.add(new THREE.Mesh(GEO.basket, mat('#a8864e', { tex: 'wood' })));
  } else if (kind === 'sack') {
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.6, 8), mat('#cbb287'), 0, 0.3, 0));
  }
  if (kind === 'none') return g;
  // малък светъл знак, за да се вижда отдалеч
  const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  sp.position.y = kind === 'sheep' ? 1.4 : 1.0; sp.userData.spark = true; g.add(sp);
  return g;
}

// ── За Рождество и живота на Исус ──
export function makeDonkey() {
  const g = new THREE.Group();
  const c = mat('#8a8278'), d = mat('#5e574f'), l = mat('#d9d3c8');
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.5, 1.1), c, 0, 0.95, 0));
  const neck = mesh(new THREE.BoxGeometry(0.22, 0.6, 0.25), c, 0, 1.3, -0.55); neck.rotation.x = 0.5; g.add(neck);
  g.add(mesh(new THREE.BoxGeometry(0.24, 0.26, 0.5), c, 0, 1.55, -0.85));
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.18, 0.16), l, 0, 1.5, -1.12));
  for (const s of [-1, 1]) { const e = mesh(new THREE.BoxGeometry(0.06, 0.32, 0.1), d, s * 0.08, 1.82, -0.75); e.rotation.z = s * 0.25; g.add(e); }
  for (const [x, z] of [[-0.17, -0.4], [0.17, -0.4], [-0.17, 0.4], [0.17, 0.4]]) g.add(mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.75, 5), d, x, 0.37, z));
  g.add(mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), d, 0, 0.85, 0.57));
  return g;
}

export function makeOx() {
  const g = new THREE.Group();
  const c = mat('#7a5a3a'), d = mat('#4a3423'), h = mat('#e6dcc6');
  g.add(mesh(new THREE.BoxGeometry(0.8, 0.75, 1.6), c, 0, 1.05, 0));
  g.add(mesh(new THREE.BoxGeometry(0.42, 0.42, 0.55), c, 0, 1.15, -0.98));
  for (const s of [-1, 1]) { const hr = mesh(new THREE.ConeGeometry(0.05, 0.35, 5), h, s * 0.27, 1.42, -1.0); hr.rotation.z = -s * 1.0; g.add(hr); }
  for (const [x, z] of [[-0.28, -0.6], [0.28, -0.6], [-0.28, 0.6], [0.28, 0.6]]) g.add(mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.7, 5), d, x, 0.35, z));
  return g;
}

// бебе, повито в пелени
export function makeBaby() {
  const g = new THREE.Group();
  const b = mesh(new THREE.CapsuleGeometry(0.11, 0.32, 3, 8), mat('#f4efe2'), 0, 0, 0);
  b.rotation.z = Math.PI / 2; g.add(b);
  g.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(SKIN[0]), -0.28, 0.03, 0));
  return g;
}

// ясли: дървено корито за храна на животните, със слама
export function makeManger() {
  const g = new THREE.Group();
  const w = mat('#7a5232'), straw = mat('#d9b45a');
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.08, 0.6), w, 0, 0.45, 0));
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(1.2, 0.3, 0.05), w, 0, 0.6, s * 0.3); side.rotation.x = s * 0.35; g.add(side);
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), w, s * 0.55, 0.3, -0.2));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), w, s * 0.55, 0.3, 0.2));
  }
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.12, 0.55), straw, 0, 0.55, 0));
  return g;
}

// ангел: светла фигура
export function makeAngel() {
  const g = makePerson({ kind: 'man', robe: '#fffdf4', robe2: '#fff8e0', head: '#fffdf4', skin: '#f3e0c8' });
  const glow = mat('#fff6d8', { emissive: '#fff0c0', emissiveIntensity: 0.9 });
  g.traverse(o => { if (o.isMesh && (o.material.color.getHexString().startsWith('fff'))) o.material = glow; });
  const wing = mat('#ffffff', { emissive: '#fff6d8', emissiveIntensity: 0.7, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.7, 4, 1, true), wing);
    w.position.set(s * 0.45, 1.35, -0.25); w.rotation.set(-0.25, 0, s * -0.55); g.add(w);
  }
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0.12, depthWrite: false }));
  halo.position.y = 1.2; g.add(halo);
  return g;
}

// светеща точка/звезда (спрайт с мек ореол)
export function makeGlow(color = '#fff4c8', size = 6) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, color); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sp.scale.set(size, size, 1);
  return sp;
}
