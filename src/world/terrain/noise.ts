// Small deterministic 2D gradient noise + fBm, no dependencies.

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

const grad = (ix: number, iy: number, x: number, y: number, seed: number) => {
  const a = hash(ix, iy, seed) * Math.PI * 2;
  return Math.cos(a) * (x - ix) + Math.sin(a) * (y - iy);
};

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export function noise2(x: number, y: number, seed = 1): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = fade(x - x0);
  const sy = fade(y - y0);
  const n0 = grad(x0, y0, x, y, seed);
  const n1 = grad(x0 + 1, y0, x, y, seed);
  const n2 = grad(x0, y0 + 1, x, y, seed);
  const n3 = grad(x0 + 1, y0 + 1, x, y, seed);
  const ix0 = n0 + sx * (n1 - n0);
  const ix1 = n2 + sx * (n3 - n2);
  return (ix0 + sy * (ix1 - ix0)) * 1.4; // ~[-1, 1]
}

export function fbm(x: number, y: number, octaves = 4, seed = 1): number {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += a * noise2(x * f, y * f, seed + i * 17);
    norm += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Seeded PRNG (mulberry32). */
export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
