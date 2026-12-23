// The world standard: every road, bridge and building dimension the engine assumes when the map does not say.
// Metres. docs/WORLD_STANDARD.md explains each figure; test/world-standard.mjs checks the baked cities against it.

/**
 * Roads by map class (a `_link` class not listed here uses LINK).
 * lane: lane width; solo: lane width when the road has one lane (ramps); lanes: [two-way, one-way] when the map
 * gives no count; shoulder: [left, right] of a one-way carriageway (both sides get the right figure when two-way);
 * park: parking lane each side; walk: sidewalk each side; oneway: figures that replace these on a one-way carriageway
 * the map marks an expressway (`ex`).
 */
export const ROAD = {
  motorway:      { lane: 3.7, lanes: [4, 3], shoulder: [1.2, 3.0], park: 0, walk: 0 },
  motorway_link: { lane: 3.7, solo: 4.6, lanes: [1, 1], shoulder: [1.2, 2.4], park: 0, walk: 0 },
  trunk:         { lane: 3.6, lanes: [4, 2], shoulder: [0, 0], park: 0, walk: 3.4, oneway: { shoulder: [0.6, 2.4], walk: 0 } }, // one-way and `ex` (map: expressway / motorroad): an expressway
  primary:       { lane: 3.5, lanes: [4, 2], shoulder: [0, 0], park: 0, walk: 3.4 },
  secondary:     { lane: 3.4, lanes: [2, 2], shoulder: [0, 0], park: 2.4, walk: 3.4 },
  tertiary:      { lane: 3.3, lanes: [2, 2], shoulder: [0, 0], park: 2.4, walk: 2.7 },
  residential:   { lane: 3.2, lanes: [2, 1], shoulder: [0, 0], park: 2.4, walk: 2.7 },
  unclassified:  { lane: 3.2, lanes: [2, 1], shoulder: [0, 0], park: 2.4, walk: 2.7 },
  road:          { lane: 3.2, lanes: [2, 1], shoulder: [0, 0], park: 2.4, walk: 2.7 },
  living_street: { lane: 3.0, lanes: [2, 1], shoulder: [0, 0], park: 0, walk: 2.7 },
  busway:        { lane: 3.5, lanes: [2, 1], shoulder: [0.5, 0.5], park: 0, walk: 0 },
  service:       { lane: 3.0, lanes: [2, 1], shoulder: [0, 0], park: 0, walk: 0 },
  alley:         { lane: 2.5, lanes: [2, 1], shoulder: [0, 0], park: 0, walk: 0 }, // service, kind alley
  driveway:      { lane: 2.5, lanes: [2, 1], shoulder: [0, 0], park: 0, walk: 0 }, // service, kind driveway
};
/** Main-road ramps and slip lanes: trunk_link, primary_link, secondary_link, tertiary_link. */
export const LINK = { lane: 3.4, solo: 4.3, lanes: [1, 1], shoulder: [0.6, 0.6], park: 0, walk: 0 };

/**
 * Bike lanes on a street's paving (map: cycleway, the bake's `bk` [left, right]: 1 a painted lane, 2 a track), added to
 * the street's shoulders outside its lanes (a parking lane lies beyond, at the kerb): lane, the painted lane's width;
 * track, a lane behind a hatched buffer (buffer of it); min, the narrowest the road draws as a bike lane (a street's
 * shoulder this wide or wider is one; ramps and busways have narrower ones). Not on decks, freeways or shared streets.
 */
export const BIKE = { lane: 1.8, track: 3.0, buffer: 0.9, min: 1.4 };
/**
 * Sidewalks out to the building line (tools/fit-roads.mjs walkWidths, the map's `sw`): a side of a street is lined
 * when a building stands within `reach` m of its paved edge at `lined` of its points or more; the street's sidewalk is
 * then the gap from paved edge to building that `low` of those points fall under, between its class's figure and `max`.
 */
