"""MakeHuman data (CC0) -> numpy: morphed bodies, fitted clothes, reduced skeleton and weights."""
import json, os
import numpy as np

MH = os.environ.get('MH_DATA', '/home/user/makehumancommunity/makehuman/makehuman/data')
PACKS = os.environ.get('MH_PACKS', '/tmp/claude-0/s/338044074942/scratchpad/mh/packs/x')
SYS = PACKS + '/makehuman_system_assets'


def load_obj(path):
    v, vt, faces, fuv, groups, g = [], [], [], [], [], ''
    for l in open(path, errors='ignore'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1] if len(p) > 1 else ''
        elif p[0] == 'f':
            a = [q.split('/') for q in p[1:]]
            i = [int(q[0]) - 1 for q in a]
            u = [int(q[1]) - 1 if len(q) > 1 and q[1] else -1 for q in a]
            for k in range(1, len(i) - 1):
                faces.append((i[0], i[k], i[k + 1])); fuv.append((u[0], u[k], u[k + 1])); groups.append(g)
    return dict(v=np.array(v), vt=np.array(vt) if vt else np.zeros((0, 2)), f=np.array(faces), fu=np.array(fuv), g=np.array(groups))


BASE = load_obj(MH + '/3dobjs/base.obj')
NB = len(BASE['v'])
_tc = {}


def target(name):
    if name not in _tc:
        idx, d = [], []
        for l in open(f'{MH}/targets/{name}.target'):
            p = l.split()
            if len(p) == 4 and p[0][0] != '#': idx.append(int(p[0])); d.append([float(x) for x in p[1:]])
        _tc[name] = (np.array(idx, int), np.array(d).reshape(-1, 3))
    return _tc[name]


def morph(muscle=0.7, weight=0.5, height=0.55, race=None, prop=0.4, extra=None):
    """macro values 0..1 (0.5 average); extra: {'nose/nose-hump-incr': 0.4, ...}"""
    v = BASE['v'].copy()

    def add(n, w):
        if abs(w) < 1e-4: return
        i, d = target(n); v[i] += d * w

    def tri(x): return {'min': max(0, 1 - 2 * x), 'average': 1 - abs(2 * x - 1), 'max': max(0, 2 * x - 1)}
    for r, w in (race or {'caucasian': 1}).items(): add(f'macrodetails/{r}-male-young', w)
    for m, wm in tri(muscle).items():
        for k, ww in tri(weight).items():
            t = f'male-young-{m}muscle-{k}weight'
            add('macrodetails/universal-' + t, wm * ww)
            h = height * 2 - 1
            add(f'macrodetails/height/{t}-{"max" if h > 0 else "min"}height', wm * ww * abs(h))
            add(f'macrodetails/proportions/{t}-idealproportions', wm * ww * prop)
    for n, w in (extra or {}).items():
        if '/*' in n: add(n.replace('*', 'l'), w); add(n.replace('*', 'r'), w)
        else: add(n, w)
    v[:, 1] -= v[BASE_BODY, 1].min()
    return v


_body_faces = BASE['g'] == 'body'
BASE_BODY = np.unique(BASE['f'][_body_faces])


