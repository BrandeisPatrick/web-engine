// The engine's own command line (tools/agent) on the engine's own pages, in headless Chrome: `test` passes on the front
// page and on the web page starter (a picture first, the pause button, off screen, reduced motion, no WebGL, both ways up
// on a phone), and `play` drives the car starter: the state changes, and a wrong page is told apart from a broken one.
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
    const web = await call('play', `${vite.base}/starter-web/`, 'KeyW:1');
    check(web.code === 5 && /__sample/.test(web.a.error.message), 'play: on a page that is not a game it says so, and what to add');
  }
} finally { await vite.close(); fs.rmSync(out, { recursive: true, force: true }); }
console.log(problems.length ? `${problems.length} failed` : 'web-page: passed');
process.exit(problems.length ? 1 : 0);
