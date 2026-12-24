// Night NYC's bench views (window.__sample, through the city kit's harness): `avenue` (the hero view: crosstown, on the
// sidewalk edge, looking west down the street canyon into the afterglow), `square` (inside the bowtie looking at the
// densest wall of screens), `sidewalk` (by the storefronts, where the walk demo's third-person view stood behind its
// walker); with ?lookposes=1 also the close views where exposure and lamp pools show (picture review, not the perf
// bench) and `glow`, a street lamp head (feature-matrix's bloom rows). Over the rest of the map, seen from the road as
// the car's driver would: `fidi`, `soho`, `village`, `uptown`, `dumbo` (area.json's start places), `bridge` (on the
// Brooklyn Bridge, Manhattan ahead), `drive` (FDR Drive) and `park` (along Central Park). The car is out of every pose (hidden, its lights dark): the poses are the city's. Also what the captures
// hold still and the live frames move of this city's look, and its own knobs.
import { roadStyle } from '@vibe/engine/world';
import { updateSignage } from './signage.js';

export function nycBench(game) {
  const { world, params, physics } = game, D = game.dress, data = world.data;
  const { SQUARE, PLAZA, WEST, signs, steam, carShadows, facadeGrade, air, pinEnv, peds, lampPos, ground, wet } = D;
  const stands = (x, z, r, h) => physics.queryColliders(x, z, r, []).some((c) => c.maxY > world._groundAt(x, z) + h); // something over h m high there
  const clear = (x, z) => !stands(x, z, 1.2, 0.8);
  const XTOWN = (() => { // hero view: a crosstown street near the square with a long straight run to the west
    let best = null, bs = -Infinity;
    for (const r of data.roads) {
      if (!r || !r.p || r.n !== 'West 42nd Street' || r.b) continue; // (the one it picked of Midtown's; the larger map has longer blocks elsewhere)
      const st = roadStyle(r); if (st.minor) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 60) continue;
        let dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
        const al = dx * WEST.x + dz * WEST.z;
        if (Math.abs(al) < 0.93) continue;
        // stand at the east end, looking west
        const e = al > 0 ? a : b; if (al < 0) { dx = -dx; dz = -dz; }
        const d = Math.hypot(e[0] - SQUARE.x, e[1] - SQUARE.z);
        const sc = Math.min(L, 400) - Math.abs(d - 220) * 0.7; // a side street a block or two off the square: quieter, a long run west
        if (sc > bs) { bs = sc; best = { x: e[0] + dx * 12, z: e[1] + dz * 12, dx, dz, hw: st.hw, sw: st.sidewalk }; }
      }
    }
    return best || { x: SQUARE.x, z: SQUARE.z, dx: WEST.x, dz: WEST.z, hw: 5, sw: 2.7 };
  })();
  const SQ_VIEW = (() => { // in the square: the heading within 70 deg of the west with the most screen light
    let best = null, bs = -1;
    const screensL = signs.lights.filter((l) => l.kind === 'screen');
    for (let k = 0; k < 9; k++) {
      const px = SQUARE.x + (k % 3 - 1) * 30, pz = SQUARE.z + (Math.floor(k / 3) - 1) * 30;
      if (!clear(px, pz)) continue;
      for (let a = 0; a < 48; a++) {
        const h = (a / 48) * Math.PI * 2, dx = Math.sin(h), dz = Math.cos(h);
        if (dx * WEST.x + dz * WEST.z < 0.35) continue; // the glow must be in the frame
        let sc = 0, near = false;
        for (let t = 2; t < 14 && !near; t += 2) for (const side of [-0.45, 0, 0.45]) { const cx = px + (dx + side * dz) * t, cz = pz + (dz - side * dx) * t; if (stands(cx, cz, 0.5, 3)) near = true; }
        if (near) continue; // no wall filling the near frame
        for (const l of screensL) {
          const ox = l.sx - px, oz = l.sz - pz, d = Math.hypot(ox, oz);
          if (d < 30 || d > 230 || (ox * dx + oz * dz) / d < 0.85) continue;
          if (ox * l.nx + oz * l.nz > 0) continue;
          sc += l.k;
        }
        if (sc > bs) { bs = sc; best = { x: px, z: pz, dx, dz }; }
      }
    }
    return best || { x: SQUARE.x, z: SQUARE.z, dx: WEST.x, dz: WEST.z };
  })();
  const trees = (world.props && world.props.trees && world.props.trees.placements) || [];
  // no street tree on the view's line (the pose's camera stands 3.3 m out from the front, up to 5.6 m back from it, and
  // looks 10 m and more down the sidewalk): a crown there fills the frame
  const treeFree = (l) => !trees.some((t) => {
    const dx = t.x - l.sx - l.nx * 3.3, dz = t.z - l.sz - l.nz * 3.3, a = dx * WEST.x + dz * WEST.z;
    return a > -6 && a < 10 && Math.abs(dx * WEST.z - dz * WEST.x) < 2.5;
  });
  const SIDE = (() => { // an open shop front on a crosstown sidewalk near the Broadway plaza, the street running west
    let best = null, bd = Infinity;
    for (const l of signs.lights) {
      if (l.kind !== 'shop' || Math.abs(l.nx * WEST.x + l.nz * WEST.z) > 0.3 || !treeFree(l)) continue; // fronts that face across the street
      const d = Math.hypot(l.x - PLAZA.x, l.z - PLAZA.z); if (d < bd) { bd = d; best = l; }
    }
    return best || { sx: PLAZA.x, sz: PLAZA.z, nx: -WEST.z, nz: WEST.x };
  })();
  const at = (cam, x, y, z, tx, ty, tz) => { cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); };
  // a view down the road from one of the map's start places (area.json), 2.2 m over the lane, tilted up a little
  const down = (name) => (cam) => {
    const S = world.starts.find((s) => s.name === name), [x, z] = S.p, gy = world.getGroundHeight(x, z), dx = -Math.sin(S.h), dz = -Math.cos(S.h);
    at(cam, x, gy + 2.2, z, x + dx * 200, gy + 18, z + dz * 200);
    hide();
  };
  let posedAt = null; // the sidewalk pose's spot: the people are placed around it
  const hide = () => { game.hideCar(); posedAt = null; };
  const poses = {
    avenue(cam) {
      const A = XTOWN, rx = -A.dz, rz = A.dx, off = A.hw + Math.min(1.6, (A.sw || 2) * 0.55);
      // step along the street until nothing stands in the first 8 m of the view (no mailbox in the foreground)
      let back = 0;
      for (let k = 0; k < 16; k++) {
        let hit = false;
        for (let t = 0.5; t < 8 && !hit; t += 1) hit = stands(A.x + rx * off + A.dx * (t - back), A.z + rz * off + A.dz * (t - back), 0.9, 0.3);
        if (trees.some((T) => { const dx = T.x - A.x - rx * off + A.dx * back, dz = T.z - A.z - rz * off + A.dz * back, a = dx * A.dx + dz * A.dz; return a > 0 && a < 20 && Math.abs(dx * rx + dz * rz) < 3; })) hit = true; // nor a street tree's crown before the canyon
        if (!hit) break; back -= 4;
      }
      const ox = A.dx * -back, oz = A.dz * -back, gy = world.getGroundHeight(A.x + ox, A.z + oz);
      // tilted up a little: the sky slot and its glow
      at(cam, A.x + ox + rx * off, gy + 1.65, A.z + oz + rz * off, A.x + ox + A.dx * 300 + rx * off * 0.3, gy + 34, A.z + oz + A.dz * 300 + rz * off * 0.3);
      hide();
    },
    square(cam) {
      const V = SQ_VIEW, gy = world.getGroundHeight(V.x, V.z);
      at(cam, V.x, gy + 1.7, V.z, V.x + V.dx * 120, gy + 20, V.z + V.dz * 120);
      hide();
    },
    sidewalk(cam) { // on a crosstown sidewalk, the shop fronts on one side, the glow ahead
      hide();
      const l = SIDE, gy = world.getGroundHeight(l.sx, l.sz), nx = l.nx, nz = l.nz;
      const px = l.sx + nx * 2.4, pz = l.sz + nz * 2.4, back = cam.aspect < 1 ? 5.6 : 4.2;
      posedAt = { x: px, z: pz };
      at(cam, px - WEST.x * back + nx * 0.9, gy + 1.8, pz - WEST.z * back + nz * 0.9, px + WEST.x * 40 - nx * 2, gy + 4.5, pz + WEST.z * 40 - nz * 2);
    },
    fidi: down('Financial District'), soho: down('SoHo'), village: down('Washington Square'), uptown: down('Upper West Side'), dumbo: down('DUMBO'), drive: down('FDR Drive'), park: down('Museum Mile'),
    bridge(cam) { // on the Brooklyn Bridge's Manhattan-bound lanes, a third of the way over
      const o = world.offset, x = -620 - o.x, z = 5868 - o.z, gy = physics.getGroundHeight(x, z);
      at(cam, x, gy + 2.2, z, -1200 - o.x, gy + 60, 5262 - o.z);
      hide();
    },
    ...(params.has('lookposes') ? {
      road(cam) { // the middle of the crosstown carriageway, looking west down the street
        const A = XTOWN, gy = world.getGroundHeight(A.x, A.z);
        at(cam, A.x - A.dx * 6, gy + 1.6, A.z - A.dz * 6, A.x + A.dx * 200, gy + 9, A.z + A.dz * 200);
        hide();
      },
      kerb(cam) { // standing in the road by a street lamp, looking at the kerb and the pavement under it
        const A = XTOWN;
        let best = null, bd = Infinity;
        for (const h of lampPos) { const d = Math.hypot(h[0] - A.x, h[2] - A.z); if (d < bd && d > 20) { bd = d; best = h; } }
        const L = best || [A.x, 6, A.z];
        const t = (L[0] - A.x) * A.dx + (L[2] - A.z) * A.dz, cx = A.x + A.dx * (t - 7), cz = A.z + A.dz * (t - 7), gy = world.getGroundHeight(cx, cz);
        at(cam, cx + (L[0] - (A.x + A.dx * t)) * 0.3, gy + 1.7, cz + (L[2] - (A.z + A.dz * t)) * 0.3, L[0] + A.dx * 2, gy + 0.6, L[2] + A.dz * 2);
        hide();
      },
      glow(cam) { // the street lamp head nearest ahead of the sidewalk view (within 30 deg), from 12 m short of it at eye
        // height, the head in the upper half (more sky reads as a blue cast): a light over the bloom threshold whatever
        // the map (feature-matrix's bloom rows)
        poses.sidewalk(cam);
        const c = cam.position.clone(), f = c.clone().set(0, 0, -1).applyQuaternion(cam.quaternion);
        let L = null, bd = Infinity;
        for (const p of lampPos) {
          const dx = p[0] - c.x, dz = p[2] - c.z, d = Math.hypot(dx, dz);
          if (d < bd && dx * f.x + dz * f.z > d * 0.87 * Math.hypot(f.x, f.z)) { bd = d; L = p; }
        }
        hide();
        if (!L) return;
        const x = L[0] - ((L[0] - c.x) / bd) * 12, z = L[2] - ((L[2] - c.z) / bd) * 12, y = world.getGroundHeight(x, z) + 1.7;
        at(cam, x, y, z, L[0], (L[1] + y) / 2, L[2]);
      },
      shop(cam) { // square on to an open shop front, 6 m out
        const l = SIDE, gy = world.getGroundHeight(l.sx, l.sz);
        at(cam, l.sx + l.nx * 6, gy + 1.65, l.sz + l.nz * 6, l.sx, gy + 2.6, l.sz);
        hide();
      },
      shutter(cam) { // square on to the closed roller shutter nearest the sidewalk pose, 5 m out
        let b = null, bd = Infinity;
        for (const c of (ground && ground.closed) || []) { const d = Math.hypot(c.p[0] - SIDE.sx, c.p[2] - SIDE.sz); if (d < bd) { bd = d; b = c; } }
        if (!b) return;
        const x = b.p[0] + b.n[0] * 5, z = b.p[2] + b.n[2] * 5, gy = world.getGroundHeight(x, z);
        at(cam, x, gy + 1.65, z, b.p[0], b.p[1], b.p[2]);
        hide();
      },
      facade(cam) { // from one sidewalk across the street at the facades opposite (the darkest walls)
        const A = XTOWN, rx = -A.dz, rz = A.dx, off = A.hw + Math.min(1.6, (A.sw || 2) * 0.55);
        const x = A.x + A.dx * 30 + rx * off, z = A.z + A.dz * 30 + rz * off, gy = world.getGroundHeight(x, z);
        at(cam, x, gy + 1.65, z, x - rx * 30 + A.dx * 12, gy + 9, z - rz * 30 + A.dz * 12);
        hide();
      },
    } : {}),
  };
  // signage, steam and people only move in live frames, never in captures. steamAcc: the steam's spawn accumulators
  // as after() left them (after() is not idempotent: its pre-roll moves them)
  let liveT = 0, steamAcc = null;
  const still = (cam) => { facadeGrade.update(cam, true); air.update(cam); if (carShadows) carShadows.update(cam.position); };
  return {
    poses,
    after(cam) {
      if (carShadows) carShadows.update(cam.position);
      updateSignage(signs, 12.5);
      facadeGrade.update(cam, true); air.update(cam);
      pinEnv();
      steamAcc = steam.vents.map((v) => v.acc);
      steam.preroll(4, cam);
      if (peds) peds.scatter(cam.position.x, cam.position.z, 4711);
      if (posedAt && peds) peds.update(0, posedAt.x, posedAt.z);
    },
    live: {
      begin() { liveT = 12.5; },
      frame(dt) {
        const cam = game.camera;
        liveT += dt;
        updateSignage(signs, liveT);
        facadeGrade.update(cam); air.update(cam);
        steam.update(dt, cam);
        if (carShadows) carShadows.update(cam.position);
        pinEnv();
      },
      end(reshow) {
        updateSignage(signs, 12.5);
        reshow();
        still(game.camera);
        if (steamAcc) steam.vents.forEach((v, i) => { v.acc = steamAcc[i]; });
        steam.preroll(4, game.camera); // the same pre-roll as after()'s (seeded, from the same accumulators)
      },
    },
    settings: {
      'lights.signs': { get: () => !!(game.lights && game.lights.signsOn), set: (v) => { if (game.lights) game.lights.signsOn = !!v; } },
      'lights.cars': { get: () => !!(game.lights && game.lights.carsOn), set: (v) => { if (game.lights) game.lights.carsOn = !!v; } },
      'wet': { get: () => wet.uniforms.uWet.value, set: (v) => { wet.uniforms.uWet.value = +v; } },
      'steam': { get: () => (steam.mesh ? steam.mesh.visible !== false : false), set: (v) => { if (steam.mesh) steam.mesh.visible = !!v; } },
    },
  };
}
