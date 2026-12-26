// GameShell: the front door of a game in one object. A loading bar that keeps moving, then a start card (title, one
// help line, one button) over the live scene, blurred and dimmed, which clears in about a second on start; pause with
// volume and the game's own toggles and sliders; a Graphics card (presets and single options, GraphicsMenu.js) from both,
// all saved. The start click is also the audio gesture: the shell calls audio.start() inside it.
//
//   const shell = new GameShell({ title: 'My Game', controls: [['W A S D', 'Move'], ['Space', 'Jump']],
//     storageKey: 'my-game', quality: Q, defaults: { volume: 0.7 } });     // the loading bar shows now
//   shell.setProgress(0.4, 'Textures');                                     // around your loads
//   shell.use({ engine, postfx, audio: bus, inputs: [input] });            // once they exist (or pass them above)
//   await shell.ready();     // the warm-up under the bar, engine.start(), a live frame, then the card (no click wait)
//   shell.onStart(() => { ... }); shell.onPause((paused) => { ... }); shell.state;  // 'loading'|'title'|'playing'|'paused'|'ended'
//   shell.end({ title: '0:44.80', lines: ['New best time'], again: reset });  // the end card; its button (or R) calls reset
//   boot().catch((e) => shell.error(`Failed to start: ${e.message}`));      // a boot error on the loading screen
//   shell.settings.get('volume'); shell.settings.on('assist', (on) => { input.assist.enabled = on; });
//   shell.addToggle('assist', 'Steering assist'); shell.addSlider('fov', 'Field of view', { min: 50, max: 90, step: 1 });
//   shell.addSelect('time', 'Time of day', [['noon', 'Noon'], ['night', 'Night']], { start: true }); // also on the start card
//
// What it does to the other layers, by duck typing only (each call is skipped when the method or field is missing):
//   - audio: start() inside the start click (or key), setVolume(v) from the saved volume, setPaused(on) on pause and
//     resume. With the card skipped, unlockOnGesture() instead (no gesture happened yet). ready() runs prepare() under
//     the loading bar, alongside the warm-up (AudioBus "Start without a stall": the context and a SoundBank's loop
//     samples, which made the start click or the first key stall for 170-240 ms).
//   - inputs: each one's `enabled` is false while the card or the pause card is up (CharacterInput, VehicleInput and
//     InputMap all have it). A key that started the game re-enables them only once it is released (no jump on start).
//   - engine: ready() runs engine.warmUp() under the loading bar, labelled 'Getting ready…' (core Engine,
//     "Start-up": the first frames drawn at dt 0 and finished on the GPU, so the first live frame does not stall on a
//     phone; ?bench=1 warms up as the demos' bench pages do, { systems: false, frames: 12 }; use({ states }) passes
//     warmUp's `states` on), then engine.start(), and
//     shows the card once the loop has drawn a frame. So a game ends boot() with `await shell.ready()` and does not call
//     engine.start() itself (an engine already started is fine: start() returns early). An engine without warmUp gets
//     renderer.compileAsync(scene, camera) instead. engine.clock.pause() / resume() while paused (the loop keeps
//     rendering, systems get dt 0); the canvas, engine.renderer.domElement, is blurred behind the cards. The shell
//     never calls engine.stop(), and start() only that once.
//   - quality: from resolveQuality(). Its `graphics` controller (core/Graphics.js) gets the engine and postfx, and the
//     Graphics card shows it over the unblurred picture, so a player sees what a choice does. What needs a reload says so;
//     `onReload(graphics)` instead of the reload lets a game save where the player is first.
//     The frame rate is the tier's (engine.frameRate, 30); `?fps=30|0` replaces it, and an automated browser runs
//     uncapped (shellState.forcedFrameRate), so every measuring script measures as before.
// Lost WebGL context (the canvas's webglcontextlost, or engine.contextLost after the warm-up): the engine stops and shows
// its Reload notice (Engine showContextLost; it sits above every shell element). The shell steps aside: the cards, the
// pause button and a loading screen still up go away, the canvas stays veiled, the inputs stay off and the audio is
// paused. `shell.lost` is true; start(), pause(), resume() and the keys, the pad and auto-pause do nothing afterwards.
// error(text): a boot error on the loading screen (the bar turns red); once it is gone, the engine's error line.
// Pause: Esc or P, the gamepad's Start button, the round pause button (top right while playing, on every device: the
// only visible way to pause and reach the settings once the start card is gone or skipped), and by itself when the
// tab is hidden or the pointer lock is lost while playing. Esc or P again, or Resume, resumes. In the title, Enter or
// Space (or the pad's A / Start) starts. The cards trap Tab focus and focus their button; focus rings are visible.
// URL: ?autostart=1 and ?bench=1 skip the card (the shell goes straight to playing at ready()); with ?bench=1 the shell
// never pauses by itself. window.__sample.ready never waits on the card: set it after `await shell.ready()`.
// prefers-reduced-motion: the blur and the cards switch without a transition.
// landscape: true (opt-in): a touch screen held upright gets a "turn your phone sideways" notice over everything, the
// loading screen included. Play pauses under it and resumes by itself once the phone is turned; a game the player
// paused stays paused. Never with ?bench=1. The start tap and the Resume tap also ask for fullscreen and lock the
// screen to landscape where the browser has both (Android Chrome: the address bar no longer takes the screen; iPhone
// Safari has neither): feature-tested, failures ignored.
// A phone held sideways (landscape, at most 500 px tall): the cards turn into two columns, the title and the main button
// on the left, an element of class `ui-shell-side` on the right (the pause card's settings are one; it scrolls by
// itself), so Play and Resume show without scrolling. The shell keeps clear of the safe-area insets (a notch), and on a
// touch screen the pause card's sliders, switches and rows are at least 44 px tall.
// soundNote: 'This game has sound' (opt-in): a line with a speaker on the loading screen and under the start button, so
// a player can turn the volume down before the sound starts.
// Settings are saved under `${storageKey}.settings` (Settings.js); `volume` is always there (default 0.7).
import { injectTheme, injectStyle } from './theme.js';
import { LoadingScreen } from './LoadingScreen.js';
import { buildTierRows, chooseTier, injectQualityStyle } from './QualityMenu.js';
import { GraphicsMenu } from './GraphicsMenu.js';
import { createSettings } from './Settings.js';
import { GRAPHICS_PRESETS } from '../core/Graphics.js';
import { ShellState, skipStartCard, isBenchRun, forcedFrameRate } from './shellState.js';

