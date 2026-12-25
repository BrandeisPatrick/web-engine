#!/usr/bin/env node
// web-engine: the engine's command line, made for AI coding agents and for the people working with them.
//
//   npx <site>/engine.tgz new my-game --template=drive     a project of its own that runs; then, in its folder:
//   npx web-engine test                             does the page load, show something, answer its keys, fit a phone?
//   npx web-engine play drive:2 drive+left:1        press keys, get the game's state and a picture back after each
//   npx web-engine docs "car sounds"                the few lines of the docs about a task
//   npx web-engine poster --selector="#car"         the still picture an embedded scene starts from
//
// Every command takes --json: one object on stdout, always { ok, command, data, error, warnings, meta }, with the same
// keys whether it worked or not. Progress goes to stderr. Nothing asks a question.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** What went wrong, for a person and for a program: `code` picks the exit code, `fix` is a command or an edit to try. */
export class CliError extends Error {
  constructor(code, message, fix = '') { super(message); this.code = code; this.fix = fix; }
}
export const EXIT = { OK: 0, GENERAL: 1, BAD_ARGUMENTS: 2, CHECKS_FAILED: 3, MISSING_TOOL: 4, NOT_FOUND: 5, EXISTS: 6, TIMEOUT: 10 };

const COMMANDS = {
  new: { file: './new.mjs', use: 'new <folder> [--template=web|drive|walk] [--engine=where npm gets the engine]', what: 'make a project that runs: a web page with 3D scenes, a driving game or a walking game', flags: ['template', 'engine'] },
  test: { file: './test.mjs', use: 'test [address or folder] [--page=path] [--only=loads,looks,works,plays,speed,phone,web,built] [--out=folder] [--timeout=90]', what: 'open the page in a real browser and check it; exit code 3 when a check fails', flags: ['page', 'only', 'out', 'timeout'] },
  play: { file: './play.mjs', use: 'play [address or folder] <keys:seconds>... [--phone] [--pilot=pilot.mjs [--seconds=180]] [--page=path] [--out=folder] [--no-pictures] [--timeout=90]', what: 'press keys (KeyW:2, drive:2, drive+left:1, wait:1); after each, the state, what changed and a picture.\n      --phone: fingers on the on-screen controls (GAS:2, GAS+left:1). --pilot: your function plays, (state) => \'drive+left\', until it says \'stop\'', flags: ['page', 'out', 'timeout', 'no-pictures', 'phone', 'pilot', 'seconds'] },
  poster: { file: './poster.mjs', use: 'poster [address or folder] --selector=css [--page=path] [--out=poster.webp] [--width=1600] [--window=390x844]', what: 'draw an embedded scene once and save it as its poster picture, see-through where the scene is; one per choice: --page="?paint=blue"', flags: ['page', 'selector', 'out', 'width', 'window', 'timeout'] },
  docs: { file: './docs.mjs', use: 'docs [words]', what: 'what the docs say about a task: the import, the call, a working example; no words: the list of tasks', flags: [] },
};
const HELP = `web-engine: make and test browser games and 3D web pages with @vibe/engine

${Object.values(COMMANDS).map((c) => `  web-engine ${c.use}\n      ${c.what}`).join('\n')}

  --json     one JSON object on stdout: { ok, command, data, error, warnings, meta }
  --help     this text

Without an address, test, play and poster start the project's own Vite server in this folder.
Exit codes: 0 done, 1 error, 2 wrong arguments, 3 a check failed, 4 something to install first, 5 not found,
6 already exists, 10 took too long.`;

const version = () => JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

export async function main(argv, { out = (s) => process.stdout.write(s + '\n'), log = (s) => process.stderr.write(s + '\n') } = {}) {
  const t0 = performance.now(), args = [], flags = {};
  for (const a of argv) {
    const m = /^--([\w-]+)(?:=([\s\S]*))?$/.exec(a);
    if (m) flags[m[1]] = m[2] ?? true; else if (a === '-h') flags.help = true; else args.push(a);
  }
  const name = args.shift(), cmd = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : null, json = !!flags.json;
  const answer = { ok: false, command: name ?? '', data: null, error: null, warnings: [], meta: {} };
  let code = EXIT.OK, text = '';
  try {
    if (flags.help || (!name && !json)) { text = cmd ? `web-engine ${cmd.use}\n${cmd.what}` : HELP; answer.data = { help: text }; }
    else if (!cmd) throw new CliError('BAD_ARGUMENTS', name ? `there is no command '${name}'` : 'which command?', `use one of: ${Object.keys(COMMANDS).join(', ')}`);
    else {
      const wrong = Object.keys(flags).find((f) => f !== 'json' && !cmd.flags.includes(f));
      if (wrong) throw new CliError('BAD_ARGUMENTS', `'${name}' has no --${wrong}`, `web-engine ${cmd.use}`);
      const { run } = await import(cmd.file);
      const r = await run({ args, flags, log, warn: (w) => { answer.warnings.push(w); } });
      answer.data = r.data; text = r.text; code = r.failed ? EXIT.CHECKS_FAILED : EXIT.OK;
      if (r.failed) answer.error = { code: 'CHECKS_FAILED', message: r.failed, fix: '' };
    }
  } catch (e) {
    const known = e instanceof CliError;
    code = known ? EXIT[e.code] : EXIT.GENERAL;
    answer.error = { code: known ? e.code : 'GENERAL', message: e.message, fix: known ? e.fix : '' };
    if (!known && !json) log(e.stack);
  }
  answer.ok = code === EXIT.OK;
  answer.meta = { exit_code: code, duration_ms: Math.round(performance.now() - t0), version: version() };
  if (json) out(JSON.stringify(answer, null, 1));
  else {
    if (text) out(text);
    for (const w of answer.warnings) log(`note: ${w}`);
    if (answer.error && !text) log(`${answer.error.message}${answer.error.fix ? `\n  try: ${answer.error.fix}` : ''}`);
  }
  return code;
}

const direct = process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) main(process.argv.slice(2)).then((c) => process.exit(c)); // (exit: a browser or a server may hold the process)
