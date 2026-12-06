# Vehicles modelled in Blender: credits

Every car in this folder is made in this repository (https://github.com/BrandeisPatrick/web-engine) and is under its MIT licence: each one is built from code by a Blender script in `tools/blender/cars/` (no scanned, downloaded or traced material; no real brand names, badges, logos or trade dress) and written here by `tools/blender/export_game.py` as `<type>/hero.glb`, `mid.glb` and `far.glb`. The engine loads them with `loadVehicleModel(type)` (`src/world/VehicleModel.js`). The files are meshopt-compressed (gltfpack).

The vans (`van-cargo-high`, `van-cargo-low`, `van-shuttle`, from `tools/blender/cars/van.py`, and the walk-in `step-van`, from `stepvan.py`) wear liveries drawn at run time from data in `src/world/Liveries.js`: every company, name, phone number (the 555-01xx fictional range), colour scheme and mark there is invented, and none copies a real company's name, logo or colours.

The coupe (`coupe`, from `tools/blender/cars/coupe.py`), the crossover (`crossover`, from `suv.py`) and the crew-cab pickup (`pickup-crew`, from `pickup.py`) are named so because the engine's code-built vehicles already use `suv` and `pickup`.
