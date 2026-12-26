// Draws the air round the sail. Everything here comes from the airflow solver in src/air, which works out the wind on a 3D grid round the
// real shape of the sail as the boat moves. This file only hands it the sail and the wind, and turns what comes back into lines.
import * as THREE from 'three'; import { LiveAir, LEVELS, LINES, LN, STRIDE } from '../air/live.js'; import { DIM, KIND } from '../boat.js'; import bytes from '../air/air.wasm'; import workerSrc from 'air-worker';
const COST = LEVELS.map(h => (h / .25) ** -3.1); // work of each grid compared with the .25 m one
export class Flow {
  constructor() {
    const n = this.n = LINES * LN, g = this.g = new THREE.BufferGeometry(), I = []; for (let l = 0; l < LINES; l++) for (let k = 0; k < LN - 1; k++) { const o = (l * LN + k) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    this.pos = new Float32Array(n * 6); this.tan = new Float32Array(n * 6); this.aux = new Float32Array(n * 8); this.spin = new Float32Array(n * 2); g.setIndex(I); const A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); A('position', this.pos, 3); A('tan', this.tan, 3); A('aux', this.aux, 4); A('spin', this.spin, 1); for (let i = 0; i < n; i++) { this.aux[i * 8] = -1; this.aux[i * 8 + 4] = 1; }
    this.u = { ph: { value: 0 }, smoke: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'attribute vec3 tan;attribute vec4 aux;attribute float spin;uniform float smoke;varying vec4 vA;varying float vS;void main(){vA=aux;vS=spin;vec4 w=modelMatrix*vec4(position,1.);vec3 T=tan+vec3(1e-6),v=normalize(cameraPosition-w.xyz),s=normalize(cross(v,T));float d=distance(cameraPosition,w.xyz);w.xyz+=s*aux.x*mix(.006+.0012*d,.016+.0014*d,smoke);gl_Position=projectionMatrix*viewMatrix*w;}',
      // aux: side, strength, speed, seconds along the line. Bright pulses run along at the speed the air really has.
      fragmentShader: `varying vec4 vA;varying float vS;uniform float ph,smoke;void main(){float s=vA.z;vec3 c=s<1.?mix(vec3(.03,.16,1.),vec3(.86,.94,1.),smoothstep(.50,.98,s)):mix(vec3(.86,.94,1.),vec3(1.,.33,.0),smoothstep(1.02,1.28,s));c=mix(c,vec3(.72,.10,1.),smoothstep(1.8,6.,vS)*.92);
        float b=fract((vA.w-ph)*2.2);b=b*b*b*smoothstep(1.,.92,b);float e=1.-abs(vA.x);e=mix(smoothstep(0.,.5,e),e,smoke);float a=vA.y*e*mix(.46+.54*b,.66,smoke);if(a<.01)discard;gl_FragColor=vec4(c*mix(1.+.25*b,1.,smoke),a);
        #include <colorspace_fragment>
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.visible = false; this.sm = null; this.wait = 0; this.busy = false; this.level = 1; this.best = null; this.load = 0; this.over = 0; this.ready = false; this.reset = true; this.info = null;
  }
  open() { // a background worker where the browser allows one, otherwise a little work each frame
    this.opened = true; const local = () => { this.w = null; this.level = 0; WebAssembly.compile(bytes).then(m => { this.local = new LiveAir(m); this.ready = true; this.busy = false; }).catch(e => { this.failed = String(e); }); };
    try { const u = URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' })), w = this.w = new Worker(u); w.onmessage = e => { const r = e.data; if (r.ok) { this.ready = true; return; } if (r.fail) { w.terminate(); local(); return; } this.take(r); }; w.onerror = e => { e.preventDefault(); w.terminate(); local(); }; w.postMessage({ bytes }); } catch { local(); }
  }
  // on: { lines: draw them, smoke: as smoke, press: colour the sail }
  update(dt, b, model, on, top = 2) {
    const su = model.su; if (!on || b.state !== 'sail' || !b.tw) { this.mesh.visible = false; if (su.uPr) su.uPr.value = 0; this.reset = true; this.got = false; this.sm = null; return; } if (!this.opened) this.open(); this.top = top; this.mode = on.smoke ? 'smoke' : 'lines';
    const c = model.cloth.p, sm = this.sm || (this.sm = c.slice()), k = 1 - Math.exp(-dt / .12); for (let i = 0; i < sm.length; i++) sm[i] += (c[i] - sm[i]) * k; // the flutter of a few centimetres is finer than the grid can feel
    if (this.at && Math.hypot(b.p[0] - this.at[0], b.p[2] - this.at[1]) > 4) this.reset = true; this.at = [b.p[0], b.p[2]]; this.wait += dt; this.u.ph.value = (this.u.ph.value + dt) % 1000; this.mesh.position.set(b.p[0], 0, b.p[2]); this.mesh.visible = !!on.lines && !!this.got && this.shown === this.mode; if (su.uPr) su.uPr.value += ((on.press && this.got ? 1 : 0) - su.uPr.value) * Math.min(1, dt * 4 + (dt < 1e-4 ? 1 : 0)); if (this.shown !== this.mode && this.wait < 1e-3) this.wait = 1e-3;
    if (!this.ready || this.busy || this.wait < .012 && this.shown === this.mode) return; const R = b.R, cb = Math.cos(b.boom), sb = Math.sin(b.boom), ck = Math.cos(DIM.rake || 0), sk = Math.sin(DIM.rake || 0), w = new Float32Array(sm.length); for (let i = 0; i < w.length; i += 3) { const x = sm[i], y = sm[i + 1], z = sm[i + 2], X0 = x * cb + z * sb, X = DIM.mastX + X0 * ck - y * sk, Y = y * ck + X0 * sk, Z = -x * sb + z * cb; w[i] = R[0] * X + R[1] * Y + R[2] * Z; w[i + 1] = R[3] * X + R[4] * Y + R[5] * Z + b.p[1]; w[i + 2] = R[6] * X + R[7] * Y + R[8] * Z; }
    const m = { dt: this.wait, cloth: w, bv: [b.v[0], b.v[2]], tw: [b.tw[0], b.tw[1]], mode: this.mode, level: this.level, tall: KIND.vang ? 1 : 0, reset: this.reset }; this.sent = Math.min(.1, this.wait); this.wait = 0; this.reset = false; this.su = su; this.sail = model.sail; this.busy = true; if (this.w) this.w.postMessage(m, [w.buffer]); else this.take(this.local.update(m, 7));
  }
  take(r) { this.busy = false; this.info = r; this.got = true; this.shown = r.mode; this.pace(r); this.build(r); const a = this.sail.geometry.attributes.pr; if (a) { for (let i = 0; i < a.array.length; i++) a.array[i] += (r.press[i] - a.array[i]) * .35; a.needsUpdate = true; } }
  // pick the finest grid this computer can keep in step with real time
  pace(r) { if (!this.w || this.sent < .008) return; const l = r.ms / (this.sent * 1000); this.load += (l - this.load) * .05; this.seen = (this.seen || 0) + 1; if (this.best === null && this.seen > 60) { let q = 0; for (let i = 0; i <= Math.min(this.top, LEVELS.length - 1); i++) if (this.load * COST[i] / COST[this.level] < .6) q = i; this.best = q; if (q !== this.level) { this.level = q; this.load *= COST[q] / COST[r.level]; } this.seen = 0; } else if (this.best !== null && this.seen > 60 && this.level > 0) { this.over = this.load > .95 ? this.over + this.sent : 0; if (this.over > 3) { this.level--; this.over = 0; this.load *= COST[this.level] / COST[this.level + 1]; this.seen = 0; } } }
  build(r) {
    const { pos, tan, aux, spin } = this, v = r.verts, smoke = r.mode === 'smoke'; this.u.smoke.value = smoke ? 1 : 0;
    for (let l = 0; l < LINES; l++) { let last = 0; for (let i = 0; i < LN; i++) { const o = (l * LN + i) * STRIDE; if (v[o + 3] >= 0) last = i; }
      for (let i = 0; i < LN; i++) { const k = l * LN + i, live = v[k * STRIDE + 3] >= 0, o = (live ? k : l * LN + Math.min(i, last)) * STRIDE, p = (l * LN + Math.max(0, Math.min(i, last) - 1)) * STRIDE, n = (l * LN + Math.min(last, i + 1)) * STRIDE, q = k * 6, a = k * 8; const ok = v[o + 3] >= 0, y = ok ? v[o + 1] : -99;
        for (let s = 0; s < 6; s += 3) { pos[q + s] = v[o]; pos[q + s + 1] = y; pos[q + s + 2] = v[o + 2]; tan[q + s] = v[n] - v[p]; tan[q + s + 1] = v[n + 1] - v[p + 1]; tan[q + s + 2] = v[n + 2] - v[p + 2]; }
        let al = !live ? 0 : Math.min(1, i / 5) * Math.min(1, (last - i) / 14); if (smoke) al = !live ? 0 : Math.min(1, (LN - i) / 30) * Math.min(1, (i + 1) / 3) * Math.max(0, 1 - Math.max(0, v[o + 5] - 1.6) / 1.6) * Math.max(0, 1 - Math.max(0, v[(l * LN + Math.min(LN - 1, i + 1)) * STRIDE + 5] - 1.6) / 1.6);
        aux[a + 1] = aux[a + 5] = al; aux[a + 2] = aux[a + 6] = v[o + 3]; aux[a + 3] = aux[a + 7] = v[o + 4]; spin[k * 2] = spin[k * 2 + 1] = v[o + 6]; } }
    for (const k of ['position', 'tan', 'aux', 'spin']) this.g.attributes[k].needsUpdate = true;
  }
}
