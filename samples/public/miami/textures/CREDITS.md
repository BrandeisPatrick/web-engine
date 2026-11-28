# Texture credits

All PBR texture sets in this folder are from **[Poly Haven](https://polyhaven.com)** and are released under
**CC0 1.0 Universal (public domain)**: <https://creativecommons.org/publicdomain/zero/1.0/>. No attribution is
required; it is given here anyway. Files are the 1K JPG maps (diffuse, OpenGL normal, roughness, AO),
downloaded by `tools/fetch-textures.mjs`. The `.ktx2` files next to them are GPU-compressed (Basis Universal)
copies of the same maps made by `engine/tools/compress-textures.mjs`.

| Role in game | Poly Haven id | Name | Real-world size | Author(s) |
|---|---|---|---|---|
| concrete_panel | [concrete_wall_004](https://polyhaven.com/a/concrete_wall_004) | Concrete Wall 004 | 2 x 2 m | Dario Barresi, Charlotte Baglioni |
| stucco_a | [beige_wall_002](https://polyhaven.com/a/beige_wall_002) | Beige Wall 002 | 3 x 3 m | Dimitrios Savva, Rico Cilliers |
| stucco_b | [white_stucco](https://polyhaven.com/a/white_stucco) | White Stucco | 1.998 x 1.998 m | Amal Kumar |
| roof_tar | [bitumen](https://polyhaven.com/a/bitumen) | Bitumen | 20 x 20 m | Rob Tuytel |
| asphalt_a | [asphalt_02](https://polyhaven.com/a/asphalt_02) | Asphalt 02 | 3 x 3 m | Rob Tuytel |
| sidewalk | [concrete_pavement](https://polyhaven.com/a/concrete_pavement) | Concrete Pavement | 1.8 x 1.8 m | Charlotte Baglioni |
| grass | [leafy_grass](https://polyhaven.com/a/leafy_grass) | Leafy Grass | 2 x 2 m | Charlotte Baglioni |
| sand | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) | Coast Sand 01 | 15 x 15 m | Rob Tuytel |
| rock (shore rip-rap, rock banks) | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) | Rock Boulder Dry | 1.8 x 1.8 m | Dimitrios Savva, Rico Cilliers |
| dry_grass (natural ground, 2 m detail) | [withered_grass](https://polyhaven.com/a/withered_grass) | Withered Grass | 2 x 2 m | Charlotte Baglioni |
| grass_aerial (natural ground, 15 m) | [aerial_grass_rock](https://polyhaven.com/a/aerial_grass_rock) | Aerial Grass Rock | 15 x 15 m | Rob Tuytel |
| terrain_aerial (natural ground, 90 m) | [rocky_terrain_02](https://polyhaven.com/a/rocky_terrain_02) | Rocky Terrain 02 | 90 x 90 m | Amal Kumar |
| seawall (seawall and pier faces) | [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) | Concrete Wall 008 | 2.71 x 2.71 m | Dario Barresi, Charlotte Baglioni |

The last five sets (added 2026-11-28) are what `world/Shore.js` reads for the natural ground, the rock banks and the
seawalls. They ship as JPG only (no `.ktx2`), only the maps that shader reads (diffuse; OpenGL normal for the rock, the
dry grass and the concrete), re-encoded at 1024 px with Pillow (quality 68, normals 78).
