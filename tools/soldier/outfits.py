"""Extra uniforms from the baked colour schemes, without Blender.

usage: outfits.py <dump.json> <soldier asset dir> <out dir>
The six schemes share one bake: color = shade * paint + mud * dirt, with a known paint per scheme. Solving that
for shade and mud at every texel leaves a neutral uniform, which is then painted again in new patterns. The dump
holds index, uv, position and part ranges as the game decodes them (base64).
"""
import base64, json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

dump, SRC, OUT = sys.argv[1:4]
D = json.load(open(dump)); N = 1024
arr = lambda k, t: np.frombuffer(base64.b64decode(D[k]), t)
index = arr('index', np.uint16).astype(int); uv = arr('uv', np.uint16).reshape(-1, 2) / 65535; pos = arr('pos', np.int16).reshape(-1, 4)[:, :3] / 32767 * 2.2
hx = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
SCH = json.load(open(sys.path[0] + '/schemes.json')); names = list(SCH)
tex = {n: np.asarray(Image.open(f'{SRC}/body_{n}.webp').convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255 for n in names}

# ---- which part covers a texel, and where on the body it sits
KIND = dict(uniform=1, vest=2, mags=2, admin=2, radio=2, belt=2, pack=2, holster=2, dump=2, knees=2, strap=2, throat=2, headset=3, helmet1=3, helmet2=3, nvg=2, goggles=2, scarf=4, gloves=5, boots=6, balaclava=7, gaiter=7)
kind = np.zeros((N, N), np.uint8); P = np.zeros((N, N, 3), np.float32)
for part, k in KIND.items():
    at, n = D['parts'][part]['lod'][0]
    for t in index[at:at + n].reshape(-1, 3):
        q = uv[t] * N; lo = np.maximum(np.floor(q.min(0) - 1.5).astype(int), 0); hi = np.minimum(np.ceil(q.max(0) + 1.5).astype(int), N - 1)
        if (hi < lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1) + .5, np.arange(lo[1], hi[1] + 1) + .5); a, b, c = q
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den; v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den; w = 1 - u - v
        size = np.sqrt(abs(den)); e = -1.2 / max(size, 1.2); m = (u > e) & (v > e) & (w > e)
        ys, xs = np.nonzero(m); Y, X = ys + lo[1], xs + lo[0]; kind[Y, X] = k
        P[Y, X] = u[m][:, None] * pos[t[0]] + v[m][:, None] * pos[t[1]] + w[m][:, None] * pos[t[2]]
print('covered', (kind > 0).mean())

# ---- solve shade and mud
get = lambda s, k, d: hx(s.get(k, d))
def paint(n, c):
    s = SCH[n]; i, j = c
    if i == 'camo': return hx(s['camo'][j])
    if i == 'vest': return hx(s['vest'])
    if i == 'pouch': return np.clip(hx(s['vest']) * 1.22 + .012, 0, 1)
    if i == 'helmet': return hx(s['helmet']) * j
    return hx(s.get(i, j))
grey = ['blue', 'wraith', 'atlas']; nocover = [n for n in names if not SCH[n].get('cover')]; plain = [n for n in names if not SCH[n].get('camogear')]
CAND = {1: [(('camo', j), names) for j in range(4)], 2: [(('vest', 0), names), (('pouch', 0), plain)], 3: [(('helmet', 1.), nocover), (('helmet', .8), nocover), (('helmet', .75), nocover)], 4: [(('scarf', '#6b6350'), names)], 5: [(('glove', '#23211f'), names)], 6: [(('boot', '#3a3026'), names)], 7: [(('knit', '#1b1c1e'), names)]}
shade = np.zeros((N, N), np.float32); mud = np.zeros((N, N), np.float32); err = np.full((N, N), 9., np.float32); cls = np.zeros((N, N), np.uint8)
for k, cs in CAND.items():
    M = kind == k
    for ci, (c, use) in enumerate(cs):
        A = np.concatenate([np.stack([paint(n, c), get(SCH[n], 'dirt', '#6a5a45') * .8], 1) for n in use]); y = np.concatenate([tex[n][M] for n in use], 1)
        sol = y @ np.linalg.pinv(A).T; sol = np.maximum(sol, 0); one = (y @ A[:, 0]) / (A[:, 0] @ A[:, 0]); sol = np.where((sol[:, 1:] <= 0) | (k == 6), np.stack([one, one * 0], 1), sol)
        e = np.abs(sol @ A.T - y).mean(1) / (y.mean(1) + .05); cur = err[M]; bt = e < cur
        for dst, val in ((shade, sol[:, 0]), (mud, sol[:, 1]), (err, e), (cls, np.full(len(e), ci))): d = dst[M]; d[bt] = val[bt]; dst[M] = d
