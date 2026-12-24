// Neon Coast's bench views (window.__sample, through the city kit's harness): `chase` (the reference shot: on the Dune
// Road at the start, behind the car, 2.2 m up and 7.6 m back, 45 deg fov, pitched down, the road rising to its crest
// against the afterglow), `strip` (Ocean Drive's neon, traffic on), `beach` (near the waterline looking north along
// the shore), `car` (the car alone at the start, rear three-quarter, against the glow). Also what the captures hold
// still and the live frames move of this city's look (the dusk sky, the near palms' wind, the roadside's impostors,
// the props, the neon's clock, the car's probe), and its own knobs.
import * as THREE from 'three';

// the grown map's views: the car [x, z] in the bake frame and its heading
const CITY = {
  biscayne: [-5105.8, 300.3, 0.116], brickell: [-5467.1, 1484, 2.908], wynwood: [-6266.4, -2289.8, 0.02], havana: [-8000.3, 1412.9, -1.534],
  causeway: [-2251.4, 358.2, -2.014], i95: [-6917.2, -2499.7, 0.039], midbeach: [1360, -3905.2, -0.138], dolphin: [-6900, -1168, 1.5],
};

export function miamiBench(game) {
  const { world, camera } = game, atmo = world.atmo, D = game.dress;
  const { plugin, sky, roadside, nearPalms } = D;
  const car = () => game.player;
  const spawn = world.getSpawn(), S = spawn.position, h0 = spawn.headingRad, START = game.start;
  const fx = -Math.sin(h0), fz = -Math.cos(h0), rx = -fz, rz = fx; // along and right of the spawn heading
  const look = (cam, px, py, pz, tx, ty, tz) => { cam.position.set(px, py, pz); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); };
  const carAt = (x, z, heading) => { game.placeCar(x, z, heading); car().update(0, 1, atmo.darkness); };
  const fov = (cam, f) => { cam.fov = f; cam.updateProjectionMatrix(); };
  const traffic = (on) => { if (world.traffic && world.traffic.group) world.traffic.group.visible = on; };
  const water0 = () => { if (world.mat && world.mat.water && world.mat.water.userData.u) world.mat.water.userData.u.uTime.value = 0; };
  const poses = {
    chase(cam) {
      traffic(false);
      carAt(START.x, START.z, START.h);
      const p = car().root.position, [dx, dz] = START.dir || [fx, fz];
      fov(cam, 45);
      look(cam, p.x - dx * 7.6, p.y + 2.2, p.z - dz * 7.6, p.x + dx * 30, p.y + 0.0, p.z + dz * 30);
    },
    strip(cam) {
      fov(cam, 60); traffic(true);
      carAt(S.x + fx * 92 - rx * 1.5, S.z + fz * 92 - rz * 1.5, h0);
      look(cam, S.x + fx * 75 + rx * 2.5, S.y + 1.6, S.z + fz * 75 + rz * 2.5, S.x + fx * 120 - rx * 20, S.y + 6.5, S.z + fz * 120 - rz * 20);
    },
    beach(cam) {
      fov(cam, 60); traffic(true);
      carAt(S.x, S.z, h0);
      const rows = plugin.beachRows;
      if (!rows) { look(cam, S.x, S.y + 2, S.z, S.x + fx * 60, S.y + 2, S.z + fz * 60); return; }
      // near the waterline, 30 m south of the hut nearest the spawn, looking north along the shore: the hut, the
      // loungers and the lit boardwalk on the left, the surf and the afterglow over the ocean on the right
      let H = null;
      for (const h of plugin.huts || []) if (!H || Math.abs(h.z - S.z) < Math.abs(H.z - S.z)) H = h;
      const z0 = H ? H.z + 30 : S.z;
      let R = rows[0];
      for (const q of rows) if (Math.abs(q.z - z0) < Math.abs(R.z - z0)) R = q;
      const x = R.x1 - 22 - 5, y = plugin.sandHeight(x, R.z);
      look(cam, x, (Number.isFinite(y) ? y : 0) + 1.45, R.z, x + 14, 0.7, R.z - 120);
    },
    car(cam) {
      fov(cam, 60); traffic(false); // the asset alone (traffic passes the spot)
      carAt(START.x, START.z, START.h); // at the start, rear three-quarter, against the glow
      const p = car().root.position, o = new THREE.Vector3(-2.3, 1.05, 5.1).applyQuaternion(car().root.quaternion); // nearly behind: the road, scrub and glow behind, the hotel row out of frame
      look(cam, p.x + o.x, p.y + o.y, p.z + o.z, p.x, p.y + 0.6, p.z);
    },
  };
  for (const [name, [bx, bz, h]] of Object.entries(CITY)) {
    const x = bx - world.offset.x, z = bz - world.offset.z;
    if (world.charted && !world.charted.has(x, z)) continue;
    poses[name] = (cam) => {
      fov(cam, 60); traffic(true); carAt(x, z, h);
      const p = car().root.position, dx = -Math.sin(h), dz = -Math.cos(h);
      look(cam, p.x - dx * 7.8, p.y + 2.3, p.z - dz * 7.8, p.x + dx * 20, p.y + 1.6, p.z + dz * 20);
    };
  }
  // neonT: the neon clock after()'s last update showed; palmT: the palms' wind clock; cad: the car's probe phase and
  // the casters' frame count before the live frames; face: the probe's next face
  let neonT = 0, palmT = 0, cad = null, face = 0;
  return {
    poses,
    after(cam) {
      const MB = world.plugins.find((p) => p.name === 'miamiBuildings'); // a pose shows every near tile at once (play: L2_MS a frame)
      if (MB) MB.update(0, cam.position, atmo.darkness, world); // dt 0: every L2 tile in range built now
      if (roadside) roadside.update(cam, atmo.darkness, 0);
      if (nearPalms) nearPalms.update(cam, 0);
      game.hud.update(0, game); // the corner map and the speedo show the posed car
      if (sky) sky.update(cam);
      car().updateProbe(6);
      if (plugin.refractionAt) plugin.refractionAt(cam.position);
      neonT = plugin.time;
      water0();
      if (game.loose) game.loose.render();
    },
    quiet() { game.rig.deactivate(); car().quiet(); },
    live: {
      begin(atmoF) { // the probe counted from the far map's frame parity, the casters' 60-frame re-sync outside the run
        if (nearPalms) palmT = nearPalms.fade.uTime.value;
        cad = [car().probeFrame, D.caster.t]; car().probeFrame = atmoF & 1; D.caster.t = 0;
        face = car().probe ? car().probe.face : 0;
      },
      frame(dt) {
        if (sky) sky.update(camera);
        if (nearPalms) nearPalms.update(camera, dt);
        if (roadside) roadside.update(camera, atmo.darkness, 0);
        if (game.loose) game.loose.render();
      },
      end(reshow) {
        plugin.time = neonT;
        reshow();
        if (nearPalms) nearPalms.fade.uTime.value = palmT;
        [car().probeFrame, D.caster.t] = cad;
        if (car().probe) car().probe.face = face;
        car().updateProbe(6); // the faces the frames rendered, again in the shown state
        water0();
      },
    },
    settings: {
      'water.refraction': { get: () => world.waterRefraction, set: (v) => world.setWaterRefraction(!!v) },
      'neon.lights': { get: () => plugin.maxLights, set: (v) => { plugin.maxLights = +v; for (let i = 0; i < 3; i++) world.update(0, camera.position); } },
      'car.probe': { get: () => !!(car().probe && car().probe.on !== false), set: (v) => { if (car().probe) car().probe.on = !!v; } },
      'car.fill': { get: () => car().fill !== false, set: (v) => { car().fill = !!v; car().update(0, 1, atmo.darkness); } },
      'car.visible': { get: () => car().root.visible, set: (v) => { car().root.visible = !!v; } },
      'roadside.plants': { get: () => !!(roadside && roadside.opt.plants), set: (v) => { if (roadside) { roadside.opt.plants = !!v; roadside.update(camera, atmo.darkness, 0); } } },
      'roadside.cover': { get: () => !!(roadside && roadside.opt.cover), set: (v) => { if (roadside) { roadside.opt.cover = !!v; roadside.update(camera, atmo.darkness, 0); } } },
      'roadside.stones': { get: () => !!(roadside && roadside.opt.stones), set: (v) => { if (roadside) { roadside.opt.stones = !!v; roadside.update(camera, atmo.darkness, 0); } } },
      'palms.near': { get: () => !!(nearPalms && nearPalms.group.visible), set: (v) => { if (nearPalms) { nearPalms.group.visible = !!v; nearPalms.fade.uNear.value = v ? 52 : 0; } } },
      'road.parallax': { get: () => !!(plugin.duneRoad && plugin.duneRoad.mat.userData.uPx.value > 0.5), set: (v) => { if (plugin.duneRoad) plugin.duneRoad.mat.userData.uPx.value = v ? 1 : 0; } },
      'road.detail': { get: () => !!(plugin.duneRoad && plugin.duneRoad.mat.userData.uDetail.value > 0.5), set: (v) => { if (plugin.duneRoad) plugin.duneRoad.mat.userData.uDetail.value = v ? 1 : 0; } },
      'sky.clouds': { get: () => !!(sky && sky.uniforms && sky.uniforms.uClouds.value > 0.5), set: (v) => { if (sky && sky.uniforms) { sky.uniforms.uClouds.value = v ? 1 : 0; sky.envDirty = true; } } },
      'traffic.visible': { get: () => !!(world.traffic && world.traffic.group ? world.traffic.group.visible : true), set: (v) => traffic(!!v) },
    },
  };
}
