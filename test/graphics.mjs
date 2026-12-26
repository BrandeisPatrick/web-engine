// Headless checks for the player's graphics levels (src/core/Graphics.js) and how resolveQuality uses them: the presets
// over the two tiers, `high` = the game's own settings, single options (stored, dropped when they equal the preset, unknown
// ones ignored), a preset never switches on what the game has off, a game's own options, what is applied live and what
// waits for a reload, the recommendation by GPU name, easing off when the frame rate does not hold, ?quality= / ?graphics=.
// Run: node test/graphics.mjs
import { resolveQuality, tierSettings, recommendPreset, storePreset, storedPreset, storedOptions, storedTier, storeTier, QUALITY_STORAGE_KEY } from '../src/core/Quality.js';
import { PRESET_IDS, GRAPHICS_PRESETS, GRAPHICS_OPTIONS, OPTION_IDS, LEVEL_LABELS, applyGraphics, graphicsSettings, graphicsOptions } from '../src/core/Graphics.js';
import * as core from '@vibe/engine/core';

let failures = 0; const results = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   (${detail})` : ''}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

// a browser's storage and location, as far as the module reads them
const store = new Map();
globalThis.window = globalThis;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null, setItem() {}, removeItem() {} } });
const PC = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143', maxTouchPoints: 0, coarse: false, deviceMemory: 8, hardwareConcurrency: 10, renderer: '' };
const PHONE = { ...PC, userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile', maxTouchPoints: 5, coarse: true };
const res = (search = '', o = {}) => resolveQuality({ search, env: PC, contextLosses: 0, crashed: false, ...o });

// ---- the data
check('presets: low is the mobile tier, the others the desktop tier', PRESET_IDS.map((p) => GRAPHICS_PRESETS[p].tier).join() === 'mobile,desktop,desktop,desktop');
check('every level has a name for the menu', Object.values(GRAPHICS_OPTIONS).every((o) => ['desktop', 'mobile'].every((t) => Object.keys(o[t] || {}).every((l) => LEVEL_LABELS[l]))));
check('every option has a label', Object.values(GRAPHICS_OPTIONS).every((o) => o.label));
{ // no patch may change the settings it is given
  const base = tierSettings('desktop'), before = JSON.stringify(base);
  for (const id of OPTION_IDS) for (const l of Object.keys(GRAPHICS_OPTIONS[id].desktop)) graphicsSettings(GRAPHICS_OPTIONS, 'desktop', { [id]: l }, base, { dpr: 2 });
  check('levels leave the settings they patch alone', JSON.stringify(base) === before);
}

// ---- resolveQuality
{
  const q = res('?quality=high');
  check('high is the desktop tier as it is', q.tier === 'desktop' && q.preset === 'high' && eq(q.settings, tierSettings('desktop')));
  check('?quality=desktop and mobile are high and low', res('?quality=desktop').preset === 'high' && res('?quality=mobile').preset === 'low' && res('?quality=mobile').tier === 'mobile');
  check('low is the mobile tier as it is', eq(res('?quality=low').settings, tierSettings('mobile')));
  const u = res('?quality=ultra').settings, m = res('?quality=medium').settings, h = q.settings;
  check('ultra draws more than high', u.postfx.ssr.scale > 0.5 && u.shadows.nearMapSize > h.shadows.nearMapSize && u.engine.superSample > 1 && u.postfx.ao.samples > h.postfx.ao.samples && u.postfx.volumetric.steps > 16);
  check('medium draws less than high', m.postfx.ssr.scale < 0.5 && m.shadows.cascades < h.shadows.cascades && m.postfx.ao.samples < h.postfx.ao.samples && m.engine.maxPixelRatio < h.engine.maxPixelRatio);
  check('ultra keeps the 30 frames a second', u.engine.frameRate === 30 && m.engine.frameRate === 30);
  check('?graphics= sets single options for one load', res('?quality=ultra&graphics=reflections:off,shadows:low,nonsense:3').settings.postfx.ssr === false && res('?quality=ultra&graphics=shadows:low').settings.shadows.cascades === 1 && !store.size);
}
{ // a game's overrides: per tier, per preset, and what it has off
  const overrides = { desktop: { postfx: { volumetric: false, ssr: { scale: 0.4, denoise: 4 } }, mine: { a: 1 } }, ultra: { mine: { b: 2 } } };
  const u = res('?quality=ultra', { overrides }), s = u.settings;
  check('ultra patches the game\'s own reflections', s.postfx.ssr.denoise === 4 && s.postfx.ssr.scale === 0.75);
  check('a preset leaves off what the game has off', s.postfx.volumetric === false && u.graphics.levels.lightShafts === 'off');
  check('overrides.ultra lies over overrides.desktop', s.mine.a === 1 && s.mine.b === 2 && res('?quality=high', { overrides }).settings.mine.b === undefined);
  check('the player can switch it on', res('?quality=ultra&graphics=lightShafts:high', { overrides }).settings.postfx.volumetric === true);
  const on = res('?quality=ultra', { overrides: { ...overrides, ultra: { postfx: { volumetric: { density: 2 } } } } }).settings.postfx.volumetric;
  check('overrides.ultra can switch it on, at the ultra level', on.density === 2 && on.steps === 32);
}
{ // a game's own options
  const options = { viewDistance: { ultra: (s) => ({ world: { streamRadius: s.world.streamRadius * 2 } }) }, traffic: { label: 'Cars', low: { world: { traffic: 1 } } }, bloom: null, rain: { label: 'Rain', off: { rain: 0 }, high: {} } };
  const q = res('?quality=ultra', { options }), g = q.graphics;
  check('a game adds levels', q.settings.world.streamRadius === 1800 && g.levels.viewDistance === 'ultra');
  check('an option without the preset\'s level stays the game\'s own', g.levels.traffic === 'high' && g.levels.rain === 'high');
  check('a game renames and removes options', g.list().find((r) => r.id === 'traffic').label === 'Cars' && !g.levels.bloom);
  check('without levels of its own a game has no view distance or traffic', !res().graphics.levels.viewDistance && !res().graphics.levels.traffic && eq(Object.keys(graphicsOptions()), OPTION_IDS));
}

// ---- the controller: live or after a reload, stored
{
  const calls = [];
  const engine = { setMaxPixelRatio: (...a) => calls.push(['ratio', ...a]), onTooSlow: null };
  const postfx = { gbuffer: {}, atmo: {}, aoPass: { enabled: true }, bloomPass: { enabled: true }, set: (k, v) => calls.push([k, v]) };
  const g = res('').graphics.use({ engine, postfx });
  let heard = 0; const off = g.on(() => heard++);
  check('nothing waits at the start', !g.needsReload && !g.custom);
  check('set: a live option shows at once', g.set('reflections', 'off') === true && calls.some(([k, v]) => k === 'ssr' && v === false) && heard === 1);
  check('... and is stored beside the preset', store.get(QUALITY_STORAGE_KEY) === 'high' && storedOptions().reflections === 'off' && g.custom);
  check('... and comes back with the next page', res('').graphics.levels.reflections === 'off' && res('').source === 'stored');
  check('set: shadows wait for a reload', g.set('shadows', 'ultra') === false && g.needsReload && eq(g.pending(), ['Shadows']));
  g.set('shadows', 'high'); g.set('reflections', 'high');
  check('back on the preset\'s levels nothing is stored', eq(g.picks, {}) && !store.has(`${QUALITY_STORAGE_KEY}.options`) && !g.needsReload);
  g.set('ambientOcclusion', 'off'); g.set('bloom', 'off');
  check('passes are switched on the running PostFX', postfx.aoPass.enabled === false && postfx.bloomPass.enabled === false);
  calls.length = 0; g.setPreset('ultra');
  check('setPreset drops single options and applies what it can', eq(g.picks, {}) && postfx.aoPass.enabled && calls.some(([k, v]) => k === 'ssr' && v.steps === 40) && eq(calls.find(([k]) => k === 'ratio'), ['ratio', 2, 1.5]) && eq(g.pending(), ['Shadows']));
  calls.length = 0; g.setPreset('low');
  check('the other tier: all of it after a reload, the picture untouched', eq(g.pending(), ['Graphics']) && !calls.length && storedTier() === 'mobile');
  check('its levels start at Standard, not at Medium', g.list()[0].levels.map((l) => l.label).join() === 'Low,Standard,High');
  check('its menu has the options of that tier', eq(g.list().map((r) => r.id), ['resolution', 'shadows', 'bloom']));
  off(); g.setPreset('high'); check('on() returns its off switch', heard > 5 && (() => { const n = heard; g.setPreset('ultra'); return heard === n; })());
  check('unknown names throw and list the real ones', throws(() => g.set('fog', 'off'), /reflections/) && throws(() => g.set('shadows', 'off'), /medium/) && throws(() => g.setPreset('max'), /ultra/));
  const bare = res('?quality=high').graphics;
  check('without a postfx every effect waits for a reload', bare.set('reflections', 'off') === false && eq(bare.pending(), ['Reflections']));
  check('remove() takes options out of the menu', !bare.remove('resolution').levels.resolution && bare.list().every((r) => r.id !== 'resolution'));
  check('rows run from the lightest level to the best', eq(g.list().find((r) => r.id === 'reflections').levels.map((l) => l.id), ['off', 'medium', 'high', 'ultra']));
  store.clear();
}
{ // no G-buffer (the mobile tier): nothing that needs it is touched
  const seen = []; applyGraphics(tierSettings('mobile'), { postfx: { gbuffer: null, atmo: {}, aoPass: { enabled: true }, bloomPass: {}, set: (k) => seen.push(k) } });
  check('applyGraphics without a G-buffer leaves reflections and motion blur alone', eq(seen, ['volumetric']));
}

// ---- storage: old values, junk
store.set(QUALITY_STORAGE_KEY, 'desktop'); check('an old stored "desktop" is high', storedPreset() === 'high' && res('').preset === 'high');
store.set(QUALITY_STORAGE_KEY, 'mobile'); check('an old stored "mobile" is low', storedPreset() === 'low' && res('').tier === 'mobile');
storePreset('ultra', { shadows: 'low' }); check('storePreset / storedPreset / storedOptions', storedPreset() === 'ultra' && storedTier() === 'desktop' && eq(storedOptions(), { shadows: 'low' }));
check('?quality= leaves the stored options out', res('?quality=high').graphics.levels.shadows === 'high');
store.set(`${QUALITY_STORAGE_KEY}.options`, '{"shadows":"huge","fog":"off"}'); check('stored levels that do not exist are ignored', res('').graphics.levels.shadows === 'ultra');
store.set(`${QUALITY_STORAGE_KEY}.options`, '[broken'); check('broken stored options read as none', eq(storedOptions(), {}));
storeTier('desktop'); check('storeTier forgets the single options', !store.has(`${QUALITY_STORAGE_KEY}.options`));
storePreset(null); check('storePreset(null) forgets both', !store.size);

// ---- the device
const gpu = { 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)': 'high', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Max, Unspecified Version)': 'ultra', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)': 'ultra',
  'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'ultra', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high', 'ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)': 'ultra',
  'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'medium', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'medium', 'Apple GPU': 'high', '': 'high' };
for (const [name, want] of Object.entries(gpu)) check(`recommends ${want} for ${name || 'a GPU without a name'}`, recommendPreset('desktop', name) === want, recommendPreset('desktop', name));
check('a phone gets low whatever its GPU', recommendPreset('mobile', 'Apple M4') === 'low' && res('', { env: PHONE }).preset === 'low');
check('resolveQuality recommends by the GPU', res('', { env: { ...PC, renderer: 'Apple M4 Pro' } }).preset === 'ultra' && res('', { env: { ...PC, renderer: 'Apple M4 Pro' } }).recommendedPreset === 'ultra');
check('lighter after a lost context goes to low', res('', { contextLosses: 1 }).preset === 'low');

// ---- easing off
{
  const fast = { env: { ...PC, renderer: 'Apple M4' } }, engine = { setMaxPixelRatio() {}, onTooSlow: null };
  const postfx = { gbuffer: {}, atmo: {}, aoPass: {}, bloomPass: {}, set() {} };
  const g = res('', fast).graphics.use({ engine, postfx }), down = [];
  check('the engine\'s onTooSlow is taken while the preset is a recommendation', typeof engine.onTooSlow === 'function');
  for (let i = 0; i < 12; i++) down.push(g.easeOff());
  check('every effect leaves ultra before one goes under high', eq(down.slice(0, 4).sort(), ['ambientOcclusion', 'lightShafts', 'reflections', 'resolution']) && g.eased);
  check('it stops at medium, never at off', down[8] === null && ['lightShafts', 'reflections', 'ambientOcclusion', 'resolution'].every((k) => g.levels[k] === 'medium'));
  check('nothing is stored as the player\'s choice', !store.has(QUALITY_STORAGE_KEY));
  check('the next load is recommended one preset lower', res('', fast).preset === 'high' && res('', fast).source === 'recommended');
  g.setPreset('ultra'); check('what the player picks is not eased', g.easeOff() === null && !g.eased && g.levels.reflections === 'ultra');
  const e2 = { setMaxPixelRatio() {}, onTooSlow: null }; res('', fast).graphics.use({ engine: e2, postfx }); check('... nor on the next load', e2.onTooSlow === null);
}
check('core exports the module', ['GRAPHICS_PRESETS', 'GRAPHICS_OPTIONS', 'PRESET_IDS', 'applyGraphics', 'GraphicsControl', 'recommendPreset', 'storePreset'].every((k) => core[k]));

console.log(results.join('\n'));
console.log(failures ? `\n${failures} FAILED` : `\nall passed (${results.length} checks)`);
process.exit(failures ? 1 : 0);
