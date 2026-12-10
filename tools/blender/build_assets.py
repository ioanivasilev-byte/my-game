# Изгражда 3D моделите на играта в Blender и ги записва в assets/models.glb и assets/models.json (вграден glTF).
# Пуска се без екран:  python3 tools/blender/build_assets.py   (нужен е модулът bpy: pip install bpy)
# Всички мерки са в метри. Blender: Z е нагоре, лицето гледа към -Y (при запис става +Z в играта).
import bpy, bmesh, math, random, os, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models.glb')
rnd = random.Random(7)

# ───────── помощни ─────────
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj

def mesh_obj(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    return link(bpy.data.objects.new(name, me))

def from_bm(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.update()
    return link(bpy.data.objects.new(name, me))

def coords(obj):
    me = obj.data; a = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)

def set_coords(obj, a):
    obj.data.vertices.foreach_set('co', a.reshape(-1)); obj.data.update()

def smooth(obj, on=True):
    for p in obj.data.polygons: p.use_smooth = on

def apply_mods(obj):
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); objs[0].name = name; objs[0].data.name = name
    return objs[0]

def uv_sphere(name, r=1.0, seg=64, rings=40):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    return from_bm(name, bm)

def ico(name, r=1.0, sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return from_bm(name, bm)

def cyl(name, r1, r2, h, seg=24, rings=1, cap=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
    o = from_bm(name, bm)
    if rings > 1:
        m = o.modifiers.new('s', 'SUBDIVISION'); m.levels = 0
    return o

def g(x, s):  # гаусова камбана
    return np.exp(-(x / s) ** 2)

def noise3(p, f=1.0, seed=0):  # гладък шум от синуси, без зависимости
    x, y, z = p[:, 0] * f, p[:, 1] * f, p[:, 2] * f
    s = seed * 1.37
    return (np.sin(x * 1.7 + s) * np.cos(y * 2.3 - s) + np.sin(y * 3.1 + z * 1.3 + s) * 0.6 + np.sin(z * 4.7 + x * 2.9 - s) * 0.35 + np.sin((x + y + z) * 7.3 + s) * 0.18) / 2.1

def metaballs(name, balls, res=0.006, thresh=0.6):
    mb = bpy.data.metaballs.new(name); mb.resolution = res; mb.render_resolution = res; mb.threshold = thresh
    for kind, co, rad, size in balls:
        e = mb.elements.new(); e.co = co; e.radius = rad
        if kind == 'ell':
            e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = size
        elif kind == 'cap':
            e.type = 'CAPSULE'; e.size_x = size[0]
        else:
            e.type = 'BALL'
    o = link(bpy.data.objects.new(name + '_mb', mb))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    out = link(bpy.data.objects.new(name, me)); smooth(out)
    return out

def decimate(obj, ratio):
    m = obj.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; apply_mods(obj)

def raycast_y(obj, x, z):
    bvh = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    hit = bvh.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
    return hit[0]

EXPORT = []
def keep(o):
    EXPORT.append(o); return o

# ───────── ГЛАВА: черепът, лицето, ушите и шията ─────────
# Началото е при шията (в играта главата се върти оттам). Лицето е към -Y.
def make_head(name, kind='m'):
    o = uv_sphere(name, 1.0, 72, 48)
    p = coords(o)
    # основна форма: по-тясна отпред назад при жените и децата
    W, D, H = {'m': (0.077, 0.098, 0.118), 'f': (0.072, 0.094, 0.112), 'c': (0.08, 0.095, 0.11)}[kind]
    x, y, z = p[:, 0] * W, p[:, 1] * D, p[:, 2] * H
    zc = 0.17
    # челюст: долната половина се стеснява към брадичката
    low = np.clip(-p[:, 2], 0, 1)
    jaw = {'m': 0.30, 'f': 0.40, 'c': 0.34}[kind]
    x *= 1 - jaw * low ** 1.4
    # тилът е по-изпъкнал, лицето по-плоско
    y = np.where(y < 0, y * (0.92 - 0.06 * np.clip(p[:, 2], 0, 1)), y * 1.04)
    # брадичката излиза напред
    y -= 0.012 * g(p[:, 2] + 0.78, 0.22) * (p[:, 1] < 0)
    front = (y < 0).astype(float) * np.clip(-p[:, 1] * 1.3, 0, 1)
    Z = z  # относително спрямо центъра на черепа
    # вежди (надвеждна дъга)
    y -= front * 0.009 * g(Z - 0.035, 0.012) * g(np.abs(x) - 0.03, 0.028) * (1.2 if kind == 'm' else 0.6)
    # очни кухини
    y += front * 0.007 * g(Z - 0.017, 0.012) * g(np.abs(x) - 0.032, 0.014)
    # скули
    y -= front * 0.005 * g(Z + 0.005, 0.02) * g(np.abs(x) - 0.052, 0.02)
    x += np.sign(x) * 0.004 * g(Z + 0.0, 0.025) * front
    # нос: гръб, връх и ноздри
    nose_len = {'m': 0.052, 'f': 0.044, 'c': 0.036}[kind]
    tz = (Z - (-0.01)) / nose_len  # от върха (0) до основата (1)
    ridge = np.clip(1 - np.abs(tz - 0.5) * 2, 0, 1) ** 0.6
    prof = 0.004 + 0.016 * np.clip(1 - tz, 0, 1.2) * (tz > -0.25)
    y -= front * prof * ridge * g(x, 0.009 + 0.006 * np.clip(1 - tz, 0, 1))
    y -= front * 0.006 * g(Z + 0.012, 0.008) * g(np.abs(x) - 0.012, 0.007)  # ноздри
    # устни
    lips = {'m': 0.0045, 'f': 0.0065, 'c': 0.005}[kind]
    y -= front * lips * g(Z + 0.038, 0.006) * g(x, 0.02)   # горна
    y -= front * lips * 0.9 * g(Z + 0.05, 0.006) * g(x, 0.018)  # долна
    y += front * 0.0025 * g(Z + 0.044, 0.002) * g(x, 0.02)  # линия на устата
    # брадичка
    y -= front * 0.006 * g(Z + 0.078, 0.014) * g(x, 0.022)
    set_coords(o, np.stack([x, y, z + zc], 1))
    smooth(o)
    # уши
    ears = []
    for sx in (-1, 1):
        e = uv_sphere(name + '_ear', 1, 20, 14)
        q = coords(e); q[:, 0] *= 0.009; q[:, 1] *= 0.02; q[:, 2] *= 0.031
        q[:, 0] -= 0.004 * g(q[:, 2], 0.01)  # вдлъбнатина
        q += np.array([sx * (W * 0.985), 0.004, zc + 0.002])
        set_coords(e, q); smooth(e); e.rotation_euler = (0, 0, sx * 0.2); ears.append(e)
    # шия
    n = cyl(name + '_neck', 0.05 if kind != 'f' else 0.043, 0.045 if kind != 'f' else 0.04, 0.13, 28)
    n.location = (0, 0.006, 0.055); smooth(n)
    for e in ears + [n]:
        bpy.context.view_layer.objects.active = e; bpy.ops.object.select_all(action='DESELECT'); e.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    head = join([o] + ears + [n], name)
    return keep(head)

def make_eyes(head, name, kind):
    parts = []
    for sx in (-1, 1):
        x, z = sx * 0.031, 0.17 + 0.017
        hit = raycast_y(head, x, z)
        yy = hit.y + 0.0105 if hit else -0.085
        e = uv_sphere(name + '_w', 0.0115, 20, 14); e.location = (x, yy, z); parts.append(e)
    for o in parts:
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.transform_apply(location=True)
    w = join(parts, name + '_white'); smooth(w); keep(w)
    irs = []
    for sx in (-1, 1):
        x, z = sx * 0.031, 0.17 + 0.017
        hit = raycast_y(head, x, z)
        yy = (hit.y + 0.0105 if hit else -0.085) - 0.0098
        i = uv_sphere(name + '_i', 0.0052, 16, 10); i.scale = (1, 0.45, 1); i.location = (x, yy, z); irs.append(i)
    for o in irs:
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.transform_apply(location=True, scale=True)
    ir = join(irs, name + '_iris'); smooth(ir); keep(ir)
    # клепачи и вежди: тънки дъги над очите
    brows = []
    for sx in (-1, 1):
        bm = bmesh.new()
        pts = []
        for i in range(9):
            t = i / 8; xx = sx * (0.014 + t * 0.036); zz = 0.17 + 0.033 + math.sin(t * math.pi) * 0.004 - t * 0.002
            hit = raycast_y(head, xx, zz); yy = (hit.y - 0.0015) if hit else -0.09
            pts.append((xx, yy, zz))
        vs = []
        for (xx, yy, zz) in pts:
            vs.append(bm.verts.new((xx, yy, zz + 0.0028))); vs.append(bm.verts.new((xx, yy - 0.002, zz - 0.0028)))
        for i in range(8):
            bm.faces.new((vs[2 * i], vs[2 * i + 2], vs[2 * i + 3], vs[2 * i + 1]))
        brows.append(from_bm(name + '_brow', bm))
    keep(join(brows, name + '_brows'))

# коса, брада и мустаци: обвивки, които следват главата
def shell(head, name, sel, off, noise=0.0, seed=1, drop=None):
    o = head.copy(); o.data = head.data.copy(); o.name = name; o.data.name = name; link(o)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table(); bm.normal_update()
    kill = [v for v in bm.verts if not sel(v.co)]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    for v in bm.verts:
        n = v.normal; k = off + (noise * (math.sin(v.co.x * 260 + seed) * math.sin(v.co.z * 190 - seed) * 0.5 + 0.5) if noise else 0)
        v.co += n * k
        if drop: v.co.z -= drop(v.co)
    bm.to_mesh(o.data); bm.free(); o.data.update(); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.004; sol.offset = -1; apply_mods(o)
    return keep(o)

def make_hair(head, kind):
    zc = 0.17
    if kind == 'f':  # дълга коса, видима под булото отпред
        sel = lambda c: (c.z > zc + 0.03 and c.y > -0.075) or (c.y > 0.0 and c.z > zc - 0.09)
    else:
        sel = lambda c: (c.z > zc + 0.045 and c.y > -0.07) or (c.y > 0.02 and c.z > zc - 0.07) or (c.z > zc + 0.0 and abs(c.x) > 0.06 and c.y > -0.035)
    return shell(head, 'hair_' + kind, sel, 0.006, 0.006, 3)

def make_beard(head, full=1.0, name='beard'):
    zc = 0.17
    def sel(c):
        if c.z > zc - 0.002: return False
        if c.y > 0.035: return False
        if abs(c.x) < 0.022 and zc - 0.058 < c.z < zc - 0.028 and c.y < 0: return False  # устата
        if c.z < 0.06: return False
        return True
    def drop(c):  # брадата пада надолу при брадичката
        return max(0.0, (zc - 0.07 - c.z)) * 0.6 * full + (0.012 * full if c.z < zc - 0.06 and c.y < 0 else 0)
    return shell(head, name, sel, 0.007, 0.007 * full, 5, drop)

def make_mustache(head):
    bm = bmesh.new(); zc = 0.17
    for sx in (-1, 1):
        prev = None
        for i in range(7):
            t = i / 6; xx = sx * (0.003 + t * 0.026); zz = zc - 0.03 - t * 0.012
            hit = raycast_y(head, xx, zz); yy = (hit.y - 0.004) if hit else -0.1
            a = bm.verts.new((xx, yy, zz + 0.004)); b = bm.verts.new((xx, yy - 0.003, zz - 0.004))
            if prev: bm.faces.new((prev[0], a, b, prev[1]))
            prev = (a, b)
    o = from_bm('mustache', bm)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.004; apply_mods(o); smooth(o)
    return keep(o)

# кърпа за глава (мъже): покрива темето и пада по гърба и раменете
def make_hood(name, kind='m'):
    o = uv_sphere(name, 1.0, 56, 36)
    p = coords(o)
    R = np.array([0.088, 0.106, 0.126]) if kind == 'm' else np.array([0.085, 0.1, 0.122])
    x, y, z = p[:, 0] * R[0], p[:, 1] * R[1], p[:, 2] * R[2]
    # долната половина става завеса към раменете
    lowk = np.clip(-p[:, 2], 0, 1)
    flare = 1 + lowk * (1.9 if kind == 'f' else 1.4)
    x *= flare; y = np.where(y > 0, y * (1 + lowk * 1.2), y * (1 + lowk * 0.4))
    z = np.where(p[:, 2] < 0, z * (2.2 if kind == 'f' else 1.6), z)
    # гънки
    ang = np.arctan2(p[:, 0], p[:, 1])
    fold = np.sin(ang * 11) * 0.006 * lowk + np.sin(ang * 5 + 1) * 0.004 * lowk
    x += np.sin(ang) * fold; y += np.cos(ang) * fold
    set_coords(o, np.stack([x, y, z + 0.175], 1))
    bm = bmesh.new(); bm.from_mesh(o.data)
    # отвор за лицето
    kill = [v for v in bm.verts if v.co.y < -0.02 and abs(v.co.x) < (0.075 if kind == 'm' else 0.07) and v.co.z < 0.175 + (0.06 if kind == 'm' else 0.065)]
    kill += [v for v in bm.verts if v.co.y < -0.05 and v.co.z < 0.1]
    bmesh.ops.delete(bm, geom=list(set(kill)), context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update(); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.005; apply_mods(o)
    return keep(o)

def make_band():  # връв, която държи кърпата на главата
    bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.12, major_segments=48, minor_segments=8)
    o = bpy.context.active_object; o.name = 'band'
    p = coords(o); p[:, 0] *= 0.093; p[:, 1] *= 0.11; p[:, 2] = p[:, 2] * 0.09 + 0.235
    set_coords(o, p); smooth(o)
    return keep(o)

# ───────── РЪКА (дясна): от китката надолу, дланта към тялото (-X), палецът напред (-Y) ─────────
def make_hand():
    B = []
    B.append(('ell', (0, 0, -0.045), 0.045, (0.42, 0.88, 1.0)))   # длан
    B.append(('ell', (0, 0, -0.005), 0.034, (0.55, 0.9, 0.8)))     # китка
    fingers = [(-0.024, 0.074, 0.03), (-0.008, 0.082, 0.024), (0.008, 0.078, 0.02), (0.023, 0.064, 0.03)]
    for (fy, L, curl) in fingers:
        for j in range(4):
            t = j / 3
            B.append(('ball', (-0.004 - t * curl * 0.5, fy * (1 - t * 0.12), -0.085 - t * L), 0.0105 - t * 0.0018, None))
    for j in range(4):  # палец
        t = j / 3
        B.append(('ball', (-0.016 - t * 0.008, -0.03 - t * 0.022, -0.04 - t * 0.04), 0.012 - t * 0.002, None))
    o = metaballs('hand', B, res=0.0035, thresh=0.55)
    decimate(o, 0.45); smooth(o)
    return keep(o)

# ───────── СТЪПАЛО и САНДАЛ: от глезена надолу, пръстите напред (-Y) ─────────
def make_foot():
    B = [('ell', (0, 0.0, 0.05), 0.04, (0.7, 0.7, 1.0)),
         ('ell', (0, -0.05, 0.025), 0.05, (0.75, 1.6, 0.5)),
         ('ell', (0, 0.025, 0.025), 0.035, (0.85, 0.9, 0.7))]
    for i, dx in enumerate((-0.022, -0.008, 0.005, 0.016, 0.026)):
        B.append(('ball', (dx, -0.118 + abs(dx) * 0.6, 0.012), 0.011 - i * 0.0008, None))
    o = metaballs('foot', B, res=0.004, thresh=0.6); decimate(o, 0.5); keep(o)
    # подметка и каишки
    bpy.ops.mesh.primitive_cube_add(size=1); s = bpy.context.active_object; s.name = 'sole'
    s.scale = (0.085, 0.26, 0.014); s.location = (0, -0.035, 0.006)
    bpy.ops.object.transform_apply(location=True, scale=True)
    bv = s.modifiers.new('b', 'BEVEL'); bv.width = 0.02; bv.segments = 4; apply_mods(s); smooth(s)
    straps = []
    for (yy, w) in ((-0.075, 0.09), (0.0, 0.085)):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.045, minor_radius=0.004, major_segments=24, minor_segments=6)
        t = bpy.context.active_object; t.scale = (w / 0.09, 0.4, 0.75); t.rotation_euler = (math.pi / 2, 0, 0); t.location = (0, yy, 0.025)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); straps.append(t)
    sandal = join([s] + straps, 'sandal'); keep(sandal)

