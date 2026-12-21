// Use the loaded scene as a live vehicle selector. All the controls, focus,
// gamepad/keyboard handling and persisted choices belong to the game shell.
import { Euler, Quaternion, Vector3 } from 'three';
import { injectStyle } from '@vibe/engine/ui';
import { arrivalStyle } from './arrival-style.js';
import { findPlace } from './metro/routes.js';

const skyline = `<svg viewBox="0 0 145 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
  <path d="M1 34h10v-7h6v-4h7v11h4V18h4v-4h5v4h3v15h4V23h9v10h4V15h2l4-8 4 8h2v18h5V20h7v14h3V14l3-3V7l3-3 3 3v4l3 3v19h4v-9h8v9h4V17h9v17h3v-7h8v7h12M63 7V1M90 4V0"/>
  <path stroke="none" fill="currentColor" d="M46 20a18 18 0 0 1 12-13l-3 6h-1v7zm24-7-3-6a18 18 0 0 1 11 10h-7v-4z"/>
</svg>`;
const icons = {
  'pickup-crew':['M3 12h22V4l4-2h23l13 10 17 1 5 4v8H2z','M29 5h11v7H29zm14 0h8l10 7H43z'],
  'crossover':['M4 13 7 5l14-2h26l14 8 19 3 6 5v6H3z','M11 7l11-1h8v6H9zm22-1h12l11 6H33z'],
  'saloon':['M4 13l14-3 12-6h20l14 8 15 2 7 5v6H2z','M24 11l7-5h9v6H24zm19-5h6l11 6H43z'],
  'v8-coupe':['M3 14l12-2 17-6 17-.5 15 7L81 16l6 5v4H2z','M23 12l11-4h5v4zm19-4h7l10 5-17-.5z'],
};

function sideView(type) {
  const [body, glass] = icons[type];
  return `<svg viewBox="0 0 90 34" aria-hidden="true" fill="currentColor">
    <path fill-rule="evenodd" d="${body}${glass}"/><path stroke="#151d23" opacity=".54" d="M6 16h60l14 2M30 23h29"/>
    ${[19,68].map(x=>`<circle cx="${x}" cy="24" r="8.5" fill="#10181e"/><circle cx="${x}" cy="24" r="5.7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="${x}" cy="24" r="2.4"/>`).join('')}
  </svg>`;
}

// A shared URL may choose an exact hour, overriding the stored setting.
// Show the actual light until the player explicitly chooses a new preset.
function clockControls({shell,params,world,setHour}) {
  const stop=params.get('time') ?? params.get('t');
  const launch=shell.startCard.querySelector('#ui-shell-time-start');
  const saved=shell.pauseCard.querySelector('#ui-shell-time');
  const label=shell.pauseCard.querySelector('label[for="ui-shell-time"]');
  for (const select of [launch,saved]) select.querySelector('option[value="city"]').textContent='Atlanta evening';
  if (stop===null) return;
  const minutes=Math.round(world.atmo.hours*60)%1440;
  const stamp=(Math.floor(minutes/60)%12||12)+':'+String(minutes%60).padStart(2,'0')+(minutes>=720?' PM':' AM');
  // The pause menu always represents the saved preference. A URL changes
  // only the current drive, so show its time on the landing screen.
  const normal=label.textContent;
  const match=[...launch.options].find(o=>o.value===stop);
  if (match) launch.value=stop;
  else {
    const option=new Option(stamp,'',false,true);
    option.hidden=true;
    launch.append(option);
  }
  if(saved.value!==stop)label.textContent='Saved time';
  function choose(e){
    launch.removeEventListener('change',choose,true);
    saved.removeEventListener('change',choose,true);
    label.textContent=normal;
    launch.querySelector('option[value=""]')?.remove();
    // If a driver's saved value is already this preset the normal settings
    // change event will not fire. Apply it explicitly in that case.
    const preset=e.target.value;
    if (preset===shell.settings.get('time')) {
      setHour(preset);
      launch.value=preset;
    }
  }
  launch.addEventListener('change',choose,true);
  saved.addEventListener('change',choose,true);
}

function brand(title) {
  title.insertAdjacentHTML('beforebegin','<div class="at-skyline">'+skyline+'</div>');
  title.insertAdjacentHTML('beforeend','<span>Drive</span>');
}

// A single frame from the game's bridge camera. Leave progress, error messages
// and the compositor's sweep with the shell, even during shader compilation.
export function loadingView({ shell }, base) {
  const screen=shell.loading;
  if (!screen?.titleEl || screen.el.classList.contains('at-loading')) return;
  injectStyle('atlanta-arrival',arrivalStyle);
  screen.el.style.setProperty('--sky',`url("${base}jackson.webp")`);
  screen.el.classList.add('at-loading');
  brand(screen.titleEl);
  if (history.state?.atlantaDrive) screen.titleEl.setAttribute('aria-label', 'Atlanta Drive · Loading the next area');
  screen.el.insertAdjacentHTML('beforeend','<footer>Jackson Street Bridge <span>© OpenStreetMap contributors</span></footer>');
}

function panel({ shell, hud, cars, params, world, street }) {
  const card = shell.startCard;
  injectStyle('atlanta-arrival',arrivalStyle);
  document.body.classList.add('at-title');
  card.classList.add('at-arrival-card');
  hud.layer.el.classList.add('at-instruments');
  brand(card.querySelector('h1'));
  const sub=card.querySelector('.ui-shell-sub');
  const stop=findPlace(world.starts,params.get('start'));
  const target=findPlace(world.starts,params.get('to'));
  const name=stop?.name || street[0]?.replace(/ (Northeast|Northwest|Southeast|Southwest)$/,'') ||
    (params.get('start')==='northeast' ? 'Northeast Expressway' : 'Peachtree Street');
  sub.textContent=target && target!==stop ? name+' → '+target.name : name;
  sub.insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>`);
  const choices=card.querySelector('.city-cars');
  for(const button of choices.children){
    button.insertAdjacentHTML('afterbegin',sideView(button.dataset.car));
    button.title=button.querySelector('span').textContent;
    button.setAttribute('aria-label',button.querySelector('b').textContent);
  }
  const note=document.createElement('p');
  note.className='at-car-note';
  note.setAttribute('aria-live','polite');
  choices.after(note);
  const off=shell.settings.on('car',id=>{ note.textContent=cars.find(c=>c.id===id)?.blurb || ''; });
  shell.onStart(off);
  // Enter on a focused car should select it. Enter elsewhere still starts.
  choices.addEventListener('keydown',e=>{
    const buttons=[...choices.children];
    const index=buttons.indexOf(e.target);
    if (index<0) return;
    const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1,Space:0,Enter:0,NumpadEnter:0}[e.code];
    if (d===undefined) return;
    e.preventDefault();e.stopPropagation();
    const next=buttons[(index+d+buttons.length)%buttons.length];
    next.focus({preventScroll:true});
    next.click();
  });
  const go=shell.startButton;
  go.insertAdjacentHTML('beforeend','<svg viewBox="0 0 22 18" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M1 9h18m-7-7 7 7-7 7"/></svg>');
  const bar=document.createElement('div');
  bar.className='at-go';
  card.append(bar);
  bar.append(go,card.querySelector('.ui-shell-snd'));
  card.append(card.querySelector('.ui-shell-help'));
  go.focus({preventScroll:true});
}

