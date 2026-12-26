// Wind waves built from a fixed set of wave trains whose sizes follow the wind (JONSWAP growth curves).
// The same list drives the boat physics and the water shader, so what you see is what hits the hull.
import { rng } from './wind.js'; import { WAYNEWOOD } from './places.js';
export const G = 9.81, NW = 48;
export class Waves {
  constructor(place = WAYNEWOOD) {
    const TILE = this.tile = place.tile, L0 = place.longest, L1 = place.shortest, r = rng(5), c = [], seen = new Set(), R = 15, D = 18; this.bigger = 1; this.fetch = 600; this.sea = !!place.sea; this.deep = place.deep || 0;
    for (let i = 0; i < R; i++) {
      const l0 = L0 * Math.pow(L1 / L0, i / (R - 1)), l1 = L0 * Math.pow(L1 / L0, (i + 1) / (R - 1)), w0 = Math.sqrt(6.283 * G / (l0 * Math.pow(l0 / l1, .5))), w1 = Math.sqrt(6.283 * G / (l1 * Math.pow(l0 / l1, .5)));
      for (let j = 0; j < D; j++) {
        const l = l0 * Math.pow(l1 / l0, (r() - .5) * .9), th = (j + r() * .9) / D * 6.2832, n = TILE / l; let a = Math.round(n * Math.cos(th)), b = Math.round(n * Math.sin(th)); if (!a && !b) a = 1;
        const key = a + ',' + b; if (seen.has(key)) continue; seen.add(key);
        const kx = 6.283185 * a / TILE, kz = 6.283185 * b / TILE, k = Math.hypot(kx, kz), w = Math.sqrt(place.deep ? G * k * Math.tanh(k * place.deep) : G * k);
        c.push({ kx, kz, k, w, dx: kx / k, dz: kz / k, dw: w1 - w0, ph: r() * 6.2832, a: 0, at: 0 });
      }
    }
    this.c = c; this.D = D; this.act = []; this.tick = 0; this.hs = 0; this.data = new Float32Array(NW * 4);
  }
  target(U, dirFrom) {
    const F = this.fetch * this.bigger, a = dirFrom * Math.PI / 180, wx = -Math.sin(a), wz = Math.cos(a); U = Math.max(0.4, U * 1.165); // the growth curves want the wind at 10 m; ours is at 3 m
    // the bigger settings are a little steeper than waves that have settled, like chop on a shallow bay
    const X = G * F / (U * U); let wp = 6.2832 / (0.286 * Math.cbrt(X) * U / G), hs = Math.min(.062 * 6.2832 * G / (wp * wp), 0.0016 * Math.sqrt(X) * U * U / G * Math.min(1, U / 2.2) * (1 + .3 * Math.log10(this.bigger))); if (this.sea) { // over a shallow sound: growth measured by Young and Verhagen (1996), which levels off with depth as well as distance
      const T = Math.tanh, q = G * this.deep / (U * U), Y = Math.min(X, 5e4), a = T(.493 * q ** .75), b = T(1.505 * q ** .375); hs = Math.min(hs * 1.1, 4 * U * U / G * Math.sqrt(3.64e-3 * (a * T(3.13e-3 * Y ** .57 / a)) ** 1.74)); wp = Math.max(wp, 6.2832 * .133 * (b * T(5.215e-4 * Y ** .73 / b)) ** -.37 * G / U); }
    this.hsT = hs; this.wp = wp;
    let e = 0; for (const q of this.c) {
      const c = q.dx * wx + q.dz * wz, s = q.w <= wp ? .07 : .09, pk = Math.pow(3.3, Math.exp(-((q.w - wp) ** 2) / (2 * s * s * wp * wp)));
      const S = Math.pow(q.w, -5) * Math.exp(-1.25 * Math.pow(wp / q.w, 4)) * pk, Dn = c > 0 ? Math.pow(c, q.w < 1.4 * wp ? 5 : 2.6) : 0; q.e = S * q.dw * Dn; e += q.e;
    }
    // components longer than the list covers are folded in by normalising to the right total height
    const k = e > 0 ? hs * hs / 16 / e : 0; let m = 0; for (const q of this.c) { q.at = Math.sqrt(2 * q.e * k); m = Math.max(m, q.at); } for (const q of this.c) q.at = Math.max(0, q.at - m * .05);
  }
  step(dt, U, dir) {
    this.tick -= dt; const first = !this.act.length; if (this.tick <= 0) { this.tick = .5; this.target(U, dir); }
    const r = first ? 1 : 1 - Math.exp(-dt / 7); let e = 0;
    for (const q of this.c) { q.ph += q.w * dt; if (q.ph > 6.283185) q.ph -= 6.283185; q.a += (q.at - q.a) * r; e += q.a * q.a / 2; }
    if (this.tick === .5 || first) this.act = this.c.slice().sort((a, b) => b.a - a.a).slice(0, NW);
    // how sharp the crests are, leaving out ripples much shorter than the main waves: used to decide where they break
    this.kb = 5 * this.wp * this.wp / G; let m = 0; for (const q of this.act) { const g = q.a * q.k * Math.exp(-((q.k / this.kb) ** 2)); m += g * g / 2; } this.mb = Math.max(1e-3, Math.sqrt(m)); this.hs = 4 * Math.sqrt(e);
    const d = this.data; for (let i = 0; i < NW; i++) { const q = this.act[i]; d[4 * i] = q.kx; d[4 * i + 1] = q.kz; d[4 * i + 2] = q.a; d[4 * i + 3] = q.ph; }
  }
  // out: [height, slopeX, slopeZ, velX, velY, velZ]
  sample(x, z, s, o) {
    let h = 0, sx = 0, sz = 0, vx = 0, vy = 0, vz = 0; const A = this.act;
    for (let i = 0; i < A.length; i++) {
      const q = A[i]; if (q.a < 2e-4) continue; const p = q.kx * x + q.kz * z - q.ph, c = Math.cos(p), n = Math.sin(p), a = q.a * s;
      h += a * c; sx -= a * q.kx * n; sz -= a * q.kz * n; vx += a * q.w * q.dx * c; vz += a * q.w * q.dz * c; vy += a * q.w * n;
    }
    o[0] = h; o[1] = sx; o[2] = sz; o[3] = vx; o[4] = vy; o[5] = vz; return o;
  }
  height(x, z, s) { let h = 0; for (const q of this.act) if (q.a > 2e-4) h += q.a * Math.cos(q.kx * x + q.kz * z - q.ph); return h * s; }
}
