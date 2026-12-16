// The stored light of baked regions (docs/LIGHT_VOLUME.md). A region is a box of the map with a grid of points in the
// air over it; each point holds how much of the sky its sides see and how bright the surfaces around it are under the
// sky and under the sun at every hour of the day (written by tools/checks/light-bake.mjs from a path tracer). Inside a
// box the lit built-in materials take their indirect light from it:
//   - the hemisphere light and the environment's diffuse part become the open sky's light x the share of the sky the
//     surface sees, plus what the surfaces hiding the rest send back (of the sky's light and of the sun's);
//   - the environment's mirror part stays where the mirrored ray would see sky and becomes the surroundings' light
//     where it would not.
// Outside every box, and until the files have arrived, the light is the engine's own; a box's edge blends over `edge`
// metres. Lamps are not in the store: from sunset to night the stored light fades out and the night is the engine's own.
//
//   installLightVolumeChunks();     // before any lit material compiles: the code goes into three's light chunks, so
//                                   // every built-in lit material has it (chunk text is not in three's program key)
//   const lv = new LightVolume({ regions: ['atlanta/light/peachtree'], tier: 'desktop', offset: world.offset });
//   lv.load();                      // any time later: fetches `<region>-<tier>.json` and the data file it names
//   lv.update(atmosphere);          // per frame: the bounce of this hour, the sun's light
// MapWorld does all four with `lightVolume: { regions, tier }`. The module is not in the render layer's index: a page
// carries it only when that option asks (a dynamic import).
//
// A material's shader can test `#ifdef ENGINE_LIGHT_VOLUME` and read `engineLvK` (0 outside the boxes .. 1 inside)
// after <lights_fragment_begin> to leave out its own stand-in for sky occlusion there (Buildings.js does).
//
// The store, per point, two RGBA8 texels (the second in the upper half of the 3D texture's depth), eight numbers:
//   sky seen   by a face looking up (texel 0 r) and by the four faces looking along +x, -x, +z, -z (x 2; texel 0 g, b,
//              a and texel 1 r), each the share of the open sky's light on a face looking up. A face looking down sees
//              none; a face in between blends its sides by the squares of its normal, then leans to up or down. (The
//              bake sets each so that seen + (1 - seen) x the point's bounce of the sky is the traced sky light on
//              that face: the sky's part is exact on the five faces, whatever side the bounce comes from.)
//   bounce     three components c (texel 1 g, b, a) of the radiance of what is not sky: under a sky of radiance 1
//              (dot(c, sky weights) + bias) and under a sun of irradiance 1 at the hour (dot(c, that hour's weights)
//              + bias). A face gets it x the share of its view that is not sky, and the sun's x (1 + lean . n): one
//              lean per region and hour, toward the side the sun lights.
// The grid: `cell` m apart in x and z from the box's corner, `layers` heights at y0 + lift + rise x (base^i - 1): close
// together near the ground, far apart above the roofs; a region picks its own.
import * as THREE from 'three';

/** Baked boxes a page can hold at once (the shader's loop). */
export const LIGHT_VOLUME_MAX = 4;

// cloneUniforms (run when a built-in material's program is built) clones textures: this one returns itself, so every
// material keeps the shared one; the other uniforms are Float32Arrays, kept by reference.
class SharedData3DTexture extends THREE.Data3DTexture {
  clone() { return this; }
}

let SH = null;
function shared() {
  if (SH) return SH;
  const tex = new SharedData3DTexture(new Uint8Array(8), 1, 1, 2);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false; tex.unpackAlignment = 1; tex.name = 'engineLvTex'; tex.needsUpdate = true;
  const f = (n) => new Float32Array(n), M = LIGHT_VOLUME_MAX;
  SH = { tex, box: f(4 * M), at: f(4 * M), skyW: f(4 * M), sunW: f(4 * M), lean: f(4 * M), tint: f(4 * M), size: f(4), sun: f(4), up: f(M) };
  SH.uniforms = {
    engineLvTex: { value: tex }, engineLvBox: { value: SH.box }, engineLvAt: { value: SH.at }, engineLvSkyW: { value: SH.skyW },
    engineLvSunW: { value: SH.sunW }, engineLvLean: { value: SH.lean }, engineLvTint: { value: SH.tint }, engineLvSize: { value: SH.size },
    engineLvSun: { value: SH.sun }, engineLvUp: { value: SH.up },
  };
  clear();
  return SH;
}
function clear() { // no box anywhere: the shader's k is 0
  for (let i = 0; i < LIGHT_VOLUME_MAX; i++) { SH.box.set([0, 0, 1, 0], i * 4); SH.at.set([-1, -1, 0, 1], i * 4); }
  SH.size.set([1, 1, 0.5, 0]); SH.sun.fill(0);
}

