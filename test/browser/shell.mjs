// The game shell (src/ui/GameShell.js) on a real page in headless Chrome: starter-walk's own shell (window.__sample.shell),
// with the starter's real AudioBus({ master: 'safe' }) and CharacterInput. audio.start is wrapped only to count calls:
//   1. desktop, 1280 x 720: the start card is up over the blurred canvas once __sample.ready is set (ready() did not
//      wait for a click); the input is off behind it and the bus has not started; a real click starts (audio.start()
//      once, inside the click: the AudioContext runs), the input comes back and the blur clears; Esc pauses
//      (engine.clock paused, the game time stands still, the bus's setPaused(true) fades its buses); the volume slider
//      moves the bus's volume; Esc resumes.
//   2. reload: the slider's value is still there (and on the bus); Space starts from the keyboard.
//   3. ?autostart=1: ready() went straight to playing, no card; the bus waits for the first gesture (unlockOnGesture).
//   4. 375 x 812 touch: the card fits (no horizontal scroll), the touch sticks are hidden behind it, a tap starts, the
//      round pause button shows and pauses.
//   5. a lost WebGL context while paused (WEBGL_lose_context): the engine's Reload notice is on top, the shell steps
//      aside (pause card and pause button gone, canvas veiled, input off, bus paused, shell.lost), and Esc, P, resume()
//      and toggle() neither change the state nor restart the loop (engine stopped, frameCount still).
//   6. landscape: true on a 375 x 812 touch screen: the turn-sideways notice covers everything and play pauses under it;
//      turned to 812 x 375 the notice goes and play resumes; a game the player paused stays paused through a turn.
//   7. a city (atlanta-drive, the kit's GameShell) on a phone held sideways, touch, a notched phone's safe-area insets,
//      at 844 x 390, 568 x 320, 667 x 375, 740 x 360 and 932 x 430. The car and time controls fit on the small start card.
//      Play and Resume show without scrolling. The start tap asks for fullscreen and a landscape lock. The HUD, touch
//      controls and the pause button stay inside the safe area, clear of one another and of Peachtree's long label.
//      The touch buttons are at least 44 px. RST is 30 px or more from GAS and pause. HUD text is at least 7 px. Pause targets
//      are at least 44 px tall. The city kit's "Time of day" (samples/shared/city-game.js): a select on the start card and
//      on the pause card with the six choices and a "Clock running" switch; a pick moves the hour (night: the lamps
//      on, the moon up), is saved, and a reload with ?t=noon shows noon (the link wins) with the saved pick kept.
// Screenshots of the start card (desktop, 375 px, phone sideways) and the pause card go to --out=<dir> (default: the
// OS temp folder).
// Needs Chrome and the GPU: run it through the machine's GPU lock.
//   node test/browser/shell.mjs [--out=<dir>]
// Exit code 1 on a failed check, a console error or a page error.
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startVite, resolvePage, launchChrome, watchErrors, loadSample, parseArgs, repoRoot } from './playwright.config.mjs';

