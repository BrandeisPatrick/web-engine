// Signs: a city's invented brands on its streets, from its sign atlas (tools/sign-atlas.mjs: the city's names.json and
// logos.js, the national brands' in samples/shared/brands/; signs.json says where each sign is and what each brand
// is). No real brand, logo or trade dress: every name passes tools/checks/names.mjs (docs/WORLD_STANDARD.md section 9).
//
//   const S = await loadSigns(BASE + 'atlanta/signs/', { renderer, size: 2048 });   // { index, texture } or null
//   const signs = new Signs({ ...S, kit: world.buildingKit, range: 260 });
//   scene.add(signs.group); world.signs = signs; world.plugins.push(signs);       // update(dt, cam, darkness, world)
//   signs.crowns(world);                                       // the places' names on their towers
//   signs.screens(screenSpots(world, { road: /^Collins Avenue$/, at, count: 4 }));  // LED screens
//   signs.add(key, faces) / signs.remove(key)                  // a city's own sign boards (New York's)
//
// What it draws, one instanced quad per face, one draw call (one material, the atlas):
//   shop fronts  on the facade kit's sign bands (sign-fascia) and blade signs (BuildingKit draws the frame and says where
//                the face is: piece.signFace, plan changes counted by kit.version): one brand per shop (a band and the
//                blades over its span), dealt per detail cell from shuffled decks seeded by the cell's place: a national
//                chain on a quarter of the shops (a chain a few times, not on every block), the city's own on most of the
//                rest, a few bands left plain; a shop with a blade takes a brand with a projecting sign (blade or disc)
//   lit at night (atmo.windowGlow): a lightbox glows whole (a pale one as a routed face: its letters glow through a
//                dark face), a band on a dark field lights its letters, channel letters glow (or, dark letters, their
//                halo on the band behind), some shops closed and dark; every face's light held under what the night
//                grade clips to white (sgCap: it keeps its colour and its letters)
//   neon         the neon brands (names.json `neon`): their logos traced as tubes (the atlas's neon cells), glass by day,
//                bright at night in the gas's colour with a soft glow on the backer (PostFX bloom does the rest), a rare
//                stutter, now and then a dead letter (signs.json `neon` spans); a tall blade: the word a letter a row
//                (neonv cells)
//   LED screens  `screens(spots)` (screenSpots: walls the road sees): the ad brands (`ad`) in turn, composed in the
//                shader (the brand's strongest colour, a sweep, its logo sliding in, a dip), an LED dot grid that fades
//                to flat where a dot is under a pixel (no moiré)
//   crowns       `crowns(world)`: each place's name (crown:<id>, cut-out letters) near the top of its tallest record, on
//                its two widest walls, lit at night
// Faces sit 1.6 cm proud of what they are on, with a polygon offset (standard rule 1.7); shop faces fade by dither over
// the last 40 m of `range`. Phones: no kit, so only the crowns and screens, which cost a few instances.
//   export loadSigns, Signs, screenSpots, SIGN_MODES
import * as THREE from 'three';
import { ktx2Support } from '../render/TextureSets.js';
import { kitStretch } from './BuildingKit.js';
import { hash2, mulberry32 } from './geom.js';

/** How a face shows its cell and lights at night. */
export const SIGN_MODES = { PANEL: 0, LIT: 1, LETTERS: 2, HALO: 3, NEON: 4, LED: 5, CROWN: 6 };
const M = SIGN_MODES, PROUD = 0.016, FAR = 1e5;
const NO_FRONT = new Set(['hotel']); // shop brands whose sign is not a band over a shop door
const PROJECTING = new Set(['blade', 'disc']);

/**
 * Fetch a city's sign atlas: signs.json and its picture (signs-<size>.ktx2, 2048 for the desktop, 1024 for phones).
 * Null (with a warning) where the GPU has no KTX2 transcode.
 * @param {string} base folder URL with a trailing slash
 * @param {{ renderer: THREE.WebGLRenderer, size?: number, anisotropy?: number }} o
 */
export async function loadSigns(base, { renderer, size = 2048, anisotropy = 8 }) {
  const kx = ktx2Support(renderer);
  if (!kx || !(await kx.ready)) { console.warn('[Signs] no KTX2 transcoder: no signs'); return null; }
  const [index, texture] = await Promise.all([fetch(`${base}signs.json`).then((r) => { if (!r.ok) throw new Error(`signs.json ${r.status}`); return r.json(); }), kx.loader.loadAsync(`${base}signs-${size}.ktx2`)]);
  texture.anisotropy = anisotropy; texture.colorSpace = THREE.SRGBColorSpace;
  return { index, texture };
}

const lin = (hex) => new THREE.Color(hex); // three reads a hex as sRGB: the colour is linear (as the atlas samples)
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const sat = (c) => 1 - Math.min(c.r, c.g, c.b) / Math.max(c.r, c.g, c.b, 1e-4);
const tint = (t) => new THREE.Color((t >> 16 & 255) / 255, (t >> 8 & 255) / 255, (t & 255) / 255).convertSRGBToLinear();

/** Shuffled copy (seeded). */
function shuffle(a, rnd) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