const CSS = `
.ui-shell{position:fixed;inset:0;z-index:60;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;
  padding:max(16px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) max(16px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));
  box-sizing:border-box;color:var(--ui-text);font-family:var(--ui-font);pointer-events:none;-webkit-font-smoothing:antialiased}
.ui-shell *{box-sizing:border-box}
.ui-shell.open{pointer-events:auto}
.ui-shell-card{grid-area:1/1;width:min(400px,100%);max-height:100%;overflow:auto;padding:28px 28px 24px;
  text-align:center;opacity:0;visibility:hidden;transform:translateY(6px);
  transition:opacity .45s ease,transform .45s ease,visibility 0s linear .45s}
.ui-shell-card.show{opacity:1;visibility:visible;transform:none;transition:opacity .45s ease,transform .45s ease}
.ui-shell-card h1,.ui-shell-card h2{margin:0;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:#fff}
.ui-shell-card h1{font-size:26px;line-height:1.2}
.ui-shell-card h2{font-size:15px;letter-spacing:.24em}
.ui-shell-card #ui-shell-end-title{font-size:34px;font-weight:300;letter-spacing:.04em;text-transform:none;line-height:1.2}
#ui-shell-end-lines{margin-bottom:20px}
.ui-shell-sub{margin:8px 0 0;font-size:14px;font-weight:300;color:var(--ui-mute)}
.ui-shell-help{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;margin:18px 0 0;font-size:13px;
  line-height:20px;font-weight:300;color:var(--ui-mute)}
.ui-shell-help[hidden]{display:none}
.ui-shell-help span{white-space:nowrap}
.ui-shell-help kbd{display:inline-block;margin-right:5px;padding:0 6px;border:1px solid rgba(255,255,255,.28);
  border-radius:5px;font:inherit;font-size:12px;line-height:18px;color:#fff}
.ui-shell-btn{display:block;width:100%;margin:22px 0 0;padding:13px 18px;border-radius:12px;cursor:pointer;
  border:1px solid rgba(var(--ui-accent-rgb),.9);background:rgba(var(--ui-accent-rgb),.82);color:#fff;
  font:inherit;font-size:15px;font-weight:500;letter-spacing:.12em;text-transform:uppercase}
.ui-shell-btn:hover{background:rgba(var(--ui-accent-rgb),.95)}
.ui-shell button:focus-visible,.ui-shell input:focus-visible,.ui-shell a:focus-visible{outline:2px solid #fff;outline-offset:3px}
.ui-shell-rows{margin:18px 0 0;text-align:left}
.ui-shell-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 0;
  border-top:1px solid rgba(255,255,255,.08);font-size:14px;font-weight:400}
.ui-shell-row label{flex:0 0 auto}
.ui-shell-row .val{min-width:3ch;text-align:right;color:var(--ui-mute);font-variant-numeric:tabular-nums;font-size:13px}
.ui-shell-row select{font:inherit;font-size:13px;color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:4px 8px}
.ui-shell button:focus-visible,.ui-shell select:focus-visible{outline:2px solid #fff;outline-offset:3px}
.ui-shell-row input[type=range]{flex:1 1 auto;min-width:0;max-width:170px;accent-color:var(--ui-accent);height:28px;margin:0}
.ui-shell-sw{position:relative;width:42px;height:24px;flex:0 0 auto;border-radius:999px;cursor:pointer;padding:0;
  border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);transition:background .2s}
.ui-shell-sw::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;
  opacity:.75;transition:transform .2s}
.ui-shell-sw[aria-checked="true"]{background:rgba(var(--ui-accent-rgb),.8);border-color:rgba(var(--ui-accent-rgb),.9)}
.ui-shell-sw[aria-checked="true"]::after{transform:translateX(18px);opacity:1}
.ui-shell-row .ui-shell-open{display:inline-flex;align-items:center;gap:8px;min-height:32px;margin:-4px 0;padding:0 12px;border:1px solid rgba(255,255,255,.18);
  border-radius:8px;background:rgba(255,255,255,.08);color:inherit;font:inherit;font-size:13px;cursor:pointer}
.ui-shell-open::after{content:"";width:6px;height:6px;border:solid currentColor;border-width:1.4px 1.4px 0 0;transform:rotate(45deg);opacity:.8}
.ui-shell-open:hover{background:rgba(255,255,255,.14)}
.ui-shell-card.gfx{padding-top:22px}
.ui-shell-card.gfx h2{margin:0 0 16px}
.ui-shell-card.gfx .ui-shell-btn{margin-top:16px}
.ui-shell-card.gfx{display:flex;flex-direction:column} /* the options scroll; the reload and Done stay in view */
.ui-shell-card.gfx>*{flex:0 0 auto}
.ui-shell-card.gfx>.ui-shell-side{flex:0 1 auto;min-height:0;overflow:auto;margin:-4px;padding:4px}
@media (min-width:900px){.ui-shell-card.gfx{justify-self:end;margin-right:8px}}
.ui-shell-q{margin:14px 0 0;padding-top:14px;border-top:1px solid rgba(255,255,255,.08);text-align:left}
.ui-shell-q .ui-q-title{margin:0 0 10px}
.ui-shell-q .ui-q-note{margin:0}
.ui-shell-pause{position:fixed;z-index:45;width:44px;height:44px;border-radius:50%;display:none;place-items:center;cursor:pointer;padding:0;color:var(--ui-text);
  pointer-events:auto}
.ui-shell-pause.show{display:grid}
body.ui-shell-carded .ui-touch{display:none}
@media (max-height:500px){body.ui-shell-carded .ui-root{visibility:hidden}}
.ui-shell-pause.tr{top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right))}
.ui-shell-pause.tl{top:max(14px,env(safe-area-inset-top));left:max(14px,env(safe-area-inset-left))}
.ui-shell-pause.tc{top:max(14px,env(safe-area-inset-top));left:calc(50% - 22px)}
.ui-shell-pause svg{width:18px;height:18px}
.ui-shell-pause:focus-visible{outline:2px solid #fff;outline-offset:2px}
canvas.ui-shell-canvas{transition:filter 1s ease,transform 1s ease}
canvas.ui-shell-veil{filter:blur(1vmax) brightness(.5);transform:scale(1.06)}
canvas.ui-shell-veil.paused{filter:blur(.6vmax) brightness(.55);transform:scale(1.03)}
.ui-shell-rotate{position:fixed;inset:0;z-index:110;display:none;flex-direction:column;align-items:center;justify-content:center;
  gap:14px;padding:24px;background:#06080c;color:var(--ui-text);font-family:var(--ui-font);text-align:center;touch-action:none}
.ui-shell-rotate svg{width:56px;height:56px;animation:ui-shell-turn 2.4s ease-in-out infinite}
.ui-shell-rotate h2{margin:0;font-size:17px;font-weight:500;letter-spacing:.06em;color:#fff}
.ui-shell-rotate p{margin:0;max-width:34ch;font-size:14px;line-height:1.45;font-weight:300;color:var(--ui-mute)}
.ui-shell-rotate progress{width:200px;height:4px;accent-color:var(--ui-accent)}
.ui-shell-back{display:block;padding:12px 0;font-size:13px;line-height:20px;text-align:center;color:inherit;text-underline-offset:3px}
@keyframes ui-shell-turn{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}
@media (orientation:portrait) and (pointer:coarse){.ui-shell-rotate{display:flex}}
@media (forced-colors:active){
  .ui-shell-sw::after{background:ButtonText}
  .ui-shell-sw[aria-checked="true"]{outline:2px solid Highlight;outline-offset:2px}.ui-shell-sw[aria-checked="true"]::after{background:Highlight}
}
@media (prefers-reduced-motion:reduce){
  .ui-shell-rotate svg{animation:none;transform:rotate(-90deg)}
  canvas.ui-shell-canvas,.ui-shell-card,.ui-shell-card.show,.ui-shell-sw,.ui-shell-sw::after{transition:none}
}
@media (max-width:420px){.ui-shell-card{padding:22px 18px 18px}.ui-shell-card h1{font-size:22px}}
.ui-shell-snd{display:flex;align-items:center;justify-content:center;gap:7px;margin:14px 0 0;font-size:12px;font-weight:300;
  letter-spacing:.04em;color:var(--ui-mute)}
.ui-shell-snd svg{width:15px;height:15px;flex:0 0 auto}
@media (pointer:coarse){
  .ui-shell-row{min-height:44px}
  .ui-shell-row select,.ui-shell-row .ui-shell-open{min-height:44px}
  .ui-shell-row input[type=range]{height:44px}
  .ui-shell-sw::before{content:"";position:absolute;inset:-11px -6px}
}
@media (orientation:landscape) and (max-height:500px) and (min-width:560px){
  .ui-shell-card{padding:18px 22px}
  .ui-shell-card h1{font-size:22px}
  .ui-shell-help{margin-top:12px}
  .ui-shell-btn{margin-top:16px;padding:12px 18px}
  .ui-shell-card:has(>.ui-shell-side){width:min(760px,100%);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr);
    grid-template-rows:repeat(7,auto) minmax(0,1fr);column-gap:26px;align-content:start}
  .ui-shell-card:has(>.ui-shell-side)>*{grid-column:1}
  /* Leave room for the switch's extended touch target. */
  .ui-shell-card>.ui-shell-side{grid-column:2;grid-row:1/-1;min-height:0;overflow:auto;margin:0;padding-right:6px}
  .ui-shell-side>.ui-shell-rows{margin-top:0}
  .ui-shell-card.gfx h2{margin:0}
  .ui-shell-card.gfx>.ui-shell-side{margin:0;padding:3px 6px 3px 3px}
  .ui-shell-card.gfx .ui-gfx-presets{grid-template-columns:repeat(4,1fr)}
}
`;
const PHONE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.6h2"/></svg>';
const SOUND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';

