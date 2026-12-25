// The engine as a file on the project's own site: dist/engine-<version>.tgz (never changed once published: projects
// lock its checksum) and dist/engine.tgz, the same file under a fixed name for `npx <site>/engine.tgz new my-game`.
// It is what `npm pack` makes, so a project downloads a few MB and not this repository's history. Part of
// `npm run build:pages`; tools/deploy-pages.mjs keeps every version already published.
//   node tools/agent/pack.mjs [folder]      (default: dist)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = path.resolve(process.argv[2] || path.join(root, 'dist'));
fs.mkdirSync(out, { recursive: true });
const said = execFileSync('npm', ['pack', '--json', '--pack-destination', out], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' });
const [p] = JSON.parse(said.slice(said.indexOf('[\n'))); // (the type build prints before it)
const file = path.join(out, `engine-${p.version}.tgz`);
fs.renameSync(path.join(out, p.filename.replace('@', '').replace('/', '-')), file);
fs.copyFileSync(file, path.join(out, 'engine.tgz'));
console.log(`${file}: ${(p.size / 1e6).toFixed(1)} MB, ${p.entryCount} files, ${(p.unpackedSize / 1e6).toFixed(1)} MB unpacked`);
