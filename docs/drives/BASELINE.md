# The four games before any new work

Measured on 28 December 2026 on the code of main (6512a384), on a cloud machine with 4 processors and no graphics
card. Phone settings (`?quality=mobile&phone`), the built site.

- Existing tests: `npm test` 169 of 169 suites pass (32 minutes); `npm run build` and `npm run types:check` pass.

| Game | Draw calls (limit 300) | Triangles (limit 1.3 M) | Memory MB (limit) | Download MB (limit) | Script ms a frame, median / 95 % / worst |
|---|---|---|---|---|---|
| Atlanta | 232 | 0.84 M | 209 (350) | 9.6 (10) | 6.3 / 7.8 / 27 |
| New York | 243 | **1.51 M, over** | 252 (350) | 7.6 (10) | 7.2 / 12.2 / 63 |
| Miami | 298 | 0.96 M | 156 (250) | 6.0 (8) | 5.2 / 6.9 / 11 |
| Chicago | 284 | 0.86 M | 140 (350) | 4.9 (10) | 5.1 / 7.2 / 51 |

- Counts: the highest of up to nine bench views in each game.
- Script time: 20 seconds with the gas held and nobody steering, on this machine, with the drawing calls left out. Only
  New York kept moving: in the other three the car had run into something, so a real drive costs more. A phone is slower
  than this machine. Read these as rough: a second Miami run the same day (`baseline.mjs`) gave
  8.2 / 11.6 / 21. To compare a change, run before and after it several times on one machine.
- **Not measured:** time on any graphics chip, real frame rate, any real phone, the desktop settings.
