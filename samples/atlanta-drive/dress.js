// Atlanta's look on the city kit (samples/shared/city-game.js): late afternoon, golden hour. A low warm sun in the
// west-south-west (the engine's solar model at ATL_TIME: under 4 deg up), long shadows across the streets, warmer and
// hazier air near the horizon (the Atmosphere's looks with more haze and Mie scatter at low sun), a warm environment
// toward the sun (lowSunEnv) so the glass towers catch it, a warm grade with eye adaptation for the shaded canyons,
// and "the city in a forest": street trees on every street with a sidewalk and woods on the Connector's verges, added
// to the map as tree points (prepareAtlanta) and drawn by the engine's instanced trees and impostors, lit as leaves.
// Also the map fix: the bake skips covered ways, so the Connector stopped short on both sides of the Baker Street /
// Piedmont Avenue overpasses; prepareAtlanta joins each such gap with a straight piece.
import { Vector2 } from 'three';
import { DEFAULT_GRADE, DEFAULT_LOOKS } from '@vibe/engine/render';
import { roadStyle, applyFoliageLightingTo, enableFacadeDetail } from '@vibe/engine/world';
import { roadSurface } from './road-surface.js';
import { neighborhoodReflection } from './reflections.js';
import { streetLight } from './street-field.js';
import { glazing } from './glazing.js';
import { tireSpray } from './spray.js';

export const ATL = `${(import.meta.env && import.meta.env.BASE_URL) || "/"}atlanta/`; // Node (test/world-bridges.mjs): no env
export const ATL_TIME = 18.3; // the engine's default sun model: under 4 deg up, azimuth 253 (west-south-west)
/** The local day lasts about 24 minutes, with more time at dusk. */
export const atlantaClock = () => true;
/**
 * MapWorld roads: the Connector and its kin are concrete slabs, in a cutting under the streets' bridges (standard 2.1c);
 * the tracks on decks over the streets, the cutting and each other (MARTA's viaduct, standard 2.1d); worn roads;
 * Atlanta's markings (continental crosswalks on its main streets, two lines on the rest: RoadMarkings.js). The cutting's
 * cells are laid from the Downtown spawn (cut.at, bake frame), the grid it was built and checked on, whatever the world
 * is built round.
 */
export const ATL_ROADS = { freeway: 'concrete', cut: { at: [1155.5, 650] }, rail: true, wear: true, markings: 'atlanta' };
/** The generated buildings' rules (Buildings.js style): downtown towers of glass and concrete with some pre-war blocks;
 * the Old Fourth Ward east of the Connector has houses. */
export const ATL_STYLE = { oldProb: () => 0.3, victorianProb: (xb) => (xb > 950 ? 0.4 : 0.02), storeProb: { prewar: 0.8, other: 0.5, curtain: 0.4 } };

// ------------------------------------------------------------------ the map (bake frame: x east, z south)
const key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;
const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };

