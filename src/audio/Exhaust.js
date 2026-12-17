// Additional pipe and induction voices for cars with a specified exhaust profile.
// These voices share the crank and its speed fluctuations with EngineAudio.
// Cylinder groups are audible at slightly different times in the two outlets.
import { chain, makeGain, makeFilter, loopSource, playNoiseBurst, playTone } from './Synth.js';
import { rng } from './dsp.js';

const PROFILES = {
  truck:   { pipe: 96,  body: 245, air: 620,  cut: 2350, bass: 0.96, bark: 0.67, turbo: false, delay: 0.0051 },
  sport:   { pipe: 128, body: 385, air: 825,  cut: 4050, bass: 0.78, bark: 1.1,  turbo: false, delay: 0.0033 },
  touring: { pipe: 143, body: 350, air: 935,  cut: 3080, bass: 0.68, bark: 0.88, turbo: true,  delay: 0.0040 },
  compact: { pipe: 171, body: 475, air: 1080, cut: 3250, bass: 0.60, bark: 0.92, turbo: true,  delay: 0.0037 },
};

// Cross-plane V8 sequence, by bank. For an inline engine use two groups of
// alternating ports and a smaller difference in the strength at each outlet.
const bank = [1, -1, -1, 1, -1, 1, 1, -1];

// Store a few dozen different four-stroke cycles, rather than repeating a
// single exhaust pulse forever. Playback rate follows the crank. The outlet
// filters and reflections remain at fixed acoustic frequencies.
const REFERENCE = 2000;
function combustion(ctx, side, weights, seed) {
  const cylinders = weights.length, vee = cylinders === 8;
  const cycles = 43, samples = Math.round(ctx.sampleRate * 120 / REFERENCE);
  const interval = samples / cylinders, total = cycles * samples;
  const buffer = ctx.createBuffer(1, total, ctx.sampleRate);
  const signal = buffer.getChannelData(0);
  const random = rng(seed * 197 + 227 + side);
  const header = weights.map(() => (random() - 0.5) * (vee ? 0.29 : 0.14));
  let noise = 0;
  for (let j = 0; j < cycles * cylinders; j++) {
    const i = j % cylinders;
    const same = (vee ? bank[i] : (i % 2 ? 1 : -1)) === side;
    const delay = header[i] + (side === 1 ? vee ? 0.34 : 0.16 : 0) + (random() - 0.5) * 0.21;
    const gain = weights[i] * (same ? 1 : vee ? 0.1 : 0.34) * (0.68 + 0.64 * random());
    const start = Math.round((j + delay) * interval);
    const width = interval * (0.75 + random() * 0.37);
    for (let k = 0; k < 4.5 * width; k++) {
      const t = k / width;
      // Pressure front, reflected rarefaction, turbulence in the exhaust gas.
      const attack = Math.min(1, 18 * t);
      const pulse = (1 - 2.72 * t) * Math.exp(-2.75 * t);
      noise = 0.86 * noise + 0.14 * (random() * 2 - 1);
      const tail = (0.29 * Math.sin(3.5 * t) + noise * 0.67) * Math.exp(-1.4 * t);
      signal[(start + k + total) % total] += gain * attack * (pulse + tail);
    }
  }
  return buffer;
}

export function exhaust(ctx, key, nodes, cylinders, weights, idle, seed, white) {
  const spec = PROFILES[key];
  if (!spec) return null;
  const { out, jitDepth, hp, on, intake, res1, res2 } = nodes;
  const vee = cylinders === 8;
  const pipes = [];
  res1.frequency.value = spec.pipe;
  res2.frequency.value = spec.body;
  res1.gain.value = 3;
  res2.gain.value = 2;
  const body = makeGain(ctx, 0), induction = makeGain(ctx, 0);
  const horn = makeFilter(ctx, { type: 'bandpass', frequency: spec.air, Q: 1.65 });
  chain(on, horn, induction, hp);
  // A first reflection and the direct path. The delay is in seconds (pipe
  // length), independent of RPM. No feedback or scheduled long-lived echoes.
  for (const side of [-1, 1]) {
    const pulse = loopSource(ctx, combustion(ctx, side, weights, seed), idle / REFERENCE);
    pipes.push(pulse);
    jitDepth.connect(pulse.detune);
    const lag = ctx.createDelay(0.05);
    lag.delayTime.value = spec.delay * (side < 0 ? 0.85 : 1.17);
    const pan = ctx.createStereoPanner();
    pan.pan.value = side * (vee ? 0.31 : 0.2);
    const low = makeFilter(ctx, { type: 'lowpass', frequency: spec.body * 3.15, Q: 0.35 });
    chain(pulse, low, pan, body);
    chain(low, lag, makeGain(ctx, -0.32), pan);
  }
  chain(body, makeFilter(ctx, { type: 'peaking', frequency: spec.pipe * 1.25, gain: 4.2, Q: 1.2 }), hp);
  const air = makeFilter(ctx, { type: 'bandpass', frequency: 1500, Q: 0.58 });
  const rush = makeGain(ctx, 0);
  chain(intake, air, rush, out);

  let boost = 0, previous = 0;
  return {
    spec,
    update(dt, state, f, rev, load) {
      const now = ctx.currentTime;
      const set = (param, v, tc) => param.setTargetAtTime(v, now, tc);
      const demand = load * (0.27 + rev * 0.73);
      const cut = state.cut || 0;
      for (const pipe of pipes) set(pipe.playbackRate, f * 120 / REFERENCE, 0.012);
      set(body.gain, spec.bass * (0.83 + 0.69 * load + 0.21 * rev) * (1 - 0.28 * cut), 0.027);
      set(horn.frequency, spec.air * (0.43 + rev * 1.05 + load * 0.27), 0.041);
      set(induction.gain, spec.bark * (0.04 + 0.63 * demand), 0.031);
      boost += (demand - boost) * (1 - Math.exp(-dt / (demand > boost ? 0.32 : 0.13)));
      set(air.frequency, spec.air * (0.63 + 1.25 * rev), 0.06);
      set(rush.gain, (spec.turbo ? 1.18 : 0.81) * boost, 0.05);
      if (state.shifted > 0 && previous > 0.48) {
        // Gear engagement follows the start of a cut. Use a short low
        // damped knock instead of the same exhaust crack at every shift.
        const when = now + 0.058;
        playTone(ctx, out, { pitch: [[0, 109], [0.06, 56]], attack: 0.009, decay: 0.11, peak: 0.18 * previous, when });
        playNoiseBurst(ctx, out, white, { peak: 0.43 * previous, attack: 0.007, decay: 0.1,
          filter: { type: 'bandpass', frequency: 302, Q: 0.7 }, when });
      }
      if (spec.turbo && previous > 0.5 && load < 0.1 && !cut && boost > 0.26) {
        playNoiseBurst(ctx, out, white, { peak: 0.53 * boost, attack: 0.028, decay: 0.38,
          filter: { type: 'bandpass', frequency: 2080, Q: 0.79 } });
      }
      previous = load;
    },
    stop() { for (const pipe of pipes) pipe.stop(); },
  };
}
