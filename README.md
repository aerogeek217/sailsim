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

## Training aids

Press **T**. The ones that need explaining:

- **Air around the sail** solves the wind on a 3D grid round the sail while you sail (see below). Colour is speed and violet is spin. **Show it as smoke** lets smoke go upwind of the sail, which is better for watching eddies form. **Pressure on the sail** colours the cloth by the push at each spot.
- **Sail trim** marks the best boom angle and daggerboard height in green on the helm dial.
- **Coach** predicts the speed you would settle at as you are set now, and with each thing put right, then talks about whichever costs the most, with an amount and a direction. It also calls puffs before they arrive, calls wind shifts, and reviews each tack and jibe. It only knows about wind that is already on the water upwind of you, as a sailor watching for dark patches would.

## How the airflow is worked out

`src/air/air.c` solves the equations of moving air (incompressible flow with a standard model for turbulence smaller than a cell) on about 31,000 to 150,000 cells, finest round the sail at 32 to 16 cm. The sail is the cloth you see, belly, twist and all, and air may slide along it but not through it. The grid follows the boat, turns with the wind it feels, and includes the wind being slower near the water. It runs beside the game in its own thread and picks the finest grid the computer can keep up with. Everything drawn comes from the result; nothing is scripted.

`npm run test:air` compares it with theory and measurements. The settings are the same for every case. Lift and drag are the usual coefficients:

| Case | Solver | Measured or theory |
| --- | --- | --- |
| Flat plate, span 3, 5° | lift 0.32 | 0.31 (theory) |
| Flat plate, span 4, 5° | lift 0.36 | 0.36 (theory) |
| Flat plate, span 3, 10° | lift 0.65, drag 0.11 | 0.61, 0.12 |
| Flat plate, span 3, 15° (stalling) | lift **0.90**, drag 0.24 | 0.72, 0.20 |
| Flat plate, span 3, 20° | lift 0.82, drag 0.30 | 0.77, 0.32 |
| Square plate, 60° / 90° | push 1.19 / 1.13 | 1.15 / 1.15 |
| Laser sail, 30° (stalling) | lift **1.63**, drag 0.58 | 1.20, 0.55 |
| Laser sail, 40° | lift **1.28**, drag 0.79 | 1.08, 0.78 |
| Laser sail, 50° | lift 1.03, drag 1.00 | 0.94, 0.98 |
| Laser sail, 70° | lift 0.61, drag 1.41 | 0.56, 1.29 |
| Laser sail, 90° | lift 0.05, drag 1.50 | 0.08, 1.41 |
| Laser sail, 120° | lift −0.74, drag 1.33 | −0.62, 1.27 |

Bold marks the misses.

What it does not do: just round the stall it keeps the air attached a little too long, so lift reads high there. The hull, the mast, the sailor and other boats do not disturb the air; other boats' wind shadows reach it only as a weaker wind. Swirls smaller than about two cells are averaged away, so vortex cores look wider and softer than real ones.

The boat itself does not sail on this result directly. It uses a table of sail forces, which now follows the same wind-tunnel data past the stall, a rating-rule sail for the peak, and the solver below it. The two are compared in random sailing by the same test.

## Building it

Needs Node 22 or later.

```bash
npm ci
```

```bash
npm run build
```

That writes `dist/sunfish-waynewood.html`. After changing the hull, foils, sail or sailor, run `npm run build:polar` first. It takes several minutes: it sails the full simulation at every wind, angle and sailor weight to refill the table of best speeds in `data/polar.json`. After changing `src/air/air.c`, run `npm run build:air`, which needs clang with WebAssembly support; the compiled file is in the repository.

## How it's laid out

