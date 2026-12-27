"""First-person arm: bare hand with every finger, forearm and a rolled sleeve. python hands.py <builddir> <outdir>
Modelled once (right side) in the frame of the hand: wrist at the origin, -Y along the fingers, -Z to the thumb."""
import sys, os, json
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy import ndimage as nd
import mh

OUT, TEX = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
v = mh.morph(muscle=.72, weight=.48, height=.55, race={'caucasian': 1}); v *= 18.0 / v[mh.BASE_BODY, 1].max(); G = mh.to_game(v)
FING = ['thumb', 'index', 'mid', 'ring', 'pinky']
BONES = ['farm', 'twist', 'hand'] + [f'{f}{k}' for f in FING for k in (1, 2, 3)]
def head(b): return mh.to_game(mh.joint(v, mh.RIG['bones'][b + '.R']['head']))
def tail(b): return mh.to_game(mh.joint(v, mh.RIG['bones'][b + '.R']['tail']))
J = {'farm': head('lowerarm01'), 'twist': head('lowerarm02'), 'hand': head('wrist')}
for i, f in enumerate(FING):
    for k in (1, 2, 3): J[f'{f}{k}'] = head(f'finger{i + 1}-{k}')
    J[f'{f}4'] = tail(f'finger{i + 1}-3')
unit = lambda a: a / np.linalg.norm(a)
Y = unit(J['hand'] - J['mid1']); Z = -(J['index1'] - J['pinky1']); Z = unit(Z - Y * (Z @ Y)); X = np.cross(Y, Z); R = np.stack([X, Y, Z], 1)
loc = lambda p: (np.asarray(p) - J['hand']) @ R
W = np.zeros((mh.NB, len(BONES))); NAMES = {'lowerarm01': 0, 'lowerarm02': 1, 'wrist': 2, 'upperarm01': 0, 'upperarm02': 0, **{f'metacarpal{i}': 2 for i in range(1, 5)}}
for i in range(5):
    for k in (1, 2, 3): NAMES[f'finger{i + 1}-{k}'] = 3 + i * 3 + k - 1
for b, l in json.load(open(mh.MH + '/rigs/default_weights.mhw'))['weights'].items():
    n, _, s = b.partition('.')
    if s == 'R' and n in NAMES:
        for i, x in l: W[int(i), NAMES[n]] += x


def quads(path, group=None):
    f, u, vt, g = [], [], [], ''
    for l in open(path, errors='ignore'):
        p = l.split()
        if not p: continue
        if p[0] == 'g': g = p[1] if len(p) > 1 else ''
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'f' and (group is None or g == group):
            a = [q.split('/') for q in p[1:]]; f.append([int(q[0]) - 1 for q in a]); u.append([int(q[1]) - 1 for q in a])
    return f, u, np.array(vt)


def mesh(P, faces, fuv, vt, w, sub):
    """subdivided bmesh with uv and weights"""
    keep = [k for k, f in enumerate(faces) if w[f].sum(1).min() > .35]; vs = sorted({i for k in keep for i in faces[k]}); m = {i: n for n, i in enumerate(vs)}
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(P[i]) for i in vs], [], [[m[i] for i in faces[k]] for k in keep]); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
    uvl = me.uv_layers.new(name='uv'); uvl.data.foreach_set('uv', np.array([vt[i] for k in keep for i in fuv[k]], np.float32).ravel())
    for b in BONES: ob.vertex_groups.new(name=b)
    for n, i in enumerate(vs):
        for b in np.nonzero(w[i])[0]: ob.vertex_groups[int(b)].add([n], float(w[i, b]), 'REPLACE')
    md = ob.modifiers.new('s', 'SUBSURF'); md.levels = sub; md.uv_smooth = 'PRESERVE_BOUNDARIES' if hasattr(md, 'uv_smooth') else md.uv_smooth
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); return bm


A = loc(J['farm']); L = np.linalg.norm(A); AX = A / L  # from the wrist to the elbow
T = lambda co: float(np.asarray(co) @ AX) / L  # 0 wrist .. 1 elbow
def cut(bm, t, keep_above):
    n = Vector(AX) * (1 if keep_above else -1)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(AX) * L * t, plane_no=n, clear_inner=True)