export const FRONTAGE = { max: 6.0, reach: 8, lined: 0.6, low: 0.25 };
/** Parked cars leave a lane: a side's parking lane takes cars only where the travelled way beside it is at least this wide (WORLD_STANDARD 1 rule 10). */
export const PARK_CLEAR = 3.3;
/** Nothing the car can drive on is narrower than this, paved; a two-way service road, alley or driveway than the second. */
export const MIN_PAVED = 4.5, MIN_PAVED_TWO_WAY = 5.0;
/** A map width wins over lanes x lane width when it gives at least this per lane and is under MAX_MAP_WIDTH. */
export const MIN_MAP_LANE = 2.7, MAX_MAP_WIDTH = 60;
/** Freeway-class map classes: they never lose lanes to a building (tools/fit-roads.mjs) and keep short covered runs. */
export const FREEWAY = /^(motorway|trunk)(_link)?$/;
/** Through roads: a building whose footprint crosses one's centre line stands over it (tools/fit-roads.mjs). */
export const THROUGH = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;
/** Classes whose runs tagged covered, tunnel or below ground the bake keeps (`u: 1`) when short (COVERED_RUN m in all), met by a road under nothing at every end and not a lower deck: a road under a deck, a railway or a building, not a real tunnel. */
export const UNDER_KEPT = /^((motorway|trunk|primary|secondary|tertiary)(_link)?|unclassified|residential)$/;
export const COVERED_RUN = 300;
/** Service kinds that are not roads (dropped by the bake). */
export const NOT_A_ROAD = /^(parking_aisle|drive-through)$/;

/**
 * A short split (standard 1.7): a road that parts into two one-way carriageways around a small island and joins again
 * (both ends shared, nothing joining in between). When each is at most `maxLen` m long and the island between their
 * paved edges is nowhere `minIsland` m wide, the two are one two-way road on the line between them, their lanes added
 * up (MapData.mergeShortSplits): their pavings would otherwise lie on top of each other and fight for the pixels.
 */
export const SPLIT = { maxLen: 150, minIsland: 4 };
/**
 * Side by side (standard 1.7): two ways at one level running beside each other (directions within `cos` of each other)
 * for `run` m or more, farther than `ends` m from either end of the narrowed way, whose paved widths overlap there. The
 * lower class gives the higher one room; two of one class (a street's two carriageways) share it by their widths
 * (MapData.fitSideBySide).
 */
export const SIDE = { cos: 0.95, run: 8, ends: 25 };
/**
 * Road curvature (rule 1.13; tools/align-roads.mjs): each corner of a mapped centre line (service ways apart) is
 * spread along the road as an easing curve (clothoid in and out) over at most `reach` m by class (`link`: every ramp
 * class), short enough that the line moves at most `shift` m off the mapped one (`wide` on motorways and trunk roads).
 * A junction's corner of `hard` degrees or more stays a corner, and so does a corner whose curve would be tighter than
 * half the road's width + `room` m (its inner edge would fold). A turn under `kink` degrees is left as drawn. The new
 * line gets a vertex every `step` degrees of turn or `sag` m off the chord, at `precision` m. `bend`: what the gate
 * counts as a bend (degrees turned in a metre).
 */
export const ALIGN = {
  reach: { motorway: 120, trunk: 100, link: 60, primary: 60, secondary: 60, tertiary: 50, residential: 40, unclassified: 40 },
  shift: 1, wide: 2, hard: 30, room: 1, kink: 2.5, step: 2, sag: 0.05, precision: 0.01, bend: 5,
};
/** Class rank (a map class's base, without `_link`): where two roads claim the same ground the higher keeps it. */
export const RANK = { motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, unclassified: 4, residential: 4, road: 4, living_street: 3, busway: 3, service: 1 };

/**
 * Markings (rule 1.6; RoadMarkings.js): line width, lane line dash and gap; signal: a junction with a traffic
 * signal this near (m) has a stop bar on every approach; bus: where a city's style has bus lanes, the outer lane of a
 * one-way main street whose street averages this many lanes or more, and of a two-way primary road of the second
 * figure; boxes: at most this many junctions hatched ("don't block the box"), square: how far from square (radians).
 */
export const MARKING = { line: 0.15, dash: 3, gap: 9, signal: 20, bus: [3, 4], boxes: 8, square: 0.06 };

/**
 * Bridges. clear: surface below to the deck's underside, by what passes under (roof: over a building's roof, where
 * the map puts one under a deck; only a building up to `lowRoof` m tall: a taller footprint under a deck is an
 * overlap in the map, not something to climb over); depth: road surface to underside;
 * grade: steepest climb; hardGrade: nothing a car drives on is steeper (a ramp: CUT.rampGrade); maxGrade: steepest climb a deck takes over a street or track (steeper: the bridge is built on
 * the ground, and a freeway it crossed is raised over it instead, standard 2.1b); raiseReach: how far along the freeway
 * beyond the crossing it is raised with it (m); barrier: [width, height, its collider's top], outside the paved width
 * (the collider stands higher than the drawn barrier so a car pressed against it is never lifted over); drop: a deck's
 * edge with more than this beside it carries a barrier (standard 2.5); walk: sidewalk each side of a street's bridge;
 * pier: [nearest, farthest] spacing; ease: the vertical curves that round a deck's kinks (standard 2.4, DeckProfile.js):
 * the profile sampled every `step` m and rounded over about `len` m (a shorter rounding where a longer one would climb
 * steeper than the solve allows).
 */
