import { AudioBus, EngineAudio, SoundBank } from '@vibe/engine/audio';
import { drives, highway, link, roadCar, onward, driveLink } from '../../shared/drives/catalog.js';
import { distance } from '../../shared/drives/road.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const trip = highway(params.get('from'), params.get('to'));
if (!trip) {
  $('status').textContent = 'Choose two different cities on the road map.';
  $('leave').href = link('dev/drives');
} else run(trip);

function run(trip) {
  const { from, to } = trip;
  const car = roadCar(params.get('car'));
  const bus = new AudioBus({ master: 'safe', volume: .46 });
  const sound = new SoundBank(bus), motor = new EngineAudio({ bus, cylinders: car === 'crossover' ? 4 : car === 'saloon' ? 6 : 8, gain: .55 });
  const wind = sound.loop('wind.rush', { gain: 0 }), tyre = sound.loop('road.roar', { gain: 0 });
  bus.unlockOnGesture();
  const drive = onward(trip, params.get('drive'));
  const leaving = drives.find(d => d.city === from && d.id === params.get('leaving'));
  const destination = drive ? driveLink(drive, car) : link(to.page, { drives: 1, arrival: from.id, autostart: 1, car });
  document.title = from.name + ' to ' + to.name + ' · ' + (drive?.name || 'Interstate');
  $('from').textContent = drive?.name || 'From ' + from.name;
  $('to').textContent = to.name;
  $('number').textContent = trip.number;
  $('distance').textContent = distance(trip.length);
  $('leave').href = link('dev/drives', { city: from.id });
  $('direct').href = destination;
  $('exit').textContent = 'Enter ' + to.name + ' now' + (matchMedia('(pointer:fine)').matches ? '  [E]' : '');
  $('exit').setAttribute('aria-keyshortcuts', 'E');
  const width = () => ({ width: innerWidth, height: innerHeight, ratio: devicePixelRatio });
  let canvas = $('view'), worker, local, arrival, poll, ready = false, failed = false, ending = false;
  const input = {}, events = new AbortController(), { signal } = events;
  const status = window.__highway = { trip, car, drive: drive?.id, ready, entered: false };
  function post(type, data) {
    if (worker) worker.postMessage({ type, data });
    else local?.receive(type, data);
  }
  function showFailure(message, retry) {
    failed = true;
    clearInterval(poll);
    if (ready) {
      ready = status.ready = false;
      post('unavailable');
    }
    $('status').hidden = $('exit').hidden = true;
    $('failure').hidden = false;
    $('reason').textContent = message;
    $('retry').onclick = retry;
  }

  function cityReady() {
    const sample = arrival.contentDocument?.defaultView?.__sample;
    return sample?.ready && !sample.engine.contextLost;
  }

  // Same origin and a fixed page from the manifest only. There is no
  // window message trust boundary.
  function loadCity() {
    failed = ready = status.ready = false;
    status.progress = 0;
    $('failure').hidden = $('status').hidden = true;
    arrival?.remove();
    arrival = document.createElement('iframe');
    arrival.id = 'arrival'; arrival.title = to.name;
    arrival.inert = true;
    arrival.src = destination;
    document.body.prepend(arrival);
    let progressAt = performance.now(), label;
    poll = setInterval(() => {
      if (ending) return;
      if (ready) {
        if (!cityReady()) showFailure('The city lost its connection. The highway is still open.', loadCity);
        return;
      }
      const doc = arrival.contentDocument;
      if (!doc) { showFailure('The city page is unavailable.', loadCity); return; }
      const child = arrival.contentWindow;
      const progress = doc.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow');
      const stage = doc.querySelector('.ui-loading small')?.textContent;
      const percent = Math.min(90, +progress || 0);
      if (stage !== label || percent !== status.progress || document.hidden) { label = stage; progressAt = performance.now(); }
      status.progress = percent;
      if (cityReady()) {
        child.__sample.engine.stop();
        ready = status.ready = true;
        status.progress = 100;
        post('ready');
        $('status').hidden = true;
        $('exit').hidden = false;
      } else if (child?.__sample?.engine?.contextLost || stage?.includes('Failed to start:') || performance.now() - progressAt > 720000) {
        showFailure(to.name + ' could not load. The highway is still open.', loadCity);
      }
    }, 180);
  }

  function enter() {
    if (!ready || ending) return;
    ending = true;
    $('fade').classList.add('dark');
    setTimeout(() => {
      const child = arrival.contentWindow;
      if (!cityReady()) {
        ending = false;
        $('fade').classList.remove('dark');
        showFailure('The city lost its connection.', loadCity);
        return;
      }
      clearInterval(poll);
      worker?.terminate(); local?.dispose();
      events.abort();
      motor.dispose(); bus.dispose();
      arrival.inert = false;
      arrival.focus(); child.focus();
      // Let the car roll out of the tunnel, already aligned to its lane.
      // If traffic is waiting on that stretch, arrive at rest instead.
      const game = child.__sample.game, vc = game.player.vc;
      if (!game.world.traffic?.queryColliders(vc.position.x, vc.position.z, 25).length) {
        const v = Math.min(6, status.speed);
        vc.velocity.set(-Math.sin(vc.heading) * v, 0, -Math.cos(vc.heading) * v);
      }
      child.__sample.engine.start();
      document.title = child.document.title;
      status.entered = true;
      // The host URL remains a real, reloadable address for the destination.
      history.replaceState(null, '', destination);
      // Keep the dark tunnel over the first city frame, then fade up with
      // the new controls already focused and ready to take input.
      const fade = $('fade');
      document.body.append(fade);
      $('highway').remove();
      requestAnimationFrame(() => fade.classList.remove('dark'));
      setTimeout(() => fade.remove(), 650);
    }, 460);
  }

  function message(data) {
    if (ending || signal.aborted) return;
    if (data.lost) { fallback('Graphics context lost', data.lost); return; }
    // Let the first road frames and the driver's initial input through
    // before the destination starts compiling shaders. Even at a full
    // stop the simulation clock runs, so braking cannot delay loading.
    if (!arrival && data.elapsed >= 2.5) loadCity();
    Object.assign(status, data);
    const roll = data.speed / 43;
    motor.update(.1, { rpm: 780 + data.speed * (input.gas ? 97 : 56), load: input.gas ? .8 : input.brake ? 0 : .22 });
    wind.setGain(roll * roll * .2).setRate(.8 + .41 * roll);
    tyre.setGain(.16 * roll).setRate(.8 + .54 * roll);
    sound.update(.1);
    $('speed').textContent = Math.round(data.speed * 3.6);
    if (data.fps != null) {
      $('rate').hidden = false;
      $('rate').textContent = data.fps.toFixed(1) + ' fps';
    }
    const left = Math.max(0, (Number.isFinite(data.exit) ? data.exit : trip.length) - data.s);
    $('distance').textContent = data.waiting ? 'Ahead' : distance(left);
    $('highway').querySelector('progress').value = data.s / (data.s + left || 1);
    $('cruise').textContent = data.cruise ? 'Cruise on' : 'Cruise off';
    $('cruise').setAttribute('aria-pressed', String(data.cruise));
    if (!ready && !failed) {
      $('status').hidden = false;
      const label = data.waiting ? 'Stay on the highway · ' + to.name : 'Loading ' + to.name;
      const message = label + (status.progress ? ' · ' + status.progress + '%' : '…');
      if ($('status').textContent !== message) $('status').textContent = message;
    }
    if (data.finished) enter();
  }

  const keys = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', Space: 'brake' };
  function press(key, down) {
    if (signal.aborted) return;
    input[key] = down;
    document.querySelector('[data-key="' + key + '"]').classList.toggle('down', down);
    post('input', input);
  }
  for (const event of ['keydown', 'keyup']) window.addEventListener(event, e => {
    if (e.target.closest?.('button,a') && e.code === 'Space') return;
    if (!e.repeat && e.type === 'keydown' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.code === 'KeyC') post('cruise');
      if (e.code === 'KeyE' && ready && !$('exit').hidden) $('exit').click();
    }
    const key = keys[e.code];
    if (key) { e.preventDefault(); if (!e.repeat) press(key, e.type === 'keydown'); }
  }, { signal });
  for (const button of document.querySelectorAll('[data-key]')) {
    button.onpointerdown = e => { button.setPointerCapture(e.pointerId); press(button.dataset.key, true); };
    button.onlostpointercapture = () => press(button.dataset.key, false);
    button.oncontextmenu = e => e.preventDefault();
  }
  $('cruise').onclick = () => post('cruise');
  $('exit').onclick = () => { post('exit'); $('exit').hidden = true; };
  window.addEventListener('blur', () => { for (const k of Object.keys(input)) press(k, false); }, { signal });
  window.addEventListener('resize', () => post('resize', width()), { signal });
  document.addEventListener('visibilitychange', () => post('pause', document.hidden), { signal });

  const options = () => ({ trip, car, size: width(), startHour: leaving?.hour, endHour: drive?.hour, profile: params.has('profile') });
  let retried = false;
  async function fallback(error, resume) {
    const failed = () => showFailure('Highway graphics are unavailable.', () => location.reload());
    if (retried) { failed(); return; }
    if (error) {
      retried = true;
      console.warn('Using a new canvas for the highway.', error);
    }
    if (worker || local) {
      worker?.terminate(); worker = null;
      local?.dispose(); local = null;
      const next = canvas.cloneNode();
      canvas.replaceWith(next); canvas = next;
    }
    try {
      const { start } = await import('./road.js');
      if (ending || signal.aborted) return;
      local = start(canvas, { ...options(), resume }, message);
      post('input', input);
      if (ready && !resume?.ready) post('ready');
      if (!ready && resume?.ready) post('unavailable');
    } catch { failed(); }
  }
  try {
    if (!canvas.transferControlToOffscreen || !window.Worker) { fallback(); return; }
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => message(e.data);
    worker.onerror = e => { e.preventDefault(); fallback(e.message); };
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ type: 'start', canvas: offscreen, data: options() }, [offscreen]);
  } catch (e) { fallback(e); }
}