export class Signs {
  /**
   * @param {{ index: any, texture: THREE.Texture, kit?: any, range?: number, seed?: number }} o  index, texture:
   *   loadSigns'; kit: world.buildingKit (shop fronts; none on phones); range: metres the shop faces draw to
   */
  constructor({ index, texture, kit = null, range = 260, seed = 7 }) {
    this.index = index; this.kit = kit; this.range = range; this.seed = seed;
    this.cells = index.cells;
    this.brands = new Map(index.brands.map((b) => [b.id, b]));
    const shops = index.brands.filter((b) => b.shop && !NO_FRONT.has(b.kind));
    const has = (b, c) => !!this.cells[`${c}:${b.id}`];
    const proj = (b) => PROJECTING.has(b.sign) && (has(b, 'flag') || has(b, 'brand'));
    /** the decks: shop brands national and local, all and those with a projecting sign */
    this.deck = {
      chain: shops.filter((b) => b.scope === 'national'), local: shops.filter((b) => b.scope !== 'national'),
      chainP: shops.filter((b) => b.scope === 'national' && proj(b)), localP: shops.filter((b) => b.scope !== 'national' && proj(b)),
      tall: index.brands.filter((b) => b.sign === 'blade' && (b.shop || b.kind === 'hotel')),
      ad: index.brands.filter((b) => b.ad && this.cells[`brand:${b.id}`]),
      neon: shops.filter((b) => b.neon && !PROJECTING.has(b.sign) && has(b, 'neon')), neonP: shops.filter((b) => b.neon && PROJECTING.has(b.sign) && has(b, 'neon')),
    };
    this.group = new THREE.Group(); this.group.name = 'signs';
    this.sets = new Map(); // key -> faces (instance records), drawn always or within range
    this._planFaces = new WeakMap(); this._kitV = -1; this._at = new THREE.Vector3(Infinity, 0, 0); this._dirty = true;
    this.time = 0;
    this.counts = { faces: 0, neon: 0, screens: 0, crowns: 0 };
    this.material = signMaterial(texture, this.deck.ad.slice(0, 8).map((b) => ({ rect: this.cells[`brand:${b.id}`], colors: b.colors.map(lin), field: lin(b.colors[b.sign === 'letters' ? 1 : 0]), cut: b.sign === 'letters' })));
    this.mesh = null; this._grow(256);
    this.name = 'signs';
  }

  // ---------------------------------------------------------------- brands
  /**
   * The sign a brand shows on a slot: 'front' (a shop's band), 'flag' (the kit's square blade panel) or 'tall' (a tall
   * blade): { id, cell, mode, back (backer colour), light (its light's colour) } or null where it has none for that slot.
   */
  signOf(b, slot) {
    const id = b.id, C = this.cells, c = b.colors.map(lin), cut = b.sign === 'letters';
    const field = cut ? c[1] : c[0], ink = cut ? c[0] : c[1];
    const light = [...c].sort((p, q) => (q.getHSL({}).s * 0.6 + lum(q)) - (p.getHSL({}).s * 0.6 + lum(p)))[0];
    // a pale box's dark letters glow at night in the brand's most saturated colour (none: warm white)
    const glow = c.filter((q) => sat(q) > 0.6 && lum(q) > 0.02).sort((p, q) => sat(q) - sat(p))[0] || null;
    const out = (cell, mode, back = field) => (C[cell] ? { id, cell, mode, back, light, glow } : null);
    const dark = lum(field) < 0.25; // darker than a mid grey
    if (slot === 'front') {
      if (b.neon && !PROJECTING.has(b.sign) && C[`neon:${id}`]) return out(`neon:${id}`, M.NEON, field.clone().multiplyScalar(0.25));
      if (cut) return out(`brand:${id}`, lum(ink) < 0.15 ? M.HALO : M.LETTERS);
      return out(C[`front:${id}`] ? `front:${id}` : `brand:${id}`, b.sign === 'box' ? M.PANEL : dark ? M.LIT : M.PANEL);
    }
    if (slot === 'flag') {
      if (b.neon && PROJECTING.has(b.sign) && C[`neon:${id}`]) return out(`neon:${id}`, M.NEON, field.clone().multiplyScalar(0.2));
      return b.sign === 'blade' ? out(`flag:${id}`, dark ? M.LIT : M.PANEL) : b.sign === 'disc' ? out(`brand:${id}`, M.PANEL, new THREE.Color(0.02, 0.02, 0.022)) : null;
    }
    if (b.sign !== 'blade') return null;
    return b.neon && C[`neonv:${id}`] ? out(`neonv:${id}`, M.NEON, field.clone().multiplyScalar(0.2)) : out(`brand:${id}`, dark ? M.LIT : M.PANEL);
  }

  /** A deal of brands seeded by `seed`: next(projecting) -> a brand (or null: a plain band). */
  dealer(seed) {
    const rnd = mulberry32(seed), D = this.deck, decks = {};
    const from = (k) => { const d = decks[k] || (decks[k] = { cards: shuffle(D[k], rnd), i: 0 }); return d.cards.length ? d.cards[d.i++ % d.cards.length] : null; };
    return {
      rnd,
      next: (proj) => {
        const r = rnd();
        if (!proj && r < 0.08) return null; // a plain band: to let, or the shop's own paint
        return (r < 0.33 && (proj ? D.chainP : D.chain).length ? from(proj ? 'chainP' : 'chain') : null) || from(proj ? 'localP' : 'local') || from(proj ? 'chainP' : 'chain');
      },
    };
  }

