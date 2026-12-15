import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, srgb = true, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Simple value noise for organic patterns
function makeNoise(seed: number) {
  const perm = new Uint8Array(512);
  let s = seed;
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const grad = (h: number) => (h & 255) / 255;
  return (x: number, y: number) => {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = grad(perm[perm[xi] + yi]), b = grad(perm[perm[xi + 1] + yi]);
    const c = grad(perm[perm[xi] + yi + 1]), d = grad(perm[perm[xi + 1] + yi + 1]);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbm(n: (x: number, y: number) => number, x: number, y: number, oct = 4) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    v += n(x * f, y * f) * a;
    f *= 2;
    a *= 0.5;
  }
  return v;
}

const cache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture) {
  let t = cache.get(key);
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

/** Tileable-ish multi colour camo pattern. */
export function camoTexture(colors: string[], seed = 1, size = 256) {
  return cached('camo' + colors.join() + seed, () => {
    const { c, ctx } = canvas(size, size);
    const img = ctx.createImageData(size, size);
    const n1 = makeNoise(seed * 31 + 7), n2 = makeNoise(seed * 17 + 3);
    const cols = colors.map((h) => new THREE.Color(h));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        // periodic sampling to tile
        const a = fbm(n1, Math.cos(u * Math.PI * 2) * 2 + 5, Math.sin(v * Math.PI * 2) * 2 + Math.sin(u * 6.28) * 1.5 + 5);
        const b = fbm(n2, Math.sin(u * Math.PI * 2) * 3 + 9, Math.cos(v * Math.PI * 2) * 3 + 9);
        let idx = 0;
        if (a > 0.52) idx = 1;
        if (b > 0.55) idx = 2;
        if (a < 0.38 && cols.length > 3) idx = 3;
        const col = cols[Math.min(idx, cols.length - 1)];
        const grain = (Math.random() - 0.5) * 0.06;
        const i = (y * size + x) * 4;
        img.data[i] = Math.max(0, Math.min(255, (col.r + grain) * 255));
        img.data[i + 1] = Math.max(0, Math.min(255, (col.g + grain) * 255));
        img.data[i + 2] = Math.max(0, Math.min(255, (col.b + grain) * 255));
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    // fabric weave lines
    ctx.globalAlpha = 0.06;
    ctx.strokeStyle = '#000';
    for (let i = 0; i < size; i += 2) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    return finish(c, true, true);
  });
}

/** Fabric normal map (weave). */
export function fabricNormal() {
  return cached('fabricN', () => {
    const size = 128;
    const { c, ctx } = canvas(size, size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const nx = Math.sin((x / size) * Math.PI * 64) * 0.25;
        const ny = Math.sin((y / size) * Math.PI * 64) * 0.25;
        const i = (y * size + x) * 4;
        img.data[i] = (nx * 0.5 + 0.5) * 255;
        img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
        img.data[i + 2] = 230;
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, false, true);
  });
}

/** Soft round particle sprite. */
export function softParticle() {
  return cached('soft', () => {
    const { c, ctx } = canvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return finish(c, false);
  });
}

/** Billowy smoke sprite. */
export function smokeParticle() {
  return cached('smoke', () => {
    const size = 128;
    const { c, ctx } = canvas(size, size);
    const img = ctx.createImageData(size, size);
    const n = makeNoise(99);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x / size - 0.5, dy = y / size - 0.5;
        const d = Math.sqrt(dx * dx + dy * dy) * 2;
        const f = fbm(n, x / 18, y / 18, 5);
        const a = Math.max(0, 1 - d) ** 1.5 * (0.4 + f);
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.min(255, a * 255);
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, false);
  });
}

/** Spark streak sprite. */
export function sparkParticle() {
  return cached('spark', () => {
    const { c, ctx } = canvas(32, 32);
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,240,1)');
    g.addColorStop(0.25, 'rgba(255,200,120,0.9)');
    g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    return finish(c, false);
  });
}

/** Bullet hole decal (color with alpha). */
export function bulletHoleTexture() {
  return cached('hole', () => {
    const { c, ctx } = canvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(5,5,5,1)');
    g.addColorStop(0.18, 'rgba(15,12,10,1)');
    g.addColorStop(0.3, 'rgba(40,36,32,0.85)');
    g.addColorStop(0.6, 'rgba(60,55,50,0.25)');
    g.addColorStop(1, 'rgba(60,55,50,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = 'rgba(20,18,16,0.7)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const l = 8 + Math.random() * 14;
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(a) * l, 32 + Math.sin(a) * l);
      ctx.stroke();
    }
    return finish(c, true);
  });
}

