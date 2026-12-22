// Atlanta's touch map, route changes and recovery at a grade separation.
// node test/browser/atlanta-city.mjs [--all]  (--all visits every destination)
import assert from 'node:assert/strict';
import { parseArgs, startVite, launchChrome, loadSample, resolvePage, watchErrors } from './playwright.config.mjs';

const args = parseArgs(), vite = await startVite(), browser = await launchChrome();

// The route graph can be intact even when the pickup hits a narrow barrier
// end or a roof protruding from below. Probe the full scene, including
// collision sectors away from the initial camera, at the recorded lane points.
function connectorClearance() {
  const g = window.__sample.game, w = g.world, car = g.player.vc.position;
  const points = [ // map x, z, least height of the road over the land (0: a floor on it; the city stands on
    // hills). Only what a phone builds round Downtown: the suites in Node check every freeway lane of the map
    ['southbound median', 579.55, -413.30, 0],
    ['curved median corner', 600.02, -385.75, 0],
    ['Dobbs inside barrier', 1084.98, 311.41, 3],
    ['Dobbs exit taper', 1087.70, 455.70, 3],
    ['southbound past the shop', 1104.76, 590.79, 6],
    ['Edgewood barrier end', 1094.29, 714.75, 3],
    ['northbound above the shop', 1125.55, 608.49, 6],
    ['northbound gantry', 1097.35, 743.35, 3],
  ];
  try {
    return points.map(([name, east, south, over]) => {
      const x = east - w.offset.x, z = south - w.offset.z;
      w.colliders.focus(x, z);
      const y = w.getGroundHeight(x, z), land = w.terrain ? w.terrain.heightAt(x, z) : 0; // (the topmost road)
      const boxes = w.colliders.query(x, z, 1.2);
      return { name, rise: y - land, level: over ? y - land > over : Math.abs(y - land) < 0.4, surface: w.surfaceAt(x, z, {}, y).tag,
        obstacles: boxes.filter(b => b.maxY > y + 0.2 && b.minY < y + 1.9).map(b => b.kind),
        roofs: boxes.filter(b => b.kind === 1).map(b => y - b.maxY) };
    });
  } finally {
    w.colliders.focus(car.x, car.z);
  }
}

// The car stands at a named start (null while a phone's page loads again).
function there(name) {
  const h = window.__sample, g = h && h.ready && h.game;
  if (!g || !g.player) return false;
  const car = g.player.vc, p = g.world.starts.find(s => s.name === name).p;
  return Math.hypot(car.position.x - p[0], car.position.z - p[1]) < 1 &&
    car.wheels.every(w => w.contact && w.tag === 'asphalt');
}

// The pickup's headlights used to illuminate the whole rear window of
// a car 15 m ahead. Check the cone in vehicle space so the test works
// on a grade, and exercise both renderers without changing the time.
function headlightCoverage() {
  const car = window.__sample.game.player, spot = car.headSpot, calls = [];
  car.clusterLamps({ setSpot: (...args) => calls.push(args) }, 0);
  const inverse = car.root.quaternion.clone().invert();
  const cone = (direction, height, inner, outer) => {
    const v = direction.normalize().applyQuaternion(inverse);
    const elevation = Math.atan2(v.y, -v.z);
    const amount = (y, d) => {
      const ray = Math.atan2(y - height, d);
      const t = Math.max(0, Math.min(1, (Math.cos(ray - elevation) - outer) / (inner - outer)));
      return t * t * (3 - 2 * t);
    };
    return { pavement: amount(0, 15), glass: amount(1.1, 15), forward: -v.z };
  };
  const direction = spot.target.position.clone().sub(spot.position);
  const mobile = cone(direction, 0.62, Math.cos(spot.angle * (1 - spot.penumbra)), Math.cos(spot.angle));
  const lamp = calls[0], desktop = cone(direction.fromArray(lamp, 9), 0.65, lamp[12], lamp[13]);
  return { mobile, desktop, count: calls.length };
}