# ───────── ТОРС: гърди, рамене и деколте (горната дреха) ─────────
def make_torso(kind='m'):
    sw = 0.235 if kind != 'f' else 0.205
    B = [('ell', (0, 0, 1.36), 0.2, (1.1 if kind != 'f' else 1.0, 0.75, 1.15)),
         ('ell', (0, 0.0, 1.22), 0.2, (1.0, 0.72, 0.7)),
         ('ell', (-sw, 0.0, 1.5), 0.085, (1.0, 0.95, 0.75)),
         ('ell', (sw, 0.0, 1.5), 0.085, (1.0, 0.95, 0.75)),
         ('ell', (0, 0.0, 1.52), 0.12, (1.5, 0.8, 0.5))]
    if kind == 'f':
        B += [('ball', (-0.07, -0.07, 1.36), 0.06, None), ('ball', (0.07, -0.07, 1.36), 0.06, None)]
    o = metaballs('torso_' + kind, B, res=0.012, thresh=0.6)
    # гънки по плата
    p = coords(o); ang = np.arctan2(p[:, 0], p[:, 1]); n = np.sin(ang * 13 + p[:, 2] * 20) * 0.003 + np.sin(p[:, 2] * 40 + ang * 3) * 0.002
    p[:, 0] += np.sin(ang) * n; p[:, 1] += np.cos(ang) * n
    set_coords(o, p); decimate(o, 0.5); smooth(o)
    return keep(o)

