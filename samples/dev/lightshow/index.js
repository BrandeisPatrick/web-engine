// /atlanta-drive/?lightshow&quality=mobile&phone — dev only. Keep the normal
// Atlanta game, including its car selector, touch controls, audio and renderer.
import { showRoute, crossings } from './route.js';
import { illuminate } from './lights.js';

// One glass chime per crossing. Partials share a single attack, through the
// game's effects bus so the normal mute, pause and volume controls apply.
export function chime(bus, index) {
  const ctx = bus.ctx;
  if (!ctx) return;
  const t = ctx.currentTime, pitch = [523.25, 659.25, 784, 880, 1046.5][index % 5];
  for (const [ratio, level, decay] of [[1, .15, 1.6], [2.01, .055, .74], [3.97, .025, .32]]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = pitch * ratio;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + decay);
    osc.connect(gain).connect(bus.bus('effects'));
    osc.start(t); osc.stop(t + decay);
  }
}

export function lightShow(city) {
  let route;
  return {
    ...city,
    shell: { ...city.shell, loading: 'Lighting Stone Mountain Park…' },
    async world(game) {
      game.params.set('start', 'stone'); // centre the phone area at the park
      game.params.set('surface', 'wet');
      game.time = 'night';
      game.params.set('time', game.time);
      game.clock.running = false;
      const look = await city.world(game);
      const extend = look.extendMap;
      look.extendMap = map => {
        extend(map);
        if (!game.metro.recovery?.resume) route = showRoute(map.roads);
      };
      return look;
    },
    rig: {
      ...city.rig,
      frameCar(rig, player) {
        city.rig.frameCar(rig, player);
        // Let the driver see the crowns and both shoulders through the curves.
        rig.distMin += 1.05; rig.distMax += 1.05;
        rig.fovMin = 59; rig.fovMax = 65;
      },
    },
    start({ world }) {
      if (!route) {
        const { position, headingRad } = world.getSpawn();
        return { x: position.x, z: position.z, h: headingRad };
      }
      const { offset } = world;
      for (const p of [...route.arches, route.start]) { p.x -= offset.x; p.z -= offset.z; }
      return route.start;
    },
    dress(game) {
      const dress = city.dress(game);
      if (!route) return dress;
      const lights = illuminate(game, route.arches, dress.surface.uniforms.uAtlFilm);
      const cross = crossings(route.arches, arch => chime(game.audio, arch.index));
      return { ...dress, lightShow: route, update(dt) {
        dress.update(dt);
        const p = game.player.vc.position;
        lights(p, dt);
        if (game.shell.state === 'playing') cross(p);
      } };
    },
    ready(game) {
      city.ready(game);
      const sub = game.shell.startCard.querySelector('.ui-shell-sub');
      if (route && sub) sub.textContent = 'Stone Mountain · Light Show';
    },
  };
}