# the same colour in every scheme: buckles, lenses, webbing and the team band stay as they are
var = np.stack([tex[n] for n in names]).std(0).mean(2) / (np.stack([tex[n] for n in names]).mean(0).mean(2) + .02)
fixed = (kind == 0) | (((kind == 2) | (kind == 3) | (kind == 1)) & (var < .07)); print('fixed', fixed[kind > 0].mean(), 'residual', {k: float(np.median(err[(kind == k) & ~fixed])) for k in CAND})
fixed = nd.binary_opening(fixed) | (kind == 0); shade = np.where(kind == 3, np.minimum(shade, 1.15), np.clip(shade, 0, 1.8))
# the paint edges of the old pattern leave thin seams in the shade
# rim texels read the empty space beside them: fill them from the nearest sound neighbour
sound = nd.binary_erosion(kind > 0, iterations=2) & (fixed | (shade > .06) | (mud > .06)); near = nd.distance_transform_edt(~sound, return_distances=False, return_indices=True); gap = ~sound & (kind > 0) & (nd.distance_transform_edt(~sound) < 16)
for a in (shade, mud, cls, fixed): a[gap] = a[tuple(near)][gap]
med = nd.median_filter(shade, 5); edge = nd.binary_erosion(kind > 0, iterations=4) & (np.abs(shade - med) > .12 * (med + .1)); shade = np.where((kind == 1) & edge, med, shade)

# ---- new patterns, laid out in body space so that they run across the seams
rng = np.random.default_rng(5); lat = rng.random((64, 64, 64)).astype(np.float32)
def noise(p, f): return nd.map_coordinates(lat, [(p[..., i] * f + 7.3 * i + 20) % 63 for i in range(3)], order=1, mode='wrap')
def fbm(p, f, o=3):
    r = sum(noise(p + 3.1 * i, f * 2 ** i) * .5 ** i for i in range(o)); s = r[kind == 1]; return (r - s.mean()) / s.std()
def layers(c, conds):
    o = np.zeros((N, N, 3), np.float32) + hx(c[0])
    for m, col in zip(conds, c[1:]): o = np.where(m[..., None], hx(col), o)
    return o
def blobs(c, f=6, sq=1.0, cut=(.3, .75, 1.15)): return layers(c, [fbm(P * [1, sq, 1] + 5 * i, f * (1 + .5 * i)) > cut[i] for i in range(len(c) - 1)])
def digital(c, f=7, cell=.013):
    q = np.floor(P / cell) * cell; return layers(c, [fbm(q + 5 * i, f * (1 + .45 * i), 2) + .35 * (noise(q + i, 95) - .5) * 4 > t for i, t in enumerate((.25, .7, 1.05)[:len(c) - 1])])
def tiger(c):
    w = P[..., 1] + .03 * (noise(P, 9) - .5) * 4 + .012 * np.sin(np.arctan2(P[..., 0], P[..., 2]) * 3); s = np.sin(w * 95 + (noise(P + 4, 14) - .5) * 9); return layers(c, [s > .15, (s > .55) & (noise(P + 9, 22) > .35), s < -.93])
