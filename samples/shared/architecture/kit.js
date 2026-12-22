// Standalone use in the asset inspector. The game already owns the material
// set and building buffers, so it needs no separate loader or per-house mesh.
import { GeoBuf, makeFacadeTextures, createFacadeMaterials, enableFacadeDetail, PBR_SETS } from '@vibe/engine/world';
import { makeTextureArray, sharedTextureManifest } from '@vibe/engine/render';
import models from './plans.json' with { type: 'json' };
import { hash } from './layout.js';
import { toneIndex } from './palettes.js';
import { residence } from './residences.js';
import { college } from './campus.js';
import { storeShell } from './stores.js';
import { LAYOUTS } from '../street/stores/layouts.js';
import { residenceFinishes } from './finishes.js';

export async function makeAtlantaKit(
  renderer,
  { base = (import.meta.env?.BASE_URL || '/') + 'nyc/textures-512/', size = 512 } = {}
) {
  const manifest = await sharedTextureManifest(base);
  const layers = PBR_SETS.map(s => ({ ...s, id: manifest?.sets?.[s.role]?.id || s.id }));
  const pbr = await makeTextureArray(renderer, layers, { base, manifest, size, ktx2: false });
  const mats = createFacadeMaterials(makeFacadeTextures(renderer), pbr);
  enableFacadeDetail(mats, { dimRooms: 0.3, shades: 0.45 });
  residenceFinishes(mats);

  // Build many models from the same kit. Position their origins at grade.
  function model(id, { light = false, seed, detail = true, tone, setback = 3.75 } = {}) {
    // The inspector uses reference dimensions in metres. In the city, the
    // same elevations are fitted to the width and depth of each lot.
    const { houses, halls } = models;
    const campus = halls.some(row => row.id === id);
    const plans = campus ? halls : houses;
    const form = plans.findIndex(row => row.id === id);
    if (form < 0) throw new RangeError('Unknown Atlanta building ' + id);
    const { name, w, d, h, seed: key, tone: own } = plans[form];
    const code = hash(seed ?? key, form);
    const atl = {
      x: 0,
      z: 0,
      nx: 0,
      nz: 1,
      w,
      d,
      form,
      tone: toneIndex[tone || own] || 0,
      campus,
      seed: code,
      sign: code & 1024 ? 1 : -1,
      setback,
      skew: 0,
    };
    const buffer = new GeoBuf();
    const draw = campus ? college : residence;
    draw(
      { building: { atl, h, college: campus }, offset: { x: 0, z: 0 }, base: buffer, near: detail ? buffer : null },
      light
    );
    const mesh = buffer.build(mats, name);
    mesh.matrixAutoUpdate = true;
    return mesh;
  }
  // The walls and roofs of a roadside site. Its signs and canopies are drawn by
  // roadside() of the street kit, in the same frame.
  function site(name, { light = false, seed = 7 } = {}) {
    const buffer = new GeoBuf();
    for (const [i, s] of LAYOUTS[name].shells.entries()) {
      const store = { ...s, nx: 0, nz: 1, seed: hash(seed, i) };
      storeShell({ building: { store }, offset: { x: 0, z: 0 }, base: buffer, near: buffer }, light);
    }
    const mesh = buffer.build(mats, name);
    mesh.matrixAutoUpdate = true;
    return mesh;
  }
  return { model, site, materials: mats };
}
