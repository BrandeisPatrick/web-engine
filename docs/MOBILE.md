# Phones: the browser version, and an app

**26 December 2026.** Findings of a study the owner asked for: can the game look and run better on phones in the browser,
and would an app do better? **No code was changed for it and no decision has been taken.** What was measured is
marked with how; the rest is reading of code and of public documents.

**The short answer.** An app that wraps this game would draw the same picture at about the same speed: on an iPhone it runs
in the same web engine as Safari, on Android in Chrome's. The phone picture is held back by the game's own settings. Raise
those first; an app gets the gain too. Make the app for the stores, full screen, offline play and what only an app can read
(which phone it is, how hot it is).

## What an iPhone draws today

Measured on `main` at `6512a384` with an iPhone's user agent and screen (852 x 393 points, 3 pixels a point), headless
Chrome without a GPU, Atlanta's `downtown` view: 852 x 393 pixels drawn, 0.75 million triangles, 255 draw calls, 183 MB of heap,
9.9 MB of files downloaded besides the code, no errors.

- Atlanta caps the pixel ratio at 1 on every phone (`samples/atlanta-drive/mobile.js`, `s.engine.maxPixelRatio = 1`). On a screen
  of 852 x 393 points at 3 pixels a point that is 852 x 393 of 2556 x 1179 pixels, 11 %. The other cities do it on
  iPhones only (`samples/shared/travel/area.js`).
- The Graphics card does not offer a phone "Resolution" or "Shadows" where a city loads an area round the car
  (`samples/shared/city-game.js`, `Q.graphics.remove('resolution', 'shadows')`): the area's size counts on the memory of these
  settings. So whoever raises them must look at memory too.

## The sharper picture that was tried

A trial by link only, nothing in the code. Any phone, or a desktop browser with `&phone` added:

```
atlanta-drive/?set=engine.maxPixelRatio:2,shadows.singleMapSize:2048,passes.ao:true,atl.pbrSize:512,atl.treeHero:true,atl.treeShadows:true,textures.anisotropy:8
```

![The same view as an iPhone draws it today, and with the settings above](mobile/today-and-sharper.webp)

*Left: today. Right: the settings above. The same camera, drawn in software by headless Chrome with an iPhone's screen size.*

- Measured in the same way: 1704 x 786 pixels (44 % of the screen's), 0.82 million triangles, 271 draw calls, 175 MB of heap, the same
  download, no errors. 17 % of the picture's pixels differ clearly from today's (by more than 8 of 255).
- Graphics memory was not measured. It grows with the pixels and the shadow map, and an iPhone ends a page that uses too much.

- Larger texture files on top of it (`atl.textures:textures,atl.pbrSize:1024,world.micro:true`) doubled the download and changed
  under 1 % of the pixels (measured on the version of 23 December). Not worth it at a phone's screen size.
- **Its speed is not known.** It has four times the pixels, and contact shadows and tree shadows besides. The only timings of the phone tier are
  2.7 to 3.0 ms a view at 1280 x 720 on a Mac M4 (`bench/baseline/apple-m4.json`, before the bigger maps); a phone's
  graphics chip is slower, by how much was not measured.

## What the desktop version has beyond that

![Atlanta's downtown view on the desktop tier](mobile/desktop.webp)

*The same place on the desktop tier, 23 December (before the last detail work).* Reflections in the wet road, more street furniture, about
three times the triangles of the phone's view on that day (2.60 against 0.89 million). After sharpness this is what phones
could gain, a piece at a time, each piece timed on a phone. Some buildings, trees and parked cars differ between the two tiers.

## How far the phone's hardware is used

| | Today | Room in the browser | Only a native game gets |
|---|---|---|---|
| Graphics chip | 11 % of an iPhone's pixels, one shadow map, no reflections, no contact shadows | Large | Direct access to the chip |
| Processor | Traffic has a worker of its own; the player's car, streaming the city and sending the draws share the page's thread | Medium: more work in workers | All cores, cheaper draw calls |
| Memory | See the table in CHANGELOG.md, "The four cities with all of it"; the budget is 350 MB | Some. Apple does not publish an iPhone's limit; one developer [logged](https://developer.apple.com/forums/thread/823061) a page ended at 2,048 MB on an iPhone 17 Pro, in Safari and in a wrapped app alike | A higher limit |

Unity's manual says the same of its web games: near native on the graphics chip, slower at sending draw commands
([source](https://docs.unity.com/en-us/engine/7000.0/manual/platform-specific/webgl/develop/performance)).

## The ways, compared

| Way | Better picture? | What it gives | What it costs |
|---|---|---|---|
| Better settings in the browser | **Yes** | Everyone gets it from the same link | Days, and a real phone to measure on |
| Home Screen install (a web manifest and a service worker) | No | Full screen on an iPhone, fast return visits, offline play | Small. Nothing of it exists yet but a meta tag in two pages |
| The same game wrapped as an app (Capacitor; on Android also a Trusted Web Activity) | No | The stores, the files inside the app, the phone's model and heat, vibration, leaderboards, purchases | Store accounts and review, two more builds to keep |
| WebGPU in place of WebGL2 | Not by itself | Room for newer effects | Large: 33 shader materials and 389 edits to three.js's own shader code would be written again. No measurement was found that shows it faster on phones |
| A rebuild in Unity or Unreal | Possibly | The chip directly, more memory | About 130,000 lines here would not carry over |

Of the app, two things could help the picture: Safari hides which iPhone it runs on, an app can see it and start a new
phone on high settings; and an app can read the phone's heat and ease off before the phone slows itself down.

What a store asks, read in December 2026, to be checked again before any work:

- Apple's [guideline 4.2](https://developer.apple.com/app-store/review/guidelines/) wants more than "a repackaged website"; an app with the whole game inside it is the safer form
  *(a reading of the rule, not an answer from Apple)*.
- A new personal Google Play account must first [run a test](https://support.google.com/googleplay/android-developer/answer/14151465) with 12 people for 14 days.
- The whole build is about 190 MB with all four cities (the main pages, 26 December); Atlanta asked no outside server for anything in the test runs.
- Safari on an iPhone has no full screen for a page unless it was added to the Home Screen.

## The plan proposed

1. **Sharpness that finds the phone's limit.** `Engine` already moves the pixel ratio in steps of 0.25, down when frames run
   late and up again when there is room, between 1 and `maxPixelRatio` ("Adaptive resolution"). So the main change is
   the cap of 1 in `mobile.js` and `area.js`. Two things to add: start at 1 and climb (the engine starts at the cap),
   and a check of the memory at the higher ratio on an iPhone. Behind a link until the owner has seen it.
2. **Better shadows, first to go when a phone is slow.** The larger shadow map, tree shadows, contact shadows.
   `engine.onTooSlow` says when; `GraphicsControl.easeOff` takes effects away one at a time, today on the desktop tier only.
3. **Return visits.** A service worker that keeps the city's files. The site serves them with ten minutes of caching.
4. **The app**, when the owner wants it in the stores: the same build inside Capacitor, using the phone's model and heat
   to choose the level.
5. **Then the light** ([LIGHT_VOLUME.md](LIGHT_VOLUME.md)): 0.3 MB on phones for the region baked so far, not yet accurate enough.

**Before any of it is on for everyone, one run on a real phone:** `atlanta-drive/?perfreport=1` held sideways, the result saved as
`bench/devices/<device>.json` ([bench/README.md](../bench/README.md)). Well under 33 ms in all three views means there is
room; near or over it means speed first. A simulator checks the layout, the touch controls and the picture. It says
nothing about speed, heat or when iOS ends the page.