# ───────── ДРЕХА (долната част): широка, с дълбоки гънки, пада до глезените ─────────
def make_robe():
    seg, rings = 64, 16
    bm = bmesh.new(); verts = []
    for j in range(rings + 1):
        t = j / rings; zz = 1.2 * (1 - t)
        r0 = 0.235 + (0.4 - 0.235) * t ** 0.85
        row = []
        for i in range(seg):
            a = i / seg * math.tau
            fold = (math.sin(a * 9 + t * 0.6) * 0.035 + math.sin(a * 5 + 1.3) * 0.02 + math.sin(a * 17 + 2) * 0.008) * (0.25 + t)
            r = r0 * (1 + fold)
            hem = 0.015 * math.sin(a * 3 + 0.7) * t ** 3
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r * 0.88, zz + hem)))
        verts.append(row)
    for j in range(rings):
        for i in range(seg):
            bm.faces.new((verts[j][i], verts[j][(i + 1) % seg], verts[j + 1][(i + 1) % seg], verts[j + 1][i]))
    o = from_bm('robe', bm); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.008; apply_mods(o)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return keep(o)

# ───────── РЪКАВ: от рамото надолу, разширява се към китката, с гънки ─────────
def make_sleeve():
    seg, rings = 28, 10; bm = bmesh.new(); vv = []
    for j in range(rings + 1):
        t = j / rings; zz = -0.6 * t; r0 = 0.078 + 0.035 * t ** 1.3
        row = []
        for i in range(seg):
            a = i / seg * math.tau
            r = r0 * (1 + math.sin(a * 6 + t * 5) * 0.06 * t + math.sin(t * 18 + a * 2) * 0.03)
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, zz)))
        vv.append(row)
    for j in range(rings):
        for i in range(seg):
            bm.faces.new((vv[j][i], vv[j][(i + 1) % seg], vv[j + 1][(i + 1) % seg], vv[j + 1][i]))
    o = from_bm('sleeve', bm); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.006; apply_mods(o)
    return keep(o)

