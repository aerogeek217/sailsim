import fs from 'fs'; import { Air, layout, points } from '../src/air/solver.js'; export { Air, layout, points };
export const mod = new WebAssembly.Module(fs.readFileSync(new URL('../src/air/air.wasm', import.meta.url))); export const D = Math.PI / 180, RHO = 1.215;
// how many stretched cells it takes to get at least `room` away, starting from cell h and growing by g
export const INSET = .7;   // fixed from thin-wing theory at 5 degrees and grid independence; see tools/test_air.mjs
export const pad = (room, h, g) => { let n = 0, s = h, r = 0; while (r < room) { s *= g; r += s; n++; } return n; };
// A flat or cambered rectangular plate, chord 1, at angle a to a uniform stream of speed 1, far from any wall. nc = cells across the chord.
export function plate(AR, a, o = {}) {
  const h = 1 / (o.nc || 10), g = o.g || 1.22, c = Math.cos(a * D), s = Math.sin(a * D), cam = o.camber || 0, up = o.room || 2.5, H = 1 + 2 * up + AR, y0 = up + .3, hx = .5 * c + 3.2 * h, hz = .5 * s + 3.2 * h + cam, fx = Math.ceil((2 * hx + (o.wake ?? .6)) / h), fy = Math.ceil((AR + 6.4 * h) / h), fz = Math.ceil(2 * hz / h);
  const air = new Air(mod).init({ h, g, x: [pad(up, h, g), fx, pad(4, h, g), -hx], y: [pad(up, h, g), fy, pad(up, h, g), y0 - 3.2 * h], z: [pad(up, h, g), fz, pad(up, h, g), -hz], ...o }); air.wind(() => [1, 0]).fill();
  const P = (u, v) => { const q = u - .5, n = cam * 4 * u * (1 - u); return [q * c + n * s, y0 + v * AR, -q * s + n * c].map((x, i) => i === 2 ? x : x); }, lay = layout(P, h, o.gap, o.inset ?? INSET), pts = points(P, lay, new Float32Array(lay.length * 10)), T = o.T || 14, S = .5 * RHO * AR, Hh = []; air.sail(pts);
  let L = 0, Dr = 0, w = 0, t0 = performance.now(), leak = 0; while (air.t < T) { const dt = air.step(), r = air.x, f = air.read(); Hh.push([air.t, -f.F[2] * -1 / S, f.F[0] / S]); if (air.t > T * (o.from ?? .5)) { L += dt * f.F[2] / S; Dr += dt * f.F[0] / S; w += dt; leak += dt * f.leak; } } L /= w; Dr /= w;
  return { L, D: Dr, N: L * c + Dr * s, leak: leak / w, ms: (performance.now() - t0) / Hh.length, steps: Hh.length, cells: air.cells, n: air.n, pts: lay.length, H: Hh, air, div: air.read().div };
}

// A sail standing over water. P(u, v) in metres with y the height above the water, wind blowing along +x at the given profile (default uniform).
export function sailCase(P, o = {}) {
  const h = o.h || .2, g = o.g || 1.28, room = o.room || 6, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) P(i / 8, j / 8).forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); });
  const m = 3.2 * h, X = Math.ceil((hi[0] - lo[0] + 2 * m + (o.wake ?? 1)) / h), Y = Math.ceil((hi[1] - lo[1] + 2 * m) / h), Z = Math.ceil((hi[2] - lo[2] + 2 * m) / h), y0 = Math.max(.05, lo[1] - m), air = new Air(mod).init({ h, g, x: [pad(room, h, g), X, pad(1.4 * room, h, g), lo[0] - m], y: [Math.max(1, Math.round(y0 / h / 1.3)), Y, pad(room, h, g), y0], z: [pad(room, h, g), Z, pad(room, h, g), lo[2] - m], ...o });
  const V = o.V || 5, pr = o.profile || (() => 1); air.wind(y => [V * pr(y), 0]).fill(); const lay = layout(P, h, o.gap, INSET), pts = points(P, lay, new Float32Array(lay.length * 10)); air.sail(pts); let S = o.S; if (!S) { const q = points(P, layout(P, .1, .9, 0), []); S = 0; for (let i = 6; i < q.length; i += 10) S += q[i]; }
  const T = (o.T || 12) * (o.c || 2) / V, q = .5 * RHO * V * V * S, F = [0, 0, 0], M = [0, 0, 0], H = []; let w = 0; const t0 = performance.now(); while (air.t < T) { const dt = air.step(), r = air.read(); H.push([air.t, r.F]); if (air.t > T * (o.from ?? .5)) { for (let i = 0; i < 3; i++) { F[i] += dt * r.F[i] / q; M[i] += dt * r.M[i] / q; } w += dt; } }
  return { CD: F[0] / w, CY: F[1] / w, CZ: F[2] / w, M: M.map(x => x / w), S, air, H, q, ms: (performance.now() - t0) / H.length, cells: air.cells, pts, lay };
}
// any sail given as strips (le: how far its front edge is behind the mast, c: width, y: height), with the same belly and twist rules as the triangle below
export function strips(S, { cam = .1, draft = .42, twist = 0 }, a) {
  const at = (v, k) => { const t = Math.max(0, Math.min(S.length - 1.001, v * S.length - .5)), i = t | 0, d = v * S.length - .5 - i; return S[i][k] + (S[i + 1][k] - S[i][k]) * d; };
  return (u, v) => { const c = Math.max(.03, at(v, 'c')), x = at(v, 'le') + c * u, b = (a - twist * v) * D, p = draft, n = cam * c * (u < p ? (2 * p * u - u * u) / (p * p) : (1 - 2 * p + 2 * p * u - u * u) / ((1 - p) * (1 - p))); return [x * Math.cos(b) + n * Math.sin(b), at(v, 'y'), -x * Math.sin(b) + n * Math.cos(b)]; };
}
// triangular sail: luff from tack to peak, chord at angle a (degrees) to the wind at the boom and `twist` more at the peak, belly `cam` of the chord
export function triangle({ tack = [0, 0], peak, clew, cam = .1, draft = .42, twist = 0 }, a) {
  return (u, v) => { const lx = tack[0] + (peak[0] - tack[0]) * v, ly = tack[1] + (peak[1] - tack[1]) * v, tx = clew[0] + (peak[0] - clew[0]) * v, ty = clew[1] + (peak[1] - clew[1]) * v, c = tx - lx, x = lx + c * u, y = ly + (ty - ly) * u, b = (a - twist * v) * D, p = draft, n = cam * c * (u < p ? (2 * p * u - u * u) / (p * p) : (1 - 2 * p + 2 * p * u - u * u) / ((1 - p) * (1 - p))); return [x * Math.cos(b) + n * Math.sin(b), y, -x * Math.sin(b) + n * Math.cos(b)]; };
}