  // ---------------------------------------------------------------- faces
  /**
   * A face record: centre (x, y, z), its right (rx, rz: the way its letters run), its normal (nx, nz), size w x h, the
   * cell and mode (signOf), seed (flicker, a dead letter, closed at night), range (m) and gain.
   */
  _face(x, y, z, rx, rz, w, h, s, seed, range, gain = 1, aux = null) {
    const rect = this.cells[s.cell], [u0, v0, u1, v1] = rect, ca = ((u1 - u0) / (v1 - v0)), fa = w / h;
    // the cell fitted inside the face, centred (outside it: its edge, a board's field; letters' backer)
    const map = fa >= ca ? [fa / ca, 0.5 - fa / ca / 2, 1, 0] : [1, 0, ca / fa, 0.5 - ca / fa / 2];
    // aux: a panel's glow (r * 255 + g, b), a neon face's dead letter (its span); [2, 2]: none
    let ax = s.mode === M.PANEL && s.glow ? [Math.round(s.glow.r * 255) + Math.min(s.glow.g, 0.999), s.glow.b] : [2, 2];
    const segs = s.mode === M.NEON && this.index.neon && this.index.neon[s.cell];
    if (segs && segs.length > 2 && hash2(seed, 77) < 0.18) ax = segs[Math.floor(hash2(seed, 78) * segs.length)];
    const closed = s.mode !== M.LED && s.mode !== M.CROWN && hash2(seed, 79) < 0.12 ? 0 : 1;
    return { x, y, z, rx, rz, w, h, rect, map, mode: s.mode, seed: hash2(seed, 80), gain: gain * closed, back: s.back, range, aux: aux || ax, light: s.light, brand: s.id };
  }

  /**
   * Free faces of a city's own (New York's sign boards): [{ x, y, z (centre), nx, nz (facing), w, h, kind: 'front' |
   * 'blade' (both sides, its plane facing nx, nz), seed }]. Each gets a brand from a deal seeded by key; returns the
   * faces with .brand and .light (the sign's colour, linear, for a light in front of it), or null where none fits.
   * `neon`: the share of faces that take one of the neon brands (bars, diners, late shops) as tubes.
   */
  add(key, faces, { range = this.range, neon = 0 } = {}) {
    const deal = this.dealer(hashKey(key) ^ this.seed), out = [], D = this.deck, pick = (d) => d[Math.floor(deal.rnd() * d.length)];
    for (const f of faces) {
      let b = null, s = null;
      const tube = deal.rnd() < neon, blade = f.kind === 'blade', slot = blade ? 'tall' : 'front';
      if (tube && (blade ? D.neonP : D.neon).length) { b = pick(blade ? D.neonP : D.neon); s = this.signOf(b, slot); }
      for (let k = 0; k < 6 && !s; k++) { b = blade ? pick(D.tall) : deal.next(false); s = b && this.signOf(b, slot); }
      if (!s) { f.brand = null; continue; }
      const sd = f.seed ?? Math.floor(deal.rnd() * 1e9);
      if (f.kind === 'blade') for (const g of [1, -1]) out.push(this._face(f.x + f.nx * 0.012 * g, f.y, f.z + f.nz * 0.012 * g, f.nz * g, -f.nx * g, f.w, f.h, s, sd, range, 1.2));
      else out.push(this._face(f.x + f.nx * PROUD, f.y, f.z + f.nz * PROUD, f.nz, -f.nx, f.w, f.h, s, sd, range, 1.2));
      f.brand = b.id; f.light = s.light;
    }
    this.sets.set(key, out); this._dirty = true;
    return faces;
  }
  remove(key) { if (this.sets.delete(key)) this._dirty = true; }

