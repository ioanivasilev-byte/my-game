"""Builds the soldier asset set: python build.py <outdir>"""
import sys, os, json
import numpy as np
import mh, gear
from mh import SYS, PACKS, BONES, BI

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
# --- six people: build, height and face
def face(**k): return {a.replace('__', '/').replace('_', '-').replace('SS', '*'): v for a, v in k.items()}
CHARS = [
    dict(muscle=.72, weight=.48, tall=1.8, height=.55, race={'caucasian': 1}, extra=face(head__head_square=.35, chin__chin_width_incr=.4, nose__nose_hump_incr=.25, neck__neck_scale_horiz_incr=.3)),
    dict(muscle=.60, weight=.36, tall=1.84, height=.55, race={'caucasian': 1}, extra=face(head__head_rectangular=.5, cheek__SS_cheek_inner_decr=.5, nose__nose_scale_vert_incr=.35, head__head_age_incr=.25)),
    dict(muscle=.90, weight=.66, tall=1.82, height=.55, race={'caucasian': 1}, extra=face(head__head_round=.35, chin__chin_width_incr=.6, neck__neck_scale_horiz_incr=.9, nose__nose_scale_horiz_incr=.4, chin__chin_prominent_incr=.4)),
    dict(muscle=.66, weight=.50, tall=1.77, height=.55, race={'caucasian': .6, 'asian': .4}, extra=face(head__head_oval=.4, cheek__SS_cheek_bones_incr=.6, eyes__SS_eye_height2_decr=.3)),
    dict(muscle=.80, weight=.56, tall=1.86, height=.55, race={'african': .85, 'caucasian': .15}, extra=face(head__head_oval=.2, chin__chin_height_incr=.3, neck__neck_scale_horiz_incr=.5)),
    dict(muscle=.68, weight=.58, tall=1.79, height=.55, race={'caucasian': 1}, extra=face(head__head_age_incr=.6, head__head_diamond=.3, mouth__mouth_scale_horiz_incr=.3, nose__nose_hump_incr=.6, nose__nose_base_down=.3)),
]
bw = mh.base_weights()
uni = mh.Clo(SYS + '/clothes/male_casualsuit05'); boots = mh.Clo(SYS + '/clothes/shoes03'); gloves = mh.Clo(PACKS + '/gloves01/clothes/toigo_gloves_short'); eyes = mh.Clo(SYS + '/eyes/low-poly'); brows = mh.Clo(SYS + '/eyebrows/eyebrow002')
G = mh.to_game

def head_faces(v):
    """skin that can be seen: head and neck down into the collar"""
    j = mh.joints(v); f = mh.BASE['f']; p = v[f]
    c = p.mean(1); n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); y0 = j['neck'][1]
    arms = bw[:, [BI[b] for b in ('uarmL', 'uarmR')]].sum(1)
    ok = mh._body_faces & (p[:, :, 1].min(1) > y0 - 1.7) & (np.abs(p[:, :, 0]).max(1) < 1.2) & (arms[f].max(1) < 0.2)
    # front opening of the jacket only below the collar bone, and no mouth cavity
    ok &= (p[:, :, 1].min(1) > y0 - 0.8) | ((c[:, 2] > 0.2) & (np.abs(c[:, 0]) < 0.7))
    ix = np.where(ok)[0]
    # keep only what light can reach (drops the mouth cavity, nostril and eye socket backs)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    T = BVHTree.FromPolygons([Vector(q) for q in v], [tuple(int(k) for k in f[i]) for i in ix]); rng = np.random.default_rng(1); D = rng.normal(size=(48, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    for i in ix:
        nn = n[i] / np.linalg.norm(n[i]); esc = 0
        for d in D:
            if d @ nn < 0.1: continue
            esc += T.ray_cast(Vector(c[i] + nn * 0.02), Vector(d), 8)[0] is None
        if esc < 2: ok[i] = False
    return ok

class Char:
    def __init__(s, spec):
        tall = spec.pop('tall'); v = mh.morph(**spec); sole = boots.fit(v)[:, 1].min(); v[:, 1] -= sole; v *= tall * 10 / v[mh.BASE_BODY, 1].max(); s.v = v; s.j = {k: G(p) for k, p in mh.joints(v).items()}
        s.uni, s.boots, s.gloves, s.eyes, s.brows = [G(c.fit(v)) for c in (uni, boots, gloves, eyes, brows)]
        s.base = G(v)
        s.j['headC'] = np.array([0, s.j['eyeL'][1] + 0.012, s.j['head'][2] - 0.012]); s.j['mouth'] = G(mh.joint(v, 'joint-mouth') if 'joint-mouth' in mh.RIG['joints'] else mh.joint(v, 'oris05____head'))

