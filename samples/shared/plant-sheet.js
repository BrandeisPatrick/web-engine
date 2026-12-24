// A city's plant sheet (tools/blender/vegetation/plant_sheet.py) as MapWorld `vegetation` options, on the desktop tier:
//   vegetation: { ...(await plantSheet(game, 'north', `${BASE}plants/sheet.webp`)) }     (null on phones and with ?noplants)
// species: the set of world/Vegetation.js the picture was made for, 'subtropical' or 'north'. The trees, palms, hedges and
// beds: VegModels.js, VegPlants.js, Planting.js.
export async function plantSheet({ desk, flag, camera = null }, species, url) {
  if (!desk || flag('noplants')) return null;
  const leaves = new Image();
  leaves.src = url;
  await leaves.decode();
  return { species, leaves, hero: true, plants: {}, ...(camera && { view: camera }) };
}
