// light-ref-trace.cpp - CPU path tracer: diffuse irradiance reference at surface points.
// Dev tool for the baked-light experiment. Build:
//   clang++ -O3 -std=c++17 -o trace light-ref-trace.cpp
// Usage:  trace <jobdir>      (reads job.json, tris.bin, trimat.bin, mats.bin, albedo.bin,
//                              sky.bin, pixels.bin; writes out.bin, 12 floats per pixel)
//         trace --selftest    (analytic checks a..e)
//         trace --stress      (2M random triangles, 200k pixels: speed only)
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <random>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>
using namespace std;

static const float PI = 3.14159265358979f, EPS = 0.003f, TMIN = 1e-4f, INF = 1e30f;
struct V3 { float x, y, z; };
static inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V3 norm(V3 a) { float l = sqrtf(dot(a, a)); return l > 0 ? a * (1 / l) : a; }
static inline float axis(V3 v, int i) { return i == 0 ? v.x : i == 1 ? v.y : v.z; }
static inline uint64_t mix64(uint64_t x) {
  x ^= x >> 30; x *= 0xbf58476d1ce4e5b9ULL; x ^= x >> 27; x *= 0x94d049bb133111ebULL; return x ^ (x >> 31);
}
struct Rng {  // splitmix64 stream
  uint64_t s;
  uint32_t u32() { s += 0x9e3779b97f4a7c15ULL; return (uint32_t)(mix64(s) >> 32); }
  float f() { return (u32() >> 8) * (1.0f / 16777216.0f); }
};
static void onb(V3 n, V3 &t, V3 &b) {  // Duff et al. 2017
  float s = copysignf(1.f, n.z), a = -1.f / (s + n.z), c = n.x * n.y * a;
  t = {1.f + s * n.x * n.x * a, s * c, -s * n.x}; b = {c, s + n.y * n.y * a, -n.y};
}
static V3 cosDir(V3 n, float u1, float u2) {
  V3 t, b; onb(n, t, b);
  float r = sqrtf(u1), ph = 2 * PI * u2, z = sqrtf(max(0.f, 1 - u1));
  return t * (r * cosf(ph)) + b * (r * sinf(ph)) + n * z;
}

struct Job {
  int W = 0, H = 0, spp = 128, sunSamples = 16, bounces = 3, threads = 8, skyW = 1, skyH = 1;
  uint32_t seed = 1;
  V3 sunDir{0, 1, 0}, sunE{0, 0, 0}, groundAlb{0.2f, 0.2f, 0.2f}, defAlb{0.5f, 0.5f, 0.5f};
  bool bake = false; int probeRays = 256; vector<V3> suns;  // bake mode (job "mode": "bake")
  float sunRadDeg = 0.27f, groundY = 0, leafThrough = 0.7f, pixelEps = EPS; // pixelEps: how far a pixel's rays start off its surface (job "pixelEps"; over the depth of a decal layer under it)
  vector<float> cells{0.5f, 2.f, 8.f};
};
struct Tri { V3 v0, e1, e2; uint32_t id; uint16_t mat; };
struct Node { float mn[3]; uint32_t a; float mx[3]; uint32_t n; };  // n>0: leaf of n tris at a; else children a, a+1
struct Mat { float alpha; V3 alb; };                                   // alb.x < 0: no fallback
struct Grid {  // open-addressing table of mean albedo per (cell[, normal bucket])
  float c = 1; bool fine = false; uint64_t mask = 0; vector<uint64_t> k; vector<V3> v;
  uint64_t key(V3 p, int b) const {
    int64_t ix = (int64_t)floorf(p.x / c), iy = (int64_t)floorf(p.y / c), iz = (int64_t)floorf(p.z / c);
    return (1ull << 63) | ((uint64_t)(ix & 0xFFFFF) << 43) | ((uint64_t)(iy & 0xFFFFF) << 23) |
           ((uint64_t)(iz & 0xFFFFF) << 3) | (uint64_t)(fine ? b : 7);
  }
  size_t slot(uint64_t kk) const { size_t i = mix64(kk) & mask; while (k[i] && k[i] != kk) i = (i + 1) & mask; return i; }
  bool get(V3 p, int b, V3 &out) const {
    if (k.empty()) return false;
    size_t i = slot(key(p, b)); if (!k[i]) return false; out = v[i]; return true;
  }
};
static int bucketOf(V3 n) {
  float ax = fabsf(n.x), ay = fabsf(n.y), az = fabsf(n.z);
  if (ax >= ay && ax >= az) return n.x > 0 ? 0 : 1;
  if (ay >= az) return n.y > 0 ? 2 : 3;
  return n.z > 0 ? 4 : 5;
}

struct Scene {
  Job job; vector<Tri> tris; vector<Node> nodes; vector<Mat> mats; vector<Grid> grids; vector<float> sky;
  float cosMax = 1; V3 sunT, sunB; vector<V3> bT, bB;  // bT/bB: frames of the bake suns

