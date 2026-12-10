// Name check: every name a city letters (names.json in the city's folder: places' names and crowns, its local brands'
// names and words; samples/shared/brands/names.json: the national brands', the van liveries' among them) against the
// deny list of real companies, institutions, teams and venues (data/deny-names.txt, the one file in the repository with
// real brand names, never shipped). A name clashes when a run of its words is within a few letters of a denied name
// (Damerau-Levenshtein: none up to 5 letters, 1 up to 8, 2 up to 12, else 3), is a short denied name with one vowel
// changed, or sounds the same (a Metaphone-like key: vowels kept for a short name, any run of vowels one sound for a
// longer one); the category words (bank, hotel, coffee ...) and the cities' geography (atlanta, peachtree, wacker ...)
// pass on their own.
//
// The logos too (logos.js beside each names.json): a logo's look is its kind, its lettering (script, serif, slab or
// sans; italic; lowercase), its plate and what its mark shows (the recipe's `look`, in the vocabulary LOOKS); it
// clashes with a real chain's look (the deny list's `look:` lines) when the business is of that kind, the logo's
// colours include the chain's and its look has the chain's shapes. A cross in red or green is refused on anything.
//
// Also checks the files: ids, colours, sign shapes (a pylon only for fuel, car washes, parking and roadside chains),
// references, a logo of its own for every brand and every place without a brand (its kind, typefaces and look words
// known; no two brands one mark, no place another brand's), a brand's place in the brand's colours, and that every
// place's record key names records of the city's map. The national brands are checked once (city 'shared': their
// fields, logos and names, and every van livery a brand); a city's run checks its places and local brands one by one
// and its whole set with the national brands in: about a third pure wordmarks, a national share about a third, 6 to 10
// brands with LED-screen ads, a fifth to two fifths of its shop brands neon, and its local shops' signs about 60 % on
// the shop front (band, box, letters) and 25 % projecting (blade, disc). The rule: docs/WORLD_STANDARD.md section 9.
//   node tools/checks/names.mjs [--city=atlanta|shared]        (npm test runs it through test/names.mjs)
//   export denyList(), denyLooks(), denyTargets(list), clashes(text, targets), LOOKS, lookOf(logo), hues(colours),
//   lookClashes(kind, colours, look, looks), placeRecords(map, places), checkNames(city)
import fs from 'node:fs';
import { LIVERIES } from '../../src/world/Liveries.js';
import { pointInRing } from '../../src/world/geom.js';
import { FACES, faceClass } from '../logo-draw.mjs';
import { SIGNS, readNames, brandsOf, placeLogo } from '../sign-atlas.mjs';
import { parseArgs } from './lib.mjs';
import { isMain } from '../cli.mjs';

const ROOT = new URL('../../', import.meta.url);
const STOP = new Set(['the', 'of', 'and', 'at', 'in', 'by', 'on', 'for', 'a', 'an', 'co', 'inc', 'corp', 'llc', 'de', 'la', 'le']);
/** Words that name a kind of business or building, not one business: fine on their own, left out of a denied name's core. */
const CATEGORY = new Set(('bank banks trust savings credit union financial insurance mutual federal hotel hotels inn inns suites suite ' +
  'resort resorts collection portfolio motel lodge market markets foods food grocery grocers supermarket pharmacy drugs drug store ' +
  'stores shop shops mart supply university college school institute state technology tech polytechnic hospital healthcare health ' +
  'medical center centre clinic memorial childrens children stadium arena park field theatre theater hall plaza tower towers building ' +
  'square coffee cafe donuts burger burgers chicken pizza grill kitchen steakhouse bar barbecue bbq fuel gas oil energy power company ' +
  'airlines air airways lines transit rapid authority parts auto automotive motors wireless mobile communications cable express parcel ' +
  'service services logistics rent car sports club fc team grand plaza one two cleaners wash tire tires gym books diner taproom lounge ' +
  'barbers nails spa creamery residences apartments office offices courthouse capitol exposition terminal coach coaches station ' +
  'beverage paper shuttle cancer proton therapy parking movers rental delivery ' +
  'deli delicatessen bagel bagels pizzeria pub tavern tap ale steak steaks chophouse sushi ramen noodle noodles korean japanese ' +
  'italian greek polish cuban irish jazz karaoke electronics camera cameras souvenirs gifts garage bowl lanes liquor liquors ' +
  'wine wines spirits seltzer soda lager beer brewing hot dog dogs beef gyros clothiers music repair bakery taqueria juice gelato ' +
  'gelateria seafood rooftop surf swim sunglasses cigar cigars tattoo farmacia banco department theatres cinema room roasters community').split(' '));
