import * as THREE from 'three';
import { rng } from '../terrain/noise';

/**
 * Procedural PBR texture generator. Every texture is painted on a canvas as an
 * albedo map plus a height map; a tangent-space normal map and a roughness
 * map are derived from them. All textures tile seamlessly.
 */

type Ctx = CanvasRenderingContext2D;

interface Painted {
  color: HTMLCanvasElement;
  height: HTMLCanvasElement;
}

const SIZE = 512;

function canvas(size = SIZE): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

const hsl = (h: number, s: number, l: number) => `hsl(${h},${s}%,${l}%)`;

/** Draw a shape at all wrap-around offsets so the texture tiles. */
function wrap(size: number, x: number, y: number, w: number, h: number, draw: (ox: number, oy: number) => void) {
  for (const ox of [-size, 0, size])
    for (const oy of [-size, 0, size]) {
      if (x + ox + w < 0 || x + ox > size || y + oy + h < 0 || y + oy > size) continue;
      draw(ox, oy);
    }
}

function speckle(ctx: Ctx, size: number, r: () => number, count: number, alpha: number, light: boolean) {
  for (let i = 0; i < count; i++) {
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const s = 1 + r() * 2.5;
    ctx.fillRect(r() * size, r() * size, s, s);
  }
}

/** Low-frequency blotches (dirt / weathering). */
function blotches(ctx: Ctx, size: number, r: () => number, count: number, color: string, alpha: number, radius: number) {
  for (let i = 0; i < count; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = radius * (0.4 + r());
    wrap(size, x - rad, y - rad, rad * 2, rad * 2, (ox, oy) => {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, color.replace('A', String(alpha * r())));
      g.addColorStop(1, color.replace('A', '0'));
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    });
  }
}

// ---------------------------------------------------------------- painters

function paintStoneWall(seed: number, base: [number, number, number]): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = hsl(base[0], base[1] * 0.6, base[2] * 0.55);
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#202020';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const rows = 9;
  const rowH = SIZE / rows;
  for (let row = 0; row < rows; row++) {
    let x = r() * 60;
    const y = row * rowH;
    while (x < SIZE + 60) {
      const w = rowH * (1.1 + r() * 1.6);
      const h = rowH * (0.86 + r() * 0.1);
      const gap = 3 + r() * 3;
      const l = base[2] + (r() - 0.5) * 18;
      const hue = base[0] + (r() - 0.5) * 14;
      const sat = base[1] * (0.6 + r() * 0.7);
      const rad = 6 + r() * 10;
      wrap(SIZE, x, y, w, h, (ox, oy) => {
        ctx.fillStyle = hsl(hue, sat, l);
        ctx.beginPath();
        ctx.roundRect(x + ox + gap / 2, y + oy + gap / 2 + (r() - 0.5) * 3, w - gap, h - gap, rad);
        ctx.fill();
        const g = hctx.createLinearGradient(x + ox, y + oy, x + ox, y + oy + h);
        g.addColorStop(0, '#9a9a9a');
        g.addColorStop(0.5, `rgb(${200 + r() * 40},${200},${200})`);
        g.addColorStop(1, '#8a8a8a');
        hctx.fillStyle = g;
        hctx.beginPath();
        hctx.roundRect(x + ox + gap / 2, y + oy + gap / 2, w - gap, h - gap, rad);
        hctx.fill();
      });
      x += w;
    }
  }
  speckle(ctx, SIZE, r, 9000, 0.18, false);
  speckle(ctx, SIZE, r, 6000, 0.12, true);
  speckle(hctx, SIZE, r, 7000, 0.25, false);
  blotches(ctx, SIZE, r, 40, 'rgba(60,70,40,A)', 0.18, 50);
  blotches(ctx, SIZE, r, 30, 'rgba(30,25,20,A)', 0.2, 70);
  return { color: c, height: hc };
}

