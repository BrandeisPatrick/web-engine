// Install inside a Playwright page after the real start. Only VehicleInput is
// written. The car, bridge surfaces, traffic, street furniture and collisions
// all keep running. Render fewer frames when exercising a software GPU.
export function pilot({ every = 180, capture = false, profile = false, idleLimit = 2700 }) {
  const g = window.__sample.game, { engine, drives: run } = g, car = g.player.vc;
  const { line, active: d } = run;
  engine.stop();
  if (g.shell.state !== 'playing' || !d) throw new Error('Drive did not start');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fast = ['atl-skyline', 'mia-causeway', 'nyc-hudson', 'chi-lake'].includes(d.id);
  const cruise = fast ? 20 : d.id === 'atl-lightshow' ? 9.72 : 12;
  // Miami places two rows of cones along the initial heading. The road
  // centre can curve away before the last pair. Hold the gap until the
  // rear bumper is clear, then pick up the road again.
  const origin = line.at(0, d.laneAt(0)), gates = [0, 0];
  if (d.city?.id === 'miami') for (const { type, pose } of g.loose?.bodies || []) {
    if (type !== 'cone') continue;
    const x = pose.position.x - origin.x, z = pose.position.z - origin.z;
    const along = x * origin.ux + z * origin.uz, side = z * origin.ux - x * origin.uz;
    if (along > 0 && along < 110 && Math.abs(side) < 2) {
      const i = side > 0 ? 1 : 0;
      gates[i] = Math.max(gates[i], along);
    }
  }
  // Both permanent road furniture and sites streamed in near the car
  // can put drums in a through lane. Treat cones near the centre of a
  // narrow street as part of their work zone, passing on the open side.
  function avoid(props, at, shift, site) {
    for (const body of props.bodies) {
      const p = body.pose.position;
      if (Math.abs(p.x - car.position.x) > 70 || Math.abs(p.z - car.position.z) > 70) continue;
      const near = line.nearest(p, Math.max(0, at - 50), Math.min(line.length, at + 50));
      if (near.away > 6) continue;
      const base = line.at(near.s, d.laneAt(near.s));
      if (Math.abs(p.y - g.world.getGroundHeight(base.x, base.z)) > 2) continue;
      const offset = (p.z - base.z) * base.ux - (p.x - base.x) * base.uz;
      const room = car.spec.obb.half[0] + body.T.half[0] + (fast ? .8 : .55);
      if (Math.abs(offset) >= room) continue;
      let side = offset;
      if (site && !fast && Math.abs(offset) < .85) side = (site.z - base.z) * base.ux - (site.x - base.x) * base.uz;
      const t = clamp((50 - Math.abs(near.s - at)) / 35, 0, 1);
      const move = (side > 0 ? offset - room : offset + room) * t * t * (3 - 2 * t);
      if (Math.abs(move) > Math.abs(shift)) shift = move;
    }
    return shift;
  }
  function aim(at, left, right) {
    if (gates[0] && gates[1] && s < Math.max(...gates) + 3) {
      return { x: origin.x + at * origin.ux, z: origin.z + at * origin.uz };
    }
    let shift = 0;
    if (fast && g.loose) shift = avoid(g.loose, at, shift);
    if (g.life) for (const { site, loose } of g.life.live.values()) if (loose) shift = avoid(loose, at, shift, site);
    if (left > right) shift = (left + right) / 2;
    else shift = clamp(shift, left, right);
    return line.at(at, d.laneAt(at) + shift);
  }
  // At a turn the route can cross both carriageways. Read the signal
  // that the game draws, and stop before the nearer edge of its box.
  const lights = new Map();
  for (const bend of line.turns) {
    const p = line.at(bend.s - .01);
    for (const light of g.world.props?.signals || []) {
      const x = light.x - p.x, z = light.z - p.z;
      const side = axis => x * axis[1] - z * axis[0];
      if (!light.heads.length || Math.abs(side(light.a)) > light.ha || Math.abs(side(light.b)) > light.hb) continue;
      const dot = axis => Math.abs(p.ux * axis[0] + p.uz * axis[1]);
      const a = dot(light.a) >= dot(light.b), across = a ? light.b : light.a;
      const slope = p.ux * across[1] - p.uz * across[0];
      if (Math.abs(slope) < .5) continue;
      const edge = side(across) / slope - (a ? light.hb : light.ha) / Math.abs(slope);
      lights.set(bend, { light, green: a ? 0 : 3, stop: bend.s - .01 + edge - 6 });
      break;
    }
  }
  let waitingAtLight = 0;
  let s = 0, frames = 0, physicsSteps = 0, impact = 0, drawCalls = 0, triangles = 0, maxAway = 0, stuck = 0;
  const hits = [];
  // VehicleController clears impact at the start of every physics step.
  // Sample all four substeps, including contacts between rendered frames.
  const physics = car.step;
  car.step = function () {
    const result = physics.apply(this, arguments);
    physicsSteps++;
    if (car.impact > 3 && (!hits.length || frames + 1 - hits.at(-1).frame > 25)) {
      hits.push({ s: Math.round(s), impact: +car.impact.toFixed(2), frame: frames + 1 });
    }
    impact = Math.max(impact, car.impact);
    return result;
  };
  // LooseProps resolves cones and drums after the car's own collision
  // pass. Preserve the real impulse and count it separately.
  let propImpact = 0, propSteps = 0;
  const propSystems = [g.loose, g.life].filter(Boolean);
  for (const system of propSystems) {
    const couple = system.couple;
    system.couple = function (vehicle) {
      const hit = couple.call(this, vehicle);
      if (vehicle === car) {
        propSteps++;
        if (hit > propImpact) {
          propImpact = hit;
          hits.push({ s: Math.round(s), prop: this.hitType, impact: +hit.toFixed(2), frame: frames + 1 });
        }
      }
      return hit;
    };
  }
  const onInput = g.city.onInput;
  g.city.onInput = game => {
    onInput?.(game);
    const p = car.position, near = line.nearest(p, s - 15, s + 15);
    s = near.s;
    maxAway = Math.max(maxAway, near.away);
    const bend = line.turns.find(t => t.s > s - 12);
    const until = bend ? bend.s - s : Infinity;
    const ahead = clamp(5 + (until - 6) * .28, 5, fast ? 15 : 10);
    let speed = Math.min(cruise, Math.sqrt(16 + 6 * Math.max(0, until - 6)));
    const signal = lights.get(bend);
    if (signal && !signal.passed) {
      const gap = signal.stop - s, phase = signal.light.state;
      // Clear a crossing already entered, including a change to yellow
      // after the last point at which we can brake safely.
      if ((gap < 0 && phase === signal.green) || gap < -3 ||
          (phase === signal.green + 1 && car.speed > 2 && gap < car.speed ** 2 / 10)) signal.passed = true;
      else if (phase >= 0 && phase !== signal.green) {
        speed = Math.min(speed, Math.sqrt(6 * Math.max(0, gap - .5)));
        if (gap < 2 && car.speed < .6) waitingAtLight++;
      }
    }
    const turn = until > 8 && until < 40 ? line.at(bend.s + .01) : null;
    const fx = -Math.sin(car.heading), fz = -Math.cos(car.heading);
    let left = -2.5, right = 2.5;
    // Follow the nearest vehicle on the same deck. The traffic worker
    // publishes oriented slices, each with its own velocity.
    for (const v of g.world.traffic?.queryColliders(p.x, p.z, turn ? 90 : fast ? 82 : 58) || []) {
      if (v.minY > p.y + 2 || v.maxY < p.y - 1) continue;
      const x = (v.maxX + v.minX) / 2 - p.x, z = (v.maxZ + v.minZ) / 2 - p.z;
      const vx = v.vx || 0, vz = v.vz || 0;
      const front = x * fx + z * fz, side = z * fx - x * fz;
      const along = vx * fx + vz * fz, lateral = vz * fx - vx * fz;
      // The lane count changes on the Connector. Leave room for a car
      // overtaking on either side as the painted lanes shift under us.
      if (fast && front > -25 && front < 12 && along > Math.max(12, car.speed - 1) && Math.abs(lateral) < .3 * along) {
        const at = s + front, lane = line.at(at, d.laneAt(at));
        const offset = (p.z + z - lane.z) * lane.ux - (p.x + x - lane.x) * lane.uz;
        if (offset > 1 && offset < 5) right = Math.min(right, offset - 2.75);
        if (offset < -1 && offset > -5) left = Math.max(left, offset + 2.75);
      }
      // Cross traffic can enter a straight lane well before the next
      // turn. Compare the time this slice occupies our lane with the
      // time the car needs to cross the junction. Leave braking room.
      if (Math.abs(lateral) > Math.max(1, .6 * Math.abs(along))) {
        const time = -side / lateral, distance = front + time * along;
        // Axis-aligned vehicles have one box for their full length.
        // A bus takes longer to clear the lane than a sedan.
        const width = Math.abs(fz) * (v.maxX - v.minX) + Math.abs(fx) * (v.maxZ - v.minZ);
        const margin = .25 + (1.4 + width / 2) / Math.abs(lateral);
        const enter = (distance - 4) / Math.max(cruise, car.speed);
        const clear = (distance + 4) / Math.max(4, car.speed) + .45;
        if (distance > 0 && (until < 0 || distance <= until + 4) &&
            time + margin > Math.max(0, enter) && time - margin < Math.min(5, clear)) {
          speed = Math.min(speed, Math.sqrt(7 * Math.max(0, distance - 9)));
        }
      }
      // At a turn across a divided street the far carriageway is still
      // moving across our path. Wait before the junction if a vehicle
      // will reach the outgoing lane before we can clear the crossing.
      if (turn) {
        const across = vx * turn.uz - vz * turn.ux;
        if (Math.abs(across) > 1.5) {
          const a = p.x + x - turn.x, b = p.z + z - turn.z;
          const time = (b * turn.ux - a * turn.uz) / across;
          const dist = (a + time * vx) * turn.ux + (b + time * vz) * turn.uz;
          const clear = until / 7 + 1.6 + Math.max(0, dist) / 4;
          if (dist > -6 && dist < 25 && time > -.6 && time < clear) {
            speed = Math.min(speed, Math.sqrt(7 * Math.max(0, until - 12)));
          }
        }
      }
      if (front < 0 || Math.abs(side) > 2.24) continue;
      if (along < -1) continue;
      const room = Math.max(0, front - 7.5);
      speed = Math.min(speed, Math.max(0, along + (front - 10) * .65), Math.sqrt(along * along + 9 * room));
    }
    const target = aim(s + ahead, left, right), dx = target.x - p.x, dz = target.z - p.z;
    const side = dx * Math.cos(car.heading) - dz * Math.sin(car.heading);
    const steer = 2 * (car.spec.axleRear - car.spec.axleFront) * side / Math.max(1, dx * dx + dz * dz);
    g.input.steer = clamp(steer / Math.max(.17, car.steerLimit), -1, 1);
    g.input.throttle = clamp(.04 + (speed - car.speed) * .44, 0, .72);
    g.input.brake = clamp((car.speed - speed - .22) * .32, 0, 1);
    if (speed < .1) { g.input.throttle = 0; g.input.handbrake = true; } else g.input.handbrake = false;
  };
  const render = engine.renderFn, skip = () => {};
  // Optional breakdown of the same draws counted by WebGLRenderer.
  // Include shadow casters, which can dominate an open waterfront view.
  const byMaterial = new Map();
  if (profile) {
    const renderer = g.renderer, draw = renderer.renderBufferDirect;
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object) {
      const before = renderer.info.render.triangles;
      const result = draw.apply(this, arguments);
      const shadow = material.isMeshDepthMaterial || material.isMeshDistanceMaterial;
      const key = (shadow ? 'shadow ' : '') + (object.material?.name || object.name || object.parent?.name || material.type);
      byMaterial.set(key, (byMaterial.get(key) || 0) + renderer.info.render.triangles - before);
      return result;
    };
  }
  // Give the traffic worker and tile streamer a turn, including on frames
  // where the software renderer skips a draw.
  const channel = new MessageChannel();
  const yieldFrame = () => new Promise(resolve => { channel.port1.onmessage = resolve; channel.port2.postMessage(1); });
  // A capture can switch to single frames near a scene of interest
  // without restarting the pilot or changing the simulation step.
  window.driveStep = async (count = every) => {
    let picture;
    byMaterial.clear();
    for (let j = 0; j < count; j++) {
      const draw = j === count - 1 || stuck >= idleLimit || run.guide.finished;
      engine.renderFn = draw ? render : skip;
      engine.tick(1 / 30);
      frames++;
      if (!draw && frames % 3 === 0) await yieldFrame();
      stuck = Math.abs(car.speed) < .6 ? stuck + 1 : 0;
      if (draw) {
        const stats = g.renderer.info.render;
        drawCalls = Math.max(drawCalls, stats.calls);
        triangles = Math.max(triangles, stats.triangles);
        if (capture || stuck >= idleLimit) picture = g.renderer.domElement.toDataURL('image/webp', .90);
        break;
      }
    }
    const p = car.position;
    return { s: Math.round(s), progress: Math.round(run.guide.metres), speed: +car.speed.toFixed(1),
      x: Math.round(p.x + g.world.offset.x), z: Math.round(p.z + g.world.offset.z), y: +p.y.toFixed(2),
      calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles,
      ...(profile && { byMaterial: Object.fromEntries([...byMaterial].sort((a, b) => b[1] - a[1]).slice(0, 14)) }),
      drawCalls, triangles, impact, propImpact, propSteps, hits, maxAway, frames, physicsSteps, waitingAtLight, finished: run.guide.finished, stuck, picture };
  };
  return { car: g.player.def.id, lamps: run.lamps, models: run.models, area: run.box, length: Math.round(line.length), hour: g.world.atmo.hours, start: g.start,
    turnLights: line.turns.map(t => lights.get(t)?.light.heads.length || 0),
    propSystems: propSystems.length,
    offset: g.world.offset, tier: g.Q.tier, frame: [g.renderer.domElement.width, g.renderer.domElement.height] };
}
