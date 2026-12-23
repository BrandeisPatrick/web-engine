// The nine house types that give each side of town its own streets. Every
// form has a plan() (door, floor, garage, for the planting mask as well) and a
// draw() that writes the shell to the low tile and the trim to the near level.
import { REGIONAL, floors } from './layout.js';
import { ells } from './ells.js';
import { chart, pick } from './palettes.js';
import { shotgun, queenAnne, folkCottage } from './cottages.js';
import { splitLevel, suburban, estate } from './suburbs.js';
import { modern, rowHouses, fourplex } from './infill.js';

const forms = [shotgun, queenAnne, folkCottage, splitLevel, suburban, estate, modern, rowHouses, fourplex];

export const regionalPlan = m => forms[m.form - REGIONAL].plan(m);

export function regional(m, b, g, light, form = forms[m.form - REGIONAL], p = form.plan(m)) {
  const T = chart(m),
    s = m.seed;
  const c = {
    boards: pick(T.boards, s >>> 4),
    red: pick(T.brick, s >>> 17),
    scales: pick(T.scales, s >>> 9),
    roof: pick(T.roof, s >>> 8),
    shut: pick(T.shut, s >>> 13),
    leaf: pick(T.leaf, s >>> 20),
    trim: pick(T.trim, s >>> 8),
  };
  c.gable = c.boards;
  const h = { b, g, m, c, light, steep: T.steep };
  form.draw(h, p);
  // skin: the wall the wings of a real house carry on, where it is not the boards.
  if (m.wings) ells(h, p, floors(m), form.skin?.(m, c) || c.boards);
}
