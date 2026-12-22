// What stands in and lies on the street surface (WORLD_STANDARD section 10; MapWorld `roads.relief`, `ground.litter`):
// real geometry for the things with an outline at a grazing angle, made here (nothing is downloaded) and placed by rule
// from the map.
//   covers   (roads.relief) a manhole's cast-iron lid in its frame, in a collar of patched asphalt with a sealed edge
//            (round, or the square of a dug-up patch), standing a little proud of the road; a water valve's small lid;
//            a storm drain's kerb inlet: a grate in the gutter on a concrete apron, the kerb replaced by a hood with a
//            dark throat under it
//            a deck's expansion joints (steel finger plates between concrete headers) at its ends and along it; a
//            grate in a freeway's shoulder now and then
//   litter   (ground.litter) leaves drifted against the kerb under the street trees, loose leaves round them, grit swept
//            into the corners of the junctions, to a freeway's edges and into its gores
// One CulledBatchedMesh ('road-pieces', one draw), each instance shown within its type's distance (update()). One
// material: a part's kind rides in its uv (PART), its colour in the vertex colours; the iron's pattern and the grate's
// bars are drawn in the shader from the piece's own metres, the leaves and the grit from an atlas painted at load.
// Placement (place()): every piece is decided by a hash of its own position (PIECES in standard.js: how far apart,
// which share), never by a shared random stream or by the order roads are visited in, so a part of the map places the
// same pieces whatever was placed before it (ENGINE.md "Sectors"). A cover lies in the middle of a lane or off the
// middle of a junction, never on a line of paint or in a crossing; an inlet lies in the gutter before a corner where
// there is a kerb and no driveway, and not where a parked car stands on it; what is swept to a freeway's edge lies
// only where the pavement ends there (not along a ramp's edge where it runs into the main road).
//
//   const pieces = new RoadPieces({ net, raster, groundAt, trees, parked, covers: true, litter: true, reach });
//   group.add(pieces.mesh);  pieces.update(dt, camera.position);  pieces.counts  // { cover, valve, inlet, drift, ... }
import * as THREE from 'three';
import { samplePolyline, RBIT } from './RoadNetwork.js';
import { PIECES, GROUND } from './standard.js';
import { DRAW_LATE } from './drawOrder.js';
import { computeBounds } from '../render/Bounds.js';
import { CulledBatchedMesh } from '../render/CulledBatch.js';
import { LevelClock } from '../render/LODGroup.js';

/** A part's kind (the whole part of uv.x / 8). */
export const PART = { asphalt: 0, lid: 1, iron: 2, grate: 3, concrete: 4, leaves: 5, tar: 6, joint: 7 };
const ROAD_Y = 0.05;  // the road surface over the ground (RoadNetwork's ribbons)
const KERB = GROUND.kerb.h - ROAD_Y; // the kerb's top over the road surface
const UP = new THREE.Vector3(0, 1, 0);

/** A number in [0, 1) from a place (to the decimetre) and a salt: what decides a piece. */
export function placeHash(x, z, k = 0) {
  let h = Math.imul(Math.round(x * 10) | 0, 374761393) ^ Math.imul(Math.round(z * 10) | 0, 668265263) ^ Math.imul(k + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ------------------------------------------------------------------ geometry
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  /** A vertex: place, normal, part, the part's own (u, v) in [0, 8), colour (linear). */
  v(x, y, z, n, part, u, v, col) { this.p.push(x, y, z); this.n.push(n[0], n[1], n[2]); this.u.push(part * 8 + u, v); this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1; }
  /** A quad whose front is the side its first vertex's normal is on. */
  quad(a, b, c, d) {
    const P = this.p, N = this.n, e = (i, j, k) => P[3 * i + k] - P[3 * j + k];
    const nx = e(b, a, 1) * e(c, a, 2) - e(b, a, 2) * e(c, a, 1), ny = e(b, a, 2) * e(c, a, 0) - e(b, a, 0) * e(c, a, 2), nz = e(b, a, 0) * e(c, a, 1) - e(b, a, 1) * e(c, a, 0);
    if (nx * N[3 * a] + ny * N[3 * a + 1] + nz * N[3 * a + 2] >= 0) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c);
  }
  /** A flat rectangle at height y (x0..x1, z0..z1), facing up, its uv the metres from (ox, oz) + 4. */
  rect(x0, z0, x1, z1, y, part, col, ox = 0, oz = 0) {
    const V = (x, z) => this.v(x, y, z, [0, 1, 0], part, x - ox + 4, z - oz + 4, col);
    this.quad(V(x0, z0), V(x1, z0), V(x1, z1), V(x0, z1));
  }
  /** A ring between two outlines (r, y; `sq`: the outer one a square of that half side), uv the metres from the axis + 4. */
  ring(r0, y0, r1, y1, part, col, seg, sq = false) {
    const l = Math.hypot(r1 - r0, y1 - y0) || 1, a = [], b = [];
    for (let k = 0; k <= seg; k++) {
      const t = (k % seg) / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), q = sq ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 1;
      const n = [-(y1 - y0) / l * c, (r1 - r0) / l, -(y1 - y0) / l * s];
      a.push(this.v(r0 * c, y0, r0 * s, n, part, r0 * c + 4, r0 * s + 4, col));
      b.push(this.v(r1 * q * c, y1, r1 * q * s, n, part, r1 * q * c + 4, r1 * q * s + 4, col));
    }
    for (let k = 0; k < seg; k++) this.quad(a[k], b[k], b[k + 1], a[k + 1]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    computeBounds(g);
    return g;
  }
}

