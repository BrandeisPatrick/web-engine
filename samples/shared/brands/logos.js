// The national brands' logos (names.json beside this file, docs/WORLD_STANDARD.md section 9): one recipe per chain,
// the same in every city, drawn by tools/logo-draw.mjs into each city's sign atlas (tools/sign-atlas.mjs). Build-time
// data: no game file imports it. The recipe format is the cities' (samples/<page>/logos.js): each brand is one idea
// drawn for it, its own typeface and what was done to the letters and, where it has a mark, that mark's own vector
// paths (a 100 x 100 box, y down); kind: wordmark | symbol | monogram | emblem | script | stacked; look: what the mark
// shows, in the name check's vocabulary (tools/checks/names.mjs LOOKS).
//
// Also the recipe helpers the cities' logos.js import from here:
//   T(text, type, o)        a line of lettering          sub(text, o)        a small spaced line under it
//   leaf(x0, y0, x1, y1, f) a pointed leaf path          mirror(points)      points mirrored about x = 50
//   none                    a swap that drops a letter   W(type, o)          a place's plain wordmark recipe
//   mono(letter, type, shape, o)  a monogram mark: a letter on a shape
import { circ, ring, poly, rrect } from '@vibe/engine/world'; // the path helpers (world/Marks.js)

export const T = (t, type, o) => ({ t, type, ...o });
export const sub = (t, o) => ({ t, type: 'avenirNextDemiBold', size: 0.34, track: 0.34, lead: 0.3, ...o });
export const mirror = (pts) => pts.map(([x, y]) => [100 - x, y]);
/** A pointed leaf from (x0, y0) to (x1, y1), `f` wide as a fraction of its length. */
export const leaf = (x0, y0, x1, y1, f = 0.32) => {
  const dx = x1 - x0, dy = y1 - y0, nx = -dy * f, ny = dx * f, n = (v) => +v.toFixed(1);
  return `M${n(x0)} ${n(y0)}Q${n(x0 + dx / 2 + nx)} ${n(y0 + dy / 2 + ny)} ${n(x1)} ${n(y1)}Q${n(x0 + dx / 2 - nx)} ${n(y0 + dy / 2 - ny)} ${n(x0)} ${n(y0)}Z`;
};
export const none = { ar: 0, pad: 0, layers: [] };
export const W = (type, o) => ({ kind: 'wordmark', look: [], style: { type, ...o } });
export const mono = (letter, type, shape, o = {}) => ({ layers: [{ d: shape, rule: 'evenodd', ...o.shape }, { t: letter, type, s: o.s || 56, y: o.y || 69, x: o.x, fill: o.fill || 'ink' }] });

// shapes that sit over a dotless i
const basil = { s: 0.2, y: 0.5, x: 0.05, layers: [{ d: leaf(20, 96, 84, 6, 0.42) }] };
const coin = { s: 0.27, y: 0.6, layers: [{ d: circ(50, 50, 50), fill: 'accent' }, { d: ring(50, 50, 34, 26), rule: 'evenodd', fill: 'cut' }] };
const nap = { s: 0.27, y: 0.6, layers: [{ d: circ(50, 50, 50), fill: 'accent' }] };

