import{a_ as oe,aZ as ne,bg as se,bi as ce,aS as ue,aP as le,U as $,n as P,S as V,cX as fe,I as W,L as be,z as pe,df as me,i as de,eY as ve,cz as he,eQ as X,l as q,bP as J,ah as G,b as Y,aO as ge,s as xe,cJ as Q,aH as we,cH as ye}from"./three.core-BG5Iv3B7.js";const k={options:{enabled:!1,family:"auto",measure:!1,log:!0},stats:null,configure(e={}){return Object.assign(this.options,e),this}};let F=0;const z=["rgb","rgba","rg","r"],Z={bc:{rgb:{format:le,bytes:8,ext:"WEBGL_compressed_texture_s3tc",name:"BC1"},rgba:{format:ue,bytes:16,ext:"WEBGL_compressed_texture_s3tc",name:"BC3"},rg:{format:ce,bytes:16,ext:"EXT_texture_compression_rgtc",name:"BC5"},r:{format:se,bytes:8,ext:"EXT_texture_compression_rgtc",name:"BC4"}},etc:{rgb:{format:ne,bytes:8,ext:"WEBGL_compressed_texture_etc",name:"ETC2"},rgba:{format:oe,bytes:16,ext:"WEBGL_compressed_texture_etc",name:"ETC2+EAC"},rg:{format:"COMPRESSED_RG11_EAC",bytes:16,ext:"WEBGL_compressed_texture_etc",name:"EAC RG11"},r:{format:"COMPRESSED_R11_EAC",bytes:8,ext:"WEBGL_compressed_texture_etc",name:"EAC R11"}}},R=new Map;function Me(e,t){if(!z.includes(t))throw new Error(`markCompressible: kind '${t}' (want ${z.join(", ")})`);return k.options.enabled&&e&&!e.isCompressedTexture&&(R.has(e)||e.addEventListener("dispose",()=>R.delete(e)),R.get(e)!=="rgba"&&R.set(e,t)),e}function Fe(e){if(!k.options.enabled||!e)return e;const t=new Set;return e.traverse(n=>{for(const r of[].concat(n.material||[]))if(!(!r||t.has(r))){t.add(r);for(const i of["map","normalMap","roughnessMap","metalnessMap","aoMap","emissiveMap"])r[i]&&(r[i].name||(r[i].name=`${r.name||"material"}.${i}`),Me(r[i],i==="map"&&(r.transparent||r.alphaTest>0||r.alphaHash)?"rgba":"rgb"))}}),e}function ee(e,t=k.options.family){const n=e.getContext(),r=(n.getSupportedExtensions()||[]).filter(p=>/compressed_texture|texture_compression/i.test(p)),i=p=>r.includes(p)&&!!e.extensions.get(p),u=i("WEBGL_compressed_texture_s3tc")&&i("WEBGL_compressed_texture_s3tc_srgb"),h=i("WEBGL_compressed_texture_etc");if(h){const p=e.extensions.get("WEBGL_compressed_texture_etc");for(const o of["COMPRESSED_R11_EAC","COMPRESSED_RG11_EAC"])o in n||Object.defineProperty(n,o,{value:p[o]})}if(typeof WebGL2RenderingContext>"u"||!(n instanceof WebGL2RenderingContext))return{family:null,exposed:r,reason:"not WebGL2"};const a=t==="etc"?h?"etc":null:t==="bc"?u?"bc":null:u?"bc":h?"etc":null;return{family:a,exposed:r,reason:a?"":`no ${t==="auto"?"BC or ETC2":t.toUpperCase()} formats exposed`}}const te=`
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,Ce=`
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uSrc;
uniform int uLevel;
uniform ivec2 uSize;   // the level's size in texels
uniform ivec2 uOrigin; // the level's corner in the target
uniform bool uSrgb;
vec4 px[16];           // the block's texels, 0..255, row-major (i = y * 4 + x)
vec3 toSrgb(vec3 l) { l = clamp(l, 0.0, 1.0); return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l)); }
void load(ivec2 b) {
  for (int i = 0; i < 16; i++) {
    vec4 c = texelFetch(uSrc, min(b * 4 + ivec2(i & 3, i >> 2), uSize - 1), uLevel);
    if (uSrgb) c.rgb = toSrgb(c.rgb);
    px[i] = floor(c * 255.0 + 0.5);
  }
}
// a 64-bit word as (low, high) 32 bits: OR v in at bit 'at' (0 = the least significant)
uvec2 put(uvec2 w, uint v, int at) {
  if (at >= 32) w.y |= v << uint(at - 32);
  else { w.x |= v << uint(at); if (at > 0) w.y |= v >> uint(32 - at); }
  return w;
}
uint bswap(uint v) { return (v << 24) | ((v & 0xff00u) << 8) | ((v >> 8) & 0xff00u) | (v >> 24); }
`,_e=`
vec3 exp565(uint c) { uint r = c >> 11, g = (c >> 5) & 63u, b = c & 31u; return vec3(float((r << 3) | (r >> 2)), float((g << 2) | (g >> 4)), float((b << 3) | (b >> 2))); }
uint q565(vec3 c) {
  c = clamp(floor(c * vec3(31.0, 63.0, 31.0) / 255.0 + 0.5), vec3(0.0), vec3(31.0, 63.0, 31.0));
  return (uint(c.r) << 11) | (uint(c.g) << 5) | uint(c.b);
}
// indices (2 bits per texel, texel i at bit 2i) and squared error of endpoints a (index 0) and b (index 1)
float bc1Fit(uint ca, uint cb, out uint idx) {
  vec3 a = exp565(ca), b = exp565(cb), p2 = (2.0 * a + b) / 3.0, p3 = (a + 2.0 * b) / 3.0;
  float err = 0.0; idx = 0u;
  for (int i = 0; i < 16; i++) {
    vec3 c = px[i].rgb, d0 = c - a, d1 = c - b, d2 = c - p2, d3 = c - p3;
    float e = dot(d0, d0); uint k = 0u;
    float e1 = dot(d1, d1); if (e1 < e) { e = e1; k = 1u; }
    float e2 = dot(d2, d2); if (e2 < e) { e = e2; k = 2u; }
    float e3 = dot(d3, d3); if (e3 < e) { e = e3; k = 3u; }
    idx |= k << uint(2 * i); err += e;
  }
  return err;
}
// the endpoints that fit the indices best (least squares); false when every texel has the same weight
bool bc1Refine(uint idx, out vec3 a, out vec3 b) {
  float aa = 0.0, bb = 0.0, ab = 0.0; vec3 ax = vec3(0.0), bx = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    uint k = (idx >> uint(2 * i)) & 3u;
    float w = k == 0u ? 1.0 : k == 1u ? 0.0 : k == 2u ? 2.0 / 3.0 : 1.0 / 3.0, v = 1.0 - w;
    aa += w * w; bb += v * v; ab += w * v; ax += w * px[i].rgb; bx += v * px[i].rgb;
  }
  float det = aa * bb - ab * ab;
  if (abs(det) < 1e-3) return false;
  a = (ax * bb - bx * ab) / det; b = (bx * aa - ax * ab) / det;
  return true;
}
uvec2 bc1() {
  vec3 mu = vec3(0.0), lo = vec3(255.0), hi = vec3(0.0);
  for (int i = 0; i < 16; i++) { mu += px[i].rgb; lo = min(lo, px[i].rgb); hi = max(hi, px[i].rgb); }
  mu /= 16.0;
  mat3 cov = mat3(0.0);
  for (int i = 0; i < 16; i++) { vec3 d = px[i].rgb - mu; cov += mat3(d * d.x, d * d.y, d * d.z); }
  vec3 ax = hi - lo;
  if (dot(ax, ax) < 1e-6) ax = vec3(1.0);
  for (int it = 0; it < 6; it++) { vec3 n = cov * ax; float l = length(n); if (l < 1e-6) break; ax = n / l; }
  ax = normalize(ax);
  float t0 = 1e9, t1 = -1e9;
  for (int i = 0; i < 16; i++) { float t = dot(px[i].rgb - mu, ax); t0 = min(t0, t); t1 = max(t1, t); }
  vec3 e0 = mu + ax * t1, e1 = mu + ax * t0, ins = (e0 - e1) / 16.0;
  uint ca = q565(e0 - ins), cb = q565(e1 + ins), idx;
  float err = bc1Fit(ca, cb, idx);
  for (int it = 0; it < 2; it++) {
    vec3 a, b;
    if (!bc1Refine(idx, a, b)) break;
    uint na = q565(a), nb = q565(b), ni;
    if (na == ca && nb == cb) break;
    float e = bc1Fit(na, nb, ni);
    if (e >= err) break;
    err = e; ca = na; cb = nb; idx = ni;
  }
  if (all(lessThanEqual(hi - lo, vec3(8.0)))) { // near flat: the 565 pair whose 2/3 point brackets the mean
    vec3 q = floor(mu * vec3(31.0, 63.0, 31.0) / 255.0), m = vec3(31.0, 63.0, 31.0);
    vec3 A = min(q + 1.0, m), B = q;
    uint sa = (uint(A.r) << 11) | (uint(A.g) << 5) | uint(A.b), sb = (uint(B.r) << 11) | (uint(B.g) << 5) | uint(B.b), si;
    float e = bc1Fit(sa, sb, si);
    if (e < err) { err = e; ca = sa; cb = sb; idx = si; }
  }
  if (ca < cb) { uint t = ca; ca = cb; cb = t; idx ^= 0x55555555u; } // four-colour mode: colour 0 > colour 1
  else if (ca == cb) idx = 0u;
  return uvec2(ca | (cb << 16), idx);
}
// BC4 of channel ch: endpoints min / max, eight steps
uvec2 bc4(int ch) {
  float lo = 255.0, hi = 0.0;
  for (int i = 0; i < 16; i++) { lo = min(lo, px[i][ch]); hi = max(hi, px[i][ch]); }
  uvec2 w = uvec2(uint(hi) | (uint(lo) << 8), 0u);
  if (hi <= lo) return w;
  float s = 7.0 / (hi - lo);
  for (int i = 0; i < 16; i++) {
    uint k = uint(floor((px[i][ch] - lo) * s + 0.5));
    w = put(w, k == 7u ? 0u : k == 0u ? 1u : 8u - k, 16 + 3 * i);
  }
  return w;
}
uvec2 bc64() { // rgb: BC1, r: BC4
#ifdef KIND_R
  return bc4(0);
#else
  return bc1();
#endif
}
uvec4 bc128() { // rgba: BC4 alpha + BC1 colour (BC3), rg: BC4 red + BC4 green (BC5)
#ifdef KIND_RG
  return uvec4(bc4(0), bc4(1));
#else
  return uvec4(bc4(3), bc1());
#endif
}
`,Be=`
const ivec2 ETAB[8] = ivec2[8](ivec2(2, 8), ivec2(5, 17), ivec2(9, 29), ivec2(13, 42), ivec2(18, 60), ivec2(24, 80), ivec2(33, 106), ivec2(47, 183));
// the pixel j (0..7) of half 'sub' for a flip: flip 0 halves are 2 x 4 (left, right), flip 1 4 x 2 (top, bottom)
ivec2 halfPx(int flip, int sub, int j) { return flip == 0 ? ivec2(2 * sub + (j & 1), j >> 1) : ivec2(j & 3, 2 * sub + (j >> 2)); }
// best intensity table for a half with base colour b (0..255): its error, table and the two index bit planes
float etcHalf(vec3 b, int flip, int sub, out uint table, out uint msb, out uint lsb) {
  float best = 1e30; table = 0u; msb = 0u; lsb = 0u;
  for (int t = 0; t < 8; t++) {
    float s = float(ETAB[t].x), L = float(ETAB[t].y), e = 0.0; uint m = 0u, l = 0u;
    vec3 c0 = clamp(b + s, 0.0, 255.0), c1 = clamp(b + L, 0.0, 255.0), c2 = clamp(b - s, 0.0, 255.0), c3 = clamp(b - L, 0.0, 255.0);
    for (int j = 0; j < 8; j++) {
      ivec2 p = halfPx(flip, sub, j);
      vec3 c = px[p.y * 4 + p.x].rgb, d0 = c - c0, d1 = c - c1, d2 = c - c2, d3 = c - c3;
      float ek = dot(d0, d0); uint k = 0u; // raw codes: 0 +small, 1 +large, 2 -small, 3 -large
      float x = dot(d1, d1); if (x < ek) { ek = x; k = 1u; }
      x = dot(d2, d2); if (x < ek) { ek = x; k = 2u; }
      x = dot(d3, d3); if (x < ek) { ek = x; k = 3u; }
      uint at = uint(p.x * 4 + p.y);
      m |= (k >> 1) << at; l |= (k & 1u) << at; e += ek;
    }
    if (e < best) { best = e; table = uint(t); msb = m; lsb = l; }
  }
  return best;
}
vec3 exp5(ivec3 c) { return vec3((c << 3) | (c >> 2)); }
vec3 exp4(ivec3 c) { return vec3((c << 4) | c); }
// ETC2 RGB as a big-endian 64-bit word (high, low): differential / individual with both flips, and planar
uvec2 etc2() {
  float best = 1e30; uvec2 out64 = uvec2(0u);
  for (int flip = 0; flip < 2; flip++) {
    vec3 avg[2];
    for (int s = 0; s < 2; s++) { vec3 a = vec3(0.0); for (int j = 0; j < 8; j++) { ivec2 p = halfPx(flip, s, j); a += px[p.y * 4 + p.x].rgb; } avg[s] = a / 8.0; }
    ivec3 b1 = ivec3(floor(avg[0] * 31.0 / 255.0 + 0.5)), b2 = ivec3(floor(avg[1] * 31.0 / 255.0 + 0.5));
    ivec3 d = clamp(b2 - b1, -4, 3);
    bool clamped = any(notEqual(d, b2 - b1));
    b2 = b1 + d;
    uint t1, t2, m1, l1, m2, l2;
    float e = etcHalf(exp5(b1), flip, 0, t1, m1, l1) + etcHalf(exp5(b2), flip, 1, t2, m2, l2);
    if (e < best) {
      best = e;
      uvec3 du = uvec3(d + 8) & 7u, u1 = uvec3(b1); // the deltas as 3-bit two's complement
      out64 = uvec2((u1.r << 27) | (du.r << 24) | (u1.g << 19) | (du.g << 16) | (u1.b << 11) | (du.b << 8) | (t1 << 5) | (t2 << 2) | 2u | uint(flip),
        ((m1 | m2) << 16) | l1 | l2);
    }
    if (clamped) { // too far apart for the differential mode: 4-bit colours per half
      ivec3 a1 = ivec3(floor(avg[0] * 15.0 / 255.0 + 0.5)), a2 = ivec3(floor(avg[1] * 15.0 / 255.0 + 0.5));
      e = etcHalf(exp4(a1), flip, 0, t1, m1, l1) + etcHalf(exp4(a2), flip, 1, t2, m2, l2);
      if (e < best) {
        best = e;
        uvec3 u1 = uvec3(a1), u2 = uvec3(a2);
        out64 = uvec2((u1.r << 28) | (u2.r << 24) | (u1.g << 20) | (u2.g << 16) | (u1.b << 12) | (u2.b << 8) | (t1 << 5) | (t2 << 2) | uint(flip),
          ((m1 | m2) << 16) | l1 | l2);
      }
    }
  }
  // planar: c(x, y) = O + x (H - O) / 4 + y (V - O) / 4, least squares, 6 / 7 / 6 bits
  vec3 mu = vec3(0.0), sx = vec3(0.0), sy = vec3(0.0);
  for (int i = 0; i < 16; i++) { float x = float(i & 3) - 1.5, y = float(i >> 2) - 1.5; mu += px[i].rgb; sx += x * px[i].rgb; sy += y * px[i].rgb; }
  mu /= 16.0; sx /= 20.0; sy /= 20.0;
  vec3 O = mu - 1.5 * sx - 1.5 * sy, H = O + 4.0 * sx, V = O + 4.0 * sy, M = vec3(63.0, 127.0, 63.0);
  ivec3 qo = ivec3(clamp(floor(O * M / 255.0 + 0.5), vec3(0.0), M)), qh = ivec3(clamp(floor(H * M / 255.0 + 0.5), vec3(0.0), M)), qv = ivec3(clamp(floor(V * M / 255.0 + 0.5), vec3(0.0), M));
  ivec3 eo = ivec3((qo.r << 2) | (qo.r >> 4), (qo.g << 1) | (qo.g >> 6), (qo.b << 2) | (qo.b >> 4));
  ivec3 eh = ivec3((qh.r << 2) | (qh.r >> 4), (qh.g << 1) | (qh.g >> 6), (qh.b << 2) | (qh.b >> 4));
  ivec3 ev = ivec3((qv.r << 2) | (qv.r >> 4), (qv.g << 1) | (qv.g >> 6), (qv.b << 2) | (qv.b >> 4));
  float e = 0.0;
  for (int i = 0; i < 16; i++) {
    int x = i & 3, y = i >> 2;
    vec3 c = vec3(clamp((x * (eh - eo) + y * (ev - eo) + 4 * eo + 2) >> 2, 0, 255)) - px[i].rgb;
    e += dot(c, c);
  }
  if (e < best) {
    uvec3 o = uvec3(qo), h = uvec3(qh), v = uvec3(qv);
    uint hi = (o.r << 25) | ((o.g >> 6) << 24) | ((o.g & 63u) << 17) | ((o.b >> 5) << 16) | (((o.b >> 3) & 3u) << 11) | ((o.b & 7u) << 7)
      | ((h.r >> 1) << 2) | (h.r & 1u) | 2u;
    uint lo = (h.g << 25) | (h.b << 19) | (v.r << 13) | (v.g << 6) | v.b;
    // the unused bits make red and green not overflow and blue overflow: the planar mode (ETC2)
    int r = int((hi >> 27) & 31u), dr = int((hi >> 24) & 7u); dr -= (dr & 4) << 1;
    if (r + dr < 0) hi |= 1u << 31;
    int g = int((hi >> 19) & 31u), dg = int((hi >> 16) & 7u); dg -= (dg & 4) << 1;
    if (g + dg < 0) hi |= 1u << 23;
    uint bx = (hi >> 11) & 3u, by = (hi >> 8) & 3u;
    hi |= bx + by >= 4u ? 7u << 13 : 1u << 10;
    out64 = uvec2(hi, lo);
  }
  return out64;
}
const ivec4 EAC[16] = ivec4[16](ivec4(-15, -9, -6, -3), ivec4(-13, -10, -7, -3), ivec4(-13, -8, -5, -2), ivec4(-13, -6, -4, -2),
  ivec4(-12, -8, -6, -3), ivec4(-11, -9, -7, -3), ivec4(-11, -8, -7, -4), ivec4(-11, -8, -5, -3), ivec4(-10, -8, -6, -2),
  ivec4(-10, -8, -5, -2), ivec4(-10, -8, -4, -2), ivec4(-10, -7, -5, -2), ivec4(-10, -7, -4, -3), ivec4(-10, -3, -2, -1),
  ivec4(-9, -8, -6, -4), ivec4(-9, -7, -5, -3));
