# Road trip checks

> These results come from the original runs. Dashes mark the missing draw-call and triangle counts
> for seven highway trips. All 13 gallery images were rendered again for this recovery.

The checks used Chromium 156 on Linux with Mesa software rendering, mobile quality, touch input,
an iPhone user agent and the phone area loader. The [preview](PLAN.md) uses the existing mobile limits
in [budgets.json](../../bench/budgets.json).

These checks exercise the game logic and sample rendering costs. A sustained 30 fps on real phones,
GPU frame times, total device memory and the sound on phone speakers still need hardware testing.

## Guided drives

All 13 drives finished. The pilot steered, braked and accelerated through the game input with collision
detection and traffic enabled. It covered routes totalling 41,663 m in 98,748 simulated frames.
These runs recorded no page errors or impacts across 394,992 physics steps. The pilot also checked
all 709,696 collision responses for movable objects such as cones and drums in
`LooseProps` and `StreetLife`.

The browser rendered 977 samples at 1280 × 720, spaced 1 to 150
simulation frames apart. Each row reports the latest completed drive. The call and triangle counts
are the highest in its sampled frames. Other views can cost more. The last two columns show
JavaScript heap at the finish and asset downloads excluding scripts, measured by the repository's
`pageTotals` helper. Miami has lower limits on both.

| Drive | Start | Samples | Calls | Triangles | Heap (MiB) | Assets (MiB) |
|---|---|---:|---:|---:|---:|---:|
| Stone Mountain Light Show | Gallery | 34 | 86 | 561,406 | 159.5 | 9.43 |
| Skyline Run | Gallery | 53 | 218 | 831,511 | 269.3 | 9.50 |
| Balloon Morning | Start card | 56 | 141 | 568,663 | 174.3 | 9.08 |
| Peachtree After Dark | Gallery | 73 | 209 | 844,104 | 250.0 | 9.49 |
| Broadway Lights | Gallery | 36 | 250 | 967,758 | 283.7 | 6.80 |
| Two Bridges | Gallery | 142 | 215 | 968,544 | 254.2 | 6.76 |
| Down the Hudson | Gallery | 82 | 245 | 1,135,247 | 198.1 | 6.37 |
| Ocean Drive Neon | Map | 39 | 239 | 913,367 | 166.4 | 5.69 |
| Causeway Sunset | Gallery | 52 | 191 | 837,968 | 181.7 | 4.91 |
| Island Hop | Gallery | 75 | 271 | 828,108 | 167.5 | 4.70 |
| Sunrise on the Lake | Gallery | 225 | 247 | 1,240,607 | 200.2 | 4.84 |
| Under the L | Gallery | 95 | 271 | 1,176,957 | 228.1 | 4.63 |
| Lantern Street | Gallery | 15 | 191 | 1,024,961 | 203.2 | 4.42 |

The pilot needed changes after earlier runs clipped work-zone props or passing traffic. It now
follows the straight gap between Miami's starting cones, leaves room around roadworks and checks
for cars overtaking on either side of a wide road. The tests keep the objects and traffic in place.
Island Hop has lighter traffic in the preview to accommodate its narrow bridges.

### Traffic at Adams and Tillary

The Two Bridges pilot waited for green for 328 simulated frames before crossing the
divided street and finishing the route. For a separate traffic check, a simulated
car approached the intersection at 12 m/s and stayed parked at the 2,059 m mark. The test sampled
the lane ahead every 0.2 s for vehicles moving below 0.5 m/s. With the same 16 traffic seeds, the
longest continuous obstruction fell from 101.4 to 16.4 s after placing the signal at the crossing.
In 32 more cases varying the signal offset and traffic seed, one queue lasted 109 s. The stress
test uses simplified terrain and a stationary player. Congestion is still possible.

## Intercity travel

Each highway was tested both ways in an 844 × 475 touch viewport. The tests covered
39.12 km on the highways. In all 12 cases the car entered
the destination, responded to the throttle, opened the city and interstate maps, and left on another
highway. Each case checked the optional frame counter on the road and in the city. Three cases ran to
the automatic exit. The others used the early exit when available.

The highway and the destination have separate renderers during loading. This table reports highway
geometry alone. The city checks after handoff also passed their heap and asset limits. These separate
measurements do not establish a combined peak during loading.

