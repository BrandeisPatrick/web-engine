// embedScene: one 3D scene inside an ordinary web page, without slowing the page down.
//
//   <div id="car"><img src="car.webp" width="1600" height="900" alt="A red hatchback, seen from the front left"></div>
//
//   import { embedScene } from '@vibe/engine/web';
//   const car = embedScene(document.getElementById('car'), {
//     scene: () => import('./car-scene.js'),       // its own chunk: three.js and the engine load with it, not before
//     label: 'A red hatchback turning slowly',     // what someone who cannot see the scene is told
//   });
//
//   // car-scene.js
//   export default async function ({ container, still }) { ...build it...; return { engine }; }
//
// What happens, in order:
//   1. The page's own picture (whatever the host element holds) shows at once: it is the poster, and the fallback.
//   2. Once the page has loaded, the browser is idle and the host is near the screen (start: 'visible'), or the visitor
//      asks (start: 'click'), `scene()` is called and its default export builds the scene into `container`.
//   3. The first frames are drawn out of sight (engine.warmUp()); only then does the canvas fade in over the picture,
//      which is hidden once it is covered (a see-through canvas would show both). Give the host the picture's shape
//      (aspect-ratio), and the two line up; `npx web-engine poster` draws that picture.
//   4. The loop runs only while the host is on screen, the tab is in front and the visitor has not paused it.
// Anything that goes wrong (no WebGL2, a failed download, an exception, a lost context) leaves the picture as it was.
//
// The 3D is not loaded by itself on a data-saving or 2G connection: the button offers it. It is not loaded at all
// where WebGL2 is missing or drawn by the processor (a software renderer: seconds a frame); `software: true`, or
// ?embed=force in the page's address (for tests on machines without a GPU), loads it there too.
// With prefers-reduced-motion the scene is drawn once and stands still (`still: true` for the scene's function) until
// the visitor presses Play. Moving content needs a way to stop it (WCAG 2.2.2), so a Pause / Play button is there by
// default: a real <button> after the canvas in the tab order, class `vibe-embed-button`, style it as you like.
//
// The host gets `data-embed="<state>"` (the tests and your CSS read it) and must have a size of its own: the canvas
// fills it. A host that is `position: static` becomes `relative`.
//
// States: 'poster' (nothing loaded yet), 'loading', 'live' (moving), 'paused' (by the visitor or by you), 'still'
// (reduced motion: one drawn frame), 'skipped' (see `reason`), 'failed' (see `reason`), 'disposed'.

/** @typedef {'poster'|'loading'|'live'|'paused'|'still'|'skipped'|'failed'|'disposed'} EmbedState */
/**
 * What the scene module's default export gets.
 * @typedef {object} SceneContext
 * @property {HTMLElement} container  where the canvas goes (`new Engine({ container })`, `createStage({ container })`)
 * @property {boolean} still          true with prefers-reduced-motion: no movement by itself
 * @property {AbortSignal} signal     aborted when the embed is disposed while the scene is still loading
 */
/**
 * What it returns: the engine (not started: embedScene starts and stops it) and, optionally, `setMotion(on)` (called
 * when the visitor presses Play on a still scene) and `dispose()` (default: engine.dispose()).
 * @typedef {{ engine: any, setMotion?: (on: boolean) => void, dispose?: () => void, [key: string]: any }} EmbeddedScene
 */
/**
 * @typedef {object} EmbedOptions
 * @property {() => Promise<any>} scene  `() => import('./scene.js')`: a module whose default export builds the scene, or a
 *   promise of that function
 * @property {string} label              the scene in one sentence, for people who cannot see it
 * @property {'visible'|'click'} [start='visible']  load when near the screen, or only on the button
 * @property {boolean} [button=true]     the Pause / Play button; with false give the visitor another way to stop it
 * @property {string} [invite='View in 3D']  the button's words while there is only a picture
 * @property {boolean} [software=false]  also load where a software renderer draws
 * @property {string} [margin='200px']   how near the screen counts as near
 * @property {(state: EmbedState, reason: string, handle: EmbedHandle) => void} [onState]  every change of state; never
 *   called before embedScene has returned
 */
/**
 * @typedef {object} EmbedHandle
 * @property {EmbedState} state
 * @property {string} reason               why it was skipped or failed, else ''
 * @property {EmbeddedScene | null} scene  what your scene function returned, once it is drawn
 * @property {Promise<EmbedState>} ready   settles once: 'live', 'still', 'paused', 'skipped', 'failed' or 'disposed'
 * @property {() => Promise<EmbedState>} play   load it if needed, then run
 * @property {() => void} pause
 * @property {() => void} draw             one frame now (after you changed something in a paused or still scene)
 * @property {() => void} dispose          the scene goes, the picture stays
 */

