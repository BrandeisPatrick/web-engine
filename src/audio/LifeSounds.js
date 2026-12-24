// The street life's sounds (world/StreetLife.js), specs for a SoundBank like the kit's own presets (presets.js), rendered
// in plain JavaScript:
//   for (const [name, spec] of Object.entries(LIFE_SOUNDS)) sfx.define(name, spec);
//   life.siren, life.siren2   a wail and a yelp (loops)      life.diesel   a machine's engine turning over (loop)
//   life.hammer  a jackhammer (loop)     life.crowd  voices, no words (loop)      life.band  a small band's groove (loop)
//   life.water   a hydrant's jet (loop)  life.heli   a helicopter (loop)          life.flap  pigeons going up      life.boom  a firework
import { noise, biquad, envelope, mix, glide } from './dsp.js';

const TAU = Math.PI * 2, buf = (c) => new Float32Array(c.n);
const loop = (seconds, refDistance, centroid, render, o = {}) => ({ kind: 'loop', seconds, bus: 'effects', peak: 0.5, refDistance, centroid, render, ...o });
/** A tone with odd harmonics whose pitch runs over the loop: f(t in 0..1) Hz. */
function sweep(c, f, tone = [[1, 1], [2, 0.5], [3, 0.34], [4, 0.12], [5, 0.1]]) {
  const x = buf(c); let p = 0;
  for (let i = 0; i < c.n; i++) { p += f(i / c.n) / c.sr; for (const [k, a] of tone) x[i] += a * Math.sin(TAU * k * p); }
  return x;
}