def flecks(c): return layers(c, [noise(P + 3 * i, 38 + 6 * i) * .65 + noise(P + 7 * i, 15) * .5 > t for i, t in enumerate((.58, .68, .74, .8))])
plain_ = lambda c: np.zeros((N, N, 3), np.float32) + hx(c)
OUTFITS = dict(
    black=dict(cloth=lambda: blobs(['#26282b', '#1f2123', '#2c2e32'], 3), vest='#17181a', helmet='#1b1c1f', scarf='#202224', boot='#1d1c1b', glove='#161616', knit='#121314', dirt='#4b4640'),
    woodland=dict(cloth=lambda: blobs(['#56603a', '#33401f', '#6a4e30', '#1d1f16'], 5.5), vest='#3d432a', helmet='#454c30', scarf='#6b6a45', boot='#2f2a22', glove='#2c2f20', knit='#23271a', cover=True),
    desert=dict(cloth=lambda: digital(['#c2a878', '#a68a5c', '#8a6c46', '#d8c7a0']), vest='#94784f', helmet='#a58a5e', scarf='#c9b78e', boot='#8a6a44', glove='#6e5838', knit='#8a7450', cover=True),
    arctic=dict(cloth=lambda: blobs(['#b4babe', '#98a2a9', '#76828a', '#cbd0d2'], 5), vest='#8b9498', helmet='#a9b0b4', scarf='#a4adb3', boot='#4a4c4e', glove='#5d656a', knit='#b4babd', dirt='#8a8b88', cover=True),
    urban=dict(cloth=lambda: digital(['#7f858b', '#565c62', '#34383d', '#a4aab0'], 8), vest='#3a3e43', helmet='#51565c', scarf='#6b7076', boot='#2a2a2b', glove='#2b2d30', knit='#2a2d31', cover=True),
    tiger=dict(cloth=lambda: tiger(['#7d7a4c', '#2a2c1c', '#4f5a30', '#a59a68']), vest='#3a3a26', helmet='#4b4c31', scarf='#6e6b46', boot='#2c2820', glove='#29291c', knit='#25271a', cover=True),
    fleck=dict(cloth=lambda: flecks(['#77794f', '#4d5a34', '#6e4a30', '#2b3022', '#1a1c17']), vest='#454a33', helmet='#4c5238', scarf='#5d6043', boot='#2a251e', glove='#2c2e22', knit='#262a1d', cover=True),
    crimson=dict(cloth=lambda: blobs(['#3a1c1f', '#24191a', '#5e2226', '#141213'], 5.5, 1.5), vest='#1c1a1b', helmet='#2a1a1c', scarf='#6e1f25', boot='#191717', glove='#171516', knit='#171415', dirt='#4b423c', cover=True),
    champion=dict(cloth=lambda: tiger(['#1b1a18', '#0f0f10', '#7e6126', '#b58a35']), vest='#141414', helmet='#a07c33', scarf='#7e6126', boot='#1a1714', glove='#6e5526', knit='#111111', dirt='#4b4640'),
)
base2 = tex['wraith'].copy(); base2[gap] = base2[tuple(near)][gap]; full = {n: Image.open(f'{SRC}/body_{n}.webp').convert('RGB') for n in ('wraith',)}
IDX = nd.distance_transform_edt(kind == 0, return_distances=False, return_indices=True); BLEED = (kind == 0) & (nd.distance_transform_edt(kind == 0) < 12)
for name, s in OUTFITS.items():
    cam = nd.gaussian_filter(s['cloth'](), (.6, .6, 0)); v = hx(s['vest']); h = hx(s['helmet']); col = np.zeros((N, N, 3), np.float32)
    for k, cs in CAND.items():
        for ci, (c, _) in enumerate(cs):
            m = (kind == k) & (cls == ci); t = c[0]
            col[m] = cam[m] if t == 'camo' else v if t == 'vest' else np.clip(v * 1.22 + .012, 0, 1) if t == 'pouch' else (cam[m] * .72 if s.get('cover') and c[1] == 1. else h * c[1]) if t == 'helmet' else hx(s[t])
    C = col * shade[..., None] + (hx(s.get('dirt', '#6a5a45')) * .8) * mud[..., None]; C = np.where(fixed[..., None], base2, np.clip(C, 0, 1))
    # colour of the empty space, so that small mip levels do not bleed
    C = np.where(BLEED[..., None], C[tuple(IDX)], np.where((kind == 0)[..., None], (cam * shade[..., None])[kind == 1].mean(0), C))
    # fine weave, stitches and wear of the full-size original on top
    im = Image.fromarray((np.clip(C, 0, 1) * 255 + .5).astype(np.uint8)).resize((2048, 2048), Image.BICUBIC); hi = np.asarray(full['wraith'], np.float32); lo = np.asarray(full['wraith'].resize((N, N), Image.LANCZOS).resize((2048, 2048), Image.BICUBIC), np.float32)
    o = np.asarray(im, np.float32); o = o * np.clip((hi + 12) / (lo + 12), .6, 1.6); Image.fromarray(np.clip(o + .5, 0, 255).astype(np.uint8)).save(f'{OUT}/body_{name}.webp', quality=80, method=6)
    print(name)