/** The shared uniform objects (engineLvTex, engineLvBox, ...), for a lights: true ShaderMaterial that includes three's light chunks. */
export function lightVolumeUniforms() { return shared().uniforms; }

const M = LIGHT_VOLUME_MAX;
/** Atmosphere.darkness from which the stored light fades out, and where it is gone (the sun on the horizon: 0.35). */
const NIGHT = [0.35, 0.9];
const PARS = /* glsl */`
#define ENGINE_LIGHT_VOLUME
uniform highp sampler3D engineLvTex;
uniform vec4 engineLvBox[ ${M} ];  // a box: x0, z0 (world), 1 / cell, its first texel along x in the texture
uniform vec4 engineLvAt[ ${M} ];   // its cells along x and z and its layers (count - 1), 1 / log( base )
uniform vec4 engineLvSkyW[ ${M} ]; // the bounce's components to the radiance under the sky, and a bias
uniform vec4 engineLvSunW[ ${M} ]; // ... and under the sun, at this hour
uniform vec4 engineLvLean[ ${M} ]; // the sun's bounce leans to this side, at this hour; w: the lowest layer's height (world)
uniform vec4 engineLvTint[ ${M} ]; // the bounce's colour; w: 1 / rise
uniform vec4 engineLvSize;         // 1 / the texture's width, height and depth; 1 / edge (m)
uniform float engineLvUp[ ${M} ];  // how far above itself a face looking up reads, below itself one looking down (m)
uniform vec4 engineLvSun;          // the sun's light (0 while the key light is not the sun); w: how much of the stored light applies (1 by day, 0 at night)
// A surface reads the air half a cell off it along its normal (a wall: the street's points, not the building's) and
// engineLvUp m above or below itself (0.25; more in a region with decks, so that a deck's top reads above the slab); a
// tree's leaves and bark 2 m further: the air beside the crown, not the points inside it, which the grid cannot follow.
#ifdef VEG_LIGHTING
	#define ENGINE_LV_FAR 2.0
#else
	#define ENGINE_LV_FAR 0.0
#endif
// The stored light at p for a surface facing n (world): 0 where no box is, up to 1 inside one; the two texels and the box
float engineLvRead( vec3 p, vec3 n, out vec4 t0, out vec4 t1, out int box ) {
	float k = 0.0; vec3 uvw = vec3( 0.0 ); box = 0; t0 = vec4( 0.0 ); t1 = vec4( 0.0 );
	for ( int i = 0; i < ${M}; i ++ ) {
		vec4 b = engineLvBox[ i ], a = engineLvAt[ i ];
		vec2 g = ( p.xz - b.xy ) * b.z;
		vec2 e = min( g, a.xy - g ) / b.z * engineLvSize.w;
		float ki = clamp( min( e.x, e.y ), 0.0, 1.0 );
		if ( ki > k ) {
			k = ki; box = i;
			g = clamp( g + n.xz * ( 0.5 + ENGINE_LV_FAR * b.z ), vec2( 0.0 ), a.xy );
			float l = clamp( log( max( ( p.y + ( engineLvUp[ i ] + ENGINE_LV_FAR ) * n.y - engineLvLean[ i ].w ) * engineLvTint[ i ].w + 1.0, 0.01 ) ) * a.w, 0.0, a.z );
			uvw = vec3( ( b.w + g.x + 0.5 ) * engineLvSize.x, ( g.y + 0.5 ) * engineLvSize.y, ( l + 0.5 ) * engineLvSize.z );
		}
	}
	k *= k * ( 3.0 - 2.0 * k ) * engineLvSun.w;
	if ( k > 0.0 ) { t0 = texture( engineLvTex, uvw ); t1 = texture( engineLvTex, uvw + vec3( 0.0, 0.0, 0.5 ) ); }
	return k;
}
// The share of the open sky's light (on a face looking up) that a face looking along n gets
float engineLvSeen( vec4 t0, vec4 t1, vec3 n ) {
	vec2 q = n.xz * n.xz;
	float side = 0.5 * ( q.x * ( n.x > 0.0 ? t0.g : t0.b ) + q.y * ( n.z > 0.0 ? t0.a : t1.r ) ) / max( q.x + q.y, 1e-4 );
	return clamp( side + n.y * ( n.y > 0.0 ? t0.r - side : side ), 0.0, 1.0 );
}
`;
// after the hemisphere light, in <lights_fragment_begin>
const DIFFUSE = /* glsl */`#if defined( RE_IndirectDiffuse )
	vec3 engineLvN = inverseTransformDirection( geometryNormal, viewMatrix ), engineLvDir = geometryNormal;
	vec3 engineLvShare = vec3( 1.0 ), engineLvBack = vec3( 0.0 ), engineLvSunBack = vec3( 0.0 );
	vec4 engineLvT0, engineLvT1; int engineLvI;
	float engineLvK = engineLvRead( ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition, engineLvN, engineLvT0, engineLvT1, engineLvI );
	if ( engineLvK > 0.0 ) {
		float engineLvV = engineLvSeen( engineLvT0, engineLvT1, engineLvN );
		// what is not sky sends back: of the sky's light (a share of it), of the sun's (as light on a face that sees no sky)
		engineLvBack = engineLvTint[ engineLvI ].rgb * max( dot( engineLvT1.gba, engineLvSkyW[ engineLvI ].xyz ) + engineLvSkyW[ engineLvI ].w, 0.0 );
		engineLvSunBack = engineLvTint[ engineLvI ].rgb * PI * engineLvSun.rgb * max( dot( engineLvT1.gba, engineLvSunW[ engineLvI ].xyz ) + engineLvSunW[ engineLvI ].w, 0.0 );
		engineLvShare = engineLvV + ( 1.0 - engineLvV ) * engineLvBack; // of the open sky's light: seen, and sent back
		vec3 engineLvE = ( 1.0 - engineLvV ) * max( 1.0 + dot( engineLvLean[ engineLvI ].xyz, engineLvN ), 0.0 ) * engineLvSunBack;
		#if ( NUM_HEMI_LIGHTS > 0 )
			engineLvE += hemisphereLights[ 0 ].skyColor * engineLvShare;
		#endif
		irradiance = mix( irradiance, engineLvE, engineLvK );
		engineLvShare = mix( vec3( 1.0 ), engineLvShare, engineLvK );
		engineLvDir = normalize( mix( geometryNormal, viewMatrix[ 1 ].xyz, 0.999 * engineLvK ) ); // the environment's light on a face looking up
	}
#endif
`;
// before the indirect light is applied, in <lights_fragment_end>
const MIRROR = /* glsl */`#if defined( RE_IndirectSpecular )
	if ( engineLvK > 0.0 ) {
		// the mirror light: the sky where the mirrored ray would see it, else what the surfaces around send
		vec3 engineLvR = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
		float engineLvM = mix( 1.0, clamp( engineLvSeen( engineLvT0, engineLvT1, engineLvR ) / ( 0.51 + 0.5 * engineLvR.y ), 0.0, 1.0 ), engineLvK );
		vec3 engineLvAround = engineLvBack * iblIrradiance + engineLvSunBack * max( 1.0 + dot( engineLvLean[ engineLvI ].xyz, engineLvR ), 0.0 );
		#if ( NUM_HEMI_LIGHTS > 0 )
			engineLvAround += engineLvBack * hemisphereLights[ 0 ].skyColor;
		#endif
		radiance = radiance * engineLvM + engineLvAround * RECIPROCAL_PI * ( 1.0 - engineLvM );
		clearcoatRadiance *= engineLvM;
		iblIrradiance *= engineLvShare;
	}
#endif
`;
const A_BEGIN = '#if defined( RE_IndirectSpecular )\n\tvec3 radiance = vec3( 0.0 );', A_MAPS = 'iblIrradiance += getIBLIrradiance( geometryNormal );';