/** The national brands' logos, by brand id (the van liveries' brands take their livery's mark: none here). */
export const BRANDS = {
  lodestar: { kind: 'symbol', look: ['star4'], markScale: 1.9, gap: 0.3,
    mark: { ar: 0.84, layers: [{ d: poly([[42, 0], [50, 42], [84, 50], [50, 58], [42, 100], [34, 58], [0, 50], [34, 42]]) }, { d: poly([[42, 50], [42, 0], [50, 42]]) + poly([[42, 50], [84, 50], [50, 58]]) + poly([[42, 50], [42, 100], [34, 58]]) + poly([[42, 50], [0, 50], [34, 42]]), fill: 'accent' }] },
    lines: [T('LODESTAR', 'futuraBold', { slant: 0.14, track: 0.01 })] },
  amberway: { kind: 'wordmark', look: ['stripes'],
    lines: [T('amberway', 'avenirNextHeavyItalic', { track: -0.02, tone: [[0, 5, 'accent']], fx: { cuts: [[0.1, 0.035], [0.2, 0.022]] } })],
    stack: [T('amber', 'avenirNextHeavyItalic', { fill: 'accent', track: -0.02, fx: { cuts: [[0.1, 0.035], [0.2, 0.022]] } }), T('way', 'avenirNextHeavyItalic', { fit: true, lead: 0.12, fx: { cuts: [[0.1, 0.035], [0.2, 0.022]] } })] },
  'mortar-leaf': { kind: 'wordmark', look: [],
    lines: [T('mortar&leaf', 'helveticaNeueMedium', { track: -0.015, tone: [[6, 7, 'accent', 'baskervilleSemiBoldItalic']] })] },
  elmstead: { kind: 'symbol', look: ['tree', 'arch'], markScale: 1.75,
    mark: { ar: 0.86, layers: [{ d: 'M3 60A40 52 0 0 1 83 60Z', fill: 'accent' }, { d: 'M43 60V16M43 60L22 26M43 60L64 26', stroke: 4.5, fill: 'cut', cap: 'butt' }, { d: 'M37 60H49V92H37Z' }, { d: 'M17 92H69V100H17Z' }] },
    lines: [T('ELMSTEAD', 'baskervilleSemiBold', { caps: 0.8, track: 0.07 })] },
  calverton: { kind: 'monogram', look: ['ring', 'letter:c'], markScale: 1.25,
    mark: { layers: [{ d: ring(50, 50, 50, 45), rule: 'evenodd', fill: 'accent' }, { t: 'C', type: 'didotBold', s: 66, y: 73 }] },
    lines: [T('CALVERTON', 'didot', { track: 0.14 }), sub('SAVINGS', { fill: 'accent' })] },
  daybreak: { kind: 'emblem', look: ['roundel', 'sun', 'horizon'], markScale: 2.2,
    mark: { named: true, layers: [{ d: ring(50, 50, 49, 46.5), rule: 'evenodd' }, { arc: 'DAYBREAK', r: 31, s: 13.5, type: 'gillSansBold', track: 0.16 }, { arc: 'COFFEE ROASTERS', r: 43.5, s: 7.5, type: 'gillSansSemiBold', track: 0.22, bottom: true },
      { d: 'M33 60A17 17 0 0 1 67 60Z', fill: 'accent' }, { d: 'M22 63H78V66H22Z' }, { d: 'M49 34H51V40H49Z', rep: [-60, -30, 0, 30, 60], at: [50, 60], fill: 'accent' }] },
    lines: [T('DAYBREAK', 'gillSansBold', { track: 0.14 })] },
  oakroast: { kind: 'emblem', look: ['plaque', 'acorn'], markScale: 2,
    mark: { named: true, ar: 1.9, layers: [{ d: rrect(2, 2, 186, 96, 10) + rrect(6, 6, 178, 88, 7), rule: 'evenodd' }, { t: 'OAKROAST', x: 95, y: 62, s: 27, type: 'americanTypewriterBold', track: 0.01 }, { t: 'COFFEE COMPANY', x: 95, y: 81, s: 10.5, type: 'gillSansBold', track: 0.3, fill: 'accent' },
      { d: 'M84 22A11 7 0 0 1 106 22Z', fill: 'accent' }, { d: 'M86 24Q95 42 104 24Z', fill: 'accent' }, { d: 'M20 24H72V26H20ZM118 24H170V26H118Z', fill: 'accent' }] },
    lines: [T('OAKROAST', 'americanTypewriterBold', { track: 0.02 })] },
  stackhouse: { kind: 'stacked', look: ['bar'],
    lines: [T('STACKHOUSE', 'futuraCondensedExtraBold', { track: 0.02, fx: { under: { th: 0.11, gap: 0.12 } } })],
    stack: [T('STACK', 'futuraCondensedExtraBold', { track: 0.02, fx: { under: { th: 0.13, gap: 0.13 } } }), T('HOUSE', 'futuraCondensedExtraBold', { fit: true, lead: 0.13 })] },
  basilio: { kind: 'script', look: ['leaf', 'swash'],
    lines: [T('Basılıo’s', 'brushScriptMT', { dots: { 3: basil, 5: basil }, kern: { 7: -0.1, 8: -0.12 }, fx: { under: { kind: 'swash', th: 0.1, gap: 0.02 } } })] },
  stayward: { kind: 'wordmark', look: ['bar'],
    lines: [T('stayward', 'helveticaNeueBold', { track: -0.02, tone: [[4, 8, 'ink', 'helveticaNeueLight']], fx: { under: { th: 0.09, gap: 0.1, to: 0.47 } } })] },
  lingerwood: { kind: 'script', look: [],
    grow: 1.15,
    lines: [T('Lingerwood', 'snellRoundhandBlack'), sub('SUITES', { size: 0.24, lead: 0.16, fill: 'accent' })] },
  roamwell: { kind: 'wordmark', look: ['wave'],
    lines: [T('roamwell', 'gillSansUltraBold', { track: -0.01, fx: { under: { kind: 'wave', n: 1.5, th: 0.26, gap: 0.04 } } })],
    stack: [T('roam', 'gillSansUltraBold'), T('well', 'gillSansUltraBold', { fit: true, lead: 0.12, fx: { under: { kind: 'wave', n: 1.5, th: 0.26, gap: 0.06 } } })] },
  verandah: { kind: 'symbol', look: ['portico'], markScale: 1.9,
    mark: { layers: [{ d: 'M2 18H98V28H2Z' }, { d: 'M10 28H18V84H10ZM35 28H43V84H35ZM57 28H65V84H57ZM82 28H90V84H82Z' }, { d: 'M10 56H90V60H10Z', fill: 'accent' }, { d: 'M0 84H100V92H0Z' }] },
    lines: [T('VERANDAH', 'didotBold', { track: 0.16 }), sub('SUITES', { fill: 'accent' })] },
  lanterna: { kind: 'wordmark', look: ['diamond'],
    lines: [T('lanterna', 'didotItalic', { track: 0.02 }), sub('HOTELS', { size: 0.24, track: 0.7, fill: 'accent' })] },
  kip: { kind: 'wordmark', look: ['dot'],
    lines: [T('kıp', 'arialRoundedMTBold', { track: -0.02, dots: { 1: nap } })] },
  lumacell: { kind: 'symbol', look: ['squircle', 'dot'], markScale: 1.5, gap: 0.3,
    mark: { layers: [{ d: rrect(4, 4, 92, 92, 26) }, { d: circ(68, 32, 23), fill: 'cut' }, { d: circ(68, 32, 12), fill: 'accent' }] },
    lines: [T('lumacell', 'futuraMedium', { track: 0.01 })] },
  tessline: { kind: 'wordmark', look: ['bar'],
    lines: [T('tessline', 'avenirNextBold', { track: -0.02, tone: [[0, 4, 'accent']], fx: { under: { th: 0.05, gap: 0.12, from: 0.5 } } })] },
  gearhaus: { kind: 'wordmark', look: ['plate'],
    lines: [T('GEARHAUS', 'avenirNextCondensedHeavyItalic', { track: 0.03, fx: { plate: { shape: 'slant', fill: 'accent', padX: 0.34, padY: 0.2 } } })] },
  dimewise: { kind: 'wordmark', look: ['dot', 'coin'],
    lines: [T('dımewıse', 'avenirNextHeavy', { track: -0.03, dots: { 1: coin, 5: coin } })] },
  'bramble-mutual': { kind: 'symbol', look: ['berry', 'dots'], markScale: 1.15,
    mark: { ar: 0.9, layers: [{ d: [[19, 44], [45, 44], [71, 44], [32, 66], [58, 66], [45, 88]].map(([x, y]) => circ(x, y, 12)).join('') }, { d: leaf(45, 28, 16, 8) + leaf(45, 28, 74, 8) + leaf(45, 30, 45, 0, 0.3), fill: 'accent' }] },
    lines: [T('Bramble', 'baskervilleSemiBold'), T('MUTUAL', 'baskervilleSemiBold', { fit: 0.96, track: 0.3, lead: 0.26, fill: 'accent' })] },
  wayline: { kind: 'wordmark', look: ['stripes'],
    lines: [T('WAYLINE', 'gillSansBold', { slant: 0.24, track: 0.1, fx: { under: { kind: 'double', th: 0.16, gap: 0.14 } } })] },
  varenne: { kind: 'symbol', look: ['oval', 'letter:v'], markScale: 1.9, gap: 0.5,
    mark: { ar: 1.5, layers: [{ d: 'M3 50a72 47 0 1 0 144 0a72 47 0 1 0 -144 0ZM11 50a64 39 0 1 0 128 0a64 39 0 1 0 -128 0Z', rule: 'evenodd' }, { d: poly([[46, 22], [60, 22], [74, 62], [69, 78]]) + poly([[104, 22], [90, 22], [76, 62], [81, 78]]) }] },
    lines: [T('VARENNE', 'avenirNextMedium', { track: 0.36 })] },
};
