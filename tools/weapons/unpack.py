"""python unpack.py <bakedir> <outdir>: npz -> flat arrays for pack.mjs, texture -> webp; adds the tiling uv (5 repeats a metre)"""
import sys, glob, json, os
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1:3]
for f in sorted(glob.glob(src + '/*.npz')):
    gid = os.path.basename(f)[:-4]; d = np.load(f); part, mat = d['part'], d['mat']; at = d['at'].astype(np.float32)
    P = d['p'].reshape(-1, 3, 3) - at[part][:, None]; N = d['n'].reshape(-1, 3, 3); U = d['uv'].reshape(-1, 3, 2).copy(); U[..., 1] = 1 - U[..., 1]
    area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-11
    # a flat face lit as if it were turned away (its corners shared with something round): light it as it lies
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ln = np.linalg.norm(fn, axis=1); fn = fn / np.maximum(ln, 1e-12)[:, None]
    off = (np.einsum('ijk,ik->ij', N, fn) < 0.8) & (ln > 4e-6)[:, None]; N = np.where(off[..., None], fn[:, None], N)
    ax = np.abs(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])); T = np.empty_like(U)
    x, y, z = ax.T; T[..., 0] = np.where(((z > x) & (z > y))[:, None], P[..., 0], P[..., 2]); T[..., 1] = np.where(((y > x) & (y >= z))[:, None], P[..., 0], P[..., 1]); T *= 5
    rows, runs, n = [], [], 0
    for p in range(len(d['parts'])):
        for m in range(len(d['mats'])):
            s = (part == p) & (mat == m) & area
            if not s.any(): continue
            r = np.concatenate([P[s], N[s], U[s], T[s]], 2).reshape(-1, 10).astype(np.float32); rows.append(r); runs.append([str(d['parts'][p]), str(d['mats'][m]), n, len(r)]); n += len(r)
    np.concatenate(rows).tofile(f'{src}/{gid}.geo.bin'); json.dump({'runs': runs}, open(f'{src}/{gid}.geo.json', 'w'))
    im = Image.fromarray(np.load(f'{src}/{gid}_px.npy')); im = Image.merge('RGB', [c.filter(ImageFilter.MedianFilter(3)) for c in im.split()])  # sampling noise and hairlines between triangles
    im.save(f'{out}/{gid}.webp', quality=82, method=6)
