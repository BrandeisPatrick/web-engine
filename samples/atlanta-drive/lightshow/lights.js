// Two batches for the whole road. Bulb and halo share a camera-facing quad.
// The road mesh carries both diffuse pools and rippled strips of reflected colour.
import * as THREE from 'three';

const gold = [1, .45, .065], ivory = [1, .85, .58], white = [1, .98, .94];
const rose = [1, .07, .23], peach = [1, .29, .065], frost = [.38, .83, 1];
const tau = Math.PI * 2;

function tint({ scene, index }, u, j) {
  switch (scene) {
    case 'gate': return j % 5 ? gold : ivory;
    case 'candy': return Math.floor((j + 2 * index) / 5) % 2 ? [1, .008, .016] : white;
    case 'ice': return j % 4 ? [.025, .27, 1] : frost;
    case 'peach': return Math.cos(9 * Math.PI * u + index) < 0 ? rose : peach;
    case 'forest': return j % 9 ? [.02, .94, .18] : gold;
    case 'aurora': {
      const v = .5 + .5 * Math.sin(tau * u + index * .93);
      return [.018 + .48 * v, .92 - .86 * v, .65 + .35 * v];
    }
    default: return j % 3 ? ivory : white;
  }
}

function ornaments(a, bulb) {
  const { scene, index } = a;
  const star = scene === 'gate' || scene === 'finale';
  const height = star ? 8.5 : 7.2, radius = star ? 9.3 : 8.35;
  const y = u => {
    const s = Math.sin(Math.PI * u);
    let h = height * Math.pow(s, .78);
    if (scene === 'ice') h += 1.4 * s ** 8;
    if (scene === 'aurora') h += .65 * s * Math.sin(3 * tau * u + index);
    if (scene === 'peach') h += .34 * Math.abs(Math.sin(9 * Math.PI * u));
    return .14 + h;
  };
  for (let row = 0; row < (star ? 3 : 2); row++) {
    const scale = 1 - row * .068;
    for (let j = 0; j <= 90; j++) {
      const u = j / 90, x = -radius * Math.cos(Math.PI * u);
      bulb(x * scale, y(u) * scale, row * .32, tint(a, u, j), 1, u);
    }
  }
  if (star) {
    // Equally spaced lights along each straight edge of the five-pointed star.
    const tip = i => {
      const r = i % 2 ? .59 : 1.45;
      return [r * Math.sin(tau * i / 10), r * Math.cos(tau * i / 10)];
    };
    for (let i = 0; i < 10; i++) {
      const [x, h] = tip(i), [bx, bh] = tip(i + 1);
      for (let j = 0; j < 6; j++) {
        bulb(x + (bx - x) * j / 6, height + 1.48 + h + (bh - h) * j / 6, 0, i % 2 ? ivory : gold, .9, i / 10);
      }
    }
  }
  for (let j = 0; j < 21; j++) {
    const u = (j + 5) / 30, x = -radius * Math.cos(Math.PI * u), h = y(u);
    if (scene === 'ice') {
      const count = 3 + (7 * j + index) % 6;
      for (let k = 1; k <= count; k++) bulb(x, h - .23 * k, 0, frost, k === count ? .95 : .59, u);
    }
    if (scene === 'peach' && j % 3 === 1) {
      bulb(x, h + .13, -.2, ivory, 1.25, u);
      for (let k = 0; k < 5; k++) {
        bulb(x + .34 * Math.sin(tau * k / 5), h + .13 + .34 * Math.cos(tau * k / 5), -.2, rose, 1.33, u);
      }
    }
    if (scene === 'forest' || scene === 'aurora') {
      for (const side of [-1, 1]) {
        const wave = Math.sin(index + j * .58);
        const spark = scene === 'forest';
        const scatter = Math.sin(j * 79 + 17 * index + side);
        bulb(side * (9.5 + (spark ? 1.6 * scatter : wave)), .45 + j * .28, spark ? 3 * Math.cos(j * 7) : wave * 2,
          spark ? gold : tint(a, u, j), spark ? .65 : .95, u);
      }
    }
  }
}

const vertex = `
  uniform vec2 car;
  uniform float time;
  attribute vec2 centre;
  attribute vec3 tint;
  varying vec2 v;
  varying vec3 light;
  #ifdef BULB
    attribute vec4 lamp;
    attribute float phase;
  #else
    attribute float streak;
    varying float reflection;
  #endif
  void main() {
    float d = distance(centre, car);
    float power = (.72 + 1.05 * (1. - smoothstep(3., 38., d))) * (1. - smoothstep(125., 235., d));
    v = uv * 2. - 1.;
    light = tint * power;
    #ifdef BULB
      vec4 eye = modelViewMatrix * vec4(lamp.xyz, 1.);
      float radius = lamp.w * (.66 + .002 * max(0., -eye.z - 30.));
      eye.xy += position.xy * radius;
      light *= .9 + .22 * cos(phase - time * 2.3);
      gl_Position = projectionMatrix * eye;
    #else
      reflection = streak;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #endif
    if (d > 235.) gl_Position = vec4(2., 2., 2., 1.);
  }
`;

