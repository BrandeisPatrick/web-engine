// Miami Beach buildings: a MapWorld plugin that claims the district's flat-roofed OSM footprints (`_lm`) and builds
// them itself, from the real footprints and heights, as the four kinds of building South Beach is made of:
//   deco   Art Deco hotels, 2-8 storeys: pastel / white stucco, rounded street corners, cantilevered eyebrows over the
//          windows (per window or wrapping the corners), racing-stripe bands, a stepped central pylon with portholes,
//          a stepped parapet, corner ribbon windows, a porch with columns and a terrace railing on the beach front
//   mimo   mid-century hotels / apartment slabs, 6-15 storeys: rows of projecting balconies with railings and sliding
//          doors behind, exposed slab edges, brise-soleil fins, breeze-block stair screens, a glazed lobby under a
//          canopy, a roof deck with a lift bulkhead and railings
//   tower  condo towers, 15-40 storeys: a parking podium screened with louvres and a pool deck on it, a tower with
//          rounded corners, white slab edges every floor, floor-to-ceiling glass, deep balconies with glass rails,
//          a louvred mechanical crown and antennae
//   shop   small commercial blocks: shopfront glazing, a lit signage band, striped awnings, rooftop air-conditioning
// Wiring: main.js passes miamiBuildingsPlugin({ tier }) to MapWorld after the `miami` plugin (world.js), whose
// option decoTrim: false then drops its own eyebrow / porch / lobby dressing (the neon stays). ?bld=engine: the old way.
// Everything is drawn with the engine's facade material (Buildings.js createFacadeMaterials: stucco / concrete PBR
// layers, interior-mapped curtain glass that reflects the sky probe, grate railings / louvres, fabric awnings), merged
// per tile, in three additive levels: L0 (massing, glass, slabs, eyebrows, parapets, big roof structures; every tile
// in view range), L1 (railings, columns, fins, roof plant; within ~320 m) and L2 (sills, wall air-conditioners,
// downpipes, planters, steps; built on demand within ~110 m over frames, L2_MS a frame, freed behind). Phones: L0 + L1
// only, nearer ranges.
//   house  pitched-roof villas (Mediterranean revival): stucco, casements, a door canopy, a terracotta hip / pyramid roof
//   raised parts on stilts and courtyard blocks are claimed too (soffit + ribbon glass; courtyard walls with windows)
// Human scale (round 2): walls are cut round every opening and windows sit in real reveals (jambs, head soffit), typed
// per building (deco casement / jalousie / awning, MiMo slider / picture, frosted bathrooms, a glass-block stair), with
// blinds, side curtains, open sashes and sliders; balconies carry chairs, tables, plants, towels, bikes, dishes and a
// light under the slab, railings are solid / glass / pickets with real posts; hotel entrances open onto a lobby (desk,
// armchairs, palms, pendant lights, the name on the back wall) behind mullions and doors, with steps, terrazzo and
// uplights; porches have café tables; side walls get service doors, meters, pipes and hedges; podiums a parking mouth
// with a barrier; roofs have plant on pads with pipes and, on some hotels, a lettered roof sign. Names (world.js
// NEON_NAMES) are lettered on canopies, shop boards and roof signs from one canvas atlas (building-materials.js), lit at
// dusk. The weathering (stucco float texture, patches, cracks, streaks, damp, fading, mildew, formwork, roof stains)
// and the far level's window bays are a shader pass in building-materials.js.
// Shrubs in pots are a few lumpy clumps (blob), not clipped stacks. afterProps quietens the `miami` plugin's neon (no
// cornice tubes, warm sign letters, dimmer warm light; ?neon=1 keeps the old look).
// Colliders for the claimed footprints are registered here (MapWorld skips claimed ones).
// The building kit (desktop, world.js style.kit 'miami'; world/BuildingKit.js): its eyebrows (rounded nose, drip, capped
// ends; corner pieces on square banded corners), deco balconies with French doors on the middle bays of deco flats,
// breeze-block stair screens and balcony ends on the MiMo slabs and rounded corner balconies round their ribbon-window
// corners, placed with the near version (kput) and drawn, from KitPlans per L0 tile, while that tile shows it.
// Load: beforeBuildings claims the footprints and hands the L0 / far / L1 tiles to up to four Web Workers
// (buildings.worker.js runs buildTiles from building-geometry.js, the code the main thread falls back to, on the same
// data: the geometry is byte-identical); the load goes on meanwhile and the meshes join the group in the in-thread
// order when they come back (a core loadJob, which engine.warmUp waits for). ?bldworkers=0 builds them in-thread.
import * as THREE from 'three';
import { GeoBuf, NullBuf, BuildingBuilder, BuildingKit, KitPlan, RBIT, insetRing, localizeMeshOrigin } from '@vibe/engine/world';
import { polygonToBoxes } from '@vibe/engine/physics';
import { meshParts, releaseStaticGeometry } from '@vibe/engine/render';
import { loadJob } from '@vibe/engine/core';
import { miamiFacadeMaterials, signAtlas } from './building-materials.js';
import { NEON_NAMES } from './world.js';
import { inOld } from './districts.js';
import { DECO_ROADS, PASTELS, WHITES, bbox, grow, hash, rnd, frameOf, distToPolylines, buildOne, buildTiles } from './building-geometry.js';

