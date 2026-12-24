// The people of the street life's scenes (StreetLife.people(): workers, stall keepers, queues, a band, runners, a crowd at
// the barriers), drawn with the people kit the city's pedestrians use (game.people: city-people.js, world/People.js). It
// has a crowd of its own, one more draw a pass, so the pedestrians keep their number. A city without people, or an engine
// without the kit, has the scenes empty: lifePeople returns null.
//
//   const crew = lifePeople(game, life);   // null: none
//   per frame, after life.update: crew.update(dt)
import * as World from '@vibe/engine/world';

const MAX = 90, REACH = 115; // the nearest so many within so many metres
// what each pose plays: the kit's clips (People.js); two for a pose take turns from person to person
const CLIP = {
  standing: ['idle', 'folded'], digging: ['listen'], jackhammer: ['listen'], welding: ['listen'], kneeling: ['listen'], pointing: ['talk'], flagging: ['wait'], walking: ['idle'],
  queueing: ['wait', 'phone', 'idle'], browsing: ['listen', 'wait'], watching: ['listen', 'folded', 'phone'], cheering: ['talk', 'listen'], dancing: ['shuffle', 'talk'], phoning: ['phone'],
  sitting: ['sit'], drumming: ['sit'], leaning: ['listen'], filming: ['listen'], acting: ['talk'], singing: ['talk'], guitar: ['listen'], unloading: ['idle'], running: ['jog'], marching: ['walk'],
};
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** @param {any} game @param {any} life */
export function lifePeople(game, life) {
  const kit = game.people && game.people.kit, { PeopleCrowd, dressPerson } = /** @type {any} */ (World);
  if (!kit || kit.lite || !PeopleCrowd || !dressPerson) return null;
  const crowd = new PeopleCrowd(kit, { max: MAX, nearMax: 5 }), out = new Map(), cam = game.camera; // out: a place's id -> its person
  game.scene.add(crowd.mesh); crowd.mesh.name = 'life-people';
  let version = -1, t = 0, places = [];
  const appear = (q) => {
    const rnd = dice(hash(q.id)), hour = game.world.atmo ? game.world.atmo.hours : 14, clips = CLIP[q.pose] || CLIP.standing, sit = clips[0] === 'sit';
    const dress = () => dressPerson(rnd, { place: q.kind === 'runner' ? 'mild' : (game.people.placeAt && game.people.placeAt(q.x, q.z)) || game.people.place, hour, parts: kit.parts, worker: q.kind === 'worker', sit });
    let look = dress();
    for (let k = 0; k < 400 && q.kind === 'runner' && look.gait !== 'jog'; k++) look = dress(); // (nobody races in a coat)
    const p = crowd.add({ look, x: q.x, y: q.y, z: q.z, heading: q.yaw, clip: clips[Math.floor(rnd() * clips.length)] });
    if (!p) return;
    if (q.path && q.speed) { // along the path at their own distance beside it, over and over
      let L = 0; const S = q.path.slice(1).map((b, i) => { const a = q.path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); L += l; return [a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; }), [ax, az, dx, dz] = S[0];
      p.way = { S, L, at: (q.x - ax) * dx + (q.z - az) * dz, side: (q.z - az) * dx - (q.x - ax) * dz, y: q.y - life._ground(q.x, q.z) };
      p.rate = q.speed / (p.a.speed || q.speed);
    }
    out.set(q.id, p);
  };
  return {
    crowd,
    update(dt) {
      if ((t -= dt) <= 0 || version !== life.peopleVersion) { // who is near: looked at again twice a second
        t = 0.5; version = life.peopleVersion;
        const c = cam.position;
        places = life.people().filter((q) => q.kind !== 'child' && Math.hypot(q.x - c.x, q.z - c.z) < REACH).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)).slice(0, MAX);
        const want = new Set(places.map((q) => q.id));
        for (const [id, p] of out) if (!want.has(id)) { crowd.remove(p); out.delete(id); }
        for (const q of places) if (!out.has(q.id)) appear(q);
      }
      for (const p of out.values()) {
        const w = p.way; if (!w) continue;
        w.at = (((w.at + p.rate * p.a.speed * dt) % w.L) + w.L) % w.L;
        let s = w.at, k = 0; while (k < w.S.length - 1 && s > w.S[k][4]) s -= w.S[k++][4];
        const [ax, az, dx, dz] = w.S[k];
        p.x = ax + dx * s - dz * w.side; p.z = az + dz * s + dx * w.side; p.y = life._ground(p.x, p.z) + w.y; p.heading = Math.atan2(-dx, -dz);
        p.show = w.at > 1 && w.at < w.L - 2.5; // (out at the end, in again at the start)
      }
      crowd.update(dt, cam.position);
    },
  };
}