# ───────── ДЪРВЕТА ─────────
def branch_tube(name, pts, radii, seg=10):
    bm = bmesh.new(); rings = []
    for k, (p, r) in enumerate(zip(pts, radii)):
        p = Vector(p)
        d = (Vector(pts[min(k + 1, len(pts) - 1)]) - Vector(pts[max(k - 1, 0)])).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a).normalized()
        row = []
        for i in range(seg):
            t = i / seg * math.tau
            jr = r * (1 + 0.12 * math.sin(t * 3 + k * 1.7) + 0.06 * math.sin(t * 7 + k))
            row.append(bm.verts.new(p + (a * math.cos(t) + b * math.sin(t)) * jr))
        rings.append(row)
    for k in range(len(rings) - 1):
        for i in range(seg):
            bm.faces.new((rings[k][i], rings[k][(i + 1) % seg], rings[k + 1][(i + 1) % seg], rings[k + 1][i]))
    bm.faces.new(rings[-1][::-1])
    return from_bm(name, bm)

def make_olive():
    r = random.Random(11)
    parts = []
    # усукан, разклонен ствол
    trunk = []
    for k in range(9):
        t = k / 8
        trunk.append((math.sin(t * 5) * 0.12 + 0.05 * math.sin(t * 13), math.cos(t * 4) * 0.08, t * 1.7))
    parts.append(branch_tube('t0', trunk, [0.24 - 0.1 * (k / 8) + (0.08 if k == 0 else 0) for k in range(9)], 14))
    tips = []
    for bi in range(5):
        a = bi / 5 * math.tau + r.random() * 0.6
        L = 0.9 + r.random() * 0.6
        base = Vector(trunk[-2 + (bi % 2)])
        pts = [tuple(base + Vector((math.cos(a) * L * t, math.sin(a) * L * t, t * (0.7 + r.random() * 0.4) + math.sin(t * 6) * 0.05))) for t in (0, 0.35, 0.7, 1.0)]
        parts.append(branch_tube('b%d' % bi, pts, [0.11, 0.08, 0.05, 0.03], 8)); tips.append(pts[-1])
    for o in parts: smooth(o)
    trunk_o = join(parts, 'olive_trunk'); keep(trunk_o)
    # листата: неравни купове около върховете на клоните
    leaves = []
    for (k, tp) in enumerate(tips + [(0, 0, 2.3), (0.4, 0.3, 2.1), (-0.5, -0.2, 2.2)]):
        for c in range(3):
            l = ico('lv', 0.45 + r.random() * 0.25, 3)
            q = coords(l); q *= 1 + noise3(q, 6, k * 3 + c)[:, None] * 0.25 + 0.1 * np.sin(q[:, 2:3] * 20)
            q[:, 2] *= 0.7
            q += np.array(tp) + np.array([(r.random() - 0.5) * 0.6, (r.random() - 0.5) * 0.6, 0.1 + r.random() * 0.25])
            set_coords(l, q); leaves.append(l)
    lv = join(leaves, 'olive_leaves'); decimate(lv, 0.6)
    for pz in lv.data.polygons: pz.use_smooth = False
    keep(lv)