  // ---------------- BVH build: binned SAH, 16 bins, leaves <= 4 ----------------
  vector<float> bb; vector<V3> cen; vector<uint32_t> idx; atomic<uint32_t> nextNode{1};
  void buildNode(uint32_t ni, uint32_t first, uint32_t cnt, int depth) {
    float mn[3] = {INF, INF, INF}, mx[3] = {-INF, -INF, -INF}, cmn[3] = {INF, INF, INF}, cmx[3] = {-INF, -INF, -INF};
    for (uint32_t i = first; i < first + cnt; i++) {
      const float *b = &bb[idx[i] * 6]; V3 c = cen[idx[i]];
      for (int a = 0; a < 3; a++) {
        mn[a] = min(mn[a], b[a]); mx[a] = max(mx[a], b[3 + a]);
        cmn[a] = min(cmn[a], axis(c, a)); cmx[a] = max(cmx[a], axis(c, a));
      }
    }
    Node &N = nodes[ni]; memcpy(N.mn, mn, 12); memcpy(N.mx, mx, 12);
    if (cnt <= 4) { N.a = first; N.n = cnt; return; }
    const int NB = 16; int bestAx = -1, bestSplit = 0; float bestCost = INF;
    for (int a = 0; a < 3; a++) {
      float ext = cmx[a] - cmn[a]; if (ext < 1e-9f) continue;
      uint32_t bc[NB] = {}; float bmn[NB][3], bmx[NB][3];
      for (int j = 0; j < NB; j++) for (int q = 0; q < 3; q++) bmn[j][q] = INF, bmx[j][q] = -INF;
      float sc = NB / ext;
      for (uint32_t i = first; i < first + cnt; i++) {
        int j = min(NB - 1, (int)((axis(cen[idx[i]], a) - cmn[a]) * sc));
        const float *b = &bb[idx[i] * 6]; bc[j]++;
        for (int q = 0; q < 3; q++) bmn[j][q] = min(bmn[j][q], b[q]), bmx[j][q] = max(bmx[j][q], b[3 + q]);
      }
      float rA[NB]; uint32_t rN[NB]; float lo[3] = {INF, INF, INF}, hi[3] = {-INF, -INF, -INF}; uint32_t n = 0;
      auto area = [&]() { float dx = hi[0] - lo[0], dy = hi[1] - lo[1], dz = hi[2] - lo[2]; return n ? dx * dy + dy * dz + dz * dx : 0.f; };
      for (int j = NB - 1; j > 0; j--) {
        n += bc[j]; for (int q = 0; q < 3; q++) lo[q] = min(lo[q], bmn[j][q]), hi[q] = max(hi[q], bmx[j][q]);
        rA[j] = area(); rN[j] = n;
      }
      for (int q = 0; q < 3; q++) lo[q] = INF, hi[q] = -INF; n = 0;
      for (int j = 0; j < NB - 1; j++) {
        n += bc[j]; for (int q = 0; q < 3; q++) lo[q] = min(lo[q], bmn[j][q]), hi[q] = max(hi[q], bmx[j][q]);
        if (!n || !rN[j + 1]) continue;
        float cost = n * area() + rN[j + 1] * rA[j + 1];
        if (cost < bestCost) bestCost = cost, bestAx = a, bestSplit = j + 1;
      }
    }
    uint32_t mid = first + cnt / 2;
    if (bestAx >= 0) {
      float ext = cmx[bestAx] - cmn[bestAx], sc = NB / ext, lo = cmn[bestAx];
      auto it = partition(idx.begin() + first, idx.begin() + first + cnt, [&](uint32_t t) {
        return min(NB - 1, (int)((axis(cen[t], bestAx) - lo) * sc)) < bestSplit; });
      uint32_t m = (uint32_t)(it - idx.begin()); if (m > first && m < first + cnt) mid = m;
    }
    uint32_t l = nextNode.fetch_add(2); nodes[ni].a = l; nodes[ni].n = 0;
    if (depth < 3 && cnt > 50000) {  // parallel top levels (8 subtrees)
      thread th([=] { buildNode(l, first, mid - first, depth + 1); });
      buildNode(l + 1, mid, first + cnt - mid, depth + 1); th.join();
    } else { buildNode(l, first, mid - first, depth + 1); buildNode(l + 1, mid, first + cnt - mid, depth + 1); }
  }
  void build() {
    size_t N = tris.size(); nodes.clear();
    if (!N) return;
    bb.resize(N * 6); cen.resize(N); idx.resize(N);
    for (size_t i = 0; i < N; i++) {
      const Tri &t = tris[i]; V3 p[3] = {t.v0, t.v0 + t.e1, t.v0 + t.e2};
      for (int a = 0; a < 3; a++) {
        float lo = min({axis(p[0], a), axis(p[1], a), axis(p[2], a)}), hi = max({axis(p[0], a), axis(p[1], a), axis(p[2], a)});
        bb[i * 6 + a] = lo; bb[i * 6 + 3 + a] = hi;
      }
      cen[i] = {(bb[i * 6] + bb[i * 6 + 3]) * .5f, (bb[i * 6 + 1] + bb[i * 6 + 4]) * .5f, (bb[i * 6 + 2] + bb[i * 6 + 5]) * .5f};
      idx[i] = (uint32_t)i;
    }
    nodes.resize(2 * N + 1); nextNode = 1;
    buildNode(0, 0, (uint32_t)N, 0);
    // the parallel build interleaves subtrees: relayout depth-first so a traversal walks nearby memory
    vector<Node> o(nextNode); o[0] = nodes[0]; uint32_t at = 1;
    vector<uint32_t> todo{0};
    while (!todo.empty()) {
      uint32_t i = todo.back(); todo.pop_back(); Node &n = o[i];
      if (n.n) continue;
      uint32_t c = at; at += 2; o[c] = nodes[n.a]; o[c + 1] = nodes[n.a + 1]; n.a = c;
      todo.push_back(c + 1); todo.push_back(c);
    }
    nodes.swap(o);
    vector<Tri> s(N); for (size_t i = 0; i < N; i++) s[i] = tris[idx[i]];
    tris.swap(s); vector<float>().swap(bb); vector<V3>().swap(cen); vector<uint32_t>().swap(idx);
  }