/** city.json before MapWorld: the Connector's covered gaps joined, then the street trees and the verge woods. */
export function prepareAtlanta(map) {
  const roads = map.roads, free = roads.filter((r) => r.c === 'motorway' && r.o && !r.b);
  // a oneway carriageway that ends where nothing goes on, met within 200 m straight ahead by one that starts from
  // nothing: joined to the nearest such start
  const starts = new Set(roads.map((r) => key(r.p[0]))), ends = new Set(roads.map((r) => key(r.p[r.p.length - 1])));
  let joined = 0;
  for (const A of free) {
    const a = A.p[A.p.length - 1], da = dir(A.p[A.p.length - 2], a);
    if (starts.has(key(a))) continue;
    let best = null, bd = 200;
    for (const B of free) {
      const b = B.p[0], gap = dir(a, b), db = dir(b, B.p[1]);
      if (ends.has(key(b)) || gap[2] >= bd || da[0] * gap[0] + da[1] * gap[1] < 0.9 || db[0] * gap[0] + db[1] * gap[1] < 0.9) continue;
      best = b; bd = gap[2];
    }
    if (!best) continue;
    // copies: prepareMapData shifts every road's points in place, so a point shared with A or B would move twice
    roads.push({ p: [[...a], [...best]], c: 'motorway', n: A.n, o: 1, l: A.l }); ends.add(key(best)); starts.add(key(a)); joined++;
  }
  // street trees every ~9 m on both sides of every street with a sidewalk (clear of its junctions: the engine drops
  // any that land on a road, a building or within 2.5 m of another tree), woods 7-16 m off the Connector's edges:
  // only on the outside of a oneway carriageway (its right: the median stays clear for its barrier) and 4 m clear of
  // every freeway or ramp's paved width (an interchange's ramps run close), marked 'wood' (pine woods, VegModels.js)
  const fast = [];
  for (const r of roads) if (/^(motorway|trunk)/.test(r.c) && !r.b) { const hw = roadStyle(r).hw + 7; for (let i = 0; i < r.p.length - 1; i++) fast.push([r.p[i], r.p[i + 1], hw]); }
  const clear = (x, z) => fast.every(([a, b, hw]) => {
    const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) > hw;
  });
  let s = 977;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const deg = new Map();
  for (const r of roads) for (const p of r.p) deg.set(key(p), (deg.get(key(p)) || 0) + 1);
  const trees = map.trees || (map.trees = []), n0 = trees.length;
  for (const r of roads) {
    if (r.b || !r.p || r.p.length < 2) continue;
    const st = roadStyle(r), verge = r.c === 'motorway';
    if (!verge && (st.minor || st.sidewalk < 2.5)) continue;
    const step = verge ? 13 : 9;
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], [dx, dz, L] = dir(a, b);
      const j0 = (deg.get(key(a)) || 0) > 1 ? 12 : 0, j1 = (deg.get(key(b)) || 0) > 1 ? 12 : 0;
      for (let t = j0 + rnd() * step; t < L - j1; t += step * (0.8 + 0.4 * rnd())) {
        for (const side of [-1, 1]) {
          const off = verge ? st.hw + 7 + rnd() * 9 : st.hw + 1;
          const x = +(a[0] + dx * t - dz * off * side).toFixed(1), z = +(a[1] + dz * t + dx * off * side).toFixed(1);
          if (!verge) trees.push([x, z]);
          else if ((!r.o || side > 0) && clear(x, z)) trees.push([x, z, 'wood']);
        }
      }
    }
  }
  {
    // Both short bridge tags across Dobbs need their connecting approaches to rise with them.
    for (const r of roads) if (r.b && r.c === 'motorway' && ['1077,313', '1122,341'].includes(key(r.p[0]))) r.keepDeck = true;
    // The northbound approach over Dobbs and the cutting under Ellis share a single map way.
    // Give the deck solver an independent approach and preserve the original junction indices.
    const approach = roads.find((r) => r.c === 'motorway' && key(r.p[0]) === '1117,305');
    const i = approach?.p.findIndex(([x, z]) => z < 235);
    if (i > 0 && i < approach.p.length - 1) {
      const xs = approach.x || [];
      // Start the common slope half a station earlier so that the exit and
      // the Connector can both reach the cutting at the 8% ramp limit.
      const prior = approach.p[i-1], here = approach.p[i];
      approach.p[i] = [(prior[0]+here[0])/2, (prior[1]+here[1])/2];
      roads.push({ ...approach, sharedRamp: true, p: [[...approach.p[i]], ...approach.p.slice(i + 1)], x: xs.filter((j) => j >= i).map((j) => j - i) });
      approach.p = approach.p.slice(0, i + 1);
      approach.x = xs.filter((j) => j <= i);
    }
    // The public footprint spans two decks of different heights. Recess
    // its west wall one bay so the shop fits under the northbound deck
    // without putting a roof through the lower southbound passing lane.
    const depot = map.buildings?.find(b => b.n === 'Atlanta Streetcar Maintenance Facility');
    if (depot?.p.length === 4 && key(depot.p[0]) === '1103,590') {
      for (const [west, east] of [[0, 1], [3, 2]]) {
        const a = depot.p[west], b = depot.p[east];
        depot.p[west] = [a[0] + (b[0] - a[0]) / 4, a[1] + (b[1] - a[1]) / 4];
      }
    }
    // The fitted width dropped both shoulders halfway up Dobbs. Carry the
    // approach width across it, and match the six-lane spans to the Fort
    // exit. Continue the five-lane approach over Edgewood, leaving the
    // following merge alone so the ramp has room for its edge posts.
    const widths = new Map([
      ['1077,313', 22.5], ['1082,349', 22.5], ['1096,455', 23.8],
      ['1099,550', 20.8], ['1118,713', 23.8], ['1122,694', 23.8],
    ]);
    for (const r of roads) {
      if (r.c !== 'motorway' || r.n !== 'Downtown Connector') continue;
      const width = widths.get(key(r.p[0]));
      if (width) r.w = width;
    }
    // The northbound exit lands on Irwin just before Fort. Sign the through destination.
    const exit = roads.find((r) => r.c === 'motorway_link' && key(r.p[0]) === '1134,548');
    if (exit) exit.destination = 'Fort Street Northeast';
  }
  console.info(`[atlanta] map: ${joined} Connector gaps joined, ${trees.length - n0} tree points added`);
  return map;
}

