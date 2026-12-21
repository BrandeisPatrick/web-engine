// Flicker with the camera moving (investigation script). Per path: the live pass renders N frames along a camera path
// as in play (TAA jittered and accumulating, the world stepped with traffic / streaming held, exposure fixed); the
// reference pass renders the same path again with the same world steps, but every frame is a converged TAA image of
// that camera held still (history reset, K jittered frames: an anti-aliased ground truth of that frame). The error
// e = live - ref carries no ordinary motion (both move alike) and TAA's lag is a slowly varying error, so the second
// difference of e and its one-frame flashes are the flashing a player sees that a well-filtered frame does not have.
//   node test/browser/flicker-move.mjs [--page=nyc-night] [--t=noon] [--quality=desktop] [--paths=drive,turn]
//     [--frames=48] [--k=32] [--scale=1] [--step=0.87] [--raw] [--win=0] [--holdgrade] [--set=postfx.bloom:false,...]
//     [--query=nobuildingkit&...] [--pose=name] [--out=dir]
// --raw: no reference (mobile tier, no TAA): the second difference of the live frames themselves (motion included).
// --step=s: renderScale steps from --scale to s halfway along the path (adaptive resolution).
// --pose: start every path from this bench pose instead of its own (Atlanta's `skyline`: the drive on the freeway).
import fs from 'node:fs';
import path from 'node:path';
import { startVite, resolvePage, launchChrome, watchErrors, loadSample, parseArgs, formatTable } from './playwright.config.mjs';