float eacMod(int t, int j) { int b = EAC[t][3 - (j & 3)]; return float(j < 4 ? b : -b - 1); }
// EAC of channel ch as a big-endian 64-bit word. r11: the 11-bit decode (base * 8 + 4 + modifier * multiplier * 8),
// else the alpha one (base + modifier * multiplier), both seen in 0..255 units
uvec2 eac(int ch, bool r11) {
  float u[16];
  float lo = 1e9, hi = -1e9;
  for (int i = 0; i < 16; i++) {
    float v = px[i][ch];
    u[i] = r11 ? (v * 2047.0 / 255.0 - 4.0) / 8.0 : v;
    lo = min(lo, u[i]); hi = max(hi, u[i]);
  }
  float cl0 = r11 ? -0.5 : 0.0, cl1 = r11 ? 255.375 : 255.0;
  float best = 1e30; uint bb = 0u, bm = 1u, bt = 0u; uvec2 bidx = uvec2(0u);
  for (int t = 0; t < 16; t++) {
    float tlo = eacMod(t, 3), thi = eacMod(t, 7), m0 = (hi - lo) / (thi - tlo);
    for (int k = -1; k <= 1; k++) {
      float m = clamp(floor(m0 + 0.5) + float(k), 1.0, 15.0);
      float base = clamp(floor((hi + lo) * 0.5 - (thi + tlo) * 0.5 * m + 0.5), 0.0, 255.0);
      float e = 0.0; uvec2 idx = uvec2(0u);
      for (int i = 0; i < 16; i++) {
        float be = 1e30; uint bj = 0u;
        for (int j = 0; j < 8; j++) {
          float d = clamp(base + eacMod(t, j) * m, cl0, cl1) - u[i];
          if (d * d < be) { be = d * d; bj = uint(j); }
        }
        e += be;
        int x = i & 3, y = i >> 2;
        idx = put(idx, bj, 45 - 3 * (x * 4 + y));
      }
      if (e < best) { best = e; bb = uint(base); bm = uint(m); bt = uint(t); bidx = idx; }
    }
  }
  return uvec2((bb << 24) | (bm << 20) | (bt << 16) | bidx.y, bidx.x);
}
uvec2 le(uvec2 be) { return uvec2(bswap(be.x), bswap(be.y)); } // big-endian (high, low) -> the bytes' little-endian words
uvec2 bc64() { // rgb: ETC2 RGB, r: EAC R11
#ifdef KIND_R
  return le(eac(0, true));
#else
  return le(etc2());
#endif
}
uvec4 bc128() { // rgba: EAC alpha + ETC2 RGB, rg: EAC R11 red + green
#ifdef KIND_RG
  return uvec4(le(eac(0, true)), le(eac(1, true)));
#else
  return uvec4(le(eac(3, false)), le(etc2()));
#endif
}
`,Se=`
uniform ivec2 uBlocks; // the level's blocks
out uvec4 oBlock;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) - uOrigin;
#ifdef WIDE
  load(t);
  oBlock = bc128();
