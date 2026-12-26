// Racing: sails the other boats round the course (src/course.js), and keeps the rules and the score.
// The computer boats use the same physics as yours; they only decide where to steer and how to trim.
import { Boat, hull, KIND, DIM, onBoat } from './boat.js'; import { polarAt, bestTrim, autoSheet, bestBoard } from './polar.js'; import { rng } from './wind.js'; import { plan, windCourse, afloat } from './course.js';
const D = Math.PI / 180, wrap = a => ((a + 540) % 360 + 360) % 360 - 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, dir = a => [Math.sin(a * D), -Math.cos(a * D)], brg = (x, z) => Math.atan2(x, -z) / D;
export const FLEET = [
  { name: 'Loon', col1: 0xd12a1e, col2: 0xf4f1e6, css: '#ff5a48', pfd: 0x2c5fa8 }, { name: 'Pickerel', col1: 0xf08a12, col2: 0xffd83a, css: '#ffa52e', pfd: 0x2b2f36 }, { name: 'Heron', col1: 0x0f7f86, col2: 0xf2f4ee, css: '#35c9c4', pfd: 0xf0b323 }, { name: 'Dragonfly', col1: 0x6a2aa8, col2: 0xf48ac0, css: '#c58bff', pfd: 0xd8402a },
  { name: 'Osprey', col1: 0x202428, col2: 0xf2c414, css: '#ffe14d', pfd: 0x3a8f4a }, { name: 'Bullfrog', col1: 0x157a35, col2: 0xf3f3ea, css: '#5fd07a', pfd: 0xd8402a }, { name: 'Kingfisher', col1: 0x9fc9ee, col2: 0xf07a5a, css: '#a9d6ff', pfd: 0x24345e }];
export const SKILLS = {
  easy: { name: 'Relaxed', trim: 9, wob: 5, point: 6, react: .55, shifts: 0, late: [2.5, 6], down: 7 },
  club: { name: 'Club racer', trim: 4, wob: 2.5, point: 3, react: .3, shifts: .7, late: [1, 3.2], down: 4 },
  fast: { name: 'Expert', trim: 1, wob: 1, point: 1.2, react: .15, shifts: 1, late: [.7, 1.8], down: 1.5 } };