// ------------------------------------------------------------------ the world's look (MapWorld options)
// warmer, hazier air at low sun: more haze and Mie scatter between 3 and 18 deg (the hazy horizon of a southern
// afternoon), slightly deeper haze after dark and cooler light under cloud.
const LOOKS = DEFAULT_LOOKS.map((L) => {
  const low = L.el >= 3 && L.el <= 18;
  return {
    ...L, cover: L.cover + (L.el < 0 ? .075 : .261), cirrus: L.cirrus * .76, cop: Math.min(1,L.cop * 1.16),
    haze: L.haze * (low ? 2.93 : 1.68), mist: L.mist * (low ? 2.23 : L.el < 0 ? 1.45 : 3.57),
    mie: L.mie * (low ? 1.32 : 1), turb: L.turb * (low ? 1.2 : 1),
    hemi: L.hemi * (L.el < 0 ? 1.12 : .72),
    env: L.env * (L.el < 0 ? 1 : .78),
  };
});

// the trees of the South-East (willow and water oaks, magnolias, crape myrtles, dogwoods, loblolly pines) with twig
// cards baked in Blender (tools/blender/vegetation/leaf_cards.py) and, where the tier allows, the hero level near the car;
// on the desktop tier the real buildings' designs (map/designs.json, Buildings.js style.designs; ?nodesign: none)
export async function atlantaWorld({ camera, S, desk, lights, flag = () => false, params = new URLSearchParams() }) { // the dev pages pass no query
  const leaves = new Image();
  leaves.src = `${ATL}trees/leaf-cards.webp`;
  const [, designs] = await Promise.all([leaves.decode(), desk && !flag('nodesign') ? fetch(`${ATL}map/designs.json`).then((r) => r.json()) : null]);
  const detail = !flag('nodetails') ? (await import('./details/index.js')).streetDetails({ desk, flag, lights }) : null;
  return {
    ...(detail && { plugins: [detail], props: { reserve: detail.reserve, looseCell: 180 } }),
    // On the desktop tier: the Connector's verge woods stand in shrub masses and tall grass (Vegetation undergrowth)
    vegetation: { species: 'southeast', leaves, hero: S.atl.treeHero, max: S.atl.trees, undergrowth: desk,
      leafTint: {
        willowOak: [.33,.41,.21,.48], waterOak: [.26,.37,.17,.55], magnolia: [.23,.32,.17,.60],
        loblolly: [.21,.32,.21,.59], crapeMyrtle: [.35,.40,.2,.37], dogwood: [.37,.46,.23,.38],
      },
      ...(!flag('notreecull') && { view: camera }),
      // The round hotel's 24 m entrance canopy and its clearance at both ends (landmarks/atlanta.py).
      ...(!flag('nolandmarks') && { keep: (x, z) => x < 256 || x > 263 || z < 115 || z > 144 }) },
    atmosphere: { camera, shadows: S.shadows, looks: LOOKS, cloudStyle: 'lit',
      lowSunEnv: { intensity: 1.46, warm: .42, below: 18 }, twilightKey: true, maxCasterHeight: S.atl.casterHeight },
    spawn: { at: params.get('start') === 'connector' ? { x: 942.10, z: 18.15, heading: -2.5297 }
      : { x: 266.40, z: 118.01, heading: 3.1253 } },
    buildings: { style: { ...ATL_STYLE, designs,
      ...(detail && { storeDressing: detail.storeDressing, dressedDeck: detail.dressedDeck }) } },
    pbrSize: S.atl.pbrSize,
    // Keep the surface independent of the viaduct and guide signs for comparisons.
    roads: { ...ATL_ROADS, relief: !flag('norelief'), viaduct: true },
    roadside: { dressed: true },
    verge: true, // grass or concrete beside every road, kerbed islands behind the exits' gores (WORLD_STANDARD 6)
    // sidewalk flags with granite kerbs and a brick band on the main streets, mown lawns, car parks in bays (WORLD_STANDARD 7)
    // (chipped kerbs, leaves in the gutters under the street trees, grit before the corners)
    ground: { walk: 'atlanta', lawn: true, lots: true, worn: !flag('noworn'), litter: !flag('nolitter') },
    // the city past the streamed building tiles: a box per building, so the skyline and the blocks reach the horizon
    // at highway speed (world/FarBuildings.js)
    streaming: { far: true },
    // Stored light for downtown (docs/LIGHT_VOLUME.md), a trial behind ?light until it has passed its check
    // against the traced reference: in the baked box the indirect light comes from the stored volume
    ...(flag('light') ? { lightVolume: { regions: [`${ATL}light/peachtree`, `${ATL}light/connector`], tier: desk ? 'desktop' : 'mobile' } } : {}),
  };
}

