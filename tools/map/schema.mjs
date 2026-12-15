// The map toolchain's data contracts (docs/bigmaps/contracts.md): a small JSON-schema-like validator, no dependency.
// Schemas live in tools/map/schemas/<name>.schema.json; common.schema.json's definitions are shared by all.
//   import { validate, loadSchema } from './schema.mjs';
//   const errors = validate(JSON.parse(text), loadSchema('city'));   // [] when valid, else ['roads[123].w: expected number, got string', ...]
//   node tools/map/schema.mjs city samples/public/atlanta/map/city.json [more files]   (exit 1 on an error)
// Keywords: type ('object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null', or a list), enum, const,
// pattern, min, max (inclusive), minItems, maxItems, prefixItems (the first items, a tuple), items (the rest),
// properties, required, additionalProperties (false: an unknown field is an error; a schema: what any other field is),
// propertyNames, anyOf (one branch passes; the error is the nearest branch's), allOf, $ref ('#/definitions/x' in the
// schema or common, 'city#/properties/roads' in another schema). Other keys (title, writer, readers, ...) are notes.
// Versions: a schema's `v` is the version it describes. A file's own `v` (missing reads as 1) must be that or one
// before it (the loader reads N and N-1); `v` at a file's top is checked here, not listed in the schema's properties.
import fs from 'node:fs';
import { isMain } from '../cli.mjs';

const DIR = new URL('./schemas/', import.meta.url), cache = new Map();

/** The schema tools/map/schemas/<name>.schema.json, common's definitions merged into its own. */
export function loadSchema(name) {
  if (!cache.has(name)) {
    const read = (n) => JSON.parse(fs.readFileSync(new URL(`${n}.schema.json`, DIR), 'utf8'));
    const s = read(name);
    s.$id = name;
    s.definitions ={ ...(name === 'common' ? {} : read('common').definitions), ...s.definitions };
    cache.set(name, s);
  }
  return cache.get(name);
}

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const is = (v, t) => t === typeOf(v) || (t === 'integer' && Number.isInteger(v));
const join = (path, k) => (typeof k === 'number' ? `${path}[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? (path ? `${path}.${k}` : k) : `${path}[${JSON.stringify(k)}]`);
const refs = new Map();
/** A $ref -> [schema, the root its own refs resolve in]. */
function deref(ref, root) {
  const key = `${root.$id}|${ref}`;
  if (!refs.has(key)) {
    const [file, ptr = ''] = ref.split('#'), r = file ? loadSchema(file) : root;
    const s = ptr.split('/').slice(1).reduce((o, k) => o && o[k], r);
    if (!s) throw new Error(`schema ${root.$id}: no ${ref}`);
    refs.set(key, [s, r]);
  }
  return refs.get(key);
}

function check(v, s, path, root, errs) {
  if (s.$ref) [s, root] = deref(s.$ref, root);
  const bad = (msg) => { errs.push(`${path || '(top)'}: ${msg}`); };
  const n0 = errs.length, types = s.type && [].concat(s.type);
  if (types && !types.some((t) => is(v, t))) return bad(`expected ${types.join(' or ')}, got ${typeOf(v)}`);
  if (s.const !== undefined && v !== s.const) return bad(`expected ${JSON.stringify(s.const)}, got ${JSON.stringify(v)}`);
  if (s.enum && !s.enum.includes(v)) return bad(`expected one of ${s.enum.join(', ')}, got ${JSON.stringify(v)}`);
  if (s.pattern && typeof v === 'string' && !new RegExp(s.pattern).test(v)) bad(`${JSON.stringify(v)} does not match ${s.pattern}`);
  if (typeof v === 'number') { if (v < s.min) bad(`${v} is under ${s.min}`); if (v > s.max) bad(`${v} is over ${s.max}`); }
  if (Array.isArray(v)) {
    if (v.length < s.minItems) bad(`expected at least ${s.minItems} items, got ${v.length}`);
    if (v.length > s.maxItems) bad(`expected at most ${s.maxItems} items, got ${v.length}`);
    const pre = s.prefixItems || [];
    for (let i = 0; i < v.length && errs.length < 50; i++) { const t = i < pre.length ? pre[i] : s.items; if (t) check(v[i], t, join(path, i), root, errs); }
  } else if (v && typeof v === 'object') {
    for (const k of s.required || []) if (!(k in v)) errs.push(`${join(path, k)}: missing`);
    for (const [k, x] of Object.entries(v)) {
      if (errs.length >= 50) break;
      const t = (s.properties && s.properties[k]) || (path === '' && k === 'v' ? null : s.additionalProperties);
      if (s.propertyNames) check(k, s.propertyNames, `${join(path, k)} (name)`, root, errs);
      if (t === false) bad(`unknown field ${JSON.stringify(k)}`);
      else if (t && t !== true) check(x, t, join(path, k), root, errs);
    }
  }
  for (const b of s.allOf || []) check(v, b, path, root, errs);
  if (s.anyOf && errs.length === n0) {
    const tries = s.anyOf.map((b) => { const e = []; check(v, b, path, root, e); return { e, near: [].concat((b.$ref ? deref(b.$ref, root)[0] : b).type).some((t) => is(v, t)) }; });
    if (!tries.some((t) => !t.e.length)) errs.push(...tries.reduce((a, t) => (t.near > a.near || (t.near === a.near && t.e.length < a.e.length) ? t : a)).e);
  }
}

/** Errors of `data` against `schema` ([] when it holds), each naming the field's path; at most 50. */
export function validate(data, schema) {
  const errs = [];
  if (schema.v && typeOf(data) === 'object') {
    const v = data.v ?? 1;
    if (!Number.isInteger(v) || v < schema.v - 1 || v > schema.v) errs.push(`v: version ${JSON.stringify(v)} is not read (${schema.$id} reads ${schema.v > 1 ? `${schema.v - 1} and ` : ''}${schema.v})`);
  }
  check(data, schema, '', schema, errs);
  return errs;
}

if (isMain(import.meta.url)) {
  const [name, ...files] = process.argv.slice(2);
  if (!name || !files.length) { console.log('usage: node tools/map/schema.mjs <schema name> <file.json> [more files]   (schemas: tools/map/schemas/)'); process.exit(1); }
  let bad = 0;
  for (const f of files) {
    const errs = validate(JSON.parse(fs.readFileSync(f, 'utf8')), loadSchema(name));
    if (errs.length) bad++;
    console.log(`${errs.length ? 'FAIL' : 'ok  '}  ${f}${errs.length ? `\n  ${errs.join('\n  ')}` : ''}`);
  }
  process.exit(bad ? 1 : 0);
}