const WHITE = [1, 1, 1], ASPHALT = [0.058, 0.057, 0.056], TAR = [0.014, 0.014, 0.015], IRON = [0.07, 0.062, 0.055], CONC = [0.25, 0.24, 0.22];

/** A lid in its frame in a collar of patched asphalt (local: y up from the road, 1 = `proud` once scaled by the instance). */
function coverGeo({ lid, frame, collar }, seg, square = false) {
  const g = new Geo(), yF = 1, tar = 0.035;
  g.ring(frame, yF, collar - tar, 0.25, PART.asphalt, ASPHALT, seg, square);
  g.ring(collar - tar, 0.25, collar, 0.12, PART.tar, TAR, seg, square);
  g.ring(lid + 0.01, yF, frame, yF, PART.iron, IRON, seg);
  g.ring(lid, yF - 0.45, lid + 0.01, yF, PART.iron, [0.01, 0.01, 0.01], seg);        // the seat's gap
  g.ring(0, yF - 0.45, lid, yF - 0.45, PART.lid, WHITE, seg);                           // (its colours are the shader's)
  return g.build();
}

/**
 * A kerb inlet (local: x along the kerb, z across: 0 at the kerb's face, negative into the road; y up from the road, in
 * metres): a grate in the gutter on a concrete apron, a hood over the kerb and back into the sidewalk with a dark throat
 * under its lip.
 */
function inletGeo() {
  const g = new Geo(), I = PIECES.inlet, hx = I.grate[0] / 2, gz = I.grate[1], HX = I.hood[0] / 2, top = KERB + 0.004, lin = KERB - 0.05, back = I.hood[1];
  const dark = [0.008, 0.008, 0.008], wet = CONC.map((v) => v * 0.6), F = -0.03;
  g.rect(-hx - 0.06, -gz - 0.07, hx + 0.06, 0, 0.003, PART.concrete, wet);                                     // the apron
  g.rect(-hx, -gz - 0.02, hx, -0.02, 0.006, PART.grate, WHITE, -hx, -gz - 0.02);                                // the grate
  const V = (x, y, z, n, col = CONC) => g.v(x, y, z, n, PART.concrete, x + 4, y + z + 4, col);
  const J = 0.014, joint = [0.03, 0.028, 0.025];                                                               // the hood's top in its joint
  g.quad(V(-HX - J, top, 0, [0, 1, 0], joint), V(HX + J, top, 0, [0, 1, 0], joint), V(HX + J, top, back + J, [0, 1, 0], joint), V(-HX - J, top, back + J, [0, 1, 0], joint));
  g.quad(V(-HX, top + 0.002, F, [0, 1, 0]), V(HX, top + 0.002, F, [0, 1, 0]), V(HX, top + 0.002, back, [0, 1, 0]), V(-HX, top + 0.002, back, [0, 1, 0]));
  g.quad(V(-HX, lin, F, [0, 0, -1]), V(HX, lin, F, [0, 0, -1]), V(HX, top, F, [0, 0, -1]), V(-HX, top, F, [0, 0, -1]));          // its lip
  for (const [x0, x1] of [[-HX, -HX + 0.12], [HX - 0.12, HX]]) g.quad(V(x0, 0, F, [0, 0, -1]), V(x1, 0, F, [0, 0, -1]), V(x1, lin, F, [0, 0, -1]), V(x0, lin, F, [0, 0, -1])); // its cheeks
  for (const [x, n] of [[-HX, -1], [HX, 1]]) g.quad(V(x, 0, F, [n, 0, 0]), V(x, 0, 0, [n, 0, 0]), V(x, top, 0, [n, 0, 0]), V(x, top, F, [n, 0, 0]));
  g.quad(V(-HX + 0.12, 0, -0.012, [0, 0, -1], [0.03, 0.03, 0.03]), V(HX - 0.12, 0, -0.012, [0, 0, -1], [0.03, 0.03, 0.03]), V(HX - 0.12, lin, -0.012, [0, 0, -1], dark), V(-HX + 0.12, lin, -0.012, [0, 0, -1], dark)); // the throat
  return g.build();
}

/** A grate in a shoulder (local: as the inlet; z 0 the carriageway's edge): the inlet's grate in a concrete collar. */
function grateGeo() {
  const g = new Geo(), I = PIECES.inlet, hx = I.grate[0] / 2, gz = I.grate[1], c = PIECES.drain.collar, z1 = -PIECES.drain.in - c, z0 = z1 - gz;
  g.rect(-hx - c, z0 - c, hx + c, z1 + c, 0.003, PART.concrete, CONC.map((v) => v * 0.7));
  g.rect(-hx - c - 0.03, z0 - c - 0.03, hx + c + 0.03, z1 + c + 0.03, 0.002, PART.tar, TAR);   // (its sealed edge, under the collar)
  g.rect(-hx, z0, hx, z1, 0.006, PART.grate, WHITE, -hx, z0);
  return g.build();
}

/**
 * A lane's length of a deck's expansion joint (local: x along the joint, across the road; z along the road, 0 the gap):
 * two steel plates whose fingers mesh (the shader's), a hair proud, between concrete headers with sealed edges.
 */
function jointGeo() {
  const g = new Geo(), J = PIECES.joint, hx = J.lane / 2, a = J.plate / 2, b = a + J.header;
  g.rect(-hx, -b - 0.015, hx, b + 0.015, 0.002, PART.tar, TAR);
  g.rect(-hx, -b, hx, b, 0.004, PART.concrete, CONC);
  g.rect(-hx, -a, hx, a, 0.009, PART.joint, WHITE);
  return g.build();
}

/**
 * Leaves drifted against a kerb (local: x along it, z 0 at its face, negative into the road; metres): a wedge `h` high
 * at the kerb that thins to nothing `wid` out and toward both ends, its uv the leaves' atlas (2 m along, across: 0 the
 * kerb, 1 the ragged edge).
 */
