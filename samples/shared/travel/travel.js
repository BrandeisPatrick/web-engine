// Destination controls for the full map (city-map.js `travel`) and a live route on the corner map, for any city whose
// map has named `starts`: a list of places, a route by the fastest way or by city streets, and "Start here".
//   const travel = travelControls(game, hud.minimap, { title: 'Miami', names: { Downtown: 'Downtown Miami' } });
//   title: the panel's heading, and region()'s name away from every place; names: a place's longer name in region()
// The city kit makes it for a city with `travel` (city-game.js); Atlanta's HUD makes its own. On a phone that builds
// only the area round the car (area.js, game.area) a jump or a drive out of the area loads the next one.
// The graph is built on demand after MapWorld puts the data in the spawn frame.
import { injectStyle } from '@vibe/engine/ui';
import { RouteGuide, findPlace } from './routes.js';

const accent = '#ffc77b', route = '#5ce0cc';
const css = `
.cmap.metro {--side:clamp(230px,23vw,302px);--border:1px solid #d3f3fa24;--ink:#f6f5ef;--muted:#acc4cb}
.cmap.metro .cmap-help{display:none}
.metro-directions{position:absolute;top:max(22px,env(safe-area-inset-top));left:max(22px,env(safe-area-inset-left));width:var(--side);
  max-height:calc(100dvh - 44px);border:var(--border);box-sizing:border-box;overflow:hidden;
  display:flex;flex-direction:column;background:#101b23ed;border-radius:19px;box-shadow:0 10px 48px #0005;color:var(--ink);font:500 14px/1.3 system-ui,sans-serif}
.metro-head{padding:18px 19px 14px;border-bottom:var(--border)}
.metro-head h2{margin:0;font-size:21px;font-weight:660;letter-spacing:-.04em}
.metro-head small,.metro-foot small{display:block;color:var(--muted);margin-top:4px;font-size:12px}
.metro-modes{display:flex;gap:3px;padding:3px;border-radius:10px;background:#0b151d;margin-top:12px}
.cmap button.metro-mode{flex:1;height:30px;background:transparent;color:var(--muted);font-size:12px;border-radius:8px}
.cmap button.metro-mode[aria-pressed=true]{background:#314650;color:#fff}
.metro-list{padding:7px 8px;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:#536773 transparent}
.cmap .metro-directions button{border:none;font:inherit;color:inherit;letter-spacing:0;box-sizing:border-box}
.cmap button.metro-stop{display:flex;align-items:center;gap:10px;width:100%;height:36px;padding:0 10px;border-radius:9px;font-size:13px;text-align:left;background:transparent}
.metro-stop::before{content:'';border:1.5px solid #93aab2;border-radius:50%;width:7px;height:7px}
.metro-stop:nth-child(-n+4)::before{border-color:${accent}}
.metro-stop:nth-child(5){margin-top:6px}
.cmap button.metro-stop:hover{background:#c2e6f012}
.cmap button.metro-stop[aria-pressed=true]{background:#294149;color:#efffff}
.metro-stop[aria-pressed=true]::before{background:${route};border-color:${route}}
.metro-directions select{display:none}
.metro-foot{border-top:var(--border);padding:15px 16px 16px}
.metro-foot strong{display:block;font-weight:620;font-size:15px}
.metro-foot small{line-height:1.4;min-height:1.4em}
.metro-actions{display:flex;gap:8px;margin-top:13px}
.cmap .metro-actions button{width:auto;flex:1;font-size:13px;line-height:16px;height:42px;border-radius:10px;background:#2b3b46;font-weight:650}
.cmap .metro-actions button:first-child{background:${accent};color:#131c24}
.cmap .metro-actions button:disabled{opacity:.48;cursor:default}
.metro-note{position:absolute;bottom:max(9px,env(safe-area-inset-bottom));right:78px;color:#bfd2dd;font:11px system-ui,sans-serif;text-shadow:0 1px 4px #000;pointer-events:none}
body:not(.at-touch) .metro-map-btn{left:50%;transform:translateX(-50%);width:auto;padding:0 14px;display:flex;align-items:center;gap:9px;height:36px;font-size:12px;border-radius:12px}
body.ui-shell-carded .metro-map-btn{display:none}
.metro-map-btn kbd{border:1px solid #fff5;background:#ffffff15;border-radius:5px;padding:2px 5px;font:600 11px system-ui,sans-serif}
@media(max-height:620px),(max-width:750px){
 .metro-directions{top:max(env(safe-area-inset-top),10px);left:max(env(safe-area-inset-left),10px);width:min(396px,calc(100vw - 88px - env(safe-area-inset-left)));border-radius:13px;padding:7px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}
 .metro-directions select{display:block;min-width:0;width:100%;background:#192c37;border:var(--border);color:white;border-radius:8px;font:600 13px system-ui,sans-serif;padding:0 5px}
 .metro-head,.metro-foot{display:contents}
 .metro-head h2,.metro-head small,.metro-list,.metro-foot strong{display:none}
 .metro-modes{grid-area:2 / 1 / 3 / 2;margin:0}
 .cmap button.metro-mode{font-size:11px;height:25px}
 .metro-foot{display:contents}
 .metro-actions{margin:0;gap:4px}
 .cmap .metro-actions button{height:37px;flex:none;padding:0 10px;font-size:12px}
 .metro-foot small{grid-area:2 / 2 / 3 / 3;align-self:center;margin:0 4px;max-width:132px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .metro-note{font-size:10px;right:62px}
}
@media(max-width:505px){.metro-directions{grid-template-columns:1fr}.metro-directions select{height:34px}.metro-foot small{display:none}.cmap .metro-actions button{flex:1}}
`;
const distance = m => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m';
const arrived = (p, place) => Math.hypot(p.x - place.p[0], p.z - place.p[1]) < 23;
function el(parent, tag, cls, label) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (label) e.textContent = label;
  parent.append(e);
  return e;
}

