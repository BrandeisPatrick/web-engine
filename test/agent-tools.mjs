// The command line (tools/agent): its answers have one shape and the documented exit codes, `docs` finds the row for a
// task, `new` makes a whole project and never overwrites one, and every starter keeps the page contract it is tested by.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { main, EXIT } from '../tools/agent/cli.mjs';
import { changes, keyCodes, tidy } from '../tools/agent/page.mjs';
import { entries } from '../tools/agent/docs.mjs';
import { TEMPLATES } from '../tools/agent/new.mjs';

let n = 0;
const test = async (what, fn) => { await fn(); n++; console.log(`PASS  ${what}`); };
const call = async (...argv) => { let text = ''; const code = await main([...argv, '--json'], { out: (s) => { text += s; }, log: () => {} }); return { code, a: JSON.parse(text) }; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'web-engine-'));

await test('every answer has the same keys, whether it worked or not', async () => {
  for (const argv of [['docs', 'car', 'sounds'], ['docs', 'zzzz'], ['fly'], [], ['new'], ['docs', '--colour=red'], ['test', path.join(tmp, 'nowhere')]]) {
    const { code, a } = await call(...argv);
    assert.deepEqual(Object.keys(a), ['ok', 'command', 'data', 'error', 'warnings', 'meta'], argv.join(' '));
    assert.equal(a.ok, code === 0); assert.equal(a.meta.exit_code, code);
    if (!a.ok) { assert.ok(a.error.code in EXIT, a.error.code); assert.ok(a.error.message); assert.ok(a.error.fix, `${argv.join(' ')}: says what to do`); }
  }
});
await test('exit codes: 2 for a wrong call, 5 for something that is not there', async () => {
  assert.equal((await call('fly')).code, 2); assert.equal((await call('play')).code, 2); assert.equal((await call('test', '--only=smell')).code, 2);
  assert.equal((await call('docs', 'zzzz')).code, 5); assert.equal((await call('test', path.join(tmp, 'nowhere'))).code, 5);
});
await test('docs: a task finds its own row first', async () => {
  const first = async (q) => (await call('docs', ...q.split(' '))).a.data.found[0].title;
  assert.match(await first('car sounds'), /car sounds/i); assert.match(await first('footsteps'), /footsteps/i); assert.match(await first('3d scene in a web page'), /web page/i);
  assert.match(await first('page contract'), /page contract/i); assert.match(await first('product viewer'), /product viewer/i); assert.match(await first('skid marks'), /skid/i);
  const all = entries(); assert.ok(all.filter((e) => e.kind === 'task').length >= 70); assert.ok(all.filter((e) => e.kind === 'recipe').length >= 20); assert.ok(all.filter((e) => e.kind === 'trap').length >= 10);
});
await test('new: each template is a whole project, with every file the page loads from its own folder', async () => {
  for (const t of Object.keys(TEMPLATES)) {
    const dir = path.join(tmp, t), { code, a } = await call('new', dir, `--template=${t}`);
    assert.equal(code, 0, a.error?.message);
    const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    assert.match(p.dependencies['@vibe/engine'], /^https:.*engine-\d+\.\d+\.\d+\.tgz$/); assert.ok(p.dependencies.three && p.devDependencies.vite && p.devDependencies.playwright);
    for (const f of ['index.html', 'main.js', 'AGENTS.md', 'CLAUDE.md', '.gitignore']) assert.ok(fs.existsSync(path.join(dir, f)), `${t}: ${f}`);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    for (const [, src] of html.matchAll(/(?:src|href)="\.\/([^"#]+)"/g)) if (src !== '') assert.ok(fs.existsSync(path.join(dir, src)), `${t}: index.html names ${src}`);
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) for (const [, m] of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/from '([^']+)'/g)) assert.ok(/^(three(\/.*)?|@vibe\/engine(\/\w+)?|\.\/.+)$/.test(m), `${t}/${f} imports ${m}`);
    assert.ok(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8').length < 3000, 'a short guide');
    assert.match(html, new RegExp(`<title>${t[0].toUpperCase()}${t.slice(1)}</title>`), `${t}: its own title`);
    for (const f of fs.readdirSync(dir).filter((x) => /\.(js|html)$/.test(x))) {
      const s = fs.readFileSync(path.join(dir, f), 'utf8'), left = /howto:|test\/docs|starter-|[Cc]opy this folder|the demo site/.exec(s);
      assert.ok(!left, `${t}/${f} still says '${left?.[0]}'`);
      if (f.endsWith('.js')) execFileSync(process.execPath, ['--input-type=module', '--check'], { input: s }); // still JavaScript
    }
  }
});
await test('new never writes into a folder that has something in it', async () => {
  const { code, a } = await call('new', path.join(tmp, 'web')); assert.equal(code, 6); assert.equal(a.error.code, 'EXISTS');
});
await test('both game starters tell their state and name their keys', () => {
  for (const s of ['starter-walk', 'starter-drive']) {
    const js = fs.readFileSync(new URL(`../samples/${s}/main.js`, import.meta.url), 'utf8');
    const call = js.slice(js.lastIndexOf('createBenchHarness('));
    for (const k of ['state', 'keys', 'reset']) assert.ok(new RegExp(`^\\s*${k}\\b|, ${k}\\b`, 'm').test(call), `${s} passes ${k}`);
  }
});
await test('what changed: numbers past rounding, words and nested values; never the clock', () => {
  assert.deepEqual(changes({ x: 1, name: 'a', time: 0, frame: 1, p: { x: 1 } }, { x: 1.0000001, name: 'b', time: 9, frame: 9, p: { x: 2 } }), { name: ['a', 'b'], p: [{ x: 1 }, { x: 2 }] });
  assert.deepEqual(tidy({ a: 1.23456, b: [0.00001] }), { a: 1.235, b: [0] });
});
await test('keys: the page\'s names, key codes and single letters; an unknown one lists the names', () => {
  assert.deepEqual(keyCodes('drive+left', { drive: 'KeyW', left: 'KeyA' }), ['KeyW', 'KeyA']); assert.deepEqual(keyCodes('Space+w', {}), ['Space', 'KeyW']);
  assert.throws(() => keyCodes('fly', { drive: 'KeyW' }), (e) => e.code === 'BAD_ARGUMENTS' && /drive/.test(e.fix));
});
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`all ${n} checks passed`);
