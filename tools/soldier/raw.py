"""geo.npz -> plain arrays for pack.mjs"""
import sys, json, numpy as np
d = sys.argv[1]; g = np.load(d + '/geo.npz'); M = json.load(open(d + '/meta.json'))
nb, nh = len(g['uv']), len(g['huv'])
pos = np.concatenate([g['pos'], g['hpos']], 1); nor = np.concatenate([g['nor'], g['hnor']], 1); uv = np.concatenate([g['uv'], g['huv']]); w = np.concatenate([g['w'], g['hw']])
i = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, i, 1); q /= q.sum(1, keepdims=True); q = np.round(q * 255).astype(int); q[:, 0] += 255 - q.sum(1)
out = {}; f = open(d + '/raw.bin', 'wb'); off = 0
def dump(n, a):
    global off
    out[n] = [off, a.size, a.dtype.name]; b = a.tobytes(); f.write(b); off += len(b); r = -off % 4; f.write(b'\0' * r); off += r
dump('pos', pos.astype(np.float32)); dump('nor', nor.astype(np.float32)); dump('uv', uv.astype(np.float32)); dump('si', i.astype(np.uint8)); dump('sw', q.astype(np.uint8))
dump('ao', np.concatenate([g['ao'], g['hao']]).astype(np.float32)); parts = []
for k in g.files:
    if k[:2] == 'i_': dump(k, g[k].astype(np.uint32)); parts.append([k[2:], 0, k])
    if k[:2] == 'h_': dump(k, (g[k] + nb).astype(np.uint32)); parts.append([k[2:], 1, k])
json.dump(dict(M, arrays=out, parts=parts, verts=nb + nh, people=len(pos)), open(d + '/raw.json', 'w'))