const fragment = `
  varying vec2 v;
  varying vec3 light;
  #ifndef BULB
    uniform float wet;
    varying float reflection;
  #endif
  void main() {
    #ifdef BULB
      float r = dot(v, v);
      float core = 1. - smoothstep(.005, .018, r);
      float halo = .34 * exp(-r * 12.) + .07 * exp(-r * 3.);
      gl_FragColor = vec4(light * (core * 4.5 + halo) + core * light * light * .2, 1.);
    #else
      float grain = sin(v.y * 137. + 2. * sin(v.y * 53.) + v.x * 2.);
      float ripple = v.x + reflection * .09 * grain;
      float shape = exp(-4. * ripple * ripple) * max(0., 1. - v.y * v.y);
      float film = mix(1., wet * (.86 + .14 * grain), reflection);
      gl_FragColor = vec4(light * shape * shape * film, 1.);
    #endif
  }
`;

export function illuminate({ scene, world }, arches, wet = { value: 1 }) {
  const lamps = [], colours = [], centres = [], phases = [];
  const points = [], uv = [], streaks = [], indices = [], roadColours = [], roadCentres = [];
  const ground = (x, z) => world.getGroundHeight(x, z);
  for (const a of arches) {
    const { x, z, ux, uz } = a, base = ground(x, z);
    ornaments(a, (w, h, d, rgb, size, u) => {
      lamps.push(x - uz * w + ux * d, base + h, z + ux * w + uz * d, size);
      colours.push(...rgb);
      centres.push(x, z);
      phases.push(u * tau * 2 + a.index);
    });

    // Sample road height across and along the patch, including at the bends.
    const patch = (left, mid, width, depth, colour, gain, cols, rows, streak = 0) => {
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
        const u = j / cols, v = i / rows, w = left + width * (u - .5), d = mid + depth * (v - .5);
        const px = x - uz * w + ux * d, pz = z + ux * w + uz * d;
        const k = points.length / 3, next = k + cols + 1;
        points.push(px, ground(px, pz) + .045, pz);
        uv.push(u, v);
        streaks.push(streak);
        roadCentres.push(x, z);
        roadColours.push(...colour.map(c => c * gain));
        if (i < rows && j < cols) indices.push(k, k + 1, next, k + 1, next + 1, next);
      }
    };
    for (const sign of [-1, 1]) patch(sign * 4, 0, 20, 23, tint(a, .5 + sign * .32, 16), .048, 12, 14);
    for (let i = 0; i < 17; i++) {
      const w = (i - 8) * .57, u = Math.acos(-w / 8.35) / Math.PI;
      const len = 16 - Math.abs(w) + 1.5 * Math.sin(i * 23);
      patch(w, -len * .52, .62 + .2 * Math.cos(i * 4), len, tint(a, u, Math.round(u * 90)), .25, 1, 10, 1);
    }
  }

  const uniforms = { wet, time: { value: 0 }, car: { value: new THREE.Vector2() } };
  function batch(geo, bulbs) {
    const mat = new THREE.ShaderMaterial({
      uniforms, vertexShader: vertex, fragmentShader: fragment, defines: bulbs ? { BULB: 1 } : {},
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      polygonOffset: !bulbs, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const bulbs = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2));
  const instance = (values, size) => new THREE.InstancedBufferAttribute(new Float32Array(values), size);
  bulbs.instanceCount = lamps.length / 4;
  bulbs.setAttribute('lamp', instance(lamps, 4));
  bulbs.setAttribute('tint', instance(colours, 3));
  bulbs.setAttribute('centre', instance(centres, 2));
  bulbs.setAttribute('phase', instance(phases, 1));
  batch(bulbs, true);
  const road = new THREE.BufferGeometry();
  road.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  road.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  road.setAttribute('tint', new THREE.Float32BufferAttribute(roadColours, 3));
  road.setAttribute('centre', new THREE.Float32BufferAttribute(roadCentres, 2));
  road.setAttribute('streak', new THREE.Float32BufferAttribute(streaks, 1));
  road.setIndex(indices);
  batch(road, false);
  return (p, dt) => {
    uniforms.car.value.set(p.x, p.z);
    uniforms.time.value += dt;
  };
}
