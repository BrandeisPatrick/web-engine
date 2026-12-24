// Where the drive begins: "Start at" on the start and pause cards, one of the map's named places (area.json `starts`,
// shown on the full map, M) or the city's own, 7th Avenue above Times Square. Picked on the start card the car waits
// there; picked in a pause it goes there. ?start=<name> (dumbo, long-island-city) wins over the saved pick; a bench
// page keeps the city's own.
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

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

/** Add the choice to the shell's cards and put the car at the saved or asked-for place (called once the car exists). */
export function startPlaces(game) {
  const { world, shell, params } = game, places = new Map(world.starts.map((s) => [slug(s.name), s]));
  if (params.has('bench') || places.size < 2) return;
  const first = [...places.keys()][0]; // the first is the city's own start (dress.js nycStart)
  const go = (id) => {
    const s = places.get(id);
    if (id === first || !s) game.placeCar(game.start.x, game.start.z, game.start.h); else game.placeCar(s.p[0], s.p[1], s.h);
    game.rig.snap();
    hurry(world.streamer);
  };
  shell.addSelect('start', 'Start at', [...places].map(([id, s]) => [id, s.name]), { start: true });
  const asked = params.get('start');
  if (places.has(asked)) go(asked); else if (shell.settings.get('start') !== first) go(shell.settings.get('start'));
  let follow = false; // (settings.on calls at once with the saved value)
  shell.settings.on('start', (id) => { if (follow) go(id); });
  follow = true;
}