def make_palm():
    r = random.Random(5); H = 6.0
    pts = [(math.sin(t * 1.4) * 0.35 * t, 0, t * H) for t in [i / 12 for i in range(13)]]
    tr = branch_tube('palm_trunk', pts, [0.26 - 0.1 * (i / 12) for i in range(13)], 12)
    # пръстени от стари листа по ствола
    p = coords(tr); p[:, 0] += 0; rings = (np.sin(p[:, 2] * 22) * 0.5 + 0.5) ** 3 * 0.025
    c = np.array([[math.sin((z / H) * 1.4) * 0.35 * (z / H), 0] for z in p[:, 2]])
    d = p[:, :2] - c; n = np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
    p[:, :2] += d / n * rings[:, None]; set_coords(tr, p); smooth(tr); keep(tr)
    top = Vector(pts[-1])
    fronds = []
    for i in range(14):
        a = i / 14 * math.tau + r.random() * 0.2; up = 0.45 - (i % 3) * 0.3; L = 2.6 + r.random() * 0.8
        bm = bmesh.new(); prev = None
        for k in range(13):
            t = k / 12
            dirv = Vector((math.cos(a), math.sin(a), 0))
            pos = top + dirv * L * t + Vector((0, 0, up * L * t - 1.3 * (t ** 2) * L * 0.45))
            side = Vector((-math.sin(a), math.cos(a), 0))
            w = 0.38 * math.sin(math.pi * min(1, t * 1.15)) + 0.02
            droop = Vector((0, 0, -0.12 * w))
            l = bm.verts.new(pos + side * w + droop); m_ = bm.verts.new(pos + Vector((0, 0, 0.02))); rr = bm.verts.new(pos - side * w + droop)
            if prev:
                bm.faces.new((prev[0], prev[1], m_, l)); bm.faces.new((prev[1], prev[2], rr, m_))
            prev = (l, m_, rr)
        fronds.append(from_bm('fr', bm))
    f = join(fronds, 'palm_fronds')
    # назъбени листенца: нарязваме ръба
    p = coords(f); p[:, 2] += np.sin(p[:, 0] * 60 + p[:, 1] * 60) * 0.03; set_coords(f, p)
    keep(f)

