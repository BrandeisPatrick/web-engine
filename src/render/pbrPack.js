// One layer of the PBR texture arrays (TextureSets.makeTextureArray) packed from its photo maps' pixels: albedo + AO,
// normal xy + roughness. Pure JS, no three.js: the packing worker (pbrPack.worker.js) and the main thread run the same.

/**
 * @param {Array<{ d: Uint8Array|Uint8ClampedArray, up: boolean }|null>} px  albedo, normal, roughness, AO at S x S RGBA8;
 *        up: rows bottom-up (KTX2), else top-down (a canvas readback)
 * @param {number} S
 * @param {boolean} tint  normalise the albedo to a neutral mean, so a per-instance tint reaches real paint albedos
 * @param {Uint8Array} A  albedo out, @param {Uint8Array} N normal out, from byte o of each
 */
export function packLayer([dif, nor, rough, ao], S, tint, A, N, o = 0) {
  const row = S * 4;
  let mr = 1, mg = 1, mb = 1;
  if (tint) {
    let sr = 0, sg = 0, sb = 0; const step = 7, dd = dif.d;
    for (let i = 0; i < S * S; i += step) { sr += dd[i * 4]; sg += dd[i * 4 + 1]; sb += dd[i * 4 + 2]; }
    const cnt = Math.ceil((S * S) / step);
    const target = 200; // neutral mean ~0.58 linear -> lets tints (<=1) reach real paint albedos
    mr = target / Math.max(8, sr / cnt); mg = target / Math.max(8, sg / cnt); mb = target / Math.max(8, sb / cnt);
  }
  // texture row y (0 = bottom, v = 0) <- source row: bottom-up sources copy straight, canvas rows flip
  const srow = (p, y) => (p.up ? y : S - 1 - y) * row;
  for (let y = 0; y < S; y++) {
    const dst = o + y * row, sd = srow(dif, y), sa = ao ? srow(ao, y) : 0, D = dif.d, Ad = ao ? ao.d : null;
    for (let x = 0; x < row; x += 4) {
      A[dst + x] = Math.min(255, D[sd + x] * mr); A[dst + x + 1] = Math.min(255, D[sd + x + 1] * mg); A[dst + x + 2] = Math.min(255, D[sd + x + 2] * mb);
      A[dst + x + 3] = Ad ? Ad[sa + x] : 255;
    }
  }
  for (let y = 0; y < S; y++) {
    const dst = o + y * row, sn = srow(nor, y), sr = rough ? srow(rough, y) : 0, Nd = nor.d, Rd = rough ? rough.d : null;
    for (let x = 0; x < row; x += 4) {
      N[dst + x] = Nd[sn + x]; N[dst + x + 1] = Nd[sn + x + 1]; N[dst + x + 2] = Rd ? Rd[sr + x] : 200; N[dst + x + 3] = 255;
    }
  }
}

/** The pixels of a decoded picture at S x S, drawn through a 2D context `g` of that size (rows top-down). */
export function pixelsOf(bmp, S, g) {
  g.clearRect(0, 0, S, S);
  g.drawImage(bmp, 0, 0, S, S);
  return g.getImageData(0, 0, S, S).data;
}
