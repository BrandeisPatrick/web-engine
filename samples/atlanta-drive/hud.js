// Atlanta's HUD from the engine UI kit: the street and cross street with a compass (top left; ?profile adds the frame
// rate for developers), the corner map (bottom left, samples/shared/city-minimap.js), the speed (bottom right), Flash
// messages (centre) and the map credit (bottom centre). On touch screens the map goes top left (the thumbs keep the
// bottom corners), the street top right, larger, and the speed bottom centre. Street names drop OpenStreetMap's
// quadrant suffix (Northeast, Northwest, ...).
import { UILayer, Panel, Flash, Readout, setTheme, injectStyle, UIDom } from '@vibe/engine/ui';
import { cityMinimap } from '../shared/city-minimap.js';

const ACCENT = '#ffb35c'; // late sun
const CSS = `
.at-street{padding:8px 12px 7px;opacity:.85}
.at-street .name{font-size:14px;font-weight:600;letter-spacing:.05em;color:#fff;white-space:nowrap}
.at-street .cross{margin-top:2px;font-size:11px;letter-spacing:.18em;color:var(--ui-dim);text-transform:uppercase;white-space:nowrap}
.at-street .row{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px;letter-spacing:.16em;color:var(--ui-dim)}
.at-compass{display:inline-flex;width:20px;height:20px;border-radius:50%;border:1px solid rgba(255,255,255,.25);position:relative}
.at-compass i{position:absolute;left:50%;top:2px;width:2px;height:7px;margin-left:-1px;background:${ACCENT};border-radius:1px;transform-origin:50% 8px}
.at-credit{position:fixed;left:50%;bottom:max(4px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:9px;letter-spacing:.08em;color:var(--ui-dim);opacity:.7;pointer-events:none;white-space:nowrap}
body.at-touch .at-street{left:auto;right:calc(max(14px,env(safe-area-inset-right,0px)) + 72px);transform-origin:100% 0;transform:scale(calc(var(--ui-scale) * 1.25))}
body.at-touch .at-speed{right:auto;left:50%;transform-origin:50% 100%;transform:translateX(-50%) scale(calc(var(--ui-scale) * 1.4))}
body.at-touch .at-credit{display:none}
`;
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const short = (n) => (n || '').replace(/ (Northeast|Northwest|Southeast|Southwest)$/, '');

/** The engine theme in this demo's colours (before the GameShell, so its loading screen and cards use them). */
export const applyTheme = () => setTheme({ accent: ACCENT, ok: '#9be07b', warn: '#ffb057' });

export class HUD {
  /** game: the city kit's: its world (the corner map) and input (touch controls shown) */
  constructor({ world, input, flag }) {
    const touch = !!(input.touch && input.touch.visible), { el } = UIDom;
    injectStyle('atlanta-hud', CSS);
    document.body.classList.toggle('at-touch', touch);
    const L = this.layer = new UILayer({ parent: document.body });
    const sp = new Panel({ parent: L, corner: 'tl', className: 'at-street' });
    this.name = el('div', 'name', sp.el, 'Fort Street');
    this.cross = el('div', 'cross', sp.el, 'Downtown Atlanta');
    const row = el('div', 'row', sp.el);
    this.needle = el('i', '', el('span', 'at-compass', row));
    this.dir = el('span', '', row, 'N');
    if (flag('profile')) this.fps = el('span', 'ui-num', row, '');
    this.minimap = cityMinimap({ layer: L, world, corner: touch ? 'tl' : 'bl', size: touch ? 150 : 200 });
    this.speed = new Panel({ parent: L, corner: 'br', className: 'at-speed' }).add(new Readout({ label: 'SPEED', value: '0', unit: 'km/h' }));
    el('div', 'at-credit', L.el, 'Map © OpenStreetMap contributors');
    this.flash = new Flash({ parent: L });
    this._t = 1; this._street = null; this._cross = null;
  }

  /** Per frame: the player's car, the street and cross street (game.street) and, with ?profile, the frame rate. */
  update(dt, { player, street: [street, cross], engine }) {
    const c = player.vc, kmh = Math.abs(c.forwardSpeed) * 3.6;
    const deg = ((-c.heading * 180) / Math.PI + 360) % 360; // compass bearing, clockwise from north
    this.needle.style.transform = `rotate(${-deg}deg)`;
    this.minimap.update(dt, c.position.x, c.position.z, deg, kmh);
    this.speed.set(String(Math.round(kmh)));
    if ((this._t += dt) < 0.25) return;
    this._t = 0;
    this.dir.textContent = DIRS[Math.round(deg / 45) % 8];
    if (street !== this._street) { this._street = street; this.name.textContent = short(street) || 'Downtown'; }
    if (cross !== this._cross) { this._cross = cross; this.cross.textContent = cross ? `at ${short(cross)}` : 'Downtown Atlanta'; }
    if (this.fps) this.fps.textContent = `${Math.round(engine.profiler.frame.fps)} fps`;
  }
}
