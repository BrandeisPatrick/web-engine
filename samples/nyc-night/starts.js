// Where the drive begins: "Start at" on the start and pause cards, one of the map's named places (area.json `starts`;
// the full map, M, has them as destinations: shared/travel/) or the city's own, 7th Avenue above Times Square. The pick is
// saved and the next load begins there; picked on the start card the car waits there, in a pause it goes there.
// ?start=<place> (dumbo, long-island-city) wins over the saved pick; a bench page keeps the city's own.
const slug = (s) => s.id || s.name.toLowerCase().replaceAll(' ', '-');
/** The first of area.json's starts, the city's own (dress.js nycStart). */
export const HOME = 'times-square';

/** Before the map loads: the saved place as ?start=, so the city is built round it (a phone loads only that area). */
export function savedStart({ params, shell }) {
  shell.settings.define('start', HOME);
  const s = shell.settings.get('start');
  if (!params.has('bench') && !params.has('start') && s !== HOME) params.set('start', s);
}

/** After a jump the buildings round the new place are built with more of each frame, until the queue is empty (behind the card). */
function hurry(S) {
  if (!S) return;
  const was = S.usual ||= { budgetMs: S.budgetMs, maxConcurrent: S.maxConcurrent };
  S.budgetMs = 14; S.maxConcurrent = 6;
  clearInterval(S.hurried);
  let calm = 0;
  S.hurried = setInterval(() => {
    calm = S.stats.pending || S.stats.building ? 0 : calm + 1;
    if (calm > 3) { clearInterval(S.hurried); Object.assign(S, was); }
  }, 250);
}

/** Add the choice to the shell's cards (called once the car exists). */
export function startPlaces(game) {
  const { world, shell, params } = game, places = new Map(world.starts.map((s) => [slug(s), s]));
  if (params.has('bench') || places.size < 2) return;
  const asked = params.get('start');
  if (places.has(asked)) shell.settings.set('start', asked);
  shell.addSelect('start', 'Start at', [...places].map(([id, s]) => [id, s.name]), { start: true });
  let follow = false; // (settings.on calls at once with the saved value)
  shell.settings.on('start', (id) => {
    const s = places.get(id);
    if (!follow || !s || (game.area && game.area.jump(s))) return; // (out of a phone's area: the next one loads)
    if (id === HOME && !game.picked) game.placeCar(game.start.x, game.start.z, game.start.h); else game.placeCar(s.p[0], s.p[1], s.h);
    game.rig.snap();
    hurry(world.streamer);
  });
  follow = true;
}