let installed = null;
/**
 * Put the stored light into three's light chunks (once; before the lit materials compile) and its uniforms into the
 * built-in materials' templates. False, with a warning, when three's chunks are not the ones this was written for.
 */
export function installLightVolumeChunks() {
  if (installed !== null) return installed;
  const C = THREE.ShaderChunk, one = (s, a) => typeof s === 'string' && s.includes(a) && s.indexOf(a) === s.lastIndexOf(a);
  if (!one(C.lights_fragment_begin, A_BEGIN) || !one(C.lights_fragment_maps, A_MAPS) || typeof C.lights_fragment_end !== 'string' || typeof C.lights_pars_begin !== 'string'
    || !C.lights_fragment_begin.includes('vec3 geometryPosition = - vViewPosition;')) {
    console.warn('[render] light volume: three.js light chunks changed, the stored light is off');
    return (installed = false);
  }
  C.lights_pars_begin += PARS;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(A_BEGIN, DIFFUSE + A_BEGIN);
  C.lights_fragment_maps = C.lights_fragment_maps.replace(A_MAPS, 'iblIrradiance += getIBLIrradiance( engineLvDir );');
  C.lights_fragment_end = MIRROR + C.lights_fragment_end;
  const U = shared().uniforms;
  for (const k in THREE.ShaderLib) {
    const u = THREE.ShaderLib[k].uniforms;
    if (u && u.hemisphereLights && !u.engineLvTex) Object.assign(u, U);
  }
  return (installed = true);
}

