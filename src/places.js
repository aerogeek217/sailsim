// The places you can sail: how big each one is, where its middle is, what the wind usually does there, and the words that go with it.
// Positions are metres, x to the east and z to the south.
import { STANDARD } from './course.js';
export const WAYNEWOOD = {
  id: 'waynewood', name: 'Waynewood Lake', full: 'Waynewood Lake, Pennsylvania', sea: false,
  grid: { x0: -340, z0: -420, st: 8, nx: 96, nz: 126 },                         // wind shelter and ways round the land
  mid: [22, 78], map: [22, 78, 700, 960], start: [30, 60], lee: [35, 85],       // middle of the water, what the map shows, where the boat starts, middle of the shadow map
  tile: 113, longest: 22, shortest: .95, reach: 1250, see: 9000, haze: 1 / 5200, // wave pattern size and range, how far the water is drawn, how far the camera sees
  wind: { dir: 300, speed: 4.6, gust: .35, shift: 9, period: 22 }, course: STANDARD, unit: 'yd',
  water: 'lake', shoreCam: ['Dock', 'Watching from the nearest dock'], middle: 'the middle of the lake', all: 'The lake is yours again.', filling: 'Filling the lake', houses: 'Putting up the cottages',
  waves: 'Waynewood is too small for big waves in any wind. The other choices sail it as if it were a bigger lake, a bay or open water.',
};
