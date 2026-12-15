// The map pipeline's cache (docs/MAP_TOOLS.md). A stage's stamp, .cache/map/<city>/<stage>.json, holds its key (a hash
// of its version, its script with every local module the script imports, and its arguments: the manifest's options
// and paths) and the hash of each file it reads and writes as the last build left them. A stage is fresh while its
// key is the same and those files still hash the same; a build re-stamps every stage it found fresh or ran, so a stage
// that edits a file in place (edits, fit) is not made stale by the stages after it. Each tool run writes its report,
// .cache/map/<city>/reports/<tool>.json: { stage, city, ok, counts, issues: [{ t, at: [x, z] }], ms } (at: null when
// a finding names no place), the shape the map inspector's ?issues= reads.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { rel, root } from './cities.mjs';

const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const writeJson = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `${JSON.stringify(j, null, 1)}\n`); };

/** A file's hash, a folder's (its files' names and sizes), or null when it is missing. */
export function hashPath(p) {
  if (!fs.existsSync(p)) return null;
  if (!fs.statSync(p).isDirectory()) return sha(fs.readFileSync(p));
  return sha(fs.readdirSync(p, { recursive: true }).sort().map((f) => `${f}:${fs.statSync(path.join(p, f)).size}`).join('\n'));
}

const scripts = new Map();
/** A script's hash with every local module it imports, statically or by import('...'), however deep. */
export function scriptHash(file) {
  const start = path.resolve(root, file);
  if (scripts.has(start)) return scripts.get(start);
  const seen = new Set(), todo = [start];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f) || !fs.existsSync(f)) continue;
    seen.add(f);
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) todo.push(path.resolve(path.dirname(f), m[1]));
  }
  const h = sha([...seen].sort().map((f) => `${rel(f)}:${hashPath(f)}`).join('\n'));
  scripts.set(start, h);
  return h;
}

/** A stage's key: its version, its scripts (with their imports) and its arguments. */
export const stageKey = (v, scriptFiles, args) => sha(JSON.stringify([v, scriptFiles.map(scriptHash), args]));

export const stampFile = (city, id) => path.join(city.cache, `${id}.json`);
export const reportFile = (city, id) => path.join(city.cache, 'reports', `${id}.json`);

/**
 * Why a stage must run, or '' when it is fresh. `files` are its inputs and outputs (absolute paths); `dirty` holds the
 * files a stage before it in a dry run would write.
 */
export function staleReason(city, id, key, files, dirty = new Set()) {
  const s = readJson(stampFile(city, id));
  if (!s) return 'never built';
  if (s.key !== key) return 'its script, version or options changed';
  for (const f of files) {
    if (dirty.has(f)) return `${rel(f)} changes before it`;
    const h = hashPath(f);
    if (h === null) return `${rel(f)} is missing`;
    if (h !== s.files[rel(f)]) return `${rel(f)} changed`;
  }
  return '';
}

/** Stamp a stage with its key and its files as they are now. */
export function stamp(city, id, key, files) {
  writeJson(stampFile(city, id), { stage: id, key, files: Object.fromEntries(files.map((f) => [rel(f), hashPath(f)])), at: new Date().toISOString() });
}

/** Every "at x,z" in a line of a tool's output, each as an issue ({ t: its part of the line, at: [x, z] }). */
export function placesIn(line, extra = {}) {
  const out = [];
  for (const part of line.split('; ')) for (const m of part.matchAll(/\bat (-?\d+(?:\.\d+)?), ?(-?\d+(?:\.\d+)?)/g)) out.push({ t: part.trim(), at: [+m[1], +m[2]], ...extra });
  return out.length ? out : [{ t: line.trim(), at: null, ...extra }];
}

/** Write a tool's report for a city. */
export function writeReport(city, id, { ok, counts = {}, issues = [], ms }) {
  writeJson(reportFile(city, id), { stage: id, city: city.id, ok, counts, issues, ms });
}
