// Graphics levels: what a player picks in a game's Graphics menu. Four presets (`low`, `medium`, `high`, `ultra`) and
// single options (resolution, shadows, reflections, light shafts, ...), over the two quality tiers of Quality.js:
// `low` is the mobile tier, the other three the desktop tier. `high` IS the desktop tier as the game set it up (its
// overrides included), so a game tunes one look; `medium` and `ultra` are patches over it. Everything is plain data.
//
//   const Q = resolveQuality();                 // Q.preset, Q.settings (levels applied), Q.graphics (this module's controller)
//   Q.graphics.use({ engine, postfx });         // GameShell does it: shell.use({ engine, postfx })
//   Q.graphics.set('reflections', 'off');       // stored; drawn at once, or Q.graphics.needsReload turns true
//   Q.graphics.setPreset('ultra');
//
// Live or after a reload. An option marked `live` changes the running Engine / PostFX (applyGraphics). The others
// (shadow maps, a world's view distance) are read when the page builds the scene: they are stored, `needsReload` says
// so, and `reload()` loads the page again. A preset of the other tier always needs a reload.
//
// Which options a game has. Every game gets the ones the engine can apply itself (OPTION_IDS). A game with a world adds
// its own through resolveQuality({ options: { viewDistance: { ultra: (s) => ({ world: { ... } }) } } }): an id of
// GRAPHICS_OPTIONS with levels to add, or a new one ({ label, levels }). `options: { lightShafts: null }` takes one out.
// Levels are (settings, env) => patch, or a patch. A preset never switches on what the game has off (a night-less city
// without light shafts stays so at `ultra`), unless overrides.ultra says so; the player can, by hand.
//
// Easing off. The Engine first lowers its internal resolution when frames run late (Engine.js "Adaptive resolution").
// When that is used up and frames are still late it calls `engine.onTooSlow`; use() hangs easeOff() on it, which takes
// the dearest live effect down one level at a time and remembers, so that the next load is recommended a preset lower.
// Only while the preset came from the device (`source: 'recommended'`): what a player picked is never changed.

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
/** `over` merged into a copy of `base`, objects key by key. */
export function merge(base, over) {
  const out = { ...base };
  for (const k in over) out[k] = isObj(over[k]) && isObj(base[k]) ? merge(base[k], over[k]) : over[k];
  return out;
}

/** Preset ids, lightest first. */
export const PRESET_IDS = ['low', 'medium', 'high', 'ultra'];
/**
 * The presets: `tier` (Quality.js), `level` (the level an option takes when it has one of that name; none: the tier's
 * own), and the words of the menu.
 */
export const GRAPHICS_PRESETS = {
  low: { tier: 'mobile', label: 'Low', blurb: 'For phones and small laptops. Saves battery.' },
  medium: { tier: 'desktop', level: 'medium', label: 'Medium', blurb: 'All effects, drawn lighter.' },
  high: { tier: 'desktop', label: 'High', blurb: 'Reflections, light shafts and soft shadows.' },
  ultra: { tier: 'desktop', level: 'ultra', label: 'Ultra', blurb: 'The best picture. For a fast graphics card.' },
};

