// The invented names (docs/WORLD_STANDARD.md section 9): Atlanta's names.json passes the name check
// (tools/checks/names.mjs), the check catches a one-letter change, a swap of two neighbouring letters and, in a short
// name, a changed vowel of every denied name, and the deny list stays out of the game (nothing in src/ or samples/
// reads it).
// node test/names.mjs
import fs from 'node:fs';
import path from 'node:path';
import { checkNames, clashes, denyList, denyTargets } from '../tools/checks/names.mjs';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };

const targets = denyTargets(denyList());
const r = checkNames('atlanta', targets);
check('atlanta: names.json passes the name check', r.problems.length === 0, r.problems.slice(0, 5).join('; '));
check('atlanta: 60 to 80 brands of its own besides the van liveries, every place matched to map records',
  r.counts.own >= 60 && r.counts.own <= 80 && r.counts.records >= r.counts.places, `${r.counts.own} own brands, ${r.counts.places} places, ${r.counts.records} records`);

// variants of every denied name made here, so no real name is written in this file
const next = (c) => (c === 'z' ? 'b' : String.fromCharCode(c.charCodeAt(0) + (/[aeiou]/.test(String.fromCharCode(c.charCodeAt(0) + 1)) ? 2 : 1)));
const VOWELS = 'aeiou';
let made = 0;
const missed = [];
for (const t of targets) {
  const f = t.forms[0], m = f.length >> 1, variants = [];
  if (f.length >= 6) variants.push(f.slice(0, m) + next(f[m]) + f.slice(m + 1), f.slice(0, m - 1) + f[m] + f[m - 1] + f.slice(m + 1));
  else if (f.length >= 4) { const i = [...f].findIndex((c) => VOWELS.includes(c)); if (i >= 0) variants.push(f.slice(0, i) + VOWELS[(VOWELS.indexOf(f[i]) + 1) % 5] + f.slice(i + 1)); }
  for (const v of variants) { made++; if (v !== f && !clashes(v, targets).some((c) => c.entry === t.entry)) missed.push(v); }
}
check('every one-letter change, neighbour swap and (short names) vowel change of a denied name is caught', missed.length === 0 && made > 1000, `${made} variants, ${missed.length} missed`);

const shipped = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'public' && e.name !== 'node_modules') walk(p); } else if (/\.(m?js|json|html)$/.test(e.name) && fs.readFileSync(p, 'utf8').includes('deny-names')) shipped.push(p); } };
for (const d of ['src', 'samples']) walk(new URL(`../${d}/`, import.meta.url).pathname);
check('the deny list is read by no game file (src/, samples/)', shipped.length === 0, shipped.join(' '));
process.exit(failures ? 1 : 0);
