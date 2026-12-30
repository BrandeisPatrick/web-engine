// One additive batch for a whole drive. Each instance is a small lamp or
// a line of neon. The fragment shader measures distance to the lit core
// so a long tube and its halo have the same width as an individual bulb.
import * as T from 'three';

const gold = [1, .43, .075], ivory = [1, .82, .52], red = [1, .018, .012];
const cyan = [.024, .8, 1], pink = [1, .018, .32], violet = [.46, .095, 1];
const tau = 2 * Math.PI;
const vertexShader = `
  attribute vec4 aLamp, bLamp;
  attribute vec3 tint;
  uniform float seconds, reach, gain, rhythm;
  varying vec2 uvLamp;
  varying float lengthLamp;
  varying vec3 glow;
  void main(){
    vec4 a = modelViewMatrix * vec4(aLamp.xyz, 1.);
    vec4 b = modelViewMatrix * vec4(bLamp.xyz, 1.);
    float d = length(a.xyz);
    if (d > reach || max(a.z,b.z) > -.1) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float r = aLamp.w * (1.+.0017*d);
    // Orient the halo in projection even looking straight down a tube.
    vec2 delta = (b.xy / -b.z - a.xy / -a.z) * (-.5 * (a.z + b.z));
    float len = length(delta);
    vec2 u = len > .0001 ? delta / len : vec2(1.,0.);
    vec4 eye = mix(a, b, uv.x);
    eye.xy += (position.x*u + position.y*vec2(-u.y,u.x))*r;
    gl_Position = projectionMatrix * eye;
    uvLamp = position.xy;
    lengthLamp = len / r;
    uvLamp.x += lengthLamp * uv.x;
    float phase = bLamp.w;
    float pulse = .8 + .2*cos(phase-seconds*2.);
    if (rhythm > .5) pulse = .28 + 1.35*pow(.5+.5*cos(phase-seconds*4.),3.);
    if (rhythm < -.5) pulse = .025 + smoothstep(0.,95.,reach*.78-d-phase);
    glow = tint * gain * pulse * (1.-smoothstep(.72*reach,reach,d));
  }
`;
const fragmentShader = `
  varying vec2 uvLamp;
  varying float lengthLamp;
  varying vec3 glow;
  void main() {
    vec2 v = vec2(uvLamp.x-clamp(uvLamp.x,0.,lengthLamp),uvLamp.y);
    float r2 = dot(v,v);
    float beam = 1.-smoothstep(.004,.024,r2);
    float spill = .50*exp(-r2*19.) + .075*exp(-r2*4.);
    gl_FragColor = vec4(glow*(beam*4.6+spill),1.);
  }
`;

function lamps(scene, reach, gain = 1, rhythm = 0) {
  // Bin by position along the road and upload the bins around the car.
  // Even the long avenues have just one small, reusable GPU allocation.
  const bins = new Map(), size = 80, range = Math.ceil(reach / size) + 1;
  function strip(s, a, b, r, rgb, phase = 0) {
    const key = Math.floor(s / size);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(...a, r, ...b, phase, ...rgb);
  }
  return {
    strip,
    dot(s, a, r, c, phase) { strip(s, a, a, r, c, phase); },
    build(run) {
      let max = 0, total = 0;
      for (const [k, values] of bins) {
        bins.set(k, new Float32Array(values));
        total += values.length / 11;
        let count = 0;
        for (let i = k; i <= k + range * 2; i++) count += bins.get(i)?.length || 0;
        max = Math.max(max, count);
      }
      if (!total) throw new Error('No lights placed on ' + run.active.id);
      const data = new T.InstancedInterleavedBuffer(new Float32Array(max), 11);
      data.setUsage(T.DynamicDrawUsage);
      const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
      geometry.setAttribute('aLamp', new T.InterleavedBufferAttribute(data, 4, 0));
      geometry.setAttribute('bLamp', new T.InterleavedBufferAttribute(data, 4, 4));
      geometry.setAttribute('tint', new T.InterleavedBufferAttribute(data, 3, 8));
      const uniforms = { reach: { value: reach }, gain: { value: gain }, rhythm: { value: rhythm }, seconds: { value: 0 } };
      const material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      const mesh = new T.Mesh(geometry, material);
      mesh.name = run.active.name + ' lights';
      mesh.frustumCulled = false; scene.add(mesh);
      run.lamps = total;
      let last;
      function update(s, time) {
        uniforms.seconds.value = time;
        const key = Math.floor(s / size);
        if (last === key) return;
        last = key;
        let n = 0;
        for (let i = key - range; i <= key + range; i++) {
          const bin = bins.get(i);
          if (!bin) continue;
          data.array.set(bin, n); n += bin.length;
        }
        data.clearUpdateRanges(); data.addUpdateRange(0, n); data.needsUpdate = true;
        geometry.instanceCount = n / 11;
      }
      update(0, 0);
      return update;
    },
  };
}

