# People: asset credits

Rigged, textured, animated adults for the samples (`samples/starter-walk/`, the pedestrians of `samples/nyc-night/` and
`samples/atlanta-drive/`), and two shared animation libraries.

| | |
|---|---|
| Source | Microsoft Rocketbox Avatar Library, <https://github.com/microsoft/Microsoft-Rocketbox> (archived; its LICENSE.md, and the README: "12/2020: Updated license to MIT") |
| Author | Rocketbox (the original avatar creation team), Microsoft Research and the contributors named in the library's README |
| Licence | MIT License, Copyright (c) 2020 Microsoft. The full text is in [LICENSE-Rocketbox.md](LICENSE-Rocketbox.md) and must stay with the files; each GLB also names it in `asset.copyright` |
| Changes | Converted and reduced by `tools/bake-people.mjs`: metres, feet at y = 0, the body skeleton plus the eye, eyelid and jaw bones (the other facial bones folded into the head or the jaw), body and head colour maps on one JPEG atlas at 1024 px each (extra parts such as a hard hat or a duty belt at 512 px), the normal maps and a roughness made from the specular maps on a second JPEG at half that size, hair cards on a 512 px PNG, quantised vertices, a cloth / occlusion vertex attribute, three clips with the travel taken out; the clip libraries hold more clips on the same skeleton (cut to 18 s, looped) |

| File | Avatar | Triangles | Bytes |
|---|---|---|---|
| `man-grey-jacket.glb` | `Assets/Avatars/Adults/Male_Adult_07` (grey jacket, jeans) | 7,588 | 842,284 |
| `man-blazer.glb` | `Assets/Avatars/Adults/Male_Adult_03` (older, grey blazer, dark trousers) | 7,200 | 1,057,264 |
| `man-hooded-jacket.glb` | `Assets/Avatars/Adults/Male_Adult_04` (dark hooded jacket, khaki trousers) | 8,684 | 945,708 |
| `man-denim-jacket.glb` | `Assets/Avatars/Adults/Male_Adult_12` (denim jacket, light jeans) | 6,722 | 790,244 |
| `woman-leather-jacket.glb` | `Assets/Avatars/Adults/Female_Adult_04` (brown leather jacket, khaki trousers, boots) | 9,284 | 984,844 |
| `woman-dark-jacket.glb` | `Assets/Avatars/Adults/Female_Adult_07` (dark jacket, jeans, boots) | 8,308 | 905,364 |
| `woman-blazer.glb` | `Assets/Avatars/Adults/Female_Adult_09` (beige blazer, black trousers) | 9,032 | 949,040 |
| `woman-beige-jacket.glb` | `Assets/Avatars/Adults/Female_Adult_14` (beige jacket, dark jeans, boots) | 8,724 | 1,099,300 |
| `man-navy-suit.glb` | `Assets/Avatars/Professions/Business_Male_02` (navy business suit, tie) | 7,448 | 755,344 |
| `woman-black-suit.glb` | `Assets/Avatars/Professions/Business_Female_01` (black trouser suit) | 8,966 | 853,308 |
| `man-grey-hoodie.glb` | `Assets/Avatars/Adults/Male_Adult_18` (grey hoodie, black jeans) | 6,434 | 628,684 |
| `woman-blue-blouse.glb` | `Assets/Avatars/Adults/Female_Adult_15` (blue blouse, black skirt, boots) | 9,832 | 976,748 |
| `man-hi-vis.glb` | `Assets/Avatars/Professions/Construction_Male_07` (orange hi-vis vest, white hard hat, blue work trousers) | 8,058 | 785,720 |
| `woman-white-sweater.glb` | `Assets/Avatars/Adults/Female_Adult_02` (white sweater, denim skirt) | 8,940 | 931,668 |
| `man-older-vest.glb` | `Assets/Avatars/Adults/Male_Adult_05` (older, bearded, khaki vest, brown trousers) | 7,836 | 988,804 |
| `woman-skirt-suit.glb` | `Assets/Avatars/Professions/Business_Female_03` (beige skirt suit) | 8,438 | 831,320 |
| `man-police.glb` | `Assets/Avatars/Professions/Police_Male_01` (police uniform: blue shirt, cap, duty belt) | 8,687 | 863,132 |
| `woman-pink-blouse.glb` | `Assets/Avatars/Adults/Female_Adult_01` (pink blouse, jeans) | 8,732 | 956,616 |
| `man-grey-suit.glb` | `Assets/Avatars/Professions/Business_Male_04` (older, grey business suit) | 7,326 | 650,868 |
| `woman-sports.glb` | `Assets/Avatars/Professions/Sports_Female_02` (grey sports top, black trousers) | 8,580 | 809,952 |
| `man-older-shirt.glb` | `Assets/Avatars/Adults/Male_Adult_14` (older, grey shirt, khaki trousers) | 6,842 | 706,456 |
| `man-plaid-shirt.glb` | `Assets/Avatars/Professions/Delivery_Male_01` (red plaid shirt, jeans) | 6,800 | 876,944 |
| `clips-m.glb` | the `m_` animations below (no mesh) | 0 | 612,360 |
| `clips-f.glb` | the `f_` animations below (no mesh) | 0 | 610,304 |

Clips in every file (the `m_` set for men, `f_` for women): `Idle` = `Assets/Animations/all_animations_max_motextr_static/{m,f}_idle_neutral_01.max.fbx`, `Walk` = `Assets/Animations/all_animations_max_motextr_xy/{m,f}_walk_neutral_02.max.fbx`, `Run` = `Assets/Animations/all_animations_max_motextr_xy/{m,f}_run_fast_01.max.fbx`.

Clips in `clips-m.glb` (`m_`) and `clips-f.glb` (`f_`), from `Assets/Animations/all_animations_max_motextr_xy/`:
`WalkCasual` = `walk_neutral_01`, `WalkSlow` = `walk_slow_01`, `WalkFast` = `walk_fast_01`, `WalkStroll` = `walk_stroll_01`,
`WalkCool` = `walk_cool_01`; from `.../all_animations_max_motextr_static/`: `Idle2` = `idle_neutral_02`, `LookAround` =
`idle_look_around_01`, `LookAround2` = `idle_look_around_02`, `Wait` = `idle_waiting_01`, `Texting` =
`cell_phone_textmessage`, `Talk` = `gestic_talk_neutral_01`, `Talk2` = `gestic_talk_neutral_02`, `Listen` =
`gestic_listen_neutral_01`, `Listen2` = `gestic_listen_neutral_02`; from `.../all_animations_max_motextr_xyz/`: `Phone` =
`cell_phone_talk_02`.

To add a person: a row in `PEOPLE` of `tools/bake-people.mjs`, `node tools/bake-people.mjs --src <library> --fetch --only <id>`,
then this table and `tools/asset-registry.mjs`. Cite the library's paper when you use the avatars in research:
Gonzalez-Franco et al., "The Rocketbox library and the utility of freely available rigged avatars", Frontiers in
Virtual Reality, 2020, doi:10.3389/frvir.2020.561558.
