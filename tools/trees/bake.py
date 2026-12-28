"""Scanned tree (millions of triangles) -> a few dozen cards, each a picture of one real branch.
usage: bake.py <scans> <out> <set>...    (sets are described in SETS)"""
import sys, json
import numpy as np
from scipy.cluster.vq import kmeans2
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import ConvexHull
from scan import load, shot, Image

# asset, node, size in the game relative to the scan, clusters, share of the leaves kept
SETS = {
    'fir': dict(size=2048, trees=[('fir_sapling_medium', 'fir_sapling_medium_a_LOD0', 1, 44, 1), ('fir_tree_01', 'fir_tree_01_a_LOD0', .78, 46, 1), ('fir_tree_01', 'fir_tree_01_b_LOD0', .86, 38, 1)], radial=True),
    'firsnow': dict(size=2048, trees=[('fir_sapling_medium', 'fir_sapling_medium_a_LOD0', 1, 44, 1), ('fir_tree_01', 'fir_tree_01_a_LOD0', .66, 46, 1), ('fir_sapling_medium', 'fir_sapling_medium_b_LOD0', 1, 36, 1)], radial=True, snow=True),
    'leaf': dict(size=2048, trees=[('tree_small_02', None, 1.75, 40, 1), ('island_tree_01', None, 1.6, 44, 1)]),
    'autumn': dict(size=1024, trees=[('tree_small_02', None, 1.75, 30, .16), ('island_tree_01', None, 1.6, 32, .1)], brown=True),
    'shrub': dict(size=1024, trees=[('searsia_lucida', 'searsia_lucida_c_LOD0', .62, 9, 1), ('searsia_lucida', 'searsia_lucida_e_LOD0', .9, 7, 1), ('shrub_02', 'shrub_02_c', .7, 6, 1)], shrub=True),
}


def is_leaf(p):
    return any(k in p.name for k in ('leaves', 'twig', 'shrub'))


def is_trunk(p, asset):
    return 'trunk' in p.name or p.name in ('island_tree_01', 'fir_sapling_medium_branches', 'searsia_lucida')


def shade(parts, crown, snow):
    """How much sky each vertex sees through the crown, by marching through a grid of leaf area; plus a little relief from the leaf's own slope."""
    q = 0.3 * crown
    lo = np.min([p.P.min(0) for p in parts], 0) - q * 2
    hi = np.max([p.P.max(0) for p in parts], 0) + q * 2
    n = np.ceil((hi - lo) / q).astype(int)
    G = np.zeros(n, np.float32)
    for p in parts:
        a, b, c = (p.P[p.I[:, k]] for k in range(3))
        nr = np.cross(b - a, c - a)
        ar = np.linalg.norm(nr, axis=1) / 2
        i = (((a + b + c) / 3 - lo) / q).astype(int)
        np.add.at(G, (i[:, 0], i[:, 1], i[:, 2]), ar * (0.45 if is_leaf(p) else 1))
    G = gaussian_filter(G / q ** 2, 0.7)
    T, wt = np.zeros_like(G), 0
    for d in [(0, 1, 0), (.7, .7, 0), (-.7, .7, 0), (0, .7, .7), (0, .7, -.7), (.95, .3, 0), (-.95, .3, 0), (0, .3, .95), (0, .3, -.95)]:
        s, w = np.zeros_like(G), 0.5 + d[1]
        for k in range(1, 9):
            o = [int(round(x * k * 1.0)) for x in d]
            s += np.roll(G, [-x for x in o], (0, 1, 2))
        T += np.exp(-0.42 * s) * w
        wt += w
    T /= wt
    T = T / np.percentile(T[G > 0.02], 96)
    out = []
    for p in parts:
        i = np.clip(((p.P - lo) / q).astype(int), 0, n - 1)
        ao = np.clip(T[i[:, 0], i[:, 1], i[:, 2]], 0, 1)
        a, b, c = (p.P[p.I[:, k]] for k in range(3))
        nr = np.cross(b - a, c - a)
        nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-12)
        up = np.zeros(len(p.P), np.float32)
        up[p.I.ravel()] = np.repeat(np.abs(nr[:, 1]), 3)
        out.append((0.34 + 0.66 * ao) * (0.8 + 0.24 * up))
        p.up, p.ao = up, ao
    return out


