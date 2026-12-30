import { journey } from './drive.js';
import { view } from './view.js';

export function start(canvas, options, report) {
  const { state, ready, unavailable, skip, step } = journey(options.trip, options.resume);
  const scene = view(canvas, options);
  let input = {}, paused = false, frame, previous, lastReport = -Infinity;
  let size = options.size, slow = 0, reduced = false, drawCalls = 0, triangles = 0;
  let frames = 0, seconds = 0, fps;
  const resize = () => scene.resize({ ...size, reduced });
  const lost = () => {
    cancelAnimationFrame(frame);
    report({ lost: state });
  };
  canvas.addEventListener('webglcontextlost', lost, { once: true });
  function animate(now) {
    if (paused) { previous = undefined; frame = requestAnimationFrame(animate); return; }
    const elapsed = previous === undefined ? 0 : (now - previous) * .001;
    // Rendering the road at 30 Hz leaves GPU time for destination warm-up.
    if ((previous === undefined || elapsed >= .031) && !scene.pending()) {
      previous = now;
      // Reduce fill only if the two renderers compete for sustained
      // periods. Return to full resolution once the new city is idle.
      slow = Math.max(0, Math.min(12, slow + (elapsed > .061 ? 1 : -.2)));
      if (!reduced && slow >= 12 || reduced && slow === 0) {
        reduced = !reduced;
        resize();
      }
      step(elapsed, input);
      const info = scene.render(state);
      // Match the cities' optional frame counter. Count renders over
      // real elapsed time, before any clamping for the car simulation.
      if (options.profile && elapsed > 0) {
        frames++;
        seconds += elapsed;
        if (seconds >= 1) { fps = frames / seconds; frames = seconds = 0; }
      }
      drawCalls = Math.max(drawCalls, info.calls);
      triangles = Math.max(triangles, info.triangles);
      if (now - lastReport > 95 || state.finished) {
        const { s, x, speed, exit, waiting, finished, cruise } = state;
        report({ s, x, speed, exit, waiting, finished, cruise, elapsed: state.elapsed, fps, drawCalls, triangles, threaded: typeof document === 'undefined' });
        lastReport = now;
      }
    }
    if (!state.finished) frame = requestAnimationFrame(animate);
  }
  frame = requestAnimationFrame(animate);
  return {
    receive(type, data) {
      if (type === 'ready') ready();
      if (type === 'unavailable') {
        const stopped = state.finished;
        unavailable();
        if (stopped) { previous = undefined; frame = requestAnimationFrame(animate); }
      }
      if (type === 'exit') skip();
      if (type === 'resize') { size = data; resize(); }
      if (type === 'pause') { paused = data; previous = undefined; frames = seconds = 0; }
      if (type === 'input') input = data;
      if (type === 'cruise') state.cruise = !state.cruise;
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      cancelAnimationFrame(frame);
      scene.dispose();
    },
  };
}