function paintBrick(seed: number, hue: number, light: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = hsl(35, 12, 62);
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#303030';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const rows = 16;
  const bh = SIZE / rows;
  const bw = SIZE / 4;
  for (let row = 0; row < rows; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let i = -1; i < 5; i++) {
      const x = i * bw + off;
      const y = row * bh;
      const l = light + (r() - 0.5) * 14;
      const hh = hue + (r() - 0.5) * 10;
      ctx.fillStyle = hsl(hh, 45 + r() * 20, l);
      ctx.fillRect(x + 2.5, y + 2.5, bw - 5, bh - 5);
      // burnt edge
      ctx.fillStyle = `rgba(40,15,10,${0.15 + r() * 0.25})`;
      ctx.fillRect(x + 2.5, y + bh - 7, bw - 5, 4.5);
      hctx.fillStyle = `rgb(${190 + r() * 40},0,0)`.replace(',0,0', `,${200},${200}`);
      hctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }
  speckle(ctx, SIZE, r, 14000, 0.2, false);
  speckle(ctx, SIZE, r, 5000, 0.1, true);
  speckle(hctx, SIZE, r, 9000, 0.3, false);
  blotches(ctx, SIZE, r, 30, 'rgba(20,20,20,A)', 0.2, 60);
  return { color: c, height: hc };
}

function paintPlaster(seed: number, h: number, s: number, l: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = hsl(h, s, l);
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, SIZE, SIZE);
  blotches(ctx, SIZE, r, 90, 'rgba(120,100,70,A)', 0.12, 60);
  blotches(ctx, SIZE, r, 50, 'rgba(255,250,235,A)', 0.15, 50);
  blotches(hctx, SIZE, r, 120, 'rgba(255,255,255,A)', 0.15, 30);
  blotches(hctx, SIZE, r, 120, 'rgba(0,0,0,A)', 0.15, 30);
  speckle(ctx, SIZE, r, 12000, 0.08, false);
  speckle(hctx, SIZE, r, 20000, 0.25, false);
  speckle(hctx, SIZE, r, 20000, 0.25, true);
  // a few cracks
  ctx.strokeStyle = 'rgba(60,50,40,0.35)';
  hctx.strokeStyle = 'rgba(0,0,0,0.6)';
  for (let i = 0; i < 6; i++) {
    let x = r() * SIZE;
    let y = r() * SIZE;
    ctx.beginPath();
    hctx.beginPath();
    ctx.moveTo(x, y);
    hctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.5) * 30;
      y += r() * 20;
      ctx.lineTo(x, y);
      hctx.lineTo(x, y);
    }
    ctx.stroke();
    hctx.stroke();
  }
  return { color: c, height: hc };
}

function paintWood(seed: number, h: number, s: number, l: number, planks: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  const pw = SIZE / planks;
  for (let p = 0; p < planks; p++) {
    const ll = l + (r() - 0.5) * 10;
    ctx.fillStyle = hsl(h + (r() - 0.5) * 6, s, ll);
    ctx.fillRect(p * pw, 0, pw, SIZE);
    hctx.fillStyle = '#b0b0b0';
    hctx.fillRect(p * pw, 0, pw, SIZE);
    // grain lines along V
    for (let g = 0; g < 26; g++) {
      const x = p * pw + r() * pw;
      ctx.strokeStyle = `rgba(30,18,8,${0.1 + r() * 0.25})`;
      ctx.lineWidth = 0.6 + r() * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= SIZE; y += 32) ctx.lineTo(x + Math.sin(y * 0.02 + g) * 2.5, y);
      ctx.stroke();
      hctx.strokeStyle = `rgba(0,0,0,${0.15 + r() * 0.2})`;
      hctx.lineWidth = 1;
      hctx.beginPath();
      hctx.moveTo(x, 0);
      hctx.lineTo(x, SIZE);
      hctx.stroke();
    }
    // knots
    for (let k = 0; k < 2; k++) {
      if (r() < 0.5) continue;
      const kx = p * pw + pw * (0.2 + r() * 0.6);
      const ky = r() * SIZE;
      ctx.fillStyle = 'rgba(40,22,10,0.55)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 3 + r() * 4, 6 + r() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planks > 1) {
      ctx.fillStyle = 'rgba(15,8,4,0.85)';
      ctx.fillRect(p * pw, 0, 3, SIZE);
      hctx.fillStyle = '#000';
      hctx.fillRect(p * pw, 0, 4, SIZE);
      // plank end joints
      const jy = r() * SIZE;
      ctx.fillRect(p * pw, jy, pw, 2);
      hctx.fillRect(p * pw, jy, pw, 3);
    }
  }
  blotches(ctx, SIZE, r, 40, 'rgba(20,20,15,A)', 0.25, 60);
  speckle(ctx, SIZE, r, 6000, 0.12, false);
  return { color: c, height: hc };
}

