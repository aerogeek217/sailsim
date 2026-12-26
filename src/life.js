// Who else is about: paddlers and rowers near the shore, other sailors, birds on the water and in the air, and fish.
// This file only decides where they go. src/gfx/wildlife.js draws them. No motorboats on Waynewood: they're for the open water off Kalmus Beach.
// Positions are metres, x to the east and z to the south; `a` is the way something faces, measured from east toward south.
import { rng } from './wind.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
// length and beam, cruising speed and turning speed
export const CRAFT = {
  canoe: { l: 4.9, w: .9, v: 1.25, turn: .32 }, kayak: { l: 3.7, w: .7, v: 1.45, turn: .5 }, rowboat: { l: 3.9, w: 1.4, v: 1.15, turn: .3 }, angler: { l: 3.9, w: 1.4, v: 0, turn: .1 },
  dinghy: { l: 4.3, w: 1.5, v: 2.7, turn: .55 }, windsurfer: { l: 2.6, w: .8, v: 9.5, turn: .8 }, yacht: { l: 8.4, w: 2.7, v: 3.3, turn: .22 }, motor: { l: 6.5, w: 2.3, v: 8.5, turn: .3 }, drifter: { l: 6.5, w: 2.3, v: 0, turn: .1 },
};
const PADDLED = { canoe: 1, kayak: 1, rowboat: 1 }, SAILED = { dinghy: 1, windsurfer: 1, yacht: 1 };
export class Life {
  // few: about half as many, for phones and slow computers. fixed: things to steer round, as {x, z, r}
  constructor(lake, wind, o = {}) {
    Object.assign(this, { lake, wind, sea: !!lake.place.sea, on: true, t: 0, few: !!o.few, fixed: o.fixed || [] }); const r = this.r = rng(o.seed || 77); this.w = [0, 0, 0, 0]; this.solids = []; this.craft = []; this.ripples = []; this.splashes = []; this.jumps = []; this.flocks = []; this.flyers = []; this.nextRise = 2; this.nextJump = 9; this.me = null; this.marks = []; this.was = null; this.eye = [0, 2, 0];
    this.start = lake.place.start; this.sea ? this.beachLife() : this.lakeLife();
  }
  // ---------- who is here ----------
  lakeLife() {
    const n = this.few ? .6 : 1, shore = (kind, D0, col, i) => { const p = this.spot(D0, 45, 150 + i * 60); this.add(kind, p[0], p[1], { D: D0, dir: i % 2 ? 1 : -1, col }); };
    shore('canoe', 24, 0x2f5d43, 0); shore('kayak', 19, 0xd9622b, 1); shore('kayak', 21, 0xe0b52a, 2); if (n === 1) { shore('rowboat', 28, 0x3f6b8a, 3); shore('canoe', 31, 0x9a2f28, 4); shore('kayak', 34, 0x2a8f9a, 5); }
    for (let i = 0; i < (n === 1 ? 2 : 1); i++) { const p = this.spot(26 + 8 * i, 60, 120); this.add('angler', p[0], p[1], { col: [0xb9c0bf, 0x3f6b4a][i] }); }
    for (let i = 0; i < 2; i++) { const p = this.open(i, 46); if (p) this.add('dinghy', p[0], p[1], { home: p, H: 75, col: [0xf3f1ea, 0x2f7fc4][i], sail: [0xd8413a, 0xf0b429][i] }); }
    this.flock('mallard', 5, 9); this.flock('mallard', 3, 7); this.flock('goose', n === 1 ? 6 : 4, 13); this.flock('merganser', n === 1 ? 5 : 3, 34); this.flock('heron', 1, .45); if (n === 1) { this.flock('mallard', 6, 8); this.flock('heron', 1, .45); }
    for (let i = 0; i < (n === 1 ? 9 : 5); i++) this.flyer('swallow'); for (let i = 0; i < 3; i++) this.flyer(i ? 'vulture' : 'eagle');
  }
  beachLife() {
    const n = this.few ? .6 : 1; for (let i = 0; i < (n === 1 ? 3 : 2); i++) this.add('kayak', -420 + 260 * i, this.off(-420 + 260 * i, 42 + 9 * i), { D: 42 + 9 * i, dir: i % 2 ? 1 : -1, range: [-600, 180], col: [0xd9622b, 0x2a8f9a, 0xe0b52a][i] });
    const S = [[-190, 60], [150, 140], [-540, 160]]; for (let i = 0; i < (n === 1 ? 3 : 2); i++) this.add('windsurfer', S[i][0], S[i][1], { home: S[i], H: 135, col: 0xf3f1ea, sail: [0xe8743b, 0x2f7fc4, 0xd8413a][i] });
    const Y = [[-700, 760], [250, 900], [-150, 1250], [600, 1500]]; for (let i = 0; i < (n === 1 ? 4 : 2); i++) this.add('yacht', Y[i][0], Y[i][1], { home: Y[i], H: 420, col: [0xf4f2ec, 0x24395e, 0xf4f2ec, 0x2c5a4a][i], sail: 0xf3f1ea });
    const loops = [[[-900, 560], [500, 640], [900, 1300], [-300, 1500]], [[620, 760], [-650, 900], [-1000, 1500], [500, 1700]], [[-700, 1150], [250, 1050], [300, 700], [-600, 620]]];
    for (let i = 0; i < (n === 1 ? 3 : 2); i++) { const W = loops[i].filter(p => this.wet(p[0], p[1], 60)); if (W.length > 2) this.add('motor', W[0][0], W[0][1], { way: W, k: 1, col: [0xf4f2ec, 0x24395e, 0xf4f2ec][i], style: i }); }
    for (const p of [[-860, 380], [430, 520]]) if (this.wet(p[0], p[1], 45) && (n === 1 || p[0] < 0)) this.add('drifter', p[0], p[1], { col: 0xf4f2ec, style: 1 });
    this.flock('cormorant', n === 1 ? 4 : 3, 60); this.flock('gull', n === 1 ? 7 : 4, 55); if (n === 1) this.flock('gull', 4, 90); for (let i = 0; i < (n === 1 ? 12 : 6); i++) this.flyer('gull'); for (let i = 0; i < (n === 1 ? 5 : 3); i++) this.flyer('tern'); this.bait();
  }
  wet(x, z, m) { return this.lake.sdf(x, z) < -Math.min(m, 60) && (!this.sea || this.lake.depth(x, z) > 1.4); }
  off(x, m) { let z = -320; for (let k = 0; k < 400 && this.lake.sdf(x, z) > -m; k++) z += 2; return z; }
  // a place D0 metres from the shore, at least `gap` from everyone else and `from` from where the player starts
  spot(D0, gap, from) {
    const { r, lake } = this, b = this.box(); let best = null, bs = 1e9; for (let i = 0; i < 700; i++) { const x = b[0] + r() * b[2], z = b[1] + r() * b[3], s = lake.sdf(x, z); if (s > -D0 * .6) continue; const near = Math.min(1e3, ...this.craft.map(q => hyp(q.x - x, q.z - z)), ...this.flocks.map(q => hyp(q.x - x, q.z - z))), e = Math.abs(s + D0) * 4 + Math.max(0, gap - near) * 2 + Math.max(0, from - hyp(x - this.start[0], z - this.start[1])) + (this.clear(x, z, 9) ? 0 : 300); if (e < bs) { bs = e; best = [x, z]; } }
    for (let k = 0; k < 60 && best; k++) { const s = lake.sdf(...best) + D0; if (Math.abs(s) < .4) break; const g = lake.grad(...best); best[0] -= g[0] * clamp(s, -2, 2); best[1] -= g[1] * clamp(s, -2, 2); } return best;
  }
  box() { return this.sea ? [-580, -260, 780, 560] : [-320, -400, 720, 960]; }
  // the widest water, first at one end of the lake and then at the other
  open(i, m) { const b = this.box(); let best = null, bs = -1e9; for (let k = 0; k < 900; k++) { const x = b[0] + this.r() * b[2], z = b[1] + this.r() * b[3], s = this.lake.sdf(x, z); if (s > -m) continue; const e = -s + (i ? z : -z) * .12 + Math.min(120, hyp(x - this.start[0], z - this.start[1])) * .5; if (e > bs) { bs = e; best = [x, z]; } } return best; }
  clear(x, z, m) { for (const f of this.fixed) if (hyp(f.x - x, f.z - z) < m + f.r) return false; return true; }
  add(kind, x, z, o) { const c = CRAFT[kind], q = { kind, x, z, a: this.r() * 6.28, v: c.v * .6, ph: this.r() * 6, work: 1, rest: 20 + this.r() * 60, heel: 0, boom: .7, side: this.r() < .5 ? 1 : -1, off: false, ...c, vMax: c.v, ...o, s: { x, z, a: 0, l: c.l * .96, w: c.w * .9, post: 1 } }; if (kind === 'angler' || kind === 'drifter') q.v = 0; this.craft.push(q); this.solids.push(q.s); return q; }
  // ---------- every frame ----------
  // me: the player's boat; fleet: the boats racing, if any; eye: where the camera is
  step(dt, me, fleet, eye) {
    this.t += dt; this.me = me; this.fleet = fleet || []; this.eye = eye; this.busy = [me, ...this.fleet]; const race = this.fleet.length > 0; this.sent = race && !this.racing; this.racing = race; if (!this.on) { for (const q of this.craft) q.s.x = 1e6; this.ripples.length = 0; return; }
    if (!this.was || hyp(me.p[0] - this.was[0], me.p[2] - this.was[1]) > 8) this.makeRoom(me.p[0], me.p[2]); this.was = [me.p[0], me.p[2]];
    for (const q of this.craft) { if (PADDLED[q.kind]) this.paddle(q, dt); else if (SAILED[q.kind]) this.sail(q, dt); else if (q.kind === 'motor') this.motor(q, dt); else this.lie(q, dt); if (!q.off) this.shove(q, dt); const s = q.s; s.x = q.off ? 1e6 : q.x; s.z = q.z; s.a = q.a; }
    for (const f of this.flocks) this.float(f, dt); for (const f of this.flyers) this.fly(f, dt); this.fish(dt); for (let i = this.ripples.length; i--;) { const p = this.ripples[i]; p.t += dt; if (p.t > 5) this.ripples.splice(i, 1); }
  }
  // the player's boat has just been put somewhere new, so nobody else may be right there
  makeRoom(x, z) { for (const q of this.craft) { const e = hyp(q.x - x, q.z - z); if (e > 26 || q.off) continue; if (q.home && hyp(q.home[0] - x, q.home[1] - z) > 40) { q.x = q.home[0]; q.z = q.home[1]; continue; } for (let k = 0; k < 200; k++) { const a = this.r() * 6.28, R = 32 + this.r() * 45, X = x + Math.cos(a) * R, Z = z + Math.sin(a) * R, s = this.lake.sdf(X, Z); if (s < -12 && (!PADDLED[q.kind] || s > -q.D - 12) && this.clear(X, Z, 6)) { q.x = X; q.z = Z; break; } } } }
  // someone has run into this boat, so it gets pushed along
  shove(q, dt) { const c = Math.cos(q.a), n = Math.sin(q.a); for (const b of this.busy) { if (hyp(b.p[0] - q.x, b.p[2] - q.z) > q.l / 2 + 2.8) continue; const l = hyp(b.R[0], b.R[6]) || 1; for (const k of [-2.05, -1, 0, 1, 2.15]) { const x = b.p[0] + b.R[0] / l * k - q.x, z = b.p[2] + b.R[6] / l * k - q.z, u = x * c + z * n, v = -x * n + z * c, du = Math.abs(u) - q.l / 2 - .35, dv = Math.abs(v) - q.w / 2 - .6; if (du > 0 || dv > 0) continue; const f = dt * (q.l > 6 ? .15 : .9), g = this.lake.sdf(q.x, q.z) < -4 ? 1 : 0; if (du > dv) { q.x -= Math.sign(u) * c * f * g; q.z -= Math.sign(u) * n * f * g; } else { q.x += Math.sign(v) * n * f * g; q.z -= Math.sign(v) * c * f * g; } return; } } }
  // the way to go to miss whatever is near: adds to the direction d; returns how much to slow down (1 = not at all)
  dodge(q, d, R) {
    let slow = 1; const f = [Math.cos(q.a), Math.sin(q.a)], push = (x, z, r, w) => { const ex = q.x - x, ez = q.z - z, e = hyp(ex, ez) || 1; if (e > r) return 0; const k = (1 - e / r) * w, ahead = -(f[0] * ex + f[1] * ez) / e; let s = Math.sign(f[0] * ez - f[1] * ex) || 1; if (Math.abs(f[0] * ez - f[1] * ex) < 1.5) { const g = this.lake.grad(q.x, q.z); s = Math.sign(f[1] * g[0] - f[0] * g[1]) || 1; } /* go round whichever side is nearer, or if it's dead ahead, the side with more water */ d[0] += ex / e * k + (ahead > 0 ? -f[1] * s * k * 1.4 : 0); d[1] += ez / e * k + (ahead > 0 ? f[0] * s * k * 1.4 : 0); return ahead > -.2 ? k / w : 0; };
    const big = q.kind === 'motor' ? 34 : q.kind === 'yacht' || q.kind === 'windsurfer' ? 20 : 6; for (const o of this.fixed) if (Math.abs(o.x - q.x) < 16 + big && Math.abs(o.z - q.z) < 16 + big) push(o.x, o.z, o.r + q.l * .5 + big, big > 6 ? 4 : 2.4); for (const m of this.marks) if (m.visible && Math.abs(m.position.x - q.x) < 20 && Math.abs(m.position.z - q.z) < 20) push(m.position.x, m.position.z, q.l * .5 + 7, 2.4); for (const o of this.craft) if (o !== q && !o.off) push(o.x, o.z, (o.l + q.l) * .5 + (q.kind === 'motor' ? 75 : SAILED[q.kind] ? (o.kind === 'motor' || q.kind === 'windsurfer' ? 30 : 14) : 8), q.kind === 'motor' ? 4 : 2);
    for (const b of this.busy) { const k = push(b.p[0], b.p[2], R, 3); if (k > .25) slow = Math.min(slow, SAILED[q.kind] ? .6 : 1 - k * 1.3); } return Math.max(0, slow);
  }
  turnTo(q, d, dt) { const e = wrap(Math.atan2(d[1], d[0]) - q.a), m = q.turn * dt; q.a = wrap(q.a + clamp(e, -m, m)); return Math.abs(e); }
  move(q, v, dt, acc = .5) { q.v += clamp(v - q.v, -acc * dt, acc * dt); q.x += Math.cos(q.a) * q.v * dt; q.z += Math.sin(q.a) * q.v * dt; }
  // along the shore at a steady distance, resting now and then
  paddle(q, dt) {
    const { lake } = this, s = lake.sdf(q.x, q.z), g = lake.grad(q.x, q.z), D0 = this.racing ? Math.min(q.D, 17) : q.D, c = clamp((s + D0) / 9, -1.2, 2.5); if (q.range) { if (q.x < q.range[0]) q.dir = g[1] < 0 ? 1 : -1; else if (q.x > q.range[1]) q.dir = g[1] < 0 ? -1 : 1; }
    const d = [-g[1] * q.dir - g[0] * c, g[0] * q.dir - g[1] * c], slow = this.dodge(q, d, 24), e = this.turnTo(q, d, dt); q.rest -= dt; if (q.rest < -8 - (q.ph % 1) * 14) q.rest = 40 + this.r() * 80; const go = q.rest > 0 || s > -D0 * .7; q.work += ((go && slow > .15 ? 1 : 0) - q.work) * Math.min(1, dt * 2); q.ph += dt * (q.kind === 'kayak' ? 2.7 : q.kind === 'canoe' ? 2.5 : 1.9) * (.15 + .85 * q.work); this.move(q, go ? q.vMax * slow * (1 - .5 * clamp(e, 0, 1.2)) : .12, dt, go ? .35 : .14);
  }
  // back and forth across the wind round one spot
  sail(q, dt) {
    const w = this.wind.at(q.x, q.z, this.w), wd = w[3] * D, sp = w[2], surf = q.kind === 'windsurfer', across = [Math.cos(wd), Math.sin(wd)], up = [Math.sin(wd), -Math.cos(wd)], rx = q.x - q.home[0], rz = q.z - q.home[1], al = rx * across[0] + rz * across[1], uw = rx * up[0] + rz * up[1], calm = surf && this.wind.speed < 3.3;
    const away = this.racing && (!this.sea || this.busy.some(b => hyp(b.p[0] - q.home[0], b.p[2] - q.home[1]) < 420)); if (away || calm) { if (!q.off && (this.sent || this.far(q))) q.off = true; } else if (q.off && this.far({ x: q.home[0], z: q.home[1] })) { q.off = false; q.x = q.home[0]; q.z = q.home[1]; q.a = wd; q.v = 0; } if (q.off) return;
    // h: compass heading; side 1: wind over the port side
    const an = 96 + 24 * clamp(uw / (q.H * .3), -1, 1), h = wd + q.side * an * D, d = [Math.sin(h), -Math.cos(h)], ahead = surf ? 45 : q.l * 4 + 8, m = surf || q.kind === 'yacht' ? 22 : 13; q.since = (q.since || 0) + dt; if (q.since > 9 && (q.side * al > q.H || (this.lake.sdf(q.x + d[0] * ahead, q.z + d[1] * ahead) > -m && !(this.lake.sdf(q.x - d[0] * ahead, q.z - d[1] * ahead) > -m)))) { q.side = -q.side; q.since = 0; }
    if (sp > 1.6 && q.v < .4) q.stuck = (q.stuck || 0) + dt; else if (q.v > .9 && !(q.stuck < 0)) q.stuck = 0; if (q.stuck > 9) { q.side = -q.side; q.since = 0; q.stuck = -14; } /* pinned with the bow to the wind: go the other way, and mind only the shore for a moment */ const slow = q.stuck < 0 ? 1 : this.dodge(q, d, surf ? 34 : 28); if (q.stuck < 0) q.stuck = Math.min(0, q.stuck + dt); { const s = this.lake.sdf(q.x, q.z); if (s > -m) { const g = this.lake.grad(q.x, q.z), k = (s + m) / m * 3; d[0] -= g[0] * k; d[1] -= g[1] * k; } } this.turnTo(q, d, dt);
    const off = wrap(Math.atan2(Math.sin(q.a), Math.cos(q.a)) + Math.PI / 2 - wd), o = Math.abs(off); /* angle off the wind */ const pw = clamp((o - .5) / .7, 0, 1) * (1 - .25 * clamp((o - 2.2) / .9, 0, 1)); this.move(q, slow * pw * (surf ? sp * .5 + (Math.min(q.vMax, sp * 1.15) - sp * .5) * clamp((sp - 4.4) / 1.4, 0, 1) : Math.min(q.vMax, sp * .52)), dt, surf ? 1.6 : .4);
    const lee = off > 0 ? 1 : -1, bt = lee * (.22 + .92 * clamp((o - .75) / 2.1, 0, 1)); q.boom += (bt - q.boom) * Math.min(1, dt * 2.5); q.lee = lee; q.heel += (lee * clamp(sp * (surf ? .015 : .022), 0, .24) * pw - q.heel) * Math.min(1, dt * 1.5);
  }
  far(q) { return hyp(q.x - this.eye[0], q.z - this.eye[2]) > 130; }
  motor(q, dt) { const p = q.way[q.k], ex = p[0] - q.x, ez = p[1] - q.z, e = hyp(ex, ez); if (e < 60) q.k = (q.k + 1) % q.way.length; const d = [ex / e, ez / e], slow = this.dodge(q, d, 80), s = this.lake.sdf(q.x, q.z); if (s > -40) { const g = this.lake.grad(q.x, q.z); d[0] -= g[0] * 2; d[1] -= g[1] * 2; } const t = this.turnTo(q, d, dt); this.move(q, q.vMax * (1 - .3 * clamp(t, 0, 1)) * (.35 + .65 * slow), dt, 1.6); }
  lie(q) { const w = this.wind.at(q.x, q.z, this.w), h = w[3] * D + .3 * Math.sin(this.t * .07 + q.ph); q.a = Math.atan2(-Math.cos(h), Math.sin(h)); q.v = 0; }
  // ---------- birds on the water ----------
  flock(kind, n, D0) { const K = BIRDS[kind], p = this.spot(D0, 40, kind === 'merganser' ? 80 : 55); if (!p) return; const f = { kind, K, x: p[0], z: p[1], a: this.r() * 6.28, D: D0, dir: this.r() < .5 ? 1 : -1, mode: 'swim', t: 0, all: [] }; for (let i = 0; i < n; i++) { const row = Math.ceil(i / 2), s = i % 2 ? 1 : -1, ox = -K.gap * row * (.8 + .4 * this.r()), oz = K.gap * .75 * s * (i ? 1 : 0) * (.8 + .6 * this.r()) * (row > 1 ? .7 : 1); f.all.push({ x: p[0] + ox, z: p[1] + oz, ox, oz, a: f.a, y: 0, ph: this.r() * 6, under: 0, dive: K.dives ? 15 + this.r() * 50 : 1e9, hen: i % 2 }); } this.flocks.push(f); }
  // how near the nearest boat is, and where it is
  nearest(x, z) { let d = 1e9, p = null; for (const b of this.busy) { const e = hyp(b.p[0] - x, b.p[2] - z); if (e < d) { d = e; p = [b.p[0], b.p[2]]; } } for (const q of this.craft) if (!q.off && q.v > .5) { const e = hyp(q.x - x, q.z - z) * 1.6; if (e < d) { d = e; p = [q.x, q.z]; } } return [d, p]; }
  float(f, dt) {
    const { K } = f, { lake } = this; if (f.mode === 'fly') return this.flight(f, dt); f.t += dt; const [near, from] = this.nearest(f.x, f.z), g = lake.grad(f.x, f.z), s = lake.sdf(f.x, f.z);
    if (K.v) { const shy = near < K.shy, wob = .5 * Math.sin(this.t * .13 + f.D), c = clamp((s + f.D) / Math.max(4, f.D * .4), -1, 2.2); let d = [-g[1] * f.dir - g[0] * c + wob * g[0] * .5, g[0] * f.dir - g[1] * c + wob * g[1] * .5]; if (shy) { const ex = f.x - from[0], ez = f.z - from[1], e = hyp(ex, ez) || 1; d = [d[0] * .4 + ex / e * 2 - g[0] * clamp((s + 5) / 4, 0, 3), d[1] * .4 + ez / e * 2 - g[1] * clamp((s + 5) / 4, 0, 3)]; } if (this.sea && (f.x < -600 || f.x > 230)) f.dir = f.x < 0 === g[1] < 0 ? 1 : -1; f.a = wrap(f.a + clamp(wrap(Math.atan2(d[1], d[0]) - f.a), -.7 * dt, .7 * dt)); const v = shy ? K.v * 3.2 : K.v * (.5 + .5 * Math.sin(this.t * .09 + f.D * 3)); f.x += Math.cos(f.a) * v * dt; f.z += Math.sin(f.a) * v * dt; }
    if (!K.dives && near < K.flush) return this.flush(f, from); const c = Math.cos(f.a), n = Math.sin(f.a);
    for (const q of f.all) { if (K.dives) this.diver(f, q, dt, near); if (q.under > 0) continue; if (!K.v) { q.a = f.a; q.x = f.x; q.z = f.z; continue; } const tx = f.x + q.ox * c - q.oz * n, tz = f.z + q.ox * n + q.oz * c, ex = tx - q.x, ez = tz - q.z, e = hyp(ex, ez), v = Math.min(1.5, e * .8); if (e > .12) { q.a = wrap(q.a + clamp(wrap(Math.atan2(ez, ex) - q.a), -2.4 * dt, 2.4 * dt)); q.x += Math.cos(q.a) * v * dt; q.z += Math.sin(q.a) * v * dt; } q.v = v; const on = lake.sdf(q.x, q.z) + 2.5; if (on > 0) { const b = lake.grad(q.x, q.z); q.x -= b[0] * Math.min(on, 1.2 * dt); q.z -= b[1] * Math.min(on, 1.2 * dt); } }
  }
  // mergansers and cormorants go under instead of flying off, and come up somewhere else
  diver(f, q, dt, near) { q.dive -= dt * (near < f.K.shy ? 25 : 1); if (q.under > 0) { q.under -= dt; if (q.under <= 0) { const [, p] = this.nearest(q.x, q.z), a0 = p ? Math.atan2(q.z - p[1], q.x - p[0]) : 0; for (let k = 0; k < 30; k++) { const a = a0 + (this.r() - .5) * (1 + k * .15), R = 12 + this.r() * 26, x = q.x + Math.cos(a) * R, z = q.z + Math.sin(a) * R; if (this.lake.sdf(x, z) < -9 && this.clear(x, z, 2) && !(this.sea && (x < -620 || x > 250))) { q.x = x; q.z = z; break; } } if (hyp(q.x - f.x, q.z - f.z) > 30) { f.x = q.x; f.z = q.z; } q.dive = 25 + this.r() * 60; this.rise(q.x, q.z, .8); } } else if (q.dive < 0) { q.under = 9 + this.r() * 12; this.rise(q.x, q.z, .9); } q.y += ((q.under > 0 ? -.9 : 0) - q.y) * Math.min(1, dt * (q.under > 0 ? 3 : 6)); }
  flush(f, from) { // off to another stretch of shore, keeping over the water all the way
    let best = null, bs = -1e9; const b = this.box(); for (let k = 0; k < 260; k++) { const x = b[0] + this.r() * b[2], z = b[1] + this.r() * b[3], s = this.lake.sdf(x, z); if (s > -Math.max(.2, f.D * .5) || s < -f.D * 2.2 - 2) continue; const L = hyp(x - f.x, z - f.z); if (L < 70 || L > 330) continue; let ok = this.clear(x, z, 5); for (let i = 1; i < 14 && ok; i++) if (this.lake.sdf(f.x + (x - f.x) * i / 14, f.z + (z - f.z) * i / 14) > -2) ok = false; if (!ok) continue; const e = hyp(x - from[0], z - from[1]) - L * .4; if (e > bs) { bs = e; best = [x, z]; } }
    if (!best) { f.a = Math.atan2(f.z - from[1], f.x - from[0]); if (f.K.v) return; f.t = 0; return; } f.mode = 'fly'; f.t = 0; f.from = [f.x, f.z]; f.to = best; f.len = hyp(best[0] - f.x, best[1] - f.z); f.a = Math.atan2(best[1] - f.z, best[0] - f.x); f.s = 0; for (const q of f.all) { q.hold = q.ph % 1 * .7; q.y0 = q.y; this.rise(q.x, q.z, .8); }
  }
  flight(f, dt) {
    f.t += dt; const { K } = f, sp = K.air * clamp(f.t / 2.2, .25, 1) * clamp((f.len - f.s) / 24, .3, 1); f.s += sp * dt; const k = clamp(f.s / f.len, 0, 1), c = Math.cos(f.a), n = Math.sin(f.a), cx = f.from[0] + (f.to[0] - f.from[0]) * k, cz = f.from[1] + (f.to[1] - f.from[1]) * k, top = Math.min(9, f.len * .06); f.x = cx; f.z = cz; let y = top * Math.pow(Math.sin(Math.PI * Math.pow(k, .85)), .7); for (const b of this.busy) if (hyp(b.p[0] - cx, b.p[2] - cz) < 16) y = Math.max(y, Math.min(top + 3, 8.5) * k * 4);
    for (const q of f.all) { const X = cx + q.ox * 1.3 * c - q.oz * 1.3 * n, Z = cz + q.ox * 1.3 * n + q.oz * 1.3 * c, m = Math.min(1, dt * 2.4); q.x += (X - q.x) * m; q.z += (Z - q.z) * m; q.y += (Math.max(0, y + .35 * Math.sin(q.ph * 9)) - q.y) * m; q.a = wrap(q.a + wrap(f.a - q.a) * Math.min(1, dt * 4)); q.ph += dt * K.beat; q.flap = k < .85 ? 1 : .55; q.climb = (k < .3 ? 1 : k > .7 ? -1 : 0) * .18; }
    if (k >= 1) { f.mode = 'swim'; f.t = 0; for (const q of f.all) { q.y = 0; if (K.v) this.rise(q.x, q.z, 1.1); } }
  }
  // ---------- birds in the air ----------
  flyer(kind) { const K = AIR[kind], c = this.sea ? [-60, 60] : this.lake.place.mid, a = this.r() * 6.28, R = this.r() * K.range; this.flyers.push({ kind, K, x: c[0] + Math.cos(a) * R, z: c[1] + Math.sin(a) * R, y: K.lo + this.r() * (K.hi - K.lo), h: this.r() * 6.28, bank: 0, pitch: 0, ph: this.r() * 6, flap: 0, glide: this.r() * 4, t: 0, to: null, dive: 6 + this.r() * 14, R: K.circle ? K.circle * (.7 + .6 * this.r()) : 0, spin: this.r() < .5 ? 1 : -1 }); }
  target(q) {
    const { K } = q, e = this.eye, home = K.near ? [e[0], e[2]] : this.sea ? [-60, 60] : this.lake.place.mid; if (q.kind === 'tern' && this.shoal) { const a = this.r() * 6.28, R = 4 + this.r() * 22; return [this.shoal.x + Math.cos(a) * R, K.lo + this.r() * (K.hi - K.lo), this.shoal.z + Math.sin(a) * R]; }
    for (let k = 0; k < 24; k++) { const a = this.r() * 6.28, R = K.range * Math.sqrt(this.r()), x = home[0] + Math.cos(a) * R, z = home[1] + Math.sin(a) * R; if (K.high || this.lake.sdf(x, z) < -K.shore) return [x, K.lo + this.r() * (K.hi - K.lo), z]; } const g = this.lake.grad(q.x, q.z); return [q.x - g[0] * 40, K.hi, q.z - g[1] * 40];
  }
  fly(q, dt) {
    const { K } = q; q.t -= dt; if (q.down) return this.plunge(q, dt); if (!q.to || q.t < 0 || hyp(q.to[0] - q.x, q.to[2] - q.z) < K.v * .8) { q.to = this.target(q); q.t = K.high ? 25 + this.r() * 30 : 4 + this.r() * 9; }
    let want; if (K.circle && K.high) { const ex = q.x - q.to[0], ez = q.z - q.to[2], e = hyp(ex, ez) || 1, k = clamp((e - q.R) / q.R, -.8, 1.2); want = Math.atan2(ez, ex) + q.spin * (Math.PI / 2 + k * .9); } else want = Math.atan2(q.to[2] - q.z, q.to[0] - q.x); let y = q.to[1];
    for (const b of this.busy) { const ex = q.x - b.p[0], ez = q.z - b.p[2], e = hyp(ex, ez); if (e < 9 && q.y < 9) { want = Math.atan2(ez, ex); if (!K.low) y = Math.max(y, 10); } } if (!K.high) { const s = this.lake.sdf(q.x + Math.cos(q.h) * K.v * 1.5, q.z + Math.sin(q.h) * K.v * 1.5); if (s > -K.shore) { const g = this.lake.grad(q.x, q.z); want = Math.atan2(-g[1], -g[0]); } }
    const e = clamp(wrap(want - q.h) * 1.6, -K.turn, K.turn); q.h = wrap(q.h + e * dt); q.bank += (Math.atan(e * K.v / 9.8) * .9 - q.bank) * Math.min(1, dt * 4); const vy = clamp((y - q.y) * .5, -K.sink, K.climb); q.pitch += (Math.atan2(vy, K.v) - q.pitch) * Math.min(1, dt * 3); q.x += Math.cos(q.h) * K.v * dt; q.z += Math.sin(q.h) * K.v * dt; q.y = Math.max(K.low ? .35 : 1.2, q.y + vy * dt); if (K.high) q.y = Math.max(q.y, Math.max(0, this.lake.height(q.x, q.z)) + 38);
    q.glide -= dt; if (q.glide < -K.flapFor) q.glide = K.glideFor * (.5 + this.r()); const f = q.glide < 0 || vy > .8 ? 1 : 0; q.flap += (f - q.flap) * Math.min(1, dt * 5); q.ph += dt * K.beat * (.25 + .75 * q.flap);
    if (K.dives) { q.dive -= dt; if (q.dive < 0 && this.shoal && this.shoal.on && hyp(q.x - this.shoal.x, q.z - this.shoal.z) < 26 && this.lake.sdf(q.x, q.z) < -6 && this.busy.every(b => hyp(b.p[0] - q.x, b.p[2] - q.z) > 7)) { q.down = 1; q.t = .7; } }
  }
  // a tern hangs for a moment, folds up, hits the water and comes out again with a fish or without
  plunge(q, dt) {
    if (q.down === 1) { q.flap = 1; q.ph += dt * 24; q.bank *= 1 - dt * 5; q.pitch += (.35 - q.pitch) * dt * 5; if (q.t < 0) { q.down = 2; q.vy = 0; } } else if (q.down === 2) { q.vy -= 9.8 * dt; q.y += q.vy * dt; q.flap *= 1 - dt * 6; q.fold = 1; q.pitch += (-1.35 - q.pitch) * Math.min(1, dt * 7); q.x += Math.cos(q.h) * 2.2 * dt; q.z += Math.sin(q.h) * 2.2 * dt; if (q.y < 0) { this.rise(q.x, q.z, 1.2); this.splashes.push([q.x, q.z, .8]); q.down = 3; q.t = .8; q.y = -.3; } } else { if (q.t < 0) { q.y += 2.4 * dt; q.fold = 0; q.flap = 1; q.ph += dt * 20; q.pitch += (.5 - q.pitch) * dt * 6; if (q.y > 2) { q.down = 0; q.dive = 7 + this.r() * 16; q.to = null; } } }
  }
  // ---------- fish ----------
  rise(x, z, s) { if (this.ripples.length > 7) this.ripples.shift(); this.ripples.push({ x, z, t: 0, s }); }
  bait() { for (let k = 0; k < 80; k++) { const x = -430 + this.r() * 560, z = -130 + this.r() * 330; if (this.lake.sdf(x, z) < -30 && this.clear(x, z, 25)) { this.shoal = { x, z, t: 70 + this.r() * 80, on: true, a: this.r() * 6.28 }; return; } } }
  fish(dt) {
    const e = this.eye, r = this.r, sp = this.wind.speed, here = (lo, hi) => { for (let k = 0; k < 12; k++) { const a = r() * 6.28, R = lo + (hi - lo) * Math.sqrt(r()), x = e[0] + Math.cos(a) * R, z = e[2] + Math.sin(a) * R; if (this.lake.sdf(x, z) < -3 && this.clear(x, z, 1.5) && this.busy.every(b => hyp(b.p[0] - x, b.p[2] - z) > 5)) return [x, z]; } return null; };
    if (this.shoal) { const s = this.shoal; s.t -= dt; s.x += Math.cos(s.a) * .35 * dt; s.z += Math.sin(s.a) * .35 * dt; if (s.t < 0 || this.lake.sdf(s.x, s.z) > -22) this.bait(); else if (s.on && hyp(s.x - e[0], s.z - e[2]) < 160 && r() < dt * 1.3) { const a = r() * 6.28, R = 7 * Math.sqrt(r()), x = s.x + Math.cos(a) * R, z = s.z + Math.sin(a) * R; if (r() < .35) this.leap(x, z, .75); else { this.rise(x, z, .7); if (r() < .4) this.splashes.push([x, z, .45]); } } }
    // rings on the water where a fish takes a fly: often on a calm lake, seldom when it blows
    this.nextRise -= dt; if (this.nextRise < 0) { this.nextRise = (1.2 + r() * 3.2) * (1 + Math.max(0, sp - 3) * .5) * (this.sea ? 4 : 1); const p = here(9, 55); if (p) this.rise(p[0], p[1], .45 + r() * .5); }
    this.nextJump -= dt; if (this.nextJump < 0) { this.nextJump = 14 + r() * 32; const p = here(9, 34); if (p) this.leap(p[0], p[1], 1); }
    for (let i = this.jumps.length; i--;) { const q = this.jumps[i]; q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < -.12 && q.vy < 0) { this.rise(q.x, q.z, 1.3 * q.k); this.splashes.push([q.x, q.z, q.k]); this.jumps.splice(i, 1); } }
  }
  leap(x, z, k) { const a = this.r() * 6.28, v = 1.1 + this.r() * .8; this.jumps.push({ x, z, y: -.1, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (2.9 + this.r() * .8) * Math.sqrt(k), k, a }); this.rise(x, z, .9 * k); this.splashes.push([x, z, .5 * k]); }
}
// v: swimming speed; gap: how far apart they keep; shy: start moving away; flush: fly off; air: flying speed; beat: wing beats, radians a second
export const BIRDS = {
  mallard: { v: .4, gap: .75, shy: 17, flush: 7.5, air: 13, beat: 34 }, goose: { v: .45, gap: 1.35, shy: 16, flush: 6.5, air: 14, beat: 24 }, gull: { v: .3, gap: 1.6, shy: 15, flush: 8, air: 10, beat: 17 },
  merganser: { v: .55, gap: 1.1, shy: 20, dives: 1 }, cormorant: { v: .45, gap: 3.0, shy: 18, dives: 1 }, heron: { v: 0, gap: 0, shy: 0, flush: 21, air: 8.5, beat: 13 },
};
// v: speed; lo and hi: heights; range: how far they roam; near: they stay round whoever is watching
export const AIR = {
  swallow: { v: 8.5, lo: .5, hi: 6, range: 48, shore: 5, near: 1, low: 1, turn: 2.6, climb: 3, sink: 3, beat: 42, flapFor: .8, glideFor: .5 },
  vulture: { v: 9, lo: 55, hi: 90, range: 330, high: 1, circle: 34, turn: .5, climb: .8, sink: .7, beat: 10, flapFor: 1.4, glideFor: 28 }, eagle: { v: 9.5, lo: 42, hi: 70, range: 240, high: 1, circle: 44, turn: .45, climb: 1, sink: .9, beat: 12, flapFor: 2.2, glideFor: 16 },
  gull: { v: 9, lo: 4, hi: 26, range: 110, shore: -30, near: 1, turn: .8, climb: 1.4, sink: 1.6, beat: 17, flapFor: 2.4, glideFor: 5 }, tern: { v: 7, lo: 5, hi: 9, range: 60, shore: 5, turn: 1.6, climb: 2, sink: 2, beat: 21, flapFor: 4, glideFor: .6, dives: 1 },
};