export const BRIDGE = {
  clear: { road: 5.0, service: 4.3, rail: 7.0, roof: 0.5 },
  lowRoof: 12,
  depth: { freeway: 1.6, other: 1.2 },
  grade: 0.06,
  maxGrade: 0.10,
  hardGrade: 0.12,
  raiseReach: 400,
  barrier: [0.45, 0.9, 1.1],
  drop: 0.5,
  walk: 1.8,
  pier: [25, 35],
  ease: { step: 1, len: 6 },
};

/**
 * A freeway's viaduct as built (standard 2.6c; RoadNetwork.deckStructure with MapWorld `roads.viaduct`): slab: the deck
 * slab's thickness (its soffit, between the girders); girder: the girders' spacing across the deck (m, edge girders
 * 0.6 m in from the fascia), web: a girder's width; column: a bent's column (square, m); cap: the cap beam's [thickness
 * along the deck, depth] under the girders, across the deck's whole width; wall: where the deck's surface stands less
 * than this over the ground (an approach) its sides are walled down to the ground (fill behind retaining walls), and an
 * abutment face closes it where the deck rises clear.
 */
export const VIADUCT = { slab: 0.45, girder: 2.7, web: 0.5, column: 1.2, cap: [1.8, 1.2], wall: 4.5 };

/**
 * Rail decks (standard 2.1d, a city that opts in: MapWorld `roads.rail`): a track crosses a road, a cutting, water or a
 * lower track on a deck. depth: the deck's top (the ballast's bed) to its underside, by kind: a railway's through
 * girders stand beside its track, so its floor is shallow; a subway rides a box girder; grade: the steepest a track
 * climbs; deck: half the width of a track's deck; girder: a through girder's [thickness, height over the deck]; parapet: a
 * viaduct's [thickness, height]; pier: the longest span over open ground; margin: a pier's clearance from a paved
 * edge; portal: a portal's [length, height over the deck]; low: a deck's underside nearer the ground than this has its
 * sides down to the ground (an embankment's walls); step: the profile's sample spacing (m).
 */
export const RAIL = {
  depth: { rail: 1.2, subway: 1.8 },
  grade: 0.035,
  deck: 2.2,
  girder: [0.4, 1.6],
  parapet: [0.25, 1.0],
  pier: 24,
  margin: 1.0,
  portal: [12, 5.6],
  low: 2.6,
  step: 5,
};

/**
 * Cuttings (standard 2.1c, a city that opts in: MapWorld `roads.cut`). Where a street's bridge crosses a freeway, the
 * street stays level and the freeway goes down under it: its surface `depth` m below the street's (the road clear
 * height plus a street deck's depth), level between crossings closer than the grade allows, back to the ground at
 * BRIDGE.grade (a ramp at rampGrade: it meets its street at street level). Every other road over the cutting is
 * carried across on a deck at its own ground height (raised by what a crossing left short of `depth`, at the street's
 * grade). margin: open ground beyond the paved width to the wall; gap: carriageways of the cutting closer than this
 * share one floor; shoulder: a ramp's margin instead (its walls stand back from a lane a car may drift in);
 * parapet: [width, height] on the wall top; cell: the floor lattice (m); over: a deck over the cutting reaches this
 * far past its edge; curve: the vertical curve where two of its grades meet (m: the profile averaged over this length).
 */
/**
 * Piers under a street's deck over a cutting (standard 2.6b, DeckPiers.js): col: a round column's diameter; cap:
 * [width, depth] of the cap beam the girders sit on; wall: [width, crash wall height, plinth height] of the base (a
 * crash wall within 3 m of a paved edge, a plinth farther off); wallOver: the base past the outer columns; margin: the
 * base's faces at least this far off any paved edge under the deck; span: a span longer than this gets a pier on an
 * island if there is one; skew: no pier under a deck that crosses the ground's line flatter than this (radians); gap: a
 * median this wide or narrower has the median barrier (ROADSIDE.median.gap), the pier on its line.
 */
export const PIER = { col: 0.9, cap: [1.3, 1.0], wall: [1.1, 1.07, 0.35], wallOver: 0.8, margin: 0.3, span: 36, skew: 0.35, gap: 12 };

