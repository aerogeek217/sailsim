// The boats you can sail: everything that makes one class different from another. One class is afloat at a time (all the boats in a race are the same), and the
// physics, the 3-D model and the coach all read their numbers from here. Metres and kilograms; +x bow, +y up from the lowest point of the keel, origin amidships.
const D2R = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, NS = 8;
// ---------- Sunfish ----------
// Mast and daggerboard slot are measured off the class rules' hardware drawing. The gooseneck is 19 1/2 in from the front of the boom, the tuning guide's setting for
// 8 to 12 knots, which puts the front corner of the sail 46 cm ahead of the mast.
const SD = { L: 4.19, deck: 0.34, mastX: 0.97, tackFwd: 0.46, tackY: 1.20, foot: 3.9, luff: 4.1, aFoot: 6 * D2R, aLuff: 67 * D2R, boardX: 0.12, boardC: 0.235, boardL: 0.76, boardAR: 4.6, rudAR: 2.6, rudX: -2.17, rudA: 0.090, rudL: 0.41 };
// Lines follow the class rules plan and board diagram (13 3/8 in deck to hull at the trunk, narrow transom). The side height is
// measured from two photos with the camera position worked out: about 8 cm at the stern, 13 cm a metre further forward, 16 cm
// amidships. The deck overhangs the hull by about 4 cm all round.
const sh = {
  beam: x => { const t = (x + 2.095) / 4.19; return t < .46 ? .285 + .335 * Math.sin(Math.PI / 2 * Math.pow(Math.max(0, t) / .46, 1.52)) : .62 * Math.pow(Math.max(0, 1 - Math.pow((t - .46) / .54, 2.15)), .84); },       // half-beam at deck
  wall: x => { const b = sh.beam(x); return b - Math.min(.038, b * .4); },       // half-width of the hull just under the deck lip
  chine: x => { const t = (x + 2.095) / 4.19; return sh.wall(x) * (t < .5 ? .955 : .955 - .32 * Math.pow((t - .5) / .5, 1.5)); },
  keel: x => { const t = (x + 2.095) / 4.19; return t < .45 ? .070 * Math.pow((.45 - t) / .45, 1.8) : .205 * Math.pow((t - .45) / .55, 3.0); },
  chineY: x => sh.keel(x) + .112 * Math.pow(sh.chine(x) / .56, .85),
  deck: x => { const t = (x + 2.095) / 4.19; return .266 + .092 * Math.pow(Math.max(0, (t - .35) / .65), 1.7) - .070 * Math.pow(Math.max(0, (.45 - t) / .45), 1.3); },   // edge of the deck
  top: (x, z) => { const b = Math.max(.012, sh.beam(x)), q = Math.min(1, Math.abs(z) / b); return sh.deck(x) + .066 * Math.pow(b / .62, 1.3) * (1 - q * q); },           // crowned deck surface
  bottom: (x, z) => { const b = sh.wall(x) / .96, c = sh.chine(x), k = sh.keel(x), cy = sh.chineY(x); return Math.abs(z) < c ? k + (cy - k) * Math.pow(Math.abs(z) / c, 1.25) : cy + (Math.abs(z) - c) / Math.max(.01, b - c) * .12; },   // underside of the hull
};
const lateen = () => {
  const { tackFwd, tackY, foot, luff, aFoot, aLuff } = SD, cx = -tackFwd + foot * Math.cos(aFoot), cy = foot * Math.sin(aFoot), hx = -tackFwd + luff * Math.cos(aLuff), hy = luff * Math.sin(aLuff), S = [];
  for (let i = 0; i < NS; i++) { const y = (i + .5) / NS * hy, le = -tackFwd + y / Math.tan(aLuff), te = y < cy ? -tackFwd + y / Math.tan(aFoot) : cx + (hx - cx) * (y - cy) / (hy - cy); S.push({ y: tackY + y, f: y / hy, le, c: te - le, A: (te - le) * hy / NS }); } return S;
};
export const SUNFISH = {
  id: 'sunfish', name: 'Sunfish', many: 'Sunfish', about: 'The boat it all began with: a low, simple hull and one big, forgiving sail.', DIM: SD, hull: sh, strips: lateen(), ends: [-2.09, 2.08, 2.07], well: [-.15, -1.02, .32], rudAt: -2.125, tiller: [.99, .377, 0], tall: 5.9, ce: 2.55,
  vang: false, badTack: true, sheet: [3, 105],
  mHull: 74, hullKg: 61, hullAt: [-.12, .2], rigKg: 13, rigUp: 1.75, rigBack: 1.1, inertia: [78, 165, 250], added: [95, 45], cg: [-.12, .5, 0],
  afloat: .15, boomI: 15, boomW: [9, 1.35], sparLift: [[0, 1.6, .002], [0, 2.7, .002], [1.3, 1.4, .0018], [2.9, 1.55, .0024], [-.1, 2.3, .0018], [.8, 4.3, .0026]],   // floating spars: [metres behind the mast, height, volume]
  ext: .92, feet: [.08, .31, .196], seat: .55, lever: 2.45, heelTo: 4, driveArm: 2.4, hullTurn: 28, reach: .97, reachU: .035, crewX: -.72, crewY: .63, touch: 0,
  // Drag area of everything but the sail, m2, end on and side on: sailor .55 and .6, hull .2 and .6 (partly sheltered by the water), mast and spars .2 and .1
  windage: [.95, 1.3],
  // Lift and drag of a slice of sail against angle of attack. Past 40 degrees these follow the wind-tunnel tests of a Laser sail (tools/data), the nearest
  // published relative of a Sunfish's; the peak follows the "low lift" mainsail of the ORC rating rule; below that they follow our own airflow solver with the real cloth shape
  CL: [[0, 0], [2, .08], [4, .22], [7, .49], [10, .75], [14, 1.03], [18, 1.22], [22, 1.32], [26, 1.32], [30, 1.24], [40, 1.09], [50, .95], [60, .77], [75, .42], [90, 0]],
  CD: [[0, .12], [3, .105], [6, .11], [10, .15], [14, .215], [18, .295], [22, .38], [26, .47], [30, .56], [40, .79], [50, .99], [60, 1.16], [75, 1.34], [90, 1.41]],
  Rt: [[0, 0], [.5, 1.5], [1, 7], [1.5, 17], [2, 37], [2.4, 66], [2.8, 106], [3.2, 138], [3.6, 160], [4, 186], [5, 262], [6, 362], [7, 490], [9, 800]], Rw: 1520,
  // Swept in the full simulation, and what Scott Kyle's Sunfish tuning guide recommends
  board: [[62, 1], [75, .55], [90, .5], [115, .35], [145, .2]],
};
// ---------- Laser (now also called the ILCA 7) ----------
// Hull sections every 35 cm from the bow, taken off the body plan in Day, "Performance prediction for sailing dinghies" (Ocean Engineering, 2017), which was measured
// from a real one. Everything on deck, the spars, the sail and the blades are from the measurement diagrams in the 2020 class rules.
const LB = [.02, .192, .327, .442, .533, .600, .651, .685, .693, .667, .619, .562, .490], LK = [.40, .0997, .0319, .0151, .0046, .0000, .0006, .0008, .0039, .0173, .0389, .0650, .0962], LK0 = [.40, .262, .172, .124, .0997], LDK = [.426, .404, .383, .363, .345, .329, .316, .305, .297, .292, .288, .285, .282];
// how high the bottom is, as a share of keel to deck, at 0, .1 ... .9, .95, .98 and 1 of the way out to the deck edge
const LQ = [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, .95, .98, 1], LS = [[0, .05, .12, .21, .31, .42, .53, .65, .77, .89, .945, .98, 1], [0, .039, .101, .176, .272, .379, .493, .616, .745, .875, .938, .975, 1], [0, .039, .08, .126, .188, .268, .367, .491, .649, .828, .915, .966, 1], [0, .02, .043, .074, .118, .18, .265, .385, .557, .769, .884, .953, 1], [0, .011, .025, .046, .081, .131, .204, .317, .487, .718, .854, .941, 1], [0, .008, .019, .037, .067, .108, .171, .273, .431, .669, .822, .926, 1], [0, .006, .017, .034, .059, .091, .143, .233, .379, .611, .778, .905, 1], [0, .008, .018, .032, .05, .075, .117, .194, .323, .543, .721, .87, 1], [0, .009, .019, .029, .043, .064, .101, .169, .286, .497, .675, .84, 1], [0, .007, .015, .027, .043, .064, .101, .169, .291, .509, .69, .851, 1], [0, .003, .011, .024, .043, .066, .104, .176, .306, .536, .718, .87, 1], [0, .001, .005, .015, .029, .051, .091, .166, .298, .52, .697, .852, 1], [0, .001, .006, .015, .029, .05, .088, .157, .274, .469, .626, .778, 1]];
const cub = (T, u) => { const n = T.length - 1; u = clamp(u, 0, n + .1); const i = Math.min(n - 1, u | 0), t = u - i, a = T[i], b = T[i + 1], m = i ? (b - T[i - 1]) / 2 : b - a, k = i < n - 1 ? (T[i + 2] - a) / 2 : b - a, s = Math.min(1, t); return (2 * s ** 3 - 3 * s * s + 1) * a + (s ** 3 - 2 * s * s + s) * m + (3 * s * s - 2 * s ** 3) * b + (s ** 3 - s * s) * k + (t - s) * k; }, LST = x => (2.115 - x) / .35;
const lh = {
  beam: x => { const u = LST(x); return x > 2.115 ? 0 : u < 1 ? .192 * Math.pow(Math.max(0, u), .62) * (1 - .12 * u * (1 - u)) : cub(LB, u); },
  wall: x => { const b = lh.beam(x); return b - Math.min(.012, b * .3); },
  keel: x => { const u = LST(x); return u < 1 ? cub(LK0, u * 4) : cub(LK, Math.max(1, u)); }, deck: x => cub(LDK, LST(x)),
  chine: x => lh.beam(x) * .8, chineY: x => lh.bottom(x, lh.beam(x) * .8),
  top: (x, z) => { const b = Math.max(.012, lh.beam(x)), q = Math.min(1, Math.abs(z) / b); return lh.deck(x) + .055 * Math.pow(b / .69, 1.2) * (1 - q * q); },
  bottom: (x, z) => { const u = clamp(LST(x), 0, 12), i = Math.min(11, u | 0), t = u - i, b = Math.max(.012, lh.beam(x)), q = Math.min(1, Math.abs(z) / b); let k = 0; while (k < 11 && LQ[k + 1] < q) k++; const w = (q - LQ[k]) / (LQ[k + 1] - LQ[k]), g = r => LS[r][k] + (LS[r][k + 1] - LS[r][k]) * w, y = lh.keel(x); return y + (lh.deck(x) - y) * (g(i) * (1 - t) + g(i + 1) * t); },
};
// Width of the sail, from the back of the mast to the leech, at a share of the way up: the class maximums less the sleeve that goes round the mast
const LW = [2.69, 2.285, 1.70, .93, .06], LUFF = 5.12, TOPM = 6.16;
const LD = { L: 4.23, deck: .37, mastX: 1.065, tackFwd: .0, tackY: 1.0, foot: 2.69, luff: LUFF, boardX: -.066, boardC: .3665, boardL: .63, boardAR: 2.45, rudAR: 2.9, rudX: -2.30, rudA: .100, rudL: .46, rake: 3.5 * D2R, mastTop: 6.13, mastFoot: .045, boom: 2.74 };
// Published force coefficients for this sail are worked out on its nominal 7.06 square metres, so that is what the strips add up to
const sloop = () => { const hy = LUFF * Math.cos(8 * D2R), S = []; for (let i = 0; i < NS; i++) { const f = (i + .5) / NS, c = cub(LW, f * 4); S.push({ y: LD.tackY + f * hy, f, le: .05 + f * hy * Math.tan(LD.rake) + .30 * Math.sin(Math.PI * .62 * f) * f, c, A: c * hy / NS }); } const k = 7.06 / S.reduce((s, q) => s + q.A, 0); for (const q of S) q.A *= k; return S; };
export const LASER = {
  id: 'laser', name: 'Laser', many: 'Lasers', about: 'About the Sunfish’s size but quicker and twitchier, with a mast that bends. The vang, the line that holds the boom down, shapes the sail.', DIM: LD, hull: lh, strips: sloop(), ends: [-2.11, 2.10, 2.09], well: [-.145, -1.414, .29], rudAt: -2.15, tiller: [1.0, .432, 0], tall: 7.0, ce: 2.85,
  widths: LW, vang: true, badTack: false, sheet: [8, 110],   // sheeted right in, the end of the boom sits over the corner of the transom; with no stays to stop it, it can go out past square
  mHull: 80, hullKg: 68, hullAt: [-.19, .22], rigKg: 12, rigUp: 2.6, rigBack: .45, inertia: [82, 170, 255], added: [95, 45], cg: [-.12, .5, 0],
  afloat: .163, boomI: 10, boomW: [5.4, 1.35], sparLift: [[0, 1.6, .003], [.1, 2.7, .003], [.25, 3.9, .0026], [.55, 5.6, .0024], [1.3, 1.0, .002], [2.6, 1.0, .002]],
  ext: 1.15, feet: [-.06, .15, .222], seat: .62, lever: 2.85, heelTo: 1.5, driveArm: 2.6, hullTurn: 21, reach: 1.04, reachU: .035, crewX: -.55, crewY: .64, sweep: .124,
  windage: [.85, 1.2],
  // From 30 degrees up: wind-tunnel tests of this very sail (tools/data). Below that: our own airflow solver on the sail's outline, held down to the peak lift and
  // the drag at that peak that Day (2017) quotes from the ORC rule and from wind-tunnel tests
  CL: [[0, 0], [2, .10], [4, .30], [6, .56], [8, .80], [10, .98], [12, 1.13], [15, 1.28], [18, 1.355], [22, 1.36], [26, 1.29], [30, 1.202], [40, 1.082], [50, .941], [60, .775], [70, .555], [80, .335], [90, .084]],
  CD: [[0, .085], [3, .07], [6, .075], [8, .098], [10, .125], [12, .152], [15, .19], [18, .238], [22, .32], [26, .43], [30, .549], [40, .782], [50, .985], [60, 1.165], [70, 1.295], [80, 1.375], [90, 1.41]],
  // Towing-tank drag of a real hull at 160 kg all up (Day and Nixon, as plotted in Day 2017)
  Rt: [[0, 0], [.5, 1.7], [1.029, 6.6], [1.286, 10.4], [1.543, 15.7], [1.8, 23.5], [2.058, 33.3], [2.315, 47.4], [2.572, 68.5], [2.829, 91.7], [3.087, 114.8], [3.344, 137.5], [3.601, 157.6], [3.858, 173.4], [4.116, 187.2], [4.373, 202.7], [4.63, 220.8], [5.5, 300], [6.5, 415], [8, 625]], Rw: 1570,
  board: [[62, 1], [78, .75], [90, .6], [120, .4], [150, .35]],
};
export const BOATS = { sunfish: SUNFISH, laser: LASER };
