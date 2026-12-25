// web-engine docs: the lines of the docs about one task, so nobody has to read a manual to make a car honk. Searches
// docs/API_BY_TASK.md (a row per task), docs/HOWTO.md (a section per recipe, its code copied from pages that run) and
// the traps in AGENTS.md.
import fs from 'node:fs';
import { CliError } from './cli.mjs';

const read = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const words = (s) => s.toLowerCase().match(/[a-z0-9]+/g)?.map((w) => w.replace(/(ing|es|s)$/, '')).filter((w) => w.length > 1 && !['the', 'and', 'for', 'with', 'how', 'to', 'an', 'in', 'of', 'on', 'do', 'my'].includes(w)) || [];

export function entries() {
  const out = [];
  let part = '';
  for (const l of read('docs/API_BY_TASK.md').split('\n')) {
    if (l.startsWith('## ')) part = l.slice(3);
    const c = /^\| (.+?) \| (.+?) \| (.+) \| (.+?) \|$/.exec(l);
    if (c && !/^-+$/.test(c[1]) && c[1] !== 'I want to...') out.push({ kind: 'task', part, title: c[1], import: c[2], call: c[3], example: c[4] });
  }
  for (const s of read('docs/HOWTO.md').split(/\n(?=## )/).slice(1)) out.push({ kind: 'recipe', title: s.slice(3, s.indexOf('\n')).trim(), text: s.slice(s.indexOf('\n') + 1).trim() });
  const traps = read('AGENTS.md').split(/\n## /).find((s) => s.startsWith('Known traps')) || '';
  for (const t of traps.split(/\n- /).slice(1)) out.push({ kind: 'trap', title: t.replace(/\s*\n\s+/g, ' ').trim() });
  return out;
}

export async function run({ args }) {
  const all = entries(), ask = words(args.join(' '));
  if (!args.length) {
    const tasks = all.filter((e) => e.kind !== 'trap').map((e) => e.title);
    return { data: { tasks }, text: `Tasks (web-engine docs "<words>" shows one):\n${tasks.map((t) => `  ${t}`).join('\n')}` };
  }
  const df = (w) => all.filter((e) => words(Object.values(e).join(' ')).includes(w)).length || 1;
  const weight = Object.fromEntries(ask.map((w) => [w, Math.log(1 + all.length / df(w))]));
  const hits = all.map((e) => {
    const title = words(e.title), body = words(Object.values(e).join(' '));
    return { e, score: ask.reduce((n, w) => n + weight[w] * (title.includes(w) ? 3 : body.includes(w) ? 1 : 0), 0) / (e.kind === 'trap' ? 2 : 1) };
  }).filter((h) => h.score > 0).sort((a, b) => b.score - a.score);
  if (!hits.length) throw new CliError('NOT_FOUND', `nothing about '${args.join(' ')}'`, 'web-engine docs   (lists every task)');
  const best = hits.filter((h) => h.score >= hits[0].score * 0.45), tasks = best.filter((h) => h.e.kind === 'task').slice(0, 3), recipe = best.filter((h) => h.e.kind === 'recipe').slice(0, 1), traps = best.filter((h) => h.e.kind === 'trap').slice(0, 2);
  const found = [...tasks, ...recipe, ...traps].map((h) => h.e);
  const text = found.map((e) => (e.kind === 'task' ? `# ${e.title}\nimport:  ${e.import}\ncall:    ${e.call}\nexample: ${e.example}` : e.kind === 'recipe' ? `# Recipe: ${e.title}\n${e.text}` : `# Trap\n${e.title}`)).join('\n\n');
  return { data: { found }, text };
}
