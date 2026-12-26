// Steady-state speed prediction from the same coefficients the live boat uses, plus "best trim right now".
import { KIND, STRIP, NS, DIM, sailCoef, foilCoef, hullDrag, twistAt, rigShape, RHOA, RHO, G, D2R, cp, downwash, wake } from './boat.js';
import { profile } from './wind.js';
const C = [0, 0], RS = [0, 1];
// forces from the sail for a wind given in boat axes (flow vector ax,az at 3 m, boat speed u, leeway lam), boom angle be; o=[Fx,Fz]
// vang: how hard the vang is pulled on, for a boat that has one
export function rigForce(wx, wz, u, vz, be, load, bad, o, vang) {
  let hold, deep = 0; if (KIND.vang) { rigShape(vang === undefined ? .5 : vang, be, RS); hold = RS[0]; deep = RS[1]; }
  let X = 0, Z = 0, M = 0, T = 0, a0 = 0; for (let i = 0; i < NS; i++) {
    const s = STRIP[i], pr = profile(s.y), rx = wx * pr - u, rz = wz * pr - vz, sp = Math.hypot(rx, rz) || 1e-6, sg0 = be > 0 ? 1 : -1, B = be + twistAt(s.f, load, hold) * sg0, cB = Math.cos(B), sB = Math.sin(B), ux = rx / sp, uz = rz / sp, dt = -ux * cB + uz * sB, dn = ux * sB + uz * cB, ia = Math.abs(Math.atan2(dn, dt)) / D2R; sailCoef(ia, KIND.badTack && dn > 0, C, deep);
    if (i === 3) a0 = Math.atan2(dn, dt) / D2R; const sg = dn >= 0 ? 1 : -1, Q = .5 * RHOA * sp * sp * s.A; let nx = -uz, nz = ux; if ((nx * sB + nz * cB < 0) !== (sg < 0)) { nx = -nx; nz = -nz; } const back = sg !== sg0 ? .25 : 1;
    const f = Q * (C[1] * uz + C[0] * back * nz), g = Q * (C[1] * ux + C[0] * back * nx); X += g; Z += f; M += f * s.y; T += (s.le + s.c * (ia > 90 ? 1 - cp(180 - ia) : cp(ia))) * (g * sB + f * cB);
  } o[0] = X; o[1] = Z; o[2] = a0; o[3] = M; o[4] = T; return o; // o[3]: tipping moment about the waterline, o[4]: twist about the mast, which the sheet hands on to the hull
}
const F = [0, 0, 0, 0, 0];
// The speed she settles at for a given wind, heading, boom angle and daggerboard, from the same coefficients as the full simulation but without waves or motion.
// bad: the tack that presses the sail on the mast. Returns speed u, leeway in degrees, speed made good to windward v, and how far the sailor must hike.
export function steady(tws, twa, crewKg, boom, board = 1, bad = false, u = Math.min(2, tws * .4) + .1, n = 60, vang) {
  const wx = -tws * Math.cos(twa * D2R), wz0 = -tws * Math.sin(twa * D2R) * (bad ? -1 : 1), be = (bad ? 1 : -1) * boom * D2R, K = KIND, bX = DIM.boardX + (K.sweep ? K.sweep * (1 - board) : 0), W = (K.mHull + crewKg) * G, bd = Math.max(.02, board), A = DIM.boardL * DIM.boardC * bd, AR = Math.max(.6, DIM.boardAR * bd), Ar = DIM.rudA, behind = Math.min(1, DIM.boardL * bd / DIM.rudL); let dw = 0, vz = 0, load = .4, al = 0;
  for (let k = 0; k < n; k++) {
    rigForce(wx, wz0, u, vz, be, load, bad, F, vang); const aw = Math.hypot(wx * .85 - u, wz0 * .85), X = F[0] + .5 * RHOA * K.windage[0] * aw * (wx * .85 - u), Zw = .5 * RHOA * K.windage[1] * aw * wz0 * .85, Z = F[1] + Zw; load += (Math.min(1.2, Math.abs(F[1]) / 330) - load) * .4;
    const q = .5 * RHO * Math.max(.02, u * u), lam = Math.atan2(vz, u); foilCoef(lam, AR, C); const Sb = q * A * C[0], Db = q * A * C[1]; const miss = (bX - DIM.rudX) * Math.min(9, Math.abs(vz) / u); dw = downwash(C[0], AR, behind, miss); const hs = .5 * RHO * .95 * .06 * 3.6 * vz * Math.abs(vz) + 26 * .6 * 3.6 * vz;
    // the rudder carries whatever keeps her from turning, so a raised board, which grips less, shows up as more helm, more drag and more leeway.
    // The last two parts: the hull's own turn toward its drift, and the drive, which acts off to the low side when she heels
    const want = (-(DIM.mastX + .12) * F[1] + F[4] + .18 * Zw + (bX + .12) * Sb + .12 * hs + K.hullTurn * u * vz + Math.sign(F[1]) * F[0] * K.driveArm * Math.sin((3.5 + 4.5 * reach(Math.abs(F[3]), crewKg, u)) * D2R)) / (-DIM.rudX - .12), qr = q * wake(behind, miss); foilCoef(al, DIM.rudAR, C); al = Math.max(-.33, Math.min(.33, al + .35 * (want / (qr * Ar) - C[0]) / 3)); foilCoef(al, DIM.rudAR, C); const Sr = qr * Ar * C[0], Dr = qr * Ar * C[1];
    const R = hullDrag(u, W) * 1.02 + (Db + Dr) - Sb * Math.sin(lam) - Sr * Math.sin(lam - dw); u += Math.max(-.25, Math.min(.25, (X - R) / (24 + 40 * u))); if (u < .02) u = .02; vz += Math.max(-.1, Math.min(.1, (Z - Sb - Sr - hs) / (700 * u + 160)));
  } const lee = Math.abs(Math.atan2(vz, u)) / D2R; return { u, lee, v: u * Math.cos((twa + lee) * D2R), reach: reach(Math.abs(F[3]), crewKg, u), a: F[2], helm: (al - Math.atan2(vz, u) + dw) / D2R };   // helm: rudder angle, + = tiller toward the wind when u and the drift are to the same side
}
export const TWS = [1, 2, 3, 4, 5, 6, 7, 8.5, 10, 12, 14];
export function polarAt(P, tws) { // blended row helpers
  let i = 0; while (i < P.length - 2 && P[i + 1].tws < tws) i++; const a = P[i], b = P[i + 1], t = Math.max(0, Math.min(1, (tws - a.tws) / (b.tws - a.tws))), m = (x, y) => x + (y - x) * t;
  return { upA: m(a.up.a, b.up.a), upLee: m(a.up.l, b.up.l), upU: m(a.up.u, b.up.u), upV: m(a.up.v, b.up.v), dnA: m(a.dn.a, b.dn.a), dnV: m(a.dn.v, b.dn.v), dnU: m(a.dn.u, b.dn.u), speed(twa) { const f = Math.max(0, Math.min(29.99, (twa - 30) / 5)), k = f | 0, q = f - k; const g = r => r.u[k] * (1 - q) + r.u[k + 1] * q; return m(g(a), g(b)) * (twa < 30 ? Math.max(0, twa / 30) ** 2 : 1); } };
}
// How far out the sailor must hike (metres; KIND.reach is all of it) to hold a tipping moment M at speed u. Measured in the full simulation, see tools/test_guide.mjs
export const reach = (M, kg, u) => M / (kg * G) + KIND.reachU * Math.max(0, u - 1.5);
// What each sheet position is worth right now, in newtons of drive: the sail's forward push, less the drag and the leeway that its sideways push costs through the
// daggerboard, less a stiff price for more tipping moment than the sailor can hold down with a little kept in hand for a puff.
export class Trim {
  set(boat) {
    const R = boat.R, wa = boat.tw, u = this.u = boat.fwdSpeed; this.b = boat; this.wx = R[0] * wa[0] + R[6] * wa[1]; this.wz = R[2] * wa[0] + R[8] * wa[1]; this.vz = R[2] * boat.v[0] + R[8] * boat.v[2]; this.side = this.wz > 0 ? 1 : -1; this.kg = boat.crewKg; this.load = boat.load; const v = Math.max(.9, u), q = .5 * RHO * v * v, board = Math.max(.12, boat.board), A = DIM.boardL * DIM.boardC * board, AR = Math.max(.6, DIM.boardAR * board); foilCoef(.06, AR, C); const c = C[0] / .06; foilCoef(.05, DIM.rudAR, C);
    this.sl = q * (A * c + DIM.rudA * C[0] / .05 * .8) + 26 * .6 * 3.6 * v; this.di = 1 / (Math.PI * AR * q * A * 1.1); const th = Math.abs(Math.atan2(this.wz, -this.wx)), up = Math.max(0, Math.min(1, (1.31 - th) / .35)); this.R = Math.max(12, hullDrag(v, (KIND.mHull + this.kg) * G)); this.lee = up * Math.tan(Math.min(th, 1.1)) * 2.4 * this.R; return this;
  }
  at(deg) { const o = this.o || (this.o = [0, 0, 0, 0]); rigForce(this.wx, this.wz, this.u, this.vz, this.side * deg * D2R, this.load, this.side > 0, o, this.b.vang); const Z = Math.abs(o[1]), r = this.r = reach(Math.abs(o[3]), this.kg, this.u); this.inc = o[2] * this.side; return o[0] - Z * Z * this.di - this.lee * Z / this.sl - Math.max(0, r - (KIND.reach === .97 ? .86 : KIND.reach - .11)) * 1600 - (this.inc < 1 ? 30 : 0); }
}
// How much daggerboard is fastest for a heading off the wind: all of it upwind, about half from a close reach to a beam reach, a hand's width (15 cm) on a run.
export const bestBoard = twa => { const T = KIND.board, n = T.length - 1; let k = 0; if (twa <= T[0][0]) return 1; if (twa >= T[n][0]) return T[n][1]; while (twa > T[k + 1][0]) k++; const t = (twa - T[k][0]) / (T[k + 1][0] - T[k][0]); return T[k][1] + (T[k + 1][1] - T[k][1]) * t; };
// How hard the vang should be pulled on, 0 to 1: just snug upwind in a light wind, right on once there is more wind than the sailor can hold up, and eased for a reach or a run.
// Swept in the full simulation
export const bestVang = (tws, twa) => { const c = (x, a, b) => Math.max(a, Math.min(b, x)), up = c(.3 + (tws - 4.5) / 3 * .7, .3, 1), k = c((85 - twa) / 30, 0, 1); return .4 + (up - .4) * k; };
export const twaOf = b => Math.abs(((b.tw[3] - b.heading + 540) % 360 + 360) % 360 - 180);
const TR = new Trim();
// Best boom angle for the wind the boat feels at this instant. now: what the present trim is worth; gain: how much of the hull's drag the best trim would win back
export function bestTrim(boat) {
  if (!boat.tw) return null; const t = TR.set(boat); const lo = KIND.sheet[0]; let b0 = lo, f0 = -1e9; for (let b = lo; b <= 95; b += 4) { const v = t.at(b); if (v > f0) { f0 = v; b0 = b; } } const m = b0; for (let b = Math.max(lo - 1, m - 3); b <= m + 3; b++) { const v = t.at(b); if (v > f0) { f0 = v; b0 = b; } } t.at(b0); return { boom: b0, side: t.side, drive: f0, reach: t.r, inc: t.inc, R: t.R };
}

// The sheet gives a little under load, so it has to come in slightly past the boom angle that is wanted
export const sheetFor = (boat, boom) => Math.max(2, boom - Math.max(0, boat.sheetLoad || 0) / 7000 / D2R);
// Sheet the sail the way a competent sailor would, including hauling it across when by the lee.
export function autoSheet(boat, best = bestTrim(boat)) {
  if (!best) return best; const b = boat.boom / D2R, lee = Math.sign(b) !== best.side && Math.abs(b) > 12 && Math.abs(boat.awa) < 168 && Math.abs(boat.awa) > 80;
  // tiller hard over to turn away from the wind and she won't go: let the sail out until she does
  const c01 = x => Math.max(0, Math.min(1, x)), aw = Math.abs(boat.awa || 0), f = c01((boat.crew.away - .45) / .45) * c01((aw - 24) / 14) * c01((boat.tw[2] - 4) / 3);
  if (KIND.vang) boat.vangCmd = bestVang(boat.tw[2], twaOf(boat));
  boat.sheetCmd = lee ? 6 : sheetFor(boat, Math.min(95, best.boom + f * 34)); return best;
}
