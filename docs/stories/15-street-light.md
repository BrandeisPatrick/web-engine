# Why a shaded street looked flat

The owner asked to finish “one small region of the map” first. On Peachtree Street the team could add
window frames, kerbs and leaves, yet a wall in shade still looked washed out. How much light should have
reached it through the opening between the towers?

[The first comparison](../pilot/light-today-vs-traced.jpg) keeps the camera and the geometry fixed. One side
shows the engine. The other follows rays from the same visible surfaces, counting sky light and light reflected
by nearby surfaces. The two agreed within 4% in the open. At noon the game gave shaded ground 4.8 times
as much indirect light as the trace. Walls got 5.9 times as much. Adding detail alone would leave the difference.

The experiment stores samples of the light in the air along the street. When the clock moves, the renderer
looks up the light for the current sun direction. The cost of tracing falls on the build machine. A phone
downloads a coarser grid. The Connector adds a second challenge. A sample beneath a deck should belong to the
road in shadow below it, even where another road is in full sun just above. The second grid has nine height
levels and samples above upward-facing surfaces.

## The integration check

Before refreshing the grids, the noon comparison used four Peachtree views at 480 × 300 and 16 samples
per pixel. These are ratios of in-game indirect light to the reference, with 1 meaning agreement.

| Surface | Ratio |
|---|---:|
| Shaded wall | 1.09 |
| Shaded ground | 1.16 |
| Ground beneath trees | 1.27 |
| Undersides | 1.81 |
| Foliage and bark | 0.81 |

The test found a large improvement on shaded walls. The remaining error under overhangs and the extra
download keep the result experimental. Try the same view with `?pilot&clock=0&t=noon` and then add
`&light`. The new grids still need a full comparison at noon and the city hour across both regions.
The [bake instructions](../LIGHT_VOLUME.md) and [measurement tools](../CHECKS.md) describe how to repeat it.
