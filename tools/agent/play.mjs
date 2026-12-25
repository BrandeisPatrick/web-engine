// web-engine play: press keys for a stretch of game time and see what the game did. The page's loop is stopped and
// stepped (window.__sample.step), so two seconds are two seconds of the game on any machine and a run can be repeated.
import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './cli.mjs';
import { serve, browser, open, changes, keyCodes, tidy } from './page.mjs';

const MOVE = /^([\w+]+):(\d+(?:\.\d+)?)$/;
export async function run({ args, flags, log }) {
  const moves = args.filter((a) => MOVE.test(a)), rest = args.filter((a) => !MOVE.test(a));
  if (rest.length > 1) throw new CliError('BAD_ARGUMENTS', `'${rest[1]}' is not keys:seconds`, 'web-engine play KeyW:2 KeyW+KeyA:1.5 wait:1');
  if (!moves.length) throw new CliError('BAD_ARGUMENTS', 'no moves given', 'web-engine play KeyW:2 KeyW+KeyA:1.5 wait:1');
  const s = await serve(rest[0], flags.page), b = await browser(rest[0]).catch(async (e) => { await s.close(); throw e; });
  try {
    log(`opening ${s.url}`);
    const p = await open(b, s.url, { timeout: +flags.timeout || 90 });
    if (p.kind !== 'game') throw new CliError('NOT_FOUND', 'the page has no window.__sample, so its state cannot be read', 'end your start-up code with: window.__sample = createBenchHarness(engine, { name, state, keys, reset }).setReady()   (web-engine docs "page contract")');
    if (!p.ready) throw new CliError('TIMEOUT', `${p.note}${p.errors.length ? `: ${p.errors[0]}` : ''}`, 'web-engine test --only=loads');
    const game = await p.page.evaluate(() => ({ keys: window.__sample.keys || {}, hasState: !!window.__sample.hasState, step: typeof window.__sample.step === 'function' }));
    if (!game.step) throw new CliError('NOT_FOUND', 'this page was made with an older engine: window.__sample has no step()', 'npm update @vibe/engine');
    const dir = path.resolve(typeof flags.out === 'string' ? flags.out : 'engine-play'), pictures = !flags['no-pictures'];
    if (pictures) fs.mkdirSync(dir, { recursive: true });
    const shot = async (n) => { if (!pictures) return undefined; const f = path.join(dir, `${n}.png`); await p.page.screenshot({ path: f }); return f; };
    let state = await p.page.evaluate(() => { window.__sample.reset(); return window.__sample.step(0.1); });
    const steps = [{ move: 'start', state: tidy(state), changed: {}, picture: await shot(0) }];
    for (const [i, m] of moves.entries()) {
      const [, names, sec] = MOVE.exec(m), codes = names === 'wait' ? [] : keyCodes(names, game.keys);
      for (const c of codes) await p.page.keyboard.down(c);
      const next = await p.page.evaluate((t) => window.__sample.step(t), Math.min(+sec, 60));
      const picture = await shot(i + 1);
      for (const c of codes) await p.page.keyboard.up(c);
      steps.push({ move: m, state: tidy(next), changed: changes(state, next), picture });
      state = next;
    }
    const show = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : String(v));
    const text = steps.map((x) => (x.move === 'start' ? `start   ${show(x.state)}` : `${x.move}\n${Object.entries(x.changed).map(([k, [f, t]]) => `  ${k}: ${show(f)} -> ${show(t)}`).join('\n') || '  nothing changed'}`) + (x.picture ? `\n  picture: ${x.picture}` : '')).join('\n');
    return { data: { address: s.url, keys: game.keys, steps, errors: p.errors }, text: `${text}${p.errors.length ? `\nerrors:\n  ${p.errors.join('\n  ')}` : ''}${game.hasState ? '' : '\nonly the camera is known: pass `state` to createBenchHarness to see the game itself'}` };
  } finally { await b.close(); await s.close(); }
}
