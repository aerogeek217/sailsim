// The race course: a start and finish line between two buoys, and one to four buoys to go round in order. It can lie in any direction to the wind.
// Which side to leave each buoy on follows from the turn there: turning right, it stays on your right.
const D = Math.PI / 180, wrap = a => ((a + 540) % 360 + 360) % 360 - 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, dir = a => [Math.sin(a * D), -Math.cos(a * D)], brg = (x, z) => (Math.atan2(x, -z) / D + 360) % 360;
export const BUOYS = [{ name: 'Orange buoy', css: '#ff7a1f', hex: 0xf26a1b }, { name: 'Yellow buoy', css: '#f2c81b', hex: 0xf2c81b }, { name: 'Green buoy', css: '#2fc46b', hex: 0x1fa257 }, { name: 'Pink buoy', css: '#ff7ac0', hex: 0xe8489c }];
// The standard course: the line near the south end, one buoy near the north end, one in the eastern bay halfway along its shore
export const STANDARD = { a: { x: 96, z: 435 }, b: { x: 134, z: 424 }, marks: [{ x: -92, z: -296 }, { x: 208, z: -118 }] };
export const copy = s => ({ a: { ...s.a }, b: { ...s.b }, marks: s.marks.map(m => ({ ...m })), ...(s.lap ? { lap: { ...s.lap } } : {}), ...(s.kind ? { kind: s.kind } : {}) });
// move a point off the land and the shallows, m metres clear of the shore
export function afloat(lake, x, z, m = 9) { for (let i = 0; i < 40; i++) { const s = lake.nav(x, z); if (s <= -m) break; const [gx, gz] = (lake.navGrad || lake.grad)(x, z), k = Math.max(1.5, Math.min(12, s + m)); if (Math.hypot(gx, gz) < .05) { const [X, Z] = lake.place ? lake.place.mid : [22, 78]; x += (X - x) * .05; z += (Z - z) * .05; } else { x -= gx * k; z -= gz * k; } } return { x, z }; }
export function clear(lake, x0, z0, x1, z1, m = 8) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 5); for (let i = 1; i < n; i++) { const t = i / n, near = Math.min(i, n - i) * l / n; if (lake.nav(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) > -Math.min(m, 3 + near * .4)) return false; } return true; }
// How far it is to a place by water from anywhere on the lake, and what to steer for when land is in the way
const F0 = { x0: -340, z0: -420, st: 8, nx: 96, nz: 126 };
export class Field {
  constructor(lake, x, z) {
    this.lake = lake; this.x = x; this.z = z; const F = this.F = lake.place ? lake.place.ways || lake.place.grid : F0, N = F.nx * F.nz, d = this.d = new Float64Array(N).fill(1e9), w = Field.w && Field.lake === lake ? Field.w : null, W = w || new Float32Array(N); if (!w) { for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) { const s = -lake.nav(F.x0 + i * F.st, F.z0 + j * F.st); W[j * F.nx + i] = s < 5 ? 0 : s < 26 ? 1 + 1.6 * ((26 - s) / 21) ** 2 : 1; } Field.w = W; Field.lake = lake; }
    const H = [], up = (k, v) => { let i = H.length; H.push([v, k]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= v) break; H[i] = H[p]; i = p; } H[i] = [v, k]; }, pop = () => { const t = H[0], e = H.pop(); if (H.length) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return t; };
    const ci = Math.round((x - F.x0) / F.st), cj = Math.round((z - F.z0) / F.st); for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) continue; const k = j * F.nx + i, v = Math.hypot(F.x0 + i * F.st - x, F.z0 + j * F.st - z); if (W[k] || (i === ci && j === cj)) { d[k] = v; up(k, v); } }
    while (H.length) { const [v, k] = pop(); if (v > d[k]) continue; const i = k % F.nx, j = (k / F.nx) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= F.nx || q >= F.nz) continue; const m = q * F.nx + p; if (!W[m]) continue; const u = v + F.st * (a && b ? 1.4142 : 1) * W[m]; if (u < d[m]) { d[m] = u; up(m, u); } } }
  }
  cell(x, z) { const F = this.F, i = clamp(Math.round((x - F.x0) / F.st), 0, F.nx - 1), j = clamp(Math.round((z - F.z0) / F.st), 0, F.nz - 1); let k = j * F.nx + i; if (this.d[k] < 1e8) return k; let b = 1e9, bk = -1; for (let r = 1; r <= 4 && bk < 0; r++) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const I = i + p, J = j + q; if (I < 0 || J < 0 || I >= F.nx || J >= F.nz) continue; const v = this.d[J * F.nx + I]; if (v < b) { b = v; bk = J * F.nx + I; } } return bk; }
  get(x, z) { if (clear(this.lake, x, z, this.x, this.z)) return Math.hypot(x - this.x, z - this.z); const k = this.cell(x, z); return k < 0 ? 1e9 : this.d[k]; }
  // the farthest point along the shortest way there that can be seen from here; via is true when that isn't the place itself
  aim(x, z) {
    const F = this.F;
    if (clear(this.lake, x, z, this.x, this.z)) return { x: this.x, z: this.z, via: false }; let k = this.cell(x, z), best = null, miss = 0; if (k < 0) return { x: this.x, z: this.z, via: false };
    for (let n = 0; n < 260 && this.d[k] > 1; n++) { const i = k % F.nx, j = (k / F.nx) | 0; let b = this.d[k], bk = -1; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const I = i + p, J = j + q; if (I < 0 || J < 0 || I >= F.nx || J >= F.nz) continue; const v = this.d[J * F.nx + I]; if (v < b) { b = v; bk = J * F.nx + I; } } if (bk < 0) break; k = bk; const X = F.x0 + (k % F.nx) * F.st, Z = F.z0 + ((k / F.nx) | 0) * F.st; if (clear(this.lake, x, z, X, Z, 9)) { best = { x: X, z: Z, via: true }; miss = 0; } else if (best && ++miss > 6) break; }
    return best || { x: F.x0 + (k % F.nx) * F.st, z: F.z0 + ((k / F.nx) | 0) * F.st, via: true };
  }
  // the whole way there as a list of corners
  way(x, z) { const out = [{ x, z }]; for (let i = 0; i < 12; i++) { const a = this.aim(x, z); if (!a.via) break; out.push(a); if (Math.hypot(a.x - x, a.z - z) < 4) break; x = a.x; z = a.z; } out.push({ x: this.x, z: this.z }); return out; }
}
// Everything the race needs to know about a course. wd: where the wind comes from
export function plan(lake, spec, wd, laps = 1) {
  const fields = new Map(), field = m => { const k = m.x + ',' + m.z; if (!fields.has(k)) fields.set(k, new Field(lake, m.x, m.z)); return fields.get(k); }, M = spec.marks, { a, b } = spec, o = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, half = Math.max(1, Math.hypot(b.x - a.x, b.z - a.z) / 2);
  let r = [(b.x - a.x) / (2 * half), (b.z - a.z) / (2 * half)], u = [r[1], -r[0]], pin = a, com = b; const g = field(M[0]).aim(o.x, o.z); if ((g.x - o.x) * u[0] + (g.z - o.z) * u[1] < 0) { u = [-u[0], -u[1]]; r = [-r[0], -r[1]]; pin = b; com = a; }   // u: across the line toward the first buoy, r: to the right of that
  const at = (e, f) => ({ x: o.x + r[0] * e + u[0] * f, z: o.z + r[1] * e + u[1] * f }), loc = (x, z) => { const X = x - o.x, Z = z - o.z; return [X * r[0] + Z * r[1], X * u[0] + Z * u[1]]; };
  const last = M[M.length - 1], turn = spec.lap || [a, b].map(q => [Math.hypot(q.x - last.x, q.z - last.z) + Math.hypot(q.x - M[0].x, q.z - M[0].z), q]).sort((p, q) => p[0] - q[0])[0][1], seq = [];
  for (let l = 1; l <= laps; l++) { if (l > 1) seq.push({ m: turn, i: spec.lap ? 1 : -1, name: spec.lap ? BUOYS[1].name : 'Start line buoy', css: spec.lap ? BUOYS[1].css : '#fff', lap: l }); M.forEach((m, i) => seq.push({ m, i, name: BUOYS[i].name, css: BUOYS[i].css, lap: l })); }
  const unit = (p, q) => { const x = q.x - p.x, z = q.z - p.z, l = Math.hypot(x, z) || 1; return [x / l, z / l]; }, legs = seq.map((q, i) => {
    const m = q.m, P = i ? seq[i - 1].m : o, N = i + 1 < seq.length ? seq[i + 1].m : o, d1 = unit(field(P).aim(m.x, m.z), m), d2 = unit(m, field(N).aim(m.x, m.z)), tau = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1)) / D, s = d1[0] * d2[1] - d1[1] * d2[0] > 0 && tau < 172 ? -1 : 1;   // s: +1 leave it on the left, -1 on the right
    let ox = d1[0] - d2[0], oz = d1[1] - d2[1], l = Math.hypot(ox, oz); if (tau < 14) { ox = -d1[1] * s; oz = d1[0] * s; } else { ox /= l; oz /= l; } const in_ = clamp(tau * .42, 12, 75), out = -clamp(tau / 2 + 15, 28, 105);
    return { ...q, x: m.x, z: m.z, s, side: s > 0 ? 'left' : 'right', tau, o: [ox, oz], t: [-oz * s, ox * s], th: [in_, -8 * tau / 180, out], field: field(m), from: P, len: field(m).get(P.x, P.z), brg: brg(d1[0], d1[1]) }; });
  const fl = field(o), L = legs[legs.length - 1], fa = fl.aim(L.x, L.z), way = fl.way(L.x, L.z), pre = way[way.length - 2], fs = loc(pre.x, pre.z)[1] >= 0 ? 1 : -1; legs.push({ fin: true, name: 'Finish line', field: fl, len: fl.get(L.x, L.z), from: L, brg: brg(o.x - pre.x, o.z - pre.z), lap: laps, fa });
  const c = { spec, kind: spec.kind || 'mine', wd, u, r, half, o, at, loc, pin, com, legs, fs, sd: brg(u[0], u[1]), marks: [...new Set(seq.map(q => q.m))], len: legs.reduce((q, l) => q + l.len, 0) }; c.solid = [...new Set([...M, ...(spec.lap ? [spec.lap] : []), a, b])]; c.sa = wrap(c.sd - wd); return c;
}
// the course as drawn on the map: corner points of each leg
export const trace = c => c.legs.map((l, i) => l.field.way(i ? c.legs[i - 1].x : c.o.x, i ? c.legs[i - 1].z : c.o.z));
// What stops a course from being raced, or '' if nothing does; notes are worth saying but no obstacle
export function check(lake, spec, boats = 4) { const c = plan(lake, spec, 0); return { notes: [], ...problems(lake, spec, boats, c), c }; }
function problems(lake, spec, boats, c) {
  const { a, b, marks } = spec, notes = [], l = Math.hypot(a.x - b.x, a.z - b.z), sd = p => lake.nav(p.x, p.z), nm = i => BUOYS[i].name.toLowerCase(); if (l < 12) return { bad: 'The two buoys of the start line are too close together.' }; if (l > 140) return { bad: 'The start line is too long.' }; for (const p of [a, b]) if (sd(p) > -6) return { bad: `The start line runs too close to ${lake.place.sea ? 'shallow water' : 'the shore'}.` };
  for (let i = 0; i < marks.length; i++) { if (sd(marks[i]) > -6) return { bad: `The ${nm(i)} is too close to ${lake.place.sea ? 'shallow water' : 'the shore'} to go round.` }; if (Math.hypot(marks[i].x - c.o.x, marks[i].z - c.o.z) < l / 2 + 25) return { bad: `The ${nm(i)} is too close to the start line.` }; for (let j = 0; j < i; j++) if (Math.hypot(marks[i].x - marks[j].x, marks[i].z - marks[j].z) < 30) return { bad: `The ${nm(j)} and the ${nm(i)} are too close together.` }; }
  if (!(c.len < 1e7)) return { bad: 'There’s no way by water between some of the buoys.' }; const sh = (e, f) => { const p = c.at(e, f); return lake.nav(p.x, p.z); }; if (sh(0, -15) > -7 || sh(-c.half * .6, -12) > -5 || sh(c.half * .6, -12) > -5) return { bad: 'There’s no room to wait behind the start line. Move it farther out.' }; if (!clear(lake, a.x, a.z, b.x, b.z, 5)) return { bad: 'Land gets in the way of the start line.' };
  const g = c.legs[0].field.aim(c.o.x, c.o.z), q = Math.abs(wrap(brg(g.x - c.o.x, g.z - c.o.z) - c.sd)); if (q > 50) notes.push('The start line points nearly at the first buoy. Square it up so the boats can cross it.'); if (l < 9 + boats * 5.2) notes.push(`The start line is short for ${boats + 1} boats. Make it longer, or race fewer.`); return { bad: '', notes };
}
// turn the line square to the first leg, and make it long enough for the number of boats
export function square(lake, spec, boats) { const o = { x: (spec.a.x + spec.b.x) / 2, z: (spec.a.z + spec.b.z) / 2 }, g = new Field(lake, spec.marks[0].x, spec.marks[0].z).aim(o.x, o.z), r = dir(brg(g.x - o.x, g.z - o.z) + 90), h = clamp((9 + boats * 5.2) / 2 + 2, 14, 26), n = copy(spec); n.a = { x: o.x - r[0] * h, z: o.z - r[1] * h }; n.b = { x: o.x + r[0] * h, z: o.z + r[1] * h }; for (const k of ['a', 'b']) n[k] = afloat(lake, n[k].x, n[k].z, 8); return n; }
// ---------- a course fitted to the wind ----------
// u points at the wind, r to the right of it. The start line sits near the downwind end with the yellow buoy a little below it.
export function windCourse(lake, wd, n, kn) {
  const u = dir(wd), r = dir(wd + 90), half = clamp(6 + n * 2.6, 12, 24), sd = (x, z) => lake.nav(x, z), [mx, mz] = lake.place ? lake.place.mid : [22, 78]; let best = null;
  for (let a = -200; a <= 200; a += 10) for (let s = -420; s <= 300; s += 10) {
    const qx = mx + r[0] * a + u[0] * s, qz = mz + r[1] * a + u[1] * s, at = (e, f) => sd(qx + r[0] * e + u[0] * f, qz + r[1] * e + u[1] * f); if (at(0, 0) > -22) continue;
    let bad = 0; for (const [e, f, m] of [[-half - 6, 4, 13], [half + 6, 4, 13], [-half - 4, -20, 13], [half + 4, -20, 13], [-half, -40, 11], [half, -40, 11], [half + 17, -12, 9], [0, -42, 14], [0, -26, 22]]) if (at(e, f) > -m) { bad = 1; break; } if (bad) continue;
    let L = 0, side = 60; for (let f = 10; f <= 270; f += 10) { const w = Math.min(28, 10 + .16 * f); if (at(0, f) > -14 || at(-w * .8, f) > -9 || at(w * .8, f) > -9) break; if (at(0, f) < -30) L = f; } if (L < 60) continue;
    for (let f = 20; f < L; f += 20) side = Math.min(side, -at(-30, f), -at(30, f)); const sc = Math.min(L, 240) + Math.max(-15, side) * .8 - Math.abs(a) * .04; if (!best || sc > best.sc) best = { sc, L, x: qx, z: qz };
  }
  if (!best) return null; const L = Math.min(best.L, clamp(80 + 19.4 * (kn || 4.6), 100, 220)), P = (e, f) => ({ x: best.x + r[0] * e + u[0] * f, z: best.z + r[1] * e + u[1] * f });
  return { kind: 'wind', a: P(-half, 0), b: P(half, 0), marks: [P(0, L)], lap: P(0, -26) };
}
// how to sail a course, in words
export const inWords = c => { const g = [...new Map(c.legs.filter(l => !l.fin).map(l => [l.name, l])).values()], one = l => `${l.name.replace(/^./, q => q.toLowerCase())} on your ${l.side}`, L = g.map(one); return `Start by crossing the line heading ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(c.sd / 45) % 8]}. Go round with the ${L.length > 1 ? L.slice(0, -1).join(', the ') + ' and the ' + L[L.length - 1] : L[0]}. Then cross the line again to finish.`; };