function driftGeo(len, wid, h) {
  const g = new Geo(), nx = 8, nz = 3, at = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - 0.5) * len, t = j / nz, e = Math.sin(Math.PI * Math.min(1, Math.max(0, i / nx)));
    const w = wid * (0.45 + 0.55 * e) * (0.85 + 0.3 * placeHash(i, j, 7)), y = 0.004 + h * e * (1 - t) ** 1.5 * (0.7 + 0.6 * placeHash(i, j, 9));
    at.push(g.v(x, y, -t * w, [0, 0.96, -0.28], PART.leaves, x / 2 + 4, t * 0.25, WHITE));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at[j * (nx + 1) + i]; g.quad(a, a + 1, a + nx + 2, a + nx + 1); }
  return g.build();
}

/** A flat patch of the atlas (leaves lying loose: row 1; grit: row 3), `len` along and `wid` into the road from the kerb. */
function patchGeo(len, wid, row) {
  const g = new Geo(), V = (x, z) => g.v(x, 0.004, z, [0, 1, 0], PART.leaves, x / 2 + 4, 0.25 * row + 0.004 + (-z / wid) * (row === 1 ? 0.492 : 0.242), WHITE);
  g.quad(V(-len / 2, 0), V(len / 2, 0), V(len / 2, -wid), V(-len / 2, -wid));
  return g.build();
}

