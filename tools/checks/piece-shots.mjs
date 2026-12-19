// Close pictures of the street surface's placed pieces (world/RoadPieces.js: covers, valves, inlets, leaf drifts, loose
// leaves, grit): for each type the pieces nearest a point (default: the car's start), each from 2.6 m back and 1.3 m up
// along its own heading and from the road side, so a piece's shape, its fit to the road and the kerb and what it lies on can
// be judged. Loads the page once (autostart, no traffic); prints each type's count and the places used.
//   node tools/checks/piece-shots.mjs <page | city> <out-prefix> [--query="&pilot"] [--quality=mobile] [--at=x,z (bake frame)]
//     [--n=2 (pieces a type)] [--types=cover,inlet] [--size=1280x800]
import { isMain } from '../cli.mjs';
import { openPage, parseArgs } from './lib.mjs';

export async function pieceShots(pageId, prefix, { query = '', quality = 'desktop', at = null, n = 2, types = null, size = [1280, 800] } = {}) {
  const { page, errors, close } = await openPage(pageId, `autostart=1&quality=${quality}&nostream=1&notraffic${query}`, { size });
  try {
    await page.addStyleTag({ content: 'body *{visibility:hidden} canvas{visibility:visible}' }); // the 3D view only
    const list = await page.evaluate(({ at, n, types }) => {
      const g = window.__sample.game, P = g.world.pieces, o = g.world.offset || { x: 0, z: 0 };
      if (!P || !P.n) return null;
      const c = at ? { x: at[0] - o.x, z: at[1] - o.z } : g.player.vc.position, out = [], counts = {};
      P.types.forEach((name, t) => {
        const ids = [];
        for (let i = 0; i < P.n; i++) if (P.type[i] === t) ids.push(i);
        counts[name] = ids.length;
        if (types && !types.includes(name)) return;
        ids.sort((a, b) => (P.cx[a] - c.x) ** 2 + (P.cz[a] - c.z) ** 2 - (P.cx[b] - c.x) ** 2 - (P.cz[b] - c.z) ** 2);
        for (const i of ids.slice(0, n)) out.push({ name, x: P.cx[i], y: P.cy[i], z: P.cz[i], yaw: P.yaw[i], bake: [+(P.cx[i] + o.x).toFixed(1), +(P.cz[i] + o.z).toFixed(1)] });
      });
      return { out, counts };
    }, { at, n, types });
    if (!list) { console.log('no placed pieces on this page (roads.relief or ground.litter off)'); return []; }
    console.log('pieces', JSON.stringify(list.counts));
    const seen = {};
    for (const p of list.out) {
      const k = seen[p.name] = (seen[p.name] || 0) + 1;
      for (const [view, back, side, up] of [['a', 2.6, 0.4, 1.3], ['b', 0.5, 2.2, 0.7]]) {
        await page.evaluate(({ p, back, side, up }) => {
          const h = window.__sample, cam = h.engine.camera, g = h.game, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
          g.placeCar(p.x + 30 * c, p.z - 30 * s, g.player.vc.heading); // (the car out of the picture, its tiles loaded)
          const pos = [p.x - back * c - side * s, p.y + up, p.z + back * s - side * c];
          cam.lookAt = function () { cam.position.set(...pos); cam.fov = 50; cam.updateProjectionMatrix(); Object.getPrototypeOf(cam).lookAt.call(cam, p.x, p.y + 0.05, p.z); };
        }, { p, back, side, up });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${prefix}-${p.name}${k}-${view}.png` });
      }
      console.log(`piece ${p.name}${k}  at ${JSON.stringify(p.bake)}`);
    }
    await page.evaluate(() => { delete window.__sample.engine.camera.lookAt; });
    if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
    return list.out;
  } finally { await close(); }
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [pageId, prefix] = a._;
  if (!prefix) { console.log('usage: node tools/checks/piece-shots.mjs <page | city> <out-prefix> [--query=&pilot] [--quality=mobile] [--at=x,z] [--n=2] [--types=a,b] [--size=WxH]'); process.exit(1); }
  await pieceShots(pageId, prefix, { query: typeof a.query === 'string' ? a.query : '', quality: a.quality || 'desktop', at: typeof a.at === 'string' ? a.at.split(',').map(Number) : null, n: +a.n || 2, types: typeof a.types === 'string' ? a.types.split(',') : null, size: typeof a.size === 'string' ? a.size.split('x').map(Number) : [1280, 800] });
  process.exit(0);
}