class Clo:
    """A proxy (.mhclo) that follows the base mesh."""

    def __init__(self, folder, name=None):
        name = name or [f for f in os.listdir(folder) if f.endswith('.mhclo')][0]
        self.dir = folder; self.scale = {}; rows = []; self.delete = set(); mode = None; objf = None
        for l in open(f'{folder}/{name}', errors='ignore'):
            p = l.split()
            if not p or p[0][0] == '#': continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): self.scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'obj_file': objf = p[1]
            elif p[0] == 'verts': mode = 'v'
            elif p[0] == 'delete_verts': mode = 'd'
            elif mode == 'v' and p[0].lstrip('-').isdigit():
                if len(p) == 1: rows.append([int(p[0])] * 3 + [1, 0, 0, 0, 0, 0])
                else: rows.append([int(x) for x in p[:3]] + [float(x) for x in p[3:9]] + [0] * (9 - len(p)))
            elif mode == 'd':
                t = ' '.join(p).replace(' - ', '-').split()
                for q in t:
                    if '-' in q: a, b = q.split('-'); self.delete.update(range(int(a), int(b) + 1))
                    elif q.isdigit(): self.delete.add(int(q))
            elif not p[0].lstrip('-').isdigit(): mode = None
        r = np.array(rows, float)
        self.i = r[:, :3].astype(int); self.w = r[:, 3:6]; self.d = r[:, 6:9]
        self.obj = load_obj(f'{folder}/{objf}')

    def fit(self, base):
        s = np.ones(3)
        for k, (a, b, d) in self.scale.items(): s[k] = abs(base[a, k] - base[b, k]) / d
        return (base[self.i] * self.w[:, :, None]).sum(1) + self.d * s

    def weights(self, bw):
        w = (bw[self.i] * np.clip(self.w, 0, None)[:, :, None]).sum(1)
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- skeleton
RIG = json.load(open(MH + '/rigs/default.mhskel'))
S = ['L', 'R']
BONES = ['hips', 'spine', 'spine2', 'chest', 'neck', 'head', 'jaw', 'eyeL', 'eyeR', 'lidL', 'lidR']
PARENT = dict(hips=None, spine='hips', spine2='spine', chest='spine2', neck='chest', head='neck', jaw='head', eyeL='head', eyeR='head', lidL='head', lidR='head')
HEAD = dict(hips='root', spine='spine05', spine2='spine03', chest='spine02', neck='neck01', head='head', jaw='jaw', eyeL='eye.L', eyeR='eye.R', lidL='eye.L', lidR='eye.R')
MAP = {'root': 'hips', 'spine05': 'spine', 'spine04': 'spine', 'spine03': 'spine2', 'spine02': 'chest', 'spine01': 'chest', 'neck01': 'neck', 'neck02': 'neck', 'neck03': 'neck', 'head': 'head', 'jaw': 'jaw'}
for s in S:
    for n, p, h in [('clav', 'chest', 'clavicle'), ('uarm', 'clav', 'upperarm01'), ('farm', 'uarm', 'lowerarm01'), ('twist', 'farm', 'lowerarm02'), ('hand', 'farm', 'wrist'),
                    ('thumb1', 'hand', 'finger1-1'), ('thumb2', 'thumb1', 'finger1-2'), ('index1', 'hand', 'finger2-1'), ('index2', 'index1', 'finger2-2'), ('index3', 'index2', 'finger2-3'),
                    ('grip1', 'hand', 'finger4-1'), ('grip2', 'grip1', 'finger4-2'), ('grip3', 'grip2', 'finger4-3'),
                    ('thigh', 'hips', 'upperleg01'), ('shin', 'thigh', 'lowerleg01'), ('foot', 'shin', 'foot'), ('toe', 'foot', 'toe3-1')]:
        BONES.append(n + s); PARENT[n + s] = p + s if p + s in BONES else p; HEAD[n + s] = f'{h}.{s}'
    m = {'clavicle': 'clav', 'shoulder01': 'clav', 'upperarm01': 'uarm', 'upperarm02': 'uarm', 'lowerarm01': 'farm', 'lowerarm02': 'twist', 'wrist': 'hand', 'pelvis': 'hips',
         'upperleg01': 'thigh', 'upperleg02': 'thigh', 'lowerleg01': 'shin', 'lowerleg02': 'shin', 'foot': 'foot', 'eye': 'eye', 'orbicularis03': 'lid'}
    for a, b in m.items(): MAP[f'{a}.{s}'] = b if b == 'hips' else b + s
    for k in (1, 2, 3):
        MAP[f'finger1-{k}.{s}'] = f'thumb{min(k, 2)}{s}'; MAP[f'finger2-{k}.{s}'] = f'index{k}{s}'
        for f in (3, 4, 5): MAP[f'finger{f}-{k}.{s}'] = f'grip{k}{s}'
        for f in range(1, 6): MAP[f'toe{f}-{k}.{s}'] = 'toe' + s
BI = {b: i for i, b in enumerate(BONES)}


def reduce_bone(b):
    while b not in MAP: b = RIG['bones'][b]['parent']
    return MAP[b]


def base_weights():
    w = np.zeros((NB, len(BONES)))
    for b, l in json.load(open(MH + '/rigs/default_weights.mhw'))['weights'].items():
        k = BI[reduce_bone(b)]
        for i, x in l: w[int(i), k] += x
    s = w.sum(1, keepdims=True)
    return np.where(s > 0, w / np.maximum(s, 1e-9), 0)


def joint(v, name): return v[RIG['joints'][name]].mean(0)


def joints(v):
    """bone heads plus a few tips used by the runtime"""
    j = {b: joint(v, RIG['bones'][HEAD[b]]['head']) for b in BONES}
    j['eyeL'] = joint(v, 'eye.L____head'); j['eyeR'] = joint(v, 'eye.R____head'); j['lidL'] = j['eyeL']; j['lidR'] = j['eyeR']
    for s in S:
        for n, b in [('thumb3', 'finger1-3'), ('index4', 'finger2-3'), ('grip4', 'finger4-3'), ('toeEnd', 'toe3-3')]: j[n + s] = joint(v, RIG['bones'][f'{b}.{s}']['tail'])
        j['knuckle' + s] = joint(v, RIG['bones'][f'finger3-1.{s}']['head'])
        j['pinky' + s] = joint(v, RIG['bones'][f'finger5-1.{s}']['head'])
    j['headTop'] = joint(v, 'head____tail')
    return j


def to_game(p):
    """MakeHuman decimetres facing +Z -> metres facing -Z"""
    p = np.asarray(p, float) * 0.1
    return p * [-1, 1, -1]
