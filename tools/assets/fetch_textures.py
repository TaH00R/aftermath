#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11"]
# ///
"""Downloads the CC0 surface textures the 3D scenes use and packs them for the browser.

    uv run tools/assets/fetch_textures.py [--size 512] [--out apps/web/public/assets]

Every layer comes from ambientCG (https://ambientcg.com, CC0 1.0). The script writes three vertical strips,
one square tile per layer in the order of LAYERS: colour (sRGB JPEG), normal (OpenGL convention, JPEG) and
roughness (grey JPEG). surfaces.json lists the layers, each layer's mean colour, and where each came from.
Downloads are cached in tools/assets/.cache, which git ignores.
It also copies the sky light (two 1k HDR panoramas from Poly Haven, https://polyhaven.com, CC0 1.0).
"""

import argparse
import io
import json
import urllib.request
import zipfile
from pathlib import Path

from PIL import Image

# Order matters: the shader addresses layers by index. Keep surfaces.ts in step with this list.
LAYERS = [
    ("concrete", "Concrete034"),
    ("rock", "Rock051"),
    ("soil", "Ground048"),
    ("grass", "Grass004"),
    ("dirt", "Ground037"),
    ("gravel", "Gravel041"),
    ("wood", "Planks037A"),
    ("metal", "CorrugatedSteel007A"),
    ("foliage", "Grass005"),
    ("bark", "Bark012"),
    ("asphalt", "Asphalt031"),
    ("roof", "RoofingTiles013A"),
    ("plaster", "Plaster001"),
]

# Image-based light: an evening sky with the sun low on the horizon, and a night sky for the Foundry.
HDRIS = ["belfast_sunset_puresky", "moonless_golf"]

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / ".cache"
AGENT = {"User-Agent": "aftermath-asset-fetch/1.0"}


def fetch(asset: str) -> zipfile.ZipFile:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{asset}_1K-JPG.zip"
    if not path.exists():
        req = urllib.request.Request(f"https://ambientcg.com/get?file={asset}_1K-JPG.zip", headers=AGENT)
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    return zipfile.ZipFile(path)


def member(z: zipfile.ZipFile, suffix: str) -> Image.Image | None:
    for name in z.namelist():
        if name.endswith(f"_{suffix}.jpg") or name.endswith(f"_{suffix}.png"):
            return Image.open(io.BytesIO(z.read(name)))
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--out", default=str(ROOT / "apps/web/public/assets"))
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    n, s = len(LAYERS), a.size
    strips = {k: Image.new(mode, (s, s * n), fill) for k, mode, fill in [("color", "RGB", (128, 128, 128)), ("normal", "RGB", (128, 128, 255)), ("rough", "L", 200)]}
    layers = []
    for i, (name, asset) in enumerate(LAYERS):
        z = fetch(asset)
        color = member(z, "Color")
        if color is None:
            raise SystemExit(f"{asset}: no colour map")
        normal = member(z, "NormalGL")
        rough = member(z, "Roughness")
        tiles = {
            "color": color.convert("RGB").resize((s, s), Image.LANCZOS),
            "normal": (normal or Image.new("RGB", (s, s), (128, 128, 255))).convert("RGB").resize((s, s), Image.LANCZOS),
            "rough": (rough or Image.new("L", (s, s), 200)).convert("L").resize((s, s), Image.LANCZOS),
        }
        for k, tile in tiles.items():
            strips[k].paste(tile, (0, i * s))
        mean = tiles["color"].resize((1, 1), Image.BOX).getpixel((0, 0))
        layers.append({"name": name, "asset": asset, "mean": [round(c / 255, 4) for c in mean], "url": f"https://ambientcg.com/view?id={asset}"})
        print(f"{i:2d} {name:9s} {asset}")
    strips["color"].save(out / "surfaces-color.jpg", quality=86, optimize=True, progressive=True)
    strips["normal"].save(out / "surfaces-normal.jpg", quality=90, optimize=True)
    strips["rough"].save(out / "surfaces-rough.jpg", quality=86, optimize=True)
    meta = {"size": s, "layers": layers, "license": "CC0 1.0, ambientCG (https://ambientcg.com)"}
    (out / "surfaces.json").write_text(json.dumps(meta, indent=1) + "\n")
    for h in HDRIS:
        req = urllib.request.Request(f"https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/{h}_1k.hdr", headers=AGENT)
        with urllib.request.urlopen(req, timeout=120) as r:
            (out / f"sky-{h}.hdr").write_bytes(r.read())
        print(f"sky-{h}.hdr", (out / f"sky-{h}.hdr").stat().st_size // 1024, "kB")
    meta["skies"] = [{"file": f"sky-{h}.hdr", "url": f"https://polyhaven.com/a/{h}", "license": "CC0 1.0, Poly Haven"} for h in HDRIS]
    (out / "surfaces.json").write_text(json.dumps(meta, indent=1) + "\n")
    for f in ["surfaces-color.jpg", "surfaces-normal.jpg", "surfaces-rough.jpg"]:
        print(f, (out / f).stat().st_size // 1024, "kB")


if __name__ == "__main__":
    main()