/** The cities' geography and generic place words: real, allowed, and left out of a denied name's core. */
const GEO = new Set(('atlanta georgia peachtree piedmont northside midtown downtown buckhead southern america american national united ' +
  'states us usa north south east west city metro metropolitan centennial castleberry fairlie luckie baker marietta decatur pine ' +
  'street avenue vine garnett five points new york miami chicago florida ' +
  'road drive way lane place boulevard broadway manhattan times herald bryant hudson gramercy chelsea harlem brooklyn bronx queens ' +
  'lexington madison amsterdam columbus fifth sixth seventh eighth ninth tenth central grand ' +
  'illinois loop wacker lasalle dearborn michigan wabash clark monroe adams jackson randolph washington lake lakeshore shore river ' +
  'kinzie halsted franklin wells congress roosevelt millennium prairie greektown ' +
  'beach ocean collins lincoln espanola lummus flamingo biscayne bay pointe point alton meridian coral havana brickell deco').split(' '));

/** Lower-case ASCII words: accents dropped, "AT&T" -> "att", apostrophes closed up, everything else a gap. */
export function words(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\w)&(\w)/g, '$1$2').replace(/['\u2019]/g, '')
    .split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
}

const denyLines = () => fs.readFileSync(new URL('tools/checks/data/deny-names.txt', ROOT), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
/** The deny list's names, comments, blank lines and looks left out. */
export const denyList = () => denyLines().filter((l) => !l.startsWith('look:'));
/** The deny list's looks: [{ entry, kinds: string[] | null (any), colours: string[], shapes: string[][] (all of; each one of) }]. */
export function denyLooks() {
  return denyLines().filter((l) => l.startsWith('look:')).map((l) => {
    const [entry, kinds, colours, shapes] = l.slice(5).split(' | ').map((v) => v.trim());
    return { entry, kinds: kinds === '*' ? null : kinds.split(' ').map((k) => KIND_WORDS[k] || k), colours: colours === '-' ? [] : colours.split(' '), shapes: shapes.split(' ').map((a) => a.split('|')) };
  });
}
const KIND_WORDS = { 'auto': 'auto parts', soft: 'soft drinks', car: 'car maker', coach: 'coach line', jazz: 'jazz club', department: 'department store' };
/** Groups of names.json kinds a look's kind may name. */
const KINDS = {
  food: ['burger', 'pizza', 'chicken', 'grill', 'diner', 'barbecue', 'soul food', 'taqueria', 'ice cream', 'donuts', 'juice bar', 'bakery',
    'deli', 'bagels', 'hot dogs', 'italian beef', 'steakhouse', 'sushi', 'korean barbecue', 'ramen', 'greek', 'cafe', 'cuban', 'gelato', 'seafood'],
  shop: ['grocer', 'discount store', 'convenience', 'hardware', 'books', 'liquor', 'pharmacy', 'department store', 'electronics', 'souvenir',
    'menswear', 'music store', 'surf shop', 'sunglasses', 'cigars'],
  bank: ['bank', 'insurance'], team: ['football team', 'soccer team', 'basketball team', 'stadium', 'arena'],
};
/** Kinds with no shop front of their own: their signs are on towers, stadiums, stations, screens and vans. */
const NO_SHOP = new Set(['fuel', 'car maker', 'airline', 'soft drinks', 'beer', 'power company', 'paper company', 'cable and internet', 'transit',
  'coach line', 'insurance', ...KINDS.team]);
/** Kinds whose sign may be a roadside pylon. */
const ROADSIDE = new Set(['fuel', 'car wash', 'parking', 'convenience', 'burger', 'chicken', 'hotel', 'van rental', 'tyres', 'auto parts']);
const COLOURS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'black', 'white', 'grey'];
/** What a mark may show and how a logo may be built: the words a recipe's `look` and a deny look's shapes are written in. */
export const LOOKS = ('wordmark symbol monogram emblem script stacked serif slab sans italic lowercase plate ' + // derived by lookOf
  'acorn animal arc arch arches arches3 arrow bar bars bat bell berry bird blaze bolt book boot bow bubbles bullseye bun check chevron coach coin column cross cross-bands ' +
  'crown cut diamond dot dots drop fan figure fish flag flame flower fox gate glass globe grape grid hands harp hat heart hexagon hop horizon house key lantern leaf ' +
  'lettercut moon needles note numeral octagon outline oval petals pill pinnate pinwheel plaque portico pot quartered ring rings roof roundel rules seal ' +
  'shadow shell shield slash snowflake sprout square squircle star3 star4 star5 starburst stripes sun sunburst swash tile tread tree triangle trident wave wheel wing').split(' ');

/** The colour words of #rrggbb colours (teal: green and blue; gold: yellow and orange). */
export function hues(colours) {
  const out = new Set();
  for (const c of colours) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : ((hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) * 60;
    if (l > 0.86 || (s < 0.16 && l > 0.7)) out.add('white'); else if (l < 0.1 || (s < 0.16 && l < 0.25)) out.add('black'); else if (s < 0.16) out.add('grey');
    else if (h >= 8 && h < 48 && l < 0.4 && (s < 0.55 || l < 0.33)) out.add('brown');
    else if (h < 15 || h >= 345 || (h >= 330 && l < 0.4)) out.add('red');
    else if (h < 38) out.add('orange'); else if (h < 46) { out.add('orange'); out.add('yellow'); } else if (h < 70) out.add('yellow');
    else if (h < 160) out.add('green'); else if (h < 195) { out.add('green'); out.add('blue'); } else if (h < 255) out.add('blue');
    else if (h < 290 || l < 0.4) out.add('purple'); else out.add('pink');
  }
  return out;
}

/** A logo recipe's look: its kind, lettering and plate, its monogram's letters and its `look` words. */
export function lookOf(logo) {
  const l0 = logo.lines?.[0] || logo.style || {}, t = l0.t || '', out = new Set([logo.kind, ...(logo.look || [])]);
  if (l0.type) out.add(faceClass(l0.type));
  if (l0.slant || /Italic/.test(l0.type || '')) out.add('italic');
  if ((t && t === t.toLowerCase()) || l0.case === 'lower') out.add('lowercase');
  if (l0.fx?.plate) out.add('plate');
  if (logo.kind === 'script') out.add('script');
  return out;
}

/** The denied looks a logo clashes with: `kind` of business, its #rrggbb `colours`, its look (a Set). */
export function lookClashes(kind, colours, look, looks) {
  const have = hues(colours), out = looks.filter((d) => (!d.kinds || d.kinds.some((k) => k === kind || KINDS[k]?.includes(kind))) && d.colours.every((c) => have.has(c)) && d.shapes.every((alt) => alt.some((a) => look.has(a))));
  if (look.has('cross') && (have.has('red') || have.has('green')) && !out.length) out.push({ entry: 'a protected emblem (a red or green cross)' });
  return out;
}

/** Per denied name its spellings to compare: the whole name, and its core (category and geography words out) when 4+ letters. */
export function denyTargets(list) {
  return list.map((entry) => {
    const w = words(entry), full = w.join(''), core = w.filter((x) => !CATEGORY.has(x) && !GEO.has(x)).join('');
    return { entry, forms: [...new Set([full, core.length >= 4 ? core : ''].filter(Boolean))] };
  });
}

const tol = (n) => (n <= 5 ? 0 : n <= 8 ? 1 : n <= 12 ? 2 : 3);
/** Optimal-string-alignment distance (insert, delete, substitute, swap two neighbours), giving up past `max`. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let low = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      low = Math.min(low, d[i][j]);
    }
    if (low > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** A sound key in the manner of Metaphone: how a word is said, spelling aside (y a vowel, a run of vowels its first). */
export function soundKey(s) {
  return s.replace(/[^a-z]/g, '').replace(/([a-z])\1+/g, '$1')
    .replace(/^(kn|gn|pn|wr|ps)/, (m) => m[1]).replace(/^x/, 's').replace(/^wh/, 'w')
    .replace(/qu/g, 'k').replace(/(?<=[^aeiouy])w/g, '').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/sch/g, 'sk').replace(/tch/g, 'ch').replace(/gh/g, 'h')
    .replace(/c(?=[iey])/g, 's').replace(/g(?=[iey])/g, 'j').replace(/sh|ch/g, 'X').replace(/th/g, '0')
    .replace(/[qc]/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/v/g, 'f').replace(/d/g, 't')
    .replace(/[hw](?![aeiouy])/g, '').replace(/y/g, 'i').replace(/([aeiou])[aeiou]+/g, '$1').replace(/([^aeiou])\1+/g, '$1');
}
const vowelsAsOne = (k) => k.replace(/[aeiou]/g, 'A');
const oneVowelOff = (a, b) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1 &&
  [...a].every((c, i) => c === b[i] || (/[aeiouy]/.test(c) && /[aeiouy]/.test(b[i])));