// Choose the facade that faces the road, then place the lights a few
// centimetres beyond it. Skip short edges, inner walls and low sheds.
function facades(world, line, towers, lights) {
  const near = towers ? 620 : 43;
  for (const { p, h } of world.data.buildings) {
    if (h < (towers ? 32 : 4) || !p?.length) continue;
    const [x0, z0] = p[0], closest = line.nearest({ x: x0, z: z0 });
    if (closest.away > near + 95) continue;
    const base = world.net.gh(x0, z0);
    let count = 0;
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i], [bx, bz] = p[(i + 1) % p.length], width = Math.hypot(bx - x, bz - z);
      if (width < (towers ? 14 : 5)) continue;
      const mid = { x: (x + bx) / 2, z: (z + bz) / 2 }, { s, away } = line.nearest(mid);
      if (away < 7 || away > near) continue;
      const r = line.at(s), ux = (bx - x) / width, uz = (bz - z) / width;
      const face = ((r.z - mid.z) * ux - (r.x - mid.x) * uz) / away;
      if (Math.abs(face) < .52) continue;
      const sign = Math.sign(face), offset = sign * (towers ? .32 : .48);
      const at = (t, y, out = offset) => [x + ux * t - uz * out, base + y, z + uz * t + ux * out];
      if (towers) {
        const cols = Math.min(14, Math.floor(width / 4.1)), rows = Math.min(45, Math.floor((h - 6) / 3.8));
        for (let j = 0; j < cols; j++) for (let k = 0; k < rows; k++) {
          const v = Math.sin(17 * x + 83 * j + 7 * k);
          if (v < -.32) continue;
          const t = width * (j + .5) / cols, y = 5 + k * (h - 7) / rows;
          lights.strip(s, at(t - .69, y), at(t + .69, y), 1.35, v > .67 ? ivory : gold, k * 3 + 45 * v);
        }
      } else {
        const colour = [cyan, pink, violet, gold][Math.floor(Math.abs(x + z)) % 4];
        const height = Math.min(h - .6, 16);
        // The projecting Deco bands are up to .75 m deep. Run the tubes
        // along their outside edge, turning back to the wall at each end.
        const trim = sign * .82;
        const accent = colour === pink ? cyan : pink;
        for (const y of [3.38, ...(height > 5 ? [4.18] : []), height]) {
          const tone = y === 4.18 ? accent : colour;
          for (const t of [.25, width - .25]) lights.strip(s, at(t, y, 0), at(t, y, trim), .83, tone);
          for (let t = .25; t < width - .25; t += 3) {
            lights.strip(s, at(t, y, trim), at(Math.min(t + 3, width - .25), y, trim), 1.11, tone, s * .03);
          }
        }
        for (const u of [.48, width - .48]) lights.strip(s, at(u, 3.1), at(u, height), .91, accent);
        if (height > 7 && width > 9) {
          for (let j = 0; j < 3; j++) lights.strip(s, at(1.1 + j * .45, 4.6), at(1.1 + j * .45, height - 1), .5, ivory);
        }
      }
      if (++count >= (towers ? 2 : 3)) break;
    }
  }
}