/**
 * @typedef {object} GameShellOptions
 * @property {string} [title='']  the game's name (start card and loading screen)
 * @property {string} [subtitle]  one short line under the title
 * @property {Array<[string, string]>} [controls]  [key, action] pairs for the help line, e.g. [['W A S D', 'Drive']];
 *   ['Esc', 'Pause'] is added unless a pair already names Esc
 * @property {string} [touchHelp]  the help line on touch screens instead of the key list
 * @property {{ href: string, label: string }} [back]  a link out of the game (all games, the shop's page) on the start and
 *   pause cards and under the "turn your phone" notice
 * @property {string} [startLabel='Play']  the start button's text
 * @property {any} [engine]  the Engine (warmUp, start, frameCount, contextLost, clock, renderer, scene, camera are used)
 * @property {any} [audio]  an AudioBus or anything with start() / setVolume(v) / setPaused(on)
 * @property {Array<{ enabled: boolean }>} [inputs]  inputs switched off behind the cards
 * @property {{ tier: string, recommended: string, storageKey?: string, graphics?: any }} [quality]  resolveQuality(): the
 *   Graphics card, from the start and the pause card
 * @property {(graphics: import('../core/Graphics.js').GraphicsControl) => void} [onReload]  the Graphics card's "Reload to
 *   apply": default graphics.reload(); a game that saves its place first calls it itself
 * @property {(tier: string) => void} [onQualityChange]  instead of the reload when a tier is picked
 * @property {string} [storageKey='game']  settings are saved under `${storageKey}.settings`
 * @property {Record<string, number | boolean | string>} [defaults]  setting defaults (volume: 0.7 unless given)
 * @property {number} [version=1]  settings version (bump to drop saved values)
 * @property {boolean} [loading=true]  show the loading screen (false: the game has its own)
 * @property {boolean} [autostart]  skip the start card (default: ?autostart=1 or ?bench=1 in the URL)
 * @property {boolean} [autoPause]  pause when the tab is hidden or the pointer lock is lost (default: true, false with ?bench=1)
 * @property {'auto' | boolean} [pauseButton=true]  the round pause button while playing: true on every device (it is
 *   the visible way into the pause card and its settings, also with ?autostart=1), 'auto' only on touch screens, false never
 * @property {'tr' | 'tl' | 'tc'} [pauseCorner='tr']  where it sits (top right, top left, top centre); QualityMenu's gear
 *   also defaults to top right: drop the gear (the tiers are in the pause card) or move one of them
 * @property {boolean} [landscape=false]  on a touch screen held upright: a "turn your phone sideways" notice over
 *   everything, play paused under it and resumed once the phone is turned; the start and Resume taps ask for
 *   fullscreen and a landscape lock where the browser has them (see header; never with ?bench=1)
 * @property {string} [soundNote]  a line with a speaker on the loading screen and under the start button, e.g.
 *   'This game has sound' (see header)
 * @property {HTMLElement} [parent=document.body]
 * @property {import('./Settings.js').SettingsStorage | null} [storage]  settings storage (default localStorage)
 */

/**
 * @typedef {object} GameShellParts  what use() / ready() accept once the game has built it
 * @property {any} [engine]
 * @property {any} [postfx]  the PostFX: graphics options change it while the game runs (without it they wait for a reload)
 * @property {any} [audio]
 * @property {Array<{ enabled: boolean }>} [inputs]  added to the inputs already known
 * @property {Array<() => (void | (() => void))>} [states]  engine.warmUp's `states`: game states compiled under the bar too
 * @property {() => Promise<any>} [last]  awaited under the bar after the warm-up, before the loop starts (core clearGarbage)
 */