  // ---------------- traversal ----------------
  float alphaOf(const Tri &t) const { return t.mat < mats.size() ? mats[t.mat].alpha : 1.f; }
  static bool box(const Node &n, V3 o, V3 id, float tmax, float &tn) {
    float t0x = (n.mn[0] - o.x) * id.x, t1x = (n.mx[0] - o.x) * id.x;
    float t0y = (n.mn[1] - o.y) * id.y, t1y = (n.mx[1] - o.y) * id.y;
    float t0z = (n.mn[2] - o.z) * id.z, t1z = (n.mx[2] - o.z) * id.z;
    tn = max({min(t0x, t1x), min(t0y, t1y), min(t0z, t1z), TMIN});
    float tf = min({max(t0x, t1x), max(t0y, t1y), max(t0z, t1z), tmax});
    return tn <= tf;
  }
  // mode 0: stochastic alpha; 1: only alpha >= 1 triangles; 2: every triangle. any: stop at first hit.
  int trace(V3 o, V3 d, float &tmax, int mode, uint32_t rs, bool any) const {
    if (nodes.empty()) return -1;
    auto inv = [](float x) { return 1.f / (fabsf(x) < 1e-20f ? copysignf(1e-20f, x) : x); };
    V3 id{inv(d.x), inv(d.y), inv(d.z)};
    uint32_t st[128]; float sd[128]; int sp = 0, best = -1; float tn;
    if (!box(nodes[0], o, id, tmax, tn)) return -1;
    uint32_t ni = 0;
    for (;;) {
      const Node &n = nodes[ni];
      if (n.n) {
        for (uint32_t i = n.a; i < n.a + n.n; i++) {
          const Tri &t = tris[i];
          V3 pv = cross(d, t.e2); float det = dot(t.e1, pv);
          if (fabsf(det) < 1e-14f) continue;
          float iv = 1 / det; V3 s = o - t.v0; float u = dot(s, pv) * iv;
          if (u < 0 || u > 1) continue;
          V3 q = cross(s, t.e1); float v = dot(d, q) * iv;
          if (v < 0 || u + v > 1) continue;
          float tt = dot(t.e2, q) * iv;
          if (tt <= TMIN || tt >= tmax) continue;
          if (mode != 2) {
            float a = alphaOf(t);
            if (a < 1) {
              if (mode == 1) continue;
              if ((mix64(((uint64_t)t.id << 32) | rs) >> 40) * (1.0f / 16777216.0f) >= a) continue;
            }
          }
          tmax = tt; best = (int)i; if (any) return best;
        }
      } else {
        float t0, t1; bool h0 = box(nodes[n.a], o, id, tmax, t0), h1 = box(nodes[n.a + 1], o, id, tmax, t1);
        if (h0 && h1) {
          uint32_t nn = n.a, ff = n.a + 1; if (t1 < t0) swap(nn, ff), swap(t0, t1);
          st[sp] = ff; sd[sp++] = t1; ni = nn; continue;
        }
        if (h0) { ni = n.a; continue; }
        if (h1) { ni = n.a + 1; continue; }
      }
      for (;;) {
        if (!sp) return best;
        --sp; if (sd[sp] < tmax) { ni = st[sp]; break; }
      }
    }
  }

  // ---------------- shading helpers ----------------
  V3 skyL(V3 d) const {
    int W = job.skyW, H = job.skyH;
    float v = acosf(max(-1.f, min(1.f, d.y))) / PI, u = atan2f(d.z, d.x) / (2 * PI) + 0.5f;
    float x = u * W - 0.5f, y = max(0.f, min((float)H - 1, v * H - 0.5f));
    int x0 = (int)floorf(x), y0 = (int)floorf(y), y1 = min(y0 + 1, H - 1); float fx = x - x0, fy = y - y0;
    x0 = ((x0 % W) + W) % W; int x1 = (x0 + 1) % W;
    auto T = [&](int i, int j) { const float *p = &sky[(j * W + i) * 3]; return V3{p[0], p[1], p[2]}; };
    return (T(x0, y0) * (1 - fx) + T(x1, y0) * fx) * (1 - fy) + (T(x0, y1) * (1 - fx) + T(x1, y1) * fx) * fy;
  }
  V3 albedo(V3 p, V3 n, int tri) const {
    int b = bucketOf(n); V3 r;
    for (const Grid &g : grids) if (g.get(p, b, r)) return r;
    if (tri < 0) return job.groundAlb;
    uint16_t m = tris[tri].mat;
    if (m < mats.size() && mats[m].alb.x >= 0) return mats[m].alb;
    return job.defAlb;
  }
  V3 sunSample(Rng &r) const { return sunSample(r, job.sunDir, sunT, sunB); }
  V3 sunSample(Rng &r, V3 s, V3 t, V3 b) const {
    float ct = 1 - r.f() * (1 - cosMax), st = sqrtf(max(0.f, 1 - ct * ct)), ph = 2 * PI * r.f();
    return norm(t * (st * cosf(ph)) + b * (st * sinf(ph)) + s * ct);
  }
  bool occluded(V3 o, V3 d, Rng &r, uint64_t &rays) const {
    rays++; if (d.y <= 0) return true;
    float t = INF; return trace(o, d, t, 0, r.u32(), true) >= 0;
  }
  // closest hit including the ground plane. returns false if the ray escapes to the sky.
  bool closest(V3 o, V3 d, Rng &r, uint64_t &rays, V3 &y, V3 &n, int &tri) const {
    rays++;
    float tg = d.y < 0 ? max(TMIN, (job.groundY - o.y) / d.y) : INF, t = tg;
    tri = trace(o, d, t, 0, r.u32(), false);
    if (tri >= 0) { const Tri &T = tris[tri]; n = norm(cross(T.e1, T.e2)); if (dot(n, d) > 0) n = n * -1.f; y = o + d * t; return true; }
    if (d.y > 0) return false;
    n = {0, 1, 0}; y = tg < INF ? o + d * tg : V3{o.x, job.groundY, o.z}; return true;
  }
  void prepare() {
    job.sunDir = norm(job.sunDir); onb(job.sunDir, sunT, sunB);
    cosMax = cosf(job.sunRadDeg * PI / 180); job.bounces = max(1, job.bounces);
    if (job.suns.size() > 64) job.suns.resize(64);
    bT.resize(job.suns.size()); bB.resize(job.suns.size());
    for (size_t h = 0; h < job.suns.size(); h++) { job.suns[h] = norm(job.suns[h]); onb(job.suns[h], bT[h], bB[h]); }
  }
  void buildGrids(const vector<float> &al) {
    size_t ns = al.size() / 9; grids.clear();
    for (size_t li = 0; li < job.cells.size(); li++) {
      Grid g; g.c = job.cells[li]; g.fine = li == 0;
      unordered_map<uint64_t, array<float, 4>> acc; acc.reserve(ns / 4 + 16);
      for (size_t i = 0; i < ns; i++) {
        const float *s = &al[i * 9];
        auto &e = acc[g.key({s[0], s[1], s[2]}, bucketOf({s[3], s[4], s[5]}))];
        e[0] += s[6]; e[1] += s[7]; e[2] += s[8]; e[3] += 1;
      }
      size_t cap = 16; while (cap < acc.size() * 2) cap <<= 1;
      g.mask = cap - 1; g.k.assign(cap, 0); g.v.assign(cap, V3{0, 0, 0});
      for (auto &kv : acc) { size_t i = g.slot(kv.first); g.k[i] = kv.first; g.v[i] = V3{kv.second[0], kv.second[1], kv.second[2]} * (1 / kv.second[3]); }
      if (ns) grids.push_back(std::move(g));
    }
  }