// ------------------------------------------------------------------ the grade
// the engine's day grade at low sun, warmer: white balance toward gold, warm highlights over cool shadows, a firmer
// curve, and eye adaptation that lifts a street in the towers' shade without flattening the sunlit faces
const GRADE = DEFAULT_GRADE.map((g) => (g.el >= 0 && g.el <= 25 ? {
  ...g, wb: [g.wb[0] * 1.01, g.wb[1], g.wb[2]], aeS: .54, aeMax: 2.12, con: .249, sat: g.sat * .83,
  exp: g.exp * .85, vig: .393, aeK: g.aeK*.90, ao: .93,
  sh: [-0.001, 0.003, 0.006], hi: [0.028, 0.014, -0.004], bT: g.bT * 0.92, bS:g.bS*.79,
} : g.el < 0 ? {
  ...g, wb: [1.0, 1.0, 1.02], sat: 1.03, con: .16, bS: g.bS*.90,
  exp: g.exp*1.06, sh: [-.001,.003,.009], hi: [.018,.005,-.009],
} : {...g, con:.218, sat:g.sat*.87, exp:g.exp*.88, ao:.9}));

export const atlantaPostFX = () => ({ grade: GRADE, ao: { radius: 1.49, thickness: 1.25, samples: 8, maxPixels: 0.51e6 }, look: { aoLit: 0.94 } });

