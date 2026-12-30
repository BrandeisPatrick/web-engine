// A phone's area index has the main roads but can omit a ramp, a
// one-way couplet or the last street leading to a distant entrance. Add
// just those links to the overview graph. No geometry or traffic changes.
export function connect(roads, links, offset) {
  const key = p => p.length + ':' + p[0] + ':' + p.at(-1);
  const existing = new Set(roads.map(r => key(r.p)));
  for (const [c, n, o, b, l, path] of links) {
    const p = path.map(([x, z]) => [x - offset.x, z - offset.z]);
    if (!existing.has(key(p))) roads.push({ c, n, o, b, l, p });
  }
  return roads;
}
