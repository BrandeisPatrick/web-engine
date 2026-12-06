// HUD for the drive, on the engine's UI kit (UILayer, Panel, Gauge, Readout, Flash, HelpOverlay): an original "dusk
// dashboard" look: the city corner map bottom-left (samples/shared/city-minimap.js, in neon) with the street name under it, a
// tachometer arc bottom-right (cyan -> magenta -> red at the limiter) around a large speed readout and the gear,
// a small clock / odometer readout top-right beside the quality gear, flash messages, the help card, a rotate-
// your-phone hint in portrait on touch devices.
import { UILayer, Panel, Gauge, Readout, Flash, HelpOverlay, setTheme, injectStyle, UIDom } from '@vibe/engine/ui';
import { cityMinimap } from '../shared/city-minimap.js';

export const ACCENT = '#ff3d8b';
// the corner map in the dashboard's neon: night-blue water, violet-black land, pink casings, cyan trunk roads
const NEON = {
  water: '#0a1530', land: '#12111d', parks: '#152a25', buildings: '#272339', casing: 'rgba(255,61,139,.3)', frame: 'rgba(255,61,139,.7)',
  roads: { default: 'rgba(120,140,190,.75)', tertiary: '#93a3cc', secondary: '#b4c0e0', primary: '#e1ebff', trunk: '#38e1ff', motorway: '#38e1ff' },
  car: 'rgba(255,255,255,.6)',
};
export function applyTheme() { setTheme({ accent: ACCENT, regen: '#38e1ff', font: '"Avenir Next","Futura","Inter",-apple-system,system-ui,sans-serif' }); }

const CSS = `
.mi-street{margin-top:10px;text-align:center;font:500 13px var(--ui-font);letter-spacing:.24em;text-transform:uppercase;color:#fff;
  text-shadow:0 0 8px rgba(255,61,139,.4),0 1px 2px rgba(0,0,0,.8);white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.mi-street small{display:block;margin-top:3px;font-size:9px;letter-spacing:.3em;color:rgba(255,255,255,.55);text-shadow:none}
.mi-speedo.ui-glass{width:252px;height:226px;padding:0;position:relative;border-radius:28px}
.mi-speedo .ui-rv.xl{font-size:74px;font-weight:200;color:rgba(255,255,255,.88);text-shadow:0 0 10px rgba(56,225,255,.2)}
.mi-gear{position:absolute;right:26px;bottom:20px;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;
  font:600 22px var(--ui-font);color:#fff;border:1.5px solid rgba(255,61,139,.85);box-shadow:0 0 6px rgba(255,61,139,.25),inset 0 0 6px rgba(255,61,139,.15)}
.mi-unit{position:absolute;left:28px;bottom:30px;font:500 11px var(--ui-font);letter-spacing:.3em;color:rgba(255,255,255,.65)}
.mi-rpm{position:absolute;left:0;right:0;top:136px;text-align:center;font:500 10px var(--ui-font);letter-spacing:.3em;color:rgba(255,255,255,.5)}
.mi-clock{position:fixed;top:max(18px,env(safe-area-inset-top));right:calc(max(14px,env(safe-area-inset-right)) + 58px);padding:9px 16px;
  border-radius:14px;display:flex;gap:16px;align-items:baseline;transform-origin:100% 0;transform:scale(var(--ui-scale))}
.mi-clock b{font:300 22px var(--ui-font);color:#fff;font-variant-numeric:tabular-nums}
.mi-clock span{font:500 10px var(--ui-font);letter-spacing:.22em;color:rgba(255,255,255,.55);text-transform:uppercase}
.mi-title{position:absolute;left:var(--ui-gutter);top:var(--ui-gutter);transform-origin:0 0;transform:scale(var(--ui-scale));
  font:600 15px var(--ui-font);letter-spacing:.42em;color:#fff;text-shadow:0 0 14px rgba(255,61,139,.9),0 0 30px rgba(56,225,255,.4)}
.mi-title small{display:block;margin-top:4px;font-weight:500;font-size:9px;letter-spacing:.32em;color:rgba(255,255,255,.6);text-shadow:none}
.mi-rotate{position:fixed;inset:0;z-index:60;display:none;place-items:center;background:rgba(6,6,14,.82);color:#fff;
  font:500 15px var(--ui-font);letter-spacing:.2em;text-align:center;padding:30px}
.mi-rotate svg{width:72px;height:72px;margin-bottom:18px;animation:miRot 2.4s ease-in-out infinite}
@keyframes miRot{0%,20%{transform:rotate(0)}50%,70%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
@media (orientation:portrait){.mi-touch .mi-rotate{display:grid}}
/* quiet, small instruments (the reference's HUD is a small corner map and a few numbers): ~9-10 % of the frame width */
.ui-corner.mi-speedo-wrap{transform:scale(calc(var(--ui-scale) * 0.56))}
.mi-touch .mi-title,.mi-touch .mi-clock{display:none}
.mi-touch .ui-corner.mi-speedo-wrap{top:max(10px,env(safe-area-inset-top));bottom:auto;right:calc(max(10px,env(safe-area-inset-right)) + 54px);transform-origin:100% 0;transform:scale(calc(var(--ui-scale) * 0.5))}
@media (max-height:500px){.mi-title{display:none}}
.mi-osm{position:fixed;left:50%;bottom:max(4px,env(safe-area-inset-bottom));transform:translateX(-50%);font:400 9px var(--ui-font);color:rgba(255,255,255,.45);letter-spacing:.04em;pointer-events:none}
`;

