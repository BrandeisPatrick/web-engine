# Roads that zigzag

The owner drove Atlanta and found that many roads zigzag where the real ones curve. The AI measured it first, found
two causes, one in the map data and one in the road builder, and fixed both the way road designers lay out a road:
each corner became an easing curve, and each place where a street goes on as another way got one joint instead of
two square ends. Its own flatness check then caught the fix putting a ramp's paving over the freeway beside it.

## What the owner said

On 9 December, after a drive in Atlanta, the owner reported that many roads zigzag instead of curving smoothly, and
asked for an innovative fix (the words as the orchestrator relayed them to the agent).

## What the AI did, in order

**It counted before it changed anything.** A road the engine draws is the map's centre line, straight between its
points. The agent read every drawn centre line in the four cities every metre and counted a bend wherever a metre
turns more than 5 degrees outside a junction (a car at speed feels a heading change that sudden). It also counted the
notches: places where one way goes on as another and their two ends are drawn on different lines. Atlanta's trunk,
tertiary and primary roads had 2.7 to 4.1 bends a km, its ramps 21, its streets 11; the four cities had 313, 106, 9
and 40 notches. The count became the gate before the fix existed: `bends` in `tools/road-smoothness.mjs`.

**It found two causes.** OpenStreetMap draws a curve as a few straight pieces, and the bake's simplification keeps
their corners; the engine drew them as given. And the road builder ended every way square to itself, so where a street
goes on as another way at a bend, the outside of the bend was a wedge of open ground and the inside was paved twice.

**It laid the roads out as a road designer would.** A new bake step, `tools/align-roads.mjs`, chains the ways into
through routes and spreads each corner along the road as an easing curve, the curvature rising and falling linearly (a
clothoid in and out, as highways are built), over up to 40 to 120 m by class. Each curve is kept short enough that the
line moves at most 1 m off the mapped one (2 m on freeways), and the line is pulled back exactly onto every junction
node and way end, so crossings stay where the map has them and the edit lists still find their ways by their ends. A
corner too sharp for its road's width stays a corner (a curve's inner edge would fold), and so does a junction's
corner of 30 degrees or more. A road the curve brings nearer a building or the carriageway beside it is laid again
with less room. The first trial eased service ways too and added 95 KB to Atlanta's download, most of it driveways and
car-park roads that are driven slowly; they keep their mapped lines. In the engine, `RoadNetwork.joinEnds` mitres the
two ends where a ground road goes on as another turning under 45 degrees, as the deck builder already did for bridges.

**Its own check caught the fix.** The flatness test (standard 1.12) failed on Atlanta's Downtown Connector: steps of
43 cm and grade changes over 100 % in the cutting. The cause was an exit ramp. It leaves the Connector from one node,
and both lines had been eased toward each other by up to 0.9 m where their pavings already overlapped, so the ramp's
paving, climbing out of the cutting, lay over the Connector's lanes. The overlap measure the fit tool uses skips two
ways that share a node, so the guard had not seen it. The agent added a measure for that pair: past a gore, a ramp and
its carriageway may not come nearer each other than the map has them where their pavings overlap.

**The first place it was asked to show was still a jog.** With every gate green, the agent counted the corners left at
the six places it was to photograph. At Ponce de Leon Avenue (229, -1309), the street steps 2 m sideways in 4 m where
a two-lane way meets a three-lane one, and the step was unchanged. Tracing the easing there showed why: the line is
integrated from the route's start and then pulled onto each pinned node, and the pull past a node was measured after
the node had already been pulled, so the line jumped sideways just past it. Near a pin the jump was a kink the
easing's own check refused, so it gave up on the corners next to way ends. Taking every miss before any pull, and
easing the pull in and out between nodes, laid the step as one gentle S through the node. Across the four cities about
a hundred more routes could now be eased, and Atlanta's trunk roads went from 2.0 bends a km to 0.4.