def basis(X, radial, axis):
    c = X.mean(0)
    w, V = np.linalg.eigh(np.cov((X - c).T))
    e1, e2, e3 = V[:, 2], V[:, 1], V[:, 0]
    if radial:  # along the branch: away from the stem
        out = c - axis(c[1])
        if e1 @ out < 0:
            e1 = -e1
    elif e1[1] < 0:
        e1 = -e1
    if e3[1] < 0:
        e3 = -e3
    e2 = np.cross(e3, e1)
    return e1, e2, e3


def outline(alpha, most=6):
    """Convex polygon round the picture with few corners, inside its rectangle. -> (n,2) 0..1, y up"""
    h, w = alpha.shape
    ys, xs = np.nonzero(alpha > 40)
    if len(xs) < 20:
        return None
    pts = np.concatenate([np.stack([xs + a, ys + b], 1) for a in (0, 1) for b in (0, 1)]).astype(float)
    P = pts[ConvexHull(pts).vertices]
    cr = lambda a, b: a[0] * b[1] - a[1] * b[0]
    while len(P) > 3:
        best = None
        n = len(P)
        for i in range(n):  # drop edge i..i+1, let its neighbours meet
            a, b, c, d = P[i - 1], P[i], P[(i + 1) % n], P[(i + 2) % n]
            u, v = b - a, c - d
            D = cr(u, v)
            if abs(D) < 1e-6:
                continue
            t, s = cr(d - a, v) / D, cr(d - a, u) / D
            X = a + u * t
            if t < 1 or s < 1 or X[0] < -.5 or X[1] < -.5 or X[0] > w + .5 or X[1] > h + .5:
                continue
            ar = abs(cr(b - X, c - X)) / 2
            if best is None or ar < best[0]:
                best = (ar, i, X)
        if best is None or (len(P) <= most and best[0] > 0.012 * w * h) or len(P) <= 4:
            break
        i, X, n = best[1], best[2], len(P)
        P[i] = X
        P = np.delete(P, (i + 1) % n, 0)
    P = np.clip(P, 0, [w, h])
    return np.stack([P[:, 0] / w, 1 - P[:, 1] / h], 1)


