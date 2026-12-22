import { tierSettings } from '@vibe/engine/core';

// An iPad in desktop browsing mode identifies as a Mac. Keep real Macs on
// their normal profile. The boot check also covers a process killed without
// firing webglcontextlost, including one with a saved high quality setting.
// `phone` (?phone): what an Android phone loads, on any device (the bench measures it: --query=phone).
export function atlantaQuality(q, overrides, { userAgent, maxTouchPoints, coarse, continuing = false, phone = false }) {
  const macWebKit = /Macintosh/i.test(userAgent) && !/(?:Chrome|Chromium|Firefox|Edg)\//i.test(userAgent);
  const apple = /iPhone|iPod|iPad/i.test(userAgent) || (macWebKit && (maxTouchPoints > 1 || coarse));
  const retry = q.crashed || q.contextLosses > 0;
  if ((phone || ((retry || continuing) && q.recommended === 'mobile')) && q.tier !== 'mobile') {
    q.tier = 'mobile';
    q.settings = tierSettings('mobile', overrides.mobile);
    q.lighter = true;
  }
  if (q.tier !== 'mobile' || (q.recommended !== 'mobile' && !retry && !phone)) return;
  const s = q.settings;
  // Every phone builds the roads and scenery round the car, not the whole metro. Measured December 2026 with a Pixel's
  // user agent on an M4: the whole map 22 s and a 474 MB heap, this area 9.5 s and 276 MB. An iOS page dies sooner.
  // reach: metres each way from the area's middle; crowd: the most roads in it (Downtown has far more to the kilometre).
  // A drive that goes on in the next area keeps its size: small again only if it was (a phone that ran out of memory).
  const small = apple || retry || !!(continuing && continuing.small);
  const area = small ? { reach: retry ? 1250 : 2100, crowd: 2600 } : { reach: 4200, crowd: 6600 };
  s.engine.maxPixelRatio = 1;
  Object.assign(s.atl, { compact: true, regional: true, area, retry, pbrSize: 256, treeHero: false });
  Object.assign(s.world, { streamRadius: 360, streamSpawn: 300 });
  if (small && s.world.trafficHd) Object.assign(s.world.trafficHd, { midCount: 5, midRadius: 32 });
  if (retry) {
    s.world.trafficHd = false;
    s.shadows.singleMapSize = 512;
    s.world.streamRadius = 300;
    s.world.streamSpawn = 240;
  }
}
