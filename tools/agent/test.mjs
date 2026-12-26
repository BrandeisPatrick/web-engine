// web-engine test: open the page in a real browser and check what a visitor would notice. Compiling proves little
// about a game; these checks run it.
//   loads   ready in time; no error in the console; no file missing
//   looks   the picture is not blank
//   works   (web pages) the page's own controls beside a scene: none throws, each changes something, and one that
//           changes the scene also does its job where there is no 3D
//   plays   (games) every key the page names changes the game's state; the same keys give the same run again; a pilot.mjs
//           in the project (page.mjs, pilot) plays it to the end
//   speed   frame time, draw calls, triangles, memory, download; judged only on a real GPU
//   phone   loads on a phone held upright and sideways; nothing wider than the screen; no control on top of another; a
//           game starts with a tap, and the on-screen controls move it
//   web     (embedded scenes) a picture first, a label for screen readers, a pause button that works, still with reduced
//           motion, stopped off screen, and the page still whole where there is no WebGL
//   built   (in a project folder) `vite build`, and the finished site opens and its controls work: a build renames files
//           and leaves out what it cannot find, which the dev server never shows
// A check that does not fit the page is skipped and says why.
import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './cli.mjs';
import { serve, serveBuilt, isAddress, browser, open, measure, softwareGPU, changes, show, tidy, picture, fingers, touchNames, pilot, keyCodes, PHONE } from './page.mjs';

const ALL = ['loads', 'looks', 'works', 'plays', 'speed', 'phone', 'web', 'built'];

/** Runs in the page before anything else: a browser without WebGL. */
const noWebGL = () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); }; };

