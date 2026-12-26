// Water that comes over the edge of the deck: how it runs across, pours into the cockpit and drains away again.
// The deck is divided into small cells that follow the hull's outline. Water flows between them down the slope of the deck as the boat tilts and speeds up or slows down, comes in where the
// sea stands higher than the edge, and falls back off where it doesn't. It is for looks only: its weight is not passed on to the boat, which already floats on the waves themselves.
import { KIND, hull } from './boat.js';
const G = 9.81, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const NX = 40, NZ = 13;
export class DeckWater {
  constructor() {
    const [w1, w0, hw] = KIND.well, x0 = KIND.ends[0] + .01, x1 = 1.97, dx = this.dx = (x1 - x0) / NX, n = NX * NZ, F = () => new Float32Array(n); this.x0 = x0; this.x = Float32Array.from({ length: NX }, (_, i) => x0 + (i + .5) * dx);
    this.b = Float32Array.from(this.x, x => hull.beam(x)); this.edge = Float32Array.from(this.x, x => hull.deck(x)); this.most = Float32Array.from(this.b, b => .04 + .10 * Math.min(1, b / .35)); /* over the narrow tip of the bow a wave parts to either side */ this.z = F(); this.zb = F(); this.A = F(); this.dz = new Float32Array(NX); this.lz = new Float32Array(NX); this.well = new Uint8Array(n);
    for (let i = 0; i < NX; i++) { this.dz[i] = 2 * this.b[i] / NZ; this.lz[i] = Math.max(.075, this.dz[i]); /* near the bow the cells get so narrow that ripples between them would grow into spikes */ for (let j = 0; j < NZ; j++) { const k = i * NZ + j, z = this.z[k] = ((j + .5) / NZ * 2 - 1) * this.b[i], w = this.well[k] = this.x[i] > w0 && this.x[i] < w1 && Math.abs(z) < hw ? 1 : 0; this.zb[k] = w ? KIND.floor : hull.top(this.x[i], z); this.A[k] = dx * this.dz[i]; } }
    this.h = F(); this.foam = F(); this.wet = F(); this.H = F(); this.vx = F(); this.vz = F(); this.out = F(); this.dm = F(); this.dc = F(); this.dw = F(); this.ux = new Float32Array((NX + 1) * NZ); this.uz = new Float32Array(NX * (NZ + 1)); this.qx = new Float32Array((NX + 1) * NZ); this.qz = new Float32Array(NX * (NZ + 1)); this.sea = [new Float32Array(NX), new Float32Array(NX)]; this.stern = 0; this.total = 0; this.inflow = 0; this.over = [new Float32Array(NX), new Float32Array(NX)];
  }
  clear() { for (const a of [this.h, this.foam, this.wet, this.ux, this.uz]) a.fill(0); this.total = 0; }
  // a little water from a drop that has fallen on the deck, at a spot in the boat's own axes. m: cubic metres
  drop(x, z, m) { const i = Math.floor((x - this.x0) / this.dx); if (i < 0 || i >= NX) return; const j = Math.floor((z / this.b[i] + 1) / 2 * NZ); if (j < 0 || j >= NZ) return; const k = i * NZ + j; this.h[k] += m / this.A[k]; this.wet[k] = 1; this.total = Math.max(this.total, 1e-5); }
  // up: which way is up, felt from the boat (gravity plus her own changes of speed, in g). sea: how far the sea stands above the edge of the deck at each station, both sides, along the same "up".
  // flow: how fast the sea moves along the boat, m/s. speed: hers
  step(dt, up, flow, speed) {
    let any = this.total > 1e-7 || this.stern > 0; if (!any) for (const s of this.sea) for (const v of s) if (v > 0) { any = true; break; } this.inflow = 0; this.over[0].fill(0); this.over[1].fill(0); const { wet, foam, h } = this, dry = Math.exp(-dt / 9); for (let k = 0; k < wet.length; k++) wet[k] *= dry; if (!any) return;
    const n = Math.min(8, Math.max(1, Math.ceil(dt * 120))), d = dt / n; for (let s = 0; s < n; s++) this.sub(d, up, flow, speed); let t = 0; const fk = Math.exp(-dt * 1.1);
    for (let k = 0; k < h.length; k++) { if (h[k] < 4e-4) h[k] = Math.max(0, h[k] - 2.2e-4 * dt); if (h[k] > 2e-4) wet[k] = Math.max(wet[k], Math.min(1, h[k] / 5e-4)); foam[k] *= fk * (h[k] < 1e-3 ? .96 : 1); t += h[k] * this.A[k]; } this.total = t;
  }
  sub(dt, up, flow, speed) {
    const { h, H, zb, z, x, A, dz, lz, dx, ux, uz, qx, qz, out, dm, dc, foam, edge, b, sea, dw } = this, n = NX * NZ, [ax, ay, az] = up; for (let i = 0, k = 0; i < NX; i++) for (let j = 0; j < NZ; j++, k++) H[k] = ax * x[i] + ay * (zb[k] + h[k]) + az * z[k];
    // water speeds up down the slope and is slowed by the deck, thin water most of all
    const push = (u, dH, l, f) => { u = u - dt * G * dH / l; return clamp(u / (1 + dt * (.006 * Math.abs(u) / f + 4e-6 / (f * f))), -3.6, 3.6); }, room = (k, m, Zk, Zm) => H[k] > H[m] ? Math.min(h[k], (H[k] - Math.max(Zk, Zm)) / ay) : Math.min(h[m], (H[m] - Math.max(Zk, Zm)) / ay);
    for (let i = 1; i < NX; i++) for (let j = 0; j < NZ; j++) { const m = i * NZ + j, k = m - NZ, f = room(k, m, H[k] - ay * h[k], H[m] - ay * h[m]), q = i * NZ + j; if (f < 5e-5) { ux[q] = qx[q] = 0; continue; } ux[q] = push(ux[q], H[m] - H[k], dx, f); qx[q] = ux[q] * f * (dz[i] + dz[i - 1]) * .5; }
    for (let i = 0; i < NX; i++) for (let j = 1; j < NZ; j++) { const m = i * NZ + j, k = m - 1, f = room(k, m, H[k] - ay * h[k], H[m] - ay * h[m]), q = i * (NZ + 1) + j; if (f < 5e-5) { uz[q] = qz[q] = 0; continue; } uz[q] = push(uz[q], H[m] - H[k], lz[i], f); qz[q] = uz[q] * f * dx; }
    // over the sides, and over the stern
    for (let i = 0; i < NX; i++) for (const s of [0, 1]) { const m = i * NZ + (s ? NZ - 1 : 0), q = i * (NZ + 1) + (s ? NZ : 0), E = ax * x[i] + ay * edge[i] + az * (s ? b[i] : -b[i]), S = E + ay * Math.min(sea[s][i], this.most[i]), f = Math.max(S - E, H[m] - E) / ay; if (f < 5e-5) { uz[q] = qz[q] = 0; continue; } const g = s ? 1 : -1; uz[q] = g * push(uz[q] * g, Math.max(S, E) - H[m], lz[i] * .5 + .03, f); if (S <= E && uz[q] * g < 0) uz[q] = 0; if (uz[q] * g > 0) qz[q] = uz[q] * Math.min(f, h[m]) * dx; else { qz[q] = uz[q] * Math.max(0, (S - E) / ay) * dx; this.over[s][i] = Math.max(this.over[s][i], -uz[q] * g * (S - E)); } }
    for (let j = 0; j < NZ; j++) { const m = j, E = ax * this.x0 + ay * hull.top(this.x0, z[m]) + az * z[m], S = E + ay * Math.min(this.stern, .25), f = Math.max(S - E, H[m] - E) / ay; if (f < 5e-5) { ux[j] = qx[j] = 0; } else { ux[j] = push(ux[j], H[m] - Math.max(S, E), dx, f); if (S <= E && ux[j] > 0) ux[j] = 0; qx[j] = ux[j] * (ux[j] < 0 ? Math.min(f, h[m]) : Math.max(0, S - E) / ay) * dz[0]; } ux[NX * NZ + j] = qx[NX * NZ + j] = 0; }
    // no cell may give more than it holds
    out.fill(0); for (let i = 0, k = 0; i < NX; i++) for (let j = 0; j < NZ; j++, k++) { const w = -qx[k], e = qx[k + NZ], a = -qz[i * (NZ + 1) + j], c = qz[i * (NZ + 1) + j + 1]; out[k] = ((w > 0 ? w : 0) + (e > 0 ? e : 0) + (a > 0 ? a : 0) + (c > 0 ? c : 0)) * dt; } for (let k = 0; k < n; k++) out[k] = out[k] > h[k] * A[k] ? h[k] * A[k] / out[k] : 1;
    dm.fill(0); dc.fill(0); dw.fill(0); const mv = (q, k, m) => { if (!q) return; if (q > 0) { q *= out[k] * dt; dm[k] -= q; dm[m] += q; dc[k] -= q * foam[k]; dc[m] += q * foam[k]; } else { q *= -out[m] * dt; dm[m] -= q; dm[k] += q; dc[m] -= q * foam[m]; dc[k] += q * foam[m]; } };
    for (let i = 1; i < NX; i++) for (let j = 0; j < NZ; j++) { const m = i * NZ + j; mv(qx[m], m - NZ, m); } for (let i = 0; i < NX; i++) for (let j = 1; j < NZ; j++) { const m = i * NZ + j; mv(qz[i * (NZ + 1) + j], m - 1, m); }
    const rim = (q, k, v) => { if (q > 0) { const V = q * dt; dm[k] += V; dc[k] += V * clamp(v * .75, .35, 1); dw[k] += V; this.inflow += V; } else if (q < 0) { const V = -q * out[k] * dt; dm[k] -= V; dc[k] -= V * foam[k]; } };
    for (let i = 0; i < NX; i++) { const p = i * (NZ + 1); rim(qz[p], i * NZ, uz[p]); rim(-qz[p + NZ], i * NZ + NZ - 1, -uz[p + NZ]); } for (let j = 0; j < NZ; j++) rim(qx[j], j, ux[j]);
    for (let k = 0; k < n; k++) { if (!dm[k] && !dc[k]) continue; const M = Math.max(0, h[k] * A[k] + dm[k]), c = foam[k] * h[k] * A[k] + dc[k]; foam[k] = M > 1e-9 ? clamp(c / M, 0, 1) : 0; h[k] = M / A[k];
      // the sea is not travelling with the boat, so what comes aboard streams aft
      if (dw[k] > 0 && M > 1e-9) { const r = Math.min(1, dw[k] / M), i = k / NZ | 0, j = k % NZ; ux[k] += (flow - ux[k]) * r; ux[k + NZ] += (flow - ux[k + NZ]) * r; if (!i) ux[j] = Math.min(ux[j], 0); } }
    // steps in the surface tumble over and even out
    const ev = Math.min(.45, dt * 26), lev = (k, m, a) => { const e = zb[k] === zb[m] || Math.abs(zb[k] - zb[m]) < .05 ? 1 : 0; if (!e || h[k] + h[m] < .004) return; const g = Math.min(h[k], h[m]) + .004, s = h[k] - h[m], x = Math.abs(s) - g * .5; if (x <= 0) return; const V = Math.sign(s) * x * ev * A[k] * A[m] / (A[k] + A[m]); h[k] -= V / A[k]; h[m] += V / A[m]; }; for (let i = 0, k = 0; i < NX; i++) for (let j = 0; j < NZ; j++, k++) { if (j < NZ - 1) lev(k, k + 1); if (i < NX - 1) lev(k, k + NZ); }
    // the self-bailer empties the cockpit once she's moving
    const bail = (speed > 1.5 ? 6e-4 : 1.2e-4) * dt; for (let k = 0; k < n; k++) if (this.well[k] && h[k] > 0) h[k] = Math.max(0, h[k] - bail);
    for (let i = 0, k = 0; i < NX; i++) for (let j = 0; j < NZ; j++, k++) { this.vx[k] = (ux[k] + ux[k + NZ]) * .5; const q = i * (NZ + 1) + j; this.vz[k] = (uz[q] + uz[q + 1]) * .5; }
  }
}
