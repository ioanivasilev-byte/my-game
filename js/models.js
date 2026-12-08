// Low-poly модели, построени с код: хора, камили, дървета, свитъци.
import * as THREE from 'three';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts }));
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
  const g = new THREE.Group();
  const kind = look.kind || 'man';
  const skin = mat(look.skin || SKIN[0]);
  const robe = mat(look.robe || '#8a6a45');
  const robe2 = mat(look.robe2 || look.robe || '#6d5234');

  // дреха (долната част): центърът е долу, за да може да се „сгъва“ при коленичене
  const rg = new THREE.CylinderGeometry(0.24, 0.4, 1.2, 9); rg.translate(0, 0.6, 0);
  const robeM = mesh(rg, robe, 0, 0, 0);
  g.add(robeM);
  const upper = new THREE.Group(); g.add(upper);
  // торс и рамене
  upper.add(mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.38, 9), robe2, 0, 1.38, 0));
  upper.add(mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 9), mat(look.belt || '#5a3b1f'), 0, 1.18, 0));
  // ръце: въртят се от рамото
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.3, 1.52, 0);
    const ag = new THREE.CylinderGeometry(0.07, 0.09, 0.62, 6); ag.translate(0, -0.31, 0);
    sh.add(mesh(ag, robe2, 0, 0, 0));
    const hand = mesh(new THREE.SphereGeometry(0.065, 6, 5), skin, 0, -0.63, 0.02); sh.add(hand);
    sh.rotation.z = s * 0.12;
    sh.userData.hand = hand;
    upper.add(sh); arms.push(sh);
  }
  // глава: върти се от шията
  const head = new THREE.Group(); head.position.set(0, 1.6, 0); upper.add(head);
  const H = (o, y) => { o.position.y -= 1.6; head.add(o); return o; };
  H(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 6), skin, 0, 1.6, 0));
  H(mesh(new THREE.SphereGeometry(0.16, 10, 8), skin, 0, 1.76, 0));
  const eye = mat('#1d140c');
  for (const s of [-1, 1]) H(mesh(new THREE.SphereGeometry(0.022, 5, 4), eye, s * 0.055, 1.79, 0.145, false));
  if (look.beard) {
    const b = H(mesh(new THREE.ConeGeometry(0.11, 0.2, 6), mat(look.old ? '#d8d2c6' : '#3b2a1c'), 0, 1.62, 0.09));
    b.rotation.x = Math.PI;
  }
  if (look.hair) H(mesh(new THREE.SphereGeometry(0.168, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(look.hair), 0, 1.78, -0.02));
  if (kind === 'soldier') {
    H(mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#b8893a', { flatShading: false }), 0, 1.8, 0));
    H(mesh(new THREE.BoxGeometry(0.05, 0.12, 0.34), mat('#9c2f22'), 0, 2.0, 0));
    upper.add(mesh(new THREE.BoxGeometry(0.08, 0.9, 0.6), mat('#9c2f22'), 0.45, 1.0, 0.1));
    upper.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.1, 5), mat('#5a3b1f'), -0.42, 1.05, 0.1));
    upper.add(mesh(new THREE.ConeGeometry(0.04, 0.18, 5), mat('#9aa0a6'), -0.42, 2.18, 0.1));
  } else if (kind === 'priest') {
    H(mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.16, 10), mat('#f4f1ea'), 0, 1.93, 0));
    upper.add(mesh(new THREE.BoxGeometry(0.3, 0.32, 0.03), mat('#2c5aa0'), 0, 1.35, 0.25));
  } else if (kind !== 'child' || look.head) {
    const hc = mat(look.head || (kind === 'woman' ? '#c9b48a' : '#e9dfc8'));
    H(mesh(new THREE.SphereGeometry(0.19, 10, 6, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.6), hc, 0, 1.78, -0.01));
    hc.side = THREE.DoubleSide;
    upper.add(mesh(new THREE.CylinderGeometry(0.19, kind === 'woman' ? 0.33 : 0.27, kind === 'woman' ? 0.55 : 0.32, 9, 1, true, Math.PI * 0.25, Math.PI * 1.5), hc, 0, kind === 'woman' ? 1.52 : 1.64, -0.02));
    if (kind !== 'woman') {
      const band = H(mesh(new THREE.TorusGeometry(0.17, 0.025, 4, 12), mat('#4a3423'), 0, 1.86, 0));
      band.rotation.x = Math.PI / 2;
    }
  } else if (!look.hair) {
    H(mesh(new THREE.SphereGeometry(0.17, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#2b1d12'), 0, 1.78, -0.015));
  }
  const s = kind === 'child' ? 0.68 : (look.scale || 1);
  g.scale.setScalar(s);
  g.userData.height = 2.0 * s;
  g.userData.rig = { robe: robeM, upper, armL: arms[0], armR: arms[1], head };
  return g;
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
  if (kind === 'jar') {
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