// The same weather in the sky, the image-based lighting and the wet road.
// Compare the base of the bank to two layers further up the viewing ray.
// A denser shelf towards the sun shades the underside. The rim keeps its
// low, warm light. Leave the stars and the existing night sky alone.
function cloudBanks(material) {
  const hook='float n = rsCloud3( q );';
  const rim='cc += uCloudSun * d * ( 1.0 - d )';
  if (!material.fragmentShader.includes(hook)||!material.fragmentShader.includes(rim)) throw Error('Atlanta sky layer missing');
  material.fragmentShader=material.fragmentShader.replace(hook,hook+`
    float dayBank = smoothstep(-.10,.10,vSunDirection.y);
    vec2 slope = direction.xz * (.0052/(dy+.077));
    float crest = rsCloud3(q+slope);
    float above = rsCloud(q+slope*2.1+sdir*1.6);
    float tuft = texture2D(tCloud,q*14.23).b-.5;
    float depth = smoothstep(thr-.11,thr+.29,.56*crest+.44*above);
    n += dayBank*(.091*(depth-.43)+.076*tuft);
  `).replace(rim,`
    float lightSide = smoothstep(-.07,.21, n-above+.11*(relief-.5));
    vec3 base = uCloudAmb*vec3(.57,.69,.91) + col*vec3(.09,.12,.16);
    float shadow = dayBank*depth*(1.-.72*lightSide);
    cc = mix(cc,base,.87*shadow);
    cc += dayBank*uCloudSun*lightSide*(.29+.34*fwd)*(.5+.5*relief);
    `+rim).replace('1.0 - exp( -t * 0.00004 )','1.0 - exp( -t * .000024 )');
  material.needsUpdate=true;
}

