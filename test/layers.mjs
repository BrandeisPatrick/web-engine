// The layer check (docs/bigmaps/layers.md): the engine is the core, the map tools beside it, the games on top, and each
// may import only what its row of the table allows. Scans every .js / .mjs file under src/, samples/, tools/, test/,
// bench/ and metric/ for its imports (static, export-from, side-effect, dynamic with a literal path, `new URL('x.js',
// import.meta.url)` workers and Vite's `import.meta.glob` patterns), gives each file and each target its layer by
// folder and checks the import against the row. It also counts city names in the engine's code (src/, comments not
// counted) and lists every per-city table outside the engine and the city folders (phase 2's delete list).
// A ratchet: test/fixtures/layer-baseline.json holds the violations found on 2026-12-09. The check fails on one that is
// not in it (or a count that rose), names the file, the import and the row, and passes while the set only shrinks.
//   node test/layers.mjs            check (well under a second)
//   node test/layers.mjs --list     also print every violation and per-city table with its file:line
//   node test/layers.mjs --update   rewrite the baseline to the current set; refused when that would add anything
// Each run also proves the check: an in-memory planted import must count as new, and a baseline entry whose cause is
// removed must shrink the baseline.
// Limits (a small lexer and regexes, not a parser): an import whose path is computed (a variable, a template with ${})
// is counted, not checked; a regex literal the lexer takes for a division (one right after `)`) can hide the code after
// it; files are placed by folder, not by what they export; .html files (samples/index.html's inline module) are not
// read; JSDoc type imports are comments and do not count; a per-city table is found only when it is assigned to a name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BASELINE = 'test/fixtures/layer-baseline.json';
const DIRS = ['src', 'samples', 'tools', 'test', 'bench', 'metric'];
const ORDER = { core: 0, physics: 1, render: 2, anim: 3, input: 3, camera: 3, audio: 3, ui: 3, stage: 4, web: 4 }; // ENGINE.md: core < physics < render < the rest; the ready studio and the page embed on top
const ENTRIES = new Set(['src/index.js', ...[...Object.keys(ORDER), 'world', 'map'].map((l) => `src/${l}/index.js`)]);
const DEV_PAGES = new Set(['dev', 'assets']);   // the demos that may also use the city kit
const LOOK = /^(dress|look)\.js$/;              // a city's look file
const EXCEPT = new Set(['tools/checks/lib.mjs -> test/browser/playwright.config.mjs', // the toolchain row's listed exception
  'samples/home/main.js -> samples/shared/cities.js']);                             // the demo row's: the front page's city cards
const KIT_INDEX = 'samples/city-kit/index.js';  // once it exists, a city imports the kit only through it
const ROWS = {
  L1: 'an engine core layer imports only the layers below it (core < physics < render < anim, input, camera, audio, ui < stage)',
  web: 'the page embed (src/web) imports nothing: a page loads it before it decides whether to load any 3D',
  L2a: 'map data (src/map) imports nothing: no three, no DOM, no other folder',
  L2b: 'the world framework imports only src/ core layers and src/map',
  entry: 'the package entry (src/index.js) imports only src/',
  deep: 'game code (kit, cities, demos) imports the engine only through a layer entry (@vibe/engine/<layer>)',
  L3: 'the city kit imports only the engine entries and itself',
  L4: 'a city imports only the engine entries, the kit and its own folders',
  'cross-city': 'a city never imports another city',
  demo: 'a demo imports only the engine entries (dev pages and the asset page: also the kit) and its own folder',
  toolchain: 'tools/ imports only src/map, src/world and tools/ (city facts through tools/map/cities.mjs)',
  'look-file': "tools/ and dev tooling never import a city's look file (dress.js, look.js): city facts come from the manifest",
  'city-name': 'the engine names no city: this count may only fall',
  'city-table': 'a per-city table outside the engine and the city folders: phase 2 replaces it with the manifest',
};

