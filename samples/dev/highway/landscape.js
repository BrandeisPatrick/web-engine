// Build only the next kilometre. The last section can repeat for as long
// as the city needs. All coordinates share one continuous road function.
import * as T from 'three';
import { random, paint } from './art.js';
import { trees, Grove } from './trees.js';

const solid = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
const palette = new Map();
const colour = hex => {
  if (!palette.has(hex)) palette.set(hex, new T.Color(hex));
  return palette.get(hex);
};

// Pre-light static surfaces, batching the verge, hills, barriers, posts,
// bridge steel and trees in each section into a single indexed mesh.
export class Batch {
  positions = []; colours = []; indices = [];
  face(hex, gain, ...points) {
    const c = colour(hex), n = this.positions.length / 3;
    for (const p of points) {
      this.positions.push(p.x, p.y, p.z);
      this.colours.push(c.r * gain, c.g * gain, c.b * gain);
    }
    this.indices.push(n, n + 1, n + 2);
    if (points.length === 4) this.indices.push(n, n + 2, n + 3);
  }
  box(p, w, h, d, c) {
    const cos = Math.cos(p.h || 0), sin = Math.sin(p.h || 0);
    const at = (x, y, z) => ({ x: p.x + x * w * cos + z * d * sin,
      y: p.y + y * h, z: p.z + z * d * cos - x * w * sin });
    const a = at(-.5, -.5, -.5), b = at(.5, -.5, -.5), e = at(.5, -.5, .5), f = at(-.5, -.5, .5);
    const A = at(-.5, .5, -.5), B = at(.5, .5, -.5), E = at(.5, .5, .5), F = at(-.5, .5, .5);
    this.face(c, .56, f, e, E, F); this.face(c, 1.15, a, b, B, A);
    this.face(c, .48, b, e, E, B); this.face(c, 1.13, f, a, A, F);
    this.face(c, 1.36, A, B, E, F); this.face(c, .33, a, b, e, f);
  }
  mesh() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3));
    geo.setIndex(this.indices);
    return new T.Mesh(geo, solid);
  }
}

