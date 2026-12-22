// Keep every street available for routing, but limit the 3D scene on phones,
// most on iOS and after an interrupted launch (mobile.js: atl.area). A checkpoint uses the original map frame.
import { roadStyle } from '@vibe/engine/world';

export function recoveryDrive(game, saved = history.state?.atlantaDrive) {
  const age = saved ? Date.now() - saved.at : Infinity;
  const resume = saved && saved.url === location.href && age >= 0 && age < 120000 &&
    [saved.x, saved.z, saved.heading, saved.y, saved.hours].every(Number.isFinite) ? saved : null;
  let minX, minZ, maxX, maxZ;
  const outside = (x, z) => x < minX || z < minZ || x > maxX || z > maxZ;
  let moving = false;
  if (resume) {
    game.time = String(resume.hours);
    game.params.set('time', game.time);
    if (resume.surface) game.params.set('surface', resume.surface);
    if (resume.start) game.params.set('start', resume.start);
    else game.params.delete('start');
    game.params.delete('to');
    if (resume.to) game.params.set('to', resume.to);
    if (resume.city) game.params.set('route', 'city');
    else game.params.delete('route');
  }

  function move(x, z, heading, y, to, city, start) {
    if (moving) return;
    const { world, shell } = game;
    const drive = { at: Date.now(), url: location.href, x: x + world.offset.x, z: z + world.offset.z,
      heading, y, hours: world.atmo.hours, to, city, start, small: (game.S.atl.area?.reach ?? 0) <= 2100,
      surface: shell.rows.querySelector('#ui-shell-pavement')?.value };
    history.replaceState({ ...history.state, atlantaDrive: drive }, '');
    moving = true;
    // Let the old GPU resources go before allocating the next scene. Only
    // active driving or an explicit destination selection can transition.
    shell.pause('travel');
    location.reload();
  }

  return {
    resume,
    configure(map, at) {
      if (resume) Object.assign(at, { x: resume.x, z: resume.z, heading: resume.heading });
      const { x, z } = at, b = map.bounds;
      this.bounds = { minX: b.minX - x, maxX: b.maxX - x, minZ: b.minZ - z, maxZ: b.maxZ - z };
      // Keep every crossing in the overview, even far beyond the 3D scenery.
      // prepareMapData shifts and merges the local roads in place.
      this.roads = map.roads.map(r => ({ c: r.c, n: r.n, o: r.o, b: r.b, l: r.l,
        p: r.p.map(([a, b]) => [a - x, b - z]) }));
      // Leave room behind for a U-turn and put more of the budget ahead
      // of the car. A failed load gets a smaller region even on an iPad.
      // Downtown packs many more ways into one kilometre than the suburbs.
      // Budget those ways before the road solver allocates its working graph.
      const retry = game.S.atl.retry, area = game.S.atl.area || { reach: retry ? 1250 : 2100, crowd: 2600 };
      const ahead = retry ? 320 : 640;
      const cx = -Math.sin(at.heading) * ahead, cz = -Math.cos(at.heading) * ahead;
      const crowded = radius => {
        let count = 0;
        for (const r of map.roads) {
          if (r.p.some(p => Math.abs(p[0] - x - cx) < radius && Math.abs(p[1] - z - cz) < radius)) count++;
          if (count > area.crowd) return true;
        }
        return false;
      };
      let reach = area.reach;
      while (reach > 1500 && crowded(reach)) reach -= 200;
      const box = map.bounds = { minX: x + cx - reach, maxX: x + cx + reach,
        minZ: z + cz - reach, maxZ: z + cz + reach };
      const overlap = 440;
      minX = cx - reach + overlap; maxX = cx + reach - overlap;
      minZ = cz - reach + overlap; maxZ = cz + reach - overlap;
      const near = ([a, b]) => a >= box.minX && a <= box.maxX && b >= box.minZ && b <= box.maxZ;
      // Keep whole ways and rings, including long spans that cross the box
      // without either endpoint in it. Preserve junction indices and decks.
      const intersects = ({ p }) => p.some(near) || (p.some(v => v[0] >= box.minX) && p.some(v => v[0] <= box.maxX)
        && p.some(v => v[1] >= box.minZ) && p.some(v => v[1] <= box.maxZ));
      for (const k of ['rail', 'parks', 'parking', 'plazas', 'pads', 'water', 'buildings', 'roads']) {
        if (map[k]) map[k] = map[k].filter(intersects);
      }
      for (const k of ['trees', 'signals', 'lamps']) if (map[k]) map[k] = map[k].filter(near);
      return near;
    },
    minimap(data) {
      return { ...data, maxDim: 1536, bounds: this.bounds, roads: this.roads.map(r => r.p),
        roadClasses: this.roads.map(r => r.c), roadLanes: this.roads.map(r => roadStyle(r).lanes) };
    },
    jump(dest) {
      const [x, z] = dest.p;
      if (!outside(x, z)) return false;
      move(x, z, dest.h, 1e4, null, false, dest.id || dest.name.toLowerCase().replaceAll(' ', '-'));
      return true;
    },
    update(p, heading, target, city) {
      if (game.shell.state !== 'playing' || !outside(p.x, p.z)) return;
      const to = target && (target.id || target.name.toLowerCase().replaceAll(' ', '-'));
      move(p.x, p.z, heading, p.y, to, city);
    },
    ready() {
      if (!resume) return;
      const state = { ...history.state };
      delete state.atlantaDrive;
      history.replaceState(state, '');
      game.placeCar(0, 0, resume.heading, resume.y);
      game.rig.snap();
      game.shell.startButton.textContent = 'Continue';
    },
  };
}
