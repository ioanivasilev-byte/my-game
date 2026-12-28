"""Reading scanned plants (glTF from polyhaven.com, CC0) and drawing them flat, without a graphics card."""
import json, os
import numpy as np
from numba import njit
from PIL import Image

DT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


class Part:
    """Triangles of one material: P (n,3), UV (n,2) in texels 0..1, I (m,3), rgb and alpha images."""

    def __init__(s, name, P, UV, I, rgb, alpha):
        s.name, s.P, s.UV, s.I, s.rgb, s.alpha = name, P, UV, I, rgb, alpha


def load(root, asset, node=None):
    d = f'{root}/{asset}'
    g = json.load(open(f'{d}/{asset}.gltf'))
    bins = [np.memmap(f'{d}/{b["uri"]}', np.uint8, 'r') for b in g['buffers']]

    def acc(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        n = NC[a['type']]
        t = np.dtype(DT[a['componentType']])
        assert v.get('byteStride', t.itemsize * n) == t.itemsize * n
        x = np.frombuffer(bins[v['buffer']][o:o + a['count'] * n * t.itemsize].tobytes(), t).reshape(-1, n)
        return x

    masks = [f for f in os.listdir(d) if 'alpha' in f.lower()]
    out = []
    for nd in g['nodes']:
        if 'mesh' not in nd or (node and nd['name'] != node):
            continue
        for p in g['meshes'][nd['mesh']]['primitives']:
            m = g['materials'][p['material']]
            t = m['pbrMetallicRoughness']['baseColorTexture']
            keys = [f'TEXCOORD_{t.get("texCoord", 0)}'] + sorted(k for k in p['attributes'] if k.startswith('TEXCOORD'))
            k = next((k for k in keys if k in p['attributes']), None)
            uv = acc(p['attributes'][k]).astype(np.float32) if k else acc(p['attributes']['POSITION'])[:, [0, 1]].astype(np.float32)
            x = t.get('extensions', {}).get('KHR_texture_transform', {})
            uv = uv * np.float32(x.get('scale', [1, 1])) + np.float32(x.get('offset', [0, 0]))
            rgb = np.array(Image.open(f'{d}/{g["images"][g["textures"][t["index"]]["source"]]["uri"]}').convert('RGB'))
            al = np.full(rgb.shape[:2], 255, np.uint8)
            if m.get('alphaMode') and masks:
                al = np.array(Image.open(f'{d}/{masks[0]}').convert('L').resize(rgb.shape[1::-1]))
            out.append(Part(m['name'], acc(p['attributes']['POSITION']).astype(np.float32), uv, acc(p['indices']).reshape(-1, 3).astype(np.int64), rgb, al))
    return out


@njit(fastmath=True, cache=True)
def raster(P, UV, S, I, rgb, alpha, img, zb):
    """P: x, y in pixels and depth (larger = nearer). S: brightness of a vertex. img (h,w,3) float32, zb (h,w)."""
    H, W = zb.shape
    th, tw = alpha.shape
    for f in range(I.shape[0]):
        a, b, c = I[f]
        x0, y0, x1, y1, x2, y2 = P[a, 0], P[a, 1], P[b, 0], P[b, 1], P[c, 0], P[c, 1]
        D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(D) < 1e-9:
            continue
        xa, xb = int(np.floor(min(x0, x1, x2))), int(np.ceil(max(x0, x1, x2)))
        ya, yb = int(np.floor(min(y0, y1, y2))), int(np.ceil(max(y0, y1, y2)))
        for y in range(max(0, ya), min(H, yb + 1)):
            for x in range(max(0, xa), min(W, xb + 1)):
                px, py = x + 0.5, y + 0.5
                u = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / D
                v = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / D
                if u < 0 or v < 0 or u + v > 1:
                    continue
                w = 1 - u - v
                z = w * P[a, 2] + u * P[b, 2] + v * P[c, 2]
                if z <= zb[y, x]:
                    continue
                tu = w * UV[a, 0] + u * UV[b, 0] + v * UV[c, 0]
                tv = w * UV[a, 1] + u * UV[b, 1] + v * UV[c, 1]
                i, j = int((tv % 1.0) * th) % th, int((tu % 1.0) * tw) % tw
                if alpha[i, j] < 110:
                    continue
                s = w * S[a] + u * S[b] + v * S[c]
                zb[y, x] = z
                for k in range(3):
                    img[y, x, k] = rgb[i, j, k] * s


def shot(parts, R, center, half, px, ss=3, shade=None):
    """Flat picture along -R[2]: R rows are right, up and towards the viewer. half = (w/2, h/2) metres, px = pixels per metre. -> RGBA uint8"""
    w, h = max(2, int(np.ceil(half[0] * 2 * px))), max(2, int(np.ceil(half[1] * 2 * px)))
    img, zb = np.zeros((h * ss, w * ss, 3), np.float32), np.full((h * ss, w * ss), -1e9, np.float32)
    for q, p in enumerate(parts):
        if not len(p.I):
            continue
        L = (p.P - np.float32(center)) @ np.float32(R).T
        X = np.stack([L[:, 0] * px * ss + w * ss / 2, h * ss / 2 - L[:, 1] * px * ss, L[:, 2]], 1).astype(np.float32)
        raster(X, p.UV, np.ones(len(p.P), np.float32) if shade is None else shade[q].astype(np.float32), p.I, p.rgb, p.alpha, img, zb)
    cov = (zb > -1e8).astype(np.float32)
    f = lambda a: a.reshape(h, ss, w, ss, -1).mean((1, 3))
    A = f(cov)
    C = f(img) / np.maximum(A, 1e-4)
    return np.concatenate([np.clip(C, 0, 255), A * 255], 2).astype(np.uint8)
