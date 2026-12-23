// Airflow round the sail, worked out in the boat's own frame.
//  * streamlines: a vortex-panel solution on four sail sections, turned until its circulation matches the lift the sailing model
//    is actually producing there (that turn is the downwash of a finite sail)
//  * violet coils: the trailing vortices from the peak and from the boom, with the same circulation (Kutta-Joukowski, G = L / rho V)
//  * pink eddies: once a section stalls, vortices leave the luff and the leech in turn at the usual bluff-body rate (Strouhal .19).
//    Their timing and size are physical estimates; their exact shape is an illustration, not a solved turbulent flow.
import * as THREE from 'three'; import { STRIP, NS, DIM, D2R, RHOA, twistAt } from '../boat.js'; import { profile } from '../wind.js';
const NP = 10, HY = DIM.luff * Math.sin(DIM.aLuff), YS = [1.55, 2.45, 3.35, 4.25], NOFF = 9, SN = 58, SDS = .19, HN = 88, HDS = .1, NH = 12, NE = 10, EN = 22, LV = [1.7, 2.6, 3.5], TAU = 6.2831853;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const at = (y, k) => { const f = clamp((y - DIM.tackY) / HY * NS - .5, 0, NS - 1.001), i = f | 0; return lerp(k(i), k(i + 1), f - i); };   // read a per-strip value at height y
const LE = STRIP.map(s => s.le), CH = STRIP.map(s => s.c);
export class Flow {
  constructor() {
    const L = this.lines = []; let n = 0; const add = (kind, count, pts) => { for (let i = 0; i < count; i++) { L.push({ kind, o: n, n: pts }); n += pts; } }; add('s', YS.length * NOFF, SN); add('h', NH, HN); add('e', NE * LV.length * 2, EN); this.n = n;
    this.X = new Float32Array(n * 3); this.pos = new Float32Array(n * 6); this.tan = new Float32Array(n * 6); this.aux = new Float32Array(n * 8); const I = [], g = this.g = new THREE.BufferGeometry(); for (const l of L) for (let k = 0; k < l.n - 1; k++) { const o = (l.o + k) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    g.setIndex(I); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tan', new THREE.BufferAttribute(this.tan, 3)); g.setAttribute('aux', new THREE.BufferAttribute(this.aux, 4)); for (let i = 0; i < n; i++) { this.aux[i * 8] = -1; this.aux[i * 8 + 4] = 1; }
    this.u = { ph: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'attribute vec3 tan;attribute vec4 aux;varying vec4 vA;void main(){vA=aux;vec4 w=modelMatrix*vec4(position,1.);vec3 T=mat3(modelMatrix)*tan+vec3(1e-6),v=normalize(cameraPosition-w.xyz),s=normalize(cross(v,T));float d=distance(cameraPosition,w.xyz);w.xyz+=s*aux.x*(.007+.0012*d)*(aux.z<-1.5?1.5:aux.z<0.?1.3:1.);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec4 vA;uniform float ph;void main(){float t=vA.z;vec3 c;float b=fract(vA.w-ph);b=b*b*b*smoothstep(1.,.93,b);
 if(t<-1.5){c=vec3(1.7,.28,.62);b=.55;}else if(t<0.){c=vec3(.92,.42,1.9);}else{vec3 slow=vec3(.06,.30,1.5),mid=vec3(1.15),fast=vec3(1.8,.58,.04);c=t<1.?mix(slow,mid,smoothstep(.55,.98,t)):mix(mid,fast,smoothstep(1.02,1.45,t));}
 float e=1.-smoothstep(.45,1.,abs(vA.x));float a=vA.y*e*(.30+.70*b);if(a<.004)discard;gl_FragColor=vec4(c*(.8+.6*b),a);}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false;
    this.S = YS.map(y => ({ y, x: new Float64Array(NP), z: new Float64Array(NP), G: new Float64Array(NP), le: at(y, i => LE[i]), c: at(y, i => CH[i]) })); this.v3 = [0, 0, 0]; this.gam = 0; this.ed = []; this.shed = 0; this.side = 1; this.rnd = Array.from({ length: YS.length * NOFF }, (_, i) => (i * .618) % 1); this.fs = 0;
  }
  // unknown vortex strengths that make each section a streamline
  solve(b, dt) {
    const R = b.R, tw = b.tw; this.sg = b.boom > 0 ? 1 : -1; this.boom = b.boom; this.load = Math.min(1, b.load); this.fill = b.fill; this.cam = .095 * clamp(Math.abs(b.fill), .12, 1) * this.sg; let gm = 0, stall = 0;
    const wind = h => { const p = profile(h), x = tw[0] * p - b.v[0], z = tw[1] * p - b.v[2]; return [R[0] * x + R[6] * z, R[2] * x + R[8] * z]; };
    { const w = wind(3); this.V0 = Math.hypot(w[0], w[1]) + .02; this.ex = w[0] / this.V0; this.ez = w[1] / this.V0; }
    for (const s of this.S) {
      const w = wind(s.y), V = Math.hypot(w[0], w[1]) + .02, B = this.ang(s.y), cB = Math.cos(B), sB = Math.sin(B), P = u => { const m = s.le + u * s.c, h = this.cam * s.c * 4 * u * (1 - u); return [DIM.mastX - m * cB + h * sB, m * sB + h * cB]; }; s.vx = w[0]; s.vz = w[1]; s.V = V;
      const al = Math.abs(at(s.y, i => b.strip[i].a)), st = clamp((al - 18) / 14, 0, 1); s.st += (st - (s.st || 0)) * 1; s.st = st; s.lu = clamp(1 - al / 6, 0, 1); stall = Math.max(stall, st * (s.y < 3 ? 1 : .6)); s.al = al;
      const gs = at(s.y, i => { const q = b.strip[i], a = q.a * D2R, bb = this.ang(STRIP[i].y), c = Math.cos(a), d = Math.sin(a), ux = -c * Math.cos(bb) + d * Math.sin(bb), uz = c * Math.sin(bb) + d * Math.cos(bb); return -(q.f[0] * -uz + q.f[2] * ux) / (RHOA * Math.max(.4, q.v) * HY / NS); }); s.g = s.g === undefined ? gs : s.g + (gs - s.g) * Math.min(1, dt * 8);
      const nx = [], nz = [], cx = [], cz = []; for (let i = 0; i < NP; i++) { const v = P((i + .25) / NP), q = P((i + .75) / NP), a0 = P((i + .6) / NP), a1 = P((i + .9) / NP), tx = a1[0] - a0[0], tz = a1[1] - a0[1], l = Math.hypot(tx, tz); s.x[i] = v[0]; s.z[i] = v[1]; cx.push(q[0]); cz.push(q[1]); nx.push(-tz / l); nz.push(tx / l); }
      const A = []; for (let i = 0; i < NP; i++) { const r = new Float64Array(NP + 2); for (let j = 0; j < NP; j++) { const dx = cx[i] - s.x[j], dz = cz[i] - s.z[j], q = TAU * (dx * dx + dz * dz); r[j] = (-dz * nx[i] + dx * nz[i]) / q; } r[NP] = -nx[i]; r[NP + 1] = -nz[i]; A.push(r); }
      for (let i = 0; i < NP; i++) { let p = i; for (let k = i + 1; k < NP; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; const d = A[i][i] || 1e-9; for (let k = 0; k < NP; k++) if (k !== i) { const f = A[k][i] / d; if (f) for (let m = i; m < NP + 2; m++) A[k][m] -= f * A[i][m]; } }
      let Sx = 0, Sz = 0; for (let i = 0; i < NP; i++) { const d = A[i][i] || 1e-9; Sx += A[i][NP] / d; Sz += A[i][NP + 1] / d; } const th = Math.atan2(w[1], w[0]), M = Math.hypot(Sx, Sz), ph = Math.atan2(Sz, Sx), ac = Math.acos(clamp(s.g / (V * M), -1, 1)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)); let e1 = wr(ph + ac - th), e2 = wr(ph - ac - th), e = Math.abs(e1) < Math.abs(e2) ? e1 : e2; e = clamp(e, -.42, .42) * (1 - s.st);
      const ox = V * Math.cos(th + e), oz = V * Math.sin(th + e); let sum = 0; for (let i = 0; i < NP; i++) { const d = A[i][i] || 1e-9; s.G[i] = (A[i][NP] * ox + A[i][NP + 1] * oz) / d; sum += s.G[i]; } const k = Math.abs(sum) > 1e-3 ? clamp(s.g / sum, .03, 1) : 1; for (let i = 0; i < NP; i++) s.G[i] *= k; s.dx = ox - w[0]; s.dz = oz - w[1]; const m = P(.5); s.mx = m[0]; s.mz = m[1]; if (Math.abs(s.g) > Math.abs(gm)) gm = s.g;
    }
    this.gam += (gm - this.gam) * Math.min(1, dt * 5); this.stall = stall; const tip = (m, y) => { const B = this.ang(y); return [DIM.mastX - m * Math.cos(B), y, m * Math.sin(B)]; }; this.top = tip(-DIM.tackFwd + HY / Math.tan(DIM.aLuff), DIM.tackY + HY); this.bot = tip(-DIM.tackFwd + DIM.foot * .97, DIM.tackY + DIM.foot * Math.sin(DIM.aFoot) - .03);
  }
  ang(y) { return this.boom + twistAt(clamp((y - DIM.tackY) / HY, 0, 1), this.load) * this.fill; }
  vel(x, y, z, o) {
    const f = clamp((y - YS[0]) / (YS[1] - YS[0]), 0, YS.length - 1.001), i = f | 0, w = f - i, top = DIM.tackY + HY, fall = y > top ? Math.exp(-(y - top) * 2.2) : y < DIM.tackY ? Math.exp(-(DIM.tackY - y) * 2.2) : 1; let X = 0, Y = 0, Z = 0; const ex = this.ex, ez = this.ez;
    for (let h = 0; h < 2; h++) {
      const s = this.S[i + h], k = h ? w : 1 - w; if (k < .001) continue; let ux = s.vx, uz = s.vz; const rx = x - s.mx, rz = z - s.mz, al = rx * ex + rz * ez, ac = -rx * ez + rz * ex, dw = fall / (1 + Math.exp(-(al + 1.3) * 1.7)) * Math.exp(-ac * ac / 9); ux += s.dx * dw; uz += s.dz * dw;
      for (let j = 0; j < NP; j++) { const dx = x - s.x[j], dz = z - s.z[j], q = s.G[j] * fall / (TAU * (dx * dx + dz * dz + .006)); ux -= dz * q; uz += dx * q; }
      const wk = Math.max(s.st, .35 * s.lu); if (wk > .02 && al > -.2 * s.c) { const wd = s.c * (.5 * Math.sin(Math.min(1.57, s.al * D2R)) + .06) + .09 * Math.max(0, al), q = Math.abs(ac) / wd; if (q < 1) { const d = .72 * wk * (1 - q * q) * Math.exp(-Math.max(0, al) / 5) * fall; ux -= s.vx * d; uz -= s.vz * d; } }
      X += ux * k; Z += uz * k;
    }
    const ls = -Math.sign(this.gam) || 1, G = Math.abs(this.gam); for (let t = 0; t < 2; t++) { const P = t ? this.bot : this.top, dx = x - P[0], dy = y - P[1], dz = z - P[2], s = dx * ex + dz * ez, q = -dx * ez + dz * ex, r2 = q * q + dy * dy; if (r2 > 4 || s < -1.5) continue; const rc = .20 + .022 * Math.max(0, s), on = .5 * (1 + s / Math.sqrt(s * s + r2 + .01)) * (.4 + .6 * (1 - Math.exp(-Math.max(0, s) / 1.4))), K = G * on / TAU * (1 - Math.exp(-r2 / (rc * rc))) / (r2 + 1e-5) * Math.exp(-r2 / 1.6) * (t ? -1 : 1) * ls; X += K * dy * -ez; Z += K * dy * ex; Y -= K * q; }
    for (const d of this.ed) { const l = clamp((y - LV[0]) / (LV[1] - LV[0]), 0, 1.999), a = l | 0, m = l - a, dx = x - lerp(d.p[a][0], d.p[a + 1][0], m), dz = z - lerp(d.p[a][1], d.p[a + 1][1], m), r2 = dx * dx + dz * dz; if (r2 > 3.5) continue; const rc = .16 + .10 * d.t, q = d.G * d.a * fall / TAU * (1 - Math.exp(-r2 / (rc * rc))) / (r2 + 1e-5) * Math.exp(-r2 / 1.2); X -= dz * q; Z += dx * q; }
    o[0] = X; o[1] = Y; o[2] = Z; return o;
  }
  // which side of the cloth a point is on; 0 when it is off the sail
  sideOf(x, y, z, fix) { if (y < DIM.tackY || y > DIM.tackY + HY) return 0; const B = this.ang(y), cB = Math.cos(B), sB = Math.sin(B), dx = x - DIM.mastX, le = at(y, i => LE[i]), c = Math.max(.1, at(y, i => CH[i])), u = (-dx * cB + z * sB - le) / c; if (u < 0 || u > 1) return 0; const n = dx * sB + z * cB - this.cam * c * 4 * u * (1 - u); if (fix && n * fix < .03) { const d = .03 * fix - n; this.v3[0] = x + d * sB; this.v3[2] = z + d * cB; return fix; } return n > 0 ? 1 : -1; }
  trace(l, x, y, z, ds, kind, alpha, off) {
    const { X, aux, V0 } = this, o = [0, 0, 0]; let tau = 0, a = alpha, sd = 0; const k0 = V0 / 1.5;
    for (let k = 0; k < l.n; k++) {
      this.vel(x, y, z, o); const v = Math.hypot(o[0], o[1], o[2]) + 1e-4, i = l.o + k, j = i * 3; X[j] = x; X[j + 1] = y; X[j + 2] = z; const fd = Math.min(1, k / 5) * Math.min(1, (l.n - 1 - k) / 14); for (let e = 0; e < 2; e++) { const q = i * 8 + e * 4; aux[q + 1] = a * fd; aux[q + 2] = kind < 0 ? kind : v / V0; aux[q + 3] = tau * k0 + off; }
      if (v < .07 * V0) { a = 0; continue; } const h = ds / v / 2; this.vel(x + o[0] * h, y + o[1] * h, z + o[2] * h, o); const v2 = Math.hypot(o[0], o[1], o[2]) + 1e-4; let nx = x + o[0] / v2 * ds, ny = y + o[1] / v2 * ds, nz = z + o[2] / v2 * ds; tau += ds / v2;
      if (kind >= 0) { const s = this.sideOf(nx, ny, nz, 0); if (s && sd && s !== sd) { this.v3[0] = nx; this.v3[2] = nz; this.sideOf(nx, ny, nz, sd); nx = this.v3[0]; nz = this.v3[2]; } else sd = s; } if (ny < .12) ny = .12; x = nx; y = ny; z = nz;
    }
  }
  eddies(b, dt) {
    const s = this.S[1], V = this.V0, ex = this.ex, ez = this.ez, w = s.c * Math.max(.25, Math.sin(Math.min(1.57, s.al * D2R))); for (const d of this.ed) { d.t += dt; for (const p of d.p) { p[0] += ex * V * .72 * dt; p[1] += ez * V * .72 * dt; } d.a = Math.min(1, d.t * 6) * Math.exp(-d.t / 2.2) * Math.min(1, Math.max(0, (9 - d.t * V * .72) / 3)); d.r += dt * d.G / (TAU * .11) * .55; } this.ed = this.ed.filter(d => d.a > .03 || d.t < .3);
    if (this.stall < .25) return; const f = .19 * V / w; this.shed += f * 2 * dt; if (this.shed < 1) return; this.shed = 0; this.side = -this.side; const p = LV.map(y => { const B = this.ang(y), le = at(y, i => LE[i]), c = at(y, i => CH[i]), m = le + (this.side > 0 ? 0 : c); return [DIM.mastX - m * Math.cos(B) + ex * .2, m * Math.sin(B) + ez * .2]; }), lat = -(p[1][0] - s.mx) * ez + (p[1][1] - s.mz) * ex, G = clamp(.40 * V * w * 1.6, .3, 9) * this.stall;
    this.ed.push({ p, G: -Math.sign(lat || 1) * G, t: 0, a: .01, r: Math.random() * 6, w }); if (this.ed.length > NE) this.ed.shift();
  }
  update(dt, b) {
    if (!b.tw || b.state !== 'sail') { this.mesh.visible = false; this.ed.length = 0; return; } dt = Math.min(dt, .05); this.mesh.visible = true; this.solve(b, dt); this.eddies(b, dt); const { lines, X, pos, tan, aux } = this, R = b.R, p = b.p; this.mesh.matrix.set(R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2], 0, 0, 0, 1); this.mesh.matrixWorldNeedsUpdate = true; this.u.ph.value = (this.u.ph.value + dt * this.V0 / 1.5) % 1000;
    const { ex, ez } = this, g = Math.abs(this.gam), va = clamp(g / 1.6, 0, 1); let q = 0;
    for (let h = 0; h < YS.length; h++) for (let k = 0; k < NOFF; k++) { const s = this.S[h], n = k - (NOFF - 1) / 2, off = Math.sign(n) * (.15 * Math.abs(n) + .05 * n * n), i = h * NOFF + k; this.trace(lines[q++], s.mx - ex * 3.4 - ez * off, YS[h], s.mz - ez * 3.4 + ex * off, SDS, 0, .85, this.rnd[i]); }
    for (let k = 0; k < NH; k++) { const P = k < NH / 2 ? this.top : this.bot, a = k / (NH / 2) * TAU, r = k & 1 ? .11 : .27, c = Math.cos(a) * r; this.trace(lines[q++], P[0] + ex * .02 - ez * c, P[1] + Math.sin(a) * r, P[2] + ez * .02 + ex * c, HDS, -1, va, k * .31); }
    for (let k = 0; k < NE; k++) { const d = this.ed[k]; for (let h = 0; h < LV.length; h++) for (let m = 0; m < 2; m++) { const l = lines[q++], cs = d ? clamp(at(LV[h], i => CH[i]) / at(LV[1], i => CH[i]), .4, 1.3) : 1, rm = d ? Math.min(.75, .16 + .30 * d.t + .10 * d.w) * cs : 0, sg = d ? Math.sign(d.G) : 1; for (let j = 0; j < l.n; j++) { const f = j / (l.n - 1), i = l.o + j, r = rm * (.06 + .94 * f), a = d ? d.r + m * Math.PI + h * .5 - sg * f * 5.2 : 0; X[i * 3] = d ? d.p[h][0] + Math.cos(a) * r : 0; X[i * 3 + 1] = LV[h] + (d ? .05 * Math.sin(a) : 0); X[i * 3 + 2] = d ? d.p[h][1] + Math.sin(a) * r : 0; for (let e = 0; e < 2; e++) { const w = i * 8 + e * 4; aux[w + 1] = d ? d.a * Math.min(1, f * 5) * (1 - f * f * f) : 0; aux[w + 2] = -2; aux[w + 3] = 0; } } } }
    for (const l of lines) for (let k = 0; k < l.n; k++) { const i = l.o + k, a = (l.o + Math.max(0, k - 1)) * 3, c = (l.o + Math.min(l.n - 1, k + 1)) * 3, j = i * 3, tx = X[c] - X[a], ty = X[c + 1] - X[a + 1], tz = X[c + 2] - X[a + 2]; for (let e = 0; e < 2; e++) { const v = i * 6 + e * 3; pos[v] = X[j]; pos[v + 1] = X[j + 1]; pos[v + 2] = X[j + 2]; tan[v] = tx; tan[v + 1] = ty; tan[v + 2] = tz; } }
    for (const k of ['position', 'tan', 'aux']) this.g.attributes[k].needsUpdate = true;
  }
}