const gunzip = async (buf) => { // the data files are gzip (a host may also have unpacked them on the way)
  const b = new Uint8Array(buf);
  return b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
};

export class LightVolume {
  /**
   * @param {object} o
   * @param {string[]} o.regions  each baked region's URL without its `-<tier>.json` ending (at most LIGHT_VOLUME_MAX)
   * @param {'desktop'|'mobile'} [o.tier='desktop']  which of a region's two grids to fetch
   * @param {{x: number, z: number}} [o.offset]  the world's origin in the bake frame (MapWorld.offset)
   * @param {number} [o.edge=32]  metres over which a box's edge blends to the engine's own light
   */
  constructor(o = {}) {
    this.regions = (o.regions || []).slice(0, LIGHT_VOLUME_MAX);
    this.tier = o.tier || 'desktop';
    this.offset = o.offset || { x: 0, z: 0 };
    this.edge = o.edge ?? 32;
    /** The regions that have arrived: their headers (light-bake.mjs pack), in the texture's order. */
    this.loaded = [];
    /** Bytes fetched (as sent) and bytes of the texture on the GPU. */
    this.stats = { fetched: 0, texture: 0 };
    this._sh = shared();
    this._on = true;
  }

  /** Fetch the regions (each a header and one data file) and put them in the shared texture. Resolves when all have arrived or failed (warned). */
  async load() {
    if (!this._loading) this._loading = Promise.all(this.regions.map(async (base) => {
      try {
        const head = await (await fetch(`${base}-${this.tier}.json`)).json(), url = new URL(head.data, new URL(`${base}-${this.tier}.json`, location.href));
        const raw = await (await fetch(url)).arrayBuffer(), data = await gunzip(raw), G = this.loaded[0];
        if (data.length !== head.nx * head.nz * head.layers * 8) throw new Error('size');
        this.stats.fetched += raw.byteLength;
        this.loaded.push({ ...head, texels: data });
        this._pack();
      } catch (e) { console.warn(`[render] light volume: ${base} (${this.tier}) not loaded`, e); }
    }));
    return this._loading;
  }

