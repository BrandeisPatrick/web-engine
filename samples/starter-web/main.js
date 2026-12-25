// Starter: an ordinary web page with 3D scenes in it. Copy this folder to start a product page, a landing page or a
// portfolio: the words, the pictures and the controls are plain HTML in index.html, and embedScene puts a scene over a
// picture once the page is ready. Nothing of three.js or the engine is in this file: each scene is a module of its own
// (car.js, road.js) that is downloaded when it is needed. Without 3D the page still says everything.
//   car    loads when the page is idle and the picture is near the screen; drag or use the arrow keys to turn it
//   road   loads when the visitor presses "View in 3D"
// New pictures after changing a scene:  npx web-engine poster <page address> --selector="#car" --out=car.webp
import { embedScene } from '@vibe/engine/web';

// #region howto:embed
const car = embedScene(document.getElementById('car'), {
  scene: () => import('./car.js'),
  label: 'The hatchback, turning slowly. Drag it or use the arrow keys to turn it.',
});
// #endregion howto:embed
embedScene(document.getElementById('road'), {
  scene: () => import('./road.js'),
  start: 'click',
  label: 'The hatchback driving down a country road in low evening sun.',
});

// the page's own controls drive the scene (and still work while it is only a picture: the choice is applied once it loads)
const paint = document.getElementById('paint');
const apply = () => {
  const color = paint.querySelector(':checked').value;
  document.documentElement.style.setProperty('--paint', color);
  if (car.scene) { car.scene.setPaint(color); car.draw(); }
};
paint.addEventListener('change', () => { if (!car.scene) car.play().then(apply); else apply(); });
car.ready.then(apply);
