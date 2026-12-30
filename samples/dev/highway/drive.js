// A light road simulation in highway coordinates. Metres along the divided
// highway and metres right of the centre lane. The steering assist follows
// bends, keeps a gap and settles into the nearest lane when you let go.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lane = 3.8;
export function carriageway(seed) {
  function centre(s) {
    const a = s / 370 + seed, b = s / 163, c = s / 211 + seed;
    return {
      x: 72 * Math.sin(a) + 19 * Math.sin(b),
      y: 5 * Math.sin(c) + 1.1 * Math.sin(2.6 * c),
      h: -Math.atan(72 / 370 * Math.cos(a) + 19 / 163 * Math.cos(b)),
      grade: Math.atan((5 * Math.cos(c) + 2.86 * Math.cos(2.6 * c)) / 211),
    };
  }
  return (s, side = 0, up = 0) => {
    const { x, y, h, grade } = centre(s);
    return { x: x + side * Math.cos(h), y: y + up, z: -s - side * Math.sin(h), h, grade };
  };
}

export function journey(trip, resume) {
  // A new canvas can take over the whole simulation after a graphics
  // reset. Preserve the cars queued in each lane as well as our position.
  const state = resume ?? { s: 0, x: 0, lateral: 0, speed: 24, cruise: true, braking: false, traffic: [],
    ready: false, exit: Infinity, elapsed: 0, waiting: false, finished: false };
  const { traffic } = state;
  if (!resume) {
    for (let i = 0; i < 16; i++) traffic.push({ s: 54 + 53 * i, x: i % 2 ? -lane : lane, speed: i % 2 ? 33 : 22, opposing: false });
    for (let i = 0; i < 12; i++) traffic.push({ s: 44 + 69 * i, x: -18 + (i % 3 - 1) * lane, speed: -31 + (i % 3) * 3, opposing: true });
  }
  const forward = traffic.filter(v => !v.opposing);
  const chooseExit = () => {
    if (state.ready) state.exit = Math.max(trip.length, state.s + 220);
  };
  return {
    state,
    ready() { state.ready = true; chooseExit(); },
    unavailable() {
      // A warm destination may lose its graphics context while we are
      // still on the road, even during the fade inside the tunnel.
      state.ready = state.exiting = state.finished = false;
      state.exit = Infinity;
      state.waiting = state.s >= trip.length;
    },
    skip() {
      if (!state.ready) return;
      // The explicit exit works even with cruise off or the brake held.
      state.exit = Math.min(state.exit, state.s + Math.min(85, state.speed * 2.5));
      state.exiting = true;
    },
    step(dt, input) {
      if (state.finished) return;
      // Short fixed substeps keep a backgrounded tab or a slow frame from
      // tunnelling through the vehicle ahead.
      for (let t = Math.min(dt, .25); t > 0; t -= 1 / 60) {
        const d = Math.min(t, 1 / 60);
        state.elapsed += d;
        let speed = input.gas ? 43 : state.cruise ? 28 : 0;
        if (input.brake) speed = 0;
        if (state.exiting) speed = state.speed;
        let acceleration = clamp((speed - state.speed) * .95,
          input.brake ? -10 : !state.cruise && !input.gas ? -1.6 : -6, 4.3);
        // Coasting applies mild engine braking. The gap assist may need
        // the service brakes even after the driver releases the throttle.
        for (const v of forward) {
          const gap = v.s - state.s;
          if (Math.abs(v.x - state.x) > 2.4 || gap < 0) continue;
          const following = Math.max(0, v.speed + (gap - 22) * .55);
          acceleration = Math.min(acceleration, Math.max(-7.5, (following - state.speed) * .95));
        }
        state.speed = Math.max(0, state.speed + d * acceleration);
        state.braking = acceleration < -2;
        const steering = +!!input.right - +!!input.left;
        const centre = clamp(Math.round(state.x / lane), -1, 1) * lane;
        const target = steering ? steering * 4 : (centre - state.x) * 2.8;
        state.lateral += (target * Math.min(1, state.speed / 8) - state.lateral) * Math.min(1, 6 * d);
        const x = clamp(state.x + state.lateral * d, -5.32, 5.32);
        // Leave braking room when merging, including for a car coming
        // from behind. The assist must still let us leave a busy lane.
        const blocked = forward.some(v => {
          if (Math.abs(v.x - x) >= 2.4 || Math.abs(v.x - state.x) < 2.4) return false;
          const gap = v.s - state.s, closing = Math.max(0, Math.sign(gap) * (state.speed - v.speed));
          return Math.abs(gap) < 12 + closing ** 2 / 10;
        });
        if (!blocked) state.x = x;
        else state.lateral = 0;
        // A queue can form when a player stops or slows in a lane. Keep
        // the following cars apart across both ends of the recycling ring.
        for (let i = 0; i < traffic.length; i++) {
          const v = traffic[i];
          const behind = state.s - v.s;
          let speed = v.speed;
          if (!v.opposing) {
            const lead = forward[(i + 2) % forward.length];
            const gap = (lead.s - v.s + 848) % 848;
            speed = Math.min(speed, Math.max(0, gap - 9));
            if (Math.abs(v.x - state.x) < 2.4 && behind >= 0 && behind < 45) {
              speed = Math.min(speed, Math.max(0, state.speed + (behind - 16) * .7));
            }
          }
          v.s += speed * d;
          if (behind > 40) v.s += v.opposing ? 828 : 848;
          if (behind < -820 && !v.opposing) v.s -= 848;
        }
        state.s += state.speed * d;
        state.waiting = !state.ready && state.s >= trip.length;
        state.finished = state.s >= state.exit;
      }
    },
  };
}