# ───────── СКАЛИ ─────────
def make_rocks():
    for k in range(4):
        o = ico('rock%d' % k, 1.0, 4)
        p = coords(o)
        p *= (1 + noise3(p, 2.2, k * 5)[:, None] * 0.28 + noise3(p, 7, k * 3 + 1)[:, None] * 0.08)
        p[:, 2] *= 0.6 + k * 0.08; p[:, 0] *= 1 + 0.2 * (k % 2)
        # плоски цепнатини
        p[:, 2] = np.where(p[:, 2] < -0.25, -0.25 + (p[:, 2] + 0.25) * 0.2, p[:, 2])
        set_coords(o, p); decimate(o, 0.35)
        for pz in o.data.polygons: pz.use_smooth = False
        keep(o)

# ───────── СЪДОВЕ: стомна, делва, кошница, ведро ─────────
def lathe(name, prof, seg=32):
    bm = bmesh.new(); rows = []
    for (rr, zz) in prof:
        rows.append([bm.verts.new((math.cos(i / seg * math.tau) * rr, math.sin(i / seg * math.tau) * rr, zz)) for i in range(seg)])
    for j in range(len(rows) - 1):
        for i in range(seg):
            bm.faces.new((rows[j][i], rows[j][(i + 1) % seg], rows[j + 1][(i + 1) % seg], rows[j + 1][i]))
    bm.faces.new(rows[0][::-1])
    o = from_bm(name, bm); smooth(o); return o