parts = {}
def take(name, bm, uvf):
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.ensure_lookup_table(); bm.normal_update()
    ul = bm.loops.layers.uv[0]; dl = bm.verts.layers.deform[0]; idx = {}; P, N, U, S, F = [], [], [], [], []
    for f in bm.faces:
        t = []
        for l in f.loops:
            uv = tuple(np.round(l[ul].uv, 5)); k = (l.vert.index, uv)
            if k not in idx:
                idx[k] = len(P); P.append(tuple(l.vert.co)); N.append(tuple(l.vert.normal)); U.append(uv); d = l.vert[dl]; S.append([d.get(b, 0) for b in range(len(BONES))])
            t.append(idx[k])
        F.append(t)
    w = np.array(S); w[w.sum(1) == 0, 0] = 1; parts[name] = dict(p=np.array(P), n=np.array(N), uv=uvf(np.array(U)), w=w / w.sum(1, keepdims=True), f=np.array(F)); print(name, len(P), 'verts', len(F), 'tris')


P = loc(G)
bf, bu, bvt = quads(mh.MH + '/3dobjs/base.obj', 'body')
skin = mesh(P, bf, bu, bvt, W, 1); cut(skin, .80, False)
# --- sleeve: the uniform up to mid forearm, its end rolled up twice
clo = mh.Clo(mh.SYS + '/clothes/male_casualsuit05'); cp = loc(mh.to_game(clo.fit(v))); cw = clo.weights(W + 1e-12); keepw = (W[clo.i] * np.clip(clo.w, 0, None)[:, :, None]).sum(1)
objf = [f for f in os.listdir(clo.dir) if f.endswith('.obj')][0]; cf, cu, cvt = quads(clo.dir + '/' + objf)
rng = np.random.default_rng(3); ph = rng.uniform(0, 6.28, (6, 2))
def folds(co):
    c = np.asarray(co); a = np.arctan2(c[0] - AX[0] * (c @ AX), c[2] - AX[2] * (c @ AX)); t = T(c)
    return sum(np.sin(a * (k + 1) + ph[k, 0] + t * (14 + 9 * k)) * (0.0022 / (k * .6 + 1)) for k in range(6))
END, TOP = .50, .73
def radial(co): c = np.asarray(co); r = c - AX * (c @ AX); return r / max(np.linalg.norm(r), 1e-9)
centre = None
def sleeve(lo, hi, shape):
    bm = mesh(cp, cf, cu, cvt, keepw, 2); cut(bm, lo, True)
    if hi: cut(bm, hi, False)
    for q in bm.verts:
        s = shape(T(q.co)); q.co += Vector(radial(q.co) * (s + folds(q.co)))
    return bm
main = sleeve(TOP - .04, None, lambda t: .004)
cuff = sleeve(END, TOP, lambda t: .004 + .0085 * np.sqrt(max(0, np.sin(np.pi * np.clip((t - END) / (TOP - END), 0, 1)))) + .0035 * np.sqrt(max(0, np.sin(np.pi * np.clip((t - END) / (TOP - END) * 2 % 1, 0, 1)))))

# --- textures: the hand and the forearm get their own, larger squares
hand_uv = [bvt[bu[k]] for k, f in enumerate(bf) if W[f][:, 2:].sum(1).min() > .5]; q = np.concatenate(hand_uv); h0, h1 = q.min(0), q.max(0); print('hand uv', h0, h1)
arm_uv = np.concatenate([bvt[bu[k]] for k, f in enumerate(bf) if W[f].sum(1).min() > .5 and T(P[f].mean(0)) < .85 and not ((bvt[bu[k]] >= h0 - 1e-4).all() and (bvt[bu[k]] <= h1 + 1e-4).all())]); a0, a1 = arm_uv.min(0), arm_uv.max(0); print('arm uv', a0, a1)
N = 1024; hs = np.array([.985, .985 * .70]); as_ = np.array([.985, .275])
def reg(u):
    inh = ((u >= h0 - 1e-3) & (u <= h1 + 1e-3)).all(1)[:, None]
    H = (u - h0) / (h1 - h0) * hs + .007; Q = np.clip((u - a0) / (a1 - a0), 0, 1) * as_ + [.007, .715]; r = np.where(inh, H, Q); return np.stack([r[:, 0], 1 - r[:, 1]], 1)
