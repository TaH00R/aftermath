#!/usr/bin/env -S uv run --script
# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1"]
# ///
"""Builds the vegetation and rock kit for the 3D scenes in Blender and writes it as one glTF binary.

    uv run tools/blender/kit.py [--out apps/web/public/assets/kit.glb] [--seed 7]

Every model is made here from code, so the kit is original and needs no licence beyond the repository's.
Models stand on the origin, one unit tall (rocks one unit wide), Z up in Blender and Y up in the file.
The vertex colour does not hold a colour. It holds three numbers that the scene turns into colour with
its own palette (apps/web/src/three/kit.ts):
  R  light: how open the point is to the sky (dark inside a crown and at the foot of a trunk)
  G  part: 0 bark, 0.5 leaf, 1 rock
  B  tone: a random value per leaf clump or rock, so no two clumps share a shade
"""

import argparse
import math
import random
import sys
from pathlib import Path

import bpy  # first: bmesh and mathutils come with it

import bmesh
from mathutils import Matrix, Vector, noise

ROOT = Path(__file__).resolve().parents[2]
BARK, LEAF, ROCK = 0.0, 0.5, 1.0


class Model:
    """One mesh under construction, with the three numbers for every vertex."""

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.data: dict[int, tuple[float, float, float]] = {}

    def finish(self) -> None:
        bm = self.bm
        # Vertex order is kept when the mesh is written, so the tags keyed by index still match.
        bm.to_mesh(me := bpy.data.meshes.new(self.name))
        bm.free()
        attr = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
        for i, v in enumerate(me.vertices):
            r, g, b = self.data.get(i, (1.0, BARK, 0.5))
            attr.data[i].color = (r, g, b, 1.0)
        me.color_attributes.active_color = attr
        me.shade_smooth()
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)


def tag_new(model: Model, before: int, light, part: float, tone: float) -> None:
    """Tags every vertex added since `before` vertices existed."""
    model.bm.verts.ensure_lookup_table()
    model.bm.verts.index_update()
    for v in model.bm.verts[before:]:
        model.data[v.index] = (light(v) if callable(light) else light, part, tone)


def cone(model: Model, base: Vector, tip: Vector, r0: float, r1: float, sides: int = 7, light=None) -> None:
    """A tapered limb from `base` to `tip`, bark."""
    bm = model.bm
    before = len(bm.verts)
    axis = tip - base
    length = axis.length
    rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    mat = Matrix.Translation(base + axis / 2) @ rot
    bmesh.ops.create_cone(bm, cap_ends=False, cap_tris=False, segments=sides, radius1=r0, radius2=r1, depth=length, matrix=mat)
    tag_new(model, before, light or (lambda v: 0.45 + 0.55 * min(1.0, max(0.0, v.co.z))), BARK, 0.5)


def clump(model: Model, centre: Vector, radius: float, squash: float, seed: float, subdiv: int, crown_c: Vector, crown_r: float, tone: float) -> None:
    """A lumpy ball of leaves: an icosphere pushed in and out by noise. Light grows towards the top and the outside of the crown."""
    bm = model.bm
    before = len(bm.verts)
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    bm.verts.ensure_lookup_table()
    off = Vector((seed * 3.1, seed * 1.7, seed * 2.3))
    for v in bm.verts[before:]:
        n = v.co.normalized()
        d = noise.fractal(n * 1.9 + off, 0.7, 2.0, 3)
        r = radius * (1.0 + 0.3 * d)
        v.co = centre + Vector((n.x * r, n.y * r, n.z * r * squash))

    def light(v) -> float:
        rel = v.co - crown_c
        up = 0.5 + 0.5 * max(-1.0, min(1.0, rel.z / max(crown_r, 1e-3)))
        out = min(1.0, rel.length / max(crown_r, 1e-3))
        return max(0.05, min(1.0, 0.18 + 0.5 * up + 0.4 * out * out))

    tag_new(model, before, light, LEAF, tone)