// ---- the cities, from the file system: samples/public/<id>/map/city.json; the page is samples/<id>-*/
const exists = (f) => fs.existsSync(path.join(ROOT, f));
const CITY_IDS = fs.readdirSync(path.join(ROOT, 'samples/public')).filter((d) => exists(`samples/public/${d}/map/city.json`));
const cityOfPage = (page) => CITY_IDS.find((id) => page === id || page.startsWith(`${id}-`));
const CITY_PAGES = fs.readdirSync(path.join(ROOT, 'samples')).filter((d) => cityOfPage(d) && fs.statSync(path.join(ROOT, 'samples', d)).isDirectory());
const NAMES = []; // the cities' display names ('New York' finds 'new-york'): the kit's city list, later the manifests
for (const f of ['samples/shared/cities.js', 'samples/city-kit/cities.js']) if (exists(f)) for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/\bname:\s*'([^']+)'/g)) NAMES.push(m[1]);
for (const p of CITY_PAGES) if (exists(`samples/${p}/city.manifest.json`)) NAMES.push(JSON.parse(fs.readFileSync(path.join(ROOT, 'samples', p, 'city.manifest.json'), 'utf8')).name);
const WORDS = [...new Set([...CITY_IDS, ...NAMES.map((n) => n.toLowerCase())])].map((w) => w.replace(/[\s_-]+/g, '[\\s_-]?'));
const CITY_WORD = new RegExp(`\\b(?:${WORDS.join('|')})\\b`, 'gi');
const CITY_STRING = new RegExp(`^(?:${WORDS.join('|')})$|^(?:${CITY_PAGES.join('|')})(?:-[\\w-]+)?$`, 'i'); // 'atlanta', 'New York', 'nyc-night-low'
const CITY_KEY = new RegExp(`(?<![\\w$.])(?:${CITY_IDS.join('|')})\\s*(?=:(?!:)|\\()`, 'gi'); // { atlanta: ... }, { async atlanta() {} }
const SHADER_COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?\*\//g; // comments in a shader's source (a template string) are comments too
const canonical = (w) => w.toLowerCase().replace(/[\s_-]+/g, ' ');

// ---- layers by folder
function layerOf(f) {
  const p = f.split('/');
  if (p[0] === 'src') {
    if (p.length === 2) return { layer: 'entry', unit: 'src' };
    if (p[1] === 'map') return { layer: 'L2a', unit: 'map' };
    if (p[1] === 'world') return { layer: 'L2b', unit: 'world' };
    return { layer: 'L1', unit: p[1] };
  }
  if (p[0] === 'samples') {
    const city = p[1] === 'public' ? (CITY_IDS.includes(p[2]) ? p[2] : null) : cityOfPage(p[1]);
    if (city) return { layer: 'L4', unit: city };
    if (p[1] === 'shared' || p[1] === 'city-kit' || p[1] === 'public') return { layer: 'L3', unit: 'kit' };
    return { layer: 'demo', unit: p[1] };
  }
  if (p[0] === 'tools' && p[1] !== 'team') return { layer: 'toolchain', unit: 'tools' };
  return { layer: 'dev', unit: 'dev' }; // test/, bench/, metric/, tools/team/
}

// The broken row's name, or null when the import is allowed.
function verdict(file, target, kitIndex) {
  const a = layerOf(file), b = layerOf(target);
  if (a.layer === b.layer && a.unit === b.unit) return null; // its own folder
  if (EXCEPT.has(`${file} -> ${target}`)) return null;
  const look = b.layer === 'L4' && LOOK.test(path.posix.basename(target));
  switch (a.layer) {
    case 'L1': if (a.unit === 'web') return 'web';
      return b.layer === 'L1' && ORDER[b.unit] < ORDER[a.unit] ? null : 'L1';
    case 'L2a': return 'L2a';
    case 'L2b': return b.layer === 'L1' || b.layer === 'L2a' ? null : 'L2b';
    case 'entry': return target.startsWith('src/') ? null : 'entry';
    case 'L3': case 'L4': case 'demo':
      if (target.startsWith('src/')) return ENTRIES.has(target) ? null : 'deep';
      if (a.layer === 'L4' && b.layer === 'L4') return 'cross-city';
      if (b.layer === 'L3' && a.layer === 'L4') return kitIndex && target !== KIT_INDEX ? 'L4' : null;
      if (b.layer === 'L3' && DEV_PAGES.has(a.unit)) return null;
      return a.layer;
    case 'toolchain':
      if (look) return 'look-file';
      return b.layer === 'L2a' || b.layer === 'L2b' || b.layer === 'toolchain' ? null : 'toolchain';
    default: return look ? 'look-file' : null; // dev tooling: anything but a look file
  }
}

