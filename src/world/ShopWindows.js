// ShopWindows: what a shop window shows. An atlas of twelve small shops modelled and lit in Blender
// (tools/blender/buildings/shops.py -> samples/public/buildings/shops.webp), looked up behind the glass of the ground
// floors: the facade shader's shop panes (Buildings.js, store) and the building kit's door bays (BuildingKit.js) call
// the same shopGlass(), so a bay shows one shop at every level and nothing changes where one takes over from the other.
//
// Two reads a pixel, no geometry, no draw call:
//   room     the view ray is cast into the shop's box (as wide as the bay, 3.6 m deep) and the point it meets is looked up
//            in a picture taken from in front of the glass: walls, floor, ceiling, shelves and lamps with their light,
//            sliding behind the glass as the car passes
//   display  what stands in the window, 0.45 m behind the glass and at its true size (busts, cakes, books, a barber's
//            chair, paper taped over an empty shop), cut out by its alpha, in front of the room; it runs on past the bay
// By day the lamps inside read under the awnings and the display takes some of the street's light; at night the lamps
// light the picture (uWinGain, uNight, as the other windows).
//
// Which shop: a code, one whole number a bay: SHOP_KINDS' number (SHOP_LOBBY: an entrance's hall) + 16 x a variant 0..7
// (mirrored, the display shifted, the lamps' light; 7: closed for the night). Buildings.js deals it by a stable hash as
// it places the bay (shopCode), to the kit's piece and to the engine's window unit behind it, so the same shop shows
// where one takes over from the other; the brand world/Signs.js deals to the band over the bay changes the kind
// (shopKind, BuildingKit.nameShop: a coffee sign over a cafe). A far shell's bays take theirs from a hash in the shader.
//
// Loaded with the building kit (loadBuildingKit: the desktop tier); without it (phones) the shader keeps its plain rooms.
//   export SHOP_KINDS, SHOP_ATLAS, SHOP_LOBBY, SHOP_NONE, shopKind, shopCode, GLSL_SHOPS
/** The atlas's cells in order (shops.py KINDS). */
export const SHOP_KINDS = ['clothing', 'grocer', 'bakery', 'cafe', 'books', 'flowers', 'barber', 'diner', 'office', 'hardware', 'bar', 'empty'];
/** The atlas's layout and the box its rooms were taken in (shops.py's constants; test/building-kit.mjs compares them); door: the middle of shop-bay-door's door from the bay's end, m. */
export const SHOP_ATLAS = { size: 2048, cols: 4, room: [512, 384], show: [512, 288], W: 3.2, H: 3.0, D: 3.6, eye: 4.2, y0: 0.45, y1: 2.25, floor: 24 / 255, door: 0.895 };
/** The number after the kinds: an office's or a block's lobby (the office room, nothing in the window). */
export const SHOP_LOBBY = SHOP_KINDS.length;
/** A frontage bay with nothing of the atlas behind it (a garage door, a loading dock): its glass stays as it was. */
export const SHOP_NONE = 15;

// a sign brand's kind (names.json) -> the shop behind its glass
const OF = {
  clothing: ['menswear', 'dry cleaner', 'department store', 'shoe repair', 'surf shop', 'sunglasses', 'clothing'],
  grocer: ['pharmacy', 'grocer', 'convenience', 'discount store', 'deli', 'souvenir'],
  bakery: ['bakery', 'donuts', 'bagels', 'ice cream', 'gelato'],
  cafe: ['coffee', 'cafe', 'juice bar'],
  books: ['books', 'music store'],
  flowers: ['florist', 'flowers'],
  barber: ['barber', 'nail salon', 'tattoo'],
  diner: ['burger', 'pizza', 'grill', 'chicken', 'diner', 'barbecue', 'soul food', 'taqueria', 'steakhouse', 'sushi', 'ramen', 'korean barbecue', 'italian beef', 'hot dogs', 'greek', 'cuban', 'seafood'],
  office: ['bank', 'telecom', 'electronics', 'gym'],
  hardware: ['hardware', 'auto parts', 'tyres', 'car wash', 'parking'],
  bar: ['taproom', 'lounge', 'liquor', 'pub', 'tavern', 'cocktail bar', 'jazz club', 'blues club', 'sports bar', 'karaoke', 'nightclub', 'rooftop bar', 'beach club', 'cigars'],
};
const BY_BRAND = new Map(Object.entries(OF).flatMap(([k, a]) => a.map((b) => [b, SHOP_KINDS.indexOf(k)])));
for (const b of ['hotel', 'theatre', 'bowling']) BY_BRAND.set(b, SHOP_LOBBY);
/** The shop for a sign brand's kind ('coffee' -> the cafe's number), or -1 where none fits. */
export const shopKind = (brandKind) => BY_BRAND.get(brandKind) ?? -1;

