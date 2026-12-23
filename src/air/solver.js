// JavaScript side of air.wasm: sets up the grid, turns a sail shape into surface points, and steps the air.
export class Air {
  constructor(mod) { this.x = new WebAssembly.Instance(mod, {}).exports; const m = this.x.memory.buffer; this.b = new Float32Array(m, this.x.buf(), 70000); this.pr = new Float32Array(m, this.x.profile(), 160); }
  // h: cell size where it is finest. x, y, z: [stretched cells before, fine cells, stretched cells after, where the fine part starts]
  init(o) { this.q = o; const { h, x, y, z, g = 1.22 } = o; this.n = [x, y, z].map(a => a[0] + a[1] + a[2]); this.cells = this.x.init(h, ...x, ...y, ...z, g); if (!this.cells) throw new Error('grid too large'); this.x.tune(o.cs ?? .12, o.cfl ?? .5, o.slip ?? 1, o.relax ?? 1.6, o.noise ?? .02, o.passes ?? 1); this.t = 0; return this; }
  // true wind in grid axes at height y: fn(y) gives [along x, along z]
  wind(fn) { for (let i = 0; i < 80; i++) { const w = fn(i / 5); this.pr[2 * i] = w[0]; this.pr[2 * i + 1] = w[1]; } return this; }
  fill() { this.x.fill(); return this; }
  // pts: flat array, ten numbers a point: position, unit normal, area, velocity
  sail(pts) { this.b.set(pts); this.x.sail(pts.length / 10); return this; }
  step(dt = 1, om = 0, vx = 0, vz = 0) { const r = this.x.step(dt, om, vx, vz); this.t += r; return r; }
  read() { this.x.out(this.x.buf()); const b = this.b; return { F: [b[0], b[1], b[2]], M: [b[3], b[4], b[5]], leak: b[6], steps: b[7], div: b[8] }; }
  jumps(n) { return new Float32Array(this.x.memory.buffer, this.x.jumps(), n); }
  vel(p) { this.b.set(p, 0); this.x.velocity(this.x.buf(), this.x.buf() + 140000, p.length / 3); return this.b.slice(35000, 35000 + p.length); }
}
// Spread points evenly over a surface given by P(u, v) -> [x, y, z], u from luff to leech and v from boom to peak, about one cell apart.
// Returns the list of [u, v, du, dv] so that the same points can be followed as the surface moves.
// The cells spread each point's push about a cell sideways, so the outline is drawn in by `inset` cells to keep the sail its true size.
export function layout(P0, h, gap = .9, inset = 0) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), len = (f, k = 12) => { let s = 0; for (let i = 0; i < k; i++) s += d(f(i / k), f((i + 1) / k)); return s; }, e = inset * h, P = P0, L = Math.max(len(v => P(0, v)), len(v => P(1, v))), ns = Math.max(2, Math.ceil(L / (h * gap))), out = [];
  const v0 = e / L, sv = 1 - 2 * v0; for (let j = 0; j < ns; j++) { const v = v0 + sv * (j + .5) / ns, c = len(u => P(u, v)); if (c < 2 * e + .2 * h) continue; const u0 = e / c, su = 1 - 2 * u0, nc = Math.max(1, Math.ceil(c * su / (h * gap))); for (let i = 0; i < nc; i++) out.push([u0 + su * (i + .5) / nc, v, su / nc, sv / ns]); } return out;
}
export function points(P, lay, out, old, dt) {
  for (let i = 0; i < lay.length; i++) { const [u, v, du, dv] = lay[i], a = P(u - du / 2, v), b = P(u + du / 2, v), c = P(u, v - dv / 2), e = P(u, v + dv / 2), p = P(u, v), X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], A = e[0] - c[0], B = e[1] - c[1], C = e[2] - c[2], nx = Y * C - Z * B, ny = Z * A - X * C, nz = X * B - Y * A, l = Math.hypot(nx, ny, nz) || 1e-9, k = i * 10; out[k] = p[0]; out[k + 1] = p[1]; out[k + 2] = p[2]; out[k + 3] = nx / l; out[k + 4] = ny / l; out[k + 5] = nz / l; out[k + 6] = l; for (let m = 0; m < 3; m++) out[k + 7 + m] = old && dt > 0 ? (p[m] - old[i * 10 + m]) / dt : 0; } return out;
}