export const CUT = { depth: BRIDGE.clear.road + BRIDGE.depth.other, rampGrade: 0.08, margin: 1.5, shoulder: 3, gap: 40, parapet: [0.4, 1.07], cell: 2, over: 3, curve: 20 };

/**
 * Buildings. floor: metres a floor (first eight floors of anything, and every floor of a home or hotel);
 * upper: metres a floor from the ninth up in a non-residential building; roof: roof edge added on top;
 * max: tallest building; sliver: an overlap with a road narrower than this pulls the wall back, a wider one
 * narrows or drops the road; edge: a building whose centre is within this of the map's box is kept whole; span: a
 * building no taller than this reaching into a through road's lanes from a side is a structure over the street (an
 * elevated station) and is raised over it, a taller one narrows the street.
 */
export const BUILDING = { floor: 3.2, upper: 4.05, upperFrom: 8, roof: 1, max: 450, sliver: 1.5, edge: 30, span: 30 };

/**
 * Roadside (Roadside.js, docs/WORLD_STANDARD.md section 5): what stands beside a freeway and where. trunkJunction: a
 * named one-way trunk is a freeway (expressway) when its carriageways run at least this far per junction on average;
 * median: opposite carriageways whose edges are at most `gap` apart share one barrier on the line between them;
 * rail: guardrail face beyond the paved edge (a ramp's: ramp), shortest run, clearance around a junction, and from another
 * freeway's paving beside it (gore: the strip where a ramp splits from or joins a carriageway is painted, not railed); gantry: metres before an
 * exit's gore, tower clearance beyond the paved edge, road with no building on or over it each side of the span; light: spacing, set back, the
 * places tried along when a pole cannot stand at its own (dressed only); speed: first sign and spacing, mph by
 * class; merge: warning sign before an on-ramp's gore; delineator: spacing, sharpest radius that gets none;
 * deck: a road this far above the ground is on a deck (its own barriers); dressed (MapWorld roadside.dressed): the exit
 * direction sign this far before its gore's start, an exit announced on a street bridge's fascia when its gore is within
 * `next` m, a street under a deck named on its barrier `under` m before it; lod: near / mid ranges and the farthest
 * distance per size class (m), and the distance per size class within which a piece casts a shadow (m; the near
 * shadow cascade reaches about 65 m ahead).
 */
export const ROADSIDE = {
  trunkJunction: 150,
  median: { gap: 12, minRun: 24 },
  rail: { face: 0.5, ramp: 1.2, minRun: 30, junction: 8, gore: 6 },
  gantry: { before: 200, clear: 1.6, sky: 40 },
  light: { spacing: 60, setback: 2.0, shift: [10, -10, 20, -20] },
  speed: { first: 150, spacing: 1000, mph: { motorway: 55, trunk: 45 } },
  merge: { before: 60 },
  delineator: { spacing: 12, radius: 300 },
  deck: 0.25,
  dressed: { gore: 10, next: 1200, under: 40 },
  lod: { near: 30, mid: 120, far: { small: 200, run: 250, sign: 350, big: 700, mast: 1600 }, shadow: { small: 45, run: 45, sign: 150, big: 250, mast: 250 } },
};

