// node pack-hands.mjs <builddir> <outdir>: first-person arm as one small json (vertex data meshopt-coded, base64)
import fs from 'node:fs';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await S.ready; await E.ready;
const [dir, out] = process.argv.slice(2), M = JSON.parse(fs.readFileSync(dir + '/hands.json')), buf = fs.readFileSync(dir + '/hands.bin'), T = { float32: Float32Array, uint32: Uint32Array };
const A = (n) => { const [o, c, t] = M.arrays[n]; return new T[t](buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + c * 4)); };
const B = M.bones.length, KEEP = { skin: .62, sleeve: .3, cuff: 1 }, P = [], N = [], U = [], I = [], W = [], O = [], idx = [], parts = {}, SC = 0.45, q = (x, m) => Math.round(Math.max(-1, Math.min(1, x)) * m);
for (const k of M.parts) {
  const p = A(k + '_p'), n = A(k + '_n'), uv = A(k + '_uv'), w = A(k + '_w'), ao = A(k + '_ao'); let f = A(k + '_f'); const V = p.length / 3, at = new Float32Array(V * 5);
  for (let i = 0; i < V; i++) { at.set(n.subarray(i * 3, i * 3 + 3), i * 5); at[i * 5 + 3] = uv[i * 2]; at[i * 5 + 4] = uv[i * 2 + 1]; }
  if (KEEP[k] < 1) f = S.simplifyWithAttributes(f, p, 3, at, 5, [.3, .3, .3, .5, .5], null, Math.floor(f.length * KEEP[k] / 3) * 3, .02, [])[0];
  const map = new Map(), at0 = idx.length;
  for (const i of f) {
    if (!map.has(i)) {
      map.set(i, P.length / 4);
      P.push(q(p[i * 3] / SC, 32767), q(p[i * 3 + 1] / SC, 32767), q(p[i * 3 + 2] / SC, 32767), 0); N.push(q(n[i * 3], 127), q(n[i * 3 + 1], 127), q(n[i * 3 + 2], 127), 0);
      U.push(Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 65535), Math.round(Math.min(1, Math.max(0, uv[i * 2 + 1])) * 65535)); O.push(Math.round(ao[i] * 255), 0, 0, 0);
      const s = [...Array(B).keys()].map((b) => [w[i * B + b], b]).sort((a, b) => b[0] - a[0]).slice(0, 4), t = s.reduce((a, x) => a + x[0], 0), r = s.map((x) => Math.round((x[0] / t) * 255)); r[0] += 255 - r.reduce((a, x) => a + x, 0); I.push(...s.map((x) => x[1])); W.push(...r);
    }
    idx.push(map.get(i));
  }
  parts[k] = [at0, idx.length - at0]; console.log(k, 'tris', (idx.length - at0) / 3);
}
const lay = {}, ch = []; let off = 0;
const add = (name, a, stride, index) => { const b8 = new Uint8Array(a.buffer), b = index ? E.encodeIndexSequence(b8, a.length, 2) : E.encodeGltfBuffer(b8, b8.length / stride, stride, 'ATTRIBUTES'); lay[name] = [off, b.length, b8.length / stride, stride]; ch.push(Buffer.from(b)); off += b.length; };
add('p', new Int16Array(P), 8); add('n', new Int8Array(N), 4); add('uv', new Uint16Array(U), 4); add('si', new Uint8Array(I), 4); add('sw', new Uint8Array(W), 4); add('ao', new Uint8Array(O), 4); add('index', new Uint16Array(idx), 2, true);
fs.writeFileSync(out + '/hands.json', JSON.stringify({ scale: SC, bones: M.bones, joints: M.joints, axis: M.axis, len: M.len, parts, layout: lay, bin: Buffer.concat(ch).toString('base64') }));
for (const t of ['hand_light', 'hand_dark', 'hand_n']) fs.copyFileSync(`${dir}/${t}.webp`, `${out}/${t}.webp`);
console.log('bytes', off, 'verts', P.length / 4);
