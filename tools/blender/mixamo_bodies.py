# Прави тела от MakeHuman (CC0) за качване в Mixamo (автоматичен скелет).
#   MH_BASE=.../base.obj MH_TARGETS=.../targets.npz python3 tools/blender/mixamo_bodies.py
# Пише assets/mixamo/upload_man.obj и upload_woman.obj (метри, Y нагоре, лицето към +Z).
import os, numpy as np
BASE, TG = os.environ['MH_BASE'], os.environ['MH_TARGETS']
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'mixamo')
V, G, cur = [], {}, None
for l in open(BASE):
    if l.startswith('v '): V.append([float(t) for t in l.split()[1:4]])
    elif l.startswith('g '): cur = l.split()[1]
    elif l.startswith('f '): G.setdefault(cur, []).append([int(t.split('/')[0]) - 1 for t in l.split()[1:]])
V = np.array(V); T = np.load(TG)
def morph(gender, age):
    ages = {'young': 1 - (age - 0.5) * 2, 'old': (age - 0.5) * 2}
    P = V.copy()
    for gn, gw in (('female', 1 - gender), ('male', gender)):
        for an, aw in ages.items():
            for name, w in [('universal-%s-%s-averagemuscle-averageweight' % (gn, an), 1)] + [('%s-%s-%s' % (r, gn, an), rw) for r, rw in (('caucasian', .7), ('african', .15), ('asian', .15))]:
                k = 'targets/macrodetails/' + name
                if k + '.index' in T.files and len(T[k + '.index']): P[T[k + '.index'].astype(int)] += T[k + '.vector'] * 1e-3 * w * gw * aw
    return P
for name, g, a in (('upload_man', 1.0, 0.62), ('upload_woman', 0.0, 0.56)):
    P = morph(g, a); faces = G['body']
    used = sorted({i for f in faces for i in f}); rm = {o: n for n, o in enumerate(used)}
    Q = P[used] * 0.1; Q[:, 1] -= Q[:, 1].min()
    with open(os.path.join(OUT, name + '.obj'), 'w') as f:
        f.write('# MakeHuman base mesh (CC0), %s\n' % name)
        for v in Q: f.write('v %.5f %.5f %.5f\n' % tuple(v))
        for fc in faces: f.write('f ' + ' '.join(str(rm[i] + 1) for i in fc) + '\n')
    print(name, len(used), 'verts, height %.2f m' % Q[:, 1].max())
