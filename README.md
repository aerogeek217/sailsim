# Sunfish on Waynewood Lake

A sailing simulator for a Sunfish, set on Waynewood Lake in Pennsylvania. It runs in a desktop browser and builds to one HTML file that works offline.

**To sail:** download `dist/sunfish-waynewood.html` and open it in Chrome, Edge, Firefox or Safari.

## Controls

| Key | What it does |
| --- | --- |
| A / D or left / right | Steer |
| W / S or up / down | Let the sail out / pull it in |
| Q / E | Raise / lower the daggerboard |
| Shift | Finer control while held |
| F | Steer with the mouse |
| C, or 1 to 7 | Change the view |
| T | Training aids |
| M | Bigger map |
| Space | Right the boat after a capsize |
| R / P / H | Restart / pause / hide the panels |

Set the wind by dragging the handles on the lake map: the numbered arrow for direction and speed, the white dots for how far it shifts, the large orange dot for gust strength and the small one for how often gusts come. The boat and both buoys can be dragged too.

## Building it

Needs Node 22 or later.

```bash
npm ci
```

```bash
npm run build
```

That writes `dist/sunfish-waynewood.html`. After changing the hull, foils, sail or sailor, run `npm run build:polar` instead, which also recalculates the table of best speeds and angles in `data/polar.json`.

## How it's laid out

- `src/boat.js`: the physics. Buoyancy, sail, daggerboard, rudder, hull drag, planing, the sailor's balance, capsizing and righting.
- `src/wind.js`, `src/waves.js`, `src/lake.js`: gusts and tree shelter, waves, and the lake's shape.
- `src/polar.js`: best speeds and angles, and the automatic sail trim.
- `src/main.js`, `src/ui.js`, `src/cameras.js`, `src/audio.js`: the game loop, controls, panels, views and sound.
- `src/gfx/`: everything drawn in 3D. `flow.js` is the airflow view and `aids.js` the other training aids.
- `data/lake.json`: shoreline, terrain, trees and buildings, already packed. `tools/pack_data.py` shows how it was made; the original map downloads it reads are not in this repository.
- `tools/`: the build and the tests.

## Tests

```bash
npm test
```

runs the main sailing checks. There are also `npm run test:lake` (an autopilot sails the real lake), `test:capsize`, `test:flow` and `test:page`. The last one uses the built page through a real browser and needs Playwright installed separately. The other `tools/test_*.mjs` files can be run directly with `node`.

## Known limits

- The lake's depth is invented; no depth survey was available.
- Tacking works up to about 16 knots of wind if the sail is kept in. At 19 knots the boat stalls partway through, which may be stricter than a real Sunfish.
- In the airflow view, the streamlines and the vortices off the top of the sail and the boom are sized from the lift the simulator calculates. The eddies behind a stalled sail are an illustration. None of it has been compared with real measurements.
- Speeds, angles and hull shape come from class dimensions, photos and general sailing knowledge, not from instrumented tests of a real boat.
- Performance on real graphics hardware has not been measured. The page adjusts its own detail, and Settings can override it.

## Ideas for later

- Racing against computer-sailed Sunfish
- Water flow around the daggerboard and rudder

## Credits

Map data © OpenStreetMap contributors, ODbL 1.0. Terrain and tree canopy: USGS 3DEP. Aerial imagery: USDA NAIP. Buildings: USA Structures (FEMA/ORNL). [three.js](https://threejs.org) is MIT licensed. Barlow Semi Condensed © The Barlow Project Authors, SIL Open Font License 1.1.
