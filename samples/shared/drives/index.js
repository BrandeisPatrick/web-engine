// Private preview only. A city's own world, car, shell and map are still in
// charge. There is no per-city bundle or second city renderer here.
import { DEFAULT_SUN, TextureSets } from '@vibe/engine/render';
import { injectStyle } from '@vibe/engine/ui';
import { FLEET_CARS, drivable } from '../fleet.js';
import { AREA } from '../travel/area.js';
import { cities, drives, highway, exit, inbound, driveLink, highwayLink, highwayCarNote, link } from './catalog.js';
import { road, driveBox, guidance, distance } from './road.js';
import { decorate, riverViews } from './scenery.js';
import { connect } from './overview.js';
import { highwayPanel } from './interstate.js';

const links = import.meta.glob('./approaches/*.json', { import: 'default' });

function timeAt(hour, model) {
  const sun = { ...DEFAULT_SUN, ...model };
  const arc = degrees => (sun.set - sun.rise) * Math.asin(degrees / sun.maxElevation) / Math.PI;
  return { Sunrise: sun.rise + arc(5), Sunset: sun.set - arc(2), 'Late sun': sun.set - arc(8),
    Morning: 'morning', Dusk: 'dusk', Night: 'night', Evening: sun.set + 8 / sun.nightRate }[hour];
}

// Once a highway has delivered a city, the city occupies its frame. A second
// trip replaces that host, so frames never nest and the old city can unload.
function go(url) {
  if (window.parent !== window && window.frameElement?.id === 'arrival') window.parent.location.assign(url);
  else location.assign(url);
}

function selectedCar(game) {
  // A phone can still be fetching the chosen car when the driver launches.
  const id = game.shell.settings.get('car');
  return game.cars.some(c => c.id === id) ? id : game.player.def.id;
}

function destinations(city, local, offset) {
  const point = ({ x, z, h }) => ({ p: [x - offset.x, z - offset.z], h });
  const places = local.map(d => ({ id: d.id, name: d.name, drive: d, ...point(d.start) }));
  for (const c of cities) if (c !== city) {
    const trip = highway(city.id, c.id);
    places.push({ id: 'exit-' + c.id, name: 'I-' + trip.number + ' · ' + c.name, trip, ...point(exit(city.id, c.id)) });
  }
  return places;
}

