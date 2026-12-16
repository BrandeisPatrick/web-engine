// frame cost (GPU-synchronised bench) of a city's bench poses and the pilot's shops view at the city's own
// hour, noon and night, alternating rounds. usage: node tools/checks/hour-cost.mjs <city> <desktop|mobile> <cityHour> [rounds]
const { openPage } = await import('./lib.mjs');
const PILOT = process.argv.includes('--pilot'), EXTRA = (process.argv.find((a) => a.startsWith('--q=')) || '--q=').slice(4);
const [city, tier, own, rounds = '2'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const size = tier === 'mobile' ? '1280x720' : '2268x1473';
const { page, errors, close } = await openPage(city, `bench=1&size=${size}&quality=${tier}${PILOT ? '&pilot' : ''}${EXTRA ? '&' + EXTRA : ''}`, { size: tier === 'mobile' ? [1280, 720] : [1200, 800] });
const SHOPS = { name: 'shops', cam: [265.3, 2.4, 197.5], look: [266.3, 1.5, 225] };
const out = await page.evaluate(async ({ own, rounds, shops }) => {
  const h = window.__sample, g = h.game, w = g.world, o = w.offset, cam = h.engine.camera;
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const poses = shops ? ['shops'] : [...h.poses], res = {};
  const place = (id) => {
    if (id !== 'shops') { h.pose(id); return; }
    const orig = cam.lookAt, gy = (x, z) => Math.max(0, w.getGroundHeight(x - o.x, z - o.z) || 0);
    cam.lookAt = function () { cam.lookAt = orig; cam.position.set(shops.cam[0] - o.x, gy(shops.cam[0], shops.cam[2]) + shops.cam[1], shops.cam[2] - o.z); orig.call(cam, shops.look[0] - o.x, gy(shops.look[0], shops.look[2]) + shops.look[1], shops.look[2] - o.z); cam.fov = 62; cam.updateProjectionMatrix(); };
    h.pose(h.poses[0]);
  };
  for (let r = 0; r < rounds; r++) for (const t of [own, 'noon', 'night']) {
    h.set('time', t);
    for (const id of poses) {
      place(id); await h.settle(); h.render(); h.render();
      const ms = []; for (let i = 0; i < 5; i++) ms.push(h.bench(24));
      const k = `${id}`; res[k] = res[k] || {}; (res[k][t] = res[k][t] || []).push(+med(ms).toFixed(2));
      if (t === 'night' && r === 0) {
        res[k].nightInfo = { cluster: w.clustered ? w.clustered.count : null, lampsClustered: g.lampsClustered, draws: h.info().drawCalls, cascades: w.atmo.cascadeLights.length, shadowOn: w.atmo.cascadeLights.map((l) => l.castShadow && l.visible) };
      }
      if (t === 'noon' && r === 0) res[k].noonDraws = h.info().drawCalls;
    }
  }
  return res;
}, { own: isNaN(+own) ? own : +own, rounds: +rounds, shops: PILOT ? SHOPS : null });
console.log(city, tier, JSON.stringify(out));
if (errors.length) console.log('errors', errors.slice(0, 3));
await close();
process.exit(0);