export class HUD {
  /** game: the city kit's (city-game.js): its world, input (touch controls shown) and dress.plugin.duneRoad (not in the map data) */
  constructor({ world, input, dress }) {
    const touch = !!(input.touch && input.touch.visible), duneRoad = dress.plugin.duneRoad;
    injectStyle('miami-hud', CSS);
    const layer = this.layer = new UILayer({ parent: document.body, autoScale: touch ? { refW: 1200, refH: 760, minW: 640, min: 0.5, max: 1.1 } : undefined });
    if (touch) document.body.classList.add('mi-touch');
    const { el } = UIDom;
    this.title = el('div', 'mi-title', layer.el);
    this.title.innerHTML = 'NEON COAST<small>MIAMI BEACH · DUSK RUN</small>';
    // corner map (bottom-left; on phones top-left so the thumbs keep the bottom corners), the street name under it
    const data = world.getMinimapData();
    if (duneRoad) { // the Dune Road on the map too, as a secondary road
      const line = [];
      for (let z = duneRoad.z0; z <= duneRoad.z1; z += 8) line.push([duneRoad.xAt(z), z]);
      data.roads = data.roads.concat([line]); data.roadClasses = data.roadClasses.concat(['secondary']); data.roadLanes = data.roadLanes.concat([2]);
    }
    this.minimap = cityMinimap({ layer, world, data, corner: touch ? 'tl' : 'bl', size: touch ? 150 : 200, palette: NEON });
    this.street = el('div', 'mi-street', this.minimap.panel.el);
    this.street.innerHTML = '&nbsp;';
    // speedometer (bottom-right)
    const sp = new Panel({ parent: layer, corner: 'br', className: 'mi-speedo-wrap', glass: false });
    const box = el('div', 'mi-speedo ui-glass', sp.el);
    this.gauge = new Gauge({ parent: box, width: 252, height: 226, cx: 126, cy: 118, radius: 92, sweep: 250, thickness: 6, ticks: 16, majorEvery: 2, centerTop: 70, color: '#38e1ff', glow: 'drop-shadow(0 0 4px rgba(56,225,255,.35))' });
    this.speed = new Readout({ parent: this.gauge.center, size: 'xl', value: '0' });
    this.rpmLabel = el('div', 'mi-rpm', box, 'RPM x1000');
    this.unit = el('div', 'mi-unit', box, 'KM/H');
    this.gear = el('div', 'mi-gear', box, 'N');
    // clock / odometer (top-right, left of the settings gear)
    this.clock = el('div', 'mi-clock ui-glass', layer.el);
    this.clockT = el('b', '', this.clock, '20:24'); el('span', '', this.clock, 'Ocean Dr');
    this.odo = el('b', '', this.clock, '0.0'); el('span', '', this.clock, 'km');
    this.clock.children[1].textContent = 'MIAMI';
    this.flash = new Flash({ parent: layer });
    this.help = new HelpOverlay({
      parent: layer, title: 'NEON COAST <b>·</b> CONTROLS', subtitle: 'Miami Beach at dusk',
      rows: touch
        ? [['Left stick', 'Steer'], ['GAS / BRK', 'Throttle / brake, reverse when stopped'], ['HB', 'Handbrake'], ['CAM / RST', 'Camera / back on the road'], ['⚙', 'Graphics quality']]
        : [['W / ↑', 'Throttle'], ['S / ↓', 'Brake, reverse when stopped'], ['A D / ← →', 'Steer'], ['Space', 'Handbrake'], ['B', 'Look back'],
          ['C', 'Change camera'], ['R', 'Back on the road'], ['M', 'Mute'], ['1 - 4', 'Dusk / night / golden / noon'], ['H', 'This card'], ['F3', 'Profiler']],
      footnote: 'Gamepad: RT / LT throttle and brake (analog), left stick steer, B handbrake, Y camera, X reset, ↓ look back. Rumble on impacts. Knock the cones, bins and café chairs around; the beach has a ramp.',
      hint: touch ? 'TAP <kbd>?</kbd> TO CLOSE' : 'PRESS <kbd>H</kbd> TO HIDE',
    });
    el('div', 'mi-osm', layer.el, 'Map data © OpenStreetMap contributors');
    this.rotate = el('div', 'mi-rotate', document.body);
    this.rotate.innerHTML = '<div><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.4"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg><div>ROTATE YOUR PHONE</div><div style="opacity:.6;font-size:12px;margin-top:8px;letter-spacing:.1em">Neon Coast plays in landscape</div></div>';
    this._streetT = 0; this._odo = 0; this._lastStreet = '';
  }