/**
 * Section 5.12 of the standard: an interstate in a cutting (FreewayBeds.js, Roadside.js; a city's option, `roadside:
 * { interstate: true }`). line: the barrier's middle line off the paved edge (its face 2.4 m off, a shoulder a car can
 * stop on); set: a bed's kerb off the paved edge; median: opposite carriageways up to this far apart share one barrier
 * on their middle line; part: m over which the two barriers of a wider median part from it; width / area: the least
 * width (m) and area (m2) of a bed; sliver: half the least width of the ground a barrier closes off; rim: how far a
 * region stays in from the cutting's outline where no wall (`wall` m tall or more) stands; under / pier: a bed's
 * distance from a deck's edge and from a column; foot: a deck lower than this over the floor is paving, one lower than
 * `head` a wall; kerb; bank: the ground rises h m over `run` m from the kerb; tree: every 12 to 20 m, `edge` m inside a
 * bed, `deck` m off a deck; shrub: a group per `every` m square on `share` of the ground; shoulder: the asphalt strip
 * outside the paved edge (its paving tier, m below the floor's height). step (FreewaySteps.js): a wall where the floor
 * climbs beside a carriageway within `reach` m of its edge steeper than `steep`, by `min` m or more (down to `end` at its
 * ends, `low` a single sample) a `bare` share of it or more no planted ground, over `run` m; the wall `off` m or more off
 * the edge, the ground behind it planted where wider than `plant`. twin: the paved floor between two decks of a
 * viaduct at least `run` m long, `gap` m apart: each half level with its own deck (heights up to `step` m apart), a
 * barrier (half width, height) on the middle line, no road within `clear` m above or below it, no building whose roof
 * and what stands on it (`roof` m) reach it. gear (FreewayFurniture.js): the message signs'
 * size and spacing, the call boxes, the inlets and reflectors along the barriers, the glare screen on a median's one
 * barrier, a car pool lane's signs; mast: a high-mast light, `h` m, about every `every` m where `lanes` freeway lanes lie
 * within `within` m, `edge` m off every paved edge (on a median's one barrier `line` m), `deck` m clear of any deck, on
 * ground no steeper than `slope`, no other pole within `apart` m; lamp, flood: what a pole and a mast light; fence: chain
 * link on a ramp's parapet `over` m or more above another road, `past` m on at both ends, a run of `least` m or more;
 * median: where the two carriageways lie more than `level` m apart in height (from, fully) the one barrier between them
 * stands at the upper one's less `sunk` m, on a wall reaching `deep` m down where the floor falls away by more than `gap` m.
 * corridor (Corridor.js; desktop): advance: an exit's panel over the road `at` so many m before its gore (up to 100 m on
 * or back), `apart` m from the other signs over the road; wall: a noise wall where `dense` homes or more stand `homes` m
 * off the right edge and `half` m along the road, `off` m off the edge (the first offset it can stand at), `clear` m
 * from other roads, on ground within `level` m of the road's, a run of `run` m or more, none in the last `sight` m of a
 * ramp; billboard: one in a `share` of the places `every` m apart (or `shift` m on or back), its column `off` m off the
 * edge, `clear` m off every other carriageway, `apart` m from the next, on ground within `level` m of the road's, its faces turned `turn` rad to the road, no
 * trunk within `open` m of the lines from the right lane `seen` m before; camera: a camera pole every so many m; meter:
 * a pair of ramp meters `before` m short of an entrance's gore on a ramp with `room` m behind them, the warning sign
 * `warn` m before; rule: regulatory signs between the speed limits, by the lanes (`wide`: 4 or more); service: a blue
 * sign `before` m short of an exit on the right; tread: a shed tyre tread on the shoulder in a `share` of the places
 * `every` m apart; ramp: signs on a ramp `least` m long or longer, m past its gore (speed) and before its street
 * (ahead, wrong); fill: no carriageway goes `every` m past the last of these pieces without a route marker, a rule, a
 * detector or a blue notice (`notice`); routes: the class and number of a freeway the map names otherwise (`ring`:
 * signed by the way it heads just there, not by its number).
 */