/** The denied names `text` clashes with: [{ entry, form, run, how: 'spelling' | 'vowel' | 'sound' }]. */
export function clashes(text, targets) {
  const w = words(text).filter((x) => x.length > 1 && !/^\d+$/.test(x)), runs = new Set();
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= w.length; j++) {
    if (j === i + 1 && (CATEGORY.has(w[i]) || GEO.has(w[i]))) continue;
    runs.add(w.slice(i, j).join(''));
  }
  const out = [];
  for (const run of runs) for (const t of targets) for (const form of t.forms) {
    const k = tol(form.length), short = form.length <= 5, sr = soundKey(run), sf = soundKey(form);
    if (distance(run, form, k) <= k) out.push({ entry: t.entry, form, run, how: 'spelling' });
    else if (short && form.length >= 4 && oneVowelOff(run, form)) out.push({ entry: t.entry, form, run, how: 'vowel' });
    else if (form.length >= 4 && run.length >= 4 && (short ? sr.length >= 3 && sr === sf : vowelsAsOne(sr).length >= 4 && vowelsAsOne(sr) === vowelsAsOne(sf))) out.push({ entry: t.entry, form, run, how: 'sound' });
  }
  return out;
}

const centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
/**
 * Which map records each place names (names.json "places_are"): Map place id -> records, a record going to the first
 * place that matches it. map: a baked city.json.
 */
