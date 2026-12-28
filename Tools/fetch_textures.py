#!/usr/bin/env python3
"""Downloads the CC0 Poly Haven textures used by the previews.  python Tools/fetch_textures.py DIR [1k|2k|4k]"""
import sys, urllib.request
from pathlib import Path

SLUGS = ("large_sandstone_blocks", "grey_plaster_03", "monastery_stone_floor", "dark_wood", "roof_slates_02")

out, res = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "1k"
out.mkdir(parents=True, exist_ok=True)
for s in SLUGS:
    for kind in ("diff", "nor_gl", "rough"):
        url = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/{res}/{s}/{s}_{kind}_{res}.jpg"
        req = urllib.request.Request(url, headers={"User-Agent": "asset-fetch"})
        (out / f"{s}_{kind}.jpg").write_bytes(urllib.request.urlopen(req, timeout=60).read())
print(f"{len(SLUGS) * 3} files in {out}")
