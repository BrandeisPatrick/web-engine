// Cumulus clouds baked into a map of the sky (Atmosphere `cloudStyle: 'cumulus'`).
//
// A layer of clouds with real depth (flat bases, domed tops, billows lit by the sun and shaded by each other) needs
// dozens of steps per ray: far too much for every sky pixel of every frame. Clouds hardly change, though, so the march
// is done once per direction into a map of the upper hemisphere, and the sky shader reads one texel. The next map is
// marched a few columns per frame and faded in, and only once the camera, the wind or the sun has moved far enough for
// it to matter; between two bakes the sky shader shifts the map by the camera's and the wind's movement since.
//
// The map holds light, not colours: r = sunlight reaching the cloud, g = sky light, b = sunlight leaking forward
// through thin edges, a = coverage (r, g, b premultiplied), so the hour's colours apply without a new bake.
// Layout: u = azimuth / 360 degrees, v = sqrt(sine of the elevation) (more rows near the horizon, where clouds pile up).
import * as THREE from 'three';

/** Gains of the map's r, g and b channels (8 bits hold 0..1). */
export const CLOUD_GAIN = [1.5, 1.6, 1.0];

const VERT = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

// tileable cellular noise, 1 at the cells' centres: r = 4 + 8 + 16 cells per tile (billows), g = 8 + 16 + 32 (their relief)
const BILLOW = /* glsl */`
precision highp float;
uniform float uSlice, uSize;
out vec4 o;
vec3 hash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float cells( vec3 p, float n ) {
	p *= n;
	vec3 i = floor( p ), f = p - i;
	float m = 1.0;
	for ( int z = -1; z <= 1; z ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
		vec3 c = vec3( x, y, z ), r = c + hash( mod( i + c, n ) + n ) - f;
		m = min( m, dot( r, r ) );
	}
	return 1.0 - sqrt( m );
}
void main() {
	vec3 p = vec3( gl_FragCoord.xy, uSlice + 0.5 ) / uSize;
	float a = cells( p, 4.0 ), b = cells( p, 8.0 ), c = cells( p, 16.0 ), d = cells( p, 32.0 );
	o = vec4( a * 0.6 + b * 0.28 + c * 0.12, b * 0.5 + c * 0.32 + d * 0.18, 0.0, 1.0 );
}`;

