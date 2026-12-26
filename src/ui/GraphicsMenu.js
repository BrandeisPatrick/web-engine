// GraphicsMenu: the Graphics settings a player sees: four presets (Low, Medium, High, Ultra) and one row per option
// (resolution, shadows, reflections, ...), over the controller of core/Graphics.js (`resolveQuality().graphics`). What can
// change in the running picture does so at once; for the rest a button says that the page loads again. GameShell puts it
// on a card of its own (from the start and the pause card), QualityMenu behind its gear; `el` fits any other menu.
//
//   const menu = new GraphicsMenu({ graphics: Q.graphics });   // Q from resolveQuality()
//   myPanel.append(menu.el);                                   // onReload: () => { ... } instead of graphics.reload()
//
// Keyboard and screen readers: the presets are a radiogroup (one Tab stop, the arrow keys choose), the options native
// selects and switches, what waits for a reload is announced (role="status").
import { PRESET_IDS, GRAPHICS_PRESETS } from '../core/Graphics.js';
import { injectTheme, injectStyle } from './theme.js';

const CSS = `
.ui-gfx{text-align:left;font-size:14px;line-height:1.4}
.ui-gfx *{box-sizing:border-box}
.ui-gfx-presets{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:4px;border-radius:12px;background:rgba(255,255,255,.07)}
.ui-gfx-presets button{min-width:0;min-height:46px;padding:5px 2px;border:1px solid transparent;border-radius:9px;background:none;color:var(--ui-text);
  font:inherit;font-weight:500;cursor:pointer;line-height:1.25}
.ui-gfx-presets button:hover{background:rgba(255,255,255,.08)}
.ui-gfx-presets button[aria-checked="true"]{background:rgba(var(--ui-accent-rgb),.82);border-color:rgba(var(--ui-accent-rgb),.95);color:#fff}
.ui-gfx-presets small{display:block;font-size:10px;font-weight:400;opacity:.8;letter-spacing:.01em}
.ui-gfx-blurb{min-height:20px;margin:10px 2px 0;font-size:13px;color:var(--ui-mute)}
.ui-gfx-rows{margin:12px 0 0}
.ui-gfx-row{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:42px;padding:4px 2px;border-top:1px solid rgba(255,255,255,.08)}
.ui-gfx-row small{margin-left:8px;font-size:11px;color:var(--ui-dim)}
.ui-gfx-row select{width:118px;flex:0 0 auto;height:32px;padding:0 26px 0 12px;border:1px solid rgba(255,255,255,.18);border-radius:8px;color:inherit;font:inherit;font-size:13px;
  cursor:pointer;color-scheme:dark;appearance:none;-webkit-appearance:none;
  background:rgba(255,255,255,.08) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23dfe5ec' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") no-repeat right 10px center/10px 6px}
.ui-gfx-row select option{background:#14181f;color:#f2f4f7}
.ui-gfx-sw{position:relative;width:42px;height:24px;flex:0 0 auto;margin-right:2px;border-radius:999px;cursor:pointer;padding:0;
  border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);transition:background .2s}
.ui-gfx-sw::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;opacity:.75;transition:transform .2s}
.ui-gfx-sw[aria-checked="true"]{background:rgba(var(--ui-accent-rgb),.8);border-color:rgba(var(--ui-accent-rgb),.9)}
.ui-gfx-sw[aria-checked="true"]::after{transform:translateX(18px);opacity:1}
.ui-gfx-row.changed select{border-color:rgba(var(--ui-accent-rgb),.95)}
.ui-gfx-foot{margin:12px 2px 0;font-size:13px;line-height:1.4;text-align:left;color:var(--ui-mute)}
.ui-gfx-foot[hidden]{display:none}
.ui-gfx-foot p{margin:0}
.ui-gfx-foot button{margin:10px 0 0;width:100%;min-height:44px;border:1px solid rgba(255,255,255,.4);border-radius:10px;background:none;color:#fff;font:inherit;font-weight:500;cursor:pointer}
.ui-gfx-foot button:hover{background:rgba(255,255,255,.1)}
.ui-gfx button:focus-visible,.ui-gfx select:focus-visible{outline:2px solid #fff;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.ui-gfx-sw,.ui-gfx-sw::after{transition:none}}
@media (pointer:coarse){.ui-gfx-sw::before{content:"";position:absolute;inset:-11px -6px}.ui-gfx-row{min-height:48px}.ui-gfx-row select{height:44px}}
@media (forced-colors:active){.ui-gfx-presets button[aria-checked="true"]{border:3px solid Highlight}
  .ui-gfx-sw::after{background:ButtonText}.ui-gfx-sw[aria-checked="true"]{outline:2px solid Highlight;outline-offset:2px}.ui-gfx-sw[aria-checked="true"]::after{background:Highlight}}
`;

