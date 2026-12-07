// How much the team did: per agent transcript (agent-*.jsonl, as Claude Code writes a session's subagents), its model,
// tool calls, output tokens, active minutes (gaps under 10 minutes between records, summed) and the first line of its
// brief; then the totals and the totals per model. The figures of the build story's team table came from this.
//   node tools/team/agent-usage.mjs <folder holding agent-*.jsonl>
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.log('usage: node tools/team/agent-usage.mjs <folder holding agent-*.jsonl>'); process.exit(1); }
const files = fs.readdirSync(dir).filter((f) => /^agent-.*\.jsonl$/.test(f)).map((f) => path.join(dir, f)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs);
const rows = files.map((f) => {
  let model = null, tools = 0, out = 0, first = null, active = 0, prev = null;
  const seen = new Set();
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    let d; try { d = JSON.parse(line); } catch { continue; }
    const m = d.message || {}, t = Date.parse(d.timestamp);
    if (t) { if (prev !== null && t >= prev && t - prev < 600000) active += t - prev; prev = t; }
    if (m.role === 'user' && first === null) first = (Array.isArray(m.content) ? m.content.map((x) => x.text || '').join(' ') : m.content || '').slice(0, 90).replace(/\n/g, ' ');
    if (m.role === 'assistant') {
      model = m.model || model;
      if (m.id && !seen.has(m.id)) { seen.add(m.id); out += (m.usage && m.usage.output_tokens) || 0; }
      for (const c of Array.isArray(m.content) ? m.content : []) if (c.type === 'tool_use') tools++;
    }
  }
  return { id: path.basename(f).slice(6, -6), model, tools, out, min: Math.round(active / 60000), first };
});
for (const r of rows) console.log(`${r.id} | ${r.model} | ${r.tools} tools | ${r.out.toLocaleString('en')} out | ${r.min} min | ${r.first}`);
const sum = (l, k) => l.reduce((s, r) => s + r[k], 0);
console.log(`TOTAL ${rows.length} agents, ${sum(rows, 'tools')} tool calls, ${sum(rows, 'out').toLocaleString('en')} output tokens`);
for (const m of new Set(rows.map((r) => r.model))) { const l = rows.filter((r) => r.model === m); console.log(`  ${m}: ${l.length} agents, ${sum(l, 'tools')} tool calls, ${sum(l, 'out').toLocaleString('en')} output tokens`); }