// ------------------------------------------------------------------ after the world loads
export function dressAtlanta(game) {
  const { world, S, postfx, metro } = game;
  for (const sky of [world.atmo.sky,world.atmo.envSky]) {
    cloudBanks(sky.material);
    sky.material.uniforms.uCloudScale.value=1/17200;
    sky.material.uniforms.uCloudH.value=1510;
  }
  // the trees lit as leaves (wrap, the low sun through the crowns, a rim against the bright sky); on phones they cast
  // no shadow (their shadow pass is a third of the triangles)
  const isTree = (m, o) => /^veg-/.test(o.name);
  applyFoliageLightingTo(world.group, { wrap: 0.29, translucency: 0.48, rim: 0.46, ambient: 0.19, tint: [1.0, 0.84, 0.53] }, isTree);
  const trees = new Set();
  world.group.traverse(o => {
    if (!o.isMesh || !isTree(o.material,o) || !o.material.color || trees.has(o.material)) return;
    trees.add(o.material);
    o.material.color.setRGB(.61,.54,.46);
    // Keep the twig atlas crisp when a branch cuts across a bright sky.
    // Far impostors and their fades have a separate four-view lookup.
    const m=o.material, prev=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
    m.onBeforeCompile=function(s,r) {
      prev.call(this,s,r);
      s.fragmentShader=s.fragmentShader.replace('diffuseColor *= texture2D( map, vMapUv );', `
        vec4 leaf=texture2D(map,vMapUv,-.72);
        vec3 bright=texture2D(map,vMapUv,1.35).rgb;
        vec3 detail=leaf.rgb+(leaf.rgb-bright)*.43;
        diffuseColor*=vec4(max(leaf.rgb*.46,detail),leaf.a);
      `);
    };
    m.customProgramCacheKey=()=>key()+'|atl-leaves';
    m.needsUpdate=true;
  });
  if (!S.atl.treeShadows) world.group.traverse((o) => { if (/^veg-/.test(o.name)) o.castShadow = false; });
  // the open ground (lawns, the freeway verges): the engine's natural ground mix (earth, dry grass, scrub) greener,
  // a multiplier patched into its shader (no land classes here: all of it is natural ground)
  const G = world.mat.ground, ob = G.onBeforeCompile;
  G.onBeforeCompile = (sh, r) => {
    ob.call(G, sh, r);
    sh.uniforms.uAtlPark={ value:new Vector2(11391-world.offset.x,-2622-world.offset.z) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uAtlPark;')
      .replace('diffuseColor.rgb = mix(nat, built, urban);', `
         float forest = 1.-smoothstep(615.,780.,length(p-uAtlPark));
         vec3 base=mix(vec3(.72,1.,.5),vec3(.5,.94,.57),forest);
         diffuseColor.rgb = mix(nat * base, built, urban);`)
      .replace('gr = gLawn(gr, p, 0.0);', `
         // Swaths of clover and straw crossing the fine photo grain.
         // Hold the texture to the ground under the sparse grass cards.
         vec2 turf=mat2(.82,.57,-.57,.82)*p;
         float mown=lwNoise(turf*.13);
         vec3 other=texture2D(uVGrass,turf*(.623/uVSize.x)+.42).rgb;
         gr = gLawn(mix(gr,other,.18+.53*mown),p,1.);
         float mixed=lwNoise(turf*.72)*.34+lwNoise(turf/17.)*.38+.28*mown;
         gr *= mix(vec3(.73,.84,.82),vec3(1.08,1.01,.76),mixed);
         rg = mix(rg,gr*vec3(.85,.97,.80),.34+.32*forest);
         gr *= 1.-.23*forest;`);
  };
  const ok = G.customProgramCacheKey;
  G.customProgramCacheKey = () => `${ok.call(G)}-atl-green`;
  G.needsUpdate = true;
  // facades: panes that differ, shades, dim rooms behind the glass (no lit rooms by day); walls with their age (grime
  // at the foot, under the cornices and the sills) and each building its own shade
  if (world.mat.facadeSet) enableFacadeDetail(world.mat.facadeSet, { dimRooms: 0.3, shades: 0.45, grime: 1, variety: 1 });
  metro?.residenceFinishes(world.mat.facadeSet);
  glazing(world.mat.facadeSet);
  metro?.compactPlots(world);
  const skyLight = streetLight(game);
  const reflection = neighborhoodReflection(game, skyLight);
  const spray = tireSpray(game, reflection.uniforms.uAtlRain);
  const surface = roadSurface(game,reflection,spray.tracks);
  const v = world.stats || {};
  // Near the horizon, concentrate the light in the sun's direction. Ease
  // back to a broader lobe above the treetops so noon streets stay clear.
  let last = -1;
  function beforeRender() {
    if (!game.player?.root.visible && (spray.drops.count || spray.tracks.active)) spray.reset();
    skyLight.update();
    surface.update(game.player);
    reflection.update(game.player);
    // The bright tree silhouettes need all three colour channels aligned.
    // Ease the detail boost out before small lamps dominate the image.
    if(postfx?.uniforms?.uCA) {
      const light=Math.max(0,Math.min(1,(world.atmo.sunDir.y+.014)*16.));
      const day=light*light*(3-2*light);
      postfx.uniforms.uCA.value=.006*(1.-day);
      if(postfx.taaPass) postfx.taaPass.sharpen=day*.31;
    }
    const blur=postfx?.motionBlurPass;
    if (blur?.enabled && S.postfx.motionBlur?.strength) {
      // The shared driving camera switches the pass in at 22 m/s.
      // Ease into the longer streaks instead of snapping at that speed.
      const k=Math.min(1,Math.max(0,(game.player.vc.speed-22)/10));
      blur.strength=S.postfx.motionBlur.strength*(.07+.93*k*k*(3-2*k));
    }
    if (!postfx?.volumetric || !S.postfx.volumetric) return;
    const t = Math.max(0, Math.min(1, (0.42 - world.atmo.sunDir.y) / 0.33));
    const low = t * t * (3 - 2 * t);
    if (Math.abs(last - low) < 0.002) return;
    last = low;
    const { g, density } = S.postfx.volumetric;
    postfx.set('volumetric.g', 0.55 + (g - 0.55) * low);
    postfx.set('volumetric.density', 1 + (density - 1) * low);
  }
  return { beforeRender, update: dt => spray.update(dt,game.player), surface, reflection, skyLight, spray,
    info: () => `${v.trees ?? '?'} trees` };
}