  /** The shop faces on one kit plan (cached per plan): its bands and blades, a brand per shop. */
  _kitFaces(plan) {
    const kit = this.kit.kit, { names, pieces } = kit, A = plan.a, S = 18;
    const bands = [], blades = [];
    for (let i = 0, o = 0; i < plan.n; i++, o += S) {
      const name = names[A[o]];
      if (name === 'sign-fascia') bands.push(o); else if (name === 'blade-sign' || name === 'blade-sign~m') blades.push(o);
    }
    if (!bands.length && !blades.length) return [];
    const B = plan.box, deal = this.dealer(hash2(Math.round((B[0] + B[2]) / 4), Math.round((B[1] + B[3]) / 4)) * 4294967296 ^ this.seed);
    const shops = bands.map((o) => ({ o, blades: [] })), out = [];
    // a blade over a band's span is that shop's
    for (const ob of blades) {
      const own = shops.find(({ o }) => {
        if (Math.abs(A[o + 4] - A[ob + 4]) + Math.abs(A[o + 5] - A[ob + 5]) > 0.01) return false;
        const dx = A[ob + 1] - A[o + 1], dz = A[ob + 3] - A[o + 3], along = dx * A[o + 5] - dz * A[o + 4], across = dx * A[o + 4] + dz * A[o + 5];
        return Math.abs(across) < 0.6 && along > -0.5 && along < 3.2 + A[o + 6] + 0.5;
      });
      if (own) own.blades.push(ob); else shops.push({ o: -1, blades: [ob] });
    }
    const fascia = pieces['sign-fascia'], blade = pieces['blade-sign'];
    for (const shop of shops) {
      const proj = shop.blades.length > 0, b = deal.next(proj);
      if (!b) continue;
      const seed = Math.floor(deal.rnd() * 1e9);
      if (shop.o >= 0 && fascia && fascia.signFace) {
        const o = shop.o, s = this.signOf(b, 'front');
        if (s) {
          const F = fascia.signFace, meta = fascia.meta, W = meta.W + A[o + 6], H = meta.H + A[o + 7], ky = A[o + 9], kx = A[o + 16], kz = A[o + 17];
          const x0 = kitStretch(meta, F[0], F[1], W, H)[0], x1 = kitStretch(meta, F[3], F[4], W, H)[0];
          const ox = A[o + 4], oz = A[o + 5], rx = oz, rz = -ox, xc = (x0 + x1) / 2 * kx, yc = (F[1] + F[4]) / 2 * ky, zc = F[5] * kz + PROUD;
          const f = this._face(A[o + 1] + rx * xc + ox * zc, A[o + 2] + yc, A[o + 3] + rz * xc + oz * zc, rx, rz, (x1 - x0) * Math.abs(kx), (F[4] - F[1]) * ky, s, seed, this.range);
          if (s.mode === M.LETTERS || s.mode === M.HALO) f.back = tint(A[o + 14]).multiplyScalar(0.7); // channel letters on the band's own paint
          out.push(f);
        }
      }
      const s = blade && blade.signFace && this.signOf(b, 'flag');
      if (!s) continue;
      for (const o of shop.blades) {
        const F = blade.signFace, ky = A[o + 9], ox = A[o + 4], oz = A[o + 5], rx = oz, rz = -ox;
        const yc = (F[1] + F[4]) / 2 * ky, zc = (F[2] + F[5]) / 2, w = F[5] - F[2], h = (F[4] - F[1]) * ky;
        for (const g of [1, -1]) { // the panel's two sides: the letters run toward the wall on +x, away on -x
          const xf = (g > 0 ? F[3] : -F[0]) + PROUD;
          out.push(this._face(A[o + 1] + rx * xf * g + ox * zc, A[o + 2] + yc, A[o + 3] + rz * xf * g + oz * zc, -ox * g, -oz * g, w, h, s, seed, this.range));
        }
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- crowns, screens
  /**
   * Each place's name near the top of its tallest map record (signs.json places' records: the world's data, bake frame
   * shifted by world.offset), on the record's two widest walls that face apart, the letters' height a fifth of the wall's
   * width up to 7 m; records under 30 m tall get none. Returns the number placed.
   */
  crowns(world) {
    const B = (world.data.buildings || []).filter((b) => b && b.p && b.p.length > 2 && b.h > 30), off = world.offset || { x: 0, z: 0 }, faces = [];
    const taken = new Set();
    for (const pl of this.index.places || []) {
      const K = pl.records, cell = `crown:${pl.id}`;
      if (!K || !K.at || !(K.r > 0) || !this.cells[cell]) continue;
      const names = [].concat(K.name), ax = K.at[0] - off.x, az = K.at[1] - off.z;
      let top = null;
      for (const b of B) {
        if (taken.has(b) || !names.includes(b.n ?? null) || (K.type && ![].concat(K.type).includes(b.t))) continue;
        const [cx, cz] = mid(b.p);
        if (Math.hypot(cx - ax, cz - az) <= K.r && (!top || b.h > top.h)) top = b;
      }
      if (!top) continue;
      taken.add(top);
      const p = top.p, n = p.length, cw = ccw(p) ? 1 : -1, edges = [];
      for (let i = 0; i < n; i++) {
        const a = p[i], c = p[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L > 12) edges.push({ a, c, L, nx: (c[1] - a[1]) / L * cw, nz: -(c[0] - a[0]) / L * cw });
      }
      edges.sort((e, f) => f.L - e.L);
      const pick = edges.slice(0, 1);
      const e2 = edges.find((e) => e.nx * pick[0]?.nx + e.nz * pick[0]?.nz < -0.5) || edges.find((e) => Math.abs(e.nx * pick[0]?.nx + e.nz * pick[0]?.nz) < 0.5);
      if (e2) pick.push(e2);
      const [u0, v0, u1, v1] = this.cells[cell], aspect = (u1 - u0) / (v1 - v0);
      const gy = world.getGroundHeight(...mid(p)) ?? 0;
      for (const e of pick) {
        const w = Math.min(e.L * 0.8, 7 * aspect), h = w / aspect, mx = (e.a[0] + e.c[0]) / 2, mz = (e.a[1] + e.c[1]) / 2;
        const y = gy + top.h - h / 2 - Math.max(1.2, h * 0.4);
        const s = { cell, mode: M.CROWN, back: new THREE.Color(0, 0, 0), light: lin('#ffffff') };
        faces.push(this._face(mx + e.nx * 0.35, y, mz + e.nz * 0.35, e.nz, -e.nx, w, h, s, hashKey(pl.id), FAR, 1.4));
      }
    }
    this.sets.set('crowns', faces); this._dirty = true; this.counts.crowns = faces.length;
    return faces.length;
  }

  /** LED screens at spots ([{ x, y, z, nx, nz, w, h }], screenSpots'): the ad brands in turn. */
  screens(spots, { range = 1200 } = {}) {
    const faces = spots.map((p, i) => Object.assign(this._face(p.x + p.nx * 0.03, p.y, p.z + p.nz * 0.03, p.nz, -p.nx, p.w, p.h, { cell: Object.keys(this.cells)[0], mode: M.LED, back: new THREE.Color(0.01, 0.01, 0.012), light: lin('#ffffff') }, i * 7919 + 13, range, 1, [p.w / p.h, i * 3 + (p.x * 0.01 % 1)]), { view: p.view }));
    this.sets.set('screens', faces); this._dirty = true; this.counts.screens = faces.length;
    return faces;
  }

  // ---------------------------------------------------------------- per frame
  /** MapWorld plugin hook (or call it yourself): night, time, and the faces in range when the kit's plans or the camera moved. */
  update(dt, cam, darkness, world) {
    this.time += dt;
    const U = this.material.userData.u, glow = world && world.atmo ? world.atmo.windowGlow : darkness;
    U.uTime.value = this.time; U.uNight.value = glow; if (cam) U.uEye.value.copy(cam);
    if (this.kit && this.kit.version !== this._kitV) { this._kitV = this.kit.version; this._dirty = true; }
    if (!cam || (!this._dirty && this._at.distanceToSquared(cam) < 900)) return;
    this._dirty = false; this._at.copy(cam);
    this._rebuild(cam);
  }

  _rebuild(cam) {
    const list = [], R2 = (this.range + 60) ** 2;
    const near = (f) => f.range >= FAR || (f.x - cam.x) ** 2 + (f.z - cam.z) ** 2 < R2;
    if (this.kit) {
      for (const { plan } of this.kit.plans.values()) {
        const B = plan.box, d = this.range + 60;
        if (cam.x < B[0] - d || cam.x > B[2] + d || cam.z < B[1] - d || cam.z > B[3] + d) continue;
        let F = this._planFaces.get(plan);
        if (!F) { F = this._kitFaces(plan); this._planFaces.set(plan, F); }
        for (const f of F) if (near(f)) list.push(f);
      }
    }
    for (const F of this.sets.values()) for (const f of F) if (near(f)) list.push(f);
    if (list.length > this._cap) this._grow(list.length * 1.5);
    const m = this.mesh, g = m.geometry, A = g.attributes, T = m.instanceMatrix.array;
    list.forEach((f, i) => {
      T.set([f.rx * f.w, 0, f.rz * f.w, 0, 0, f.h, 0, 0, -f.rz, 0, f.rx, 0, f.x, f.y, f.z, 1], i * 16); // right, up, normal (right x up), centre
      A.aRect.array.set(f.rect, i * 4); A.aMap.array.set(f.map, i * 4);
      A.aLook.array.set([f.mode, f.seed, f.gain, f.range], i * 4);
      A.aBack.array.set([f.back.r, f.back.g, f.back.b], i * 3); A.aAux.array.set(f.aux, i * 2);
    });
    for (const a of [m.instanceMatrix, A.aRect, A.aMap, A.aLook, A.aBack, A.aAux]) { a.clearUpdateRanges(); a.addUpdateRange(0, list.length * a.itemSize); a.needsUpdate = true; }
    m.count = list.length; m.visible = list.length > 0;
    this.counts.faces = list.length; this.counts.neon = list.filter((f) => f.mode === M.NEON).length;
  }

  _grow(n) {
    n = Math.ceil(n);
    const geo = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
    geo.index = plane.index;
    for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, plane.getAttribute(k));
    for (const [k, w] of [['aRect', 4], ['aMap', 4], ['aLook', 4], ['aBack', 3], ['aAux', 2]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(geo, this.material, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.name = 'signs'; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.count = 0; m.visible = false;
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.group.add(m); this.mesh = m; this._cap = n; this._dirty = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

const mid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; } return a > 0; };
const hashKey = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);

/**
 * Where LED screens go: walls of buildings (world.data.buildings, 10 m and taller) that drivers on a road whose name
 * matches `road` see: from its centre lines 25 to 60 m off, within 72 degrees of the wall's normal, with nothing in the
 * way (another building, a street tree's crown, a sign of world.signs, `avoid`) from two places or more. With `cross`:
 * only walls within 40 m of where such a road crosses one matching `cross` (a corner). The screen goes at the wall's end
 * nearer the road, 16 x 9, `minW` to `maxW` m wide (its logo reads at 60 m), the bottom `base` m above the street, nothing
 * of `avoid` on that stretch of wall; nearest `at` first, at least `gap` m apart, `count` of them: [{ x, y, z (centre,
 * on the wall), nx, nz, w, h, view: [x, z] (the place on the road that sees it most squarely) }]. `keep(record)`: the
 * records a screen may go on (by default none a landmark model claimed, `_lm`); `avoid`: [{ x, z, r, y0, y1 }] more
 * things in the way or on the walls (a city's own signs), heights in world units.
 */
export function screenSpots(world, { road, cross = null, at = { x: 0, z: 0 }, radius = 900, count = 4, gap = 30, minW = 8, maxW = 14, base = 5, keep = (b) => !b._lm, avoid = [] }) {
  const near = (r, d = radius) => r.p.some(([x, z]) => Math.hypot(x - at.x, z - at.z) < d);
  const lines = (world.data.roads || []).filter((r) => r.n && road.test(r.n) && r.p && near(r)).map((r) => r.p);
  if (!lines.length) return [];
  let corners = null;
  if (cross) {
    corners = [];
    const others = (world.data.roads || []).filter((r) => r.n && cross.test(r.n) && !road.test(r.n) && r.p && near(r)).map((r) => r.p);
    for (const a of lines) for (const b of others) for (let i = 0; i < a.length - 1; i++) for (let j = 0; j < b.length - 1; j++) { const q = segX(a[i], a[i + 1], b[j], b[j + 1]); if (q) corners.push(q); }
  }
  const gy = (x, z) => world.getGroundHeight(x, z) ?? 0;
  const eyes = []; // where drivers see from: every 5 m along the road, 2.5 m up
  for (const P of lines) for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < L; s += 5) { const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L; if (Math.hypot(x - at.x, z - at.z) < radius + 60) eyes.push([x, gy(x, z) + 2.5, z]); }
  }
  const dist = (x, z) => { let best = Infinity; for (const P of lines) for (let i = 0; i < P.length - 1; i++) best = Math.min(best, segD(x, z, P[i], P[i + 1])); return best; };
  const B = (world.data.buildings || []).filter((b) => b && b.p && b.p.length > 2 && near(b, radius + 120)).map((b) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of b.p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    return { b, box: [x0, z0, x1, z1] };
  });
  // in the way: the street trees' crowns, the signs' faces (a blade across the view), `avoid`
  const T = (world.props && world.props.trees && world.props.trees.placements) || [];
  const faces = world.signs ? [...world.signs.sets.values()].flat().filter((f) => f.mode !== M.LED && f.mode !== M.CROWN) : [];
  const blocks = [
    ...T.filter((t) => Math.hypot(t.x - at.x, t.z - at.z) < radius + 80).map((t) => { const g = gy(t.x, t.z); return { x: t.x, z: t.z, r: 3.2 * t.s, y0: g + 2.5, y1: g + 12 * t.s }; }),
    ...faces.map((f) => ({ x: f.x, z: f.z, r: f.w / 2, y0: f.y - f.h / 2, y1: f.y + f.h / 2 })), ...avoid];
  const clear = (e, p, own) => {
    const dx = p[0] - e[0], dz = p[2] - e[2], L2 = dx * dx + dz * dz;
    for (const k of blocks) {
      const t = Math.max(0, Math.min(1, ((k.x - e[0]) * dx + (k.z - e[2]) * dz) / L2)), y = e[1] + (p[1] - e[1]) * t;
      if (Math.hypot(e[0] + dx * t - k.x, e[2] + dz * t - k.z) < k.r && y > k.y0 && y < k.y1) return false;
    }
    const x0 = Math.min(e[0], p[0]), x1 = Math.max(e[0], p[0]), z0 = Math.min(e[2], p[2]), z1 = Math.max(e[2], p[2]);
    for (const { b, box } of B) {
      if (b === own || box[0] > x1 || box[2] < x0 || box[1] > z1 || box[3] < z0) continue;
      for (let i = 0; i < b.p.length; i++) if (segX([e[0], e[2]], [p[0], p[2]], b.p[i], b.p[(i + 1) % b.p.length])) return false;
    }
    return true;
  };
  const cand = [];
  for (const { b } of B) {
    if (!(b.h >= 10) || !keep(b)) continue;
    const p = b.p, cw = ccw(p) ? 1 : -1;
    for (let i = 0; i < p.length; i++) {
      let a = p[i], c = p[(i + 1) % p.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]), w = Math.min(maxW, L - 2, (b.h - base - 1) * 16 / 9);
      if (w < minW) continue;
      const nx = (c[1] - a[1]) / L * cw, nz = -(c[0] - a[0]) / L * cw;
      if (dist(a[0], a[1]) > dist(c[0], c[1])) [a, c] = [c, a]; // from the end nearer the road
      const u = (w / 2 + 1) / L, x = a[0] + (c[0] - a[0]) * u, z = a[1] + (c[1] - a[1]) * u;
      if (Math.hypot(x - at.x, z - at.z) > radius || dist(x, z) > 45) continue;
      if (corners && !corners.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 40)) continue;
      cand.push({ b, x, z, nx, nz, w, h: w * 9 / 16, tx: (c[0] - a[0]) / L, tz: (c[1] - a[1]) / L, d: Math.hypot(x - at.x, z - at.z) });
    }
  }
  cand.sort((a, b) => a.d - b.d);
  const out = [];
  for (const c of cand) {
    if (out.length >= count) break;
    if (out.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < gap)) continue;
    const y = gy(c.x + c.nx * 3, c.z + c.nz * 3) + base + c.h / 2;
    // nothing of `avoid` on this stretch of wall (a city's own sign in front of the screen)
    if (avoid.some((k) => Math.abs((k.x - c.x) * c.tx + (k.z - c.z) * c.tz) < c.w / 2 + k.r && Math.abs((k.x - c.x) * c.nx + (k.z - c.z) * c.nz) < 2 + k.r && k.y1 > y - c.h / 2 && k.y0 < y + c.h / 2)) continue;
    const pts = [-0.4, 0, 0.4].map((s) => [c.x + c.tx * c.w * s + c.nx * 0.5, y, c.z + c.tz * c.w * s + c.nz * 0.5]);
    const seen = eyes.map((e) => { const dx = e[0] - c.x, dz = e[2] - c.z, d = Math.hypot(dx, dz); return { e, d, cos: (dx * c.nx + dz * c.nz) / d }; })
      .filter((o) => o.d >= 25 && o.d <= 60 && o.cos > 0.3).sort((p, q) => q.cos - p.cos);
    const ok = [];
    for (const o of seen) { if (pts.every((p) => clear(o.e, p, c.b))) ok.push(o); if (ok.length >= 2) break; }
    if (ok.length < 2) continue;
    out.push({ x: c.x, y, z: c.z, nx: c.nx, nz: c.nz, w: c.w, h: c.h, view: [ok[0].e[0], ok[0].e[2]] });
  }
  return out;
}
function segD(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
}