function paintRoofTiles(seed: number, h: number, s: number, l: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = hsl(h, s * 0.8, l * 0.45);
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#000';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const cols = 8;
  const rows = 8;
  const tw = SIZE / cols;
  const th = SIZE / rows;
  // V grows toward the ridge. Draw from ridge (top of canvas = high v?) – rows overlap downward.
  for (let row = 0; row < rows; row++) {
    const off = row % 2 ? tw / 2 : 0;
    for (let i = -1; i <= cols; i++) {
      const x = i * tw + off;
      const y = row * th;
      const ll = l + (r() - 0.5) * 16;
      const hh = h + (r() - 0.5) * 8;
      wrap(SIZE, x, y - 4, tw, th + 8, (ox, oy) => {
        // Rounded clay tile (barrel), lit from top
        const g = ctx.createLinearGradient(x + ox, 0, x + ox + tw, 0);
        g.addColorStop(0, hsl(hh, s, ll * 0.55));
        g.addColorStop(0.35, hsl(hh, s, ll * 1.08));
        g.addColorStop(0.6, hsl(hh, s, ll));
        g.addColorStop(1, hsl(hh, s, ll * 0.5));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x + ox + 1.5, y + oy, tw - 3, th + 2, [2, 2, tw / 2.2, tw / 2.2]);
        ctx.fill();
        // shadow cast by the row above
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x + ox + 1.5, y + oy, tw - 3, 4);
        const hg = hctx.createLinearGradient(x + ox, 0, x + ox + tw, 0);
        hg.addColorStop(0, '#404040');
        hg.addColorStop(0.45, '#f0f0f0');
        hg.addColorStop(1, '#404040');
        hctx.fillStyle = hg;
        hctx.beginPath();
        hctx.roundRect(x + ox + 1.5, y + oy, tw - 3, th + 2, [2, 2, tw / 2.2, tw / 2.2]);
        hctx.fill();
        const vg = hctx.createLinearGradient(0, y + oy, 0, y + oy + th);
        vg.addColorStop(0, 'rgba(0,0,0,0.5)');
        vg.addColorStop(1, 'rgba(0,0,0,0)');
        hctx.fillStyle = vg;
        hctx.fillRect(x + ox, y + oy, tw, th);
      });
    }
  }
  blotches(ctx, SIZE, r, 50, 'rgba(50,55,35,A)', 0.25, 50); // moss / lichen
  blotches(ctx, SIZE, r, 40, 'rgba(15,10,8,A)', 0.25, 60);
  speckle(ctx, SIZE, r, 8000, 0.15, false);
  return { color: c, height: hc };
}

function paintSlate(seed: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = '#2a2c30';
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#000';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const rows = 10;
  const th = SIZE / rows;
  for (let row = 0; row < rows; row++) {
    let x = row % 2 ? -20 : 0;
    while (x < SIZE) {
      const w = 40 + r() * 30;
      const l = 30 + r() * 14;
      ctx.fillStyle = hsl(210 + r() * 20, 3 + r() * 4, l - 6);
      ctx.fillRect(x + 1.5, row * th, w - 3, th + 3);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(x + 1.5, row * th, w - 3, 3);
      const g = hctx.createLinearGradient(0, row * th, 0, row * th + th);
      g.addColorStop(0, '#606060');
      g.addColorStop(1, '#d0d0d0');
      hctx.fillStyle = g;
      hctx.fillRect(x + 1.5, row * th, w - 3, th);
      x += w;
    }
  }
  blotches(ctx, SIZE, r, 40, 'rgba(110,120,90,A)', 0.2, 40);
  speckle(ctx, SIZE, r, 9000, 0.15, true);
  return { color: c, height: hc };
}