take('skin', skin, reg)
S = 1280 / 2048; cloth = lambda u: np.stack([np.clip(u[:, 0], 0, 1) * S, (1 - np.clip(u[:, 1], 0, 1)) * S], 1)
take('sleeve', main, cloth); take('cuff', cuff, cloth)

s = parts['skin']; tr = s['f']
def raster(uv, attrs):
    out = np.zeros((N, N, attrs.shape[1]), np.float32); cov = np.zeros((N, N), bool); Q = uv * N - .5
    for t in tr:
        a, b, c = Q[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, N - 1), min(y1, N - 1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0: continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2; m = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
        if m.any(): out[y[m], x[m]] = w0[m][:, None] * attrs[t[0]] + w1[m][:, None] * attrs[t[1]] + w2[m][:, None] * attrs[t[2]]; cov[y[m], x[m]] = True
    return out, cov
ras, cov = raster(s['uv'], np.concatenate([s['p'], s['n']], 1)); pos, nor = ras[..., :3], ras[..., 3:]
bl = nd.distance_transform_edt(~cov, return_indices=True)[1]; bleed = lambda a: a[bl[0], bl[1]]
pos, nor = bleed(pos), bleed(nor)
# inverse of reg: where each texel comes from in the source skins
yy, xx = np.mgrid[0:N, 0:N]; uu = np.stack([(xx + .5) / N, 1 - (yy + .5) / N], -1); inh = uu[..., 1:] < .70
src = np.where(inh, (uu - .007) / hs * (h1 - h0) + h0, (uu - [.007, .715]) / as_ * (a1 - a0) + a0)
def sample(im, order=3):
    a = np.asarray(im.convert('RGB'), np.float32); M = a.shape[0]; c = [(1 - src[..., 1]) * M - .5, src[..., 0] * M - .5]; return np.stack([nd.map_coordinates(a[..., k], c, order=order, mode='nearest') for k in range(3)], -1)
NOI = nd.gaussian_filter(rng.normal(size=(96, 96, 96)).astype(np.float32), .8, mode='wrap'); NOI /= NOI.std()
noise = lambda f, o=(0, 0, 0): nd.map_coordinates(NOI, [(pos[..., k] * f + o[k]) % 96 for k in range(3)], order=1, mode='grid-wrap')
JL = {k: loc(p) for k, p in J.items()}; back = np.clip((nor @ np.array([1., 0, 0])) * 1.0, -1, 1)
# which side of the hand is the back: knuckle bones lie nearer to it
bk = np.sign(np.mean([(s['n'][np.argsort(np.linalg.norm(s['p'] - JL[f + '2'], axis=1))[:12]][:, 0]).mean() for f in FING[1:]]) or 1); palm = JL['mid4'] - (JL['mid1'] + JL['mid2']) / 2; bk = -np.sign(palm[0]) or 1; print('back of the hand toward x', bk)
back = np.clip(nor[..., 0] * bk * 1.4, 0, 1)
crease = np.zeros((N, N), np.float32); red = np.zeros((N, N), np.float32)
for f in FING:
    for k in (2, 3):
        c = JL[f'{f}{k}']; d = unit(JL[f'{f}{k + 1}'] - JL[f'{f}{k - 1}']); r = pos - c; al = r @ d; rad = np.linalg.norm(r - al[..., None] * d, axis=-1); near = np.exp(-(rad / .014) ** 4)
        wob = noise(260) * .0005
        for o in (-.0032, -.0011, .0010, .0030): crease = np.maximum(crease, near * np.exp(-((al - o + wob) / .00042) ** 2) * (.45 + .55 * back))
        red += near * np.exp(-(al / .007) ** 2) * back * .8
    c = JL[f + '1']; red += np.exp(-(np.linalg.norm(pos - c, axis=-1) / .016) ** 2) * back * .7
# veins on the back of the hand and the forearm
wv = pos[..., 2] * 190 + noise(38) * 1.7 + pos[..., 1] * 26; vein = np.clip(1 - np.abs(np.sin(wv * .5)) * 5, 0, 1) * back * np.clip((pos[..., 1] + .075) / .03, 0, 1) * np.clip(noise(30, (9, 4, 2)) * .7 + .5, 0, 1); vein = nd.gaussian_filter(vein, 2)
tend = np.zeros((N, N), np.float32)
for f in FING[1:]:
    a, b = JL['hand'] * 0 + [0, 0, 0], JL[f + '1']; d = unit(b - a); r = pos - a; al = r @ d; rad = np.linalg.norm((r - al[..., None] * d)[..., 1:], axis=-1); tend = np.maximum(tend, np.exp(-(rad / .0032) ** 2) * back * np.clip(al / .02, 0, 1) * np.clip((np.linalg.norm(b) - al) / .012, 0, 1))
pores = noise(1500) * .5 + noise(850, (3, 5, 7)) * .5; lines = np.abs(noise(420, (1, 2, 3))); fine = np.clip(1 - lines * 5, 0, 1)
mott = noise(75, (5, 1, 8)) * .5 + noise(32, (2, 7, 1)) * .5
height = pores * .10 - fine * .22 - crease * 1.5 + vein * 1.1 + tend * 1.6
height = nd.gaussian_filter(np.where(cov, height, bleed(height)), .7)
gx, gy = nd.sobel(height, 1) / 8, nd.sobel(height, 0) / 8
nm = np.asarray(Image.open(mh.PACKS + '/skins02/skins/mindfront_aksel_skin/Aksel_Skin_NRM.png').convert('RGB')); n0 = sample(Image.fromarray(nm)) / 127.5 - 1
n = np.stack([n0[..., 0] * .5 - gx * 1.7, -n0[..., 1] * .5 - gy * 1.7, np.ones((N, N))], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
save = lambda a, name, q=88: Image.fromarray(np.clip(bleed(a), 0, 255).astype(np.uint8)).save(f'{TEX}/{name}.webp', quality=q, method=6)
save((n * .5 + .5) * 255, 'hand_n', 86)
for name, file, k in [('light', 'young_caucasian_male/young_lightskinned_male_diffuse', 1), ('dark', 'young_african_male/young_darkskinned_male_diffuse', .55)]:
    c = sample(Image.open(f'{mh.SYS}/skins/{file}.png')) / 255; c = c ** 2.2
    if name == 'light': c = c * [.80, .67, .58]
    c *= 1 + (mott * .055 + pores * .035)[..., None]
    c *= 1 - (np.clip(crease, 0, 1) * .30 + fine * .05)[..., None]
    c = c * (1 - (red * .35 * k)[..., None] * np.array([.0, .42, .40])); c = c * (1 - vein[..., None] * np.array([.20, .10, .02]) * k)
    save(np.clip(c, 0, 1) ** (1 / 2.2) * 255, 'hand_' + name, 90)
# --- ambient occlusion in a relaxed pose
allp = np.concatenate([parts[k]['p'] for k in parts]); off = 0; tris = []
for k in parts: tris += [tuple(int(i) + off for i in t) for t in parts[k]['f']]; off += len(parts[k]['p'])
B = BVHTree.FromPolygons([Vector(q) for q in allp], tris); D = rng.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
for k, p in parts.items():
    ao = np.ones(len(p['p']))
    for i in range(len(ao)):
        n_ = p['n'][i]; o = Vector(p['p'][i] + n_ * .0012); hit = tot = 0
        for d in D:
            c = d @ n_
            if c < .08: continue
            tot += c; h = B.ray_cast(o, Vector(d), .035)[0]; hit += c if h is not None else 0
        ao[i] = 1 - hit / max(tot, 1e-6)
    p['ao'] = ao
# --- raw arrays for pack-hands.mjs
arrs, blob, off = {}, [], 0
def put(n, a, t):
    global off; a = np.ascontiguousarray(a, t); arrs[n] = [off, a.size, {'<f4': 'float32', '<u4': 'uint32'}[t]]; blob.append(a.tobytes()); off += a.nbytes
for k, p in parts.items(): put(k + '_p', p['p'], '<f4'); put(k + '_n', p['n'], '<f4'); put(k + '_uv', p['uv'], '<f4'); put(k + '_w', p['w'], '<f4'); put(k + '_ao', p['ao'], '<f4'); put(k + '_f', p['f'], '<u4')
open(OUT + '/hands.bin', 'wb').write(b''.join(blob)); json.dump(dict(bones=BONES, joints={k: [round(float(x), 5) for x in p] for k, p in JL.items()}, arrays=arrs, parts=list(parts), end=END, axis=[round(float(x), 5) for x in AX], len=round(float(L), 5)), open(OUT + '/hands.json', 'w'))
