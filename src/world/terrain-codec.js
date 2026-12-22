// The packed form of a terrain (Terrain.js): what a terrain.json holds, about a tenth of its size.
//
//   encodeTerrain({ fine, outer?, info?, smooth? }) -> Uint8Array   (tools; gzip it for the web)
//   decodeTerrain(bytes) -> { fine, outer, info, smooth }           (bytes: already ungzipped)
//
// Grid: { x0, z0, cell, nx, nz, h: Int16Array decimetres, row by row }. Each height is kept as its difference from the
// plane through its three neighbours before it (left + above - above left). On smooth ground that is a few decimetres, so
// it takes one byte; a larger one takes ESCAPE and two more. No imports: it also runs in a Worker and in Node.
const MAGIC = 0x31525254; // 'TRR1'
const ESCAPE = -128;

export function encodeTerrain({ fine, outer = null, info = null, smooth = false }) {
  const grids = [fine, outer].filter(Boolean);
  const head = new TextEncoder().encode(JSON.stringify({ smooth, info, outer: !!outer, grids: grids.map(({ x0, z0, cell, nx, nz }) => ({ x0, z0, cell, nx, nz })) }));
  const out = new Uint8Array(8 + head.length + grids.reduce((n, g) => n + g.nx * g.nz * 3, 0)), view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true); view.setUint32(4, head.length, true); out.set(head, 8);
  let o = 8 + head.length;
  for (const { nx, nz, h } of grids) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const q = k * nx + i, d = h[q] - guess(h, q, i, k, nx);
    if (d > ESCAPE && d < 128) view.setInt8(o++, d);
    else { view.setInt8(o, ESCAPE); view.setInt16(o + 1, h[q], true); o += 3; }
  }
  return out.slice(0, o);
}

export function decodeTerrain(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('not a packed terrain');
  const n = view.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n)));
  let o = 8 + n;
  const grids = head.grids.map((g) => {
    const h = new Int16Array(g.nx * g.nz);
    for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
      const q = k * g.nx + i, d = view.getInt8(o++);
      if (d !== ESCAPE) h[q] = guess(h, q, i, k, g.nx) + d;
      else { h[q] = view.getInt16(o, true); o += 2; }
    }
    return { ...g, h };
  });
  return { fine: grids[0], outer: head.outer ? grids[1] : null, info: head.info, smooth: head.smooth };
}

function guess(h, q, i, k, nx) { return i && k ? h[q - 1] + h[q - nx] - h[q - nx - 1] : i ? h[q - 1] : k ? h[q - nx] : 0; }
