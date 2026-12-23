// The ground of the modelled shopping streets (tools/blender/landmarks/atlanta_streets.py). The buildings are
// landmarks: they claim their own footprints and bring their colliders. Here is what the map has to know besides:
// where to pave, where no lot, tree or street furniture belongs, what else a car can hit.
// All rings are [x, z] in the bake frame.

// Pavers from the walk up to the fronts. The rings take in the walks and reach under the buildings: the map paves only
// the ground its roads and walks leave (MapWorld, plazas).
export const paving = [
  // Virginia-Highland: the north-west corner's two rows, the pub's row, the engine's way out, the two southern corners
  [[3313, -2549.5], [3333, -2549.5], [3350, -2440], [3346, -2422], [3288, -2418.5], [3288, -2431], [3316, -2434], [3328, -2445], [3322, -2475], [3314, -2520], [3308, -2538]],
  [[3334, -2513], [3349, -2513], [3356, -2472], [3345, -2472], [3336, -2500]],
  [[3332, -2558.6], [3345, -2558.6], [3345, -2552.8], [3332, -2552.8]],
  [[3284, -2387], [3290, -2404], [3298, -2418], [3338, -2422], [3356, -2374], [3368, -2344], [3356, -2344], [3345, -2360], [3335, -2375], [3318, -2384], [3300, -2380]],
  [[3360, -2414], [3386, -2426], [3430, -2418], [3430, -2405], [3410, -2402], [3392, -2390], [3388, -2362], [3376, -2360], [3364, -2384], [3358, -2400]],
  // Little Five Points: the south-east row and the shop on McLendon; the north-west row and the plaza to Moreland
  [[3630, -352], [3645, -372], [3700, -432], [3758, -478], [3806, -484], [3806, -464], [3785, -462], [3765, -456], [3738, -430], [3716, -412], [3690, -388], [3665, -365], [3650, -348]],
  [[3700, -420], [3760, -470], [3818, -484], [3828, -560], [3812, -566], [3798, -546], [3775, -512], [3740, -484], [3712, -456], [3700, -446], [3690, -440], [3686, -430]],
  // Inman Park: the corner of Edgewood and Elizabeth with its patio, the shops along Edgewood, the two south of it
  [[3196, 398], [3204, 404], [3216, 424], [3236, 446], [3262, 438], [3296, 420], [3324, 398], [3346, 372], [3344, 350], [3330, 362], [3322, 374], [3316, 388], [3300, 398],
    [3288, 404], [3280, 408], [3262, 416], [3250, 424], [3240, 418], [3231, 418], [3223, 402], [3218, 392], [3212, 379], [3204, 380]],
  [[3156, 474], [3190, 462], [3222, 452], [3222, 470], [3202, 478], [3190, 474], [3158, 482]],
];

// Kept clear, from the walk's outer edge to the fronts: the aprons, the terraces, the plaza.
const clear = [
  [[3315.5, -2548.6], [3325.6, -2548.6], [3321.6, -2531], [3323, -2512], [3326.6, -2490], [3330, -2470], [3335, -2447], [3335.8, -2439.6], [3330, -2432.4], [3320, -2430.8], [3291, -2428], [3291, -2440], [3318, -2442]],
  [[3342.6, -2512.6], [3360, -2512], [3364, -2472], [3349.4, -2471.8], [3346.3, -2490], [3343.5, -2505]],
  [[3335, -2566], [3350, -2566], [3350, -2553], [3335.6, -2553]],
  [[3286.8, -2386], [3298.8, -2404.4], [3309, -2410.8], [3329, -2412.8], [3337.2, -2407.6], [3341, -2390], [3346.6, -2376.6], [3335, -2366], [3310, -2372]],
  [[3365.8, -2389.4], [3362, -2397.4], [3361.4, -2407.6], [3366.4, -2413.6], [3384, -2419], [3407, -2419.2], [3428, -2413.8], [3426, -2402], [3400, -2396], [3372, -2384]],
  [[3644, -357], [3664, -377.4], [3690, -399.6], [3716, -424], [3744, -450.4], [3762, -466.8], [3772, -472.8], [3803, -474], [3803, -460], [3772, -456], [3740, -424], [3700, -372], [3662, -346]],
  [[3697.8, -430.4], [3714, -446], [3728.4, -458.6], [3751.6, -479.8], [3763.4, -490], [3750, -500], [3716, -466], [3692, -441]],
  [[3230.6, 422], [3248.4, 430.2], [3265, 420.8], [3281, 416], [3302, 403.4], [3318.6, 389.4], [3331, 376.4], [3339.4, 366], [3340, 353], [3328, 360], [3316, 376], [3300, 392], [3280, 402], [3262, 410], [3242, 414]],
  [[3186, 405], [3196, 403], [3200, 412], [3187, 420]], [[3211, 378], [3222, 375], [3224, 388], [3214, 390]], // (the backs of two shops on Elizabeth)
  [[3159, 476.6], [3188.4, 468.6], [3202, 467.4], [3217, 461.8], [3219, 472], [3202, 480], [3190, 476], [3160, 484]],
];
const plaza = [[3763.4, -490], [3767.6, -491.4], [3781.5, -494], [3809.4, -495], [3812.4, -520], [3815.6, -541.4], [3800, -545], [3770, -515], [3756, -498]];

// What a car runs into besides the buildings: the planters, and the railings round the terraces. [x, z, radius, height]
export const planters = [[3790.4, -501.6, 2.1], [3800.6, -500.6, 2.4], [3803.6, -511.4, 2.2], [3808.6, -523.6, 1.7]];
const rails = [
  [[3330.4, -2397.9], [3315.2, -2408.6], [3303.6, -2406.4], [3299.2, -2400.4]],
  [[3383.6, -2413.6], [3366.4, -2409.6], [3363.6, -2400.6]],
  [[3248.1, 429.9], [3264.2, 420.7], [3260.6, 418.1]],
];
export const stops = planters.map(([x, z, r]) => [x, z, r * 0.8, 0.6]);
for (const line of rails) for (let i = 1; i < line.length; i++) {
  const [a, b] = [line[i - 1], line[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.9);
  for (let k = 0; k <= n; k++) stops.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, 0.42, 1.0]);
}

const boxes = [...clear, plaza].map(p => ({ p, square: p === plaza,
  x0: Math.min(...p.map(q => q[0])), x1: Math.max(...p.map(q => q[0])), z0: Math.min(...p.map(q => q[1])), z1: Math.max(...p.map(q => q[1])) }));

/** Whether a circle touches the ground kept clear; trees: leave the plaza out, where they may stand. */
export function onStreet(x, z, r = 0, trees = false) {
  for (const { p, square, x0, x1, z0, z1 } of boxes) {
    if (trees && square || x < x0 - r || x > x1 + r || z < z0 - r || z > z1 + r) continue;
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, az] = p[j], dx = p[i][0] - ax, dz = p[i][1] - az;
      if (p[i][1] > z !== az > z && x < ax + dx * (z - az) / dz) inside = !inside;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      if (r > 0 && Math.hypot(ax + dx * t - x, az + dz * t - z) < r) return true;
    }
    if (inside) return true;
  }
  return false;
}
