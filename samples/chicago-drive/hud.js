// Chicago drive HUD on the engine UI kit, kept small: the street and cross street with a compass (top left; ?profile
// adds the frame rate for developers), the corner map (bottom left, samples/shared/city-minimap.js, in a daylight
// palette: steel-blue river and lake, light-grey streets, the L as a railway), the speed (bottom right), Flash messages
// (centre), the map credit (bottom centre). On touch screens the map goes top left, the street top right, larger, and
// the speed bottom centre.
import { UILayer, Panel, Flash, Readout, setTheme, injectStyle, UIDom } from '@vibe/engine/ui';
import { cityMinimap } from '../shared/city-minimap.js';

export const ACCENT = '#7fc4ff'; // a cold clear-sky blue
const MAP = {
  water: '#2c4a5c', land: '#20252b', parks: '#28392e', buildings: '#3a414b', casing: 'rgba(10,12,16,.7)', frame: 'rgba(255,255,255,.3)',
  roads: { default: '#6d7581', tertiary: '#8a929e', secondary: '#aab2be', primary: '#d5dae2', trunk: '#9fd0ff', motorway: '#7fc4ff' },
};
const CSS = `
.ch-street{padding:8px 12px 7px;min-width:0;opacity:.86}
.ch-street .name{font-size:14px;font-weight:600;letter-spacing:.05em;color:#f2f5f8;white-space:nowrap}
.ch-street .cross{margin-top:2px;font-size:11px;letter-spacing:.18em;color:var(--ui-dim);text-transform:uppercase;white-space:nowrap}
.ch-street .row{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px;letter-spacing:.16em;color:var(--ui-dim)}
.ch-compass{display:inline-flex;width:20px;height:20px;border-radius:50%;border:1px solid rgba(255,255,255,.25);position:relative}
.ch-compass i{position:absolute;left:50%;top:2px;width:2px;height:7px;margin-left:-1px;background:${ACCENT};border-radius:1px;transform-origin:50% 8px}
.ch-credit{position:fixed;left:50%;bottom:max(4px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:9px;letter-spacing:.08em;color:var(--ui-dim);opacity:.7;pointer-events:none;white-space:nowrap}
body.ch-touch .ch-street{left:auto;right:calc(max(14px,env(safe-area-inset-right,0px)) + 72px);transform-origin:100% 0;transform:scale(calc(var(--ui-scale) * 1.25))}
body.ch-touch .ch-speed{right:auto;left:50%;transform-origin:50% 100%;transform:translateX(-50%) scale(calc(var(--ui-scale) * 1.4))}
body.ch-touch .ch-credit{display:none}
`;
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** A line without the points that lie within 0.4 m of the straight between the ones kept. */
function straight(p) {
  if (p.length < 3) return p;
  const out = [p[0]]; let a = p[0], last = p[1];
  for (let i = 2, from = 1; i < p.length; i++) {
    const b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    for (let k = from; k < i; k++) if (Math.abs((p[k][0] - a[0]) * dz - (p[k][1] - a[1]) * dx) / L > 0.4) { out.push(last); a = last; from = i - 1; break; }
    last = b;
  }
  out.push(p[p.length - 1]);
  return out;
}

/** The engine theme in this demo's colours (before the GameShell, so its loading screen and cards use them). */
export const applyTheme = () => setTheme({ accent: ACCENT, ok: '#7be08c', warn: '#ffb057' });

export class HUD {
  /** game: the city kit's: its world (the map and traffic for the corner map) and input (touch controls shown) */
  constructor({ world, input, flag }) {
    const touch = !!(input.touch && input.touch.visible), { el } = UIDom;
    injectStyle('chicago-hud', CSS);
    document.body.classList.toggle('ch-touch', touch);
    const L = this.layer = new UILayer({ parent: document.body });
    const sp = new Panel({ parent: L, corner: 'tl', className: 'ch-street' });
    this.name = el('div', 'name', sp.el, 'Wells Street');
    this.cross = el('div', 'cross', sp.el, 'The Loop');
    const row = el('div', 'row', sp.el);
    this.needle = el('i', '', el('span', 'ch-compass', row));
    this.dir = el('span', '', row, 'N');
    if (flag('profile')) this.fps = el('span', 'ui-num', row, '');
    // the L on the map too (city.json `el`), as a railway
    const data = world.getMinimapData(), track = world.data.el.map((t) => t.p);
    data.roads = data.roads.concat(track); data.roadClasses = data.roadClasses.concat(track.map(() => 'rail')); data.roadLanes = data.roadLanes.concat(track.map(() => 0));
    data.roads = data.roads.map(straight); // (the road plan's lines have a point every few metres)
    this.minimap = cityMinimap({ layer: L, world, data, palette: MAP, corner: touch ? 'tl' : 'bl', size: touch ? 150 : 200 });
    this.speed = new Panel({ parent: L, corner: 'br', className: 'ch-speed' }).add(new Readout({ label: 'SPEED', value: '0', unit: 'km/h' }));
    el('div', 'ch-credit', L.el, 'Map © OpenStreetMap contributors');
    this.flash = new Flash({ parent: L });
    this._t = 1; this._street = ''; this._cross = ''; this.places = world.starts || [];
  }

  /** The district (x, z) is in: the nearest of the map's named places. */
  district(x, z) { let n = 'The Loop', d = Infinity; for (const p of this.places) { const e = Math.hypot(p.p[0] - x, p.p[1] - z); if (e < d) { d = e; n = p.name; } } return n.replace(/ at .*/, ''); }

  /** Per frame: the player's car, the street and cross street (game.street) and, with ?profile, the frame rate. */
  update(dt, { player, street: [street, cross], engine }) {
    const c = player.vc, kmh = Math.abs(c.forwardSpeed) * 3.6;
    this._t += dt;
    const deg = ((-c.heading * 180) / Math.PI + 360) % 360; // compass bearing, clockwise from north
    this.needle.style.transform = `rotate(${-deg}deg)`;
    this.minimap.update(dt, c.position.x, c.position.z, deg, kmh);
    this.speed.set(String(Math.round(kmh)));
    if (this._t < 0.25) return;
    this._t = 0;
    this.dir.textContent = DIRS[Math.round(deg / 45) % 8];
    if (street !== this._street) { this._street = street; this.name.textContent = (street || this.district(c.position.x, c.position.z)).replace(/^(North|South|East|West) /, ''); }
    if (cross !== this._cross) { this._cross = cross; this.cross.textContent = cross ? `at ${cross.replace(/^(North|South|East|West) /, '')}` : this.district(c.position.x, c.position.z); }
    if (this.fps) this.fps.textContent = `${Math.round(engine.profiler.frame.fps)} fps`;
  }
}
