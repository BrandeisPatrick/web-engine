#!/usr/bin/env node
// The map pipeline's command line (docs/MAP_TOOLS.md; USAGE in tools/map/registry.mjs): a city's stages, gates, reports
// and views from the registry, every city fact from its manifest (tools/map/cities.mjs), stamps and reports in
// .cache/map/<city>/ (tools/map/cache.mjs). The stages wrap today's scripts: each is run as its own process from the
// repository root. Nothing runs on the GPU or the network unless asked for (--gpu, --network, build --from=fetch).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../cli.mjs';
import { placesIn, reportFile, stageKey, staleReason, stamp, writeReport } from './cache.mjs';
import { loadCity, rel, root } from './cities.mjs';
import { TOOLS, USAGE, cityStages, scriptsOf, tool } from './registry.mjs';

/** The build starts here, from the committed city.json, until a full re-bake is shown to reproduce a city's map. */
const FROM = 'edits';
const STAGES = TOOLS.filter((t) => t.kind === 'stage');
const SPEC = {
  from: { type: 'string', def: FROM }, force: { type: 'bool' }, adopt: { type: 'bool' }, 'dry-run': { type: 'bool' }, only: { type: 'string' },
  gpu: { type: 'bool' }, network: { type: 'bool' }, check: { type: 'bool' },
};

/** What a tool's args(c) see: the manifest's fields, its stage block and the city's paths from the repository root. */
const context = (city, t, force = false) => ({
  ...city, stage: (city.stages || {})[t.id === 'fetch' ? 'bake' : t.id] || {}, force,
  f: (n) => (city.files[n] ? rel(city.files[n]) : null), at: (p) => rel(city.at(p)), out: (n) => rel(path.join(city.cache, n)),
  report: rel(reportFile(city, t.id)),
});
const commands = (t, c) => [[...(t.shim ? ['--import', './test/helpers/dom-shim.mjs'] : []), t.script, ...t.args(c)], ...(t.then && t.then(c) ? [t.then(c)] : [])];
const filesOf = (city, t) => [...new Set([...t.inputs, ...t.outputs].map((n) => city.files[n]).filter(Boolean))];
const keyOf = (city, t) => { const c = context(city, t); return stageKey(t.v || 1, scriptsOf(t, c), commands(t, c)); };
// why a tool is skipped, or ''; a gate, report or view also when it reads a file the manifest does not name (a must-keep list: only Atlanta's manifest names one)
const skipNote = (t, o, city, none = t.kind !== 'stage' && t.inputs.find((n) => !city.files[n])) =>
  (t.pending ? `pending: ${t.pending}` : none ? `the manifest names no ${none}` : t.gpu && !o.gpu ? 'needs the GPU (--gpu)' : t.network && !o.network ? 'needs the network (--network)' : '');
const row = (id, state, note = '') => console.log(`  ${id.padEnd(9)} ${state.padEnd(10)} ${note}`.trimEnd());

/** A manifest's stage blocks name stages and their options only. */
function validate(city) {
  for (const [id, o] of Object.entries(city.stages || {})) {
    const t = tool(id);
    if (!t || t.kind !== 'stage') throw new Error(`${rel(city.files.manifest)}: stages.${id} is not a stage (${STAGES.map((s) => s.id).join(', ')})`);
    for (const k of Object.keys(o)) if (!(k in t.options)) throw new Error(`${rel(city.files.manifest)}: stages.${id}.${k} is not an option of ${id}`);
  }
}

