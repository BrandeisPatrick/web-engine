import { tierSettings } from '@vibe/engine/core';

// An iPad in desktop browsing mode identifies as a Mac. Keep real Macs on
// their normal profile. The boot check also covers a process killed without
// firing webglcontextlost, including one with a saved high quality setting.
export function atlantaQuality(q, overrides, { userAgent, maxTouchPoints, coarse, continuing = false }) {
  const macWebKit = /Macintosh/i.test(userAgent) && !/(?:Chrome|Chromium|Firefox|Edg)\//i.test(userAgent);
  const apple = /iPhone|iPod|iPad/i.test(userAgent) || (macWebKit && (maxTouchPoints > 1 || coarse));
  const retry = q.crashed || q.contextLosses > 0;
  if ((retry || continuing) && q.recommended === 'mobile' && q.tier !== 'mobile') {
    q.tier = 'mobile';
    q.settings = tierSettings('mobile', overrides.mobile);
    q.lighter = true;
  }
  if (q.tier !== 'mobile' || (q.recommended !== 'mobile' && !retry)) return;
  const s = q.settings;
  const regional = apple || retry || continuing;
  s.engine.maxPixelRatio = 1;
  Object.assign(s.atl, { compact: true, regional, retry, pbrSize: 256, treeHero: false });
  Object.assign(s.world, { streamRadius: 360, streamSpawn: 300 });
  if (regional && s.world.trafficHd) Object.assign(s.world.trafficHd, { midCount: 5, midRadius: 32 });
  if (retry) {
    s.world.trafficHd = false;
    s.shadows.singleMapSize = 512;
    s.world.streamRadius = 300;
    s.world.streamSpawn = 240;
  }
}