function card(game) {
  const { shell, drives: run } = game;
  // Some city HUDs already expose the engine counter with ?profile.
  if (game.params.has('profile') && !game.hud.fps && game.hud.minimap) {
    const rate = game.hud.fps = document.createElement('span');
    rate.style.cssText = 'position:absolute;left:6px;top:6px;font:600 12px monospace;color:white;background:#10232ed9;padding:4px 6px;border-radius:6px';
    game.hud.minimap.panel.el.append(rate);
    let next = 0;
    game.engine.addSystem({ update() {
      if (game.engine.time < next) return;
      rate.textContent = Math.round(game.engine.profiler.frame.fps) + ' fps';
      next = game.engine.time + .5;
    } }, 'drive-rate');
  }
  injectStyle('road-trip', `
    .trip-exit{position:fixed;z-index:14;left:50%;top:max(12vh,env(safe-area-inset-top));transform:translateX(-50%);
      font:650 15px system-ui,sans-serif;cursor:pointer;color:white;background:#075c49f5;padding:9px 17px 11px;
      border:2px solid #faf9e7;border-radius:9px;box-shadow:0 3px 14px #0004;white-space:pre;touch-action:manipulation}
    body.ui-shell-carded .trip-exit,.trip-exit[hidden]{display:none}
    .trip-row{display:flex;align-items:center;gap:9px;margin:10px 0 4px;font:600 13px system-ui}
    .trip-row select{flex:1;min-width:0;max-width:100%;height:38px;border:1px solid #90ceff4a;
      border-radius:10px;background:#1c2d3a;color:white;font:inherit;padding:0 8px;cursor:pointer}
    .trip-row a{padding:10px 0;color:#ffcd8a;text-decoration:none;white-space:nowrap}
    .trip-row a:hover{text-decoration:underline}
    .trip-row select:focus-visible,.trip-row a:focus-visible{outline:2px solid white}
    .cmap .metro-stop[data-trip]{color:#ffcd8a}
    .cmap .metro-stop[data-trip="road"]{color:#7fe6d6}
    .cmap .metro-stop[data-trip="road"]::before{border-radius:2px;border-color:currentColor}
    .cmap .metro-stop[data-trip="visit"]{height:auto;min-height:42px;padding:6px 10px;color:#c7f2ea}
    .cmap .metro-stop[data-trip="visit"]::before{border-color:#7fe6d6;flex:none}
    .cmap .trip-car-note{display:block;font-size:11px;color:#ffcd8a;white-space:normal}
    @media(max-height:450px){.trip-row{margin:2px 0}.trip-row select{height:33px}}
  `);
  const back = [...shell.root.querySelectorAll('.ui-shell-back')];
  for (const a of back) {
    a.textContent = 'Road trips';
    if (window.frameElement?.id === 'arrival') a.target = '_parent';
  }
  const row = document.createElement('div'), select = document.createElement('select'), all = document.createElement('a');
  row.className = 'trip-row';
  select.setAttribute('aria-label', 'Drive');
  select.add(new Option('Free drive', ''));
  for (const p of run.places) {
    select.add(new Option(p.drive ? p.name + ' · ' + distance(p.drive.length) : 'Highway to ' + p.trip.to.name, p.id));
  }
  select.value = run.active?.id || '';
  all.textContent = 'All drives';
  shell.settings.on('car', car => {
    all.href = link('dev/drives', { city: run.city.id, car });
    for (const a of back) a.href = all.href;
    const note = highwayCarNote(car);
    for (const [i, p] of run.places.entries()) if (p.trip) {
      select.options[i + 1].text = 'Highway to ' + p.trip.to.name + (note ? ' · ' + note : '');
    }
  });
  if (window.frameElement?.id === 'arrival') all.target = '_parent';
  select.onchange = () => {
    if (select.value) run.launch(run.places.find(p => p.id === select.value));
    else go(link(run.city.page, { drives: 1, car: selectedCar(game) }));
  };
  row.append(select, all);
  shell.startSide().querySelector('.ui-shell-rows').prepend(row);
  // In free driving these exits work without opening either menu.
  const button = document.createElement('button');
  button.className = 'trip-exit'; button.hidden = true;
  document.body.append(button);
  const keyboard = matchMedia('(pointer:fine)').matches;
  let nearby, carNote;
  run.offer = place => {
    const note = place && run.carNote();
    if (place === nearby && note === carNote) return;
    nearby = place; carNote = note;
    button.hidden = !place;
    if (place) button.textContent = 'Take ' + place.name + (keyboard ? '   [E]' : '') + (note ? '\n' + note : '');
  };
  button.onclick = () => { if (nearby && shell.state === 'playing') run.launch(nearby); };
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyE' && !e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey) button.click();
  });
}

function session(game, city, local, active, entry) {
  let refresh = -1, note = '', leaving = false;
  const spawn = active?.start || entry;
  let justArrived = !!entry;
  return {
    city, active,
    carNote() { return highwayCarNote(selectedCar(game)); },
    mountHighways(root, choose) { return highwayPanel(root, this, choose); },
    spawn: spawn && { x: spawn.x, z: spawn.z, heading: spawn.h, name: active?.name || city.name },
    box: active && driveBox(active.points),
    launch(p) {
      if (leaving) return;
      leaving = true;
      const car = selectedCar(game);
      go(p.drive ? driveLink(p.drive, car) : highwayLink(p.trip, car, p.onward, active));
    },
    attach(world) {
      world.starts = world.starts.map(old => {
        const place = inbound(city, old, world.offset);
        if (place !== old && !game.area?.resume && !game.back &&
            Math.hypot(game.start.x - old.p[0], game.start.z - old.p[1]) < 3) {
          game.start = { x: place.p[0], z: place.p[1], h: place.h };
        }
        return place;
      });
      this.places = destinations(city, local, world.offset);
      // One gate on the city map, multiple choices at the far end. Routing
      // still follows the current city's street graph as far as the gate.
      this.visits = this.places.filter(p => p.trip).flatMap(p =>
        drives.filter(d => d.city === p.trip.to).map(d => ({
          ...p, id: 'visit-' + d.id, name: d.city.name + ' · ' + d.name, onward: d,
        })));
      if (!active) return;
      this.line = road(active.points, world.offset);
      this.guide = guidance(this.line);
      if (this.trees) this.trees = this.trees.map(([x, z, s]) => [x - world.offset.x, z - world.offset.z, s]);
      this.following = true;
    },
    update(mini) {
      if (!this.following) {
        if (game.engine.time < refresh) return '';
        refresh = game.engine.time + .25;
        const p = game.player.vc.position;
        const nearby = this.places.find(dest => dest.trip && Math.hypot(p.x - dest.p[0], p.z - dest.p[1]) < 76);
        if (!nearby) justArrived = false;
        this.offer?.(justArrived ? undefined : nearby);
        return '';
      }
      if (game.engine.time >= refresh) {
        refresh = game.engine.time + .25;
        const step = this.guide.step(game.player.vc.position);
        this.path = step.path;
        mini.map.setRoute(step.finished ? null : step.path);
        note = active.name + ' · ' + step.hint;
        if (step.finished) {
          this.following = false;
          game.hud.flash.show(active.name.toUpperCase() + ' · COMPLETE');
          note = '';
        }
      }
      return note;
    },
  };
}

