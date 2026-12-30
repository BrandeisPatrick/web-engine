import * as T from 'three';
import network from './network.json' with { type: 'json' };
import { road } from './road.js';
import { streetLights } from './lights.js';
import { instances, balloon, lantern, train, kite, ferry, sail } from './models.js';

const tau = Math.PI * 2;
const wrap = (v, n) => ((v % n) + n) % n;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// Open occasional views through the generated park planting on the west
// side of the avenue. Use the engine's keep callback so pits, trunks and
// colliders stay together. Leave the city side of the road intact.
export function riverViews(game, drive, vegetation) {
  // MapWorld passes the original map coordinates to vegetation.keep.
  const line = road(drive.points);
  return { ...vegetation, view: game.camera, keep(x, z) {
    if (vegetation?.keep && !vegetation.keep(x, z)) return false;
    const s = z - line.path[0][1];
    if (s < 0 || s > line.length + 40) return true;
    const west = line.at(s).x - x;
    if (west < 7 || west > 224) return true;
    // Alternate stands of trees with open lawns overlooking the boats.
    return (s - .72 * west + 375) % 370 < 115;
  } };
}

function balloons({ world, scene }, { line }) {
  const colours = [false, true].map(warm => instances(scene, 'Balloon', balloon(warm), 16));
  const heights = Array.from({ length: 30 }, (_, i) => {
    const p = line.at(i * 110);
    return world.net.gh(p.x, p.z) + 27 + (i * 17) % 51;
  });
  return (s, time) => {
    let n = 0;
    colours.forEach((group, k) => {
      n += group(place => {
        for (let i = k; i < heights.length; i += 2) {
          const u = i * 110 + 43;
          if (Math.min(Math.abs(u - s), line.length - Math.abs(u - s)) > 730) continue;
          const p = line.at(u, 51 * Math.sin(i * 7.3) + 27 * Math.cos(time * .04 + i));
          place(p, heights[i] + Math.sin(time * .15 + i * 3.7) * 3, .85 + .3 * Math.sin(67 * i), i + time * .08);
        }
      });
    });
    return n;
  };
}

