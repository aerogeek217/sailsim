// A stretch of coast: heights of the land and the sea bed on one grid, with the shoreline wherever the tide puts it.
import { inflate, TYPES } from './lake.js'; import { KALMUS } from './places.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// Distance to the line where h is zero, + where h is above it. Exact next to the line, then carried outward cell by cell
export function distance(h, nx, nz, st) {
  const N = nx * nz, d = new Float32Array(N).fill(1e6), fix = new Uint8Array(N), cut = (a, b) => (a > 0) !== (b > 0) ? st * Math.abs(a) / (Math.abs(a) + Math.abs(b) + 1e-6) : 1e6;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) { const v = h[k], a = Math.min(i ? cut(v, h[k - 1]) : 1e6, i < nx - 1 ? cut(v, h[k + 1]) : 1e6), b = Math.min(j ? cut(v, h[k - nx]) : 1e6, j < nz - 1 ? cut(v, h[k + nx]) : 1e6); if (a < 1e5 || b < 1e5) { fix[k] = 1; d[k] = a < 1e5 && b < 1e5 ? a * b / (Math.hypot(a, b) || 1) : Math.min(a, b); } }
  for (let s = 0; s < 8; s++) { const fi = s & 1, fj = s & 2; for (let q = 0; q < nz; q++) { const j = fj ? nz - 1 - q : q; for (let p = 0; p < nx; p++) { const i = fi ? nx - 1 - p : p, k = j * nx + i; if (fix[k]) continue; const a = Math.min(i ? d[k - 1] : 1e6, i < nx - 1 ? d[k + 1] : 1e6), b = Math.min(j ? d[k - nx] : 1e6, j < nz - 1 ? d[k + nx] : 1e6), e = Math.abs(a - b), u = e >= st ? Math.min(a, b) + st : (a + b + Math.sqrt(2 * st * st - e * e)) / 2; if (u < d[k]) d[k] = u; } } }
  for (let k = 0; k < N; k++) if (!(h[k] > 0)) d[k] = -d[k]; return d;
}
// what stands on each kind of ground, metres: scrub, sand, dune grass, lawns among houses, pavement, marsh, trees
const STANDS = [1.6, .1, .7, 2.4, .8, .6, 8.5];
export const SAND = 1, DUNE = 2, LAWN = 3, PAVED = 4, MARSH = 5, WOOD = 6;
export async function loadSea(j, tide = 0) {
  const raw = await inflate(j.blob), L = {}; for (const k in j.idx) { const [off, sh, t] = j.idx[k], n = sh.reduce((a, b) => a * b, 1); L[k] = new TYPES[t](raw.buffer.slice(off, off + n)); }
  const [x0, z0, st, nx, nz] = j.grid, N = nx * nz, q = new Int16Array(N), cov = L.cov, reg = { x0, z0, st, nx, nz };
  for (let k = 0; k < N; k++) { const u = L.hLo[k] | L.hHi[k] << 8, e = u & 1 ? -(u + 1 >> 1) : u >> 1, i = k % nx; q[k] = e + (i ? q[k - 1] : 0) + (k >= nx ? q[k - nx] : 0) - (i && k >= nx ? q[k - nx - 1] : 0); }
  const hgt = new Float32Array(N), deep = new Float32Array(N); for (let k = 0; k < N; k++) { hgt[k] = q[k] / 25 - tide; deep[k] = hgt[k] + 1.1; if (q[k] <= 0) cov[k] = SAND; } // the sea bed is sand
  const sd = distance(hgt, nx, nz, st), nv = distance(deep, nx, nz, st);
  const bil = (a, fx, fz) => { fx = clamp(fx, 0, nx - 1.001); fz = clamp(fz, 0, nz - 1.001); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * nx + i; return (a[o] * (1 - u) + a[o + 1] * u) * (1 - v) + (a[o + nx] * (1 - u) + a[o + nx + 1] * u) * v; };
  const at = a => (x, z) => bil(a, (x - x0) / st, (z - z0) / st), sdf = at(sd), nav = at(nv), height = at(hgt), cover = (x, z) => cov[clamp(Math.round((z - z0) / st), 0, nz - 1) * nx + clamp(Math.round((x - x0) / st), 0, nx - 1)];
  const slope = f => (x, z) => { const e = 5, gx = f(x + e, z) - f(x - e, z), gz = f(x, z + e) - f(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
  // land farther out, one square in 400 m, for how far the wind has blown over open water
  const [sx, sz, ss, sw, sh] = j.sound, row = Math.ceil(sw / 8), land = (x, z) => { const i = Math.round((x - sx) / ss), k = Math.round((z - sz) / ss); return i < 0 || k < 0 || i >= sw || k >= sh ? 0 : L.sound[k * row + (i >> 3)] >> (7 - (i & 7)) & 1; };
  const x1 = x0 + (nx - 1) * st, z1 = z0 + (nz - 1) * st, inside = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  // open water from a place toward (ux, uz), metres, up to 60 km
  const fetch = (x, z, ux, uz) => { let d = 0; while (d < 6e4) { const X = x + ux * d, Z = z + uz * d; if (inside(X, Z)) { const s = sdf(X, Z); if (s > 0) return d; d += clamp(-s * .9, 5, 400); } else { if (land(X, Z)) return d; d += 250; } } return d; };
  const weed = (x, z) => { const w = nx + 1 >> 1, i = clamp(Math.round((x - x0) / st / 2), 0, w - 1), k = clamp(Math.round((z - z0) / st / 2), 0, (nz + 1 >> 1) - 1); return L.weed[k * w + i] / 6; };
  return { place: KALMUS, tide, reg, sdfRaw: sd, hgt, cov, sdf, nav, height, depth: (x, z) => -height(x, z), grad: slope(sdf), navGrad: slope(nav), cover, weed, fetch, inside, land,
    top: (x, z) => height(x, z) + STANDS[cover(x, z)], open: (x, z) => cover(x, z) === WOOD ? 0 : 1, road: (x, z) => cover(x, z) === PAVED ? 1 : 0,
    far: L.far, farGrid: j.far, bld: j.bld, dock: [], piers: j.piers, rocks: j.rocks, buoys: j.buoys, boats: j.boats };
}
