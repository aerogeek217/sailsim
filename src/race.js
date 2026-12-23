// Racing: lays a windward-leeward course for the wind, sails the other boats, and keeps the rules and the score.
// The computer boats use the same physics as yours; they only decide where to steer and how to trim.
import { Boat, hull } from './boat.js'; import { polarAt, bestTrim, autoSheet, bestBoard } from './polar.js'; import { rng } from './wind.js';
const D = Math.PI / 180, wrap = a => ((a + 540) % 360 + 360) % 360 - 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, dir = a => [Math.sin(a * D), -Math.cos(a * D)], brg = (x, z) => Math.atan2(x, -z) / D;
export const FLEET = [
  { name: 'Loon', col1: 0xd12a1e, col2: 0xf4f1e6, css: '#ff5a48', pfd: 0x2c5fa8 }, { name: 'Pickerel', col1: 0xf08a12, col2: 0xffd83a, css: '#ffa52e', pfd: 0x2b2f36 }, { name: 'Heron', col1: 0x0f7f86, col2: 0xf2f4ee, css: '#35c9c4', pfd: 0xf0b323 }, { name: 'Dragonfly', col1: 0x6a2aa8, col2: 0xf48ac0, css: '#c58bff', pfd: 0xd8402a },
  { name: 'Osprey', col1: 0x202428, col2: 0xf2c414, css: '#ffe14d', pfd: 0x3a8f4a }, { name: 'Bullfrog', col1: 0x157a35, col2: 0xf3f3ea, css: '#5fd07a', pfd: 0xd8402a }, { name: 'Kingfisher', col1: 0x9fc9ee, col2: 0xf07a5a, css: '#a9d6ff', pfd: 0x24345e }];
export const SKILLS = {
  easy: { name: 'Relaxed', trim: 9, wob: 5, point: 6, react: .55, shifts: 0, late: [2.5, 6], down: 7 },
  club: { name: 'Club racer', trim: 4, wob: 2.5, point: 3, react: .3, shifts: .7, late: [1, 3.2], down: 4 },
  fast: { name: 'Expert', trim: 1, wob: 1, point: 1.2, react: .15, shifts: 1, late: [.7, 1.8], down: 1.5 } };