/** The `miami` plugin's neon, quietened (see afterProps): tubes hidden, sign letters and their lights warm and dimmer. */
function quietNeon(M) {
  const warm = (c, k) => { const l = (c[0] + c[1] + c[2]) / 3; return [l * 1.32 * k, l * 0.98 * k, l * 0.66 * k]; };
  for (const o of M.group.children) {
    if (o.name === 'neon-tubes') o.visible = false;
    if (/^neon-signs-/.test(o.name) && o.geometry && o.geometry.attributes.aSign) {
      const a = o.geometry.attributes.aSign;
      for (let i = 0; i < a.count; i++) { const w = warm([a.getY(i), a.getZ(i), a.getW(i)], 1.15); a.setXYZW(i, a.getX(i), Math.min(1, w[0]), Math.min(1, w[1]), Math.min(1, w[2])); }
      a.needsUpdate = true;
    }
  }
  for (const L of M.neonLights || []) { L.col = warm(L.col, 1); L.k *= 0.5; }
}

// ------------------------------------------------------------------ rings

/**
 * @param {object} o tier: 'desktop' | 'mobile'; reach (desktop, default 1): the near rings (L0, L1, L2) x this
 */
export function miamiBuildingsPlugin(o = {}) {
  const MOB = o.tier === 'mobile';
  const r = MOB ? 1 : o.reach || 1;
  const RANGE = { view: MOB ? 560 : 1150, near: MOB ? 150 : 185 * r, l1: MOB ? 100 : 160 * r, l2: MOB ? 0 : 70 * r, hyst: 12 };
  const T0 = 240, T1 = 120; // tile sizes: L0, L1 / L2
  const P = {
    name: 'miamiBuildings', lite: MOB || /[?&]bldlite=1/.test((globalThis.location && globalThis.location.search) || ''), list: [], group: new THREE.Group(), stats: {}, tiles0: [], tiles1: [], frame: 0, mats: null,
    beforeBuildings(ctx) {
      const { data, world } = ctx;
      const BO = world._buildingOpts();
      const probe = new BuildingBuilder(world.bounds, { ...BO, grid: false });
      const raster = world.raster;
      const deco = data.roads.filter((r) => r.n && DECO_ROADS.test(r.n) && r.c !== 'footway').map((r) => r.p);
      const ocean = data.roads.filter((r) => r.n === 'Ocean Drive' && r.c !== 'footway' && r.c !== 'path').map((r) => r.p);
      const colGrid = new Map();
      for (let i = 0; i < data.buildings.length; i++) {
        const b = data.buildings[i];
        if (!b || b._lm || b.lod || !b.p || b.p.length < 3) continue;
        if (/^(roof|carport|lifeguard_tower|bridge|pavilion|tent|tweak)$/.test(b.t || '')) continue;
        // South Beach only (districts.js OLD): every tile here is built at load and kept; the grown map's buildings stream
        if (!inOld(b.p[0][0] + world.offset.x, b.p[0][1] + world.offset.z)) continue;
        const pitched = b.r && b.r !== 'flat' ? b.r : null;
        let fp = null;
        try { fp = probe.footprint(b); } catch { fp = null; }
        if (!fp || fp.area < 20 || fp.h < 3) continue;
        if (!world.isLand(fp.c[0], fp.c[1])) continue;
        const seed = hash(`mb${fp.c[0].toFixed(1)},${fp.c[1].toFixed(1)}`);
        const r = rnd(seed);
        const dDeco = deco.length ? distToPolylines(fp.c[0], fp.c[1], deco).d : Infinity;
        const dOcean = ocean.length ? distToPolylines(fp.c[0], fp.c[1], ocean).d : Infinity;
        const h = fp.h, t = b.t || 'yes';
        let kind;
        if (fp.mh > 0.5) kind = 'raised';                      // a canopy / bridge / upper floors on stilts
        else if (pitched && h < 20) kind = 'house';            // pitched (Mediterranean revival): a tiled roof
        else if (h >= 44 && fp.holes.length) kind = 'mimo';    // a tower round a courtyard: a slab treatment
        else if (h >= 44) kind = 'tower';
        else if (h < 8.5 && fp.area < 1800 && (/commercial|retail/.test(t) || r() < 0.55)) kind = 'shop';
        else if (h < 30 && (dDeco < 90 || (h < 16 && r() < 0.55))) kind = 'deco';
        else kind = 'mimo';
        const B = { i, fp, kind, seed, h, dDeco, dOcean, pitched, onOcean: kind !== 'raised' && kind !== 'house' && dOcean < 70 && h <= 40 && h >= 6 };
        // colours: most white / cream / sand, a share in pastels; never the same as a neighbour
        const pastelShare = kind === 'deco' ? (dDeco < 60 ? 0.48 : 0.3) : kind === 'shop' ? 0.35 : kind === 'mimo' ? 0.16 : 0.04;
        const gx = Math.floor(fp.c[0] / 30), gz = Math.floor(fp.c[1] / 30);
        const near = [];
        for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const q of colGrid.get(`${gx + a},${gz + c}`) || []) if (Math.hypot(q.c[0] - fp.c[0], q.c[1] - fp.c[1]) < 34) near.push(q.key);
        let key = '', col = null;
        for (let k = 0; k < 8; k++) {
          const pastel = r() < pastelShare;
          const idx = Math.floor(r() * (pastel ? PASTELS.length : WHITES.length));
          key = (pastel ? 'p' : 'w') + idx; col = pastel ? PASTELS[idx] : WHITES[idx];
          if (!near.includes(key)) break;
        }
        B.pastel = key[0] === 'p';
        B.body = col;
        const cell = `${gx},${gz}`; if (!colGrid.has(cell)) colGrid.set(cell, []); colGrid.get(cell).push({ c: fp.c, key });
        // party walls / street faces of the footprint's edges
        const ring = fp.outer, n = ring.length;
        B.edges = [];
        for (let e = 0; e < n; e++) {
          const f = frameOf(ring[e], ring[(e + 1) % n]);
          if (!f) { B.edges.push({ f: null, kind: 'party' }); continue; }
          let party = 0;
          for (const s of [0.2, 0.5, 0.8]) { const x = f.ax + f.dx * f.L * s + f.ox * 1.4, z = f.az + f.dz * f.L * s + f.oz * 1.4; if (raster && raster.any(x, z, 0.45, RBIT.BUILDING)) party++; }
          const street = f.L > 2.5 && raster ? raster.any(f.mx + f.ox * 4.5, f.mz + f.oz * 4.5, 1.6, RBIT.ROAD | RBIT.SIDEWALK) : false;
          B.edges.push({ f, kind: party >= 2 ? 'party' : street ? 'street' : 'side' });
        }
        // the front: world.js's choice for the Ocean Drive hotels (its neon / steps sit on it), else the longest street edge
        let front = -1, bestD = Infinity;
        if (B.onOcean) {
          for (let e = 0; e < n; e++) {
            const E = B.edges[e]; if (!E.f || E.f.L < 7) continue;
            const d = distToPolylines(E.f.mx, E.f.mz, ocean).d;
            if (d < bestD) { bestD = d; front = e; }
          }
          if (bestD > 32) { front = -1; B.onOcean = false; }
        }
        if (front < 0) { let L = 0; for (let e = 0; e < n; e++) { const E = B.edges[e]; if (E.f && E.kind === 'street' && E.f.L > L) { L = E.f.L; front = e; } } }
        if (front < 0) { let L = 0; for (let e = 0; e < n; e++) { const E = B.edges[e]; if (E.f && E.kind !== 'party' && E.f.L > L) { L = E.f.L; front = e; } } }
        if (front >= 0) B.edges[front].kind = 'front';
        B.front = front;
        B.nameI = Math.floor(r() * NEON_NAMES.length);
        b._lm = 'miami-bld';
        P.list.push(B);
      }
      P.stats.claimed = P.list.length;
      P.stats.kinds = P.list.reduce((a, B) => { a[B.kind] = (a[B.kind] || 0) + 1; return a; }, {});
      // tiles: L0 / far per 240 m, L1 per 120 m (each L1 tile inside one L0 tile, T0 = 2 x T1)
      const tiles0 = new Map(), tiles1 = new Map();
      for (const B of P.list) {
        const [cx, cz] = B.fp.c;
        const k0 = `${Math.floor(cx / T0)},${Math.floor(cz / T0)}`, k1 = `${Math.floor(cx / T1)},${Math.floor(cz / T1)}`;
        if (!tiles0.has(k0)) tiles0.set(k0, { list: [], bb: bbox() });
        if (!tiles1.has(k1)) tiles1.set(k1, { list: [], bb: bbox(), up: tiles0.get(k0), near: null });
        tiles0.get(k0).list.push(B); tiles1.get(k1).list.push(B);
        for (const p of B.fp.outer) { grow(tiles0.get(k0).bb, p); grow(tiles1.get(k1).bb, p); }
      }
      P.tiles0 = [...tiles0.values()]; P.tiles1 = [...tiles1.values()];
      P.groundAt = (x, z) => world._groundAt(x, z);
      // the building kit (world.js style.kit 'miami': the game loads it on desktop): its eyebrows, deco balconies, breeze
      // blocks and corner balconies on the near version, its plans written with the L0 tiles (building-geometry.js kput)
      P.kitOn = !!BO.kit && !P.lite;
      P.kitIndex = P.kitOn ? BO.kit.index : null;
      P.jobs = startJobs(P, world);
      return null;
    },
    afterBuildings(ctx) {
      const t0 = performance.now();
      const { world } = ctx;
      P.world = world;
      P.mats = miamiFacadeMaterials(world, { weather: !MOB });
      P.atlas = signAtlas();
      P.helper = new BuildingBuilder(world.bounds, { grid: false }); // the L2 builds in update()
      // the kit's own shared uniforms (Miami's facade shaders hide nothing for it: what it replaces is left out of the
      // near version, so a tile's plan is drawn, at any distance, while the tile shows its near version)
      if (P.kitOn) {
        P.kit = new BuildingKit({ kit: world._buildingOpts().kit, renderer: world.renderer, occlusion: world.occlusion, uniforms: { uKitEye: { value: new THREE.Vector3(1e9, 0, 0) }, uKitMid: { value: 0 }, uKitUnit: { value: 0 }, ...(world.micro && world.micro.uniforms) } });
        for (const m of P.kit.group.children) if (/^building-kit:mia-eyebrow/.test(m.name)) m.castShadow = true; // the eyebrows' shade on the wall at every level, as Miami's own slabs
        P.group.add(P.kit.group);
      }
      // colliders (MapWorld skips claimed footprints)
      for (const B of P.list) {
        const fp = B.fp, y0 = fp.base + (fp.mh > 0 ? fp.mh : -1);
        for (const bx of polygonToBoxes(fp.outer, fp.holes)) ctx.colliders.add(bx[0], y0, bx[2], fp.base + fp.h, bx[1], bx[3], 1);
      }
      let mainMs = performance.now() - t0;
      // the tile geometry comes from the workers (startJobs) while the load goes on (a core loadJob: warmUp waits for it).
      // The meshes join the group in the order the in-thread build made them (tile by tile: L0, far; then L1; signs)
      const meshes = (r) => {
        const t = performance.now();
        r.t0.forEach((x, j) => {
          const t = P.tiles0[r.i0[j]]; t.res = x; t.mesh = finish(x.b0, P.mats, 'buildings-miami', true, !!world.occlusion); t.far = finish(x.bf, P.mats, 'buildings-miami-far', true, !!world.occlusion);
          if (world.occlusion && (t.walls = hidingWalls(t.list))) { P.group.add(t.walls); world.occlusion.add(t.walls); }
          if (P.kit && x.plan && t.mesh) P.kit.add(t, Object.assign(new KitPlan(), x.plan), t.mesh, Infinity); // drawn while the near version is visible (a closure made here kept r, every tile's buffers, 450 MB)
        });
        r.t1.forEach((x, j) => { const t = P.tiles1[r.i1[j]]; t.res = x; t.mesh = finish(x.b1, P.mats, 'buildings-miami-l1', true, !!world.occlusion); });
        mainMs += performance.now() - t;
      };
      loadJob(Promise.all(P.jobs.map((j) => j.then(meshes))).then(() => {
        const t = performance.now(), S = P.stats, sum = (a, k) => a.reduce((s, x) => s + x.res[k], 0), signs = [];
        S.byKind = {}; S.byKind1 = {};
        for (const T of P.tiles0) { for (const m of [T.mesh, T.far]) if (m) { P.group.add(m); m.visible = false; } for (const k in T.res.byKind) S.byKind[k] = (S.byKind[k] || 0) + T.res.byKind[k]; signs.push(...T.res.signs); }
        for (const T of P.tiles1) { if (T.mesh) { P.group.add(T.mesh); T.mesh.visible = false; } for (const k in T.res.byKind) S.byKind1[k] = (S.byKind1[k] || 0) + T.res.byKind[k]; }
        if (P.atlas && signs.length) { const sm = signMesh(signs, P.atlas); if (sm) P.group.add(sm); S.signs = signs.length; }
        // engine.warmUp() uploads every tile (shown or not): the GPU buffers are then made and the CPU arrays dropped
        // (releaseStaticGeometry in finish()); a tile left unseen would keep its arrays on the heap
        S.tiles = [P.tiles0.length, P.tiles1.length];
        S.tris = { l0: sum(P.tiles0, 't0'), l1: sum(P.tiles1, 't1'), far: sum(P.tiles0, 'tf') };
        for (const T of [...P.tiles0, ...P.tiles1]) T.res = null;
        S.ms = Math.round(mainMs + performance.now() - t); S.wallMs = Math.round(performance.now() - t0); S.in = P.jobs.where;
        P.jobs = null; // the resolved jobs hold the geometry arrays (the GPU has them now)
        console.info('[miami] buildings', JSON.stringify(S));
      }));
      P.group.name = 'miami-buildings';
      return P.group;
    },
    // after the `miami` plugin's afterProps (it comes first in the plugin list): take its neon down to what a quiet
    // dusk street has. The parapet / fin tubes go (they read as pink tube lines along every cornice), the blade signs
    // and marquees keep their letters in a warm white, and their light on the facades is warm and about half as
    // strong (the saturated red / pink splashes read as an orange-red smear). ?neon=1 keeps the old neon.
    afterProps(ctx) {
      if (/[?&]neon=1/.test((globalThis.location && globalThis.location.search) || '')) return null;
      const M = ctx.world.plugins.find((p) => p.name === 'miami');
      if (M) quietNeon(M);
      return null;
    },
    update(dt, cam, darkness = 0, world = null) {
      if (!cam || !P.mats) return;
      // the twilight key's highlight on glazing and glossy stucco scaled and soft-capped near 0.08 (building-materials.js uMbKeyGlint)
      if (P.mats.uniforms.uMbKeyGlint) { const k = (world && world.atmo && world.atmo.twilightKeyAmount) || 0; P.mats.uniforms.uMbKeyGlint.value.set(1 - 0.6 * k, k / 0.08); }
      if (P.atlas) P.atlas.setLit(THREE.MathUtils.smoothstep(darkness, 0.08, 0.3));
      const x = cam.x, y = cam.y, z = cam.z;
      for (const t of P.tiles0) {
        const d = boxDist(t.bb, x, y, z);
        // near L0 within RANGE.near (hysteresis), the far shells beyond, nothing past the view range
        const nearOn = t.nearOn = t.nearOn ? d < RANGE.near + RANGE.hyst : d < RANGE.near;
        if (t.mesh) t.mesh.visible = nearOn || (!t.far && d < RANGE.view);
        if (t.far) t.far.visible = !nearOn && d < RANGE.view;
        if (t.walls) t.walls.visible = !!((t.mesh && t.mesh.visible) || (t.far && t.far.visible));
      }
      const until = dt > 0 ? performance.now() + L2_MS : Infinity; // a warm frame (dt 0) builds all in range
      for (const t of P.tiles1) {
        const d = boxDist(t.bb, x, y, z);
        if (t.mesh) {
          const on = t.mesh.visible ? d < RANGE.l1 + RANGE.hyst : d < RANGE.l1;
          t.mesh.visible = on;
        }
        if (RANGE.l2 > 0) {
          if (!t.near && d < RANGE.l2 && performance.now() < until) { // built over frames, L2_MS a frame (a tile at once: 13-27 ms)
            const job = t.job || (t.job = { b2: new GeoBuf(4096), i: 0 });
            while (job.i < t.list.length && performance.now() < until) buildOne(P, t.list[job.i++], [NUL, NUL, job.b2]);
            if (job.i === t.list.length) {
              t.near = finish(job.b2, P.mats, 'buildings-miami-l2', false, !!(world && world.occlusion)) || EMPTY; t.job = null;
              if (t.near !== EMPTY) P.group.add(t.near);
            }
          } else if (t.near && d > RANGE.l2 * 1.9 + 40) {
            if (t.near !== EMPTY) { P.group.remove(t.near); t.near.geometry.dispose(); }
            t.near = null;
          }
          if (t.near && t.near !== EMPTY) t.near.visible = d < RANGE.l2 + RANGE.hyst;
        }
      }
      if (P.kit) P.kit.update(dt, cam, darkness, world && world.atmo ? world.atmo.windowGlow : 0);
    },
  };
  return P;
}
const EMPTY = { isEmpty: true }, NUL = new NullBuf(), L2_MS = 4; // ms of L2 building a frame