function lanterns({ scene, world }, { line }) {
  const group = instances(scene, 'Silk lanterns', lantern(), 184);
  const lamps = [], wires = [];
  for (let s = 18; s < line.length; s += 25) {
    const c = line.at(s), ground = world.net.gh(c.x, c.z);
    const at = x => {
      const p = line.at(s, x);
      return [p.x, ground + 7.4 + .018 * x * x, p.z];
    };
    for (let x = -11; x < 11; x++) wires.push(...at(x), ...at(x + 1));
    for (let x = -8; x <= 8; x += 2) {
      const [a, y, z] = at(x);
      lamps.push({ x: a, y: y - .9, z, s, h: c.h, phase: x * .2 + s });
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
  scene.add(new T.LineSegments(geometry, new T.LineBasicMaterial({ color: 0x493029 })));
  return (s, time) => group(place => {
    for (const p of lamps) if (Math.abs(p.s - s) < 247) place(p, p.y, 1, p.h, Math.sin(p.phase + time * 1.65) * .08);
  });
}

// From underneath, the beams often hide the windows. Let the lamps on
// each car sweep the asphalt as it goes past. One draw, no extra lights.
function trainLight(scene) {
  const plane = new T.PlaneGeometry(11, 17).rotateX(-Math.PI / 2);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 street;
      void main(){
        street = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 street;
      void main(){
        vec2 p = abs(street);
        float end = 1. - smoothstep(.57, 1., p.y);
        float side = 1. - smoothstep(0., .64, abs(p.x - .32));
        gl_FragColor = vec4(vec3(.063, .037, .014) * end * side * (.84 + .16 * cos(p.y * 18.)), 1.);
      }`,
  });
  return instances(scene, 'Passing train light', plane, 36, material);
}

function trains({ world, scene }) {
  const track = road(network.rails, world.offset), group = instances(scene, 'Elevated trains', train(), 36);
  const spill = trainLight(scene);
  const heights = [];
  for (let i = 0; i < track.length + 65; i += 5) {
    const a = track.at(i);
    heights.push(Math.max(0, world.getGroundHeight(a.x, a.z)));
  }
  // Same 30 m clearance envelope as the rail deck. Each carriage follows
  // the chord between its bogies as it rounds a bend.
  const floor = heights.map((_, i) => Math.max(...heights.slice(Math.max(0, i - 6), i + 7)) + 6.6);
  // At about 43 km/h a driver sees the lit sides turning onto Lake
  // and then off Van Buren. Between bends the lamps shine through the ties.
  const gap = 524, count = Math.ceil((track.length + 200) / gap);
  return (s, time) => group(place => spill(patch => {
    for (let j = 0; j < count; j++) {
      const head = wrap(288 + j * gap - time * 13.6, count * gap) - 100;
      for (let i = 0; i < 6; i++) {
        const u = head + i * 14.95;
        if (u < 6 || u > track.length - 6 || Math.abs(s - u) > 410) continue;
        const a = track.at(u - 4.55), b = track.at(u + 4.55);
        const n = Math.floor(u / 5), dy = floor[n + 1] - floor[n];
        const p = { x: (a.x + b.x) * .5, z: (a.z + b.z) * .5, h: Math.atan2(b.x - a.x, b.z - a.z) };
        place(p, floor[n] + dy * (u / 5 - n), 1, p.h, 0, -Math.atan2(dy, 5));
        // Leave the grades at the river bridge alone.
        if (Math.abs(s - u) < 145 && floor[n] < 6.67) patch(p, .078);
      }
    }
  }));
}

function liner({ world, scene }, { line }) {
  const ship = instances(scene, 'Port departure', ferry(true), 1);
  return (s, time) => ship(place => {
    // Eastbound along Government Cut, between the port and the causeway.
    const u = 3040 - Math.min(time * 5.4, 2100), p = line.at(u, -135);
    if (Math.abs(s - u) < 1320) place(p, world.waterLevel, 7.7, p.h + Math.PI, .009 * Math.cos(time * .46));
  });
}

// A continuous path in open water along Manhattan. Stay west of the piers
// even when the roadway bends around an interchange.
function boats({ world, scene }, { line }) {
  const group = instances(scene, 'Hudson ferries', ferry(), 4), shore = [];
  const startZ = line.at(0).z;
  for (let s = 0; s <= line.length + 700; s += 40) {
    const p = line.at(s), z = startZ + s;
    let x = p.x - 63;
    for (let i = 0; i < 27; i++, x -= 14) {
      if (![z - 36, z - 18, z, z + 18, z + 36].some(v => world.isLand(x, v) || world.isLand(x + 14, v))) break;
    }
    shore.push(x);
  }
  const course = shore.map((_, i) => Math.min(...shore.slice(Math.max(0, i - 2), i + 3)));
  const position = u => {
    const n = Math.floor(u / 40), k = u / 40 - n;
    return { x: course[n] * (1 - k) + course[n + 1] * k, z: startZ + u };
  };
  let pace = 0, previous = 0;
  return (s, time) => group(place => {
    pace += clamp(s - pace, 0, Math.max(0, time - previous) * 22);
    previous = time;
    for (let i = 0; i < 4; i++) {
      const u = pace + 176 + i * 117 + 18 * Math.sin(i + time * .13);
      const p = position(u), a = position(u - 11), b = position(u + 11);
      p.x -= 12 + i * 24;
      place(p, world.waterLevel + .12 * Math.sin(time + i), 2.52 + (i % 2) * .32,
        Math.atan2(a.x - b.x, a.z - b.z), .032 * Math.cos(time * .68 + i));
    }
  });
}

function regatta({ scene, world }, { line, active }) {
  const lake = active.id === 'chi-lake', racers = [], kites = [];
  const sails = [false, true].map(warm => instances(scene, 'Sailing race', sail(warm), 32));
  const flying = lake && instances(scene, 'Lakefront kites', kite(), 24);
  const open = (s, x) => {
    const p = line.at(s, x);
    return !world.isLand(p.x, p.z);
  };
  for (let u = 35; u < line.length; u += lake ? 104 : 33) {
    if (lake) {
      kites.push({ s: u, height: 19 + 11 * Math.cos(u * .3) });
      for (let x = 62; x < 360; x += 22) {
        if ([-32, 0, 32].every(delta => open(u + delta, x))) {
          racers.push({ s: u, x, size: 1.15 }); break;
        }
      }
    } else if (open(u, 0)) {
      // The Venetian bridges include some very low spans. Send dinghies
      // through the clear channel. Full-height yachts tack outside it.
      if ([-125, -73, -24, 24, 73, 125].every(x => open(u, x))) {
        const p = line.at(u);
        const clearance = world.getGroundHeight(p.x, p.z) - world.waterLevel - 1.25;
        if (clearance > 2) racers.push({ s: u, size: Math.min(1, clearance / 13.7) });
      }
      for (const side of [-1, 1]) {
        if (![15, 33, 58, 79, 105, 126].every(x => [-14, 0, 14].every(d => open(u + d, x * side)))) continue;
        racers.push({ s: u, side, size: 1.18 + .22 * Math.sin(u) });
      }
    }
  }
  if (!racers.length) throw new Error('No open spans for the sailing race');
  return (s, time) => {
    let count = 0;
    for (let k = 0; k < 2; k++) count += sails[k](place => {
      for (let i = k; i < racers.length; i += 2) {
        const e = racers[i];
        if (Math.abs(e.s - s) > 620) continue;
        const phase = time * .105 + i * 2.39;
        const x = lake ? e.x : e.side ? e.side * (68 + 45 * Math.cos(phase)) : wrap(time * 4.7 + 71 * i, 250) - 125;
        const p = line.at(e.s + (lake ? 29 : e.side ? 6 : 0) * Math.sin(phase), x);
        const yaw = e.side ? Math.atan2(e.side * 45 * Math.sin(phase), 6 * Math.cos(phase)) : lake ? -.11 : -Math.PI / 2;
        place(p, world.waterLevel, e.size, p.h + yaw, .08 * Math.sin(time + i));
      }
    });
    if (lake) count += flying(place => {
      for (const e of kites) if (Math.abs(s - e.s) < 370) {
        const phase = time * .65 + e.s, p = line.at(e.s + 4 * Math.sin(phase), 31 + 14 * Math.cos(phase * .44));
        place(p, e.height + 3.2 * Math.cos(phase), 1.3, p.h + .23 * Math.sin(phase), .46 * Math.cos(phase));
      }
    });
    return count;
  };
}

export function decorate(game, run) {
  const factory = { 'atl-mountain': balloons, 'chi-lantern': lanterns, 'chi-el': trains,
    'mia-causeway': liner, 'nyc-hudson': boats, 'mia-islands': regatta, 'chi-lake': regatta }[run.active.id];
  const update = factory ? factory(game, run) : streetLights(game, run);
  let time = 0;
  return (p, dt) => {
    time += dt;
    run.models = update(run.guide.metres, time);
  };
}
