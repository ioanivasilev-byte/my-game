"""Tactical gear modelled around the reference body. Game space: metres, facing -Z, left = -X."""
import math
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def gsmooth(a, s, wrap):
    """gaussian blur of a (rows, cols) grid; wrap: columns are periodic"""
    k = int(3 * s) + 1; x = np.arange(-k, k + 1); g = np.exp(-x * x / (2 * s * s)); g /= g.sum()
    p = np.pad(a, ((k, k), (0, 0)), mode='edge'); a = sum(g[i] * p[i:i + a.shape[0]] for i in range(2 * k + 1))
    p = np.pad(a, ((0, 0), (k, k)), mode='wrap' if wrap else 'edge')
    return sum(g[i] * p[:, i:i + a.shape[1]] for i in range(2 * k + 1))


class Part:
    def __init__(self, name, region, mat, detail=0):
        self.name, self.region, self.mat, self.detail = name, region, mat, detail
        self.v, self.f, self.m = [], [], []  # verts, tris, material per triangle
        self.pieces = []; self.rigid = []  # (start, end) vertex ranges skinned as one piece

    def add(self, v, f, mat=None, rigid=True):
        o = len(self.v); self.pieces.append(len(self.f))
        self.v += [tuple(map(float, p)) for p in v]
        for q in f:
            for k in range(1, len(q) - 1): self.f.append((q[0] + o, q[k] + o, q[k + 1] + o)); self.m.append(mat or self.mat)
        if rigid: self.rigid.append((o, len(self.v)))
        return self


def grid_faces(r, c, wrap=False, flip=False):
    f = []
    for i in range(r - 1):
        for j in range(c if wrap else c - 1):
            a, b = i * c + j, i * c + (j + 1) % c
            q = (a, b, b + c, a + c)
            f.append(q[::-1] if flip else q)
    return f


