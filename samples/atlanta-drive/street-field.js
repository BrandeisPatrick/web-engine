// Estimate how much of the sky is visible in the street. Use the actual
// footprints (including courtyards), tree trunks and lamps from the nearby
// physics sectors. No baked tiles to fetch, no extra cameras or draw calls.
// The map moves by whole blocks of 64 pixels so even its widest filter stays
// locked to the street. Keep a border outside the visible falloff at all times.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Vector2, Vector3 } from 'three';

const SIZE = 512, SCALE = 2, REACH = SIZE / (2 * SCALE);
const GRID = 32, TRAVEL = 22;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Local coordinates, Y up. Red stores the building horizon for indirect
// lighting, green the opacity of the canopy, blue narrow contact shadows,
// alpha the treetop in metres / 32. Trunks in the physics grid deliberately
// end well below the crown. Broader trunks support a wider canopy.
export function streetField() {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const centre = new Vector2(1e6, 1e6);
  const boxes = [];
  // ground(x, z): heights are kept above it (a hilly city); without it the street is at 0
  function update(grid, x, z, ground = null) {
    if (Math.abs(x - centre.x) < TRAVEL && Math.abs(z - centre.y) < TRAVEL) return false;
    centre.set(Math.round(x / GRID) * GRID, Math.round(z / GRID) * GRID);
    const ox = centre.x - REACH, oz = centre.y - REACH;
    grid.query(centre.x, centre.y, REACH * Math.SQRT2 + 14, boxes);
    data.fill(0);
    for (const b of boxes) {
      const { kind, minX, maxX, minZ, maxZ } = b, g = ground ? ground((minX + maxX) / 2, (minZ + maxZ) / 2) : 0;
      const minY = b.minY - g, maxY = b.maxY - g;
      if (kind === 1 && maxY > 1 && minY < 3) {
        const h = Math.round(255 * maxY / (maxY + 12));
        const left = Math.max(0, Math.round((minX - ox) * SCALE));
        const end = Math.min(SIZE, Math.round((maxX - ox) * SCALE));
        const top = Math.max(0, Math.round((minZ - oz) * SCALE));
        const bottom = Math.min(SIZE, Math.round((maxZ - oz) * SCALE));
        for (let j = top; j < bottom; j++) {
          for (let k = 4 * (j * SIZE + left), last = k + (end - left) * 4; k < last; k += 4) {
            if (data[k] < h) data[k] = h;
            data[k + 2] = 255;
          }
        }
      } else if ((kind === 2 || kind === 3) && minY < 1.5) {
        const tree = kind === 2;
        const cx = ((minX + maxX) * .5 - ox) * SCALE - .5;
        const cz = ((minZ + maxZ) * .5 - oz) * SCALE - .5;
        const r = tree ? clamp((maxX - minX) * 8.5, 2.4, 7.8) : 1.15;
        const rr = (r * SCALE) ** 2, range = Math.ceil(r * SCALE);
        const inv = 1 / ((tree ? 1.85 : 1.15) * SCALE) ** 2;
        const left = Math.max(0, Math.ceil(cx - range));
        const end = Math.min(SIZE - 1, Math.floor(cx + range));
        const top = Math.max(0, Math.ceil(cz - range));
        const bottom = Math.min(SIZE - 1, Math.floor(cz + range));
        for (let j = top; j <= bottom; j++) {
          for (let i = left; i <= end; i++) {
            const d = (i - cx) ** 2 + (j - cz) ** 2;
            if (d >= rr) continue;
            const k = 4 * (j * SIZE + i);
            const contact = Math.max(0, 1 - d * inv);
            data[k+2] = Math.max(data[k+2], Math.round(contact * contact * (tree ? 237 : 194)));
            if (!tree) continue;
            const crown = 1 - d / rr;
            data[k+1] = Math.max(data[k+1], Math.round(255 * crown * (2 - crown)));
            const peak = maxY + r * (.62 + .81 * Math.sqrt(crown));
            data[k+3] = Math.max(data[k+3], Math.min(255, Math.round(peak * 8)));
          }
        }
      }
    }
    boxes.length = 0;
    return true;
  }
  return { data, centre, update };
}