def bake(root, out, name):
    S = SETS[name]
    cells, trees = [], []
    rng = np.random.default_rng(4)
    for ti, (asset, node, scale, K, keep) in enumerate(S['trees']):
        parts = load(root, asset, node)
        for p in parts:
            p.P = p.P * np.float32(scale)
            if is_leaf(p) and keep < 1:  # drop whole leaves (connected patches)
                from scipy.sparse import coo_matrix
                from scipy.sparse.csgraph import connected_components
                n = len(p.P)
                e = p.I
                _, lab = connected_components(coo_matrix((np.ones(len(e) * 2, np.int8), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), (n, n)), False)
                ok = rng.random(lab.max() + 1) < keep
                p.I = p.I[ok[lab[p.I[:, 0]]]]
            if S.get('brown') and is_leaf(p):
                g = p.rgb.astype(np.float32).mean(2, keepdims=True)
                p.rgb = np.clip(g * np.float32([1.2, .96, .62]) + 12, 0, 255).astype(np.uint8)
        # the foot of the stem stands on the origin
        foot = np.concatenate([p.P for p in parts if is_trunk(p, asset)] or [p.P for p in parts])
        foot = foot[(foot[:, 1] > .1) & (foot[:, 1] < .7)] if not S.get('shrub') else np.zeros((1, 3))
        for p in parts:
            p.P = p.P - np.float32([np.median(foot[:, 0]), 0, np.median(foot[:, 2])])
        H = max(p.P[:, 1].max() for p in parts)
        sh = shade(parts, max(1, H / 9), S.get('snow'))
        if S.get('snow'):
            # snow lies on what looks at the sky
            for p, s in zip(parts, sh):
                p.lay = np.clip((p.ao - .28) * 2.6, 0, 1)
        trunks = [i for i, p in enumerate(parts) if is_trunk(p, asset)] if not S.get('shrub') else []
        stem = np.concatenate([parts[i].P for i in trunks]) if trunks else np.concatenate([p.P for p in parts])
        ys = np.linspace(0, H, 24)
        ax = np.array([np.median(stem[np.abs(stem[:, 1] - y) < H / 20][:, [0, 2]], 0) if (np.abs(stem[:, 1] - y) < H / 20).any() else [np.nan, np.nan] for y in ys])
        for k in range(2):
            b = np.isnan(ax[:, k])
            ax[b, k] = np.interp(ys[b], ys[~b], ax[~b, k]) if S.get('radial') else 0
        axis = lambda y: np.array([np.interp(y, ys, ax[:, 0]), y, np.interp(y, ys, ax[:, 1])])
        # triangles that go on cards: everything but the stem
        T = []
        for i, p in enumerate(parts):
            C = p.P[p.I].mean(1)
            if i in trunks:
                if name.startswith('fir') and 'sapling' in asset:  # stem and branches share a mesh there
                    c = np.array([np.interp(C[:, 1], ys, ax[:, 0]), C[:, 1], np.interp(C[:, 1], ys, ax[:, 1])]).T
                    far = np.linalg.norm(C - c, axis=1) > 0.2 * scale
                    T.append((i, np.nonzero(far)[0], C[far]))
                continue
            T.append((i, np.arange(len(p.I)), C))
        allC = np.concatenate([c for _, _, c in T])
        sub = allC[rng.choice(len(allC), min(40000, len(allC)), False)]

        def feat(X):
            if not S.get('radial'):
                return X
            a = np.stack([np.interp(X[:, 1], ys, ax[:, 0]), np.interp(X[:, 1], ys, ax[:, 1])], 1)
            d = X[:, [0, 2]] - a
            r = np.linalg.norm(d, axis=1, keepdims=True)
            return np.concatenate([d / np.maximum(r, 1e-6) * np.minimum(r, 1.3) * 1.25, X[:, 1:2] * 1.7, r * .12], 1)

        cen, _ = kmeans2(feat(sub), K, 30, minit='++', seed=3)
        tree = dict(cards=[], height=float(H), mesh=[])
        labs = []
        for i, ids, C in T:
            F = feat(C)
            l = np.empty(len(F), np.int32)
            for a in range(0, len(F), 200000):
                l[a:a + 200000] = ((F[a:a + 200000, None] - cen[None]) ** 2).sum(2).argmin(1)
            labs.append(l)
        import copy
        for k in range(K):
            sel, ss, pts = [], [], []
            for (i, ids, C), l in zip(T, labs):
                m = l == k
                if m.any():
                    q = copy.copy(parts[i])
                    q.I = parts[i].I[ids[m]]
                    sel.append(q)
                    ss.append(sh[i])
                    pts.append(C[m])
            if not pts:
                continue
            X = np.concatenate(pts)
            if len(X) < 40:
                continue
            e1, e2, e3 = basis(X, S.get('radial'), axis)
            c = X.mean(0)
            L = (X - c) @ np.stack([e1, e2, e3], 1)
            a, b = np.percentile(L, .3, 0), np.percentile(L, 99.7, 0)
            # wood has few triangles but must not be cut short
            wood = [C[l == k] for (i, ids, C), l in zip(T, labs) if not is_leaf(parts[i]) and (l == k).any()]
            if wood:
                W = (np.concatenate(wood) - c) @ np.stack([e1, e2, e3], 1)
                a, b = np.minimum(a, np.percentile(W, 1, 0)), np.maximum(b, np.percentile(W, 99, 0))
            a, b = a - .04 * scale, b + .04 * scale
            c = c + np.stack([e1, e2, e3], 1) @ ((a + b) / 2)
            h = (b - a) / 2
            for r, u, w in ((e2, e1, e3), (e3, e1, -e2)):
                hr = h[1] if r is e2 else h[2]
                cells.append(dict(tree=ti, parts=sel, shade=ss, R=np.stack([r, u, np.cross(r, u)]), c=c, half=(max(hr, .08), h[0]), kind='card'))
        for yaw in (0, np.pi / 2):
            r = np.array([np.cos(yaw), 0, np.sin(yaw)])
            lo, hi = np.min([(p.P @ r).min() for p in parts]), np.max([(p.P @ r).max() for p in parts])
            cells.append(dict(tree=ti, parts=parts, shade=sh, R=np.stack([r, [0, 1, 0], np.cross(r, [0, 1, 0])]), c=r * (lo + hi) / 2 + np.array([0, H / 2, 0]), half=((hi - lo) / 2, H / 2), kind='far'))
        for i in trunks:
            p = parts[i]
            tree['mesh'].append((p, sh[i], axis))
        # where the stem is and how thick, at heights a body meets
        tree['stem'] = []
        for y in (.6, 2.1):
            q = stem[np.abs(stem[:, 1] - y) < .35][:, [0, 2]]
            c = np.median(q, 0) if len(q) else np.zeros(2)
            tree['stem'].append([float(c[0]), float(c[1]), float(np.percentile(np.linalg.norm(q - c, axis=1), 60)) if len(q) else .1])
        trees.append(tree)
        print(name, asset, 'cells', len(cells), flush=True)

    # pack: shelves, at the largest scale that fits
    N = S['size']
    farpx = {ti: (250 if N == 2048 else 190) / trees[ti]['height'] for ti in range(len(trees))}

    def pack(px):
        o = []
        for i, c in enumerate(cells):
            q = farpx[c['tree']] if c['kind'] == 'far' else px
            o.append((int(np.ceil(c['half'][1] * 2 * q)) + 4, int(np.ceil(c['half'][0] * 2 * q)) + 4, i))
        o.sort(reverse=True)
        x = y = row = 0
        at = {}
        for h, w, i in o:
            if x + w > N:
                x, y, row = 0, y + row, 0
            if w > N or y + h > N:
                return None
            at[i] = (x + 2, y + 2)
            x += w
            row = max(row, h)
        return at
    lo, hi = 5, 900
    while hi / lo > 1.01:
        m = (lo * hi) ** .5
        lo, hi = (m, hi) if pack(m) else (lo, m)
    at = pack(lo)
    print(name, 'pixels per metre', round(lo), flush=True)
    A = np.zeros((N, N, 4), np.uint8)
    for i, c in enumerate(cells):
        x, y = at[i]
        px = farpx[c['tree']] if c['kind'] == 'far' else lo
        s = shot(c['parts'], c['R'], c['c'], c['half'], px, 3, c['shade'])
        if S.get('snow'):
            import copy
            W = []
            for p in c['parts']:
                q = copy.copy(p)
                q.rgb = np.full_like(p.rgb, 255)
                W.append(q)
            lay = shot(W, c['R'], c['c'], c['half'], px, 3, [p.lay * np.clip(p.up * 1.5 - .25, 0, 1) for p in c['parts']])[..., :1] / 255.
            light = np.clip(s[..., :3].mean(2, keepdims=True) / 90, .72, 1)
            lay = np.clip(lay * 1.25, 0, .96)
            s[..., :3] = s[..., :3] * (1 - lay) + np.float32([238, 243, 250]) * light * lay
        h, w = s.shape[:2]
        A[y:y + h, x:x + w] = s
        if c['kind'] == 'card':
            f = outline(s[..., 3], 6)
        else:
            f = outline(s[..., 3], 8)
        if f is None:
            continue
        P = c['c'] + ((f[:, :1] * 2 - 1) * w / px / 2) * c['R'][0] + ((f[:, 1:] * 2 - 1) * h / px / 2) * c['R'][1]
        uv = np.stack([(x + f[:, 0] * w) / N, 1 - (y + (1 - f[:, 1]) * h) / N], 1)
        trees[c['tree']]['cards' if c['kind'] == 'card' else 'far'] = trees[c['tree']].get('cards' if c['kind'] == 'card' else 'far', []) + [(P, uv)]
    # colour runs on under the cut-out, so that no dark seam shows in the distance
    idx = distance_transform_edt(A[..., 3] < 60, return_distances=False, return_indices=True)
    A[..., :3] = A[idx[0], idx[1], :3]
    Image.fromarray(A).save(f'{out}/{name}.png')
    J = []
    for t in trees:
        e = dict(height=t['height'], stem=t['stem'], cards=[[P.round(3).tolist(), uv.round(5).tolist()] for P, uv in t['cards']], far=[[P.round(3).tolist(), uv.round(5).tolist()] for P, uv in t['far']], trunk=None)
        if t['mesh']:
            p, s, axis = t['mesh'][0]
            tag = f'{name}_trunk{len(J)}'
            I = p.I
            if 'sapling' in p.name:  # only the stem stays solid, its branches are on the cards
                C = p.P[I].mean(1)
                I = I[np.linalg.norm(C - np.stack([axis(y) for y in np.round(C[:, 1], 2)]), axis=1) <= .24]
            p.P.tofile(f'{out}/{tag}.p')
            p.UV.astype(np.float32).tofile(f'{out}/{tag}.uv')
            s.astype(np.float32).tofile(f'{out}/{tag}.s')
            I.astype(np.uint32).tofile(f'{out}/{tag}.i')
            e['trunk'] = tag
        J.append(e)
    json.dump(J, open(f'{out}/{name}.raw.json', 'w'))
    print(name, 'done', [(len(t['cards']), sum(len(P) - 2 for P, _ in t['cards'])) for t in trees], flush=True)


if __name__ == '__main__':
    for n in sys.argv[3:]:
        bake(sys.argv[1], sys.argv[2], n)
