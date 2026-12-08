// Did this change make a view slower? The bench views (npm run perf, bench/budgets.json) measured at a base commit and
// at the branch tip, alternated (base, tip, base, tip) in one job, so a drift of the machine over the job falls on
// both sides alike. Per pose: the ms of each run, the tip's median against the base's, and whether the picture is the
// same (the capture hashes). Nothing is accepted or written to the baseline. One run is not a measurement: two
// alternating rounds of one view settled the half-second load question of attempt 19 (docs/BUILD_STORY.md).
// The worktree must be clean; it is checked out at the base and back. Needs the GPU: on a shared machine run it as
// one queue job (tools/team/gpu-run.sh).
//   node tools/checks/perf-ab.mjs <base-ref> [view ...] [--rounds=2] [--repeats=5]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { isMain } from '../cli.mjs';
import { outDir, parseArgs, repoRoot } from './lib.mjs';

const git = (...a) => execFileSync('git', a, { cwd: repoRoot, encoding: 'utf8' }).trim();
const median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/** Run the alternating rounds; resolves { base, tip, runs: [{ side, views }] }. */
export function perfAB(base, views = [], { rounds = 2, repeats } = {}) {
  if (git('status', '--porcelain', '--untracked-files=no')) throw new Error('the worktree has uncommitted changes: commit first');
  const tip = git('rev-parse', 'HEAD'), branch = git('rev-parse', '--abbrev-ref', 'HEAD'), baseSha = git('rev-parse', base), dir = outDir('perf-ab'), runs = [];
  try {
    for (let k = 1; k <= rounds; k++) for (const [side, sha] of [['base', baseSha], ['tip', tip]]) {
      git('checkout', '-q', '--detach', sha);
      console.log(`round ${k}: ${side} ${sha.slice(0, 7)}`);
      spawnSync(process.execPath, ['test/browser/perf.mjs', ...views, ...(repeats ? [`--repeats=${repeats}`] : [])], { cwd: repoRoot, stdio: ['ignore', 'ignore', 'inherit'] });
      const f = path.join(repoRoot, 'bench/last.json');
      const last = JSON.parse(fs.readFileSync(f, 'utf8'));
      fs.copyFileSync(f, path.join(dir, `${side}${k}.json`));
      runs.push({ side, views: last.views });
    }
  } finally { git('checkout', '-q', branch === 'HEAD' ? tip : branch); }
  return { base: baseSha, tip, runs };
}

/** The table: per view and pose, the base and tip runs (ms), the change of the medians, and the picture. */
export function abTable({ runs }) {
  const rows = new Map();
  for (const { side, views } of runs) for (const v of views) for (const [pose, p] of Object.entries(v.poses)) {
    const k = `${v.id}/${pose}`; if (!rows.has(k)) rows.set(k, { base: [], tip: [], hash: { base: new Set(), tip: new Set() } });
    rows.get(k)[side].push(p.ms); rows.get(k).hash[side].add(p.hash);
  }
  const o = [`${'view/pose'.padEnd(34)} ${'base ms'.padEnd(16)} ${'tip ms'.padEnd(16)} change    picture`];
  for (const [k, r] of rows) {
    const d = median(r.tip) - median(r.base), same = [...r.hash.tip].every((h) => r.hash.base.has(h));
    o.push(`${k.padEnd(34)} ${r.base.map((v) => v.toFixed(2)).join(' ').padEnd(16)} ${r.tip.map((v) => v.toFixed(2)).join(' ').padEnd(16)} ${(d >= 0 ? '+' : '') + d.toFixed(2)} ms  ${same ? 'same' : 'changed'}`);
  }
  return o.join('\n');
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [base, ...views] = a._;
  if (!base) { console.log('usage: node tools/checks/perf-ab.mjs <base-ref> [view ...] [--rounds=2] [--repeats=5]'); process.exit(1); }
  const r = perfAB(base, views, { rounds: +a.rounds || 2, repeats: +a.repeats || 0 });
  console.log(`\nbase ${r.base.slice(0, 7)}, tip ${r.tip.slice(0, 7)}, ${r.runs.length / 2} alternating round(s); the runs: ${outDir('perf-ab')}\n`);
  console.log(abTable(r));
}
