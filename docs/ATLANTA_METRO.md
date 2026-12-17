# Atlanta Drive

Open `/atlanta-drive/`. Peachtree Street is the default. Press **M** or tap **Map** to
choose one of 27 destinations. **Route** draws directions from the car. **Start here**
warms the destination tiles and moves the car there. **City streets** avoids freeways,
including on the trip to Stone Mountain. If you switch modes while driving, use
**Update** to replace your route. **R** recovers the car.

The original downtown, the neighborhood streets and the outer drives share the same world.
There is no region switch. Use `?start=downtown&to=stone` to follow the fastest
route from Downtown to Stone Mountain. Add `&route=city` to stay on city streets.
Both ends accept any of the 27 map stops. Leave out `to` for free driving.
The special Connector start is on the freeway and has no matching destination.

| Drive | Start |
| --- | --- |
| Downtown and Midtown | `?start=downtown` or `?start=midtown` |
| Capitol Avenue and Freedom Parkway | `?start=capitol-avenue` or `?start=freedom-parkway` |
| Downtown Connector | `?start=connector` |
| Campus to Decatur | `?start=emory` |
| Stone Mountain Village and the park loop | `?start=village` or `?start=stone` |
| Buford Highway to Doraville | `?start=buford` |
| Roswell Road and City Springs | `?start=sandy` |
| Georgia Tech and Atlantic Station | `?start=tech` or `?start=atlantic` |
| Old Fourth Ward to Inman Park and Little Five Points | `?start=fourth-ward` |
| Virginia-Highland and Piedmont Park | `?start=highland` or `?start=piedmont` |
| Summerhill and Grant Park | `?start=summerhill` or `?start=grant` |
| Atlanta University Center and West End | `?start=auc` or `?start=west-end` |

## Map and scale

The combined playable outline covers about 83.1 km². The extension adds 532.5 km of road
centerlines, counting each divided carriageway separately. About 401.5 km come from
the neighborhood pass. All 152 joins match existing street endpoints. The build
uses 12,174 compact plot records from the extension, filtering some out around
custom shop fronts, campus buildings and signs. Houses, offices and retail use the
same procedural kit as downtown. The granite dome is a dedicated low-poly mesh.

I-20 reaches Northside Drive on the west and Moreland Avenue on the east. Four ramps
connect it to Boulevard SE. The south end of the Downtown Connector joins Ralph David
Abernathy Boulevard. These shortened links let drivers leave the freeway and continue
on city streets in either direction.

Downtown retains its survey scale. Outside a radius of 4,250 m, radial distances
gradually compress toward 38% of their original lengths. Lane widths, vehicles and
floor heights stay in metres. This makes a direct cross-town drive possible within a
game session. The game has selected blocks, approximate elevations and shortened
interchanges. Some local crossings are flattened or joined for play. Use a real
navigation map for travel outside the game.

The street and building geometry is derived from © OpenStreetMap contributors.
See [the data credits](../samples/public/atlanta/CREDITS.md) for the source, licence
and the separate visual check of regional geography. The compressed extension is
a JSON database distributed under the same ODbL licence. It contains no map tiles
and the game makes no calls to an online map provider.

## Regenerating the extension

A normal build uses the committed `samples/public/atlanta/map/metro.json.gz`.
Only regeneration requires Python. Start in the repository root. Use a separate
working directory for the large raw input and the intermediate file.
The source for the checked-in version is Geofabrik's Georgia snapshot through
2026-12-16 21:21:18 UTC, MD5 `82d8db2149a440d6d32a2d959a9fc6f4`.
The latest download changes over time. If using a newer snapshot, inspect any
displaced controls or changed junctions before replacing the packaged file.

```sh
python3 -m venv ../atlanta-map
. ../atlanta-map/bin/activate
python -m pip install osmium==4.4.0 networkx==3.7 shapely==2.2.0
python tools/atlanta-metro/extract.py ../georgia.osm.pbf ../atlanta.ndjson
python tools/atlanta-metro/bake.py ../atlanta.ndjson samples/public/atlanta/map/metro.json.gz
npm run catalog
node test/atlanta-metro.mjs
```

The extractor excludes private access ways, driveways and addresses. The bake
follows named corridors, builds the ramps, then matches surface approaches to
the old map and those corridors. It discards disconnected branches, preserves
one-way streets and simplifies blocks without moving junctions. Passing an output
name ending in `.json` produces a road-only preview. The gzip build also places
plots and parks, avoiding street surfaces and reserved areas.

## Cars and sound

The NPCs include the Arc fastback, Fold pickup, Orbit robotaxi, Kiri family sedan
and Nori hatch. These are original models generated from the shared vehicle kit.
Only traffic uses them. The four playable cars use different exhaust, intake,
transmission and induction settings. Tire noise changes with the surface below
each wheel. Sound starts after a keyboard or touch gesture.

## Verification

`npm run check` includes the route tests, mixed traffic, corner and merge checks
and vehicle geometry at three distances. The city route test checks each of the
702 ordered pairs in both modes. Run `npm run check:atlanta` to check road widths,
connections, building clearance, overlaps, buried roads, bridges, slope changes and
roadside objects on the combined map. This command builds a temporary copy of the
city with the extension and runs all six map suites against it. The road test also
compares wheel heights to the visible mesh so a missing bridge surface cannot pass
just because the tire height stayed level.

The full browser check includes `node test/browser/atlanta-city.mjs --all`. It changes
and cancels a route, starts at all 27 destinations from the touch map and checks
the street names and recovery on both levels where Andrew Young International
Boulevard crosses the Downtown Connector.

To export 10-second stereo samples of the playable cars in Chrome, run the following
from the repository root.

```sh
tools/team/gpu-share.sh node test/browser/atlanta-sound.mjs --out=../atlanta-audio
```

The audio script accelerates through the actual gearboxes, lifts and brakes with
the game mixer in an OfflineAudioContext. It can export the earlier mix with
`--original` for a like-for-like comparison. No recordings are downloaded.
