// The places you can sail: how big each one is, where its middle is, what the wind usually does there, and the words that go with it.
// Positions are metres, x to the east and z to the south.
import { STANDARD } from './course.js';
export const WAYNEWOOD = {
  id: 'waynewood', name: 'Waynewood Lake', title: 'Sunfish on Waynewood Lake', full: 'Waynewood Lake, Pennsylvania', about: 'A small lake in the hills of northeastern Pennsylvania, with cottages and trees all round.', sea: false,
  grid: { x0: -340, z0: -420, st: 8, nx: 96, nz: 126 },                         // wind shelter and ways round the land
  mid: [22, 78], map: [22, 78, 700, 960], start: [30, 60], lee: [35, 85],       // middle of the water, what the map shows, where the boat starts, middle of the shadow map
  tile: 113, longest: 22, shortest: .95, reach: 1250, see: 9000, haze: 1 / 5200, // wave pattern size and range, how far the water is drawn, how far the camera sees
  wind: { dir: 300, speed: 4.6, gust: .35, shift: 9, period: 22 }, course: STANDARD, unit: 'yd',
  water: 'lake', shoreCam: ['Dock', 'Watching from the nearest dock'], middle: 'the middle of the lake', all: 'The lake is yours again.', filling: 'Filling the lake', houses: 'Putting up the cottages',
  waves: 'Waynewood is too small for big waves in any wind. The other choices sail it as if it were a bigger lake, a bay or open water.',
};
// Kalmus Beach, on the south side of Cape Cod. Mean range of the tide at Hyannis Port is 0.97 m (NOAA station 8447605)
export const KALMUS = {
  id: 'kalmus', name: 'Kalmus Beach', title: 'Sunfish at Kalmus Beach', full: 'Kalmus Beach, Cape Cod', about: 'A sandy beach in Hyannis, on Cape Cod, with open sea to the south and a steady sea breeze.', sea: true,
  grid: { x0: -2304, z0: -2304, st: 16, nx: 289, nz: 301 }, ways: { x0: -2304, z0: -2304, st: 24, nx: 193, nz: 201 },
  mid: [-120, 170], map: [-150, 260, 1750, 2400], start: [60, -40], lee: [60, -40],
  deep: 7, tile: 160, longest: 38, shortest: 1.3, reach: 12000, see: 16000, haze: 1 / 11000, clear: [1.5, .72, .82], body: [.0080, .0325, .0335],
  wind: { dir: 222, speed: 6.4, gust: .16, shift: 6, period: 30 }, unit: 'yd',
  course: { a: { x: 13, z: -104 }, b: { x: 47, z: -76 }, marks: [{ x: -330, z: 330 }, { x: -430, z: -170 }] },
  water: 'water', shoreCam: ['Shore', 'Watching from the beach, a pier or a jetty'], middle: 'just off the beach', all: 'The water is yours again.', filling: 'Filling the sound', houses: 'Putting up the beach houses',
  waves: 'Islands a few miles out block most of the ocean swell, so the waves here are short chop raised by the wind over Nantucket Sound. The other choices are rougher than the real thing.',
  tides: { low: -.49, mid: 0, high: .49 },
};
export const PLACES = { waynewood: WAYNEWOOD, kalmus: KALMUS };