def broadleaf(name: str, rnd: random.Random) -> None:
    """A broadleaf tree: a slightly bent trunk, three or four limbs, and a crown of eight to twelve clumps."""
    m = Model(name)
    h_trunk = rnd.uniform(0.34, 0.46)
    lean = Vector((rnd.uniform(-0.04, 0.04), rnd.uniform(-0.04, 0.04), 0))
    top = Vector((0, 0, h_trunk)) + lean
    cone(m, Vector((0, 0, -0.04)), top, 0.045, 0.028, 8)
    crown_c = Vector((lean.x * 1.5, lean.y * 1.5, rnd.uniform(0.6, 0.66)))
    crown_r = rnd.uniform(0.3, 0.36)
    limbs = rnd.randint(3, 4)
    for i in range(limbs):
        a = i / limbs * math.tau + rnd.uniform(-0.4, 0.4)
        end = crown_c + Vector((math.cos(a) * crown_r * 0.6, math.sin(a) * crown_r * 0.6, rnd.uniform(-0.05, 0.1)))
        cone(m, top - Vector((0, 0, 0.04)), end, 0.022, 0.008, 5)
    # Many small clumps over the outside of the crown and a few large ones inside: a broken, leafy outline.
    for i in range(rnd.randint(18, 24)):
        u = rnd.uniform(-0.75, 1)
        a = rnd.uniform(0, math.tau)
        k = math.sqrt(1 - u * u)
        spread = crown_r * (rnd.uniform(0.25, 0.55) if i < 4 else rnd.uniform(0.6, 0.95))
        c = crown_c + Vector((math.cos(a) * k * spread, math.sin(a) * k * spread, u * spread * 0.75))
        size = rnd.uniform(0.42, 0.55) if i < 4 else rnd.uniform(0.2, 0.34)
        clump(m, c, crown_r * size, 0.85, rnd.uniform(0, 100), 2, crown_c, crown_r, rnd.random())
    m.finish()


def broadleaf_lo(name: str, rnd: random.Random) -> None:
    """A far or small broadleaf tree: a trunk and seven coarse clumps, about a tenth of the triangles."""
    m = Model(name)
    cone(m, Vector((0, 0, -0.04)), Vector((0, 0, 0.42)), 0.045, 0.028, 5)
    crown_c = Vector((0, 0, 0.64))
    crown_r = rnd.uniform(0.3, 0.35)
    for i in range(7):
        a = i / 6 * math.tau + rnd.uniform(-0.3, 0.3)
        k = 0.0 if i == 6 else crown_r * 0.55
        c = crown_c + Vector((math.cos(a) * k, math.sin(a) * k, rnd.uniform(-0.06, 0.1) + (0.08 if i == 6 else 0)))
        clump(m, c, crown_r * rnd.uniform(0.45, 0.6), 0.85, rnd.uniform(0, 100), 1, crown_c, crown_r, rnd.random())
    m.finish()


def conifer_lo(name: str, rnd: random.Random) -> None:
    """A far or small conifer: four tiers of seven sides."""
    m = Model(name)
    cone(m, Vector((0, 0, -0.04)), Vector((0, 0, 0.3)), 0.035, 0.02, 4)
    for t in range(4):
        f = t / 4
        r = (1 - f) * 0.25 + 0.04
        before = len(m.bm.verts)
        bmesh.ops.create_cone(m.bm, cap_ends=True, cap_tris=True, segments=7, radius1=r, radius2=0.0, depth=0.3, matrix=Matrix.Translation((0, 0, 0.2 + f * 0.68 + 0.15)))
        tag_new(m, before, lambda v: max(0.05, min(1.0, 0.25 + 0.6 * v.co.z)), LEAF, 0.15 + 0.5 * rnd.random())
    m.finish()


def conifer(name: str, rnd: random.Random) -> None:
    """A conifer: a straight trunk and six or seven drooping tiers of needles, narrower towards the top."""
    m = Model(name)
    cone(m, Vector((0, 0, -0.04)), Vector((0, 0, 0.98)), 0.035, 0.01, 7)
    tiers = rnd.randint(6, 7)
    for t in range(tiers):
        f = t / tiers
        z = 0.14 + f * 0.74
        r = (1 - f) * rnd.uniform(0.22, 0.27) + 0.04
        bm = m.bm
        before = len(bm.verts)
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=11, radius1=r, radius2=0.0, depth=0.2 + (1 - f) * 0.06, matrix=Matrix.Translation((0, 0, z + 0.1)))
        bm.verts.ensure_lookup_table()
        seed = rnd.uniform(0, 100)
        for v in bm.verts[before:]:
            rim = Vector((v.co.x, v.co.y, 0))
            if rim.length > 1e-4:
                d = noise.fractal(rim.normalized() * 2.4 + Vector((seed, 0, seed)), 0.6, 2.0, 2)
                v.co.x *= 1 + 0.22 * d
                v.co.y *= 1 + 0.22 * d
                v.co.z -= rim.length * 0.35  # the tips of each tier droop

        def light(v, z=z) -> float:
            out = min(1.0, Vector((v.co.x, v.co.y, 0)).length / 0.27)
            return max(0.05, min(1.0, 0.2 + 0.55 * (v.co.z / 1.0) + 0.3 * out))

        tag_new(m, before, light, LEAF, 0.15 + 0.5 * rnd.random())
    m.finish()