// ---- a small lexer: the code with comments, string and template text and regex bodies blanked (offsets kept), and
// the strings by offset (`part`: a piece of a template with ${}, so not a literal path)
const REGEX_BEFORE = '(,=:[!&|?{};+-*%<>~^';
const REGEX_WORD = /^(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/;
function lex(src) {
  const out = src.split(''), strings = [], holes = [], n = src.length;
  let i = 0, depth = 0;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  const template = (at, part) => { // from inside a ` (or the } that closes a ${) to the closing ` or the next ${
    const s = i;
    for (; i < n; i++) {
      if (src[i] === '\\') { i++; continue; }
      if (src[i] === '`') { strings.push({ at, v: src.slice(s, i), part }); blank(s, i); i++; return; }
      if (src[i] === '$' && src[i + 1] === '{') { strings.push({ at, v: src.slice(s, i), part: true }); blank(s, i); holes.push(depth++); i += 2; return; }
    }
  };
  const regexAllowed = () => {
    let k = i - 1;
    while (k >= 0 && /\s/.test(out[k])) k--;
    if (k < 0 || REGEX_BEFORE.includes(out[k])) return true;
    if (!/[\w$]/.test(out[k])) return false;
    let s = k;
    while (s > 0 && /[\w$]/.test(out[s - 1])) s--;
    return REGEX_WORD.test(src.slice(s, k + 1));
  };
  if (src.startsWith('#!')) { i = src.indexOf('\n'); blank(0, i = i < 0 ? n : i); }
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { let e = src.indexOf('\n', i); if (e < 0) e = n; blank(i, e); i = e; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2), end = e < 0 ? n : e + 2; blank(i, end); i = end; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      strings.push({ at: i, v: src.slice(i + 1, j), part: false }); blank(i + 1, j); i = j + 1; continue;
    }
    if (c === '`') { i++; template(i - 1, false); continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (holes.at(-1) === depth) { holes.pop(); i++; template(i - 1, true); continue; } }
    else if (c === '/' && regexAllowed()) {
      let j = i + 1, cls = false;
      for (; j < n && src[j] !== '\n'; j++) {
        if (src[j] === '\\') j++;
        else if (src[j] === '[') cls = true;
        else if (src[j] === ']') cls = false;
        else if (src[j] === '/' && !cls) break;
      }
      blank(i + 1, j); i = j + 1; continue;
    }
    i++;
  }
  return { code: out.join(''), strings };
}

const lineAt = (src, at) => { let l = 1; for (let k = src.indexOf('\n'); k >= 0 && k < at; k = src.indexOf('\n', k + 1)) l++; return l; };
const closing = (code, open) => { // the offset of the bracket that closes the one at `open` (strings are blanked)
  const o = code[open], c = { '(': ')', '[': ']', '{': '}' }[o];
  for (let d = 0, k = open; k < code.length; k++) { if (code[k] === o) d++; else if (code[k] === c && --d === 0) return k; }
  return code.length;
};
const firstAt = (strings, at) => { let lo = 0, hi = strings.length; while (lo < hi) { const m = (lo + hi) >> 1; if (strings[m].at < at) lo = m + 1; else hi = m; } return lo; };