function deck(begin, end, at, material) {
  const geo = new T.BufferGeometry(), pos = [], uv = [], indices = [];
  for (const x of [-18, 0]) {
    for (let s = begin; s <= end; s += 4) {
      const n = pos.length / 3;
      for (const side of [-8, 8]) {
        const p = at(s, x + side);
        pos.push(p.x, p.y, p.z);
        const u = side < 0 ? 0 : 1;
        uv.push(x < 0 ? 3 - u : u, s / 12); // reverse markings for oncoming traffic
      }
      if (s !== begin) indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices); geo.computeVertexNormals();
  return new T.Mesh(geo, material);
}

function gantry(group, b, at, s, material) {
  for (const side of [-7.5, 7.5]) {
    b.box(at(s, side, 4.8), .23, 9.6, .25, 0x969c9a);
    b.box(at(s, side, .6), .59, 1.2, .65, 0xb2aaa1);
  }
  for (const y of [6.8, 8.5]) b.box(at(s, 0, y), 15.4, .22, .32, 0xb5b9b6);
  const p = at(s - .22, 0, 7.6);
  const sign = new T.Mesh(new T.PlaneGeometry(9.6, 3.6), material);
  sign.position.set(p.x, p.y, p.z); sign.rotation.y = p.h; group.add(sign);
}

// Compress the destination's real tower cluster into the distance beyond
// the portal. Project from the direction of travel, not a fixed postcard.
function skyline(trip, night) {
  const { from, to } = trip, rng = random(891);
  const east = (to.frame.lon - from.frame.lon) * Math.cos(to.frame.lat * Math.PI / 180);
  const heading = Math.atan2(east, to.frame.lat - from.frame.lat);
  const c = Math.cos(heading), s = Math.sin(heading);
  const b = new Batch(), uv = [];
  const map = paint(256, 256, ctx => {
    ctx.fillStyle = '#acaaa1'; ctx.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      ctx.fillStyle = rng() < .12 ? '#ffdb92' : rng() < .48 ? '#79a6c2' : '#57748b';
      ctx.fillRect(i * 8, j * 8, 7, 6);
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  function volume(p, w, h, d, shade) {
    b.box(p, w, h, d, shade);
    for (const span of [w, w, d, d, w, w]) {
      const u = span / 55, v = h / 62;
      uv.push(0, 0, u, 0, u, v, 0, v);
    }
  }
  for (const [x, z, height, width] of to.skyline) {
    const w = Math.max(11, Math.min(34, width * .34)), h = 12 + height * .39;
    const p = { x: .245 * (x * c + z * s), y: h * .5 - 14, z: -480 + .132 * (z * c - x * s), h: heading };
    const shade = [0xa39da2, 0xcdd4d8, 0xffead8, 0xaaaab5][Math.floor(rng() * 4)];
    volume(p, w, h, w * .85, shade);
    if (rng() < .61) volume({ ...p, y: h - 12 }, w * .65, 5.2, w * .6, shade);
    if (height > 282) volume({ ...p, y: h - 5 }, 1.3, 22, 1.3, 0x8996a6);
  }
  const mesh = b.mesh();
  mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  mesh.material = new T.MeshBasicMaterial({ vertexColors: true, map, side: T.DoubleSide, transparent: true });
  mesh.material.onBeforeCompile = shader => {
    shader.uniforms.night = night;
    shader.fragmentShader = 'uniform float night;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float warm = max(0., sampledDiffuseColor.r - sampledDiffuseColor.b);
      outgoingLight += vec3(1.5,.91,.39) * warm * night;
      #include <opaque_fragment>`);
  };
  return mesh;
}

const size = 288;

// A pair of cable-stayed spans at the waterfront. Draw the stays in the
// same batch as the deck hardware so a long view still costs one draw.
function crossing(b, at, centre, city, lamps) {
  const warm = city === 'miami', stone = warm ? 0xe0d9c7 : 0x697883;
  const high = warm ? 48 : 62;
  const cable = (a, z) => {
    // Two crossed ribbons stay visible both in front and underneath.
    const edge = (p, x, y) => ({ x: p.x + x, y: p.y + y, z: p.z });
    b.face(0xf0d9ba, .84, edge(a,-.11,0), edge(z,-.11,0), edge(z,.11,0), edge(a,.11,0));
    b.face(0xc8bca9, .68, edge(a,0,-.11), edge(z,0,-.11), edge(z,0,.11), edge(a,0,.11));
    const n = Math.ceil(Math.hypot(z.y - a.y, z.z - a.z) / 9);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      lamps.push(a.x + (z.x - a.x) * t, a.y + (z.y - a.y) * t, a.z + (z.z - a.z) * t + .14);
    }
  };
  for (const side of [-1, 1]) {
    const x = -9 + side * 18.6;
    b.box(at(centre, x, high * .5 - 4), 2.7, high + 8, 4.5, stone);
    b.box(at(centre, x, -2), 4.8, 3.8, 8, 0x918878);
    b.box(at(centre, x, high + .34), .54, .68, .54, 0xff4118);
    for (const direction of [-1, 1]) for (let i = 0; i < 14; i++) {
      const foot = centre + direction * (18 + i * 9);
      const anchor = at(foot, x - side * 1.4, .62);
      b.box(anchor, .61, 1.28, .98, stone);
      cable(at(centre + direction * 2, x, high * (.48 + i * .037)), anchor);
    }
  }
  for (const h of [high - 2, high * .44]) {
    b.box(at(centre, -9, h), 37.2, 2.15, 3.68, stone);
    b.box(at(centre - 1.86, -9, h - .77), 35, .2, .16, 0xffd38d);
  }
}

function turbine(group, b, base, rng) {
  const height = 72 + rng() * 22;
  b.box({ ...base, y: base.y + height * .5 }, 3.5, height, 3.5, 0xe1e4e2);
  b.box({ ...base, y: base.y + height }, 4.4, 4.4, 9, 0xf5efdc);
  const arms = new Batch();
  arms.box({ x: 0, y: 0, z: 0 }, 4.5, 4.5, 4, 0xeeeae2);
  for (let i = 0; i < 3; i++) {
    const angle = i * 2 * Math.PI / 3, x = Math.cos(angle), y = Math.sin(angle);
    const p = (r, w) => ({ x: r*x - w*y, y: r*y + w*x, z: 0 });
    arms.face(0xfff6e5, .9, p(0,-.7), p(0,.7), p(9,1.9), p(9,-1.3));
    arms.face(0xfff6e5, .95, p(9,-1.3), p(9,1.9), p(38,1.3), p(38,.62));
    arms.face(0xf25d3d, .85, p(38,.62), p(38,1.3), p(41,1.36), p(41,.95));
  }
  const rotor = arms.mesh();
  rotor.position.set(base.x + 5.7 * Math.sin(base.h), base.y + height, base.z + 5.7 * Math.cos(base.h));
  rotor.rotation.y = base.h;
  const initial = rng() * Math.PI, rate = .79 + .25 * rng();
  (group.userData.spin ||= []).push(t => { rotor.rotation.z = initial - t * rate; });
  group.add(rotor);
}

export function landscape(scene, at, trip, materials) {
  const sections = new Map(), foliage = trees();
  const glow = paint(64, 64, ctx => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fffff8'); g.addColorStop(.11, '#fff9bb'); g.addColorStop(.19, '#ffb65e70');
    g.addColorStop(.44, '#fc882623'); g.addColorStop(1, '#e9631000');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  const bulbs = new T.PointsMaterial({ size: 5.8, map: glow, blending: T.AdditiveBlending, depthWrite: false, transparent: true });
  const spans = [];
  const waterfront = c => ['miami', 'nyc'].includes(c.id);
  if (waterfront(trip.from)) spans.push(2 * size);
  if (waterfront(trip.to)) spans.push((Math.floor(trip.length / size) - 4) * size);
  // Neighbouring sections share the same shoreline at their seam. Lower
  // distant hills more gradually than the embankment beside the car.
  function inland(s, width) {
    let k = 1;
    for (const a of spans) k = Math.min(k, Math.max(a - s, 0, s - a - 2 * size) / width);
    return k * k * (3 - 2 * k);
  }
  const bank = s => -5.5 + 2.6 * inland(s, 144);
  function ground(s, y, row) {
    const coast = Math.min(trip.from.id === 'miami' ? s : Infinity, trip.to.id === 'miami' ? trip.length - s : Infinity);
    return bank(s) + (y + 2.9) * inland(s, 144 + row * 72) * Math.min(1, Math.max(0, (coast - 1450) / 310));
  }
  function section(index) {
    const grove = new Grove();
    const begin = size * index, end = begin + size, group = new T.Group();
    const rng = random(index + trip.number * 104), b = new Batch(), lamps = [];
    const coast = (trip.from.id === 'miami' && begin < 1450) || (trip.to.id === 'miami' && begin > trip.length - 1500);
    const remaining = Math.floor(trip.length / size) - index;
    const nearCity = index === 2 || index === 3 ? trip.from : remaining === 3 || remaining === 4 ? trip.to : null;
    const bridge = nearCity && waterfront(nearCity);
    const fields = nearCity?.id === 'chicago';
    group.add(deck(begin, end, at, materials.road));
    const panel = (s, step, x, y, u, v, c, gain = 1) => b.face(c, gain,
      at(s, x, y), at(s + step, x, y), at(s + step, u, v), at(s, u, v));
    for (let s = begin; s < end; s += 8) {
      // Median, crash barriers, supports, luminous cat's eyes and narrow
      // shadows anchor the edge of the road on the crests.
      panel(s, 8, -10, -.1, -8, -.1, 0x655f55);
      panel(s, 8, -8, 0, -8.32, 1.15, 0x87817c);
      panel(s, 8, -8.32, 1.15, -9.68, 1.15, 0xd4c9b9);
      panel(s, 8, -9.68, 1.15, -10, 0, 0xafa49b);
      for (const sign of [-1, 1]) {
        const edge = -9 + sign * 17;
        panel(s, 8, edge, -.65, edge, 0, 0x655d50);
        panel(s, 8, edge - sign * .37, .43, edge - sign * .37, .77, 0x949c9e);
        panel(s, 8, edge - sign * .37, .77, edge - sign * .12, .77, 0xebe0c8);
        b.box(at(s, edge - sign * .19, .37), .14, .9, .16, 0x7e776f);
        b.box(at(s, edge - sign * .4, .71), .09, .12, .07, 0xfff1b6);
        if (bridge) {
          panel(s, 8, edge, 0, edge, -1.5, 0x999081);
          panel(s, 8, edge, -5.5, edge + sign * 14, -5.5, 0x627f83);
        } else {
          const far = edge + sign * 14;
          b.face(0x827b47, .85 + rng() * .09, at(s, edge, -.07), at(s + 8, edge, -.07),
            at(s + 8, far, bank(s + 8)), at(s, far, bank(s)));
        }
      }
      if (s % 48 === 0) {
        for (const x of [-8.76, 8.4]) {
          b.box(at(s, x, 5.4), .125, 10.8, .125, 0x575859);
          const side = Math.sign(x);
          b.box(at(s, x - 1.26 * side, 10.72), 2.63, .12, .15, 0x555459);
          b.box(at(s, x - 2.58 * side, 10.67), .94, .21, .35, 0x383f47);
          b.box(at(s, x - 2.58 * side, 10.55), .83, .05, .31, 0xffe7ae);
          const lamp = at(s, x - 2.58 * side, 10.43);
          lamps.push(lamp.x, lamp.y, lamp.z);
        }
      }
    }
    // The hills are continuous across section boundaries.
    for (const sign of [-1, 1]) {
      function land(s, row) {
        const x = -9 + sign * [31, 63, 119, 225, 430, 750][row];
        const wave = Math.sin(s / 85 + row + sign) + .73 * Math.cos(s / 45 - sign * row);
        const y = [-2.9, 1, 6, 13, 39, 95][row] + wave * [0, 3, 9, 14, 23, 42][row];
        // Wide mountains use a fixed axis so the ribbon never folds over a bend.
        const p = at(s, x, ground(s, y, row));
        if (row >= 2) { p.x = x + at(s).x * (row === 2 ? .6 : .2); p.z = -s; }
        return p;
      }
      for (let s = begin; s < end; s += 24) {
        for (let row = 0; row < 5; row++) {
          b.face(bridge || (coast && sign > 0) ? 0x689999 : [0x818047, 0x75794b, 0x717451, 0x535e50, 0x4f5357][row],
            .92 + .18 * Math.sin(s / 45 + row), land(s, row), land(s + 24, row), land(s + 24, row + 1), land(s, row + 1));
        }
      }
      if (bridge) {
        const edge = -9 + sign * 17;
        const shore = spans.includes(begin) ? begin : end;
        b.face(0x847c6a, .75, at(shore, edge, -.07), at(shore, edge, -5.5), at(shore, edge + sign * 14, -5.5));
      }
      if (bridge || (coast && sign > 0)) {
        for (let i = 0; i < 460; i++) {
          const s = begin + rng() * size, x = -9 + sign * (32 + 69 * rng()), y = bank(s) + .1;
          const w = 1.4 + rng() * 6.5, d = .13 + .38 * rng();
          b.face(0x99c7c3, .55 + rng() * .82, at(s,x,y), at(s,x + w,y), at(s + d,x + w,y), at(s + d,x,y));
        }
      }
      if (bridge) continue;
      if (fields) for (const station of [54, 204]) {
        const p = at(begin + station + rng() * 45, -9 + sign * (110 + rng() * 136), -6);
        turbine(group, b, { ...p, h: -.3 }, rng);
      }
      for (let j = 0; j < 226; j++) {
        const s = begin + size * rng(), side = 20 + 58 * rng();
        if (fields && (s - begin) < 247 && rng() < .97) continue;
        if (coast && sign > 0 && side > 28) continue;
        const x = -9 + sign * side, y = -Math.min(2.8, (side - 17) * .24);
        grove.add(at(s, x, y - 1.25 + (bank(s) + 2.9) * Math.min(1, (side - 17) / 14)), rng, coast && side < 31);
      }
      // A low irregular hedge, broken at the water's edge. Keep the
      // understorey in the same batch and atlas as the distant trees.
      for (let j = 0; j < 98; j++) {
        const s = begin + rng() * size, width = 2 + 11 * rng();
        if (coast && sign > 0 && rng() < .82) continue;
        const point = at(s, -9 + sign * (17 + width), -.2 * width - 1);
        grove.add(point, rng, false, true);
      }
    }
    if (bridge) crossing(b, at, begin + size / 2, nearCity.id, lamps);
    else if (index % 3 === 0) gantry(group, b, at, begin + 97, materials.through);
    else if (index % 3 === 1) {
      const s = begin + 180;
      b.box(at(s, -9, 7.1), 155, 1.15, 13, 0xb9aa99);
      b.box(at(s, -9, 8), 155, .92, 13.1, 0x7d8585);
      for (const x of [-48, -29, -9, 11, 30]) b.box(at(s, x, 2.1), 1.25, 10.3, 9, 0xb0a292);
      panel(s - 9, 16, -26, .019, 8, .019, 0x3c3e47);
    }
    group.add(b.mesh());
    const lights = new T.BufferGeometry();
    lights.setAttribute('position', new T.Float32BufferAttribute(lamps, 3));
    group.add(new T.Points(lights, bulbs));
    if (grove.position.length) group.add(grove.mesh(foliage));
    scene.add(group); sections.set(index, group);
  }
  const exit = new T.Group(), b = new Batch();
  const relative = (s, x, y) => ({ x, y, z: -s, h: 0 });
  gantry(exit, b, relative, -50, materials.last);
  // The cut to the destination happens inside the covered exit.
  for (const x of [-8.1, 8.1]) b.box(relative(6, x, 3.8), .7, 8.8, 59, 0x474449);
  for (let s = -22; s <= 34; s += 6) {
    for (const x of [-5, 5]) b.box(relative(s, x, 7.26), .29, .2, 3.2, 0xffdc8a);
  }
  b.box(relative(6, 0, 8.2), 17, 1.3, 59, 0x737475);
  b.box(relative(35, 0, 4), 17, 8, 1, 0x0b1119);
  const night = { value: 0 }, towers = skyline(trip, night);
  exit.add(b.mesh(), towers); scene.add(exit);
  let approaching;
  return (state, dark) => {
    night.value = dark;
    solid.color.setRGB(1 - .924 * dark, 1 - .891 * dark, 1 - .79 * dark);
    foliage.color.copy(solid.color);
    bulbs.opacity = Math.min(1, dark * 2.8);
    bulbs.visible = bulbs.opacity > .01;
    towers.material.color.setRGB(1 - .76 * dark, 1 - .66 * dark, 1 - .39 * dark);
    const first = Math.floor((state.s - 45) / size), last = Math.floor((state.s + 950) / size);
    for (const [i, group] of sections) if (i < first) {
      group.traverse(o => o.geometry?.dispose()); scene.remove(group); sections.delete(i);
    }
    for (let i = first; i <= last; i++) if (!sections.has(i)) section(i);
    for (const group of sections.values()) for (const spin of group.userData.spin || []) spin(state.elapsed);
    exit.visible = state.exit - state.s < 760;
    if (exit.visible) {
      if (approaching === undefined) approaching = state.elapsed;
      towers.material.opacity = Math.min(1, (state.elapsed - approaching) / 2.2);
      const point = at(state.exit);
      exit.position.set(point.x, point.y, point.z);
      exit.rotation.set(point.grade, point.h, 0, 'YXZ');
      towers.rotation.x = -point.grade; // keep towers upright on a crest
    }
  };
}