/** Run a command (node, from the root), its output passed through and kept. */
const exec = (argv) => new Promise((resolve) => {
  const p = spawn(process.execPath, argv, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  for (const [from, to] of [[p.stdout, process.stdout], [p.stderr, process.stderr]]) from.on('data', (d) => { out += d; to.write(d); });
  p.on('close', (code) => resolve({ code, out }));
});

/** Run a tool for a city and write its report; true when it succeeded. */
async function runTool(city, t, c) {
  const t0 = Date.now();
  let out = '', code = 0;
  for (const argv of commands(t, c)) { const r = await exec(argv); out += r.out; if ((code = r.code ?? 1)) break; }
  const r = t.report ? t.report(out) : { counts: {}, issues: [] };
  if (code) r.issues.push({ t: `exited ${code}: ${out.trim().split('\n').at(-1)}`, at: null });
  writeReport(city, t.id, { ok: !code, ...r, ms: Date.now() - t0 });
  return !code;
}

function status(city) {
  console.log(`${city.id} (${city.name}): map ${rel(city.files.city)}, manifest ${rel(city.files.manifest)}`);
  const from = STAGES.indexOf(tool(FROM));
  for (const t of cityStages(city)) {
    if (t.pending) row(t.id, 'pending', t.pending);
    else if (STAGES.indexOf(t) < from) row(t.id, 'opt-in', t.network ? 'needs the network: build --from=fetch' : `the build starts from the committed city.json: build --from=${t.id}`);
    else { const why = staleReason(city, t.id, keyOf(city, t), filesOf(city, t)); row(t.id, why ? 'stale' : 'fresh', why + (why && t.network ? ' (needs the network)' : '')); }
  }
  return 0;
}

async function build(city, o) {
  const from = tool(o.from);
  if (!from || from.kind !== 'stage') throw new Error(`--from=${o.from}: not a stage (${STAGES.map((s) => s.id).join(', ')})`);
  const net = o.network || o.from === 'fetch', dirty = new Set(), settled = [];
  let ran = 0, failed = false;
  console.log(`build ${city.id} from ${o.from}${o.dryRun ? ' (dry run: nothing runs, nothing is written)' : ''}`);
  for (const t of cityStages(city)) {
    if (STAGES.indexOf(t) < STAGES.indexOf(from)) { row(t.id, 'before', `--from=${o.from}`); continue; }
    const note = t.pending ? `pending: ${t.pending}` : t.network && !net ? 'needs the network (--network)' : '';
    if (note) { row(t.id, 'skipped', note); continue; }
    const missing = t.inputs.map((n) => city.files[n]).filter((f) => f && !fs.existsSync(f) && !dirty.has(f));
    if (missing.length) { row(t.id, 'cannot run', `no ${missing.map(rel).join(', ')} (a stage before it writes it)`); failed = true; break; }
    const c = context(city, t, o.force), key = keyOf(city, t), files = filesOf(city, t);
    const why = o.force ? 'forced' : staleReason(city, t.id, key, files, dirty);
    if (!why) { row(t.id, 'fresh'); settled.push([t, key, files]); continue; }
    // --adopt: the files as they are taken as this stage's output (a committed map is not rewritten by the stages)
    if (o.adopt) { row(t.id, o.dryRun ? 'would adopt' : 'adopted', `${why}: stamped as it is, not run`); settled.push([t, key, files]); continue; }
    if (o.dryRun) {
      row(t.id, 'would run', `${why}: ${commands(t, c).map((a) => `node ${a.join(' ')}`).join(' && ')}`);
      for (const n of t.outputs) if (city.files[n]) dirty.add(city.files[n]);
      continue;
    }
    row(t.id, 'runs', why);
    if (!(await runTool(city, t, c))) { row(t.id, 'FAILED', `report: ${rel(reportFile(city, t.id))}`); failed = true; break; }
    ran++;
    settled.push([t, key, files]);
  }
  // every stage found fresh or run is stamped with the files as the build left them (in-place stages stay fresh)
  if (!o.dryRun) for (const [t, key, files] of settled) stamp(city, t.id, key, files);
  console.log(`${city.id}: ${o.dryRun ? 'dry run' : `${ran} stage(s) ran`}${failed ? ', the build FAILED' : ''}`);
  return failed ? 1 : 0;
}

/** The gates in order: those of map:check through its GATES (the same verdict), the others by their exit code. */
async function check(city, o) {
  const only = o.only ? o.only.split(',') : null, gates = TOOLS.filter((t) => t.kind === 'gate');
  for (const id of only || []) if (!gates.some((t) => t.id === id)) throw new Error(`--only: no gate '${id}' (${gates.map((t) => t.id).join(', ')})`);
  const { mapCheck } = await import('../checks/map-check.mjs');
  const m = { name: city.id, file: city.files.city, data: JSON.parse(fs.readFileSync(city.files.city, 'utf8')) };
  console.log(`map check: ${city.id} (${rel(city.files.city)})`);
  const rows = [];
  for (const t of gates) {
    if (only && !only.includes(t.id)) continue;
    const note = skipNote(t, o, city);
    if (note) { console.log(`\n[skip] ${t.id}: ${note}`); continue; }
    const t0 = Date.now();
    let g;
    if (t.gate) g = (await mapCheck(m, { only: [t.gate] })).rows[0];
    else { const ok = await runTool(city, t, context(city, t)); g = { id: t.id, what: t.what, lines: [ok ? `PASS  ${t.script}` : `FAIL  ${t.script} failed`], failed: ok ? 0 : 1 }; }
    g.st = g.failed ? `FAIL ${g.failed}` : g.lines.some((l) => l.startsWith('SEEN')) ? 'seen' : 'pass';
    const pass = g.lines.filter((l) => l.startsWith('PASS')).length;
    console.log(`\n[${g.st}] ${g.id}: ${g.what}${pass ? `\n  ${pass} check(s) passed` : ''}`);
    for (const l of g.lines.filter((x) => !x.startsWith('PASS'))) console.log(`  ${l.length > 220 ? `${l.slice(0, 217)}...` : l}`);
    if (t.gate) {
      const found = g.lines.filter((l) => !l.startsWith('PASS'));
      writeReport(city, t.id, { ok: !g.failed, counts: { passed: pass, seen: found.filter((l) => l.startsWith('SEEN')).length, failed: g.failed },
        issues: found.flatMap((l) => placesIn(l.slice(6), { level: l.slice(0, 4).toLowerCase() })), ms: Date.now() - t0 });
    }
    rows.push(g);
  }
  const failed = rows.reduce((s, g) => s + g.failed, 0);
  console.log(`\n${city.id}: ${failed ? `${failed} judged check(s) FAILED` : 'every judged gate passed'} (${rows.map((g) => `${g.id} ${g.st}`).join(', ')})`);
  return failed ? 1 : 0;
}

/** One tool by its id: a report or a view runs; a gate is `check --only`; a stage runs in a build. */
async function one(city, t, o) {
  if (t.kind === 'gate') return check(city, { ...o, only: t.id });
  const note = skipNote(t, o, city);
  if (note) { console.log(`${t.id}: ${note}`); return 0; }
  if (t.kind === 'stage') { console.log(`${t.id} is a stage: build --from=${t.id}`); return 2; }
  const ok = await runTool(city, t, context(city, t));
  console.log(`${t.id}: ${ok ? 'done' : 'FAILED'}, report ${rel(reportFile(city, t.id))}`);
  return ok ? 0 : 1;
}

async function main(argv) {
  const global = ['tools', 'docs'].includes(argv[0]), [arg, cmd] = global ? [null, argv[0]] : argv;
  const { opts: o, help } = parseArgs(argv.slice(global ? 1 : 2), SPEC);
  if (help || !cmd) { console.log(USAGE); return help ? 0 : 2; }
  if (cmd === 'tools') {
    for (const t of TOOLS) console.log(`${t.id.padEnd(14)}${t.kind.padEnd(8)}${(t.pending ? 'pending' : [t.gpu && 'gpu', t.network && 'network'].filter(Boolean).join(',') || 'ready').padEnd(9)}${t.what}`);
    return 0;
  }
  if (cmd === 'docs') {
    const { writeDocs } = await import('./docs.mjs');
    const { stale, problems } = await writeDocs({ check: o.check });
    for (const f of stale) console.log(o.check ? `out of date: ${f} (run node tools/map/run.mjs docs)` : `wrote ${f}`);
    for (const p of problems) console.log(`problem: ${p}`);
    if (!stale.length && !problems.length) console.log('the map tools docs are up to date');
    return problems.length || (o.check && stale.length) ? 1 : 0;
  }
  const city = loadCity(arg);
  validate(city);
  if (cmd === 'status') return status(city);
  if (cmd === 'build') return build(city, o);
  if (cmd === 'check') return check(city, o);
  if (tool(cmd)) return one(city, tool(cmd), o);
  throw new Error(`unknown command '${cmd}'\n${USAGE}`);
}

main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(`map: ${e.message}`); process.exit(2); });
