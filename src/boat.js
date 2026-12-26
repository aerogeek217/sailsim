// Six-degree-of-freedom Sunfish. Body axes: +x bow, +y up, +z starboard, origin amidships at the keel line.
import { profile } from './wind.js';
export const RHO = 1000, RHOA = 1.215, G = 9.81, D2R = Math.PI / 180;
const lerpT = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return T[T.length - 1][1]; };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// Mast and daggerboard slot are measured off the class rules' hardware drawing. The gooseneck is 19 1/2 in from the front of the boom, the tuning guide's setting for
// 8 to 12 knots, which puts the front corner of the sail 46 cm ahead of the mast.
export const DIM = { L: 4.19, deck: 0.34, mastX: 0.97, tackFwd: 0.46, tackY: 1.20, foot: 3.9, luff: 4.1, aFoot: 6 * D2R, aLuff: 67 * D2R, boardX: 0.12, boardC: 0.235, boardL: 0.76, boardAR: 4.6, rudAR: 2.6, rudX: -2.17, rudA: 0.090, rudL: 0.41 };
// ---- hull shape (shared with the 3-D model) ----
// Lines follow the class rules plan and board diagram (13 3/8 in deck to hull at the trunk, narrow transom). The side height is
// measured from two photos with the camera position worked out: about 8 cm at the stern, 13 cm a metre further forward, 16 cm
// amidships. The deck overhangs the hull by about 4 cm all round.
export const hull = {
  beam: x => { const t = (x + 2.095) / 4.19; return t < .46 ? .285 + .335 * Math.sin(Math.PI / 2 * Math.pow(Math.max(0, t) / .46, 1.52)) : .62 * Math.pow(Math.max(0, 1 - Math.pow((t - .46) / .54, 2.15)), .84); },       // half-beam at deck
  wall: x => { const b = hull.beam(x); return b - Math.min(.038, b * .4); },       // half-width of the hull just under the deck lip
  chine: x => { const t = (x + 2.095) / 4.19; return hull.wall(x) * (t < .5 ? .955 : .955 - .32 * Math.pow((t - .5) / .5, 1.5)); },
  keel: x => { const t = (x + 2.095) / 4.19; return t < .45 ? .070 * Math.pow((.45 - t) / .45, 1.8) : .205 * Math.pow((t - .45) / .55, 3.0); },
  chineY: x => hull.keel(x) + .112 * Math.pow(hull.chine(x) / .56, .85),
  deck: x => { const t = (x + 2.095) / 4.19; return .266 + .092 * Math.pow(Math.max(0, (t - .35) / .65), 1.7) - .070 * Math.pow(Math.max(0, (.45 - t) / .45), 1.3); },   // edge of the deck
  top: (x, z) => { const b = Math.max(.012, hull.beam(x)), q = Math.min(1, Math.abs(z) / b); return hull.deck(x) + .066 * Math.pow(b / .62, 1.3) * (1 - q * q); },           // crowned deck surface
};
const voxels = (nx, nz) => {
  const VOX = [], dx = 4.19 / nx;
  for (let i = 0; i < nx; i++) {
    const x = -2.095 + (i + .5) * dx, b = hull.wall(x) / .96, c = hull.chine(x), k = hull.keel(x), cy = hull.chineY(x), d = hull.deck(x), w = (b + c);
    for (let j = 0; j < nz; j++) { const z = ((j + .5) / nz * 2 - 1) * (b * .96), bot = Math.abs(z) < c ? k + (cy - k) * Math.pow(Math.abs(z) / c, 1.25) : cy + (Math.abs(z) - c) / Math.max(.01, b - c) * .12, n = 3, h = (hull.top(x, z) - bot) / n; for (let l = 0; l < n; l++) VOX.push([x, bot + (l + .5) * h, z, dx * (2 * b * .96 / nz) * h, h, l === 0 ? 1 : 0, i]); }
  }
  VOX.nx = nx; VOX.nz = nz; return VOX;
};
const FULL = voxels(13, 5), LITE = voxels(7, 3);
// ---- coefficients ----
// Drag area of everything but the sail, m2, end on and side on: sailor .55 and .6, hull .2 and .6 (partly sheltered by the water), mast and spars .2 and .1
export const WINDAGE = [.95, 1.3];
// Lift and drag of a slice of sail against angle of attack. Past 40 degrees these follow the wind-tunnel tests of a Laser sail (tools/data), the nearest
// published relative of a Sunfish's; the peak follows the "low lift" mainsail of the ORC rating rule; below that they follow our own airflow solver with the real cloth shape
const CLt = [[0, 0], [2, .08], [4, .22], [7, .49], [10, .75], [14, 1.03], [18, 1.22], [22, 1.32], [26, 1.32], [30, 1.24], [40, 1.09], [50, .95], [60, .77], [75, .42], [90, 0]];
const CDt = [[0, .12], [3, .105], [6, .11], [10, .15], [14, .215], [18, .295], [22, .38], [26, .47], [30, .56], [40, .79], [50, .99], [60, 1.16], [75, 1.34], [90, 1.41]];
export function sailCoef(a, badTack, o) { // a: incidence 0..180 deg
  const r = a > 90; if (r) a = 180 - a; let l = lerpT(CLt, a), d = lerpT(CDt, a);
  if (badTack) { l *= 1 - .055 * clamp(a / 6, 0, 1) * clamp((60 - a) / 25, 0, 1); d += .014; }
  o[0] = r ? l * .72 : l; o[1] = d; return o;
}
export function foilCoef(a, arE, o) { // a: signed radians -pi..pi
  let s = a < 0 ? -1 : 1, x = Math.abs(a); let rev = 1; if (x > Math.PI / 2) { x = Math.PI - x; rev = -1; }
  const slope = 6.0 * arE / (arE + 2.2), st = .285, clm = slope * st * .93; let cl;
  if (x < st) cl = slope * x * (1 - .26 * (x / st) ** 3); else { const t = clamp((x - st) / .30, 0, 1); cl = (slope * st * .74) * (1 - t) + t * 1.12 * Math.sin(2 * x); }
  const cd = .013 + cl * cl / (Math.PI * arE * .9) * (x < st ? 1 : .5) + (x > st ? 1.25 * Math.sin(x) ** 2 * clamp((x - st) / .30, 0, 1) : .05 * x * x);
  o[0] = cl * s * rev; o[1] = cd; return o;
}
const Rt = [[0, 0], [.5, 1.5], [1, 7], [1.5, 17], [2, 37], [2.4, 66], [2.8, 106], [3.2, 138], [3.6, 160], [4, 186], [5, 262], [6, 362], [7, 490], [9, 800]];
export const hullDrag = (u, W) => lerpT(Rt, Math.abs(u)) * Math.pow(W / 1520, u > 1.6 ? 1.15 : .7);
// ---- sail strips ----
export const NS = 8; export const STRIP = []; {
  const { tackFwd, tackY, foot, luff, aFoot, aLuff } = DIM, cx = -tackFwd + foot * Math.cos(aFoot), cy = foot * Math.sin(aFoot), hx = -tackFwd + luff * Math.cos(aLuff), hy = luff * Math.sin(aLuff);
  for (let i = 0; i < NS; i++) { const y = (i + .5) / NS * hy, le = -tackFwd + y / Math.tan(aLuff), te = y < cy ? -tackFwd + y / Math.tan(aFoot) : cx + (hx - cx) * (y - cy) / (hy - cy); STRIP.push({ y: tackY + y, f: y / hy, le, c: te - le, A: (te - le) * hy / NS }); }
}
export const SAIL_AREA = STRIP.reduce((s, q) => s + q.A, 0);
export const twistAt = (f, load) => (3 + 9 * load) * D2R * f;
// Where along the chord the force acts, against angle of attack, from our airflow solver with a 9% belly (tools/test_helm.mjs repeats it). A curved sail is pushed near its
// middle at small angles, moves forward to about 40% as it is sheeted in, and back to the middle when the wind is square on.
const CPt = [[0, .68], [4, .64], [8, .555], [12, .495], [16, .46], [20, .44], [25, .425], [35, .41], [50, .445], [70, .48], [90, .52]];
export const cp = a => lerpT(CPt, a);
// The daggerboard bends the water it leaves behind, so the rudder meets it at a smaller angle (about half the leeway with the board down, which is also what towing-tank
// tests of keel yachts find) and about a tenth slower. s: share of the rudder that is behind the board, d: how far to one side the wake passes, metres. Sliding or
// spinning, the rudder is clear of it
export const downwash = (cl, ar, s, d) => 2 * cl / (Math.PI * ar) * s / (1 + (d / .6) ** 2), wake = (s, d) => (1 - .1 * s * Math.exp(-((d / .35) ** 2))) ** 2;
// Sideways added mass of a hull section of draught d, kg per metre. A hull moving slightly sideways is turned toward its drift by the water it has to push aside
export const slab = d => .5 * Math.PI * RHO * d * d;