def make_vessels():
    jar = lathe('jar', [(0.0, 0.0), (0.12, 0.0), (0.2, 0.08), (0.24, 0.22), (0.22, 0.38), (0.14, 0.5), (0.08, 0.56), (0.075, 0.64), (0.095, 0.66), (0.085, 0.68), (0.06, 0.66)])
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.06, minor_radius=0.012, major_segments=16, minor_segments=6)
        h = bpy.context.active_object; h.rotation_euler = (math.pi / 2, 0, 0); h.location = (sx * 0.12, 0, 0.55); h.scale = (0.7, 1, 1.2)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); smooth(h)
        jar = join([jar, h], 'jar')
    keep(jar)
    amph = lathe('amphora', [(0.0, 0.0), (0.03, 0.0), (0.12, 0.12), (0.2, 0.35), (0.19, 0.55), (0.12, 0.7), (0.07, 0.78), (0.065, 0.9), (0.08, 0.92), (0.05, 0.9)])
    keep(amph)
    bk = lathe('basket', [(0.0, 0.0), (0.18, 0.0), (0.22, 0.05), (0.25, 0.2), (0.26, 0.24), (0.24, 0.24)], 48)
    p = coords(bk); a = np.arctan2(p[:, 1], p[:, 0]); w = (np.sin(a * 48) * np.sin(p[:, 2] * 120)) * 0.006
    rr = np.sqrt(p[:, 0] ** 2 + p[:, 1] ** 2) + 1e-6; p[:, 0] += p[:, 0] / rr * w; p[:, 1] += p[:, 1] / rr * w; set_coords(bk, p)
    keep(bk)
    bu = lathe('bucket', [(0.0, 0.0), (0.12, 0.0), (0.13, 0.02), (0.165, 0.25), (0.17, 0.26), (0.16, 0.26)], 24)
    keep(bu)