// A three-quarter view on the road where the trip will begin. At the first
// input, blend back to the live chase camera without touching the controller.
export function arrival(game, reduceMotion) {
  const { shell, camera, dress, postfx }=game;
  if (shell.state!=='title' || game.params.has('bench')) return;
  clockControls(game);
  panel(game);
  const eye=new Vector3(), turn=new Quaternion(), angles=new Euler(0,0,0,'YXZ');
  let t=0, leaving=false, elapsed=0, previous;
  const update=dress.update;
  postfx?.history?.reset();
  shell.onStart(()=>{
    document.body.classList.remove('at-title');
    leaving=true;
    if (reduceMotion) {
      dress.update=update;
      postfx?.history?.reset();
    }
  });
  dress.update=dt=>{
    update(dt);
    if (leaving) {
      elapsed+=dt;
      if (elapsed>=.68) { dress.update=update; return; }
    } else t+=dt;
    const {root,spec,vc}=game.player;
    if (previous!==root) { previous=root; postfx?.history?.reset(); }
    // A gentle move along an arc, stopping short of the opposite lane.
    const orbit=reduceMotion?0:Math.sin(.17*t);
    const aspect=camera.aspect, portrait=aspect<1;
    const a=vc.heading-.41+.063*orbit;
    const dist=spec.length*1.45+.71+.18*orbit;
    const high=.58+spec.height*.67;
    const vf=portrait ? Math.min(1.12,.446/aspect) : Math.max(.259,Math.min(.5,.655/aspect));
    const shift=portrait?0:Math.atan(.376*vf*aspect);
    const pitch=-Math.atan2(high-spec.height*.52,dist)+Math.atan((portrait?-.441:.114)*vf);
    eye.set(Math.sin(a)*dist, high, Math.cos(a)*dist).add(root.position);
    turn.setFromEuler(angles.set(pitch,a+shift,0));
    const q=elapsed/.68, blend=1-q*q*(3-2*q);
    camera.position.lerp(eye,blend);
    camera.quaternion.slerp(turn,blend);
    camera.fov+=(2*Math.atan(vf)*180/Math.PI-camera.fov)*blend;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
}