  toggleHelp() { return this.help.toggle(); }

  /** Per frame: the player's car (the hero or a fleet car: vc, gearbox, controls, root), the street (game.street) and the time of day. */
  update(dt, { player: car, street: [streetName], world }) {
    const vc = car.vc, kmh = vc.speed * 3.6, hours = world.atmo.hours;
    this._odo += vc.speed * dt;
    if (this.speed.tickText(dt)) {
      this.speed.set(String(Math.round(Math.abs(vc.forwardSpeed) * 3.6)));
      const gb = car.gearbox, g = gb.gear < 0 ? 'R' : kmh < 1 && car.controls.throttle < 0.05 ? 'N' : String(gb.gear);
      if (g !== this.gear.textContent) this.gear.textContent = g;
      const h = Math.floor(hours), m = Math.floor((hours - h) * 60);
      this.clockT.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      this.odo.textContent = (this._odo / 1000).toFixed(1);
    }
    const o = car.gearbox.o, r = (car.gearbox.rpm - o.idle) / (o.redline - o.idle);
    this.gauge.setValue(r);
    this.gauge.setColor(r > 0.9 ? '#ff2a3d' : r > 0.66 ? '#ff3d8b' : '#38e1ff', r > 0.66 ? 'drop-shadow(0 0 5px rgba(255,61,139,.45))' : 'drop-shadow(0 0 4px rgba(56,225,255,.35))');
    const p = car.root.position;
    this.minimap.update(dt, p.x, p.z, -car.vc.heading * 57.29578, kmh);
    this._streetT -= dt;
    if (this._streetT <= 0) {
      this._streetT = 0.4;
      const s = streetName || '';
      if (s !== this._lastStreet) { this._lastStreet = s; this.street.innerHTML = s ? `${s}<small>MIAMI BEACH</small>` : '&nbsp;'; }
    }
  }
}