export const INTERSTATE = {
  line: 2.7, set: 3.35, median: 19, part: 24, width: 3.9, area: 70, sliver: 0.8, rim: 1.2, under: 1.8, pier: 0.8,
  foot: 0.6, head: 3.2, wall: 0.9, sample: 4,
  kerb: { w: 0.18, h: 0.16 }, bank: { h: 0.55, run: 7 },
  tree: { every: [16, 24], edge: 2.6, deck: 6 }, shrub: { every: 10, edge: 1.2, share: 0.56 },
  shoulder: { width: 3.05, down: 0.01, tier: 0.2 },
  step: { reach: 24, steep: 0.8, low: 0.3, end: 0.45, min: 1.2, bare: 0.5, run: 16, off: 0.7, plant: 2 },
  twin: { gap: [1, 19], run: 150, step: 6.5, clear: 4.6, thick: 0.35, wall: [0.3, 0.85], roof: 3.6 },
  gear: {
    message: { w: 7.6, h: 2.3, first: 700, every: 1300 }, call: { first: 500, every: 1000 },
    inlet: { every: 45, gap: 0.05, tint: [0.62, 0.62, 0.62] }, reflector: { every: 24 }, glare: { h: 0.62, every: 3, tint: [0.1, 0.3, 0.16] },
    hov: { sign: 800 }, fence: { over: 2.5, past: 4, least: 8 }, median: { level: [0.2, 0.5], deep: 2.6, sunk: 0.08, gap: 0.13 },
    mast: { h: 30, lanes: 11, within: 75, every: 165, step: 10, edge: 3.6, line: 2.2, deck: 3, slope: 0.35, apart: 32 },
    // (what a fixture lights: NearestLights' optics)
    lamp: { power: 0.2, reach: 55, decay: 1, cosInner: 0.6, cosOuter: 0.2, near: 5, range: 260 },
    flood: { power: 0.11, reach: 115, decay: 1, cosInner: 0.45, cosOuter: 0.15, near: 8, range: 420 },
  },
  corridor: {
    advance: { at: [[805, '1/2 MILE'], [1609, '1 MILE']], shift: [0, 30, -30, 60, -60, 100, -100], apart: 180 },
    wall: { homes: [15, 35, 55, 75], half: 60, dense: 4, off: [6.2, 4.8, 3.6], clear: 3.4, level: 2.5, run: 60, least: 90, sight: 50, tint: [[1, 1, 1], [1.02, 0.95, 0.86], [0.93, 0.9, 0.86]] },
    billboard: { every: 520, share: 0.75, off: [12, 15, 19, 24], shift: [0, 30, -30, 60, -60, 95, -95, 130, -130, 170, -170, 210], seen: [100, 55], open: 4, apart: 240, clear: 3.4, level: 3, turn: 0.1, tint: [0.62, 0.6, 0.56] },
    camera: { every: 1300 }, meter: { before: 45, room: 70, warn: 45 },
    rule: { first: 400, every: 500, wide: ['SLOWER|TRAFFIC|KEEP|RIGHT', 'TRUCKS|USE 2|RIGHT|LANES', 'NO|STOPPING|ON|SHOULDER', 'HANDS|FREE|STATE|LAW'], any: ['SLOWER|TRAFFIC|KEEP|RIGHT', 'NO|STOPPING|ON|SHOULDER', 'HANDS|FREE|STATE|LAW', 'LITTER|FINE|$1000'] },
    service: { before: 560, text: ['GAS   FOOD|LODGING|NEXT RIGHT', 'FOOD   GAS|NEXT RIGHT', 'GAS   LODGING|NEXT RIGHT'] },
    tread: { every: 80, share: 0.5, tint: [0.9, 0.88, 0.85] },
    size: 1.35, ramp: { least: 110, speed: 45, ahead: 120, wrong: 24 },
    fill: { every: 120, notice: ['DIAL 511|TRAVEL INFO', 'MOVE OVER|FOR STOPPED|VEHICLES', 'FINES DOUBLED|IN WORK ZONES', 'BUCKLE UP|STATE LAW', 'REPORT CRASHES|CALL 911'],
      routes: { 'The Perimeter': ['INTERSTATE', '285', 'ring'], 'Ralph David Abernathy Freeway': ['INTERSTATE', '20'], 'Northeast Expressway': ['INTERSTATE', '85'], 'Downtown Connector': ['INTERSTATE', '75  85'], 'Georgia 400': ['GEORGIA', '400', 'ring'], 'Stone Mountain Freeway': ['U.S.', '78'], 'Langford Parkway': ['GEORGIA', '166'], 'John Lewis Freedom Parkway Northeast': ['GEORGIA', '10'] } },
  },
};

/**
 * Section 6 of the standard (exits, entrances and the verge; Verge.js, Exits.js, tools/verge-check.mjs).
 * cell / margin: the verge class's texel (m) and its reach past the map's box; block: a built-up block is concrete where
 * buildings cover `density` of the square `radius` m round a point; foot: concrete round a building's foot (m); deckOver /
 * deckBeside: a deck more than this over the ground has concrete under it and this far beside its edges; island: behind
 * a gore's nose, sampled every `step` m for at most `length` m while the main road's paving is within `wide` m of the
 * ramp's edge and the island at least `min` m wide, its kerb `kerbOff` m off the paving, `kerb` wide, `kerbH` tall;
 * exit: guardrail on the island side for `rail` m behind the nose (`clear`: no other paving that near the rail), on the
 * outside of ramp curves sharper than `railRadius`, chevron boards every `chevron` m outside curves sharper than
 * `chevronRadius` (`chevronSet` m beyond the edge), delineators every `post` m along both edges where nothing else guides.
 */
export const VERGE = {
  cell: 4, margin: 80,
  block: { radius: 20, density: 0.25 }, foot: 3,
  deckOver: 1.0, deckBeside: 4,
  island: { step: 3, length: 150, wide: 30, min: 1.5, kerbOff: 0.3, kerb: 0.3, kerbH: 0.15 },
  exit: { rail: 60, clear: 2.5, railRadius: 250, chevron: 20, chevronRadius: 120, chevronSet: 1.6, post: 24 },
};

