# Assets in this folder

| File | What it is | Source | Licence |
| --- | --- | --- | --- |
| `surfaces-color.jpg`, `surfaces-normal.jpg`, `surfaces-rough.jpg` | 13 surface textures (concrete, rock, soil, grass, dirt, gravel, planks, corrugated steel, leaves, bark, asphalt, roof tiles, plaster), packed in strips | [ambientCG](https://ambientcg.com); `surfaces.json` names each one | CC0 1.0 |
| `sky-belfast_sunset_puresky.hdr`, `sky-moonless_golf.hdr` | Sky panoramas: the evening and night sky, and the light from them | [Poly Haven](https://polyhaven.com) | CC0 1.0 |
| `models.glb` | About 50 buildings, foods, vehicles and props, baked and packed with one shared texture. Changed: scaled, merged and re-packed; the shapes and colours are the author's | By [Kay Lousberg](https://www.kaylousberg.com): [City Builder Bits 1.0](https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0) (commit `6397691`), [Medieval Hexagon Pack 1.0](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0) (`84fa4e9`), [Restaurant Bits 1.0](https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0) (`153c8a7`) | CC0 1.0 |
| `kit.glb` | Trees, shrubs and rocks | Made for Aftermath in Blender by `tools/blender/kit.py` | MIT, with the rest of the repository |

`tools/assets/fetch_textures.py` downloads and packs the textures and skies again; `tools/assets/pack_models.py` packs the models. The game makes its sounds in code and ships no recordings. CC0 asks for no credit; it is given here so the source of each file is known.