export function placeRecords(map, places) {
  const taken = new Set(), out = new Map();
  const campus = (map.uses || []).filter((u) => u.k === 'campus');
  for (const pl of places) {
    const K = pl.records, mine = [];
    const areas = K.ground ? campus.filter((u) => K.at.some(([x, z]) => pointInRing(x, z, u.p))) : null;
    for (const b of map.buildings) {
      if (taken.has(b) || !b.p || b.p.length < 3) continue;
      const [x, z] = centre(b.p);
      const ok = areas ? areas.some((u) => pointInRing(x, z, u.p))
        : Math.hypot(x - K.at[0], z - K.at[1]) <= K.r && [].concat(K.name).includes(b.n ?? null) && (!K.type || [].concat(K.type).includes(b.t));
      if (ok) { mine.push(b); taken.add(b); }
    }
    out.set(pl.id, mine);
  }
  return out;
}

/**
 * Every problem with a city's names.json and logos.js, the national brands (samples/shared/brands/) merged in; city
 * 'shared': the national brands alone. { problems: string[], counts: { places, brands, own (not liveries), local,
 * national (of own), records, names, kinds (logo kind -> brands), looks, shops, neon, ad, front, projecting } }: kinds,
 * national, shops (shop brands), neon and ad count the city's whole set; front and projecting its local shops' signs.
 */