// ---------- hull contact ----------
const RIM = []; let E0, E1, E2; onBoat(k => { [E0, E1, E2] = k.ends; RIM.length = 0; for (let i = 0; i <= 9; i++) { const x = E0 + (E2 - E0) * i / 9; for (const s of [-1, 1]) RIM.push([x, s * hull.beam(x)]); } RIM.push([E1, 0]); });
export class Race {
  // env: {lake, wind, waves, docks}; player: the user's boat; pol: polar table for a weight in kg; o.course: the course to sail, or nothing for one fitted to the wind
  constructor(env, player, pol, o = {}) {
    Object.assign(this, { env, player, pol, laps: o.laps || 1, skill: o.skill || 'club', count: o.count === undefined ? 60 : o.count }); this.rand = rng(o.seed || (Date.now() & 0xffff)); const n = clamp(o.boats || 4, 1, FLEET.length), R = this.rand;
    const spec = o.course || windCourse(env.lake, env.wind.dir, n + 1, env.wind.speed); this.ok = !!spec; if (!this.ok) return; const c = this.c = plan(env.lake, spec, env.wind.dir, this.laps); this.marks = c.marks; this.solid = c.solid; this.legs = c.legs; this.s0 = c.sa > 9 && c.sa < 165 ? 1 : -1;   /* s0: the tack that carries the boats over the line (starboard if either would do) */
    this.t = -this.count; this.phase = 'pre'; this.events = []; this.tk = 0; this.log = o.log; this.done = 0; const mk = (boat, o) => ({ boat, leg: 0, started: false, over: false, fin: 0, pen: 0, turned: [], hit: {}, wp: 0, wt: 0, side: -1, dist: 0, splits: [], rel: 0, ...o });
    this.me = mk(player, { name: 'You', css: '#ffffff', human: !o.auto, kg: player.crewKg }); this.all = [this.me]; if (o.auto) this.brain(this.me, 0, n);
    for (let i = 0; i < n; i++) { const f = FLEET[i], kg = 70 + R() * 16, b = new Boat({ wind: env.wind, waves: env.waves, lake: env.lake, docks: env.docks }, { crewKg: kg, lite: true }), q = mk(b, { ...f, kg }); this.brain(q, i + 1, n); this.all.push(q); }
    for (const q of this.all) { q.boat.env.blanket = (b, wa) => this.blanket(b, wa); q.boat.push = []; } this.place(); this.rank();
  }
  brain(q, i, n) { // personality
    const R = this.rand, s = SKILLS[this.skill], v = .75 + R() * .5; q.ai = { ...s, trim: s.trim * v, point: s.point * (.6 + R() * .8), late: s.late[0] + R() * (s.late[1] - s.late[0]), ph: R() * 100, bias: (R() - .5) * 2, think: R() * .3, tackAt: -99, slot: ((i + .5) / (n + 1) * 2 - 1) * .84 + (R() - .5) * .08 }; q.sheetT = 0; }
  // where each computer boat waits for the start: spread along the line, in two rows a little way behind. A boat with her sail let out still creeps forward, so she begins farther back.
  // where on the line she'll cross from a spot p, sailing as close to the wind as she must
  cross(q, p, up = 48) { const c = this.c, dl = this.s0 * (up + 4) - c.sa, h = c.half - 3.5; return clamp(dl * this.s0 > 0 && Math.abs(dl) < 75 ? p[0] - Math.min(0, p[1]) * Math.tan(dl * D) : p[0] * .5 + q.ai.slot * c.half * .45, -h, h); }
  berth(q) { const c = this.c, a = q.ai, k = this.all.indexOf(q), h = dir(c.wd + this.s0 * 88), T = .24 * clamp(-this.t - 13, 0, 50), f = 10 + this.env.wind.speed * .7 + (k % 2) * 6.5, dl = this.s0 * 52 - c.sa, p = c.at(a.slot * c.half * .8 - (dl * this.s0 > 0 && Math.abs(dl) < 75 ? f * Math.tan(dl * D) + this.s0 * 5 : 0), -f); return afloat(this.env.lake, p.x - h[0] * T, p.z - h[1] * T, 9); }
  place() { // the computer boats begin below the line; you wait further back with the sail let out
    const c = this.c; this.all.forEach(q => { const a = q.ai, p0 = a ? this.berth(q) : c.at(c.half * .72, -20), p = afloat(this.env.lake, p0.x, p0.z, 8), h = (c.wd + (this.s0 * (a ? 62 : 60)) + 360) % 360, v = a ? .3 : .1, b = q.boat; b.home = [p.x, p.z, h]; b.place(p.x, p.z, h); b.v = [Math.sin(h * D) * v, 0, -Math.cos(h * D) * v]; b.sheet = b.sheetCmd = 100; b.board = b.boardCmd = 1; b.tiller = b.tillerCmd = 0; b.righting = false; q.hs = h; q.side = this.s0; }); }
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
    const A = a.boat, B = b.boat, dx = B.p[0] - A.p[0], dz = B.p[2] - A.p[2]; const lg = this.legs[a.leg], mk = a.leg === b.leg && this.t > 0 && a.started && b.started && lg && !lg.fin ? lg : null;
    if (mk && (a.side === b.side || Math.abs(wrap(lg.brg - this.c.wd)) > 50)) { const da = Math.hypot(mk.x - A.p[0], mk.z - A.p[2]), db = Math.hypot(mk.x - B.p[0], mk.z - B.p[2]); if (Math.min(da, db) < 12 && Math.abs(da - db) < 4) return da < db ? [b, 'was outside at the buoy'] : [a, 'was outside at the buoy']; }
    if (a.side !== b.side) return a.side > 0 ? [a, 'was on port tack'] : [b, 'was on port tack'];
    const f = A.heading * D, al = dx * Math.sin(f) - dz * Math.cos(f), g = B.heading * D, bl = -dx * Math.sin(g) + dz * Math.cos(g); if (al > 4 && bl < -3.4) return [a, 'was behind']; if (bl > 4 && al < -3.4) return [b, 'was behind'];
    const w = A.tw || [0, 1], up = -(dx * w[0] + dz * w[1]); return up > 0 ? [b, 'was the upwind boat'] : [a, 'was the upwind boat'];
  }
  cpa(p, vx, vz, o, T) { const dx = o.p[0] - p[0], dz = o.p[2] - p[2], rx = o.v[0] - vx, rz = o.v[2] - vz, rr = rx * rx + rz * rz, t = rr < 1e-3 ? 0 : clamp(-(dx * rx + dz * rz) / rr, 0, T); let d = Math.hypot(dx + rx * t, dz + rz * t); return [t < .6 ? d * .35 + .65 * Math.hypot(dx + rx * 4, dz + rz * 4) : d, t]; } // already side by side: what counts is whether the gap opens
  // a short warning for the user when another boat is on a converging course
  warn() {
    const a = this.me; if (a.fin || a.boat.state !== 'sail') return ''; if (this.t > 0 && a.over) return 'You started too early. Sail back behind the line, then start again.'; if (this.t > 0 && a.pen) return 'Penalty: make one full turn, a tack and a jibe, away from the other boats.';
    let best = null, bt = 7; for (const b of this.all) { if (b === a || b.boat.state !== 'sail') continue; const [d, t] = this.cpa(a.boat.p, a.boat.v[0], a.boat.v[2], b.boat, 7), now = Math.hypot(b.boat.p[0] - a.boat.p[0], b.boat.p[2] - a.boat.p[2]); if (d < 3.6 && now < 26 && t < bt && (t > .3 || now < 4)) { bt = t; best = b; } } if (!best) return '';
    const [g, why] = this.giveWay(a, best), r = { 'was tacking': ['you’re still tacking', 'they’re still tacking'], 'was outside at the buoy': ['they’re inside you at the buoy', 'you’re inside at the buoy'], 'was on port tack': ['they’re on starboard tack', 'you’re on starboard tack'], 'was behind': ['they’re ahead of you', 'they’re coming up behind'], 'was the upwind boat': ['you’re the upwind boat', 'they’re the upwind boat'], 'was taking a penalty turn': ['you’re taking a penalty', 'they’re taking a penalty'] }[why]; return g === a ? `Keep clear of ${best.name}: ${r[0]}.` : `You have right of way over ${best.name}: ${r[1]}. Hold your course.`;
  }
  foul(q, text) { if (this.t < 0 || q.fin || q.pen || this.t < (q.free || -1)) return; q.pen = 1; q.penT = this.t; q.turned.length = 0; q.turning = false; this.say(q.human ? 'bad' : 'info', text, q); }
  contacts() {
    const A = this.all; for (const q of A) if (q.boat.push) q.boat.push.length = 0; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j], p = a.boat.p, o = b.boat.p, dx = o[0] - p[0], dz = o[2] - p[2]; if (dx * dx + dz * dz > DIM.L * DIM.L * 1.09) continue; let hit = 0; const rel = Math.hypot(a.boat.v[0] - b.boat.v[0], a.boat.v[2] - b.boat.v[2]);
      for (const [m, s] of [[a, b], [b, a]]) { const h = m.boat.heading * D, k = s.boat.heading * D, ch = Math.sin(h), sh = Math.cos(h), ck = Math.sin(k), sk = Math.cos(k); for (const [x, z] of RIM) { const X = m.boat.p[0] + ch * x + sh * z, Z = m.boat.p[2] - sh * x + ch * z, ex = X - s.boat.p[0], ez = Z - s.boat.p[2], lx = ex * ck - ez * sk, lz = ex * sk + ez * ck; if (lx < E0 || lx > E1) continue; const w = hull.beam(lx) + .03, d = w - Math.abs(lz); if (d <= 0) continue; const de = E1 + .04 - Math.abs(lx); let nx, nz, dd; if (de < d) { dd = de; nx = Math.sign(lx) * ck; nz = -Math.sign(lx) * sk; } else { dd = d; nx = Math.sign(lz) * sk; nz = Math.sign(lz) * ck; } const vn = (m.boat.v[0] - s.boat.v[0]) * nx + (m.boat.v[2] - s.boat.v[2]) * nz, f = clamp(dd * 4200 - vn * 150, 0, 900); m.boat.push.push([nx * f, nz * f, X, Z]); s.boat.push.push([-nx * f, -nz * f, X, Z]); hit = 1; } }
      if (hit) { const key = b.name, last = a.hit[key] || -99; a.hit[key] = this.t; if (this.t - last > 6) { this.bumps = (this.bumps || 0) + 1; if (this.log) this.log(this.t, 'bump', `${a.name}/${b.name} ${rel.toFixed(1)} m/s ${(a.pos || []).map(v => v.toFixed(0))} ${this.t < 0 ? 'before the start' : a.fin || b.fin ? 'after finishing' : a.turning || b.turning ? 'in a penalty' : Math.min(...this.marks.map(m => Math.hypot(m.x - p[0], m.z - p[2]))) < 14 ? 'at a buoy' : this.t < 25 ? 'at the start' : a.leg !== b.leg ? 'meeting head on' : 'same leg'}`); for (const q of [a, b]) q.boat.bump = Math.max(q.boat.bump || 0, rel); const [g, why] = this.giveWay(a, b); if (this.t > 0 && rel > .3) { const k = g === a ? b : a; this.foul(g, g.human ? `You touched ${k.name} and ${why.replace('was', 'were')}. Take a penalty turn.` : `${g.name} touched ${k.human ? 'you' : k.name} and owes a penalty turn`); } } }
    }
    for (const q of A) for (const m of this.solid) { const b = q.boat, ex = m.x - b.p[0], ez = m.z - b.p[2]; if (ex * ex + ez * ez > 9) continue; const h = b.heading * D, c = Math.sin(h), s = Math.cos(h), lx = ex * c - ez * s, lz = ex * s + ez * c, cx = clamp(lx, E0, E2), cz = clamp(lz, -hull.beam(cx), hull.beam(cx)), gx = cx - lx, gz = cz - lz, d = Math.hypot(gx, gz); const pen = .46 - d; if (pen <= 0) continue; const nx = d > .01 ? gx / d : 0, nz = d > .01 ? gz / d : -Math.sign(lz || 1), wx = nx * c + nz * s, wz = -nx * s + nz * c, vn = b.v[0] * wx + b.v[2] * wz, f = clamp(pen * 3000 - vn * 220, 0, 900); b.push.push([wx * f, wz * f, b.p[0] + cx * c + cz * s, b.p[2] - cx * s + cz * c]); b.bump = Math.max(b.bump || 0, Math.abs(vn)); if (this.marks.includes(m)) this.foul(q, q.human ? 'You touched the buoy. Take a penalty turn.' : `${q.name} touched the buoy and owes a penalty turn`); }
  }
  // ---------- keeping score ----------
  officiate(dt) {
    const c = this.c; for (const q of this.all) {
      const b = q.boat, h = dir(b.heading), bow = c.loc(b.p[0] + h[0] * E1, b.p[2] + h[1] * E1), pos = c.loc(b.p[0], b.p[2]), pb = q.bow || bow, pp = q.pos || pos; q.bow = bow; q.pos = pos; if (Math.abs(pos[1] - pp[1]) + Math.abs(pos[0] - pp[0]) > 3) continue;
      if (q.pen && this.t > 0) { const hd = b.heading; if (q.lh !== undefined) { q.turned.push([this.t, wrap(hd - q.lh)]); } q.lh = hd; while (q.turned.length && this.t - q.turned[0][0] > 60) q.turned.shift(); let s = 0; for (const e of q.turned) s += e[1]; q.spun = s; if (Math.abs(s) > 325) { q.pen = 0; q.lh = undefined; q.turned.length = 0; q.turning = false; q.free = this.t + 8; this.say(q.human ? 'good' : 'info', q.human ? 'Penalty done. Carry on.' : `${q.name} has taken the penalty`, q); } } else q.lh = undefined;
      if (this.t < 0 || q.fin) continue; const inL = Math.abs(bow[0]) < c.half + .4;
      if (!q.started) { const back = dir(b.heading + 180), st = c.loc(b.p[0] + back[0] * E1, b.p[2] + back[1] * E1); if (q.over) { if (Math.max(bow[1], st[1]) < -.05) { q.over = false; if (q.human) this.say('good', 'You’re clear. Start again.', q); } continue; } if (pb[1] < 0 && bow[1] >= 0 && inL) { q.started = true; q.t0 = this.t; if (q.human) this.say('good', this.t < 1.5 ? 'Great start' : `You started ${this.t.toFixed(0)} seconds after the horn`, q); } continue; }
      const lg = this.legs[q.leg]; if (!lg.fin) { // cross the line that runs out from the buoy, away from the course, in the right direction
        const w = q.wpos || (q.wpos = [0, 0]), x0 = (w[0] - lg.x) * lg.t[0] + (w[1] - lg.z) * lg.t[1], dx = b.p[0] - lg.x, dz = b.p[2] - lg.z, x1 = dx * lg.t[0] + dz * lg.t[1], y = dx * lg.o[0] + dz * lg.o[1]; if (q.wleg === q.leg && y > 0 && y < 90) { if (x0 > 0 && x1 <= 0) { q.leg++; if (q.ai && !q.rnd) { q.rnd = lg; q.wp = 1; q.rl = q.leg - 1; } q.splits.push(this.t); if (q.human) this.say('mark', `${lg.name} rounded`, q); } else if (x0 < 0 && x1 >= 0 && q.human && Math.hypot(dx, dz) < 60) this.say('bad', `Wrong way round. Keep the buoy on your ${lg.side}.`, q); } q.wleg = q.leg; w[0] = b.p[0]; w[1] = b.p[2]; }
      else if (pb[1] * c.fs > 0 && bow[1] * c.fs <= 0 && inL) { q.fin = this.t + (q.pen ? 30 : 0); q.late = q.pen ? 1 : 0; q.pen = 0; this.done++; this.say('finish', q.human ? 'Finished' : `${q.name} finishes`, q); }
    }
    this.rank();
  }
  // metres still to sail on this leg; into the wind or straight down it, ground gained along the wind counts, not the side of the course you're on
  togo(q) { const b = q.boat, lg = this.legs[q.leg], x = lg.fin ? this.c.o.x : lg.x, z = lg.fin ? this.c.o.z : lg.z, dx = x - b.p[0], dz = z - b.p[2], h = Math.hypot(dx, dz), g = dir(lg.brg), k = Math.abs(wrap(lg.brg - this.c.wd)); if (q.via) return lg.field.get(b.p[0], b.p[2]); return k < 42 || k > 146 ? Math.abs(dx * g[0] + dz * g[1]) * .85 + h * .15 : h; }
  rank() {
    for (const q of this.all) { const f = q.pos ? q.pos[1] : 0; if (!q.ai && this.tk % 60 === 1 && !q.fin) q.via = this.legs[q.leg].field.aim(q.boat.p[0], q.boat.p[2]).via; q.dist = q.fin ? 0 : !q.started ? this.legs[0].len + 40 + Math.max(0, -f) : this.togo(q); }
    this.order = this.all.slice().sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.leg - a.leg || a.dist - b.dist)); this.order.forEach((q, i) => q.place = i + 1);
  }
  // ---------- computer sailors ----------
  // seconds to reach a point: straight if it can be sailed directly, zigzagging if it can't
  cost(dx, dz, wd, P, a) { const d = Math.hypot(dx, dz); if (d < .01) return 0; const t = Math.abs(wrap(brg(dx, dz) - wd)), up = P.upA + P.upLee + a.point, dn = P.dnA; let v; if (t < up) v = P.upV * .97 / Math.max(.05, Math.cos(t * D)); else if (t > dn) v = P.dnV / Math.max(.05, -Math.cos(t * D)); else v = P.speed(t); return d / Math.max(.15, v); }
  goal(q) { // where this boat is trying to get to: [x, z, how close counts]
    const c = this.c, a = q.ai, B = q.boat, p = q.pos || c.loc(B.p[0], B.p[2]), pt = (e, f, r) => { const g = c.at(e, f), w = afloat(this.env.lake, g.x, g.z, 10); return [w.x, w.z, r]; }; q.via = false;
    if (q.fin) { const s = q.place % 2 ? 1 : -1; return pt(s * (c.half + 9 + 5 * (q.place >> 1)), c.fs * (-9 - 6 * (q.place % 3)), 7); }
    if (!q.started) { if (q.over) return pt(clamp(p[0], -c.half + 4, c.half - 4), -13, 4); if (!q.go && this.t < 0) { const w = this.berth(q); return [w.x, w.z, 7]; } return p[1] > -1 && this.t > 0 ? pt(clamp(p[0], -c.half + 4, c.half - 4), -11, 4) : pt(this.cross(q, p, q.P ? q.P.upA + a.point : 48), 5, 3); }
    // Go round a buoy by three points on a circle about it: come in on one side, pass beyond, leave on the other. Land in the way: steer for the corner first.
    const lg = q.rnd || this.legs[q.leg]; if (!q.rnd && (q.tv === undefined || this.t - q.tv > .8 || q.vl !== q.leg)) { q.tv = this.t; q.vl = q.leg; q.av = lg.field.aim(B.p[0], B.p[2]); } if (!q.rnd && q.av && q.av.via) { q.via = true; return [q.av.x, q.av.z, 10]; }
    if (lg.fin) { const s = c.fs; return p[1] * s < 0 ? pt(clamp(p[0], -c.half * .5, c.half * .5), 12 * s, 4) : pt(clamp(p[0], -c.half * .55, c.half * .55), -3 * s, 2); }
    const th = lg.th[q.wp] * D, w = [5.4, 5.7, 5.8][q.wp], x = w * Math.sin(th), y = w * Math.cos(th); return [lg.x + lg.t[0] * x + lg.o[0] * y, lg.z + lg.t[1] * x + lg.o[1] * y, 3];
  }
  roundup(q) { // how far round the buoy this boat has got
    const lg = q.rnd || this.legs[q.leg]; if (!q.pos || !q.started || q.fin || lg.fin || (q.via && !q.rnd)) { q.wp = 0; return; } const dx = q.boat.p[0] - lg.x, dz = q.boat.p[2] - lg.z, x = dx * lg.t[0] + dz * lg.t[1], y = dx * lg.o[0] + dz * lg.o[1], d = Math.hypot(x, y), th = Math.atan2(x, y) / D, near = Math.hypot(q.g[0] - q.boat.p[0], q.g[1] - q.boat.p[2]) < q.g[2];
    if (q.wp === 0) { if (near || (d < 13 && th < lg.th[0] - 1 && th > 0)) { q.wp = 1; q.rnd = lg; } } else if (q.wp === 1) { if (q.leg > q.rl) { if (near || th < Math.min(14, lg.th[0] * .5)) q.wp = 2; } else if (d > 22) { q.wp = 0; q.rnd = null; } } else if (near || (x < 0 && y < .5) || d > 16) { q.wp = 0; q.rnd = null; }
    if (!q.rnd) q.rl = q.leg;
  }
  // After the finish: lie quietly with the sail let out, clear of the others
  hold(q, wd, P) {
    const b = q.boat, up = P.upA + q.ai.point + 1; let best = null, bs = 1e9; for (const x of [64, 73, 84, 98, 114, 54, 48]) { if (x < up - 2) continue; const h = wd - x, v = Math.max(.4, b.fwdSpeed), g = dir(h - 4), vx = g[0] * v, vz = g[1] * v; let sc = Math.abs(x - 64) * .25; for (const o of this.all) { if (o === q) continue; const [dm, tm] = this.cpa(b.p, vx, vz, o.boat, o.human ? 11 : 8), R = o.human ? 5 : 3.6; if (dm < R) sc += 32 * (1 - dm / (R + .2)) * (1 - tm / 14); } for (const m of this.solid) { const [dm] = this.cpa(b.p, vx, vz, { p: [m.x, 0, m.z], v: [0, 0, 0] }, 7); if (dm < 1.8) sc += 14; } if (sc < bs) { bs = sc; best = [h, x]; } }
    q.hs = best[0]; q.an = best[1]; q.want = -1; q.man = null; b.boardCmd = 1; this.dodge(q, wd, up, this.t); q.ease = Math.max(q.ease, b.fwdSpeed < .15 ? .6 : 1);
  }
  // Before the start: wait at a place of her own behind the line, sail let out, and go in time to cross just after the horn
  wait(q, wd, P) {
    const b = q.boat, a = q.ai, c = this.c, T = this.t, p = q.pos || c.loc(b.p[0], b.p[2]); if (q.go) return false; const up = P.upA + a.point + 1, g = c.at(this.cross(q, p, up), 1), run = Math.abs(c.sa) > 110;
    const need = this.cost(g.x - b.p[0], g.z - b.p[2], wd, P, a) * 1.08 + 2.6 + 9 / clamp(this.env.wind.speed, 2, 9) - (run ? 2.5 : 0) - Math.min(b.fwdSpeed, 1.5) * .8; if (-T + a.late * (run ? 1.1 : .8) <= need) { q.go = true; return false; }
    const w = this.berth(q), d = Math.hypot(w.x - b.p[0], w.z - b.p[2]); if (d > (q.idle ? T > -32 ? 99 : 9 : T > -32 ? 14 : 5)) { q.idle = 0; return false; } q.idle = 1;
    let best = null, bs = 1e9; for (const s of [-1, 1]) for (const x of [58, 66, 76, 50, 90]) { if (x < up - 2) continue; const h = wd + s * x, v = Math.max(.3, b.fwdSpeed), gd = dir(h), vx = gd[0] * v, vz = gd[1] * v; let sc = Math.abs(x - 62) * .1 + (s === this.s0 ? 0 : 7) - ((w.x - b.p[0]) * gd[0] + (w.z - b.p[2]) * gd[1]) * .15; for (const o of this.all) { if (o === q) continue; const [dm, tm] = this.cpa(b.p, vx, vz, o.boat, o.human ? 11 : 8), R = o.human ? 5 : 3.6; if (dm < R) sc += 30 * (1 - dm / (R + .2)) * (1 - tm / 14); } if (sc < bs) { bs = sc; best = [h, x, s]; } }
    q.hs = best[0]; q.an = best[1]; q.want = best[2]; q.man = null; q.g = [w.x, w.z, 7]; b.boardCmd = 1; this.dodge(q, wd, up, T); q.ease = Math.max(q.ease, b.fwdSpeed < .12 ? .7 : 1); return true;
  }
  think(q, dt) {
    const b = q.boat, a = q.ai, w = b.tw || [0, 1, 1, this.c.wd], P = q.P = polarAt(this.pol(q.kg), Math.max(1, w[2])), e = Math.min(1, dt / 1.2), T = this.t; q.wd = q.wd === undefined ? w[3] : q.wd + wrap(w[3] - q.wd) * e; q.wm = q.wm === undefined ? this.c.wd : q.wm + wrap(w[3] - q.wm) * Math.min(1, dt / 45); const wd = q.wm + wrap(q.wd - q.wm) * (.4 + .6 * a.shifts);
    if (q.turning) q.irons = 0; if (q.irons && Math.abs(wrap(b.heading - q.wd)) < 60) return;
    if (!q.started && !q.over && T < 0 && this.wait(q, wd, P)) return;
    if (b.shoreDist > 13 && q.fin && T - q.fin > 6 && (q.idle || Math.hypot(q.g[0] - b.p[0], q.g[1] - b.p[2]) < 9 || T - q.fin > 45)) { q.idle = 1; return this.hold(q, wd, P); }
    if (q.g) this.roundup(q); const g = this.goal(q), dx = g[0] - b.p[0], dz = g[1] - b.p[2], dG = Math.hypot(dx, dz); q.g = g;
    if (q.pen && T > 0 && !q.turning) { // take the penalty once there's room
      let room = 99; for (const o of this.all) if (o !== q) room = Math.min(room, Math.hypot(o.boat.p[0] - b.p[0], o.boat.p[2] - b.p[2]), this.cpa(b.p, b.v[0] * .3, b.v[2] * .3, o.boat, 14)[0] * 1.3); for (const m of this.marks) room = Math.min(room, Math.hypot(m.x - b.p[0], m.z - b.p[2])); if ((room > 9 && b.shoreDist > 22 && b.fwdSpeed > .8) || T - q.penT > 60) { q.turning = true; q.tdir = Math.sign(wrap(b.heading - wd)) || 1; q.tT = T; } }
    if (q.turning && (T - q.tT > 64 || b.state !== 'sail')) { q.turning = false; q.pen = 0; q.free = T + 8; }
    const cur = Math.sign(wrap(b.heading - wd)) || q.side, tn = wrap(b.heading - wd); if (q.man) { const m = q.man; if ((cur === m.to && Math.abs(tn) > (m.tack ? 32 : 0) && Math.abs(tn) < (m.tack ? 180 : 168)) || T - m.t > (m.tack ? 11 : 9)) q.man = null; } const man = q.man, up = P.upA + a.point, tl = .5 + 1.5 * a.react, near = Math.min(1, dG / 25), H = 24 * near + 3; let best = null, bs = 1e9; const j0 = this.cost(dx, dz, q.wm, P, a), quiet = T - a.tackAt < (dG > 60 ? 18 : 9), far = dG > 60 ? 3.5 : 0;
    const posts = (this.env.docks || []).filter(m => m.post && Math.abs(m.x - b.p[0]) < 45 && Math.abs(m.z - b.p[2]) < 45);
    const A = [up, up + 5, up + 12, up + 22, 78, 92, 106, 120, 134, Math.min(148, P.dnA - 8), P.dnA + a.down * .3, 172];
    for (const s of [-1, 1]) for (const an of A) {
      const quit = man && (s !== man.to || (man.tack ? an > 80 : an < 90)); if (quit && (cur === man.to || s === man.to || Math.abs(tn) < 24)) continue;
      const h = wd + s * an, v = P.speed(an) * (an < up + 1 ? .97 : 1), cg = dir(h + s * P.upLee * clamp((95 - an) / 45, 0, 1)), vx = cg[0] * v, vz = cg[1] * v, tau = clamp(dG / Math.max(.4, v) * .6, .8, 2.5); let sc = (tau - (j0 - this.cost(dx - vx * tau, dz - vz * tau, q.wm, P, a))) / tau * H; if (quit) sc += 13; if (T < 1 && q.go && !q.started && s !== this.s0) sc += 22; const ve = v > .1 ? clamp(.5 + .5 * b.fwdSpeed / v, .5, 1.1) : 1, ux = vx * ve, uz = vz * ve;
      const turn = Math.abs(wrap(h - b.heading)); if (s !== cur) { sc += an < 90 && Math.abs(wrap(b.heading - wd)) < 100 ? (quiet ? 16 : 5.5 + far) + 24 * clamp(.8 - b.fwdSpeed / Math.max(.5, P.upU || 1), 0, .7) : 2.5; } else sc += turn * .008;
      if (q.hs !== undefined) sc += Math.min(20, Math.abs(wrap(h - q.hs))) * .012;                       // don't dither
      const tt = turn / clamp(20 * b.fwdSpeed, 14, 50) + (s !== cur ? .8 : 0), hx = dir(b.heading), t0 = Math.min(tt * .55, 2), k0 = t0 * b.fwdSpeed, px = b.p[0] + hx[0] * k0, pz = b.p[2] + hx[1] * k0;
      for (const t of [1.5, 3.5, 6, 9, 13]) { const S = this.env.lake.nav(px + vx * t, pz + vz * t); if (S > -10) { sc += (S > -5 ? 60 : 26) * (1 - t / 15); break; } }
      if (dG > 45) { const o = this.sv || (this.sv = [1, 1, 0]); let k = 0; for (const s of [15, 35, 60]) { const r = Math.min(s, dG); this.env.wind.shelter(px + cg[0] * r, pz + cg[1] * r, o); k += o[0] / 3; } sc += (34 + 26 * a.shifts) * Math.max(0, .93 - k); } // stay out of the calm under the trees
      const mine = { boat: { p: b.p, v: [vx, 0, vz], heading: h, tw: b.tw }, side: s, tacking: s !== cur && turn > 30, turning: false, leg: q.leg, started: q.started, name: q.name };
      for (const o of this.all) { if (o === q) continue; const B = o.boat, ex = B.p[0] - b.p[0], ez = B.p[2] - b.p[2], r2 = ex * ex + ez * ez; if (r2 > 1600) continue; const [dm, tm] = this.cpa([px, 0, pz], ux, uz, { p: [B.p[0] + B.v[0] * t0, 0, B.p[2] + B.v[2] * t0], v: B.v }, 10), R = 5.4; if (dm < R) { const must = B.state !== 'sail' || this.giveWay(mine, o)[0] === mine, dg = (1 - dm / R) * (1 - tm / 12) + .15; if (must) sc += 46 * dg * (o.human ? 1.25 : 1); else if (tm < 3) sc += 34 * dg; }
        if (q.started && o.sh && !q.fin) { const X = px + vx * 3, Z = pz + vz * 3; const al = (X - B.p[0] - B.v[0] * 3) * o.sh[0] + (Z - B.p[2] - B.v[2] * 3) * o.sh[1]; if (al > 1 && al < 26) { const ac = Math.abs((Z - B.p[2] - B.v[2] * 3) * o.sh[0] - (X - B.p[0] - B.v[0] * 3) * o.sh[1]); if (ac < 2.5 + .12 * al) sc += 3.2 * a.shifts * (1 - al / 30); } } }
      for (const m of this.solid) { const [dm, tm] = this.cpa([px, 0, pz], vx, vz, { p: [m.x, 0, m.z], v: [0, 0, 0] }, 6); if (dm < 2.5) sc += 34 * (1 - dm / 2.7) * (1 - tm / 8); }
      for (const m of posts) { const R = m.l / 2 + 2.6, [dm, tm] = this.cpa([px, 0, pz], vx, vz, { p: [m.x, 0, m.z], v: [0, 0, 0] }, 9); if (dm < R) sc += 40 * (1 - dm / (R + .3)) * (1 - tm / 11); } // moored boats and channel buoys
      sc += (a.bias * s > 0 ? .5 : 0) * (dG > 60 ? 1 : 0); if (sc < bs) { bs = sc; best = [h, s, an]; }
    }
    if (man && best[1] !== man.to) q.man = null;
    if (best[1] !== cur && !q.man) { const tack = Math.abs(tn) + best[2] < 180; q.man = { to: best[1], tack, t: T, turn: tack ? -cur : cur }; if (tack) a.tackAt = T; } q.hs = best[0]; q.an = best[2]; q.want = best[1];
    this.dodge(q, wd, up, T); if (T < -.3 && !q.started && q.go) { const c = this.c, h = dir(q.hs), vn = b.v[0] * c.u[0] + b.v[2] * c.u[1], f = q.bow ? -q.bow[1] : 9, vc = P.speed(q.an) * Math.max(.3, h[0] * c.u[0] + h[1] * c.u[1]); if (f / Math.max(.3, (Math.max(0, vn) + .85 * vc) / 2) < -T + a.late * .5 && (vn > .25 || f < 4)) { q.ease = Math.max(q.ease, .95); if (f < 2.5 && vn * -T > f && Math.abs(c.sa) < 120) q.hs = wd + (q.side || this.s0) * 48; } } // too early: let the sail out, and point up at the last
    if (q.man && q.man.tack && T - q.man.t > 12 && b.fwdSpeed < .6 && q.an > 75) Object.assign(q.man, { tack: false, turn: cur, t: T }); // she won't go through the wind: bear away and go round the other way
    b.boardCmd = (T > 0 || q.go) && a.shifts > .5 && !(q.man && q.man.tack) && Math.abs(tn) > 62 ? Math.max(.3, bestBoard(Math.min(q.an, Math.abs(tn)))) : 1; // board down before turning up toward the wind, or she can't get through it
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
    { // Stopped head to wind: let the sail right out and drift back with the rudder turned the other way until the bow falls off, then sheet in and steer gently until she's moving
      const n = wrap(b.heading - q.wd), v = b.fwdSpeed; if (!q.irons) { q.stuck = Math.abs(n) < 34 && (v < .2 || (v < .5 && Math.abs(b.w[1]) < .04)) && (this.t > 0 || q.go) ? (q.stuck || 0) + dt : 0; if (q.stuck > 1.2) { q.irons = Math.abs(n) > 8 ? Math.sign(n) : q.want || q.side; q.stuck = q.off2 = 0; q.man = null; } }
      if (q.irons) { const S = q.irons, x = n * S; if (!q.off2 && x > 42) q.off2 = 1; if (q.off2 && x < 28) q.off2 = 0; q.off = q.ease = q.ei = 0; b.boardCmd = 1; if ((v > .75 && x > 42) || Math.abs(n) > 75) q.irons = 0; else if (!q.off2) { b.sheetCmd = 100; b.tillerCmd = S * (v < -.05 ? .95 : -.4); return; } else { b.tillerCmd = S * (v < -.03 ? .7 : v < .12 ? 0 : -clamp((66 - x) * .03 + S * b.w[1] * 57.3 * .021, -.6, .6)); q.hs = q.wd + S * 60; return; } } }
    const hs = q.hs + a.wob * Math.sin(this.t * .7 + a.ph), e = wrap(hs - b.heading), back = b.fwdSpeed < -.12 ? -1 : 1; if (Math.abs(e) > 14 || b.fwdSpeed < .5) q.ei = (q.ei || 0) * (1 - Math.min(1, dt)); else q.ei = clamp((q.ei || 0) + e * dt, -30, 30);   /* hold a steady tiller against her pull toward the wind */ let e2 = e; if (q.man && Math.sign(e) !== q.man.turn && Math.abs(e) > 50) e2 = e + 360 * q.man.turn;
    const nt = wrap(b.heading - q.wd); q.off = Math.abs(nt) > 36 && Math.abs(nt) < 165 && e2 * nt > 0 ? clamp((Math.abs(e2) - 12) * .9, 0, 32) * clamp((b.fwdSpeed - .7) / .5, 0, 1) : 0; // a boat won't bear away with the sail pulled in
    b.tillerCmd = clamp(-(e2 * .034 + (back > 0 ? q.ei * .016 : 0) + b.w[1] * 57.3 * .021) * back, -.85, .85);
  }
  // one physics tick for everyone but the player
  step(dt) {
    if (this.phase === 'off') return; const was = this.t; this.t += dt; if (was < 0 && this.t >= 0) { this.phase = 'race'; this.say('gun', 'Go!'); for (const q of this.all) { q.over = !!q.bow && Math.max(q.bow[1], q.pos[1]) > 0 && q.bow[1] < 60; q.started = false; if (q.over) this.say(q.human ? 'bad' : 'info', q.human ? 'You started too early' : `${q.name} was over early`, q); } } else if (this.t < 0) for (const s of [50, 40, 30, 20, 10, 5, 4, 3, 2, 1]) if (was < -s && this.t >= -s) this.say('count', String(s), null);
    this.shadows(); for (const q of this.all) this.sideOf(q); this.contacts(); for (const q of this.all) { if (q.ai) this.drive(q, dt); if (q !== this.me) q.boat.step(dt); } if (this.tk++ % 6 === 0) this.officiate(dt * 6);
  }
}
