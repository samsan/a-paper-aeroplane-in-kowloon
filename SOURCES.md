# Kowloon Walled City, 1987

Run `python3 -m http.server 8000` in this folder and open http://localhost:8000

Tests: `deno run --allow-read tools/test_flight.js`
Rebuild the plan: `python3 tools/trace_plan.py Streets_in_Kowloon_Walled_City.jpg data/plan.json overlay.png`

## Sources

| What | Source | Licence |
|---|---|---|
| Streets and building lots (`data/plan.json`) | [Streets in Kowloon Walled City](https://commons.wikimedia.org/wiki/File:Streets_in_Kowloon_Walled_City.jpg), Wikimedia Commons | CC BY-SA 4.0, which also applies to `data/plan.json` |
| Roads, position of the South Gate | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | ODbL |
| Massing and surroundings (reference only) | [1989 aerial](https://commons.wikimedia.org/wiki/File:Kowloon_Walled_City_-_1989_Aerial.jpg) and [bronze model](https://commons.wikimedia.org/wiki/File:Kowloon_Walled_City_Statue.jpg), Wikimedia Commons | CC BY-SA |
| Area, population, storeys, Kai Tak height cap | [Wikipedia](https://en.wikipedia.org/wiki/Kowloon_Walled_City) | CC BY-SA |
| Yamen, park, remains | [LCSD, Hong Kong Government](https://www.lcsd.gov.hk/en/parks/kwcp/historical.html) | reference only |
| Slope of the alleys | [City of Darkness](https://cityofdarkness.co.uk/?p=387), via a search summary | reference only |
| three.js 0.187 (`vendor/`) | [threejs.org](https://threejs.org) | MIT |

## Model against the record

| | Record | Model |
|---|---|---|
| Year | 1987 government survey, about 33,000 people | 1987 |
| Site area | about 2.6 ha | 2.51 ha |
| Buildings | about 350 (sources range from 300 to 500) | 329 |
| Tallest | 14 storeys | 14 storeys |

## Estimated, not documented

- **Height of each building.** Set by zone from the photographs, with random variation inside each zone.
- **Slope.** Uphill to the north is documented; the 6 m rise is a guess.
- **Some lot lines.** Where the plan's lines are dashed or hidden by lettering, large blocks were subdivided automatically.
- **Covered alleys.** The narrow alleys are built over from the third storey up; which ones really were is not recorded on the plan.
- **Colours, balconies, rooftop huts, tanks and aerials.** Typical of the photographs, placed at random.
- **Surroundings.** Roads are real; buildings, hill, park layout and runway are approximate.