function treeLights(world, run, lights) {
  for (const [x, z, s] of run.trees) {
    const y = world.getGroundHeight(x, z, world.net.gh(x, z));
    const colour = Math.sin(x + z) > .55 ? ivory : gold;
    for (let n = 0; n < 54; n++) {
      const a = n * 1.11, r = .22 + .022 * Math.max(0, n - 34);
      lights.dot(s, [x + Math.sin(a) * r, y + .45 + n * .077, z + Math.cos(a) * r], .30, colour, n * .68);
    }
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) {
      const a = tau * j / 7 + x, r = .25 + i * .176;
      lights.dot(s, [x + Math.sin(a) * r, y + 3.55 + r * (1 + .4 * Math.cos(a)), z + Math.cos(a) * r],
        .32, i === 8 ? pink : colour, a + i);
    }
  }
  delete run.trees;
}

function avenue(world, line, lights) {
  for (let s = 20, i = 0; s < line.length; s += 26, i++) {
    const { x, z, ux, uz } = line.at(s), y = world.net.gh(x, z);
    for (let row = 0; row < 3; row++) for (let j = -33; j <= 33; j++) {
      const u = j / 33, w = u * 12, h = 7.2 + row * .55 + 2.15 * u * u;
      const colour = row === 1 ? ivory : [pink, cyan, gold, violet][Math.floor(i / 4) % 4];
      lights.dot(s, [x - uz * w + ux * row, y + h, z + ux * w + uz * row], .72, colour, j * .49 - i * .66 + row * .74);
    }
  }
}

function cables(world, line, lights) {
  // Brooklyn Bridge outbound and Manhattan Bridge inbound. The strings
  // rise to the two pylons and sag to the middle of the span.
  for (const [from, a, b, to] of [[70, 473, 965, 1560], [2910, 3400, 3850, 4460]]) {
    for (const side of [-1, 1]) {
      let last;
      for (let s = from; s <= to; s += 3) {
        const p = line.at(s, side * 7.15), centre = line.at(s);
        const ground = world.getGroundHeight(centre.x, centre.z);
        const sag = s < a ? (s - from) / (a - from) : s > b ? (to - s) / (to - b) : (s - a) / (b - a) * 2 - 1;
        const height = 5.3 + 28 * sag * sag;
        const bulb = [p.x, ground + height, p.z];
        const colour = from < 500 ? gold : cyan;
        if (last) lights.strip(s, last, bulb, .65, colour, s * .093);
        lights.dot(s, bulb, 1.3, ivory, s * .093);
        if ((s - from) % 21 === 0) {
          for (let j = 1; j < height - 1; j += 1.2) lights.dot(s, [p.x, ground + height - j, p.z], .64, colour, s * .093 - j * .18);
        }
        last = bulb;
      }
    }
  }
}

export function streetLights({ scene, world }, run) {
  const { active: d, line } = run;
  let lights;
  switch (d.id) {
    case 'atl-skyline':
      lights = lamps(scene, 690, .83, -1);
      facades(world, line, true, lights); break;
    case 'mia-ocean':
      lights = lamps(scene, 205, 1.55);
      facades(world, line, false, lights); break;
    case 'atl-peachtree':
      lights = lamps(scene, 178, 1.19);
      treeLights(world, run, lights); break;
    case 'nyc-broadway':
      lights = lamps(scene, 242, 1.05, 1);
      avenue(world, line, lights); break;
    case 'nyc-bridges':
      lights = lamps(scene, 590, 1.55, 1);
      cables(world, line, lights); break;
    default: return null;
  }
  return lights.build(run);
}
