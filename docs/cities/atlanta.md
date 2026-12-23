# Atlanta: the design of stage 1

The first growth of Atlanta's map past its square: the whole Downtown Connector from the I-20 interchange north to
17th Street, the Midtown district, and the whole Freedom Parkway. This page is what the bake and the later agents
build from. The parts are data in [`samples/atlanta-drive/area.json`](../../samples/atlanta-drive/area.json); this
page says why each part has its shape, what must survive the design, and what each interchange becomes.

The rule it follows is the owner's: the map is designed with logic, not copied 1:1, "but important stuff needs to be
kept". Where the real data and sense disagree, the design simplifies, merges or drops
([world standard, rule 0](../WORLD_STANDARD.md)). Every road leads somewhere, every grade is drivable, every bridge
or cutting has a reason.

**Frame.** Positions are bake-frame metres from the map's centre (33.7606, -84.3905): x east, z south, so north is
-z. The core is the present box, x and z from -1400 to 1400. Headings are radians, 0 facing north (-z), positive
turning left (toward the west): the convention of the spawn heading the game already reads
(`spawn.at.heading` in `samples/atlanta-drive/dress.js`; AGENTS.md "Units and axes"). Each position has a link to
the same spot on Google Maps, built from its latitude and longitude only. Google Maps is for looking; the game's
data comes from OpenStreetMap alone.

**Words.** *Off* and *on* are ramps as the driver meets them. NB and SB are the Connector's northbound and
southbound carriageways. A *half diamond* is one off-ramp and one on-ramp on the same side of a street bridge. A
*terminal exit* is the exit every car must take where the charted main line ends.

## 1. The must-keep list

Sixty-three items. Each has a test that a check or an agent can apply to the baked map or to a drive. "As mapped" means
within 15 m of the OpenStreetMap line at that place.

### Main roads and how they connect

