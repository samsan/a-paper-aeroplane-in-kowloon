# Kowloon Walled City, 1989

Run `python3 -m http.server 8000` in this folder and open http://localhost:8000

| Address | Shows |
|---|---|
| `?view=park`, `yamen`, `rooftops`, `lo-yan-street`, `tung-tau-tsuen-road` | one of the five starting points |
| `?view=aerial` | a still from the camera of the 1989 aerial photograph |
| `?time=night` | starts at night (key `N` in flight) |
| `?quality=ultra` | for strong graphics cards |

Tests: `deno run --allow-read tools/test_flight.js`

## Rebuilding the data

| File | Command |
|---|---|
| `data/terrain.*` | `python3 -I tools/make_terrain.py Whole_HK_DTM_5m.zip data` |
| `data/plan.json` (after the terrain) | `python3 -I tools/trace_plan.py Streets_in_Kowloon_Walled_City.jpg data/plan.json overlay.png` |
| `data/survey.json` | `python3 -I tools/survey.py data` |
| `data/osm.json` | `python3 -I tools/osm_extract.py data MAP.json...` |
| `assets/` | `sh tools/fetch_assets.sh EMPTY_FOLDER`, `python3 -I tools/pack_assets.py EMPTY_FOLDER assets`, `python3 -I tools/make_signs.py assets` |
| `data/light-*.bin.gz` (last: after any change to the plan, the layout or the lamps) | `deno run --allow-read --allow-write tools/bake_light.js` |

## Sources

| What | Source | Licence |
|---|---|---|
| Streets and building lots (`data/plan.json`) | [Streets in Kowloon Walled City](https://commons.wikimedia.org/wiki/File:Streets_in_Kowloon_Walled_City.jpg), Wikimedia Commons | CC BY-SA 4.0, which also applies to `data/plan.json` |
| Terrain (`data/terrain.*`) | [Digital Terrain Model, 5 m grid](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm), Lands Department, Hong Kong | terms of DATA.GOV.HK |
| Carpenter Road, Tung Tau Estate towers (`data/osm.json`) | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | ODbL |
| Surfaces, leaves, sky (`assets/`) | [Poly Haven](https://polyhaven.com) | CC0 |
| Shop signs (`assets/signs.webp`) | made by `tools/make_signs.py` with the Noto CJK fonts; generic trades, invented names | |
| three.js 0.187 (`vendor/`) | [threejs.org](https://threejs.org) | MIT |

Photographs, used to measure and compare, never as textures (all on Wikimedia Commons, licence on each page):
[aerial 1989](https://commons.wikimedia.org/wiki/File:Kowloon_Walled_City_-_1989_Aerial.jpg),
[aerial 1973](https://commons.wikimedia.org/wiki/File:KWC_-_1973_Aerial.jpg),
[south side 1975](https://commons.wikimedia.org/wiki/File:KWC_-_1975.jpg),
[from the park 1991](https://commons.wikimedia.org/wiki/File:Kowloon_Walled_City_-_1991.jpg),
[Tung Tau Tsuen Road 1991](https://commons.wikimedia.org/wiki/File:Kowloon_Walled_City_1991.jpg),
[alley](https://commons.wikimedia.org/wiki/File:KWC_-_Alley.jpg),
[night](https://commons.wikimedia.org/wiki/File:KWC_-_Night.jpg),
[yamen](https://commons.wikimedia.org/wiki/File:KWC_Yamen1.JPG).
Also consulted: [Wikipedia](https://en.wikipedia.org/wiki/Kowloon_Walled_City) for area, population and storeys, LCSD, [history](https://www.lcsd.gov.hk/en/parks/kwcp/historical.html) and [yamen](https://lcsd.gov.hk/en/parks/kwcp/yamen.html), and [Gwulo](https://gwulo.com/node/58926) for the yamen,
[National Geographic](https://www.nationalgeographic.com/history/article/kowloon-walled-city-history) and [M+](https://www.mplus.org.hk/en/magazine/exploring-kowloon-walled-city-photographic-journey/) for life on the roofs.

## How far to trust it

**Measured**
- Camera of the 1989 aerial, from 12 known points: mean error 1.1 m, worst 2.6 m. Everything below marked "aerial" was measured through it.
- Streets and lots, from the plan; walls straightened and corners squared, never narrowing an alley.
- Terrain: the ground falls about 13 m from north to south on the west side and 8 m on the east.
- Storeys of 41 lots along the fronts, counted on the aerial. The slabs to the north have 8 storeys.
- Roads of 1989, park paths, pavilions, amphitheatre, courts, footbridge, the rock face sprayed with concrete to the north-west: aerial.

**Deduced**
- Height of the other lots: on the aerial the roofs lie near one level, about 44 m above datum.
- Sun: azimuth 233.5 degrees, elevation 27.7, a late-January afternoon, from the shadows on the aerial.
- Yamen: three halls and two courtyards on the plan; grey bricks, tiled roofs, granite columns and the ALMSHOUSE lintel from photographs. The cannons, lanterns and red boards of today's park are left out: the cannons are listed among the relics found after the clearance, the others appear only in recent photographs.
- Roofs: dark sheets and slabs, extra storeys, sheds, shelters, washing and junk in about the mix of the aerial, each one placed at random.
- White street lamps: night photograph.
- Mix of caged balconies, glazed balconies, plain windows and blind walls on each side: from the photographs, then placed at random.

**Estimated**
- What each building looked like, one by one, away from the fronts that the photographs show.
- Which narrow alleys were built over, positions of huts, tanks, aerials, pipes, cables, signs, lamps, vehicles and shrubs.
- Lot lines where the plan is dashed or hidden by lettering; low buildings across the roads; blocks in the distance.

The paper plane is a dart folded from an A4 sheet: 29.7 cm long, 20 cm across.

| | Record | Model |
|---|---|---|
| Site area | about 2.6 ha | 2.62 ha |
| Buildings | about 350 (sources range from 300 to 500) | 336 |
| Tallest | 14 storeys | 14 storeys |
