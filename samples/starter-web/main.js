// Starter: an ordinary web page with 3D scenes in it. Copy this folder to start a product page, a landing page or a
// portfolio: the words, the pictures and the controls are plain HTML in index.html, and embedScene puts a scene over a
// picture once the page is ready. Nothing of three.js or the engine is in this file: each scene is a module of its own
// (car.js, road.js) that is downloaded when it is needed. Without 3D the page still says everything.
//   car    loads when the page is idle and the picture is near the screen; drag or use the arrow keys to turn it
//   road   loads when the visitor presses "View in 3D"
// New pictures after changing a scene, one per colour (the page reads ?paint= below):
//   npx web-engine poster . --page="?paint=red" --selector="#car" --out=car-red.webp
import { embedScene } from '@vibe/engine/web';

// #region howto:embed
const car = embedScene(document.getElementById('car'), {
  scene: () => import('./car.js'),
  label: 'The hatchback. Drag it or use the arrow keys to turn it.',
});
// #endregion howto:embed
const road = embedScene(document.getElementById('road'), {
  scene: () => import('./road.js'),
  start: 'click', invite: 'Drive it down the lane',
  label: 'The hatchback driving down a country road in low evening sun.',
});

// The page's own controls work with and without the scene: they swap the picture under it, and paint the car once there
// is one. (Not by starting the scene: a visitor with data saver or reduced motion asked for a colour, not for 3D.)
// #region howto:embed-controls
const paint = document.getElementById('paint'), picture = document.querySelector('#car img');
const PICTURES = { // new URL(...): a build renames files, and finds only the ones written like this
  red: new URL('./car-red.webp', import.meta.url).href, blue: new URL('./car-blue.webp', import.meta.url).href,
  chalk: new URL('./car-chalk.webp', import.meta.url).href, moss: new URL('./car-moss.webp', import.meta.url).href,
};
const wish = new URLSearchParams(location.search).get('paint'); // ?paint=blue: a link to one colour, and how its picture is made
if (wish) for (const i of paint.querySelectorAll('input')) i.checked = i.id === wish;
const apply = () => {
  const now = paint.querySelector(':checked');
  if (picture.src !== PICTURES[now.id]) picture.src = PICTURES[now.id];
  for (const s of [car, road]) if (s.scene) { s.scene.setPaint(now.value); s.draw(); } // draw(): one frame, for a scene that is paused
};
paint.addEventListener('change', apply);
apply(); car.ready.then(apply); road.ready.then(apply);
// #endregion howto:embed-controls