// A file's imports as [{ spec, at, kind }]; `computed` counts dynamic imports whose path is not a literal.
function importsOf(code, strings) {
  const lit = new Map(strings.filter((s) => !s.part).map((s) => [s.at, s.v]));
  const refs = [];
  let computed = 0;
  for (const m of code.matchAll(/(?<![\w$.])(?:from|import)\s*(?=['"])/g)) refs.push({ spec: lit.get(m.index + m[0].length), at: m.index, kind: 'static' });
  for (const m of code.matchAll(/(?<![\w$.])import\s*\(\s*/g)) {
    const q = m.index + m[0].length;
    if (lit.has(q)) refs.push({ spec: lit.get(q), at: m.index, kind: 'dynamic' }); else computed++;
  }
  for (const m of code.matchAll(/\bnew\s+URL\s*\(\s*/g)) {
    const q = m.index + m[0].length, v = lit.get(q);
    if (v != null && /\.m?js$/.test(v) && /^\s*,\s*import\.meta\.url\b/.test(code.slice(q + v.length + 2, q + v.length + 40))) refs.push({ spec: v, at: m.index, kind: 'url' });
  }
  for (const m of code.matchAll(/\bimport\.meta\.glob\s*\(/g)) {
    const end = closing(code, m.index + m[0].length - 1);
    for (let k = firstAt(strings, m.index); k < strings.length && strings[k].at < end; k++) if (!strings[k].part && !strings[k].v.startsWith('!')) refs.push({ spec: strings[k].v, at: m.index, kind: 'glob' });
  }
  return { refs, computed };
}

// A specifier to a repository path; undefined: a package (three, node:fs, ...); null: outside the scanned tree.
function resolve(file, spec, known) {
  spec = spec.replace(/[?#].*$/, '');
  let t;
  if (spec.startsWith('.')) t = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
  else {
    const m = /^@vibe\/engine(?:\/(.+))?$/.exec(spec);
    if (!m) return undefined;
    t = !m[1] ? 'src/index.js' : m[1].startsWith('tools/') ? m[1] : m[1] === 'package.json' ? 'package.json' : `src/${m[1]}/index.js`;
  }
  if (t.startsWith('..')) return null;
  if (!known.has(t)) for (const x of ['.js', '.mjs', '/index.js']) if (known.has(t + x)) return t + x;
  return t;
}

// ---- one pass over a set of files [{ file, text }]: violations [{ rule, file, target, line }], tables, counts
function scan(files, kitIndex) {
  const known = new Set(files.map((f) => f.file));
  const found = [], tables = [];
  let imports = 0, computed = 0;
  for (const { file, text } of files) {
    const { code, strings } = lex(text);
    const r = importsOf(code, strings);
    computed += r.computed;
    for (const { spec, at } of r.refs) {
      imports++;
      const target = resolve(file, spec, known);
      if (target === null) continue;
      if (target === undefined) { if (layerOf(file).layer === 'L2a') found.push({ rule: 'L2a', file, target: spec, line: lineAt(text, at) }); continue; }
      const rule = verdict(file, target, kitIndex);
      if (rule) found.push({ rule, file, target, line: lineAt(text, at) });
    }
    const { layer } = layerOf(file);
    if (file.startsWith('src/')) { // city names in the engine's code: identifiers, keys, strings
      for (const m of code.matchAll(CITY_WORD)) found.push({ rule: 'city-name', file, target: canonical(m[0]), line: lineAt(text, m.index) });
      for (const s of strings) for (const m of s.v.replace(SHADER_COMMENT, (c) => ' '.repeat(c.length)).matchAll(CITY_WORD)) found.push({ rule: 'city-name', file, target: canonical(m[0]), line: lineAt(text, s.at + 1 + m.index) });
    } else if (layer !== 'L4') {
      for (const t of cityTables(code, strings)) tables.push({ rule: 'city-table', file, target: t.name, line: lineAt(text, t.at) });
    }
  }
  return { violations: [...found, ...tables], tables, imports, computed };
}

// Per-city tables: a declared object keyed by city ({ atlanta: ... }, { 'nyc-night': ... }), an array or Set that lists
// cities, or an array of records whose id, city or page is a city. A literal not assigned to a name (an inline list,
// a field of a bigger record such as an asset's usedBy) is not listed.
function cityTables(code, strings) {
  const str = new Map(strings.filter((s) => !s.part && CITY_STRING.test(s.v)).map((s) => [s.at, s.v]));
  const keys = new Set([...code.matchAll(CITY_KEY)].map((m) => m.index));
  const stack = [], hits = [];
  for (let k = 0; k < code.length; k++) {
    const c = code[k];
    if (c === '{' || c === '[' || c === '(') stack.push({ at: k, c, city: false, index: c === '[' && /[\w$)\]]\s*$/.test(code.slice(Math.max(0, k - 30), k)) });
    else if (c === '}' || c === ']' || c === ')') { const t = stack.pop(); if (t?.city) hits.push(t.at); }
    else if (keys.has(k)) { if (stack.at(-1)?.c === '{') stack.at(-1).city = true; }
    else if (str.has(k)) {
      const top = stack.at(-1), up = stack.at(-2), after = code.slice(k + str.get(k).length + 2).match(/^\s*(.)/)?.[1];
      if (top?.c === '{' && after === ':') top.city = true;                                          // a city key
      else if (top?.c === '[' && !top.index && (after === ',' || after === ']')) top.city = true;      // a city in a list
      else if (top?.c === '{' && up?.c === '[' && /\b(?:id|city|page)\s*:\s*$/.test(code.slice(k - 12, k))) up.city = true; // a list of city records
    }
  }
  const out = [];
  for (const at of hits) {
    const m = /(?<![\w$.])(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:new\s+(?:Set|Map)\s*\(\s*)?$/.exec(code.slice(Math.max(0, at - 80), at));
    if (m) out.push({ name: m[1], at });
  }
  return out.sort((a, b) => a.at - b.at);
}

// ---- the ratchet: entries are counted by rule, file and target
const key = (v) => `${v.rule}  ${v.file} -> ${v.target}`;
const tally = (list) => { const t = new Map(); for (const v of list) t.set(key(v), (t.get(key(v)) || 0) + (v.n || 1)); return t; };
function diff(base, now) {
  const b = tally(base), c = tally(now);
  return { added: [...c].filter(([k, n]) => n > (b.get(k) || 0)).map(([k]) => k), gone: [...b].filter(([k, n]) => (c.get(k) || 0) < n).map(([k]) => k) };
}
const entries = (list) => { // the baseline's form: sorted, one per key, n when more than one
  const first = new Map(); for (const v of list) if (!first.has(key(v))) first.set(key(v), v);
  return [...tally(list)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, n]) => { const { rule, file, target } = first.get(k); return n > 1 ? { rule, file, target, n } : { rule, file, target }; });
};
const byRule = (list) => { const r = {}; for (const v of list) r[v.rule] = (r[v.rule] || 0) + (v.n || 1); return Object.entries(r).sort((a, b) => b[1] - a[1]); };

// ---- run
const t0 = performance.now();
const args = new Set(process.argv.slice(2));
const files = [];
for (const d of DIRS) {
  if (!exists(d)) continue;
  for (const rel of fs.readdirSync(path.join(ROOT, d), { recursive: true })) {
    const f = `${d}/${rel.split(path.sep).join('/')}`;
    if (/\.m?js$/.test(f) && !/(^|\/)(node_modules|dist|\.[^/]+)\//.test(f)) files.push({ file: f, text: fs.readFileSync(path.join(ROOT, f), 'utf8') });
  }
}
const kitIndex = exists(KIT_INDEX);
const now = scan(files, kitIndex);
const hasBase = exists(BASELINE);
const base = hasBase ? JSON.parse(fs.readFileSync(path.join(ROOT, BASELINE), 'utf8')).violations : [];
const { added, gone } = diff(base, now.violations);

// the check proves itself: a planted engine import of the world and a tool importing a look file are new; a baseline
// entry whose cause is removed shrinks the baseline
const proofs = [];
const plant = scan([{ file: 'src/core/planted.js', text: "import { MapWorld } from '../world/index.js';" },
  { file: 'tools/planted.mjs', text: `export { x } from '../samples/${CITY_PAGES[0]}/dress.js';` }], kitIndex).violations;
const planted = diff(base, [...now.violations, ...plant]).added;
proofs.push([planted.length === added.length + 2 && plant.map((v) => v.rule).join() === 'L1,look-file', 'a planted import fails']);
const still = tally(now.violations), cause = base.find((v) => still.has(key(v)));
if (cause) {
  const fixed = now.violations.filter((v) => key(v) !== key(cause));
  proofs.push([diff(base, fixed).gone.includes(key(cause)) && entries(fixed).length === entries(now.violations).length - 1, 'a fixed import shrinks the baseline']);
}

const sum = (list) => list.reduce((s, v) => s + (v.n || 1), 0);
const cityNames = now.violations.filter((v) => v.rule === 'city-name');
console.log(`layers: ${files.length} files, ${now.imports} imports checked, ${now.computed} dynamic imports with a computed path not checked (${(performance.now() - t0).toFixed(0)} ms)`);
console.log(`violations: ${now.violations.length}${hasBase ? `, baseline ${sum(base)}` : ', no baseline yet'}; by rule:`);
for (const [r, n] of byRule(now.violations)) console.log(`  ${r.padEnd(11)} ${String(n).padStart(4)}  ${ROWS[r]}`);
console.log(`city names in src/: ${cityNames.length} (src/world ${cityNames.filter((v) => v.file.startsWith('src/world/')).length}); per-city tables: ${now.tables.length}${args.has('--list') ? '' : ' (--list prints every one)'}`);
if (args.has('--list')) {
  for (const v of now.violations) console.log(`  ${v.rule.padEnd(11)} ${`${v.file}:${v.line}`.padEnd(42)} ${v.target}`);
}
for (const [ok, what] of proofs) console.log(`${ok ? 'PASS' : 'FAIL'}  self-check: ${what}`);
if (added.length) {
  console.log(`FAIL  ${added.length} new layer violation(s):`);
  for (const k of added) {
    const at = now.violations.filter((x) => key(x) === k), v = at[0];
    const what = v.rule === 'city-name' ? `names ${v.target} ${at.length} times (baseline ${tally(base).get(k) || 0})` : v.rule === 'city-table' ? `keeps a per-city table ${v.target}` : `imports ${v.target}`;
    console.log(`  ${v.file}:${at.map((x) => x.line).join(',')}  ${what}\n      [${v.rule}] ${ROWS[v.rule]}`);
  }
  console.log('Fix it (the table: docs/bigmaps/layers.md); the baseline only shrinks.');
}
if (gone.length) console.log(`${gone.length} baseline entr${gone.length === 1 ? 'y is' : 'ies are'} fixed: \`node test/layers.mjs --update\` shrinks the baseline.`);
if (args.has('--update')) {
  if (added.length && hasBase) { console.log('--update refused: the baseline may only shrink.'); process.exit(1); }
  const out = entries(now.violations);
  fs.writeFileSync(path.join(ROOT, BASELINE), `{\n  "about": "test/layers.mjs: the layer violations still allowed (docs/bigmaps/layers.md). It may only shrink: node test/layers.mjs --update",\n  "violations": [\n${out.map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]\n}\n`);
  console.log(`baseline written: ${out.length} entries (was ${base.length})`);
  process.exit(0);
}
const failed = added.length > 0 || proofs.some(([ok]) => !ok);
console.log(failed ? 'FAIL' : 'PASS  no new layer violation');
process.exit(failed ? 1 : 0);