function paintCobble(seed: number, lightness: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = hsl(35, 10, 24);
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#000';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const n = 11;
  const cs = SIZE / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = i * cs + cs / 2 + (r() - 0.5) * cs * 0.35;
      const y = j * cs + cs / 2 + (r() - 0.5) * cs * 0.35;
      const rx = cs * (0.4 + r() * 0.1);
      const ry = cs * (0.38 + r() * 0.1);
      const rot = r() * Math.PI;
      const l = lightness + (r() - 0.5) * 16;
      const hue = 30 + (r() - 0.5) * 30;
      wrap(SIZE, x - rx, y - rx, rx * 2, rx * 2, (ox, oy) => {
        const g = ctx.createRadialGradient(x + ox - rx * 0.3, y + oy - ry * 0.3, 1, x + ox, y + oy, rx * 1.1);
        g.addColorStop(0, hsl(hue, 10, l + 10));
        g.addColorStop(1, hsl(hue, 10, l - 8));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
        const hg = hctx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, rx);
        hg.addColorStop(0, '#ffffff');
        hg.addColorStop(1, '#303030');
        hctx.fillStyle = hg;
        hctx.beginPath();
        hctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
        hctx.fill();
      });
    }
  speckle(ctx, SIZE, r, 9000, 0.15, false);
  blotches(ctx, SIZE, r, 30, 'rgba(70,80,40,A)', 0.15, 40);
  return { color: c, height: hc };
}

function paintFlagstone(seed: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = '#4a463e';
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#000';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const n = 4;
  const cs = SIZE / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n * 2; j++) {
      const w = j % 2 ? cs : cs;
      const x = i * cs + (j % 2 ? cs / 2 : 0);
      const y = (j * cs) / 2;
      const l = 55 + (r() - 0.5) * 14;
      wrap(SIZE, x, y, w, cs / 2, (ox, oy) => {
        ctx.fillStyle = hsl(38 + (r() - 0.5) * 10, 9, l);
        ctx.fillRect(x + ox + 3, y + oy + 3, w - 6, cs / 2 - 6);
        hctx.fillStyle = '#d0d0d0';
        hctx.fillRect(x + ox + 3, y + oy + 3, w - 6, cs / 2 - 6);
      });
    }
  speckle(ctx, SIZE, r, 12000, 0.15, false);
  speckle(hctx, SIZE, r, 9000, 0.3, false);
  blotches(ctx, SIZE, r, 40, 'rgba(30,25,20,A)', 0.18, 50);
  return { color: c, height: hc };
}

