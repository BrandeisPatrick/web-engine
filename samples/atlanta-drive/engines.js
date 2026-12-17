// Keep the model-to-sound choice here. The engine only knows pipe profiles.
const profiles = { 'pickup-crew': 'truck', coupe: 'sport', saloon: 'touring', crossover: 'compact' };
export function atlantaEngine(car) {
  return { ...car.engine, profile: profiles[car.type] };
}
