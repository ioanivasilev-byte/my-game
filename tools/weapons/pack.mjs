// node pack.mjs <bakedir (npz unpacked by unpack.py)> <outdir> : one json (meshopt, base64) per gun
import fs from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';
await E.ready;
const [dir, out] = process.argv.slice(2);
let all = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.geo.json'))) {
  const id = f.split('.')[0], H = JSON.parse(fs.readFileSync(`${dir}/${f}`)), buf = fs.readFileSync(`${dir}/${id}.geo.bin`);
  const F = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4); // per corner: p3 n3 uv2 t2
  let sc = 0; for (let i = 0; i < F.length; i += 10) for (let k = 0; k < 3; k++) sc = Math.max(sc, Math.abs(F[i + k]));
  const P = [], N = [], T = [], U = [], idx = [], runs = [], q = (x, m) => Math.round(Math.max(-1, Math.min(1, x)) * m);
  for (const [part, mat, from, n] of H.runs) {
    const map = new Map(), start = idx.length;
    for (let i = from; i < from + n; i++) {
      const o = i * 10, v = [q(F[o] / sc, 32767), q(F[o + 1] / sc, 32767), q(F[o + 2] / sc, 32767), 0], m = [q(F[o + 3], 127), q(F[o + 4], 127), q(F[o + 5], 127), 0], u = [Math.round(F[o + 6] * 65535), Math.round(F[o + 7] * 65535)], t = [q(F[o + 8] / 8, 32767), q(F[o + 9] / 8, 32767)];
      const key = [...v, ...m, ...u, ...t].join();
      let j = map.get(key);
      if (j === undefined) { j = P.length / 4; map.set(key, j); P.push(...v); N.push(...m); U.push(...u); T.push(...t); }
      idx.push(j);
    }
    runs.push([part, mat, start, idx.length - start]);
  }
  // only what is still used, in the order it is drawn
  const ren = new Map(), p = [], n = [], u = [], t = [], ix = idx.map((i) => { let j = ren.get(i); if (j === undefined) { j = ren.size; ren.set(i, j); p.push(...P.slice(i * 4, i * 4 + 4)); n.push(...N.slice(i * 4, i * 4 + 4)); u.push(...U.slice(i * 2, i * 2 + 2)); t.push(...T.slice(i * 2, i * 2 + 2)); } return j; });
  if (ren.size > 65535) throw new Error(id + ' too many vertices');
  const lay = {}, ch = []; let off = 0;
  const add = (name, a, stride, index) => { const b8 = new Uint8Array(a.buffer), b = index ? E.encodeIndexSequence(b8, a.length, 2) : E.encodeGltfBuffer(b8, b8.length / stride, stride, 'ATTRIBUTES'); lay[name] = [off, b.length, b8.length / stride, stride]; ch.push(Buffer.from(b)); off += b.length; };
  add('p', new Int16Array(p), 8); add('n', new Int8Array(n), 4); add('uv', new Int16Array(t), 4); add('bake', new Uint16Array(u), 4); add('index', new Uint16Array(ix), 2, true);
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ scale: sc, runs, layout: lay, bin: Buffer.concat(ch).toString('base64') }));
  all += off; console.log(id, 'tris', H.runs.reduce((a, r) => a + r[3] / 3, 0), '->', ix.length / 3, 'verts', ren.size, 'KB', off >> 10);
}
console.log('total KB', all >> 10);
