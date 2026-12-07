# Roadside kit: credits

Every file in this folder is made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under its MIT licence. The 22 pieces (median barrier, guardrail, gantry, lighting, signs, impact barrel, delineator, noise wall, signal cabinet, manhole cover, storm drain grate) are built from code by `tools/blender/roadside/roadside.py`, and their one texture sheet (`sheet_diff.jpg`, `sheet_nor.jpg`, `sheet_arm.jpg`) is painted by `tools/blender/roadside/sheet.py`: no scanned, downloaded or traced material, and no real brand names, maker's marks, agency marks, logos or trade dress. The dimensions come from public road design standards, listed with their sources at the top of `freeway.py` and `street.py`.

`kit-hero.glb` holds each piece's near level (nodes `<piece>`); `kit.glb` holds the middle and far levels (nodes `<piece>.mid`, `<piece>.far`). Both are meshopt-compressed (gltfpack) and point at the three sheet pictures beside them.