const CSS = `
.vibe-embed-layer{position:absolute;inset:0;opacity:0;transition:opacity .4s}
.vibe-embed-picture{visibility:hidden;transition:visibility 0s .4s}
.vibe-embed-layer.is-drawn{opacity:1}
.vibe-embed-layer canvas{display:block}
.vibe-embed-layer:focus-visible{outline:3px solid currentColor;outline-offset:-3px}
.vibe-embed-button{position:absolute;right:12px;bottom:12px;z-index:1;min-width:44px;min-height:44px;padding:0 16px;border:1px solid transparent;border-radius:22px;background:rgba(18,20,24,.78);color:#fff;font:600 14px/1 system-ui,sans-serif;cursor:pointer}
.vibe-embed-button.is-invite{right:50%;bottom:50%;transform:translate(50%,50%);display:flex;align-items:center;gap:12px;min-height:56px;padding:0 28px 0 24px;border-radius:28px;font-size:17px;white-space:nowrap}
.vibe-embed-button.is-invite[hidden]{display:none}
.vibe-embed-button.is-invite::before{content:'';border:solid transparent;border-width:8px 0 8px 13px;border-left-color:currentColor}
.vibe-embed-button:hover{background:rgba(18,20,24,.94)}
.vibe-embed-button:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 6px #121418}
.vibe-embed-button[aria-disabled=true]{cursor:default}
.vibe-embed-note{position:absolute;left:12px;right:12px;bottom:12px;z-index:1;margin:0;padding:12px 16px;border-radius:12px;background:rgba(18,20,24,.88);color:#fff;font:400 15px/1.4 system-ui,sans-serif}
.vibe-embed-note.is-quiet{width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}
@media print{.vibe-embed-layer,.vibe-embed-button,.vibe-embed-note{display:none!important}.vibe-embed-picture{visibility:visible!important}}
@media (prefers-reduced-motion:reduce){.vibe-embed-layer,.vibe-embed-picture{transition:none}}`;
let styled = false, count = 0;
function addStyle() {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.prepend(s); // first, so the page's own rules win
}

/** Why this browser should not draw the scene at all: '' when it can. */
function cannotDraw(software) {
  let gl = null;
  try { gl = document.createElement('canvas').getContext('webgl2'); } catch { /* blocked */ }
  if (!gl) return 'no WebGL2';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext(); // browsers allow few contexts: give the probe's back
  return !software && /swiftshader|llvmpipe|softpipe|basic render/i.test(name) ? 'software renderer' : '';
}

const loaded = () => (document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => window.addEventListener('load', () => r(), { once: true })));
const idle = () => new Promise((r) => (window.requestIdleCallback ? window.requestIdleCallback(() => r(), { timeout: 2500 }) : setTimeout(r, 300)));

/**
 * Put a 3D scene into `host` (see the file header).
 * @param {HTMLElement} host  an element with a size, holding the picture to show first
 * @param {EmbedOptions} options
 * @returns {EmbedHandle}
 */