C = [Char(dict(c)) for c in CHARS]; R = C[0]
HF = head_faces(R.v)
hf = mh.BASE['f'][HF]; hu = mh.BASE['fu'][HF]
for i, c in enumerate(C): print(i, 'height', round(c.base[mh.BASE_BODY, 1].max(), 3), 'soles', c.boots[:, 1].min().round(3))
torso = [BI[b] for b in ('hips', 'spine', 'spine2', 'chest', 'neck')]
wu = uni.weights(bw)
B = gear.Body(R.uni, uni.obj['f'], R.base, hf, wu[:, torso].sum(1), wu[:, [BI['uarmL'], BI['farmL'], BI['uarmR'], BI['farmR']]].sum(1), R.j)
PARTS = gear.build(B)

# ---------------------------------------------------------------- everything as parts over one vertex list
FACE_C = R.base[hf].mean(1); eyeY = R.j['eyeL'][1]; az = np.degrees(np.abs(np.arctan2(FACE_C[:, 0], -(FACE_C[:, 2] - R.j['headC'][2]))))
band = (FACE_C[:, 1] - eyeY < 0.045) & (FACE_C[:, 1] - eyeY > -0.03) & (az < 62)
throat = FACE_C[:, 1] < R.j['neck'][1] + 0.015
top = FACE_C[:, 1] > eyeY + 0.075
low = FACE_C[:, 1] < eyeY - 0.03 - 0.055 * np.clip((az - 75) / 25, 0, 1)  # bare skin above the gaiter, which sits lower at the back
HEADSETS = [('eyeband', band), ('brow', ~band & ~low & ~top & ~throat), ('jaw', ~band & low & ~throat), ('throat', throat)]


if 'preview' in sys.argv:
    print('tris', {p.name: len(p.f) for p in PARTS}, 'uni', len(uni.obj['f']), 'boots', len(boots.obj['f']), 'gloves', len(gloves.obj['f']), 'head', len(hf))
    import bpy, math
    from preview import show
    col = dict(vest=(.05, .055, .06), pouch=(.07, .075, .08), black=(.012, .012, .012), helmet=(.08, .09, .1), net=(.06, .055, .04), lens=(.01, .01, .012), knit=(.02, .02, .02), scarf=(.2, .17, .12), pad=(.02, .02, .02), band=(.03, .2, 1), ear=(.03, .035, .03), patch=(.2, .2, .2))
    off = 0; objs = [(R.uni, uni.obj['f'], (.12, .13, .14)), (R.boots, boots.obj['f'], (.03, .025, .02)), (R.gloves, gloves.obj['f'], (.02, .02, .02)), *[(R.base, hf[m], (.6, .38, .28)) for n, m in HEADSETS if n not in sys.argv[3].split(',')], (R.eyes, eyes.obj['f'], (.8, .8, .8))]
    hide = set(sys.argv[3].split(','))
    for p in PARTS:
        if p.name in hide: continue
        v = np.array(p.v); f = np.array(p.f); m = np.array(p.m)
        for k in set(p.m): objs.append((v, f[m == k], col[k]))
    show(objs, OUT + '/' + sys.argv[4])

    sys.exit()

# ================================================================ export
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
SIZE = 2048
# atlas squares: x, y, size (pixels, y down)
ATLAS = dict(uni=(0, 0, 1280), vest=(1280, 0, 768), pouch=(1280, 768, 768), headgear=(0, 1280, 768), boots=(768, 1280, 512), gloves=(1280, 1536, 512))
MATS = ['cloth', 'boot', 'glove', 'vest', 'pouch', 'black', 'helmet', 'net', 'lens', 'knit', 'scarf', 'pad', 'band', 'ear', 'patch']