const isTyping = (t) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') && t.type !== 'range');
const nextFrame = () => new Promise((res) => {
  let done = false; const fin = () => { if (!done) { done = true; res(); } };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fin);
  setTimeout(fin, 120); // a hidden tab runs no rAF: never hang ready() on it
});
const nextTask = () => new Promise((res) => setTimeout(res, 0));

export class GameShell {
  /** @param {GameShellOptions} [o] */
  constructor(o = {}) {
    injectTheme(); injectStyle('ui-shell', CSS);
    this.options = o;
    this.engine = null; this.audio = null;
    /** @type {Array<{ enabled: boolean }>} */
    this.inputs = [];
    this.quality = o.quality || null;
    this.bench = isBenchRun();
    this.skipCard = o.autostart ?? skipStartCard();
    this.autoPause = o.autoPause ?? !this.bench;
    /** @type {import('./Settings.js').Settings} */
    this.settings = createSettings(`${o.storageKey || 'game'}.settings`, { volume: 0.7, ...(o.defaults || {}) },
      { version: o.version ?? 1, ...(o.storage !== undefined ? { storage: o.storage } : {}) });
    this.settings.define('volume', 0.7, { min: 0, max: 1 });
    this.settings.on('volume', () => this._applyVolume());
    this._fsm = new ShellState();
    /** @type {Array<() => void>} */ this._startCbs = [];
    /** @type {Array<(paused: boolean) => void>} */ this._pauseCbs = [];
    this._pausedClock = false; this._holdKey = null; this._padPrev = 0; this._padRaf = 0;
    this._touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this._locked = false; this._readyP = null; this._canvas = null;
    this._disposers = [];
    /** True once the engine's WebGL context was lost (see header): the shell has stepped aside for the engine's notice. */
    this.lost = false;
    /**
     * engine.warmUp()'s result once ready() ran it, else null.
     * @type {{ frames: number, ms: number, compileMs: number, fence: string, lost: boolean } | null}
     */
    this.warm = null;
    this._lossCanvas = null;

    this.loading = o.loading === false ? null : new LoadingScreen({ title: o.title || '', label: 'Loading…', compositor: true, parent: o.parent });
    if (this.loading && o.soundNote) this.loading.el.append(this._soundNote(o.soundNote));
    this._build(o);
    this.use(o);
    this._listen();
    this._fsm.on((to, from, reason) => this._onState(to, from, reason));
  }

  /** @returns {import('./shellState.js').ShellStateName} 'loading' | 'title' | 'playing' | 'paused' | 'ended' */
  get state() { return this._fsm.state; }

  /**
   * Hand the shell what the game built after the constructor (each optional; inputs are added).
   * @param {GameShellParts} parts
   * @returns {this}
   */
  use(parts = {}) {
    if (parts.engine) { this.engine = parts.engine; this._watchLoss(); const f = forcedFrameRate(); if (f !== null && this.engine.setFrameRate) this.engine.setFrameRate(f); }
    if (this.quality && this.quality.graphics && (parts.engine || parts.postfx)) this.quality.graphics.use(parts);
    if (parts.audio) { this.audio = parts.audio; this._applyVolume(); }
    if (parts.inputs) for (const i of parts.inputs) if (i && !this.inputs.includes(i)) this.inputs.push(i);
    if (parts.states) this.states = parts.states;
    if (parts.last) this.last = parts.last;
    if (this.state !== 'playing') this._setInputs(false);
    return this;
  }

  /**
   * Move the loading bar (0..1) and optionally its label.
   * @param {number} p
   * @param {string} [label]
   */
  setProgress(p, label) {
    if (this.loading) this.loading.setProgress(p, label);
    const bar = this.rotateNotice && this.rotateNotice.querySelector('progress'); // (it covers the loading screen)
    if (bar) { bar.value = p; bar.hidden = p >= 1; }
    return this;
  }

  /**
   * Show a boot error: on the loading screen while it is up (the bar turns red and stops), else as the engine's
   * error line (engine.showNotice) when there is one. Logs nothing itself.
   * @param {string} text
   * @returns {this}
   */
  error(text) {
    if (this.loading) this.loading.error(text);
    else if (this.engine && typeof this.engine.showNotice === 'function') this.engine.showNotice(text, { kind: 'error' });
    return this;
  }

  /**
   * Finish loading under the loading bar: engine.warmUp() (the first frames drawn at dt 0 and finished on the GPU;
   * renderer.compileAsync on an engine without it), engine.start(), a frame of the loop drawn, then the start card (or
   * straight to playing when the card is skipped). Resolves once the card is up; it never waits for the click. After a
   * lost context it resolves without a card (see header). Safe to call more than once (the same promise). A warm-up
   * frame that throws rejects (the game's boot shows it).
   * @param {GameShellParts} [parts]  as use()
   * @returns {Promise<void>}
   */
  ready(parts) {
    if (parts) this.use(parts);
    if (this._readyP) return this._readyP;
    this._readyP = (async () => {
      this.setProgress(1, 'Getting ready…');
      const e = this.engine, r = e && e.renderer, a = this.audio;
      // the audio's slow parts under the bar too (audio.prepare(): the context, a SoundBank's loop samples), so neither
      // the start click nor the first key stalls on them. Begun a frame and two tasks into the warm-up, when the shaders
      // compile in parallel and the main thread mostly waits; awaited before the card
      const audioP = a && typeof a.prepare === 'function'
        ? nextFrame().then(nextTask).then(nextTask).then(() => a.prepare()).catch(() => {}) : null;
      if (e && typeof e.warmUp === 'function') {
        // bench: renderFn only, 12 frames (the page's state as loaded; every-2nd / 3rd / 4th-frame counters in phase)
        const states = this.states || [];
        this.warm = await e.warmUp(this.bench ? { systems: false, frames: 12, states } : { states });
      } else if (r && typeof r.compileAsync === 'function' && e.scene && e.camera) {
        try { await r.compileAsync(e.scene, e.camera); } catch { /* compile on first draw instead */ }
      }
      if (this.last) await this.last();
      if (e && typeof e.start === 'function') e.start(); // does nothing once running, or after a lost context
      // the card over a frame the loop drew: two paints at least, then until the loop has drawn twice (1.5 s at most:
      // a hidden tab runs no rAF). Not on a bench run: the page holds the loop until its poses (no card either)
      const f0 = e && typeof e.frameCount === 'number' ? e.frameCount : NaN, tw = performance.now();
      await nextFrame(); await nextFrame();
      while (e && !this.bench && !this.lost && !e.contextLost && e.frameCount < f0 + 2 && performance.now() - tw < 1500) await nextFrame();
      if (this.lost || (e && e.contextLost)) { this._onLost(); return; }
      if (audioP) await audioP;
      if (this.lost || (e && e.contextLost)) { this._onLost(); return; }
      this._canvas = (r && r.domElement) || null;
      if (this.graphicsMenu) this._graphicsRow(this._startSide ? this._startSide.querySelector(':scope > .ui-shell-rows') : null);
      const c = this._canvas;
      if (c) { // veiled at once behind the card (no 1 s fade in), the transition armed for the reveal
        if (!this.skipCard) c.classList.add('ui-shell-veil');
        void c.offsetWidth;
        c.classList.add('ui-shell-canvas');
      }
      if (this.skipCard) {
        if (this.audio && typeof this.audio.unlockOnGesture === 'function') this.audio.unlockOnGesture();
        this._fsm.go('playing', 'autostart');
      } else this._fsm.go('title', 'ready');
      if (this.loading) { const l = this.loading; this.loading = null; l.hide(this._reduced() ? 0 : 450); }
    })();
    return this._readyP;
  }