  // ---------------- per-pixel estimator ----------------
  // sums L over cnt cosine directions about ns from o (dot(d, ng) <= 0 adds 0); first-segment sky into sky.
  int gather(V3 o, V3 ns, V3 ng, int cnt, Rng &r, uint64_t &rays, V3 &sum, V3 &sky) const {
    int skyHits = 0; float r1 = r.f(), r2 = r.f();  // Cranley-Patterson rotation of a Hammersley set
    for (int i = 0; i < cnt; i++) {
      uint32_t bits = i; bits = (bits << 16) | (bits >> 16);
      bits = ((bits & 0x55555555u) << 1) | ((bits & 0xAAAAAAAAu) >> 1); bits = ((bits & 0x33333333u) << 2) | ((bits & 0xCCCCCCCCu) >> 2);
      bits = ((bits & 0x0F0F0F0Fu) << 4) | ((bits & 0xF0F0F0F0u) >> 4); bits = ((bits & 0x00FF00FFu) << 8) | ((bits & 0xFF00FF00u) >> 8);
      float u1 = (i + 0.5f) / cnt + r1, u2 = bits * 2.3283064365386963e-10f + r2;
      u1 -= floorf(u1); u2 -= floorf(u2);
      V3 d = cosDir(ns, u1, u2);
      if (dot(d, ng) <= 0) continue;
      V3 L{0, 0, 0}, thr{1, 1, 1}, oo = o, y, n; int tri;
      for (int hit = 0;;) {
        if (!closest(oo, d, r, rays, y, n, tri)) {
          V3 s = skyL(d); L = L + thr * s;
          if (hit == 0) { sky = sky + s; skyHits++; }
          break;
        }
        V3 rho = albedo(y, n, tri); hit++;
        if (tri >= 0 && alphaOf(tris[tri]) < 1) {  // leaf: scatter to the near side or, with p T/(1+T), the far side
          float T = job.leafThrough;
          if (r.f() * (1 + T) >= 1) n = n * -1.f;
          rho = rho * (1 + T);
        }
        V3 yo = y + n * EPS; float c = dot(n, job.sunDir);
        if (c > 0 && !occluded(yo, sunSample(r), r, rays)) L = L + thr * rho * (job.sunE * (c / PI));
        if (hit >= job.bounces) break;
        thr = thr * rho; oo = yo; d = cosDir(n, r.f(), r.f());
      }
      sum = sum + L;
    }
    return skyHits;
  }
  void shade(size_t pi, const float *px, float *out, uint64_t &rays) const {
    memset(out, 0, 12 * 4);
    V3 p{px[0], px[1], px[2]}, ns{px[3], px[4], px[5]}, ng{px[6], px[7], px[8]};
    if ((ns.x == 0 && ns.y == 0 && ns.z == 0) || isnan(p.x) || isnan(p.y) || isnan(p.z)) return;
    Rng r{mix64(pi * 0x9E3779B97F4A7C15ULL ^ ((uint64_t)job.seed << 40))};
    V3 o = p + ng * job.pixelEps;
    if (dot(ng, job.sunDir) > 0) {  // 1. sun visibility
      int vis = 0; for (int k = 0; k < job.sunSamples; k++) vis += !occluded(o, sunSample(r), r, rays);
      out[3] = (float)vis / max(1, job.sunSamples);
    }
    // 2./3. indirect + sky. A leaf pixel (channel 10) adds T x the estimate on its far side.
    float T = job.leafThrough;
    float tl = 0.04f; rays++; int lh = trace(p + ng * 0.02f, ng * -1.f, tl, 2, 0, false);
    bool leaf = lh >= 0 && alphaOf(tris[lh]) < 1; out[10] = leaf;
    V3 Eind{0, 0, 0}, Esky{0, 0, 0}, bInd{0, 0, 0}, bSky{0, 0, 0};
    int skyHits = gather(o, ns, ng, job.spp, r, rays, Eind, Esky), nb = max(1, job.spp / 2);
    float k = PI / max(1, job.spp), kb = PI / nb;
    Eind = Eind * k; Esky = Esky * k;
    if (leaf) {
      gather(p - ng * job.pixelEps, ns * -1.f, ng * -1.f, nb, r, rays, bInd, bSky);
      Eind = Eind + bInd * (T * kb); Esky = Esky + bSky * (T * kb);
      if (dot(ng, job.sunDir) < 0) {  // lit from behind through the leaf
        int vis = 0; for (int s = 0; s < job.sunSamples; s++) vis += !occluded(p - ng * job.pixelEps, sunSample(r), r, rays);
        float vb = (float)vis / max(1, job.sunSamples); out[11] = vb;
        Eind = Eind + job.sunE * (T * fabsf(dot(ns, job.sunDir)) * vb);
      }
    }
    out[0] = Eind.x; out[1] = Eind.y; out[2] = Eind.z;
    out[4] = Esky.x; out[5] = Esky.y; out[6] = Esky.z;
    out[7] = (float)skyHits / max(1, job.spp);
    {  // 4. leaf canopy straight up within 40 m
      float t = 40; rays++; int h = trace(o, {0, 1, 0}, t, 2, 0, false);
      out[8] = (h >= 0 && alphaOf(tris[h]) < 1) ? 1.f : 0.f;
    }
    {  // 5. distance down to opaque geometry or ground, capped at 100
      float tg = max(0.f, o.y - job.groundY), t = min(100.f, tg); rays++;
      trace(o, {0, -1, 0}, t, 1, 0, false); out[9] = t;
    }
  }
  uint64_t render(const vector<float> &px, vector<float> &out) const {
    size_t np = px.size() / 9; out.assign(np * 12, 0.f);
    atomic<size_t> next{0}; atomic<uint64_t> total{0};
    int nt = max(1, min(8, job.threads));
    vector<thread> th;
    for (int w = 0; w < nt; w++) th.emplace_back([&] {
      uint64_t rays = 0;
      for (size_t b; (b = next.fetch_add(64)) < np;)
        for (size_t i = b; i < min(np, b + 64); i++) shade(i, &px[i * 9], &out[i * 12], rays);
      total += rays;
    });
    for (auto &t : th) t.join();
    return total;
  }