/** @type {Record<string, import('./presets.js').SoundPreset>} */
export const LIFE_SOUNDS = {
  'life.siren': loop(5, 14, [400, 2600], (c) => biquad(sweep(c, (t) => 620 + 760 * (0.5 - 0.5 * Math.cos(TAU * t)) ** 0.8), c.sr, { type: 'bandpass', freq: 1300, Q: 0.6 }), { rolloff: 1.1 }),
  'life.siren2': loop(3.2, 14, [400, 2800], (c) => biquad(sweep(c, (t) => { const u = (t * 8) % 1; return 640 + 820 * (u < 0.7 ? u / 0.7 : (1 - u) / 0.3); }), c.sr, { type: 'bandpass', freq: 1400, Q: 0.6 }), { rolloff: 1.1 }),
  'life.diesel': loop(4, 6, [60, 1900], (c) => {
    const x = biquad(noise(c.n, c.rand, 'brown'), c.sr, { type: 'lowpass', freq: 420, Q: 0.6 }), k = 26; // 26 firings a second, whole cycles
    for (let i = 0; i < c.n; i++) { const t = i / c.sr, u = (t * k) % 1; x[i] = x[i] * (0.4 + 1.5 * Math.exp(-u * 7)) + 0.35 * Math.sin(TAU * k * t) * Math.exp(-u * 2) + 0.12 * Math.sin(TAU * 2 * k * t); }
    return x;
  }),
  'life.hammer': loop(3, 7, [300, 5600], (c) => {
    const x = buf(c), n = biquad(noise(c.n, c.rand), c.sr, { type: 'bandpass', freq: 1500, Q: 0.7 });
    for (let i = 0; i < c.n; i++) { const t = i / c.sr, u = (t * 18) % 1, on = t < 2.1 ? 1 : 0.02; x[i] = on * Math.exp(-u * 9) * (n[i] * 1.6 + 0.5 * Math.sin(TAU * 95 * t)); }
    return x;
  }),
  'life.crowd': loop(8, 5, [250, 1900], (c) => { // syllables of filtered noise and hum, many at once
    const x = buf(c), v = c.n / c.sr;
    for (let k = 0; k < 90; k++) {
      const len = Math.round(c.sr * (0.09 + 0.16 * c.rand())), at = Math.floor(c.rand() * (v * c.sr - len)), f = 110 + 160 * c.rand(), a = 0.4 + 0.6 * c.rand(), F = 450 + 900 * c.rand();
      for (let i = 0; i < len; i++) { const t = i / c.sr, e = Math.sin((Math.PI * i) / len) ** 2; let s = 0; for (let h = 1; h < 9; h++) s += Math.sin(TAU * f * h * t * (1 + 0.04 * Math.sin(TAU * 3 * t))) / (1 + ((f * h - F) / 260) ** 2); x[at + i] += a * e * s * 0.3; }
    }
    return mix(x, biquad(noise(c.n, c.rand, 'pink'), c.sr, { type: 'bandpass', freq: 700, Q: 0.7 }), 0.35);
  }, { loopFade: 0.6 }),
  'life.band': loop(8, 9, [80, 2400], (c) => { // four bars at 120: bass, drums, chords
    const x = buf(c), beat = 0.5, bass = [55, 55, 65.4, 73.4, 49, 49, 55, 61.7], chords = [[220, 277.2, 329.6], [196, 246.9, 293.7]];
    const tone = (t0, f, d, a, tau) => { const i0 = Math.round(t0 * c.sr), n = Math.min(c.n - i0, Math.round(d * c.sr)); for (let i = 0; i < n; i++) { const t = i / c.sr; x[i0 + i] += a * Math.exp(-t / tau) * Math.min(1, t * 200) * (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * 2 * f * t) + 0.18 * Math.sin(TAU * 3 * f * t)); } };
    const hit = (t0, d, a, f, Q) => { const n = Math.round(d * c.sr), h = biquad(noise(n, c.rand), c.sr, { type: 'bandpass', freq: f, Q }), i0 = Math.round(t0 * c.sr); envelope(h, c.sr, { attack: 0.001, decay: d / 4 }); for (let i = 0; i < n && i0 + i < c.n; i++) x[i0 + i] += a * h[i]; };
    for (let b = 0; b < 16; b++) {
      const t = b * beat;
      tone(t, bass[(b >> 1) % 8], 0.4, 0.5, 0.18); tone(t + 0.375, bass[(b >> 1) % 8] * 1.5, 0.12, 0.3, 0.08);
      if (b % 2 === 0) tone(t, 52, 0.25, 0.9, 0.06); else hit(t, 0.18, 1.1, 1800, 0.6);
      hit(t, 0.05, 0.3, 7000, 1); hit(t + 0.25, 0.05, 0.22, 7000, 1);
      for (const f of chords[(b >> 2) % 2]) tone(t + 0.25, f, 0.22, 0.16, 0.12);
    }
    return biquad(x, c.sr, { type: 'lowpass', freq: 3800, Q: 0.6 });
  }, { loopFade: 0 }),
  'life.water': loop(3, 4, [900, 7800], (c) => mix(biquad(noise(c.n, c.rand), c.sr, { type: 'bandpass', freq: 3000, Q: 0.5 }), biquad(noise(c.n, c.rand, 'pink'), c.sr, { type: 'lowpass', freq: 700 }), 0.5)),
  'life.heli': loop(3, 45, [50, 1900], (c) => {
    const x = biquad(noise(c.n, c.rand, 'pink'), c.sr, { type: 'lowpass', freq: 1500, Q: 0.6 });
    for (let i = 0; i < c.n; i++) { const t = i / c.sr, u = (t * 13) % 1; x[i] = x[i] * (0.25 + 1.3 * Math.exp(-u * 6)) + 0.5 * Math.exp(-u * 9) * Math.sin(TAU * 62 * u / 13) + 0.03 * Math.sin(TAU * 930 * t); }
    return x;
  }),
  'life.flap': { kind: 'shot', seconds: 1.3, variants: 2, bus: 'effects', peak: 0.4, centroid: [300, 5000], refDistance: 4, render(c) { const x = biquad(noise(c.n, c.rand, 'pink'), c.sr, { type: 'bandpass', freq: 1500, Q: 0.6 }); for (let i = 0; i < c.n; i++) { const t = i / c.sr; x[i] *= Math.max(0, Math.sin(TAU * 11 * t)) ** 2 * Math.min(1, t * 9) * Math.exp(-t * 2.4) + 0.6 * Math.max(0, Math.sin(TAU * 9.3 * t + 1)) ** 2 * Math.exp(-t * 3); } return x; } },
  'life.boom': { kind: 'shot', seconds: 2.2, variants: 2, bus: 'effects', peak: 0.6, centroid: [40, 2500], refDistance: 60, render(c) { const x = buf(c); glide(x, c.sr, { f0: 90, f1: 38, tau: 0.12, amp: 1, decay: 0.35, attack: 0.002 }); const n = biquad(noise(c.n, c.rand, 'brown'), c.sr, { type: 'lowpass', freq: 900 }); envelope(n, c.sr, { attack: 0.002, decay: 0.4 }); mix(x, n, 1.4); const k = biquad(noise(c.n, c.rand), c.sr, { type: 'highpass', freq: 3000 }); for (let i = 0; i < c.n; i++) { const t = i / c.sr; x[i] += (c.rand() < 0.004 ? 1 : 0.04) * k[i] * 0.5 * Math.exp(-t * 2) * Math.min(1, t * 3); } return x; } },
};
