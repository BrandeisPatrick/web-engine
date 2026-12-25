// Publish the built samples (dist/, built with `npm run build:pages`, base /web-engine/) to GitHub Pages: the contents
// of dist/ are committed on top of the `gh-pages` branch of this repository and pushed (a plain push, never a force
// push: each deploy is one more commit on gh-pages; the first deploy creates the branch). GitHub serves that branch.
// Run: npm run deploy    → https://<owner>.github.io/<repo>/ (samples index), .../nyc-night/, .../miami-drive/, ...
// Folders published on their own (KEEP: the public Atlanta game's address and the four-cities preview) stay as they are.
// Optional argument: another build folder to publish instead of dist/. --dry: everything but the push, with what changes.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const KEEP = ['atlanta-full', 'four-cities'];
const args = process.argv.slice(2), dry = args.includes('--dry'), folder = args.find((a) => !a.startsWith('--'));
const dist = folder ? `${folder.replace(/\/$/, '')}/` : fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(dist + 'index.html')) { console.error('dist/index.html missing: run `npm run build:pages` first'); process.exit(1); }
const sh = (cmd) => execSync(cmd, { stdio: 'inherit', cwd: dist });
const remote = execSync('git remote get-url origin', { encoding: 'utf8', cwd: root }).trim();
const repo = (remote.match(/github\.com[:/]([^/]+\/[^/.]+)/) || [])[1];
if (!repo) { console.error(`origin is not a GitHub repository: ${remote}`); process.exit(1); }

writeFileSync(dist + '.nojekyll', '');            // serve every file as-is (no Jekyll pass)
rmSync(dist + '.git', { recursive: true, force: true });
sh('git init -q -b gh-pages');
// stack this deploy on the published branch when it exists, so the push fast-forwards
let hasRemote = false;
try { execSync(`git fetch -q --depth 1 ${remote} gh-pages`, { stdio: 'ignore', cwd: dist }); hasRemote = true; } catch { /* first deploy */ }
if (hasRemote) {
  sh('git reset -q FETCH_HEAD'); // the published files into the index, so what KEEP leaves out of the add stays published
  // engine-<version>.tgz never changes once it is out (projects lock its checksum): the published one replaces this
  // build's of the same version. To publish a changed engine, raise the version in package.json.
  const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const out = execSync('git ls-tree --name-only FETCH_HEAD', { encoding: 'utf8', cwd: dist }).split('\n').filter((f) => /^engine-[\w.-]+\.tgz$/.test(f));
  for (const f of out) sh(`git checkout -q FETCH_HEAD -- ${f}`);
  if (out.includes(`engine-${version}.tgz`)) { copyFileSync(`${dist}engine-${version}.tgz`, `${dist}engine.tgz`); console.log(`engine ${version} is already published and stays as it is`); }
}
sh(`git add -A -- . ${KEEP.map((d) => `":(exclude)${d}"`).join(' ')}`);
if (hasRemote) {
  const folders = (rev) => execSync(`git ls-tree -r --name-only ${rev}`, { encoding: 'utf8', cwd: dist, maxBuffer: 1 << 26 }).split('\n').filter(Boolean).reduce((n, f) => { const k = f.split('/')[0]; n[k] = (n[k] || 0) + 1; return n; }, {});
  const was = folders('FETCH_HEAD'), now = folders(execSync('git write-tree', { encoding: 'utf8', cwd: dist }).trim());
  for (const k of Object.keys({ ...was, ...now }).sort()) console.log(`${k}: ${was[k] || 0} files -> ${now[k] || 0}${KEEP.includes(k) ? ' (kept)' : ''}`);
  for (const k of KEEP) if (was[k] !== now[k]) { console.error(`${k}/ would change: not deployed`); process.exit(1); }
}
if (dry) { rmSync(dist + '.git', { recursive: true, force: true }); process.exit(0); }
sh(`git -c user.name=deploy -c user.email=deploy@local commit -q -m "Deploy ${new Date().toISOString().slice(0, 16)}"`);
sh(`git push ${remote} gh-pages:gh-pages`);
rmSync(dist + '.git', { recursive: true, force: true });
try {
  execSync(`gh api -X POST repos/${repo}/pages -f build_type=legacy -f "source[branch]=gh-pages" -f "source[path]=/"`, { stdio: 'ignore' });
} catch { /* already configured */ }
const [owner, name] = repo.split('/');
console.log(`Deployed to https://${owner.toLowerCase()}.github.io/${name}/  (samples index: the demos and the starters)`);