/**
 * Ground surfaces where the driver looks (section 7; Ground.js, RoadNetwork's sidewalks, MapWorld's car parks).
 * flag: the concrete flag module along and across a sidewalk (5 ft); kerb: the kerb stone's width on top, its height
 * over the road's edge (MapWorld's SIDEWALK_LIFT, the height the physics gives a sidewalk) and its rounded arris;
 * stall: a car park's bay (w x d, US 9 x 18 ft), its aisle (24 ft, two-way, 90 degree bays), the cross aisle kept free
 * at both ends of a row, the line width, the wheel stop (length, depth, height) and how far in from the bay's head it
 * lies, the shortest row that gets bays; pit: a tree pit, along the kerb x across it.
 */
export const GROUND = {
  flag: 1.5,
  kerb: { w: 0.3, h: 0.17, arris: 0.03 },
  stall: { w: 2.7, d: 5.5, aisle: 7.3, end: 6.0, line: 0.1, stop: [1.8, 0.15, 0.12], stopIn: 0.75, minRow: 4 },
  pit: [1.5, 1.2],
};

/**
 * Section 8 of the standard: the bare ground left between roads, sidewalks, buildings, parks, car parks, plazas and
 * water, by the map's land use (the bake's `uses`, kind k; Verge.js paints it, Props plants it). Per kind: trees per m2
 * of open ground (`tree`, of species mix `mix`), concrete out to `apron` m from a building's foot (forecourts, loading
 * yards), `gravel` for the ground (with bare earth worn into it). vacant: greenfield, and unmapped ground with no
 * building within `clear` m; mown `mown` m along a road and rough beyond, woods in clumps (`tree` where the clump noise,
 * `clump` m across, is over `share`), no trunk within `road` m of a road. Every planted tree keeps `road` m off roads
 * (yards 4).
 */
export const LAND = {
  yard: { tree: 1 / 300, mix: 'garden', road: 4 },
  campus: { tree: 1 / 450, mix: 'park', road: 5 },
  grounds: { tree: 1 / 900, mix: 'park', apron: 12, road: 5 },
  works: { gravel: true, apron: 6 },
  site: { gravel: true },
  vacant: { tree: 1 / 100, mix: 'wood', clear: 30, mown: 6, clump: 60, share: 0.55, road: 8 },
};

/**
 * Section 10 of the standard: the street surface's depth (RoadRelief.js in the road material, RoadPieces.js's placed
 * pieces, Ground.js's kerb; a city that opts in: MapWorld `roads.relief`, `ground.worn`, `ground.litter`).
 * lip (mm over the old surface; under it when negative): a fresh utility patch, an old one, a main's trench along a
 * lane, a cut across the road, the asphalt's edge over the gutter pan; crown, pan: the street's fall from its crown and
 * the pan's to the kerb (m a metre; drawn, not driven: the physics keeps its flat road); pothole: depth (mm) and the
 * share of a failed edge that opens; fade: the relief is whole up to this long side of a pixel and gone from this one (m).
 * slab (a concrete freeway's): the sawn joint's width (m) and depth (mm), the stain beside it (m each side), the slab's
 * edge over an asphalt shoulder (mm), the shares of slabs cracked across and sealed, with a corner broken off, with a
 * spalled joint edge patched in asphalt (the patch proud, mm); marker: a raised reflective marker in a lane line's gap
 * every this many metres, this high (mm).
 */
export const SURFACE = {
  lip: { fresh: 6, old: -7, main: 5, cut: -6, pan: 12 },
  crown: 0.03, pan: 0.07,
  pothole: { depth: 30, share: 0.42 },
  fade: [0.04, 0.1],
  slab: { joint: 0.024, depth: 8, stain: 0.16, lip: 10, cracked: 0.11, corner: 0.08, patched: 0.07, patch: 5 },
  marker: { every: 24, high: 12 },
};

