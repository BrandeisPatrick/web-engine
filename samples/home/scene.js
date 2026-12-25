// The front page's car: the Blender coupe (samples/public/vehicles/coupe) on the engine's studio stage.
import { createStage } from '@vibe/engine/stage';
import { createCarVisual, loadVehicleModel } from '@vibe/engine/world';

export default async function ({ container, still }) {
  await loadVehicleModel('coupe', { base: `${import.meta.env.BASE_URL}vehicles/`, player: true, hero: false });
  const stage = createStage({ container, still, azimuth: Math.PI + 0.75, elevation: 0.1, turn: 0.16, fov: 24, fit: 0.95 });
  const car = createCarVisual('coupe', { color: '#e8a800' });
  stage.show(car.root, { height: car.spec.height });
  return { ...stage, setPaint: (color) => car.setColor(color) };
}
