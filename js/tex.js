// Процедурни текстури (рисувани с код): камък, мазилка, дърво, плат, земя, шум.
// Цветът идва от материала; текстурата само добавя светлосенки и детайли (стойности около 0.7–1.0).
import * as THREE from 'three';

const cache = new Map();
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvas(n, draw) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  draw(x, n);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// фин шум: петна в сиво
function speckle(x, n, r, k = 1, lo = 200, hi = 255) {
  for (let i = 0; i < n * n * 0.06 * k; i++) {
    const v = Math.floor(lo + r() * (hi - lo));
    x.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
    const s = 1 + r() * 2.5;
    x.fillRect(r() * n, r() * n, s, s);
  }
}
function blotch(x, n, r, cnt, a = 0.08) {
  for (let i = 0; i < cnt; i++) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    const v = r() < 0.5 ? 0 : 255;
    g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    x.save(); x.translate(r() * n, r() * n); x.scale(10 + r() * n * 0.3, 10 + r() * n * 0.3); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
  }
}

const MAKERS = {
  noise: () => canvas(128, (x, n) => { const r = rnd(1); x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, n, n); blotch(x, n, r, 30, 0.07); speckle(x, n, r, 0.6, 190, 255); }),
  // каменни блокове с фуги (стени на къщи, Храма)
  stone: () => canvas(256, (x, n) => {
    const r = rnd(7); x.fillStyle = '#9a9288'; x.fillRect(0, 0, n, n);
    const rows = 6, h = n / rows;
    for (let j = 0; j < rows; j++) {
      let px = j % 2 ? -h * 0.8 : 0;
      while (px < n) {
        const w = h * (1.2 + r() * 1.3), v = 215 + Math.floor(r() * 40);
        x.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
        x.fillRect(px + 2, j * h + 2, w - 4, h - 4);
        x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(px + 2, j * h + h - 7, w - 4, 5);
        x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(px + 2, j * h + 2, w - 4, 3);
        if (px + w > n) { x.fillStyle = `rgb(${v},${v - 4},${v - 10})`; x.fillRect(px + 2 - n, j * h + 2, w - 4, h - 4); }
        px += w;
      }
    }
    speckle(x, n, r, 1.4, 140, 255); blotch(x, n, r, 20, 0.07);
  }),
  // мазилка: неравна, с петна и пукнатини
  plaster: () => canvas(256, (x, n) => {
    const r = rnd(3); x.fillStyle = '#ececec'; x.fillRect(0, 0, n, n);
    blotch(x, n, r, 50, 0.09); speckle(x, n, r, 1.2, 170, 255);
    x.strokeStyle = 'rgba(60,50,40,0.25)'; x.lineWidth = 1;
    for (let i = 0; i < 6; i++) { x.beginPath(); let px = r() * n, py = r() * n; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 22; py += r() * 14; x.lineTo(px, py); } x.stroke(); }
    // по-тъмна долна част: прах и влага
    const g = x.createLinearGradient(0, n * 0.75, 0, n); g.addColorStop(0, 'rgba(90,70,40,0)'); g.addColorStop(1, 'rgba(90,70,40,0.25)'); x.fillStyle = g; x.fillRect(0, 0, n, n);
  }),
  // дърво: надлъжни влакна
  wood: () => canvas(256, (x, n) => {
    const r = rnd(5); x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 70; i++) { const v = 150 + Math.floor(r() * 90); x.strokeStyle = `rgba(${v},${v},${v},0.5)`; x.lineWidth = 1 + r() * 2.5; x.beginPath(); const y0 = r() * n; x.moveTo(0, y0); for (let k = 1; k <= 8; k++) x.lineTo(k * n / 8, y0 + Math.sin(k + i) * 3 + (r() - 0.5) * 3); x.stroke(); }
    for (let i = 0; i < 4; i++) { x.strokeStyle = 'rgba(70,50,30,0.35)'; x.lineWidth = 2; x.beginPath(); x.ellipse(r() * n, r() * n, 6 + r() * 6, 3 + r() * 3, 0, 0, 7); x.stroke(); }
  }),
  // тъкан плат: фина основа и вътък, леки гънки
  cloth: () => canvas(128, (x, n) => {
    const r = rnd(9); x.fillStyle = '#efefef'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 2) { x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`; x.fillRect(i, 0, 1, n); x.fillRect(0, i, n, 1); }
    for (let i = 0; i < 10; i++) { const g = x.createLinearGradient(i * 13, 0, i * 13 + 10, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(i * 13, 0, 10, n); }
    speckle(x, n, r, 0.3, 200, 255);
  }),
  // земя: пръст, камъчета, петна
  ground: () => canvas(512, (x, n) => {
    const r = rnd(11); x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, n, n);
    blotch(x, n, r, 120, 0.1); speckle(x, n, r, 2.2, 120, 255);
    for (let i = 0; i < 260; i++) { const v = 160 + Math.floor(r() * 90); x.fillStyle = `rgba(${v},${v - 6},${v - 14},0.8)`; x.beginPath(); x.ellipse(r() * n, r() * n, 1 + r() * 3, 1 + r() * 2, r() * 3, 0, 7); x.fill(); }
  }),
  // кожа: много лек шум (без него лицата изглеждат пластмасови)
  skin: () => canvas(64, (x, n) => { const r = rnd(13); x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, n, n); blotch(x, n, r, 12, 0.05); speckle(x, n, r, 0.4, 215, 255); })
};

// Снимани текстури (Poly Haven, CC0), превърнати в сиви детайли + карти на релефа (normal map).
// Зареждат се преди първата сцена; ако не се заредят, остават рисуваните с код.
const PHOTO = ['stone', 'plaster', 'wood', 'cloth', 'ground', 'noise'];
function loadImg(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
function imgTex(img, srgb) {
  const t = new THREE.Texture(img); t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}
export async function preloadPhotoTex(base = 'assets/tex/') {
  if (typeof document === 'undefined') return;
  await Promise.all([...PHOTO.map(async n => {
    try {
      const [a, b] = await Promise.all([loadImg(base + n + '.jpg'), loadImg(base + n + '_n.jpg')]);
      const t = imgTex(a, true); t.userData.normal = imgTex(b, false);
      cache.set(n, t);
    } catch (e) { /* остава процедурната */ }
  }), loadImg(base + 'sky_env.jpg').then(img => {
    // снимано небе и земя (HDRI, Poly Haven) – отразена светлина от всички посоки
    const t = imgTex(img, true); t.mapping = THREE.EquirectangularReflectionMapping; cache.set('sky_env', t);
  }).catch(() => {})]);
}

export function tex(name) {
  if (cache.has(name)) return cache.get(name);
  if (!MAKERS[name] || typeof document === 'undefined') return null;
  if (!cache.has(name)) cache.set(name, MAKERS[name]());
  return cache.get(name);
}

// UV по реален размер: текстурата не се разтяга върху големите стени (1 повторение на `unit` метра)
export function boxUV(geo, w, h, d, unit = 2) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * dims[f][0] / unit, uv.getY(i) * dims[f][1] / unit);
  }
  uv.needsUpdate = true;
  return geo;
}
export function scaleUV(geo, su, sv = su) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}
