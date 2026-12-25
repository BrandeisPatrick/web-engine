// The garbage of a load collected behind the loading screen instead of in play.
//
// A city's load leaves gigabytes of dead arrays, and V8 clears them when its heap comes near its limit: minutes into the
// drive, in the middle of a frame (Atlanta on the desktop tier: 2.4 GB, a frame of 250 ms). A page cannot ask for a
// collection, but it can bring the limit nearer: arrays of doubles made and dropped until V8 has run one. That it ran
// is told by a FinalizationRegistry holding a dead object as old as the load: a new one goes with the first young
// collection, which leaves the old garbage where it is (a WeakRef would not do: asking it keeps its object alive).
const CHUNK = 4e6; // doubles: 32 MB
let probe = {}; // made with the module, before the load: old when clearGarbage drops it
const pause = () => new Promise((r) => setTimeout(r, 8)); // (V8 marks beside the page's tasks, and the registry calls back in one)

/**
 * Make and drop arrays until the browser has collected its old garbage, at most `max` MB of them (half a second for
 * Atlanta; Chicago took 770 to 1,600 MB on a 16 GB MacBook Air, so 1,024 was too few). For a big load on a desktop, once, under the loading screen. Nothing happens without FinalizationRegistry.
 * @param {{ max?: number, make?: (n: number) => any, wait?: () => Promise<void> }} [o]  make, wait: for a test
 * @returns {Promise<{ done: boolean, mb: number }>}  done: a full collection ran; mb: what it took
 */
export async function clearGarbage({ max = 2560, make = (n) => new Array(n).fill(0.5), wait = pause } = {}) {
  if (typeof FinalizationRegistry === 'undefined') return { done: false, mb: 0 };
  const keep = [], each = CHUNK * 8 / 1e6;
  let mb = 0, done = false;
  const registry = new FinalizationRegistry(() => { done = true; });
  registry.register(probe || {}, 0, keep);
  probe = null;
  while (!done && mb + each <= max) {
    await wait();
    keep.push(make(CHUNK)); if (keep.length > 4) keep.shift(); // (a few held, or the young collections take each at once)
    mb += each;
    await wait();
  }
  registry.unregister(keep); // (used last: one nothing uses any more would go with the garbage and never call)
  return { done, mb };
}