| From | To | Drive on arrival | Entry | Calls | Triangles |
|---|---|---|---|---:|---:|
| Atlanta | Miami | Free drive | Automatic | 109 | 204,046 |
| Miami | Atlanta | Peachtree After Dark | Early exit | — | — |
| Atlanta | New York | Broadway Lights | Early exit | — | — |
| New York | Atlanta | Skyline Run | Early exit | — | — |
| Atlanta | Chicago | Under the L | Early exit | — | — |
| Chicago | Atlanta | Stone Mountain Light Show | Early exit | 111 | 201,805 |
| Miami | New York | Down the Hudson | Early exit | 108 | 205,025 |
| New York | Miami | Causeway Sunset | Early exit | — | — |
| Miami | Chicago | Lantern Street | Early exit | — | — |
| Chicago | Miami | Ocean Drive Neon | Automatic | 117 | 189,819 |
| Chicago | New York | Two Bridges | Early exit | — | — |
| New York | Chicago | Sunrise on the Lake | Automatic | 113 | 205,110 |

- Eleven trips used the worker renderer and one used the main thread.
- Five trips exercised the on-screen brake and gas pedals with steering. The rest used keyboard driving.
- Six trips retried a simulated destination failure, two recovered after a simulated loss during
  the tunnel fade, and one used the WebGL context loss extension on the highway.
- All destinations in these 12 runs finished loading before the planned exit.
- The Chicago to Miami test drove 96 m from Lake Shore Drive to the local gate with the map route,
  then used the touch controls to brake and change lanes as Miami loaded. The exit was available
  after 2.75 km. The driver stayed on I-75 for the full 6.70 km and entered Ocean Drive Neon automatically.

### When loading takes longer than the highway

In an additional Atlanta to Miami test, the browser held the city's page request open past
the 3,700 m exit. The road continued, the game kept the exit closed and the driver could
steer in both directions. After the browser released the request, Miami was ready at
6,448 m. The car entered the city automatically at 6,674 m,
responded to the throttle and departed again using the map.

The highway counter showed 1.0 fps just past the planned exit on this software renderer.
The car keeps moving in the worker during many stalls, but the main thread still handles
input. Before the change to tree loading, a browser trace on the Atlanta to Chicago trip
recorded a 39 s main-thread task during city setup. The travel times and recordings cannot
establish that the drive will run smoothly on a particular phone.

## Loading road and building textures

The first tests of a cold Chicago to Miami trip sometimes timed out on a cruise-control tap.
The highway now accepts initial input before the destination starts. It submits at most one road
frame at a time as the two renderers share the GPU. The city can prepare its road surface while
the rest of the map loads. It reuses the full material program if already compiled.

The standalone comparison on the software renderer returned control to JavaScript in 221 ms
for the 256 × 256 texture and had the pixels ready after 5.09 s. The ordinary synchronous
version took 58.30 s in that run. These measurements apply to the isolated texture, with
separate rendering contexts. Shader caches, hardware and other work affect the timings.
The two paths produced identical bytes at 256 × 256 and 512 × 512 in Chromium.
The browser check also switched from the smaller shader to the regular material program
on the same renderer.

Chicago uses the GPU to generate all 15 facade layers. The new background path yields
between layers, including while reading their tint. The test compared color and normal data
for all 15 layers at 1024 × 1024 against the ordinary program. All 125,829,120 bytes matched.
The graphics checks leave the public games on their original settings. Preparing the sky, scenery
and other shaders can still interrupt input and drawing on slow graphics devices.

### Steering while the city prepares distant trees

On highway arrivals the city reads a single row of the tree images at a time. The browser check
compared 680 views, including both Atlanta sizes and every mip level of the color and normal
textures. All 118,838,600 bytes matched the synchronous version. A failed read fell back to
the nearby models without repeating the bake synchronously.

In two instrumented runs to Chicago, the uninterrupted `Props.build` call took 23.6 s before
this change and 3.7 s after it. The work to prepare the trees now happens ahead of that call.
The entire street furniture stage took 28.2 s and 46.4 s respectively on software rendering.
The gain was time for the browser to handle input between reads. Total load time varies.

In a separate touch test on the same route, a V8 coupe at 28 m/s began changing lanes at
1,322 m as the first of 24 rows was requested. At 1,350 m it had moved 2.41 m right.
It steered back to within 0.66 m of centre at 1,392 m as the seventh row was being read.
Other stages, including lighting and shader compilation, can still delay a tap.

## Map coverage

The route check found no failures across 1,776 full-map routes, 852 phone overview routes and
852 region-specific routes, covering both route preferences. The gallery check exercised all 13
image links, 51 intercity choices and four viewport sizes. The scripted drives above add actual
driving checks along the themed routes.

## Highway vehicle detail

At 11 identical 1280 × 720 camera positions between Chicago and Miami, using simple traffic models
beyond 150 m reduced the peak from 329,605 to 192,439 triangles and from 127 to 118 draw calls.
At most 307 of 921,600 pixels changed in a view. This comparison holds the car, clock, camera and
traffic positions fixed. It measures the geometry saved, independently of frame timing.