  // ---------------- bake mode: light probes in the air ----------------
  // White sky of radiance 1 above the horizon, H suns of irradiance 1. Per probe N spherical-Fibonacci
  // directions under a random rotation; out (R = 8 + 6*(4+H) floats) is filled in place, no allocations.
  void bakeProbe(size_t pi, V3 p, float *out, uint64_t &rays) const {
    int N = max(1, job.probeRays), H = (int)job.suns.size(), R = 8 + 6 * (4 + H);
    memset(out, 0, R * 4);
    Rng r{mix64(pi * 0xD1B54A32D192ED03ULL ^ ((uint64_t)job.seed << 40) ^ 0xB4CEULL)};
    float u1 = r.f(), u2 = r.f() * 2 * PI, u3 = r.f() * 2 * PI;  // uniform random rotation (Shoemake quaternion)
    float qa = sqrtf(1 - u1), qb = sqrtf(u1), x = qa * sinf(u2), y = qa * cosf(u2), z = qb * sinf(u3), w = qb * cosf(u3);
    V3 R0{1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)};
    V3 R1{2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)};
    V3 R2{2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)};
    static const V3 face[6] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
    V3 Lsun[64]; int backs = 0, hits = 0; float dmin = INF, dsum = 0, k = 1.f / N;
    for (int i = 0; i < N; i++) {
      float cz = 1 - (2 * i + 1) * k, sz = sqrtf(max(0.f, 1 - cz * cz)), ph = 2 * PI * (i * 0.6180339887f - floorf(i * 0.6180339887f));
      V3 f{sz * cosf(ph), cz, sz * sinf(ph)}, d{dot(R0, f), dot(R1, f), dot(R2, f)};
      V3 yy, n, Lsky{0, 0, 0}; int tri; float V = 0;
      for (int h = 0; h < H; h++) Lsun[h] = {0, 0, 0};
      if (!closest(p, d, r, rays, yy, n, tri)) V = 1;  // closest() fails only for d.y > 0 with nothing hit
      else {
        float dist = sqrtf(dot(yy - p, yy - p)); hits++; dsum += dist; dmin = min(dmin, dist);
        if (tri >= 0 && alphaOf(tris[tri]) >= 1 && dot(cross(tris[tri].e1, tris[tri].e2), d) > 0) backs++;
        V3 thr{1, 1, 1}, dd = d;
        for (int hit = 0;;) {  // the pixel gather's path, with H suns and the sky kept apart
          V3 rho = albedo(yy, n, tri); hit++;
          if (tri >= 0 && alphaOf(tris[tri]) < 1) {
            float T = job.leafThrough;
            if (r.f() * (1 + T) >= 1) n = n * -1.f;
            rho = rho * (1 + T);
          }
          V3 yo = yy + n * EPS;
          for (int h = 0; h < H; h++) {
            float c = dot(n, job.suns[h]);
            if (c > 0 && !occluded(yo, sunSample(r, job.suns[h], bT[h], bB[h]), r, rays)) Lsun[h] = Lsun[h] + thr * rho * (c / PI);
          }
          if (hit >= job.bounces) break;
          thr = thr * rho; dd = cosDir(n, r.f(), r.f());
          if (!closest(yo, dd, r, rays, yy, n, tri)) { Lsky = Lsky + thr; break; }
        }
      }
      out[2] += V * k; out[3] += V * d.x * k; out[4] += V * d.y * k; out[5] += V * d.z * k;
      for (int fi = 0; fi < 6; fi++) {
        float g = max(dot(d, face[fi]), 0.f) * 4 * k; if (g <= 0) continue;
        float *F = out + 8 + fi * (4 + H);
        F[0] += V * g; F[1] += Lsky.x * g; F[2] += Lsky.y * g; F[3] += Lsky.z * g;
        for (int h = 0; h < H; h++) F[4 + h] += (0.2126f * Lsun[h].x + 0.7152f * Lsun[h].y + 0.0722f * Lsun[h].z) * g;
      }
    }
    out[0] = (float)backs * k; out[1] = hits ? dmin : INF; out[6] = hits ? dsum / hits : 0;
  }
  uint64_t bakeAll(const vector<float> &pr, vector<float> &out, bool progress) const {
    size_t np = pr.size() / 3, R = 8 + 6 * (4 + job.suns.size()); out.assign(np * R, 0.f);
    atomic<size_t> next{0}, done{0}; atomic<uint64_t> total{0};
    vector<thread> th;
    for (int w = 0; w < max(1, min(8, job.threads)); w++) th.emplace_back([&] {
      uint64_t rays = 0;
      for (size_t b; (b = next.fetch_add(16)) < np;) {
        size_t e = min(np, b + 16);
        for (size_t i = b; i < e; i++) bakeProbe(i, {pr[i * 3], pr[i * 3 + 1], pr[i * 3 + 2]}, &out[i * R], rays);
        size_t d0 = done.fetch_add(e - b), d1 = d0 + e - b;
        if (progress && d0 * 10 / np != d1 * 10 / np) { printf("  %zu%% (%zu probes)\n", d1 * 100 / np, d1); fflush(stdout); }
      }
      total += rays;
    });
    for (auto &t : th) t.join();
    return total;
  }
  void addTris(const float *f, size_t n, const uint16_t *mat) {
    for (size_t i = 0; i < n; i++) {
      V3 a{f[i * 9], f[i * 9 + 1], f[i * 9 + 2]}, b{f[i * 9 + 3], f[i * 9 + 4], f[i * 9 + 5]}, c{f[i * 9 + 6], f[i * 9 + 7], f[i * 9 + 8]};
      V3 e1 = b - a, e2 = c - a; V3 cr = cross(e1, e2);
      if (0.5f * sqrtf(dot(cr, cr)) < 1e-10f) continue;
      tris.push_back({a, e1, e2, (uint32_t)i, mat ? mat[i] : (uint16_t)0});
    }
  }
};

