"""Textures: python bake.py <builddir> <outdir>. Colour per scheme, shared normal and roughness/metal/band maps, skins."""
import sys, json, glob
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import mh
IN, OUT, WHAT = sys.argv[1:4]  # WHAT: maps, scheme names (comma separated) or skins
g = np.load(IN + '/geo.npz'); M = json.load(open(IN + '/meta.json')); N = 2048; MATS = M['mats']; ATLAS = M['atlas']
MI = {m: i for i, m in enumerate(MATS)}


def raster(uv, tris, attrs, size):
    """interpolate vertex attributes over uv space"""
    out = np.zeros((size, size, attrs.shape[1]), np.float32); cov = np.zeros((size, size), bool); P = uv * size - 0.5
    for t in tris:
        a, b, c = P[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) ; x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, size - 1), min(y1, size - 1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2
        m = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
        if not m.any(): continue
        v = w0[m][:, None] * attrs[t[0]] + w1[m][:, None] * attrs[t[1]] + w2[m][:, None] * attrs[t[2]]
        out[Y[m], X[m]] = v; cov[Y[m], X[m]] = True
    return out, cov


_bl = {}
def bleed(a, cov, r=12):
    """extend the islands over their borders; flat colour beyond"""
    if id(cov) not in _bl: _bl[id(cov)] = nd.distance_transform_edt(~cov, return_indices=True)
    d, i = _bl[id(cov)]; o = a[i[0], i[1]]; o[d > r] = np.median(a[cov], axis=0); return o


rng = np.random.default_rng(5); NOI = nd.gaussian_filter(rng.normal(size=(64, 64, 64)).astype(np.float32), 0.8, mode='wrap'); NOI /= NOI.std()
def noise(p, f):
    q = (p * f) % 64; return nd.map_coordinates(NOI, [q[..., 0], q[..., 1], q[..., 2]], order=1, mode='grid-wrap')
def fbm(p, f, o=3): return sum(noise(p + i * 7.3, f * 2 ** i) * 0.55 ** i for i in range(o)) / 1.35
def hx(c): c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def sm(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


if WHAT != 'skins':
    tris = np.concatenate([g[k] for k in g.files if k.startswith('i_')]); pos = g['pos'][0]; nor = g['nor'][0]
    at = np.concatenate([pos, nor, g['ao'][:, None], g['mat'][:, None].astype(float)], 1)
    A, cov = raster(g['uv'], tris, at, N); A = bleed(A, cov); P = A[..., :3]; Nn = A[..., 3:6]; AO = nd.gaussian_filter(A[..., 6], 1.5); mat = np.rint(A[..., 7]).astype(int)
    def is_(*n): return np.isin(mat, [MI[x] for x in n])
    def region(r): x, y, z = ATLAS[r]; return slice(y, y + z), slice(x, x + z)
    def img(p, z, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((z, z), Image.LANCZOS), np.float32) / 255
    def put(r, im, fill): a = np.zeros((N, N) + im.shape[2:], np.float32) + fill; a[region(r)] = im; return a

    S = mh.SYS + '/clothes/male_casualsuit05/male_casualsuit05'
    z = ATLAS['uni'][2]; ud = img(S + '_diffuse.png', z); ual = np.asarray(Image.open(S + '_diffuse.png').convert('RGBA').resize((z, z)))[..., 3]; L = ud.mean(2); hsv_blue = ud[..., 2] - ud[..., 0]
    # flatten to a shading layer: jeans keep their wear, the jacket its seams
    jeans = np.zeros_like(L, bool); jeans[int(z * .56):, :int(z * .6)] = True
    def norml(l, m, k): a = np.where(m, l, 0); w = nd.gaussian_filter(m.astype(np.float32), 60) + 1e-3; return np.clip(1 + (l / np.maximum(nd.gaussian_filter(a, 60) / w, .03) - 1) * k, .45, 1.5)
    jm = (L > .12) & (hsv_blue > .05) & jeans; jk = (np.abs(hsv_blue) < .06) & (L > .1) & ~jeans
    shade = np.where(jm, norml(L, jm, .75), np.where(jk, norml(L, jk, 1.1), 1.0))
    stripe = nd.binary_dilation(ud[..., 0] - ud[..., 1] > .12, iterations=12) & ~jeans; shade = np.where(stripe, 1.0, shade)
    shade = put('uni', shade, 1.0)
    nm = np.zeros((N, N, 3), np.float32) + [.5, .5, 1]
    un = img(S + '_normal.png', z); bad = un.min(2) > .93; un[bad] = [.5, .5, 1]; nm[region('uni')] = un
    bd = img(mh.SYS + '/clothes/shoes03/shoes03_diffuse.png', 512); boot = put('boots', bd, 0.0)
    gf = glob.glob(mh.PACKS + '/gloves01/clothes/toigo_gloves_short/*.png'); print('glove maps', gf)

    # ---- height field in metres -> normals
    H = np.zeros((N, N), np.float32); c = P[..., 1]; ang = np.arctan2(P[..., 0], -P[..., 2]); arc = ang * 0.17
    fab = is_('vest', 'pouch', 'pad', 'patch', 'band', 'scarf'); fine = np.sin(P[..., 0] * 2600) * np.sin(P[..., 1] * 2600) + np.sin(P[..., 2] * 2600)
    H += np.where(fab, fine * 0.00012 + fbm(P, 60) * 0.00035, 0)
    vx = np.zeros((N, N), bool); vx[region('vest')] = True
    back = np.abs(ang) > 2.2
    # MOLLE rows on the vest
    row = (c / 0.038) % 1; col = (arc / 0.038) % 1
    web = sm(row, .12, .2) * sm(-row, -.86, -.78); st = np.exp(-((col - .5) / .05) ** 2); molle = vx & is_('vest') & (np.abs(Nn[..., 1]) < .5) & (c < 1.43) & (c > 1.09)
    H += np.where(molle, web * 0.0016 * (1 - .75 * st), 0)
    # gloves: padded knuckles and seams along the fingers
    gsm = np.zeros((N, N), np.float32); KJ = M['joints'][0]
    for s_ in 'LR':
        kn, wr, th_ = (np.array(KJ[k + s_]) for k in ('knuckle', 'hand', 'thumb1')); ax_ = (kn - wr) / np.linalg.norm(kn - wr); acr = np.array(KJ['index1' + s_]) - np.array(KJ['pinky' + s_]); acr /= np.linalg.norm(acr); bk = np.cross(ax_, acr) * (1 if s_ == 'L' else -1); bk *= np.sign(bk[1])
        r_ = P - kn; al, ac = r_ @ ax_, r_ @ acr; on = (P[..., 0] < 0) == (s_ == 'L'); up_ = Nn @ bk
        gsm = np.where(on, sm(up_, .1, .45) * (sm(al, -.028, -.022) * sm(-al, -.016, -.010) * sm(-np.abs(ac), -.043, -.037) + .5 * sm(np.sin(al * 420), .2, .7) * sm(al, .02, .03)), gsm)
    # knit, net, helmet texture, wrinkles
    H += np.where(is_('knit'), np.abs(np.sin(arc * 900)) * 0.0004 + fbm(P, 35) * 0.0009, 0)
    hz = P - np.array(M['joints'][0]['headC']); th = np.arctan2(hz[..., 0], hz[..., 2]) * .13; n1 = (th + hz[..., 1]) / 0.017; n2 = (th - hz[..., 1]) / 0.017
    net = np.maximum(sm(np.abs((n1 % 1) - .5), .34, .46), sm(np.abs((n2 % 1) - .5), .34, .46)); H += np.where(is_('net'), net * 0.0014 + fbm(P, 90) * .0004, 0)
    H += np.where(is_('helmet'), fbm(P, 28, 2) * 0.0007 + fine * .00005, 0); H += np.where(is_('scarf'), fbm(P * [1, 2.6, 1], 26) * 0.0035, 0)
    H += np.where(is_('glove'), fine * .00022 + fbm(P, 70) * 0.0008 + gsm * 0.0016, 0); H += np.where(is_('boot'), fbm(P, 90) * 0.0004, 0); H += np.where(is_('black', 'ear'), fbm(P, 200, 1) * 0.00004, 0)
    H += np.where(is_('pad'), sm(np.abs(((c / 0.03) % 1) - .5), .3, .42) * -0.002, 0)
    uvscale = np.linalg.norm(np.gradient(P, axis=1), axis=2) + 1e-6; uvscale = np.clip(nd.median_filter(uvscale, 5), 1e-4, 4e-3); mp = np.median(uvscale[cov]); print('m per texel', mp)
    gx = np.gradient(H, axis=1) / mp; gy = np.gradient(H, axis=0) / mp; k = nd.binary_erosion(cov, iterations=2)
    mk = fab | is_('knit', 'net', 'helmet', 'glove', 'boot', 'black', 'ear'); gx, gy = np.where(k & mk, gx, 0), np.where(k & mk, gy, 0)
    q = np.stack([-gx, gy, np.ones_like(gx)], 2); q /= np.linalg.norm(q, axis=2, keepdims=True); nm = np.where(mk[..., None], q * .5 + .5, nm)
    nm = bleed(nm, cov)
    if WHAT == 'maps': Image.fromarray((np.clip(nm, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + '/body_n.webp', quality=88, method=6)

    # ---- roughness (G), metalness (B), band mask (R)
    wear = sm(fbm(P, 22), .4, 1.6)
    ro = np.full((N, N), .9, np.float32); me = np.zeros((N, N), np.float32)
    for m, r, t in [('cloth', .93, 0), ('boot', .62, 0), ('glove', .78, 0), ('vest', .86, 0), ('pouch', .88, 0), ('black', .5, .05), ('helmet', .78, 0), ('net', .92, 0), ('lens', .06, .0), ('knit', .97, 0), ('scarf', .96, 0), ('pad', .7, 0), ('ear', .6, 0), ('patch', .9, 0), ('band', .8, 0)]: ro[is_(m)] = r; me[is_(m)] = t
    ro += np.where(is_('lens'), 0, fbm(P, 45) * .05); ro = np.where(is_('black', 'boot'), ro - wear * .12, ro)
    orm = np.stack([is_('band').astype(np.float32), np.clip(ro, .04, 1), me], 2)
    if WHAT == 'maps': Image.fromarray((bleed(orm, cov) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(OUT + '/body_orm.webp', quality=80, method=6)

    if WHAT == 'maps': sys.exit()
    # ---- colour schemes
    h = c  # height above ground
    mud = sm(fbm(P, 11), .1, 1.5) * (1 - sm(h, .15, .62)) + .55 * sm(fbm(P + 3, 16), .9, 1.9) + .5 * np.exp(-((h - .5) / .09) ** 2) * sm(-P[..., 2], -.02, .05) * sm(fbm(P, 20), -.6, 1)
    mud = np.clip(mud, 0, 1) * is_('cloth', 'boot', 'pad', 'pouch', 'vest', 'glove', 'helmet', 'net', 'scarf')
    def camo(c4, f=5.5):
        w = P + np.stack([noise(P + 11, 9), noise(P + 23, 9), noise(P + 31, 9)], 2) * .018; a = fbm(w, f * 1.1, 3); b = fbm(w + 5, f * 1.6, 3); d = fbm(w * [1, 1.6, 1] + 9, f * 2.6, 2)
        o = np.zeros((N, N, 3)) + hx(c4[0]); o = np.where((a > .35)[..., None], hx(c4[1]), o); o = np.where((b > .75)[..., None], hx(c4[2]), o); o = np.where((d > 1.05)[..., None], hx(c4[3]), o); return nd.gaussian_filter(o, (.7, .7, 0))
    SCHEMES = json.load(open(sys.path[0] + '/schemes.json'))
    for name, s in SCHEMES.items():
        if name not in WHAT.split(','): continue
        cm = camo(s['camo']); C = np.zeros((N, N, 3), np.float32); v = hx(s['vest']); hc = hx(s['helmet']); mott = 1 + fbm(P, 30)[..., None] * .07
        for m, col in dict(vest=v, pouch=np.clip(v * 1.22 + .012, 0, 1), black=[.075, .077, .08], helmet=hc, net=hc * .8, lens=[.03, .032, .036], knit=hx(s.get('knit', '#1b1c1e')), scarf=hx(s.get('scarf', '#6b6350')), pad=[.1, .1, .1], ear=hc * .75, patch=[.42, .42, .4], band=[.85, .85, .85], glove=hx(s.get('glove', '#23211f'))).items(): C[is_(m)] = col
        C = np.where(is_('cloth')[..., None], cm * shade[..., None], C)
        if s.get('cover'): C = np.where(is_('helmet')[..., None], cm * .95, C)
        C = np.where(is_('pouch')[..., None] & bool(s.get('camogear')), cm * .9, C)
        C = np.where(is_('glove')[..., None], C * (1.15 - .6 * np.clip(gsm, 0, 1)[..., None]) * (1 + .12 * fine[..., None] / 2), C)
        C = np.where(is_('boot')[..., None], hx(s.get('boot', '#3a3026')) * (.55 + boot.mean(2, keepdims=True) * 5.5), C)
        C = np.where(is_('net')[..., None], C * (.72 + .55 * net[..., None]), C); C = np.where(molle[..., None], C * (.84 + .2 * web[..., None]), C)
        C = C * mott; ed = np.clip(nd.gaussian_filter(np.linalg.norm(np.gradient(Nn, axis=(0, 1))[0], axis=2), 1.2) * 9 - .35, 0, 1) * wear * k
        C = np.where(is_('vest', 'pouch', 'helmet', 'black', 'pad')[..., None], C + (.16 * ed)[..., None], C)
        dirt = hx(s.get('dirt', '#6a5a45')) * .8; C = C * (1 - .62 * mud[..., None]) + dirt * .62 * mud[..., None]
        C *= (.38 + .62 * np.clip(AO * 1.25, 0, 1) ** .8)[..., None]
        C = bleed(np.clip(C, 0, 1), cov); Image.fromarray((C * 255 + .5).astype(np.uint8)).save(f'{OUT}/body_{name}.webp', quality=82, method=6)

    sys.exit()
# ---- skins
HN = 1024; hb = M['headbox']; eb = M['eyebox']; hv, hf, hfu, huv = g['headv'], g['headf'], g['headfu'], g['headuv']
sk = mh.SYS + '/skins'; s2 = mh.PACKS + '/skins02/skins'; ey = mh.SYS + '/eyes/materials'
SK = [(sk + '/middleage_caucasian_male', 'blue'), (s2 + '/jartur69_middleage_slavic_male_with_genitals_and_beard', 'grey'), (s2 + '/mindfront_aksel_skin', 'brownlight'), (sk + '/young_asian_male', 'brown'), (s2 + '/mindfront_skin_male_african_middleage', 'brown'), (s2 + '/jartur69_old_slavic_male_with_genitals_and_beard', 'bluegreen')]
# eyebrow cards splatted onto the skin
bv, bf, bfu, bvt = g['brows'], g['browf'], g['browfu'], g['browvt']; bi = np.asarray(Image.open(mh.SYS + '/eyebrows/eyebrow002/eyebrow002.png').convert('RGBA'), np.float32) / 255
cen = hv[hf].mean(1); eyey = M['joints'][0]['eyeL'][1]; near = np.abs(cen[:, 1] - eyey) < .05; nf, nfu = hf[near], hfu[near]; nc = cen[near]
br = np.zeros((HN, HN), np.float32); K = 26
for t, tu in zip(bf, bfu):
    for a in range(K):
        for b in range(K - a):
            w = np.array([a + .33, b + .33, 0]) / K; w[2] = 1 - w[0] - w[1]
            if w[2] < 0: continue
            q = w @ bv[t]; tx = w @ bvt[tu]; al = bi[int((1 - tx[1]) % 1 * (bi.shape[0] - 1)), int(tx[0] % 1 * (bi.shape[1] - 1)), 3]
            if al < .08: continue
            best = None
            for i in np.argsort(((nc - q) ** 2).sum(1))[:6]:
                A0, B0, C0 = hv[nf[i]]; e1, e2 = B0 - A0, C0 - A0; r = q - A0; d11, d12, d22 = e1 @ e1, e1 @ e2, e2 @ e2; x1, x2 = r @ e1, r @ e2; de = d11 * d22 - d12 * d12; u = (d22 * x1 - d12 * x2) / de; v_ = (d11 * x2 - d12 * x1) / de; u, v_ = np.clip(u, 0, 1), np.clip(v_, 0, 1)
                pt = A0 + e1 * u + e2 * v_; dd = ((pt - q) ** 2).sum()
                if best is None or dd < best[0]: best = (dd, (1 - u - v_) * huv[nfu[i][0]] + u * huv[nfu[i][1]] + v_ * huv[nfu[i][2]])
            x, y = (best[1] * HN).astype(int); br[min(y, HN - 1), min(x, HN - 1)] = max(br[min(y, HN - 1), min(x, HN - 1)], al)
br = nd.gaussian_filter(nd.grey_dilation(br, 3), .8); print('brow px', (br > .2).sum())
hN = None
for i, (d, e) in enumerate(SK):
    f = [x for x in glob.glob(d + '/*.png') if 'norm' not in x.lower() and 'nrm' not in x.lower() and 'spec' not in x.lower() and 'bump' not in x.lower()]; src = Image.open(f[0]).convert('RGB'); W_, H_ = src.size; im = Image.new('RGB', (HN, HN), tuple(int(x) for x in np.asarray(src.resize((8, 8))).reshape(-1, 3).mean(0)))
    for u0, v0, u1, v1, x, y, w, h_ in hb: c_ = src.crop((int(u0 * W_), int((1 - v1) * H_), int(u1 * W_), int((1 - v0) * H_))).resize((int(w * HN), int(h_ * HN)), Image.LANCZOS); im.paste(c_, (int(x * HN), int(y * HN)))
    z = int(eb[2] * HN); im.paste(Image.open(f'{ey}/{e}_eye.png').convert('RGB').resize((z, z), Image.LANCZOS), (int(eb[0] * HN), int(eb[1] * HN)))
    a = np.asarray(im, np.float32) / 255; hair = np.array([.07, .05, .04]) if i not in (0, 2) else np.array([.13, .09, .06]); hair = np.array([.3, .28, .26]) if i == 5 else hair
    a = a * (1 - br[..., None] * .58) + hair * br[..., None] * .58
    if i == 0:
        l = a.mean(2); hp = nd.gaussian_filter(l, .7) - nd.gaussian_filter(l, 5); hp[:, int(HN * .75):] = 0; gx, gy = np.gradient(hp, axis=1) * 5, np.gradient(hp, axis=0) * 5
        por = nd.gaussian_filter(np.random.default_rng(2).normal(size=(HN, HN)), 1.1); por[:, int(HN * .75):] = 0; gx += np.gradient(por, axis=1) * .55; gy += np.gradient(por, axis=0) * .55
        q = np.stack([-gx, gy, np.ones_like(gx)], 2); q /= np.linalg.norm(q, axis=2, keepdims=True); Image.fromarray(((q * .5 + .5) * 255).astype(np.uint8)).save(OUT + '/head_n.webp', quality=86, method=6)
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/head_{i}.webp', quality=86, method=6); print(i, f[0].split('/')[-1])