/** What the menu calls a level. */
export const LEVEL_LABELS = { off: 'Off', on: 'On', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const LEVEL_ORDER = ['off', 'low', 'medium', 'high', 'ultra', 'on'];

const size = (v, k, max = 4096) => Math.min(max, v * k);
/**
 * The options. `levels` per tier: level -> patch or (settings, env) => patch over the game's own settings; the level
 * `own(settings)` names (default 'high' on desktop, 'medium' on mobile) is the game's own and needs no patch. env: { dpr }.
 */
export const GRAPHICS_OPTIONS = {
  resolution: {
    label: 'Resolution', live: true,
    desktop: {
      low: (s, { dpr }) => ({ engine: { maxPixelRatio: dpr > 1 ? 1 : 0.75 } }),
      medium: (s, { dpr }) => ({ engine: { maxPixelRatio: dpr > 1 ? 1.25 : 0.87 } }),
      high: {},
      // every pixel of a high-density screen; on a plain one more pixels than it has (superSample), averaged down
      ultra: { engine: { maxPixelRatio: 2, superSample: 1.5 } },
    },
    mobile: { low: { engine: { maxPixelRatio: 1 } }, medium: {}, high: { engine: { maxPixelRatio: 2 } } },
  },
  shadows: {
    label: 'Shadows',
    desktop: {
      low: { shadows: { cascades: 1, kernel: 'fast', singleMapSize: 2048 } },
      medium: (s) => ({ shadows: { cascades: Math.min(2, s.shadows.cascades), kernel: 'fast', nearMapSize: 2048, farMapSize: 2048 } }),
      high: {},
      ultra: (s) => ({ shadows: { cascades: Math.max(3, s.shadows.cascades), kernel: 'pcss', nearMapSize: 4096, midMapSize: 2048, farMapSize: 4096, farInterval: 2 } }),
    },
    mobile: { low: { shadows: { singleMapSize: 512 } }, medium: {}, high: (s) => ({ shadows: { singleMapSize: size(s.shadows.singleMapSize || 1024, 2, 2048) } }) },
  },
  reflections: {
    label: 'Reflections', live: true, own: (s) => (s.postfx.ssr ? 'high' : 'off'),
    desktop: {
      off: { postfx: { ssr: false } },
      medium: { postfx: { ssr: { scale: 0.33, steps: 16, interval: 2, maxPixels: 300000 } } },
      high: { postfx: { ssr: true } },
      ultra: { postfx: { ssr: { scale: 0.75, steps: 40, refine: 6, interval: 1, maxPixels: 3e6 } } },
    },
  },
  lightShafts: {
    label: 'Light shafts', live: true, own: (s) => (s.postfx.volumetric ? 'high' : 'off'),
    desktop: {
      off: { postfx: { volumetric: false } },
      medium: { postfx: { volumetric: { scale: 0.2, steps: 10, maxPixels: 90000 } } },
      high: { postfx: { volumetric: true } },
      ultra: { postfx: { volumetric: { scale: 0.5, steps: 32, maxPixels: 1.6e6 } } },
    },
  },
  ambientOcclusion: {
    label: 'Contact shadows', live: true, own: (s) => (s.passes.ao ? 'high' : 'off'),
    desktop: {
      off: { passes: { ao: false } },
      medium: { passes: { ao: true }, postfx: { ao: { samples: 6, maxPixels: 300000 } } },
      high: { passes: { ao: true } },
      ultra: { passes: { ao: true }, postfx: { ao: { samples: 20, resolutionScale: 1, maxPixels: 2.5e6 } } },
    },
  },
  bloom: {
    label: 'Glow', live: true, own: (s) => (s.passes.bloom ? 'on' : 'off'),
    desktop: { off: { passes: { bloom: false } }, on: { passes: { bloom: true } } },
    mobile: { off: { passes: { bloom: false } }, on: { passes: { bloom: true } } },
  },
  motionBlur: {
    label: 'Motion blur', live: true, own: (s) => (blurOf(s) > 0 ? 'on' : 'off'),
    desktop: { off: { postfx: { motionBlur: 0 } }, on: (s) => (blurOf(s) > 0 ? {} : { postfx: { motionBlur: { strength: 0.45, samples: 8, maxBlur: 20 } } }) },
  },
  // a game with a world adds the levels (header): the ids and names are here so that every game calls them the same
  viewDistance: { label: 'View distance', desktop: { high: {} }, extra: true },
  traffic: { label: 'Traffic', desktop: { high: {} }, extra: true },
};
/** The options every game has; `viewDistance` and `traffic` only where the game gives them levels. */
export const OPTION_IDS = Object.keys(GRAPHICS_OPTIONS).filter((k) => !GRAPHICS_OPTIONS[k].extra);

function blurOf(s) { const m = s.postfx.motionBlur; return isObj(m) ? m.strength ?? 1 : +m || 0; }
const ownLevel = (def, tier, s) => (def.own ? def.own(s) : tier === 'mobile' ? 'medium' : 'high');

/**
 * A game's options: GRAPHICS_OPTIONS with its own levels added (header "Which options a game has").
 * @param {Record<string, any>} [add]
 * @returns {Record<string, any>}
 */
export function graphicsOptions(add = {}) {
  const out = {};
  for (const id of OPTION_IDS) if (add[id] !== null) out[id] = GRAPHICS_OPTIONS[id];
  for (const id in add) {
    const a = add[id];
    if (!a) continue;
    const base = GRAPHICS_OPTIONS[id] || { label: id, desktop: { high: {} } }, { label, live, own, mobile, desktop, ...levels } = a;
    out[id] = { ...base, extra: false, ...(label && { label }), ...(live !== undefined && { live }), ...(own && { own }),
      desktop: { ...base.desktop, ...levels, ...desktop }, ...((mobile || base.mobile) && { mobile: { ...base.mobile, ...mobile } }) };
  }
  return out;
}

/** The level of each option of `tier` under `preset` with the player's `picks`. @returns {Record<string, string>} */
export function graphicsLevels(options, preset, picks, base) {
  const P = GRAPHICS_PRESETS[preset], out = {};
  for (const id in options) {
    const levels = options[id][P.tier];
    if (!levels) continue;
    const own = ownLevel(options[id], P.tier, base), pick = picks && picks[id];
    out[id] = pick && (levels[pick] || pick === own) ? pick : own !== 'off' && P.level && levels[P.level] ? P.level : own;
  }
  return out;
}

/** `base` (a game's own settings on a tier) with the patches of `levels`. */
export function graphicsSettings(options, tier, levels, base, env = {}) {
  let s = base;
  const e = { dpr: env.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) };
  for (const id in levels) {
    const def = options[id], level = levels[id];
    if (!def || level === ownLevel(def, tier, base)) continue; // the game's own: nothing to change
    const p = def[tier] && def[tier][level];
    if (p) s = merge(s, typeof p === 'function' ? p(base, e) : p);
  }
  return s;
}

