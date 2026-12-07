// The world standard: every road, bridge and building dimension the engine assumes when the map does not say.
// Metres. docs/WORLD_STANDARD.md explains each figure; test/world-standard.mjs checks the baked cities against it.

/**
 * Roads by map class (a `_link` class not listed here uses LINK).
 * lane: lane width; solo: lane width when the road has one lane (ramps); lanes: [two-way, one-way] when the map
 * gives no count; shoulder: [left, right] of a one-way carriageway (both sides get the right figure when two-way);
 * park: parking lane each side; walk: sidewalk each side; oneway: figures that replace these on a one-way carriageway.
 */
export const ROAD = {
  motorway:      { lane: 3.7, lanes: [4, 3], shoulder: [1.2, 3.0], park: 0, walk: 0 },
  motorway_link: { lane: 3.7, solo: 4.6, lanes: [1, 1], shoulder: [1.2, 2.4], park: 0, walk: 0 },
  trunk:         { lane: 3.6, lanes: [4, 2], shoulder: [0, 0], park: 0, walk: 3.4, oneway: { shoulder: [0.6, 2.4], walk: 0 } }, // one-way: an expressway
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

/** Nothing the car can drive on is narrower than this, paved; a two-way service road, alley or driveway than the second. */
export const MIN_PAVED = 4.5, MIN_PAVED_TWO_WAY = 5.0;
/** A map width wins over lanes x lane width when it gives at least this per lane and is under MAX_MAP_WIDTH. */
export const MIN_MAP_LANE = 2.7, MAX_MAP_WIDTH = 60;
/** Service kinds that are not roads (dropped by the bake). */
export const NOT_A_ROAD = /^(parking_aisle|drive-through)$/;

/** Markings: line width, lane line dash and gap. */
export const MARKING = { line: 0.15, dash: 3, gap: 9 };

/**
 * Bridges. clear: surface below to the deck's underside, by what passes under (roof: over a building's roof, where
 * the map puts one under a deck; only a building up to `lowRoof` m tall: a taller footprint under a deck is an
 * overlap in the map, not something to climb over); depth: road surface to underside;
 * grade: steepest climb; maxGrade: steepest climb a deck takes over a street or track (steeper: the bridge is built on
 * the ground, and a freeway it crossed is raised over it instead, standard 2.1b); raiseReach: how far along the freeway
 * beyond the crossing it is raised with it (m); barrier: [width, height], outside the
 * paved width; walk: sidewalk each side of a street's bridge; pier: [nearest, farthest] spacing.
 */
export const BRIDGE = {
  clear: { road: 5.0, service: 4.3, rail: 7.0, roof: 0.5 },
  lowRoof: 12,
  depth: { freeway: 1.6, other: 1.2 },
  grade: 0.06,
  maxGrade: 0.10,
  raiseReach: 400,
  barrier: [0.45, 0.9],
  walk: 1.8,
  pier: [25, 35],
};

/**
 * Buildings. floor: metres a floor (first eight floors of anything, and every floor of a home or hotel);
 * upper: metres a floor from the ninth up in a non-residential building; roof: roof edge added on top;
 * max: tallest building; sliver: an overlap with a road narrower than this pulls the wall back, a wider one
 * narrows or drops the road; edge: a building whose centre is within this of the map's box is kept whole.
 */
export const BUILDING = { floor: 3.2, upper: 4.05, upperFrom: 8, roof: 1, max: 450, sliver: 1.5, edge: 30 };
