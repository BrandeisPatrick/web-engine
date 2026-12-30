# Road trips across four cities

The development preview for [issue #49](https://github.com/BrandeisPatrick/web-engine/issues/49) connects
Atlanta, New York, Miami and Chicago. It includes 13 guided drives and six two-way intercity roads. Run
`npm ci` and `npm run dev`, then open [Road trips](http://localhost:5190/dev/drives/?quality=mobile&phone).
Use landscape orientation on a phone. The public city pages keep their usual behaviour. Production builds
exclude the preview pages and the optional city modules. The performance limits in
[budgets.json](../../bench/budgets.json) still apply.

## Drive between cities

Choose **From** and **To**, or tap a destination on the map. Choose a car. **On arrival** lets you pick a specific drive or
start in free driving. **Take the highway** puts you on the road with cruise control on. For example,
[drive to Ocean Drive Neon](http://localhost:5190/dev/highway/?from=atlanta&to=miami&drive=mia-ocean&quality=mobile&phone).

| Road | Game distance | At cruise speed |
|---|---:|---:|
| Atlanta ↔ Miami | 3.70 km | 2 min 12 s |
| Atlanta ↔ Chicago | 4.35 km | 2 min 35 s |
| Atlanta ↔ New York | 5.10 km | 3 min 2 s |
| Chicago ↔ New York | 4.10 km | 2 min 26 s |
| Chicago ↔ Miami | 6.70 km | 3 min 59 s |
| Miami ↔ New York | 6.30 km | 3 min 45 s |

- Steer with A and D or the left and right arrows. W or up accelerates. S, down or Space brakes.
  C toggles cruise. The phone has steering, brake, gas and cruise buttons. Steering assist follows the
  bends and settles into a lane. A gap check prevents merging directly into another vehicle.
- The exit opens when the destination is ready. Tap **Enter … now**, press E to exit early, or continue through
  the tunnel. The road extends if loading takes longer. If loading fails you can keep driving, retry,
  enter the city directly, or return to the gallery.
- In a city, tap **MAP** or press M. Tap **All cities** to see the six highways. Pick a city to see
  its drive time and distance. **Street map** shows the local exit. You can also choose an interstate
  or a specific drive in a different city directly from the destinations. **Route** gives
  directions to the local exit and continues automatically when you get there. **Take highway** departs
  immediately. In free driving, tap the nearby exit prompt or press E to depart without a route.
- The four shared cars travel between cities. Miami’s Corsa Vela travels as the V8 coupe. New York’s
  local taxi, sedan and interceptor use the shared saloon on intercity trips. The start card, highway
  map and nearby exit prompt show the change before you leave.
- The sky, headlights and street lamps change gradually between the two drives' hours. Routes to
  Miami and New York have cable bridges. Chicago has wind farms and Miami has coastal roads.

The highways are fictional, compressed connections. The existing street maps keep their own coordinates.
A small [highway scene](../../samples/dev/highway/) streams the scenery immediately ahead, using the
destination's building heights for the approaching skyline. It runs on an OffscreenCanvas worker where
available and has a main-thread fallback. The first 2.5 seconds of simulation give the driver time to
steer or brake before the destination starts loading in a single same-origin iframe. This clock runs even
when the car is at rest. Guided drives warm up just the lighting for their fixed hour. The city engine stops
once it is ready, so cars and scenery stay at the start until arrival. Entering releases the highway renderer,
focuses the city, resumes the real car and replaces the address with the destination URL. The next trip
replaces the host so cities do not accumulate in nested frames. If the destination loses its graphics
context before handoff, even inside the tunnel, the road reopens while you retry.
If the highway's graphics context is lost, the game tries a fresh canvas once. It carries over
the car, traffic positions, cruise setting and exit so you can continue from the same point.

The two scenes share the device's graphics resources during loading. The highway limits itself to
one frame in flight while the city loads. If rendering slows down it can also drop resolution.
For highway arrivals the city requests `roads.relief: 'async'`. The engine generates the same road
texture and reads it when the GPU is ready. A lighter shader handles asphalt alone if no other
material has been generated yet. Chicago also draws its building textures on the GPU. On highway
arrival it uses `TextureSets` with `synth: 'async'` to read one layer at a time in the background.
For distant trees, `vegetation.asyncImpostors` lets the browser handle input between rows of the
tree texture. Each row is copied before its buffer is reused. If a read fails, the game extends
the range of the nearby tree models. Other loads keep the usual synchronous settings.

The controls share the main thread with city setup, even when the highway scene uses a worker.
Shader compilation can still delay controls and frames. The checks report highway geometry and
destination resources separately. For a real phone check, open the
[gallery with the frame counter](http://localhost:5190/dev/drives/?quality=mobile&phone&profile).
The rate appears above the speed on the highway and on the city's own display after arrival.
Take a trip with a cold cache, try steering and braking while the city loads, then use the map to drive back.

## Start a guided drive

1. Tap a picture in the gallery for an immediate start.
2. Choose **Free drive** in the gallery, choose a city, and use **Drive** next to the car selector.
3. On the in-game map, local drives come first. Choose **Fastest** or **City streets** and tap **Route**
   for directions to the start, or tap **Start drive** to begin there immediately.

Follow the highlighted line and distance on the mini-map. Open the map during a drive to restart it,
end guidance or head somewhere else. After the finish you can keep driving. Each route sets its own hour
and gets one phone area with 560 m of padding around its centre line. Normal area changes still work when
free driving beyond that area.

In the New York preview, traffic uses terrain heights for bridge approaches. Otherwise a ground lane
at the Brooklyn Bridge landing can appear to be 21 m below the deck in the traffic graph. The traffic
simulation and the player use the same street elevations, including on clipped approaches.
On Two Bridges the traffic light at Adams and Tillary covers both halves of the divided crossing.

| Drive | City | Time | Route | Scene |
|---|---|---|---:|---|
| Stone Mountain Light Show | Atlanta | Night | 645 m | 27 glowing arches over 590 m of park road |
| Skyline Run | Atlanta | Sunset | 5,195 m | Towers light up along the Downtown Connector |
| Balloon Morning | Atlanta | Sunrise | 3,309 m | Balloons over the park loop |
| Peachtree After Dark | Atlanta | Dusk | 3,880 m | Lights wrapped around street trees |
| Broadway Lights | New York | Night | 2,017 m | Chasing lights above 7th Avenue |
| Two Bridges | New York | Dusk | 4,784 m | Rippling lights on the Brooklyn and Manhattan bridges |
| Down the Hudson | New York | Sunset | 3,000 m | Lit ferries along the waterfront |
| Ocean Drive Neon | Miami | Dusk | 2,058 m | Neon tubes around hotel fronts |
| Causeway Sunset | Miami | Late sun | 4,822 m | A liner leaving port by the MacArthur Causeway |
| Island Hop | Miami | Morning | 4,077 m | Sailing races at the Venetian bridges |
| Sunrise on the Lake | Chicago | Sunrise | 4,000 m | Kites and sails along Lake Shore Drive |
| Under the L | Chicago | Dusk | 3,048 m | Trains over Lake, Wabash and Van Buren |
| Lantern Street | Chicago | Evening | 828 m | Red lanterns across Wentworth Avenue |

## Verify the trips

See the [driving results and limitations](RESULTS.md) for each drive and intercity connection.

Use the repository's Playwright Chromium or set `CHROME` to the browser executable. Each browser check
starts a local development server unless `VITE_URL` is set. With software Mesa, set
`EGL_PLATFORM=surfaceless LIBGL_ALWAYS_SOFTWARE=1` for the WebGL checks.

```sh
node test/city-drives.mjs
node test/road-relief.mjs
node docs/drives/check-relief.mjs
node docs/drives/check-trees.mjs
node docs/drives/bake-drives.mjs --check
node docs/drives/check-plans.mjs --regions
node docs/drives/check-gallery.mjs
node docs/drives/check-drives.mjs --small
node docs/drives/check-drives.mjs atl-mountain --small --via=card
node docs/drives/check-drives.mjs mia-ocean --small --via=map
node docs/drives/check-highway.mjs --small --full --retry --car=pickup-crew
node docs/drives/check-highway.mjs --small --full --extend --profile --size=844x475
node docs/drives/check-highway.mjs --from=chicago --to=atlanta --drive=atl-lightshow --small --fallback --touch --retry --reset --drop
node docs/drives/check-highway.mjs --from=chicago --to=miami --approach=chi-lake --drive=mia-ocean --car=saloon --small --touch --profile --full --size=844x475
node docs/drives/check-connections.mjs --small --profile --capture=trips
```

The [pilot](pilot.mjs) steers, accelerates and brakes through the game's input with traffic and collisions
running. It checks the vehicle and movable objects such as work-zone cones and drums for impacts on all
four physics steps per frame at 30 simulated frames per second. The browser checks tap the actual player
pages. Use `--capture=dir` to save pictures and the drive statistics. The default `--every=180` samples one
render every six seconds of simulation. Use `--every=1` for every frame and `--profile` to break down
triangle peaks by material. `--small` exercises the small-area phone path with a touch browser and an iPhone
user agent. It cannot establish a sustained frame rate, memory pressure or sound quality on physical phones.

The highway check also exercises the destination's controls, opens its two maps and starts a second trip.
`--approach` starts in a city, selects the remote drive on the map and drives to the local exit.
`--full` waits for automatic entry. The default takes the early exit using E or a tap with `--touch`.
`--extend` holds the destination request open until the car passes the planned exit, checks that
steering still works there and then releases the request to load the real game.
`--fallback` runs the main-thread renderer. `--touch` holds the on-screen pedals while steering.
`--retry` simulates an initial load failure. Add `--reset` to `--fallback --retry` to lose the highway
context using WebGL's test extension. `--drop` simulates a lost city context during the fade.
Each retry check ends in the real game.
On highways, `--profile` checks the frame counter on both sides of the handoff. The
[connections check](check-connections.mjs) runs all 12 directions one at a time at 844 × 475.
Pass city pairs such as `atlanta-nyc miami-nyc` to run a subset.

The [texture check](check-relief.mjs) draws the road at 256 and 512 pixels per side and all 15 facade
layers at 1024 × 1024. It checks for synchronous reads, compares every byte against the usual shader
and tests overlapping jobs and switching programs.
The [tree check](check-trees.mjs) compares the color and normal images at every level of detail
for all four species sets and both Atlanta texture sizes. It also tests recovery from a failed read.

[The route check](check-plans.mjs) exercises both preferences from every named start, drive entrance,
exit and finish to the other entrances and exits. It checks the full maps, the reduced overview graphs and
the actual region splits on phones. Atlanta already keeps its complete overview. The other three cities
add the missing approach streets to their route graphs alone.

After a map or [route](routes.json) changes, run `node docs/drives/bake-drives.mjs`, then
`node docs/drives/check-plans.mjs --write --regions`. Commit the updated
[network](../../samples/shared/drives/network.json) and [approach streets](../../samples/shared/drives/approaches/)
together. Refresh the [posters](../../samples/dev/drives/posters/) from actual drive captures.
[BASELINE.md](BASELINE.md) and [the original pictures](pictures/) document the games before this work.

## Try the show

Run `npm ci` and `npm run dev` from the repository root. Open
[Atlanta light show](http://localhost:5190/atlanta-drive/?lightshow&quality=mobile&phone&car=pickup-crew)
and press Play with sound enabled. Follow the park road at about 35 km/h. The gold star is 37 m ahead. Allow about
one minute between the two stars. Reload the page to start again. For the normal Atlanta game, omit `lightshow`.
The production build strips the preview import.

- [The preview](../../samples/atlanta-drive/lightshow/index.js) uses the existing Stone Mountain phone area, night lighting,
  wet pavement, car selector and controls. The glass chimes use the game's effects bus.
- [Placement](../../samples/atlanta-drive/lightshow/route.js) measures the longer way before the map shifts to local coordinates.
  Crossing either way rings once. Moving more than four metres off the arch plane re-arms the chime.
- [Lighting](../../samples/atlanta-drive/lightshow/lights.js) draws instanced bulbs and halos together and all road pools and
  streaks together. Setting the road to dry removes the streaks. The preview downloads no new art or sound files.

## Verify the show

```sh
node test/atlanta-lightshow.mjs
node docs/drives/check-lightshow.mjs
node docs/drives/check-lightshow.mjs --small
```

The browser checks use Playwright Chromium (`CHROME` can point to an installed executable). They tap Play and steer
the pickup with traffic enabled. Both check for collisions, 27 chimes in order and arrival past the finale. The second
uses a touch browser with an iPhone user agent to exercise the smaller area. They advance the engine at 30 frames per second (120 physics steps per second),
rendering one frame every two seconds by default. Add `--all-frames` to render each step. Draw counts, triangles,
asset downloads and JavaScript heap use the existing mobile limits in [budgets.json](../../bench/budgets.json).
A stepped recording or software renderer cannot verify sustained frame rate on a physical phone.

### Preview measurements

Chromium 156 with Mesa software rendering at 1280 × 720, mobile settings, on 28 December 2026. Both passes used
the normal pickup, traffic and touch start. Each reached 890 m in 2,038 frames with 27 chimes and zero recorded
impact. The two draw columns are maxima across 34 sampled frames. Heap was read after the drive. Asset sizes
exclude scripts, as in the engine benchmark.

| Phone area radius | Draw calls | Triangles | Heap (MiB) | Assets (MiB) |
|---|---:|---:|---:|---:|
| 2,100 m | 81 | 551,004 | 177.4 | 9.43 |
| 4,200 m | 74 | 550,694 | 203.3 | 9.48 |