/**
 * Put the live part of `settings` on a running engine: resolution (engine.setMaxPixelRatio), reflections, light shafts,
 * ambient occlusion, bloom and motion blur (postfx.set). Missing parts are skipped; so is what needs a G-buffer without one.
 * @param {any} settings
 * @param {{ engine?: any, postfx?: any }} parts
 */
export function applyGraphics(settings, { engine, postfx } = {}) {
  const E = settings.engine || {}, F = settings.postfx || {}, P = settings.passes || {};
  if (engine && engine.setMaxPixelRatio) engine.setMaxPixelRatio(E.maxPixelRatio ?? 2, E.superSample ?? 1);
  if (!postfx) return;
  if (postfx.gbuffer) {
    postfx.set('ssr', F.ssr || false);
    postfx.set('motionBlur', F.motionBlur || 0);
  }
  if (postfx.atmo) postfx.set('volumetric', F.volumetric || false);
  if (postfx.aoPass) { postfx.aoPass.enabled = !!P.ao; if (F.ao) postfx.set('ao', F.ao); }
  if (postfx.bloomPass) postfx.bloomPass.enabled = P.bloom !== false;
}

// what easeOff() takes down, dearest first
const EASE = ['lightShafts', 'reflections', 'ambientOcclusion', 'resolution'];
const below = (levels, level) => { const l = LEVEL_ORDER.filter((x) => levels[x]); return l[l.indexOf(level) - 1]; };

/**
 * The controller resolveQuality() returns as `quality.graphics`: the player's preset and options, stored, applied live
 * where they can be (header). `changed` listeners (on()) run after every change.
 */
export class GraphicsControl {
  /**
   * @param {{ preset: string, options: Record<string, any>, picks: Record<string, string>, source: string,
   *   baseOf: (preset: string) => any, store: (preset: string, picks: Record<string, string>) => void,
   *   eased?: (preset: string) => void, recommended?: string }} o  baseOf: a preset's settings before any level
   */
  constructor(o) {
    this._o = o; this.source = o.source; this.recommended = o.recommended || o.preset;
    this.options = o.options; this.preset = o.preset; this.picks = { ...o.picks };
    this.levels = {}; this.settings = null;
    this.parts = {}; this._fns = new Set();
    /** Effects taken down because the frame rate did not hold (header "Easing off"). */
    this.eased = false;
    this._compose();
    this._built = { tier: this.tier, levels: { ...this.levels } }; // what the page was built with
  }

  /** 'desktop' or 'mobile': the tier of the preset. */
  get tier() { return GRAPHICS_PRESETS[this.preset].tier; }
  /** True when the player changed single options over the preset. */
  get custom() { const p = graphicsLevels(this.options, this.preset, null, this._o.baseOf(this.preset)); return Object.keys(this.levels).some((k) => this.levels[k] !== p[k]); }

  _compose() {
    const base = this._o.baseOf(this.preset);
    this.levels = graphicsLevels(this.options, this.preset, this.picks, base);
    this.settings = graphicsSettings(this.options, this.tier, this.levels, base);
  }

  /** The page is built with another tier than resolveQuality said (a phone after a crash): start over from `preset`. */
  rebuild(preset) { this.preset = preset; this.picks = {}; this._compose(); this._built = { tier: this.tier, levels: { ...this.levels } }; return this.settings; }

  /** Take options out of the menu (a page that must keep its own size of something). @param {...string} ids */
  remove(...ids) {
    this.options = { ...this.options };
    for (const id of ids) { delete this.options[id]; delete this.picks[id]; delete this.levels[id]; delete this._built.levels[id]; }
    return this;
  }