// ------------------------------------------------------------------ the atlas: leaves and grit (512 px = 2 m)
/** Rows (of 128 px, 0.5 m): 0 a drift (dense at the top, ragged below), 1-2 loose leaves, 3 grit. */
function piecesAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  let seed = 31; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tones = ['#8a6a3c', '#6b4a2a', '#7d4a24', '#9a7a3a', '#5a3d22', '#a08650', '#4f5a26', '#74552f'];
  const leaf = (x, y, l, dark) => {
    for (const dx of [0, 512, -512]) { // (wraps along)
      g.save(); g.translate(x + dx, y); g.rotate(rnd() * 6.283); const w = l * (0.32 + 0.2 * rnd());
      g.fillStyle = 'rgba(12,9,6,0.55)'; g.beginPath(); g.moveTo(-l / 2 + 1, 2); g.quadraticCurveTo(1, -w + 2, l / 2 + 1, 2); g.quadraticCurveTo(1, w + 2, -l / 2 + 1, 2); g.fill();
      g.fillStyle = dark; g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, -w, l / 2, 0); g.quadraticCurveTo(0, w, -l / 2, 0); g.fill();
      g.strokeStyle = 'rgba(30,20,10,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.stroke();
      g.restore();
      seed = (seed * 48271) % 2147483647;
    }
  };
  const pick = () => tones[Math.floor(rnd() * tones.length)];
  // a drift: packed leaf mould under whole leaves at the kerb, thinning to single leaves at its edge
  for (let y = 0; y < 128; y += 2) for (let x = 0; x < 512; x += 2) {
    if (rnd() > y / 105 - 0.25) { const v = 34 + rnd() * 30; g.fillStyle = `rgb(${v * 1.2 | 0},${v * 0.85 | 0},${v * 0.5 | 0})`; g.fillRect(x, y, 2, 2); }
  }
  for (let k = 0; k < 620; k++) { const y = 128 * rnd() ** 1.6; leaf(rnd() * 512, Math.min(118, y), 9 + rnd() * 9, pick()); }
  g.clearRect(0, 128, 512, 384);
  const mid = () => 256 + 230 * (rnd() + rnd() + rnd() - 1.5) / 1.5;                                          // (thick in the middle of a strip)
  for (let k = 0; k < 70; k++) leaf(mid(), 140 + 232 * rnd() ** 1.5, 9 + rnd() * 9, pick());                  // loose leaves
  // grit: a film of sand and small stones, thick at the kerb (the row's top), thinning to nothing into the road and
  // toward both ends
  for (let y = 386; y < 510; y += 2) for (let x = 0; x < 512; x += 2) {
    const e = Math.sin(Math.PI * x / 512) ** 0.7, k = 1 - (y - 386) / 124;
    if (rnd() < 0.95 * e * k ** 1.5) { const v = 55 + rnd() * 70, r = rnd() < 0.06 ? 3 : 2; g.fillStyle = `rgb(${v | 0},${v * 0.95 | 0},${v * 0.86 | 0})`; g.fillRect(x, y, r, r); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  t.name = 'roadPieces';
  return t;
}

// ------------------------------------------------------------------ the material
function piecesMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPc = { value: atlas };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPc = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vPc; uniform sampler2D uPc;
float pcHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pcN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(pcHash(i), pcHash(i + vec2(1.0, 0.0)), f.x), mix(pcHash(i + vec2(0.0, 1.0)), pcHash(i + 1.0), f.x), f.y); }
float pcH = 0.0, pcRough = 0.9, pcMetal = 0.0;`)
      .replace('#include <map_fragment>', `{
  float part = floor(vPc.x * 0.125 + 1e-3); vec2 p = vec2(vPc.x - part * 8.0, vPc.y) - 4.0;   // metres in the part
  float px = max(length(dFdx(p)), length(dFdy(p))) + 1e-4, grain = pcHash(floor(p * 190.0));
  float fineK = 1.0 - smoothstep(0.004, 0.012, px);
  if (part < 0.5) { // a patch of asphalt: binder, a mottle, pale stones showing
    float stone = step(0.86, grain) * fineK;
    diffuseColor.rgb *= 0.72 + 0.4 * pcHash(floor(p * 23.0)) + 0.3 * fineK * (grain - 0.5) + 2.2 * stone; pcH = 0.8 * grain * fineK; pcRough = 0.86;
  }
  else if (part < 1.5) { // a cast-iron lid: a waffle of raised squares between two rings, worn bright on top, dirt between
    float r = length(p), fine = 1.0 - smoothstep(0.008, 0.02, px);
    vec2 w = abs(fract(p / 0.036) - 0.5);
    float sq = (1.0 - smoothstep(0.26, 0.3, max(w.x, w.y))) * step(r, ${(PIECES.cover.lid - 0.045).toFixed(3)});
    float rib = 1.0 - smoothstep(0.006, 0.01, abs(r - ${(PIECES.cover.lid - 0.03).toFixed(3)}));
    float up = mix(0.42, max(sq, rib), fine);
    diffuseColor.rgb = mix(vec3(0.03, 0.026, 0.022), vec3(0.125, 0.115, 0.105), up) * (0.85 + 0.3 * grain);
    pcH = 2.0 * up; pcRough = mix(0.9, 0.55, up); pcMetal = 0.2 * up;
  } else if (part < 2.5) { diffuseColor.rgb *= 1.6 + 0.9 * grain; pcRough = 0.55; pcMetal = 0.35; }
  else if (part < 3.5) { // a grate: a frame round bars across the flow, the dark of the pit between them
    vec2 q = p;                                                                               // from the grate's corner
    vec2 e = min(q, vec2(${PIECES.inlet.grate[0].toFixed(2)}, ${PIECES.inlet.grate[1].toFixed(2)}) - q);
    float bar = max(step(min(e.x, e.y), 0.035), max(step(abs(fract(q.x / 0.075) - 0.5), 0.19), step(abs(q.y - ${(PIECES.inlet.grate[1] / 2).toFixed(3)}), 0.018)));
    bar = mix(0.5, bar, 1.0 - smoothstep(0.012, 0.03, px));
    diffuseColor.rgb = mix(vec3(0.004), vec3(0.085, 0.078, 0.07) * (0.8 + 0.4 * grain), bar);
    pcH = 4.0 * bar; pcRough = mix(1.0, 0.5, bar); pcMetal = 0.6 * bar;
  } else if (part < 4.5) { diffuseColor.rgb *= 0.8 + 0.2 * pcN(p * 7.0) + 0.2 * mix(0.5, grain, fineK); pcRough = 0.88; }
  else if (part < 5.5) { // leaves and grit from the atlas
    vec4 t = texture2D(uPc, vec2(p.x, 1.0 - vPc.y));   // (the atlas's rows from its top)
    if (t.a < 0.4) discard;
    diffuseColor.rgb = t.rgb; pcRough = 0.8;
  } else if (part < 6.5) { pcRough = 0.3; }
  else { // an expansion joint: two steel plates whose fingers mesh over the gap, bolted down, worn bright where the tyres cross
    float tri = (abs(fract(p.x / 0.1) - 0.5) * 4.0 - 1.0) * 1.7, sl = step(abs(tri), 1.0) * 3.74, fine = 1.0 - smoothstep(0.012, 0.05, px);
    float gap = 1.0 - smoothstep(0.005, 0.01, abs(p.y - 0.055 * clamp(tri, -1.0, 1.0)) / sqrt(1.0 + sl * sl));
    float bolt = (1.0 - smoothstep(0.011, 0.016, length(vec2((fract(p.x / 0.25) - 0.5) * 0.25, abs(p.y) - 0.125)))) * fine;
    float worn = 1.0 - smoothstep(0.2, 0.5, abs(abs(p.x) - 0.8));
    gap = mix(0.2, gap, fine);
    vec3 steel = mix(vec3(0.085, 0.078, 0.07), vec3(0.2, 0.195, 0.185), 0.6 * worn) * (0.8 + 0.4 * grain * fineK + 0.2 * pcN(p * 3.0));
    diffuseColor.rgb = mix(steel, vec3(0.006), max(gap, 0.8 * bolt));
    pcH = 3.0 * (1.0 - gap) + 2.0 * bolt; pcRough = mix(mix(0.55, 0.32, worn), 1.0, gap); pcMetal = 0.7 * (1.0 - gap);
  }
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = pcRough;
#ifdef ENGINE_GBUFFER
engineGbRoughness = roughnessFactor;
#endif`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pcMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ // the patterns' relief (pcH, mm) as a derivative bump
  vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)), R1 = cross(sy, normal), R2 = cross(normal, sx);
  float det = dot(sx, R1) * faceDirection; vec2 dH = clamp(vec2(dFdx(pcH), dFdy(pcH)) * 0.002, -0.05, 0.05);
  normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2));
#ifdef ENGINE_GBUFFER
  engineGbN = normal;
