// Draw one roadside site. name is a plan of layouts.js. Filling stations also
// take a brand. The origin is on the back edge of the public walk.
import { station } from './fuel.js';
import { coffeeHouse, burgerStand } from './drive.js';
import { discount, grocery, pharmacy } from './large.js';

const builders = { coffee: coffeeHouse, burger: burgerStand, grocery, pharmacy,
  bigbox: b => discount(b, 'bigbox'), 'bigbox-compact': b => discount(b, 'bigbox-compact') };

export function roadside(b, name, brand) {
  if (name.startsWith('fuel')) station(b, brand, name);
  else builders[name](b);
}
export { storeArt } from './art.js';
export { LAYOUTS, frame } from './layouts.js';
