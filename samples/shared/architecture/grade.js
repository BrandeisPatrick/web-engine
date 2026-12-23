// How a house stands on Atlanta's hills. The engine lifts a building to the lowest ground along its outline, so no wall
// ends over a falling street; a front door at that height is under the lawn on every second lot. A house keeps a level
// of its own instead: the ground at its front steps, or higher where the lot climbs behind it, with more steps then.
import { clamp } from './layout.js';

const flat = { lift: 0, at: () => 0 };

/** { lift: the house's grade over footprint.base, at(u, v): the ground over that grade, u and v in the lot's frame }. */
export function grade({ footprint, groundAt, offset }, m, door = 0) {
  if (!groundAt || !footprint) return flat;
  const { x, z, nx, nz, w, d, setback } = m,
    X = x - offset.x,
    Z = z - offset.z;
  const ground = (u, v) => groundAt(X + u * nz + v * nx, Z - u * nx + v * nz);
  const foot = ground(door, d / 2 + 0.5);
  let top = foot;
  for (const [u, v] of [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [0, -1], [1, -1]]) top = Math.max(top, ground((u * w) / 2, (v * d) / 2));
  const room = clamp((setback - 1.7) * 0.5, 0, 1.4);
  const y = Math.max(footprint.base, clamp(top - 0.45, foot, foot + room));
  return { lift: y - footprint.base, at: (u, v) => ground(u, v) - y };
}