/**
 * Section 10, the placed pieces (RoadPieces.js): every one decided by a hash of its own position. cover: a manhole's lid,
 * frame and collar (radii, m), one candidate every `every` m of street taken by `share`, in the middle of a lane, `clear`
 * m clear of a junction's edge (its crossing, stop bar and arrows), one off the middle of a junction by `junction`, a
 * `square` share in a square collar, standing `proud` (mm, from to) of the road; valve: a water valve's small lid, `off`
 * m in from the kerb or the parked cars; inlet: a storm drain's grate (m along, m across the gutter) under a kerb hood
 * `hood` (m long, m back from the kerb's face), `before` m short of a junction's edge on a kerbed side by `share`;
 * leaves: under a tree within `reach` m of a kerb by `share`, a drift against the kerb by `drift` of those (sizes:
 * length, width, height at the kerb) and loose leaves round it; grit: before a junction's corner where no inlet is, by
 * `share`; joint: a deck's expansion joint, two steel finger plates (`plate` m over both) between concrete headers
 * (`header` m each), at each end of a deck and every `every` m of it, laid across the carriageway in pieces a lane
 * (`lane` m) long; drain: a grate in a freeway's right shoulder where it is `shoulder` m wide or more, in a concrete
 * collar (`collar` m) `in` m from the pavement's edge (narrower where the shoulder is), a candidate every `every` m
 * taken by `share`; sweep: what the traffic sweeps to a freeway's
 * edges (grit, glass, bits of tyre), a strip (m along, m in from the edge) every `every` m of each edge by `share`,
 * never where pavement goes on past the edge; in a gore every `gore` m of its length where it is `wide` m or more;
 * far: the distance a piece is shown within (m, times the tier's reach).
 */
export const PIECES = {
  cover: { lid: 0.3, frame: 0.36, collar: 0.6, every: 36, share: 0.5, junction: 0.6, square: 0.35, clear: 22, proud: [4, 14] },
  valve: { lid: 0.085, frame: 0.115, collar: 0.25, every: 28, share: 0.3, off: 1.2 },
  inlet: { grate: [0.9, 0.42], hood: [1.4, 0.55], before: 9, share: 0.5 },
  leaves: { share: 0.5, drift: 0.7, reach: 5, sizes: [[1.4, 0.3, 0.025], [2.4, 0.42, 0.035], [3.6, 0.55, 0.045]] },
  grit: { share: 0.5 },
  joint: { plate: 0.32, header: 0.18, every: 32, lane: 3.7 },
  drain: { every: 60, share: 0.6, shoulder: 0.45, in: 0.05, collar: 0.08 },
  sweep: { size: [4, 0.7], every: 9, share: 0.45, gore: 5, wide: 0.9 },
  far: { cover: 60, coverSq: 60, valve: 30, inlet: 70, drift: 45, loose: 20, grit: 25, joint: 120, grate: 60, sweep: 45 },
};

/**
 * Section 7.10 of the standard: streets outside downtown (Neighbourhood.js; a city whose look asks for it). pole: timber
 * utility poles along a `share` of the primary to tertiary streets (by name), one side, every `every` m or up to 9 m on
 * or back (`shift`) where something stands, none among `core` or more buildings `tall` m or taller within about 200 m; a
 * `transformer` share carry one; wires between poles up to `span` m apart, hanging `sag` m. kerb: per lot (`lot` m of
 * street) with a building `deep` m behind the walk: a mailbox by a `mail` share, bins by an `out` share on the `day`
 * share of streets whose collection day it is. arterial: on the larger streets a kerb with none of `counts` for `every`
 * m gets one: a bus stop `stop` m or more from the last, before a building `deep` m behind the walk `news` boxes
 * (colours), else a sign, a hydrant (`bonnets`) or a pedestal. marks: locating paint in a `share` of the places `every`
 * m apart.
 */
export const NEIGHBOURHOOD = {
  sag: 0.75,
  pole: { every: 41, shift: [0, 3, -3, 6, -6, 9, -9], span: 62, share: 0.92, tall: 32, core: 2, transformer: 0.2 },
  kerb: { lot: 20, deep: [5, 8, 11, 14, 18], mail: 0.55, day: 0.22, out: 0.6, colours: [0x2a2c2e, 0x2a2c2e, 0xd8d8d2, 0x5b6063, 0x25382c, 0x6b5a44], bins: [0x3a4a3c, 0x2f3d55, 0x3a4a3c, 0x33363a] },
  arterial: { every: 40, stop: 260, deep: [1, 4, 7, 10], news: [0xc62026, 0x1f4fa8, 0xe8b81e, 0xf2f2ee, 0x1d6b3a, 0x161616], bonnets: [0xf2f2ee, 0xf2f2ee, 0x1f4fa8, 0xc62026, 0xe8b81e],
    counts: ['signPost', 'hydrant', 'newsBox', 'mailbox', 'bench', 'trashCan', 'shelter', 'transitShelter', 'busStopPole', 'loadingZonePole', 'planter', 'bikeRack', 'bikeRackU', 'payStation', 'pedestalTelecom', 'utilityPole', 'utilityPoleTx', 'meter', 'curbMailbox'] },
  marks: { every: 150, share: 0.3, kinds: ['markG', 'markE', 'markW', 'markW', 'markC'] },
};