# ───────── сглобяване ─────────
def main():
    reset()
    hm = make_head('head_m', 'm'); make_eyes(hm, 'eyes_m', 'm')
    hf = make_head('head_f', 'f'); make_eyes(hf, 'eyes_f', 'f')
    hc = make_head('head_c', 'c'); make_eyes(hc, 'eyes_c', 'c')
    make_hair(hm, 'm'); make_hair(hf, 'f'); h2 = make_hair(hc, 'c'); h2.name = 'hair_c'
    make_beard(hm, 1.0, 'beard'); make_beard(hm, 2.2, 'beard_old'); make_mustache(hm)
    make_hood('hood_m', 'm'); make_hood('veil_f', 'f')
    make_band()
    make_hand(); make_foot()
    make_torso('m'); make_torso('f')
    make_robe(); make_sleeve()
    make_olive(); make_palm(); make_rocks(); make_vessels()
    # всичко без родители, с приложени трансформации
    bpy.ops.object.select_all(action='DESELECT')
    names = []
    for o in EXPORT:
        if o.name not in bpy.data.objects: continue
        o.select_set(True); names.append(o.name)
        o.data.materials.clear()
    bpy.context.view_layer.objects.active = EXPORT[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_apply=True, export_materials='NONE', export_normals=True, export_texcoords=True, export_yup=True)
    print('EXPORTED', len(names), 'objects:', ', '.join(sorted(names)))
    tris = 0
    for o in EXPORT:
        if o.name in bpy.data.objects: tris += sum(len(pz.vertices) - 2 for pz in o.data.polygons)
    print('triangles total', tris, 'size', os.path.getsize(OUT))
    # Сайтът не сервира .glb, затова записваме и вграден glTF (JSON с base64 буфер)
    import json, struct, base64
    b = open(OUT, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl])
    bl = struct.unpack('<I', b[20 + jl:24 + jl])[0]; data = b[28 + jl:28 + jl + bl]
    j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(data).decode()
    with open(OUT[:-4] + '.json', 'w') as f: f.write(json.dumps(j, separators=(',', ':')))

main()
