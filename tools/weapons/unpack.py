"""python unpack.py <bakedir> <outdir>: npz -> flat arrays for pack.mjs, texture -> webp; adds the tiling uv (5 repeats a metre)"""
import sys, glob, json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_dilation, binary_erosion, grey_closing, distance_transform_edt
src, out = sys.argv[1:3]
for f in sorted(glob.glob(src + '/*.npz')):
    gid = os.path.basename(f)[:-4]; d = np.load(f); part, mat = d['part'], d['mat']; at = d['at'].astype(np.float32)
    P = d['p'].reshape(-1, 3, 3) - at[part][:, None]; N = d['n'].reshape(-1, 3, 3); U = d['uv'].reshape(-1, 3, 2).copy(); U[..., 1] = 1 - U[..., 1]
    area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-11
    # a flat face lit as if it were turned away (its corners shared with something round): light it as it lies
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ln = np.linalg.norm(fn, axis=1); fn = fn / np.maximum(ln, 1e-12)[:, None]
    off = (np.einsum('ijk,ik->ij', N, fn) < 0.8) & (ln > 4e-7)[:, None]; N = np.where(off[..., None], fn[:, None], N)
    ax = np.abs(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])); T = np.empty_like(U)
    x, y, z = ax.T; T[..., 0] = np.where(((z > x) & (z > y))[:, None], P[..., 0], P[..., 2]); T[..., 1] = np.where(((y > x) & (y >= z))[:, None], P[..., 0], P[..., 1]); T *= 5
    rows, runs, n = [], [], 0
    for p in range(len(d['parts'])):
        for m in range(len(d['mats'])):
            s = (part == p) & (mat == m) & area
            if not s.any(): continue
            r = np.concatenate([P[s], N[s], U[s], T[s]], 2).reshape(-1, 10).astype(np.float32); rows.append(r); runs.append([str(d['parts'][p]), str(d['mats'][m]), n, len(r)]); n += len(r)
    np.concatenate(rows).tofile(f'{src}/{gid}.geo.bin'); json.dump({'runs': runs}, open(f'{src}/{gid}.geo.json', 'w'))
    # outside the islands: the nearest baked colour, so that nothing dark creeps in over the seams when the picture is shrunk
    px = np.load(f'{src}/{gid}_px.npy').copy(); S = px.shape[0]; mask = Image.new('1', (S, S)); draw = ImageDraw.Draw(mask)
    for t in U[area] * S: draw.polygon([tuple(v) for v in t], fill=1)
    inside = np.asarray(mask); near = distance_transform_edt(~binary_erosion(inside, iterations=1), return_distances=False, return_indices=True)
    fill = px[near[0], near[1]]; print(gid, 'covered %.2f' % inside.mean(), 'black outside %.2f' % (px[~inside].max(-1) == 0).mean()); px = np.where(inside[..., None], px, fill)
    im = Image.fromarray(px); im = Image.merge('RGB', [c.filter(ImageFilter.MedianFilter(3)) for c in im.split()])  # sampling noise and hairlines between triangles
    im.save(f'{out}/{gid}.webp', quality=82, method=6)
