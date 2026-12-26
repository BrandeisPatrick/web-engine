// The car on a studio stage. What a page of your own would change: the object. stage.show() takes any Object3D, e.g. a
// model: `const { scene } = await new GLTFLoader().loadAsync('/bike.glb'); stage.show(scene);`
// #region howto:stage
import { createStage } from '@vibe/engine/stage';
import { createCarVisual, loadVehicleModel } from '@vibe/engine/world';

export default async function ({ container, still }) {
  await loadVehicleModel('crossover', { base: `${import.meta.env.BASE_URL}vehicles/`, player: true, hero: false }); // (hero true: the lighter level)
  const stage = createStage({ container, still, azimuth: Math.PI + 0.6, elevation: 0.16, turn: 0.2 });
  const car = createCarVisual('crossover', { color: '#b3261e' });
  stage.show(car.root, { height: car.spec.height }); // (without the aerial)
  return { ...stage, setPaint: (color) => car.setColor(color) }; // the page calls setPaint
}
// #endregion howto:stage
