// Name check: every name a city letters (samples/<city>-drive/names.json: places' names and crowns, brands' names and
// words, the van liveries' among them) against the deny list of real companies, institutions, teams and venues
// (data/deny-names.txt, the one file in the repository with real brand names, never shipped). A name clashes when a run
// of its words is within a few letters of a denied name (Damerau-Levenshtein: none up to 5 letters, 1 up to 8, 2 up to
// 12, else 3), is a short denied name with one vowel changed, or sounds the same (a Metaphone-like key: vowels kept for
// a short name, any run of vowels one sound for a longer one); the category words (bank, hotel, coffee ...) and the
// city's geography (atlanta, peachtree ...) pass on their own. Also checks the file: ids, colours, marks, sign shapes,
// fonts, references, a mark for each brand (and on no place but its own), a national share about a third, every van
// livery a brand, and that every place's record key names records of the city's map. The rule: docs/WORLD_STANDARD.md
// section 9.
//   node tools/checks/names.mjs [--city=atlanta]        (npm test runs it through test/names.mjs)
//   export denyList(), denyTargets(list), clashes(text, targets), placeRecords(map, places), checkNames(city)
import fs from 'node:fs';
import { MARKS } from '../../src/world/Marks.js';
import { LIVERIES } from '../../src/world/Liveries.js';
import { pointInRing } from '../../src/world/geom.js';
import { SIGNS, FONTS, brandsOf } from '../sign-atlas.mjs';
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
  'beverage paper shuttle cancer proton therapy parking movers rental delivery').split(' '));
/** The city's own geography and generic place words: real, allowed, and left out of a denied name's core. */
const GEO = new Set(('atlanta georgia peachtree piedmont northside midtown downtown buckhead southern america american national united ' +
  'states us usa north south east west city metro metropolitan centennial castleberry fairlie luckie baker marietta decatur pine ' +
  'street avenue vine garnett five points new york miami chicago florida').split(' '));

