// The invented names (docs/WORLD_STANDARD.md section 9): the national brands (samples/shared/brands/) and every city's
// names.json pass the name check (tools/checks/names.mjs) with their logos (logos.js), the check catches a one-letter change, a swap of two neighbouring
// letters and, in a short name, a changed vowel of every denied name, and a logo built to every denied look (that
// kind of business, those colours, those shapes), and the deny list stays out of the game (nothing in src/ or
// samples/ reads it).
// node test/names.mjs
import fs from 'node:fs';
import path from 'node:path';
import { LOOKS, checkNames, clashes, denyList, denyLooks, denyTargets, hues, lookClashes } from '../tools/checks/names.mjs';
import { manifests } from '../tools/map/cities.mjs';
import { STORES, SERVICES } from '../samples/shared/street/stores/brands.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };

const targets = denyTargets(denyList()), KINDS = ['wordmark', 'symbol', 'monogram', 'emblem', 'script', 'stacked'];
const nat = await checkNames('shared', targets);
check('the national brands pass the name check, every van livery a brand', nat.problems.length === 0, nat.problems.slice(0, 5).join('; '));
check('15 to 30 national chains besides the van liveries', nat.counts.own >= 15 && nat.counts.own <= 30, `${nat.counts.own} chains, ${nat.counts.brands - nat.counts.own} livery brands`);
const r = await checkNames('atlanta', targets);
check('atlanta: names.json passes the name check', r.problems.length === 0, r.problems.slice(0, 5).join('; '));
check('atlanta: every kind of logo is used, about a third pure wordmarks', KINDS.every((k) => r.counts.kinds[k] >= 4), JSON.stringify(r.counts.kinds));
check('atlanta: 60 to 80 brands besides the van liveries and the modelled streets\' shops (names.json `street`), every place matched to map records',
  r.counts.own - r.counts.street >= 60 && r.counts.own - r.counts.street <= 80 && r.counts.records >= r.counts.places, `${r.counts.own} own brands, ${r.counts.street} of them the streets', ${r.counts.places} places, ${r.counts.records} records`);

// every other city with a names.json beside its manifest: its own local brands, the national ones merged in
const others = Object.entries(manifests()).filter(([id, f]) => id !== 'atlanta' && fs.existsSync(path.join(path.dirname(f), 'names.json')));
for (const [id] of others) {
  const c = await checkNames(id, targets), n = c.counts;
  check(`${id}: names.json passes the name check (neon, LED-screen ads and sign shapes in their shares)`, c.problems.length === 0, c.problems.slice(0, 5).join('; '));
  check(`${id}: 30 to 45 local brands, every kind of logo used, every place matched to map records`,
    n.local >= 30 && n.local <= 45 && KINDS.every((k) => n.kinds[k] >= 2) && n.records >= n.places, `${n.local} local, ${JSON.stringify(n.kinds)}, ${n.places} places, ${n.records} records`);
}
check('every city with a names.json is checked', others.length >= 3, others.map(([id]) => id).join(', '));

// variants of every denied name made here, so no real name is written in this file
const next = (c) => (c === 'z' ? 'b' : String.fromCharCode(c.charCodeAt(0) + (/[aeiou]/.test(String.fromCharCode(c.charCodeAt(0) + 1)) ? 2 : 1)));
const VOWELS = 'aeiou';
let made = 0;
const missed = [];
for (const t of targets) {
  const f = t.forms[0], m = f.length >> 1, variants = [];
  if (f.length >= 6) variants.push(f.slice(0, m) + next(f[m]) + f.slice(m + 1), f.slice(0, m - 1) + f[m] + f[m - 1] + f.slice(m + 1));
  else if (f.length >= 4) { const i = [...f].findIndex((c) => VOWELS.includes(c)); if (i >= 0) variants.push(f.slice(0, i) + VOWELS[(VOWELS.indexOf(f[i]) + 1) % 5] + f.slice(i + 1)); }
  for (const v of variants) { made++; if (v !== f && !clashes(v, targets).some((c) => c.entry === t.entry)) missed.push(v); }
}
check('every one-letter change, neighbour swap and (short names) vowel change of a denied name is caught', missed.length === 0 && made > 1000, `${made} variants, ${missed.length} missed`);

