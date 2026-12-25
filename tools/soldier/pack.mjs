// node pack.mjs <builddir> <outdir>: LOD index lists + compact vertex data
import fs from 'node:fs';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await S.ready; await E.ready;
const [dir, out] = process.argv.slice(2);
const M = JSON.parse(fs.readFileSync(dir + '/raw.json')), buf = fs.readFileSync(dir + '/raw.bin');
const T = { float32: Float32Array, uint8: Uint8Array, uint32: Uint32Array };
const A = (n) => { const [o, c, t] = M.arrays[n]; return new T[t](buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + c * T[t].BYTES_PER_ELEMENT)); };
const V = M.verts, pos = A('pos'), nor = A('nor'), uv = A('uv'), si = A('si'), sw = A('sw'), ao = A('ao');
// armbands stand off the sleeve so that they stay visible on the simplified bodies too
{ const src = new Set(A('i_band')); for (let c = 0; c < M.people; c++) for (const i of src) for (let k = 0; k < 3; k++) pos[(c * V + i) * 3 + k] += nor[(c * V + i) * 3 + k] * .008; }
const p0 = pos.slice(0, V * 3), at = new Float32Array(V * 5);
for (let i = 0; i < V; i++) { at.set(nor.subarray(i * 3, i * 3 + 3), i * 5); at[i * 5 + 3] = uv[i * 2]; at[i * 5 + 4] = uv[i * 2 + 1]; }
// triangles kept per level: [ratio, ...]; 0 drops the part
const R = { uniform: [1, .42, .17, .07], boots: [.4, .12, .035, .015], gloves: [.62, .2, .045, .02], eyeband: [.9, .4, .14, .05], brow: [.7, .3, .12, .04], jaw: [.8, .35, .12, .045], throat: [.6, .4, .2, .1], eyes: [1, .6, 0, 0],
  vest: [.8, .35, .13, .05], helmet1: [1, .4, .15, .07], helmet2: [1, .4, .15, .07], balaclava: [.75, .3, .1, .04], gaiter: [.9, .35, .12, .05], scarf: [1, .45, .16, .07], mags: [1, .4, .13, 0], belt: [1, .5, .25, 0], knees: [1, .4, .15, 0], band: [1, 1, .6, .4], pack: [1, .4, .14, .06] };
const idx = [], parts = {}; let n = 0; const tot = [0, 0, 0, 0];
for (const [name, mat, key] of M.parts) {
  const src = A(key), r = R[name] ?? (M.detail.includes(name) ? [1, .35, 0, 0] : [1, .4, .12, 0]); parts[name] = { mat, lod: [] };
  for (let l = 0; l < 4; l++) {
    let f = src;
    if (r[l] === 0) { parts[name].lod.push([n, 0]); continue; }
    if (r[l] < 1) {
      const want = Math.max(3, Math.floor((src.length * r[l]) / 3) * 3);
      const face = mat === 1 || ['gaiter', 'balaclava'].includes(name), head = face && l < 3 ? ['LockBorder'] : [];
      f = S.simplifyWithAttributes(src, p0, 3, at, 5, [.25, .25, .25, .4, .4], null, want, l > 1 ? .2 : .04, l > 1 && !face ? ['Prune'] : head)[0];
      // far levels may also collapse across texture seams
      if (f.length > want * 1.2 && l > 1) f = S.simplifyWithAttributes(src, p0, 3, at, 5, [.2, .2, .2, .6, .6], null, want, .3, ['Permissive', ...head])[0];
    }
    f = Uint32Array.from(f); idx.push(f); parts[name].lod.push([n, f.length]); n += f.length; tot[l] += f.length / 3;
  }
}
console.log('all parts, triangles per level', tot, Object.entries(parts).map(([k, p]) => k + ' ' + p.lod.map((x) => x[1] / 3).join('/')).join(', '));
const I = new Uint16Array(n); { let o = 0; for (const f of idx) { I.set(f, o); o += f.length; } }
const lay = {}; const chunks = []; let off = 0;
const add = (name, data, stride) => { const b = E.encodeGltfBuffer(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), data.byteLength / stride, stride, 'ATTRIBUTES'); lay[name] = [off, b.length, data.byteLength / stride, stride]; chunks.push(b); off += b.length; const p = -off & 3; if (p) { chunks.push(new Uint8Array(p)); off += p; } };
const SC = 2.2, q = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
for (let c = 0; c < M.people; c++) {
  const P = new Int16Array(V * 4), N = new Int8Array(V * 4);
  for (let i = 0; i < V; i++) for (let k = 0; k < 3; k++) { P[i * 4 + k] = q(pos[(c * V + i) * 3 + k] / SC); N[i * 4 + k] = Math.round(nor[(c * V + i) * 3 + k] * 127); }
  add('p' + c, P, 8); add('n' + c, N, 4);
}
const U = new Uint16Array(V * 2); for (let i = 0; i < V * 2; i++) U[i] = Math.round(Math.max(0, Math.min(1, uv[i])) * 65535); add('uv', U, 4); add('si', si, 4); add('sw', sw, 4);
const AO = new Uint8Array(V * 4); for (let i = 0; i < V; i++) AO[i * 4] = Math.round(ao[i] * 255); add('ao', AO, 4);
{ const b = E.encodeIndexSequence(new Uint8Array(I.buffer), I.length, 2); lay.index = [off, b.length, I.length, 2]; chunks.push(b); off += b.length; }
const o = Buffer.alloc(off); { let p = 0; for (const c of chunks) { o.set(c, p); p += c.length; } }
fs.writeFileSync(out + '/soldier.bin', o);
fs.writeFileSync(out + '/soldier.json', JSON.stringify({ verts: V, scale: SC, bones: M.bones, parent: M.parent, joints: M.joints, parts, layout: lay }));
console.log('bytes', off);
