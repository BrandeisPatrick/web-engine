// Measure the original ways before MapWorld joins them and moves them to its own origin.
const ROAD = 'Stone Mountain Park Loop';
const SCENES = ['candy', 'ice', 'peach', 'forest', 'aurora'];
const length = ([x, z], [a, b]) => Math.hypot(a - x, b - z);

export function showRoute(roads) {
  let path, longest = 0;
  for (const { n, p } of roads) {
    if (n !== ROAD) continue;
    const metres = p.reduce((d, pt, i) => i ? d + length(p[i - 1], pt) : d, 0);
    if (metres > longest) { longest = metres; path = p; }
  }
  if (longest < 870) throw new Error('Missing Stone Mountain light show road');
  function at(distance) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [a, b] = path[i], d = length(path[i - 1], path[i]);
      if (d > 0 && distance <= d) {
        const ux = (a - x) / d, uz = (b - z) / d;
        return { x: x + ux * distance, z: z + uz * distance, ux, uz };
      }
      distance -= d;
    }
  }
  const arches = Array.from({ length: 27 }, (_, i) => ({
    ...at(280 + 590 * i / 26), index: i,
    scene: i === 0 ? 'gate' : i === 26 ? 'finale' : SCENES[Math.floor((i - 1) / 5)],
  }));
  const p = at(243);
  return { arches, start: { x: p.x - 1.65 * p.uz, z: p.z + 1.65 * p.ux, h: Math.atan2(-p.ux, -p.uz) } };
}

// Signed distance to the arch plane. Re-arm only after leaving the arch, so stopping
// under a bulb or rolling back a few centimetres cannot ring it repeatedly.
export function crossings(arches, ring) {
  let lastX, lastZ;
  const latched = new Set();
  return ({ x, z }) => {
    const moved = Math.hypot(x - lastX, z - lastZ);
    if (!(moved < 16)) latched.clear(); // initial frame, reset or map jump
    for (const a of arches) {
      const dx = x - a.x, dz = z - a.z;
      const d = dx * a.ux + dz * a.uz;
      if (Math.abs(d) > 4) latched.delete(a);
      if (!(moved < 16) || Math.abs(d) > moved || latched.has(a)) continue;
      const prev = (lastX - a.x) * a.ux + (lastZ - a.z) * a.uz;
      if ((prev < 0 && d >= 0) || (prev > 0 && d <= 0)) {
        const t = d / (d - prev);
        const side = (dz + (lastZ - z) * t) * a.ux - (dx + (lastX - x) * t) * a.uz;
        if (Math.abs(side) < 7.6) { ring(a); latched.add(a); }
      }
    }
    lastX = x; lastZ = z;
  };
}