export async function run({ args, flags, log, warn }) {
  if (args.length > 1) throw new CliError('BAD_ARGUMENTS', `one address or folder, not ${args.length}`, 'web-engine test http://localhost:5173/');
  const folder = args[0] && !/^https?:/.test(args[0]) ? path.resolve(args[0]) : process.cwd(), only = flags.only ? String(flags.only).split(',') : ALL, bad = only.find((c) => !ALL.includes(c));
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
      add('loads', 'ready in time', p.ready, p.ready ? `${(p.readyMs / 1000).toFixed(1)} s` : p.note, kind === 'game' ? 'window.__sample.setReady() must run at the end of the start-up code' : 'a slow machine: --timeout=300. A game: end its start-up code with the page contract (web-engine docs "page contract")');
      add('loads', 'no errors', !p.errors.length, p.errors.slice(0, 5).join(' | '), 'fix the first error first: the others often follow from it');
      add('loads', 'no file missing', !p.missing.length, p.missing.slice(0, 5).join(' | '), p.missing.every((m) => /^not a picture|\.(webp|png|jpe?g)$/.test(m)) ? 'a scene\'s first picture that is not made yet? web-engine poster --selector="#the-element" --out=<that file>. One the code names? new URL(\'./photo.webp\', import.meta.url). Else check the path' : 'check the path; files next to the page go through import.meta.env.BASE_URL');
    }
    if (p.ready) {
      if (want('looks')) await looks(p);
      if (want('works')) await works(p);
      if (want('plays')) await plays(p);
      if (want('speed')) await speed(p);
    } else for (const c of ['looks', 'works', 'plays', 'speed']) if (want(c)) add(c, c, null, 'the page did not get ready');
    await p.context.close();
    if (want('phone')) await phone();
    if (want('web')) { if (kind === 'web') await web(); else add('web', 'embedded scenes', null, 'no element with an embedded scene on the page'); }
    if (want('built')) await built();
  } finally { await b.close(); await s.close(); }

  async function looks({ page }) {
    const file = path.join(dir, 'page.png');
    if (kind === 'game') { const png = await picture(page, file), m = await measure(page, png); add('looks', 'the picture is not blank', m.spread > 6 && m.colours > 12, `brightness ${m.brightness}, spread ${m.spread}, ${m.colours} colours: ${file}`, `look at ${file}: is the camera inside something, or is there no light?`); return; }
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

  /** Use every control beside the scenes once: [{ name, does: 'the scene' | 'the page' | 'nothing', error }]. */
  async function useControls(p) {
    const { page, errors } = p, out = [];
    await page.evaluate(() => { for (const h of document.querySelectorAll('[data-embed]')) if (h.embed.scene) h.embed.pause(); });
    await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}html{scroll-behavior:auto!important}' });
    const names = await page.evaluate(() => {
      const list = [...document.querySelectorAll('button,[role=button],[role=switch],[role=tab],input[type=radio],input[type=checkbox],input[type=range],select')]
        .filter((e) => !e.closest('form') && !e.matches('.vibe-embed-button') && !e.disabled && !(e.type === 'radio' && e.checked) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').slice(0, 14);
      list.forEach((e, i) => { e.dataset.testControl = i; });
      return list.map((e) => (e.getAttribute('aria-label') || e.closest('label')?.textContent || e.labels?.[0]?.textContent || e.textContent || e.name || e.id || e.type).trim().replace(/\s+/g, ' ').slice(0, 40));
    });
    const scenes = () => page.evaluate(async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return [...document.querySelectorAll('[data-embed]')].map((h) => { const r = h.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; }).filter((r) => r.width > 0 && r.height > 0); });
    const shot = async () => { const boxes = await scenes(), all = []; for (const clip of boxes) all.push((await page.screenshot({ clip, fullPage: true })).toString('base64')); return all.join(); };
    const words = () => page.evaluate(() => { // what the page says and how it is marked, without the scenes and without which box is ticked
      const c = /** @type {HTMLElement} */ (document.body.cloneNode(true)); c.querySelectorAll('[data-embed],script,style').forEach((e) => e.remove()); return c.innerHTML + document.documentElement.style.cssText + location.href;
    });
    for (let i = 0; i < names.length; i++) {
      const el = page.locator(`[data-test-control="${i}"]`), had = errors.length, before = [await shot(), await words()];
      const kind = await el.evaluate((e) => (e.tagName === 'SELECT' ? 'select' : e.type));
      try {
        if (kind === 'select') await el.evaluate((e) => { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); });
        else if (kind === 'range') await el.evaluate((e) => { const hi = +(e.max || 100), lo = +(e.min || 0); e.value = String(+e.value > (hi + lo) / 2 ? lo : hi); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); });
        else await el.evaluate((e) => e.click()); // (a script's click: a hover or a focus ring is not a change)
      } catch (e) { errors.push(e.message.split('\n')[0]); }
      await page.waitForTimeout(450);
      const after = [await shot(), await words()];
      out.push({ name: names[i], does: before[0] !== after[0] ? 'the scene' : before[1] !== after[1] ? 'the page' : 'nothing', error: errors.slice(had).join(' | ') });
    }
    return out;
  }

  async function works(p) {
    if (kind !== 'web') { add('works', 'the page\'s own controls', null, kind === 'game' ? 'a game: see plays' : 'no embedded scene on the page'); return; }
    const used = await useControls(p);
    if (!used.length) { add('works', 'the page\'s own controls', null, 'none beside the scenes'); return; }
    log('the controls without 3D');
    const n = await open(b, s.url, { timeout: 20, before: noWebGL }), flat = await useControls(n);
    await n.context.close();
    for (const c of used) {
      const f = flat.find((x) => x.name === c.name);
      if (c.error || f?.error) add('works', `'${c.name}'`, false, (c.error || `without 3D: ${f.error}`).slice(0, 300), c.error ? 'use it in the browser with the console open' : 'the page must not need the scene: check handle.scene before using it');
      else if (c.does === 'nothing') add('works', `'${c.name}'`, null, 'used, and nothing on the page changed: is that right? In a paused scene a change shows after handle.draw()');
      else if (c.does === 'the scene' && f && f.does !== 'the scene') add('works', `'${c.name}'`, false, 'changes the scene, but where there is no 3D the picture stays as it was', 'swap the picture too (web-engine poster --page="?colour=blue" makes one per choice), or hide the control until handle.scene is there');
      else add('works', `'${c.name}'`, true, `changes ${c.does}${f ? '' : ' (not there without 3D)'}`);
    }
  }

  async function built() {
    if (isAddress(args[0])) { add('built', 'the finished site', null, 'an address: run the test in the project folder to check its build too'); return; }
    const pkg = path.join(folder, 'package.json');
    if (fs.existsSync(pkg) && JSON.parse(fs.readFileSync(pkg, 'utf8')).name === '@vibe/engine') { add('built', 'the finished site', null, 'the engine\'s own repository: npm run build'); return; }
    log('building the project');
    let host;
    try { host = await serveBuilt(folder, flags.page); } catch (e) { add('built', 'vite build', false, e.message, 'npx vite build prints all of it'); return; }
    try {
      const p = await open(b, host.url, { timeout }), used = p.ready && p.kind === 'web' ? await useControls(p) : [];
      const files = [...new Set(p.missing)], errors = [...new Set(p.errors)];
      add('built', 'the finished site opens', p.ready && !errors.length, p.ready ? errors.slice(0, 3).join(' | ') : p.note, 'npx vite build, then npx vite preview: the browser console says what is different');
      add('built', `no file missing in it${used.length ? ', its controls used' : ''}`, !files.length, files.slice(0, 5).join(' | '), "name a file in code with new URL('./photo.webp', import.meta.url), or put it in public/: a build renames files and leaves out those it cannot find");
      await p.context.close();
    } finally { await host.close(); }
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
    add('plays', `${mainName} (${main})`, Object.keys(did).length > 0, Object.entries(did).slice(0, 4).map(([k, [f, t]]) => `${k} ${show(f)} -> ${show(t)}`).join(', ') || 'held for 1.5 s: nothing changed', 'is the input read in earlyUpdate, and is the page not behind a start card?');
    const rolling = await go(main, null, 1.5, 0.8);
    for (const [name, key] of names.slice(1)) {
      const d = changes(rolling, await go(main, key, 1.5, 0.8));
      add('plays', `${name} (${key})`, Object.keys(d).length > 0, Object.entries(d).slice(0, 3).map(([k, [f, t]]) => `${k} ${show(f)} -> ${show(t)}`).join(', ') || `after ${mainName}, held for 0.8 s: nothing changed`, `does the game use '${name}'? if not, take it out of keys`);
    }
    if (g.reset) {
      const again = changes(moved, await go(null, main, 0, 1.5));
      if (Object.keys(again).length) warn(`the same keys gave another run (${Object.keys(again).slice(0, 4).join(', ')}): something in the game uses the clock or Math.random, or reset() leaves something behind`);
      add('plays', 'the same keys give the same run', Object.keys(again).length ? null : true, Object.keys(again).length ? 'differs: see the note' : '');
    } else add('plays', 'the same keys give the same run', null, 'the page gives no reset()');
    const file = path.join(folder, 'pilot.mjs');
    if (fs.existsSync(file)) {
      log('the pilot plays');
      let held = [];
      const press = async (n) => { const next = n.length ? keyCodes(n.join('+'), g.keys) : []; for (const c of held) if (!next.includes(c)) await page.keyboard.up(c); for (const c of next) if (!held.includes(c)) await page.keyboard.down(c); held = next; };
      const r = await pilot(page, file, { press });
      add('plays', 'the pilot plays it to the end', r.stopped, `${r.stopped ? 'done' : 'not done'} after ${r.seconds} s of game time: ${show(tidy(own(r.state))).slice(0, 300)}`, 'web-engine play --pilot=pilot.mjs shows how far it came');
    } else add('plays', 'it can be played to the end', null, 'not checked: write a pilot.mjs that plays it (web-engine docs "pilot")');
    await page.evaluate(() => { window.__sample.reset(); window.__sample.resume(); });
  }

  /** The start card as a phone shows it, a tap on it, then every on-screen control for a moment. */
  async function touches(p) {
    const { page } = p, card = await page.evaluate(() => { const c = document.querySelector('.ui-shell-card:not([inert])'); return c ? c.textContent : ''; });
    if (card) {
      const file = path.join(dir, 'phone-start.png');
      await picture(page, file);
      const keys = card.match(/\b(W ?A ?S ?D|W S|A D|Shift|Space|Esc)\b/);
      add('phone', 'the start card speaks of touch, not keys', !keys, keys ? `it says '${keys[0]}': ${file}` : file, "pass touchHelp to GameShell: 'Left thumb steers. Right thumb: GAS, BRK'");
      await page.locator('.ui-shell-card:not([inert]) .ui-shell-btn').first().tap();
      const on = await page.waitForFunction(() => !document.querySelector('.ui-shell-card:not([inert])'), null, { timeout: 15000 }).then(() => true, () => false);
      add('phone', 'a tap starts the game', on, '', 'does something cover the button?');
      if (!on) return;
    }
    const names = await touchNames(page), file = path.join(dir, 'phone-sideways.png');
    await picture(page, file);
    if (!names.length) { add('phone', 'the on-screen controls', null, 'none found: how does a phone play it?'); return; }
    const touch = await fingers(page), own = ({ camera, ...rest }) => rest;
    const go = async (first, name) => {
      await page.evaluate(() => { window.__sample.reset(); window.__sample.step(0.25, { draw: 'none' }); });
      if (first) { await touch.hold([first]); await page.evaluate(() => window.__sample.step(1.2, { draw: 'none' })); }
      await touch.hold(name ? [name] : []);
      const st = await page.evaluate(() => window.__sample.step(0.8, { draw: 'none' }));
      await touch.hold([]);
      return own(st);
    };
    const does = {}, rest = await go(null, null);
    for (const n of names) does[n] = Object.keys(changes(rest, await go(null, n)));
    const main = names.find((n) => /^(gas|go|drive|run|up)$/i.test(n) && does[n].length) || names.find((n) => does[n].length);
    if (!main) { add('phone', 'the on-screen controls move the game', false, `held ${names.join(', ')} for 0.8 s each: nothing changed: ${file}`, 'does the game read them? A new VehicleInput or CharacterInput does it by itself'); return; }
    const going = await go(main, null);
    for (const n of names) if (!does[n].length) does[n] = Object.keys(changes(going, await go(main, n)));
    const dead = names.filter((n) => !does[n].length);
    add('phone', 'the on-screen controls move the game', true, names.filter((n) => does[n].length).join(', '));
    if (dead.length) add('phone', `on-screen ${dead.join(', ')}`, null, 'pressed, and nothing in `state` changed: right for a view or a help button; else take it off the screen');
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
      const card = kind === 'game' && name === 'sideways', p = await open(b, s.url, { timeout, card, context: { ...PHONE, viewport } }), file = path.join(dir, `phone-${name}.png`);
      if (card && p.ready) await touches(p);
      await p.page.screenshot({ path: file });
      const wide = await p.page.evaluate(() => ({ by: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button,a,input,select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 24 || r.height < 24) && getComputedStyle(e).display !== 'inline' && !e.closest('label'); }).length }));
      add('phone', `${name}: loads without errors`, p.ready && !p.errors.length, [p.note, ...p.errors.slice(0, 3)].filter(Boolean).join(' | ') || file, 'does it need more memory or a finer texture format than a phone has? try ?quality=mobile on the desktop');
      const on = await p.page.evaluate(() => { // a control whose drawn shape lies under another one: a thumb on it presses the wrong one
        const all = [...document.querySelectorAll('button,[role=button],input,select,.ui-touch-btn')].filter((e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width && r.height && s.visibility !== 'hidden' && s.pointerEvents !== 'none' && !e.closest('[inert]'); });
        const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.id || e.className).trim().slice(0, 24), found = new Map();
        for (const e of all) {
          const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
          for (let i = 0; i < 24; i++) {
            const a = i * Math.PI / 12, hit = document.elementFromPoint(x + Math.cos(a) * r.width * 0.46, y + Math.sin(a) * r.height * 0.46), o = hit && all.find((c) => c !== e && c.contains(hit) && !e.contains(c) && !c.contains(e));
            if (o) found.set([name(e), name(o)].sort().join(' and '), 1);
          }
        }
        return [...found.keys()];
      });
      add('phone', `${name}: no control on top of another`, !on.length, on.length ? `${on.slice(0, 4).join(', ')}: ${file}` : '', 'move them apart: a thumb presses the wrong one. A car on the ground: touchLayout: CAR_TOUCH_LAYOUT (input)');
      if (name === 'upright' && kind !== 'game') { // the narrowest phone still sold
        await p.page.setViewportSize({ width: 320, height: 640 }); await p.page.waitForTimeout(300);
        const by = await p.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        await p.page.screenshot({ path: path.join(dir, 'phone-narrow.png'), fullPage: true });
        add('phone', 'narrow (320 px): nothing wider than the screen', by <= 0, by > 0 ? `${by} px too wide: ${path.join(dir, 'phone-narrow.png')}` : '', 'look for a fixed width in the CSS; use max-width and flex-wrap');
      }
      add('phone', `${name}: nothing wider than the screen`, wide.by <= 0, wide.by > 0 ? `${wide.by} px too wide: ${file}` : '', 'look for a fixed width in the CSS; use max-width and flex-wrap');
      if (wide.small) add('phone', `${name}: buttons big enough to tap`, false, `${wide.small} smaller than 24 px`, 'min-height: 44px on buttons and links that stand alone');
      await p.context.close();
    }
  }

  async function web() {
    const show = async (page) => { // a scene off the screen stands still: these checks look at one that is on it
      await page.evaluate(() => [...document.querySelectorAll('[data-embed]')].find((h) => h.embed.scene)?.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(500);
    };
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
      await show(p.page);
      for (const btn of await p.page.$$('.vibe-embed-button')) if ((await btn.textContent()) === 'Pause') await btn.evaluate((e) => e.focus()).then(() => p.page.keyboard.press('Enter'));
      await p.page.waitForTimeout(300);
      add('web', 'the pause button stops it (by keyboard)', (await runs()) === 0, '', 'your scene must leave starting and stopping the engine to embedScene');
      await p.page.evaluate(() => { for (const h of document.querySelectorAll('[data-embed]')) if (h.embed.state === 'paused') h.embed.play(); window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); });
      await p.page.waitForTimeout(500);
      const gone = await p.page.evaluate(() => [...document.querySelectorAll('[data-embed="live"]')].every((h) => { const r = h.getBoundingClientRect(); return r.bottom <= 0 || r.top >= innerHeight; }));
      add('web', 'stops when scrolled away', gone ? (await runs()) === 0 : null, gone ? '' : 'the page is too short to scroll it out of sight', 'your scene must leave starting and stopping the engine to embedScene');
    }
    await p.context.close();
    const r = await open(b, s.url, { timeout, context: { reducedMotion: 'reduce' } });
    await show(r.page);
    const moves = await r.page.evaluate(async () => { const n = () => [...document.querySelectorAll('[data-embed]')].reduce((a, h) => a + (h.embed.scene?.engine.frameCount ?? 0), 0), a = n(); await new Promise((d) => setTimeout(d, 1200)); return n() - a; });
    add('web', 'stands still with reduced motion', moves === 0, moves ? `${moves} frames in 1.2 s` : '', 'do not start the engine in your scene function; use its `still`');
    await r.context.close();
    const n = await open(b, s.url, { timeout: 20, before: noWebGL });
    await n.page.screenshot({ path: path.join(dir, 'without-3d.png'), fullPage: true });
    add('web', 'whole without WebGL', !n.errors.length, n.errors.slice(0, 3).join(' | ') || path.join(dir, 'without-3d.png'), 'the page must not need the scene: check handle.scene before using it');
    await n.context.close();
  }

  const failed = results.filter((r) => r.result === 'fail'), count = (k) => results.filter((r) => r.result === k).length;
  const mark = { pass: 'pass', fail: 'FAIL', skipped: 'skip' };
  const text = `${results.map((r) => `${mark[r.result]}  ${r.check.padEnd(5)}  ${r.what}${r.detail ? `: ${r.detail}` : ''}${r.fix ? `\n             try: ${r.fix}` : ''}`).join('\n')}\n\n${count('pass')} passed, ${failed.length} failed, ${count('skipped')} skipped. Pictures: ${dir}`;
  return { data: { address: s.url, kind, software_gpu: software, passed: count('pass'), failed: failed.length, skipped: count('skipped'), results, pictures: dir }, text, failed: failed.length ? `${failed.length} of ${results.length} checks failed` : '' };
}
