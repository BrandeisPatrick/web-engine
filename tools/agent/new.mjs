// web-engine new: a project of its own from one of the starters, with the files it loads, that runs after npm install.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError } from './cli.mjs';

// the engine as a file on its own site (tools/agent/pack.mjs): a few MB, one address per version
const SITE = 'https://brandeispatrick.github.io/web-engine';
const root = fileURLToPath(new URL('../../', import.meta.url));
const SETS = (ids) => ['nyc/textures/manifest.json', ...ids.map((s) => `nyc/textures/${s}`), 'nyc/CREDITS.md'];
const PARK = ['nyc/plants/sheet.webp', 'park']; // trees and tall grass; timber, stones, a lamp, a bench, gravel
export const TEMPLATES = {
  web: { from: 'starter-web', what: 'a web page with a product you can turn and a scene that loads on demand', files: [...SETS(['asphalt_02']), ...PARK, 'vehicles/CREDITS.md', 'vehicles/crossover'], start: 'index.html (the page), car.js and road.js (the scenes)' },
  drive: { from: 'starter-drive', what: 'a car on a country road: chase camera, sound, touch, pause', files: [...SETS(['asphalt_02', 'leafy_grass']), ...PARK, 'vehicles/CREDITS.md', 'vehicles/crossover'], start: 'main.js: every block says what a game would change' },
  walk: { from: 'starter-walk', what: 'a person walking in a park at dusk: animation, camera, footsteps', files: [...SETS(['leafy_grass']), ...PARK, 'avatars'], start: 'main.js: every block says what a game would change' },
};
const GUIDE = (name, t, T) => `# ${name}

Made with \`@vibe/engine\` (three.js, WebGL2, plain ES modules) from the \`${t}\` template: ${T.what}.

- Start with ${T.start}.
- \`npm run dev\` runs it. \`npm test\` opens it in a real browser and checks it (add \`-- --only=loads,plays\` for part of it).
${t === 'web' ? '' : `- See what the game does: \`npx web-engine play ${t === 'drive' ? 'drive:2 drive+left:1' : 'walk:2 jump:0.5'}\` prints the state after each move and saves a picture.
  Keep \`state\`, \`keys\` and \`reset\` in the \`createBenchHarness\` call at the end of main.js up to date: the checks read them.
- The checks press each key; they do not know whether the game can be won. Write a \`pilot.mjs\` that plays it (\`npx web-engine docs pilot\`) and \`npm test\` runs that too.
  \`npx web-engine play --phone GAS:2\` puts a finger on the on-screen buttons.
`}- Look a task up instead of guessing: \`npx web-engine docs "car sounds"\`. Every command takes \`--json\`.
  The whole guide, with conventions and traps: \`node_modules/@vibe/engine/AGENTS.md\`.
- Metres, seconds, radians, Y up. Heading 0 faces -Z, positive turns left. Model files (GLB) usually face +Z: turn them by Math.PI.
- Move things in \`fixedUpdate\` (120 a second) or \`update\` (once a frame), never in a loop of your own.
- Name a file in code with \`new URL('./photo.webp', import.meta.url).href\`, or put it in \`public/\`: \`npm run build\` leaves out what it cannot find. \`npm test\` checks the built site too.
- After a change: \`npm test\`, and look at the pictures in \`engine-test/\`.
`;

export async function run({ args, flags }) {
  const t = flags.template ?? 'drive', T = Object.hasOwn(TEMPLATES, t) ? TEMPLATES[t] : null;
  if (!args.length) throw new CliError('BAD_ARGUMENTS', 'where? the folder is missing', 'web-engine new my-game --template=drive');
  if (!T) throw new CliError('BAD_ARGUMENTS', `there is no template '${t}'`, `--template takes: ${Object.keys(TEMPLATES).join(', ')}`);
  const dir = path.resolve(args[0]), name = path.basename(dir).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+/, '') || 'my-game';
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new CliError('EXISTS', `${dir} is not empty`, 'choose another folder: nothing is overwritten');
  const src = path.join(root, 'samples', T.from), missing = T.files.find((f) => !fs.existsSync(path.join(root, 'samples/public', f)));
  if (missing) throw new CliError('NOT_FOUND', `the package has no samples/public/${missing}`, 'install the engine again');
  fs.cpSync(src, dir, { recursive: true });
  const title = name.replace(/[._-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  for (const f of fs.readdirSync(dir).filter((x) => /\.(html|js)$/.test(x))) { // its own name, and nothing only the demo site or the docs need
    const file = path.join(dir, f), s = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, s.split('\n').filter((l) => !/of the demo site: take it out|\/\/ #(end)?region howto:|`\/\/ #region howto:` markers/.test(l)).join('\n')
      .replace(/^\/\/ Starter: (.)/, (_, c) => `// ${c.toUpperCase()}`).replace(/ Copy this folder to start( one| a game)?:/, ' What it starts with:').replace(/ Copy this folder to start a product page, a landing page or a\n\/\/ portfolio:/, ' For a product page, a landing page or a portfolio:')
      .replaceAll(T.from, name).replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`).replace(/(new GameShell\(\{ title: ')[^']*'/, (_, a) => `${a}${title}'`));
  }
  for (const f of T.files) fs.cpSync(path.join(root, 'samples/public', f), path.join(dir, 'public', f), { recursive: true });
  const engine = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const write = (f, s) => fs.writeFileSync(path.join(dir, f), s);
  write('package.json', `${JSON.stringify({
    name, private: true, version: '0.1.0', type: 'module',
    scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview', test: 'web-engine test' },
    dependencies: { '@vibe/engine': typeof flags.engine === 'string' ? flags.engine : `${SITE}/engine-${engine.version}.tgz`, three: engine.devDependencies.three },
    devDependencies: { playwright: engine.devDependencies.playwright, vite: engine.devDependencies.vite },
  }, null, 2)}\n`);
  write('AGENTS.md', GUIDE(name, t, T)); write('CLAUDE.md', '@AGENTS.md\n');
  write('.gitignore', 'node_modules/\ndist/\nengine-test/\nengine-play/\n');
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length, next = [`cd ${args[0]}`, 'npm install', 'npm run dev'];
  return { data: { folder: dir, template: t, files, next }, text: `${dir}: ${T.what}\nnext:\n  ${next.join('\n  ')}\nthen change ${T.start}` };
}