- `src/boat.js`: the physics. Buoyancy, sail, daggerboard, rudder, hull drag, planing, the sailor's balance, capsizing and righting.
- `src/wind.js`, `src/waves.js`, `src/lake.js`: gusts and tree shelter, waves, and the lake's shape.
- `src/race.js`: the course, the rules, the scoring and the computer sailors.
- `src/polar.js`: best speeds and angles, best trim, and the automatic sail trim.
- `src/coach.js`: the coach.
- `src/air/`: the airflow. `air.c` is the solver, `solver.js` feeds it, `live.js` keeps it in step with the boat, `worker.js` runs it in the background.
- `src/main.js`, `src/ui.js`, `src/cameras.js`, `src/audio.js`: the game loop, controls, panels, views and sound.
- `src/gfx/`: everything drawn in 3D. `boatmodel.js` is the hull, rig and sail cloth, `sailor.js` the sailor, `flow.js` draws the airflow, `aids.js` the other training aids, and `fleet.js` the other boats and the start line.
- `data/lake.json`: shoreline, terrain, trees and buildings, already packed. `tools/pack_data.py` shows how it was made; the original map downloads it reads are not in this repository.
- `tools/`: the build and the tests.

## Tests

```bash
npm test
```

runs the main sailing checks. There are also `npm run test:lake` (an autopilot sails the real lake), `test:capsize`, `test:air` (the airflow against theory, measurements and random sailing), `test:trim` (sails either side of every recommended setting to see if it really is the fastest), `test:coach` (puts random faults on the boat and checks that doing what the coach says helps, by about as much as it claims, then checks its puff warnings, wind-shift calls and tack reviews against what really happens), `test:arm`, `test:course` (a race course fits for every wind direction), `test:race` (a whole race with every boat sailed by the computer), `test:page` and `test:page-race`. The two page tests use the built page through a real browser and need Playwright installed separately. `tools/races.sh` runs several races side by side. The other `tools/test_*.mjs` files can be run directly with `node`.

## Known limits

- The lake's depth is invented; no depth survey was available.
- Tacking works up to about 17 knots of wind if the sail is kept in, less if it is let out. At 19 knots the boat stalls partway through, which may be stricter than a real Sunfish.
- Hull shape, water drag and the daggerboard come from class dimensions, photos and general sailing knowledge, not from instrumented tests of a real Sunfish. Sail forces past the stall are measured, but on a Laser. The coach's advice is right for this simulator, and agrees with a published tuning guide where the two overlap.
- The computer sailors still bump each other a few times in a crowded race, and now and then one of them needs a while to get away after a bad start or a penalty.
- The other boats' wakes are only drawn when they're close to you, and their sails and sailors are drawn in less detail.
- Performance on real graphics hardware has not been measured. The page adjusts its own detail, and Settings can override it.

## Ideas for later

- Racing against another person
- Water flow around the daggerboard and rudder
- The hull, sailor and nearby boats in the airflow

## Credits

Map data © OpenStreetMap contributors, ODbL 1.0. Terrain and tree canopy: USGS 3DEP. Aerial imagery: USDA NAIP. Buildings: USA Structures (FEMA/ORNL). [three.js](https://threejs.org) is MIT licensed. Barlow Semi Condensed © The Barlow Project Authors, SIL Open Font License 1.1.

Sail measurements in `tools/data` are averaged from wind-tunnel data by Gustaf Magnander ([Zenodo 7905074](https://zenodo.org/record/7905074), CC BY 4.0). Plate measurements are from [Shields and Mohseni 2012](https://enstrophy.mae.ufl.edu/publications/MyPapers/AIAAJ2012FlatPlateSideslipStability.pdf) and a square-plate rule after Holmes [as given here](https://people.eng.unimelb.edu.au/imarusic/proceedings/17/212_Paper.pdf). The peak lift follows the [ORC rating rule](https://orc.org/uploads/files/ORCsy/2024/ORC-VPP-Documentation-2024.pdf). Heel, daggerboard and puff advice follows Scott Kyle's [Sunfish Tuning Guide](https://myc.org/wp-content/uploads/2020/11/Sunfish-Tuning-Guide-by-Scott-Kyle.pdf).
