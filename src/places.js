// The places you can sail: how big each one is, where its middle is, what the wind usually does there, and the words that go with it.
// Positions are metres, x to the east and z to the south.
import { STANDARD } from './course.js';
export const WAYNEWOOD = {
  id: 'waynewood', name: 'Waynewood Lake', where: 'Pennsylvania', full: 'Waynewood Lake, Pennsylvania', about: 'Small lake, shifty wind',
  chart: 'M8 4.3L4.3 7.5L4.1 9L4.4 10L6.3 12L6.8 15L9.2 19L10.1 22.5L9.8 27L10.5 29.5L11.9 31.5L15 34.2L17 37L17.9 39L18.6 42.5L22.3 49L24.8 54.5L26 55.3L29.5 54.7L34.5 51L35.3 49.5L35.4 48L35 46L31.5 37.5L31.1 35.5L27.5 29.4L27.5 27L29.5 24.6L31.5 23.5L32.5 23.6L34.1 24.5L35 26.5L35.5 26.7L37 26.2L37.1 25.5L36 22.5L35.7 17L36 13.5L36.5 12.8L38 12.5L41.5 10.7L44.5 11.3L44.8 11L43 10.1L41 9.9L38.5 11.2L31.5 12L30 11.3L25.5 6.3L23.5 5.3L17.5 5L15.5 4.4L13 4.6z', // its outline, for the start page
  sea: false,
  grid: { x0: -340, z0: -420, st: 8, nx: 96, nz: 126 },                         // wind shelter and ways round the land
  mid: [22, 78], map: [22, 78, 700, 960], start: [30, 60], lee: [35, 85],       // middle of the water, what the map shows, where the boat starts, middle of the shadow map
  tile: 113, longest: 22, shortest: .95, reach: 1250, see: 9000, haze: 1 / 5200, // wave pattern size and range, how far the water is drawn, how far the camera sees
  wind: { dir: 300, speed: 4.6, gust: .35, shift: 9, period: 22 }, course: STANDARD, unit: 'yd',
  water: 'lake', shoreCam: ['Dock', 'Watching from the nearest dock'], middle: 'the middle of the lake', all: 'The lake is yours again.', filling: 'Filling the lake', houses: 'Putting up the cottages',
  waves: 'Waynewood is too small for big waves in any wind. The other choices sail it as if it were a bigger lake, a bay or open water.',
};
// Kalmus Beach, on the south side of Cape Cod. Mean range of the tide at Hyannis Port is 0.97 m (NOAA station 8447605)
export const KALMUS = {
  id: 'kalmus', name: 'Kalmus Beach', where: 'Cape Cod', full: 'Kalmus Beach, Cape Cod', about: 'Open water, steady wind',
  chart: 'M36.5 -2.9L37.2 0.5L38.5 3.3L44.5 8.6L48.5 13.3L48.9 13L49 -2.5L48.5 -3zM0 6.5L-2.5 6.8L-3 7.5L-3 58.5L-2.5 59L48.5 59L49 58.5L49 29L48.9 27.5L48.3 27L48.3 26.5L48.9 25.5L48.9 22.5L35 14.1L25 9.4L20 7.9L19 8.4L4.5 6.4z',
  sea: true,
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