// The street's height round the camera as one curved sheet, a + b x + c z + d xx + e xz + f zz (metres, x and z from the
// field's centre): six numbers in place of a texture, close enough to tell a wall's foot from its first floor. A
// least-squares fit on a fixed ring of points, nearest first, so the solve is one matrix worked out once.
const RING = [], BASIS = (x, z) => [1, x, z, x * x, x * z, z * z];
for (let r = 0; r < 5; r++) for (let k = 0; k < (r ? 12 : 1); k++) RING.push([r * 21 * Math.cos(k * Math.PI / 6 + r), r * 21 * Math.sin(k * Math.PI / 6 + r), Math.exp(-r * r / 9)]);
const SOLVE = (() => {
  const n = 6, A = Array.from({ length: n }, (_, i) => Array.from({ length: 2 * n }, (_, j) => (j === n + i ? 1 : 0)));
  for (const [x, z, w] of RING) { const b = BASIS(x / 60, z / 60); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) A[i][j] += w * b[i] * b[j]; }
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    [A[i], A[p]] = [A[p], A[i]];
    const d = A[i][i]; for (let j = 0; j < 2 * n; j++) A[i][j] /= d;
    for (let k = 0; k < n; k++) if (k !== i) { const m = A[k][i]; for (let j = 0; j < 2 * n; j++) A[k][j] -= m * A[i][j]; }
  }
  return A.map((r) => r.slice(n));
})();
export function sheet(ground, cx, cz, out) {
  const s = [0, 0, 0, 0, 0, 0], q = [];
  for (const [x, z, w] of RING) { const b = BASIS(x / 60, z / 60), h = ground(cx + x, cz + z) * w; for (let i = 0; i < 6; i++) s[i] += b[i] * h; }
  for (let i = 0; i < 6; i++) q.push(SOLVE[i].reduce((a, m, j) => a + m * s[j], 0));
  out[0].set(q[0], q[1] / 60, q[2] / 60); out[1].set(q[3] / 3600, q[4] / 3600, q[5] / 3600);
}

const FIELD = /* glsl */ `
uniform sampler2D uAtlBlock;
uniform vec2 uAtlCentre;
uniform vec3 uAtlKey;
uniform vec3 uAtlSlope;
uniform vec3 uAtlBend;
vec2 atlCoord(vec2 p) { return .5 + (p-uAtlCentre)/256.; }
`;

