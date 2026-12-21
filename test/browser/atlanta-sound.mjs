// Render the actual player cars and six-speed gearboxes through the city mixer,
// offline in Chrome. --out=dir also saves a stereo WAV for each car.
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startVite, launchChrome, loadSample, resolvePage, parseArgs, watchErrors, repoRoot } from './playwright.config.mjs';

const args = parseArgs(), vite = await startVite(), browser = await launchChrome();
const base = '/@fs' + repoRoot.replace(/\/$/, '');
try {
  const page = await browser.newPage(), errors = watchErrors(page);
  const session = await loadSample(page, vite.base + await resolvePage(vite, 'sound-check'), errors);
  assert.equal(session.status, 'ready');
  if (args.out) mkdirSync(args.out, { recursive: true });
  for (const id of ['pickup-crew', 'v8-coupe', 'saloon', 'crossover']) {
    const { report, peak, shifts, wav, levels, dc } = await page.evaluate(render, { base, id, save: !!args.out, original: !!args.original });
    console.log(id, 'peak', peak.toFixed(3), 'dc', dc.toExponential(1), 'upshifts', shifts, 'dBFS', levels.join(' '), report);
    if (wav) writeFileSync(args.out + '/' + id + '.wav', Buffer.from(wav, 'base64'));
    assert.equal(report.length, 0, id);
    assert.ok(shifts >= 2 && Math.max(...levels.slice(2,14)) > levels[1] + 4, 'acceleration is audible');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close(); await vite.close();
}

async function render({ base, id, save, original }) {
  const { EngineAudio, audioSelfTest, encodeWav } = await import(base + '/src/audio/index.js');
  const { Gearbox } = await import(base + '/src/physics/index.js');
  const { cityFleet } = await import(base + '/samples/shared/fleet.js');
  const { atlantaEngine } = await import(base + '/samples/atlanta-drive/engines.js');
  const { driveSound } = await import(base + '/samples/shared/city-game.js');
  const car = cityFleet('atlanta-drive').cars.find(c => c.id === id);
  let shifts = 0;
  const result = await audioSelfTest({ seconds: 10, sampleRate: 48000, build(bus) {
    const vc = { position: { x: 0, z: 0 }, wheelSlip: 0, speed: 0, wheelSpeed: 0, grounded: true };
    const game = { world: { surfaceAt: () => ({ tag: 'asphalt' }) } };
    const road = driveSound(game, { bus, surfaces: !original });
    const gb = new Gearbox(car.gearbox);
    const engine = new EngineAudio({ bus, ...(original ? car.engine : atlantaEngine(car)),
      idle: gb.o.idle, redline: gb.o.redline });
    return (t, dt) => {
      // Idle, launch, two or more shifts, throttle lift and braking to rest.
      const throttle = t >= 1 && t < 6.8 ? 1 : 0;
      vc.speed = vc.wheelSpeed = Math.max(0, Math.min(36, (t - 1) * 6.4, (9.8 - t) * 12));
      engine.update(dt, gb.update(dt, vc, throttle));
      if (gb.shifted > 0) shifts++;
      road.update(dt, { vc });
    };
  } });
  let wav;
  if (save) {
    let binary = '';
    const bytes = new Uint8Array(encodeWav(result.samples, result.sampleRate));
    for (let i=0; i<bytes.length; i+=16384) binary += String.fromCharCode(...bytes.subarray(i, i+16384));
    wav = btoa(binary);
  }
  return { report: result.failures, peak: result.peak, shifts, wav, levels: result.loudness, dc: result.dc };
}