  /** Start the game from the title card (what the button does). Call it inside a user gesture for audio. */
  start(reason = 'api') {
    if (this.lost || this.state !== 'title') return false;
    const a = this.audio;
    if (a) { try { if (typeof a.start === 'function') a.start(); } catch (err) { console.warn('[GameShell] audio.start failed', err); } }
    this._applyVolume();
    return this._fsm.go('playing', reason);
  }

  /** Pause (from playing). */
  pause(reason = 'api') { return !this.lost && this._fsm.go('paused', reason); }
  /** Resume (from paused). */
  resume(reason = 'api') { this.closeGraphics(); return !this.lost && this._fsm.go('playing', reason); }
  /** Pause or resume; returns true when now paused. */
  toggle(reason = 'api') {
    if (this.state === 'playing') this.pause(reason); else if (this.state === 'paused') this.resume(reason);
    return this.state === 'paused';
  }

  /**
   * The game is over (won, lost, a lap done): the clock stops as in a pause, and a card says how it went, with one
   * button. The button, Enter, Space or R close it and call `again`, which puts the game back at its start. From
   * playing only; returns false otherwise.
   * @param {{ title: string, lines?: string[], button?: string, again: () => void }} o
   * @returns {boolean}
   */
  end({ title, lines = [], button = 'Play again', again }) {
    if (this.lost || this.state !== 'playing') return false;
    const c = this.endCard;
    this._endTitle.textContent = title; this.againButton.textContent = button; this._again = again;
    this._endLines.replaceChildren(...lines.map((t) => { const p = document.createElement('p'); p.className = 'ui-shell-sub'; p.textContent = t; return p; }));
    c.setAttribute('aria-describedby', this._endLines.id);
    return this._fsm.go('ended', 'end');
  }
  /** Close the end card and play on; the card's button does it after `again()`. Nothing in any other state, so a game's reset may call it. */
  again(reason = 'api') { return !this.lost && this.state === 'ended' && this._fsm.go('playing', reason); }

  /**
   * Run fn when the game starts (the start click, or ready() with the card skipped); at once if it already started.
   * @param {() => void} fn
   * @returns {this}
   */
  onStart(fn) { if (this._fsm.started) fn(); else this._startCbs.push(fn); return this; }

  /**
   * Run fn(paused) on every pause (true) and resume (false).
   * @param {(paused: boolean) => void} fn
   * @returns {this}
   */
  onPause(fn) { this._pauseCbs.push(fn); return this; }

  /**
   * Add an on / off switch to the pause card, saved under `key` (default false unless `defaults` gave one).
   * React with shell.settings.on(key, fn).
   * @param {string} key
   * @param {string} label
   * @returns {this}
   */
  addToggle(key, label) {
    this.settings.define(key, false);
    const row = this._row(label), sw = document.createElement('button'), id = `ui-shell-${key}`;
    sw.type = 'button'; sw.className = 'ui-shell-sw'; sw.id = id; sw.setAttribute('role', 'switch');
    row.querySelector('label').htmlFor = id;
    sw.addEventListener('click', () => this.settings.set(key, !this.settings.get(key)));
    this.settings.on(key, (v) => sw.setAttribute('aria-checked', String(!!v)));
    row.append(sw);
    return this;
  }

  /**
   * Add a choice (a select) to the pause card, and with `start` to the start card's side column too (startSide()),
   * saved under `key` (default the first option unless `defaults` gave one; a saved value no longer offered falls back
   * to the first option). Both selects follow the setting.
   * @param {string} key
   * @param {string} label
   * @param {Array<[string, string]>} options  [value, label] pairs
   * @param {{ start?: boolean }} [o]
   * @returns {this}
   */
  addSelect(key, label, options, { start = false } = {}) {
    this.settings.define(key, options[0][0]);
    if (!options.some(([v]) => v === this.settings.get(key))) this.settings.set(key, options[0][0]);
    // The game can prepend its own controls (for example the car picker) before the settings.
    for (const rows of start ? [this.rows, this.startSide().querySelector(':scope > .ui-shell-rows')] : [this.rows]) {
      const row = this._row(label, rows), sel = document.createElement('select'), id = `ui-shell-${key}${rows === this.rows ? '' : '-start'}`;
      sel.id = id; row.querySelector('label').htmlFor = id;
      for (const [v, t] of options) sel.append(new Option(t, v));
      sel.addEventListener('change', () => this.settings.set(key, sel.value));
      this.settings.on(key, (v) => { sel.value = String(v); });
      row.append(sel);
    }
    return this;
  }

  /**
   * The start card's side column (created on first use, above the start button; the right column on a phone held
   * sideways). A game can add its own choices before or after the settings in `.ui-shell-rows`.
   * @returns {HTMLElement}
   */
  startSide() {
    if (!this._startSide) {
      const side = this._startSide = document.createElement('div'), rows = document.createElement('div');
      side.className = 'ui-shell-side'; rows.className = 'ui-shell-rows'; side.append(rows);
      this.startCard.insertBefore(side, this.startButton);
    }
    return this._startSide;
  }

