// The front page: the prompt for an agent, the car (an embedded scene: nothing of the engine loads before the page has),
// and the cities. The page is whole without this script's 3D part.
import { embedScene } from '@vibe/engine/web';
import { CITIES, FOCUS } from '../shared/cities.js';

if (FOCUS) location.replace(`./${FOCUS}/${location.search}`); // one city in focus: straight to it

// ---- the prompt to give to an agent, and the starter it begins from
const SITE = 'https://brandeispatrick.github.io/web-engine/engine.tgz';
const KINDS = {
  web: { make: 'a web page with a 3D product people can turn', dir: 'my-page', name: 'The web page starter', line: 'A product page with a car to turn and four paints. See it run.', picture: new URL('./starter-web.webp', import.meta.url).href },
  drive: { make: 'a driving game', dir: 'my-game', name: 'The driving starter', line: 'A car on a country road, about 7 MB. Play it.', picture: new URL('./play-2.webp', import.meta.url).href },
  walk: { make: 'a walking game', dir: 'my-game', name: 'The walking starter', line: 'A person, a lamp and an evening park, about 5 MB. Play it.', picture: new URL('./walk.webp', import.meta.url).href },
};
const $ = (id) => document.getElementById(id), form = $('prompt');
const show = () => {
  const kind = form.elements.kind.value, k = KINDS[kind];
  const code = (textContent, className = '') => Object.assign(document.createElement('code'), { textContent, className });
  $('ask').replaceChildren(`Make me ${k.make}. Start with `, code(`npx ${SITE} new ${k.dir} --template=${kind}`, 'long'), ' then run ', code('npm install'), ` in ${k.dir} and read its `, code('AGENTS.md'), '. Check your work with ', code('npm test'), '.');
  $('see').href = `./starter-${kind}/`; $('seename').textContent = k.name; $('seeline').textContent = k.line; $('said').textContent = ''; $('tip').hidden = kind !== 'web';
  if ($('seepic').src !== k.picture) $('seepic').src = k.picture;
};
form.addEventListener('change', show); show(); $('copy').hidden = false;
addEventListener('pageshow', show); // coming back with the Back button, the browser restores the choice after this script ran
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await navigator.clipboard.writeText($('ask').textContent); $('said').textContent = 'Copied. Paste it into your coding agent.'; $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 2000); } catch {
    getSelection().selectAllChildren($('ask')); $('said').textContent = 'Selected. Copy it with your keyboard or the menu.';
  }
});
const menu = document.querySelector('.menu'); // the phone's menu closes on a choice, a tap outside it and Escape
addEventListener('click', (e) => { if (e.target.closest('.menu a') || !menu.contains(e.target)) menu.open = false; });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.firstElementChild.focus(); } });

// ---- the car
const paint = $('paint');
const car = embedScene($('car'), {
  scene: () => import('./scene.js'),
  label: 'A sports car. Drag it or use the arrow keys to turn it.',
  onState: (state, why, h) => { paint.hidden = $('hint').hidden = !h.scene; paint.classList.toggle('none', state === 'skipped' || state === 'failed'); if (h.scene) apply(); }, // paints only beside a car that can be painted
});
const apply = () => { car.scene.setPaint(paint.querySelector(':checked').value); car.draw(); };
paint.addEventListener('change', apply);
$('car').addEventListener('pointerdown', () => { $('hint').classList.add('done'); });

// ---- the cities
for (const c of CITIES) {
  const live = c.mb !== null, el = document.createElement(live ? 'a' : 'div');
  el.className = 'city'; if (live) el.href = `./${c.id}/`;
  el.innerHTML = `${live ? `<img src="./cities/${c.id}.webp" width="1280" height="720" alt="" loading="lazy">` : ''}<b></b><span></span><small></small>`;
  el.querySelector('b').textContent = live ? `Drive ${c.name}` : c.name; el.querySelector('span').textContent = c.line;
  el.querySelector('small').textContent = !live ? 'Coming soon' : `${c.size}. Up to ${Math.ceil(c.mb)} MB, less on a phone.`;
  $('cities').append(el);
}