function paintCrop(seed: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  ctx.fillStyle = '#5b4528';
  ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#000';
  hctx.fillRect(0, 0, SIZE, SIZE);
  const rows = 8;
  const rw = SIZE / rows;
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < 900; k++) {
      const x = i * rw + rw * 0.15 + r() * rw * 0.7;
      const y = r() * SIZE;
      ctx.strokeStyle = hsl(40 + r() * 12, 55 + r() * 20, 45 + r() * 22);
      ctx.lineWidth = 1 + r();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 4, y - 6 - r() * 6);
      ctx.stroke();
      hctx.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`;
      hctx.fillRect(x, y - 6, 2, 6);
    }
  }
  return { color: c, height: hc };
}

function paintCloth(seed: number, a: string, b: string): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas();
  const [hc, hctx] = canvas();
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? a : b;
    ctx.fillRect((i * SIZE) / stripes, 0, SIZE / stripes, SIZE);
  }
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y += 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, SIZE, 1);
  }
  blotches(ctx, SIZE, r, 30, 'rgba(60,50,30,A)', 0.2, 60);
  return { color: c, height: hc };
}

function paintNoise(seed: number, h: number, s: number, l: number, spread: number): Painted {
  const r = rng(seed);
  const [c, ctx] = canvas(256);
  const [hc, hctx] = canvas(256);
  ctx.fillStyle = hsl(h, s, l);
  ctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 256, 256);
  blotches(ctx, 256, r, 60, 'rgba(0,0,0,A)', spread, 25);
  blotches(ctx, 256, r, 60, 'rgba(255,255,255,A)', spread * 0.6, 25);
  speckle(ctx, 256, r, 5000, 0.2, false);
  speckle(hctx, 256, r, 6000, 0.4, true);
  speckle(hctx, 256, r, 6000, 0.4, false);
  return { color: c, height: hc };
}

// ------------------------------------------------------------- map builders

function normalFromHeight(hc: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const size = hc.width;
  const src = hc.getContext('2d')!.getImageData(0, 0, size, size).data;
  const [out, octx] = canvas(size);
  const img = octx.createImageData(size, size);
  const H = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  octx.putImageData(img, 0, 0);
  return out;
}

function roughnessFromHeight(hc: HTMLCanvasElement, base: number, range: number): HTMLCanvasElement {
  const size = hc.width;
  const src = hc.getContext('2d')!.getImageData(0, 0, size, size).data;
  const [out, octx] = canvas(size);
  const img = octx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    // crevices are rougher
    const v = Math.min(1, Math.max(0, base + (1 - src[i * 4] / 255) * range)) * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

export interface PBRSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

function toTex(c: HTMLCanvasElement, srgb: boolean, anisotropy: number) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function makeSet(p: Painted, normalStrength: number, rough: [number, number], worldSize: number): PBRSet {
  const map = toTex(p.color, true, 8);
  const normalMap = toTex(normalFromHeight(p.height, normalStrength), false, 8);
  const roughnessMap = toTex(roughnessFromHeight(p.height, rough[0], rough[1]), false, 4);
  for (const t of [map, normalMap, roughnessMap]) t.repeat.set(1 / worldSize, 1 / worldSize);
  return { map, normalMap, roughnessMap };
}

export type TextureName =
  | 'stone'
  | 'stoneLight'
  | 'brick'
  | 'brickDark'
  | 'plaster'
  | 'plasterWarm'
  | 'timber'
  | 'planks'
  | 'roofRed'
  | 'roofBrown'
  | 'slate'
  | 'cobble'
  | 'flagstone'
  | 'crop'
  | 'clothRed'
  | 'clothGreen'
  | 'soil'
  | 'iron'
  | 'hay';

let cache: Record<TextureName, PBRSet> | null = null;

/** Generates (once) all procedural PBR texture sets. `worldSize` = metres per tile. */
export function getTextures(): Record<TextureName, PBRSet> {
  if (cache) return cache;
  cache = {
    stone: makeSet(paintStoneWall(11, [35, 10, 52]), 5, [0.75, 0.25], 2.4),
    stoneLight: makeSet(paintStoneWall(17, [40, 14, 64]), 5, [0.7, 0.25], 2.6),
    brick: makeSet(paintBrick(21, 10, 38), 4, [0.72, 0.25], 1.6),
    brickDark: makeSet(paintBrick(23, 18, 30), 4, [0.75, 0.2], 1.6),
    plaster: makeSet(paintPlaster(31, 40, 22, 80), 2, [0.85, 0.12], 3),
    plasterWarm: makeSet(paintPlaster(33, 36, 38, 72), 2, [0.85, 0.12], 3),
    timber: makeSet(paintWood(41, 24, 32, 20, 1), 3, [0.7, 0.25], 1.2),
    planks: makeSet(paintWood(43, 28, 35, 32, 4), 3, [0.72, 0.25], 1.6),
    roofRed: makeSet(paintRoofTiles(51, 10, 58, 40), 6, [0.6, 0.35], 1.6),
    roofBrown: makeSet(paintRoofTiles(53, 22, 38, 28), 6, [0.62, 0.35], 1.6),
    slate: makeSet(paintSlate(55), 5, [0.45, 0.4], 1.6),
    cobble: makeSet(paintCobble(61, 46), 6, [0.7, 0.3], 1.6),
    flagstone: makeSet(paintFlagstone(63), 4, [0.72, 0.25], 3),
    crop: makeSet(paintCrop(71), 3, [0.9, 0.1], 2),
    clothRed: makeSet(paintCloth(81, '#8e2f25', '#d9cbb0'), 1, [0.95, 0.05], 2),
    clothGreen: makeSet(paintCloth(83, '#3f5a3a', '#d9cbb0'), 1, [0.95, 0.05], 2),
    soil: makeSet(paintNoise(91, 28, 35, 22, 0.3), 3, [0.95, 0.05], 2),
    iron: makeSet(paintNoise(93, 20, 6, 20, 0.35), 2, [0.45, 0.3], 1),
    hay: makeSet(paintWood(95, 45, 55, 58, 1), 2, [0.95, 0.05], 0.8),
  };
  return cache;
}