const args = parseArgs();
const out = path.resolve(typeof args.out === 'string' ? args.out : path.join(os.tmpdir(), 'vibe-shell'));
await fsp.mkdir(out, { recursive: true });
const vite = await startVite();
const browser = await launchChrome();
const fs = `/@fs${repoRoot.replace(/\/$/, '')}`;
const pagePath = await resolvePage(vite, 'starter-walk');
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// in the page: take the starter's shell and bus, count audio.start() calls, record onStart / onPause
const BUILD = () => {
  const h = window.__sample, shell = window.__shell = h.shell, audio = h.audio;
  const log = window.__log = { start: 0, started: 0, pauses: [] };
  const start = audio.start.bind(audio);
  audio.start = (...a) => { log.start++; return start(...a); };
  if (!shell._rowsAdded) { shell.addToggle('assist', 'Steering assist'); shell._rowsAdded = true; }
  shell.onStart(() => { log.started++; });
  shell.onPause((p) => log.pauses.push(p));
  return { state: shell.state };
};
const STATE = () => {
  const s = window.__shell, c = window.__sample.engine.renderer.domElement, card = s.startCard, pc = s.pauseCard, a = window.__sample.audio;
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; };
  const touch = document.querySelector('.ui-touch');
  return {
    state: s.state, input: s.inputs[0].enabled, log: window.__log,
    bus: { started: a.started, ctx: a.ctx ? a.ctx.state : null, paused: a.paused, volume: a.volume, armed: !!a._unlock, mode: a.mode },
    touch: touch ? getComputedStyle(touch).display : null,
    filter: getComputedStyle(c).filter, startShown: card.classList.contains('show') && getComputedStyle(card).visibility === 'visible',
    pauseShown: pc.classList.contains('show') && getComputedStyle(pc).visibility === 'visible',
    focus: document.activeElement === s.startButton ? 'start' : document.activeElement === s.resumeButton ? 'resume' : document.activeElement && document.activeElement.tagName,
    clockPaused: window.__sample.engine.clock.paused, time: window.__sample.engine.clock.time,
    volume: s.settings.get('volume'), loading: !!document.querySelector('.ui-loading'),
    card: box(card), pcard: box(pc), vw: innerWidth, scrollW: document.scrollingElement.scrollWidth,
    pauseBtn: getComputedStyle(s.pauseButton).display !== 'none',
  };
};

async function open(viewport, query = '', extra = {}) {
  const page = await browser.newPage({ viewport, ...extra });
  const errors = watchErrors(page);
  const session = await loadSample(page, vite.base + pagePath + query, errors);
  if (session.status !== 'ready') throw new Error(`starter-walk not ready: ${session.note}`);
  return { page, errors };
}

