// The two test levels (docs/COMMANDS.md):
//   npm run check        quick, for every change: the Node suites, the type check, the build, and the quick browser
//                        scripts (two starters, Chicago and Atlanta loaded, the Night NYC drive, the city picker, the sound kit, the game shell, the HOWTO recipes,
//                        the texture block encoder)
//   npm run check:full   before `npm run deploy` or a release: the quick level, then smoke, the feature matrix,
//                        the played frame, phone-start, drive-feel, car-camera, flicker and perf
// Runs the steps in order with their output as it comes, stops at the first failing step and ends with a table:
// step, result, seconds. Exit code: the failing step's (perf's 2 is noise, see bench/README.md), else 0. The browser
// steps need Chrome and the GPU. On a machine other jobs share, `--gpu=<wrapper>` runs each browser step through the
// wrapper (tools/team/gpu-run.sh: one queue ticket per step, so others get a turn between steps; the Node steps run
// without it), and `--keep-going` runs every step even after one fails.
//   node test/check.mjs [quick|full] [--keep-going] [--gpu=tools/team/gpu-run.sh]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const QUICK = [
  'npm test',
  'npm run types:check', // emits types/ first (npm run types)
  'npm run build',
  'node test/browser/check-page.mjs starter-walk',
  'node test/browser/check-page.mjs starter-drive',
  'node test/browser/check-page.mjs chicago-drive',
  'node test/browser/check-page.mjs atlanta-drive',
  'node test/browser/nyc-drive.mjs',
  'node test/browser/web-page.mjs',
  'node test/browser/graphics.mjs',
  'node test/browser/city-picker.mjs',
  'node test/browser/sound-check.mjs',
  'node test/browser/atlanta-sound.mjs',
  'node test/browser/shell.mjs --out=test/browser/out/shell',
  'node test/browser/howto.mjs',
  'node test/browser/texture-compress.mjs',
];
const FULL = [
  ...QUICK,
  'node test/browser/atlanta-city.mjs --all',
  'npm run smoke',
  'node test/browser/feature-matrix.mjs',
  'node test/browser/played-frame.mjs',
  'node test/browser/phone-start.mjs',
  'node test/browser/drive-feel.mjs',
  'node test/browser/car-camera.mjs',
  'node test/browser/flicker.mjs',
  'npm run perf',
];

const argv = process.argv.slice(2), flags = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const level = argv.find((a) => !a.startsWith('--')) || 'quick', keepGoing = 'keep-going' in flags, gpu = flags.gpu;
const NODE_ONLY = new Set(['npm test', 'npm run types:check', 'npm run build']);
const steps = { quick: QUICK, full: FULL }[level];
if (!steps) { console.error(`unknown level '${level}': quick or full`); process.exit(1); }
const cwd = fileURLToPath(new URL('../', import.meta.url));
const rows = [];
let code = 0;
for (const [i, step] of steps.entries()) {
  if (code && !keepGoing) { rows.push([step, 'not run', '']); continue; }
  console.log(`\n=== check ${level} ${i + 1}/${steps.length}: ${step}\n`);
  const [cmd, ...args] = (gpu && !NODE_ONLY.has(step) ? `${gpu} ${step}` : step).split(' ');
  const t = performance.now();
  const r = spawnSync(cmd === 'node' ? process.execPath : cmd, args, { cwd, stdio: 'inherit' });
  const c = r.status ?? 1;
  if (!code) code = c;
  rows.push([step, c ? `FAIL (${r.error?.code ?? `exit ${r.status ?? r.signal}`})` : 'pass', ((performance.now() - t) / 1000).toFixed(1)]);
}
const total = rows.reduce((s, r) => s + (+r[2] || 0), 0).toFixed(1);
const w = [Math.max(...rows.map((r) => r[0].length)), 16];
console.log(`\ncheck ${level}: ${code ? 'FAILED' : 'passed'}\n`);
for (const [a, b, c] of [['step', 'result', 'seconds'], ...rows, ['total', '', total]]) console.log(`${a.padEnd(w[0])}  ${b.padEnd(w[1])}  ${c.padStart(7)}`);
process.exitCode = code;