class Out:
    """one vertex list for all people: split by uv, position and normal per person"""
    def __init__(s): s.pos = [[] for _ in C]; s.nor = [[] for _ in C]; s.uv = []; s.w = []; s.mat = []; s.idx = {}; s.n = 0
    def add(s, name, people, f, fuv, uv, w, mat):
        """people: per-person (V,3); f/fuv: triangles into V and uv; mat: per triangle"""
        f = np.asarray(f); fuv = np.asarray(fuv); key = np.stack([f.ravel(), fuv.ravel(), np.repeat(mat, 3)], 1)
        k, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
        for c, v in enumerate(people):
            n = np.zeros_like(v); a, b, d = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; fn = np.cross(b - a, d - a)
            for q in range(3): np.add.at(n, f[:, q], fn)
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
            s.pos[c].append(v[k[:, 0]]); s.nor[c].append(n[k[:, 0]])
        s.uv.append(uv[k[:, 1]]); s.w.append(w[k[:, 0]]); s.mat.append(k[:, 2]); s.idx[name] = inv + s.n; s.n += len(k)
    def done(s):
        s.pos = [np.concatenate(p) for p in s.pos]; s.nor = [np.concatenate(p) for p in s.nor]; s.uv = np.concatenate(s.uv); s.w = np.concatenate(s.w); s.mat = np.concatenate(s.mat); return s


def region(uv, r):
    x, y, z = ATLAS[r]; uv = np.clip(uv, 0, 1); return np.stack([(x + uv[:, 0] * z) / SIZE, (y + (1 - uv[:, 1]) * z) / SIZE], 1)


def outward(p, refp, refn):
    """make every piece face away from the body (closed ones: positive volume)"""
    v = np.array(p.v); f = np.array(p.f); e = p.pieces + [len(f)]; flips = 0
    for a, b in zip(e[:-1], e[1:]):
        q = f[a:b]; ed = np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 0]]]), 1); _, n = np.unique(ed, axis=0, return_counts=True)
        x, y, z = v[q[:, 0]], v[q[:, 1]], v[q[:, 2]]; fn = np.cross(y - x, z - x); c = (x + y + z) / 3
        if (n == 1).sum() == 0: sgn = (fn * (c - c.mean(0))).sum()
        else: sgn = (fn * refn[np.argmin(np.linalg.norm(c[:, None] - refp[None], axis=2), 1)]).sum()
        if sgn < 0: f[a:b] = q[:, ::-1]; flips += 1
    p.f = [tuple(t) for t in f]; return flips


O = Out()
def clo(name, c, attr, reg, mat):
    O.add(name, [getattr(p, attr) for p in C], c.obj['f'], c.obj['fu'], region(c.obj['vt'], reg), c.weights(bw), np.full(len(c.obj['f']), MATS.index(mat)))
clo('uniform', uni, 'uni', 'uni', 'cloth'); clo('boots', boots, 'boots', 'boots', 'boot'); clo('gloves', gloves, 'gloves', 'gloves', 'glove')

# gear follows each body: nearest points of the reference carry it along
hv = np.unique(hf); ref = np.concatenate([R.uni, R.base[hv]]); refw = np.concatenate([wu, bw[hv]])
def vnorm(v, f):
    n = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for q in range(3): np.add.at(n, f[:, q], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
refn = np.concatenate([vnorm(R.uni, uni.obj['f']), vnorm(R.base, hf)[hv]])
print('flipped', {p.name: k for p in PARTS if (k := outward(p, ref, refn))})
def carry(v, k=24):
    d = np.linalg.norm(v[:, None] - ref[None], axis=2); i = np.argpartition(d, k, 1)[:, :k]; dd = np.take_along_axis(d, i, 1); w = np.exp(-(dd / 0.05) ** 2) + 1e-6; w /= w.sum(1, keepdims=True); return i, w
T_ = [BI[b] for b in ('hips', 'spine', 'spine2', 'chest')]; HEAD_ = BI['head']
KEEP = dict(vest=T_, mags=T_, admin=T_, radio=T_, pack=T_, belt=T_[:2], holster=[BI['hips'], BI['thighR']], dump=[BI['hips'], BI['thighL']], knees=[BI[b] for b in ('thighL', 'shinL', 'thighR', 'shinR')], band=[BI['uarmL'], BI['uarmR']])


def pack(uv, tri3, names, gap=0.006):
    """islands at true scale, laid out in shelves that fill the square"""
    n = len(uv); par = list(range(n))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    seen = {}
    for t in range(n):
        for k in range(3):
            for q in ((*np.round(uv[t, k], 5), *np.round(tri3[t, k], 5)),):
                if q in seen: par[find(t)] = find(seen[q])
                else: seen[q] = t
    root = np.array([find(i) for i in range(n)]); I = []
    for r in np.unique(root):
        m = root == r; q = uv[m]; x, y = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; a2 = np.abs(x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0]).sum(); T = tri3[m]; a3 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum()
        q = q * np.sqrt(a3 / max(a2, 1e-12))
        # tightest rotation
        P = q.reshape(-1, 2); best = min((np.prod(np.ptp(P @ np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]), axis=0)), t) for t in np.linspace(0, np.pi / 2, 31))[1]
        q = q @ np.array([[np.cos(best), -np.sin(best)], [np.sin(best), np.cos(best)]]); q = q - q.reshape(-1, 2).min(0); w, h = q.reshape(-1, 2).max(0)
        if h > w: q = np.stack([h - q[..., 1], q[..., 0]], 2); w, h = h, w
        I.append((h, w, m, q))
    I.sort(key=lambda t: -t[0])
    def lay(S):
        x = y = sh = 0; P = []
        for h, w, m, q in I:
            if x + w > S: x = 0; y += sh + gap * S; sh = 0
            if y + h > S or w > S: return None
            P.append((x, y)); x += w + gap * S; sh = max(sh, h)
        return P
    S = 0.2
    while lay(S) is None: S *= 1.015
    o = np.zeros_like(uv)
    for (h, w, m, q), p in zip(I, lay(S)): o[m] = (q + p) / S
    print('packed', names, len(I), 'islands', 'side', round(S, 2), 'm'); return o