/** The lettered boards (canopy fascias, roof signs) merged into one mesh on the atlas material. */
function signMesh(list, atlas) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const q of list) {
    const [u0, v0, u1, v1] = atlas.cell(q.name, q.style), k = pos.length / 3;
    const uvq = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]; // (s runs to the viewer's left on the front)
    for (let i = 0; i < 4; i++) { pos.push(...q.p[i]); nor.push(...q.n); uv.push(...uvq[i]); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, atlas.material); m.name = 'buildings-miami-signs'; m.castShadow = false; m.receiveShadow = true;
  m.matrixAutoUpdate = false; m.updateMatrix();
  releaseStaticGeometry(m);
  return m;
}

// ------------------------------------------------------------------ the tiles' geometry, in workers
/**
 * Build tiles off the main thread: a few module workers (buildings.worker.js), the L0 tiles shared out by building
 * count, each L1 tile with the L0 tile it lies in. Returns one promise per job of { i0, i1, t0, t1 } (buildTiles);
 * P.jobs.where says 'workers' or 'main'. Without Worker, or when a worker fails or does not answer in 20 s, that job
 * runs on the main thread: buildTiles is the same code on the same data either way (world.groundData() gives the
 * worker the ground), so the geometry is byte-identical.
 */
function startJobs(P, world) {
  const n = typeof Worker === 'undefined' || /[?&]bldworkers=0/.test((globalThis.location && globalThis.location.search) || '') ? 0
    : Math.max(1, Math.min(4, ((globalThis.navigator && navigator.hardwareConcurrency) || 4) - 2));
  const K = Math.max(1, n), jobs = Array.from({ length: K }, () => ({ i0: [], i1: [], load: 0 }));
  const order = P.tiles0.map((t, i) => i).sort((a, b) => P.tiles0[b].list.length - P.tiles0[a].list.length || a - b);
  for (const i of order) { const j = jobs.reduce((m, x) => (x.load < m.load ? x : m)); j.i0.push(i); j.load += P.tiles0[i].list.length; }
  const of = new Map(); jobs.forEach((j) => j.i0.forEach((i) => of.set(P.tiles0[i], j)));
  P.tiles1.forEach((t, i) => of.get(t.up).i1.push(i));
  const spec = (j) => ({ lite: P.lite, bounds: world.bounds, t0: j.i0.map((i) => P.tiles0[i].list), t1: j.i1.map((i) => P.tiles1[i].list), kit: P.kitOn ? { index: P.kitIndex } : null });
  const inThread = (j) => ({ i0: j.i0, i1: j.i1, ...buildTiles(spec(j), P.groundAt) });
  let where = n ? 'workers' : 'main';
  const out = jobs.map((j) => {
    if (!n) return Promise.resolve().then(() => inThread(j));
    return new Promise((resolve) => {
      let w = null, timer = 0, done = false;
      const end = (r) => { if (done) return; done = true; clearTimeout(timer); if (w) w.terminate(); resolve(r); };
      const fallback = (why) => { if (done) return; console.warn(`[miami] building worker ${why}: built on the main thread`); where = 'main'; end(inThread(j)); };
      try {
        w = new Worker(new URL('./buildings.worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (e) => (e.data.error ? fallback(`failed (${e.data.error})`) : end({ i0: j.i0, i1: j.i1, ...unpack(e.data) }));
        w.onerror = (e) => { e.preventDefault(); fallback(`failed (${e.message})`); };
        timer = setTimeout(() => fallback('timed out'), 20000);
        w.postMessage({ ...spec(j), ground: world.groundData() });
      } catch (e) { fallback(`unavailable (${e.message})`); }
    });
  });
  Object.defineProperty(out, 'where', { get: () => where });
  return out;
}
const unBuf = (b) => (b ? GeoBuf.from(b) : new GeoBuf(1));
function unpack(d) { return { t0: d.t0.map((x) => ({ ...x, b0: unBuf(x.b0), bf: unBuf(x.bf) })), t1: d.t1.map((x) => ({ ...x, b1: unBuf(x.b1) })) }; }

/**
 * What of a tile's buildings hides the things behind them (the engine's OcclusionCuller): each one's walls 2.5 m inside
 * its outline, so a rounded corner or a recessed front is not taken for wall, and short of its top. A building beside another has no wall there; a tower
 * counts up to its podium (what stands on that is set back); houses and what stands on legs not at all.
 */
function hidingWalls(list) {
  const W = [];
  for (const { fp, kind, edges } of list) {
    if (kind === 'house' || kind === 'raised' || !fp.outer || fp.mh > 0) continue;
    const h = kind === 'tower' ? Math.min(13.5, fp.h * 0.25) - 3.5 : fp.h - 2, R = h > 3 ? insetRing(fp.outer, 2.5) : null;
    if (!R || R.length !== fp.outer.length) continue;
    R.forEach((a, i) => {
      const b = R[(i + 1) % R.length], p = fp.outer[i], q = fp.outer[(i + 1) % R.length];
      if (edges[i] && edges[i].f && edges[i].kind !== 'party' && (b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) > 0) W.push(a[0], a[1], b[0], b[1], fp.base, fp.base + h);
    });
  }
  if (!W.length) return null;
  const o = new THREE.Object3D(); o.name = 'miami-hiding-walls'; o.visible = false; o.userData.occluders = new Float32Array(W);
  return o;
}
function finish(buf, mats, name, cast, parts = false) {
  if (!buf.n) return null;
  const m = buf.build(mats, name);
  if (!m) return null;
  m.castShadow = cast;
  localizeMeshOrigin(m);
  m.updateMatrix();
  if (parts) m.drawParts = meshParts(m.geometry, { size: 30 }); // drawn by what of it is in sight
  releaseStaticGeometry(m);
  return m;
}
const boxDist = (bb, x, y, z) => { const dx = Math.max(bb.minX - x, 0, x - bb.maxX), dz = Math.max(bb.minZ - z, 0, z - bb.maxZ); return Math.hypot(dx, dz, Math.max(0, y - 60) * 0.5); };
