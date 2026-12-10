// The map toolchain's registry: one entry per tool, stages in the order a build runs them, then the gates in the order
// `check` runs them, then the reports and views. docs/MAP_TOOLS.md is generated from it (node tools/map/run.mjs docs).
// An entry (the contract; a new tool is one entry plus its proof):
//   id, kind        'stage' (writes a city's map data; `build` runs them in this order), 'gate' (judges a map: `check`),
//                   'report' (measures, writes a report), 'view' (draws the map)
//   what            one line
//   inputs, outputs the city's named files it reads and writes (FILES in tools/map/cities.mjs)
//   options         what the city's manifest may set for it (stages.<id>), a tools/cli.mjs spec
//   script, args(c) the script, run from the repository root, and its arguments for a city (c: a context made by
//                   tools/map/run.mjs: the manifest's fields, `stage` (its block for this tool), `f(name)` (a named
//                   file, from the root), `at(path)` (a manifest path), `out(name)` (a file in the city's cache), `force`)
//   then(c)         a second command after the script, [script, ...args], or null
//   shim            the script needs test/helpers/dom-shim.mjs
//   report(out)     { counts, issues } read from the script's output (default: none)
//   proof           the test that proves the tool;  docs: where it is explained (path#anchor)
//   gpu, network    it needs the GPU (headless Chrome) / the network (past its cache); skipped unless asked for
//   v               the stage's version: bump it when its output changes for a reason its script's hash cannot see
//   pending         why it is not run yet (a tool on another branch): registered, skipped with this note
//   gate            a gate's id in GATES of tools/checks/map-check.mjs, which runs it, so `check` gives map:check's verdict
import path from 'node:path';

/** The command line (tools/map/run.mjs prints it; docs/MAP_TOOLS.md shows it). */
export const USAGE = `node tools/map/run.mjs <city> <command> [flags]      (<city>: an id, or the path of a city.manifest.json)
  status                                  each stage: fresh, stale (and why), pending or opt-in
  build [--from=<stage>] [--force] [--adopt] [--dry-run] [--network]
                                          run the stale stages in order, from the committed city.json (--from=edits);
                                          --from=fetch re-bakes from OpenStreetMap (network); --adopt stamps them as
                                          they are instead (the committed map taken as built); --dry-run runs nothing
  check [--only=<id,...>] [--gpu] [--network]
                                          the gates in order, one report each; exit 1 when a judged gate fails
                                          (the gates of npm run map:check give its verdict; real-map needs --network)
  <tool> [--gpu] [--network]              run one report or view (draw, ground, ...); inspect, budget and split are pending
node tools/map/run.mjs tools              list the registry
node tools/map/run.mjs docs [--check]     write docs/MAP_TOOLS.md (--check: write nothing, exit 1 when it differs)`;

const B = (c) => c.stages.bake || {};
/** bake-map's frame and area flags from the manifest (frame, stages.bake). */
const frame = (c) => ['--lat', c.frame.lat, '--lon', c.frame.lon, ...(B(c).box ? ['--box', B(c).box.join(',')] : B(c).size ? ['--size', B(c).size] : []),
  ...(B(c).outer ? ['--outer', B(c).outer] : []), ...(c.f('area') ? ['--area', c.f('area')] : [])].map(String);
const BAKE = {
  size: { type: 'number', help: 'the core square (m)' }, box: { type: 'numbers', help: 'the core box minX,minZ,maxX,maxZ (m)' },
  outer: { type: 'number', help: 'the land square (m)' }, area: { type: 'string', help: "the parts (area.json), a file in the city's folder" },
  then: { type: 'string', help: "the city's own step on a fresh bake, run as <script> --map=<city.json> --cache=<osm>" },
};
const TERRAIN = { fine: { type: 'numbers' }, 'fine-cell': { type: 'number' }, 'fine-zoom': { type: 'number' }, 'outer-cell': { type: 'number' }, 'outer-zoom': { type: 'number' } };
const FARLAND = { half: { type: 'number' }, cell: { type: 'number' }, zoom: { type: 'number' } };
/** A stage block's options as the script's flags (bake-terrain, bake-farland: their own names, see their --help). */
const flags = (o) => Object.entries(o).flatMap(([k, v]) => [`--${k}`, Array.isArray(v) ? v.join(',') : String(v)]);
const num = (s, re) => { const m = re.exec(s); return m ? +m[1] : undefined; };
const SUITE = (file, id) => ({ script: `test/${file}`, args: (c) => [`--city=${c.id}`, `--map=${c.f('city')}`], proof: `test/${file}`, gate: id, inputs: ['city'], outputs: [] });
const GATE_DOC = 'docs/MAP_GUIDE.md#5-the-gates-that-need-no-browser';

