// Истинските места в 3D, построени по една снимка от сайта на всяко. Координатите са в метри и са измерени по снимката: фотографът стои в x=0, z=0 и гледа към -z.
import { T, P, V, M, rng, sin, cos, PI, TAU, solid, satin, metal, leafy, glass, lit, canvasTex, brick, planks, stucco, std, rep, file, Place, surf, curtain, swag, merge, bunch, roses, PAL, whiteChair, dot } from './rooms-kit.js';

/* ---------- Шато Копса: зала с огнище ---------- */
function copsa() {
  const p = new Place(), b = p.b, X = 4.95, Z0 = -12.2, Z1 = 5.2, H = 3.62, r = rng(3);
  const br = std({ map: rep(brick, .5), color: '#dcc6b8', roughness: .92, bumpMap: rep(brick, .5), bumpScale: 1.2 }), wh = std({ color: '#f1efec', bumpMap: rep(stucco, 1.2), bumpScale: 3, roughness: .9 });
  p.floor(X * 2, Z1 - Z0, 0, (Z0 + Z1) / 2, std({ map: rep(planks(['#7a4f2c', '#8a5b34', '#6a4224', '#946640'], 7, .6), .55, .4), roughness: .42 }));
  const bt = rep(planks(['#94663f', '#7e512f', '#a4764c', '#6d4526'], 3, .12, 5), 1.4, .3); bt.rotation = PI / 2; const beam = std({ map: bt, roughness: .75 }), board = std({ map: rep(planks(['#80522e', '#704423', '#8c5c36'], 8, .7, 7), .7, .5), roughness: .8 });
  // таван: дъски, напречни греди и две надлъжни върху колоните
  const c = p.mesh(new T.PlaneGeometry(X * 2, Z1 - Z0).rotateX(PI / 2), board, false, p.roof); c.position.set(0, H, (Z0 + Z1) / 2); c.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 17 : 10); });
  for (let z = Z0 + .4; z < Z1; z += .68) p.box(X * 2, .22, .2 + r() * .05, 0, H - .13, z, beam, { cast: false, to: p.roof, ry: (r() - .5) * .012 });
  for (const s of [-1, 1]) p.box(.3, .3, Z1 - Z0, s * 1.83, H - .38, (Z0 + Z1) / 2, beam, { cast: false, to: p.roof });
  for (const z of [-2.06, -6, -9.6, 1.1, 4.4]) for (const s of [-1, 1]) {
    p.box(.5, 2.72, .5, s * 1.83, 1.36, z, wh); p.box(.76, .13, .76, s * 1.83, 2.76, z, wh); p.box(1, .14, 1, s * 1.83, 2.9, z, wh); p.box(1.16, .12, 1.16, s * 1.83, 3.03, z, wh); p.box(.55, .12, .55, s * 1.83, .06, z, beam); p.blob(s * 1.83, z, 1.3);
  }
  // стени с прозорци: отворът е светла плоскост, перата са пред него
  p.wall(-X, Z1, -X, Z0, 0, H, br); p.wall(X, Z0, X, Z1, 0, H, br); p.wall(-X, Z0, X, Z0, 0, H, br); p.wall(X, Z1, -X, Z1, 0, H, br);
  const win = lit('#f4f8ff', 1.25), sheer = '#fbfaf6', cream = '#e9dcc0';
  const window_ = (x, z, ry, w = 1.7) => { const m = M(x, 0, z, ry), g = new P.Builder(); const pl = new T.Mesh(new T.PlaneGeometry(w, 2.3), win); pl.applyMatrix4(m.clone().multiply(M(0, 1.45, .03))); p.g.add(pl);
    for (const q of [-w / 2, 0, w / 2]) g.box(.06, 2.3, .06, q, 1.45, .05, '#e8e4dc'); g.rod([-w / 2 - .5, 2.72, .14], [w / 2 + .5, 2.72, .14], .016, '#3a2c22');
    for (const s of [-1, 1]) { curtain(g, [s * (w / 2 + .42), .16], [s * .12, .16], .04, 2.7, cream, 6, .035, .62, .6); } merge(b, g.geo(), m); };
  window_(0, Z0, 0, 1.9); window_(-3.3, Z0, 0, 1); window_(3.3, Z0, 0, 1);
  for (const z of [-5.6, -10.6, -1.2, 2.8]) { window_(-X, z, PI / 2); window_(X, z, -PI / 2); }
  // тухлени издатини
  for (const s of [-1, 1]) { p.box(1.3, H, .7, s * (X - .65), H / 2, -8.2, br); p.box(.55, H, .9, s * 1.95, H / 2, Z0 + .45, br); }
  // картини
  const art = (x, y, z, w, h, c1, c2, seed) => { const q = rng(seed); b.box(w + .09, h + .09, .04, x, y, z, '#c2a15c'); p.box(w, h, .05, x, y, z + .005, std({ map: rep(canvasTex(256, 192, (k, W, HH) => { k.fillStyle = c1; k.fillRect(0, 0, W, HH); for (let i = 0; i < 40; i++) { k.strokeStyle = c2; k.globalAlpha = .2 + q() * .5; k.lineWidth = 2 + q() * 9; k.beginPath(); k.arc(q() * W, q() * HH, 10 + q() * 46, q() * 6, q() * 6 + 2); k.stroke(); } }), 1 / w, 1 / h) }), { cast: false }); };
  art(-4.25, 1.85, -7.82, 1.05, .6, '#cbb68c', '#7a5f3a', 1); art(-3.05, 2, Z0 + .04, .4, .7, '#d8a03a', '#7a4a1e', 2); art(2.95, 1.95, -7.83, .5, .72, '#c9432e', '#e9b23c', 3);
  // радиатор, климатик, стар бюфет
  for (let i = 0; i < 12; i++) b.box(.065, .55, .1, -4.75 + i * .08, .42, -7.76, '#f2f0ec');
  b.box(.55, 1.75, .34, 3.75, .88, -7.62, '#efeeec'); for (let i = 0; i < 7; i++) b.box(.42, .015, .02, 3.75, 1.5 + i * .03, -7.44, '#8d9296');
  b.box(.6, .9, 1.25, 4.55, .45, -6.95, '#8c5a2c'); b.box(.4, .85, 1.15, 4.66, 1.45, -6.95, '#94622f'); b.box(.02, .6, .42, 4.45, 1.48, -7.22, '#3c2c20'); b.box(.02, .6, .42, 4.45, 1.48, -6.68, '#3c2c20'); b.box(.66, .06, 1.34, 4.55, .92, -6.95, '#a87238');
  // огнище: каменна чаша, меден похлупак и комин
  const fire = new P.Builder(); fire.lathe([[0, 1.62], [.19, 1.6], [.21, 1.45], [.78, .84], [.8, .8]], '#4a2c1f', null, 40); fire.cyl(.19, .19, 2.1, 0, 2.6, 0, '#5b372a', 28); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; fire.rod([sin(a) * .22, 1.46, cos(a) * .22], [sin(a) * .79, .83, cos(a) * .79], .009, '#6d4636', 4); }
  p.mesh(fire.geo(), metal).position.set(0, 0, -7.1);
  const st = new P.Builder(); st.lathe([[0, 0], [.38, 0], [.42, .1], [.4, .16], [.62, .2], [.78, .36], [.8, .52], [.62, .53], [.58, .42], [0, .4]], '#aaa59b', null, 40); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; st.box(.17, .13, .06, sin(a) * .765, .43, cos(a) * .765, i % 3 ? '#b8b3a8' : '#98938a', a); st.box(.16, .1, .06, sin(a + .12) * .68, .29, cos(a + .12) * .68, i % 2 ? '#a5a096' : '#bab5aa', a + .12); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; st.rod([sin(a) * .3, .45, cos(a) * .3], [sin(a) * .04, .74, cos(a) * .04], .035, '#4e3524', 6); } merge(b, st.geo(), M(0, 0, -7.1)); p.blob(0, -7.1, 2.4);
  p.points([[0, .6, -7.1], [.08, .68, -7.05]], '#ff8a3a', .7);
  // кован прибор за огнището
  for (const x of [.98, 1.05, 1.12]) b.rod([x, .1, -7.1], [x, 1.15, -7.1], .012, '#1f1a18', 5); b.cyl(.15, .15, .03, 1.05, .1, -7.1, '#1f1a18', 14);
  // килим
  const rug = canvasTex(768, 1024, (x, w, h) => { const q = rng(6); x.fillStyle = '#241d26'; x.fillRect(0, 0, w, h); const bd = [['#8d7a64', 18], ['#33283a', 30], ['#a08a70', 66], ['#3b2630', 76], ['#6d2f2c', 112], ['#231c28', 122]]; for (const [c, m] of bd) { x.fillStyle = c; x.fillRect(m, m, w - 2 * m, h - 2 * m); }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 170; k++) { const t = k / 170; x.fillStyle = ['#7c3a34', '#c9b593', '#46566a'][k % 3]; for (const [a, c] of [[t * w, 86 + (k % 2) * 12], [t * w, h - 98 - (k % 2) * 12], [86 + (k % 2) * 12, t * h], [w - 98 - (k % 2) * 12, t * h]]) x.fillRect(a, c, 7, 7); }
    const s = 58; for (let j = 0; j * s / 2 < h - 260; j++) for (let i = 0; i * s < w - 260; i++) { const cx = 144 + i * s + (j % 2) * s / 2, cy = 144 + j * s / 2; for (const [c, k] of [['#8f7a62', 25], ['#4d2527', 20], ['#a8916f', 11], ['#26333f', 6]]) { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy - k); x.lineTo(cx + k, cy); x.lineTo(cx, cy + k); x.lineTo(cx - k, cy); x.fill(); } }
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${q() < .5 ? '0,0,0' : '255,240,220'},.09)`; x.fillRect(q() * w, q() * h, 3, 3); } });
  const rg = (w, d, x, z) => { const m = p.mesh(new T.BoxGeometry(w, .016, d), [0, 0, 1, 0, 0, 0].map((k) => k ? std({ map: rug, roughness: 1 }) : std({ color: '#4a3a34' })), false); m.position.set(x, .009, z); };
  rg(2.1, 2.85, 0, -4.55); rg(2.4, 1.7, 0, -9.2); rg(2.3, 2.6, -3.35, -5.6); rg(2.3, 2.6, 3.35, -5.6);
  // кадифени кресла
  const ch = (() => { const q = new P.Builder(), v = '#5a6a6c', d = '#414f52'; q.box(.54, .14, .5, 0, .43, .02, v); q.add(surf((u, t) => { const a = PI * (1.02 * (u - .5) * 1.25), R = .3 + .02 * t; return [sin(a) * R * 1.02, .36 + t * (.34 + .12 * cos(a)), -cos(a) * R + .06]; }, 24, 6), v); q.add(surf((u, t) => { const a = PI * (1.02 * (u - .5) * 1.25), R = .245; return [sin(a) * R, .46 + t * (.24 + .12 * cos(a)), -cos(a) * R + .06]; }, 24, 5), d);
    q.tube(Array.from({ length: 13 }, (_, i) => { const a = PI * (i / 12 - .5) * 1.275; return [sin(a) * .285, .705 + .12 * cos(a), -cos(a) * .285 + .06]; }), .036, v, 26, 7); for (const [x, z] of [[-.22, .21], [.22, .21], [-.2, -.2], [.2, -.2]]) q.rod([x * 1.08, 0, z * 1.1], [x, .37, z], .016, '#6b3a20', 7, .026);
    q.add(new T.TorusGeometry(.036, .007, 6, 18), '#c8a052', M(0, .62, -.29)); return q.geo(); })(), chairs = [];
  const seat = (x, z, ry) => { chairs.push([x, 0, z, ry]); p.blob(x, z, .95); };
  seat(-1.24, -5.35, 1.25); seat(1.2, -5.35, -1.25);
  const table = P.cloth('long', 4, 1.75, '#f3f1ee'), set = P.setting('#f7f5f0'), gl = P.glasses(), sets = [], T4 = [];
  for (const s of [-1, 1]) for (const z of [-5.5, -9.9, -.9]) { T4.push([s * 3.3, 0, z, PI / 2]); p.blob(s * 3.3, z, 3);
    for (const x of [-.45, .45]) for (const k of [-1, 1]) { sets.push([s * 3.3 + x, 0, z + k * .55, k > 0 ? PI : 0]); seat(s * 3.3 + x * 1.1, z + k * .92, k > 0 ? PI : 0); }
    bunch(b, { c: ['#f2cf3c', '#ffffff', '#f7e68c'], leaf: '#58783a' }, s * 3.3, .9, z, .1); b.cyl(.04, .05, .12, s * 3.3, .84, z, '#f4f4f0', 12); }
  seat(-1.0, -10.6, 2.6); seat(1, -10.6, -2.6);
  p.inst(table, solid, T4); p.inst(ch, satin, chairs); p.inst(set, solid, sets.map((a) => [a[0], 0, a[2], a[3]]), false); p.inst(gl, glass, sets, false);
  b.box(1.7, 1.05, .6, 0, .52, 4.7, '#4a2f1d'); b.box(1.8, .05, .7, 0, 1.07, 4.7, '#6b4529'); b.box(1.1, .07, .4, 0, 1.13, 4.7, '#1b1b20'); for (const k of [-1, 1]) { b.rod([k * 1.25, 0, 4.8], [k * 1.25, 1.4, 4.8], .02, '#26262b'); b.box(.3, .5, .28, k * 1.25, 1.6, 4.8, '#1a1a1f'); }
  // двете тъмни маси пред фотографа
  const dk = std({ map: rep(planks(['#3a2416', '#2f1c11', '#452b1a'], 4, .5, 8), 1, .6), roughness: .8 }); for (const s of [-1, 1]) { p.box(1.6, .06, 1, s * 1.85, .73, -1.42, dk); for (const x of [-.7, .7]) p.box(.09, .7, .7, s * 1.85 + x, .35, -1.42, dk); }
  // полилей от стъклени халки
  const cg = new P.Builder(), sp = []; [[.47, 0, 34, .3], [.4, -.1, 30, .3], [.31, -.2, 24, .28], [.2, -.32, 16, .26], [.09, -.44, 8, .22]].forEach(([R, y, n, l]) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + R; for (let k = 0; k < 3; k++) cg.add(new T.TorusGeometry(.032, .009, 5, 10), k % 2 ? '#ffffff' : '#dfe6ea', M(sin(a) * R, y - k * l / 4, cos(a) * R, a + k * 1.2, [1, 1.35, 1])); } sp.push([0, y, 0]); });
  const cgeo = cg.geo(), cm = std({ vertexColors: true, roughness: .08, metalness: .15, transparent: true, opacity: .85, side: T.DoubleSide, emissive: '#fff1da', emissiveIntensity: .28 });
  for (const [x, z, s] of [[-.1, -4.4, 1], [3.3, -10, .6], [0, 2.4, 1]]) { const m = p.mesh(cgeo, cm, false, p.roof); m.position.set(x, 2.93, z); m.scale.setScalar(s); const w = p.mesh(new P.Builder().rod([0, 0, 0], [0, .62, 0], .01, '#b08d4a').cyl(.44, .44, .02, 0, .03, 0, '#c8ccce', 28).geo(), metal, false, p.roof); w.position.set(x, 2.93, z); }
  // прожектори по гредите
  for (const [x, z] of [[-3.9, -7], [-3.2, -7], [3.1, -7.2], [4.1, -7.2], [3.2, -3.2], [-3.2, -3.2]]) { const q = new T.Mesh(new T.CylinderGeometry(.06, .075, .16, 12), std({ color: '#cfccc6' })); q.position.set(x, 3.2, z); q.rotation.x = .5; p.roof.add(q); }
  return p.done();
}

/* ---------- Хотел Ястребец: шатра ---------- */
function tent() {
  const p = new Place(), b = p.b, r = rng(12), X0 = -19, X1 = 15, Z0 = -19.2, Z1 = 4.2, E = 3.35, R = 6.7, ZR = (Z0 + Z1) / 2, W = X1 - X0;
  const F = [.5, -.866], Q = [.866, .5], at = (x, d) => [x * Q[0] + d * F[0], x * Q[1] + d * F[1]]; // от координати на снимката към шатрата
  p.floor(W, Z1 - Z0, (X0 + X1) / 2, ZR, std({ map: rep(planks(['#a08362', '#ab8d6a', '#957856', '#b39674'], 12, .4, 3), .62, .3), roughness: .6 }));
  for (const x of [-8, 1.5, 9]) b.box(.05, .006, Z1 - Z0, x, .004, ZR, '#cfcabf');
  const skin = std({ color: '#e9dfd8', roughness: .95, emissive: '#f4e2d6', emissiveIntensity: .1 });
  const slope = (za, zb) => { const g = surf((u, v) => [X0 + W * (za < zb ? u : 1 - u), E + (R - E) * v, za + (zb - za) * v], 1, 1); g.index.array.reverse(); g.computeVertexNormals(); p.mesh(g, skin, false, p.roof); };
  slope(Z0, ZR); slope(Z1, ZR);
  // страници: тюл и пудрени колони; отсреща бели пана с розова светлина
  const glow = canvasTex(64, 256, (x, w, h) => { const g = x.createRadialGradient(32, h, 4, 32, h, h * .95); g.addColorStop(0, 'rgba(255,120,150,1)'); g.addColorStop(.35, 'rgba(255,140,165,.5)'); g.addColorStop(1, 'rgba(255,150,170,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const gm = new T.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .5 }), up = (x, z, ry, w = 2.2, h = 2.5) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), gm); m.position.set(x, h / 2 + .05, z); m.rotation.y = ry; m.renderOrder = 3; p.g.add(m); };
  const sheer = lit('#edf3f3', .93), mv = '#a98f88', mv2 = '#b59c8e', white = '#fbf6f0';
  for (const [z, ry] of [[Z0, 0], [Z1, PI]]) { const m = new T.Mesh(new T.PlaneGeometry(W, E), sheer); m.position.set((X0 + X1) / 2, E / 2, z); m.rotation.y = ry; p.g.add(m); const s = z === Z0 ? 1 : -1;
    for (let x = X0; x < X1 - .1; x += 3.4) { const g = new P.Builder(); curtain(g, [x + .45, z + s * .16], [x + 3, z + s * .16], 0, E, white, 11, .045); p.mesh(g.geo(), std({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: .74, roughness: 1 }), false); curtain(b, [x - .05, z + s * .24], [x + .5, z + s * .24], 0, E, mv, 4, .05); if (s > 0) up(x + 1.7, z + .34, 0); }
    b.box(W, .1, .12, (X0 + X1) / 2, E, z + s * .1, '#e8e2da'); }
  const pan = std({ color: '#f6f0ec', roughness: .9 }), gab = lit('#dbe6e6', .85);
  for (const [x, s] of [[X1, -1], [X0, 1]]) { p.wall(x, s < 0 ? Z0 : Z1, x, s < 0 ? Z1 : Z0, 0, 2.75, pan);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([x, 2.75, Z0, x, 2.75, Z1, x, E, Z0, x, E, Z0, x, 2.75, Z1, x, E, Z1], 3)); p.g.add(new T.Mesh(g, gab)); const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute([x, E, Z0, x, E, Z1, x, R, ZR], 3)); g2.computeVertexNormals(); const m2 = skin.clone(); m2.side = T.DoubleSide; p.mesh(g2, m2, false, p.roof);
    for (let z = Z0; z <= Z1; z += 2.6) { b.box(.05, 2.75, .03, x + s * .02, 1.37, z, '#d9d1cb'); b.box(.06, .6, .07, x + s * .02, 3.05, z, '#cfd4d2'); up(x + s * .06, z + 1.3, s < 0 ? -PI / 2 : PI / 2, 2.4, 2.6); } b.box(.1, .09, Z1 - Z0, x + s * .03, 2.75, ZR, '#dfe0dc'); }
  // платове по тавана
  const sw = new P.Builder(), hubs = []; for (let x = X0 + 3; x < X1; x += 5.6) hubs.push(x);
  hubs.forEach((x, i) => { for (const [ze, s] of [[Z0, 1], [Z1, -1]]) for (const [dx, c, w, sag] of [[-4.6, mv, 1.15, 1.05], [-1.7, white, 1.05, .8], [1.4, mv2, 1.25, 1.15], [4.4, white, .95, .85]]) swag(sw, [x, R - .4, ZR], [Math.max(X0 + .4, Math.min(X1 - .4, x + dx + r() * .8)), E - .05, ze + s * .25], sag * (.75 + r() * .3), w * .85, c);
    if (i < hubs.length - 1) { swag(sw, [x, R - .1, ZR], [hubs[i + 1], R - .1, ZR], .9, 1.1, i % 2 ? white : mv); for (const s of [-1, 1]) { swag(sw, [x + 1, E + 1.35, ZR + s * 5.6], [hubs[i + 1] + 1.2, E + 1.2, ZR + s * 6], .95, 1.05, i % 2 ? mv2 : white); swag(sw, [x + 2.4, E + 1.95, ZR + s * 3.2], [x + 5.2, E + .45, ZR + s * 8.4], .7, .8, i % 2 ? mv : mv2); } } });
  p.mesh(sw.geo(), std({ vertexColors: true, side: T.DoubleSide, roughness: .8, emissive: '#b8a096', emissiveIntensity: .06 }), false, p.roof);
  // лампички
  const pts = []; for (const ze of [Z0, Z1]) for (let x = X0 + .4; x < X1; x += 1.15) for (let t = .02; t < 1; t += .034) pts.push([x + sin(t * 5 + x) * .5, R - .3 + (E - R + .12) * t - .22 * sin(t * PI), ZR + (ze - ZR) * t]); p.points(pts, '#ffe6b8', .13, p.roof);
  const bars = new P.Builder(); for (const x of hubs) for (const s of [-1, 1]) bars.box(1.2, .03, .05, x + 2, E + 1.3, ZR + s * 7.3, '#ffffff'); p.mesh(bars.geo(), lit('#ffffff', 1.4), false, p.roof);
  // подредба по ос x = AX: младоженци, дансинг, маси от трите страни; предната дясна маса е тази от снимката
  const AX = -2, C = [0, 3.92, 7.84, 11.76], tabs = [[1.92, -3.22]];
  for (const c of C) for (const k of c ? [-1, 1] : [1]) if (c !== 3.92 || k < 0) tabs.push([AX + k * c, -3.22]);
  for (const z of [-7.3, -11.3, -15.3]) for (const c of C.slice(2)) for (const k of [-1, 1]) tabs.push([AX + k * c, z]);
  const all = tabs, chairs = [], sets = [], tall = [], N = 10, rad = 1.06;
  all.forEach(([x, z], i) => { p.blob(x, z, 3.7); for (let k = 0; k < N; k++) { const a = k / N * TAU + .07 + PI / 6 + PI / N, dx = sin(a), dz = cos(a); chairs.push([x + dx * (rad + .3), 0, z + dz * (rad + .3), a + PI]); p.blob(x + dx * (rad + .3), z + dz * (rad + .3), .8); sets.push([x + dx * (rad - .02), 0, z + dz * (rad - .02), a + PI]); }
    if ((Math.round((x - AX) / 3.92) + Math.round((z + 3.22) / 4)) % 2) tall.push([x, z]); else { bunch(b, PAL.pink, x, .86, z, .22); b.cyl(.07, .09, .12, x, .83, z, '#e8dcc8', 14); } });
  p.inst(P.cloth('round', 11, 0, '#f6efe4'), solid, all.map(([x, z]) => [x, 0, z])); p.inst(P.glasses(), glass, sets, false);
  const s1 = new P.Builder(); s1.lathe([[0, .784], [.1, .784], [.135, .797], [.138, .79]], '#fbf8f4', M(0, 0, .28), 22); s1.add(surf((u, v) => { const t = v * .52 - .2; const y = t < 0 ? .77 - Math.min(.3, -t * 1.6) + .035 : .81; return [(u - .5) * .15, y, t < 0 ? -.035 + t * .1 : t]; }, 2, 14), '#cf8f97'); for (const x of [-.18, -.2, .18]) s1.box(.012, .004, .18, x, .779, .27, '#bfc1c4'); p.inst(s1.geo(), solid, sets, false);
  const cd = new P.Builder(); // високи букети на златна стойка
  cd.box(.24, .014, .24, 0, .782, 0, '#cfa552'); for (const [x, z] of [[-.08, -.08], [.08, .08]]) cd.rod([x, .78, z], [x, 1.55, z], .008, '#cfa552', 6); cd.box(.2, .012, .2, 0, 1.55, 0, '#cfa552');
  roses(cd, PAL.pink, 0, 1.7, 0, .31, true); bunch(cd, PAL.pink, -.21, 1.66, .06, .15, true, 2); bunch(cd, PAL.pink, .22, 1.72, -.03, .14, true, 4);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .6; cd.cyl(.012, .012, .24, sin(a) * .28, .94, cos(a) * .28, '#d99aa6', 7); cd.cyl(.035, .03, .08, sin(a) * .28, .81, cos(a) * .28, '#f1ece6', 9); } p.inst(cd.geo(), solid, tall.map(([x, z], i) => [x, 0, z, i * 1.3]));
  // младоженска маса, а зад нея шестима души с лице към дансинга
  const hz = -16.9; merge(b, P.cloth('long', 6, 4.6, '#f6efe4'), M(AX, 0, hz, PI / 2)); p.blob(AX - 1.2, hz, 3.6); p.blob(AX + 1.2, hz, 3.6);
  for (let i = 0; i < 6; i++) { chairs.push([AX - 1.9 + i * .76, 0, hz - .85, 0]); p.blob(AX - 1.9 + i * .76, hz - .85, .8); }
  for (let i = -5; i <= 5; i++) bunch(b, PAL.pink, AX + i * .4, .86, hz + .4, .19 + r() * .05, false, i); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) bunch(b, PAL.pink, AX + k * (2.25 + i * .05), .74 - i * .2, hz + .5 + i * .05, .2 + r() * .05, true, i);
  // дансинг 8 на 7,6 м
  const DZ = -10.2, df = canvasTex(256, 256, (x, w) => { x.fillStyle = '#f7f3ee'; x.fillRect(0, 0, w, w); x.fillStyle = '#ece4dc'; x.fillRect(0, 0, w / 2, w / 2); x.fillRect(w / 2, w / 2, w / 2, w / 2); });
  p.floor(8, 7.6, AX, DZ, std({ map: rep(df, .5), roughness: .2 }), .02); for (const k of [-1, 1]) { b.box(8.16, .03, .08, AX, .015, DZ + k * 3.84, '#c9a45c'); b.box(.08, .03, 7.76, AX + k * 4.04, .015, DZ, '#c9a45c'); }
  // DJ вляво от младоженците, торта вдясно, колони в двата ъгъла на дансинга
  b.box(1.6, 1.05, .6, AX - 4.6, .52, hz, '#f3ece6'); b.box(1.7, .05, .7, AX - 4.6, 1.07, hz, '#e4dad2'); b.box(1.1, .07, .4, AX - 4.6, 1.13, hz, '#1b1b20'); for (const k of [-.36, .36]) b.cyl(.14, .14, .02, AX - 4.6 + k, 1.18, hz, '#3a3a42', 20);
  for (const k of [-1, 1]) { b.rod([AX + k * 3.35, 0, hz - .3], [AX + k * 3.35, 1.5, hz - .3], .025, '#26262b'); b.box(.36, .62, .34, AX + k * 3.35, 1.75, hz - .3, '#1a1a1f'); }
  merge(b, P.cloth('round', 5, 0, '#f6efe4'), M(AX + 4.6, 0, hz)); p.blob(AX + 4.6, hz, 2.4); [[.27, .2], [.2, .19], [.13, .17]].reduce((y, [q, h], i) => { b.cyl(q, q, h, AX + 4.6, y + h / 2, hz, '#fffaf5', 32); bunch(b, PAL.pink, AX + 4.6 + q * .7, y + h, hz + q * .6, .07, false, i); return y + h; }, .79); bunch(b, PAL.pink, AX + 4.6, 1.36, hz, .1);
  // коктейлни маси при входа
  for (const k of [-1, 1]) for (const c of [6, 10]) { const x = AX + k * c, z = 1.6; b.lathe([[0, 1.1], [.36, 1.1], [.37, 1.07], [.2, .66], [.17, .5], [.24, .2], [.34, 0]], '#f6efe4', M(x, 0, z), 28); bunch(b, PAL.pink, x, 1.14, z, .12); p.blob(x, z, 1.3); }
  p.inst(whiteChair(), solid, chairs);
  for (const x of [-5, 2.4]) { b.box(.3, .55, .3, x, 3.3, Z0 + .8, '#1a1a1f'); }
  return p.done();
}

/* ---------- Хотел Ястребец: церемония в гората ---------- */
function forest(touch) {
  const p = new Place(), b = p.b, r = rng(21), ZA = -10.4;
  const gr = p.floor(150, 150, 0, -10, std({ map: file('grass.jpg', .12, true, touch), color: '#93a366', roughness: 1 }), -.02);
  const need = canvasTex(1024, 1024, (x, w, h) => { const q = rng(8); x.fillStyle = '#6b4a30'; x.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { x.strokeStyle = ['#8d6440', '#4a301d', '#a87c50', '#5c3d26', '#7a5434'][Math.floor(q() * 5)]; x.globalAlpha = .55; x.lineWidth = 1 + q() * 1.6; const a = q() * w, c = q() * h, t = q() * 6.3, l = 8 + q() * 16; x.beginPath(); x.moveTo(a, c); x.lineTo(a + cos(t) * l, c + sin(t) * l); x.stroke(); } });
  const mask = canvasTex(512, 512, (x, w) => { const q = rng(5); x.fillStyle = '#000'; x.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { const a = q() * TAU, d = Math.sqrt(q()) * 190, g = x.createRadialGradient(256 + sin(a) * d, 256 + cos(a) * d, 0, 256 + sin(a) * d, 256 + cos(a) * d, 60); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); } }, false);
  const nm = p.mesh(new T.PlaneGeometry(24, 27).rotateX(-PI / 2), std({ map: rep(need, 7, 8), alphaMap: mask, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }), false); nm.position.set(0, .001, -3);
  // стволове
  const bark = canvasTex(256, 1024, (x, w, h) => { const q = rng(2); x.fillStyle = '#9a7055'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { x.fillStyle = ['#ab7d5e', '#7a543e', '#bb8f6f', '#87604a', '#a98b72'][Math.floor(q() * 5)]; x.globalAlpha = .4; x.beginPath(); x.ellipse(q() * w, q() * h, 2 + q() * 5, 4 + q() * 11, 0, 0, 7); x.fill(); } });
  const trunk = new T.CylinderGeometry(.62, 1, 1, 12, 8, true).translate(0, .5, 0); { const a = trunk.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) < .01) { a.setX(i, a.getX(i) * 1.45); a.setZ(i, a.getZ(i) * 1.45); } }
  const cam = [1.16, 0], fix = [[1.7, -4.4, .125], [3.05, -5.7, .16], [4.1, -6.4, .17], [-1.55, -9.3, .15], [-3.3, -10.2, .16], [-4.6, -9.4, .17], [-5.2, -11.8, .19], [-.75, -13, .2], [2.2, -9.6, .16], [3.3, -11.2, .17], [4.5, -9.2, .2], [1.2, -14.2, .17], [-6.9, -8.2, .16], [5.6, -5.2, .2], [-2.4, -14.6, .16], [.35, -15.4, .15], [-7.6, -11.4, .2], [6.4, -10, .18]];
  const T_ = fix.slice(); let n = 0; while (T_.length < 230 && n++ < 9000) { const a = r() * TAU, d = 9 + Math.sqrt(r()) * 33, x = sin(a) * d, z = -5 - cos(a) * d; if (Math.abs(x) < 5.2 && z > -11 && z < 8) continue; if (Math.hypot(x - cam[0], z) < 3.4 || T_.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1.25)) continue; T_.push([x, z, .12 + r() * .1]); }
  const tm = new T.InstancedMesh(trunk, std({ map: rep(bark, 2, 9), bumpMap: rep(bark, 2, 9), bumpScale: 4, roughness: 1 }), T_.length), o = new T.Object3D(); T_.forEach(([x, z, q], i) => { o.position.set(x, -.03, z); o.rotation.set((r() - .5) * .05, r() * 6, (r() - .5) * .05); o.scale.set(q * .92, 22, q * .92); o.updateMatrix(); tm.setMatrixAt(i, o.matrix); if (i < 60) p.blob(x, z, q * 9); }); tm.castShadow = tm.receiveShadow = true; tm.frustumCulled = false; p.g.add(tm);
  // клони: сухи отдолу, зелени отгоре; короните хвърлят петната светлина
  const dry = new P.Builder(); for (let i = 0; i < 22; i++) { const a = r() * TAU, y = 3.2 + r() * 6, l = .5 + r() * 1.1; dry.rod([0, y, 0], [sin(a) * l, y - .1 - r() * .35, cos(a) * l], .012, '#5d4331', 4, .004); } p.inst(dry.geo(), solid, T_.slice(0, 120).map(([x, z], i) => [x, 0, z, i * 1.7]), false);
  const crown = (s) => { const f = P.foliage([[8, 1.8, 26], [10, 2.1, 46], [12, 2, 50], [14.5, 1.6, 44], [17, 1.1, 34], [19.5, .7, 24]].map(([y, R, k]) => ({ c: [0, y, 0], r: [R, 1.1, R], n: k })), .34, ['#4f7a33', '#6b9440', '#3d6329', '#86ab4c'], s), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(f.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(f.N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(f.C, 3)); return g; };
  [1, 2].forEach((s) => p.inst(crown(s), leafy, T_.filter((_, i) => i % 2 === s - 1).map(([x, z], i) => [x, 0, z, i, 1 + r() * .25, .95 + r() * .15]), true, p.roof));
  const bush = (() => { const f = P.foliage([{ c: [0, .35, 0], r: [.8, .5, .7], n: 90 }, { c: [.5, .8, .2], r: [.55, .6, .5], n: 70 }, { c: [-.3, 1.2, 0], r: [.4, .7, .4], n: 50 }], .1, ['#7fa044', '#98b552', '#5f8436', '#b0c763'], 4), g = new T.BufferGeometry(); for (const [k, a] of [['position', 'P'], ['normal', 'N'], ['color', 'C']]) g.setAttribute(k, new T.Float32BufferAttribute(f[a], 3)); return g; })();
  const bs = []; while (bs.length < 210) { const a = r() * TAU, d = 11 + r() * 24, x = sin(a) * d, z = -5 - cos(a) * d; if (Math.abs(x) < 6 && z > -13.4) continue; bs.push([x, -.1, z, r() * 6, .5 + r() * 1.1]); } p.inst(bush, leafy, bs, false);
  const tf = []; while (tf.length < 5200) { const a = r() * TAU, d = 7 + r() * 15, x = sin(a) * d, z = -5 - cos(a) * d; if (Math.abs(x) < 6 && z > -11.5) continue; tf.push([x, 0, z, r() * 6, .5 + r() * .7]); } p.inst(P.tuft(4), leafy, tf, false);
  // далечна гора: рисуван фон
  const far = canvasTex(2048, 512, (x, w, h) => { const q = rng(14), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2c4620'); g.addColorStop(.45, '#5c7d34'); g.addColorStop(.8, '#8aa64a'); g.addColorStop(1, '#4e6a2c'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { x.fillStyle = ['#a9c25a', '#3b5a26', '#d6dd8c', '#54752f', '#24391a'][Math.floor(q() * 5)]; x.globalAlpha = .1 + q() * .28; x.beginPath(); x.arc(q() * w, q() * h, 3 + q() * 22, 0, 7); x.fill(); } for (let i = 0; i < 190; i++) { x.globalAlpha = .35 + q() * .5; x.fillStyle = q() < .5 ? '#33261a' : '#4d3826'; x.fillRect(q() * w, 0, 3 + q() * 9, h); } });
  const bg = new T.Mesh(new T.CylinderGeometry(42, 42, 26, 48, 1, true), new T.MeshBasicMaterial({ map: rep(far, 4, 1), color: '#a8a898', side: T.BackSide, fog: false })); bg.position.set(0, 12, -5); p.g.add(bg);
  // пътека с листенца
  const cl = canvasTex(256, 1024, (x, w, h) => { const q = rng(3); x.fillStyle = '#f4f1ec'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(120,110,105,.07)'; x.fillRect(0, q() * h, w, 2 + q() * 7); } for (let i = 0; i < 230; i++) { x.fillStyle = ['#efb48f', '#f3d1bd', '#e99b7c', '#f2c983'][i % 4]; x.beginPath(); x.ellipse(q() * w, h - q() ** 1.4 * h, 2.4, 1.7, q() * 6, 0, 7); x.fill(); } });
  const run = p.mesh(surf((u, v) => [(u - .5) * 1.42 + sin(v * 9) * .03, .022 + sin(v * 40 + u * 3) * .006, 1.2 + (ZA + .9 - 1.2) * v], 8, 60), std({ map: cl, side: T.DoubleSide, roughness: 1 }), false); { const uv = []; for (let j = 0; j <= 60; j++) for (let i = 0; i <= 8; i++) uv.push(i / 8, j / 60); run.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); }
  // арка с тюл и коралови цветя
  const w = '#f7f4ee'; for (const s of [-1, 1]) { for (const z of [-.4, .4]) b.rod([s * 1.02, 0, ZA + z], [s * 1.02, 2.3, ZA + z], .03, w, 8); b.rod([s * 1.02, 2.3, ZA - .4], [s * 1.02, 2.3, ZA + .4], .03, w); }
  for (const z of [-.4, .4]) b.rod([-1.02, 2.3, ZA + z], [1.02, 2.3, ZA + z], .03, w);
  for (const s of [-1, 1]) { curtain(b, [s * 1.04, ZA + .42], [s * .08, ZA + .42], .03, 2.28, w, 7, .04, .72, .62); curtain(b, [s * 1.04, ZA - .38], [s * .3, ZA - .38], .03, 2.28, '#ebe7de', 6, .04, .5, .62); curtain(b, [s * 1.05, ZA - .4], [s * 1.05, ZA + .4], .03, 2.28, w, 5, .035); }
  for (let i = 0; i < 9; i++) roses(b, PAL.coral, -1.02 + i * .255, 2.27 + r() * .04, ZA + .4 + r() * .05, .19 + r() * .03, false, i);
  { const f = P.foliage([[-1.06, 1.9], [1.06, 1.9], [-1.02, 1.45], [1.02, 1.5], [1.02, 1.05]].map(([x, y]) => ({ c: [x, y, ZA + .47], r: [.09, .32, .07], n: 60 })), .045, ['#8a9f7c', '#6f8a63', '#a4b596'], 6); for (const [k, a] of [['p', 'P'], ['n', 'N'], ['c', 'C']]) for (const v of f[a]) b[k].push(v); }
  b.box(1.12, .045, .46, 0, .78, ZA + .15, '#fbf9f5'); b.box(1, .09, .38, 0, .72, ZA + .15, '#f1eee8'); for (const x of [-.48, .48]) for (const z of [-.15, .15]) b.tube([[x, .7, ZA + .15 + z], [x * 1.08, .5, ZA + .15 + z * 1.15], [x * .96, .2, ZA + .15 + z], [x * 1.06, 0, ZA + .15 + z * 1.15]], .022, '#f4f1ec', 10, 6);
  b.lathe([[.07, 0], [.08, .02], [.03, .06], [.09, .16], [.11, .19]], '#f6f3ee', M(-.12, .8, ZA + .15), 16); roses(b, { c: ['#fbe3d6', '#f7b9a4', '#ffffff'], leaf: '#7d9a72' }, -.12, 1.1, ZA + .15, .27, true);
  // фенери и пънчета с цветя
  const lan = (x, y, z, s = 1, hang = 0) => { const q = new P.Builder(), c = '#f2efe9'; q.box(.2, .02, .2, 0, .01, 0, c); for (const a of [-.085, .085]) for (const d of [-.085, .085]) q.rod([a, .02, d], [a, .27, d], .009, c, 5); q.add(new T.ConeGeometry(.16, .12, 4), c, M(0, .33, 0, PI / 4)); q.add(new T.TorusGeometry(.045, .006, 5, 14), c, M(0, .42, 0)); q.cyl(.035, .035, .12, 0, .08, 0, '#fff6df', 10); if (hang) q.rod([0, .46, 0], [0, .46 + hang, 0], .004, '#d8d2c8', 4); merge(b, q.geo(), M(x, y, z, r() * 2, s)); };
  const stump = (x, z, h = .3) => { b.cyl(.16, .19, h, x, h / 2, z, '#8d857b', 14); b.cyl(.15, .15, .012, x, h + .004, z, '#c9b391', 14); for (let i = 0; i < 5; i++) bunch(b, PAL.coral, x + sin(i * 1.26) * .15, h + .06, z + cos(i * 1.26) * .15, .12, false, i); lan(x, h + .02, z, 1); p.blob(x, z, .8); };
  stump(-.96, -2.95); stump(1.12, -4.3); stump(1.86, -2.35, .26); lan(-1.75, 0, ZA + .75, 1.7); for (let i = 0; i < 5; i++) bunch(b, PAL.coral, -1.95 + i * .13, .06, ZA + 1.1, .15, false, i); lan(1.55, 0, ZA + .5, 1.4);
  for (const [x, z, y] of [[1.4, -4.3, 2.35], [2.35, -5.7, 1.35], [3.35, -6.1, 2], [2.9, -5.6, .95], [-1.75, -9.1, 1.5], [-3.5, -10, 1.1], [-3.9, -9.2, 1.75], [2.1, -9.3, 1.9], [-4.4, -9.1, .7], [4.2, -9, 1.6], [-.5, -9, 1.0]]) lan(x, y, z, .62, 5);
  // столове
  const ch = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = s * (1.12 + i * .56), z = -4.05 - j * 1.02 - i * .1; if (fix.some((t) => Math.hypot(t[0] - x, t[1] - z) < .42) || Math.hypot(x - 1.12, z + 4.3) < .35) continue; ch.push([x, 0, z - .08, PI + s * .12 + (r() - .5) * .1]); p.blob(x, z, .85); if (!i && j % 2 === 0) bunch(b, PAL.coral, x - s * .16, .8, z + .16, .085, true); }
  p.inst(whiteChair(), solid, ch);
  // табела без имена
  const sg = canvasTex(768, 640, (x, w, h) => { x.fillStyle = '#fbfaf7'; x.fillRect(0, 0, w, h); const q = rng(4); for (const [cx, cy] of [[60, 60], [150, 40], [690, 90], [610, 40], [710, 190], [380, 40]]) for (let i = 0; i < 16; i++) { x.fillStyle = ['#d8657f', '#f2b0b8', '#e98a8f', '#8aa77b'][i % 4]; x.globalAlpha = .75; x.beginPath(); x.ellipse(cx + (q() - .5) * 90, cy + (q() - .5) * 80, 9 + q() * 16, 7 + q() * 10, q() * 6, 0, 7); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#2c2a2a'; x.textAlign = 'center'; x.font = 'italic 92px Playfair, Georgia, serif'; x.fillText('Добре дошли', w / 2, 330); x.font = 'italic 44px Playfair, Georgia, serif'; x.fillText('на нашата сватба', w / 2, 420); });
  const e = new T.Group(); e.position.set(1.72, 0, -2.75); e.rotation.y = -.14; p.g.add(e); const add = (g, m, x, y, z, rx = 0) => { const k = new T.Mesh(g, m); k.position.set(x, y, z); k.rotation.x = rx; k.castShadow = k.receiveShadow = true; e.add(k); return k; };
  add(new T.BoxGeometry(.86, .74, .03), std({ color: '#b48a48', roughness: .5 }), 0, 1.06, 0, -.12); add(new T.PlaneGeometry(.76, .64), std({ map: sg, roughness: .6 }), 0, 1.06, .02, -.12);
  const ez = new P.Builder(); ez.rod([-.1, 1.5, -.06], [-.36, 0, .12], .02, '#efece6', 6); ez.rod([.1, 1.5, -.06], [.36, 0, .12], .02, '#efece6', 6); ez.rod([0, 1.5, -.08], [0, 0, -.55], .02, '#efece6', 6); ez.box(.7, .03, .07, 0, .66, .05, '#efece6'); add(ez.geo(), solid, 0, 0, 0);
  return p.done();
}

/* ---------- Салла Естейт: двор с фонтан ---------- */
function salla(touch) {
  const p = new Place(), b = p.b, r = rng(31);
  const green = std({ map: file('grass.jpg', .16, true, touch), normalMap: file('grass_n.jpg', .16, false, touch), color: '#dfe2ae', roughness: 1 }); p.floor(260, 200, 0, -60, green, -.03);
  const tile = canvasTex(1024, 1024, (x, w, h) => { const q = rng(7); x.fillStyle = '#8d8883'; x.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = 158 + q() * 14; x.fillStyle = `rgb(${k + 7},${k},${k - 6})`; x.fillRect(i * 256 + 3, j * 256 + 3, 250, 250); for (let n = 0; n < 200; n++) { x.fillStyle = `rgba(${q() < .5 ? '80,74,68' : '225,220,212'},.1)`; x.fillRect(i * 256 + 3 + q() * 230, j * 256 + 3 + q() * 244, 6 + q() * 40, 1 + q() * 3); } } });
  p.floor(26, 16.5, 0, -.75, std({ map: rep(tile, .42), roughness: .7 }), .0);
  const pav = canvasTex(512, 512, (x, w, h) => { const q = rng(9); x.fillStyle = '#7d6a5e'; x.fillRect(0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { x.fillStyle = ['#a57a68', '#b08a78', '#97705f', '#b59a88', '#a08072'][Math.floor(q() * 5)]; x.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); } }), pv = std({ map: rep(pav, .8), roughness: .9 });
  p.floor(40, 1.75, 0, -9.87, pv, .005); b.box(26, .02, .12, 0, .004, -9.02, '#55524e');
  // пътеките през тревата
  const path = (pts, w) => { const c = new T.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z))), g = surf((u, v) => { const o = c.getPointAt(v), t = c.getTangentAt(v); return [o.x + t.z * (u - .5) * w, .004, o.z - t.x * (u - .5) * w]; }, 1, 50), uv = [], L = c.getLength(); for (let j = 0; j <= 50; j++) for (let i = 0; i < 2; i++) uv.push(i * w, j / 50 * L); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); const m = pv.clone(); m.side = T.DoubleSide; p.mesh(g, m, false); };
  path([[-22, -15], [-10, -17.2], [-4, -21], [1.7, -22.5], [9, -21.5], [24, -19]], 1.8); path([[-24, -26.5], [-10, -26], [1.7, -24.5], [12, -27], [24, -27]], 1.5); const rd = p.mesh(new T.CircleGeometry(3, 40).rotateX(-PI / 2), pv, false); rd.position.set(1.7, .008, -23.4);
  // жив плет и двете кълбовидни туи
  const leaves = (bl, s, cs, k) => { const f = P.foliage(bl, s, cs, k), g = new T.BufferGeometry(); for (const [n, a] of [['position', 'P'], ['normal', 'N'], ['color', 'C']]) g.setAttribute(n, new T.Float32BufferAttribute(f[a], 3)); return g; };
  const hg = new P.Builder(); hg.box(38, 3.2, 1.3, -8.2, 1.6, -34.4, '#233a1c'); hg.box(1.3, 3.2, 24, -26.8, 1.6, -23, '#233a1c'); p.mesh(hg.geo(), solid);
  const hp = [], hn = [], hc = [], cs = ['#46582c', '#526633', '#374723', '#61733c'].map((c) => new T.Color(c)); const leaf = (x, y, z, nx, ny, nz) => { const c = cs[Math.floor(r() * 4)], k = .7 + r() * .5, s = .1 + r() * .09, q = V(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(s), t = V(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(s); for (const v of [q, t, q.clone().negate()]) { hp.push(x + v.x, y + v.y, z + v.z); hn.push(nx, ny, nz); hc.push(c.r * k, c.g * k, c.b * k); } };
  for (let i = 0; i < 26000; i++) leaf(-27.2 + r() * 38, r() * 3.25, -33.72 + (r() - .5) * .16, 0, .25, 1); for (let i = 0; i < 6000; i++) leaf(-27.2 + r() * 38, 3.22 + r() * .12, -35 + r() * 1.3, 0, 1, .2); for (let i = 0; i < 9000; i++) leaf(-26.12 + (r() - .5) * .16, r() * 3.25, -35 + r() * 24, 1, .25, 0); for (let i = 0; i < 900; i++) leaf(10.85, r() * 3.2, -35 + r() * 1.3, 1, .2, 0);
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(hp, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(hn, 3)); g.setAttribute('color', new T.Float32BufferAttribute(hc, 3)); p.mesh(g, leafy, false); }
  const topi = new P.Builder(); for (const x of [-8.6, -4.2]) { topi.add(new T.SphereGeometry(1, 20, 14), '#3c4420', M(x, 1.55, -31.4, 0, [1.42, 1.55, 1.15])); p.blob(x, -31.4, 5); } p.mesh(topi.geo(), solid); p.mesh(leaves([-8.6, -4.2].flatMap((x) => [{ c: [x, 1.7, -31.4], r: [1.75, 1.75, 1.4], n: 2600 }, { c: [x, 2.3, -31.4], r: [1.6, 1.1, 1.3], n: 1300 }, { c: [x, .8, -31.4], r: [1.6, .9, 1.3], n: 1100 }]), .11, ['#6c7a35', '#58702f', '#86803e', '#7a6a38'], 5), leafy);
  // фонтан
  const f = new P.Builder(), s = '#d8cdbb', s2 = '#c4b8a5'; f.add(new T.CylinderGeometry(1.32, 1.36, .5, 8, 1), s2, M(0, .25, 0)); f.add(new T.CylinderGeometry(1.42, 1.42, .09, 8, 1), s, M(0, .52, 0)); f.lathe([[.3, .5], [.34, .62], [.17, .72], [.14, .95], [.22, 1.03], [.58, 1.16], [.6, 1.22], [.16, 1.2], [.09, 1.3], [.08, 1.5], [.14, 1.55], [.36, 1.63], [.37, 1.68], [0, 1.66]], s, null, 28); f.lathe([[0, 1.66], [.06, 1.72], [.07, 1.8], [0, 1.88]], s2, null, 12); merge(b, f.geo(), M(1.7, 0, -23.4)); const wt = p.mesh(new T.CircleGeometry(1.2, 32).rotateX(-PI / 2), std({ color: '#7f9c9e', roughness: .1, metalness: .2 }), false); wt.position.set(1.7, .575, -23.4); p.blob(1.7, -23.4, 4.6);
  // вази с бели рози
  for (const x of [-.12, 2.78]) { b.box(.34, .4, .3, x + .08, .2, -8.98, '#e9e6e0'); b.lathe([[.15, 0], [.16, .05], [.08, .1], [.09, .16], [.19, .34], [.2, .46], [.25, .53], [.24, .55]], '#8d8178', M(x, 0, -8.65), 22); for (const [dx, y, dz, q] of [[0, .94, 0, .39], [-.17, .82, .06, .24], [.18, .84, .05, .24]]) roses(b, PAL.white, x + dx, y, -8.65 + dz, q, true, x + dx * 9); p.blob(x, -8.65, 1.3); }
  // ниски лампи
  const bl = new P.Builder(); bl.cyl(.055, .055, .78, 0, .39, 0, '#8c8f91', 14); bl.cyl(.05, .05, .1, 0, .83, 0, '#f3f1e6', 14); bl.cyl(.058, .058, .05, 0, .9, 0, '#8c8f91', 14); const L = [[-.62, -9.3], [-4, -9.3], [4.9, -9.3], [-4.9, -15.8], [-6.6, -15.2], [-2.5, -22], [-3.6, -22.3], [-6.7, -24.6], [-9.1, -24.8], [-10.7, -25.8], [-12.4, -26.4], [1.85, -19.4], [6.4, -21.6], [7, -22.4], [9.4, -24.6], [10.6, -24.4], [12.4, -26], [-1, -25.6], [8, -15], [-9, -9.3], [9, -9.3]]; p.inst(bl.geo(), std({ vertexColors: true, roughness: .4, metalness: .3 }), L.map(([x, z]) => [x, 0, z]));
  // дървета, сгради и хълм отвъд плета
  p.inst(P.tree(6), leafy, [[16, 0, -40, 1, 1.1], [23, 0, -24, 3, 1.3], [-34, 0, -44, 2, 1.5], [9, 0, -41, 3, 1.3], [19, 0, -5, 1, 1.2], [-21, 0, 3, 3, 1.2]]);
  const airy = leaves(Array.from({ length: 15 }, (_, i) => { const t = i / 15, a = i * 2.4; return { c: [sin(a) * (1.5 - t * .8), 2.4 + t * 4.2, cos(a) * (1.5 - t * .8)], r: [1.15 - t * .4, .85, 1.15 - t * .4], n: 330 }; }), .075, ['#8c9c5e', '#7a8c4c', '#a0ad72', '#6b7d43'], 8); const at2 = [[9.6, 0, -26, 0, 1], [11.4, 0, -28.5, 2, 1.12], [12.8, 0, -25.5, 4, .85]]; p.inst(airy, leafy, at2); const tk = new P.Builder(); for (let i = 0; i < 6; i++) tk.rod([(i % 3 - 1) * .1, 0, 0], [sin(i * 1.05) * 1.1, 4.6 + i * .3, cos(i * 1.05) * 1.1], .06, '#75665a', 6, .015); p.inst(tk.geo(), solid, at2);
  const roof = (x, z, w, d, h, c, wall = '#efece6') => { b.box(w, h, d, x, h / 2, z, wall); for (const q of [-1, 1]) b.add(new T.PlaneGeometry(w + .8, d * .56), c, M(x, h + d * .1, z + q * d * .265, 0, 1, -PI / 2 + q * .4)); };
  roof(-24, -52, 26, 10, 3.6, '#84494b'); roof(-1.5, -50, 17, 10, 4, '#5f4a46'); roof(9, -62, 18, 10, 4.1, '#6d4a45'); roof(23.5, -38, 13, 12, 3.6, '#a04a4a');
  for (let i = 0; i < 3; i++) b.box(1.3, 1, .06, 19.5 + i * 3.6, 2, -31.97, '#4b5660'); for (let i = 0; i < 26; i++) b.box(.1, .95, .06, 13 + i * .5, .5, -29.6, '#f1efea'); b.box(13, .08, .08, 19.4, .98, -29.6, '#f1efea');
  for (const [x, z] of [[-16, -60], [9.5, -64], [-9, -90]]) { b.rod([x, 0, z], [x, 10, z], .12, '#6b5a4c', 7); b.box(1.9, .12, .12, x, 9.4, z, '#6b5a4c'); }
  const hill = p.mesh(surf((u, v) => { const a = (u - .5) * 3.4, R = 95 + v * 70; return [sin(a) * R, -1 + v * (6 + 7 * sin(u * 7 + 1) ** 2 + 9 * Math.max(0, u - .55)), -cos(a) * R]; }, 90, 6), std({ color: '#6f7f58', side: T.DoubleSide, roughness: 1 }), false);
  // гирлянди
  const w = P.wires([[[-9, 5.1, -4.6], [10.5, 4.35, -17], .55], [[-9.4, 5.35, -5.6], [10.7, 4.7, -17], .7], [[-9, 5.1, -4.6], [9, 4.8, 3], .6]]); p.mesh(w.geo, solid, false); p.inst(new T.SphereGeometry(.045, 10, 8).translate(0, -.03, 0), std({ color: '#f5f2e8', roughness: .2, emissive: '#fff0cc', emissiveIntensity: .25 }), w.bulbs, false); p.inst(new T.CylinderGeometry(.025, .025, .07, 8).translate(0, .04, 0), std({ color: '#1d1b1a' }), w.bulbs, false);
  for (const [x, z, h] of [[-9, -4.6, 5.2], [10.6, -17, 4.75], [9, 3, 4.9], [-9.4, -5.6, 5.4]]) b.rod([x, 0, z], [x, h, z], .05, '#3a3632', 8);
  // сгъваеми столове
  const ch = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const x = (s < 0 ? -1 - i * .62 : 3.66 + i * .62) + j * s * .1, z = -6.95 + j * 1.2; ch.push([x + (r() - .5) * .06, 0, z, PI + (r() - .5) * .08]); p.blob(x, z, .75); } p.inst(P.chair('white'), solid, ch);
  return p.done();
}

export const ROOMS = {
  copsa: { make: copsa, photo: 'firms/copsa-4.jpg', name: 'Шато Копса', what: 'Зала с огнище', where: 'край Карлово', url: 'https://copsa.bg/svatbi/', asp: 1107 / 739, vfov: 53.4, cam: [0, 1.5, 0], look: [-.12, 1.5, -10], pivot: 5.4,
    box: [-4.4, .35, -11.6, 4.4, 2.6, 4.7], cut: 2.62, top: [[0, 15.5, 1.8], [0, 0, -4.4]], walk: [[0, 1.6, 4.2, 0, 1.4, -7], [0, 1.55, -1, 0, 1.3, -7.1], [-.9, 1.5, -4, -3.4, .9, -6.3], [-1.1, 1.5, -7.6, 1.4, 1.1, -7.4], [.9, 1.5, -9.8, .2, 1.2, -3], [1.3, 1.6, -7, 3.4, 1, -4.5], [0, 1.5, 0, 0, 1.5, -10]],
    light: { exp: .95, sun: [-4, 9, 3], sunI: .9, sunC: '#fff2df', hemi: [.75, '#f3efe8', '#7a5233'], env: ['#b7a894', 2.6], bg: '#1b1410', pts: [[0, 2.6, -4.4, '#ffd9a4', 9], [-4, 1.7, -5.6, '#eaf2ff', 9], [4, 1.7, -5.6, '#eaf2ff', 9], [0, 2, -11, '#eaf2ff', 7], [0, 2.4, 1.6, '#ffd9a4', 7], [0, .7, -7.1, '#ff8b3d', 3]], span: 12 },
    seen: 'Каменното огнище, белите колони, дъбовите греди, тухлените стени, килимът, кадифените столове.', guess: 'Всичко зад фотографа, също мястото за танци и DJ там, броят на масите и точните размери.' },
  tent: { make: tent, photo: 'firms/yastrebets-4.jpg', name: 'Хотел Ястребец', what: 'Шатра', where: 'Боровец', url: 'https://hotelyastrebets.bg/events/weddings', asp: 1300 / 866, vfov: 50, cam: [0, 1.55, 0], look: [5, 1.68, -8.66], pivot: 5,
    box: [-18, .35, -18.3, 14.2, 3.1, 3.4], top: [[-2, 30, 5], [-2, 0, -8]], walk: [[-2, 1.75, 3.6, -2, 1.5, -10], [-.04, 1.75, .4, -2, 1.5, -12], [-.04, 1.75, -3.4, -2, 1.3, -15], [-1.2, 1.7, -7.5, -2, 1.1, -17], [.6, 1.7, -12.2, 7, 1.1, -8.5], [-2, 1.75, -14, -2, 1, -4], [-4.6, 1.7, -12, -11, 1.1, -8], [-2, 1.75, -7, 4, 1.4, -13], [0, 1.55, 0, 5, 1.68, -8.66]],
    light: { exp: 1.06, sun: [4, 14, 5], sunI: 1, sunC: '#fff2e8', hemi: [.8, '#fff8f3', '#b39a80'], env: ['#d9cfc8', 1.3], bg: '#efe6de', pts: [[-8, 4, -8, '#ffdcb8', 14], [3, 4, -8, '#ffdcb8', 14], [11, 4, -8, '#ffdcb8', 14]], span: 22 },
    seen: 'Платовете по тавана, лампичките, тюлът, дъсченият под, белите столове, високите букети.', guess: 'Подредбата е наша: 19 маси по 10 места, младоженска маса, дансинг 8 на 7,6 м, DJ и торта. Размерите на шатрата са на око.' },
  forest: { make: forest, photo: 'firms/yastrebets.jpg', name: 'Хотел Ястребец', what: 'Церемония в гората', where: 'Боровец', url: 'https://hotelyastrebets.bg/events/weddings', asp: 1300 / 978, vfov: 53.8, cam: [1.16, 1.69, 0], look: [.12, -.42, -10], pivot: 5.6,
    box: [-9, .4, -9.6, 9, 5, 6], cut: 2.75, top: [[0, 15, 6], [0, 0, -5.4]], walk: [[0, 1.7, 5.5, 0, 1.3, -6], [0, 1.65, -1, 0, 1.4, -10], [-.2, 1.6, -5.6, 0, 1.35, -10.4], [.5, 1.5, -8.2, -.1, 1.3, -10.4], [-2.6, 2, -8.8, 1, .9, -4], [-3.6, 2.2, -2, .6, .8, -7], [1.16, 1.69, 0, .12, -.42, -10]],
    light: { exp: 1.05, sun: [8, 21, -7], sunI: 6.2, sunC: '#ffe9c8', hemi: [1.05, '#f1f3e6', '#8a6a4c'], env: ['#a9a894', 1.8], bg: '#3d5228', fog: ['#4d6232', 14, 56], pts: [], span: 17 },
    seen: 'Арката, пътеката, белите столове, фенерите по дърветата, пънчетата с цветя, табелата (без имената).', guess: 'Точните места на дърветата, теренът встрани и зад фотографа.' },
  salla: { make: salla, photo: 'firms/salla.jpg', name: 'Салла Естейт', what: 'Двор с фонтан', where: 'Варна', url: 'https://salla.bg/svatbi/', asp: 800 / 533, vfov: 37.5, cam: [0, 1.95, 0], look: [0, 1.52, -10], pivot: 9,
    box: [-15, .4, -28, 15, 9, 7], top: [[1, 24, 9], [1, 0, -11]], walk: [[1.3, 1.9, 5, 1.3, 1.2, -9], [1.3, 1.7, -4, 1.3, 1.1, -14], [1.3, 1.7, -12, 1.7, 1.1, -23], [4.6, 1.9, -20.5, 1.2, .9, -23.6], [-3.4, 2.1, -17.5, 1.2, .9, -8.6], [-4.6, 2.4, -11.8, 1.6, .8, -7], [0, 1.95, 0, 0, 1.52, -10]],
    light: { exp: 1.02, sun: [-9, 18, 9], sunI: 2.3, sunC: '#fff6e8', hemi: [1.05, '#d3dfea', '#8d8a68'], env: ['#c3d0da', 1.2], bg: '#b9c6d0', sky: 1, fog: ['#b9c6cf', 60, 260], pts: [], span: 21 },
    seen: 'Каменната тераса, вазите с бели рози, фонтанът, живият плет, пътеките, лампите, гирляндите.', guess: 'Дворът встрани и зад фотографа, сградите отвъд плета и точните разстояния.' },
};
