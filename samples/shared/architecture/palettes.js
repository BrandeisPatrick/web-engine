// Regional paint charts. A lot draws its own colours from its seed. The chart
// of its district keeps the street in one family, so a block of painted
// Victorians and a cul-de-sac of brown brick never trade colours.
import { PBR } from '@vibe/engine/world';
import { finish } from './masonry.js';

const siding = c => finish(c, PBR.PLAIN, -10);
const slate = c => finish(c, PBR.PLAIN, -11);
const seam = c => finish(c, PBR.PLAIN, -20);
const slats = c => finish(c, PBR.PLAIN, -21);
const louvre = c => finish(c, PBR.PLAIN, -14);
const leaf = c => finish(c, PBR.PLAIN, -15);
const red = c => finish(c, PBR.BRICK_RED);
const painted = c => finish(c, PBR.BRICK_PAINTED);
const dark = c => finish(c, PBR.BRICK_DARK);
const render = c => finish(c, PBR.STUCCO_B);

// porch: the posts of the older open porches. boards: siding. brick: masonry walls and piers. scales: the shingled gables.
// steep multiplies the pitch of the older forms. fence, granite: share of picket fences and of low granite walls at the walk.
const charts = {
  // The mix every district had before. Forms without a chart of their own use it too.
  city: {
    boards: [0xbac6ac, 0xacc3c4, 0xdecbae, 0xe8ddbd, 0x788e98, 0xf2eadd, 0xbdb7aa].map(siding),
    brick: [red(0xffe4cc), red(0xdcb6a1), painted(0xc2a99c), red(0xf2c5a2), painted(0xfff6db)],
    scales: [0x8a7a63, 0x6f7f78, 0xa56d50].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x565352, 0x6a6152, 0x54585a, 0x514640, 0x605e55].map(slate),
    shut: [0x233f35, 0x353736, 0x304151, 0x514134, 0x435854].map(louvre),
    leaf: [0x852e25, 0x315c50, 0x1e3747, 0x95652f, 0x354140, 0x5e2523].map(leaf),
    trim: [finish(0xfff8ea), finish(0xf5ebd5)],
    steep: 1,
    fence: 0,
    granite: 0.06,
  },
  // Inman Park, Grant Park: strong body colours, contrasting shingles, white lace.
  painted: {
    boards: [0x7fa08c, 0xd9b45e, 0x9fb7cf, 0xc77f6b, 0xe6d3a3, 0x8c7ba0, 0x5f8a94, 0xdba08c, 0xeee6d2].map(siding),
    brick: [red(0xe8bfa6), red(0xffdcc4), dark(0xf3d8c6)],
    scales: [0x9c4b3c, 0x3f6a63, 0xc99a3f, 0x4d5b80, 0x7a4a5c].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x4d4a4c, 0x59504c, 0x454d55, 0x6b5146].map(slate),
    shut: [0x274a43, 0x2f3b55, 0x6a2f2c].map(louvre),
    leaf: [0x8f2f2a, 0x2c5f5a, 0x30406b, 0xa3702c, 0x57304a].map(leaf),
    trim: [finish(0xfffaf0), finish(0xfdf1d8)],
    steep: 1.16,
    fence: 0.42,
    granite: 0.2,
    porch: 'turned',
  },
  // Virginia-Highland, East Atlanta: earth colours on low, wide-eaved bungalows.
  bungalow: {
    boards: [0x7f8a68, 0xb59a5c, 0x8a6a4c, 0x6f8288, 0xc9b88f, 0x9a5f48, 0xa9b39a, 0x55655c].map(siding),
    brick: [red(0xd9a98e), red(0xf2c5a2), dark(0xf0d2bd), painted(0xb9a48f)],
    scales: [0x7a5a3d, 0x5f6e56, 0x8a4f3a].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x5b554a, 0x4e4b45, 0x67583f, 0x55605a].map(slate),
    shut: [0x3a4a38, 0x4d3a2a].map(louvre),
    leaf: [0x8a4a22, 0x2f5a4a, 0xb0701f, 0x5a2a22].map(leaf),
    trim: [finish(0xf0e4c6), finish(0xe6ddc8), finish(0xfaf3e2)],
    steep: 0.84,
    fence: 0.1,
    granite: 0.3,
    porch: 'pier',
  },
  // Old Fourth Ward, Summerhill, West End: white and pastel cottages, many tin roofs.
  cottage: {
    boards: [0xf1ede2, 0xd8e2df, 0xe9dba9, 0xb8cfc0, 0xc7d6e4, 0xe3c0aa, 0xf4efe4, 0xa9bdb8].map(siding),
    brick: [red(0xffe0c8), painted(0xe9e2d3), red(0xdcb6a1)],
    scales: [0xd9d2c0, 0x8fa79c, 0xb98d6f].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [seam(0x9aa09f), seam(0x7b8582), slate(0x5a5653), seam(0x8a4f41), slate(0x676257)],
    shut: [0x35544c, 0x2f4058, 0x5a3a33].map(louvre),
    leaf: [0x9a3a2a, 0x2f6b73, 0xc08a2e, 0x3a5a3a, 0x6a3a5a].map(leaf),
    trim: [finish(0xfffaf0), finish(0xf3ecdc)],
    steep: 1.08,
    fence: 0.3,
    granite: 0.08,
    porch: 'turned',
  },
  // Druid Hills, Ansley Park: brown and rose brick, cream stucco, slate.
  garden: {
    boards: [0xeee5cf, 0xd8ceb4, 0xc3c7b6, 0xf4eddd].map(siding),
    brick: [red(0xf0c0a4), red(0xffd9bd), dark(0xffe6d6), red(0xd0a08a), painted(0xf6ecd8)],
    scales: [0x7d6a55, 0x66705f].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x4a4f53, 0x57584f, 0x4c4643, 0x5d625f].map(slate),
    shut: [0x203a30, 0x26303a, 0x3a2c25].map(louvre),
    leaf: [0x23382f, 0x5a2420, 0x1f3040, 0x4a3320].map(leaf),
    trim: [finish(0xfaf2e0), finish(0xf3ead6)],
    steep: 1.1,
    fence: 0,
    granite: 0.16,
  },
  // Buckhead: painted white brick, limestone and old rose brick under dark slate.
  estate: {
    boards: [0xf7f3ea, 0xe9e4d8, 0xd9d8cf].map(siding),
    brick: [painted(0xfffdf6), painted(0xf3efe6), red(0xffd6bf), finish(0xf2e8d5, PBR.STUCCO_B, -13), red(0xe6b49b), painted(0xe3ddd0)],
    scales: [0x5a5a55].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x3b4046, 0x45464a, 0x4b4640, 0x383c3d].map(slate),
    shut: [0x15191c, 0x1f2b29, 0x23303c, 0x2b2623].map(louvre),
    leaf: [0x14181a, 0x2a1f1a, 0x1b2c3a, 0x3c1c1a].map(leaf),
    trim: [finish(0xfffdf6), finish(0xf6f1e4)],
    steep: 1.12,
    fence: 0,
  },
  // Sandy Springs, Dunwoody: brown, tan and rose brick fronts with beige sides.
  suburb: {
    boards: [0xd8ccb2, 0xc7bda6, 0xb9b7a8, 0xe5dcc6, 0xa8ada2, 0xcdbb98].map(siding),
    brick: [red(0xd9a58c), red(0xf0c3a8), dark(0xf3dccb), red(0xc99078), painted(0xcdb9a2)],
    scales: [0xa79b82, 0x8a8574].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x5a5148, 0x4e4a47, 0x6a5e4e, 0x55524f].map(slate),
    shut: [0x3a2620, 0x22352e, 0x262a30, 0x4a1f1e].map(louvre),
    leaf: [0x6a1f1c, 0x20382f, 0x2a2f36, 0x5b3a20].map(leaf),
    trim: [finish(0xf7f1e2), finish(0xeae2cf)],
    steep: 1,
    fence: 0,
  },
  // Doraville, Chamblee, Buford Highway: post-war red and buff brick, pastel gables.
  postwar: {
    boards: [0xe8e2d0, 0xbfd0c4, 0xd9c48f, 0xb7c3cc, 0xe0b9a0, 0xa9b08e].map(siding),
    brick: [red(0xffd0b2), red(0xdfa68b), painted(0xe8d3a8), red(0xf0bb9c), painted(0xf5ecdc)],
    scales: [0xb8ab8e].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [0x6a6459, 0x7a7266, 0x575450, 0x665a50].map(slate),
    shut: [0x2f5a50, 0x6a3a2a, 0x3a4a5a, 0xe6e0d0].map(louvre),
    leaf: [0x2f6a66, 0x9a4a2a, 0xc79a3a, 0x3a3f42].map(leaf),
    trim: [finish(0xf8f3e6), finish(0xece5d3)],
    steep: 0.8,
    fence: 0,
  },
  // West Midtown and the infill lots: white, charcoal, cedar and black steel.
  modern: {
    boards: [slats(0xb57a48), slats(0x8c5c36), siding(0x4c5357), slats(0xc79a66), siding(0xe9e8e3), siding(0x8a9296), siding(0xd8d3c6)],
    brick: [render(0xffffff), render(0x7a8084), red(0xd9b7a0), render(0xe9e4da), painted(0xc9c4b8), render(0x565c60), painted(0x8f8a82)],
    scales: [0x44494c].map(c => finish(c, PBR.PLAIN, -19)),
    roof: [seam(0x3a3f43), seam(0x55595c), slate(0x3f4143)],
    shut: [louvre(0x24282b)],
    leaf: [0xb35a22, 0x1c2023, 0xd0a02c, 0x1f4a4a, 0x7a2a20].map(leaf),
    trim: [finish(0x25292c), finish(0x3b3f42)],
    steep: 0.9,
    fence: 0,
  },
};

export const TONES = Object.keys(charts);
export const toneIndex = Object.fromEntries(TONES.map((id, i) => [id, i]));
const list = Object.values(charts);
export const chart = m => list[m.tone || 0] || list[0];
export const pick = (a, n) => a[(n >>> 0) % a.length];