  // the arrived regions side by side along x in one texture
  _pack() {
    const S = this._sh, R = this.loaded, W = R.reduce((s, r) => s + r.nx, 0), Hh = Math.max(...R.map((r) => r.nz)), L = Math.max(...R.map((r) => r.layers)), D = 2 * L, img = new Uint8Array(W * Hh * D * 4);
    let x0 = 0;
    for (const r of R) { // (a region's second texels start at half the depth, whatever its own layers)
      for (let d = 0; d < 2 * r.layers; d++) for (let z = 0; z < r.nz; z++) img.set(r.texels.subarray((d * r.nz + z) * r.nx * 4, (d * r.nz + z + 1) * r.nx * 4), (((d < r.layers ? d : d - r.layers + L) * Hh + z) * W + x0) * 4);
      r.at = x0; x0 += r.nx;
    }
    S.tex.dispose(); // (new storage: the size changed)
    S.tex.image = { data: img, width: W, height: Hh, depth: D };
    S.tex.needsUpdate = true;
    this.stats.texture = img.length;
    this._boxes();
  }

  // the boxes into the uniforms (none while switched off)
  _boxes() {
    const S = this._sh, R = this.loaded, im = S.tex.image;
    clear();
    this._hour = NaN;
    if (!this._on || !R.length) return;
    R.forEach((r, i) => {
      S.box.set([r.box[0] - this.offset.x, r.box[1] - this.offset.z, 1 / r.cell, r.at], i * 4);
      S.at.set([r.nx - 1, r.nz - 1, r.layers - 1, 1 / Math.log(r.base)], i * 4);
      S.skyW.set([...r.sky.map((w, k) => w * r.range[k]), r.sky.reduce((s, w, k) => s + w * r.lo[k], 0)], i * 4);
      S.tint.set([...r.tint, 1 / r.rise], i * 4);
      S.lean[i * 4 + 3] = r.y0 + r.lift;
      S.up[i] = r.up ?? 0.25;
    });
    S.size.set([1 / im.width, 1 / im.height, 1 / im.depth, 1 / this.edge]);
  }

  /** False: the engine's own light everywhere (what has arrived stays, for switching back). */
  get enabled() { return this._on; }
  set enabled(v) { this._on = !!v; this._boxes(); }

  /** Per frame: the sun's light and the bounce of this hour. */
  update(atmo) {
    const S = this._sh, sun = atmo.sun, key = atmo.lightDir.distanceToSquared(atmo.sunDir) < 1e-6 ? sun.intensity : 0;
    S.sun[0] = sun.color.r * key; S.sun[1] = sun.color.g * key; S.sun[2] = sun.color.b * key;
    // (lamps are not in the store, and at night they are the street's light: from sunset to night the stored light
    // gives way to the engine's own)
    const d = Math.min(1, Math.max(0, (atmo.darkness - NIGHT[0]) / (NIGHT[1] - NIGHT[0])));
    S.sun[3] = this._on && this.loaded.length ? 1 - d * d * (3 - 2 * d) : 0;
    if (atmo.hours === this._hour || !this._on) return;
    this._hour = atmo.hours;
    this.loaded.forEach((r, i) => {
      const n = r.sun.length - 1, f = Math.min(1, Math.max(0, (atmo.hours - r.day[0]) / (r.day[1] - r.day[0]))) * n, a = Math.min(n - 1, Math.floor(f)), t = f - a;
      let bias = 0;
      for (let k = 0; k < 3; k++) { const w = r.sun[a][k] * (1 - t) + r.sun[a + 1][k] * t; S.sunW[i * 4 + k] = w * r.range[k]; bias += w * r.lo[k]; S.lean[i * 4 + k] = r.lean[a][k] * (1 - t) + r.lean[a + 1][k] * t; }
      S.sunW[i * 4 + 3] = bias;
    });
  }

  /** Back to the engine's own light everywhere; the texture's storage freed. */
  dispose() {
    clear();
    this.loaded = [];
    this._sh.tex.dispose();
    this._sh.tex.image = { data: new Uint8Array(8), width: 1, height: 1, depth: 2 };
    this._sh.tex.needsUpdate = true;
  }
}
