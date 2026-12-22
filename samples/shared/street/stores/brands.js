// Who trades on the roadside sites. All invented. The name check reads this
// table with its colours and marks (test/names.mjs), so a new name goes here
// first. kind and look use that check's vocabulary.
export const STORES = {
  lodestar: { name: 'LODESTAR', kind: 'fuel', colours: ['#0b2545', '#ffffff', '#29d3c2'], look: ['symbol', 'star4', 'sans'] },
  amberway: { name: 'amberway', kind: 'fuel', colours: ['#1a1a1a', '#ffffff', '#ffb000'], look: ['wordmark', 'stripes', 'italic', 'lowercase'] },
  trailhead: { name: 'TRAILHEAD', kind: 'fuel', colours: ['#1f4a2c', '#f6f1e1', '#f58a1f'], look: ['symbol', 'blaze', 'bars', 'sans'] },
  stopwell: { name: 'STOPWELL', kind: 'shop', colours: ['#7b1e22', '#fff1d6', '#ffb52e'], look: ['wordmark', 'dot', 'sans'] },
  pinekettle: { name: 'PINE KETTLE', kind: 'coffee', colours: ['#17392c', '#f4ead2', '#c98a4b'], look: ['emblem', 'plaque', 'pot', 'serif'] },
  merriday: { name: 'merriday', kind: 'shop', colours: ['#c5202b', '#ffffff'], look: ['symbol', 'pinwheel', 'sans', 'lowercase'] },
  smashline: { name: 'smashline', kind: 'food', colours: ['#ffb400', '#1b1b1b', '#d7261e'], look: ['wordmark', 'bar', 'italic', 'lowercase'] },
  sagebrook: { name: 'sagebrook', kind: 'pharmacy', colours: ['#5d8a6a', '#ffffff', '#f3d27a'], look: ['wordmark', 'rings', 'lowercase'] },
  sweetgum: { name: 'Sweetgum', kind: 'grocer', colours: ['#5c2a4a', '#f7ecd6', '#f2a541'], look: ['script', 'swash'] },
};
export const FUEL = ['lodestar', 'amberway', 'trailhead'];
// The small shops beside the grocery only say what they do.
export const SERVICES = ['LAUNDRY', 'NAILS & SPA', 'TAX HELP', 'TAILOR'];