/** Scorch mark decal for explosions. */
export function scorchTexture() {
  return cached('scorch', () => {
    const size = 128;
    const { c, ctx } = canvas(size, size);
    const n = makeNoise(5);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x / size - 0.5, dy = y / size - 0.5;
        const d = Math.sqrt(dx * dx + dy * dy) * 2;
        const f = fbm(n, x / 10, y / 10);
        const a = Math.max(0, 1 - d - f * 0.4) * 1.4;
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 8;
        img.data[i + 3] = Math.min(230, a * 255);
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, true);
  });
}

/** Muzzle flash star sprite. */
export function muzzleFlashTexture() {
  return cached('muzzle', () => {
    const { c, ctx } = canvas(128, 128);
    ctx.translate(64, 64);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 60);
    g.addColorStop(0, 'rgba(255,255,230,1)');
    g.addColorStop(0.2, 'rgba(255,210,120,0.95)');
    g.addColorStop(0.5, 'rgba(255,140,40,0.4)');
    g.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = g;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(60, 0);
      ctx.lineTo(0, 7);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    return finish(c, true);
  });
}

/** Flat soft grunge overlay used for dirt / grime decals. */
export function grimeTexture() {
  return cached('grime', () => {
    const size = 256;
    const { c, ctx } = canvas(size, size);
    const img = ctx.createImageData(size, size);
    const n = makeNoise(42);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const f = fbm(n, x / 30, y / 30, 5);
        const dy = y / size;
        const a = Math.max(0, f - 0.45) * 2.2 * (0.5 + dy * 0.8);
        const i = (y * size + x) * 4;
        img.data[i] = 20;
        img.data[i + 1] = 18;
        img.data[i + 2] = 14;
        img.data[i + 3] = Math.min(255, a * 255);
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, true);
  });
}

/** Text sign texture (shop names, graffiti). */
export function signTexture(text: string, bg: string, fg: string, w = 512, h = 128, font = 'bold 72px Oswald, Arial') {
  return cached('sign' + text + bg + fg + w + h, () => {
    const { c, ctx } = canvas(w, h);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 4);
    // weathering
    const n = makeNoise(text.length * 13);
    const img = ctx.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const f = fbm(n, x / 25, y / 25);
        const i = (y * w + x) * 4;
        const k = 0.65 + f * 0.5;
        img.data[i] *= k;
        img.data[i + 1] *= k;
        img.data[i + 2] *= k;
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, true);
  });
}

/** Graffiti tag with transparent background. */
export function graffitiTexture(text: string, color: string) {
  return cached('graf' + text + color, () => {
    const { c, ctx } = canvas(512, 256);
    ctx.translate(256, 128);
    ctx.rotate(-0.08);
    ctx.font = 'italic 900 110px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(10,10,10,0.85)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.5})`;
      ctx.fillRect(Math.random() * 512 - 256, Math.random() * 256 - 128, 2 + Math.random() * 6, 2 + Math.random() * 6);
    }
    return finish(c, true);
  });
}

/** Emissive red-dot reticle. */
export function reticleTexture() {
  return cached('reticle', () => {
    const { c, ctx } = canvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 8);
    g.addColorStop(0, 'rgba(255,60,40,1)');
    g.addColorStop(0.5, 'rgba(255,30,20,0.8)');
    g.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return finish(c, true);
  });
}

/** Cracked glass overlay. */
export function crackedGlassTexture() {
  return cached('glass', () => {
    const size = 256;
    const { c, ctx } = canvas(size, size);
    ctx.fillStyle = 'rgba(160,180,190,0.25)';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(230,240,255,0.5)';
    for (let k = 0; k < 2; k++) {
      const cx = Math.random() * size, cy = Math.random() * size;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        let x = cx, y = cy;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 6; j++) {
          x += Math.cos(a + (Math.random() - 0.5) * 0.6) * 25;
          y += Math.sin(a + (Math.random() - 0.5) * 0.6) * 25;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    // dirt streaks
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, 'rgba(60,55,45,0)');
    g.addColorStop(1, 'rgba(60,55,45,0.4)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return finish(c, true);
  });
}

/** Sky-glow window interior texture used for unlit/dark apartments. */
export function windowInteriorTexture(seed: number) {
  return cached('wint' + seed, () => {
    const { c, ctx } = canvas(128, 128);
    const n = makeNoise(seed);
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#0b0c0e');
    g.addColorStop(1, '#16171a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // curtains on some
    if (seed % 3 === 0) {
      ctx.fillStyle = seed % 2 ? '#3a2b24' : '#2a3036';
      ctx.fillRect(0, 0, 30 + (seed % 20), 128);
      ctx.fillRect(98 - (seed % 15), 0, 40, 128);
    }
    const img = ctx.getImageData(0, 0, 128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const k = 0.8 + n((i / 4) % 128 / 10, Math.floor(i / 4 / 128) / 10) * 0.4;
      img.data[i] *= k;
      img.data[i + 1] *= k;
      img.data[i + 2] *= k;
    }
    ctx.putImageData(img, 0, 0);
    return finish(c, true);
  });
}