const AMBIENT = /* glsl */ `
{
  vec3 pos = cameraPosition - vViewPosition * mat3(viewMatrix);
#ifdef ATL_FLOOR
  pos.y = 0.;
#else
  vec2 off = pos.xz - uAtlCentre;
  pos.y -= dot(uAtlSlope, vec3(1., off)) + dot(uAtlBend, vec3(off.x*off.x, off.x*off.y, off.y*off.y));
#endif
  vec2 dir = (normal * mat3(viewMatrix)).xz;
  vec2 uv = atlCoord(pos.xz);
  float coverage = 1. - smoothstep(62., 92., length(vViewPosition));
#ifdef ENGINE_LIGHT_VOLUME
  coverage *= 1. - engineLvK;
#endif
  if (coverage > 0.) {
    // Sample outwards from a wall to avoid counting the inside of the
    // building as a dark neighbour on upper storeys.
    vec4 foot = textureLod(uAtlBlock, uv, .7);
    vec4 lot = textureLod(uAtlBlock, uv + dir*(1.45/256.), 3.);
    vec4 nearSide = textureLod(uAtlBlock, uv + dir*(4./256.), 5.);
    vec4 street = textureLod(uAtlBlock, uv + dir*(8./256.), 6.);
    float base = 1. - smoothstep(.07, 1.6, pos.y);
    float low = 1. - smoothstep(1.9, 11., pos.y);
    float tree = (.63*foot.g + .24*lot.g + .34*nearSide.g) * low;
    float block = (.35*lot.r + .77*nearSide.r + .97*street.r) *
      (1. - smoothstep(3., 39., pos.y));
    float corner = min(1., .98*foot.b + .57*lot.b)*base;
    float shadow = coverage * min(.86, .63*tree + .83*block + .52*corner);
    // A street canyon cuts blue sky fill far more than warm reflected
    // light. Keep artificial light, reflections and emissive signs distinct.
    reflectedLight.indirectDiffuse *= 1. - vec3(.91,.965,1.02)*shadow;
    reflectedLight.indirectSpecular *= 1. - .87*shadow;
    reflectedLight.directDiffuse *= 1. - .38*corner*coverage;
    reflectedLight.directSpecular *= 1. - .34*corner*coverage;
#ifdef ATL_TREE_SHADE
    // On the small tier the trees don't render to the sun map. Follow the
    // sun in the local canopy instead, retaining gaps in the tree line.
    vec2 toSun = uAtlKey.xz * (1./256.) / max(.29,uAtlKey.y);
    vec4 lower = textureLod(uAtlBlock, uv+toSun*4., 1.);
    vec4 upper = textureLod(uAtlBlock, uv+toSun*8., 1.35);
    // A ray above the local treetop escapes. Feather across the crown,
    // especially as the receiver moves up a nearby wall.
    float dapple = max(lower.g*.83*smoothstep(2.,5.,lower.a*32.-pos.y),
                       upper.g*smoothstep(5.,9.,upper.a*32.-pos.y));
    float cover = coverage*low*smoothstep(.01,.17,uAtlKey.y)*dapple;
    reflectedLight.directDiffuse *= 1. - .75*cover;
    reflectedLight.directSpecular *= 1. - .83*cover;
#endif
  }
}
`;

function patch(m, uniforms, treeShade, floor) {
  if (!m || m.userData.atlBlock) return;
  m.userData.atlBlock = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (s, renderer) {
    prev.call(this, s, renderer);
    const hook = '#include <lights_fragment_end>';
    if (!s.fragmentShader.includes(hook)) throw Error('Missing Atlanta indirect light stage');
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FIELD)
      .replace(hook, hook + AMBIENT);
  };
  if (treeShade) m.defines.ATL_TREE_SHADE = 1;
  if (floor) m.defines.ATL_FLOOR = 1; // it lies on the ground, whatever the hill does
  m.customProgramCacheKey = () => key() + '|atl-street';
  m.needsUpdate = true;
}

export function streetLight(game) {
  const { world, camera, S } = game;
  const field = streetField();
  const map = new DataTexture(field.data, SIZE, SIZE);
  map.name = 'Atlanta · sky visibility';
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  const uniforms = {
    uAtlBlock: { value: map }, uAtlCentre: { value: field.centre }, uAtlKey: { value: world.atmo.sunDir },
    uAtlSlope: { value: new Vector3() }, uAtlBend: { value: new Vector3() },
  };
  const ground = world.surface?.paged ? (x, z) => world.surface.topAt(x, z) : null;
  for (const key of ['road','ground','grass','walk','concrete','facade','facadeWin']) {
    patch(world.mat[key], uniforms, !S.atl.treeShadows, ground && /road|ground|grass|walk/.test(key));
  }
  patch(world.mat.facadeSet?.relief, uniforms, !S.atl.treeShadows);
  return {
    uniforms,
    update() {
      const { x, z } = camera.position;
      if (!field.update(world.colliders, x, z, ground)) return;
      map.needsUpdate = true;
      if (ground) sheet(ground, field.centre.x, field.centre.y, [uniforms.uAtlSlope.value, uniforms.uAtlBend.value]);
    },
    dispose() { map.dispose(); },
  };
}
