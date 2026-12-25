// web-engine test: open the page in a real browser and check what a visitor would notice. Compiling proves little
// about a game; these checks run it.
//   loads   ready in time; no error in the console; no file missing
//   looks   the picture is not blank
//   plays   (games) every key the page names changes the game's state; the same keys give the same run again
//   speed   frame time, draw calls, triangles, memory, download; judged only on a real GPU
//   phone   loads on a phone held upright and sideways; nothing wider than the screen
//   web     (embedded scenes) a picture first, a label for screen readers, a pause button that works, still with reduced
//           motion, stopped off screen, and the page still whole where there is no WebGL
// A check that does not fit the page is skipped and says why.
import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './cli.mjs';
import { serve, browser, open, measure, softwareGPU, changes } from './page.mjs';

const ALL = ['loads', 'looks', 'plays', 'speed', 'phone', 'web'];
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' };

export async function run({ args, flags, log, warn }) {
  if (args.length > 1) throw new CliError('BAD_ARGUMENTS', `one address or folder, not ${args.length}`, 'web-engine test http://localhost:5173/');
  const only = flags.only ? String(flags.only).split(',') : ALL, bad = only.find((c) => !ALL.includes(c));
  if (bad) throw new CliError('BAD_ARGUMENTS', `there is no check '${bad}'`, `--only takes: ${ALL.join(', ')}`);
  const timeout = +flags.timeout || 90, dir = path.resolve(typeof flags.out === 'string' ? flags.out : 'engine-test'), results = [];
  const add = (check, what, ok, detail = '', fix = '') => { results.push({ check, what, result: ok === null ? 'skipped' : ok ? 'pass' : 'fail', detail, fix: ok === false ? fix : '' }); };
  const want = (c) => only.includes(c), s = await serve(args[0], flags.page), b = await browser(args[0]).catch(async (e) => { await s.close(); throw e; });
  let kind = '', software = false;
  try {
    fs.mkdirSync(dir, { recursive: true });
    log(`opening ${s.url}`);
    const p = await open(b, s.url, { timeout });
    ({ kind } = p); software = await softwareGPU(p.page);
    if (want('loads')) {
      add('loads', 'ready in time', p.ready, p.ready ? `${(p.readyMs / 1000).toFixed(1)} s` : p.note, kind === 'game' ? 'window.__sample.setReady() must run at the end of the start-up code' : 'see the errors below');
      add('loads', 'no errors', !p.errors.length, p.errors.slice(0, 5).join(' | '), 'fix the first error first: the others often follow from it');
      add('loads', 'no file missing', !p.missing.length, p.missing.slice(0, 5).join(' | '), 'check the path; files next to the page go through import.meta.env.BASE_URL');
    }
    if (p.ready) {
      if (want('looks')) await looks(p);
      if (want('plays')) await plays(p);
      if (want('speed')) await speed(p);
    } else for (const c of ['looks', 'plays', 'speed']) if (want(c)) add(c, c, null, 'the page did not get ready');
    await p.context.close();
    if (want('phone')) await phone();
    if (want('web')) { if (kind === 'web') await web(); else add('web', 'embedded scenes', null, 'no element with an embedded scene on the page'); }
  } finally { await b.close(); await s.close(); }

  async function looks({ page }) {
    const file = path.join(dir, 'page.png');
    if (kind === 'game') { const png = await page.screenshot({ path: file }), m = await measure(page, png); add('looks', 'the picture is not blank', m.spread > 6 && m.colours > 12, `brightness ${m.brightness}, spread ${m.spread}, ${m.colours} colours: ${file}`, `look at ${file}: is the camera inside something, or is there no light?`); return; }
    await page.screenshot({ path: file, fullPage: true });
    if (kind === 'plain') { add('looks', 'the picture is not blank', null, `no 3D found on the page: ${file}`); return; }
    const drawn = await page.evaluate(() => [...document.querySelectorAll('[data-embed]')].filter((h) => h.embed?.scene).map((h) => { // copied right after a draw, while the canvas still holds it
      h.embed.draw();
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const g = c.getContext('2d'); g.drawImage(h.querySelector('canvas'), 0, 0, 160, 90);
      const d = g.getImageData(0, 0, 160, 90).data, seen = new Set(); let full = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { full++; seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); }
      return { name: h.id || h.className, covers: Math.round(full / 144), colours: seen.size };
    }));
    for (const d of drawn) add('looks', `scene '${d.name}' is not blank`, d.covers >= 3 && d.colours > 8, `covers ${d.covers} % of its frame, ${d.colours} colours: ${file}`, 'is the object in front of the camera, and is it lit?');
    if (!drawn.length) add('looks', 'the scenes are drawn', false, 'no scene was drawn', 'see loads; the browser console says why the picture stayed');
  }

  async function plays({ page }) {
    if (kind !== 'game') { add('plays', 'the keys do something', null, 'not a game: no window.__sample'); return; }
    const g = await page.evaluate(() => { const S = window.__sample; return { keys: S.keys || {}, hasState: !!S.hasState, step: typeof S.step === 'function', reset: S.reset ? S.reset() : false }; });
    if (!g.step || !g.hasState || !Object.keys(g.keys).length) { add('plays', 'the page tells what the game is doing', false, 'createBenchHarness got no `state` and `keys`, so nobody can check that the game plays', "pass state: () => ({ x, z, speed }), keys: { drive: 'KeyW' }, reset (web-engine docs \"page contract\")"); return; }
    const own = ({ camera, ...rest }) => rest; // (the camera drifts by itself)
    const go = async (first, key, t1, t2) => { // from the start: `first` held for t1 s, then `key` for t2 s
      await page.evaluate(() => { window.__sample.reset(); window.__sample.step(0.25, { draw: 'none' }); });
      const hold = async (k, t) => { if (k) await page.keyboard.down(k); const st = await page.evaluate((x) => window.__sample.step(x, { draw: 'none' }), t); if (k) await page.keyboard.up(k); return own(st); };
      if (t1) await hold(first, t1);
      return hold(key, t2);
    };
    const names = Object.entries(g.keys), [mainName, main] = names[0];
    const idle = await go(null, null, 0, 1.5), moved = await go(null, main, 0, 1.5), did = changes(idle, moved);
    add('plays', `${mainName} (${main})`, Object.keys(did).length > 0, Object.entries(did).slice(0, 4).map(([k, [f, t]]) => `${k} ${f} -> ${t}`).join(', ') || 'held for 1.5 s: nothing changed', 'is the input read in earlyUpdate, and is the page not behind a start card?');
    const rolling = await go(main, null, 1.5, 0.8);
    for (const [name, key] of names.slice(1)) {
      const d = changes(rolling, await go(main, key, 1.5, 0.8));
      add('plays', `${name} (${key})`, Object.keys(d).length > 0, Object.entries(d).slice(0, 3).map(([k, [f, t]]) => `${k} ${f} -> ${t}`).join(', ') || `after ${mainName}, held for 0.8 s: nothing changed`, `does the game use '${name}'? if not, take it out of keys`);
    }
    if (g.reset) {
      const again = changes(moved, await go(null, main, 0, 1.5));
      if (Object.keys(again).length) warn(`the same keys gave another run (${Object.keys(again).slice(0, 4).join(', ')}): something in the game uses the clock or Math.random, or reset() leaves something behind`);
      add('plays', 'the same keys give the same run', Object.keys(again).length ? null : true, Object.keys(again).length ? 'differs: see the note' : '');
    } else add('plays', 'the same keys give the same run', null, 'the page gives no reset()');
    await page.evaluate(() => { window.__sample.reset(); window.__sample.resume(); });
  }

  async function speed({ page }) {
    const r = await page.evaluate(async () => {
      const t = [], end = performance.now() + 3000; let last = performance.now();
      while (performance.now() < end) { await new Promise((d) => requestAnimationFrame(d)); const n = performance.now(); t.push(n - last); last = n; }
      t.sort((a, b) => a - b);
      const S = window.__sample, scenes = S?.info ? [S.engine] : [...document.querySelectorAll('[data-embed]')].map((h) => h.embed?.scene?.engine).filter(Boolean);
      let calls = 0, tris = 0; for (const e of scenes) { calls += e.renderer.info.render.calls; tris += e.renderer.info.render.triangles; }
      const files = performance.getEntriesByType('resource'), sum = (l) => l.reduce((n, e) => n + (e.encodedBodySize || 0), 0) / 1048576;
      return { median: t[t.length >> 1], worst: t[t.length - 1], calls, tris, heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null, mb: sum(files) };
    });
    const line = `${r.median.toFixed(1)} ms a frame (worst ${r.worst.toFixed(0)}), ${r.calls} draw calls, ${(r.tris / 1e6).toFixed(2)} M triangles, ${r.heap ? `${r.heap.toFixed(0)} MB memory, ` : ''}${r.mb.toFixed(1)} MB loaded`;
    add('speed', 'at least 30 frames a second', software ? null : r.median <= 34, software ? `${line}; not judged: this machine draws without a GPU` : line, 'fewer draw calls (InstancedMesh), smaller shadow maps, or the phone settings: resolveQuality()');
  }

  async function phone() {
    for (const [name, viewport] of [['upright', PHONE.viewport], ['sideways', { width: 844, height: 390 }]]) {
      log(`phone, ${name}`);
      const p = await open(b, s.url, { timeout, context: { ...PHONE, viewport } }), file = path.join(dir, `phone-${name}.png`);
      await p.page.screenshot({ path: file });
      const wide = await p.page.evaluate(() => ({ by: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button,a,input,select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 24 || r.height < 24) && getComputedStyle(e).display !== 'inline' && !e.closest('label'); }).length }));
      add('phone', `${name}: loads without errors`, p.ready && !p.errors.length, [p.note, ...p.errors.slice(0, 3)].filter(Boolean).join(' | ') || file, 'does it need more memory or a finer texture format than a phone has? try ?quality=mobile on the desktop');
      add('phone', `${name}: nothing wider than the screen`, wide.by <= 0, wide.by > 0 ? `${wide.by} px too wide: ${file}` : '', 'look for a fixed width in the CSS; use max-width and flex-wrap');
      if (wide.small) add('phone', `${name}: buttons big enough to tap`, false, `${wide.small} smaller than 24 px`, 'min-height: 44px on buttons and links that stand alone');
      await p.context.close();
    }
  }

  async function web() {
    log('embedded scenes');
    const p = await open(b, s.url, { timeout });
    const hosts = await p.page.evaluate(() => [...document.querySelectorAll('[data-embed]')].map((h) => {
      const i = h.querySelector('img');
      return { name: h.id || h.className, state: h.dataset.embed, live: !!h.embed.scene, picture: !!i && i.naturalWidth > 0, alt: !!i?.alt, sized: !!(i?.getAttribute('width') && i.getAttribute('height')), button: !!h.querySelector('.vibe-embed-button') };
    }));
    for (const h of hosts) {
      add('web', `'${h.name}': a picture before the 3D`, h.picture && h.alt && h.sized, [!h.picture && 'no picture in the element', h.picture && !h.alt && 'its alt text is empty', h.picture && !h.sized && 'no width and height: the page jumps when it loads'].filter(Boolean).join(', '), 'web-engine poster makes one: <img src width height alt> inside the element');
      add('web', `'${h.name}': can be paused`, h.button || null, h.button ? '' : 'button: false: the page must have its own way to stop it');
    }
    const live = hosts.filter((h) => h.live && h.state === 'live');
    if (live.length) {
      const frames = () => p.page.evaluate(() => [...document.querySelectorAll('[data-embed]')].map((h) => h.embed.scene?.engine.frameCount ?? 0).reduce((a, x) => a + x, 0));
      const runs = async () => { const a = await frames(); await p.page.waitForTimeout(1500); return (await frames()) - a; };
      for (const btn of await p.page.$$('.vibe-embed-button')) if ((await btn.textContent()) === 'Pause') await btn.evaluate((e) => e.focus()).then(() => p.page.keyboard.press('Enter'));
      await p.page.waitForTimeout(300);
      add('web', 'the pause button stops it (by keyboard)', (await runs()) === 0, '', 'your scene must leave starting and stopping the engine to embedScene');
      await p.page.evaluate(() => { for (const h of document.querySelectorAll('[data-embed]')) if (h.embed.state === 'paused') h.embed.play(); window.scrollTo(0, document.body.scrollHeight); });
      await p.page.waitForTimeout(500);
      const gone = await p.page.evaluate(() => [...document.querySelectorAll('[data-embed="live"]')].every((h) => { const r = h.getBoundingClientRect(); return r.bottom <= 0 || r.top >= innerHeight; }));
      add('web', 'stops when scrolled away', gone ? (await runs()) === 0 : null, gone ? '' : 'the page is too short to scroll it out of sight', 'your scene must leave starting and stopping the engine to embedScene');
    }
    await p.context.close();
    const r = await open(b, s.url, { timeout, context: { reducedMotion: 'reduce' } });
    const moves = await r.page.evaluate(async () => { const n = () => [...document.querySelectorAll('[data-embed]')].reduce((a, h) => a + (h.embed.scene?.engine.frameCount ?? 0), 0), a = n(); await new Promise((d) => setTimeout(d, 1200)); return n() - a; });
    add('web', 'stands still with reduced motion', moves === 0, moves ? `${moves} frames in 1.2 s` : '', 'do not start the engine in your scene function; use its `still`');
    await r.context.close();
    const n = await open(b, s.url, { timeout: 20, before: () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); }; } });
    await n.page.screenshot({ path: path.join(dir, 'without-3d.png'), fullPage: true });
    add('web', 'whole without WebGL', !n.errors.length, n.errors.slice(0, 3).join(' | ') || path.join(dir, 'without-3d.png'), 'the page must not need the scene: check handle.scene before using it');
    await n.context.close();
  }

  const failed = results.filter((r) => r.result === 'fail'), count = (k) => results.filter((r) => r.result === k).length;
  const mark = { pass: 'pass', fail: 'FAIL', skipped: 'skip' };
  const text = `${results.map((r) => `${mark[r.result]}  ${r.check.padEnd(5)}  ${r.what}${r.detail ? `: ${r.detail}` : ''}${r.fix ? `\n             try: ${r.fix}` : ''}`).join('\n')}\n\n${count('pass')} passed, ${failed.length} failed, ${count('skipped')} skipped. Pictures: ${dir}`;
  return { data: { address: s.url, kind, software_gpu: software, passed: count('pass'), failed: failed.length, skipped: count('skipped'), results, pictures: dir }, text, failed: failed.length ? `${failed.length} of ${results.length} checks failed` : '' };
}