export function embedScene(host, options) {
  if (!host || !host.appendChild) throw new Error('embedScene: the first argument must be the element to draw in (is the script running before the element exists?)');
  const { scene: load, label, start = 'visible', button = true, invite = 'View in 3D', margin = '200px', onState } = options || /** @type {any} */ ({});
  if (typeof load !== 'function') throw new Error("embedScene: `scene` must be a function that imports the scene, e.g. () => import('./scene.js')");
  if (!label) throw new Error('embedScene: `label` is missing: one sentence that tells people who cannot see the scene what it shows');
  if (start !== 'visible' && start !== 'click') throw new Error(`embedScene: start must be 'visible' or 'click', not '${start}'`);
  addStyle();
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

  const force = /[?&]embed=force\b/.test(location.search);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const net = /** @type {any} */ (navigator).connection || {};
  const abort = new AbortController();
  let born = false, asked = false, layer = null, wanted = true, onScreen = false, building = null, settle;
  /** @type {EmbedHandle} */
  const handle = {
    state: 'poster', reason: '', scene: null,
    ready: new Promise((r) => { settle = r; }),
    async play() {
      wanted = true;
      if (handle.state === 'disposed' || handle.state === 'failed') return handle.state;
      await (building ||= build());
      if (!handle.scene) return handle.state;
      if (still) handle.scene.setMotion?.(true);
      set('live'); run();
      return handle.state;
    },
    pause() {
      wanted = false;
      if (handle.scene && handle.state !== 'failed') { set('paused'); run(); }
    },
    draw() {
      const e = handle.scene && handle.scene.engine;
      if (e && !e.contextLost) e.tick(0);
    },
    dispose() {
      if (handle.state === 'disposed') return;
      abort.abort(); clear(); seen.disconnect(); near.disconnect(); sized.disconnect(); btn?.remove(); note.remove();
      set('disposed');
    },
  };

  // what happens after the button was pressed, for screen readers; seen by everyone when there will be no 3D
  const note = Object.assign(document.createElement('p'), { className: 'vibe-embed-note is-quiet' });
  note.setAttribute('role', 'status'); note.tabIndex = -1;
  let btn = null;
  if (button) {
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'vibe-embed-button'; btn.hidden = true;
    btn.addEventListener('click', () => { if (handle.state === 'loading') return; if (handle.state === 'live') handle.pause(); else { asked = true; handle.play(); } });
    host.append(btn, note);
  }
  function set(state, reason = '') {
    handle.state = state; handle.reason = reason;
    host.dataset.embed = state;
    if (btn) {
      const final = state === 'failed' || state === 'disposed' || (state === 'skipped' && !/connection|data/.test(reason));
      const focused = document.activeElement === btn;
      btn.hidden = final || (state === 'poster' && start !== 'click') || (state === 'loading' && !asked); // nobody waits for what they did not ask for
      btn.setAttribute('aria-disabled', String(state === 'loading')); // not `disabled`: that throws a keyboard's focus away
      if (asked) {
        note.textContent = state === 'loading' ? 'Loading 3D' : final ? (/download/.test(reason) ? 'The 3D could not be downloaded. Reload the page to try again.' : 'This browser cannot show the 3D, so the picture stays.') : handle.scene ? '3D ready' : '';
        note.classList.toggle('is-quiet', !final || state === 'disposed');
        if (focused && final) note.focus(); // (the button goes: the keyboard's place on the page stays)
      }
      btn.textContent = state === 'live' ? 'Pause' : state === 'loading' ? 'Loading…' : handle.scene ? 'Play' : invite;
      btn.classList.toggle('is-invite', !handle.scene && !final && (start === 'click' || asked)); // in the middle of the picture, until there is a scene
    }
    if (state !== 'poster' && state !== 'loading') settle(state);
    if (onState) { if (born) onState(state, reason, handle); else queueMicrotask(() => onState(state, reason, handle)); } // (the page's `const h = embedScene(...)` has its value by then)
  }
  const run = () => { // the loop: only while it is wanted, on screen and moving
    const e = handle.scene && handle.scene.engine;
    if (!e) return;
    if (wanted && onScreen && handle.state === 'live') e.start(); else e.stop();
  };
  const pictures = (under) => { for (const c of host.children) if (/^(img|picture|svg|video)$/i.test(c.tagName)) c.classList.toggle('vibe-embed-picture', under); };
  const clear = () => {
    pictures(false);
    const s = handle.scene; handle.scene = null;
    try { if (s) { if (s.dispose) s.dispose(); else s.engine.dispose(); } } catch (e) { console.warn('[embed] dispose', e); }
    layer?.remove(); layer = null;
  };
  const fail = (why) => {
    if (handle.state === 'disposed' || handle.state === 'failed') return;
    console.warn(`[embed] the picture stays: ${why}`);
    clear(); set('failed', why);
  };

  async function build() {
    const why = cannotDraw(options.software || force);
    if (why) { set('skipped', why); return; }
    set('loading');
    try {
      const mod = await load().catch((e) => { throw new Error(`download failed: ${e && e.message ? e.message : e}`); }), make = typeof mod === 'function' ? mod : mod && mod.default;
      if (typeof make !== 'function') throw new Error('the scene module has no default export function');
      if (abort.signal.aborted) return;
      layer = document.createElement('div');
      layer.className = 'vibe-embed-layer';
      layer.setAttribute('role', 'img'); layer.setAttribute('aria-label', label);
      layer.id = `vibe-embed-${++count}`; btn?.setAttribute('aria-describedby', layer.id); // which scene a "Pause" belongs to
      layer.inert = true; // nobody tabs to, or hears of, a scene that is not drawn yet
      host.insertBefore(layer, btn);
      const made = await make({ container: layer, still, signal: abort.signal });
      if (!made || !made.engine) throw new Error('the scene function must return { engine }');
      if (abort.signal.aborted) { if (made.dispose) made.dispose(); else made.engine.dispose(); return; }
      const e = made.engine;
      e.onContextLost = () => fail('the browser took the graphics context away');
      e.onFrameError = (err) => fail(err && err.message ? err.message : String(err));
      e.resize();
      await e.warmUp();
      if (abort.signal.aborted || e.contextLost) return;
      handle.scene = made;
      layer.classList.add('is-drawn'); layer.inert = false; pictures(true);
      set(!wanted ? 'paused' : still ? 'still' : 'live');
      run();
    } catch (err) { fail(err && err.message ? err.message : String(err)); }
  }

  const seen = new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; run(); });
  const near = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    near.disconnect();
    loaded().then(idle).then(() => { if (handle.state === 'poster') building ||= build(); });
  }, { rootMargin: margin });
  const sized = new ResizeObserver(() => { const e = handle.scene && handle.scene.engine; if (e && host.clientWidth && host.clientHeight) { e.resize(); if (handle.state !== 'live') handle.draw(); } });
  set('poster');
  seen.observe(host); sized.observe(host);
  if (start === 'visible') {
    const slow = net.saveData ? 'data saver is on' : /2g/.test(net.effectiveType || '') ? 'slow connection' : '';
    if (slow && !force) set('skipped', slow); else near.observe(host);
  }
  born = true;
  Object.defineProperty(host, 'embed', { value: handle, configurable: true }); // for tests and the console
  return handle;
}
