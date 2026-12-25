// web-engine play: press keys for a stretch of game time and see what the game did. The page's loop is stopped and
// stepped (window.__sample.step), so two seconds are two seconds of the game on any machine and a run can be repeated.
//   play drive:2 drive+left:1        keys by the page's names (or KeyW, Space): what changed, and a picture, after each
//   play --phone GAS:2 GAS+left:1    fingers on the on-screen controls, by the words on them; left, right, up, down: the stick
//   play --pilot=pilot.mjs           a function of the project plays: export default (state) => 'drive+left' (page.mjs, pilot)
import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './cli.mjs';
import { serve, browser, open, changes, keyCodes, tidy, show, picture, fingers, touchNames, pilot, PHONE } from './page.mjs';

const MOVE = /^([\w+?]+):(\d+(?:\.\d+)?)$/, SAMPLE = 'web-engine play KeyW:2 KeyW+KeyA:1.5 wait:1';
export async function run({ args, flags, log }) {
  const moves = args.filter((a) => MOVE.test(a)), rest = args.filter((a) => !MOVE.test(a)), script = flags.pilot === true ? 'pilot.mjs' : flags.pilot;
  if (rest.length > 1) throw new CliError('BAD_ARGUMENTS', `'${rest[1]}' is not keys:seconds`, SAMPLE);
  if (!moves.length && !script) throw new CliError('BAD_ARGUMENTS', 'no moves given', SAMPLE);
  if (moves.length && script) throw new CliError('BAD_ARGUMENTS', 'moves or a pilot, not both', SAMPLE);
  const file = script && path.resolve(script);
  if (file && !fs.existsSync(file)) throw new CliError('NOT_FOUND', `there is no ${file}`, "a pilot is a file with: export default (state) => (state.finished ? 'stop' : state.x > 1 ? 'drive+left' : 'drive')");
  const s = await serve(rest[0], flags.page), b = await browser(rest[0]).catch(async (e) => { await s.close(); throw e; });
  try {
    log(`opening ${s.url}`);
    const p = await open(b, s.url, { timeout: +flags.timeout || 90, context: flags.phone ? { ...PHONE, viewport: { width: 844, height: 390 } } : {} });
    if (!p.ready) throw new CliError('TIMEOUT', `${p.note}${p.errors.length ? `: ${p.errors[0]}` : ''}`, 'a slow machine? --timeout=300. Else: web-engine test --only=loads');
    if (p.kind !== 'game') throw new CliError('NOT_FOUND', 'the page has no window.__sample, so its state cannot be read', 'end your start-up code with: window.__sample = createBenchHarness(engine, { name, state, keys, reset }).setReady()   (web-engine docs "page contract")');
    const game = await p.page.evaluate(() => ({ keys: window.__sample.keys || {}, hasState: !!window.__sample.hasState, step: typeof window.__sample.step === 'function' }));
    if (!game.step) throw new CliError('NOT_FOUND', 'this page was made with an older engine: window.__sample has no step()', 'npm update @vibe/engine');
    const dir = path.resolve(typeof flags.out === 'string' ? flags.out : 'engine-play'), pictures = !flags['no-pictures'];
    if (pictures) fs.mkdirSync(dir, { recursive: true });
    const shot = async (n) => { if (!pictures) return undefined; const f = path.join(dir, `${n}.png`); await picture(p.page, f); return f; };
    const touch = flags.phone ? await fingers(p.page) : null; let held = [];
    const press = async (names) => { // these, and nothing else, are down from now on
      if (touch) { await touch.hold(names); return; }
      const next = names.length ? keyCodes(names.join('+'), game.keys) : [];
      for (const c of held) if (!next.includes(c)) await p.page.keyboard.up(c);
      for (const c of next) if (!held.includes(c)) await p.page.keyboard.down(c);
      held = next;
    };
    const tail = `${p.errors.length ? `\nerrors:\n  ${p.errors.join('\n  ')}` : ''}${game.hasState ? '' : '\nonly the camera is known: pass `state` to createBenchHarness to see the game itself'}`;

    if (file) {
      let told = 0;
      const r = await pilot(p.page, file, { seconds: Math.min(+flags.seconds || 180, 1800), press, onState: (state, t) => { if (t - told >= 5) { told = t; log(`${t.toFixed(0)} s  ${show(tidy(state)).slice(0, 220)}`); } } });
      await p.page.evaluate(() => window.__sample.step(0.05)); // (drawn once, for the picture)
      const last = await shot('pilot'), end = tidy(r.state);
      return { data: { address: s.url, pilot: file, stopped: r.stopped, seconds: r.seconds, state: end, moves: r.moves, picture: last, errors: p.errors }, failed: r.stopped ? '' : `the pilot did not say 'stop' in ${r.seconds} s of game time`,
        text: `${r.stopped ? `the pilot stopped after ${r.seconds} s of game time` : `the pilot did not say 'stop' in ${r.seconds} s of game time`}\nstate   ${show(end)}${last ? `\npicture: ${last}` : ''}\nthe same run as moves:\n  ${r.moves.join(' ')}${tail}` };
    }

    let state = await p.page.evaluate(() => { window.__sample.reset(); return window.__sample.step(0.1); });
    const steps = [{ move: 'start', state: tidy(state), changed: {}, picture: await shot(0) }];
    for (const [i, m] of moves.entries()) {
      const [, names, sec] = MOVE.exec(m), t = Math.min(+sec, 60);
      await press(names === 'wait' ? [] : names.split('+'));
      const next = await p.page.evaluate(([x, draw]) => window.__sample.step(x, { draw }), [t, pictures ? 'last' : 'none']);
      steps.push({ move: m, state: tidy(next), changed: changes(state, next), picture: await shot(i + 1) });
      state = next;
      if (moves.length > 5) log(`${i + 1} of ${moves.length}  ${m}`);
    }
    await press([]);
    const text = steps.map((x) => (x.move === 'start' ? `start   ${show(x.state)}` : `${x.move}\n${Object.entries(x.changed).map(([k, [f, t]]) => `  ${k}: ${show(f)} -> ${show(t)}`).join('\n') || '  nothing changed'}`) + (x.picture ? `\n  picture: ${x.picture}` : '')).join('\n');
    return { data: { address: s.url, keys: flags.phone ? await touchNames(p.page) : game.keys, steps, errors: p.errors }, text: text + tail };
  } finally { await b.close(); await s.close(); }
}