// ---------------- file IO ----------------
template <class T> static vector<T> readBin(const string &path) {
  ifstream f(path, ios::binary | ios::ate); vector<T> v; if (!f) return v;
  size_t n = (size_t)f.tellg(); f.seekg(0); v.resize(n / sizeof(T)); f.read((char *)v.data(), v.size() * sizeof(T)); return v;
}
static bool jget(const string &s, const char *key, vector<double> &out) {
  out.clear(); string k = string("\"") + key + "\""; size_t p = s.find(k); if (p == string::npos) return false;
  p = s.find(':', p + k.size()); if (p == string::npos) return false; p++;
  while (p < s.size() && isspace((unsigned char)s[p])) p++;
  bool arr = s[p] == '['; if (arr) p++;
  for (;;) {
    while (p < s.size() && (isspace((unsigned char)s[p]) || s[p] == ',')) p++;
    if (p >= s.size() || s[p] == ']') break;
    char *e; double v = strtod(s.c_str() + p, &e); if (e == s.c_str() + p) break;
    out.push_back(v); p = e - s.c_str(); if (!arr) break;
  }
  return !out.empty();
}
static Job parseJob(const string &s) {
  Job j; vector<double> v;
  auto I = [&](const char *k, int &d) { if (jget(s, k, v)) d = (int)v[0]; };
  auto F = [&](const char *k, float &d) { if (jget(s, k, v)) d = (float)v[0]; };
  auto V = [&](const char *k, V3 &d) { if (jget(s, k, v) && v.size() >= 3) d = {(float)v[0], (float)v[1], (float)v[2]}; };
  I("width", j.W); I("height", j.H); I("spp", j.spp); I("sunSamples", j.sunSamples); I("bounces", j.bounces);
  I("threads", j.threads); I("skyW", j.skyW); I("skyH", j.skyH);
  if (jget(s, "seed", v)) j.seed = (uint32_t)v[0];
  V("sunDir", j.sunDir); V("sunE", j.sunE); V("groundAlbedo", j.groundAlb); V("defaultAlbedo", j.defAlb);
  F("sunRadiusDeg", j.sunRadDeg); F("leafThrough", j.leafThrough); F("pixelEps", j.pixelEps); F("groundY", j.groundY);
  I("probeRays", j.probeRays);
  { size_t p = s.find("\"mode\""); if (p != string::npos) { size_t q = s.find('"', s.find(':', p) + 1); j.bake = s.compare(q, 6, "\"bake\"") == 0; } }
  { size_t p = s.find("\"suns\""); if (p != string::npos) {  // nested array: every number up to the closing ]]
      v.clear(); p = s.find('[', p); int depth = 0;
      for (; p < s.size(); p++) {
        char c = s[p];
        if (c == '[') depth++; else if (c == ']') { if (--depth == 0) break; }
        else if (c == '-' || c == '+' || c == '.' || isdigit((unsigned char)c)) { char *e; v.push_back(strtod(s.c_str() + p, &e)); p = e - s.c_str() - 1; }
      }
      for (size_t i = 0; i + 2 < v.size(); i += 3) j.suns.push_back({(float)v[i], (float)v[i + 1], (float)v[i + 2]}); } }
  if (jget(s, "cells", v)) { j.cells.clear(); for (double c : v) j.cells.push_back((float)c); }
  return j;
}
static double now() { return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count(); }
static void report(size_t ntri, double tb, double tt, uint64_t rays) {
  printf("triangles %zu\nbuild %.3f s\ntrace %.3f s\nrays %llu\nMrays/s %.2f\n", ntri, tb, tt,
         (unsigned long long)rays, rays / max(1e-9, tt) / 1e6);
}