// ---------- the course ----------
// u points at the wind, r to the right of it. The start line sits near the downwind end with the yellow buoy a little below it.
export function layCourse(lake, wd, n, kn) {
  const u = dir(wd), r = dir(wd + 90), half = clamp(6 + n * 2.6, 12, 24), sd = (x, z) => lake.sdf(x, z); let best = null;
  for (let a = -200; a <= 200; a += 10) for (let s = -420; s <= 300; s += 10) {
    const qx = 22 + r[0] * a + u[0] * s, qz = 78 + r[1] * a + u[1] * s, at = (e, f) => sd(qx + r[0] * e + u[0] * f, qz + r[1] * e + u[1] * f); if (at(0, 0) > -22) continue;
    let bad = 0; for (const [e, f, m] of [[-half - 6, 4, 13], [half + 6, 4, 13], [-half - 4, -20, 13], [half + 4, -20, 13], [-half, -40, 11], [half, -40, 11], [half + 17, -12, 9], [0, -42, 14], [0, -26, 22]]) if (at(e, f) > -m) { bad = 1; break; } if (bad) continue;
    let L = 0, side = 60; for (let f = 10; f <= 270; f += 10) { const w = Math.min(28, 10 + .16 * f); if (at(0, f) > -14 || at(-w * .8, f) > -9 || at(w * .8, f) > -9) break; if (at(0, f) < -30) L = f; } if (L < 60) continue;
    for (let f = 20; f < L; f += 20) side = Math.min(side, -at(-30, f), -at(30, f)); const sc = Math.min(L, 240) + Math.max(-15, side) * .8 - Math.abs(a) * .04; if (!best || sc > best.sc) best = { sc, L, x: qx, z: qz };
  }
  if (!best) return null; const L = Math.min(best.L, clamp(80 + 19.4 * (kn || 4.6), 100, 220)), P = (e, f) => ({ x: best.x + r[0] * e + u[0] * f, z: best.z + r[1] * e + u[1] * f });
  return { wd, u, r, half, L, o: { x: best.x, z: best.z }, W: P(0, L), Lw: P(0, -26), pin: P(-half, 0), com: P(half, 0), at: P, loc(x, z) { const dx = x - best.x, dz = z - best.z; return [dx * r[0] + dz * r[1], dx * u[0] + dz * u[1]]; } };
}
// ---------- hull contact ----------
const RIM = []; for (let i = 0; i <= 9; i++) { const x = -2.09 + 4.16 * i / 9; for (const s of [-1, 1]) RIM.push([x, s * hull.beam(x)]); } RIM.push([2.08, 0]);
export class Race {
  // env: {lake, wind, waves, docks}; player: the user's boat; pol: polar table for a weight in kg
  constructor(env, player, pol, o = {}) {
    Object.assign(this, { env, player, pol, laps: o.laps || 1, skill: o.skill || 'club', count: o.count === undefined ? 60 : o.count }); this.rand = rng(o.seed || (Date.now() & 0xffff)); const n = clamp(o.boats || 4, 1, FLEET.length), R = this.rand;
    this.c = layCourse(env.lake, env.wind.dir, n + 1, env.wind.speed); this.ok = !!this.c; if (!this.ok) return; const c = this.c; this.marks = [c.W, c.Lw]; this.solid = [c.W, c.Lw, c.pin, c.com]; this.legs = []; for (let i = 0; i < this.laps; i++) { if (i) this.legs.push('L'); this.legs.push('W'); } this.legs.push('F');
    this.t = -this.count; this.phase = 'pre'; this.events = []; this.tk = 0; this.log = o.log; this.done = 0; const mk = (boat, o) => ({ boat, leg: 0, started: false, over: false, fin: 0, pen: 0, turned: [], hit: {}, wp: 0, wt: 0, side: -1, dist: 0, splits: [], rel: 0, ...o });
    this.me = mk(player, { name: 'You', css: '#ffffff', human: !o.auto, kg: player.crewKg }); this.all = [this.me]; if (o.auto) this.brain(this.me, 0, n);
    for (let i = 0; i < n; i++) { const f = FLEET[i], kg = 70 + R() * 16, b = new Boat({ wind: env.wind, waves: env.waves, lake: env.lake, docks: env.docks }, { crewKg: kg, lite: true }), q = mk(b, { ...f, kg }); this.brain(q, i + 1, n); this.all.push(q); }
    for (const q of this.all) { q.boat.env.blanket = (b, wa) => this.blanket(b, wa); q.boat.push = []; } this.place(); this.rank();
  }
  brain(q, i, n) { // personality
    const R = this.rand, s = SKILLS[this.skill], v = .75 + R() * .5; q.ai = { ...s, trim: s.trim * v, point: s.point * (.6 + R() * .8), late: s.late[0] + R() * (s.late[1] - s.late[0]), ph: R() * 100, bias: (R() - .5) * 2, think: R() * .3, tackAt: -99, slot: ((i + .5) / (n + 1) * 2 - 1) * .84 + (R() - .5) * .08 }; q.sheetT = 0; }
  place() { // the computer boats begin just below the line on starboard tack, spread along it; you wait further back with the sail let out
    const c = this.c; this.all.forEach((q, i) => { const a = q.ai, p = a ? c.at(a.slot * c.half - 14, -11 - (i % 2) * 6) : c.at(c.half * .72, -20), h = (c.wd + (a ? 72 : 300)) % 360, v = a ? .8 : .1, b = q.boat; b.home = [p.x, p.z, h]; b.place(p.x, p.z, h); b.v = [Math.sin(h * D) * v, 0, -Math.cos(h * D) * v]; b.sheet = b.sheetCmd = a ? 85 : 100; b.board = b.boardCmd = 1; b.tiller = b.tillerCmd = 0; b.righting = false; q.hs = h; q.side = a ? 1 : -1; }); }
  end() { for (const q of this.all) { q.boat.push = null; q.boat.env.blanket = null; } this.phase = 'off'; }
  say(kind, text, who) { this.events.push({ kind, text, who }); if (this.log) this.log(this.t, kind, text); }
  // ---------- dirty air ----------
  shadows() { for (const q of this.all) { const b = q.boat, w = b.tw; if (!w) { q.sh = null; continue; } const x = w[0] - b.v[0] * .6, z = w[1] - b.v[2] * .6, l = Math.hypot(x, z) || 1; q.sh = b.state === 'sail' ? [x / l, z / l, .40 * (.35 + .65 * Math.min(1, b.load * 2 + Math.abs(b.fill) * .5))] : null; } }
  shade(x, z, self) { let k = 1; for (const q of this.all) { if (q.boat === self || !q.sh) continue; const p = q.boat.p, dx = x - p[0], dz = z - p[2], al = dx * q.sh[0] + dz * q.sh[1]; if (al < .5 || al > 45) continue; const ac = dz * q.sh[0] - dx * q.sh[1], wd = 1.7 + .13 * al; k *= 1 - q.sh[2] * Math.exp(-al / 17) * Math.exp(-((ac / wd) ** 2)) * Math.min(1, al / 2); } return k; }
  blanket(b, wa) { const k = this.shade(b.p[0], b.p[2], b); if (k < .999) { wa[0] *= k; wa[1] *= k; wa[2] *= k; } }
  // ---------- rules ----------
  sideOf(q) { const w = q.boat.tw; if (!w) return q.side; const ta = wrap(q.boat.heading - w[3]); if (Math.abs(ta) > 8 && Math.abs(ta) < 172) q.side = Math.sign(ta); q.tacking = Math.abs(ta) < 33; return q.side; }   // +1 = port tack, -1 = starboard tack
  // who keeps clear when a and b meet: returns [boat that must keep clear, why]
  giveWay(a, b) {
    if (a.tacking !== b.tacking) return a.tacking ? [a, 'was tacking'] : [b, 'was tacking']; if (a.turning !== b.turning) return a.turning ? [a, 'was taking a penalty turn'] : [b, 'was taking a penalty turn'];
    const A = a.boat, B = b.boat, dx = B.p[0] - A.p[0], dz = B.p[2] - A.p[2]; const lg = this.legs[a.leg], mk = a.leg === b.leg && this.t > 0 && a.started && b.started ? lg === 'W' ? this.c.W : lg === 'L' ? this.c.Lw : null : null;
    if (mk && (lg === 'L' || a.side === b.side)) { const da = Math.hypot(mk.x - A.p[0], mk.z - A.p[2]), db = Math.hypot(mk.x - B.p[0], mk.z - B.p[2]); if (Math.min(da, db) < 12 && Math.abs(da - db) < 4) return da < db ? [b, 'was outside at the buoy'] : [a, 'was outside at the buoy']; }
    if (a.side !== b.side) return a.side > 0 ? [a, 'was on port tack'] : [b, 'was on port tack'];
    const f = A.heading * D, al = dx * Math.sin(f) - dz * Math.cos(f), g = B.heading * D, bl = -dx * Math.sin(g) + dz * Math.cos(g); if (al > 4 && bl < -3.4) return [a, 'was behind']; if (bl > 4 && al < -3.4) return [b, 'was behind'];
    const w = A.tw || [0, 1], up = -(dx * w[0] + dz * w[1]); return up > 0 ? [b, 'was the upwind boat'] : [a, 'was the upwind boat'];
  }
  cpa(p, vx, vz, o, T) { const dx = o.p[0] - p[0], dz = o.p[2] - p[2], rx = o.v[0] - vx, rz = o.v[2] - vz, rr = rx * rx + rz * rz, t = rr < 1e-3 ? 0 : clamp(-(dx * rx + dz * rz) / rr, 0, T); let d = Math.hypot(dx + rx * t, dz + rz * t); return [t < .6 ? d * .35 + .65 * Math.hypot(dx + rx * 4, dz + rz * 4) : d, t]; } // already side by side: what counts is whether the gap opens
  // a short warning for the user when another boat is on a converging course
  warn() {
    const a = this.me; if (a.fin || a.boat.state !== 'sail') return ''; if (this.t > 0 && a.over) return 'You started too early. Sail back below the line, then start again.'; if (this.t > 0 && a.pen) return 'Penalty: make one full turn, a tack and a jibe, away from the other boats.';
    let best = null, bt = 7; for (const b of this.all) { if (b === a || b.boat.state !== 'sail') continue; const [d, t] = this.cpa(a.boat.p, a.boat.v[0], a.boat.v[2], b.boat, 7), now = Math.hypot(b.boat.p[0] - a.boat.p[0], b.boat.p[2] - a.boat.p[2]); if (d < 3.6 && now < 26 && t < bt && (t > .3 || now < 4)) { bt = t; best = b; } } if (!best) return '';
    const [g, why] = this.giveWay(a, best), r = { 'was tacking': ['you’re still tacking', 'they’re still tacking'], 'was outside at the buoy': ['they’re inside you at the buoy', 'you’re inside at the buoy'], 'was on port tack': ['they’re on starboard tack', 'you’re on starboard tack'], 'was behind': ['they’re ahead of you', 'they’re coming up behind'], 'was the upwind boat': ['you’re the upwind boat', 'they’re the upwind boat'], 'was taking a penalty turn': ['you’re taking a penalty', 'they’re taking a penalty'] }[why]; return g === a ? `Keep clear of ${best.name}: ${r[0]}.` : `You have right of way over ${best.name}: ${r[1]}. Hold your course.`;
  }
  foul(q, text) { if (this.t < 0 || q.fin || q.pen || this.t < (q.free || -1)) return; q.pen = 1; q.penT = this.t; q.turned.length = 0; q.turning = false; this.say(q.human ? 'bad' : 'info', text, q); }
  contacts() {
    const A = this.all; for (const q of A) if (q.boat.push) q.boat.push.length = 0; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j], p = a.boat.p, o = b.boat.p, dx = o[0] - p[0], dz = o[2] - p[2]; if (dx * dx + dz * dz > 19) continue; let hit = 0; const rel = Math.hypot(a.boat.v[0] - b.boat.v[0], a.boat.v[2] - b.boat.v[2]);
      for (const [m, s] of [[a, b], [b, a]]) { const h = m.boat.heading * D, k = s.boat.heading * D, ch = Math.sin(h), sh = Math.cos(h), ck = Math.sin(k), sk = Math.cos(k); for (const [x, z] of RIM) { const X = m.boat.p[0] + ch * x + sh * z, Z = m.boat.p[2] - sh * x + ch * z, ex = X - s.boat.p[0], ez = Z - s.boat.p[2], lx = ex * ck - ez * sk, lz = ex * sk + ez * ck; if (lx < -2.09 || lx > 2.08) continue; const w = hull.beam(lx) + .03, d = w - Math.abs(lz); if (d <= 0) continue; const de = 2.12 - Math.abs(lx); let nx, nz, dd; if (de < d) { dd = de; nx = Math.sign(lx) * ck; nz = -Math.sign(lx) * sk; } else { dd = d; nx = Math.sign(lz) * sk; nz = Math.sign(lz) * ck; } const vn = (m.boat.v[0] - s.boat.v[0]) * nx + (m.boat.v[2] - s.boat.v[2]) * nz, f = clamp(dd * 4200 - vn * 150, 0, 900); m.boat.push.push([nx * f, nz * f, X, Z]); s.boat.push.push([-nx * f, -nz * f, X, Z]); hit = 1; } }
      if (hit) { const key = b.name, last = a.hit[key] || -99; a.hit[key] = this.t; if (this.t - last > 6) { this.bumps = (this.bumps || 0) + 1; if (this.log) this.log(this.t, 'bump', `${a.name}/${b.name} ${rel.toFixed(1)} m/s ${(a.pos || []).map(v => v.toFixed(0))} ${this.t < 0 ? 'before the start' : a.fin || b.fin ? 'after finishing' : a.turning || b.turning ? 'in a penalty' : Math.min(...this.marks.map(m => Math.hypot(m.x - p[0], m.z - p[2]))) < 14 ? 'at a buoy' : this.t < 25 ? 'at the start' : a.leg !== b.leg ? 'meeting head on' : 'same leg'}`); for (const q of [a, b]) q.boat.bump = Math.max(q.boat.bump || 0, rel); const [g, why] = this.giveWay(a, b); if (this.t > 0 && rel > .3) { const k = g === a ? b : a; this.foul(g, g.human ? `You touched ${k.name} and ${why.replace('was', 'were')}. Take a penalty turn.` : `${g.name} touched ${k.human ? 'you' : k.name} and owes a penalty turn`); } } }
    }
    for (const q of A) for (const m of this.solid) { const b = q.boat, ex = m.x - b.p[0], ez = m.z - b.p[2]; if (ex * ex + ez * ez > 9) continue; const h = b.heading * D, c = Math.sin(h), s = Math.cos(h), lx = ex * c - ez * s, lz = ex * s + ez * c, cx = clamp(lx, -2.09, 2.07), cz = clamp(lz, -hull.beam(cx), hull.beam(cx)), gx = cx - lx, gz = cz - lz, d = Math.hypot(gx, gz); const pen = .46 - d; if (pen <= 0) continue; const nx = d > .01 ? gx / d : 0, nz = d > .01 ? gz / d : -Math.sign(lz || 1), wx = nx * c + nz * s, wz = -nx * s + nz * c, vn = b.v[0] * wx + b.v[2] * wz, f = clamp(pen * 3000 - vn * 220, 0, 900); b.push.push([wx * f, wz * f, b.p[0] + cx * c + cz * s, b.p[2] - cx * s + cz * c]); b.bump = Math.max(b.bump || 0, Math.abs(vn)); if (this.marks.includes(m)) this.foul(q, q.human ? 'You touched the buoy. Take a penalty turn.' : `${q.name} touched the buoy and owes a penalty turn`); }
  }
  // ---------- keeping score ----------
  officiate(dt) {
    const c = this.c; for (const q of this.all) {
      const b = q.boat, h = dir(b.heading), bow = c.loc(b.p[0] + h[0] * 2.08, b.p[2] + h[1] * 2.08), pos = c.loc(b.p[0], b.p[2]), pb = q.bow || bow, pp = q.pos || pos; q.bow = bow; q.pos = pos; if (Math.abs(pos[1] - pp[1]) + Math.abs(pos[0] - pp[0]) > 3) continue;
      if (q.pen && this.t > 0) { const hd = b.heading; if (q.lh !== undefined) { q.turned.push([this.t, wrap(hd - q.lh)]); } q.lh = hd; while (q.turned.length && this.t - q.turned[0][0] > 60) q.turned.shift(); let s = 0; for (const e of q.turned) s += e[1]; q.spun = s; if (Math.abs(s) > 325) { q.pen = 0; q.lh = undefined; q.turned.length = 0; q.turning = false; q.free = this.t + 8; this.say(q.human ? 'good' : 'info', q.human ? 'Penalty done. Carry on.' : `${q.name} has taken the penalty`, q); } } else q.lh = undefined;
      if (this.t < 0 || q.fin) continue; const inL = Math.abs(bow[0]) < c.half + .4;
      if (!q.started) { const back = dir(b.heading + 180), st = c.loc(b.p[0] + back[0] * 2.08, b.p[2] + back[1] * 2.08); if (q.over) { if (Math.max(bow[1], st[1]) < -.05) { q.over = false; if (q.human) this.say('good', 'You’re clear. Start again.', q); } continue; } if (pb[1] < 0 && bow[1] >= 0 && inL) { q.started = true; q.t0 = this.t; if (q.human) this.say('good', this.t < 1.5 ? 'Great start' : `You started ${this.t.toFixed(0)} seconds after the horn`, q); } continue; }
      const lg = this.legs[q.leg]; if (lg === 'W' || lg === 'L') { // cross the line running out from the buoy, going anticlockwise, so the buoy stays on your left
        const m = lg === 'W' ? c.L : -26, sg = lg === 'W' ? 1 : -1, x0 = pp[0] * sg, x1 = pos[0] * sg; if ((pos[1] - m) * sg > 0 && Math.abs(pos[1] - m) < 90) { if (x0 > 0 && x1 <= 0) { q.leg++; if (q.ai && !q.rnd) { q.rnd = lg; q.wp = 1; q.rl = q.leg - 1; } q.splits.push(this.t); q.wrong = 0; if (q.human) this.say('mark', lg === 'W' ? 'Orange buoy rounded' : 'Yellow buoy rounded', q); } else if (x0 < 0 && x1 >= 0 && q.human) { this.say('bad', 'Wrong way round. Keep the buoy on your left.', q); } } }
      else if (lg === 'F' && pb[1] > 0 && bow[1] <= 0 && inL) { q.fin = this.t + (q.pen ? 30 : 0); q.late = q.pen ? 1 : 0; q.pen = 0; this.done++; this.say('finish', q.human ? 'Finished' : `${q.name} finishes`, q); }
    }
    this.rank();
  }
  rank() {
    const c = this.c; for (const q of this.all) { const [e, f] = q.pos || [0, 0], lg = this.legs[q.leg], m = lg === 'W' ? c.L : lg === 'L' ? -26 : 0; q.dist = q.fin ? 0 : !q.started ? (lg ? c.L : 0) + 40 + Math.max(0, -f) : Math.abs(m - f) * .85 + Math.hypot(e, m - f) * .15; }
    this.order = this.all.slice().sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.leg - a.leg || a.dist - b.dist)); this.order.forEach((q, i) => q.place = i + 1);
  }
  // ---------- computer sailors ----------
  // seconds to reach a point: straight if it can be sailed directly, zigzagging if it can't
  cost(dx, dz, wd, P, a) { const d = Math.hypot(dx, dz); if (d < .01) return 0; const t = Math.abs(wrap(brg(dx, dz) - wd)), up = P.upA + P.upLee + a.point, dn = P.dnA; let v; if (t < up) v = P.upV * .97 / Math.max(.05, Math.cos(t * D)); else if (t > dn) v = P.dnV / Math.max(.05, -Math.cos(t * D)); else v = P.speed(t); return d / Math.max(.15, v); }
  goal(q) { // where this boat is trying to get to: [x, z, how close counts]
    const c = this.c, a = q.ai, p = q.pos || c.loc(q.boat.p[0], q.boat.p[2]), pt = (e, f, r) => { const g = c.at(e, f); return [g.x, g.z, r]; };
    if (q.fin) { const s = q.place % 2 ? 1 : -1; return pt(s * (c.half + 9 + 5 * (q.place >> 1)), -9 - 6 * (q.place % 3), 7); }
    if (!q.started) { const x = p[0] + Math.min(0, p[1]) * 1.12; if (q.over || p[1] > -1.5) return pt(clamp(p[0], -c.half + 5, c.half - 5), -13, 4); return x > -c.half + 5 ? pt(Math.min(x - 2, c.half - 4), 3, 3) : pt(clamp(p[0] - p[1] * 1.12 + 2, -c.half + 5, c.half - 4), 3, 3); }
    // leave each buoy on the left: arrive to one side of it, pass beyond, come down the other side. x and y are measured from the buoy, y pointing away from the course.
    const lg = q.rnd || this.legs[q.leg]; if (lg === 'F') return p[1] < 0 ? pt(clamp(p[0], -c.half * .5, c.half * .5), 12, 4) : pt(clamp(p[0], -c.half * .55, c.half * .55), -3, 2);
    const sg = lg === 'W' ? 1 : -1, m = lg === 'W' ? c.L : -26, w = [[5.2, 1.4], [-.8, 5.6], [-5.6, -1.5]][q.wp]; return pt(w[0] * sg, m + w[1] * sg, 3);
  }
  roundup(q) { // how far round the buoy this boat has got
    const c = this.c, p = q.pos, lg = q.rnd || this.legs[q.leg]; if (!p || !q.started || q.fin || lg === 'F') { q.wp = 0; return; } const sg = lg === 'W' ? 1 : -1, x = p[0] * sg, y = (p[1] - (lg === 'W' ? c.L : -26)) * sg, d = Math.hypot(x, y), th = Math.atan2(x, y) / D, near = Math.hypot(q.g[0] - q.boat.p[0], q.g[1] - q.boat.p[2]) < q.g[2];
    if (q.wp === 0) { if (near || (d < 13 && th < 74 && th > 0)) { q.wp = 1; q.rnd = lg; } } else if (q.wp === 1) { if (q.leg > q.rl) { if (near || th < 14) q.wp = 2; } else if (d > 22) { q.wp = 0; q.rnd = null; } } else if (near || (x < 0 && y < .5) || d > 16) { q.wp = 0; q.rnd = null; }
    if (!q.rnd) q.rl = q.leg;
  }
  // Before the start: reach along below the line, turn onto starboard tack, wait with the sail let out, then go in time for the gun. After the finish: just wait.
  hold(q, wd, P) {
    const b = q.boat, a = q.ai, T = this.t, l = q.bow || [0, -14], pre = !q.fin, up = P.upA + a.point + 1, D0 = Math.max(0, -l[1]) / Math.cos((up + P.upLee) * D), ws = clamp(this.env.wind.speed, 2, 9), need = .8 + 12 / ws + D0 / Math.max(.6, P.upU * .9) - Math.min(b.fwdSpeed, 1.5) * 1.2, eT = a.slot * this.c.half * .92 + 8 + 2 * ws, tF = -31 + (a.ph % 5); let an = 62, ease = 1, sd = -1;
    if (pre && !q.flip && !(T < tF && l[0] < eT + 3)) q.flip = true;
    if (pre && !q.flip) { sd = 1; an = l[1] > -9 ? 100 : l[1] < -20 ? 62 : 80; ease = clamp((b.fwdSpeed - clamp((eT - l[0]) / Math.max(2, tF - T), .35, 1.6)) * 1.5, 0, .9); }
    else if (pre && q.side > 0) { an = 56; ease = 0; }
    else {
      if (pre && -T + a.late * .7 <= need) q.go = true;
      if (pre && q.go) { an = b.fwdSpeed < .9 ? up + 9 : up; ease = T < -.4 && l[1] > -1.2 - b.fwdSpeed * Math.max(0, -T - .8) * .5 ? .9 : 0; }
      else { const want = pre ? -7.5 - (q.name.length % 3) * 2 : -99, low = l[1] < want - 2; an = low ? 56 : 64; ease = low ? .5 : 1; if (b.fwdSpeed < .15) ease = Math.min(ease, .6); }
    }
    let best = null, bs = 1e9; for (const x of [an, an + 9, an + 20, an + 34, an + 50, an - 10, an - 24]) { if (x < up - 2) continue; const h = wd + sd * x, v = Math.max(.4, q.go && pre ? P.speed(x) * .8 : b.fwdSpeed), g = dir(h + sd * 4), vx = g[0] * v, vz = g[1] * v; let sc = Math.abs(x - an) * .25; for (const o of this.all) { if (o === q) continue; const [dm, tm] = this.cpa(b.p, vx, vz, o.boat, o.human ? 11 : 8), R = o.human ? 5 : 3.6; if (dm < R) sc += 32 * (1 - dm / (R + .2)) * (1 - tm / 14); } for (const m of this.solid) { const [dm] = this.cpa(b.p, vx, vz, { p: [m.x, 0, m.z], v: [0, 0, 0] }, 7); if (dm < 1.8) sc += 14; } if (sc < bs) { bs = sc; best = [h, x]; } }
    q.hs = best[0]; q.an = best[1]; q.want = sd; q.man = null; b.boardCmd = 1; this.dodge(q, wd, up, T); q.ease = Math.max(q.ease, ease);
  }
  think(q, dt) {
    const b = q.boat, a = q.ai, w = b.tw || [0, 1, 1, this.c.wd], P = q.P = polarAt(this.pol(q.kg), Math.max(1, w[2])), e = Math.min(1, dt / 1.2), T = this.t; q.wd = q.wd === undefined ? w[3] : q.wd + wrap(w[3] - q.wd) * e; q.wm = q.wm === undefined ? this.c.wd : q.wm + wrap(w[3] - q.wm) * Math.min(1, dt / 45); const wd = q.wm + wrap(q.wd - q.wm) * (.4 + .6 * a.shifts);
    if (b.shoreDist > 13 && ((!q.started && !q.over && T < 5 && (T < -8 || q.side < 0) && (q.pos || [0, -9])[1] < 1) || (q.fin && T - q.fin > 6 && (q.idle || Math.hypot(q.g[0] - b.p[0], q.g[1] - b.p[2]) < 9 || T - q.fin > 45)))) { if (q.fin) q.idle = 1; return this.hold(q, wd, P); }
    if (q.g) this.roundup(q); const g = this.goal(q), dx = g[0] - b.p[0], dz = g[1] - b.p[2], dG = Math.hypot(dx, dz); q.g = g;
    if (q.pen && T > 0 && !q.turning) { // take the penalty once there's room
      let room = 99; for (const o of this.all) if (o !== q) room = Math.min(room, Math.hypot(o.boat.p[0] - b.p[0], o.boat.p[2] - b.p[2]), this.cpa(b.p, b.v[0] * .3, b.v[2] * .3, o.boat, 14)[0] * 1.3); for (const m of this.marks) room = Math.min(room, Math.hypot(m.x - b.p[0], m.z - b.p[2])); if ((room > 9 && b.shoreDist > 22 && b.fwdSpeed > .8) || T - q.penT > 60) { q.turning = true; q.tdir = Math.sign(wrap(b.heading - wd)) || 1; q.tT = T; } }
    if (q.turning && (T - q.tT > 64 || b.state !== 'sail')) { q.turning = false; q.pen = 0; q.free = T + 8; }
    const cur = Math.sign(wrap(b.heading - wd)) || q.side, tn = wrap(b.heading - wd); if (q.man) { const m = q.man; if ((cur === m.to && Math.abs(tn) > (m.tack ? 32 : 0) && Math.abs(tn) < (m.tack ? 180 : 168)) || T - m.t > (m.tack ? 11 : 9)) q.man = null; } const man = q.man, up = P.upA + a.point, tl = .5 + 1.5 * a.react, near = Math.min(1, dG / 25), H = 24 * near + 3; let best = null, bs = 1e9; const j0 = this.cost(dx, dz, q.wm, P, a), quiet = T - a.tackAt < 9;
    const A = [up, up + 5, up + 12, up + 22, 78, 92, 106, 120, 134, Math.min(148, P.dnA - 8), P.dnA + a.down * .3, 172];
    for (const s of [-1, 1]) for (const an of A) {
      const quit = man && (s !== man.to || (man.tack ? an > 80 : an < 90)); if (quit && (cur === man.to || s === man.to || Math.abs(tn) < 24)) continue;
      const h = wd + s * an, v = P.speed(an) * (an < up + 1 ? .97 : 1), cg = dir(h + s * P.upLee * clamp((95 - an) / 45, 0, 1)), vx = cg[0] * v, vz = cg[1] * v, tau = clamp(dG / Math.max(.4, v) * .6, .8, 2.5); let sc = (tau - (j0 - this.cost(dx - vx * tau, dz - vz * tau, q.wm, P, a))) / tau * H; if (quit) sc += 13; const ve = v > .1 ? clamp(.5 + .5 * b.fwdSpeed / v, .5, 1.1) : 1, ux = vx * ve, uz = vz * ve;
      const turn = Math.abs(wrap(h - b.heading)); if (s !== cur) { sc += an < 90 && Math.abs(wrap(b.heading - wd)) < 100 ? (quiet ? 16 : 5.5) + 11 * clamp(.75 - b.fwdSpeed / Math.max(.5, P.upU || 1), 0, .6) : 2.5; } else sc += turn * .008;
      if (q.hs !== undefined) sc += Math.min(20, Math.abs(wrap(h - q.hs))) * .012;                       // don't dither
      const tt = turn / clamp(20 * b.fwdSpeed, 14, 50) + (s !== cur ? .8 : 0), hx = dir(b.heading), t0 = Math.min(tt * .55, 2), k0 = t0 * b.fwdSpeed, px = b.p[0] + hx[0] * k0, pz = b.p[2] + hx[1] * k0;
      for (const t of [1.5, 3.5, 6, 9, 13]) { const S = this.env.lake.sdf(px + vx * t, pz + vz * t); if (S > -10) { sc += (S > -5 ? 60 : 26) * (1 - t / 15); break; } }
      const mine = { boat: { p: b.p, v: [vx, 0, vz], heading: h, tw: b.tw }, side: s, tacking: s !== cur && turn > 30, turning: false, leg: q.leg, started: q.started, name: q.name };
      for (const o of this.all) { if (o === q) continue; const B = o.boat, ex = B.p[0] - b.p[0], ez = B.p[2] - b.p[2], r2 = ex * ex + ez * ez; if (r2 > 1600) continue; const [dm, tm] = this.cpa([px, 0, pz], ux, uz, { p: [B.p[0] + B.v[0] * t0, 0, B.p[2] + B.v[2] * t0], v: B.v }, 10), R = 5.4; if (dm < R) { const must = B.state !== 'sail' || this.giveWay(mine, o)[0] === mine, dg = (1 - dm / R) * (1 - tm / 12) + .15; if (must) sc += 46 * dg * (o.human ? 1.25 : 1); else if (tm < 3) sc += 34 * dg; }
        if (q.started && o.sh && !q.fin) { const X = px + vx * 3, Z = pz + vz * 3; const al = (X - B.p[0] - B.v[0] * 3) * o.sh[0] + (Z - B.p[2] - B.v[2] * 3) * o.sh[1]; if (al > 1 && al < 26) { const ac = Math.abs((Z - B.p[2] - B.v[2] * 3) * o.sh[0] - (X - B.p[0] - B.v[0] * 3) * o.sh[1]); if (ac < 2.5 + .12 * al) sc += 3.2 * a.shifts * (1 - al / 30); } } }
      for (const m of this.solid) { const [dm, tm] = this.cpa([px, 0, pz], vx, vz, { p: [m.x, 0, m.z], v: [0, 0, 0] }, 6); if (dm < 2.5) sc += 34 * (1 - dm / 2.7) * (1 - tm / 8); }
      sc += (a.bias * s > 0 ? .5 : 0) * (dG > 60 ? 1 : 0); if (sc < bs) { bs = sc; best = [h, s, an]; }
    }
    if (man && best[1] !== man.to) q.man = null;
    if (best[1] !== cur && !q.man) { const tack = Math.abs(tn) + best[2] < 180; q.man = { to: best[1], tack, t: T, turn: tack ? -cur : cur }; if (tack) a.tackAt = T; } q.hs = best[0]; q.an = best[2]; q.want = best[1];
    this.dodge(q, wd, up, T);
    if (q.man && q.man.tack && T - q.man.t > 12 && b.fwdSpeed < .6 && q.an > 75) Object.assign(q.man, { tack: false, turn: cur, t: T }); // she won't go through the wind: bear away and go round the other way
    b.boardCmd = T > 0 && a.shifts > .5 && !(q.man && q.man.tack) && Math.abs(tn) > 62 ? Math.max(.3, bestBoard(Math.min(q.an, Math.abs(tn)))) : 1; // board down before turning up toward the wind, or she can't get through it
  }
  // last resort: about to hit someone, so let the sail out and steer for the widest gap
  dodge(q, wd, up, T) {
    const b = q.boat; q.ease = 0; let worst = null, wt = 4.2; for (const o of this.all) { if (o === q) continue; const [d, t] = this.cpa(b.p, b.v[0], b.v[2], o.boat, 4.2), now = Math.hypot(o.boat.p[0] - b.p[0], o.boat.p[2] - b.p[2]); if (d < 2.5 && t < wt && (t > .15 || now < 3)) { wt = t; worst = o; } } if (!worst) return;
    const must = worst.boat.state !== 'sail' || this.giveWay(q, worst)[0] === q; if (!must && wt > 2) return; let bs = -1e9, bh = q.hs; const sp = Math.max(.5, b.fwdSpeed);
    for (const k of [-60, -38, -20, 0, 20, 38, 60]) { const h = b.heading + k, ta = Math.abs(wrap(h - wd)); if (ta < up - 6 && !q.man) continue; const g = dir(b.heading + k * .7); let m = 9; for (const o of this.all) if (o !== q) { const [d] = this.cpa(b.p, g[0] * sp, g[1] * sp, o.boat, 4); m = Math.min(m, d); } for (const o of this.solid) m = Math.min(m, this.cpa(b.p, g[0] * sp, g[1] * sp, { p: [o.x, 0, o.z], v: [0, 0, 0] }, 4)[0] + 1); const sc = Math.min(m, 4) - Math.abs(k) * .008 - Math.abs(wrap(h - q.hs)) * .003; if (sc > bs) { bs = sc; bh = h; } }
    q.hs = bh; if (must && b.fwdSpeed > .5 && bs < 3.2) q.ease = .85;
  }
  drive(q, dt) { // hands on the tiller and sheet
    const b = q.boat, a = q.ai; if (b.state !== 'sail') { b.sheetCmd = 100; b.tillerCmd = 0; b.boardCmd = 1; b.righting = b.tState > 2.5; return; } b.righting = false;
    a.think -= dt; if (a.think <= 0) { a.think += .12 + a.react * .5; this.think(q, .12 + a.react * .5); } q.sheetT -= dt;
    if (q.sheetT <= 0) { q.sheetT = .12 + a.react * .4; const t = bestTrim(b); if (t) { autoSheet(b, t); const er = a.trim * .45 * (1 + Math.sin(this.t * .23 + a.ph)) + a.trim * .2; if (b.sheetCmd > 8) b.sheetCmd = clamp(b.sheetCmd + er * (Math.sin(this.t * .11 + a.ph * 3) > -.2 ? 1 : -.6) * (b.sheetCmd < 60 ? 1 : .4), 5, 100); if (q.off) b.sheetCmd = Math.min(98, b.sheetCmd + q.off); if (q.ease) b.sheetCmd += (98 - b.sheetCmd) * q.ease; } }
    if (q.turning) { // spin: sheet in to round up, ease to bear away, and don't use so much rudder that it becomes a brake
      const ta = wrap(b.heading - q.wd), up = ta * q.tdir < 0, k = Math.abs(ta); b.sheetCmd = up ? k > 100 ? 60 : k > 28 ? 14 : 35 : k < 60 ? b.fwdSpeed < 1 ? 24 : 55 : k < 150 ? 85 : 60; b.boardCmd = 1; const bk = b.fwdSpeed < -.1 ? -1 : 1; b.tillerCmd = -q.tdir * bk * (up && k < 75 ? .58 : .72); return; }
    const hs = q.hs + a.wob * Math.sin(this.t * .7 + a.ph), e = wrap(hs - b.heading), back = b.fwdSpeed < -.12 ? -1 : 1; let e2 = e; if (q.man && Math.sign(e) !== q.man.turn && Math.abs(e) > 50) e2 = e + 360 * q.man.turn;
    const nt = wrap(b.heading - q.wd); q.off = Math.abs(nt) > 36 && Math.abs(nt) < 165 && e2 * nt > 0 ? clamp((Math.abs(e2) - 12) * .9, 0, 32) * clamp((b.fwdSpeed - .7) / .5, 0, 1) : 0; // a boat won't bear away with the sail pulled in
    b.tillerCmd = clamp(-(e2 * .034 + b.w[1] * 57.3 * .021) * back, -.85, .85);
  }
  // one physics tick for everyone but the player
  step(dt) {
    if (this.phase === 'off') return; const was = this.t; this.t += dt; if (was < 0 && this.t >= 0) { this.phase = 'race'; this.say('gun', 'Go!'); for (const q of this.all) { q.over = !!q.bow && Math.max(q.bow[1], q.pos[1]) > 0 && q.bow[1] < 60; q.started = false; if (q.over) this.say(q.human ? 'bad' : 'info', q.human ? 'You started too early' : `${q.name} was over early`, q); } } else if (this.t < 0) for (const s of [50, 40, 30, 20, 10, 5, 4, 3, 2, 1]) if (was < -s && this.t >= -s) this.say('count', String(s), null);
    this.shadows(); for (const q of this.all) this.sideOf(q); this.contacts(); for (const q of this.all) { if (q.ai) this.drive(q, dt); if (q !== this.me) q.boat.step(dt); } if (this.tk++ % 6 === 0) this.officiate(dt * 6);
  }
}