def rbox(w, h, d, b=0.006, seg=2, taper=1.0):
    """bevelled box centred at the origin; taper narrows the outer (+z) face"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        t = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * w * t, v.co.y * h * t, v.co.z * d))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, w / 2.5, h / 2.5, d / 2.5), segments=seg, affect='EDGES', profile=0.6)
    bm.verts.index_update()
    r = [tuple(v.co) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces]
    bm.free(); return r


def cyl(r, l, n=12, r2=None):
    r2 = r if r2 is None else r2; v = []
    b = min(0.0025, r * 0.3, l * 0.3)
    for y, rr in [(-l / 2, r - b), (-l / 2 + b, r), (l / 2 - b, r2), (l / 2, r2 - b)]:
        v += [(rr * math.cos(2 * math.pi * i / n), y, rr * math.sin(2 * math.pi * i / n)) for i in range(n)]
    f = grid_faces(4, n, True, True) + [tuple(range(n)), tuple(range(4 * n - 1, 3 * n - 1, -1))]
    return v, f


def place(mesh, pos, right, up, out):
    M = np.stack([right, up, out], 1)
    return [tuple(np.asarray(pos) + M @ np.array(p)) for p in mesh[0]], mesh[1]


def unit(a): a = np.asarray(a, float); return a / max(np.linalg.norm(a), 1e-9)


def frame(out, up=(0, 1, 0)):
    o = unit(out); r = unit(np.cross(up, o)); return r, np.cross(o, r), o


def rot(ax, a):
    c, s = math.cos(a), math.sin(a); x, y, z = unit(ax)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def ribbon(pts, normals, w, t):
    """flat strap along a path with a slightly rounded section"""
    v = []; n = len(pts)
    for i in range(n):
        d = unit(np.asarray(pts[min(i + 1, n - 1)]) - np.asarray(pts[max(i - 1, 0)])); o = unit(normals[i]); s = unit(np.cross(o, d)); p = np.asarray(pts[i])
        for a, b in [(-.5, 0), (-.46, 1), (.46, 1), (.5, 0)]: v.append(p + s * a * w + o * b * t)
    return v, grid_faces(n, 4)


class Body:
    def __init__(self, uni, unif, head, headf, wtorso, warm, j):
        self.j = j
        self.uv, self.hv = uni, head
        tf = [tuple(t) for t in unif if wtorso[t].min() > 0.45]
        self.torso = BVHTree.FromPolygons([Vector(p) for p in uni], tf)
        self.arm = BVHTree.FromPolygons([Vector(p) for p in uni], [tuple(t) for t in unif if warm[t].min() > 0.5])
        self.uni = BVHTree.FromPolygons([Vector(p) for p in uni], [tuple(t) for t in unif])
        self.head = BVHTree.FromPolygons([Vector(p) for p in head], [tuple(t) for t in headf])
        # torso radius map
        self.ys = np.linspace(0.93, 1.56, 64); self.nt = 96
        R = np.zeros((64, 96))
        for i, y in enumerate(self.ys):
            for k in range(96):
                a = 2 * math.pi * k / 96
                R[i, k] = self.far(self.torso, (0, y, 0.0), (math.sin(a), 0, -math.cos(a)), 0.32) or np.nan
        for k in range(96):
            c = R[:, k]; ok = ~np.isnan(c); R[:, k] = np.interp(self.ys, self.ys[ok], c[ok])
        R = np.minimum(R, np.median(R, 1, keepdims=True) * 1.5)
        self.R = np.maximum(gsmooth(R, 2.6, True), gsmooth(R, 0.7, True) - 0.003)

    @staticmethod
    def far(tree, o, d, mx=0.4):
        """distance of the outermost surface along a ray from inside"""
        o = Vector(o); d = Vector(d).normalized(); h = tree.ray_cast(o + d * mx, -d, mx)
        return mx - h[3] if h[0] is not None else None

    def rad(self, y, a):
        i = np.interp(y, self.ys, np.arange(64)); k = (a / (2 * math.pi) * 96) % 96
        i0 = min(int(i), 62); k0 = int(k) % 96; fi, fk = i - i0, k - int(k); R = self.R
        return (R[i0, k0] * (1 - fk) + R[i0, (k0 + 1) % 96] * fk) * (1 - fi) + (R[i0 + 1, k0] * (1 - fk) + R[i0 + 1, (k0 + 1) % 96] * fk) * fi

    def tp(self, y, a, off=0.0):
        r = self.rad(y, a) + off
        return np.array([math.sin(a) * r, y, -math.cos(a) * r])

    def tn(self, y, a):
        e = 0.05; da = self.tp(y, a + e) - self.tp(y, a - e); dy = self.tp(y + 0.03, a) - self.tp(y - 0.03, a)
        return unit(np.cross(da, dy)) * (1 if np.dot(np.cross(da, dy), [math.sin(a), 0, -math.cos(a)]) > 0 else -1)

    def panel(self, y0, y1, a0, a1, base, th, nr=16, nc=18, edge=0.02):
        """padded panel lying on the torso; a0/a1 are functions of t in 0..1 (bottom to top)"""
        v = []
        for i in range(nr):
            t = i / (nr - 1); t = 0.5 - 0.5 * math.cos(math.pi * t); y = y0 + (y1 - y0) * t
            for k in range(nc):
                u = k / (nc - 1); u = 0.5 - 0.5 * math.cos(math.pi * u)
                lo, hi = a0(t), a1(t); a = lo + (hi - lo) * u
                ed = min(t * (y1 - y0), (1 - t) * (y1 - y0), u * (hi - lo) * 0.17, (1 - u) * (hi - lo) * 0.17)
                e = min(1, ed / edge); v.append(self.tp(y, a, base + th * math.sqrt(max(0, 1 - (1 - e) ** 2)) - (0.004 if ed <= 0 else 0)))
        return v, grid_faces(nr, nc)

    def mount(self, mesh, y, a, off, tilt=0.0):
        r, u, o = frame(self.tn(y, a))
        if tilt: M = rot(o, tilt); r, u = M @ r, M @ u
        return place(mesh, self.tp(y, a) + o * off, r, u, o)


def D(x): return x * math.pi / 180


def head_shell(B, off, az_n=48, rows=None, smooth=2.0, minoff=0.002, zc=None):
    """points around the head: rows are ('c', y) cylinder rings on the neck axis or ('s', elevation)"""
    j = B.j; c = j['headC']; pts = np.zeros((len(rows), az_n, 3)); R = np.zeros((len(rows), az_n)); O = []; Dn = []
    for i, (k, q) in enumerate(rows):
        for a in range(az_n):
            t = 2 * math.pi * a / az_n
            if k == 'c':
                f = min(1, max(0, (c[1] - q) / (c[1] - j['neck'][1]))); o = np.array([0, q, c[2] * (1 - f) + (j['neck'][2] - 0.012) * f]); d = np.array([math.sin(t), 0, -math.cos(t)])
            else: o = c; d = np.array([math.sin(t) * math.cos(q), math.sin(q), -math.cos(t) * math.cos(q)])
            h = [x for x in (B.far(B.head, o, d, 0.22), None) if x]
            R[i, a] = max(h) if h else np.nan; O.append(o); Dn.append(d)
    for i in range(len(rows)):
        bad = np.isnan(R[i])
        if bad.any(): R[i, bad] = np.nanmean(R[i]) if not bad.all() else R[i - 1]
    azd = np.abs((np.arange(az_n) / az_n * 360 + 180) % 360 - 180)
    Rs = np.maximum(gsmooth(R, smooth, True) + off, R + minoff) + 0.006 * np.clip(1 - azd / 22, 0, 1)
    O = np.array(O).reshape(len(rows), az_n, 3); Dn = np.array(Dn).reshape(len(rows), az_n, 3)
    return O + Dn * Rs[..., None], R, O, Dn


def build(B):
    P = []; j = B.j
    def part(*a, **k): p = Part(*a, **k); P.append(p); return p
    # ------------------------------------------------ plate carrier
    ve = part('vest', 'vest', 'vest')
    sh = lambda lo, hi: (lambda t: D(lo) if t < 0.62 else D(lo + (hi - lo) * min(1, (t - 0.62) / 0.3)))
    ve.add(*B.panel(1.085, 1.455, sh(-47, -27), sh(47, 27), 0.006, 0.030, 18, 20), rigid=False)  # front plate bag
    ve.add(*B.panel(1.085, 1.485, sh(133, 150), sh(227, 210), 0.006, 0.030, 18, 20), rigid=False)  # back plate bag
    for s in (-1, 1):  # cummerbund
        a, b = (42, 138) if s > 0 else (222, 318)
        for k, (y0, y1) in enumerate([(1.09, 1.155), (1.165, 1.23)]):
            ve.add(*B.panel(y0, y1, lambda t, a=a: D(a), lambda t, b=b: D(b), 0.006, 0.013, 6, 14, 0.008), rigid=False)
        # shoulder strap: over the trapezius from the front to the back panel
        pts, nr = [], []
        x = 0.088 * s
        for q in np.linspace(0, 1, 15):
            z = -0.105 + 0.215 * q
            h = B.uni.ray_cast(Vector((x, 1.75, z)), Vector((0, -1, 0)), 0.6)
            pts.append(np.array(h[0]) if h[0] else np.array([x, 1.4, z])); nr.append(np.array(h[1]) if h[0] else np.array([0, 1, 0]))
        pts = np.array(pts); nr = np.array(nr); nr[nr[:, 1] < 0] *= -1
        for _ in range(4): pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4; nr[1:-1] += nr[:-2] + nr[2:]
        pts = pts + np.array([unit(n) for n in nr]) * 0.013
        k0 = next(i for i, p in enumerate(pts) if p[1] > 1.45); k1 = max(i for i, p in enumerate(pts) if p[1] > 1.46); pts, nr = pts[k0:k1 + 1], nr[k0:k1 + 1]
        A0 = [B.tp(y, D(22 * s), 0.022) for y in (1.385, 1.425)]; A1 = [B.tp(y, D(180 - 22 * s), 0.024) for y in (1.455, 1.41)]
        pts = np.vstack([A0, pts, A1]); nr = np.vstack([[B.tn(1.4, D(22 * s))] * 2, nr, [B.tn(1.43, D(180 - 22 * s))] * 2])
        for _ in range(3): pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4; nr[1:-1] = (nr[:-2] + 2 * nr[1:-1] + nr[2:]) / 4
        ve.add(*ribbon(pts, nr, 0.062, 0.016), rigid=False)
    # ------------------------------------------------ pouches
    mg = part('mags', 'pouch', 'pouch')
    for i, a in enumerate((-25, 0, 25)):
        mg.add(*B.mount(rbox(0.074, 0.125, 0.032, 0.007), 1.155, D(a), 0.051))
        mg.add(*B.mount(rbox(0.076, 0.045, 0.036, 0.006), 1.205, D(a), 0.053), mat='vest')  # flap
        mg.add(*B.mount(rbox(0.02, 0.03, 0.006, 0.002, 1), 1.183, D(a), 0.073), mat='black')  # buckle
    ad = part('admin', 'pouch', 'pouch', 1)
    ad.add(*B.mount(rbox(0.15, 0.075, 0.022, 0.006), 1.335, D(2), 0.045)); ad.add(*B.mount(rbox(0.09, 0.03, 0.004, 0.0015, 1), 1.345, D(2), 0.058), mat='patch')
    ad.add(*B.mount(rbox(0.05, 0.085, 0.03, 0.008), 1.14, D(62), 0.034)); ad.add(*B.mount(rbox(0.095, 0.115, 0.05, 0.012), 1.15, D(292), 0.042)); ad.add(*B.mount(rbox(0.097, 0.03, 0.053, 0.008), 1.2, D(292), 0.043), mat='vest')
    ra = part('radio', 'pouch', 'black', 1)
    ra.add(*B.mount(rbox(0.066, 0.12, 0.04, 0.007), 1.2, D(100), 0.042), mat='pouch'); ra.add(*B.mount(rbox(0.056, 0.05, 0.032, 0.005), 1.275, D(100), 0.042))
    ra.add(*B.mount(cyl(0.007, 0.05, 8), 1.315, D(94), 0.042)); ra.add(*B.mount(cyl(0.0035, 0.25, 6), 1.44, D(103), 0.046))
    ra.add(*B.mount(rbox(0.036, 0.055, 0.022, 0.005), 1.36, D(-33), 0.05))  # push-to-talk
    pk = part('pack', 'vest', 'pouch', 1)
    pk.add(*B.mount(rbox(0.25, 0.32, 0.085, 0.026, 3, 0.9), 1.29, D(180), 0.077)); pk.add(*B.mount(rbox(0.19, 0.13, 0.035, 0.014, 2, 0.92), 1.215, D(180), 0.13), mat='vest')
    for x in (-6, 6): pk.add(*B.mount(rbox(0.022, 0.31, 0.006, 0.002, 1), 1.3, D(180 + x * 2.2), 0.124), mat='vest')
    be = part('belt', 'pouch', 'vest')
    be.add(*[q for q in _belt(B)], rigid=False)
    be.add(*B.mount(rbox(0.05, 0.042, 0.012, 0.003, 1), 1.055, D(0), 0.024), mat='black')
    ho = part('holster', 'pouch', 'black')
    x, y, z = j['thighR'] ; tx = B.uni.ray_cast(Vector((0.4, 0.84, -0.01)), Vector((-1, 0, 0)), 0.4)[0]
    hp = np.array(tx) + [0.022, 0, 0]
    r, u, o = frame((1, 0.06, -0.05))
    ho.add(*place(rbox(0.095, 0.17, 0.03, 0.008), hp, r, u, o)); ho.add(*place(rbox(0.05, 0.1, 0.034, 0.01), hp + [0.004, 0.09, 0.025], r, u, o)); ho.add(*place(rbox(0.035, 0.13, 0.008, 0.002, 1), hp + [-0.006, 0.13, 0], r, u, o), mat='vest')
    du = part('dump', 'pouch', 'pouch', 1)
    q = B.uni.ray_cast(Vector((-0.4, 0.9, 0.04)), Vector((1, 0, 0)), 0.4)[0]; r, u, o = frame((-1, 0.1, 0.25))
    du.add(*place(rbox(0.12, 0.17, 0.06, 0.02, 3), np.array(q) + [-0.024, -0.01, 0.01], r, u, o))
    # ------------------------------------------------ knee pads: caps cast onto the trousers
    kn = part('knees', 'pouch', 'pad')
    for s, S in ((-1, 'L'), (1, 'R')):
        k = j['shin' + S]; v = []; nr, nc = 9, 11
        for i in range(nr):
            for c in range(nc):
                a = (c / (nc - 1) - 0.5) * D(165); y = k[1] - 0.035 + (i / (nr - 1) - 0.42) * 0.19
                d = np.array([math.sin(a), 0, -math.cos(a)]); o = np.array([k[0] + (j['thigh' + S][0] - k[0]) * (y - k[1]) * 2, y, k[2] + 0.01])
                h = B.far(B.uni, o, d, 0.2) or 0.07
                e = max(abs(i / (nr - 1) * 2 - 1) ** 3, abs(c / (nc - 1) * 2 - 1) ** 4); v.append(o + d * (h + 0.003 + 0.019 * math.sqrt(max(0, 1 - e))))
        g = np.array(v).reshape(nr, nc, 3)
        for _ in range(2): g[1:-1, 1:-1] = (g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:] + 2 * g[1:-1, 1:-1]) / 6
        kn.add(g.reshape(-1, 3), grid_faces(nr, nc), rigid=False)
    # ------------------------------------------------ armbands (team colour)
    ab = part('band', 'pouch', 'band')
    for S in 'LR':
        a, b = j['uarm' + S], j['farm' + S]; ax = unit(b - a); r, u, o = frame(ax); v = []
        for t, off in [(0.38, 0.001), (0.39, 0.006), (0.55, 0.006), (0.56, 0.001)]:
            for c in range(16):
                q = 2 * math.pi * c / 16; d = r * math.cos(q) + u * math.sin(q); o0 = a + (b - a) * t
                v.append(o0 + d * ((B.far(B.arm, o0, d, 0.13) or 0.065) + off))
        ab.add(v, grid_faces(4, 16, True), rigid=False)
    head_gear(B, part)
    return P


def _belt(B):
    v = []; n = 40; ys = [(1.03, 0.002), (1.032, 0.021), (1.077, 0.021), (1.079, 0.002)]
    for y, o in ys:
        for k in range(n): v.append(B.tp(y, 2 * math.pi * k / n, o))
    return v, grid_faces(4, n, True)


def head_gear(B, part):
    c = B.j['headC']; E = (B.j['eyeL'] + B.j['eyeR']) / 2
    # ellipsoid around the scalp
    ds = []
    for e in np.linspace(D(20), D(85), 9):
        for a in np.linspace(0, 2 * math.pi, 36, endpoint=False):
            d = np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)]); h = B.far(B.head, c, d, 0.25)
            if h: ds.append(d * h)
    ds = np.array(ds); A = np.concatenate([ds ** 2, ds[:, 1:]], 1); s = np.linalg.lstsq(A, np.ones(len(A)), rcond=None)[0]
    cy, cz = -s[3] / (2 * s[1]), -s[4] / (2 * s[2]); k = 1 + s[1] * cy ** 2 + s[2] * cz ** 2; ax = np.sqrt(k / s[:3])
    miss = np.max(np.linalg.norm((ds - [0, cy, cz]) / ax, axis=1)); ax *= miss
    hc = c + [0, cy, cz]; print('head ellipsoid', ax.round(3), hc.round(3), 'miss', round(miss, 3))

    def helm(p, off, low, lip, mat, rows=11, n=36):
        """low(azimuth) = lower edge height (metres, relative to hc)"""
        v = []; r = ax + off
        def pt(a, e, x=0.0): return hc + np.array([math.sin(a) * math.cos(e) * (r[0] + x), math.sin(e) * (r[1] + x), -math.cos(a) * math.cos(e) * (r[2] + x)])
        for i in range(rows):
            for q in range(n):
                a = 2 * math.pi * q / n; e0 = math.asin(max(-0.95, min(0.95, low(a) / r[1])))
                t = i / (rows - 1); e = e0 + (D(89) - e0) * t ** 0.92
                v.append(pt(a, e, lip * max(0, 1 - t * 9) if lip else 0))
        # inner rim
        for x in (-0.004, -0.013):
            for q in range(n):
                a = 2 * math.pi * q / n; e0 = math.asin(max(-0.95, min(0.95, low(a) / r[1]))); v.append(pt(a, e0 + (0.03 if x < -0.01 else -0.01), x + (lip or 0)))
        f = grid_faces(rows, n, True) + [tuple(range((rows - 1) * n, rows * n))]
        o = rows * n
        for q in range(n):
            b = (q + 1) % n; f.append((o + q, o + b, b, q)); f.append((o + n + q, o + n + b, o + b, o + q))
        p.add(v, f, mat); return pt
    eye = E[1] - hc[1]
    def sm(x, a, b): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
    # modern high-cut
    def low1(a):
        q = abs((a + math.pi) % (2 * math.pi) - math.pi)
        return eye + 0.038 + 0.012 * sm(q, 0.5, 1.1) - 0.05 * sm(q, 1.75, 2.5)
    h1 = part('helmet1', 'headgear', 'helmet'); pt = helm(h1, 0.017, low1, 0, 'helmet')
    for s in (-1, 1):  # side rails
        v = []
        for a in np.linspace(D(38), D(118), 9):
            for y, x in ((0.058, .001), (0.058, .009), (0.082, .009), (0.082, .001)):
                e = math.asin((eye + y) / (ax[1] + 0.017)); v.append(pt(s * a, e, x))
        h1.add(v, grid_faces(9, 4, False, s > 0), 'black')
    e = D(33); o = pt(0, e); r_, u_, o_ = frame(unit((o - hc) / (ax + 0.017) ** 2))
    h1.add(*place(rbox(0.044, 0.05, 0.012, 0.003, 1), o + o_ * 0.004, r_, u_, o_), mat='black')
    nv = part('nvg', 'headgear', 'black', 1)
    nv.add(*place(rbox(0.03, 0.03, 0.045, 0.005), o + o_ * 0.03, r_, u_, o_))
    for s in (-1, 1):
        q = o + o_ * 0.055 + r_ * s * 0.03 + np.array([0, 0.03, 0]); T = unit(np.array([0, 0.86, -0.5])); a1, a2, a3 = frame(T, (0, 0, 1))
        nv.add(*place(cyl(0.021, 0.085, 14, 0.018), q, a1, a3, a2)); nv.add(*place(cyl(0.0165, 0.006, 14), q + T * 0.044, a1, a3, a2), mat='lens')
    bp = pt(math.pi, D(12)); r_, u_, o_ = frame(unit((bp - hc) / (ax + 0.017) ** 2)); h1.add(*place(rbox(0.075, 0.05, 0.026, 0.008), bp + o_ * 0.012, r_, u_, o_), mat='vest')
    # steel helmet with net
    def low2(a):
        q = abs((a + math.pi) % (2 * math.pi) - math.pi)
        return eye + 0.032 - 0.022 * sm(q, 0.7, 1.5) - 0.012 * sm(q, 1.7, 2.6)
    h2 = part('helmet2', 'headgear', 'net'); helm(h2, 0.022, low2, 0.010, 'net')
    # headset
    hs = part('headset', 'headgear', 'black', 1)
    for s in (-1, 1):
        d = np.array([s, 0, 0]); q = np.array([0, E[1] - 0.012, c[2] + 0.028]); h = B.far(B.head, q, d, 0.2) or 0.085; r_, u_, o_ = frame(d)
        m = cyl(0.036, 0.034, 14, 0.031); hs.add(*place(m, q + d * (h + 0.004), r_, o_, -u_), mat='ear')
        hs.add(*place(cyl(0.022, 0.008, 12, 0.02), q + d * (h + 0.024), r_, o_, -u_))
    b = []
    q = np.array([-0.084, E[1] - 0.03, c[2] + 0.0]); m0 = B.j['mouth'] + [-0.028, 0, -0.014]
    for t in np.linspace(0, 1, 8): p = q * (1 - t) + m0 * t; b.append(p + np.array([-0.022, -0.008, -0.01]) * math.sin(math.pi * t))
    hs.add(*ribbon(b, [(-1, 0, -0.6)] * 8, 0.005, 0.004)); hs.add(*place(rbox(0.018, 0.012, 0.012, 0.003, 1), m0, *frame((0, 0, -1))))
    # chin strap
    cs = part('strap', 'headgear', 'black')
    for s in (-1, 1):
        pp, nn = [], []
        for t in np.linspace(0, 1, 11):
            p = np.array([s * 0.2 * (1 - t), 0, 0]); y = (hc[1] + eye + 0.045) * (1 - t) + (B.j['mouth'][1] - 0.052) * t; a = s * (D(92) * (1 - t) ** 0.8)
            o = np.array([0, y, c[2] - 0.0]); d = np.array([math.sin(a), 0, -math.cos(a)]); h = B.far(B.head, o, d, 0.2) or 0.07
            pp.append(o + d * (h + 0.0015)); nn.append(d)
        cs.add(*ribbon(pp, nn, 0.014, 0.0025))
    # eyewear
    def visor(p, r_off, half, y0, y1, mat, rows=5, n=17, bulge=0.004):
        v = []; F = []
        for q in range(n):
            a = (q / (n - 1) * 2 - 1) * half
            F.append(max(B.far(B.head, (0, y, c[2]), (math.sin(a), 0, -math.cos(a)), 0.22) or 0 for y in np.linspace(y0 + 0.012 * (abs(a) < D(14)), y1 + 0.006, 7)))
        F = np.array(F); F = np.maximum(np.convolve(np.pad(F, 2, mode='edge'), [.1, .2, .4, .2, .1], 'valid'), F) + 0.007 + r_off
        for i in range(rows):
            for q in range(n):
                a = (q / (n - 1) * 2 - 1) * half; y = y0 + (y1 - y0) * i / (rows - 1); nose = max(0, 1 - abs(a) / D(13)) * max(0, 1 - i / 2.2)
                y += nose * 0.009; e = abs(i / (rows - 1) * 2 - 1) ** 2
                rr = F[q] - bulge * e; v.append([math.sin(a) * rr, y, c[2] - math.cos(a) * rr])
        p.add(v, grid_faces(rows, n), mat)
        return np.array(v).reshape(rows, n, 3)
    gl = part('glasses', 'headgear', 'lens')
    g = visor(gl, 0.0, D(62), E[1] - 0.02, E[1] + 0.017, 'lens')
    gl.add(*ribbon(g[-1], [(math.sin(x), 0.4, -math.cos(x)) for x in np.linspace(-D(62), D(62), 17)], 0.006, 0.004), mat='black')
    for s, e in ((-1, 0), (1, -1)):
        p0 = g[-2, e]; p1 = np.array([s * (ax[0] + 0.004), E[1] + 0.004, c[2] + 0.02]); gl.add(*ribbon([p0, (p0 + p1) / 2 + [s * 0.004, 0, 0], p1], [(s, 0, 0)] * 3, 0.007, 0.003), mat='black')
    go = part('goggles', 'headgear', 'black', 0)  # ski-type, pushed up on the helmet
    n = 17; T = []
    for i, (dy, x) in enumerate([(-0.005, .000), (0.0, .015), (0.007, .02), (0.047, .02), (0.054, .015), (0.059, .000)]):
        for q in range(n):
            a = (q / (n - 1) * 2 - 1) * D(48); w = abs(q / (n - 1) * 2 - 1) ** 5; e = math.asin(min(.95, (eye + 0.062 + dy * (1 - 0.35 * w) + 0.012 * w) / (ax[1] + 0.022))); T.append(pt(a, e, 0.005 + x * (1 - 0.75 * w)))
    f = grid_faces(6, n); go.add(T, f, 'black'); go.m[-len(f) * 2:] = ['lens' if len(f) * 2 * 2 // 5 <= i < len(f) * 2 * 3 // 5 else 'black' for i in range(len(f) * 2)]
    st = [pt(a, math.asin((eye + 0.09 - 0.02 * math.sin((a - D(46)) / (2 * math.pi - D(92)) * math.pi)) / (ax[1] + 0.02)), 0.005) for a in np.linspace(D(46), 2 * math.pi - D(46), 22)]
    go.add(*ribbon(st, [unit(p - hc) for p in st], 0.026, 0.003), mat='vest')
    # balaclava with an eye opening
    neck = B.j['neck'][1]
    rows = [('c', y) for y in np.linspace(neck - 0.02, c[1] - 0.012, 15)] + [('s', D(x)) for x in np.linspace(0, 86, 9)]
    pts, R, O, Dn = head_shell(B, 0.004, 48, rows, 0.8, 0.0035)
    yy = pts[..., 1]; az = np.abs((np.arange(48) / 48 * 360 + 180) % 360 - 180)
    hole = lambda i, k: abs(yy[i, k] - (E[1] + 0.001)) < 0.0215 and az[k] < 47
    # snap the rim of the opening
    f = []
    for q in grid_faces(len(rows), 48, True):
        cc = np.mean([[pts[x // 48, x % 48][1], min(az[x % 48], 99)] for x in q], 0)
        if abs(cc[0] - E[1] - 0.001) < 0.0225 and cc[1] < 46: continue
        f.append(q)
    f.append(tuple(range(48 * (len(rows) - 1), 48 * len(rows))))
    ba = part('balaclava', 'headgear', 'knit'); ba.add(pts.reshape(-1, 3), f, rigid=False)
    # neck gaiter pulled over the nose
    rows = [('c', y) for y in np.linspace(neck - 0.03, E[1] - 0.014, 15)]
    pts, R, O, Dn = head_shell(B, 0.007, 48, rows, 1.1, 0.0045)
    rng = np.random.default_rng(4); w = gsmooth(rng.normal(size=R.shape), 1.1, True) * np.linspace(1.5, 0.25, len(rows))[:, None]
    pts += Dn * (w * 0.007)[..., None]
    low = np.clip((az - 60) / 70, 0, 1); pts[-3:, :, 1] -= (low * 0.045 * np.array([0.35, 0.7, 1])[:, None])
    ga = part('gaiter', 'headgear', 'scarf'); ga.add(pts.reshape(-1, 3), grid_faces(len(rows), 48, True), rigid=False)
    # loose scarf around the neck
    v = []; nu, nv_ = 40, 9; rng = np.random.default_rng(9); fold = gsmooth(rng.normal(size=(nv_, nu)), 1.0, True)
    for i in range(nv_):
        t = i / (nv_ - 1); y = neck - 0.075 + 0.095 * t
        for q in range(nu):
            a = 2 * math.pi * q / nu; bulge = math.sin(math.pi * t) ** 0.6; fr = max(0, math.cos(a)); r = 0.074 + 0.03 * bulge * (1 + 0.5 * fr) + 0.03 * (1 - t) * (0.5 + 0.5 * abs(math.sin(a))) + fold[i, q] * 0.013 * bulge
            v.append([math.sin(a) * r * 1.05, y - 0.02 * fr * (1 - t), B.j['neck'][2] - 0.012 - math.cos(a) * r])
    sc = part('scarf', 'headgear', 'scarf'); sc.add(v, grid_faces(nv_, nu, True), rigid=False)