// ---------------- self-test ----------------
static int fails = 0;
static void check(const char *name, double expect, double got, double tol) {
  double err = expect == 0 ? fabs(got) : fabs(got - expect) / fabs(expect);
  bool ok = err <= tol; fails += !ok;
  printf("%-34s expected %9.5f  got %9.5f  err %6.3f%%  %s\n", name, expect, got, err * 100, ok ? "ok" : "FAIL");
}
// runs NP identical-geometry pixels (spread a little in x/z) and returns the mean of the 12 outputs
static vector<double> runPix(Scene &S, V3 p, V3 ns, int NP = 64) {
  S.prepare(); S.build();
  vector<float> px; for (int i = 0; i < NP; i++) { V3 q = p + V3{(float)(i % 8), 0, (float)(i / 8)} * 0.1f;
    float r[9] = {q.x, q.y, q.z, ns.x, ns.y, ns.z, ns.x, ns.y, ns.z}; px.insert(px.end(), r, r + 9); }
  vector<float> out; S.render(px, out); vector<double> m(12, 0);
  for (int i = 0; i < NP; i++) for (int c = 0; c < 12; c++) m[c] += out[i * 12 + c] / NP;
  return m;
}
static void baseScene(Scene &S, int bounces) {
  S.job = Job(); S.job.sunDir = {0, 1, 0}; S.job.sunE = {2, 2, 2}; S.job.spp = 4096; S.job.sunSamples = 4096;
  S.job.bounces = bounces; S.job.groundAlb = {0.5f, 0.5f, 0.5f}; S.job.skyW = 4; S.job.skyH = 2;
  S.sky.assign(4 * 2 * 3, 1.f); S.tris.clear(); S.mats.clear(); S.grids.clear();
}
static int selftest() {
  Scene S; vector<double> m;
  // a. empty scene, sky 1: E = integral of cos over the hemisphere = pi.
  baseScene(S, 3); m = runPix(S, {0, 0, 0}, {0, 1, 0});
  check("a sunVis", 1, m[3], .02); check("a Eind", PI, m[0], .02); check("a Esky", PI, m[4], .02); check("a skyVis", 1, m[7], .02);
  // b. vertical normal 1 m up: half sky (cos-integral pi/2), half ground of radiance rho/pi * sunE = 0.5/pi*2.
  //    Eind = pi/2 + pi/2 * (1/pi) = pi/2 + 0.5.
  baseScene(S, 1); m = runPix(S, {0, 1, 0}, {1, 0, 0});
  check("b Esky", PI / 2, m[4], .02); check("b Eind", PI / 2 + 0.5, m[0], .02);
  // c. bounces 2: the ground also gathers the whole sky through its continuation ray,
  //    so its irradiance is sunE + pi*1 and its radiance 0.5/pi*(2+pi).
  //    Eind = pi/2 (sky half) + pi/2 * 0.5/pi*(2+pi) = pi/2 + 0.25*(2+pi).
  baseScene(S, 2); m = runPix(S, {0, 1, 0}, {1, 0, 0});
  check("c Eind", PI / 2 + 0.25 * (2 + PI), m[0], .02);
  // d. 100 m square at 10 m over an up-facing ground pixel.
  float sq[18] = {-50, 10, -50, 50, 10, -50, 50, 10, 50, -50, 10, -50, 50, 10, 50, -50, 10, 50};
  for (float alpha : {1.f, .5f}) {
    baseScene(S, 3); S.mats.push_back({alpha, {-1, 0, 0}}); S.addTris(sq, 2, nullptr);
    m = runPix(S, {0, 0, 0}, {0, 1, 0});
    if (alpha == 1) { check("d sunVis opaque", 0, m[3], .02); check("d upLeaf opaque", 0, m[8], .0); }
    else { check("d sunVis alpha 0.5", .5, m[3], .03); check("d upLeaf alpha 0.5", 1, m[8], .0); }
  }
  // e. sky = 1 where d.x > 0.5 (built from texel-centre directions), empty scene, up-facing pixel.
  baseScene(S, 3); S.job.skyW = 256; S.job.skyH = 128; S.sky.assign(256 * 128 * 3, 0.f);
  for (int j = 0; j < 128; j++) for (int i = 0; i < 256; i++) {
    float th = (j + .5f) / 128 * PI, ph = ((i + .5f) / 256 - .5f) * 2 * PI;
    float v = sinf(th) * cosf(ph) > .5f ? 1.f : 0.f; for (int c = 0; c < 3; c++) S.sky[(j * 256 + i) * 3 + c] = v;
  }
  mt19937_64 g(7); normal_distribution<double> nd; double acc = 0; const int M = 1000000;
  for (int i = 0; i < M; i++) {  // uniform sphere directions: integral = 4pi * mean(cos * indicator)
    double x = nd(g), y = nd(g), z = nd(g), l = sqrt(x * x + y * y + z * z); x /= l; y /= l;
    if (x > .5 && y > 0) acc += y;
  }
  m = runPix(S, {0, 0, 0}, {0, 1, 0});
  check("e Esky (vs MC integral)", 4 * M_PI * acc / M, m[4], .02);
  // f. leaf square (alpha 0.999, albedo 0.5) at 10 m over an up-facing ground pixel, T 0.7, bounces 1.
  //    The path hits the underside; the far (top) side is chosen with p T/(1+T) and sees the sun 2:
  //    Eind = pi * 0.5/pi * (1+T) * T/(1+T) * 2 = 0.5 * T * 2 = 0.7.
  //    The square is 2 km here: a 100 m one leaves about 4 % of the cosine-weighted view open to the sky.
  float big[18]; for (int i = 0; i < 18; i++) big[i] = i % 3 == 1 ? sq[i] : sq[i] * 20;
  baseScene(S, 1); S.mats.push_back({.999f, {.5f, .5f, .5f}}); S.addTris(big, 2, nullptr);
  m = runPix(S, {0, 0, 0}, {0, 1, 0});
  check("f Eind under leaf square", 0.7, m[0], .03);
  // g. a leaf pixel on a 2 m leaf square at 5 m, black ground, T 0.7. Top side: front sees sky (pi),
  //    back sees black ground (0): Eind = pi. Underside: front 0, back pi, plus T*sunE*Vback = 1.4.
  float sm[18] = {-1, 5, -1, 1, 5, -1, 1, 5, 1, -1, 5, -1, 1, 5, 1, -1, 5, 1};
  baseScene(S, 3); S.job.groundAlb = {0, 0, 0}; S.mats.push_back({.999f, {.5f, .5f, .5f}}); S.addTris(sm, 2, nullptr);
  m = runPix(S, {-0.35f, 5, -0.35f}, {0, 1, 0});
  check("g top: leaf flag", 1, m[10], 0); check("g top: sunVis", 1, m[3], .03); check("g top: Eind", PI, m[0], .03);
  m = runPix(S, {-0.35f, 5, -0.35f}, {0, -1, 0});
  check("g under: leaf flag", 1, m[10], 0); check("g under: sunVis", 0, m[3], .03);
  check("g under: Eind", 0.7 * PI + 1.4, m[0], .03); check("g under: Vback", 1, m[11], .03);
  // h. bake: one probe 10 m over a grey (0.5) ground plane, white sky, suns overhead and at 30 deg.
  //    Faces get 4*E[max(w.f,0) * ...]: Vf 1 (+y), 0 (-y), 0.5 (sides); the ground's radiance is 0.5 (sky)
  //    and 0.5/pi * dot(up, sun) per sun; it is seen fully by -y and half by the sides.
  baseScene(S, 5); S.job.bake = true; S.job.probeRays = 65536; S.job.suns = {{0, 1, 0}, {cosf(PI / 6), sinf(PI / 6), 0}};
  S.prepare(); S.build();
  { vector<float> pr{0, 10, 0}, o; S.bakeAll(pr, o, false); int H = 2;
    auto F = [&](int f, int c) { return (double)o[8 + f * (4 + H) + c]; };
    const char *fn[6] = {"+x", "-x", "+y", "-y", "+z", "-z"}; char nm[64];
    check("h back share [0]", 0, o[0], .02); check("h Vbar", .5, o[2], .02);
    check("h m.x", 0, o[3], .02); check("h m.y", .25, o[4], .02); check("h m.z", 0, o[5], .02);
    for (int f = 0; f < 6; f++) {
      double side = f == 2 ? 0 : f == 3 ? 1 : .5;  // share of the ground each face sees
      snprintf(nm, 64, "h %s Vf", fn[f]); check(nm, f == 2 ? 1 : f == 3 ? 0 : .5, F(f, 0), .02);
      snprintf(nm, 64, "h %s Sf.g", fn[f]); check(nm, .5 * side, F(f, 2), .02);
      snprintf(nm, 64, "h %s Bf[0]", fn[f]); check(nm, .5 / M_PI * side, F(f, 4), .02);
      snprintf(nm, 64, "h %s Bf[1]", fn[f]); check(nm, .5 / M_PI * .5 * side, F(f, 5), .02);
    }
  }
  printf(fails ? "SELFTEST: %d FAIL\n" : "SELFTEST: all ok\n", fails);
  return fails ? 1 : 0;
}
static int stress(bool bake) {
  Scene S; S.job = Job(); Job &j = S.job;
  j.sunDir = norm({0.4f, 0.8f, 0.3f}); j.sunE = {3, 3, 3}; j.spp = 64; j.bounces = 3; j.sunSamples = 16; j.threads = 8;
  j.skyW = 64; j.skyH = 32; S.sky.assign(64 * 32 * 3, 0.5f);
  S.mats = {{1, {0.4f, 0.4f, 0.4f}}, {0.5f, {0.2f, 0.5f, 0.2f}}};
  mt19937 g(1); uniform_real_distribution<float> U(0, 1);
  const size_t NT = 2000000; vector<float> f(NT * 9); vector<uint16_t> mt(NT);
  for (size_t i = 0; i < NT; i++) {
    V3 c{U(g) * 400 - 200, U(g) * 60, U(g) * 400 - 200};
    for (int k = 0; k < 3; k++) { f[i * 9 + k * 3] = c.x + U(g) * .5f - .25f; f[i * 9 + k * 3 + 1] = c.y + U(g) * .5f - .25f; f[i * 9 + k * 3 + 2] = c.z + U(g) * .5f - .25f; }
    mt[i] = U(g) < 0.2f;
  }
  vector<float> al; for (int i = 0; i < 100000; i++) { float s[9] = {U(g) * 400 - 200, U(g) * 60, U(g) * 400 - 200, 0, 1, 0, U(g), U(g), U(g)}; al.insert(al.end(), s, s + 9); }
  S.addTris(f.data(), NT, mt.data()); vector<float>().swap(f);
  S.prepare(); S.buildGrids(al);
  double t0 = now(); S.build(); double t1 = now();
  // 200 000 ground pixels in image order (a 500 x 400 grid over the box, jittered), as a real pixels.bin
  if (bake) {  // 20 000 random probes in the box, 25 suns over a day, 256 rays each
    j.probeRays = 256; for (int h = 0; h < 25; h++) { float a = PI * (h + .5f) / 25; j.suns.push_back({cosf(a) * .9f, sinf(a) * .9f + .1f, .3f}); }
    S.prepare(); vector<float> pr; for (int i = 0; i < 20000; i++) { pr.push_back(U(g) * 400 - 200); pr.push_back(U(g) * 60 + 1); pr.push_back(U(g) * 400 - 200); }
    vector<float> out; uint64_t rays = S.bakeAll(pr, out, true); double t2 = now();
    printf("bake: 20000 probes, build %.3f s, trace %.3f s, rays %llu, Mrays/s %.2f\n", t1 - t0, t2 - t1, (unsigned long long)rays, rays / (t2 - t1) / 1e6);
    return 0;
  }
  vector<float> px; for (int i = 0; i < 200000; i++) {
    float r[9] = {((i % 500) + U(g)) * 0.8f - 200, 0, ((i / 500) + U(g)) - 200, 0, 1, 0, 0, 1, 0}; px.insert(px.end(), r, r + 9); }
  vector<float> out; uint64_t rays = S.render(px, out); double t2 = now();
  report(S.tris.size(), t1 - t0, t2 - t1, rays);
  printf("nodes %zu\n", S.nodes.size());
  return 0;
}

