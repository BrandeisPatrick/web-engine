// The engine as a file on the project's own site: dist/engine-<version>.tgz (never changed once published: projects
// lock its checksum) and dist/engine.tgz, the same file under a fixed name for `npx <site>/engine.tgz new my-game`.
// It is what `npm pack` makes, so a project downloads a few MB and not this repository's history. Part of
// `npm run build:pages`; tools/deploy-pages.mjs keeps every version already published. In its guides a link to a file
// the package leaves out becomes that file's address on GitHub.
//   node tools/agent/pack.mjs [folder]      (default: dist)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = path.resolve(process.argv[2] || path.join(root, 'dist'));
fs.mkdirSync(out, { recursive: true });
const pack = (cwd, to, ...more) => {
  const said = execFileSync('npm', ['pack', '--json', '--pack-destination', to, ...more], { cwd, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' });
  const [p] = JSON.parse(said.slice(said.indexOf('[\n'))); // (the type build prints before it)
  return { ...p, file: path.join(to, p.filename.replace('@', '').replace('/', '-')) };
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-pack-'));
execFileSync('tar', ['xzf', pack(root, tmp).file, '-C', tmp]);
const inside = path.join(tmp, 'package'), REPO = 'https://github.com/BrandeisPatrick/web-engine/blob/main/';
for (const f of fs.readdirSync(inside, { recursive: true }).map(String).filter((x) => x.endsWith('.md'))) {
  const at = path.join(inside, f), s = fs.readFileSync(at, 'utf8');
  const own = s.replace(/\]\(([^)\s#]+)(#[^)\s]*)?\)/g, (all, to, part = '') => {
    if (/^[a-z]+:/.test(to)) return all;
    const abs = path.join(path.dirname(at), to), rel = path.relative(inside, abs).split(path.sep).join('/');
    return rel.startsWith('..') || fs.existsSync(abs) || !fs.existsSync(path.join(root, rel)) ? all : `](${REPO}${rel}${part})`;
  });
  if (own !== s) fs.writeFileSync(at, own);
}
const p = pack(inside, out, '--ignore-scripts'), file = path.join(out, `engine-${p.version}.tgz`);
fs.renameSync(p.file, file);
fs.rmSync(tmp, { recursive: true, force: true });
fs.copyFileSync(file, path.join(out, 'engine.tgz'));
console.log(`${file}: ${(p.size / 1e6).toFixed(1)} MB, ${p.entryCount} files, ${(p.unpackedSize / 1e6).toFixed(1)} MB unpacked`);
