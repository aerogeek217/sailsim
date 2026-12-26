# SailSim

A sailing simulator for a Sunfish or a Laser, set on Waynewood Lake in Pennsylvania and at Kalmus Beach on Cape Cod. It runs in a browser on a laptop, phone or tablet, and builds to one HTML file that works offline.

![The start page: pick Waynewood Lake or Kalmus Beach, a Sunfish or a Laser, then press Go sailing. A picture shows the boat you've picked at the location you've picked](docs/marina.jpg)

![A Sunfish with a blue and green sail heading across the lake, with the lake map on the left, the helm dial on the right and the coach's advice along the bottom](docs/laptop.jpg)

**To sail:** download `dist/sailsim.html` and open it in Chrome, Edge, Firefox or Safari.

## Locations

The page opens on a start page, where you pick a location and a boat. The **Marina** button in the top bar brings you back to it at any time, and whatever you were doing waits for you. Each location remembers its wind and its course.

- **Waynewood Lake**, Pennsylvania: about a kilometre long, trees and cottages all round, small waves, wind that shifts and drops behind the trees.
- **Kalmus Beach**, Hyannis, Massachusetts: open sea to the south, a sandy beach to the north, a stone jetty to the east, and a steady southwest wind. The heights and depths are surveyed, so the bottom shelves the way it does there. A **Tide** box in Settings sets low, middle or high water, about 3 feet apart; low tide uncovers more beach and brings the sandbars closer to the surface.

![The Sunfish off Kalmus Beach, with a sandy bottom showing through green water and beach houses behind](docs/beach.jpg)

At the beach the boat can run aground on the sand, and the jetty, the moored boats and the channel buoys will stop her. Raise the daggerboard to float in shallower water.

### Other people and wildlife

![Two people paddling a green canoe past the cottages on Waynewood Lake](docs/life.jpg)

- **Waynewood Lake** has canoes, kayaks, rowboats, small sailboats and people fishing, with no motors. There are ducks, geese, herons, swallows, vultures and an eagle, and fish that jump.
- **Kalmus Beach** has windsurfers, kayaks, sailboats and people fishing, with a few motorboats farther out. Gulls and cormorants float about, terns dive on shoals of small fish, and there are people on the sand and wading.

The boats show as white dots on the map. They try to keep clear of you, but if you run into one it gets pushed along and you slow down. Birds on the water fly off if you sail at them. When a race starts, the sailboats near the course clear out. **Other people and wildlife** in Settings turns them all off.

## Boats

Everyone in a race sails the same kind of boat as you.

- **Sunfish**: a low, simple hull and one big, forgiving sail.
- **Laser** (the full-size one, now called the ILCA 7): about the same length but quicker and twitchier, with a mast that bends.

![The Laser at Kalmus Beach on a fast reach, with the beach map on the left and the vang reading on the helm dial at lower right](docs/laser.jpg)

The Laser has one more line to work, the **vang**, which holds the boom down. Pulled on hard, it bends the mast and flattens the sail for strong wind. Let off, it leaves the sail full for light wind and for sailing downwind. The helm dial shows where it is and where it should be, and the coach talks about it. Settings can work it for you, and on a touch screen the sailor always does.

The Laser's hull shape and drag come from towing-tank tests, its spars, sail and blades from the class rules, and its sail forces from wind-tunnel tests of a Laser sail. The Sunfish has less published about it, so more of it is estimated. Sailed flat, the Laser's tiller stays close to the middle.

## Controls

| Key | What it does |
| --- | --- |
| A / D or left / right | Push the tiller left / right, so the boat turns the other way. Turn off **Reverse left and right** in Settings to turn the boat the way the key points |
| W / S or up / down | Let the sail line (mainsheet) out / pull it in |
| Q / E | Raise / lower the daggerboard |
| Z / X | Let the vang off / pull it on (Laser only) |
| Shift | Finer control while held |
| F | Steer with the mouse, work the sail line with the scroll wheel |
| G | Race other boats of the same kind |
| C, or 1 to 7 | Change the view |
| T | Training aids |
| M | Bigger map |
| Space | Right the boat after a capsize |
| R / P / H | Reset the boat (or restart the race) / pause / hide the panels |

The sail line also works by dragging the blue dot at the end of the boom on the helm dial, and Settings can trim the sail for you.

### On a phone or tablet

<img src="docs/phone.jpg" width="280" alt="The same boat on a phone, with thumb sliders for the tiller, the daggerboard and the sail">

The page switches to thumb controls by itself on a touch screen (**Thumb controls** in Settings can force them on or off).

| Control | What it does |
| --- | --- |
| Tiller slider, left thumb | Steers. Let go and the sailor holds her straight |
| Sail slider, right thumb | Down pulls the sail in, up lets it out. White line: where the boom is. Green: where it should be |
| Board slider | Raises and lowers the daggerboard |
| Drag, pinch, tap twice on the lake | Look around, zoom, look ahead again |
| Map | Wind, boat and course |
| Hide | Clears everything but the faint sliders and a Show button |
| Menu | Views, race, training aids, settings, help, pause, reset, the dial, full screen |

It works upright or on its side. Phones start at low detail and step up if they have time to spare.

**Reset** in the top bar puts you back where you started and keeps your wind, course and settings. **Reset everything**, at the bottom of Settings, also puts those back to how they first were, apart from the location, the boat, the tide, the graphics and the volume.

Set the wind by dragging the handles on the lake map: the numbered arrow for direction and speed, the white dots for how far it shifts, the large orange dot for gust strength, and the curved orange ripples on the far side for the time between gusts (in for often, out for seldom). A label says what each handle is set to. The dark patches moving over the water are the gusts. The boat can be dragged too, and so can the race course.

## Racing

Press **Race** (or G), pick one to seven opponents, their skill and the number of laps, and start. You have a minute to get ready. The panel shows the clock, your position, the gaps, and which buoy is next and on which side to leave it.

On Waynewood the standard course starts near the south end of the lake, goes up to an orange buoy near the north end, then to a yellow one halfway along the eastern shore, and back across the start line. A lap is about 1,890 yards, which takes roughly 17 to 27 minutes in 9 knots. At Kalmus Beach it starts off the sand, goes southwest into the usual wind to the orange buoy, then north to the yellow one and back across the line, about 1,670 yards. To lay a different one, press **Edit course** on the map and drag any buoy, either end of the start line, or the whole line. Buttons add a buoy (up to four), take one away, reverse the order, square the line up to the first leg, and bring back the standard course. The page says so if a course can't be sailed, and remembers yours. The other choice, **Fitted to the wind**, lays a shorter course straight upwind and back for whatever wind you've set.

The other boats run on the same physics as yours, with a coarser hull. They time their starts, pick their tacks, react to wind shifts, sail in each other's wind shadows and give way when they should. Hitting someone you should have kept clear of, or a buoy, costs one full penalty turn. The rules are a simplified version of the real ones: port and starboard, windward and leeward, overtaking, tacking and room at the buoy.

## Training aids

Press **T**. The ones that need explaining:

- **Air around the sail** solves the wind on a 3D grid round the sail while you sail (see below). Colour is speed and violet is spin. **Show it as smoke** lets smoke go upwind of the sail, which is better for watching eddies form. **Pressure on the sail** colours the cloth by the push at each spot.
- **Sail trim** marks the best boom angle and daggerboard height in green on the helm dial.
- **Coach** predicts the speed you would settle at as you are set now, and with each thing put right, then talks about whichever costs the most, with an amount and a direction. It also calls puffs before they arrive, calls wind shifts, and reviews each tack and jibe. It only knows about wind that is already on the water upwind of you, as a sailor watching for dark patches would.

## Why the tiller is never quite straight

A Sunfish wants to turn into the wind, and more so the harder it blows and the more she heels, because the sail pushes from out to one side while the hull drags in the middle. So you hold the tiller a little toward yourself to go straight. The simulation works this out from where the forces act: the sail's from the airflow solver, the daggerboard's and rudder's from their size and position, with the rudder working in the slowed, bent water behind the daggerboard, and the hull's from the shape of what is under water. Nothing adds the pull by hand. `npm run test:helm` prints it:

| Sailing close to the wind | Tiller held toward the wind |
| --- | --- |
| 6 knots | about 3° |
| 10 knots | about 3° |
| 14 knots | about 4° |
| 17 knots | about 6° |
| 10 knots, letting her heel 19° | about 7° |

When you let go of the steering keys, the sailor's hand goes straight to the angle that balances her and leans harder in each gust; in 16 knots at 30° off the wind that is about 6 to 14°. The dial shows how far the tiller is from the middle. Turn off **Hold course** in Settings and the tiller stays wherever you leave it instead.

With the tiller centered she turns into the wind. From a standstill in a strong wind she may swing up even with the tiller hard over; let the sail out until she turns away, then pull it in as she speeds up. The automatic trim, the sailor's weight and the coach all do the same.

## Waves

Waynewood is only about a kilometre long, so its waves stay small: about 11 cm in 17 knots. Off Kalmus Beach, the usual 12-knot southwest wind raises about half a metre of short, steep chop, worked out from the distance to the far shore and the depth of the water (Young and Verhagen, 1996). It dies away behind the breakwaters and when the wind comes off the shore. Islands block most of the ocean swell there, so there is no surf to speak of. **Settings** has three bigger choices that sail it as if it were a larger lake, a bay or open water. In 17 knots those give waves of about 30 cm, 70 cm and 1.35 m, and the boat climbs, drops and pitches with them. Whitecaps start at around 8 to 10 knots. How much water they cover grows with the wind as measured at sea (Monahan and O'Muircheartaigh, 1980), scaled up so they can be seen, and gusts carry more of them. `npm run test:waves` checks the heights and how the boat moves.

Spray comes from how fast the hull and the water meet at 26 points along the two sides. Where they meet fast enough, a sheet of water peels off, breaks into drops, and blows away with the wind. A wave that stands higher than the edge of the deck runs onto it, flows across, drains over the sides or drops into the cockpit, and leaves through the bailer. Waynewood's waves are too small to do that unless she's heeled right over. Off Kalmus Beach in 14 knots it happens every few seconds going toward the wind, less often across it.

## How the airflow is worked out

`src/air/air.c` solves the equations of moving air (incompressible flow with a standard model for turbulence smaller than a cell) on about 31,000 to 150,000 cells, finest round the sail at 32 to 16 cm. The sail is the cloth you see, belly, twist and all, and air may slide along it but not through it. The grid follows the boat, turns with the wind it feels, and includes the wind being slower near the water. It runs beside the game in a separate thread and picks the finest grid the computer can keep up with. Everything drawn comes from the result; nothing is scripted.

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

What it does not do: just round the stall it keeps the air attached a little too long, so lift reads high there. In light wind from behind, below about 9 knots, the air hardly moves past a sail that is swinging about, and a tenth of it or more can slip through the cloth. The hull, the mast, the sailor and other boats do not disturb the air; other boats' wind shadows reach it only as a weaker wind. Swirls smaller than about two cells are averaged away, so vortex cores look wider and softer than real ones.

The boat itself does not sail on this result directly. It uses a table of sail forces, which now follows the same wind-tunnel data past the stall, a rating-rule sail for the peak, and the solver below it. The two are compared in random sailing by the same test.

## Building it

Needs Node 22 or later.

```bash
npm ci
```

```bash
npm run build
```

That writes `dist/sailsim.html`. The start page's pictures are taken from the simulator, so if a boat or a location changes how it looks, run `npm run build:pictures` to take them again. After changing the hull, foils, sail or sailor, run `npm run build:polar` first. It takes several minutes: it sails the full simulation at every wind, angle and sailor weight to refill the table of best speeds in `data/polar.json`. For the Laser, put `BOAT=laser` in front, which refills `data/polar_laser.json`. After changing `src/air/air.c`, run `npm run build:air`, which needs clang with WebAssembly support; the compiled file is in the repository.

## How it's laid out

- `src/boats.js`: everything that makes a Sunfish a Sunfish and a Laser a Laser: shapes, weights, sail, spars and drag.
- `src/boat.js`: the physics. Buoyancy, sail, daggerboard, rudder, hull drag, planing, the sailor's balance, capsizing and righting.
- `src/marina.js`: the start page, which is also the loading screen. Its pictures are in `src/img/`.
- `src/places.js`: the two locations, with where to start, the usual wind, the standard course and what to call things.
- `src/wind.js`, `src/waves.js`: gusts and shelter, and waves.
- `src/splash.js`, `src/deckwater.js`: spray, and the water that runs over the deck.
- `src/lake.js`, `src/sea.js`: the shape of the lake, and of the beach and the sea bed.
- `src/course.js`: the race course, and whether it can be sailed.
- `src/race.js`: the rules, the scoring and the computer sailors.
- `src/polar.js`: best speeds and angles, best trim, and the automatic sail trim.
- `src/coach.js`: the coach.
- `src/life.js`: how the other boats, birds and fish behave.
- `src/air/`: the airflow. `air.c` is the solver, `solver.js` feeds it, `live.js` keeps it in step with the boat, `worker.js` runs it in the background.
- `src/main.js`, `src/ui.js`, `src/cameras.js`, `src/audio.js`: the game loop, controls, panels, views and sound.
- `src/gfx/`: everything drawn in 3D. `boatmodel.js` is the hull, rig and sail cloth, `laser.js` the Laser's parts, `sailor.js` the sailor, `wildlife.js` the birds, fish and other people's boats, `people.js` the people, `spray.js` the drops and the wet deck, `flow.js` draws the airflow, `aids.js` the other training aids, `fleet.js` the other boats and the start line, and `shore.js` and `seaside.js` the beach and everything on it.
- `data/lake.json`: shoreline, terrain, trees and buildings, already packed. `tools/pack_data.py` shows how it was made; the original map downloads it reads are not in this repository.
- `data/kalmus.json`: the same for the beach, with depths. `tools/fetch_kalmus.py` downloads the public maps and `tools/pack_beach.py` packs them.
- `tools/`: the build and the tests.

## Tests

```bash
npm test
```

runs the main sailing checks. There are also `npm run test:page-open` (opens the page as a person would and checks the whitecaps), `test:page-steer` and `test:page-reset` (the steering direction and both resets, with real keys and clicks), `test:phone`, `test:phone-look` and `test:phone-open` (real touches on imitation phones and tablets, with photos of every screen in `shots/`), `npm run test:lake` (an autopilot sails the real lake), `test:capsize`, `test:air` (the airflow against theory, measurements and random sailing), `test:trim` (sails either side of every recommended setting to see if it really is the fastest), `test:coach` (puts random faults on the boat and checks that doing what the coach says helps, by about as much as it claims, then checks its puff warnings, wind-shift calls and tack reviews against what really happens), `test:arm`, `test:helm` (the tiller angle, and standing starts), `test:waves`, `test:deck` (water on the deck: it drains, never builds up and never runs uphill), `test:course` (courses that can and can't be sailed), `test:life` (20 minutes with the other boats and birds in eight kinds of weather: nobody aground, stuck or run down, and what happens when you hit someone), `test:race-life` (a race with them about), `test:page-boat` (changing boats, and turning other people off in Settings), `test:beach` (depths, tide, waves, courses, and running into the sand, the jetty and a moored boat), `test:page-marina` (the start page, and coming back to it during a sail and a race), `test:page-place` (going to the beach and back), `test:race` and `test:race-standard` (a whole race with every boat sailed by the computer), `test:starts`, `test:page`, `test:page-race`, `test:page-map` and `test:page-course`. The page tests use the built page through a real browser and need Playwright installed separately. `tools/races.sh` runs several races side by side. The other `tools/test_*.mjs` files can be run directly with `node`. Put `BOAT=laser` in front of any of the sailing or phone tests to run it in the Laser; `test:trim` then reports two misses, described below.

## Known limits

- The Laser's speeds were checked against published figures. In 12 knots she is within about 2% sailing toward the wind and within about 4% straight across it, but 15 to 26% slow with the wind behind, partly because real boats surf the waves. In 9 knots she is 2 to 11% slow toward the wind.
- In 15 knots with a 180 lb sailor, the Laser's recommended trim at about 45 to 50° off the wind lets the sail out roughly 2.5° too far, which costs up to about 5% of her speed.
- With the wind close to the edge of the Laser's sail, the airflow picture shows 24 to 60% more force than the wind-tunnel tests do. The boat sails on the measured forces, so only the picture is affected.
- The other boats follow simple rules, not the real rules of the road, and the birds were picked as likely for each location, not from a count.
- Waynewood's depth is invented; no depth survey was available. Kalmus Beach's depths are surveyed, but the sandbars there move every winter, and the buoys and moored boats are only roughly placed, so don't navigate by any of it.
- The usual wind at Kalmus Beach comes from its reputation for a steady southwest sea breeze, not from measured averages.
- The tide sets the depth but makes no current, and it stays where you set it.
- Tacking works up to about 17 knots of wind if the sail is kept in, less if it is let out. At 19 knots the boat stalls partway through, which may be stricter than a real Sunfish.
- Hull shape, water drag and the daggerboard come from class dimensions, photos and general sailing knowledge, not from instrumented tests of a real Sunfish. Sail forces past the stall are measured, but on a Laser. The coach's advice is right for this simulator, and agrees with a published tuning guide where the two overlap.
- In 15 knots or more, some computer sailors cross the start line one to three minutes late on the short courses fitted to the wind. On the standard course they start on time, at least up to 14 knots.
- Spray and water on the deck are there to be seen and heard. Their weight doesn't slow the boat or tip her, and a cockpit full of water doesn't make her sluggish the way it would in real life.
- With the three bigger wave settings Waynewood's shoreline stays as it is, so waves don't break on it. At Kalmus Beach waves whiten in the shallows, but there is no real surf.
- The computer sailors still bump each other a few times in a crowded race, and now and then one of them needs a while to get away after a bad start or a penalty.
- The other boats' wakes are only drawn when they're close to you, and their sails and sailors are drawn in less detail.
- The phone version has only been tried on imitation phones in Chromium, not on a real phone and not in Safari.
- Performance on real graphics hardware has not been measured. The page adjusts the detail by itself, and Settings can override it.

## Ideas for later

- Racing against another person
- Water flow around the daggerboard and rudder
- The hull, sailor and nearby boats in the airflow

## Credits

Map data © OpenStreetMap contributors, ODbL 1.0. Terrain and tree canopy at Waynewood: USGS 3DEP. Heights and depths at Kalmus Beach: NOAA National Centers for Environmental Information. Aerial imagery: USDA NAIP and the USGS National Map. Buildings: USA Structures (FEMA/ORNL). [three.js](https://threejs.org) is MIT licensed. Barlow Semi Condensed © The Barlow Project Authors, SIL Open Font License 1.1.

The mast, daggerboard and rudder are placed from the [Sunfish class rules](https://www.sailing.org/tools/documents/SUN2013CR151212-%5B14117%5D.pdf).

Sail measurements in `tools/data` are averaged from wind-tunnel data by Gustaf Magnander ([Zenodo 7905074](https://zenodo.org/record/7905074), CC BY 4.0). Plate measurements are from [Shields and Mohseni 2012](https://enstrophy.mae.ufl.edu/publications/MyPapers/AIAAJ2012FlatPlateSideslipStability.pdf) and a square-plate rule after Holmes [as given here](https://people.eng.unimelb.edu.au/imarusic/proceedings/17/212_Paper.pdf). The peak lift follows the [ORC rating rule](https://orc.org/uploads/files/ORCsy/2024/ORC-VPP-Documentation-2024.pdf). The Laser's hull and drag follow [Day 2017](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf) (*Ocean Engineering*), and its sail, spars and blades the [2020 ILCA class rules](https://sailing.org/tools/documents/2020ILCAClassRules-%5B26057%5D.pdf). It carries no sunburst on the sail, because that is a registered mark. "Laser" and "Sunfish" are other people's trademarks, and this project has no connection with either builder.

Heel, daggerboard and puff advice follows Scott Kyle's [Sunfish Tuning Guide](https://myc.org/wp-content/uploads/2020/11/Sunfish-Tuning-Guide-by-Scott-Kyle.pdf).
