// Night NYC drive HUD from the engine UI kit, kept minimal: the street you are on and a compass (top left; ?profile adds
// the frame rate for developers), the corner map (bottom left, samples/shared/city-minimap.js), the speed (bottom
// right), Flash messages (centre), the map credit (bottom centre); the car cards are the kit's (city-game.js). On touch
// screens the map goes top left (the thumbs keep the bottom corners), the street top right beside the pause button,
// larger, and the speed bottom centre.
import { UILayer, Panel, Flash, Readout, setTheme, injectStyle, UIDom } from '@vibe/engine/ui';
import { cityMinimap } from '../shared/city-minimap.js';
import { districtAt } from './districts.js';

export const ACCENT = '#ffb347';
const CSS = `
.ny-street{padding:8px 12px 7px;min-width:0;opacity:.82}
.ny-street .name{font-size:14px;font-weight:600;letter-spacing:.05em;color:#eee;white-space:nowrap}
.ny-street .cross{margin-top:2px;font-size:11px;letter-spacing:.18em;color:var(--ui-dim);text-transform:uppercase;white-space:nowrap}
.ny-street .row{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px;letter-spacing:.16em;color:var(--ui-dim)}
.ny-compass{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;
  border:1px solid rgba(255,255,255,.25);position:relative;font-size:10px;color:#fff}
.ny-compass i{position:absolute;left:50%;top:2px;width:2px;height:7px;margin-left:-1px;background:${ACCENT};border-radius:1px;transform-origin:50% 8px}
.ny-credit{position:fixed;left:50%;bottom:max(4px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:9px;letter-spacing:.08em;color:var(--ui-dim);opacity:.7;pointer-events:none;white-space:nowrap}
body.ny-touch .ny-street{left:auto;right:calc(max(14px,env(safe-area-inset-right,0px)) + 72px);transform-origin:100% 0;transform:scale(calc(var(--ui-scale) * 1.25))}
body.ny-touch .ny-speed{right:auto;left:50%;transform-origin:50% 100%;transform:translateX(-50%) scale(calc(var(--ui-scale) * 1.4))}
body.ny-touch .ny-credit{display:none}
`;
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** The engine theme in this demo's colours (before the GameShell, so its loading screen and cards use them). */
export const applyTheme = () => setTheme({ accent: ACCENT, ok: '#7be08c', warn: '#ffb057' });

export class HUD {
  /** game: the city kit's (city-game.js): its world (the map data and traffic for the corner map) and input (touch controls shown) */
  constructor({ world, input, flag }) {
    const touch = !!(input.touch && input.touch.visible);
    injectStyle('nyc-hud', CSS);
    document.body.classList.toggle('ny-touch', !!touch);
    const { el } = UIDom;
    this.offset = world.offset;
    const L = this.layer = new UILayer({ parent: document.body });
    const sp = new Panel({ parent: L, corner: 'tl', className: 'ny-street' });
    this.name = el('div', 'name', sp.el, '7th Avenue');
    this.cross = el('div', 'cross', sp.el, 'Midtown Manhattan');
    const row = el('div', 'row', sp.el);
    const comp = el('span', 'ny-compass', row);
    this.needle = el('i', '', comp);
    this.dir = el('span', '', row, 'N');
    if (flag('profile')) this.fps = el('span', 'ui-num', row, '');
    this.minimap = cityMinimap({ layer: L, world, corner: touch ? 'tl' : 'bl', size: touch ? 150 : 200 });
    this.speed = new Panel({ parent: L, corner: 'br', className: 'ny-speed' }).add(new Readout({ label: 'SPEED', value: '0', unit: 'km/h' }));
    el('div', 'ny-credit', L.el, 'Map © OpenStreetMap contributors · signs invented');
    this.flash = new Flash({ parent: L });
    this._t = 1; this._street = ''; this._cross = '';
  }

  /** Per frame: the player's car, the street and cross street (game.street) and, with ?profile, the frame rate. */
  update(dt, { player, street: [street, cross], engine }) {
    const c = player.vc, x = c.position.x, z = c.position.z, kmh = Math.abs(c.forwardSpeed) * 3.6;
    this._t += dt;
    const deg = ((-c.heading * 180) / Math.PI + 360) % 360; // compass bearing, clockwise from north
    this.needle.style.transform = `rotate(${-deg}deg)`;
    this.minimap.update(dt, x, z, deg, kmh);
    this.speed.set(String(Math.round(kmh)));
    if (this._t < 0.25) return;
    this._t = 0;
    this.dir.textContent = DIRS[Math.round(deg / 45) % 8];
    const place = districtAt(x + this.offset.x, z + this.offset.z).name, on = street || place, sub = cross ? `at ${cross}` : place;
    if (on !== this._street) { this._street = on; this.name.textContent = on; }
    if (sub !== this._cross) { this._cross = sub; this.cross.textContent = sub; }
    if (this.fps) this.fps.textContent = `${Math.round(engine.profiler.frame.fps)} fps`;
  }
}