const list = (words) => words.map((w, i) => (i ? w.toLowerCase() : w)).join(', ').replace(/, ([^,]*)$/, ' and $1');
const isSwitch = (r) => r.levels.length === 2 && r.levels.every((l) => l.id === 'on' || l.id === 'off');

export class GraphicsMenu {
  /**
   * @param {{ graphics: import('../core/Graphics.js').GraphicsControl, onReload?: (graphics: any) => void }} o
   *   onReload: instead of graphics.reload(), e.g. to save where the player is first (it must reload the page itself)
   */
  constructor(o) {
    injectTheme(); injectStyle('ui-graphics', CSS);
    const g = this.graphics = o.graphics;
    this.onReload = o.onReload || null;
    const el = this.el = document.createElement('div'); el.className = 'ui-gfx';
    const group = this.group = document.createElement('div');
    group.className = 'ui-gfx-presets'; group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', 'Graphics preset');
    /** @type {HTMLButtonElement[]} */
    this.presets = PRESET_IDS.map((id) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.preset = id; b.setAttribute('role', 'radio');
      b.textContent = GRAPHICS_PRESETS[id].label;
      if (id === g.recommended) { const s = document.createElement('small'); s.textContent = 'Suggested'; b.append(s); }
      b.addEventListener('click', () => this.pick(id));
      group.append(b);
      return b;
    });
    group.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], i = this.presets.indexOf(/** @type {any} */ (document.activeElement));
      if (!d || i < 0) return;
      e.preventDefault(); e.stopPropagation();
      const b = this.presets[(i + d + this.presets.length) % this.presets.length];
      this.pick(b.dataset.preset); b.focus();
    });
    this.blurb = document.createElement('p'); this.blurb.className = 'ui-gfx-blurb';
    this.rows = document.createElement('div'); this.rows.className = 'ui-gfx-rows';
    const foot = this.foot = document.createElement('div'); foot.className = 'ui-gfx-foot';
    this.note = document.createElement('p'); this.note.setAttribute('role', 'status');
    this.reloadButton = document.createElement('button'); this.reloadButton.type = 'button'; this.reloadButton.textContent = 'Reload to apply';
    this.reloadButton.addEventListener('click', () => { if (this.onReload) this.onReload(g); else g.reload(); });
    foot.append(this.note, this.reloadButton);
    el.append(group, this.blurb, this.rows, foot);
    this._off = g.on(() => this.sync());
    this.sync();
  }

  /** Choose a preset (what its button does). */
  pick(id) { if (id !== this.graphics.preset || this.graphics.custom) this.graphics.setPreset(id); }

  /** The preset button a card focuses first. */
  get first() { return this.presets.find((b) => b.tabIndex === 0) || this.presets[0]; }

  /** Show the controller's state (runs by itself after every change). */
  sync() {
    const g = this.graphics, P = GRAPHICS_PRESETS[g.preset], custom = g.custom && !g.eased;
    for (const b of this.presets) {
      const on = b.dataset.preset === g.preset;
      b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    }
    this.blurb.textContent = g.eased ? 'Some effects were lowered to keep the game smooth.' : custom ? `${P.label}, with your own changes.` : P.blurb;
    this._rows(g.list());
    const wait = g.pending();
    this.foot.hidden = !wait.length;
    this.note.textContent = !wait.length ? '' : wait[0] === 'Graphics' ? 'These graphics start after a reload.' : `${list(wait)}: after a reload.`;
  }

  // the rows are built again only when the options or their levels differ (another tier): a select being used stays
  _rows(rows) {
    const key = rows.map((r) => `${r.id}:${r.levels.map((l) => l.id)}`).join('|');
    if (key !== this._key) {
      this._key = key; this._selects = {};
      this.rows.replaceChildren(...rows.map((r) => {
        const sw = isSwitch(r), row = document.createElement('div'), label = document.createElement('label'), sel = /** @type {any} */ (document.createElement(sw ? 'button' : 'select'));
        row.className = 'ui-gfx-row'; sel.id = `ui-gfx-${r.id}`; label.htmlFor = sel.id; label.textContent = r.label;
        if (sw) {
          sel.type = 'button'; sel.className = 'ui-gfx-sw'; sel.setAttribute('role', 'switch');
          sel.addEventListener('click', () => this.graphics.set(r.id, sel.getAttribute('aria-checked') === 'true' ? 'off' : 'on'));
        } else {
          for (const l of r.levels) sel.append(new Option(l.label, l.id));
          sel.addEventListener('change', () => this.graphics.set(r.id, sel.value));
        }
        this._selects[r.id] = sel; row.append(label, sel);
        return row;
      }));
    }
    for (const r of rows) {
      const sel = this._selects[r.id];
      if (sel.tagName === 'SELECT') sel.value = r.level; else sel.setAttribute('aria-checked', String(r.level === 'on'));
      sel.parentElement.classList.toggle('changed', r.id in this.graphics.picks);
    }
  }

  dispose() { this._off(); this.el.remove(); }
}