export async function checkNames(city = 'atlanta', targets = denyTargets(denyList())) {
  const { names, logos, shared } = await readNames(city), alone = city === 'shared';
  const map = alone ? { buildings: [] } : JSON.parse(fs.readFileSync(new URL(`samples/public/${city}/map/city.json`, ROOT), 'utf8'));
  const lmFile = new URL(`samples/public/${city}/landmarks/landmarks.json`, ROOT);
  const landmarks = fs.existsSync(lmFile) ? JSON.parse(fs.readFileSync(lmFile, 'utf8')).landmarks : {};
  const P = [], bad = (s) => P.push(s);
  const hex = (c) => /^#[0-9a-f]{6}$/.test(c), brands = brandsOf(names, logos), places = names.places;
  const mine = (b) => alone || !shared.has(b.id); // checked one by one in this run: a city's run leaves the national brands to 'shared'
  const dupes = (list, key) => list.map(key).filter((v, i, a) => a.indexOf(v) !== i);
  for (const d of dupes(places, (p) => p.id)) bad(`place id ${d} used twice`);
  for (const d of dupes(places, (p) => p.name)) bad(`place name "${d}" used twice`);
  for (const d of dupes(brands, (b) => b.id)) bad(`brand id ${d} used twice`);
  for (const d of dupes(brands, (b) => b.word)) bad(`brand word "${d}" used twice`);
  const brandIds = new Set(brands.map((b) => b.id)), placeIds = new Set(places.map((p) => p.id));
  for (const p of places) {
    const K = p.records || {};
    if (!p.id || !p.kind || !p.name || !p.short) bad(`place ${p.id}: id, kind, name and short are needed`);
    if (p.brand ? p.colors : !(p.colors?.length === 2 && p.colors.every(hex))) bad(`place ${p.id}: colors must be two #rrggbb, or none with a brand (it takes the brand's)`);
    if (p.brand && !brandIds.has(p.brand)) bad(`place ${p.id}: no brand ${p.brand}`);
    if (p.landmark && !landmarks[p.landmark]) bad(`place ${p.id}: no landmark ${p.landmark}`);
    if (K.ground) {
      const campus = (map.uses || []).filter((u) => u.k === K.ground);
      for (const pt of K.at || []) if (!campus.some((u) => pointInRing(pt[0], pt[1], u.p))) bad(`place ${p.id}: [${pt}] is in no ${K.ground} area`);
    } else if (!(Array.isArray(K.at) && K.r > 0 && 'name' in K)) bad(`place ${p.id}: records needs name, at and r (or ground and at)`);
  }
  for (const b of brands.filter(mine)) {
    if (!b.id || !b.kind || !b.word || !b.name) bad(`brand ${b.id}: id, kind, word and name are needed`);
    if (b.scope !== (alone ? 'national' : 'local')) bad(`brand ${b.id}: scope is ${alone ? 'national in samples/shared/brands/' : "local in a city's file (the national brands are in samples/shared/brands/)"}`);
    if (!SIGNS[b.sign]) bad(`brand ${b.id}: sign ${b.sign} is not one of ${Object.keys(SIGNS).join(', ')}`);
    if (b.sign === 'pylon' && !ROADSIDE.has(b.kind)) bad(`brand ${b.id}: a ${b.kind} signs its shop front (band, box, letters, blade or disc), not a pylon`);
    for (const f of ['neon', 'ad']) if (f in b && b[f] !== true) bad(`brand ${b.id}: ${f} is true or left out`);
    if (!(b.colors?.length >= 2 && b.colors.length <= 3 && b.colors.every(hex))) bad(`brand ${b.id}: colors must be two or three #rrggbb`);
    if (b.home && !placeIds.has(b.home)) bad(`brand ${b.id}: no place ${b.home}`);
  }
  // the logos: one of its own for every brand and every place without a brand, well formed, like no real chain's
  const own = brands.filter((b) => !b.livery), looks = denyLooks(), listed = new Set(denyList());
  for (const d of looks) {
    if (!listed.has(d.entry)) bad(`look of "${d.entry}": not a name of the deny list`);
    for (const c of d.colours) if (!COLOURS.includes(c)) bad(`look of "${d.entry}": ${c} is not a colour word`);
    for (const a of d.shapes.flat()) if (!LOOKS.includes(a) && !/^letter:[a-z]$/.test(a)) bad(`look of "${d.entry}": ${a} is not in LOOKS`);
  }
  for (const id of Object.keys(logos.BRANDS)) if (!own.some((b) => b.id === id)) bad(`logos.js: no brand ${id}`);
  for (const id of Object.keys(logos.PLACES)) if (!places.some((p) => p.id === id && !p.brand)) bad(`logos.js: no place ${id} without a brand`);
  const markKey = (L) => (L.mark ? JSON.stringify(L.mark.layers) : null), marks = new Map();
  const wellFormed = (who, L, kind, colours) => {
    if (!L) return bad(`${who}: no logo in logos.js`);
    if (!['wordmark', 'symbol', 'monogram', 'emblem', 'script', 'stacked'].includes(L.kind)) bad(`${who}: logo kind ${L.kind}`);
    if (!(L.lines?.length || L.style)) bad(`${who}: a logo needs lines or a style`);
    if ((L.kind === 'wordmark' || L.kind === 'script') && L.mark) bad(`${who}: a ${L.kind} has no mark`);
    if (['symbol', 'monogram', 'emblem'].includes(L.kind) && !L.mark) bad(`${who}: a ${L.kind} needs a mark`);
    const lines = [...(L.lines || []), ...(L.stack || []), ...(L.style ? [L.style] : []), ...(L.mark?.layers || []).filter((l) => l.t || l.arc)];
    for (const f of lines.flatMap((l) => [l.type, ...(l.tone || []).map((t) => t[3])])) if (f && !FACES[f]) bad(`${who}: no typeface ${f}`);
    for (const a of L.look || []) if (!LOOKS.includes(a) && !/^letter:[a-z]$/.test(a)) bad(`${who}: look word ${a} is not in LOOKS`);
    for (const c of lookClashes(kind, colours, lookOf(L), looks)) bad(`${who}: its logo looks like ${c.entry}'s (${[...hues(colours)].join(', ')}; ${[...lookOf(L)].join(', ')})`);
  };
  for (const b of own) {
    if (mine(b)) wellFormed(`brand ${b.id}`, b.logo, b.kind, b.colors || []);
    const k = b.logo && markKey(b.logo);
    if (k && marks.has(k)) bad(`brands ${marks.get(k)} and ${b.id} share one mark`); else if (k) marks.set(k, b.id);
  }
  for (const p of places) {
    const L = placeLogo(p, brands, logos);
    if (p.brand) { if (L) wellFormed(`place ${p.id}`, L.crown.logo, p.kind, L.colors); continue; }
    wellFormed(`place ${p.id}`, logos.PLACES[p.id], p.kind, p.colors || []);
    const k = logos.PLACES[p.id] && markKey(logos.PLACES[p.id]);
    if (k && marks.has(k)) bad(`place ${p.id} wears brand ${marks.get(k)}'s mark`);
  }
  // the city's whole set, the national brands in
  const national = own.filter((b) => b.scope === 'national').length, ad = own.filter((b) => b.ad).length;
  const shops = own.filter((b) => !NO_SHOP.has(b.kind) && b.sign !== 'banner'), neon = shops.filter((b) => b.neon).length;
  const localShops = shops.filter((b) => !shared.has(b.id)), signed = (s) => localShops.filter((b) => s.includes(b.sign)).length;
  const front = signed(['band', 'box', 'letters']), projecting = signed(['blade', 'disc']);
  if (alone) for (const l of LIVERIES) { if (!l.plain && !brands.some((b) => b.livery === l.id)) bad(`van livery ${l.id} is not a brand`); }
  else {
    const wordmarks = own.filter((b) => b.logo?.kind === 'wordmark').length, share = (n, lo, hi, of = own.length) => n >= of * lo && n <= of * hi;
    if (!share(wordmarks, 0.25, 0.45)) bad(`${wordmarks} of ${own.length} brands are pure wordmarks: about a third should be`);
    if (!share(national, 0.25, 0.45)) bad(`${national} of ${own.length} brands are national: about a third should be`);
    if (ad < 6 || ad > 10) bad(`${ad} brands run ads on the LED screens: 6 to 10 should`);
    if (!share(neon, 0.18, 0.42, shops.length)) bad(`${neon} of ${shops.length} shop brands are neon: about a quarter to a third should be`);
    if (!share(front, 0.45, 0.75, localShops.length)) bad(`${front} of ${localShops.length} local shops sign the shop front (band, box, letters): about 60 % should`);
    if (!share(projecting, 0.15, 0.4, localShops.length)) bad(`${projecting} of ${localShops.length} local shops have a projecting sign (blade, disc): about 25 % should`);
  }
  const recs = placeRecords(map, places);
  for (const [id, r] of recs) if (!r.length) bad(`place ${id}: its record key matches no record of ${city}'s map`);
  const seen = new Set([...places.flatMap((p) => [p.name, p.short]), ...brands.filter(mine).flatMap((b) => [b.name, b.word])].filter(Boolean));
  const how = { spelling: 'is spelt close to', vowel: 'is a vowel off', sound: 'sounds like' };
  for (const s of seen) for (const c of clashes(s, targets)) bad(`"${s}" ${how[c.how]} a denied name ("${c.run}" ~ "${c.form}", entry: ${c.entry})`);
  const kinds = {};
  for (const b of own) if (b.logo) kinds[b.logo.kind] = (kinds[b.logo.kind] || 0) + 1;
  return { problems: P, counts: { places: places.length, brands: brands.length, own: own.length, local: own.filter((b) => !shared.has(b.id)).length, national,
    records: [...recs.values()].reduce((s, r) => s + r.length, 0), names: seen.size, kinds, looks: looks.length, shops: shops.length, neon, ad, front, projecting, localShops: localShops.length } };
}

if (isMain(import.meta.url)) {
  const { city = 'atlanta' } = parseArgs(process.argv.slice(2));
  const r = await checkNames(city), c = r.counts;
  if (city === 'shared') console.log(`national brands: ${c.brands} (${c.own} chains, the rest van liveries), ${c.names} lettered names against ${denyList().length} denied`);
  else {
    console.log(`${city}: ${c.places} places (${c.records} map records), ${c.local} local brands and ${c.national} national (${c.brands - c.own} van liveries besides), ${c.names} lettered names of its own against ${denyList().length} denied`);
    console.log(`signs: ${c.neon} of ${c.shops} shop brands neon, ${c.ad} with LED-screen ads; of ${c.localShops} local shops ${c.front} on the shop front, ${c.projecting} projecting`);
  }
  console.log(`logos: ${Object.entries(c.kinds).map(([k, n]) => `${n} ${k}`).join(', ')}, against ${c.looks} denied looks`);
  for (const p of r.problems) console.log(`  ${p}`);
  console.log(r.problems.length ? `${r.problems.length} problems` : 'clean');
  process.exit(r.problems.length ? 1 : 0);
}
