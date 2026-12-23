// Steady-state speed prediction from the same coefficients the live boat uses, plus "best trim right now".
import { STRIP, NS, DIM, sailCoef, foilCoef, hullDrag, twistAt, RHOA, RHO, G, D2R } from './boat.js';
import { profile } from './wind.js';
const C = [0, 0];
// forces from the sail for a wind given in boat axes (flow vector ax,az at 3 m, boat speed u, leeway lam), boom angle be; o=[Fx,Fz]
export function rigForce(wx, wz, u, vz, be, load, bad, o) {
  let X = 0, Z = 0, a0 = 0; for (let i = 0; i < NS; i++) {
    const s = STRIP[i], pr = profile(s.y), rx = wx * pr - u, rz = wz * pr - vz, sp = Math.hypot(rx, rz) || 1e-6, sg0 = be > 0 ? 1 : -1, B = be + twistAt(s.f, load) * sg0, cB = Math.cos(B), sB = Math.sin(B), ux = rx / sp, uz = rz / sp, dt = -ux * cB + uz * sB, dn = ux * sB + uz * cB, ia = Math.abs(Math.atan2(dn, dt)) / D2R; sailCoef(ia, dn > 0, C);
    if (i === 3) a0 = Math.atan2(dn, dt) / D2R; const sg = dn >= 0 ? 1 : -1, Q = .5 * RHOA * sp * sp * s.A; let nx = -uz, nz = ux; if ((nx * sB + nz * cB < 0) !== (sg < 0)) { nx = -nx; nz = -nz; } const back = sg !== sg0 ? .25 : 1;
    X += Q * (C[1] * ux + C[0] * back * nx); Z += Q * (C[1] * uz + C[0] * back * nz);
  } o[0] = X; o[1] = Z; o[2] = a0; return o;
}
const F = [0, 0, 0];
export function solve(tws, twa, crewKg, board = 1, bad = false) {
  // wind from starboard at angle twa: flow vector in boat axes; boom goes to port (negative)
  const wx = -tws * Math.cos(twa * D2R), wz0 = -tws * Math.sin(twa * D2R) * (bad ? -1 : 1), sgn = bad ? 1 : -1, W = (74 + crewKg) * G, Mmax = crewKg * G * .95 + 90, A = DIM.boardL * DIM.boardC * board, Ar = DIM.rudA; let best = null, u = 1.2;
  for (let b = 2; b <= 92; b += 3) {
    let vz = 0, load = .4; u = best ? best.u : Math.min(2, tws * .4) + .1;
    for (let k = 0; k < 70; k++) {
      rigForce(wx, wz0, u, vz, sgn * b * D2R, load, bad, F); const aw = Math.hypot(wx * .85 - u, wz0 * .85), X = F[0] + .5 * RHOA * .6 * aw * (wx * .85 - u), Z = F[1] + .5 * RHOA * .7 * aw * wz0 * .85; load += (Math.min(1.2, Math.abs(F[1]) / 330) - load) * .4;
      const q = .5 * RHO * Math.max(.02, u * u), lam = Math.atan2(vz, u); foilCoef(lam, DIM.boardAR * board, C); const Sb = q * A * C[0], Db = q * A * C[1]; foilCoef(lam * .8, DIM.rudAR, C); const Sr = q * Ar * C[0], Dr = q * Ar * C[1], hs = .5 * RHO * .95 * .06 * 3.6 * vz * Math.abs(vz) + 26 * .6 * 3.6 * vz;
      const R = hullDrag(u, W) * 1.02 + (Db + Dr) - (Sb + Sr) * Math.sin(lam); u += Math.max(-.25, Math.min(.25, (X - R) / (24 + 40 * u))); if (u < .02) u = .02; vz += Math.max(-.1, Math.min(.1, (Z - Sb - Sr - hs) / (700 * u + 160)));
    }
    const M = Math.abs(F[1]) * 2.62; if (M > Mmax * 1.02) continue; const lee = Math.abs(Math.atan2(vz, u)) / D2R; if (!best || u > best.u) best = { u, boom: b, lee, M, a: F[2] };
  } return best || { u: 0, boom: 90, lee: 0, M: 0, a: 0 };
}
export const TWS = [1, 2, 3, 4, 5, 6, 7, 8.5, 10, 12, 14];
export function buildPolar(crewKg) {
  const out = []; for (const s of TWS) {
    const row = { tws: s, u: [], boom: [], lee: [] }; let up = { v: -1 }, dn = { v: -1 };
    for (let a = 30; a <= 180; a += 5) { const r = solve(s, a, crewKg), g = solve(s, a, crewKg, 1, true); row.u.push((r.u + g.u) / 2); row.boom.push(r.boom); row.lee.push(r.lee); }
    // refine best angles with the interpolated curve
    for (let a = 32; a <= 178; a += .5) { const i = Math.min(29, Math.floor((a - 30) / 5)), t = (a - 30) / 5 - i, u = row.u[i] * (1 - t) + row.u[i + 1] * t, l = row.lee[i] * (1 - t) + row.lee[i + 1] * t, v = u * Math.cos((a + l) * D2R); if (v > up.v) up = { v, a, u, l }; if (-v > dn.v) dn = { v: -v, a, u, l }; }
    row.up = up; row.dn = dn; out.push(row);
  } return out;
}
export function polarAt(P, tws) { // blended row helpers
  let i = 0; while (i < P.length - 2 && P[i + 1].tws < tws) i++; const a = P[i], b = P[i + 1], t = Math.max(0, Math.min(1, (tws - a.tws) / (b.tws - a.tws))), m = (x, y) => x + (y - x) * t;
  return { upA: m(a.up.a, b.up.a), upLee: m(a.up.l, b.up.l), upU: m(a.up.u, b.up.u), upV: m(a.up.v, b.up.v), dnA: m(a.dn.a, b.dn.a), dnV: m(a.dn.v, b.dn.v), dnU: m(a.dn.u, b.dn.u), speed(twa) { const f = Math.max(0, Math.min(29.99, (twa - 30) / 5)), k = f | 0, q = f - k; const g = r => r.u[k] * (1 - q) + r.u[k + 1] * q; return m(g(a), g(b)) * (twa < 30 ? Math.max(0, twa / 30) ** 2 : 1); } };
}
// Best boom angle for the wind the boat feels at this instant, without exceeding what the sailor can hold down.
export function bestTrim(boat) {
  const R = boat.R, wa = boat.tw; if (!wa) return null; const wx = R[0] * wa[0] + R[6] * wa[1], wz = R[2] * wa[0] + R[8] * wa[1], u = boat.fwdSpeed, vz = R[2] * boat.v[0] + R[8] * boat.v[2], sg = wz > 0 ? 1 : -1, Mmax = boat.crewKg * G * .92 + 60; let b0 = null, f0 = -1e9; const o = [0, 0, 0];
  for (let b = 3; b <= 95; b += 2) { rigForce(wx, wz, u, vz, sg * b * D2R, boat.load, sg > 0, o); const M = Math.abs(o[1]) * 2.62; let val = o[0] - Math.max(0, M - Mmax) * .9; if (o[2] * sg < 1) val -= 30; if (val > f0) { f0 = val; b0 = b; } }
  return { boom: b0, side: sg, drive: f0 };
}

// Sheet the sail the way a competent sailor would, including hauling it across when by the lee.
export function autoSheet(boat, best = bestTrim(boat)) {
  if (!best) return best; const b = boat.boom / D2R, lee = Math.sign(b) !== best.side && Math.abs(b) > 12 && Math.abs(boat.awa) < 168 && Math.abs(boat.awa) > 80;
  boat.sheetCmd = lee ? 6 : best.boom; return best;
}
