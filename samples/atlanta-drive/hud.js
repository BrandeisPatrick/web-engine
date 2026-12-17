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
/* Arrival titles stay legible against the sun. On phones use the gap below the compass and
   inside the minimap edge. Keep the title width constant while it fades in and out. */
.ui-flash.at-arrival{width:max-content;max-width:80vw;box-sizing:border-box;text-align:center;text-wrap:balance;
  background:rgba(10,21,29,.76);border-radius:6px;padding:9px 18px 7px;font-size:clamp(16px,1.6vw,23px);
  line-height:1.25;font-weight:500;letter-spacing:.16em;color:#fff;text-shadow:0 1px 3px #08121a}
.ui-flash.at-arrival.show{animation-name:atArrival}
.ui-flash.at-arrival::after{margin-top:5px;width:46px}
@keyframes atArrival{0%,100%{opacity:0}12%,75%{opacity:1}}
/* Keep MAP beside the minimap. A long cross street can occupy the rest of the top edge up to Pause. */
body.at-touch{--at-map-factor:1;
  --at-map-left:calc(max(var(--ui-gutter),env(safe-area-inset-left,0px)) + var(--at-map-width) * var(--at-map-factor) + 12px);
  --at-street-right:calc(max(14px,env(safe-area-inset-right,0px)) + 72px)}
body.at-touch .cmap-btn{left:var(--at-map-left)}
body.at-touch .ui-flash.at-arrival{top:max(124px,26dvh);max-width:calc(100vw - 2 * var(--at-map-left));
  padding:6px 12px 4px;font-size:clamp(12px,1.95vw,18px);letter-spacing:.11em;white-space:normal}
body.at-touch .at-street{left:auto;right:var(--at-street-right);transform-origin:100% 0;transform:scale(calc(var(--ui-scale) * 1.25));
  max-width:calc((100vw - var(--at-map-left) - 44px - 12px - var(--at-street-right)) / (var(--ui-scale) * 1.25))}
body.at-touch .at-street :is(.name,.cross){white-space:normal;text-wrap:balance;overflow-wrap:anywhere}
@media(max-width:740px){body.at-touch .at-street .cross{letter-spacing:.06em}}
/* Short screens: leave space for the steering pad and use the compass in the map.
   RST ends 145px from the top and GAS starts 156px from the bottom. Keep a 34px gap. */
@media(max-height:356px){
  body.at-touch{--at-map-factor:.75}
  body.at-touch .cm-wrap{transform:scale(calc(var(--ui-scale) * var(--at-map-factor)))}
  body.at-touch .city-clock{font-size:14px}
  body.at-touch .at-street{padding:5px 9px}
  body.at-touch .at-street .row{display:none}
  body.at-touch .ui-flash.at-arrival{top:94px}
  body.at-touch .at-gas{translate:0 clamp(0px,calc(335px + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px) - 100dvh),56px)}
}
@media(max-height:312px){body.at-touch{--at-map-factor:.63}body.at-touch .city-clock{font-size:15px}}
body.at-touch .at-speed{right:auto;left:50%;transform-origin:50% 100%;transform:translateX(-50%) scale(calc(var(--ui-scale) * 1.4))}
body.at-touch .at-credit{display:none}
`;
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const short = (n) => (n || '').replace(/ (Northeast|Northwest|Southeast|Southwest)$/, '');

/** The engine theme in this demo's colours (before the GameShell, so its loading screen and cards use them). */
export const applyTheme = () => setTheme({ accent: ACCENT, ok: '#9be07b', warn: '#ffb057' });

export class HUD {
  /** game: the city kit's: its world (the corner map) and input (touch controls shown) */
  constructor(game) {
    const { world, input, flag, metro } = game;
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
    const size = touch ? 150 : 200;
    const palette = metro ? { paper: '#0c1b22', water: '#0c1b22', land: '#17313b', buildings: '#304852',
      outline: '#2b4a50', route: '#5ce0cc', parks: '#1f493c', roads: { motorway: '#ebb268', primary: '#c4d5d6' } } : undefined;
    const data = metro ? world.getMinimapData({ buildingRecords: true }) : undefined;
    this.minimap = cityMinimap({ layer: L, world, data, palette, corner: touch ? 'tl' : 'bl', size });
    if (metro) this.travel = metro.travelControls(game, this.minimap);
    // The touch map button belongs to the document, outside the scaled HUD layer.
    if (touch) {
      L.onScale((scale) => document.body.style.setProperty('--at-map-width', size * scale + 'px'));
      input.touch.get('gas')?.el.classList.add('at-gas');
    }
    this.speed = new Panel({ parent: L, corner: 'br', className: 'at-speed' }).add(new Readout({ label: 'SPEED', value: '0', unit: 'km/h' }));
    el('div', 'at-credit', L.el, 'Map © OpenStreetMap contributors');
    this.flash = new Flash({ parent: L, className: 'at-arrival' });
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
    const name = short(street) || (this.travel ? 'Atlanta' : 'Downtown');
    const nearby = short(cross);
    // streetIndex returns another road within 80 m. It can be on the other side of a cutting.
    const label = this.travel?.update() || (nearby && nearby !== name ? `Near ${nearby}` : this.travel?.region(name) || 'Downtown Atlanta');
    if (street !== this._street) { this._street = street; this.name.textContent = name; }
    if (label !== this._cross) { this._cross = label; this.cross.textContent = label; }
    if (this.fps) this.fps.textContent = `${Math.round(engine.profiler.frame.fps)} fps`;
  }
}