try {
  // ---------------------------------------------------------------- 1. desktop: card, click, Esc, slider
  {
    const { page, errors } = await open({ width: 1280, height: 720 });
    const r = await page.evaluate(BUILD);
    check('__sample.ready set with the card up (ready() did not wait for a click)', r.state === 'title', `state ${r.state}`);
    await sleep(700);
    let s = await page.evaluate(STATE);
    check('start card visible, loading gone', s.startShown && !s.loading);
    check('canvas blurred and dimmed behind the card', /blur/.test(s.filter) && /brightness/.test(s.filter), s.filter);
    check('input off behind the card', s.input === false);
    check('the start button has focus', s.focus === 'start', String(s.focus));
    check('clock running behind the card', !s.clockPaused);
    check('saved volume on the bus, the bus not started', s.bus.volume === 0.7 && !s.bus.started, JSON.stringify(s.bus));
    check("the starter's bus is AudioBus({ master: 'safe' })", s.bus.mode === 'safe');
    await page.screenshot({ path: path.join(out, 'start-card-1280.png') });

    await page.click('.ui-shell-card.show .ui-shell-btn');
    await sleep(1300);
    s = await page.evaluate(STATE);
    check('click: playing, audio.start() once, onStart once', s.state === 'playing' && s.log.start === 1 && s.log.started === 1, JSON.stringify({ st: s.state, start: s.log.start }));
    check('click: the AudioContext runs', s.bus.started && s.bus.ctx === 'running', JSON.stringify(s.bus));
    check('click: input back on', s.input === true);
    check('click: blur cleared in about a second', s.filter === 'none' && !s.startShown, s.filter);
    check('desktop: the pause button shows in play (the visible way to pause and the settings)', s.pauseBtn);

    await page.keyboard.press('Escape');
    const t1 = (await page.evaluate(STATE)).time; await sleep(400);
    s = await page.evaluate(STATE);
    check('Esc: paused, clock paused, game time still', s.state === 'paused' && s.clockPaused && s.time === t1, `t ${t1} -> ${s.time}`);
    check('Esc: the bus paused, onPause(true), input off', s.bus.paused === true && s.log.pauses.at(-1) === true && s.input === false);
    check('pause card shown, Resume focused', s.pauseShown && s.focus === 'resume');
    await page.evaluate(() => { const i = document.querySelector('#ui-shell-volume'); i.value = '0.35'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    s = await page.evaluate(STATE);
    check('slider: setting and bus volume follow', s.volume === 0.35 && s.bus.volume === 0.35);
    await page.click('#ui-shell-assist');
    check('toggle flips its setting', await page.evaluate(() => window.__shell.settings.get('assist') === true));
    await sleep(300);
    await page.screenshot({ path: path.join(out, 'pause-card-1280.png') });
    await page.keyboard.press('Escape');
    await sleep(100);
    s = await page.evaluate(STATE);
    check('Esc again: playing, clock running, the bus resumed', s.state === 'playing' && !s.clockPaused && s.bus.paused === false && s.log.pauses.at(-1) === false);
    await page.keyboard.press('KeyP'); await sleep(50);
    const p1 = await page.evaluate(STATE); await page.keyboard.press('KeyP'); await sleep(50);
    check('P toggles pause too', p1.state === 'paused' && (await page.evaluate(STATE)).state === 'playing');

    // ------------------------------------------------------------ 2. reload: saved slider, Enter starts
    await page.reload({ waitUntil: 'load' });
    for (let i = 0; i < 360 && !(await page.evaluate(() => !!(window.__sample && window.__sample.ready))); i++) await sleep(250);
    await page.evaluate(BUILD);
    await sleep(600);
    s = await page.evaluate(STATE);
    const slider = await page.evaluate(() => document.querySelector('#ui-shell-volume').value);
    check('reload: the volume survived', s.volume === 0.35 && slider === '0.35' && s.bus.volume === 0.35, `setting ${s.volume}, slider ${slider}, bus ${s.bus.volume}`);
    check('reload: the toggle survived', await page.evaluate(() => window.__shell.settings.get('assist') === true && document.querySelector('#ui-shell-assist').getAttribute('aria-checked') === 'true'));
    await page.keyboard.down('Space');
    await sleep(150);
    s = await page.evaluate(STATE);
    check('Space starts from the keyboard (and the bus)', s.state === 'playing' && s.log.start === 1 && s.bus.ctx === 'running');
    check('input stays off while the start key is held', s.input === false);
    await page.keyboard.up('Space'); await sleep(150);
    check('input on once the key is released', (await page.evaluate(STATE)).input === true);
    check('desktop: no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  }

  // ---------------------------------------------------------------- 3. ?autostart=1
  {
    const { page, errors } = await open({ width: 1280, height: 720 }, '?autostart=1');
    const r = await page.evaluate(BUILD);
    await sleep(300);
    const s = await page.evaluate(STATE);
    check('?autostart=1: straight to playing, no card', r.state === 'playing' && !s.startShown && s.filter === 'none');
    check('?autostart=1: input on, the bus waits for the first gesture', s.input === true && s.bus.armed && !s.bus.started, JSON.stringify(s.bus));
    check('?autostart=1: the pause button shows (no card told the player about Esc)', s.pauseBtn);
    await page.click('.ui-shell-pause'); await sleep(300);
    check('?autostart=1: the pause button opens the pause card with the Graphics row', await page.evaluate(() => window.__shell.state === 'paused' && !!document.querySelector('.ui-shell-card.show .ui-shell-open')));
    await page.keyboard.press('Escape'); await sleep(200);
    // the end card (shell.end): the clock stops, the card says how it went, its button has the focus; R goes again, once
    const END = `(() => { const s = window.__shell, c = document.querySelector('.ui-shell-card.show'); return { state: s.state, paused: s.engine.clock.paused, input: s.inputs[0].enabled, text: c ? c.innerText : '', focus: document.activeElement?.textContent, again: window.__again }; })()`;
    const ended = await page.evaluate(() => { window.__again = 0; return window.__shell.end({ title: '18.61 s', lines: ['New best time'], button: 'Go again', again: () => { window.__again++; } }); });
    await sleep(200);
    const e1 = await page.evaluate(END);
    check('end(): the clock stops, the input is off, the card says how it went, its button has the focus', ended && e1.state === 'ended' && e1.paused && !e1.input && /18\.61 s/.test(e1.text) && /New best time/i.test(e1.text) && e1.focus === 'Go again', JSON.stringify(e1));
    await page.keyboard.press('Escape'); await sleep(100);
    check('end(): Esc does not close it', (await page.evaluate(END)).state === 'ended');
    await page.keyboard.press('KeyR'); await sleep(300);
    const e2 = await page.evaluate(END);
    check('end(): R calls again once and the game goes on', e2.state === 'playing' && !e2.paused && e2.input && e2.again === 1 && !e2.text, JSON.stringify(e2));
    check('autostart: no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  }

  // ---------------------------------------------------------------- 4. 375 px, touch
  {
    const { page, errors } = await open({ width: 375, height: 812 }, '', { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.evaluate(BUILD);
    await sleep(700);
    let s = await page.evaluate(STATE);
    check('375: touch sticks hidden behind the card', s.touch === null || s.touch === 'none', String(s.touch));
    check('375: start card inside the screen', s.startShown && s.card.x >= 8 && s.card.right <= s.vw - 8 && s.card.bottom <= 812, JSON.stringify(s.card));
    check('375: no horizontal scroll', s.scrollW <= s.vw, `scrollWidth ${s.scrollW}, viewport ${s.vw}`);
    await page.screenshot({ path: path.join(out, 'start-card-375.png') });
    await page.tap('.ui-shell-card.show .ui-shell-btn');
    await sleep(500);
    s = await page.evaluate(STATE);
    check('375: tap starts, audio.start() called', s.state === 'playing' && s.log.start === 1);
    check('375: touch sticks shown in play', s.touch === null || s.touch !== 'none', String(s.touch));
    check('375: pause button visible on touch', s.pauseBtn);
    await page.tap('.ui-shell-pause');
    await sleep(600);
    s = await page.evaluate(STATE);
    check('375: pause button pauses', s.state === 'paused' && s.clockPaused);
    check('375: pause card inside the screen', s.pcard.x >= 8 && s.pcard.right <= s.vw - 8 && s.pcard.bottom <= 812, JSON.stringify(s.pcard));
    await page.screenshot({ path: path.join(out, 'pause-card-375.png') });
    check('375: no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  }

  // ---------------------------------------------------------------- 5. a lost WebGL context while paused
  {
    const { page, errors } = await open({ width: 1280, height: 720 });
    await page.evaluate(BUILD);
    await sleep(600);
    await page.click('.ui-shell-card.show .ui-shell-btn'); await sleep(300);
    await page.keyboard.press('Escape'); await sleep(300);
    check('lost: paused before the loss', (await page.evaluate(STATE)).pauseShown);
    await page.evaluate(() => window.__sample.engine.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
    await sleep(800);
    const LOST = () => {
      const s = window.__shell, e = window.__sample.engine, n = document.querySelector('.engine-notice-notice'), b = n && n.querySelector('button');
      const r = b && b.getBoundingClientRect(), top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { notice: !!b, onTop: !!b && (top === b || b.contains(top)), lost: s.lost, state: s.state, cards: document.querySelectorAll('.ui-shell-card.show').length,
        pauseBtn: getComputedStyle(s.pauseButton).display !== 'none', veil: e.renderer.domElement.classList.contains('ui-shell-veil'),
        running: e._running, contextLost: e.contextLost, frames: e.frameCount, input: s.inputs[0].enabled, busPaused: window.__sample.audio.paused };
    };
    const a = await page.evaluate(LOST);
    check('lost while paused: the Reload notice shows, on top of the shell', a.notice && a.onTop, JSON.stringify(a));
    check('lost: the pause card and the pause button gone, the canvas veiled, input off, bus paused', a.lost && a.cards === 0 && !a.pauseBtn && a.veil && a.input === false && a.busPaused === true);
    await page.keyboard.press('Escape'); await sleep(100);
    await page.keyboard.press('KeyP'); await sleep(100);
    const resumed = await page.evaluate(() => { const r = window.__shell.resume('test'); window.__shell.toggle('test'); return r; });
    await sleep(400);
    const b = await page.evaluate(LOST);
    check('lost: Esc, P, resume() and toggle() do nothing; the loop stays stopped', !resumed && b.state === a.state && b.cards === 0 && !b.running && b.contextLost && b.frames === a.frames,
      JSON.stringify({ resumed, state: b.state, running: b.running, frames: `${a.frames} -> ${b.frames}` }));
    check('lost: no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  }

  // ---------------------------------------------------------------- 6. landscape: true, held upright then turned
  {
    const { page, errors } = await open({ width: 375, height: 812 }, '', { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    // a second shell on the page, made with landscape: true (starter-walk's own shell does not ask for it)
    await page.evaluate(async (src) => {
      const { GameShell } = await import(src);
      const s = /** @type {any} */ (window).__rot = new GameShell({ landscape: true, loading: false, autostart: true, storageKey: 'shell-rotate-test' });
      await s.ready();
      await new Promise((r) => setTimeout(r, 50));
    }, `${fs}/src/ui/GameShell.js`);
    const ROT = () => {
      const s = /** @type {any} */ (window).__rot, n = s.rotateNotice;
      return { state: s.state, shown: !!n && getComputedStyle(n).display !== 'none', z: n ? +getComputedStyle(n).zIndex : 0 };
    };
    let r = await page.evaluate(ROT);
    check('upright: the turn-sideways notice covers the screen, above the loading screen', r.shown && r.z > 100, JSON.stringify(r));
    check('upright: play paused under it', r.state === 'paused', r.state);
    await page.screenshot({ path: path.join(out, 'rotate-375.png') });
    await page.setViewportSize({ width: 812, height: 375 }); await sleep(300);
    r = await page.evaluate(ROT);
    check('sideways: the notice goes and play resumes', !r.shown && r.state === 'playing', JSON.stringify(r));
    await page.evaluate(() => /** @type {any} */ (window).__rot.pause('click'));
    await page.setViewportSize({ width: 375, height: 812 }); await sleep(300);
    await page.setViewportSize({ width: 812, height: 375 }); await sleep(300);
    r = await page.evaluate(ROT);
    check('a game the player paused stays paused through a turn', r.state === 'paused', r.state);
    check('rotate: no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  }

  // ---------------------------------------------------------------- 7. a city on a phone held sideways
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    // a notched phone held sideways: its safe-area insets (Chrome's override; without it they stay 0)
    const cdp = await ctx.newCDPSession(page);
    const insets = await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 47, right: 47, bottom: 21 } }).then(() => true, () => false);
    // the start tap's fullscreen and landscape lock, counted (and kept from resizing the headless page)
    await page.addInitScript(() => {
      const n = /** @type {any} */ (window).__fs = { full: 0, lock: 0 };
      Element.prototype.requestFullscreen = function () { n.full++; return Promise.resolve(); };
      if (screen.orientation) screen.orientation.lock = () => { n.lock++; return Promise.resolve(); };
    });
    const errors = watchErrors(page);
    const session = await loadSample(page, vite.base + await resolvePage(vite, 'atlanta-drive'), errors);
    if (session.status !== 'ready') throw new Error(`atlanta-drive not ready: ${session.note}`);
    const PHONE = () => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const shown = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0; };
      const p = Object.assign(document.createElement('div'), { style: 'position:fixed;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)' });
      document.body.append(p); const ps = getComputedStyle(p);
      const safe = { x: parseFloat(ps.paddingLeft), y: parseFloat(ps.paddingTop), r: innerWidth - parseFloat(ps.paddingRight), b: innerHeight - parseFloat(ps.paddingBottom) };
      p.remove();
      const sh = window.__sample.shell, name = (e) => e.textContent.trim() || 'stick';
      const controls = [...document.querySelectorAll('.ui-touch-stick,.ui-touch-btn,.cmap-btn')].filter(shown).map((e) => ({ id: name(e), ...box(e) }));
      if (shown(sh.pauseButton)) controls.push({ id: 'pause', ...box(sh.pauseButton) });
      const hud = [...document.querySelectorAll('.ui-root > *')].filter((e) => shown(e) && !e.matches('.ui-flash,.ui-help')).map((e) => ({ id: e.className, ...box(e) }));
      // The Fort Street start has a shorter label than the Peachtree start. Measure both.
      const street = document.querySelector('.at-street'), pilot = street.cloneNode(true);
      pilot.querySelector('.name').textContent = 'Peachtree Street';
      pilot.querySelector('.cross').textContent = 'at Andrew Young International Boulevard';
      street.parentNode.append(pilot);
      const longLabel = box(pilot);
      pilot.remove();
      let font = 99; // the smallest HUD text as drawn (its CSS size times the scales above it)
      for (const e of document.querySelectorAll('.ui-root *')) {
        if (!shown(e) || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
        let s = parseFloat(getComputedStyle(e).fontSize);
        for (let q = e; q && q !== document.body; q = q.parentElement) { const t = getComputedStyle(q).transform; if (t !== 'none') { const m = new DOMMatrix(t); s *= Math.hypot(m.a, m.b); } }
        font = Math.min(font, s);
      }
      const card = sh.state === 'title' ? sh.startCard : sh.state === 'paused' ? sh.pauseCard : null;
      const targets = card ? [...card.querySelectorAll('button,a[href],input,select')].filter(shown).map((e) => ({ id: e.textContent.trim().slice(0, 16) || e.id, ...box(e.matches('.ui-shell-sw') ? e.closest('.ui-shell-row') : e) })) : [];
      return { safe, controls, hud, font, longLabel, card: card && box(card), main: card && box(sh.state === 'title' ? sh.startButton : sh.resumeButton), targets,
        sound: !!document.querySelector('.ui-shell-card.show .ui-shell-snd'), state: sh.state };
    };
    const hit = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
    const inside = (e, s) => e.x >= s.x - 0.5 && e.r <= s.r + 0.5 && e.y >= s.y - 0.5 && e.b <= s.b + 0.5;
    const gap = (a, b) => Math.hypot(Math.max(0, a.x - b.r, b.x - a.r), Math.max(0, a.y - b.b, b.y - a.b));
    const list = (xs) => xs.slice(0, 4).join('; ');
    if (!insets) console.log('NOTE  this Chrome cannot emulate safe-area insets (Emulation.setSafeAreaInsetsOverride): checked without a notch');
    await page.setViewportSize({ width: 568, height: 320 }); await sleep(600);
    const choices = await page.evaluate(() => {
      const side = window.__sample.shell.startCard.querySelector('.ui-shell-side');
      const cars = [...side.querySelectorAll('.city-car')], time = side.querySelector('#ui-shell-time-start');
      return { count: cars.length, timeSeparate: !!time && !time.closest('[role=radiogroup]'),
        fits: side.scrollWidth <= side.clientWidth && side.scrollHeight <= side.clientHeight,
        hittable: [...cars, time].every((e) => {
          const b = e?.getBoundingClientRect();
          return b && b.width >= 44 && b.height >= 44 && e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        }) };
    });
    check('568x320: all four cars and time are separate, visible and tappable', choices.count === 4 && choices.timeSeparate && choices.fits && choices.hittable, JSON.stringify(choices));
    for (const [w, h] of [[844, 390], [568, 320], [667, 375], [740, 360], [932, 430]]) {
      await page.setViewportSize({ width: w, height: h }); await sleep(400);
      const tag = `${w}x${h}`;
      if (w !== 844) { await page.evaluate(() => window.__sample.shell.resume('test')); await sleep(600); }
      else { // the start card, then the start tap
        const s = await page.evaluate(PHONE);
        check(`${tag}: Play shows without scrolling, inside the safe area`, s.state === 'title' && s.main.b <= s.card.b && inside(s.card, s.safe), JSON.stringify({ card: s.card, play: s.main }));
        check(`${tag}: the start card says the game has sound`, s.sound);
        await page.screenshot({ path: path.join(out, 'start-card-phone-844.png') });
        await page.tap('.ui-shell-card.show .ui-shell-btn'); await sleep(900);
        const fs = await page.evaluate(() => /** @type {any} */ (window).__fs);
        check('phone: the start tap asks for fullscreen and the landscape lock', fs.full === 1 && fs.lock === 1, JSON.stringify(fs));
      }
      let s = await page.evaluate(PHONE);
      const all = [...s.controls, ...s.hud], over = [];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (hit(all[i], all[j])) over.push(`${all[i].id} / ${all[j].id}`);
      check(`${tag}: HUD and touch controls do not overlap`, s.state === 'playing' && over.length === 0, list(over));
      check(`${tag}: MAP clears the Peachtree cross street`, s.controls.some((e) => e.id === 'MAP')
        && inside(s.longLabel, s.safe) && s.controls.every((e) => !hit(e, s.longLabel)));
      const outside = all.filter((e) => !inside(e, s.safe)).map((e) => e.id);
      check(`${tag}: nothing under the notch or the home indicator`, outside.length === 0, list(outside));
      const small = s.controls.filter((c) => Math.min(c.w, c.h) < 44).map((c) => `${c.id} ${c.w}x${c.h}`);
      check(`${tag}: touch buttons at least 44 px`, small.length === 0, list(small));
      const c = Object.fromEntries(s.controls.map((e) => [e.id, e]));
      check(`${tag}: RST at least 30 px from GAS and from the pause button`, gap(c.RST, c.GAS) >= 30 && gap(c.RST, c.pause) >= 30, `${gap(c.RST, c.GAS).toFixed(0)} / ${gap(c.RST, c.pause).toFixed(0)} px`);
      check(`${tag}: HUD text at least 7 px`, s.font >= 7, `${s.font.toFixed(1)} px`);
      await page.tap('.ui-shell-pause'); await sleep(700);
      await page.evaluate(() => Promise.all(document.querySelector('.ui-shell-card.show')?.getAnimations().map((x) => x.finished) || [])); // slid into place (0.45 s, longer on a machine without a GPU)
      s = await page.evaluate(PHONE);
      check(`${tag}: Resume shows without scrolling`, s.state === 'paused' && s.main.b <= s.card.b && inside(s.card, s.safe), JSON.stringify({ card: s.card, resume: s.main }));
      const tiny = s.targets.filter((t) => t.h < 44).map((t) => `${t.id} ${t.w.toFixed(0)}x${t.h.toFixed(0)}`);
      check(`${tag}: pause card targets at least 44 px tall`, tiny.length === 0, list(tiny));
      if (w === 844) await page.screenshot({ path: path.join(out, 'pause-card-phone-844.png') });
    }
    // the Time of day: shown on both cards, a pick moves the hour and is saved, the link wins over it
    const TOD = () => {
      const g = window.__sample.game, a = g.world.atmo, sel = (id) => document.getElementById(id);
      return { start: !!(sel('ui-shell-time-start') && g.shell.startCard.contains(sel('ui-shell-time-start'))), pause: !!(sel('ui-shell-time') && g.shell.pauseCard.contains(sel('ui-shell-time'))),
        options: sel('ui-shell-time') ? [...sel('ui-shell-time').options].map((o) => o.value).join(',') : '', value: sel('ui-shell-time') && sel('ui-shell-time').value,
        clock: !!sel(`ui-shell-${g.clock.key}`), hours: a.hours, el: a.sunEl * 180 / Math.PI, dark: a.darkness, saved: JSON.parse(localStorage.getItem('atlanta-drive.settings') || '{}').values || {} };
    };
    let t = await page.evaluate(TOD);
    check('time of day: a select on the start and the pause card, six choices, a clock switch', t.start && t.pause && t.options === 'city,morning,noon,golden,dusk,night' && t.clock, JSON.stringify(t));
    await page.selectOption('#ui-shell-time', 'night'); await sleep(300);
    t = await page.evaluate(TOD);
    check('time of day: Night puts the sun 30 degrees down and is saved', Math.abs(t.el + 30) < 0.1 && t.dark > 0.9 && t.saved.time === 'night', `${t.el.toFixed(1)} deg, darkness ${t.dark.toFixed(2)}, saved ${t.saved.time}`);
    await page.goto(page.url().replace(/\?.*$/, '') + '?t=noon');
    await page.waitForFunction(() => window.__sample && window.__sample.ready, null, { timeout: 240000 });
    t = await page.evaluate(TOD);
    check('time of day: ?t=noon (the sun at its highest) wins over the saved Night, which stays saved', Math.abs(t.el - 46) < 0.1 && t.value === 'night' && t.saved.time === 'night', `${t.el.toFixed(1)} deg, select ${t.value}`);
    check('phone: no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
} catch (e) {
  failed++;
  console.log(`FAIL  ${e.stack || e}`);
} finally {
  await browser.close();
  await vite.close();
}
console.log(`\nscreenshots: ${out}`);
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