// a logo made to each denied look, so no real name is written here either
const HEX = { red: '#d32f2f', orange: '#f57c00', yellow: '#fdd835', green: '#2e7d32', blue: '#1565c0', purple: '#6a1b9a', pink: '#e91e8c', brown: '#5d4037', black: '#111111', white: '#ffffff', grey: '#888888' };
check('the colour words read the colours they name (teal as green and blue, gold as yellow and orange)',
  Object.entries(HEX).every(([w, c]) => hues([c]).has(w)) && ['green', 'blue'].every((w) => hues(['#138a8a']).has(w)) && ['yellow', 'orange'].every((w) => hues(['#ffb000']).has(w)));
const looks = denyLooks(), unseen = looks.filter((d) => !lookClashes(d.kinds ? d.kinds[0] : 'bank', d.colours.map((c) => HEX[c]), new Set(d.shapes.map((a) => a[0])), looks).includes(d));
check('a logo of every denied look (its business, colours and shapes) is caught', unseen.length === 0 && looks.length > 80, `${looks.length} looks, ${unseen.length} missed`);
check('the same shapes in other colours, and a red cross anywhere, are told apart',
  looks.every((d) => !d.colours.length || !lookClashes(d.kinds ? d.kinds[0] : 'bank', ['#888888'], new Set(d.shapes.map((a) => a[0])), looks).includes(d)) && lookClashes('pharmacy', ['#d32f2f', '#ffffff'], new Set(['cross']), []).length === 1);

// the names lettered in game code besides names.json: Miami's hotel neon, New York's screen ads, theatre marquees and
// shop fascias
const code = (f) => fs.readFileSync(new URL(`../samples/${f}`, import.meta.url), 'utf8');
const listed = (src, from) => { const i = src.indexOf(from); return src.slice(i, src.indexOf('];', i)); };
const lettered = [...listed(code('miami-drive/world.js'), 'export const NEON_NAMES').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const nyc = code('nyc-night/signage.js');
lettered.push(...[...nyc.matchAll(/\(g, w, h\) => \{ \/\/ ([A-Z][A-Z0-9+ ]*[A-Z0-9+])/g)].map((m) => m[1]), ...[...listed(nyc, 'const MARQUEES').matchAll(/\['([^']+)', '([^']+)'/g)].flatMap((m) => [m[1], m[2]]),
  ...[...listed(nyc, 'const FASCIAS').matchAll(/\[["']([^"']+)["'], '/g)].map((m) => m[1]));
const lettClash = lettered.filter((n) => clashes(n, targets).length);
check("the names lettered in game code (Miami's neon, New York's screen ads, marquees and fascias) pass the name check", lettered.length >= 52 && !lettClash.length, `${lettered.length} names${lettClash.length ? `; ${lettClash.join(', ')}` : ''}`);

// Atlanta's roadside stores paint their signs at load (samples/shared/street/stores): their names and marks, and the
// words on their boards
const stores = Object.entries(STORES), storeClash = [...stores.map(([, b]) => b.name), ...SERVICES].filter((n) => clashes(n, targets).length);
const storeLooks = stores.filter(([, b]) => b.look.some((w) => !LOOKS.includes(w)) || lookClashes(b.kind, b.colours, new Set(b.look), looks).length).map(([id]) => id);
const national = JSON.parse(code('shared/brands/names.json')), atlanta = JSON.parse(code('atlanta-drive/names.json'));
const letters = (n) => n.toLowerCase().replace(/[^a-z]/g, ''), known = new Set([...national.brands, ...atlanta.brands].map((b) => letters([b.word || b.name || b.id].flat().join(""))));
check("the roadside stores' names and marks pass the name check, those the atlas has too spelt the same",
  stores.length >= 9 && !storeClash.length && !storeLooks.length && ['lodestar', 'amberway', 'trailhead', 'stopwell', 'smashline', 'sagebrook', 'sweetgum'].every((id) => known.has(letters(STORES[id].name))),
  [`${stores.length} names`, ...storeClash, ...storeLooks].join(', '));

const shipped = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'public' && e.name !== 'node_modules') walk(p); } else if (/\.(m?js|json|html)$/.test(e.name) && fs.readFileSync(p, 'utf8').includes('deny-names')) shipped.push(p); } };
for (const d of ['src', 'samples']) walk(new URL(`../${d}/`, import.meta.url).pathname);
check('the deny list is read by no game file (src/, samples/)', shipped.length === 0, shipped.join(' '));
process.exit(failures ? 1 : 0);