/** Lower-case ASCII words: accents dropped, "AT&T" -> "att", apostrophes closed up, everything else a gap. */
export function words(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\w)&(\w)/g, '$1$2').replace(/['\u2019]/g, '')
    .split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
}

/** The deny list's entries, comments and blank lines left out. */
export function denyList() {
  return fs.readFileSync(new URL('tools/checks/data/deny-names.txt', ROOT), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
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

/** Every problem with a city's names.json: { problems: string[], counts: { places, brands, own (not liveries), national (of own), records, names } }. */
export function checkNames(city = 'atlanta', targets = denyTargets(denyList())) {
  const names = JSON.parse(fs.readFileSync(new URL(`samples/${city}-drive/names.json`, ROOT), 'utf8'));
  const map = JSON.parse(fs.readFileSync(new URL(`samples/public/${city}/map/city.json`, ROOT), 'utf8'));
  const lmFile = new URL(`samples/public/${city}/landmarks/landmarks.json`, ROOT);
  const landmarks = fs.existsSync(lmFile) ? JSON.parse(fs.readFileSync(lmFile, 'utf8')).landmarks : {};
  const P = [], bad = (s) => P.push(s);
  const hex = (c) => /^#[0-9a-f]{6}$/.test(c), brands = brandsOf(names), places = names.places;
  const markOk = (m) => Array.isArray(m) && m.length >= 1 && m.length <= 2 && m.every((s) => MARKS.includes(s));
  const dupes = (list, key) => list.map(key).filter((v, i, a) => a.indexOf(v) !== i);
  for (const d of dupes(places, (p) => p.id)) bad(`place id ${d} used twice`);
  for (const d of dupes(places, (p) => p.name)) bad(`place name "${d}" used twice`);
  for (const d of dupes(brands, (b) => b.id)) bad(`brand id ${d} used twice`);
  for (const d of dupes(brands, (b) => b.word)) bad(`brand word "${d}" used twice`);
  for (const d of dupes(brands.filter((b) => !b.livery), (b) => b.mark.join('+'))) bad(`two brands share the mark ${d}`);
  const brandIds = new Set(brands.map((b) => b.id)), placeIds = new Set(places.map((p) => p.id));
  for (const p of places) {
    const K = p.records || {};
    if (!p.id || !p.kind || !p.name || !p.short) bad(`place ${p.id}: id, kind, name and short are needed`);
    if (!(p.colors?.length === 2 && p.colors.every(hex))) bad(`place ${p.id}: colors must be two #rrggbb`);
    if (!markOk(p.mark)) bad(`place ${p.id}: mark must be one or two of MARKS`);
    if (p.brand && !brandIds.has(p.brand)) bad(`place ${p.id}: no brand ${p.brand}`);
    if (p.landmark && !landmarks[p.landmark]) bad(`place ${p.id}: no landmark ${p.landmark}`);
    if (K.ground) {
      const campus = (map.uses || []).filter((u) => u.k === K.ground);
      for (const pt of K.at || []) if (!campus.some((u) => pointInRing(pt[0], pt[1], u.p))) bad(`place ${p.id}: [${pt}] is in no ${K.ground} area`);
    } else if (!(Array.isArray(K.at) && K.r > 0 && 'name' in K)) bad(`place ${p.id}: records needs name, at and r (or ground and at)`);
  }
  for (const b of brands) {
    if (!b.id || !b.kind || !b.word || !b.name) bad(`brand ${b.id}: id, kind, word and name are needed`);
    if (b.scope !== 'national' && b.scope !== 'local') bad(`brand ${b.id}: scope is national or local`);
    if (!SIGNS[b.sign]) bad(`brand ${b.id}: sign ${b.sign} is not one of ${Object.keys(SIGNS).join(', ')}`);
    if (b.font && !FONTS[b.font]) bad(`brand ${b.id}: font ${b.font} is not one of ${Object.keys(FONTS).join(', ')}`);
    if (!(b.colors?.length >= 2 && b.colors.length <= 3 && b.colors.every(hex))) bad(`brand ${b.id}: colors must be two or three #rrggbb`);
    if (!markOk(b.mark)) bad(`brand ${b.id}${b.livery ? ` (livery ${b.livery} not found)` : ''}: mark must be one or two of MARKS`);
    if (b.home && !placeIds.has(b.home)) bad(`brand ${b.id}: no place ${b.home}`);
  }
  const brandMark = new Map(brands.map((b) => [b.mark.join('+'), b.id]));
  for (const p of places) if (!p.brand && brandMark.has(p.mark.join('+'))) bad(`place ${p.id} wears brand ${brandMark.get(p.mark.join('+'))}'s mark`);
  for (const l of LIVERIES) if (!l.plain && !brands.some((b) => b.livery === l.id)) bad(`van livery ${l.id} is not a brand`);
  const own = brands.filter((b) => !b.livery), national = own.filter((b) => b.scope === 'national').length;
  if (national < own.length * 0.25 || national > own.length * 0.45) bad(`${national} of ${own.length} brands are national: about a third should be`);
  const recs = placeRecords(map, places);
  for (const [id, r] of recs) if (!r.length) bad(`place ${id}: its record key matches no record of ${city}'s map`);
  const seen = new Set([...places.flatMap((p) => [p.name, p.short]), ...brands.flatMap((b) => [b.name, b.word])].filter(Boolean));
  const how = { spelling: 'is spelt close to', vowel: 'is a vowel off', sound: 'sounds like' };
  for (const s of seen) for (const c of clashes(s, targets)) bad(`"${s}" ${how[c.how]} a denied name ("${c.run}" ~ "${c.form}", entry: ${c.entry})`);
  return { problems: P, counts: { places: places.length, brands: brands.length, own: own.length, national, records: [...recs.values()].reduce((s, r) => s + r.length, 0), names: seen.size } };
}

if (isMain(import.meta.url)) {
  const { city = 'atlanta' } = parseArgs(process.argv.slice(2));
  const r = checkNames(city);
  console.log(`${city}: ${r.counts.places} places (${r.counts.records} map records), ${r.counts.brands} brands (${r.counts.own} its own, ${r.counts.national} of them national; the rest van liveries), ${r.counts.names} lettered names against ${denyList().length} denied`);
  for (const p of r.problems) console.log(`  ${p}`);
  console.log(r.problems.length ? `${r.problems.length} problems` : 'clean');
  process.exit(r.problems.length ? 1 : 0);
}