// ---------------------------------------------------------------- the material
function signMaterial(map, ads) {
  const n = Math.max(1, ads.length);
  const u = {
    uTime: { value: 0 }, uNight: { value: 0 }, uEye: { value: new THREE.Vector3() },
    uAds: { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector4(...(ads[i % n] ? ads[i % n].rect : [0, 0, 1, 1]))) },
    // a screen's ground: the most saturated of the brand's colours that is not pale (a pale screen washes out), at a
    // screen's level (a navy field is all but black); none: near black. w: 1 for cut-out letters
    uAdField: { value: Array.from({ length: 8 }, (_, i) => {
      const a = ads[i % n]; if (!a) return new THREE.Vector4();
      const g = a.colors.filter((c) => sat(c) > 0.25 && lum(c) < 0.55).sort((p, q) => sat(q) - sat(p))[0];
      const f = g ? g.clone().multiplyScalar(0.45 / Math.max(g.r, g.g, g.b, 0.02)) : new THREE.Color(0.012, 0.014, 0.02);
      return new THREE.Vector4(f.r, f.g, f.b, a.cut ? 1 : 0);
    }) },
    uAdCell: { value: Array.from({ length: 8 }, (_, i) => { const a = ads[i % n]; return a ? new THREE.Vector3(a.field.r, a.field.g, a.field.b) : new THREE.Vector3(); }) }, // the logo cell's own field
  };
  const m = new THREE.MeshStandardMaterial({ name: 'signs', roughness: 0.42, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.map = map; // for the map's uv transform and colour space decode: sampled below by the face's own coordinates
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aRect; attribute vec4 aMap; attribute vec4 aLook; attribute vec3 aBack; attribute vec2 aAux;
uniform vec3 uEye;
varying vec2 vF; varying vec4 vRect; varying vec4 vMapC; varying vec4 vLook; varying vec3 vBack; varying vec2 vAux; varying float vFade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vF = uv; vRect = aRect; vMapC = aMap; vLook = aLook; vBack = aBack; vAux = aAux;
{ float d = distance(instanceMatrix[3].xz, uEye.xz);
  vFade = 1.0 - smoothstep(aLook.w - 40.0, aLook.w, d);
  if (vFade <= 0.0) transformed = vec3(0.0); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime, uNight; uniform vec4 uAds[8]; uniform vec4 uAdField[8]; uniform vec3 uAdCell[8];
varying vec2 vF; varying vec4 vRect; varying vec4 vMapC; varying vec4 vLook; varying vec3 vBack; varying vec2 vAux; varying float vFade;
float sgHash(float n) { return fract(sin(n) * 43758.5453); }
// a face's light held under what the night grade clips to white: a pale colour to 0.45, a saturated one up to 1.6 (bloom
// then spreads its own colour), so a lightbox keeps its colour and its letters
vec3 sgCap(vec3 e) { float m = max(e.r, max(e.g, e.b)), s = 1.0 - min(e.r, min(e.g, e.b)) / max(m, 1e-4); return e * min(1.0, mix(0.45, 1.6, s * s) / max(m, 1e-4)); }`)
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
vec4 sgCell(vec4 R, vec2 c, float bias) { vec2 h = vec2(0.5 / 2048.0) / max(R.zw - R.xy, vec2(1e-4)); return texture2D(map, mix(R.xy, R.zw, clamp(c, h, 1.0 - h)), bias); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vFade) discard;
int sgM = int(vLook.x + 0.5);
vec2 sgC = vec2(vF.x * vMapC.x + vMapC.y, vF.y * vMapC.z + vMapC.w);
bool sgIn = all(greaterThanEqual(sgC, vec2(0.0))) && all(lessThanEqual(sgC, vec2(1.0)));
vec4 sgT = sgCell(vRect, sgC, 0.0);
if (!sgIn && sgM != 0 && sgM != 1) sgT.a = 0.0; // letters, tubes, crowns: nothing past the cell
if (sgM == 6 && sgT.a < 0.5) discard;          // a crown: cut-out letters
vec3 sgE = vec3(0.0);`)
      .replace('#include <map_fragment>', `
{
  float lit = smoothstep(0.08, 0.75, uNight) * vLook.z;
  vec3 col = mix(vBack, sgT.rgb, sgT.a);
  if (sgM <= 1) col *= 1.0 - 0.85 * min(lit, 1.0); // a lit panel is translucent: at night its light, not the street's on it
  if (sgM == 0) {
    // a lightbox glows whole; a pale one (white, cream) is lit as a routed face: its letters and marks glow through (dark
    // ones in the brand's most saturated colour or warm white, coloured ones their own) on a dark face (a white field
    // glowing whole blew out, its letters lost)
    float bm = max(vBack.r, max(vBack.g, vBack.b)), pale = smoothstep(0.35, 0.6, bm) * (1.0 - smoothstep(0.3, 0.5, 1.0 - min(vBack.r, min(vBack.g, vBack.b)) / max(bm, 1e-4)));
    float ink = sgT.a * smoothstep(0.06, 0.25, distance(sgT.rgb, vBack));
    vec3 th = sgT.rgb / max(max(sgT.r, max(sgT.g, sgT.b)), 1e-3);
    vec3 gw = vAux.y < 1.5 ? vec3(floor(vAux.x) / 255.0, fract(vAux.x), vAux.y) : vec3(1.0, 0.86, 0.66); // dark letters' glow
    vec3 glyph = mix(gw / max(max(gw.r, max(gw.g, gw.b)), 1e-3), th, smoothstep(0.35, 0.6, 1.0 - min(th.r, min(th.g, th.b))));
    sgE = mix(mix(vBack, sgT.rgb, sgT.a) * 2.0, mix(vBack * 0.015, glyph * 1.4, ink), pale) * lit;
  }
  else if (sgM == 1) sgE = sgT.rgb * smoothstep(0.12, 0.45, dot(sgT.rgb, vec3(0.2126, 0.7152, 0.0722))) * lit * 2.6; // the letters on a dark field
  else if (sgM == 2 || sgM == 6) sgE = sgT.rgb * sgT.a * lit * 2.4;                          // channel letters, a crown
  else if (sgM == 3) { float b = sgCell(vRect, sgC, 3.0).a; sgE = vec3(1.0, 0.82, 0.6) * max(0.0, b * 1.6 - sgT.a) * lit * 1.6; } // halo behind dark letters
  else if (sgM == 4) {                                                                          // neon
    float t = uTime + vLook.y * 91.0, s = vLook.y;
    float on = (0.95 + 0.05 * sin(t * 47.0 + s * 20.0)) * (1.0 - 0.85 * step(0.988, sgHash(floor(t * 11.0) + s * 53.0)) * step(0.82, s));
    if (sgC.x > vAux.x && sgC.x < vAux.y) on *= 0.04 + 0.9 * step(0.97, sgHash(floor(t * 7.0) + s * 7.0));   // a dead letter, now and then a spark
    float halo = sgCell(vRect, sgC, 2.5).a;
    // the gas's colour: deeper than the drawn tube; a pale tube takes the backer's hue where it has one
    vec3 hue = sgT.rgb / max(max(sgT.r, max(sgT.g, sgT.b)), 1e-3), fh = vBack / max(max(vBack.r, max(vBack.g, vBack.b)), 1e-4);
    hue = mix(hue * hue, fh, (1.0 - smoothstep(0.25, 0.45, 1.0 - min(hue.r, min(hue.g, hue.b)))) * smoothstep(0.35, 0.6, 1.0 - min(fh.r, min(fh.g, fh.b))));
    col = mix(vBack, mix(sgT.rgb * 0.55 + 0.25, sgT.rgb, uNight), sgT.a);                    // glass tubes by day
    sgE = (mix(hue, vec3(1.0), 0.12) * sgT.a * 1.8 + hue * max(0.0, halo - sgT.a) * 0.5) * on * max(lit, 0.04 * vLook.z);
  } else if (sgM == 5) {                                                                        // LED screen
    float T = uTime + vAux.y * 9.0, P = 7.0, k = floor(T / P), ph = fract(T / P);
    int i = int(mod(k + vAux.y, 8.0));
    vec4 R = uAds[i]; vec4 F = uAdField[i]; vec3 cf = uAdCell[i];
    vec2 f = vF;
    vec3 bg = F.rgb * (0.55 + 0.45 * (1.0 - f.y * 0.7)) + 0.08 * smoothstep(0.9, 1.0, sin((f.x + f.y * 0.4) * 5.0 - T * 1.3));
    float ca = (R.z - R.x) / max(R.w - R.y, 1e-4), fa = vAux.x, hL = min(0.42, 0.7 * fa / ca), wL = hL * ca / fa;
    float slide = (1.0 - smoothstep(0.0, 0.07, ph)) * 1.2 - smoothstep(0.94, 1.0, ph) * 1.2;
    vec2 lc = vec2((f.x - 0.5 - slide) / wL + 0.5, (f.y - 0.5) / hL + 0.5);
    vec4 L = sgCell(R, lc, 0.0);
    float inL = step(0.0, lc.x) * step(lc.x, 1.0) * step(0.0, lc.y) * step(lc.y, 1.0);
    // the logo on the screen's ground: its own field gone (cut-out letters: their shape), a colour of its own where it is
    // strong and unlike the ground, white elsewhere
    float lk = inL * L.a * (F.w > 0.5 ? 1.0 : smoothstep(0.03, 0.12, distance(L.rgb, cf)));
    vec3 lh = L.rgb / max(max(L.r, max(L.g, L.b)), 1e-3);
    float own = step(0.45, 1.0 - min(lh.r, min(lh.g, lh.b))) * step(0.35, distance(normalize(lh), normalize(F.rgb + 1e-4)));
    vec3 c = mix(bg, mix(vec3(1.0), lh, own), lk);
    c *= mix(0.15, 1.0, smoothstep(0.0, 0.03, ph) * (1.0 - smoothstep(0.97, 1.0, ph)));          // a dip between ads
    vec2 g = f * vec2(fa, 1.0) * 72.0, px = fwidth(g);                                         // the dot grid, flat where a dot is under a pixel
    float dots = (1.0 - smoothstep(0.3, 0.48, length(fract(g) - 0.5)));
    c *= mix(0.25 + 1.1 * dots, 1.0, smoothstep(0.3, 0.75, max(px.x, px.y)));
    col = vec3(0.012);
    sgE = c * 0.85;
  }
  sgE = sgCap(sgE);
  diffuseColor.rgb *= col;
}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += sgE;');
  };
  m.customProgramCacheKey = () => 'signs-2';
  m.userData.u = u;
  return m;
}