export function travelControls(game, mini, { title = 'Destinations', names = {} } = {}) {
  const { world } = game, area = () => game.area || game.metro?.recovery;
  const places = [...world.starts.filter(p => p.id), ...world.starts.filter(p => !p.id)];
  const run = import.meta.env?.DEV && game.drives;
  if (run) places.unshift(...run.places, ...run.visits);
  const first = places[0];
  let nav, chosen, plan, panel, select, status, caption, routeButton, jumpButton, highwayPanel;
  let refresh, close, lock = false, remaining = '', redrawAt = -1;
  const buttons = [], modes = [], hits = [];
  // The HUD precedes the vehicle. Resolve links in the spawn frame now and
  // let the first normal HUD update route from the car's actual lane.
  const target = findPlace(places, game.params.get('to'));
  let active = target && !arrived(game.start, target) ? target : null;
  let streets = !!active && game.params.get('route') === 'city', activeStreets = streets;
  const vehicle = () => game.player.vc;
  const pos = () => vehicle().position;
  const prepareRoute = (target, surface) => {
    if (!nav) nav = new RouteGuide(area()?.roads || world.data.roads);
    nav.select(target, surface);
  };
  // Build a linked drive's graph during loading, outside the first moving frame.
  // Free driving still allocates nothing until the player opens the map.
  if (active) prepareRoute(active, activeStreets);
  const routeFromCar = (target, surface) => {
    prepareRoute(target, surface);
    const p = pos();
    return nav.from(p.x, p.z, vehicle().heading, p.y);
  };

  function selectPlace(place) {
    chosen = place;
    const current = run && run.following && place.drive === run.active;
    plan = current ? { path: run.path || run.line.path, distance: run.line.length - run.guide.metres, names: [] }
      : routeFromCar(place, streets);
    if (run) {
      highwayPanel.select(place.trip);
      jumpButton.textContent = place.drive ? 'Start drive' : place.trip ? 'Take highway' : 'Start here';
    }
    modes.forEach((b, i) => b.setAttribute('aria-pressed', String(Boolean(i) === streets)));
    select.selectedIndex = places.indexOf(place);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(places[i] === chosen)));
    caption.textContent = chosen.name;
    const via = plan?.names.find(n => n !== plan.names[0]) ?? plan?.names[0];
    status.textContent = plan ? (plan.distance < 25 ? 'You are here' :
      distance(plan.distance) + (via ? ' via ' + via.replace(/ (Northeast|Northwest|Southeast|Southwest)$/, '') : '')) : 'Move onto a street to plan a drive';
    routeButton.textContent = active === chosen ? activeStreets === streets ? 'End route' : 'Update' : 'Route';
    routeButton.disabled = lock || (active !== chosen && (!plan || plan.distance < 25));
    if (run && place.trip) {
      if (plan) status.textContent = distance(plan.distance) + ' to I-' + place.trip.number;
      const note = run.carNote();
      if (note) el(status, 'span', 'trip-car-note', note);
    }
    if (run && place.onward) {
      jumpButton.title = 'Arrive at ' + place.onward.name + ' in ' + place.trip.to.name;
    } else if (run) jumpButton.removeAttribute('title');
    if (run && current) {
      status.textContent = distance(plan.distance) + ' to finish';
      routeButton.textContent = 'End drive'; routeButton.disabled = lock;
      jumpButton.textContent = 'Restart';
    }
    if (run) for (const b of modes) b.disabled = !!current;
    refresh();
  }

  function stop() {
    active = null; remaining = ''; mini.map.setRoute(null);
  }

  function guide() {
    if (lock) return;
    if (run && run.following && chosen.drive === run.active) { run.following = false; stop(); }
    else if (active === chosen && activeStreets === streets) stop();
    else {
      if (!plan) return;
      if (run) { run.following = false; run.offer?.(); }
      active = chosen; activeStreets = streets; redrawAt = -1;
      mini.map.setRoute(plan.path);
      remaining = distance(plan.distance);
    }
    close();
  }

  async function start() {
    if (lock) return;
    lock = true;
    const dest = chosen, [x, z] = dest.p;
    jumpButton.textContent = 'Loading…';
    routeButton.disabled = jumpButton.disabled = true;
    try {
      if (run && (dest.drive || dest.trip)) { run.launch(dest); return; }
      if (run) run.following = false;
      if (area()?.jump(dest)) return;
      // The large map is continuous. Warm the new neighbourhood before moving
      // the car so a jump never starts on missing pavement.
      await Promise.all([world.streamer?.prewarm({ x, z, y: world.getGroundHeight(x, z) + 3, h: 3 }, { radius: 350 }),
        world.landmarks?.prewarm?.(x, z)]); // and the shopping streets modelled there
      if (!panel.closest('.cmap.open')) return;
      stop();
      const heading = dest.h;
      game.placeCar(x, z, heading);
      game.rig.snap();
      game.postfx?.history?.reset();
      game.hud.flash.show(dest.name.toUpperCase());
      close();
    } catch (error) {
      status.textContent = 'Could not load this area. Try again.';
      console.warn('travel', error);
    } finally {
      lock = false;
      jumpButton.textContent = 'Start here'; routeButton.disabled = jumpButton.disabled = false;
    }
  }

  return {
    mount(root, request, dismiss) {
      injectStyle('city-travel', css);
      refresh = request; close = dismiss;
      root.classList.add('metro');
      panel = el(root, 'section', 'metro-directions');
      panel.setAttribute('aria-label', 'Destinations');
      const heading = el(panel, 'div', 'metro-head');
      el(heading, 'h2', '', title);
      el(heading, 'small', '', 'Choose a destination');
      const options = el(heading, 'div', 'metro-modes');
      options.setAttribute('role', 'group'); options.setAttribute('aria-label', 'Route preference');
      for (const name of ['Fastest', 'City streets']) {
        const button = el(options, 'button', 'metro-mode', name);
        button.onclick = () => {
          if (lock) return;
          streets = button === modes[1]; selectPlace(chosen);
        };
        modes.push(button);
      }
      const list = el(panel, 'div', 'metro-list');
      select = el(panel, 'select'); select.setAttribute('aria-label', 'Destination');
      places.forEach(p => {
        el(select, 'option', '', p.name);
        const b = el(list, 'button', 'metro-stop', p.name);
        if (run && (p.drive || p.trip)) b.dataset.trip = p.onward ? 'visit' : p.drive ? 'drive' : 'road';
        b.onclick = () => { if (!lock) selectPlace(p); };
        buttons.push(b);
      });
      select.onchange = () => { if (!lock) selectPlace(places[select.selectedIndex]); };
      const foot = el(panel, 'div', 'metro-foot');
      caption = el(foot, 'strong'); status = el(foot, 'small');
      status.setAttribute('aria-live', 'polite');
      const actions = el(foot, 'div', 'metro-actions');
      routeButton = el(actions, 'button', '', 'Route'); routeButton.onclick = guide;
      jumpButton = el(actions, 'button', '', 'Start here'); jumpButton.onclick = start;
      el(root, 'div', 'metro-note', 'Game distances  ·  Map © OpenStreetMap contributors');
      if (run) highwayPanel = run.mountHighways(root, place => {
        if (lock) return;
        selectPlace(place);
        buttons[select.selectedIndex]?.scrollIntoView({ block: 'nearest' });
      });
    },
    open() {
      if (run) highwayPanel.close();
      const p = pos();
      if (active) streets = activeStreets;
      const current = run && run.following && places.find(p => p.drive === run.active);
      selectPlace(active || chosen || current || (Math.hypot(first.p[0] - p.x, first.p[1] - p.z) < 150 && places[1] || first));
      buttons[select.selectedIndex]?.scrollIntoView({ block: 'nearest' });
    },
    inset() {
      const compact = getComputedStyle(select).display !== 'none';
      return compact ? { left: 16, top: panel.getBoundingClientRect().bottom + 5 } : { left: panel.offsetWidth + 46, top: 0 };
    },
    draw(ctx, X, Z) {
      hits.length = 0;
      if (!plan?.path?.length) return;
      ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      plan.path.forEach(([x, z], i) => i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z)));
      ctx.strokeStyle = '#081219'; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = route; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.restore();
    },
    get previewPlaces() { return run && [...run.places, ...world.starts]; },
    get chosen() { return run && chosen?.onward ? run.places.find(p => p.trip === chosen.trip) : chosen; },
    pin(p, x, y, box) {
      hits.push({ p, x, y, box });
    },
    pick(x, y) {
      if (lock) return;
      let best = 26, hit;
      for (const h of hits) {
        const b = h.box;
        if (b && Math.abs(x - b[0]) < b[2] && Math.abs(y - b[1]) < b[3]) { hit = h.p; break; }
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < best) { best = d; hit = h.p; }
      }
      if (hit) {
        selectPlace(hit);
        buttons[select.selectedIndex]?.scrollIntoView({ block: 'nearest' });
      }
    },
    update() {
      area()?.update(pos(), vehicle().heading, active, activeStreets);
      if (!active) return run ? run.update(mini) : '';
      const now = game.engine.time;
      if (now >= redrawAt) {
        redrawAt = now + 0.55;
        if (arrived(pos(), active)) {
          if (run && (active.trip || active.drive)) { run.launch(active); return ''; }
          game.hud.flash.show(active.name.toUpperCase());
          stop();
          return '';
        }
        const r = routeFromCar(active, activeStreets);
        if (r) {
          remaining = distance(r.distance);
          mini.map.setRoute(r.path);
        } else { remaining = 'Return to road'; mini.map.setRoute(null); }
      }
      return active.name + ' · ' + remaining;
    },
    region(street) {
      const p = pos();
      let closest, d = Infinity;
      for (const s of places) {
        const v = Math.hypot(p.x - s.p[0], p.z - s.p[1]);
        if (v < d) { closest = s; d = v; }
      }
      if (!closest || d >= 1450 || closest.name === street) return title;
      return names[closest.name] || closest.name;
    },
  };
}