#endif
}`);
  };
  m.customProgramCacheKey = () => 'road-pieces-3';
  return m;
}

// ------------------------------------------------------------------ placement
/**
 * The pieces a map gets, by rule (PIECES): [{ type, x, z, yaw, s (scale: [along, up, across]) }], heights apart; a
 * piece on a deck carries its `y` (the deck's surface) and `g` (the deck's rise a metre along the road, [x, z]).
 * @param {object} o
 * @param {{ list: object[], segHash?: object, deckHash?: object, goreRows?: object[] }} o.net  the road network (its
 *   roads: pts, pp, st, ints, a deck's hs and zone; what is paved; its gores)
 * @param {{ get: (x: number, z: number) => number } | null} [o.raster]
 * @param {{ x: number, z: number, kind?: string }[]} [o.trees]  the trees placed (Props' placements)
 * @param {{ x: ArrayLike<number>, z: ArrayLike<number> } | null} [o.parked]  the parked cars
 * @param {boolean} [o.covers]  manholes, valves, inlets
 * @param {boolean} [o.litter]  leaves, grit
 */
export function place({ net, raster = null, trees = [], parked = null, covers = true, litter = true }) {
  const cand = [], C = PIECES.cover, VL = PIECES.valve, I = PIECES.inlet, LF = PIECES.leaves, GR = PIECES.grit;
  const bit = (x, z) => (raster ? raster.get(x, z) : RBIT.ROAD);
  const at = (R, s, lat) => { const [x, z, dx, dz] = samplePolyline(R.pts, R.pp, Math.min(Math.max(s, 0), R.pp.L)); return { x: x - dz * lat, z: z + dx * lat, dx, dz }; };
  // a candidate: its pieces, and the cell (r m, round kx, kz) it would be alone of its kind in (settled at the end)
  const add = (kx, kz, r, ...pieces) => cand.push({ h: placeHash(kx, kz, 99), t: placeHash(pieces[0].x, pieces[0].z, 98), kx, kz, r, pieces });
  const cars = new Map(); // parked cars by 4 m cell
  if (parked) for (let i = 0; i < parked.x.length; i++) { const k = `${Math.floor(parked.x[i] / 4)},${Math.floor(parked.z[i] / 4)}`; (cars.get(k) || cars.set(k, []).get(k)).push(parked.x[i], parked.z[i]); }
  const carNear = (x, z, r) => {
    for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) {
      const a = cars.get(`${i},${j}`); if (a) for (let q = 0; q < a.length; q += 2) if ((a[q] - x) ** 2 + (a[q + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  };
  const yawOf = (dx, dz) => Math.atan2(-dz, dx); // local +x along (dx, dz)
  const streets = net.list.filter((R) => !R.filler && !R.bridge && !R.st.minor && R.st.markings === 1 && R.pp && R.pp.L > 12);
  for (const R of streets) {
    const st = R.st, L = R.pp.L, hw = st.hw, ints = (R.ints || []).filter((it) => Math.abs(it.r) > 2.5);
    const clear = (s, d) => ints.every((it) => Math.abs(it.s - s) > Math.abs(it.r) + d);
    const kerbAt = (s, side) => { // the gutter beside a kerb: road here, sidewalk (and no driveway) just beyond
      const a = at(R, s, side * (hw - 0.3)), b = at(R, s, side * (hw + 0.5));
      return (bit(a.x, a.z) & RBIT.ROAD) && (bit(b.x, b.z) & RBIT.SIDEWALK) && !(bit(b.x, b.z) & (RBIT.ROAD | RBIT.SERVICE)) ? a : null;
    };
    if (covers) {
      // the lanes' middles across the street (the road shader's lane frame)
      const ch = hw - st.parkW - 0.5 * (st.sh[0] + st.sh[1]), xc = 0.5 * (st.sh[0] - st.sh[1]);
      const nL = st.oneway ? Math.max(1, st.lanes) : Math.max(1, Math.floor(st.lanes / 2)), lw = (st.oneway ? 2 : 1) * ch / nL;
      const mids = [];
      for (let j = 0; j < nL; j++) { if (st.oneway) mids.push(xc - ch + (j + 0.5) * lw); else mids.push(xc + (j + 0.5) * lw, xc - (j + 0.5) * lw); }
      for (let s = C.every / 2; s < L - 4; s += C.every) { // a manhole in the middle of a lane
        const c = at(R, s, 0), h = placeHash(c.x, c.z, 1);
        if (h > C.share) continue;
        const sj = s + (placeHash(c.x, c.z, 2) - 0.5) * C.every * 0.6, lat = mids[Math.floor(placeHash(c.x, c.z, 3) * mids.length)] + (placeHash(c.x, c.z, 4) - 0.5) * 0.3; // (clear of the lane lines by a metre)
        if (!clear(sj, C.clear) || sj < 3 || sj > L - 3) continue;
        const p = at(R, sj, lat);
        if (!(bit(p.x, p.z) & RBIT.ROAD)) continue;
        add(p.x, p.z, 2.5, { type: placeHash(p.x, p.z, 5) < C.square ? 'coverSq' : 'cover', x: p.x, z: p.z, yaw: yawOf(p.dx, p.dz), s: [1, (C.proud[0] + (C.proud[1] - C.proud[0]) * placeHash(p.x, p.z, 6)) * 0.001, 1] });
      }
      for (let s = VL.every / 2; s < L - 3; s += VL.every) { // a water valve a stride or two off the kerb or the parked cars
        const c = at(R, s, 0);
        for (const side of [-1, 1]) {
          if (placeHash(c.x, c.z, 10 + side) > VL.share || !clear(s, C.clear)) continue;
          const sh = st.sh[side > 0 ? 1 : 0], off = sh >= 1.4 ? sh / 2 : VL.off + 0.5 * placeHash(c.x, c.z, 16 + side); // (in a bike lane: its middle)
          const p = at(R, s + (placeHash(c.x, c.z, 13 + side) - 0.5) * 8, side * (hw - st.parkW - off));
          if (bit(p.x, p.z) & RBIT.ROAD) add(p.x, p.z, 2.5, { type: 'valve', x: p.x, z: p.z, yaw: yawOf(p.dx, p.dz), s: [1, (3 + 6 * placeHash(p.x, p.z, 6)) * 0.001, 1] });
        }
      }
    }
    for (const it of ints) {
      const r = Math.abs(it.r), c = at(R, it.s, 0);
      // a manhole off the middle of a junction (the sewers meet under it): the same one from each of its streets
      if (covers && r > 4 && placeHash(Math.round(c.x), Math.round(c.z), 20) < C.junction) {
        const a = placeHash(Math.round(c.x), Math.round(c.z), 21) * 6.283, d = 1.2, x = Math.round(c.x) + Math.cos(a) * d, z = Math.round(c.z) + Math.sin(a) * d;
        if (bit(x, z) & RBIT.ROAD) add(Math.round(c.x), Math.round(c.z), 4, { type: 'cover', x, z, yaw: a, s: [1, (C.proud[0] + (C.proud[1] - C.proud[0]) * placeHash(x, z, 6)) * 0.001, 1] });
      }
      if (!st.sidewalk) continue;
      for (const side of [-1, 1]) for (const dir of [-1, 1]) {
        const s = it.s + dir * (r + I.before);
        if (s < 2 || s > L - 2 || !clear(s, I.before - 1)) continue;
        if (!kerbAt(s, side) || !kerbAt(s - 1.2, side) || !kerbAt(s + 1.2, side)) continue;
        const e = at(R, s, side * hw), yaw = yawOf(e.dx * side, e.dz * side); // (local -z into the road)
        if (covers && placeHash(e.x, e.z, 30) < I.share && !carNear(e.x, e.z, 3)) add(e.x, e.z, 3, { type: 'inlet', x: e.x, z: e.z, yaw, s: [1, 1, 1] });
        else if (litter && placeHash(e.x, e.z, 31) < GR.share) add(e.x, e.z, 3, { type: 'grit', x: e.x, z: e.z, yaw, s: [1, 1, 1] });
      }
    }
  }
  // ---- freeways, and every deck
  const J = PIECES.joint, DR = PIECES.drain, SW = PIECES.sweep;
  const paved = (x, z, y) => { // pavement at a point: on the ground, or (y given) a deck at that height
    let on = false;
    if (y === undefined) { if (net.segHash) net.segHash.forEachNear(x, z, 0, () => { on = true; }); }
    else if (net.deckHash) net.deckHash.forEachNear(x, z, 0, (sg) => { if (Math.abs((sg.ha + sg.hb) / 2 - y) < 2) on = true; });
    return on;
  };
  for (const R of net.list) {
    if (R.filler || R.st.minor || !R.st.markings || !R.pp || R.pp.L < 6) continue;
    const st = R.st, L = R.pp.L, fast = st.markings === 2, S = R.pp.s, Z = R.bridge && R.zone ? R.zone : null;
    // a deck's runs [from, to, goes on before, goes on after] (m along the road): where it stands clear of the ground
    // (RoadNetwork.deckStructure's 0.25 m), outside its foot zones; it goes on where it is still up at the road's end
    const up = (i) => R.hs[i] - (R.hg ? R.hg[i] : 0) >= 0.25, d0 = Z ? Z[0] : 0, d1 = Z ? L - Z[1] : L, runs = [];
    if (R.bridge && R.hs) for (let i = 0; i + 1 < S.length; i++) {
      if (!(up(i) || up(i + 1)) || S[i] < d0 - 1e-6 || S[i + 1] > d1 + 1e-6) continue;
      const last = runs[runs.length - 1];
      if (last && last[1] === S[i]) { last[1] = S[i + 1]; last[3] = i + 2 === S.length && up(i + 1); } else runs.push([S[i], S[i + 1], i === 0 && up(0), i + 2 === S.length && up(i + 1)]);
    }
    const deck = runs.length > 0;
    if (!fast && !deck) continue;
    const edge = (s, side) => (R.edge ? R.edge(s, side) : st.hw); // the carriageway's edge from the centre line
    const hsAt = (s) => { let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const t = Math.min(Math.max((s - S[i]) / (S[i + 1] - S[i] || 1), 0), 1); return R.hs[i] + (R.hs[i + 1] - R.hs[i]) * t; };
    // a piece at arc s: on the deck its height and slope are the deck's; in a deck's foot zone, none
    const put = (s, p, c) => {
      if (!R.bridge) return p;
      if (!runs.some((r) => s >= r[0] - 1e-6 && s <= r[1] + 1e-6)) return null;
      const g = (hsAt(Math.min(s + 1, L)) - hsAt(Math.max(s - 1, 0))) / 2;
      return Object.assign(p, { y: hsAt(s) + ROAD_Y, g: [g * c.dx, g * c.dz] });
    };
    if (covers) for (const [a, b, before, after] of runs) { // expansion joints: at a deck's ends (not where it goes on into the next road) and along it
      const n = Math.max(1, Math.round((b - a) / J.every));
      for (let k = 0; k <= n; k++) {
        if ((k === 0 && before) || (k === n && after)) continue;
        const s = a + (b - a) * k / n, c = at(R, s, 0), eL = edge(s, -1), w = eL + edge(s, 1), m = Math.ceil(w / J.lane), pcs = [];
        for (let i = 0; i < m; i++) { const q = at(R, s, -eL + (i + 0.5) * w / m); pcs.push(put(s, { type: 'joint', x: q.x, z: q.z, yaw: yawOf(-c.dz, c.dx), s: [w / m / J.lane, 1, 1] }, c)); }
        add(c.x, c.z, 4, ...pcs);
      }
    }
    if (!fast) continue;
    const open = (s, side) => { // the pavement ends at this edge: nothing paved a metre past it
      const q = at(R, s, side * (edge(s, side) + 1)), y = R.bridge ? hsAt(s) + ROAD_Y : undefined;
      return !paved(q.x, q.z, y) && (R.bridge || !(bit(q.x, q.z) & RBIT.ROAD));
    };
    // a grate at the right shoulder's outer edge (a narrow shoulder: a narrower grate)
    const fit = Math.min(1, st.sh[1] / (DR.in + 2 * DR.collar + PIECES.inlet.grate[1]));
    if (covers && st.sh[1] >= DR.shoulder) for (let s = DR.every / 2; s < L - 4; s += DR.every) {
      const c = at(R, s, 0);
      if (placeHash(c.x, c.z, 50) > DR.share) continue;
      const sj = s + (placeHash(c.x, c.z, 51) - 0.5) * DR.every * 0.5, e = at(R, sj, edge(sj, 1));
      const p = open(sj, 1) && put(sj, { type: 'grate', x: e.x, z: e.z, yaw: yawOf(e.dx, e.dz), s: [1, 1, fit] }, e);
      if (p) add(e.x, e.z, 3, p);
    }
    if (litter) for (let s = SW.every / 2; s < L - 2; s += SW.every) for (const side of [-1, 1]) { // what is swept to its edges
      const width = st.sh[side > 0 ? 1 : 0] - 0.15; // keep the edge stripe clear, including on shoulderless links
      if (width < 0.1) continue;
      const c = at(R, s, side * st.hw);
      if (placeHash(c.x, c.z, 60) > SW.share) continue;
      const sj = s + (placeHash(c.x, c.z, 61) - 0.5) * SW.every * 0.8, e = at(R, sj, side * edge(sj, side));
      const p = open(sj, side) && put(sj, { type: 'sweep', x: e.x, z: e.z, yaw: yawOf(e.dx * side, e.dz * side), s: [1, 1, Math.min(1, width / SW.size[1])] }, e);
      if (p) add(e.x, e.z, 3, p);
    }
  }
  if (litter) for (const G of net.goreRows || []) { // and into the gores: along each side of the chevrons, where they are wide enough
    let run = 0;
    for (let k = 0; k + 1 < G.rows.length; k++) {
      const [ax, az, bx, bz, ya, yb] = G.rows[k], [cx, cz, ex, ez] = G.rows[k + 1], dl = Math.hypot(cx - ax, cz - az);
      run += dl;
      if (run < SW.gore || Math.hypot(bx - ax, bz - az) < SW.wide || dl < 1e-3) continue;
      run = 0;
      // (a row: the main road's side a, the ramp's side b; the strip lies along each, its far edge toward the other)
      for (const [x0, z0, x1, z1, ox, oz, y] of [[ax, az, cx, cz, bx, bz, ya], [bx, bz, ex, ez, ax, az, yb]]) {
        const l = Math.hypot(x1 - x0, z1 - z0) || 1, dx = (x1 - x0) / l, dz = (z1 - z0) / l, side = Math.sign((ox - x0) * -dz + (oz - z0) * dx) || 1;
        if (placeHash(x0, z0, 62) > 0.75) continue;
        // Keep gravel in the unpainted margin. The white edge stripe in
        // RoadMaterial starts 29.5 cm from a full-width gore's side.
        const width = Math.min(0.23, Math.hypot(ox - x0, oz - z0) * 0.14);
        add(x0, z0, 2, { type: 'sweep', x: x0, z: z0, yaw: yawOf(-dx * side, -dz * side),
          s: [0.68, 1, width / SW.size[1]], ...(G.deck && { y, g: [0, 0] }) });
      }
    }
  }
  if (litter) {
    // leaves where a street tree stands within reach of a kerb: a drift against it, loose leaves round it
    const hash = net.segHash;
    for (const t of trees) {
      if (placeHash(t.x, t.z, 40) > LF.share || !hash) continue;
      let best = null, bd = LF.reach + 20;
      hash.forEachNear(t.x, t.z, LF.reach, (sg, u, lat, d) => { const R = sg.road; if (R && !sg.zone && R.st.markings === 1 && !R.bridge && Math.abs(lat) > sg.hw && Math.abs(lat) - sg.hw < bd) { bd = Math.abs(lat) - sg.hw; best = { ax: sg.ax, az: sg.az, bx: sg.bx, bz: sg.bz, hw: sg.hw, u, side: Math.sign(lat) }; } });
      if (!best || bd > LF.reach) continue;
      const ex = best.bx - best.ax, ez = best.bz - best.az, l = Math.hypot(ex, ez) || 1, dx = ex / l, dz = ez / l, side = best.side;
      const along = Math.min(Math.max(best.u * l + (placeHash(t.x, t.z, 41) - 0.5) * 3, 0), l); // (on this stretch of the kerb)
      const x = best.ax + dx * along - dz * side * best.hw, z = best.az + dz * along + dx * side * best.hw;
      const gx = x + dz * side * 0.3, gz = z - dx * side * 0.3, ox = x - dz * side * 0.5, oz = z + dx * side * 0.5;
      if (!(bit(gx, gz) & RBIT.ROAD) || !(bit(ox, oz) & RBIT.SIDEWALK) || (bit(ox, oz) & (RBIT.ROAD | RBIT.SERVICE))) continue;
      const yaw = yawOf(dx * side, dz * side), k = Math.floor(placeHash(x, z, 42) * 3);
      const loose = { type: 'loose', x, z, yaw, s: [1, 1, 1] };
      if (placeHash(x, z, 43) < LF.drift) add(x, z, 2, { type: `drift${k}`, x, z, yaw, s: [1, 1, 1] }, loose); else add(x, z, 2, loose);
    }
  }
  // one of a kind in a cell: of two that would share it, the one whose own place hashes lower stays, in whatever order
  // they were found
  const seen = new Set(), out = [];
  cand.sort((a, b) => a.h - b.h || a.kx - b.kx || a.kz - b.kz || a.t - b.t);
  for (const c of cand) { const k = `${c.r}:${Math.round(c.kx / c.r)},${Math.round(c.kz / c.r)}`; if (!seen.has(k)) { seen.add(k); out.push(...c.pieces); } }
  return out;
}

// ------------------------------------------------------------------ the batch
const D = PIECES.leaves.sizes;
const TYPES = {
  cover: () => coverGeo(PIECES.cover, 24),
  coverSq: () => coverGeo({ ...PIECES.cover, collar: PIECES.cover.collar + 0.06 }, 24, true),
  valve: () => coverGeo(PIECES.valve, 12),
  inlet: inletGeo,
  drift0: () => driftGeo(...D[0]), drift1: () => driftGeo(...D[1]), drift2: () => driftGeo(...D[2]),
  loose: () => patchGeo(2.0, 1.0, 1),
  grit: () => patchGeo(2.0, 0.5, 3),
  sweep: () => patchGeo(...PIECES.sweep.size, 3),
  grate: grateGeo,
  joint: jointGeo,
};

export class RoadPieces {
  /**
   * @param {object} o  place()'s options, and:
   * @param {(x: number, z: number) => number} o.groundAt  the ground under the road surface
   * @param {number} [o.reach=1]  the distances the pieces are shown within, times this (MapWorld `reach`)
   */
  constructor({ groundAt, reach = 1, ...o }) {
    const list = place(o), n = list.length, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _n = new THREE.Vector3();
    this.counts = {}; this.mesh = null; this.n = 0;
    if (!n) return;
    const geos = new Map();
    for (const p of list) { if (!geos.has(p.type)) geos.set(p.type, TYPES[p.type]()); this.counts[p.type] = (this.counts[p.type] || 0) + 1; }
    let V = 0, I = 0;
    for (const g of geos.values()) { V += g.attributes.position.count; I += g.index.count; }
    const bm = this.mesh = new CulledBatchedMesh(n, V, I, piecesMaterial(piecesAtlas()));
    const gid = new Map([...geos].map(([k, g]) => [k, bm.addGeometry(g)]));
    for (const g of geos.values()) g.dispose();
    bm.name = 'road-pieces'; bm.renderOrder = DRAW_LATE.road; bm.frustumCulled = false; bm.castShadow = false; bm.receiveShadow = true;
    this.ids = new Int32Array(n); this.cx = new Float32Array(n); this.cy = new Float32Array(n); this.cz = new Float32Array(n); this.r2 = new Float32Array(n);
    this.vis = new Int8Array(n).fill(1); this.n = n;
    /** Each piece's type (an index into `types`) and heading, for the checks (tools/checks/piece-shots.mjs). */
    this.types = [...geos.keys()]; this.type = new Uint8Array(n); this.yaw = new Float32Array(n);
    list.forEach((p, i) => {
      const e = 0.6, y = (p.y !== undefined ? p.y : groundAt(p.x, p.z) + ROAD_Y) + 0.001;
      if (p.g) _n.set(-p.g[0], 1, -p.g[1]).normalize(); // (on a deck)
      else _n.set(-(groundAt(p.x + e, p.z) - groundAt(p.x - e, p.z)) / (2 * e), 1, -(groundAt(p.x, p.z + e) - groundAt(p.x, p.z - e)) / (2 * e)).normalize();
      _q.setFromUnitVectors(UP, _n).multiply(_q2.setFromAxisAngle(UP, p.yaw));
      _m.compose(new THREE.Vector3(p.x, y, p.z), _q, new THREE.Vector3(p.s[0], p.s[1], p.s[2]));
      const id = this.ids[i] = bm.addInstance(gid.get(p.type));
      bm.setMatrixAt(id, _m);
      this.type[i] = this.types.indexOf(p.type); this.yaw[i] = p.yaw;
      this.cx[i] = p.x; this.cy[i] = y; this.cz[i] = p.z; this.r2[i] = (PIECES.far[p.type.replace(/\d$/, '')] * reach) ** 2;
    });
    this._clock = new LevelClock(0.25, 4);
  }

  /**
   * MapWorld.trimMemory: no piece moves or changes its shape, so once each one's culling sphere is worked out (as
   * CulledBatch.js does on first sight) the batch reads neither its vertices nor its matrices again after their upload.
   */
  trim() {
    const bm = this.mesh, m = new THREE.Matrix4(), s = new THREE.Sphere(), box = new THREE.Box3(), S = bm && bm._sph;
    if (!bm) return;
    for (let i = 0; i < this.n; i++) {
      const id = this.ids[i], g = bm.getGeometryIdAt(id);
      bm.getMatrixAt(id, m); bm.getBoundingBoxAt(g, box); bm.getBoundingSphereAt(g, s).applyMatrix4(m);
      S[4 * id] = s.center.x; S[4 * id + 1] = s.center.y; S[4 * id + 2] = s.center.z; S[4 * id + 3] = s.radius; bm._stale[id] = 0;
    }
    bm.geometry.userData.ownArrays = true; // (releaseStaticGeometry)
    bm._matricesTexture.onUpdate = (t) => { t.image.data = new Float32Array(0); t.onUpdate = null; };
  }

  /** Show the pieces within their distances of the camera (now and then: every quarter second or 4 m). */
  update(dt, cam) {
    if (!this.n || !this._clock.due(dt, cam)) return;
    const { ids, cx, cy, cz, r2, vis, mesh } = this;
    for (let i = 0; i < this.n; i++) {
      const v = (cx[i] - cam.x) ** 2 + (cy[i] - cam.y) ** 2 + (cz[i] - cam.z) ** 2 < r2[i] ? 1 : 0;
      if (v !== vis[i]) { vis[i] = v; mesh.setVisibleAt(ids[i], !!v); }
    }
  }
}