try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const errors = watchErrors(page);
  page.setDefaultTimeout(60000);
  const traffic = args.all ? 'noworker=1' : 'notraffic=1';
  const query = `?clock=0&quality=mobile&touch=1&${traffic}&start=downtown&to=stone&route=city&surface=wet`;
  const session = await loadSample(page, vite.base + await resolvePage(vite, 'atlanta-drive') + query, errors);
  assert.equal(session.status, 'ready', session.note);
  const start=page.locator('.at-arrival-card.show');
  const play=start.locator('.ui-shell-btn');
  await play.waitFor({state:'visible'});
  assert.ok(await play.evaluate(b=>b===document.activeElement));
  assert.equal(await start.getByRole('radio').count(),4);
  assert.match(await start.locator('.ui-shell-sub').innerText(),/Downtown.*Stone Mountain/);
  const car=start.getByRole('radio',{checked:true});
  const selected=await car.getAttribute('data-car');
  assert.ok(await start.evaluate(c=>c.scrollHeight<=c.clientHeight && c.scrollWidth<=c.clientWidth));
  await play.tap();
  await page.waitForFunction(()=>{
    const {game:g,shell}=window.__sample;
    const center=g.player.root.position.clone().project(g.camera);
    return shell.state==='playing' && !document.body.classList.contains('at-title') && Math.abs(center.x)<.01;
  });
  assert.equal(await page.evaluate(()=>window.__sample.game.player.def.id),selected);
  assert.ok(await page.locator('.at-speed').isVisible());
  console.log('PASS  the start card uses the linked route and the selected car reaches the chase camera');
  const lamps = await page.evaluate(headlightCoverage);
  assert.equal(lamps.count, 3, 'one forward spot and two tail lamps');
  for (const tier of ['mobile', 'desktop']) {
    const beam = lamps[tier];
    assert.ok(beam.forward > 0 && beam.pavement > 0.7, tier + ' low beams reach the road');
    assert.equal(beam.glass, 0, tier + ' low beams wash out the rear window');
  }
  console.log('PASS  both headlight cones cover the road and fall below rear glass at 15 m');

  const graphics = await page.evaluate(() => {
    const g=window.__sample.game;
    const surface=g.dress.surface.uniforms.uAtlFilm;
    const menu=document.getElementById('ui-shell-pavement');
    const levels=[[menu.value,surface.value,g.shell.settings.get('pavement')]];
    for (const value of ['damp','dry','wet','damp']) {
      menu.value=value;
      menu.dispatchEvent(new Event('change',{bubbles:true}));
      levels.push([menu.value,surface.value,g.shell.settings.get('pavement')]);
    }
    const {probe}=g.dress.reflection;
    const set=g.world.mat.facadeSet;
    const glass=[set.facade,set.windows,set.relief].filter(Boolean);
    const plants=g.world.group.getObjectByName('veg-stone-slope');
    return {levels, shared:glass.length>=2 && glass.every(m=>m.userData.atlBlock && m.userData.atlGlass),
      buildings:probe.items[0].mesh.count, trees:probe.items[1]?.mesh.geometry.instanceCount,
      hillside:plants?.geometry.instanceCount, gear:document.querySelector('.at-ratio .gear')?.textContent,
      exposure:g.engine.renderer.getContext().getError()};
  });
  assert.deepEqual(graphics.levels,[['wet',1,'damp'],['damp',.82,'damp'],['dry',0,'dry'],['wet',1,'wet'],['damp',.82,'damp']]);
  assert.ok(graphics.buildings>0 && graphics.trees>0 && graphics.hillside>0);
  assert.equal(graphics.shared,true,'all visible building materials use the street grid for glass');
  assert.equal(graphics.exposure,0);
  assert.match(graphics.gear,/^D[1-9]$/);
  console.log('PASS  reflected city and trees, hillside, gear display and all three surfaces on a touch screen');
  const fleet = await page.evaluate(() => {
    const g=window.__sample.game;
    const t=g.world.traffic, sheet=g.dress.reflection.trafficPlates?.image;
    if (!t || !sheet) return null;
    const surfaces=[t.materialHD,t.glassHD,t.parkedMatHD,t.parkedGlassHD];
    const drawn=new Set(), ctx=sheet.getContext('2d');
    const width=sheet.width/4, height=sheet.height/8;
    for(let y=0;y<8;y++) for(let x=0;x<4;x++) {
      const rgba=ctx.getImageData(x*width,y*height,width,height).data;
      drawn.add(rgba.reduce((hash,v)=>Math.imul(hash^v,16777619),2166136261));
    }
    const pools=t.pools?.material;
    return [sheet.width,sheet.height,drawn.size,surfaces.filter(m=>m?.userData.atlTraffic).length,
      pools?.userData.atlDipped, Object.values(pools?.uniforms||{}).some(u=>u.value?.isTexture)];
  });
  assert.deepEqual(fleet, args.all ? [256,256,32,4,true,false] : null);
  console.log('PASS  moving and parked cars share one plate sheet and dipped beams use no new textures');

  // The whole map in the phone tier: a phone builds the area round the car, so its freeways end at that area's edge and a
  // start past it loads the page again.
  const whole = await browser.newPage({ viewport: { width: 844, height: 390 } });
  whole.setDefaultTimeout(60000);
  const wide = watchErrors(whole);
  const loaded = await loadSample(whole, vite.base + await resolvePage(vite, 'atlanta-drive') + `?clock=0&quality=mobile&touch=1&autostart=1&${traffic}&start=downtown`, wide);
  assert.equal(loaded.status, 'ready', loaded.note);

  // The old northern barriers snapped to both carriageways of the
  // Northeast Expressway and cut through traffic at the downtown seam.
  const blocked = await page.evaluate(() => {
    const w = window.__sample.game.world;
    return w.edges.closures.filter(c => c.road === 'Northeast Expressway' && c.by === 'designed');
  });
  assert.deepEqual(blocked, [], 'Freeway closures inside the I-85 connection at 17th Street');
  console.log('PASS  the I-85 connection at 17th Street stays open in both directions');
  for (const p of await page.evaluate(connectorClearance)) {
    assert.ok(p.level, `${p.name} road level: ${p.rise.toFixed(2)} m over the land`);
    assert.equal(p.surface, 'asphalt', p.name);
    assert.deepEqual(p.obstacles, [], p.name + ' lane obstruction');
    // The 1.6 m deck and at least 0.5 m of clear space fit over the roof.
    if (p.name === 'northbound above the shop') assert.ok(p.roofs.every(r => r >= 2.1), 'no roof into the deck: ' + p.roofs);
  }
  console.log('PASS  Connector median, bridge ends, workshop roof and gantry clear the traffic lanes');
  if (args.all) {
    const graph = await whole.evaluate(() => {
      const lanes = window.__sample.game.world.traffic._sim.lanes;
      const onFreeway = l => l.edge?.st.base === 'motorway' && !l.edge.st.link && !l.off;
      const main = lanes.filter(onFreeway);
      const backwards = [], parallel = [];
      let joins = 0;
      for (const c of lanes) {
        if (!c.conn) continue;
        const a = lanes[c.src], b = lanes[c.dst];
        if (!onFreeway(a) || !onFreeway(b)) continue;
        joins++;
        const dx = a.x.at(-1) - a.x.at(-2), dz = a.z.at(-1) - a.z.at(-2);
        for (let i = 1; i < c.x.length; i++) {
          if ((c.x[i] - c.x[i-1]) * dx + (c.z[i] - c.z[i-1]) * dz <= 0) backwards.push([c.id, i]);
        }
        // A pair of continuous carriageways with the same lane count
        // should never require a car to wait for a parallel lane.
        if (c.node.ends.length === 2 && a.n === b.n && c.turn === 'S' && a.edge.st.oneway && b.edge.st.oneway) {
          for (const z of c.lz) if (z.lane.edge === a.edge || z.lane.edge === b.edge) parallel.push([c.id, z.lane.id]);
        }
      }
      return { count: main.length, dead: main.filter(l => !l.outs.length).map(l => [l.edge.name, l.id]), joins, backwards, parallel };
    });
    assert.ok(graph.count > 0);
    assert.deepEqual(graph.dead, [], 'Freeway traffic must continue or have an exit to city streets');
    console.log('PASS  all', graph.count, 'mainline freeway lanes have an onward connection');
    assert.ok(graph.joins > 0);
    assert.deepEqual(graph.backwards, [], 'A through path doubled back at a freeway bend');
    assert.deepEqual(graph.parallel, [], 'A through path crossed a parallel freeway lane');
    console.log('PASS  all', graph.joins, 'through paths move forward and keep parallel lanes separate');
  }

  const map = page.locator('.cmap'), select = map.locator('select');
  const open = async () => {
    await page.locator('.cmap-btn').tap();
    await select.waitFor({ state: 'visible' });
  };
  const apply = async (name) => {
    await map.getByRole('button', { name, exact: true }).tap();
    await map.waitFor({ state: 'hidden' });
  };
  const route = () => page.evaluate(() => window.__sample.game.hud.minimap.map.route);
  await page.waitForFunction(() => window.__sample.game.hud.minimap.map.route?.length > 3);
  const linked = await route();
  await open();
  assert.equal(await select.locator('option:checked').textContent(), 'Stone Mountain');
  assert.equal(await map.getByRole('button', { name: 'City streets' }).getAttribute('aria-pressed'), 'true');
  await apply('End route');
  assert.equal(await route(), null);
  console.log('PASS  launch and cancel Downtown to Stone Mountain on city streets from a link');
  await open();
  const names = await select.locator('option').allTextContents();
  assert.equal(new Set(names).size, 32);
  await select.selectOption({ label: 'Stone Mountain' });
  await map.getByRole('button', { name: 'Fastest' }).tap();
  await apply('Route');
  const express = await route();
  assert.ok(express.length > 3);
  await open();
  await map.getByRole('button', { name: 'City streets' }).tap();
  await apply('Update');
  const local = await route();
  assert.ok(local.length > 3);
  assert.notDeepEqual(local, express);
  // A standing car can settle slightly between the two runs.
  assert.deepEqual(linked.slice(1), local.slice(1));
  await open();
  await apply('End route');
  assert.equal(await route(), null);
  console.log('PASS  add, change and cancel a route to Stone Mountain');

  // On a phone a start past the area it built loads the page again round the new place, then shows the start card.
  for (const name of ['Stone Mountain', 'Downtown']) {
    await open();
    await select.selectOption({ label: name });
    await map.getByRole('button', { name: 'Start here', exact: true }).tap();
    await page.waitForFunction(there, name);
    const card = page.locator('.at-arrival-card.show');
    await card.waitFor({ state: 'visible' });
    assert.ok((await card.innerText()).includes(name), 'the start card names ' + name);
    await card.locator('.ui-shell-btn').tap();
    await page.waitForFunction(() => window.__sample.shell.state === 'playing' && !document.body.classList.contains('at-title'));
    console.log('PASS  a phone starts at', name, 'in a new area');
  }

  // With the whole map the car jumps in place. A second visit can expose duplicate meshes left behind.
  const stops = args.all ? [...names, 'Emory Drive', 'Downtown', 'Emory University'] :
    ['Emory Drive', 'Emory University', 'Stone Mountain', 'Buford Highway', 'Sandy Springs', 'Downtown'];
  const wideMap = whole.locator('.cmap');
  await whole.evaluate(() => { window.__samePage = true; });
  for (const [index, name] of stops.entries()) {
    await whole.locator('.cmap-btn').click();
    await wideMap.locator('select').selectOption({ label: name });
    await wideMap.getByRole('button', { name: 'Start here', exact: true }).click();
    await wideMap.waitFor({ state: 'hidden' });
    await whole.waitForFunction(there, name);
    const lost = await whole.evaluate(() => {
      const w = window.__sample.game.world;
      const active = new Set(), unowned = [];
      for (const t of w.streamer.tiles) {
        if (!t.level) {
          if (t.mesh || t.near || t.objs?.length) unowned.push(t.key);
          continue;
        }
        if (t.mesh) active.add(t.mesh);
        for (const object of t.objs || []) active.add(object);
      }
      for (const o of w.group.children) {
        if ((o.userData.streamed || o.userData.tile) && !active.has(o)) unowned.push(o.name);
      }
      return window.__samePage ? unowned : ['the page loaded again'];
    });
    assert.deepEqual(lost, [], 'Streamed objects without an active tile at ' + name);
    if (index < names.length) console.log('PASS  four wheels on asphalt at', name);
    else console.log('PASS  returned without leftover geometry at', name);
  }

  // Far pavement behind the camera must also have finished its first
  // upload. A turn should not have to send a whole district at once.
  await whole.waitForFunction(() => window.__sample.game.world._streamIdle > 0.4);
  const roads = await whole.evaluate(() => {
    const w = window.__sample.game.world;
    return [...w.roadLayer.tiles.values()].filter(t => t.mesh).map(t => {
      const g = t.mesh.geometry;
      return { key: t.key, retained: [g.index, ...Object.values(g.attributes)].some(a => a.array.byteLength) };
    });
  });
  assert.ok(roads.length);
  assert.deepEqual(roads.filter(t => t.retained), []);
  console.log('PASS  road geometry uploaded on both sides of the camera');

  // The first two probes are 6.2 m apart vertically. At the third, the outer lane
  // is nearer the centreline of the ramp overhead than the centre of the freeway.
  const samples = await whole.evaluate(async () => {
    const h = window.__sample, { game: g, engine: e } = h, w = g.world, o = w.offset;
    e.stop();
    const x = 1034 - o.x, z = 46 - o.z;
    await w.streamer.prewarm({ x, z, y: 3, h: 3 }, { radius: 430 });
    const probe = () => {
      for (let i = 0; i < 18; i++) e.tick(1 / 30);
      const car = g.player.vc;
      return { street: g.street[0], y: car.position.y, paved: car.wheels.every(w => w.contact && w.tag === 'asphalt') };
    };
    const result = [];
    // the road on top there, and the freeway under it (4 m down: under the bridge's deck)
    const over = (px, pz) => w.getGroundHeight(px, pz), under = (px, pz) => w.getGroundHeight(px, pz, over(px, pz) - 4);
    const ex = 1047.08 - o.x, ez = 44.88 - o.z;
    for (const [px, pz, level, heading, top] of [[x, z, under(x, z), 0.535], [x, z, over(x, z), 2.02, true], [ex, ez, under(ex, ez), 0.535]]) {
      g.placeCar(px, pz, heading, level);
      g.rig.snap();
      await h.settle();
      const before = probe();
      g.resetCar();
      result.push({ level, top, gap: over(px, pz) - under(px, pz), pair: [before, probe()] });
    }
    return result;
  });
  for (const { level, top, gap, pair } of samples) {
    assert.ok(gap > 5, 'a road over the freeway: ' + gap);
    for (const s of pair) {
      assert.match(s.street, top ? /^Andrew Young International Boulevard/ : /^Downtown Connector/);
      assert.ok(s.paved && Math.abs(s.y - level) < 0.4, JSON.stringify(s));
    }
  }
  assert.deepEqual([...errors, ...wide], []);
  console.log('PASS  Downtown Connector and Andrew Young Boulevard retain their street and elevation after recovery');
  await page.close();
  await whole.close();
} finally {
  await browser.close();
  await vite.close();
}
