// What lies flat is drawn after what stands on it: the GPU then skips the road and the ground wherever a building, a
// tree, a car or a pavement already covers them (three.js sorts opaque meshes by material before distance, and these
// materials are made first, so they were shaded in full and painted over: 1.5 ms of a 20 ms frame at 3440x1440, a hilly
// Atlanta). Below 1: the water (renderOrder 1) copies the finished opaque scene (render/SceneCopy.js).
export const DRAW_LATE = { road: 0.3, ground: 0.5 };
