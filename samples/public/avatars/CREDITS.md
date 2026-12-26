# Avatars: asset credits

A rigged, textured, animated adult: the walker of `samples/starter-walk/`.

| | |
|---|---|
| Source | Microsoft Rocketbox Avatar Library, <https://github.com/microsoft/Microsoft-Rocketbox> (archived; its LICENSE.md, and the README: "12/2020: Updated license to MIT") |
| Author | Rocketbox (the original avatar creation team), Microsoft Research and the contributors named in the library's README |
| Licence | MIT License, Copyright (c) 2020 Microsoft. The full text is in [LICENSE-Rocketbox.md](LICENSE-Rocketbox.md) and must stay with the files; each GLB also names it in `asset.copyright` |
| Changes | Converted and reduced by `tools/bake-avatars.mjs`: metres, feet at y = 0, the body skeleton plus the eye, eyelid and jaw bones, body and head colour maps on one JPEG atlas at 1024 px each, the normal maps and a roughness made from the specular maps on a second JPEG at half that size, three clips (rotations, the root's height fitted to the legs) |

| File | Avatar | Triangles | Bytes |
|---|---|---|---|
| `man-grey-jacket.glb` | `Assets/Avatars/Adults/Male_Adult_07` (grey jacket, jeans) | 7,588 | 842,284 |

Clips: `Idle` = `m_idle_neutral_01`, `Walk` = `m_walk_neutral_02`, `Run` = `m_run_fast_01` of the library's `Assets/Animations/`.

To add a person: a row in `PEOPLE` of `tools/bake-avatars.mjs` (22 are listed there), `node tools/bake-avatars.mjs --src <library>
--fetch --only <id>`, then this table and `tools/asset-registry.mjs`. Cite the library's paper when you use the avatars in
research: Gonzalez-Franco et al., "The Rocketbox library and the utility of freely available rigged avatars", Frontiers in
Virtual Reality, 2020, doi:10.3389/frvir.2020.561558.
