// Card outlines, simplified stems and pictures -> public/assets/trees. usage: node pack.mjs <scans> <baked> <python with PIL> <set>...
import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [, , scans, dir, py, ...sets] = process.argv, OUT = new URL('../../public/assets/trees/', import.meta.url).pathname;
const BARK = {
  fir: ['fir_sapling_medium/textures/fir_sapling_medium_branches', 'fir_tree_01/textures/fir_tree_01_trunk_a', 'fir_tree_01/textures/fir_tree_01_trunk_b'],
  firsnow: ['fir_sapling_medium/textures/fir_sapling_medium_branches', 'fir_tree_01/textures/fir_tree_01_trunk_a', 'fir_sapling_medium/textures/fir_sapling_medium_branches'],
  leaf: ['tree_small_02/textures/tree_small_02', 'island_tree_01/textures/island_tree_01'],
  autumn: ['tree_small_02/textures/tree_small_02', 'island_tree_01/textures/island_tree_01'],
};
fs.mkdirSync(OUT, { recursive: true });
await S.ready;
const img = (src, dst, size, q) => execFileSync(py, ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]);s=int(sys.argv[3]);i=i.convert("RGBA" if i.mode=="RGBA" else "RGB");i=i.resize((s,s),Image.LANCZOS) if s and i.width!=s else i;i.save(sys.argv[2],quality=int(sys.argv[4]),alpha_quality=90,method=5,exact=True)', src, dst, String(size), String(q)]);
const f32 = (f) => new Float32Array(new Uint8Array(fs.readFileSync(f)).buffer), r = (a, k) => Array.from(a, (v) => Math.round(v * k) / k);
for (const n of sets) {
  const trees = JSON.parse(fs.readFileSync(`${dir}/${n}.raw.json`)), out = [];
  for (const [i, t] of trees.entries()) {
    const e = { height: t.height, stem: t.stem.map((s) => r(s, 1000)), cards: t.cards.map(([p, u]) => [r(p.flat(), 1000), r(u.flat(), 1e5)]), far: t.far.map(([p, u]) => [r(p.flat(), 1000), r(u.flat(), 1e5)]) };
    if (t.trunk) {
      const P = f32(`${dir}/${t.trunk}.p`), U = f32(`${dir}/${t.trunk}.uv`), C = f32(`${dir}/${t.trunk}.s`), I = new Uint32Array(new Uint8Array(fs.readFileSync(`${dir}/${t.trunk}.i`)).buffer);
      const [res] = S.simplifyWithAttributes(I, P, 3, U, 2, [0.4, 0.4], null, (n.startsWith('fir') ? 420 : 900) * 3, 0.05, ['Prune']);
      const map = new Map(), idx = [], p = [], u = [], c = [];
      for (const v of res) {
        if (!map.has(v)) {
          map.set(v, map.size);
          p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
          u.push(U[v * 2], U[v * 2 + 1]);
          c.push(C[v]);
        }
        idx.push(map.get(v));
      }
      const src = BARK[n][i], tag = src.split('/').pop();
      e.trunk = { p: r(p, 1000), uv: r(u, 1e4), c: r(c, 100), i: idx, map: tag };
      if (!fs.existsSync(`${OUT}${tag}.webp`)) {
        img(`${scans}/${src}_diff_1k.jpg`, `${OUT}${tag}.webp`, 1024, 80);
        img(`${scans}/${src}_nor_gl_1k.jpg`, `${OUT}${tag}_nor.webp`, 512, 82);
      }
    }
    out.push(e);
    console.log(n, i, 'cards', e.cards.length, 'stem tris', (e.trunk?.i.length ?? 0) / 3);
  }
  fs.writeFileSync(`${OUT}${n}.json`, JSON.stringify(out));
  img(`${dir}/${n}.png`, `${OUT}${n}.webp`, 0, 82);
}