export const TOOLS = [
  // ---------------------------------------------------------------- stages
  { id: 'fetch', kind: 'stage', network: true, what: "OpenStreetMap's data for the city's frame and area, fetched (Overpass) into its cache",
    inputs: ['area'], outputs: ['osm'], options: BAKE, script: 'tools/bake-map.mjs',
    args: (c) => [...frame(c), '--out', c.out('fetch.json'), '--cache', c.f('osm'), ...(c.force ? ['--refresh'] : [])],
    proof: 'test/bake-area.mjs', docs: 'docs/MAP_GUIDE.md#2-bake-from-openstreetmap' },
  { id: 'bake', kind: 'stage', what: 'the cached data baked into city.json (roads, buildings, areas, rail, facilities), fitted to the standard; then the city\'s own step',
    inputs: ['osm', 'area'], outputs: ['city'], options: BAKE, script: 'tools/bake-map.mjs',
    args: (c) => [...frame(c), '--out', c.f('city'), '--cache', c.f('osm')],
    then: (c) => (c.stage.then ? [c.at(c.stage.then), `--map=${c.f('city')}`, `--cache=${c.f('osm')}`] : null),
    proof: 'test/bake-area.mjs', docs: 'docs/MAP_GUIDE.md#2-bake-from-openstreetmap' },
  { id: 'edits', kind: 'stage', what: "the city's designed-map edits applied (drop, ground, bridge, join, shape, gap, split ...)",
    inputs: ['city', 'edits'], outputs: ['city'], options: { file: { type: 'string', help: "the edits (map-edits.json), a file in the city's folder" } },
    script: 'tools/map-edits.mjs', args: (c) => [c.f('city'), c.f('edits')],
    report: (out) => {
      const skipped = out.split('\n').filter((l) => /^\s*skipped /.test(l));
      return { counts: { edits: num(out, /: (\d+) edits/), skipped: skipped.length },
        issues: skipped.map((l) => { const m = /(-?\d+),(-?\d+)>/.exec(l); return { t: l.trim(), at: m ? [+m[1], +m[2]] : null }; }) };
    },
    proof: 'test/map-pipeline.mjs', docs: 'docs/MAP_GUIDE.md#4-design-by-logic-a-rule-first-an-edit-only-where-no-rule-fits' },
  { id: 'design', kind: 'stage', what: "the city's own rules on its data (a city rule: true of that city's data alone)",
    pending: "phase 2: Atlanta's prepareAtlanta and Miami's prepareMiamiData still run as the page loads (the manifest's world.prepare)",
    inputs: ['city'], outputs: ['city'], options: {}, script: null, args: (c) => [c.f('city')],
    proof: null, docs: 'docs/MAP_GUIDE.md#4-design-by-logic-a-rule-first-an-edit-only-where-no-rule-fits' },
  { id: 'fit', kind: 'stage', what: 'the roads fitted between the buildings to the standard: car-park lanes out, narrowed to fit, buildings raised over through roads, sidewalks to the building line',
    inputs: ['city'], outputs: ['city'], options: {}, script: 'tools/fit-roads.mjs', args: (c) => [c.f('city')],
    report: (out) => {
      const m = /(\d+) roads overlapped a building\. Dropped (\d+) car-park lanes, (\d+) ways inside buildings, (\d+) service roads with no room; trimmed (\d+) ends at a wall, narrowed (\d+), raised (\d+)/.exec(out);
      return { counts: m ? Object.fromEntries(['overlapped', 'carParkLanes', 'inside', 'noRoom', 'trimmed', 'narrowed', 'raised'].map((k, i) => [k, +m[i + 1]])) : {}, issues: [] };
    },
    proof: 'test/world-standard.mjs', docs: 'docs/MAP_GUIDE.md#3-fit-the-roads-to-the-standard' },
  { id: 'align', kind: 'stage', what: 'road centre lines a driver can follow: corners eased into curves, junctions and way ends kept (standard 1.13)',
    pending: 'tools/align-roads.mjs is in flight on branch feat/road-geometry',
    inputs: ['city'], outputs: ['city'], options: {}, script: 'tools/align-roads.mjs', args: (c) => [c.f('city')],
    proof: 'test/road-smoothness.mjs', docs: 'docs/WORLD_STANDARD.md#1-roads' },
  { id: 'terrain', kind: 'stage', network: true, what: 'real ground heights (Terrarium elevation tiles) into terrain.json',
    inputs: ['city'], outputs: ['terrain'], options: TERRAIN, script: 'tools/bake-terrain.mjs',
    args: (c) => ['--city', c.f('city'), '--out', c.f('terrain'), '--cache', c.f('tiles'), ...flags(c.stage)],
    proof: null, docs: 'tools/README.md#tools-data-bakers' },
  { id: 'farland', kind: 'stage', network: true, what: 'the distant relief round the map into farland.json',
    inputs: ['city'], outputs: ['farland'], options: FARLAND, script: 'tools/bake-farland.mjs',
    args: (c) => ['--city', c.f('city'), '--out', c.f('farland'), '--cache', c.f('tiles'), ...flags(c.stage)],
    proof: null, docs: 'tools/README.md#tools-data-bakers' },
  { id: 'split', kind: 'stage', what: 'city.json split into a small index and 1,024 m region files (not committed)',
    pending: 'tools/split-map.mjs is on branch feat/map-regions',
    inputs: ['city'], outputs: ['regions'], options: {}, script: 'tools/split-map.mjs', args: (c) => ['--map', c.f('city'), '--out', c.f('regions')],
    proof: 'test/map-regions.mjs', docs: 'docs/bigmaps/regions.md' },
  // ---------------------------------------------------------------- gates (the map:check ones: GATES' order)
  { id: 'standard', kind: 'gate', what: 'road widths, ramps, freeway lanes, motorway ends, car-park lanes, buildings off the paved width', ...SUITE('world-standard.mjs', 'standard'), docs: 'docs/MAP_GUIDE.md#3-fit-the-roads-to-the-standard' },
  { id: 'bridges', kind: 'gate', shim: true, what: 'bridges and cuttings (standard 2), no centre-line points under 0.5 m apart', ...SUITE('world-bridges.mjs', 'bridges'), docs: GATE_DOC },
  { id: 'rail', kind: 'gate', shim: true, what: 'rail crossings (standard 2.1d): gaps in a track, rail decks at their clear height', ...SUITE('rail-crossings.mjs', 'rail'), docs: GATE_DOC },
  { id: 'deck-barriers', kind: 'gate', shim: true, what: 'every raised deck holds a car (standard 2.5)', ...SUITE('deck-barriers.mjs', 'deck-barriers'), docs: 'docs/CHECKS.md#testdeck-barriersmjs-every-raised-deck-holds-a-car' },
  { id: 'overlaps', kind: 'gate', shim: true, what: 'one surface on each spot of road (standard 1.7)', ...SUITE('road-overlaps.mjs', 'overlaps'), docs: 'docs/CHECKS.md#toolsroad-overlapsmjs-one-surface-on-each-spot-of-road' },
  { id: 'buried', kind: 'gate', shim: true, what: 'no road under the ground (standard 2.1c)', ...SUITE('buried-roads.mjs', 'buried'), docs: 'docs/CHECKS.md#toolschecksburied-roadsmjs-no-road-under-the-ground' },
  { id: 'smooth', kind: 'gate', shim: true, what: 'every lane as flat as it is drawn (standard 1.12)', ...SUITE('road-smoothness.mjs', 'smooth'), docs: 'docs/CHECKS.md#toolsroad-smoothnessmjs-is-the-road-as-flat-as-it-is-drawn' },
  { id: 'merges', kind: 'gate', what: 'freeway merges, exits and lane tapers (the synthetic freeway, the same for every city)', ...SUITE('road-merges.mjs', 'merges'), docs: GATE_DOC },
  { id: 'roadside', kind: 'gate', shim: true, what: 'the freeway kit: where freeways are, nothing in a carriageway, no barrier on a deck', ...SUITE('roadside.mjs', 'roadside'), docs: GATE_DOC },
  { id: 'real-map', kind: 'gate', network: true, what: 'our map against OpenStreetMap: roads left out, narrowed, streets built as expressways, freeways where no road is (counted, not judged)',
    script: 'tools/checks/map-vs-osm.mjs', args: (c) => [c.f('city')], gate: 'real-map', inputs: ['city'], outputs: [],
    proof: null, docs: 'docs/CHECKS.md#toolschecksmap-vs-osmmjs-our-map-against-the-real-roads' },
  { id: 'must-keep', kind: 'gate', what: "the city's must-keep list judged on its map: named roads, connections, places",
    pending: 'tools/checks/must-keep.mjs is on branch feat/map-inspect', inputs: ['city', 'mustKeep'], outputs: [],
    script: 'tools/checks/must-keep.mjs', args: (c) => [c.f('city'), `--list=${c.f('mustKeep')}`, `--json=${c.report}`],
    proof: 'test/must-keep.mjs', docs: 'docs/bigmaps/inspector.md' },
  { id: 'schema', kind: 'gate', what: "the city's files against their data contracts (city.json, manifest, edits, area, edges, routes, shots)",
    pending: 'tools/map/schema.mjs is on branch feat/map-contracts', inputs: ['city', 'manifest'], outputs: [],
    script: 'tools/map/schema.mjs', args: (c) => [c.f('manifest')], proof: 'test/map-contracts.mjs', docs: 'docs/MAP_TOOLS.md' },
  { id: 'page', kind: 'gate', gpu: true, what: "the city's page loads clean and drives (headless Chrome)", inputs: ['city'], outputs: [],
    script: 'test/browser/check-page.mjs', args: (c) => [c.page], proof: 'test/browser/check-page.mjs', docs: 'docs/MAP_GUIDE.md#6-the-gates-that-need-a-browser' },
  { id: 'drive', kind: 'gate', gpu: true, what: 'the scripted drives: no hits, no falls, every route done', inputs: ['city', 'routes'], outputs: [],
    script: 'tools/checks/drive.mjs', args: (c) => [c.id, c.f('routes')], proof: null, docs: 'docs/CHECKS.md#toolschecksdrivemjs-can-a-car-drive-it' },
  // ---------------------------------------------------------------- reports and views
  { id: 'shots', kind: 'view', gpu: true, what: 'pictures at the fixed poses of the shot list', inputs: ['city', 'shots'], outputs: [],
    script: 'tools/checks/shots.mjs', args: (c) => [c.id, c.f('shots'), c.out('shots/')], proof: null, docs: 'docs/CHECKS.md#toolschecksshotsmjs-pictures-at-fixed-camera-poses' },
  { id: 'draw', kind: 'view', what: 'the map drawn from above as the game builds its roads (.cache/map/<city>/draw.svg)', inputs: ['city'], outputs: [],
    script: 'tools/checks/draw-map.mjs', args: (c) => [c.f('city'), c.out('draw.svg')], proof: null, docs: 'docs/CHECKS.md#toolschecksdraw-mapmjs-our-map-drawn' },
  { id: 'ground', kind: 'report', network: true, what: "the bare ground between the roads by what the real map has there", inputs: ['city'], outputs: [],
    script: 'tools/checks/ground-vs-osm.mjs', args: (c) => [c.f('city')], proof: null, docs: 'docs/CHECKS.md#toolschecksground-vs-osmmjs-the-ground-between-the-roads' },
  { id: 'budget', kind: 'report', what: 'what the map costs against bench/budgets.json: file, download, heap, colliders',
    pending: 'tools/checks/map-budget.mjs is in flight on branch feat/map-scale', inputs: ['city'], outputs: [],
    script: 'tools/checks/map-budget.mjs', args: (c) => [`--city=${c.f('city')}`], proof: null, docs: 'docs/bigmaps/budget.md' },
  { id: 'map-scale', kind: 'report', what: "what a map's area costs the engine, headless, on a synthetic metro map at the city's densities",
    pending: 'tools/checks/map-scale.mjs is in flight on branch feat/map-scale', inputs: ['city'], outputs: [],
    script: 'tools/checks/map-scale.mjs', args: () => [], proof: 'test/metro-map.mjs', docs: 'docs/bigmaps/scale.md' },
  { id: 'inspect', kind: 'view', what: 'the whole map on a 2D canvas with its regions, must-keep items and the reports\' issues',
    pending: 'the inspector (samples/dev/map-inspect.html) is on branch feat/map-inspect', inputs: ['city'], outputs: [],
    script: 'samples/dev/map-inspect.js', args: () => [], proof: 'test/browser/map-inspect.mjs', docs: 'docs/bigmaps/inspector.md' },
];

export const tool = (id) => TOOLS.find((t) => t.id === id);
/** The stages a city has: those named in its manifest, with fetch where it has bake. */
export const cityStages = (city) => TOOLS.filter((t) => t.kind === 'stage' && (t.id in (city.stages || {}) || (t.id === 'fetch' && 'bake' in (city.stages || {}))));
/** The scripts a tool runs (for its key). */
export const scriptsOf = (t, c) => [t.script, ...(t.then && t.then(c) ? [t.then(c)[0]] : [])].filter(Boolean).map((s) => path.normalize(s));
