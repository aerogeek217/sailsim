# Sunfish on Waynewood Lake

A sailing simulator for a Sunfish, set on Waynewood Lake in Pennsylvania. It runs in a desktop browser and builds to one HTML file that works offline.

**To sail:** download `dist/sunfish-waynewood.html` and open it in Chrome, Edge, Firefox or Safari.

## Controls

| Key | What it does |
| --- | --- |
| A / D or left / right | Steer |
| W / S or up / down | Let the sail line (mainsheet) out / pull it in |
| Q / E | Raise / lower the daggerboard |
| Shift | Finer control while held |
| F | Steer with the mouse, work the sail line with the scroll wheel |
| G | Race other Sunfish |
| C, or 1 to 7 | Change the view |
| T | Training aids |
| M | Bigger map |
| Space | Right the boat after a capsize |
| R / P / H | Restart (the race too, if there is one) / pause / hide the panels |

The sail line also works by dragging the blue dot at the end of the boom on the helm dial, and Settings can trim the sail for you.

Set the wind by dragging the handles on the lake map: the numbered arrow for direction and speed, the white dots for how far it shifts, the large orange dot for gust strength and the small one for how often gusts come. The boat and both buoys can be dragged too.

## Racing

Press **Race** (or G), pick one to seven opponents, their skill and the number of laps, and start. The course is laid for the wind you've set: a start line, an orange buoy upwind and a yellow one just below the line. You have a minute to get ready, then go up to the orange buoy, round it on your left, and back down across the line. The panel shows the clock, your place and the gaps.

The other boats run on the same physics as yours, with a coarser hull. They time their starts, pick their tacks, react to wind shifts, sail in each other's wind shadows and give way when they should. Hitting someone you should have kept clear of, or a buoy, costs one full penalty turn. The rules are a simplified version of the real ones: port and starboard, windward and leeward, overtaking, tacking and room at the buoy.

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
- `src/race.js`: the course, the rules, the scoring and the computer sailors.
- `src/polar.js`: best speeds and angles, and the automatic sail trim.
- `src/main.js`, `src/ui.js`, `src/cameras.js`, `src/audio.js`: the game loop, controls, panels, views and sound.
- `src/gfx/`: everything drawn in 3D. `boatmodel.js` is the hull, rig and sail cloth, `sailor.js` the sailor, `flow.js` the airflow view, `aids.js` the other training aids, and `fleet.js` the other boats and the start line.
- `data/lake.json`: shoreline, terrain, trees and buildings, already packed. `tools/pack_data.py` shows how it was made; the original map downloads it reads are not in this repository.
- `tools/`: the build and the tests.

## Tests

```bash
npm test
```

runs the main sailing checks. There are also `npm run test:lake` (an autopilot sails the real lake), `test:capsize`, `test:flow`, `test:arm`, `test:course` (a race course fits for every wind direction), `test:race` (a whole race with every boat sailed by the computer), `test:page` and `test:page-race`. The two page tests use the built page through a real browser and need Playwright installed separately. `tools/races.sh` runs several races side by side. The other `tools/test_*.mjs` files can be run directly with `node`.

## Known limits

- The lake's depth is invented; no depth survey was available.
- Tacking works up to about 16 knots of wind if the sail is kept in. At 19 knots the boat stalls partway through, which may be stricter than a real Sunfish.
- In the airflow view, the streamlines and the vortices off the top of the sail and the boom are sized from the lift the simulator calculates. The eddies behind a stalled sail are an illustration. None of it has been compared with real measurements.
- Speeds, angles and hull shape come from class dimensions, photos and general sailing knowledge, not from instrumented tests of a real boat.
- The computer sailors still bump each other a few times in a crowded race, and now and then one of them needs a while to get away after a bad start or a penalty.
- The other boats' wakes are only drawn when they're close to you, and their sails and sailors are drawn in less detail.
- Performance on real graphics hardware has not been measured. The page adjusts its own detail, and Settings can override it.

## Ideas for later

- Racing against another person
- Water flow around the daggerboard and rudder

## Credits

Map data © OpenStreetMap contributors, ODbL 1.0. Terrain and tree canopy: USGS 3DEP. Aerial imagery: USDA NAIP. Buildings: USA Structures (FEMA/ORNL). [three.js](https://threejs.org) is MIT licensed. Barlow Semi Condensed © The Barlow Project Authors, SIL Open Font License 1.1.