#else
  ivec2 b = ivec2(t.x * 2, t.y);
  load(b);
  uvec2 a = bc64();
  uvec2 c = uvec2(0u);
  if (b.x + 1 < uBlocks.x) { load(b + ivec2(1, 0)); c = bc64(); }
  oBlock = uvec4(a, c);
#endif
}`,Ee=`
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uSrc; uniform sampler2D uDec; uniform ivec2 uSize; uniform bool uSrgb;
out vec4 oErr;
vec3 toSrgb(vec3 l) { l = clamp(l, 0.0, 1.0); return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l)); }
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy);
  vec4 s = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    ivec2 p = min(b * 4 + ivec2(i & 3, i >> 2), uSize - 1);
    vec4 a = texelFetch(uSrc, p, 0), d = texelFetch(uDec, p, 0);
    if (uSrgb) { a.rgb = toSrgb(a.rgb); d.rgb = toSrgb(d.rgb); }
    vec4 e = (floor(a * 255.0 + 0.5) - d * 255.0);
    s += e * e;
  }
  oErr = s;
}`,I=new WeakMap;function Te(e){let t=I.get(e);if(t)return t;const n=new pe;n.setAttribute("position",new me([-1,-1,0,3,-1,0,-1,3,0],3));const r=new de(n);r.frustumCulled=!1;const i=new ve;return i.add(r),t={mesh:r,scene:i,camera:new he,mats:new Map},I.set(e,t),t}function Re(e,t,n){const r=`${t}:${n}`;let i=e.mats.get(r);if(!i){const h=`${Z[t][n].bytes===16?`#define WIDE
`:""}${n==="rg"?`#define KIND_RG
`:n==="r"?`#define KIND_R
`:""}`;i=new X({glslVersion:J,vertexShader:te,fragmentShader:h+Ce+(t==="bc"?_e:Be)+Se,uniforms:{uSrc:{value:null},uLevel:{value:0},uSize:{value:new q},uOrigin:{value:new q},uBlocks:{value:new q},uSrgb:{value:!1}},depthTest:!1,depthWrite:!1}),e.mats.set(r,i)}return i}function H(e,t,n,r,i,u,h,a,p,o){const x=a===8?2:1,m=[];let d=0;for(let v=0;v<h;v++){const g=Math.max(1,i>>v),S=Math.max(1,u>>v),E=Math.ceil(g/4),_=Math.ceil(S/4);m.push({y:d,bw:E,bh:_}),d+=_}const s=Math.ceil(Math.ceil(i/4)/x),c=d;(!o.target||o.target.width!==s||o.target.height!==c)&&(o.target&&o.target.dispose(),o.target=new Y(s,c,{type:xe,format:ge,internalFormat:"RGBA32UI",depthBuffer:!1,minFilter:G,magFilter:G,generateMipmaps:!1}));const f=o.target,l=n.uniforms;t.mesh.material=n,l.uSrc.value=r,l.uSrgb.value=p;for(let v=0;v<h;v++){const{y:g,bw:S,bh:E}=m[v];l.uLevel.value=v,l.uSize.value.set(Math.max(1,i>>v),Math.max(1,u>>v)),l.uOrigin.value.set(0,g),l.uBlocks.value.set(S,E),f.viewport.set(0,g,Math.ceil(S/x),E),e.setRenderTarget(f),e.render(t.scene,t.camera)}const y=e.readRenderTargetPixelsAsync(f,0,0,s,c,new Uint32Array(s*c*4));return F++,{promise:y,rows:m,width:s}}function O(e,t,n,r,i){const u=new Uint8Array(e.buffer),h=t.width*16;t.rows.forEach(({y:a,bw:p,bh:o},x)=>{const m=p*n,d=r[x].data,s=i*m*o;for(let c=0;c<o;c++)d.set(u.subarray((a+c)*h,(a+c)*h+m),s+c*m)})}async function N(e,t,n,r,i,u,h,a,p){const o=new Q([{data:r,width:i,height:u}],i,u,h);o.colorSpace=a,o.minFilter=o.magFilter=G,o.generateMipmaps=!1,o.needsUpdate=!0,t.err||(t.err=new X({glslVersion:J,vertexShader:te,fragmentShader:Ee,uniforms:{uSrc:{value:null},uDec:{value:null},uSize:{value:new q},uSrgb:{value:!1}},depthTest:!1,depthWrite:!1}));const x=i/4,m=u/4,d=new Y(x,m,{type:we,depthBuffer:!1}),s=t.err.uniforms;s.uSrc.value=n,s.uDec.value=o,s.uSize.value.set(i,u),s.uSrgb.value=a===V,t.mesh.material=t.err,e.setRenderTarget(d),e.render(t.scene,t.camera),F++;const c=await e.readRenderTargetPixelsAsync(d,0,0,x,m,new Float32Array(x*m*4));d.dispose(),o.dispose();const f=[0,0,0,0];for(let l=0;l<c.length;l+=4)for(let y=0;y<4;y++)f[y]+=c[l+y];return f.map((l,y)=>p[y]?Math.round(10*(10*Math.log10(65025*i*u/Math.max(l,1e-9))))/10:null).filter(l=>l!==null)}const K={rgb:[1,1,1,0],rgba:[1,1,1,1],rg:[1,1,0,0],r:[1,0,0,0]},j=e=>Math.round(e/1048576*100)/100;function ke(e,t,n){return e.mipmaps&&e.mipmaps.length?e.mipmaps.length:e.generateMipmaps&&e.minFilter!==G&&e.minFilter!==W?Math.floor(Math.log2(Math.max(t,n)))+1:1}async function Ae(e,t,n,{family:r,keep:i=!1,measure:u=k.options.measure,shared:h=[]}={}){if(r=r===void 0?ee(e).family:r,!r)return"no compressed format";const a=Z[r][n];if(!a)return`kind '${n}'`;if(!e.extensions.get(a.ext))return`${a.name} not exposed`;if(t.isCompressedTexture||t.isRenderTargetTexture)return"not a plain texture";const p=performance.now(),o=Te(e),x=Re(o,r,n),m=ie(t),d=!!t.isDataArrayTexture,s=t.image||{},c=s.width||s.videoWidth||0,f=s.height||s.videoHeight||0,l=d?s.depth:1;if(!c||!f||c%4||f%4)return`size ${c}x${f} (multiples of 4 only)`;if(t.type!==$||t.format!==P)return"not RGBA8";if(d&&!s.data)return"array without its CPU data (uploaded and freed)";const y=t.colorSpace===V,v=ke(t,c,f),g=[];for(let b=0;b<v;b++){const w=Math.max(1,c>>b),B=Math.max(1,f>>b);g.push({data:new Uint8Array(Math.ceil(w/4)*Math.ceil(B/4)*a.bytes*l),width:w,height:B})}const S=e.getRenderTarget(),E=e.autoClear,_={target:null};e.autoClear=!1;let A=null,M=null;try{if(d){M=new fe(null,c,f,P,$),Object.assign(M,{colorSpace:t.colorSpace,generateMipmaps:v>1,minFilter:v>1?be:W,magFilter:W});const b=c*f*4,w=[],B=[];for(let C=0;C<l;C++){M.image.data=s.data.subarray(C*b,(C+1)*b),M.needsUpdate=!0,e.initTexture(M);const T=H(e,o,x,M,c,f,v,a.bytes,y,_);if(!u){B.push(T.promise.then(D=>O(D,T,a.bytes,g,C))),B.length>3&&await B.shift();continue}O(await T.promise,T,a.bytes,g,C);const L=g[0].data.subarray(C*(g[0].data.length/l),(C+1)*(g[0].data.length/l));w.push(await N(e,o,M,L,c,f,a.format,t.colorSpace,K[n]))}await Promise.all(B),u&&(A=w[0].map((C,T)=>Math.round(-100*Math.log10(w.reduce((L,D)=>L+Math.pow(10,-D[T]/10),0)/l))/10))}else{e.initTexture(t);const b=H(e,o,x,t,c,f,v,a.bytes,y,_);O(await b.promise,b,a.bytes,g,0),u&&(A=await N(e,o,t,g[0].data,c,f,a.format,t.colorSpace,K[n]))}}finally{e.setRenderTarget(S),e.autoClear=E,_.target&&_.target.dispose(),M&&(M.image.data=null,M.dispose())}if(e.getContext().isContextLost())return"context lost";for(const b of[t,...h])qe(b,a.format,g,d?l:0),e.initTexture(b);if(!i)for(const b of g)b.data=null;const ae=c*f*4*l*g.reduce((b,w)=>b+w.width*w.height/(c*f),0),re=g.reduce((b,w)=>b+Math.ceil(w.width/4)*Math.ceil(w.height/4)*a.bytes*l,0),U={name:m,kind:n,format:a.name,width:c,height:f,layers:l,levels:v,beforeMB:j(ae),afterMB:j(re),ms:Math.round(performance.now()-p)};return A&&(U.psnr=A),U}const ie=e=>e.name||(e.image&&e.image.src?String(e.image.src).split("/").pop():"")||e.constructor.name;function qe(e,t,n,r){const i=e,u=i.image;u&&typeof u.close=="function"&&u.close(),r&&i.onUpdate&&i.onUpdate(i),Object.setPrototypeOf(i,r?ye.prototype:Q.prototype),i.isCompressedTexture=!0,r&&(i.isCompressedArrayTexture=!0,i.layerUpdates=i.layerUpdates||new Set,i.layerUpdates.clear()),i.isDataTexture=i.isCanvasTexture=!1,i.image=r?{width:n[0].width,height:n[0].height,depth:r}:{width:n[0].width,height:n[0].height},i.mipmaps=n,i.format=t,i.type=$,i.internalFormat=null,i.generateMipmaps=!1,i.flipY=!1,i.premultiplyAlpha=!1,i.unpackAlignment=4,i.onUpdate=null,i.needsUpdate=!0}async function je(e){const t=k.options,n=performance.now(),r=F;typeof location<"u"&&/[?&]texpsnr\b/.test(location.search)&&(t.measure=!0);const{family:i,exposed:u,reason:h}=e?ee(e):{family:null,exposed:[],reason:"no renderer"},a=k.stats={family:i,exposed:u,textures:[],skipped:[],beforeMB:0,afterMB:0,ms:0,fences:0},p=new Map;for(const[o,x]of R){const m=p.get(o.source);m?m.shared.push(o):p.set(o.source,{tex:o,kind:x,shared:[]})}if(R.clear(),!t.enabled)return a;for(const{tex:o,kind:x,shared:m}of p.values()){const d=ie(o);if(!i){a.skipped.push({texture:d,why:h});continue}try{const s=await Ae(e,o,x,{family:i,shared:m});typeof s=="string"?a.skipped.push({texture:d,why:s}):(a.textures.push(s),a.beforeMB+=s.beforeMB,a.afterMB+=s.afterMB)}catch(s){a.skipped.push({texture:d,why:s&&s.message?s.message:String(s)})}}if(a.beforeMB=j(a.beforeMB*1048576),a.afterMB=j(a.afterMB*1048576),a.ms=Math.round(performance.now()-n),a.fences=F-r,t.log&&(a.textures.length||a.skipped.length)&&(console.info(`[TextureCompress] ${a.textures.length} textures ${i?`to ${i.toUpperCase()}`:""}: ${a.beforeMB} -> ${a.afterMB} MB in ${a.ms} ms${a.skipped.length?`; left: ${a.skipped.map(o=>`${o.texture} (${o.why})`).join(", ")}`:""}`),t.measure))for(const o of a.textures)console.info(`[TextureCompress] ${JSON.stringify(o)}`);return a}export{k as T,Ae as a,je as b,ee as c,Fe as d,Me as m};
