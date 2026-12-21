// What a city page's JS heap still holds once it plays, and what keeps a kind of object alive (docs/CHECKS.md, "What
// the heap holds"). The page is loaded from the production build (builtDist: dist/, built first when it is older than
// the sources) in headless Chrome to ready with ?autostart=1, so its warm-up has run the world's first update (the
// load's scratch and the road plan let go of); then a forced collection and a V8 heap snapshot (the DevTools
// protocol), written to the output folder and read here:
//   - the heap after GC as performance.memory reads it (npm run perf's number), and the snapshot's own total;
//   - the largest kinds by their objects' own size: constructors for objects (minified in a build), V8's kinds else;
//   - per shape (an object with every property named), how many are alive, grouped by the shortest path from the
//     page's roots to each (array indices folded), with the bytes held under them along those paths. The default
//     shapes are the road plan's roads and hash segments: as played only the decks' hash keeps segments.
// The read alone needs no browser: --read=<file.heapsnapshot> (one saved from DevTools' Memory panel too).
//   node tools/checks/heap-held.mjs [page] [--tier=mobile|desktop] [--dist=dir] [--shapes=name:p,q;name:p] [--top=N] [--keep]
//   node tools/checks/heap-held.mjs --read=<file.heapsnapshot> [--shapes=...] [--top=N]
// A 250 MB heap's snapshot is about 300 MB on disk and takes about 2 GB to read; it is deleted after the read unless
// --keep. The page opens Chrome on the GPU (the second lane on a shared machine); the read is CPU only.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, outDir, CITY_PAGE, serveStatic, builtDist, launchChrome, headlessArgs, watchErrors, loadSample, pageTotals, formatTable } from './lib.mjs';

const MB = 1048576, a = parseArgs(), TOP = +a.top || 12, TIER = a.tier || 'mobile';
const SHAPES = String(a.shapes || 'road:pts,pp,st;segment:ax,bz,ha,road').split(';').map((s) => { const [name, props] = s.split(':'); return { name, props: props.split(',') }; });

