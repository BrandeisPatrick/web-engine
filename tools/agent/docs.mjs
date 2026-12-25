// web-engine docs: the lines of the docs about one task, so nobody has to read a manual to make a car honk. Searches
// docs/API_BY_TASK.md (a row per task), docs/HOWTO.md (a section per recipe, its code copied from pages that run), the
// traps in AGENTS.md, the option tables in the source's own comments (every @typedef and constructor with options) and
// the paragraphs of ENGINE.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError } from './cli.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), REPO = 'https://github.com/BrandeisPatrick/web-engine/tree/main/';
const read = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
/** Words to compare, names taken apart too: 'StageOptions' -> stageoption, stage, option. */
const words = (s) => `${s} ${(s.match(/[a-z]+[A-Z]\w*|[A-Z][a-z]+[A-Z]\w*/g) || []).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2')}`.toLowerCase().match(/[a-z0-9]+/g)?.map((w) => w.replace(/(ing|es|s)$/, '')).filter((w) => w.length > 1 && !['the', 'and', 'for', 'with', 'how', 'to', 'an', 'in', 'of', 'on', 'do', 'my'].includes(w)) || [];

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
  for (const o of options()) out.push(o);
  for (const s of read('ENGINE.md').split(/\n(?=#{2,4} )/).slice(1)) { // a paragraph or a bullet at a time: some sections are pages long
    const title = s.slice(0, s.indexOf('\n')).replace(/^#+ /, '');
    for (const t of s.slice(s.indexOf('\n') + 1).split(/\n(?=- )|\n\n+/)) if (t.trim().length > 40 && !/^\|/.test(t.trim())) out.push({ kind: 'reference', title, text: t.trim() });
  }
  return out;
}

/** The options of everything that takes some, from the JSDoc in src/: { title: 'StageOptions', file, text }. */
function* options() {
  const src = fileURLToPath(new URL('../../src/', import.meta.url));
  for (const f of fs.readdirSync(src, { recursive: true }).map(String).filter((x) => x.endsWith('.js')).sort()) {
    const code = fs.readFileSync(path.join(src, f), 'utf8');
    for (const m of code.matchAll(/\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*(?:export )?(?:default )?(?:async )?(?:function\*? |class )?(\w+)?/g)) {
      const lines = m[1].split('\n').map((l) => l.replace(/^\s*\* ?/, '').trimEnd()), type = /@typedef \{[^}]*\} (\w+)/.exec(m[1])?.[1];
      const first = lines.findIndex((l) => (type ? /^@property/ : /^@param \{.*\} \[?\w+\.\w/).test(l));
      if (first < 0 || lines.filter((l) => /^@(property|param)/.test(l)).length < 3) continue;
      const own = /class (\w+)[^\n]*\{(?:(?!\nclass |\nexport class )[\s\S])*$/.exec(code.slice(0, m.index))?.[1];
      const title = type || (m[2] === 'constructor' ? own : m[2]);
      if (title) yield { kind: 'options', title, file: `src/${f.replaceAll('\\', '/')}`, text: lines.slice(first).join('\n').replace(/@(property|param) /g, '').trim() };
    }
  }
}

export async function run({ args }) {
  const all = entries(), ask = words(args.join(' '));
  if (!args.length) {
    const parts = {};
    for (const e of all) if (e.kind === 'task' || e.kind === 'recipe') (parts[e.part || 'Recipes'] ||= []).push(e.title);
    return { data: { tasks: Object.values(parts).flat(), parts }, text: `Tasks (web-engine docs "<words>" shows one; an option's or a class's name works too):\n${Object.entries(parts).map(([p, t]) => `\n${p}\n${t.map((x) => `  ${x}`).join('\n')}`).join('\n')}` };
  }
  const df = (w) => all.filter((e) => words(Object.values(e).join(' ')).includes(w)).length || 1;
  const weight = Object.fromEntries(ask.map((w) => [w, Math.log(1 + all.length / df(w))]));
  const hits = all.map((e) => {
    const title = words(e.title), body = words(Object.values(e).join(' '));
    return { e, score: ask.reduce((n, w) => n + weight[w] * (title.includes(w) ? 3 : body.includes(w) ? 1 : 0), 0) / ({ trap: 2, reference: 2.2, options: 1.2 }[e.kind] || 1) };
  }).filter((h) => h.score > 0).sort((a, b) => b.score - a.score);
  if (!hits.length) throw new CliError('NOT_FOUND', `nothing about '${args.join(' ')}'`, 'web-engine docs   (lists every task)');
  const best = hits.filter((h) => h.score >= hits[0].score * 0.45), tasks = best.filter((h) => h.e.kind === 'task').slice(0, 3), recipe = best.filter((h) => h.e.kind === 'recipe').slice(0, 1), traps = best.filter((h) => h.e.kind === 'trap').slice(0, 2);
  const table = best.filter((h) => h.e.kind === 'options').slice(0, 2), more = best.filter((h) => h.e.kind === 'reference').slice(0, recipe.length ? 1 : 3);
  const here = (s) => s.replace(/`((?:samples|test|docs|tools|src)\/[\w./-]+)`/g, (all, p) => (fs.existsSync(path.join(root, p)) ? all : `${REPO}${p.replace(/\/$/, '')}`)); // (the package leaves the demos out)
  const found = [...tasks, ...recipe, ...table, ...more, ...traps].map((h) => Object.fromEntries(Object.entries(h.e).map(([k, v]) => [k, typeof v === 'string' ? here(v) : v])));
  const text = found.map((e) => (e.kind === 'task' ? `# ${e.title}\nimport:  ${e.import}\ncall:    ${e.call}\nexample: ${e.example}` : e.kind === 'recipe' ? `# Recipe: ${e.title}\n${e.text}` : e.kind === 'options' ? `# Options: ${e.title} (${e.file})\n${e.text}` : e.kind === 'reference' ? `# ENGINE.md, ${e.title}\n${e.text}` : `# Trap\n${e.title}`)).join('\n\n');
  return { data: { found }, text };
}