  /**
   * Add a slider to the pause card, saved under `key` (default `min` unless `defaults` gave one).
   * @param {string} key
   * @param {string} label
   * @param {{ min?: number, max?: number, step?: number, format?: (v: number) => string }} [o]  min 0, max 1,
   *   step (max - min) / 20; format shows the value (default: a percentage for 0..1, else the number)
   * @returns {this}
   */
  addSlider(key, label, o = {}) {
    const min = o.min ?? 0, max = o.max ?? 1, step = o.step ?? (max - min) / 20;
    const fmt = o.format || ((v) => (min === 0 && max === 1 ? `${Math.round(v * 100)}` : String(+v.toFixed(3))));
    this.settings.define(key, min, { min, max });
    const row = this._row(label), input = document.createElement('input'), val = document.createElement('span'), id = `ui-shell-${key}`;
    input.type = 'range'; input.id = id; input.min = String(min); input.max = String(max); input.step = String(step);
    row.querySelector('label').htmlFor = id;
    val.className = 'val'; val.setAttribute('aria-hidden', 'true');
    input.addEventListener('input', () => this.settings.set(key, +input.value));
    this.settings.on(key, (v) => { input.value = String(v); val.textContent = fmt(+v); input.setAttribute('aria-valuetext', min === 0 && max === 1 && !o.format ? `${fmt(+v)}%` : fmt(+v)); });
    row.append(input, val);
    return this;
  }

  /** The Graphics card over the start or the pause card, the picture behind it in the clear. Nothing in play or without `quality.graphics`. */
  openGraphics() {
    if (!this.graphicsMenu || this.graphicsOpen || (this.state !== 'title' && this.state !== 'paused')) return false;
    this.graphicsOpen = true;
    this._gfxFrom = typeof document !== 'undefined' ? document.activeElement : null;
    this._show(this.state === 'title' ? this.startCard : this.pauseCard, false); this._show(this.graphicsCard, true);
    if (this._canvas) this._canvas.classList.remove('ui-shell-veil');
    this.graphicsMenu.first.focus({ preventScroll: true });
    return true;
  }
  /** Back to the card it was opened from. */
  closeGraphics() {
    if (!this.graphicsOpen) return false;
    this.graphicsOpen = false;
    this._show(this.graphicsCard, false); this._show(this.state === 'title' ? this.startCard : this.pauseCard, true);
    if (this._canvas) this._canvas.classList.add('ui-shell-veil');
    const from = /** @type {HTMLElement | null} */ (this._gfxFrom); this._gfxFrom = null;
    if (from && from.isConnected && from !== document.body) from.focus({ preventScroll: true });
    return true;
  }

  /** Remove every element and listener and give the inputs back (enabled). */
  dispose() {
    if (this.graphicsMenu) this.graphicsMenu.dispose();
    for (const off of this._disposers) off();
    this._disposers = [];
    if (this._padRaf) cancelAnimationFrame(this._padRaf);
    if (this.loading) this.loading.dispose();
    if (this._canvas) this._canvas.classList.remove('ui-shell-canvas', 'ui-shell-veil', 'paused');
    this._setInputs(true);
    this.root.remove(); this.pauseButton.remove();
    if (this.rotateNotice) this.rotateNotice.remove();
    if (typeof document !== 'undefined') document.body.classList.remove('ui-shell-carded');
  }

  // ------------------------------------------------------------------ DOM
  _build(o) {
    const root = this.root = document.createElement('div');
    root.className = 'ui-shell';
    // start card: one title, one help line, one button
    const card = this.startCard = this._card('Start');
    const h1 = document.createElement('h1'); h1.textContent = o.title || ''; h1.id = 'ui-shell-title';
    card.setAttribute('aria-labelledby', h1.id); card.append(h1);
    if (o.subtitle) { const s = document.createElement('p'); s.className = 'ui-shell-sub'; s.textContent = o.subtitle; card.append(s); }
    card.append(this._help(o));
    this.startButton = this._button(o.startLabel || 'Play', () => this.start('click'));
    card.append(this.startButton);
    if (o.soundNote) card.append(this._soundNote(o.soundNote));
    if (o.back) card.append(this._back(o.back));
    // pause card: Resume, settings rows, quality tiers, the help line
    const pc = this.pauseCard = this._card('Paused');
    const h2 = document.createElement('h2'); h2.textContent = 'Paused';
    this.resumeButton = this._button('Resume', () => this.resume('click'));
    this.rows = document.createElement('div'); this.rows.className = 'ui-shell-rows';
    const side = document.createElement('div'); side.className = 'ui-shell-side'; side.append(this.rows); // the right column held sideways
    pc.append(h2, this.resumeButton, side);
    this.addSlider('volume', 'Volume', { min: 0, max: 1, step: 0.05 });
    /** The Graphics card's menu (null without `quality.graphics`). @type {GraphicsMenu | null} */
    this.graphicsMenu = null; this.graphicsOpen = false; this._gfxNames = [];
    if (this.quality && this.quality.graphics) {
      const g = this.quality.graphics, gc = this.graphicsCard = this._card('Graphics'), h = document.createElement('h2');
      gc.classList.add('gfx'); h.textContent = 'Graphics';
      this.graphicsMenu = new GraphicsMenu({ graphics: g, onReload: o.onReload });
      const body = document.createElement('div'); body.className = 'ui-shell-side'; body.append(this.graphicsMenu.el);
      gc.append(h, body, this.graphicsMenu.foot, this._button('Done', () => this.closeGraphics())); // (the reload stands by Done, out of what scrolls)
      this._graphicsRow(this.rows);
      g.on(() => this._graphicsName());
    } else if (this.quality) {
      injectQualityStyle();
      const q = document.createElement('div'); q.className = 'ui-shell-q';
      const t = document.createElement('p'); t.className = 'ui-q-title'; t.textContent = 'Graphics quality';
      const { group } = buildTierRows(this.quality, (tier) => chooseTier(/** @type {any} */ (this.quality), tier, o.onQualityChange || null));
      const note = document.createElement('p'); note.className = 'ui-q-note'; note.textContent = 'Changing quality reloads the page.'; note.id = 'ui-shell-quality-note';
      group.setAttribute('aria-describedby', note.id);
      q.append(t, group, note); side.append(q);
    }
    pc.append(this._help(o));
    if (o.back) pc.append(this._back(o.back));
    // end card (shell.end): how it went, one button
    const ec = this.endCard = this._card('Finished');
    this._endTitle = document.createElement('h2'); this._endTitle.id = 'ui-shell-end-title'; ec.setAttribute('aria-labelledby', this._endTitle.id);
    this._endLines = document.createElement('div'); this._endLines.id = 'ui-shell-end-lines';
    /** @type {(() => void) | null} */ this._again = null;
    this.againButton = this._button('Play again', () => this._playAgain('click'));
    ec.append(this._endTitle, this._endLines, this.againButton);
    if (o.back) ec.append(this._back(o.back));
    root.append(card, pc, ec);
    if (this.graphicsCard) root.append(this.graphicsCard);
    // the round pause button (while playing; see pauseButton)
    const pb = this.pauseButton = document.createElement('button');
    pb.type = 'button'; pb.className = `ui-shell-pause ui-glass ${o.pauseCorner || 'tr'}`; pb.innerHTML = PAUSE_ICON;
    pb.setAttribute('aria-label', 'Pause and settings'); pb.title = 'Pause and settings (Esc)';
    pb.addEventListener('click', (e) => { e.stopPropagation(); this.pause('button'); });
    pb.addEventListener('pointerdown', (e) => e.stopPropagation());
    const parent = o.parent || document.body;
    parent.append(root, pb);
    // the landscape notice (CSS shows it only on a touch screen held upright)
    this.rotateNotice = null;
    if (o.landscape && !this.bench) {
      const r = this.rotateNotice = document.createElement('div');
      r.className = 'ui-shell-rotate'; r.setAttribute('role', 'alert');
      r.innerHTML = `${PHONE_ICON}<h2>Turn your phone sideways</h2><p>Nothing happens? Turn off the rotation lock of your phone.</p>
        <progress max="1" value="0" aria-label="Loading" hidden></progress>`;
      if (o.back) r.append(this._back(o.back));
      parent.append(r);
    }
  }

