// Spray. At a row of points along both sides of a hull this works out how fast the boat and the water are meeting: the hull driving into the water, and the water climbing the hull as a wave
// arrives or the bow drops. Above a certain speed the water leaves the side as a sheet that breaks into drops, which the wind then carries off. Nothing here acts back on the boat.
import { KIND, hull, DIM } from './boat.js'; import { DeckWater, NX } from './deckwater.js';
const G = 9.81, clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const NQ = 11, RISE = [0, .05, .11, .18, .27, .38];
export const FROM = .8, SIDE = 13, ROWS = RISE.length; // metres a second at which water starts to leave the hull as spray
export class Splash {
  constructor(waves, wind, max = 1200) {
    Object.assign(this, { waves, wind, max }); this.n = 0; const F = k => new Float32Array(max * k); this.p = F(3); this.v = F(3); this.r = F(1); this.age = F(1); this.life = F(1); this.kind = F(1) /* 0 a drop, 1 a patch of fine spray */; this.seed = F(1); this.fall = F(1); this.tracks = new WeakMap(); this.S = [0, 0, 0, 0, 0, 0]; this.sh = [1, 1, 0]; this.W = [0, 0, 0, 0]; this.k = 0; this.foam = []; this.loud = 0; this.mean = 0; this.much = 1; this.deck = new DeckWater(); this.lip = new Float32Array(2 * SIDE * ROWS * 3); this.lipA = new Float32Array(2 * SIDE); this.a = [0, 0, 0]; this.was = null; this.state = '';
  }
  // points along the hull for one boat, and what was going on there a moment ago. m: how many a side
  track(b, m) {
    let t = this.tracks.get(b); if (t && t.m === m && t.kind === KIND) return t; const n = 2 * m, F = () => new Float32Array(n); t = { m, kind: KIND, x: F(), w: F(), d: F(), y: F().fill(-9), z: F(), climb: F(), J: F(), hit: F(), due: F(), gain: F().fill(1), over: F(), at: new Float32Array(3 * n), out: new Float32Array(3 * n), pv: new Float32Array(3 * n), low: new Float32Array(NQ * m), last: [1e9, 0, 0], max: 0, ok: false };
    for (let i = 0; i < m; i++) { const x = -DIM.L / 2 * .93 + (KIND.ends[1] - .06 + DIM.L / 2 * .93) * i / (m - 1), w = hull.wall(x); for (const k of [i, i + m]) { t.x[k] = x; t.w[k] = w; t.d[k] = hull.deck(x); } for (let j = 0; j < NQ; j++) t.low[i * NQ + j] = Math.min(hull.bottom(x, w * j / (NQ - 1)), hull.deck(x)); } t.dx = t.x[1] - t.x[0]; this.tracks.set(b, t); return t;
  }
  // how hard water and hull are meeting at every point, in metres a second
  meet(b, m, dt) {
    const t = this.track(b, m), { S, waves } = this, R = b.R, p = b.p, v = b.v, w = b.w, CG = KIND.cg, ws = b.waveScale ?? 1, up = R[4], uy = Math.max(.4, up); if (Math.hypot(p[0] - t.last[0], p[2] - t.last[2]) > 2) t.y.fill(-9); t.last = [p[0], p[1], p[2]];
    const vb = [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]], e = .015, live = dt >= 1e-3, q = Math.min(1, dt / .03); t.max = 0; t.ok = up > .55 && b.state === 'sail';
    for (let k = 0; k < 2 * m; k++) {
      // the sea beside the hull, and from it the waterline on the curve of the hull at this point
      const i = k % m, g = k < m ? -1 : 1, x = t.x[k], yd = t.d[k], W = t.w[k], a = 3 * k, zr = g * W, Y = p[1] + R[3] * x + R[4] * yd + R[5] * zr; waves.sample(p[0] + R[0] * x + R[1] * yd + R[2] * zr, p[2] + R[6] * x + R[7] * yd + R[8] * zr, ws, S); const over = t.over[k] = (S[0] - Y) / uy, sea = z => yd + over + (zr - z) * R[5] / uy;
      let y = -9, z = 0, on = false; for (let j = NQ - 1; j >= 0; j--) { const zj = g * W * j / (NQ - 1), lo = t.low[i * NQ + j], h = sea(zj) - lo; if (h > 0) { on = true; if (j === NQ - 1) { z = zr; y = Math.min(sea(zr), yd + .02); } else { const z2 = g * W * (j + 1) / (NQ - 1), h2 = sea(z2) - t.low[i * NQ + j + 1], f = h / (h - h2); z = zj + (z2 - zj) * f; y = sea(z); } break; } } if (!on) { y = t.low[i * NQ]; }
      const rx = x - CG[0], ry = y - CG[1], bx = vb[0] + w[1] * z - w[2] * ry, by = vb[1] + w[2] * rx - w[0] * z, bz = vb[2] + w[0] * ry - w[1] * rx; t.pv[a] = R[0] * bx + R[1] * by + R[2] * bz; t.pv[a + 1] = R[3] * bx + R[4] * by + R[5] * bz; t.pv[a + 2] = R[6] * bx + R[7] * by + R[8] * bz;
      // which way the skin of the hull faces there, and how fast it is being driven into the water
      const az = Math.min(Math.abs(z), W - e * 1.1), sx = (hull.bottom(Math.min(x + e, DIM.L / 2), az) - hull.bottom(x - e, az)) / (2 * e), sz = clamp((hull.bottom(x, az + e) - hull.bottom(x, Math.max(0, az - e))) / (az > e ? 2 * e : e + az), 0, 6), nl = Math.hypot(sx, 1, sz), n0 = sx / nl, n1 = -1 / nl, n2 = g * sz / nl, sX = R[0] * S[3] + R[3] * S[4] + R[6] * S[5], sY = R[1] * S[3] + R[4] * S[4] + R[7] * S[5], sZ = R[2] * S[3] + R[5] * S[4] + R[8] * S[5];
      const vn = on ? (bx - sX) * n0 + (by - sY) * n1 + (bz - sZ) * n2 : 0, was = t.y[k], c = live && was > -8 && on ? clamp(Math.hypot(y - was, Math.abs(z) - t.z[k]) * Math.sign(y - was + Math.abs(z) - t.z[k]) / dt, 0, 8) : 0; if (live) { t.y[k] = y; t.z[k] = Math.abs(z); } t.climb[k] += (c - t.climb[k]) * q;
      { const hx = Math.max(-.2, n0), hz = n2 || g * .3, l = Math.hypot(hx, hz) || 1, u0 = hx / l, u2 = hz / l; const ox = R[0] * u0 + R[2] * u2, oz = R[6] * u0 + R[8] * u2, ol = Math.hypot(ox, oz) || 1; t.out[a] = ox / ol; t.out[a + 2] = oz / ol; }
      t.at[a] = p[0] + R[0] * x + R[1] * y + R[2] * z; t.at[a + 1] = p[1] + R[3] * x + R[4] * y + R[5] * z; t.at[a + 2] = p[2] + R[6] * x + R[7] * y + R[8] * z;
      const J = on && t.ok ? 1.5 * Math.max(0, vn) + .30 * t.climb[k] * Math.min(1, sz) : 0; t.hit[k] = J; t.J[k] += (J - t.J[k]) * (J > t.J[k] ? q : Math.min(1, dt / .16)); if (J > t.max) t.max = J;
    } return t;
  }
  add(x, y, z, vx, vy, vz, r, life, kind) { if (this.n >= this.max) return; const i = this.n++, a = 3 * i, { p, v } = this; p[a] = x; p[a + 1] = y; p[a + 2] = z; v[a] = vx; v[a + 1] = vy; v[a + 2] = vz; this.r[i] = r; this.age[i] = 0; this.life[i] = life; this.kind[i] = kind; this.seed[i] = Math.random(); this.fall[i] = kind ? .9 + Math.random() * .6 : 2.6 + 520 * r; }
  // water leaving the hull at every point where it is being struck hard enough
  throwOff(t, b, dt, share) {
    const { S, waves } = this, ws = b.waveScale ?? 1, m = t.m, wide = Math.abs(t.dx); for (let k = 0; k < 2 * m; k++) {
      // a sheet of spray is never even: it comes off in clumps
      t.gain[k] += (Math.random() * 2.4 - .2 - t.gain[k]) * Math.min(1, dt * 9); const J = t.hit[k], x = J - FROM; if (x <= 0 || t.over[k] > .06) { t.due[k] = Math.min(t.due[k], .9); continue; } const a = 3 * k; t.due[k] += 300 * Math.pow(x, 1.5) * wide * Math.max(0, t.gain[k]) * share * dt; let n = Math.min(24, Math.floor(t.due[k])); t.due[k] -= Math.floor(t.due[k]); if (!n) continue;
      waves.sample(t.at[a], t.at[a + 2], ws, S); const ox = t.out[a], oz = t.out[a + 2]; while (n--) {
        const u = Math.random() - .5, f = Math.random(), hard = .45 + 1.25 * Math.pow(Math.random(), 1.6), c = .35 + .3 * Math.random(), out = J * hard * (.55 + .5 * f), upw = J * hard * (1.25 - .6 * f), side = (Math.random() - .5) * J * .5, puff = Math.random() < .17, i2 = k % m ? k - 1 : k + 1, q = Math.abs(u), jx = t.at[a] + (t.at[3 * i2] - t.at[a]) * q, jy = t.at[a + 1] + (t.at[3 * i2 + 1] - t.at[a + 1]) * q, jz = t.at[a + 2] + (t.at[3 * i2 + 2] - t.at[a + 2]) * q;
        const vx = t.pv[a] * c + S[3] * (1 - c) + ox * out - oz * side, vz = t.pv[a + 2] * c + S[5] * (1 - c) + oz * out + ox * side, vy = Math.max(0, t.pv[a + 1]) * .4 + upw, g = Math.random() * dt;
        if (puff) this.add(jx + ox * .03 + vx * g, jy + .02 + vy * .8 * g, jz + oz * .03 + vz * g, vx * .85, vy * .72, vz * .85, .035 + .035 * J * Math.random() + .02, .35 + .4 * Math.random(), 1); else this.add(jx + ox * .02 + vx * g, jy + .01 + vy * g, jz + oz * .02 + vz * g, vx, vy, vz, .0014 + .0046 * Math.pow(Math.random(), 2.8), 3, 0);
      }
    }
  }
  // the sheet of water still joined to the hull: where a drop that left the side a moment ago would be by now
  sheet(t, b) {
    const { lip, lipA, S, waves } = this, ws = b.waveScale ?? 1, R = b.R, fl = Math.hypot(R[0], R[6]) || 1, fx = R[0] / fl, fz = R[6] / fl; for (let k = 0; k < 2 * SIDE; k++) {
      /* neighbours share their strength, so that a sheet thins out toward its ends instead of stopping short; none is left at the very tip of the bow */
      const i = k % SIDE, a = 3 * k, k0 = i ? k - 1 : k, k1 = i < SIDE - 1 ? k + 1 : k, J = .25 * t.J[k0] + .5 * t.J[k] + .25 * t.J[k1], A = lipA[k] = t.ok && t.over[k] < .05 ? ease(FROM * .75, FROM * 1.9, J) * Math.min(1, (SIDE - 1 - i) / 2, .4 + i * .3) : 0, fwd = Math.max(0, t.out[a] * fx + t.out[a + 2] * fz) * .8, ux = t.out[a] - fx * fwd, uz = t.out[a + 2] - fz * fwd; if (A > 0) waves.sample(t.at[a], t.at[a + 2], ws, S); const rx = (S[3] - t.pv[a]) * .5 + ux * J * .62, ry = J * .80, rz = (S[5] - t.pv[a + 2]) * .5 + uz * J * .62; for (let r = 0; r < ROWS; r++) { const s = RISE[r] * (.6 + .4 * A), o = 3 * (k * ROWS + r); lip[o] = t.at[a] + rx * s; lip[o + 1] = t.at[a + 1] - .015 + (A > 0 ? ry * s - G / 2 * s * s : 0); lip[o + 2] = t.at[a + 2] + rz * s; } }
  }
  // waves reaching over the edge of the deck
  aboard(t, b, dt) {
    const { deck, waves } = this, R = b.R, p = b.p, ws = b.waveScale ?? 1, uy = Math.max(.4, R[4]), m = t.m, at = (x, y, z) => (waves.height(p[0] + R[0] * x + R[1] * y + R[2] * z, p[2] + R[6] * x + R[7] * y + R[8] * z, ws) - (p[1] + R[3] * x + R[4] * y + R[5] * z)) / uy;
    if (!t.ok) { for (const s of deck.sea) s.fill(-1); deck.stern = -1; if (deck.total) deck.clear(); return; } if (this.was && dt > 1e-3) { const q = Math.min(1, dt / .12), v = b.v, w = this.was, ax = clamp((v[0] - w[0]) / dt, -7, 7), ay = clamp((v[1] - w[1]) / dt, -5, 7), az = clamp((v[2] - w[2]) / dt, -7, 7), B = [R[0] * ax + R[3] * ay + R[6] * az, R[1] * ax + R[4] * ay + R[7] * az, R[2] * ax + R[5] * ay + R[8] * az]; for (let i = 0; i < 3; i++) this.a[i] += (B[i] - this.a[i]) * q; } this.was = [b.v[0], b.v[1], b.v[2]];
    // a wave that is struck hard piles up against the hull and stands higher there than the sea around it
    for (const s of [0, 1]) for (let i = 0; i < NX; i++) { const u = clamp((deck.x[i] - t.x[0]) / t.dx, 0, m - 1.001), j = u | 0, J = t.J[s * m + j] * (1 - u + j) + t.J[s * m + j + 1] * (u - j); deck.sea[s][i] = at(deck.x[i], deck.edge[i], (s ? 1 : -1) * deck.b[i]) + .030 * J * J; } deck.stern = at(deck.x0, hull.deck(deck.x0) + .02, 0);
    const up = [R[3] + this.a[0] / G, Math.max(.3, R[4] + this.a[1] / G), R[5] + this.a[2] / G]; deck.step(Math.min(dt, .066), up, -b.fwdSpeed * .85, Math.abs(b.fwdSpeed));
    // where it pours over the edge it tumbles and throws up a little spray of its own
    for (const s of [0, 1]) for (let i = 0; i < NX; i++) { const f = deck.over[s][i]; if (f < .012 || Math.random() > 26 * f * dt * 14 * this.much) continue; const g = s ? 1 : -1, x = deck.x[i], z = g * (deck.b[i] - .03), y = deck.edge[i] + .03, k = (.5 + Math.random()) * Math.min(1.6, .5 + f * 9), bx = -b.fwdSpeed * .35 * Math.random(), by = k, bz = -g * k * (Math.random() * 1.1 - .2); this.add(p[0] + R[0] * x + R[1] * y + R[2] * z, p[1] + R[3] * x + R[4] * y + R[5] * z, p[2] + R[6] * x + R[7] * y + R[8] * z, b.v[0] + R[0] * bx + R[1] * by + R[2] * bz, b.v[1] + R[3] * bx + R[4] * by + R[5] * bz, b.v[2] + R[6] * bx + R[7] * by + R[8] * bz, Math.random() < .3 ? .03 + .03 * Math.random() : .002 + .004 * Math.random(), .4, 0); if (this.n && this.r[this.n - 1] > .02) this.kind[this.n - 1] = 1; }
  }
  // the mast and sail hitting the water in a capsize
  crash(b) { const { waves, S } = this, ws = b.waveScale ?? 1, P = [0, 0, 0]; for (let i = 0; i < 150 * this.much; i++) { const y = .8 + Math.random() * (KIND.tall - 1.4); b.toWorld([DIM.mastX - Math.random() * 1.8 * (1 - y / KIND.tall), y, 0], P); waves.sample(P[0], P[2], ws, S); if (P[1] > S[0] + 1.1) continue; const g = Math.random() * 6.28, k = .4 + 1.3 * Math.random(), puff = Math.random() < .3; this.add(P[0], S[0] + .03, P[2], Math.cos(g) * k, .8 + 2.2 * Math.random(), Math.sin(g) * k, puff ? .06 + .08 * Math.random() : .003 + .006 * Math.random(), puff ? .7 : 3, puff ? 1 : 0); if (i % 9 === 0) this.foam.push([P[0], P[2], .45, .5]); } }
  // others: the boats near enough for their spray to be seen, each { b, d: metres from the eye }
  update(dt, b, others = []) {
    this.foam.length = 0; if (dt < 1e-3) { this.meet(b, SIDE, 0); return; } this.k++; const t = this.meet(b, SIDE, dt); this.throwOff(t, b, dt, this.much); this.sheet(t, b); this.aboard(t, b, dt); if (b.state === 'over' && this.state === 'sail') this.crash(b); this.state = b.state;
    this.mean += (t.max - this.mean) * Math.min(1, dt / 1.5); /* the ear picks out the hits, not the steady hiss of a fast reach */ this.loud = Math.max(t.max > FROM * 1.35 ? Math.min(1, Math.max(0, t.max - this.mean - .3) / 1.3) : 0, Math.min(1, this.deck.inflow / dt * 9)); const T = [t]; for (const o of others) { const q = this.meet(o.b, 6, dt); T.push(q); this.throwOff(q, o.b, dt, this.much * (o.d < 22 ? .55 : .3)); }
    for (const q of T) for (let k = 0; k < 2 * q.m; k++) if (q.hit[k] > FROM * .8 && this.foam.length < 40) this.foam.push([q.at[3 * k] + q.out[3 * k] * .10, q.at[3 * k + 2] + q.out[3 * k + 2] * .10, .10 + .10 * q.hit[k], Math.min(.6, 3.4 * (q.hit[k] - FROM * .8)) * dt * 60 * .22]); this.fly(dt, b);
  }
  fly(dt, b) {
    const { p, v, r, age, life, kind, seed, fall, waves, W, k: K } = this, R = b.R, B = b.p, w = this.wind.at(B[0], B[2], W), wx = w[0] * .62, wz = w[1] * .62, ws = b.waveScale ?? 1, top = waves.hs * .75 + .1; for (let i = this.n - 1; i >= 0; i--) {
      const a = 3 * i; age[i] += dt; let gone = age[i] > life[i]; const dx = v[a] - wx, dy = v[a + 1], dz = v[a + 2] - wz, f = Math.hypot(dx, dy, dz) * G / (fall[i] * fall[i]) * dt; v[a] = (v[a] + wx * f) / (1 + f); v[a + 1] = (v[a + 1] - G * dt) / (1 + f); v[a + 2] = (v[a + 2] + wz * f) / (1 + f); p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      if (!gone && v[a + 1] < 0) { const X = p[a] - B[0], Y = p[a + 1] - B[1], Z = p[a + 2] - B[2]; if (X * X + Z * Z < 5 && R[4] > .5) { const x = R[0] * X + R[3] * Y + R[6] * Z, z = R[2] * X + R[5] * Y + R[8] * Z, y = R[1] * X + R[4] * Y + R[7] * Z; if (y < .5 && y > .1 && Math.abs(z) < hull.beam(x) && y < hull.top(x, z) + .01) { this.deck.drop(x, z, kind[i] ? 9e-6 : 2.5e-6); gone = true; } } if (!gone && p[a + 1] < top && (i + K) % 2 === 0 && p[a + 1] < waves.height(p[a], p[a + 2], ws)) { gone = true; if (kind[i] && this.foam.length < 40) this.foam.push([p[a], p[a + 2], .12, .10]); } }
      if (gone) { const l = --this.n, c = 3 * l; if (l !== i) { for (let j = 0; j < 3; j++) { p[a + j] = p[c + j]; v[a + j] = v[c + j]; } r[i] = r[l]; age[i] = age[l]; life[i] = life[l]; kind[i] = kind[l]; seed[i] = seed[l]; fall[i] = fall[l]; } }
    }
  }
}