export function preview(city) {
  const here = cities.find(c => c.page === city.name);
  if (!here) return city;
  const local = drives.filter(d => d.city === here);
  const args = new URLSearchParams(location.search), match = local.find(d => d.id === args.get('drive'));
  const incoming = highway(here.id, args.get('arrival'));
  const requested = args.get('car');
  let extra = [];
  return {
    ...city, roadTrips: true,
    quality: { ...city.quality, storageKey: 'vibe.quality.trips.' + here.id },
    // On the way in, leave room for the last section of highway.
    map: incoming && city.map.area ? { ...city.map, area: { ...city.map.area, ...AREA.small } } : city.map,
    cars(options) {
      const base = typeof city.cars === 'function' ? city.cars(options) : city.cars;
      // Load just the incoming model if it isn't already in the local
      // roster. Give a single-car phone start card a second choice too.
      const add = base.length === 1 && !match && (!requested || requested === base[0].id) ? 'saloon' : requested;
      extra = FLEET_CARS.filter(c => c.id === add && !base.some(b => b.id === c.id));
      return [...base, ...extra.map(drivable)];
    },
    models(game) {
      return [...new Set([...city.models(game), ...extra.map(c => c.type)])];
    },
    traffic(game) {
      const options = city.traffic?.(game);
      // Brooklyn Bridge Boulevard meets the ramp more than 20 m above
      // sea level. Keeping the surface heights connects the traffic lanes.
      if (here.id !== 'nyc') return options;
      return { ...options, area: { ...options?.area, terrainHeights: true } };
    },
    async world(game) {
      if (game.cars.some(c => c.id === requested)) game.shell.settings.set('car', requested);
      else if (!game.cars.some(c => c.id === game.shell.settings.get('car'))) {
        game.shell.settings.set('car', city.car || game.cars[0].id);
      }
      const continuing = game.area?.resume || game.back || history.state?.atlantaDrive;
      const active = !continuing && match || null;
      const entry = !continuing && incoming && exit(here.id, incoming.to.id);
      const run = game.drives = session(game, here, local, active, entry);
      if (run.spawn) game.params.set('start', ''); // take precedence over a previously saved start
      if (active) { game.clock.running = false; game.params.delete('to'); }
      if (game.area) run.links = links['./approaches/' + here.id + '.json']?.();
      // Leave space at the narrow Venetian Way bridge approaches.
      if (active?.id === 'mia-islands' && game.S.world.traffic?.street) {
        const density = game.S.world.traffic;
        game.S.world.traffic = { freeway: Math.min(2, density.freeway), street: Math.min(1.4, density.street) };
      }
      if (game.Q.tier === 'mobile') {
        // Spend the mobile budget on nearby street detail. These drives
        // look down dense corridors for several kilometres at a time.
        const w = game.S.world;
        w.streamRadius = Math.min(285, w.streamRadius);
        w.streamSpawn = Math.min(255, w.streamSpawn ?? 300);
        w.heightReach = Math.min(w.heightReach || 4, 2.5);
        w.buildingLod = Math.min(w.buildingLod ?? 240, 155);
        w.detailFloors = Math.min(w.detailFloors ?? 4, 4);
        w.buildingCell = 230;
        if (w.trafficHd) w.trafficHd = { ...w.trafficHd, midCount: 3, midRadius: 22, parked: false };
        w.farCull = { ...w.farCull, rails: 480, structures: 510, edges: 760, lenses: 330, decals: 150 };
      }
      const look = await city.world(game);
      // A second renderer is driving the highway while this city is loading.
      if (window.frameElement?.id === 'arrival') {
        look.vegetation = { ...look.vegetation, asyncImpostors: true };
        if (look.roads?.relief) look.roads = { ...look.roads, relief: 'async' };
        if (TextureSets.options.synth === true) TextureSets.configure({ synth: 'async' });
      }
      if (active?.id === 'nyc-hudson') look.vegetation = riverViews(game, active, look.vegetation);
      if (game.Q.tier === 'mobile' && here.id === 'nyc') {
        // From the bridges and the waterfront, several districts fit in
        // a single view. Switch to the city's far silhouettes sooner.
        // Along the river most of the shadow geometry is in the park.
        const w = game.S.world;
        w.reach = active?.id === 'nyc-hudson' ? .52 : .68;
        w.heightReach = 1.3;
        w.buildingLod = 110;
        w.detailFloors = 2;
        look.buildings = { ...look.buildings, tileSize: 320, cellSize: 160 };
        look.streaming = { ...look.streaming, maxReach: 235, openRadius: 170, shellCell: 40 };
      } else if (game.Q.tier === 'mobile' && active?.id === 'chi-el') {
        game.S.world.reach = .68;
        game.S.world.heightReach = 1.7;
        game.S.world.buildingLod = 130;
        game.S.world.detailFloors = 3;
      }
      if (active?.id === 'nyc-bridges') {
        // Adams and Tillary are both divided. The signal points are on
        // the approaches, too far from the other road for Props to find
        // the crossing. Anchor the light at the turn so traffic reserves
        // both halves together instead of stopping across the median.
        const extend = look.extendMap;
        look.extendMap = map => {
          extend?.(map);
          const line = road(active.points), { x, z } = line.at(line.turns[0].s);
          const signals = map.signals ??= [];
          if (!signals.some(([a, b]) => Math.hypot(a - x, b - z) < 2)) signals.push([x, z]);
        };
      }
      if (active?.id === 'atl-peachtree') {
        // The world releases the placement lists before dress(). Retain
        // only the trees bordering this avenue, in its pre-shift frame.
        const extend = look.extendMap;
        look.extendMap = map => {
          extend?.(map);
          const line = road(active.points);
          run.trees = [];
          for (const [x, z] of map.trees) {
            const { s, away } = line.nearest({ x, z });
            if (away > 6 && away < 21) run.trees.push([x, z, s]);
          }
        };
      }
      if (run.spawn) look.spawn.at = { ...run.spawn };
      if (active) {
        game.time = String(timeAt(active.hour, look.atmosphere?.sun));
        game.params.set('time', game.time);
      }
      return look;
    },
    start(game) {
      const { spawn } = game.drives;
      if (game.drives.active?.id === 'atl-lightshow' || (!spawn && city.start)) return city.start(game);
      if (spawn) return { x: spawn.x - game.world.offset.x, z: spawn.z - game.world.offset.z, h: spawn.heading };
      const { position, headingRad } = game.world.getSpawn();
      return { x: position.x, z: position.z, h: headingRad };
    },
    rig: {
      ...city.rig,
      frameCar(rig, player) {
        city.rig?.frameCar?.(rig, player);
        if (match?.id === 'nyc-hudson') {
          rig.heightMin = 3.2; rig.heightMax = 3.95;
          rig.distMin = 8.6; rig.distMax = 9.8;
          rig.fovMin = 58; rig.fovMax = 68;
        }
        if (['atl-mountain', 'chi-el'].includes(match?.id)) {
          // Leave headroom above the canopy and the railway girders.
          rig.fovMin = Math.max(61, rig.fovMin);
          rig.fovMax = Math.max(68, rig.fovMax);
          rig.distMin = Math.max(7.6, rig.distMin);
          rig.distMax = Math.max(8.5, rig.distMax);
        }
      },
    },
    async dress(game) {
      const run = game.drives;
      run.attach(game.world);
      if (run.links) {
        connect(game.area.roads, await run.links, game.world.offset);
        delete run.links;
      }
      const dress = await city.dress(game);
      // Bound the flat landmark panels before bloom. A few pixels on
      // the glossy screens can otherwise wash out the entire avenue.
      // Leave textured facades, the night masks and street lights alone.
      game.landmarks?.group?.traverse(object => {
        const m = object.material;
        if (m?.name !== 'plain' || m.userData.tripFinish) return;
        m.userData.tripFinish = true;
        m.normalMap = null; // The four finishes on this tile are flat.
        const compile = m.onBeforeCompile, key = m.customProgramCacheKey();
        m.onBeforeCompile = (shader, renderer) => {
          compile.call(m, shader, renderer);
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
            'outgoingLight = clamp(outgoingLight, vec3(0.), vec3(3.));\n#include <opaque_fragment>');
        };
        m.customProgramCacheKey = () => key + '-road-trip';
        m.needsUpdate = true;
      });
      if (!run.active || run.active.id === 'atl-lightshow') return dress;
      const update = decorate(game, run);
      return { ...dress, update(dt) {
        dress.update?.(dt);
        update(game.player.vc.position, dt);
      } };
    },
    ready(game) {
      city.ready?.(game);
      card(game);
      const sub = game.shell.startCard.querySelector('.ui-shell-sub'), d = game.drives.active;
      if (sub && d) sub.textContent = d.name + ' · ' + d.hour + ' · ' + distance(d.length);
    },
  };
}
