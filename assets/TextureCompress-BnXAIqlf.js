import{r as $}from"./arrays-DeFvY70Q.js";import{a$ as ie,a_ as ae,bh as re,bj as oe,aT as ne,aQ as se,U as L,q as N,S as W,cY as ce,K as F,L as ue,aj as T,I as le,dg as fe,M as be,eY as me,cA as pe,eQ as K,n as S,bQ as z,e as H,aP as de,u as he,cK as X,aI as ve,cI as ge}from"./three.core-CCaHzPab.js";function xe(e,i,{timeout:n=2e4,ahead:a=!1}={}){if(!(i>0)||typeof Worker>"u")return null;const t=[],u=[];let o=null;const s=c=>{if(!o){o=new Error(String(c||"worker failed"));for(const m of t)clearTimeout(m.timer),m.worker.terminate(),m.job?.reject(o);for(const m of u)m.reject(o);t.length=u.length=0}},f=()=>{const c={worker:e(),job:null,timer:0,up:!1};return c.worker.onmessage=({data:m})=>{if(o)return;if(m==="ready"){c.up=!0;return}if(m&&m.error){s(m.error);return}clearTimeout(c.timer);const{resolve:x}=c.job;c.job=null,x(m),r()},c.worker.onerror=m=>{m.preventDefault?.(),s(m.message||"worker failed to load")},c.worker.onmessageerror=()=>s("unreadable worker message"),t.push(c),c},r=()=>{for(;u.length&&!o;){const c=t.find(m=>!m.job)||(t.length<i?f():null);if(!c)return;c.job=u.shift(),c.timer=setTimeout(()=>s(`no answer within ${c.job.ms/1e3} s`),c.job.ms),c.worker.postMessage(c.job.msg,c.job.transfer)}};if(a)try{for(;t.length<i;)f()}catch(c){s(c&&c.message)}return{get ready(){return!o&&t.length>0&&t.every(c=>c.up)},run:(c,m=[],x=n)=>new Promise((g,l)=>{if(o){l(o);return}u.push({msg:c,transfer:m,ms:x,resolve:g,reject:l});try{r()}catch(b){s(b&&b.message)}}),close:()=>s("closed")}}async function we(e,i,n,a,t,u){const o=e.createBuffer();e.bindBuffer(e.PIXEL_PACK_BUFFER,o),e.bufferData(e.PIXEL_PACK_BUFFER,u.byteLength,e.STREAM_READ),e.readPixels(0,0,i,n,a,t,0),e.bindBuffer(e.PIXEL_PACK_BUFFER,null);const s=e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE,0);e.flush();for(const f=performance.now();;){await new Promise(c=>setTimeout(c,4));const r=e.clientWaitSync(s,e.SYNC_FLUSH_COMMANDS_BIT,0);if(r===e.ALREADY_SIGNALED||r===e.CONDITION_SATISFIED)break;if(r!==e.TIMEOUT_EXPIRED||performance.now()-f>6e4)throw e.deleteBuffer(o),e.deleteSync(s),new Error("no readback")}return e.bindBuffer(e.PIXEL_PACK_BUFFER,o),e.getBufferSubData(e.PIXEL_PACK_BUFFER,0,u),e.bindBuffer(e.PIXEL_PACK_BUFFER,null),e.deleteBuffer(o),e.deleteSync(s),u}const C={options:{enabled:!1,family:"auto",measure:!1,log:!0,early:!0,worker:!1},stats:null,configure(e={}){return Object.assign(this.options,e),ee(),this}};let k=0;const D=["rgb","rgba","rg","r"],Y={bc:{rgb:{format:se,bytes:8,ext:"WEBGL_compressed_texture_s3tc",name:"BC1"},rgba:{format:ne,bytes:16,ext:"WEBGL_compressed_texture_s3tc",name:"BC3"},rg:{format:oe,bytes:16,ext:"EXT_texture_compression_rgtc",name:"BC5"},r:{format:re,bytes:8,ext:"EXT_texture_compression_rgtc",name:"BC4"}},etc:{rgb:{format:ae,bytes:8,ext:"WEBGL_compressed_texture_etc",name:"ETC2"},rgba:{format:ie,bytes:16,ext:"WEBGL_compressed_texture_etc",name:"ETC2+EAC"},rg:{format:"COMPRESSED_RG11_EAC",bytes:16,ext:"WEBGL_compressed_texture_etc",name:"EAC RG11"},r:{format:"COMPRESSED_R11_EAC",bytes:8,ext:"WEBGL_compressed_texture_etc",name:"EAC R11"}}},B=new Map;function ye(e,i){if(!D.includes(i))throw new Error(`markCompressible: kind '${i}' (want ${D.join(", ")})`);return C.options.enabled&&e&&!e.isCompressedTexture&&(B.has(e)||e.addEventListener("dispose",()=>B.delete(e)),B.get(e)!=="rgba"&&B.set(e,i)),e}function Oe(e){if(!C.options.enabled||!e)return e;const i=new Set;return e.traverse(n=>{for(const a of[].concat(n.material||[]))if(!(!a||i.has(a))){i.add(a);for(const t of["map","normalMap","roughnessMap","metalnessMap","aoMap","emissiveMap"])a[t]&&(a[t].name||(a[t].name=`${a.name||"material"}.${t}`),ye(a[t],t==="map"&&(a.transparent||a.alphaTest>0||a.alphaHash)?"rgba":"rgb"))}}),e}function V(e,i=C.options.family){const n=e.getContext(),a=(n.getSupportedExtensions()||[]).filter(f=>/compressed_texture|texture_compression/i.test(f)),t=f=>a.includes(f)&&!!e.extensions.get(f),u=t("WEBGL_compressed_texture_s3tc")&&t("WEBGL_compressed_texture_s3tc_srgb"),o=t("WEBGL_compressed_texture_etc");if(o){const f=e.extensions.get("WEBGL_compressed_texture_etc");for(const r of["COMPRESSED_R11_EAC","COMPRESSED_RG11_EAC"])r in n||Object.defineProperty(n,r,{value:f[r]})}if(typeof WebGL2RenderingContext>"u"||!(n instanceof WebGL2RenderingContext))return{family:null,exposed:a,reason:"not WebGL2"};const s=i==="etc"?o?"etc":null:i==="bc"?u?"bc":null:u?"bc":o?"etc":null;return{family:s,exposed:a,reason:s?"":`no ${i==="auto"?"BC or ETC2":i.toUpperCase()} formats exposed`}}const J=`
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
`,Ee=`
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
`,Me=`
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
}`,Be=`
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
}`,G=new WeakMap;function Se(e){let i=G.get(e);if(i)return i;const n=new le;n.setAttribute("position",new fe([-1,-1,0,3,-1,0,-1,3,0],3));const a=new be(n);a.frustumCulled=!1;const t=new me;return t.add(a),i={mesh:a,scene:t,camera:new pe,mats:new Map},G.set(e,i),i}function Te(e,i,n){const a=`${i}:${n}`;let t=e.mats.get(a);if(!t){const o=`${Y[i][n].bytes===16?`#define WIDE
`:""}${n==="rg"?`#define KIND_RG
`:n==="r"?`#define KIND_R
`:""}`;t=new K({glslVersion:z,vertexShader:J,fragmentShader:o+Ce+(i==="bc"?_e:Ee)+Me,uniforms:{uSrc:{value:null},uLevel:{value:0},uSize:{value:new S},uOrigin:{value:new S},uBlocks:{value:new S},uSrgb:{value:!1}},depthTest:!1,depthWrite:!1}),e.mats.set(a,t)}return t}const ke=(e,i,n)=>we(e,i,n,e.RGBA_INTEGER,e.UNSIGNED_INT,new Uint32Array(i*n*4));function I(e,i,n,a,t,u,o,s,f,r){const c=e.getRenderTarget(),m=e.autoClear,x=s===8?2:1,g=[];let l=0;for(let p=0;p<o;p++){const y=Math.max(1,t>>p),_=Math.max(1,u>>p),E=Math.ceil(y/4),q=Math.ceil(_/4);g.push({y:l,bw:E,bh:q}),l+=q}const b=Math.ceil(Math.ceil(t/4)/x),h=l;(!r.target||r.target.width!==b||r.target.height!==h)&&(r.target&&r.target.dispose(),r.target=new H(b,h,{type:he,format:de,internalFormat:"RGBA32UI",depthBuffer:!1,minFilter:T,magFilter:T,generateMipmaps:!1}));const d=r.target,w=n.uniforms;i.mesh.material=n,e.autoClear=!1,w.uSrc.value=a,w.uSrgb.value=f;for(let p=0;p<o;p++){const{y,bw:_,bh:E}=g[p];w.uLevel.value=p,w.uSize.value.set(Math.max(1,t>>p),Math.max(1,u>>p)),w.uOrigin.value.set(0,y),w.uBlocks.value.set(_,E),d.viewport.set(0,y,Math.ceil(_/x),E),e.setRenderTarget(d),e.render(i.scene,i.camera)}const v=ke(e.getContext(),b,h);return k++,e.setRenderTarget(c),e.autoClear=m,{promise:v,rows:g,width:b}}function A(e,i,n,a,t){const u=new Uint8Array(e.buffer),o=i.width*16;i.rows.forEach(({y:s,bw:f,bh:r},c)=>{const m=f*n,x=a[c].data,g=t*m*r;for(let l=0;l<r;l++)x.set(u.subarray((s+l)*o,(s+l)*o+m),g+l*m)}),$(e)}async function P(e,i,n,a,t,u,o,s,f){const r=new X([{data:a,width:t,height:u}],t,u,o);r.colorSpace=s,r.minFilter=r.magFilter=T,r.generateMipmaps=!1,r.needsUpdate=!0,i.err||(i.err=new K({glslVersion:z,vertexShader:J,fragmentShader:Be,uniforms:{uSrc:{value:null},uDec:{value:null},uSize:{value:new S},uSrgb:{value:!1}},depthTest:!1,depthWrite:!1}));const c=t/4,m=u/4,x=new H(c,m,{type:ve,depthBuffer:!1}),g=i.err.uniforms;g.uSrc.value=n,g.uDec.value=r,g.uSize.value.set(t,u),g.uSrgb.value=s===W,i.mesh.material=i.err;const l=e.getRenderTarget(),b=e.autoClear;e.autoClear=!1,e.setRenderTarget(x),e.render(i.scene,i.camera),k++;const h=e.readRenderTargetPixelsAsync(x,0,0,c,m,new Float32Array(c*m*4));e.setRenderTarget(l),e.autoClear=b;const d=await h;x.dispose(),r.dispose();const w=[0,0,0,0];for(let v=0;v<d.length;v+=4)for(let p=0;p<4;p++)w[p]+=d[v+p];return w.map((v,p)=>f[p]?Math.round(10*(10*Math.log10(65025*t*u/Math.max(v,1e-9))))/10:null).filter(v=>v!==null)}const O={rgb:[1,1,1,0],rgba:[1,1,1,1],rg:[1,1,0,0],r:[1,0,0,0]},Re=6,R=e=>Math.round(e/1048576*100)/100;function Ae(e,i,n){return e.mipmaps&&e.mipmaps.length?e.mipmaps.length:e.generateMipmaps&&e.minFilter!==T&&e.minFilter!==F?Math.floor(Math.log2(Math.max(i,n)))+1:1}async function Fe(e,i,n,{family:a,keep:t=!1,measure:u=C.options.measure,shared:o=[]}={}){const s=performance.now(),f=Q(e,i,n,a);if(typeof f=="string")return f;const{mips:r,psnr:c}=await je(e,i,f,u);return Z(e,i,f,r,{keep:t,shared:o,psnr:c,t0:s})}function Q(e,i,n,a){if(a=a===void 0?V(e).family:a,!a)return"no compressed format";const t=Y[a][n];if(!t)return`kind '${n}'`;if(!e.extensions.get(t.ext))return`${t.name} not exposed`;if(i.isCompressedTexture||i.isRenderTargetTexture)return"not a plain texture";const u=!!i.isDataArrayTexture,o=i.image||{},s=o.width||o.videoWidth||0,f=o.height||o.videoHeight||0,r=u?o.depth:1;return!s||!f||s%4||f%4?`size ${s}x${f} (multiples of 4 only)`:i.type!==L||i.format!==N?"not RGBA8":u&&!o.data?"array without its CPU data (uploaded and freed)":{family:a,kind:n,F:t,w:s,h:f,layers:r,array:u,levels:Ae(i,s,f)}}async function je(e,i,n,a=!1){const{F:t,w:u,h:o,layers:s,levels:f,kind:r}=n,c=Se(e),m=Te(c,n.family,r),x=i.colorSpace===W,g=[];for(let d=0;d<f;d++){const w=Math.max(1,u>>d),v=Math.max(1,o>>d);g.push({data:new Uint8Array(Math.ceil(w/4)*Math.ceil(v/4)*t.bytes*s),width:w,height:v})}const l={target:null};let b=null,h=null;try{if(n.array){h=new ce(null,u,o,N,L),Object.assign(h,{colorSpace:i.colorSpace,generateMipmaps:f>1,minFilter:f>1?ue:F,magFilter:F});const d=u*o*4,w=[],v=[];for(let p=0;p<s;p++){h.image.data=i.image.data.subarray(p*d,(p+1)*d),h.needsUpdate=!0,e.initTexture(h);const y=I(e,c,m,h,u,o,f,t.bytes,x,l);if(!a){v.push(y.promise.then(E=>A(E,y,t.bytes,g,p))),v.length>3&&await v.shift();continue}A(await y.promise,y,t.bytes,g,p);const _=g[0].data.subarray(p*(g[0].data.length/s),(p+1)*(g[0].data.length/s));w.push(await P(e,c,h,_,u,o,t.format,i.colorSpace,O[r]))}await Promise.all(v),a&&(b=w[0].map((p,y)=>Math.round(-100*Math.log10(w.reduce((_,E)=>_+Math.pow(10,-E[y]/10),0)/s))/10))}else{e.initTexture(i);const d=I(e,c,m,i,u,o,f,t.bytes,x,l);A(await d.promise,d,t.bytes,g,0),a&&(b=await P(e,c,i,g[0].data,u,o,t.format,i.colorSpace,O[r]))}}finally{l.target&&l.target.dispose(),h&&(h.image.data=null,h.dispose())}return{mips:g,psnr:b}}function Z(e,i,{F:n,kind:a,w:t,h:u,layers:o,array:s,levels:f},r,{keep:c=!1,shared:m=[],psnr:x=null,t0:g=0,ms:l=Math.round(performance.now()-g)}){if(e.getContext().isContextLost())return"context lost";const b=j(i);for(const v of[i,...m])Le(v,n.format,r,s?o:0),e.initTexture(v);if(!c)for(const v of r)v.data.byteLength>=65536&&$(v.data),v.data=null;const h=t*u*4*o*r.reduce((v,p)=>v+p.width*p.height/(t*u),0),d=r.reduce((v,p)=>v+Math.ceil(p.width/4)*Math.ceil(p.height/4)*n.bytes*o,0),w={name:b,kind:a,format:n.name,width:t,height:u,layers:o,levels:f,beforeMB:R(h),afterMB:R(d),ms:l};return x&&(w.psnr=x),w}const j=e=>e.name||(e.image&&e.image.src?String(e.image.src).split("/").pop():"")||e.constructor.name;function Le(e,i,n,a){const t=e,u=t.image;u&&typeof u.close=="function"&&u.close(),a&&t.onUpdate&&t.onUpdate(t),Object.setPrototypeOf(t,a?ge.prototype:X.prototype),t.isCompressedTexture=!0,a&&(t.isCompressedArrayTexture=!0,t.layerUpdates=t.layerUpdates||new Set,t.layerUpdates.clear()),t.isDataTexture=t.isCanvasTexture=!1,t.image=a?{width:n[0].width,height:n[0].height,depth:a}:{width:n[0].width,height:n[0].height},t.mipmaps=n,t.format=i,t.type=L,t.internalFormat=null,t.generateMipmaps=!1,t.flipY=!1,t.premultiplyAlpha=!1,t.unpackAlignment=4,t.onUpdate=null,t.needsUpdate=!0}let M=null;function ee(){const e=C.options;return!M&&e.enabled&&e.worker&&e.family!=="etc"&&typeof OffscreenCanvas<"u"&&(M=xe(()=>new Worker(new URL("/web-engine/assets/textureCompress.worker-JJjJxCaB.js",import.meta.url),{type:"module"}),1,{ahead:!0,timeout:12e4})),M&&e.worker?M:null}const te=e=>{const i=e.image;return typeof ImageBitmap<"u"&&i instanceof ImageBitmap||typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement};async function qe(e){const i=await Promise.all(e.map(async({q:{tex:a},p:t})=>{const{colorSpace:u,minFilter:o,generateMipmaps:s}=a,f={kind:t.kind,colorSpace:u,minFilter:o,generateMipmaps:s,width:t.w,height:t.h};if(t.array)return{...f,layers:t.layers,data:a.image.data};const r=!(a.image instanceof ImageBitmap);return{...f,bitmap:await createImageBitmap(a.image,{colorSpaceConversion:"none",premultiplyAlpha:"none",...r&&a.flipY?{imageOrientation:"flipY"}:{}})}})),{done:n}=await M.run({items:i},i.map(a=>a.data?a.data.buffer:a.bitmap));return n.map((a,t)=>a.mips?a:(a.data&&(e[t].q.tex.image.data=a.data),null))}let U=null;async function De(e,i,n){const a=Math.max(...e.map(i)),t=new Set;let u=0;for(const[o,s]of e.entries()){const f=i(s);for(;t.size&&(u+f>a||t.size>=Re);)await Promise.race(t);u+=f;const r=n(s,o).then(()=>{u-=f,t.delete(r)});t.add(r)}await Promise.all(t)}function Ue(e,{only:i=null,more:n=!!i}={}){n&&!C.options.early&&(i=[]);const a=new Map,t=Array.isArray(i)&&new Set(i.map(s=>s.source));for(const[s,f]of B){if(t?!t.has(s.source):i&&!te(s))continue;const r=a.get(s.source);r?r.shared.push(s):a.set(s.source,{tex:s,kind:f,shared:[]}),B.delete(s)}const u=U,o=(async()=>{await u;const s=await Ge(e,[...a.values()],!n);return!n&&M&&M.close(),s})();return U=o,o}async function Ge(e,i,n){const a=C.options,t=performance.now(),u=k;typeof location<"u"&&/[?&]texpsnr\b/.test(location.search)&&(a.measure=!0);const{family:o,exposed:s,reason:f}=e?V(e):{family:null,exposed:[],reason:"no renderer"},r=C.stats=C.stats||{family:o,exposed:s,textures:[],skipped:[],beforeMB:0,afterMB:0,ms:0,fences:0};if(!a.enabled)return r;const c=[],m=[],x=[],g=o==="bc"&&!a.measure?ee():null;for(const[l,b]of i.entries()){const h=o?Q(e,b.tex,b.kind,o):f;if(typeof h=="string"){c[l]={texture:j(b.tex),why:h};continue}(g&&g.ready&&(h.array?b.tex.userData.ownPixels:te(b.tex))?x:m).push({q:b,p:h,i:l})}if(x.length){const l=await qe(x).catch(b=>(console.warn(`[TextureCompress] no worker (${b&&b.message?b.message:b})`),[]));x.forEach((b,h)=>{const d=l[h];d?c[b.i]=Z(e,b.q.tex,b.p,d.mips,{shared:b.q.shared,ms:d.ms}):b.p.array&&!b.q.tex.image.data.length?c[b.i]="its pixels were lost with the worker":m.push(b)})}await De(m,({p:l})=>l.w*l.h,({q:l,p:b,i:h})=>Fe(e,l.tex,l.kind,{family:b.family,shared:l.shared}).then(d=>{c[h]=d},d=>{c[h]=d&&d.message?d.message:String(d)}));for(const[l,b]of i.entries())typeof c[l]=="string"&&(c[l]={texture:j(b.tex),why:c[l]});for(const l of c)"why"in l?r.skipped.push(l):(r.textures.push(l),r.beforeMB=R((r.beforeMB+l.beforeMB)*1048576),r.afterMB=R((r.afterMB+l.afterMB)*1048576));if(r.ms+=Math.round(performance.now()-t),r.fences+=k-u,a.log&&n&&(r.textures.length||r.skipped.length)&&(console.info(`[TextureCompress] ${r.textures.length} textures ${o?`to ${o.toUpperCase()}`:""}: ${r.beforeMB} -> ${r.afterMB} MB in ${r.ms} ms${r.skipped.length?`; left: ${r.skipped.map(l=>`${l.texture} (${l.why})`).join(", ")}`:""}`),a.measure))for(const l of r.textures)console.info(`[TextureCompress] ${JSON.stringify(l)}`);return r}export{C as T,Fe as a,Ue as b,V as c,Oe as d,ye as m,we as r,xe as w};
