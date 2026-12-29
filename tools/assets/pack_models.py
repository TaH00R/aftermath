"""Pack the chosen KayKit models (CC0, Kay Lousberg) into one file: apps/web/public/assets/models.glb.

    git clone --depth 1 https://github.com/KayKit-Game-Assets/<pack>.git   # each pack in PACKS, into one folder
    uv run --with numpy --with pillow python tools/assets/pack_models.py <folder>

Every model is baked to one mesh standing on y = 0, and the three packs share one texture (a 2 x 2 atlas), so the game
draws all of them with one material. Windmill sails keep their own mesh, so that they can turn.
"""

import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).parents[2] / "apps/web/public/assets/models.glb"
CELL = 512
# pack: (atlas cell, texture, models as "name in the game: name in the pack")
PACKS = {
    "KayKit-Medieval-Hexagon-Pack-1.0": (
        (0, 0),
        "hexagons_medieval.png",
        {
            "home_a": "building_home_A_red", "home_b": "building_home_B_red", "home_c": "building_home_A_yellow", "home_d": "building_home_B_green",
            "windmill": "building_windmill_red", "watermill": "building_watermill_blue", "market": "building_market_yellow", "well": "building_well_blue",
            "smithy": "building_blacksmith_red", "tavern": "building_tavern_green", "lumbermill": "building_lumbermill_yellow", "hall": "building_church_blue",
            "scaffold": "building_scaffolding", "ruin": "building_destroyed", "grain": "building_grain", "fence": "fence_wood_straight",
            "barrel": "barrel", "crate_big": "crate_A_big", "crate": "crate_A_small", "crate_open": "crate_open", "crate_long": "crate_long_A", "sack": "sack",
            "pallet": "pallet", "wheelbarrow": "wheelbarrow", "bucket": "bucket_water", "ladder": "ladder", "tent": "tent", "lumber": "resource_lumber", "stones": "resource_stone",
            "cloud_big": "cloud_big", "cloud_small": "cloud_small", "flag": "flag_green",
        },
    ),
    "KayKit-City-Builder-Bits-1.0": (
        (1, 0),
        "citybits_texture.png",
        {
            **{f"block_{c.lower()}": f"building_{c}_withoutBase" for c in "ABCDEFGH"},
            "watertower": "watertower", "streetlight": "streetlight", "car": "car_hatchback", "wagon": "car_stationwagon", "bench": "bench", "dumpster": "dumpster", "carton": "box_A",
        },
    ),
    "KayKit-Restaurant-Bits-1.0": (
        (0, 1),
        "restaurantbits_texture.png",
        {"bread_crate": "crate_buns", "potato_crate": "crate_potatoes", "carrot_crate": "crate_carrots", "lettuce_crate": "crate_lettuce", "tomato_crate": "crate_tomatoes", "bun": "food_ingredient_bun", "jar": "jar_A_medium", "counter": "kitchentable_A_large"},
    ),
}
DTYPE = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def matrix(node: dict) -> np.ndarray:
    if "matrix" in node:
        return np.array(node["matrix"], dtype=float).reshape(4, 4).T
    x, y, z, w = node.get("rotation", [0, 0, 0, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = r * np.array(node.get("scale", [1, 1, 1]))
    m[:3, 3] = node.get("translation", [0, 0, 0])
    return m


def load(path: Path) -> dict[str, tuple[np.ndarray, ...]]:
    """The model as {"": body, "fan": sails}: positions, normals, uvs and indices in the model's own space."""
    doc = json.loads(path.read_text())
    buffers = [(path.parent / b["uri"]).read_bytes() for b in doc["buffers"]]

    def read(i: int) -> np.ndarray:
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        n, t = WIDTH[a["type"]], DTYPE[a["componentType"]]
        if v.get("byteStride", n * t().itemsize) != n * t().itemsize:
            raise ValueError(f"{path.name}: interleaved data is not handled")
        start = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(buffers[v["buffer"]], t, a["count"] * n, start).reshape(-1, n)

    parts: dict[str, list[tuple[np.ndarray, ...]]] = {}

    def walk(i: int, parent: np.ndarray) -> None:
        node = doc["nodes"][i]
        m = parent @ matrix(node)
        if "mesh" in node:
            key = "fan" if "fan" in node.get("name", "") else ""
            for p in doc["meshes"][node["mesh"]]["primitives"]:
                a = p["attributes"]
                pos = read(a["POSITION"]) @ m[:3, :3].T + m[:3, 3]
                normal = read(a["NORMAL"]) @ np.linalg.inv(m[:3, :3])
                normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
                parts.setdefault(key, []).append((pos, normal, read(a["TEXCOORD_0"]).astype(float), read(p["indices"]).ravel().astype(np.uint32)))
        for c in node.get("children", []):
            walk(c, m)

    for root in doc["scenes"][doc.get("scene", 0)]["nodes"]:
        walk(root, np.eye(4))
    out = {}
    for key, ps in parts.items():
        base = np.cumsum([0] + [len(p[0]) for p in ps[:-1]])
        out[key] = (*(np.concatenate([p[k] for p in ps]) for k in range(3)), np.concatenate([p[3] + b for p, b in zip(ps, base, strict=True)]))
    return out


def main(source: Path) -> None:
    atlas = Image.new("RGB", (CELL * 2, CELL * 2))
    blob = bytearray()
    doc: dict = {"asset": {"version": "2.0", "generator": "tools/assets/pack_models.py", "copyright": "KayKit by Kay Lousberg, CC0 1.0"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [], "accessors": [], "bufferViews": []}

    def view(data: bytes, target: int | None = None) -> int:
        while len(blob) % 4:
            blob.append(0)
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), **({"target": target} if target else {})})
        blob.extend(data)
        return len(doc["bufferViews"]) - 1

    def accessor(a: np.ndarray, component: int, kind: str, **more: object) -> int:
        stride = a.shape[1] * a.itemsize if a.ndim > 1 else 0
        v = view(a.tobytes(), 34963 if kind == "SCALAR" else 34962)
        if stride:
            doc["bufferViews"][v]["byteStride"] = stride
        doc["accessors"].append({"bufferView": v, "componentType": component, "count": len(a), "type": kind, **more})
        return len(doc["accessors"]) - 1

    triangles = 0
    for pack, ((cx, cy), texture, names) in PACKS.items():
        root = source / pack
        atlas.paste(Image.open(next(root.rglob(texture))).convert("RGB").resize((CELL, CELL), Image.Resampling.LANCZOS), (cx * CELL, cy * CELL))
        for name, original in names.items():
            for key, (pos, normal, uv, index) in load(next(root.rglob(f"{original}.gltf"))).items():
                pivot = (pos.min(0) + pos.max(0)) / 2 if key else np.zeros(3)
                p = (pos - pivot).astype(np.float32)
                n = np.zeros((len(p), 4), np.int8)
                n[:, :3] = np.round(normal * 127)
                # Half a texel in from the edge of the cell, so that filtering never reaches the neighbour.
                inset = np.clip(uv, 0.5 / CELL, 1 - 0.5 / CELL)
                t = np.round((inset + [cx, cy]) / 2 * 65535).astype(np.uint16)
                attributes = {"POSITION": accessor(p, 5126, "VEC3", min=p.min(0).tolist(), max=p.max(0).tolist()), "NORMAL": accessor(n, 5120, "VEC3", normalized=True), "TEXCOORD_0": accessor(t, 5123, "VEC2", normalized=True)}
                small = len(p) < 65536
                i = accessor(index.astype(np.uint16 if small else np.uint32), 5123 if small else 5125, "SCALAR")
                full = f"{name}_{key}" if key else name
                doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
                doc["nodes"].append({"name": full, "mesh": len(doc["meshes"]), **({"translation": pivot.tolist()} if key else {})})
                doc["meshes"].append({"name": full, "primitives": [{"attributes": attributes, "indices": i, "material": 0}]})
                triangles += len(index) // 3
                size = p.max(0) - p.min(0)
                print(f"{full:14} {len(index) // 3:6} triangles  {size[0]:.2f} x {size[1]:.2f} x {size[2]:.2f}  from y {p.min(0)[1]:.2f}")
    png = io.BytesIO()
    atlas.quantize(256, dither=Image.Dither.NONE).save(png, "PNG", optimize=True)
    doc["images"] = [{"bufferView": view(png.getvalue()), "mimeType": "image/png"}]
    doc["samplers"] = [{"magFilter": 9729, "minFilter": 9987}]
    doc["textures"] = [{"sampler": 0, "source": 0}]
    doc["materials"] = [{"name": "kaykit", "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 0.8}}]
    while len(blob) % 4:
        blob.append(0)
    doc["buffers"] = [{"byteLength": len(blob)}]
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    OUT.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print(f"{triangles} triangles, texture {len(png.getvalue()) // 1024} kB, {OUT.name} {OUT.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