const args = parseArgs();
const PAGE = args.page || 'nyc-night', SIZE = { w: 1280, h: 720 };
const POSE = { 'nyc-night': { drive: 'avenue', turn: 'square', far: 'avenue', still: 'avenue' }, 'miami-drive': { drive: 'strip', turn: 'strip', far: 'chase', still: 'strip' }, 'atlanta-drive': { drive: 'downtown', turn: 'merge', far: 'skyline', still: 'downtown' } }[PAGE];
const opt = {
  paths: (args.paths || 'drive,turn').split(','), frames: +(args.frames || 48), k: +(args.k || 32), raw: !!args.raw,
  holdGrade: !!args.holdgrade, near: args.near ? +args.near : 0, crop: args.crop ? args.crop.split(',').map(Number) : null, win: args.win !== undefined ? +args.win : null, set: args.set ? args.set.split(',').map((kv) => kv.split(':')) : [],
  scale: +(args.scale || 1), step: args.step ? +args.step : null, heat: !!args.out, page: PAGE,
};
const out = args.out ? path.resolve(args.out) : null;
if (out) fs.mkdirSync(out, { recursive: true });
const q = `quality=${args.quality || 'desktop'}&bench=1&size=${SIZE.w}x${SIZE.h}${args.t ? `&t=${args.t}` : ''}${args.query ? `&${args.query}` : ''}`;
const vite = await startVite();
const browser = await launchChrome();
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: SIZE.w, height: SIZE.h } });
  const errors = watchErrors(page);
  const session = await loadSample(page, `${vite.base}${await resolvePage(vite, PAGE)}?${q}`, errors);
  if (session.status !== 'ready') throw new Error(`${PAGE} not ready: ${session.note}`);
  const rows = [];
  for (const name of opt.paths) {
    const r = await page.evaluate(async ({ name, pose, o }) => {
      const h = window.__sample, E = h.engine, G = window.__nyc || window.__miami || window.__atlanta, P = G.postfx, W0 = G.world, gl = E.renderer.getContext();
      const cam = E.camera, THREE = G.THREE || { Vector3: cam.position.constructor, Quaternion: cam.quaternion.constructor };
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, n = W * H, buf = new Uint8Array(n * 4);
      if (o.win !== null) W0.mat.facade.userData.uniforms.uWinGain.value = o.win; // attribution: lit windows off
      for (const [k, v] of o.set) h.set(k, v === 'false' ? false : v === 'true' ? true : v);
      if (o.near) { cam.near = o.near; cam.updateProjectionMatrix(); } // attribution: depth precision
      P.set('renderScale', o.scale);
      h.pose(pose); await h.settle();
      const p0 = cam.position.clone(), q0 = cam.quaternion.clone();
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q0); fwd.y = 0; fwd.normalize();
      const up = new THREE.Vector3(0, 1, 0), qy = new THREE.Quaternion();
      const dt = 1 / 60;
      const place = (i) => { // drive: 20 m/s along the view; turn: 30 deg/s yaw in place; far: 8 m/s
        cam.position.copy(p0); cam.quaternion.copy(q0);
        if (name === 'drive') cam.position.addScaledVector(fwd, 20 * dt * i);
        else if (name === 'far') cam.position.addScaledVector(fwd, 8 * dt * i);
        else if (name === 'turn') cam.quaternion.premultiply(qy.setFromAxisAngle(up, (30 * Math.PI / 180) * dt * i));
        cam.updateMatrixWorld();
      };
      const step = () => { // world past its throttles as in play (culling, LODs, lights, the facade lamp list), traffic / boats / streaming held
        const T = W0.traffic, tu = T && T.update, St = W0.streamer, B = W0.waterfront && W0.waterfront.boats, bu = B && B.update;
        if (T) T.update = () => {}; if (B) B.update = () => {}; W0.streamer = null;
        W0.update(dt, cam.position);
        W0.streamer = St; if (T) T.update = tu; if (B) B.update = bu;
        if (T && T.refreshHD) T.refreshHD(cam.position); // the detailed-car rings follow the camera as in play (else a parked car is drawn by both rings)
        if (G.facadeGrade && !o.holdGrade) G.facadeGrade.update(cam);
        if (G.air) G.air.update(cam);
      };
      const read = (dst) => {
        if (P.uniforms && P.uniforms.uGrain) P.uniforms.uGrain.value = 0;
        E.renderFn(E.scene, cam, dt);
        E.renderer.setRenderTarget(null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        for (let p = 0, q = 0; p < n; p++, q += 4) dst[p] = 0.2126 * buf[q] + 0.7152 * buf[q + 1] + 0.0722 * buf[q + 2];
      };
      const N = o.frames, live = Array.from({ length: N }, () => new Float32Array(n));
      const crops = { live: [], ref: [] }, C = o.crop, near = (i) => C && Math.abs(i - (N >> 1)) <= 3;
      const grab = (into) => { // the crop's colour, top-down (diagnosis: the frames round the middle of the path)
        const [cx, cy, cw, ch] = C, a = new Uint8ClampedArray(cw * ch * 4);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const s = ((H - 1 - (cy + y)) * W + cx + x) * 4, d = (y * cw + x) * 4; a[d] = buf[s]; a[d + 1] = buf[s + 1]; a[d + 2] = buf[s + 2]; a[d + 3] = 255; }
        into.push(a);
      };
      // live pass (live.begin sets the world clock to the time the pose showed: the reference restarts from there, so
      // both passes see the same wind and water at every frame)
      if (h.live && h.live.begin) h.live.begin(h);
      const t0 = W0.time;
      P.autoExposure = false;
      for (let i = 0; i < N; i++) {
        if (o.step && i === N >> 1) P.set('renderScale', o.step);
        place(i); step(); read(live[i]);
        if (near(i)) grab(crops.live);
      }
      if (h.live && h.live.end) h.live.end(h);
      // reference pass: the same path and world steps, each frame converged with the camera held
      const ref = o.raw ? null : Array.from({ length: 3 }, () => new Float32Array(n));
      P.set('renderScale', o.scale);
      h.pose(pose); await h.settle();
      W0.time = t0;
      let sumE = 0, sumL = 0, sumR = 0, sumX = 0, flE = 0, flL = 0, cnt = 0, sumXw = 0, flEw = 0, cntW = 0;
      const WG = W0.mat.facade.userData.uniforms.uWinGain, wg = WG.value, mask = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)], tmpL = new Float32Array(n);
      const acc = new Float32Array(n), e3 = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
      for (let i = 0; i < N; i++) {
        place(i);
        if (!o.raw) {
          step();
          h.converge.begin(h); P.autoExposure = false;
          for (let k = 0; k < o.k - 1; k++) { E.renderFn(E.scene, cam, 0); }
          read(ref[i % 3]);
          if (near(i)) grab(crops.ref);
          // the lit windows' pixels: where the converged frame changes with the windows' light off
          WG.value = 0; h.converge.begin(h); P.autoExposure = false;
          for (let k = 0; k < 7; k++) E.renderFn(E.scene, cam, 0);
          read(tmpL); WG.value = wg;
          { const m = mask[i % 3], R = ref[i % 3]; for (let p = 0; p < n; p++) m[p] = Math.abs(R[p] - tmpL[p]) > 4 ? 1 : 0; }
          const e = e3[i % 3], L = live[i], R = ref[i % 3];
          for (let p = 0; p < n; p++) e[p] = L[p] - R[p];
        } else e3[i % 3].set(live[i]);
        if (i < 2) continue;
        const a = e3[(i - 2) % 3], b = e3[(i - 1) % 3], c = e3[i % 3];
        const La = live[i - 2], Lb = live[i - 1], Lc = live[i];
        const Ra = ref && ref[(i - 2) % 3], Rb = ref && ref[(i - 1) % 3], Rc = ref && ref[i % 3];
        for (let p = 0; p < n; p++) {
          const d = Math.abs(b[p] - 0.5 * (a[p] + c[p]));
          sumE += d;
          const dl = Math.abs(Lb[p] - 0.5 * (La[p] + Lc[p])), ul = Lb[p] - La[p], vl = Lc[p] - Lb[p];
          sumL += dl;
          const fl = ul * vl < 0 && Math.min(Math.abs(ul), Math.abs(vl)) >= 6;
          if (fl) flL++;
          // excess: the live second difference beyond the reference's at that pixel (motion the ground truth also has
          // cancels; TAA's motion blur only lowers the live one); a flash counts when the reference has none there
          const dr = ref ? Math.abs(Rb[p] - 0.5 * (Ra[p] + Rc[p])) : 0, x = Math.max(0, dl - dr);
          sumR += dr; sumX += x; acc[p] += x;
          if (fl && dr < 3) flE++;
          if (ref && mask[(i - 1) % 3][p]) { sumXw += x; cntW++; if (fl && dr < 3) flEw++; }
        }
        cnt++;
      }
      let url = null;
      if (o.heat) {
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const g = cv.getContext('2d'), im = g.createImageData(W, H), last = live[N >> 1];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const oo = (y * W + x) * 4, p = (H - 1 - y) * W + x, t = Math.min(1, acc[p] / cnt / 6), kk = Math.min(1, t * 1.5), gr = last[p] * 0.35;
          im.data[oo] = gr * (1 - kk) + 255 * Math.min(1, t * 3) * kk;
          im.data[oo + 1] = gr * (1 - kk) + 255 * Math.min(1, Math.max(0, t * 3 - 1)) * kk;
          im.data[oo + 2] = gr * (1 - kk) + 255 * Math.min(1, Math.max(0, t * 3 - 2)) * kk;
          im.data[oo + 3] = 255;
        }
        g.putImageData(im, 0, 0); url = cv.toDataURL('image/png');
      }
      let strip = null;
      if (C && crops.ref.length) { // live frames on top, the converged reference below, 3x
        const [, , cw, ch] = C, k = crops.live.length, cv = document.createElement('canvas'); cv.width = cw * k * 3; cv.height = ch * 6;
        const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
        const tmp = document.createElement('canvas'); tmp.width = cw; tmp.height = ch; const tg = tmp.getContext('2d');
        crops.live.forEach((a, j) => { tg.putImageData(new ImageData(a, cw, ch), 0, 0); g.drawImage(tmp, j * cw * 3, 0, cw * 3, ch * 3); });
        crops.ref.forEach((a, j) => { tg.putImageData(new ImageData(a, cw, ch), 0, 0); g.drawImage(tmp, j * cw * 3, ch * 3, cw * 3, ch * 3); });
        strip = cv.toDataURL('image/png');
      }
      P.set('renderScale', 1);
      const s = cnt * n;
      return { path: name, pose, d2e: sumE / s, d2x: sumX / s, flE: 1e4 * flE / s, d2live: sumL / s, flLive: 1e4 * flL / s, d2ref: sumR / s, d2xw: sumXw / Math.max(1, cntW), flEw: 1e4 * flEw / Math.max(1, cntW), winShare: cntW / s, url, strip };
    }, { name, pose: args.pose || POSE[name], o: opt });
    if (out && r.url) fs.writeFileSync(path.join(out, `move-${PAGE}${args.t ? `-${args.t}` : ''}-${name}${opt.step ? `-step${opt.step}` : ''}${opt.raw ? '-raw' : ''}${args.tag ? `-${args.tag}` : ''}.png`), Buffer.from(r.url.slice(r.url.indexOf(',') + 1), 'base64'));
    if (out && r.strip) fs.writeFileSync(path.join(out, `strip-${PAGE}-${name}${args.tag ? `-${args.tag}` : ''}.png`), Buffer.from(r.strip.slice(r.strip.indexOf(',') + 1), 'base64'));
    rows.push({ page: PAGE + (args.t ? `/${args.t}` : ''), path: r.path, pose: r.pose, 'd2 excess': r.d2x.toFixed(3), 'windows: d2 excess': r.d2xw.toFixed(3), 'windows: flashes': r.flEw.toFixed(1), 'windows: % px': (100 * r.winShare).toFixed(1), 'flashes not in ref': r.flE.toFixed(1), 'd2 err': r.d2e.toFixed(3), 'd2 live': r.d2live.toFixed(3), 'flashes live': r.flLive.toFixed(1), 'd2 ref': r.d2ref.toFixed(3) });
  }
  console.log(formatTable(rows));
  for (const e of errors) { console.log(e); failed++; }
} catch (e) {
  console.error(e); failed++;
} finally {
  await browser.close(); await vite.close();
}
process.exit(failed ? 1 : 0);