def snag(name: str, rnd: random.Random) -> None:
    """A dead tree: a leaning trunk with five bare limbs, some broken short."""
    m = Model(name)
    top = Vector((rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06), 0.92))
    cone(m, Vector((0, 0, -0.04)), top, 0.05, 0.012, 7)
    for _ in range(5):
        t = rnd.uniform(0.35, 0.8)
        base = top * t
        a = rnd.uniform(0, math.tau)
        length = rnd.uniform(0.18, 0.4) * (1.1 - t)
        end = base + Vector((math.cos(a) * length, math.sin(a) * length, length * rnd.uniform(0.4, 1.0)))
        cone(m, base, end, 0.016, 0.004, 5)
    m.finish()


def shrub(name: str, rnd: random.Random) -> None:
    """A shrub: five to seven clumps on the ground, wider than tall."""
    m = Model(name)
    crown_c = Vector((0, 0, 0.35))
    for _ in range(rnd.randint(9, 12)):
        a = rnd.uniform(0, math.tau)
        d = rnd.uniform(0, 0.36)
        c = Vector((math.cos(a) * d, math.sin(a) * d, rnd.uniform(0.2, 0.5)))
        clump(m, c, rnd.uniform(0.16, 0.28), 0.8, rnd.uniform(0, 100), 2, crown_c, 0.55, rnd.random())
    m.finish()


def shrub_lo(name: str, rnd: random.Random) -> None:
    """A far or small shrub: four coarse clumps."""
    m = Model(name)
    crown_c = Vector((0, 0, 0.3))
    for i in range(4):
        a = i / 4 * math.tau + rnd.uniform(-0.4, 0.4)
        c = Vector((math.cos(a) * 0.22, math.sin(a) * 0.22, rnd.uniform(0.22, 0.4)))
        clump(m, c, rnd.uniform(0.24, 0.32), 0.8, rnd.uniform(0, 100), 1, crown_c, 0.5, rnd.random())
    m.finish()


def rock(name: str, rnd: random.Random) -> None:
    """A rock: a broken lump, flat underneath, one unit across."""
    m = Model(name)
    bm = m.bm
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.5)
    seed = Vector((rnd.uniform(0, 50), rnd.uniform(0, 50), rnd.uniform(0, 50)))
    stretch = Vector((rnd.uniform(0.85, 1.15), rnd.uniform(0.8, 1.1), rnd.uniform(0.55, 0.8)))
    for v in bm.verts:
        n = v.co.normalized()
        d = noise.fractal(n * 1.6 + seed, 0.8, 2.1, 4)
        # Facets: quantise the noise a little, as broken stone does.
        d = round(d * 4) / 4 * 0.6 + d * 0.4
        r = 0.5 * (1 + 0.32 * d)
        v.co = Vector((n.x * r * stretch.x, n.y * r * stretch.y, max(n.z * r * stretch.z, -0.06)))
    tone = rnd.random()
    tag_new(m, 0, lambda v: max(0.1, min(1.0, 0.35 + v.co.z * 1.4)), ROCK, tone)
    m.finish()


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "apps/web/public/assets/kit.glb"))
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args(argv)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rnd = random.Random(a.seed)
    for i in range(3):
        broadleaf(f"broadleaf_{i}", rnd)
    for i in range(2):
        conifer(f"conifer_{i}", rnd)
    for i in range(3):
        broadleaf_lo(f"broadleaf_lo_{i}", rnd)
    conifer_lo("conifer_lo_0", rnd)
    shrub_lo("shrub_lo_0", rnd)
    snag("snag_0", rnd)
    for i in range(2):
        shrub(f"shrub_{i}", rnd)
    for i in range(3):
        rock(f"rock_{i}", rnd)
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out),
        export_format="GLB",
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_normals=True,
        export_texcoords=False,
        export_yup=True,
        export_apply=True,
    )
    tris = 0
    for o in bpy.data.objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    print(f"{out.name}: {out.stat().st_size // 1024} kB, {len(bpy.data.objects)} models, {tris} triangles")


if __name__ == "__main__":
    main()