/** Load `id` to ready and write a heap snapshot after GC to `file`. -> performance.memory's heap after GC, MB */
async function capture(id, file) {
  const server = await serveStatic(await builtDist(a.dist && String(a.dist))), browser = await launchChrome({ args: [...headlessArgs, '--js-flags=--expose-gc'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), page = await ctx.newPage(), errors = watchErrors(page);
    const s = await loadSample(page, `${server.base}/${id}/?autostart=1&quality=${TIER}`, errors);
    if (s.status !== 'ready') throw new Error(`${id}: ${s.status} ${s.note} ${errors.slice(0, 3).join(' | ')}`);
    const { heapMB } = await page.evaluate(pageTotals), cdp = await ctx.newCDPSession(page), fd = fs.openSync(file, 'w');
    cdp.on('HeapProfiler.addHeapSnapshotChunk', (e) => fs.writeSync(fd, e.chunk));
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    fs.closeSync(fd);
    return heapMB;
  } finally { await browser.close(); server.close(); }
}

/** A .heapsnapshot read without parsing its number arrays as JSON (they hold tens of millions of numbers). */
function read(file) {
  const buf = fs.readFileSync(file);
  const at = (key, from = 0) => { const i = buf.indexOf(`"${key}":`, from); if (i < 0) throw new Error(`no "${key}" in ${file}`); return i + key.length + 3; };
  const ints = (i, n) => { // the numbers of the array whose '[' is at i
    const v = new Uint32Array(n); let k = 0, x = 0, inNum = false;
    for (i++; ; i++) { const c = buf[i]; if (c >= 48 && c <= 57) { x = x * 10 + c - 48; inNum = true; } else { if (inNum) { v[k++] = x; x = 0; inNum = false; } if (c === 93) break; } }
    if (k !== n) throw new Error(`${file}: ${k} numbers where ${n} were announced`);
    return v;
  };
  const nAt = at('nodes'), head = JSON.parse(`${buf.subarray(0, buf.lastIndexOf('"nodes"', nAt)).toString().replace(/,\s*$/, '')}}`).snapshot, m = head.meta;
  const nodes = ints(nAt, head.node_count * m.node_fields.length), eAt = at('edges', nAt), edges = ints(eAt, head.edge_count * m.edge_fields.length);
  const sAt = at('strings', eAt), strings = JSON.parse(buf.subarray(sAt, buf.lastIndexOf(93) + 1).toString());
  return { m, N: head.node_count, nodes, edges, strings };
}

const id = CITY_PAGE[a._[0]] || a._[0] || 'atlanta-drive';
const file = a.read ? path.resolve(String(a.read)) : path.join(outDir('heap'), `${id}-${TIER}.heapsnapshot`);
const pageMB = a.read ? null : await capture(id, file);
const { m, N, nodes, edges, strings } = read(file);
if (!a.read && !a.keep) fs.unlinkSync(file);

const NF = m.node_fields.length, EF = m.edge_fields.length, NT = m.node_types[0], ET = m.edge_types[0];
const [fT, fN, fS, fE] = ['type', 'name', 'self_size', 'edge_count'].map((f) => m.node_fields.indexOf(f));
const [eT, eN, eTo] = ['type', 'name_or_index', 'to_node'].map((f) => m.edge_fields.indexOf(f));
const first = new Uint32Array(N + 1); for (let n = 0; n < N; n++) first[n + 1] = first[n] + nodes[n * NF + fE] * EF;
const type = (n) => NT[nodes[n * NF + fT]], name = (n) => strings[nodes[n * NF + fN]], self = (n) => nodes[n * NF + fS];
const [WEAK, SHORT, PROP, ELEM, HIDDEN] = ['weak', 'shortcut', 'property', 'element', 'hidden'].map((t) => ET.indexOf(t));

// the shortest path to every object from the roots (node 0), over the strong edges, in breadth-first order
const parent = new Int32Array(N).fill(-1), pedge = new Int32Array(N), order = new Int32Array(N); let qt = 1;
parent[0] = 0;
for (let qh = 0; qh < qt; qh++) {
  const n = order[qh];
  for (let e = first[n]; e < first[n + 1]; e += EF) {
    const t = edges[e + eT], c = edges[e + eTo] / NF;
    if (t !== WEAK && t !== SHORT && parent[c] < 0) { parent[c] = n; pedge[c] = e; order[qt++] = c; }
  }
}
let total = 0; const kinds = new Map();
for (let i = 0; i < qt; i++) {
  const n = order[i], t = type(n), k = t === 'object' || t === 'closure' || t === 'native' || t === 'array' ? `${t}: ${name(n).slice(0, 48)}` : t, s = kinds.get(k) || [0, 0];
  s[0]++; s[1] += self(n); kinds.set(k, s); total += self(n);
}
console.log(`${a.read ? path.basename(file) : `${id} (${TIER} tier)`}: ${pageMB === null ? '' : `heap after GC ${pageMB.toFixed(1)} MB (performance.memory), `}snapshot ${(total / MB).toFixed(1)} MB in ${qt.toLocaleString('en-US')} objects`);
console.log(formatTable([...kinds].sort((x, y) => y[1][1] - x[1][1]).slice(0, TOP).map(([k, [c, s]]) => ({ MB: (s / MB).toFixed(2), count: c, kind: k }))));

// the shapes: each alive one under the path that reaches it first; what lies under it on the shortest paths, its
const label = (n) => { // the edge into n, and n's constructor when it says more than Object
  const e = pedge[n], t = edges[e + eT], s = t === ELEM || t === HIDDEN ? '[]' : String(strings[edges[e + eN]]);
  return type(n) === 'object' && !/^(Object|Array)$/.test(name(n)) ? `${s}(${name(n)})` : s;
};
const pathOf = (n) => {
  const p = []; for (let x = n; x > 0; x = parent[x]) p.push(label(x));
  const r = p.reverse().join(' > ').replace(/\[\]( > \[\])+/g, '[]');
  return /feedback_cell/.test(r) ? "V8's inline caches (feedback cells)" : r.replace(/^.*\(Window [^)]*\) > /, 'window > ');
};
const props = (n) => { const s = new Set(); for (let e = first[n]; e < first[n + 1]; e += EF) if (edges[e + eT] === PROP) s.add(strings[edges[e + eN]]); return s; };
const groups = [], byKey = new Map(), under = new Int32Array(N).fill(-1);
for (let i = 1; i < qt; i++) {
  const n = order[i];
  if (under[parent[n]] >= 0) under[n] = under[parent[n]];
  else if (type(n) === 'object') {
    const P = props(n), S = SHAPES.find((sh) => sh.props.every((p) => P.has(p)));
    if (S) {
      const key = `${S.name}\n${pathOf(n)}`;
      if (!byKey.has(key)) { byKey.set(key, groups.length); groups.push({ shape: S.name, path: pathOf(n), alive: 0, bytes: 0 }); }
      under[n] = byKey.get(key); groups[under[n]].alive++;
    }
  }
  if (under[n] >= 0) groups[under[n]].bytes += self(n);
}
for (const S of SHAPES) {
  const G = groups.filter((g) => g.shape === S.name).sort((x, y) => y.alive - x.alive);
  console.log(`\n${S.name} (${S.props.join(', ')}): ${G.reduce((s, g) => s + g.alive, 0).toLocaleString('en-US')} alive`);
  for (const g of G.slice(0, TOP)) console.log(`  ${String(g.alive).padStart(7)}  ${(g.bytes / MB).toFixed(2).padStart(7)} MB  ${g.path}`);
}
