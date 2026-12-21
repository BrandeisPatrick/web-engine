// The must-keep check (tools/checks/must-keep.mjs, docs/bigmaps/inspector.md): Atlanta's list holds on its baked map,
// the check fails when a named road is taken out of a copy of the map, and on a small map the road graph keeps a
// one-way street one-way and a drive within its length. Run: node test/must-keep.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mustKeep } from '../tools/checks/must-keep.mjs';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const root = fileURLToPath(new URL('../', import.meta.url)), list = path.join(root, 'samples/atlanta-drive/must-keep.json');
const run = (...args) => spawnSync(process.execPath, ['tools/checks/must-keep.mjs', ...args], { cwd: root, encoding: 'utf8' });

const ok = run('atlanta');
check('Atlanta keeps its must-keep list (exit 0)', ok.status === 0, ok.stdout.trim().split('\n').slice(-1)[0] || ok.stderr.trim());

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'must-keep-')), copy = path.join(dir, 'city.json');
try {
  const map = JSON.parse(fs.readFileSync(path.join(root, 'samples/public/atlanta/map/city.json'), 'utf8'));
  map.roads = map.roads.filter((r) => !/^Capitol Avenue/.test(r.n || ''));
  fs.writeFileSync(copy, JSON.stringify(map));
  const bad = run(copy, `--list=${list}`), fails = bad.stdout.split('\n').filter((l) => l.startsWith('FAIL'));
  check('without Capitol Avenue the check fails (exit 1) on its items', bad.status === 1 && fails.length >= 3 && fails.every((l) => /Capitol Avenue/.test(l)), fails.map((l) => l.slice(6, 11).trim()).join(', '));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

// a square block: the north side one-way east, the rest two-way; a drive west along the north side goes round
const small = { roads: [
  { p: [[0, 0], [200, 0]], c: 'residential', n: 'North Street', o: 1 },
  { p: [[200, 0], [200, 200]], c: 'residential', n: 'East Street' },
  { p: [[200, 200], [0, 200]], c: 'residential', n: 'South Street' },
  { p: [[0, 200], [0, 0]], c: 'residential', n: 'West Street' },
] };
const [east, west, short, along] = mustKeep(small, { connections: [
  { id: 'e', from: [30, 0], to: [170, 0] },
  { id: 'w', from: [170, 0], to: [30, 0] },
  { id: 's', from: [170, 0], to: [30, 0], max: 500 },
  { id: 'n', from: [170, 0], to: [30, 0], names: ['North Street'] },
] });
check('a one-way street is driven its way straight, the other way round the block', east.ok && /^140 m/.test(east.why) && west.ok && /^660 m/.test(west.why), `${east.why}; ${west.why}`);
check('a drive longer than its limit fails, and none is found along the one-way street against it', !short.ok && /over its 500 m/.test(short.why) && !along.ok, `${short.why}; ${along.why}`);

if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nmust-keep: all checks passed');