const MARCH = /* glsl */`
precision highp float;
precision highp sampler3D;
uniform sampler2D tPlan;
uniform sampler3D tBillow;
uniform vec2 uRes, uAt;             // the map's size; the camera in the clouds' own (drifting) metres
uniform float uBase, uDeep, uScale, uThr;
uniform vec3 uSun, uGain;
out vec4 o;
// how far a column lies inside a cloud: 0 at its edge, 1 well inside (the coverage noise over the threshold)
float inside( vec2 xz ) {
	vec2 q = xz * uScale;
	return ( textureLod( tPlan, q, 2.5 ).r * 0.64 + textureLod( tPlan, q * 2.7 + vec2( 0.37, 0.71 ), 2.5 ).r * 0.36 - uThr ) * 3.4;
}
// density at p (y: metres over the base), h = p.y / uDeep, s = inside( p.xz )
float density( vec3 p, float h, float s, bool fine ) {
	float d = min( s, 1.05 ) - 0.62 * h * h;
	if ( d <= 0.0 ) return 0.0;
	float up = smoothstep( 0.0, 0.3, h );
	d -= ( 1.0 - texture( tBillow, p / 2300.0 ).r ) * ( 0.22 + 0.95 * up );
	if ( d <= -0.05 ) return 0.0;
	if ( fine ) d += ( texture( tBillow, p / 760.0 + 0.37 ).g - 0.62 ) * ( 0.22 + 0.3 * up );
	return clamp( d * 8.0, 0.0, 1.0 ) * smoothstep( 0.0, 0.035, h );
}
void main() {
	vec2 uv = gl_FragCoord.xy / uRes;
	float az = ( uv.x - 0.5 ) * 6.28318531, sy = max( uv.y * uv.y, 0.012 ), cy = sqrt( 1.0 - sy * sy );
	vec3 dir = vec3( cos( az ) * cy, sy, sin( az ) * cy );
	o = vec4( 0.0 );
	float t0 = uBase / sy, len = min( uDeep / sy, 9000.0 ), dt = max( len / float( STEPS ), 34.0 );
	float t = 0.0, st = dt, out0 = 0.0;    // coarse steps to the first cloud, quarter steps in it (no dither, no slices)
	float T = 1.0;
	vec3 L = vec3( 0.0 );
	for ( int i = 0; i < STEPS; i ++ ) {
		if ( t > len || T < 0.02 ) break;
		vec3 p = vec3( uAt.x, 0.0, uAt.y ) + dir * ( t0 + t );
		p.y = sy * t;
		float h = p.y / uDeep, s = inside( p.xz );
		if ( s < -0.7 ) { t += dt * 2.5; st = dt; continue; }
		float d = s > 0.0 ? density( p, h, s, true ) : 0.0;
		if ( d > 0.003 ) {
			if ( st == dt && t > 0.0 ) { t -= dt * 0.75; st = dt * 0.25; out0 = 0.0; continue; }
			out0 = 0.0;
			float od = 0.0, r = 45.0, last = 0.0;
			for ( int k = 0; k < LIGHTS; k ++ ) {
				vec3 q = p + uSun * r;
				float hq = q.y / uDeep;
				if ( hq > 1.0 ) break;
				float sq = inside( q.xz );
				if ( sq > 0.0 ) od += density( q, hq, sq, k < 2 ) * ( r - last );
				last = r; r *= 2.15;
			}
			od *= 0.02;
			float a = 1.0 - exp( -d * st * 0.024 );
			float sun = 0.72 * exp( -od ) + 0.3 * exp( -od * 0.2 ); // (the second term: light scattered many times)
			L += T * a * vec3( sun * ( 0.72 + 0.4 * h ), ( 0.66 + 0.75 * h ) * ( 1.0 - 0.25 * min( s, 1.0 ) ), exp( -od * 1.6 ) * ( 1.0 - 0.75 * d ) );
			T *= 1.0 - a;
		} else if ( st < dt ) { out0 += 1.0; if ( out0 > 6.0 ) st = dt; }
		t += st;
	}
	o = vec4( L / uGain, 1.0 - T );
}`;

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export class CloudMap {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Texture} plan  the coverage noise (makeCloudTexture)
   * @param {{ width?: number, height?: number, steps?: number, lights?: number, slices?: number, fade?: number }} [o]
   *   map size in texels, steps along the view ray and toward the sun, frames one bake is spread over, seconds of fade
   */
  constructor(renderer, plan, o = {}) {
    this.renderer = renderer;
    this.width = o.width ?? 4096; this.height = o.height ?? 512;
    this.slices = Math.max(1, o.slices ?? 256); this.fade = o.fade ?? 1.6;
    this.deep = 980; this.base = 1280; this.scale = 1 / 11800;
    const rt = (name) => {
      const t = new THREE.WebGLRenderTarget(this.width, this.height, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      t.texture.name = name;
      return t;
    };
    /** Two maps: `front` is shown, the other is baked behind it and faded in. state: where each was baked from. */
    this.maps = [rt('cloudMap0'), rt('cloudMap1')];
    this.state = [0, 1].map(() => ({ x: 0, z: 0, y: 0, sun: new THREE.Vector3(), thr: -1 }));
    this.front = 0;
    this.column = -1;  // columns of the back map done; -1: not baking
    this.mix = 0;      // of the back map, 0..1
    this.ready = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.billow = null;
    this.material = new THREE.RawShaderMaterial({
      name: 'cloudMap', glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: MARCH, depthTest: false, depthWrite: false,
      defines: { STEPS: o.steps ?? 96, LIGHTS: o.lights ?? 5 },
      uniforms: {
        tPlan: { value: plan }, tBillow: { value: null }, uRes: { value: new THREE.Vector2(this.width, this.height) }, uAt: { value: new THREE.Vector2() },
        uBase: { value: 1 }, uDeep: { value: 1 }, uScale: { value: 1 }, uThr: { value: 1 }, uSun: { value: new THREE.Vector3(0, 1, 0) },
        uGain: { value: new THREE.Vector3(...CLOUD_GAIN) },
      },
    });
    this._lost = () => { this.ready = false; if (this.billow) { this.billow.dispose(); this.billow = null; } };
    renderer.domElement?.addEventListener?.('webglcontextrestored', this._lost);
  }

  /** Render `fn` with the renderer's state put back after it. */
  _draw(fn) {
    const r = this.renderer, target = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    const { autoClear } = r, xr = r.xr.enabled, sh = r.shadowMap.autoUpdate;
    r.autoClear = false; r.xr.enabled = false; r.shadowMap.autoUpdate = false;
    fn(r);
    r.autoClear = autoClear; r.xr.enabled = xr; r.shadowMap.autoUpdate = sh;
    r.setRenderTarget(target, face, mip);
  }

  _makeBillow() {
    const n = 64, t = this.billow = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping;
    t.texture.name = 'cloudBillow';
    const m = new THREE.RawShaderMaterial({ name: 'cloudBillow', glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: BILLOW, depthTest: false, depthWrite: false, uniforms: { uSlice: { value: 0 }, uSize: { value: n } } });
    this.quad.material = m;
    this._draw((r) => { for (let i = 0; i < n; i++) { m.uniforms.uSlice.value = i; r.setRenderTarget(t, i); r.render(this.scene, this.camera); } });
    m.dispose();
    this.material.uniforms.tBillow.value = t.texture;
  }

  /** March columns x0..x1 of map i from its own state. */
  _march(i, x0, x1) {
    if (!this.billow) this._makeBillow();
    const rt = this.maps[i], s = this.state[i], u = this.material.uniforms;
    u.uAt.value.set(s.x, s.z); u.uBase.value = Math.max(this.base - s.y, 60); u.uDeep.value = this.deep; u.uScale.value = this.scale; u.uThr.value = s.thr;
    u.uSun.value.copy(s.sun); u.uSun.value.y = Math.max(s.sun.y, 0.09); u.uSun.value.normalize(); // (a sun on the horizon still lights the sides)
    rt.scissorTest = true; rt.scissor.set(x0, 0, x1 - x0, this.height);
    this.quad.material = this.material;
    this._draw((r) => { r.setRenderTarget(rt); r.render(this.scene, this.camera); });
  }

  _take(i, now) { const s = this.state[i]; s.x = now.x; s.z = now.z; s.y = now.y; s.thr = now.thr; s.sun.copy(now.sun); }

  /** Bake the whole map now (the first one, a jump in time or weather). */
  bake(now) {
    this._take(this.front, now);
    this._march(this.front, 0, this.width);
    this.column = -1; this.mix = 0; this.ready = true;
  }

  /** How far the shown map is from `now`: 1 = time for the next one. */
  _age(now) {
    const s = this.state[this.column < 0 && this.mix === 0 ? this.front : 1 - this.front];
    return Math.max(Math.hypot(now.x - s.x, now.z - s.z) / 160, Math.abs(now.y - s.y) / 60, Math.acos(Math.min(1, s.sun.dot(now.sun))) / 0.009, Math.abs(now.thr - s.thr) / 0.012);
  }

  /** The hour or the weather was set: bake at once when it jumped (`now`: { x, z, y, thr, sun }, x and z with the wind). */
  sync(now) { if (!this.ready || this._age(now) > 8) this.bake(now); }

  /** Per frame: carry on with the next map, or start one when it is due. Costs nothing while neither is needed. */
  update(now, dt) {
    if (this.renderer.dry) return; // (Engine warmUp's dry frames issue no draws: the columns marched in them would stay empty)
    if (!this.ready) { this.bake(now); return; }
    const back = 1 - this.front;
    if (this.column >= 0) {
      // twice the columns when the sky changes faster than the bake can follow (a clock that runs fast)
      const x1 = Math.min(this.width, this.column + Math.ceil(this.width / this.slices) * (this._age(now) > 2 ? 2 : 1));
      this._march(back, this.column, x1);
      this.column = x1;
      if (x1 === this.width) { this.column = -1; this._t = 0; this.mix = 1e-4; }
    } else if (this.mix > 0) {
      this._t += dt;
      this.mix = Math.max(1e-4, smooth(this._t / this.fade));
      if (this._t >= this.fade) { this.front = back; this.mix = 0; }
    } else if (this._age(now) > 1) { this._take(back, now); this.column = 0; }
  }

  /** Write the maps, their mix and their shift since they were baked into the sky's uniforms (`still`: no shift). */
  apply(u, now, still = false) {
    const mid = this.base + this.deep * 0.3;
    u.tCloudMap0.value = this.maps[this.front].texture; u.tCloudMap1.value = this.maps[1 - this.front].texture;
    u.uCloudMix.value = this.mix;
    [u.uCloudShift0.value, u.uCloudShift1.value].forEach((v, k) => {
      const s = this.state[k ? 1 - this.front : this.front];
      if (still) v.set(0, 0, mid); else v.set(now.x - s.x, now.z - s.z, Math.max(mid - s.y, 60));
    });
    u.uCloudMid.value = mid;
  }

  dispose() {
    this.renderer.domElement?.removeEventListener?.('webglcontextrestored', this._lost);
    for (const m of this.maps) m.dispose();
    if (this.billow) this.billow.dispose();
    this.material.dispose(); this.quad.geometry.dispose();
  }
}