**And the cutting broke again.** The flatness test failed in the same stretch of the Connector as before: steps of 20
cm and changes of grade over 100 %, and a 15 cm step on a service deck further south. No line there had moved more
than 0.3 m, and no rule of the guard was broken. The agent put the eased ways near each place back one at a time and
ran the flatness test on each version of the map: Spring Street, which runs north onto a deck beside the cutting,
moved the heights the cutting solves under the ramp next to it; the northbound Connector's way past the service drives
moved the other. No measure on the map data foresaw either, so the agent did what the map's design rules say to do
when no rule fits: a per-place edit. A new step in the edit list, `mapped`, keeps a route on the line the map draws;
the alignment reads it, so it holds through a re-bake. Atlanta's list keeps those two routes, with the reason written
beside them (the Spring Street route runs on over the deck, so the deck keeps its line too). The same trial had wheels
on the Connector reading that deck 5.3 m above them; as a precaution the guard now also stops a road and a deck that
runs along it at another level from coming nearer each other.

**Then a deck in Chicago.** With Atlanta green, the whole map check failed in Chicago: the city car, driven at the
edge of a deck on Lake Shore Drive, left it where a drop had no barrier. The deck had been eased by 0.5 m; the first
run, which eased far fewer decks, had passed. A deck's barriers, openings, piers and heights are all solved from its
line by the bridge rules, so the agent stopped easing decks altogether rather than guard each of those: decks keep
their mapped lines, as service ways do, and a route ends where it goes onto one.

**And a ramp's rails.** The full quick check then failed on the roadside kit's test: 40 m of an on-ramp's edge, where
it joins the northbound Connector at (699, -298), had no rail, barrier or delineator. The ramp had moved 0.46 m. The
agent eased Atlanta three ways in one run, as committed, with the ramp kept and with the ramp and the Connector kept,
and ran the guidance check on each: keeping the ramp alone was enough, and it went into the edit list as a third
`mapped` route.

**It checked the new lines against the real ones.** Sampled every 2 m on the eased ways of Atlanta, against
OpenStreetMap's own unsimplified lines, the eased lines lie a little farther from the real ones than the simplified
lines did: a median of 4 to 15 cm instead of 2 to 3, at most 1.1 m (on trunk roads), where a curve cuts inside a
mapped corner by design and stays within its class's shift. The pictures of the six places (`osm-<place>.png`) draw
the real line in black, the old one in red and the eased one in blue; they are a reference for the comparison only,
not part of the map.

## What came out

- Bends of over 5 degrees in a metre, per km of road, before and after: Atlanta's trunk roads 4.1 to 0.4, tertiary
  3.7 to 0.8, primary 2.8 to 1.3, secondary 2.7 to 0.6, ramps 20.6 to 11.3, streets 11.0 to 6.4; Chicago's tertiary
  roads 5.5 to 1.2 and streets 23.4 to 12.1; Miami's trunk roads 4.9 to 1.6; New York's main roads 0.9 to 0.
- Notches where one way goes on as another: 313 to 235 in Atlanta, 106 to 57 in Chicago, 9 to 2 in New York, 40 to
  28 in Miami (left: service ways, deck ends, turns of 45 degrees or more).
- 570 routes eased in Atlanta (102 km of road), 188 in Chicago, 33 in New York, 81 in Miami; no line moved more than
  1.03 m. Gzipped, Atlanta's map grew by 43 KB (8.3 %), the others by 1 to 12 KB.
- At the places the orchestrator named: Ponce de Leon Avenue's 2 m step at (229, -1309) is one S curve, the
  ramp loop at (-104, -421) lost all twelve of its corners over 5 degrees, the Connector's 13 degree jog at
  (-98, -3196) is two curves (it still steps sideways: the line may move 2 m at most). Pictures before and after,
  chase camera and from above, are in `test/browser/out/road-geometry/` (not kept in the repository).
- Every map check passes in the four cities, with the flatness test's steps and grades at zero outside the known
  places.

## What is left behind

- Rule 1.13 in `docs/WORLD_STANDARD.md` and `ALIGN` in `src/world/standard.js`; the bake runs the step after the fit,
  and `tools/align-roads.mjs <city.json>` runs it on a map baked before.
- The gate in `test/road-smoothness.mjs` (`npm test`, `npm run map:check`): no main road with more than 3 bends a km.
- The `mapped` step of the edit lists (`tools/map-edits.mjs`, read by `tools/align-roads.mjs` and the bake), and the
  three routes Atlanta's list keeps with it.
- Not done: banking on the curves; easing on decks; the notches where a deck's end meets a ground road (the deck
  solver sets that end) and where two ways meet turning 45 degrees or more; ramps and streets whose corners are kept
  because the curve would fold or crowd a building, a gore or a deck still count bends (Miami's and Chicago's ramps
  most).