export class Boat {
  constructor(env, o = {}) {
    this.env = env; this.vox = o.lite ? LITE : FULL; this.draft = new Float64Array(this.vox.nx); this.cen = new Float64Array(this.vox.nx); this.deep = new Float64Array(this.vox.nx); this.dw = 0; this.mHull = 74; this.crewKg = o.crewKg || 78; this.p = [0, .0, 0]; this.q = [1, 0, 0, 0]; this.v = [0, 0, 0]; this.w = [0, 0, 0];
    this.tiller = 0; this.tillerCmd = 0; this.helm = 0; this.awa = 0; this.sheet = 30; this.sheetCmd = 30; this.board = 1; this.boardCmd = 1; this.boom = 0; this.boomV = 0; this.fill = 0; this.load = 0;
    this.crew = { z: 0, x: -.45, lean: 0, side: 1, est: 0, cmd: 0, away: 0 }; this.state = 'sail'; this.tState = 0; this.righting = false; this.F = {}; this.autoTrim = false; this.t = 0; this.splash = 0; this.aground = 0; this.strip = STRIP.map(() => ({ a: 0, v: 0, f: [0, 0, 0] })); this.awS = [0, 0, 0]; this.dist = 0;
    this._s = [0, 0, 0, 0, 0, 0]; this._w = [0, 0, 0, 0]; this._c = [0, 0]; this.sh = [1, 1, 0]; this.col = new Float64Array(13 * 5 * 6); this.R = new Float64Array(9);
  }
  place(x, z, head) { const a = -(head - 90) * D2R / 2; this.q = [Math.cos(a), 0, Math.sin(a), 0]; this.p = [x, -.07, z]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.boom = 0; this.boomV = 0; this.state = 'sail'; this.tState = 0; this.crew.z = 0; this.crew.est = 0; this.crew.away = 0; this.crew.lean = 0; this.fill = 0; this.helm = 0; this.rot(); }
  rot() { const [w, x, y, z] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y); R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x); R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y); }
  get heading() { return (Math.atan2(this.R[0], -this.R[6]) / D2R + 360) % 360; }
  get heel() { return Math.atan2(-this.R[5], this.R[4]) / D2R; }        // + = starboard side down
  get pitch() { return Math.asin(clamp(this.R[3], -1, 1)) / D2R; }
  get fwdSpeed() { const R = this.R, v = this.v; return R[0] * v[0] + R[3] * v[1] + R[6] * v[2]; }
  get speed() { return Math.hypot(this.v[0], this.v[2]); }
  toWorld(b, o) { const R = this.R, p = this.p; o[0] = p[0] + R[0] * b[0] + R[1] * b[1] + R[2] * b[2]; o[1] = p[1] + R[3] * b[0] + R[4] * b[1] + R[5] * b[2]; o[2] = p[2] + R[6] * b[0] + R[7] * b[1] + R[8] * b[2]; return o; }
  step(dt) {
    const { env, R, p, v, w } = this, waves = env.waves, S = this._s; this.t += dt; this.rot();
    const rot = (x, y, z) => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z], inv = (x, y, z) => [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z];
    const vb = inv(v[0], v[1], v[2]); let Fx = 0, Fy = 0, Fz = 0, Mx = 0, My = 0, Mz = 0;   // body frame, about CG0
    const CG = [-.12, .5, 0];
    const add = (fx, fy, fz, x, y, z) => { Fx += fx; Fy += fy; Fz += fz; y -= CG[1]; x -= CG[0]; Mx += y * fz - z * fy; My += z * fx - x * fz; Mz += x * fy - y * fx; };
    const up = [R[3], R[4], R[5]];                                                             // world up seen from the body
    // --- slow inputs ---
    const T = this.tillerCmd - this.tiller; this.tiller += clamp(T, -3.2 * dt, 3.2 * dt);
    this.sheet += clamp(this.sheetCmd - this.sheet, -55 * dt, 75 * dt); this.board += clamp(this.boardCmd - this.board, -.9 * dt, .9 * dt);
    const heel = this.heel, sail = this.state === 'sail';
    // --- water under the hull ---
    env.wind.shelter(p[0], p[2], this.sh); const ws = this.sh[1]; this.waveScale = ws;
    let sub = 0, tot = 0, bowSub = 0, wx = 0, wz = 0, n = 0; const kD = 2300, VOX = this.vox, nX = VOX.nx, dX = 4.19 / nX, draft = this.draft.fill(0), cen = this.cen.fill(0), deep = this.deep.fill(0); let col = 0, cz = 9;
    let last = -1, lx = 0, lz = 0;
    for (let i = 0; i < VOX.length; i++) {
      const q = VOX[i], W0 = p[0] + R[0] * q[0] + R[1] * q[1] + R[2] * q[2], W1 = p[1] + R[3] * q[0] + R[4] * q[1] + R[5] * q[2], W2 = p[2] + R[6] * q[0] + R[7] * q[1] + R[8] * q[2];
      if (last < 0 || Math.abs(W0 - lx) + Math.abs(W2 - lz) > .06) { waves.sample(W0, W2, ws, S); if (env.wake) S[0] += env.wake(W0, W2, this); lx = W0; lz = W2; last = i; }
      const h = q[4], s = clamp((S[0] - W1) / h + .5, 0, 1); tot += q[3]; if (s <= 0) continue; sub += s * q[3]; wx += S[3] * s; wz += S[5] * s; n += s; { const k = s * h / VOX.nz; draft[q[6]] += k; cen[q[6]] += k * q[2]; if (q[2] !== cz) { cz = q[2]; col = 0; } col += s * h; if (col > deep[q[6]]) deep[q[6]] = col; }
      const f = RHO * G * q[3] * s, nx = -S[1], nz = -S[2]; const fb = inv(f * nx, f, f * nz);
      // vertical damping, stronger when slamming down
      const ry = q[1] - CG[1], rx = q[0] - CG[0], vy = vb[1] + w[2] * rx - w[0] * q[2], wv = R[1] * S[3] + R[4] * S[4] + R[7] * S[5]; const rel = vy - wv; if (q[5]) { const A = q[3] / h; fb[1] -= A * s * rel * (kD / 3.6 + 380 * Math.abs(rel)); if (q[0] > .9 && rel < -.35) bowSub += s * -rel * A; }
      add(fb[0], fb[1], fb[2], q[0], q[1], q[2]);
    }
    if (n > 0) { wx /= n; wz /= n; } this.sub = sub / tot; this.splash = bowSub; const cur = inv(wx, 0, wz), u = vb[0] - cur[0], sway = vb[2] - cur[2];
    const wet = clamp(sub / .15, 0, 1.6), upr = Math.max(0, up[1]);
    // --- hull resistance, planing lift, side drag ---
    const W = (this.mHull + (sail ? this.crewKg : 0)) * G, hr = heel * D2R; let RT = hullDrag(u, W) * Math.min(1.25, wet) * (1 + 1.1 * hr * hr) * (upr > .3 ? 1 : 1.8);
    add(-Math.sign(u) * RT, 0, 0, 0, .06, 0); this.F.drag = RT;
    const uu = Math.max(0, u), pl = clamp((uu - 2.1) / 2.2, 0, 1); const lift = Math.min(.55 * W, 26 * uu * uu * pl) * Math.min(1, wet) * upr; add(0, lift, 0, -.05 + .4 * pl, 0, 0); this.plane = pl;
    Mz += upr * 62 * Math.exp(-(((uu - 2.7) / .8) ** 2));                 // bow lifts climbing its own wave
    for (let i = 0; i < nX; i++) { const x = -2.095 + (i + .5) * dX, d = draft[i]; if (d < .002) continue; const vz = sway - w[1] * (x - CG[0]); add(0, 0, -.5 * RHO * .95 * d * dX * vz * Math.abs(vz) - 26 * d / .1 * dX * vz, x, .06, 0); }
    // the water each slice of hull pushes aside turns her toward her drift; heeled, the wet part of the hull is a curved shape and adds to it
    { let N = 0; for (let i = 0; i < nX; i++) { const d = draft[i]; if (d < .004) continue; const x = -2.095 + (i + .5) * dX, a = Math.max(0, i - 1), b = Math.min(nX - 1, i + 1), z = k => draft[k] < .004 ? cen[i] / d : cen[k] / draft[k]; N += slab(Math.min(deep[i], .3)) * dX * (sway - w[1] * (x - CG[0]) - u * (z(b) - z(a)) / ((b - a) * dX)); } N *= clamp(u, -5, 5) * clamp((up[1] - .5) * 4, 0, 1); My += N; this.F.hullTurn = N; }
    Mx -= w[0] * 34 * wet; My -= w[1] * 42 * wet; Mz -= w[2] * 30 * wet;
    // --- foils ---
    const C = this._c; const foil = (x, yTop, len, chordA, ang, ar, name, slow = 1, bend = 0) => {
      this.cl = 0; if (chordA < .004) { this.F[name] = [0, 0, 0]; return; } let fx = 0, fz = 0; const nS = 3; let al = 0;
      for (let k = 0; k < nS; k++) {
        const y = yTop - len * (k + .5) / nS, Wy = p[1] + R[3] * x + R[4] * y, wh = waves.height(p[0] + R[0] * x + R[1] * y, p[2] + R[6] * x + R[7] * y, ws), im = clamp((wh - Wy) / (len / nS) + .5, 0, 1); if (im <= 0) continue;
        const vx = vb[0] - cur[0] - w[2] * (y - CG[1]), vz = sway - w[1] * (x - CG[0]) + w[0] * (y - CG[1]) - bend * vx, sp2 = vx * vx + vz * vz; if (sp2 < 1e-5) continue;
        const sp = Math.sqrt(sp2); let a = Math.atan2(vz, vx) - ang; if (a > Math.PI) a -= 6.2832; if (a < -Math.PI) a += 6.2832; al = a; foilCoef(a, ar, C); const q = .5 * RHO * sp2 * slow * chordA / nS * im; this.cl += C[0] * im / nS; const L = q * C[0], D = q * C[1], ux = vx / sp, uz = vz / sp;
        // lift opposes the sideways component of motion: perpendicular to flow
        const lx = L * uz, lzz = -L * ux; add(-D * ux + lx, 0, -D * uz + lzz, x, y, 0); fx += -D * ux + lx; fz += -D * uz + lzz;
      }
      this.F[name] = [fx, 0, fz]; this.F[name + 'A'] = al / D2R;
    };
    const bl = DIM.boardL * this.board; const bAR = Math.max(.6, DIM.boardAR * this.board), behind = clamp(bl / DIM.rudL, 0, 1); foil(DIM.boardX, 0, bl, bl * DIM.boardC, 0, bAR, 'board');
    const aft = DIM.boardX - DIM.rudX, miss = u > .1 ? aft * Math.min(9, Math.abs(sway - w[1] * (DIM.rudX - CG[0])) / u) : 9;
    this.dw += (downwash(this.cl, bAR, behind, miss) * (u > .1 ? 1 : 0) - this.dw) * Math.min(1, dt * Math.max(.3, u) / aft);   // it takes a moment for the bent water to reach the rudder
    foil(DIM.rudX, .06, DIM.rudL, DIM.rudA, this.tiller * 42 * D2R, DIM.rudAR, 'rud', wake(behind, miss), this.dw);
    // board touching bottom
    const dep = env.lake ? env.lake.depth(p[0], p[2]) : 9; this.depth = dep; if (bl + .05 > dep && dep > 0) { const k = clamp((bl + .1 - dep) * 5, 0, 1.5); add(-vb[0] * 260 * k, 0, -vb[2] * 260 * k, 0, .1, 0); this.touch = 1; } else this.touch = 0;
    // --- wind and sail ---
    const wa = this._w; env.wind.at(p[0], p[2], wa); if (env.blanket) env.blanket(this, wa); this.tw = [wa[0], wa[1], wa[2], wa[3]];
    const be = this.boom, cb = Math.cos(be), sb = Math.sin(be), ax = [0, 0, 0]; let sFx = 0, sFy = 0, sFz = 0, tq = 0, ld = 0, ac = 0, sailWet = 0; const xm = DIM.mastX, side = be > 0 ? 1 : -1;
    for (let i = 0; i < NS; i++) {
      const s = STRIP[i], tw = twistAt(s.f, Math.min(1, this.load)) * (this.fill), B = be + tw, cB = Math.cos(B), sB = Math.sin(B), m = s.le + s.c * .4, x = xm - m * cB, z = m * sB, y = s.y, Wy = p[1] + R[3] * x + R[4] * y + R[5] * z, st = this.strip[i];
      const vx = vb[0] + w[1] * z - w[2] * (y - CG[1]) + this.boomV * m * sB, vy = vb[1] + w[2] * (x - CG[0]) - w[0] * z, vz = vb[2] - w[1] * (x - CG[0]) + w[0] * (y - CG[1]) + this.boomV * m * cB;
      if (Wy < .05) { const k = clamp((.05 - Wy) / .25, 0, 1), nx = sB, nz = cB, vn = vx * nx + vz * nz, f = -(260 * vn + 600 * vn * Math.abs(vn)) * s.A * k; const fx = f * nx, fz = f * nz; add(fx, 0, fz, x, y, z); sailWet += k / NS; st.a = 0; st.v = 0; st.f = [fx, 0, fz]; continue; }
      const pr = profile(Wy), a0 = inv(wa[0] * pr, 0, wa[1] * pr), rx = a0[0] - vx, rz = a0[2] - vz, sp2 = rx * rx + rz * rz, sp = Math.sqrt(sp2) || 1e-6; // flow in the sail's own cross-section
      const ux = rx / sp, uz = rz / sp, dt_ = ux * -cB + uz * sB, dn = ux * sB + uz * cB; // along chord (toward leech), normal
      const inc = Math.atan2(dn, dt_), ia = Math.abs(inc) / D2R; ac += inc * s.A; sailCoef(ia, dn > 0, C); // sail rides on the port side of the mast: flow pushing it to starboard presses it on the mast
      const Q = .5 * RHOA * sp2 * s.A, sg = dn >= 0 ? 1 : -1, fl = clamp(this.fill * sg, 0, 1), L = Q * C[0] * (.25 + .75 * fl), D = Q * C[1];
      let nx2 = -uz, nz2 = ux; if (nx2 * sB + nz2 * cB < 0 !== sg < 0) { nx2 = -nx2; nz2 = -nz2; } const fx = D * ux + L * nx2, fz = D * uz + L * nz2; st.a = inc / D2R; st.v = sp; st.f = [fx, 0, fz];
      const mm = s.le + s.c * (ia > 90 ? 1 - cp(180 - ia) : cp(ia)); sFx += fx; sFz += fz; tq += mm * (fx * sB + fz * cB); ld += (fx * sB + fz * cB);
      Mx += (y - CG[1]) * fz; Mz += -(y - CG[1]) * fx + 0; // roll and pitch from where the force acts
    }
    Fx += sFx; Fz += sFz; ac = ac / SAIL_AREA; this.alpha = ac / D2R; this.F.sail = [sFx, 0, sFz]; this.sailWet = sailWet;
    this.load += (Math.min(1.2, Math.abs(ld) / 330) - this.load) * Math.min(1, dt * 6); const ft = clamp(ac / (5 * D2R), -1, 1); this.fill += (ft - this.fill) * Math.min(1, dt / .16);
    // boom swing: aero torque + gravity + sheet limit; mast bearing passes only force, the sheet passes torque
    const Ib = 15, lim = clamp(this.sheet, 3, 108) * D2R; let tb = tq - 9 * G * 1.35 * (up[0] * sb + up[2] * cb) - this.boomV * 2.2 - clamp(this.boomV * 20, -.5, .5); const over = Math.abs(be) - lim; let ts = 0; if (over > -0.004) { const sg = Math.sign(be); ts = -sg * Math.max(0, (over + .004) * 7000 + this.boomV * sg * 240); tb += ts; } tb += this.spT || 0; if (sailWet > .05) tb -= this.boomV * 260 * sailWet;   // spT: floating spars lift the boom to the surface
    this.boomV += tb / Ib * dt; this.boom += this.boomV * dt; this.sheetLoad = -ts * Math.sign(be);
    My += -(xm - CG[0]) * sFz - ts; // force at the mast, plus sheet reaction
    // wind on the hull, sailor and spars
    const ai = inv(wa[0] * .85 - v[0], 0, wa[1] * .85 - v[2]), av = Math.hypot(ai[0], ai[2]); add(.5 * RHOA * WINDAGE[0] * av * ai[0], 0, .5 * RHOA * WINDAGE[1] * av * ai[2], -.3, .7, 0);
    this.aw = Math.hypot(ai[0], ai[2]) / .88;
    this.awa = Math.atan2(-ai[2], -ai[0]) / D2R;                                                // + = wind from starboard
    // sealed spars and trapped air hold the boat on its side for a while, then it slowly turtles
    const spar = this.state === 'sail' ? 1.5 : 1.6 - .9 * clamp((this.tState - 18) / 30, 0, 1);
    this.spT = 0; for (const [m, y, vol] of [[0, 1.6, .002], [0, 2.7, .002], [1.3, 1.4, .0018], [2.9, 1.55, .0024], [-.1, 2.3, .0018], [.8, 4.3, .0026]]) { const x = xm - m * cb, z = m * sb, Wy = p[1] + R[3] * x + R[4] * y + R[5] * z; if (Wy < .1) { const k = clamp((.1 - Wy) / .2, 0, 1) * RHO * G * vol * spar; add(k * up[0], k * up[1], k * up[2], x, y, z); this.spT += k * m * (up[0] * sb + up[2] * cb); } }
    this.crewStep(dt, add, up, Mx, heel, W);
    // as she goes over, the sailor slides down onto the sail side and the rig hits the water: she carries on to flat rather than bobbing back
    if (this.state === 'over' && this.tState < 3 && Math.abs(heel) < 86) { Mx += Math.sign(this.fallS || heel) * 430 * (1 - this.tState / 3); }
    // weight of hull + rig (rig carried high)
    const g1 = 61 * G, g2 = 13 * G; add(-g1 * up[0], -g1 * up[1], -g1 * up[2], -.12, .2, 0); { const x = xm - 1.1 * cb, z = 1.1 * sb; add(-g2 * up[0], -g2 * up[1], -g2 * up[2], x, 1.75, z * .8); }
    this.shore(dt, add, inv, vb);
    if (this.push && this.push.length) { for (const f of this.push) { const b = inv(f[0], 0, f[1]), x = f[2] - p[0], z = f[3] - p[2]; add(b[0], 0, b[2], R[0] * x + R[6] * z, .22, R[2] * x + R[8] * z); } }
    // The tiller angle that would just stop her turning: what the sailor feels as pull on the tiller. It leaves out the turning resistance of the turn she is already making
    { const lift = ar => { foilCoef(.08, ar, C); return C[0] / .08; }, S = Math.max(.35, Math.abs(u)), arm = CG[0] - DIM.rudX, a1 = lift(DIM.rudAR), bA = bl * DIM.boardC, b1 = bA > .004 ? lift(bAR) : 0, per = .5 * RHO * S * S * DIM.rudA * wake(behind, miss) * a1 * arm * 42 * D2R, spin = 42 * wet + .5 * RHO * S * (DIM.rudA * a1 * arm * arm + bA * b1 * (DIM.boardX - CG[0]) ** 2);
      const want = this.state === 'sail' && u > .4 ? clamp(this.tiller - (My + spin * w[1]) / per, -.9, .9) * clamp((u - .4) / .5, 0, 1) : 0; this.helm += (want - this.helm) * Math.min(1, dt / .35); }
    // --- integrate ---
    const m = this.mHull + (sail ? this.crewKg : 0), a = [Fx / (m * 1.06), Fy / (m * 1.0 + 95 * wet), Fz / (m * 1.0 + 45 * wet)], aw = rot(a[0], a[1], a[2]);
    for (let i = 0; i < 3; i++) { v[i] += aw[i] * dt; p[i] += v[i] * dt; }
    const I = [78 + (sail ? this.crewKg * (.25 + this.crew.z ** 2) : 0), 165, 250]; const L0 = w[0] * I[0], L1 = w[1] * I[1], L2 = w[2] * I[2];
    w[0] += (Mx - (w[1] * L2 - w[2] * L1) * .3) / I[0] * dt; w[1] += (My - (w[2] * L0 - w[0] * L2) * .3) / I[1] * dt; w[2] += (Mz - (w[0] * L1 - w[1] * L0) * .3) / I[2] * dt;
    for (let i = 0; i < 3; i++) w[i] = clamp(w[i], -6, 6);
    const q = this.q, [qw, qx, qy, qz] = q, h = dt / 2; q[0] += h * (-qx * w[0] - qy * w[1] - qz * w[2]); q[1] += h * (qw * w[0] + qy * w[2] - qz * w[1]); q[2] += h * (qw * w[1] - qx * w[2] + qz * w[0]); q[3] += h * (qw * w[2] + qx * w[1] - qy * w[0]); const ql = 1 / Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] *= ql;
    this.rot(); this.dist += this.speed * dt; this.states(dt);
    if (!isFinite(p[0] + q[0] + this.boom)) { this.place(this.home[0], this.home[1], this.home[2]); this.boomV = 0; this.load = 0; this.glitch = (this.glitch || 0) + 1; }
  }
  crewStep(dt, add, up, Maero, heel, W) {
    const c = this.crew; if (this.state !== 'sail') { if (this.state === 'right') { const k = clamp((this.tState - 2.4) / 1.2, 0, 1), dir = this.R[5] < 0 ? 1 : -1; this._rt = k * dir; } else this._rt = 0; return; }
    // a human balancing: feels the load, sees the heel, moves with a delay and at a limited speed
    const mg = this.crewKg * G, r = this.w[0] / D2R; this.aeroRoll = Maero; c.est += (this.F.sail[2] * -2.45 - c.est) * Math.min(1, dt / .45);
    // while the tiller is held over to turn her away from the wind the sailor flattens her, or leans her a little to windward: upright she turns away much more willingly
    c.away += (clamp((this.tillerCmd * Math.sign(this.awa || 0) - .35) / .35, 0, 1) - c.away) * Math.min(1, dt / .45);   // how long and how firmly it has been held over
    const drive = Math.hypot(this.F.sail[0], this.F.sail[2]), want = clamp(-c.est / 120, -1, 1) * -4, tgt = this.heelTarget === undefined ? (Math.abs(this.F.sail[2]) > 25 ? Math.sign(this.F.sail[2]) * (4 - 11 * c.away * clamp((130 - Math.abs(this.awa)) / 30, 0, 1)) : 0) : this.heelTarget;
    if (c.h === undefined) c.h = heel; c.h += (heel - c.h) * Math.min(1, dt / .16); c.r = (c.r || 0) + (r - (c.r || 0)) * Math.min(1, dt / .12);
    let z = c.est * .92 / mg - (c.h - tgt) * .034 - c.r * .013; const mx = .97; z = clamp(z, -mx, mx); c.cmd += (z - c.cmd) * Math.min(1, dt / .14);
    const rate = Math.sign(c.cmd) === Math.sign(c.z) && Math.abs(c.z) > .5 ? 1.9 : 1.35; c.z += clamp(c.cmd - c.z, -rate * dt, rate * dt); const az = Math.abs(c.z); c.lean = clamp((az - .5) / .47, 0, 1);
    const xt = -.72 + (this.aw < 3 ? .12 : 0) - .42 * this.plane; c.x += clamp(xt - c.x, -.5 * dt, .5 * dt); add(-mg * up[0], -mg * up[1], -mg * up[2], c.x, .63 - .12 * c.lean, c.z);
  }
  states(dt) {
    this.tState += dt; const ah = Math.abs(this.heel);
    if (this.state === 'sail') { if (ah > 72) { this.over = (this.over || 0) + dt; if (this.over > .35 || ah > 100) { this.state = 'over'; this.fallS = Math.sign(this.heel); this.tState = 0; this.over = 0; this.crew.lean = 0; this.capsizes = (this.capsizes || 0) + 1; } } else this.over = 0; }
    else if (this.state === 'over') { if (this.righting) { this.state = 'right'; this.tState = 0; } }
    else if (this.state === 'right') {
      this.sheet = this.sheetCmd = 100; if (this.tState > 2.4) { const s = this.heel > 0 ? 1 : -1, k = clamp((this.tState - 2.4) / 1.5, 0, 1), T = (ah > 120 ? 620 : 560) * k * clamp((ah - 8) / 40, 0, 1); this.w[0] -= s * T / 95 * dt; this.w[0] *= 1 - 1.1 * dt; }
      if (ah < 22) { this.up = (this.up || 0) + dt; if (this.up > 1.6) { this.state = 'sail'; this.tState = 0; this.up = 0; this.crew.z = 0; this.crew.cmd = 0; this.crew.est = 0; } } else this.up = 0;
    }
  }
  shore(dt, add, inv, vb) {
    const { lake, docks } = this.env; this.aground = 0; if (!lake) return; const s = lake.sdf(this.p[0], this.p[2]); this.shoreDist = -s; if (s < -4) { if (docks) this.dockHit(docks, inv, add); return; }
    for (const x of [-2, 0, 2]) { const o = this.toWorld([x, 0, 0], [0, 0, 0]), d = lake.sdf(o[0], o[2]) + .55; if (d > 0) { const [gx, gz] = lake.grad(o[0], o[2]), f = Math.min(900, 900 * d), vn = this.v[0] * gx + this.v[2] * gz, k = Math.max(0, f + vn * 260); const b = inv(-gx * k - this.v[0] * 130, 0, -gz * k - this.v[2] * 130); add(b[0], 0, b[2], x, .1, 0); this.aground = 1; } }
    if (docks) this.dockHit(docks, inv, add);
  }
  dockHit(docks, inv, add) {
    for (const k of docks) { const far = Math.max(14, k.l / 2 + 4); if (Math.abs(k.x - this.p[0]) > far || Math.abs(k.z - this.p[2]) > far) continue; const c = Math.cos(k.a), n = Math.sin(k.a);
      for (const x of [-2, -1, 0, 1, 2.05]) { const o = this.toWorld([x, .15, 0], [0, 0, 0]), dx = o[0] - k.x, dz = o[2] - k.z, l = dx * c + dz * n, t = -dx * n + dz * c, r = hull.beam(clamp(x, -2.09, 2.0)) + .02, ox = k.l / 2 + r - Math.abs(l), oz = k.w / 2 + r - Math.abs(t); if (ox > 0 && oz > 0) { let nx, nz, d; if (ox < oz) { d = ox; nx = Math.sign(l) * c; nz = Math.sign(l) * n; } else { d = oz; nx = -Math.sign(t) * n; nz = Math.sign(t) * c; } const vn = this.v[0] * nx + this.v[2] * nz, f = Math.max(0, Math.min(1500, d * 5200) - vn * 300), b = inv(nx * f - this.v[0] * 40, 0, nz * f - this.v[2] * 40); add(b[0], 0, b[2], x, .2, 0); this.bump = Math.max(this.bump || 0, -vn); } } }
  }
}