  _card(label) {
    const c = document.createElement('section');
    c.className = 'ui-shell-card ui-glass'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true');
    c.setAttribute('aria-label', label); c.inert = true;
    return c;
  }

  _button(text, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ui-shell-btn'; b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  }

  _help(o) {
    const p = document.createElement('p'); p.className = 'ui-shell-help';
    if (this._touch && o.touchHelp) { p.textContent = o.touchHelp; return p; }
    const list = [...(o.controls || [])];
    if (list.length && !list.some(([k]) => /\besc\b/i.test(k))) list.push(['Esc', 'Pause']);
    for (const [k, v] of list) {
      const s = document.createElement('span'), kbd = document.createElement('kbd');
      kbd.textContent = k; s.append(kbd, document.createTextNode(v)); p.append(s);
    }
    if (!list.length) p.hidden = true;
    return p;
  }

  _back({ href, label }) {
    return Object.assign(document.createElement('a'), { className: 'ui-shell-back', href, textContent: label });
  }

  // "Graphics  High >" in a card's rows; without rows (a start card with no side column) in a row of its own under the button
  _graphicsRow(rows) {
    if (!rows) {
      rows = document.createElement('div'); rows.className = 'ui-shell-rows';
      this.startButton.insertAdjacentElement('afterend', rows);
    }
    const row = document.createElement('div'), l = document.createElement('span'), b = document.createElement('button');
    row.className = 'ui-shell-row'; l.textContent = 'Graphics';
    b.type = 'button'; b.className = 'ui-shell-open'; b.addEventListener('click', () => this.openGraphics());
    row.append(l, b); rows.append(row);
    this._gfxNames.push(b); this._graphicsName();
  }
  _graphicsName() {
    const g = this.quality.graphics, t = g.custom && !g.eased ? 'Custom' : GRAPHICS_PRESETS[g.preset].label;
    for (const b of this._gfxNames) { b.textContent = t; b.setAttribute('aria-label', `Graphics: ${t}`); }
  }

  _soundNote(text) {
    const p = document.createElement('p'); p.className = 'ui-shell-snd'; p.innerHTML = SOUND_ICON;
    p.append(text);
    return p;
  }

  _row(label, rows = this.rows) {
    const row = document.createElement('div'); row.className = 'ui-shell-row';
    const l = document.createElement('label'); l.textContent = label; row.append(l);
    rows.append(row);
    return row;
  }

  // ------------------------------------------------------------------ behaviour
  _reduced() { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; }

  _applyVolume() {
    const a = this.audio;
    if (a && typeof a.setVolume === 'function') { try { a.setVolume(this.settings.get('volume')); } catch { /* not started */ } }
  }

  _setInputs(on) { for (const i of this.inputs) if (i && 'enabled' in i) i.enabled = on; }

  // the engine's canvas loses its context: step aside (header, "Lost WebGL context"). Once per canvas.
  _watchLoss() {
    const c = this.engine && this.engine.renderer && this.engine.renderer.domElement;
    if (!c || c === this._lossCanvas || typeof c.addEventListener !== 'function') return;
    this._lossCanvas = c;
    const fn = () => this._onLost();
    c.addEventListener('webglcontextlost', fn);
    this._disposers.push(() => c.removeEventListener('webglcontextlost', fn));
  }

  _onLost() {
    if (this.lost) return;
    this.lost = true; this.graphicsOpen = false;
    if (this.graphicsCard) this._show(this.graphicsCard, false);
    this._show(this.startCard, false); this._show(this.pauseCard, false); this._show(this.endCard, false);
    this.root.classList.remove('open');
    this.pauseButton.classList.remove('show');
    this._setInputs(false);
    const a = this.audio;
    if (a && typeof a.setPaused === 'function') { try { a.setPaused(true); } catch { /* not started */ } }
    const c = this._canvas || this._lossCanvas;
    if (c) { c.classList.remove('paused'); c.classList.add('ui-shell-veil'); }
    if (this.loading) { const l = this.loading; this.loading = null; l.hide(0); }
    if (typeof document !== 'undefined' && this.root.contains(document.activeElement)) /** @type {HTMLElement} */ (document.activeElement).blur();
  }

  _playAgain(reason) {
    if (this.state !== 'ended') return;
    if (this._again) this._again();
    this.again(reason); // (unless `again` did it)
  }

  _show(card, on) {
    card.classList.toggle('show', on); card.inert = !on;
  }

  _onState(to, from, reason) {
    const title = to === 'title', ended = to === 'ended', paused = to === 'paused' || ended, playing = to === 'playing';
    this._show(this.startCard, title);
    this._show(this.pauseCard, to === 'paused');
    this._show(this.endCard, ended);
    this.root.classList.toggle('open', title || paused);
    if (typeof document !== 'undefined') document.body.classList.toggle('ui-shell-carded', title || paused); // touch sticks hide behind the cards
    const c = this._canvas;
    if (c) { c.classList.toggle('ui-shell-veil', title || paused); c.classList.toggle('paused', paused); }
    const pbo = this.options.pauseButton ?? true;
    this.pauseButton.classList.toggle('show', playing && (pbo === true || (pbo === 'auto' && this._touch)));
    // the clock and the sound
    const clock = this.engine && this.engine.clock, a = this.audio;
    if (this.engine) this.engine.spareMs = playing ? 3 : 16; // (nobody drives behind a card: what is left of the load is done there)
    if (paused) {
      if (clock && !clock.paused) { clock.pause(); this._pausedClock = true; }
      if (a && typeof a.setPaused === 'function') { try { a.setPaused(true); } catch { /* not started */ } }
      if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    } else if (from === 'paused' || from === 'ended') {
      if (clock && this._pausedClock) clock.resume();
      this._pausedClock = false;
      if (a && typeof a.setPaused === 'function') { try { a.setPaused(false); } catch { /* not started */ } }
    }
    // inputs: off behind the cards; on in play (after a start key is released)
    if (!playing) this._setInputs(false);
    else if (reason === 'key' && this._holdKey) {
      const code = this._holdKey, t0 = performance.now();
      const wait = () => {
        if (this.state !== 'playing') return;
        if (!this._keysDown.has(code) || performance.now() - t0 > 1500) this._setInputs(true); else requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);
    } else this._setInputs(true);
    this._holdKey = null;
    // focus: the card's button; leaving a card drops focus from it (Space must not press a hidden button)
    if (title) this.startButton.focus({ preventScroll: true });
    else if (paused) (ended ? this.againButton : this.resumeButton).focus({ preventScroll: true });
    else if (this.root.contains(document.activeElement)) /** @type {HTMLElement} */ (document.activeElement).blur();
    // callbacks
    if (playing && from !== 'paused' && from !== 'ended') for (const fn of this._startCbs.splice(0)) fn();
    if (paused || from === 'paused' || from === 'ended') for (const fn of this._pauseCbs) fn(paused);
    if (playing && this._portrait) queueMicrotask(() => this._rotate()); // a game started (or resumed) upright
    if (playing && reason === 'click') this._fullscreen();
  }

  // options.landscape on a touch screen, inside the start or Resume tap: fullscreen, then the landscape lock (Android
  // Chrome locks only in fullscreen). Each feature-tested; a refusal or a missing API is ignored
  _fullscreen() {
    if (!this.options.landscape || !this._touch || this.bench || typeof document === 'undefined') return;
    const d = document.documentElement, so = typeof screen !== 'undefined' ? screen.orientation : null;
    const lock = () => { try { if (so && typeof so.lock === 'function') so.lock('landscape').catch(() => {}); } catch { /* no lock */ } };
    if (document.fullscreenElement || typeof d.requestFullscreen !== 'function') { lock(); return; }
    try { Promise.resolve(d.requestFullscreen({ navigationUI: 'hide' })).then(lock, () => {}); } catch { /* not allowed */ }
  }

  // options.landscape: held upright, play pauses under the notice; turned sideways, it resumes if that was the pause
  _rotate() {
    if (this.lost) return;
    if (this._portrait.matches) { if (this.state === 'playing' && this.pause('rotate')) this._rotatePaused = true; }
    else if (this._rotatePaused) { this._rotatePaused = false; if (this.state === 'paused') this.resume('rotate'); }
  }

  _listen() {
    const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); this._disposers.push(() => t.removeEventListener(ev, fn, opt)); };
    /** @type {Set<string>} */ this._keysDown = new Set();
    on(window, 'keyup', (e) => this._keysDown.delete(e.code));
    on(window, 'blur', () => this._keysDown.clear());
    on(window, 'keydown', (e) => {
      this._keysDown.add(e.code);
      if (this.lost || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = this.state;
      if (this.graphicsOpen) {
        if (e.code === 'Escape' || (e.code === 'KeyP' && !isTyping(e.target))) { e.preventDefault(); this.closeGraphics(); }
        else if (e.code === 'Tab') this._trapTab(e);
        return;
      }
      if (st === 'title' && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
        if (isTyping(e.target)) return;
        e.preventDefault(); this._holdKey = e.code; this.start('key'); return;
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && (st === 'playing' || st === 'paused')) {
        if (isTyping(e.target) && e.code === 'KeyP') return;
        e.preventDefault(); this.toggle('key'); return;
      }
      if (st === 'ended' && e.code === 'KeyR' && !isTyping(e.target)) { e.preventDefault(); this._holdKey = e.code; this._playAgain('key'); return; }
      if (e.code === 'Tab' && (st === 'title' || st === 'paused' || st === 'ended')) this._trapTab(e);
    });
    this._portrait = null; this._rotatePaused = false;
    if (this.rotateNotice && typeof matchMedia === 'function') {
      this._portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
      on(this._portrait, 'change', () => this._rotate());
    }
    on(document, 'visibilitychange', () => { if (document.hidden && this.autoPause && this.state === 'playing') this.pause('hidden'); });
    on(document, 'pointerlockchange', () => {
      const locked = !!document.pointerLockElement, was = this._locked; this._locked = locked;
      if (was && !locked && this.autoPause && this.state === 'playing') this.pause('pointerlock');
    });
    on(window, 'pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this._touch) {
        this._touch = true;
        if (this.state === 'playing' && !this.lost && this.options.pauseButton !== false) this.pauseButton.classList.add('show');
      }
    }, { capture: true, passive: true });
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      on(window, 'gamepadconnected', () => { if (!this._padRaf) this._padRaf = requestAnimationFrame(this._pollPad); });
    }
  }

  // gamepad: Start toggles pause (and starts from the title, as A does). Polled only while a pad is connected.
  _pollPad = () => {
    this._padRaf = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let bits = 0, any = false;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      any = true;
      if (p.buttons[9] && p.buttons[9].pressed) bits |= 1;  // Start
      if (p.buttons[0] && p.buttons[0].pressed) bits |= 2;  // A
    }
    const down = bits & ~this._padPrev; this._padPrev = bits;
    if (down) {
      if (this.graphicsOpen) this.closeGraphics();
      else if (this.state === 'title') this.start('pad');
      else if (this.state === 'ended') this._playAgain('pad');
      else if (down & 1) this.toggle('pad');
    }
    if (any) this._padRaf = requestAnimationFrame(this._pollPad);
  };

  _trapTab(e) {
    const card = this.graphicsOpen ? this.graphicsCard : this.state === 'title' ? this.startCard : this.state === 'ended' ? this.endCard : this.pauseCard;
    const f = /** @type {HTMLElement[]} */ ([...card.querySelectorAll('button,input,select,a[href]')]).filter((x) => !x.hidden && x.tabIndex >= 0 && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1], at = document.activeElement;
    if (e.shiftKey && (at === first || !card.contains(at))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (at === last || !card.contains(at))) { e.preventDefault(); first.focus(); }
  }
}
