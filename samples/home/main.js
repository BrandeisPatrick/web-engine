// The front page: the start sign, the car (an embedded scene: nothing of the engine loads before the page has), and the
// cities. The page is whole without this script's 3D part.
import { embedScene } from '@vibe/engine/web';
import { CITIES, FOCUS } from '../shared/cities.js';

if (FOCUS) location.replace(`./${FOCUS}/${location.search}`); // one city in focus: straight to it

// ---- the start sign: the words to give to an agent
const SITE = 'https://brandeispatrick.github.io/web-engine/engine.tgz';
const WHAT = { web: ['a web page with a 3D product people can turn. My model is product.glb (leave this out if you have none)', 'my-page'], drive: ['a driving game', 'my-game'], walk: ['a walking game', 'my-game'] };
const $ = (id) => document.getElementById(id), form = $('start');
const show = () => {
  const kind = form.elements.kind.value, [what, dir] = WHAT[kind];
  const code = (textContent, className = '') => Object.assign(document.createElement('code'), { textContent, className });
  $('ask').replaceChildren(`Make me ${what}. Start with `, code(`npx ${SITE} new ${dir} --template=${kind}`, 'long'), ' then run ', code('npm install'), ` in ${dir} and read its `, code('AGENTS.md'), '. Check your work with ', code('npm test'), '.');
  $('see').href = `./starter-${kind}/`; $('said').textContent = '';
};
form.addEventListener('change', show); show(); $('copy').hidden = false;
addEventListener('pageshow', show); // coming back with the Back button, the browser restores the choice after this script ran
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await navigator.clipboard.writeText($('ask').textContent); $('said').textContent = 'Copied. Paste it into your coding agent.'; $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy for your agent'; }, 2000); } catch {
    getSelection().selectAllChildren($('ask')); $('said').textContent = 'Selected. Copy it with your keyboard or the menu.';
  }
});

// ---- the car
const paint = $('paint');
const car = embedScene($('car'), {
  scene: () => import('./scene.js'),
  label: 'A sports car. Drag it or use the arrow keys to turn it.',
  onState: (state, why, h) => { paint.hidden = !h.scene; paint.classList.toggle('none', state === 'skipped' || state === 'failed'); if (h.scene) apply(); }, // paints only beside a car that can be painted
});
const apply = () => { car.scene.setPaint(paint.querySelector(':checked').value); car.draw(); };
paint.addEventListener('change', apply);

// ---- the games: the cities, then the two small ones the starters are
const SMALL = [ // (new URL: a build renames these pictures; the cities' are in public/ and keep their names)
  { id: 'starter-drive', title: 'Drive a country road', line: 'A small game to copy and make your own.', mb: 4.4, picture: new URL('./play-2.webp', import.meta.url).href },
  { id: 'starter-walk', title: 'Walk in the park', line: 'Another small one: a person, a lamp, an evening.', mb: 3.3, picture: new URL('./walk.webp', import.meta.url).href },
];
for (const c of [...CITIES, ...SMALL]) {
  const live = c.mb !== null, el = document.createElement(live ? 'a' : 'div');
  el.className = 'city'; if (live) el.href = `./${c.id}/`;
  el.innerHTML = `${live ? `<img src="${c.picture || `./cities/${c.id}.jpg`}" width="960" height="540" alt="" loading="lazy">` : ''}<b></b><span></span><small></small>`;
  el.querySelector('b').textContent = c.title || (live ? `Drive ${c.name}` : c.name); el.querySelector('span').textContent = c.line;
  el.querySelector('small').textContent = !live ? 'Coming soon' : c.title ? `About ${Math.round(c.mb)} MB` : `Up to ${Math.ceil(c.mb)} MB, less on a phone`;
  $('cities').append(el);
}