def unwrap(ps):
    """one uv square for a group of parts"""
    me = bpy.data.meshes.new('u'); vs, fs = [], []
    for p in ps:
        o = len(vs); vs += p.v; fs += [tuple(int(i) + o for i in t) for t in p.f]
    me.from_pydata(vs, [], fs); ob = bpy.data.objects.new('u', me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT'); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
    uv = pack(uv, np.array(vs, float)[np.array(fs)], [p.name for p in ps])
    assert len(uv) == len(fs), (len(uv), len(fs))
    bpy.data.objects.remove(ob); r, o = {}, 0
    for p in ps: r[p.name] = uv[o:o + len(p.f)]; o += len(p.f)
    return r


for reg in ('vest', 'pouch', 'headgear'):
    ps = [p for p in PARTS if p.region == reg]; U = unwrap(ps)
    for p in ps:
        v = np.array(p.v); f = np.array(p.f); u = U[p.name]
        i, w = carry(v); sw = (refw[i] * w[..., None]).sum(1)
        mask = np.zeros(len(BONES)); mask[KEEP.get(p.name, [HEAD_])] = 1
        if p.name in ('balaclava', 'gaiter', 'scarf'): mask[:] = 0; mask[[HEAD_, BI['neck'], BI['chest']]] = 1; sw[:, HEAD_] += sw[:, BI['jaw']]
        sw = sw * mask; sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
        if reg == 'headgear' and p.name not in ('balaclava', 'gaiter', 'scarf'): sw[:] = 0; sw[:, HEAD_] = 1
        ppl = []
        for c in C:
            d = np.concatenate([c.uni, c.base[hv]]) - ref; dv = (d[i] * w[..., None]).sum(1)
            if reg == 'headgear' and p.name not in ('balaclava', 'gaiter', 'scarf'):
                # hard headgear: scale and move as a whole
                a, b = R.base[hv], c.base[hv]; m = a[:, 1] > R.j['headC'][1] + 0.02; lo, hi, l2, h2 = a[m].min(0), a[m].max(0), b[m].min(0), b[m].max(0); q = (h2 - l2) / (hi - lo); q = q * 0.7 + q.mean() * 0.3 + 0.012; ppl.append((v - (lo + hi) / 2) * q + (l2 + h2) / 2)
            else:
                for s0, s1 in p.rigid:
                    if s1 - s0 < 200: dv[s0:s1] = dv[s0:s1].mean(0)
                ppl.append(v + dv)
        for s0, s1 in p.rigid:
            if s1 - s0 < 200: sw[s0:s1] = sw[s0:s1].mean(0)
        uu = u.reshape(-1, 2); uq, ui = np.unique(np.round(uu, 6), axis=0, return_inverse=True)
        O.add(p.name, ppl, f, ui.reshape(-1, 3), region(uq, reg), sw, np.array([MATS.index(m) for m in p.m]))
O.done()

# head: its own material and texture
H = Out(); hvt = mh.BASE['vt']
# head texture: skin of the head (source box -> 0..0.75), eyes and throat in the strip on the right
isl = hvt[:, 0] > 0.6; ub = np.unique(hu)
def box(m): q = hvt[ub][m[ub]]; return q.min(0) - 0.004, q.max(0) + 0.004
(a0, a1), (b0, b1) = box(isl), box(~isl); EYEBOX = (0.755, 0.0, 0.24)
HB = [[*map(float, a0), *map(float, a1), 0, 0, .75, 1], [*map(float, b0), *map(float, b1), .755, .26, .24, .5]]; print('head boxes', HB)
def put(q, r): return np.stack([r[4] + (q[:, 0] - r[0]) / (r[2] - r[0]) * r[6], r[5] + (1 - (q[:, 1] - r[1]) / (r[3] - r[1])) * r[7]], 1)
huv = np.where(isl[:, None], put(hvt, HB[0]), put(hvt, HB[1]))
hw = bw.copy()
for n, m in HEADSETS: H.add(n, [c.base for c in C], hf[m], hu[m], huv, hw, np.zeros(m.sum(), int))
ew = eyes.weights(bw); ex = R.eyes[:, 0]; ew[:] = 0; ew[ex < 0, BI['eyeL']] = 1; ew[ex >= 0, BI['eyeR']] = 1
evt = eyes.obj['vt']; euv = np.stack([EYEBOX[0] + evt[:, 0] * EYEBOX[2], EYEBOX[1] + (1 - evt[:, 1]) * EYEBOX[2]], 1)
H.add('eyes', [c.eyes for c in C], eyes.obj['f'], eyes.obj['fu'], euv, ew, np.ones(len(eyes.obj['f']), int)); H.done()

# ---------------------------------------------------------------- ambient occlusion per vertex
def ao(P, Nn, tree, n=40, dist=0.22):
    rng = np.random.default_rng(3); D = rng.normal(size=(n, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); r = np.zeros(len(P))
    for i in range(len(P)):
        nn = Nn[i]; o = Vector(P[i] + nn * 0.004); s = t = 0
        for d in D:
            c = d @ nn
            if c < 0: d = -d; c = -c
            if c < 0.12: continue
            h = tree.ray_cast(o, Vector(d), dist); t += c
            if h[0] is None: s += c
            else: s += c * (h[3] / dist) ** 0.7 * 0.6
        r[i] = s / max(t, 1e-6)
    return r
ALT = ['helmet2', 'balaclava', 'gaiter', 'scarf', 'goggles', 'nvg', 'glasses', 'headset', 'strap']
P0 = np.concatenate([O.pos[0], H.pos[0]]); N0 = np.concatenate([O.nor[0], H.nor[0]])
common = [f for n, f in O.idx.items() if n not in ALT + ['helmet1']] + [f + O.n for n, f in H.idx.items() if n not in ('eyes',)]
def tree(extra): F = np.concatenate(common + [O.idx[e] for e in extra]); return BVHTree.FromPolygons([Vector(p) for p in P0], [tuple(int(i) for i in t) for t in F])
A = np.ones(len(P0)); t1, t2, t0 = tree(['helmet1']), tree(['helmet2']), tree([])
for n, f in list(O.idx.items()) + [(n, f + O.n) for n, f in H.idx.items()]:
    ii = np.unique(f); T = t2 if n == 'helmet2' else t0 if n in ALT else t1; A[ii] = ao(P0[ii], N0[ii], T)
A[np.where(H.w[:, [BI['eyeL'], BI['eyeR']]].sum(1) > .5)[0] + O.n] = 0.62
print('ao', A.min().round(2), A.mean().round(2))

np.savez(OUT + '/geo.npz', pos=np.array(O.pos), nor=np.array(O.nor), uv=O.uv, w=O.w, mat=O.mat, ao=A[:O.n], hpos=np.array(H.pos), hnor=np.array(H.nor), huv=H.uv, hw=H.w, hao=A[O.n:],
         brows=R.brows, browf=brows.obj['f'], browfu=brows.obj['fu'], browvt=brows.obj['vt'], browi=brows.i, headf=hf, headfu=hu, headuv=huv, headv=R.base, **{'i_' + k: v for k, v in O.idx.items()}, **{'h_' + k: v for k, v in H.idx.items()})
json.dump(dict(bones=BONES, parent=[BONES.index(mh.PARENT[b]) if mh.PARENT[b] else -1 for b in BONES], joints=[{k: [round(float(x), 5) for x in p] for k, p in c.j.items()} for c in C], headbox=HB, eyebox=EYEBOX, mats=MATS, atlas=ATLAS, detail=[p.name for p in PARTS if p.detail]), open(OUT + '/meta.json', 'w'))
print('verts', O.n, H.n)