  /** Hand over what live changes act on; a second call adds to the first. @param {{ engine?: any, postfx?: any }} parts */
  use(parts) {
    if (parts.postfx) this.parts.postfx = parts.postfx;
    if (parts.engine && parts.engine !== this.parts.engine) {
      const e = this.parts.engine = parts.engine;
      const script = typeof navigator !== 'undefined' && navigator.webdriver; // (a measuring script measures what it asked for)
      if (!e.onTooSlow && this.source === 'recommended' && !script) e.onTooSlow = () => this.easeOff();
    }
    return this;
  }

  /** The menu's rows: the options of this tier, each with its levels, lightest first. */
  list() {
    const base = this._o.baseOf(this.preset);
    return Object.keys(this.levels).map((id) => {
      const def = this.options[id], own = ownLevel(def, this.tier, base);
      const levels = LEVEL_ORDER.filter((l) => def[this.tier][l] || l === own);
      return { id, label: def.label, live: !!def.live, level: this.levels[id], levels: levels.map((l) => ({ id: l, label: this.tier === 'mobile' && l === 'medium' ? 'Standard' : LEVEL_LABELS[l] || l })) }; // (Low draws every option at its standard)
    });
  }

  /** Something the player chose shows only once the page has loaded again. */
  get needsReload() { return this.pending().length > 0; }
  /** The labels of what waits for a reload (all of it after a change of tier: ['Graphics']). @returns {string[]} */
  pending() {
    if (this.tier !== this._built.tier) return ['Graphics'];
    return Object.keys(this.levels).filter((id) => !this._live(id) && this.levels[id] !== this._built.levels[id]).map((id) => this.options[id].label);
  }
  _live(id) { return !!this.options[id].live && !!(id === 'resolution' ? this.parts.engine : this.parts.postfx); }

  /** Choose one option's level. @returns {boolean} whether it shows at once */
  set(id, level) {
    const def = this.options[id];
    if (!def || !this.levels[id]) throw new Error(`graphics: no option '${id}' here (${Object.keys(this.levels).join(', ')})`);
    const row = this.list().find((r) => r.id === id);
    if (!row.levels.some((l) => l.id === level)) throw new Error(`graphics: ${id} has no level '${level}' (${row.levels.map((l) => l.id).join(', ')})`);
    this.picks[id] = level;
    if (graphicsLevels(this.options, this.preset, null, this._o.baseOf(this.preset))[id] === level) delete this.picks[id]; // the preset's own again
    return this._change();
  }

  /** Choose a preset; single options go back to it. @returns {boolean} whether all of it shows at once */
  setPreset(preset) {
    if (!GRAPHICS_PRESETS[preset]) throw new Error(`graphics: unknown preset '${preset}' (${PRESET_IDS.join(', ')})`);
    this.preset = preset; this.picks = {};
    return this._change();
  }

  _change(store = true) {
    this._compose();
    if (store) { this.source = 'stored'; this.eased = false; this._o.store(this.preset, this.picks); }
    if (this.tier === this._built.tier) applyGraphics(this.settings, { postfx: this.parts.postfx, engine: this.levels.resolution && this.parts.engine });
    for (const fn of this._fns) fn(this);
    return !this.needsReload;
  }

  /** Run fn(control) after every change. @returns {() => void} removes it */
  on(fn) { this._fns.add(fn); return () => this._fns.delete(fn); }

  /** One live effect down a level (header "Easing off"). @returns {string | null} its id, null: nothing left to take down */
  easeOff() {
    if (this.source !== 'recommended' || this.tier !== 'desktop') return null;
    const L = this.levels, rank = (id) => LEVEL_ORDER.indexOf(L[id]);
    // from the top down: every effect off Ultra before any goes under High
    const id = EASE.filter((k) => L[k] && L[k] !== 'off' && this._live(k) && rank(k) > LEVEL_ORDER.indexOf('medium')).sort((a, b) => rank(b) - rank(a))[0];
    if (!id) return null;
    const next = below(this.options[id].desktop, L[id]);
    this.picks[id] = next; this.eased = true;
    if (this._o.eased) this._o.eased(this.preset);
    this._change(false);
    console.info(`[graphics] ${id} to ${next}: the frames came late at the lowest resolution step`);
    return id;
  }

  /** Load the page again (without ?quality=, which would win over the stored choice). */
  reload() {
    const u = new URL(location.href); u.searchParams.delete('quality');
    if (u.href === location.href) location.reload(); else location.replace(u.href);
  }
}