| # | Item | Position | Test |
|---|---|---|---|
| R1 | The Connector's main line is one unbroken freeway from the I-20 overpass to the 17th Street bridge, in a cutting below the streets | [(60, 1720)](https://www.google.com/maps/@33.74515,-84.38985,17z) to [(-90, -3480)](https://www.google.com/maps/@33.79186,-84.39147,17z) | Following `motorway` ways only, a car goes from [(222, 1586)](https://www.google.com/maps/@33.74635,-84.38810,17z) to [(-32, -2637)](https://www.google.com/maps/@33.78429,-84.39085,17z) northbound and from [(-65, -2091)](https://www.google.com/maps/@33.77938,-84.39120,17z) to [(140, 1620)](https://www.google.com/maps/@33.74605,-84.38899,17z) southbound; the centre line is as mapped every 100 m |
| R2 | I-20 crosses over the Connector | [(60, 1720)](https://www.google.com/maps/@33.74515,-84.38985,17z) | A deck of class `motorway` named for I-20 passes over both carriageways here with the standard clear height; no ramp joins it |
| R3 | The south turn-round at Fulton Street | [(-110, 2080)](https://www.google.com/maps/@33.74192,-84.39169,17z) | Leaving SB at [(140, 1620)](https://www.google.com/maps/@33.74605,-84.38899,17z), a car reaches Fulton Street at [(-161, 2080)](https://www.google.com/maps/@33.74192,-84.39224,17z), turns left over the bridge, takes the on-ramp at [(-61, 2080)](https://www.google.com/maps/@33.74192,-84.39116,17z) and is northbound at [(222, 1586)](https://www.google.com/maps/@33.74635,-84.38810,17z), in under 1.6 km |
| R4 | Capitol Avenue runs straight from Fulton Street to the Capitol | [(254, 2083)](https://www.google.com/maps/@33.74189,-84.38776,17z) to [(258, 1400)](https://www.google.com/maps/@33.74802,-84.38771,17z) | One street, as mapped, under the I-20 deck at [(252, 1835)](https://www.google.com/maps/@33.74412,-84.38778,17z) (decision 1; the map has it over I-20) and over the Connector beside Memorial Drive at [(257, 1520)](https://www.google.com/maps/@33.74695,-84.38772,17z); a car drives it both ways |
| R5 | Fulton Street bridges the Connector | [(-115, 2080)](https://www.google.com/maps/@33.74192,-84.39174,17z) | A street deck between the two ramp ends, about 100 m apart |
| R6 | North Avenue: SB off | [(-20, -1665)](https://www.google.com/maps/@33.77556,-84.39072,17z) to [(-12, -1283)](https://www.google.com/maps/@33.77213,-84.39063,17z) | The ramp leaves SB north of the core, runs beside it and ends on Williams Street 90 m north of North Avenue |
| R7 | North Avenue: NB on, from Spring Street (in the core today) | [(59, -1061)](https://www.google.com/maps/@33.77013,-84.38986,17z) to [(43, -1318)](https://www.google.com/maps/@33.77244,-84.39004,17z) | Unchanged |
| R8 | 10th Street: NB off, on the east side | [(-24, -1893)](https://www.google.com/maps/@33.77761,-84.39076,17z) to [(-8, -2181)](https://www.google.com/maps/@33.78019,-84.39059,17z) | The ramp ends on Williams Street, which reaches 10th Street at [(-8, -2330)](https://www.google.com/maps/@33.78153,-84.39059,17z), east of the Connector |
| R9 | 10th Street: SB on, on the west side | [(-103, -2332)](https://www.google.com/maps/@33.78155,-84.39161,17z) to [(-65, -2091)](https://www.google.com/maps/@33.77938,-84.39120,17z) | The ramp starts at 10th Street and Techwood Drive, west of the Connector |
| R10 | 17th Street: NB off, the terminal exit | [(-32, -2637)](https://www.google.com/maps/@33.78429,-84.39085,17z) to [(-6, -3475)](https://www.google.com/maps/@33.79182,-84.39056,17z) | The ramp passes under the 14th Street bridge beside the carriageway and ends on 17th Street at the east end of its bridge |
| R11 | Four street bridges over the Connector in Midtown | 5th [(-11, -1812)](https://www.google.com/maps/@33.77688,-84.39062,17z), 10th [(-65, -2331)](https://www.google.com/maps/@33.78154,-84.39120,17z), 14th [(-90, -2891)](https://www.google.com/maps/@33.78657,-84.39147,17z), 17th [(-120, -3440)](https://www.google.com/maps/@33.79150,-84.39180,17z) | Each is a street deck at street level with the freeway under it; 5th Street's is the wide one (a plaza bridge) |
| R12 | Frontage streets beside the cutting from 10th to 16th Street | Williams [(-8, -2600)](https://www.google.com/maps/@33.78396,-84.39059,17z), Techwood [(-135, -2600)](https://www.google.com/maps/@33.78396,-84.39196,17z) | Williams Street one-way north on the east side, Techwood Drive one-way south on the west side |
| R13 | Freedom Parkway is one road from the core to its fork | [(1400, 43)](https://www.google.com/maps/@33.76021,-84.37537,17z) to [(2819, -398)](https://www.google.com/maps/@33.76418,-84.36004,17z) | Two carriageways with a median, as mapped; no building within 40 m of either |
| R14 | The parkway's north leg ends on Ponce de Leon Avenue | [(2827, -1471)](https://www.google.com/maps/@33.77381,-84.35995,17z) | A junction with Ponce de Leon Avenue at street level |
| R15 | The parkway's east leg ends on Moreland Avenue | [(3838, -1045)](https://www.google.com/maps/@33.76999,-84.34903,17z) | A junction with Moreland Avenue at street level |
| R16 | From the Connector NB a car reaches the parkway eastbound | [(1150, 320)](https://www.google.com/maps/@33.75773,-84.37807,17z) to [(1251, 80)](https://www.google.com/maps/@33.75988,-84.37698,17z) | From the exit at [(1134, 548)](https://www.google.com/maps/@33.75568,-84.37825,17z) to the parkway at [(1400, 58)](https://www.google.com/maps/@33.76008,-84.37537,17z) in under 750 m (today 1437 m through downtown streets) |
| R17 | From the parkway westbound a car reaches the Connector NB | [(1210, -5)](https://www.google.com/maps/@33.76064,-84.37743,17z) to [(699, -298)](https://www.google.com/maps/@33.76328,-84.38295,17z) | Exists in the core: 793 m by one ramp |
| R18 | Boulevard crosses the parkway at street level | [(1707, 48)](https://www.google.com/maps/@33.76017,-84.37206,17z) | A four-way junction |
| R19 | Jackson Street bridges the parkway, and a car can drive onto it | [(1498, 46)](https://www.google.com/maps/@33.76019,-84.37431,17z) | A street deck over both carriageways, reached from Highland Avenue at [(1498, -88)](https://www.google.com/maps/@33.76139,-84.37431,17z) |
| R20 | Ponce de Leon Avenue runs from Peachtree Street to Moreland Avenue | [(1400, -1307)](https://www.google.com/maps/@33.77234,-84.37537,17z) to [(3844, -1474)](https://www.google.com/maps/@33.77384,-84.34896,17z) | One main street, as mapped; with Moreland Avenue it joins the parkway's two ends, so neither is a dead end |
| R21 | Peachtree Street is drivable from downtown to 17th Street | [(525, -1400)](https://www.google.com/maps/@33.77318,-84.38483,17z) to [(440, -3445)](https://www.google.com/maps/@33.79155,-84.38575,17z) | One two-way street, never interrupted |
| R22 | The one-way pairs of Midtown | Spring [(157, -2100)](https://www.google.com/maps/@33.77946,-84.38880,17z), West Peachtree [(298, -2100)](https://www.google.com/maps/@33.77946,-84.38728,17z), Juniper [(727, -2100)](https://www.google.com/maps/@33.77946,-84.38264,17z), Piedmont [(870, -2100)](https://www.google.com/maps/@33.77946,-84.38110,17z) | Spring Street and Juniper Street one-way south, West Peachtree Street and Piedmont Avenue one-way north, as the map tags them |
| R23 | 10th and 14th Streets cross all of Midtown | 10th [(600, -2351)](https://www.google.com/maps/@33.78172,-84.38402,17z), 14th [(600, -2898)](https://www.google.com/maps/@33.78663,-84.38402,17z) | Each runs from the frontage street west of the Connector to Piedmont Avenue |

### Water, land and rail

Atlanta has almost no water. What takes its place is trees, parks and the freeway's own trench.

| # | Item | Position | Test |
|---|---|---|---|
| L1 | Piedmont Park along Piedmont Avenue north of 10th Street | edge [(960, -2400)](https://www.google.com/maps/@33.78216,-84.38013,17z) to [(1175, -2890)](https://www.google.com/maps/@33.78656,-84.37780,17z) | East of Piedmont Avenue from 10th Street north there is park (lawn and trees), no building; 12th and 14th Streets end at the park |
| L2 | The park's lake, the only water in the area | [(1480, -2730)](https://www.google.com/maps/@33.78512,-84.37451,17z) | Backdrop: seen as water from Piedmont Avenue, not reached |
| L3 | Freedom Park: the parkway runs in a green strip | [(2300, -152)](https://www.google.com/maps/@33.76197,-84.36565,17z) | Between Boulevard and the fork the ground within 60 m of the parkway is park, with trees |
| L4 | The park inside the fork, with the presidential library's low round pavilions and pond | [(3130, -650)](https://www.google.com/maps/@33.76644,-84.35668,17z) | The triangle between the three legs is park with one low building group; no road crosses it |
| L5 | The Connector's cutting | [(-50, -2400)](https://www.google.com/maps/@33.78216,-84.39104,17z) | The freeway floor is below the streets from North Avenue to 17th Street; walls or planted banks both sides |
| L6 | The open land of the I-20 interchange | [(60, 1800)](https://www.google.com/maps/@33.74443,-84.38985,17z) | No building inside the ramp field; grass and concrete by the verge rule, never bare ground |
| L7 | Trees over the houses east of Juniper Street | [(800, -1900)](https://www.google.com/maps/@33.77767,-84.38186,17z) | Tree cover on most lots between Juniper Street and Piedmont Avenue |
| L8 | The metro runs under West Peachtree Street; nothing of it is above ground here | stations [(345, -1225)](https://www.google.com/maps/@33.77160,-84.38677,17z), about [(270, -2330)](https://www.google.com/maps/@33.78153,-84.38758,17z), [(294, -3175)](https://www.google.com/maps/@33.78912,-84.38732,17z) | No track is baked in Midtown; station entrances are facilities for a later pass |
| L9 | The stadium car parks south of Fulton Street | [(100, 2300)](https://www.google.com/maps/@33.73994,-84.38942,17z) | Backdrop: open car parks, the stadium beyond at [(100, 2790)](https://www.google.com/maps/@33.73554,-84.38942,17z) |

### Landmarks and the skyline as seen from the roads

Names here are the real ones, to find the building; in the game every one gets an invented name
(`feat/atlanta-names`).

| # | Item | Position | Test |
|---|---|---|---|
| S1 | Midtown's tallest tower, with a pointed pyramid top | [(290, -2948)](https://www.google.com/maps/@33.78708,-84.38737,17z), 250 m | The landmark model `tower-copper`; seen from the Connector NB at [(-40, -1900)](https://www.google.com/maps/@33.77767,-84.39093,17z) and from Peachtree Street |
| S2 | The second tall tower, on West Peachtree at 12th Street | [(207, -2609)](https://www.google.com/maps/@33.78404,-84.38826,17z), 240 m | A record of at least 215 m |
| S3 | The cluster at Peachtree and 14th Street | [(496, -3036)](https://www.google.com/maps/@33.78787,-84.38514,17z) 211 m, [(583, -2930)](https://www.google.com/maps/@33.78692,-84.38420,17z) 200 m, [(732, -2829)](https://www.google.com/maps/@33.78601,-84.38259,17z) 200 m, [(479, -2841)](https://www.google.com/maps/@33.78612,-84.38532,17z) 186 m | Four records of at least 165 m; from Peachtree Street at 10th Street they close the view north |
| S4 | The towers on Peachtree between 10th and 12th Street | [(701, -2567)](https://www.google.com/maps/@33.78366,-84.38293,17z) 157 m, [(632, -2705)](https://www.google.com/maps/@33.78490,-84.38367,17z) 130 m, [(627, -2283)](https://www.google.com/maps/@33.78111,-84.38373,17z) 120 m | Records of at least 0.9 of these heights |
| S5 | The tower at North Avenue, at the foot of Midtown | [(364, -1352)](https://www.google.com/maps/@33.77275,-84.38657,17z), 206 m | In the core today; it stays the gate to Midtown going north on West Peachtree |
| S6 | The arrival from the south | from [(74, 1700)](https://www.google.com/maps/@33.74533,-84.38970,17z) looking north | From the NB carriageway between I-20 and MLK Drive the downtown towers stand ahead and the Capitol's gold dome is on the right, near [(300, 1250)](https://www.google.com/maps/@33.74937,-84.38726,17z) |
| S7 | The skyline from the Jackson Street bridge | from [(1498, 46)](https://www.google.com/maps/@33.76019,-84.37431,17z) looking west | The downtown towers stand over the parkway's two carriageways; nothing taller than 20 m within 300 m west of the bridge hides them |
| S8 | The skyline over the parkway westbound | from [(2100, -47)](https://www.google.com/maps/@33.76102,-84.36781,17z) to [(1500, 38)](https://www.google.com/maps/@33.76026,-84.37429,17z), heading west | Downtown ahead and Midtown to the right for the whole run |
| S9 | The 17th Street bridge | [(-120, -3440)](https://www.google.com/maps/@33.79150,-84.39180,17z) | A wide street bridge with the view south down the Connector to Midtown and downtown |
| S10 | The towers across the 17th Street bridge | [(-664, -3351)](https://www.google.com/maps/@33.79070,-84.39767,17z) 176 m, [(-478, -3446)](https://www.google.com/maps/@33.79156,-84.39566,17z) 113 m | Backdrop shells west of the bridge |
| S11 | The arts campus on Peachtree at 15th to 16th Street (white museum, theatre halls) | [(560, -3230)](https://www.google.com/maps/@33.78962,-84.38445,17z) | A low white group on the west side of Peachtree Street; the landmark model `museum` (the halls beside it are still generated) |
| S12 | The cauldron tower at Fulton Street and Capitol Avenue | about [(250, 2110)](https://www.google.com/maps/@33.74165,-84.38780,17z) | A slender tower at the corner; a landmark model later. Its exact place needs a look |
| S13 | The great brick market building on Ponce de Leon Avenue | about [(2310, -1340)](https://www.google.com/maps/@33.77264,-84.36554,17z) | A long block of nine floors of dark red brick on the south side of Ponce with a tower on the avenue, stepped parapets and a red neon blade; the landmark model `warehouse`, on its mapped outline. Round it, loaded when the player comes near, `warehouse-yard`: the court and its hall, the roof's fairground, the goods shed, and the trail's plate girder bridge over Ponce at (2397, -1420) with 4.6 m under it |
| S14 | The technical campus west of the Connector | [(-400, -1900)](https://www.google.com/maps/@33.77767,-84.39482,17z) | Backdrop: brick and glass blocks of 4 to 12 floors west of Techwood Drive from North Avenue to 10th Street |
| S15 | The campus quarter on 5th Street east of the bridge | [(225, -1760)](https://www.google.com/maps/@33.77641,-84.38807,17z) | Mid-rise brick and glass at Spring and West Peachtree, a 119 m tower at [(225, -1659)](https://www.google.com/maps/@33.77550,-84.38807,17z) |
| S16 | The striped theatre with the onion dome, Peachtree at Ponce de Leon Avenue | (456, -1338) | The landmark model `theatre`; its canopy and upright sign face Peachtree Street, its long flank Ponce |
| S17 | The observation wheel by the park | (-125, 197), 61 m | The landmark model `wheel`; only its deck is solid |
| S18 | The wedge at the five-way corner | (146, 525), 50 m | The landmark model `wedge`; its rounded point looks up Peachtree Street |
| S19 | The pair of white towers by Georgia 400 | (1740, -9500) 169 m and (1856, -9497) 174 m | The landmark models `tower-squares` (west) and `tower-arches` (east), in place of the suburbs' plots there, with a low parking deck between them; seen from Georgia 400 and Hammond Drive |
| S20 | The shopping strip of 1939, Ponce de Leon Avenue at North Highland Avenue | (3466, -1433) | The landmark model `marquee-row`, loaded when the player comes near: one storey of streamlined shops behind a row of parking, a picture house with a marquee in the middle, a corner diner at the west end |

### The street pattern

| # | Item | Position | Test |
|---|---|---|---|
| P1 | Midtown's grid runs true north and east, unlike downtown's turned grid | [(500, -2100)](https://www.google.com/maps/@33.77946,-84.38510,17z) | East-west streets from 3rd to 14th are within 2 degrees of east-west; numbered streets are 100 to 120 m apart (8th at z -2108, 10th -2330 to -2360, 12th -2650, 14th -2890) |
| P2 | Peachtree Street's curve | [(509, -1200)](https://www.google.com/maps/@33.77138,-84.38500,17z), [(604, -2400)](https://www.google.com/maps/@33.78216,-84.38397,17z), [(694, -2700)](https://www.google.com/maps/@33.78485,-84.38300,17z), [(680, -2890)](https://www.google.com/maps/@33.78656,-84.38315,17z), [(613, -3100)](https://www.google.com/maps/@33.78845,-84.38388,17z), [(465, -3400)](https://www.google.com/maps/@33.79114,-84.38548,17z) | Peachtree runs north-north-east to 10th Street, swings east to 12th, then bends back north-west to 17th; as mapped at these six points |
| P3 | West Peachtree and Spring Streets are straight | West Peachtree [(296, -1800)](https://www.google.com/maps/@33.77677,-84.38730,17z) and [(250, -3000)](https://www.google.com/maps/@33.78755,-84.38780,17z), Spring [(158, -1800)](https://www.google.com/maps/@33.77677,-84.38879,17z) and [(115, -3000)](https://www.google.com/maps/@33.78755,-84.38926,17z) | Straight, with one small jog each near 10th Street |
| P4 | Piedmont Avenue leaves the grid along the park | [(939, -2400)](https://www.google.com/maps/@33.78216,-84.38035,17z), [(1145, -2890)](https://www.google.com/maps/@33.78656,-84.37813,17z), [(1223, -3100)](https://www.google.com/maps/@33.78845,-84.37729,17z) | North of 10th Street it runs north-east |
| P5 | The Connector's S-bend through downtown (in the core) and its straight run north | [(1115, 500)](https://www.google.com/maps/@33.75611,-84.37845,17z), [(370, -600)](https://www.google.com/maps/@33.76599,-84.38650,17z), [(28, -1400)](https://www.google.com/maps/@33.77318,-84.39020,17z) | Unchanged in the core; north of North Avenue the centre line stays within x -65 and 30 |
| P6 | The parkway's sweep | [(1900, 38)](https://www.google.com/maps/@33.76026,-84.36997,17z), [(2300, -152)](https://www.google.com/maps/@33.76197,-84.36565,17z), [(2700, -350)](https://www.google.com/maps/@33.76374,-84.36133,17z) | From Boulevard it curves north-east in one long bend, no straight longer than 400 m |
| P7 | Ponce de Leon Avenue's S-bend, then its straight | [(1600, -1384)](https://www.google.com/maps/@33.77303,-84.37321,17z), [(2000, -1459)](https://www.google.com/maps/@33.77371,-84.36889,17z), [(2400, -1422)](https://www.google.com/maps/@33.77337,-84.36457,17z), [(2600, -1470)](https://www.google.com/maps/@33.77381,-84.36241,17z) | As mapped; east of x 2600 it is straight to Moreland Avenue |
| P8 | The fork is a triangle of one-way roads round the park | [(2819, -398)](https://www.google.com/maps/@33.76418,-84.36004,17z), [(2957, -852)](https://www.google.com/maps/@33.76825,-84.35855,17z), [(3373, -816)](https://www.google.com/maps/@33.76793,-84.35405,17z) | Three corners; a car goes round it clockwise from the fork: east leg out, the north side back |

### What each district feels like

| # | District | Position | Test (by eye, on the shots) |
|---|---|---|---|
| F1 | Midtown's spine, Spring Street to Peachtree, 10th to 15th | [(450, -2700)](https://www.google.com/maps/@33.78485,-84.38564,17z) | Glass and stone towers of 25 to 50 floors over shops and lobbies, wide sidewalks, street trees, cranes |
| F2 | Midtown's east side, Juniper Street to Piedmont Avenue | [(800, -1900)](https://www.google.com/maps/@33.77767,-84.38186,17z) | Houses and small apartment blocks of 2 to 5 floors under big trees; a few slim towers |
| F3 | Midtown south, North Avenue to 5th Street | [(400, -1550)](https://www.google.com/maps/@33.77452,-84.38618,17z) | Older brick blocks, churches, hotels and car parks between new towers |
| F4 | The Connector | [(-50, -2400)](https://www.google.com/maps/@33.78216,-84.39104,17z) | Twelve to fourteen lanes of concrete in a trench, a bridge every 300 to 600 m, sign gantries, towers on the right going north |
| F5 | The I-20 interchange | [(60, 1800)](https://www.google.com/maps/@33.74443,-84.38985,17z) | Open sky, the I-20 deck overhead, ramps climbing to Fulton Street, car parks and the stadium to the south |
| F6 | Freedom Parkway | [(2300, -152)](https://www.google.com/maps/@33.76197,-84.36565,17z) | A park road: lawns, trees, a trail beside it, almost no buildings, the skyline behind |
| F7 | Ponce de Leon Avenue | [(2100, -1440)](https://www.google.com/maps/@33.77354,-84.36781,17z) | An older shopping street of 1 to 3 floor brick fronts, churches and fuel stations, with the great market building over it |
| F8 | Moreland Avenue | [(3841, -1200)](https://www.google.com/maps/@33.77138,-84.34900,17z) | Small shops and houses at the park's east end |

## 2. The parts

`area.json` has nine parts. The picture of them over the real roads is made by
`node tools/checks/area-vs-osm.mjs atlanta out.png` ([CHECKS.md](../CHECKS.md)).

| Part | Kind | What it holds | Why this shape |
|---|---|---|---|
| Core | core | The present box | Unchanged |
| Midtown | district | North Avenue to 17th Street, the Connector to Piedmont Avenue; about 1.9 square kilometres | Section 2.1 |
| Downtown Connector | corridor, 120 m driven, 500 m backdrop | The real centre line from 120 m south of the Fulton Street bridge to the 17th Street bridge | One line through the core as well, so the part is the road's whole centre line; inside the core it adds nothing |
| I-20 interchange | district, circle of 420 m at (60, 1800) | The I-20 overpass, the two Fulton Street ramps, Fulton Street between its closures, Capitol Avenue from the core to Fulton Street | Section 3 |
| Freedom Parkway | corridor, 120 m and 500 m | The core's east edge to the fork and up the north leg to Ponce de Leon Avenue | |
| Jackson Street bridge | district, circle of 180 m at (1500, 0) | Jackson Street from Highland Avenue over the parkway, Highland Avenue from the core to Jackson Street | The corridor's 120 m does not reach Highland Avenue (133 m north of the line), and without it the bridge of item S7 could not be driven onto |
| Freedom Park fork | district | The triangle of roads round the park | The return road on the triangle's north side lies up to 450 m from either corridor line |
| Freedom Parkway east | corridor, 120 m and 500 m | The east leg from the triangle to Moreland Avenue | |
| Ponce de Leon Avenue | corridor, 70 m and 250 m | Ponce from the core's east edge to Moreland Avenue, then Moreland Avenue south to the parkway's east end | A street, so a narrower strip: the street, its frontage and the side streets' first 50 m. Not in the proposal; section 5 says why it is here |

**The ring is charted.** The core, the parkway, the fork and Ponce de Leon Avenue close a ring, and the bake fills
the land a ring encloses (the outline has no holes). So the land inside is charted too, though no part names it:
1.49 km² of the Old Fourth Ward and Poncey-Highland between Boulevard and the north leg (x 1410 to 2830, z -1380 to
-90) and 0.25 km² between the east leg, Moreland Avenue and Ponce (x 2970 to 3750), with 36 km of road and 1110
buildings. It is kept: real, connected city, and every street crossing the parkway or Ponce runs on into it.

### 2.1 Midtown's outline

The ring runs 25 to 30 m outside the centre line of each bounding street, so the street, both its sidewalks and the
building fronts that face it are inside and the outline falls on the back of the first lots, not through a street.
Clockwise from the south-west corner:

- **South:** z -1385, a 15 m overlap with the core, from the Connector to Piedmont Avenue.
- **East:** Piedmont Avenue's east side north to 15th Street: (851, -1500), (873, -1800), (900, -2100),
  (970, -2400), (1130, -2700), (1175, -2890), (1255, -3100). North of 10th Street this side is Piedmont Park, so the
  outline needs no buildings there.
- **North-east:** 15th Street's north side west to Peachtree Street, then Peachtree's east side north-west to 17th
  Street: (1110, -3160) to (640, -3160), (550, -3300), (470, -3475). The houses of Ansley Park north of 15th Street
  stay out.
- **North:** 17th Street's north side west to the Connector, (300, -3540) to (-10, -3540), and a tongue over the
  17th Street bridge to its west end, (-330, -3460) and (-330, -3350).
- **West:** the Connector's centre line, which the corridor overlaps: x -10 from 17th Street to 10th Street, easing
  to x 60 at the core.

Left out on purpose: the campus west of the Connector, the towers across the 17th Street bridge, Piedmont Park and
Ansley Park. All are backdrop.

### 2.2 Corridor centre lines and widths

The lines in `area.json` are the midpoint of the two carriageways every 100 to 200 m, read from OpenStreetMap.

- **Downtown Connector:** south end (-123, 2200); I-20 overpass (60, 1720); core edge (436, 1400); the S-bend's east
  point (1115, 550); North Avenue (22, -1190); 10th Street (-50, -2330); 14th Street (-60, -2890); north end
  (-90, -3480) under the 17th Street bridge. Carriageways are 30 to 65 m apart centre to centre and carry 5 to 8
  lanes each on the map; 120 m each side takes in both, every kept ramp and both frontage streets (Techwood Drive is
  85 m from the line).
- **Freedom Parkway:** (1400, 43), Boulevard (1707, 48), (2300, -152), the fork (2815, -400), Ralph McGill Boulevard
  (2952, -852), North Avenue (2873, -1168), Ponce de Leon Avenue (2827, -1471). Two lanes each way.
- **Freedom Parkway east:** (3365, -800), North Highland Avenue (3514, -945), Moreland Avenue (3838, -1045). One to
  two lanes each way.
- **Ponce de Leon Avenue:** (1400, -1307), Boulevard and Monroe Drive (1809, -1454), (2400, -1422), the parkway's
  north leg (2827, -1471), North Highland Avenue (3516, -1473), Moreland Avenue (3844, -1474), then south on
  Moreland Avenue to (3838, -1045).

## 3. Interchanges and junctions: the decisions

The standard shapes used: **overpass only** (the roads cross, nothing joins), **bridge only** (a street crosses the
freeway, no ramps), **half diamond**, **diamond**, **terminal exit**, **flat Y**, **junction** (at street level).
South to north along the Connector, then the parkway.

| # | Place | Position | The real thing | Decision | Why |
|---|---|---|---|---|---|
| 1 | I-20 | [(60, 1720)](https://www.google.com/maps/@33.74515,-84.38985,17z) | A four-level stack: about 40 ramp pieces joining the Connector, I-20 and six streets, decks on layers 1 to 4 | **Overpass only.** I-20's two carriageways cross the Connector on their deck from the circle's west edge near (-350, 1690) to its east edge near (470, 1880). No ramp between I-20 and anything. **Built:** the deck runs on east over Capitol Avenue, level at 6.6 m, and lands at (365, 1877); Capitol Avenue stays on the ground under it | Every I-20 ramp leads only off the chart (rule 0), and the flyovers stack three levels over a road the game holds in a cutting. The overpass keeps what a driver on the Connector sees. Fallback if the deck cannot be solved over the cutting: I-20 becomes backdrop and is not built |
| 2 | Fulton Street | [(-110, 2080)](https://www.google.com/maps/@33.74192,-84.39169,17z) | Four ramps round a street bridge, plus ramps from I-20 | **Half diamond facing north, the south turn-round.** SB off (exit 246): (140, 1620) to (-130, 1903) to Fulton Street at (-161, 2080), two lanes. NB on: Fulton Street at (-61, 2080) to (-58, 2031) to (59, 1775) to (80, 1751), joining NB at (222, 1586). Both pass under the I-20 deck beside the carriageways. Dropped: the SB on-ramp from Pulliam Street and the NB off-ramp from the south. **Built:** Fulton Street on the ground with a junction at Pulliam Street, the SB off ending on it; the NB on-ramp kept 20 m off the carriageway to (200, 1626), so it is on the ground under I-20 | The two kept ramps are the pair that turns a car round; the other two serve a main line that is not charted yet. They come back with stage 2 |
| 3 | Memorial Drive and Capitol Avenue | [(270, 1520)](https://www.google.com/maps/@33.74695,-84.38758,17z) | Two street bridges on one covered deck, slip roads between them, I-20 ramps under them | **Bridge only.** Capitol Avenue is kept through to Fulton Street (item R4). Memorial Drive is kept for 60 m each side of Capitol Avenue | Capitol Avenue is the surface way back from the turn-round to the Capitol. Memorial Drive leads off the chart both ways |
| 4 | MLK Drive, Edgewood Avenue, John Wesley Dobbs, Andrew Young, Courtland and Pine, Williams and Spring | core | | **Unchanged**: the core's edit list stands, with the two changes below | |
| 5 | Irwin Street and Freedom Parkway | [(1150, 320)](https://www.google.com/maps/@33.75773,-84.37807,17z) | The NB exit bridges Irwin Street and an on-ramp, then reaches the parkway eastbound | **Changed: the exit carries on to the parkway at street level.** The exit keeps its junction with Irwin Street at (1150, 320) and continues north as a ramp, (1146, 252), (1152, 215), to the parkway's start at (1251, 80). The Irwin Street on-ramp's start moves 25 m west along Irwin Street, to about (1130, 321), so the two do not cross | The core dropped this piece because it left the map and needed a deck with no room. The parkway is now charted, and without the piece the freeway reaches its own parkway only by 1.4 km of downtown streets (item R16). Crossing Irwin Street at a junction is the pattern the core already uses at Williams Street. Fallback: leave it as today and accept the detour. **Built: the fallback.** The three ramp pieces are no longer in the core map, which `--add` leaves as it is: restoring them is a change to the core map first |
| 6 | Parkway westbound to the Connector SB | [(1075, 549)](https://www.google.com/maps/@33.75567,-84.37888,17z) | A two-level ramp deck | **Stays dropped.** Southbound traffic from the parkway uses the Edgewood Avenue on-ramp, 2.3 km by street | The core found 29 to 46 % at its ends; nothing in stage 1 changes that |
| 7 | North Avenue | [(-7, -1400)](https://www.google.com/maps/@33.77318,-84.39058,17z) | SB off (exit 249D) to Williams Street; NB on from Spring Street | **Half diamond facing north.** Restore the SB off-ramp: (-20, -1665) to (-7, -1427) to (-7, -1400) to Williams Street at (-12, -1283). Its last piece is in the core and is dropped today by the edit "a ramp from the northbound I-75 beyond the map's north edge down to Williams Street" (`motorway_link -7,-1400>-12,-1283`): remove that edit. **Not built yet:** the same holds; the piece from (-20, -1665) to (-6, -1427), a dead end without it, is dropped (section 6) | The edit's reason was that the ramp came only from off the map (it is a southbound exit, not a northbound one). It now has its whole length |
| 8 | 10th Street | [(-65, -2331)](https://www.google.com/maps/@33.78154,-84.39120,17z) | NB off to Williams Street, SB on from Techwood Drive; ramps from the north onto Techwood Drive | **Half diamond facing south, on the frontage streets.** NB off (exit 250): (-24, -1893) to Williams Street at (-8, -2181). SB on: 10th Street and Techwood Drive at (-103, -2332) to SB at (-65, -2091). Dropped: the two ramps that arrive on Techwood Drive from I-75 and I-85 north of the split. **Built:** the NB off takes Williams Street's place from 5th to 8th Street: (-24, -1893), (-12, -1955), (-6, -2010) to 8th Street at (-5, -2111); Williams Street there and a driveway are not built, and 6th Street ends at the cutting | The kept pair is real and simple, with no crossing. The dropped ones come only from off the chart |
| 9 | 14th Street | [(-90, -2891)](https://www.google.com/maps/@33.78657,-84.39147,17z) | A street bridge; its ramps all face north | **Bridge only** | Every ramp here comes from or leads to the split |
| 10 | 17th Street | [(-6, -3475)](https://www.google.com/maps/@33.79182,-84.39056,17z) | NB off (exit 251A) rising over the ramps to I-75; exits from the north; on-ramps to the north | **Terminal exit for NB.** (-32, -2637) to (-11, -2863) to (-8, -3203) to 17th Street at (-6, -3475), built two lanes wide for its whole length (the map gives one, then two). With the ramps to I-75 not built it crosses nothing and simply climbs from the cutting to the bridge in 870 m. All other ramps dropped. **Built:** it leaves where the carriageway turns west, at (-31, -3316), and climbs beside it to 17th Street at (-6, -3475), turning east; the carriageway ends at the exit (section 4) | It is the last real exit before the split and lands on the bridge that ends the district |
| 11 | The Brookwood split | north of [(-90, -3480)](https://www.google.com/maps/@33.79186,-84.39147,17z) | I-75 and I-85 part on flyovers | **Not built.** Both carriageways run to the 17th Street bridge and are closed under it. **Built:** southbound so; northbound ends at the 17th Street exit (decision 10) | The proposal's choice, kept: a stack of flyovers that leads only outward |
| 12 | Jackson Street | [(1498, 46)](https://www.google.com/maps/@33.76019,-84.37431,17z) | A street bridge over the parkway | **Bridge only**, drivable from Highland Avenue (item R19) | The view |
| 13 | Boulevard | [(1707, 48)](https://www.google.com/maps/@33.76017,-84.37206,17z) | A signal junction with slip lanes | **Junction.** The slip lanes are folded into it | The standard's short-split rule |
| 14 | Randolph Street and Highland Avenue | [(2096, -29)](https://www.google.com/maps/@33.76086,-84.36785,17z), [(2180, -81)](https://www.google.com/maps/@33.76133,-84.36694,17z) | Two street bridges over the parkway | **Bridge only**, each kept for its deck and 60 m each side. **Built:** with the ring charted (section 2) both run on into the neighbourhood | They are what makes the parkway read as a road below the neighbourhood. If the parkway cannot be lowered under them (section 6), Randolph Street is cut at the park's edge on both sides and Highland Avenue alone is bridged |
| 15 | The Freedom Park fork | [(2819, -398)](https://www.google.com/maps/@33.76418,-84.36004,17z) | The parkway rises on two short decks over a loop that takes traffic from the north leg to the east leg | **Flat Y.** Eastbound, the road parts at (2819, -398): left up the north leg, right by (2953, -440) and (3148, -445) onto the east leg. The return from the east leg runs along the triangle's north side, (3312, -904) to (3018, -877), to the junction at Ralph McGill Boulevard (2957, -852). The loop (2958, -745) to (3148, -445) is dropped, and with it both decks. **Built:** so, with a 226 m roof record over the parkway west of the fork taken out; the parkway goes down just east of Boulevard and runs 6.2 m below the street under Randolph Street and Highland Avenue to the fork (nothing meets it in between); the east leg's link climbs at about 5 % to street level by (2953, -440), the north leg reaches it at Ralph McGill Boulevard (2952, -852) | The loop serves one movement (from Ponce de Leon Avenue toward Moreland Avenue) that Ponce de Leon Avenue itself now serves. Without it nothing passes under the parkway, so a deck there would cross nothing |
| 16 | Ralph McGill Boulevard and North Avenue on the north leg | [(2952, -852)](https://www.google.com/maps/@33.76825,-84.35860,17z), [(2873, -1168)](https://www.google.com/maps/@33.77109,-84.35946,17z) | Signal junctions | **Junction** | |
| 17 | Ponce de Leon Avenue at the north leg | [(2827, -1471)](https://www.google.com/maps/@33.77381,-84.35995,17z) | A T junction with one slip lane | **Junction** | |
| 18 | North Highland Avenue on the east leg | [(3514, -945)](https://www.google.com/maps/@33.76909,-84.35253,17z) | A signal junction | **Junction** | |
| 19 | Moreland Avenue at the east leg | [(3838, -1045)](https://www.google.com/maps/@33.76999,-84.34903,17z) | A T junction | **Junction** | |

What the Connector gives a driver after this, counting the core: going north, on at Fulton Street, MLK Drive, Irwin
Street and Spring Street, off at Edgewood Avenue, Irwin Street (and on to the parkway), Pine Street, 10th Street and
17th Street; going south, on at 10th Street, Williams Street and Edgewood Avenue, off at North Avenue, Williams
Street, John Wesley Dobbs Avenue, MLK Drive and Fulton Street.

## 4. Where the roads end

The rules are the proposal's (section 2). First the designed ends, then the rule for all the others.

### The Connector

| End | Position | Closure |
|---|---|---|
| NB main line, north | gore at [(-31, -3316)](https://www.google.com/maps/@33.79039,-84.39084,17z) (built; planned at (-32, -2637)) | A work-zone taper from 14th Street (z -2900) moves all lanes right into the exit: barrels, an arrow board, "All traffic must exit". Built: the carriageway ends at the gore and the exit carries it on; nothing of it runs on to the bridge |
| SB main line, north | under the bridge at [(-150, -3440)](https://www.google.com/maps/@33.79150,-84.39212,17z) | A concrete barrier under the 17th Street bridge. No ramp reaches the 1.3 km from here to the 10th Street on-ramp, so nothing else is needed. Whether traffic runs on it is the engine's choice; if it does, it starts under the bridge, out of sight |
| SB main line, south | gore at [(140, 1620)](https://www.google.com/maps/@33.74605,-84.38899,17z) | The same taper, started under the Memorial Drive deck (z 1500), into exit 246. Barrels at the gore; the carriageway beyond is drawn, empty, to a barrier under the Fulton Street bridge and 120 m on |
| NB main line, south | under the Fulton Street bridge at [(-90, 2080)](https://www.google.com/maps/@33.74192,-84.39147,17z) | A barrier under the bridge. The carriageway from there to the on-ramp's merge at (222, 1586) is drawn and empty |
| I-20, both ways | the circle's edge near [(-350, 1690)](https://www.google.com/maps/@33.74542,-84.39428,17z) and [(470, 1880)](https://www.google.com/maps/@33.74371,-84.38542,17z) | No closure: no ramp reaches it. It runs on into the backdrop, and its traffic, if any, is scenery |

### Streets, designed

| Street | Position | Closure |
|---|---|---|
| Fulton Street, west | [(-225, 2080)](https://www.google.com/maps/@33.74192,-84.39293,17z) | Barrier line 65 m west of the SB ramp's end, before Pulliam Street |
| Fulton Street, east | [(330, 2083)](https://www.google.com/maps/@33.74189,-84.38693,17z) | Barrier line 75 m east of Capitol Avenue |
| Capitol Avenue, south (it becomes Hank Aaron Drive) | [(254, 2160)](https://www.google.com/maps/@33.74120,-84.38776,17z) | Barrier line 75 m south of Fulton Street, at the stadium car parks' gate |
| Memorial Drive, both ways | [(190, 1524)](https://www.google.com/maps/@33.74691,-84.38845,17z), [(330, 1526)](https://www.google.com/maps/@33.74689,-84.38693,17z) | Barrier lines 60 m each side of Capitol Avenue |
| 17th Street, west | [(-300, -3400)](https://www.google.com/maps/@33.79114,-84.39374,17z) | Barrier line at the bridge's west end, at its first junction. The bridge is charted to its far side, never cut in the middle |
| Peachtree Street, north | [(415, -3495)](https://www.google.com/maps/@33.79200,-84.38602,17z) | Road-works barrier line 60 m past 17th Street. The most visible closure in Midtown; it is the first to come down when Midtown grows north |
| West Peachtree and Spring Streets, north | [(252, -3560)](https://www.google.com/maps/@33.79258,-84.38778,17z), [(118, -3560)](https://www.google.com/maps/@33.79258,-84.38922,17z) | Barrier lines 50 m past 17th Street |
| Piedmont Avenue, north | [(1230, -3107)](https://www.google.com/maps/@33.78851,-84.37721,17z) | Barrier line at the outline, just past 15th Street, where the map's Piedmont ends |
| 15th Street, east | Piedmont Avenue [(1223, -3100)](https://www.google.com/maps/@33.78845,-84.37729,17z) | Ends at its junction with Piedmont Avenue |
| 10th Street, east | [(1030, -2360)](https://www.google.com/maps/@33.78180,-84.37937,17z) | Barrier line 60 m east of Piedmont Avenue, at the park's corner |
| 12th and 14th Streets, east | [(1100, -2650)](https://www.google.com/maps/@33.78441,-84.37861,17z), [(1145, -2884)](https://www.google.com/maps/@33.78651,-84.37813,17z) | End at Piedmont Avenue against the park: real ends, no closure |
| 10th and 14th Streets and the 5th Street bridge, west | [(-175, -2330)](https://www.google.com/maps/@33.78153,-84.39239,17z), [(-185, -2890)](https://www.google.com/maps/@33.78656,-84.39250,17z), [(-175, -1812)](https://www.google.com/maps/@33.77688,-84.39239,17z) | Barrier lines 40 m west of Techwood Drive, at the campus edge |
| Jackson Street, south | [(1498, 165)](https://www.google.com/maps/@33.75912,-84.37431,17z) | Barrier line 100 m south of the bridge |
| Boulevard, south | [(1707, 165)](https://www.google.com/maps/@33.75912,-84.37206,17z) | Barrier line 110 m south of the parkway |
| Ponce de Leon Avenue, east | [(3910, -1475)](https://www.google.com/maps/@33.77385,-84.34825,17z) | Barrier line 65 m east of Moreland Avenue |
| Moreland Avenue, north and south | [(3844, -1540)](https://www.google.com/maps/@33.77443,-84.34896,17z), [(3838, -975)](https://www.google.com/maps/@33.76936,-84.34903,17z) | Barrier lines 65 m north of Ponce de Leon Avenue and 70 m south of the parkway's end |

Gone with the ring charted (section 2): Highland Avenue east before Boulevard, Boulevard north of the parkway,
Randolph Street and Highland Avenue each side of their bridges, Ralph McGill Boulevard, North Avenue and North
Highland Avenue across the parkway's legs, and Boulevard and Monroe Drive and North Highland Avenue at Ponce de Leon
Avenue. Those streets run on inside the map, and where one leaves the chart further on, the rule below closes it at
the outline. Ralph McGill Boulevard ends at the north leg's junction (2952, -852): a real end, no closure.

### Every other street

`area-vs-osm.mjs` lists every real road that crosses the charted outline with its class and place (230 in all): 114 of them
are local streets. They follow the rule by class with no design of their own: a street is built to the outline (40
to 80 m past its last charted junction) and closed with a road-works barrier line, or ends at a park edge, car park
or gate where the map has one within that distance. A ramp that leaves the chart is dropped. The core's own edge
keeps its present wall until the edge module replaces it; where a new part continues a core road (the Connector,
Peachtree, West Peachtree, Spring, Juniper and Piedmont northward, Ponce de Leon Avenue and the parkway eastward,
Capitol Avenue southward) the end is gone.

## 5. Named starts

| Name | Position | Heading | Why |
|---|---|---|---|
| Downtown | [(1155.5, 650)](https://www.google.com/maps/@33.75476,-84.37801,17z) | -0.046 | The present spawn: Fort Street at Edgewood Avenue, facing north |
| Midtown | [(594.6, -2250.2)](https://www.google.com/maps/@33.78081,-84.38406,17z) | -0.112 | Peachtree Street just south of 10th Street, facing north, the towers of item S3 ahead |
| Freedom Parkway | [(2300.4, -157.3)](https://www.google.com/maps/@33.76202,-84.36565,17z) | 2.14 | The westbound carriageway in the park, facing west-south-west, the skyline of item S8 ahead |
| Capitol Avenue | [(253.3, 2000)](https://www.google.com/maps/@33.74263,-84.38773,17z) | -0.01 | Capitol Avenue just north of Fulton Street, facing north: the I-20 deck, then the Capitol, with the Fulton Street on-ramp 300 m behind for the freeway arrival of item S6 |

Each point is on the nearest lane going its way (the lanes as traffic builds them), its heading the lane's; Downtown
stays the default spawn, 1.3 m from its lane.

## 6. What was checked, and what still needs a look

**Checked from OpenStreetMap** (through the repository's `overpass()`, cached): the centre lines; every ramp's two
ends and what it joins, by the ways' shared nodes; which road is over which at every crossing, from the map's layer
and bridge tags; one-way directions; tower heights from the map's `height` and `building:levels`; that no track is
above ground in the new parts; and, on the baked core, the routes of items R16 and R17 by a search over its roads.

**Looked at on Google Maps** (map view only, four places): the I-20 interchange and Capitol Avenue's straight run
over it; the fork round the park; the frontage streets and bridges from 14th to 17th Street; 10th Street's two
ramps. All four agree with OpenStreetMap.

**Not checked, and needing a Google Maps look (satellite or Street View) or a person:**

- Nothing was looked at in satellite or Street View. The feel rows (F1 to F8) and the views (S6 to S9) are from
  general knowledge of the city.
- The places of items S12 and S13 and the middle metro station of item L8 are from memory.
- Whether the 17th Street ramp really passes under the 14th Street bridge beside the carriageway, and what the 5th
  Street bridge looks like from below.
- The old rail line, now a trail, that crosses Ponce de Leon Avenue beside the market building and passes the
  parkway near (2330, -170): OpenStreetMap shows no track there. Its bridge over Ponce was drawn from photographs (`warehouse-yard`): the
  map's trail stops at the two kerbs and the ground has no bank there, so the ramps up to it are ours, steeper and shorter
  than the real bank. The bridges by the parkway were not looked at.
- Lane counts were read but not designed: the map gives 5 to 8 lanes a carriageway and changes every few hundred
  metres.

**Open questions for the build:**

- **The parkway under its three street bridges.** Jackson Street, Randolph Street and Highland Avenue pass over the
  parkway, and Boulevard, between them, meets it at street level. On flat ground that asks for the Connector's
  cutting rule on a `trunk` road: down under Jackson Street, up to Boulevard in 209 m (about 3 %), down again under
  Randolph Street in 390 m. Decision 14 has the fallback. (Written before the city had its real ground, which already
  falls under these streets: ATLANTA_METRO.md, "Hills".)
- **I-20 over the cutting, Capitol Avenue over I-20.** Three levels within 200 m: the Connector lowest, I-20 at
  street level over it, Capitol Avenue rising about 6.5 m over I-20 between Memorial Drive and Fulton Street (280 m
  each way, about 2.5 %). Decision 1 has the fallback.
- **Decision 5** changes the core's edit list and has not been built or run through the bridge gate.
- **The terminal exits** put a whole carriageway into a two-lane ramp. If traffic queues there, thin the traffic
  that is spawned toward a closed end. **Checked:** with the edge's taper from 10th Street no queue forms (section 6).

### Stage 1 as built (9 December 2026)

The map is the core and the eight new parts of `samples/atlanta-drive/area.json`, baked with `--add`, and the 35 edits
of `samples/atlanta-drive/map-edits.json` (17 new). Checked:

- **`npm run map:check`**: the standard, bridges, rail, deck barriers, overlaps, merges, roadside and `smooth` pass.
  The first build failed `smooth` on three steps no edit of the map could move; they were the engine's and are fixed
  there (CHANGELOG), with no new exemption:
  - 6.8 cm on the Connector at (1007, 968), at the mouth of its dip under Leonard Tate Street, and 28 cm and 15 cm at
    the ends of Leonard Tate's deck at (1012, 927) and (1017, 932), in the core map too. The cutting's outline (1 m
    cells) and floor (2 m lattice) were laid from the world's origin, so the steps moved with the place the world is
    built round (the test builds Atlanta round the main road nearest the bounds' centre, the game round its spawn)
    and with the map's size. They are now laid from the Downtown spawn in the bake frame (`ATL_ROADS.cut.at`), the
    grid the game always had: the mouth is the same on the core map and on this one, round either origin. A deck's
    clearance is sampled every 3 m, and a span of exactly 6 m between two cuts came out as two or three samples by
    rounding, which left Leonard Tate's deck ends 28 cm off the street; it is two at any origin. The cutting's outline
    now also keeps a road's paving for its margin past an end where another road goes on. The worst step there is
    now 3.9 cm at (1010, 966), under the cutting's 5 cm limit.
  - 6.5 cm on Ralph McGill Boulevard at (2947, -845): the north leg stayed down from the fork until its first street,
    so its mouth ended on the junction and the street's last 6 m became a deck 8 to 10 cm under the street drawn on
    the ground. A main line a street joins now stays up until its cutting would clear the street's paving. The same
    rule takes out three short decks that carried Boulevard over the parkway at (1707, 48) in the game (R18: street
    level).
  - 1.1 cm on I-20's eastbound deck at (274, 1839): not the other carriageway's barrier but the deck's own underside
    collider, an axis-aligned box round a diagonal piece on the 7 % descent, whose corner reached past the piece's ends
    where the deck is lower. Its top now stays under the deck over the box's whole reach; eight of Chicago's known
    places were the same fault and are gone from `test/road-smoothness.mjs`.
  - Once the test built the game's cutting, `test/roadside.mjs` found a median barrier across Jackson Street's deck
    at (1496, 46), where the median between the parkway's carriageways is at ground level under the street: the game
    had it all along. The freeway kit now keeps a median open under a street's deck at its height.
- **Against OpenStreetMap** (`tools/checks/area-vs-osm.mjs`, the whole stage and the edited interchanges): 10 real
  roads left out (the dropped ramps), Williams Street narrower than its lanes in two places beside the 10th Street
  exit, and 51 m of the Fulton Street on-ramp off the real line at (192, 1636), where it is kept apart from the
  carriageway.
- **Driven by script** (the production build, autopilot, traffic on): the Connector from Fulton Street to 17th Street
  (6.6 km) and Midtown to the parkway's fork (4.6 km). The car stops only behind traffic. The jams: the core's own, at
  the same places on the old map; the Fulton Street on-ramp, whose cars stopped at a dead end 43 m past the nose (an
  engine fault, fixed: CHANGELOG); the northbound queue before the 17th Street exit, where six lanes went into two at
  the gore; and the Northeast Expressway north of the 17th Street bridge, which ran to the chart's edge with nothing
  to end it. The edge work ends both: its taper moves every lane into the exit from 10th Street, and with the traffic
  in the page (`?noworker=1`) a 321 s drive found no car stopped on the Connector between 10th Street and the gore,
  and at most two waiting at the exit's end on 17th Street. Driven again with the ring open and the drives ending
  before the closures: the Connector from Fulton Street's on-ramp to the 17th Street exit in 328 s (314 s on a phone),
  Midtown to the fork in 339 s, stopped only behind traffic; the queue on Boulevard at the parkway's junction
  (1707, -105 to 35) was in every Midtown drive, before the edge too. The parkway's two carriageways make Boulevard
  two junctions 14 m apart, (1707, 41) and (1707, 55), and both took the signal drawn at (1707, 55); but the parkway,
  a trunk road, drove through on Boulevard's green (no road of trunk class or above stopped at a signal), and nothing
  held a car in the 14 m between the crossings, so a car turning or stopped in the median held Boulevard behind it,
  and the parkway's opposed left turns there could lock for good. Fixed in the engine for every divided road's
  junction (CHANGELOG): one signal over both crossings, a way through the median one movement, the parkway stopping
  at the light. Driven again with the traffic in the page: Midtown to the fork in 372 s; on Boulevard the car stopped
  once, behind cars at the red light at Highland Avenue (1709, -113), and crossed the parkway without stopping.
- **The Beltline Eastside Trail** crosses the parkway at the fork (2860, -420). The map has the parkway on bridges
  over it; the game holds the parkway in its cutting there and builds no footbridge, so the trail ends either side
  of it, at (2858, -458) and (2858, -404): the edit `gap` leaves the 54 m between out of the map (before, the trail
  stopped at the cutting's walls in the game and lay on the fork's ramp in `test/ground.mjs`, which builds no cutting).
- **The land inside the ring.** The bake fills holes in the outline (`tools/bake-map.mjs` `outline`; the engine's
  outline has none), and the core, the parkway, the fork and Ponce de Leon Avenue enclose two pieces that no part
  names: 1.49 km² between x 1410 and 2830, z -1380 and -90, and 0.25 km² between the east leg, Moreland Avenue and
  Ponce (x 2970 to 3750). They are charted and drivable: 36 km of road and 1110 buildings. Section 4's closures for
  the strips now stand 130 to 490 m inside the map and cut through streets: Boulevard north of the parkway
  (1707, -70), Highland Avenue (1657, -85), the north side of the Randolph Street bridge and the west side of the
  Highland Avenue bridge, Ralph McGill Boulevard west of the north leg (2848, -807), North Avenue on both sides of
  it, Boulevard south of Ponce (1786, -1387), and North Highland Avenue between the east leg and Ponce (3512, -1055
  and -1403). Decided: the land is kept and those closures are out (sections 2 and 4).
- **Freedom Parkway east of Boulevard under a lawn.** In the game the parkway's carriageways went down into their
  cutting from Boulevard (decision 15) under an unbroken lawn: the lawn, the parks, car parks and plazas were draped
  over the cutting and only a triangle whose centre lay inside it was dropped, and a lawn triangle is a 500 m cell.
  OpenStreetMap has the parkway below the streets there, so it stays lowered; every draped layer is now cut along the
  cutting's outline (`Cutting.js` `outsideCut`) and the cutting is open with its walls from Boulevard east.
  `tools/checks/buried-roads.mjs` found the same over the Connector, its ramps and the Northeast Expressway (138
  places of road under ground, 159 of car parks drawn into the cutting beside a road); none is left but a 0.5 m wall
  without a collider beside the Spring Techwood Connector's deck at (38.5, -569.9) (docs/CHECKS.md).
- **The designed ends** (`samples/atlanta-drive/edges.json`) on this map: both tapers place, and every barrier places
  or is the rule's own closure. Piedmont Avenue north was 60 m past the outline (the map's Piedmont ends 4 m past
  15th Street, at (1232, -3109)); it is now on the outline.

**Left for later:** the North Avenue southbound exit (decision 7): put the core's way `motorway_link -7,-1400>-12,-1283`
(points (-6.6, -1400), (-7.9, -1345), (-10.8, -1296.3), (-12.1, -1283.4); `l` 2, `o` 1, `w` 10.5; commit f4664d4)
back in the core map, remove the core edit "a ramp from the northbound I-75 beyond the map's north edge down to
Williams Street", bake `--add` again and drop the stage edit that removes the piece (-20, -1665) to (-6, -1427).
Decision 5 the same way. A trail bridge over the parkway's cutting. The 17th Street exit's gore moved to
(-31, -3316): the closure plan of section 4 follows it.

## 7. Where this departs from the proposal

- **Ponce de Leon Avenue and 430 m of Moreland Avenue are added.** The proposal says the parkway "ends on real
  streets, so it needs no closure". That holds only if those streets are charted: otherwise each leg ends at a T
  junction with a barrier on both arms, a dead end 3 km from the core. With Ponce de Leon Avenue the parkway becomes
  a loop: out by the parkway, back by Ponce to Peachtree Street. It adds about 2.9 km of main street. If that is too
  much for stage 1, keep only its east part (x 2700 to Moreland Avenue), which still joins the two legs.
- **No ramp to I-20.** The proposal keeps "one clear off and on each way" there. Each would lead only to a closure
  on I-20 within 400 m; the turn-round is Fulton Street instead.
- **The 17th Street bridge crosses north of the split**, not over the Connector: the Connector's name ends at
  z -3316 and the bridge is at z -3440, over I-85 and I-75 just after they part. The design carries both
  carriageways to the bridge and closes them under it, which hides the ends.
- **The Connector's charted ends are not where a car can drive to.** The last real exits are 800 m short of the
  north end (17th Street's ramp leaves at 12th Street) and 500 m short of the south end. Southbound, the only way on
  in Midtown is 10th Street; the 1.3 km of southbound freeway north of it is scenery.
- **The I-20 crossing is at (60, 1720)**, about 2.2 km south of the centre and 320 m past the core's edge.