// a bay without a brand: every shop alike, an empty one a little less often
const DEALT = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 1, 3, 4, 7, 11];
/** A bay's code by two hashes 0..1: which shop (or `kind`: SHOP_LOBBY for an entrance, SHOP_NONE) and which variant. */
export const shopCode = (h, v, kind = -1) => (kind < 0 ? DEALT[Math.min(DEALT.length - 1, Math.floor(h * DEALT.length))] : kind) + 16 * Math.min(7, Math.floor(v * 8));

const A = SHOP_ATLAS, f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`), CELL = A.room[1] + A.show[1], N = SHOP_KINDS.length;
const OFFICE = SHOP_KINDS.indexOf('office'), EMPTY = SHOP_KINDS.indexOf('empty');
/**
 * shopGlass(code, q, size, door, r, gx, gy, day, lamp): the light that comes out of a shop's glass at a pixel.
 *   q: where on the bay, 0..1 from its left end as seen from the street and up from the floor; gx, gy: q's derivatives
 *   size: the bay, metres; door: metres this glass stands behind the shop front's (over 1: the door's own, set back),
 *     and where across the bay the door's middle is (its card and its plate of hours)
 *   r: the view ray, x right, y up, z into the shop; day: 0..1; lamp: the lamps' light at night
 * shopMean(code, day, lamp): the same for a bay of a few pixels. shopFar(id): the code of a far shell's bay.
 */
export const GLSL_SHOPS = /* glsl */`
uniform sampler2D uShops;
const vec3 SHOP_DAY = vec3(0.36, 0.345, 0.32), SHOP_LAMP = vec3(0.56, 0.52, 0.46);
vec4 shopTexel(float kind, vec2 q, float y0, vec2 px, vec2 gx, vec2 gy) {
  vec2 m = min(0.5 * (abs(gx) + abs(gy)) + 1.0 / px, vec2(0.25)); // no neighbour's cell in the filter
  vec2 at = vec2(mod(kind, ${f(A.cols)}) * ${f(A.room[0])}, floor(kind / ${f(A.cols)}) * ${f(CELL)} + y0 + px.y) + clamp(q, m, 1.0 - m) * vec2(px.x, -px.y);
  vec2 k = vec2(px.x, -px.y) / ${f(A.size)};
  return textureGrad(uShops, at / ${f(A.size)}, gx * k, gy * k);
}
float shopFar(vec2 id) {
  vec2 h = fract(vec2(dot(id, vec2(0.1031, 0.2371)), dot(id, vec2(0.3713, 0.1173)))); h = fract(h * (h.yx + 33.33) * 7.7);
  return floor(h.x * ${f(N)}) + 16.0 * floor(h.y * 8.0);
}
// the lamps of a variant: brighter or dimmer, 7 only a light left on at the back
float shopLit(float v) { return v > 6.5 ? 0.16 : 0.75 + 0.08 * v; }
vec3 shopGlass(float code, vec2 q, vec2 size, vec2 door, vec3 r, vec2 gx, vec2 gy, float day, vec3 lamp) {
  float v = floor(code / 16.0), kind = code - 16.0 * v;
  bool lobby = kind > ${f(N - 0.5)};
  if (lobby) kind = ${f(OFFICE)};
  lamp *= SHOP_LAMP * shopLit(v);
  if (door.x > 1.0 && kind < ${f(EMPTY - 0.5)} && v < 6.5 && !lobby) {
    vec2 m = q * size - vec2(door.y, 0.0), c = (m - vec2(0.0, 1.5)) / vec2(0.36, 0.18) + 0.5, h = (m - vec2(0.0, 1.2)) / 0.24 + 0.5;
    float i = mod(v, 4.0);
    vec2 px = vec2(64.0, 32.0), at = vec2(64.0 * i, 0.0), w = c, g = size / vec2(0.36, 0.18);
    if (h.y < 1.0) { w = h; px = vec2(32.0); at.x = 256.0 + 32.0 * i; g = size / 0.24; }
    if (all(lessThan(abs(w - 0.5), vec2(0.5)))) {
      vec2 k = vec2(px.x, -px.y) / ${f(A.size)};
      vec3 card = textureGrad(uShops, (at + vec2(0.0, ${f(3 * CELL + 32)}) + clamp(w, 0.03, 0.97) * vec2(px.x, -px.y)) / ${f(A.size)}, gx * g * k, gy * g * k).rgb;
      return card * (0.55 * day + lamp * (i > 1.5 && i < 2.5 && w == c ? 1.2 : 0.3)); // the third a tube sign
    }
  }
  if (mod(v, 2.0) > 0.5) { q.x = 1.0 - q.x; r.x = -r.x; gx.x = -gx.x; gy.x = -gy.x; }
  // a wide front is two shops' rooms side by side; the room's height is the floor's, its picture stretched to it
  float n = max(1.0, floor(size.x / 3.7 + 0.5));
  vec3 B = vec3(size.x / n, max(${f(A.H)}, size.y * 0.84), ${f(A.D)});
  // the ray turned a little into the shop: along a street the glass is seen at 60 to 80 degrees, where a true ray meets
  // the side wall within a metre of the window
  r = normalize(vec3(r.x * 0.62, r.y, max(r.z, 0.08)));
  vec2 at = q * size; // metres
  vec3 p = vec3(fract(q.x * n) * B.x, at.y, clamp(door.x, 0.0, B.z - 0.2));
  p.xy = clamp(p.xy, vec2(0.02), B.xy - 0.02);
  vec3 s = vec3(r.x < 0.0 ? -1.0 : 1.0, r.y < 0.0 ? -1.0 : 1.0, 1.0), a = max(abs(r), 1e-4);
  vec3 t = mix(p, B - p, step(0.0, s)) / a;
  vec3 e = p + s * a * min(t.x, min(t.y, t.z));
  vec2 k = ${f(A.eye)} / (${f(A.eye)} + e.z) * vec2(n, size.y / B.y);
  vec3 room = shopTexel(kind, 0.5 + (e.xy / B.xy - 0.5) * ${f(A.eye)} / (${f(A.eye)} + e.z), 0.0, vec2(${f(A.room[0])}, ${f(A.room[1])}), gx * k, gy * k).rgb;
  vec4 show = vec4(0.0);
  float zs = kind > ${f(EMPTY - 0.5)} ? 0.03 : 0.45; // paper: on the glass itself
  if (!lobby && p.z < zs) {
    vec2 w = at + r.xy * (zs - p.z) / r.z;
    vec2 g = size / vec2(${f(A.W)}, ${f(+(A.y1 - A.y0).toFixed(3))});
    show = shopTexel(kind, vec2(fract(w.x / ${f(A.W)} + 0.37 * v), (w.y - ${f(A.y0)}) / ${f(+(A.y1 - A.y0).toFixed(3))}), ${f(A.room[1])}, vec2(${f(A.show[0])}, ${f(A.show[1])}), gx * g, gy * g);
    show.a = smoothstep(${(A.floor + 0.12).toFixed(3)}, 0.8, show.a) * (kind > ${f(EMPTY - 0.5)} ? 1.0 : 1.0 - smoothstep(${f(A.y1 - 0.06)}, ${f(A.y1)}, w.y));
  }
  return mix(room * (SHOP_DAY * day + lamp), show.rgb * (SHOP_DAY * 0.85 * day + lamp * 0.85), show.a);
}
vec3 shopMean(float code, float day, vec3 lamp) {
  float v = floor(code / 16.0), kind = code - 16.0 * v;
  if (kind > ${f(N - 0.5)}) kind = ${f(OFFICE)};
  vec2 c = vec2(mod(kind, ${f(A.cols)}) + 0.5, 0.0) * ${f(A.room[0])} + vec2(0.0, floor(kind / ${f(A.cols)}) * ${f(CELL)} + ${f(A.room[1] / 2)});
  return textureLod(uShops, c / ${f(A.size)}, 6.5).rgb * (SHOP_DAY * day + lamp * SHOP_LAMP * shopLit(v));
}
`;