int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "usage: trace <jobdir>\n"); return 2; }
  string a = argv[1];
  if (a == "--selftest") return selftest();
  if (a == "--stress" || a == "--stress-bake") return stress(a == "--stress-bake");
  string jt; { ifstream f(a + "/job.json"); if (!f) { fprintf(stderr, "no job.json in %s\n", a.c_str()); return 2; } jt.assign(istreambuf_iterator<char>(f), {}); }
  Scene S; S.job = parseJob(jt);
  vector<float> tf = readBin<float>(a + "/tris.bin"); vector<uint16_t> tm = readBin<uint16_t>(a + "/trimat.bin");
  vector<float> mf = readBin<float>(a + "/mats.bin");
  for (size_t i = 0; i + 3 < mf.size(); i += 4) S.mats.push_back({mf[i], {mf[i + 1], mf[i + 2], mf[i + 3]}});
  size_t nt = tf.size() / 9;
  S.addTris(tf.data(), nt, tm.size() >= nt ? tm.data() : nullptr); vector<float>().swap(tf); vector<uint16_t>().swap(tm);
  if (S.job.bake) {
    S.prepare(); S.buildGrids(readBin<float>(a + "/albedo.bin"));
    vector<float> pr = readBin<float>(a + "/probes.bin");
    double t0 = now(); S.build(); double t1 = now();
    printf("bake: %zu probes, %d rays each, %zu suns, build %.3f s\n", pr.size() / 3, S.job.probeRays, S.job.suns.size(), t1 - t0);
    vector<float> out; uint64_t rays = S.bakeAll(pr, out, true); double t2 = now();
    ofstream o(a + "/bake.bin", ios::binary); o.write((const char *)out.data(), out.size() * 4);
    printf("probes %zu\nrays %llu\nseconds %.3f\nMrays/s %.2f\n", pr.size() / 3, (unsigned long long)rays, t2 - t1, rays / max(1e-9, t2 - t1) / 1e6);
    return 0;
  }
  S.sky = readBin<float>(a + "/sky.bin");
  if (S.sky.size() < (size_t)S.job.skyW * S.job.skyH * 3) { S.job.skyW = S.job.skyH = 1; S.sky.assign(3, 0.f); }
  S.prepare(); S.buildGrids(readBin<float>(a + "/albedo.bin"));
  vector<float> px = readBin<float>(a + "/pixels.bin");
  double t0 = now(); S.build(); double t1 = now();
  vector<float> out; uint64_t rays = S.render(px, out); double t2 = now();
  ofstream o(a + "/out.bin", ios::binary); o.write((const char *)out.data(), out.size() * 4);
  printf("pixels %zu (job says %d)\n", px.size() / 9, S.job.W * S.job.H);
  report(S.tris.size(), t1 - t0, t2 - t1, rays);
  return 0;
}
