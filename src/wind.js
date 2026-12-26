// Wind over the lake: mean wind + travelling gust cells + oscillating shifts + lee of the trees.
import { WAYNEWOOD } from './places.js';
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const NT = 128;                                                          // noise tile size
function tileNoise(seed, base) {
  const r = rng(seed), out = new Float32Array(NT * NT); let amp = 1, tot = 0;
  for (let o = 0, f = base; o < 3; o++, f *= 2, amp *= 0.42) {
    const g = new Float32Array(f * f * 2); for (let i = 0; i < f * f; i++) { const a = r() * 6.2832; g[2 * i] = Math.cos(a); g[2 * i + 1] = Math.sin(a); }
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10); tot += amp;
    for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) {
      const u = x / NT * f, v = y / NT * f, i = u | 0, j = v | 0, a = u - i, b = v - j;
      const d = (ii, jj) => { const k = ((jj % f) * f + ii % f) * 2; return g[k] * (u - ii) + g[k + 1] * (v - jj); };
      const A = fade(a), B = fade(b);
      out[y * NT + x] += amp * ((d(i, j) * (1 - A) + d(i + 1, j) * A) * (1 - B) + (d(i, j + 1) * (1 - A) + d(i + 1, j + 1) * A) * B);
    }
  }
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i] / m * 1.25));
  return out;
}
const CELLS = 6;                                                                // gust cells across one noise tile
export const SG = WAYNEWOOD.grid;                                               // shelter grid
export class Wind {
  constructor(lake) { this.wavePow = 1; const SG = this.sg = lake && lake.place ? lake.place.grid : WAYNEWOOD.grid; this.sea = !!(lake && lake.place && lake.place.sea); this.ref = 0; this.limit = 4;
    this.lake = lake; this.dir = 300; this.speed = 5; this.gust = 0.4; this.shift = 10; this.period = 22;
    this.nA = tileNoise(11, CELLS); this.nB = tileNoise(29, CELLS);
    this.ox = 0; this.oz = 0; this.t = 0; this.slow = 0;
    this.shel = new Float32Array(SG.nx * SG.nz * 3); this.shelT = new Float32Array(this.shel.length); this.shelN = new Float32Array(this.shel.length);
    this.shDir = -999; this.row = -1; this.shelVersion = 0; this.treeShelter = 1;
  }
  setAll(o) { Object.assign(this, o); }
  noise(a, u, v) {
    u = (u - Math.floor(u)) * NT; v = (v - Math.floor(v)) * NT; const i = u | 0, j = v | 0, p = u - i, q = v - j, i1 = (i + 1) & (NT - 1), j1 = (j + 1) & (NT - 1), i0 = i & (NT - 1), j0 = j & (NT - 1);
    return (a[j0 * NT + i0] * (1 - p) + a[j0 * NT + i1] * p) * (1 - q) + (a[j1 * NT + i0] * (1 - p) + a[j1 * NT + i1] * p) * q;
  }
  // tile length in metres: gust cells pass a fixed point every `period` seconds
  get tile() { return CELLS * Math.max(14, Math.max(1.2, this.speed) * this.period * 0.5) ; }
  windVec(deg) { const a = deg * Math.PI / 180; return [-Math.sin(a), Math.cos(a)]; }
  // On the coast: how much trees, houses and high ground a little way upwind slow the wind, and how far the waves have had to grow
  computeCoastRow(j, dir, out) {
    const { lake } = this, G = this.sg, z = G.z0 + j * G.st, dirs = [-1, 0, 1].map(k => this.windVec(dir + k * 13));
    for (let i = 0; i < G.nx; i++) {
      const x = G.x0 + i * G.st, dry = lake.sdf(x, z) > 0; let w = 0, f = 0, tu = 0;
      for (const [vx, vz] of dirs) {
        const d0 = dry ? 0 : lake.fetch(x, z, -vx, -vz); f += Math.min(d0, 35000); if (d0 > 1200) { w += 1; continue; }
        let lee = 0, stir = 0; for (const q of [5, 20, 45, 85, 140, 220]) { const d = d0 + q, H = lake.top(x - vx * d, z - vz * d); if (H < 1) continue; const r = d / H, e = Math.exp(-Math.pow(r / 8.5, 1.15)); lee = Math.max(lee, e); if (H > 4) stir = Math.max(stir, Math.exp(-(((r - 4) / 5) ** 2))); } w += 1 - .74 * lee; tu += stir;
      }
      const o = (j * G.nx + i) * 3; w /= 3; out[o] = w; out[o + 1] = Math.sqrt(Math.max(4, f / 3) / 600) * Math.min(1, .35 + w * .7); out[o + 2] = tu / 3;
    }
  }
  // The waves are worked out for the open water upwind of the boat, and drawn smaller or larger elsewhere to match. ref: that stretch of water, as the shelter map stores it
  follow(dt, x, z, waves) {
    if (!this.sea) return; const v = Math.max(.25, this.raw(x, z)); this.ref = this.ref && dt ? this.ref + (v - this.ref) * (1 - Math.exp(-dt / 9)) : v; waves.fetch = 600 * this.ref * this.ref; this.limit = .42 / Math.max(.06, waves.hs);
  }
  raw(x, z) { const G = this.sg, fx = Math.max(0, Math.min(G.nx - 1.001, (x - G.x0) / G.st)), fz = Math.max(0, Math.min(G.nz - 1.001, (z - G.z0) / G.st)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = this.shel, n = G.nx, q = k => a[k * 3 + 1]; return (q(j * n + i) * (1 - u) + q(j * n + i + 1) * u) * (1 - v) + (q((j + 1) * n + i) * (1 - u) + q((j + 1) * n + i + 1) * u) * v; }
  computeShelterRow(j, dir, out) {
    if (this.sea) return this.computeCoastRow(j, dir, out);
    const { lake } = this, G = this.sg, z = G.z0 + j * G.st;
    for (let i = 0; i < G.nx; i++) {
      const x = G.x0 + i * G.st; let w = 0, f = 0, tu = 0;
      for (let k = -1; k <= 1; k++) {
        const [vx, vz] = this.windVec(dir + k * 13); let d = 0, H = 17, s = lake.sdf(x, z);
        if (s >= 0) { d = 0; } else {
          for (d = 4; d < 1000; ) { s = lake.sdf(x - vx * d, z - vz * d); if (s > 0) break; d += Math.max(3, Math.min(-s * 0.9, 40)); }
          const X = x - vx * (d + 50), Z = z - vz * (d + 50); H = 16 + Math.max(0, Math.min(25, lake.height(X, Z))) * 0.55; if (lake.open(X, Z) > .5) H *= .6;
        }
        const q = d / H; w += 1 - 0.74 * Math.exp(-Math.pow(q / 8.5, 1.15)); f += d; tu += Math.exp(-(((q - 4) / 5) ** 2));
      }
      w /= 3; f /= 3; tu /= 3;
      const [vx, vz] = this.windVec(dir); let dd = 60; for (let q = 0; q < 60; q += 6) if (lake.sdf(x + vx * q, z + vz * q) > 0) { dd = q; break; }
      w *= 1 - 0.22 * Math.exp(-dd / 28);
      const o = (j * G.nx + i) * 3; out[o] = w; out[o + 1] = Math.sqrt(Math.max(2, Math.min(f, 900)) / 600) * Math.min(1, 0.35 + w * 0.7); out[o + 2] = tu;
    }
  }
  computeShelterNow() { for (let j = 0; j < this.sg.nz; j++) this.computeShelterRow(j, this.dir, this.shelT); this.shel.set(this.shelT); this.shDir = this.dir; this.row = -1; this.shelVersion++; }
  step(dt) {
    this.t += dt; const [vx, vz] = this.windVec(this.dir), U = Math.max(0.6, this.speed) * 0.9;
    const T = this.tile; this.ox += vx * U * dt / T; this.oz += vz * U * dt / T;
    const p = Math.max(24, this.period * 3), t = this.t; this.slow = 0.55 * Math.sin(6.283 * t / (p * 1.9)) + 0.3 * Math.sin(6.283 * t / (p * 0.83) + 1.7) + 0.15 * Math.sin(6.283 * t / (p * 0.41) + 4);
    let dd = ((this.dir - this.shDir + 540) % 360) - 180;
    if (this.row < 0 && Math.abs(dd) > 2) { this.row = 0; this.rowDir = this.dir; }
    if (this.row >= 0) { for (let k = 0; k < (this.sea ? 3 : 6) && this.row < this.sg.nz; k++) this.computeShelterRow(this.row++, this.rowDir, this.shelN); if (this.row >= this.sg.nz) { [this.shelT, this.shelN] = [this.shelN, this.shelT]; this.shDir = this.rowDir; this.row = -1; this.fade = 1.2; } }
    if (this.fade > 0) { const k = Math.min(1, dt * 4), a = this.shel, b = this.shelT; for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * k; this.fade -= dt; this.shelVersion++; }
  }
  // with the bigger-water settings the waves arrive from farther off, so they don't die away so much near the upwind shore
  set bigger(v) { this.wavePow = this.sea ? 1 : 1 / (1 + .5 * Math.log2(v)); this.shelVersion++; }
  shelter(x, z, o) {
    const G = this.sg, fx = Math.max(0, Math.min(G.nx - 1.001, (x - G.x0) / G.st)), fz = Math.max(0, Math.min(G.nz - 1.001, (z - G.z0) / G.st)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = this.shel, n = G.nx;
    const q = c => (a[(j * n + i) * 3 + c] * (1 - u) + a[(j * n + i + 1) * 3 + c] * u) * (1 - v) + (a[((j + 1) * n + i) * 3 + c] * (1 - u) + a[((j + 1) * n + i + 1) * 3 + c] * u) * v;
    const s = this.treeShelter; o[0] = 1 + (q(0) - 1) * s; o[1] = this.sea ? Math.min(1.5, q(1) / (this.ref || 1)) * Math.max(0, Math.min(1, .06 + this.lake.depth(x, z) * this.limit)) /* waves die down where the water gets shallow */ : this.wavePow === 1 ? q(1) : Math.pow(q(1), this.wavePow); o[2] = q(2) * s; return o;
  }
  // gust signal at a place, about -1..1 (the water shader repeats this formula)
  gustN(x, z) { const T = this.tile, u = x / T - this.ox, v = z / T - this.oz; return 0.72 * this.noise(this.nA, u, v) + 0.45 * this.noise(this.nA, u * 2.63 + this.ox * 0.4 + .37, v * 2.63 + this.oz * 0.4 + .11); }
  // wind at 3 m above the water: out = [vx, vz, speed, fromDeg]
  at(x, z, out, noShelter) {
    const T = this.tile, u = x / T - this.ox, v = z / T - this.oz, n = this.gustN(x, z), sh = this._s || (this._s = [1, 1, 0]); if (noShelter) { sh[0] = 1; sh[2] = 0; } else this.shelter(x, z, sh);
    let sp = this.speed * (1 + this.gust * (n > 0 ? 1.05 * Math.pow(n, 1.15) : 0.7 * n));
    let d = this.dir + this.shift * (0.55 * this.slow + 0.75 * this.noise(this.nB, u * 1.1 + .5, v * 1.1) + 0.22 * n);
    const f = this.noise(this.nB, x / 31 - this.ox * T / 31, z / 31 - this.oz * T / 31), f2 = this.noise(this.nA, x / 19 - this.oz * T / 25 + this.t * .021, z / 19 - this.ox * T / 25);
    sp *= sh[0] * (1 + (0.05 + 0.30 * sh[2]) * f * Math.min(1, .3 + this.gust)); d += (1.2 + 16 * sh[2]) * f2 * Math.min(1, .25 + this.shift / 14);
    sp = Math.max(0.05, sp); const a = d * Math.PI / 180; out[0] = -Math.sin(a) * sp; out[1] = Math.cos(a) * sp; out[2] = sp; out[3] = (d + 720) % 360; return out;
  }
}
// logarithmic profile, 1 at 3 m
export const profile = y => y < 0.15 ? 0.6 : Math.log(y / 0.002) / 7.313;
