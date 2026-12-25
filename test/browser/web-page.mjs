// The engine's own command line (tools/agent) on the engine's own pages, in headless Chrome: `test` passes on the front
// page and on the web page starter (a picture first, the pause button, off screen, reduced motion, no WebGL, both ways up
// on a phone), and `play` drives the car starter: the state changes, a wrong page is told apart from a broken one, fingers
// on a phone's buttons drive it too, a pilot drives it to a goal, and one that never gets there is reported as such.
//   node test/browser/web-page.mjs [--only=home|starter-web|play]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startVite } from './playwright.config.mjs';
import { main } from '../../tools/agent/cli.mjs';

const only = /^--only=(.+)$/.exec(process.argv.find((a) => a.startsWith('--only=')) || '')?.[1];
const vite = await startVite(), out = fs.mkdtempSync(path.join(os.tmpdir(), 'web-page-')), problems = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) problems.push(what); };
const call = async (...argv) => { let text = ''; const code = await main([...argv, `--out=${out}`, '--json'], { out: (s) => { text += s; }, log: () => {} }); return { code, a: JSON.parse(text) }; };
try {
  for (const [name, page] of [['home', '/'], ['starter-web', '/starter-web/']]) {
    if (only && only !== name) continue;
    const { a } = await call('test', vite.base + page);
    if (!a.data) { check(false, `${name}: ${a.error.message}`); continue; }
    for (const r of a.data.results) if (r.result !== 'skipped') check(r.result === 'pass', `${name}: ${r.check}: ${r.what}${r.result === 'fail' ? ` (${r.detail})` : ''}`);
    check(a.data.kind === 'web', `${name}: seen as a web page`);
  }
  if (!only || only === 'play') {
    const { code, a } = await call('play', `${vite.base}/starter-drive/`, 'drive:2', 'drive+left:1', 'wait:0.5');
    check(code === 0, `play: exit code ${code} ${a.error?.message || ''}`);
    const [, go, turn] = a.data?.steps || [];
    check(go?.changed.speedKmh?.[1] > 20, `play: two seconds of throttle: ${go?.changed.speedKmh} km/h`);
    check(turn?.changed.heading?.[1] > 0.1, `play: left turns left: heading ${turn?.changed.heading}`);
    check(a.data?.steps.every((s) => fs.statSync(s.picture).size > 20000), 'play: a picture after every move');
    const thumb = await call('play', `${vite.base}/starter-drive/`, '--phone', 'GAS:2', 'GAS+left:1');
    check(thumb.code === 0 && thumb.a.data.steps[1].changed.speedKmh?.[1] > 20 && thumb.a.data.steps[2].changed.heading?.[1] > 0.1, `play --phone: a thumb on GAS, another on the stick: ${thumb.a.error?.message || JSON.stringify(thumb.a.data.steps[2].changed)}`);
    const pilot = path.join(out, 'pilot.mjs');
    fs.writeFileSync(pilot, "export default (s) => (s.z < -60 ? 'stop' : s.x > 2.2 ? 'drive+left' : s.x < 1.2 ? 'drive+right' : 'drive');\n");
    const flown = await call('play', `${vite.base}/starter-drive/`, `--pilot=${pilot}`);
    check(flown.code === 0 && flown.a.data.stopped && flown.a.data.state.z < -60 && flown.a.data.moves.length, `play --pilot: 60 m down the road: ${flown.a.error?.message || `${flown.a.data.seconds} s, ${flown.a.data.moves.join(' ')}`}`);
    const lost = await call('play', `${vite.base}/starter-drive/`, `--pilot=${pilot}`, '--seconds=2', '--no-pictures');
    check(lost.code === 3 && !lost.a.data.stopped, `play --pilot: not there after 2 s: exit code ${lost.code}, ${lost.a.error?.message}`);
    const web = await call('play', `${vite.base}/starter-web/`, 'KeyW:1');
    check(web.code === 5 && /__sample/.test(web.a.error.message), 'play: on a page that is not a game it says so, and what to add');
  }
} finally { await vite.close(); fs.rmSync(out, { recursive: true, force: true }); }
console.log(problems.length ? `${problems.length} failed` : 'web-page: passed');
process.exit(problems.length ? 1 : 0);
