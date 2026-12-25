// The front page: the start sign, the car (an embedded scene: nothing of the engine loads before the page has), and the
// cities. The page is whole without this script's 3D part.
import { embedScene } from '@vibe/engine/web';
import { CITIES, FOCUS } from '../shared/cities.js';

if (FOCUS) location.replace(`./${FOCUS}/${location.search}`); // one city in focus: straight to it

// ---- the start sign: the words to give to an agent
const SITE = 'https://brandeispatrick.github.io/web-engine/engine.tgz';
const WHAT = { web: ['a web page with a 3D product people can turn', 'my-page'], drive: ['a driving game', 'my-game'], walk: ['a walking game', 'my-game'] };
const $ = (id) => document.getElementById(id), form = $('start');
const show = () => {
  const kind = form.elements.kind.value, [what, dir] = WHAT[kind];
  $('ask').replaceChildren(`Make me ${what}. Start with `, Object.assign(document.createElement('code'), { textContent: `npx ${SITE} new ${dir} --template=${kind}` }), `, then read AGENTS.md in ${dir}. Check your work with npm test.`);
  $('see').href = `./starter-${kind}/`; $('said').textContent = '';
};
form.addEventListener('change', show); show();
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await navigator.clipboard.writeText($('ask').textContent); $('said').textContent = 'Copied. Paste it into your coding agent.'; } catch {
    getSelection().selectAllChildren($('ask')); $('said').textContent = 'Selected. Copy it with your keyboard or the menu.';
  }
});

// ---- the car
const car = embedScene($('car'), { scene: () => import('./scene.js'), label: 'A sports car, turning slowly. Drag it or use the arrow keys to turn it.' });
const paint = $('paint'), apply = () => { if (car.scene) { car.scene.setPaint(paint.querySelector(':checked').value); car.draw(); } };
paint.addEventListener('change', () => { if (car.scene) apply(); else car.play().then(apply); });
car.ready.then(apply);

// ---- the cities
for (const c of CITIES) {
  const live = c.mb !== null, el = document.createElement(live ? 'a' : 'div');
  el.className = 'city'; if (live) el.href = `./${c.id}/`;
  el.innerHTML = `${live ? `<img src="./cities/${c.id}.jpg" width="640" height="360" alt="" loading="lazy">` : ''}<b></b><span></span><small></small>`;
  el.querySelector('b').textContent = c.name; el.querySelector('span').textContent = c.line;
  el.querySelector('small').textContent = live ? `about ${c.mb < 10 ? c.mb.toFixed(1) : Math.round(c.mb)} MB to download` : 'Coming soon';
  $('cities').append(el);
}
