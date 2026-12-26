// The other boats in a race, with their name tags, and the start line with a flagged buoy at each end.
import * as THREE from 'three'; import { BoatModel } from './boatmodel.js'; import { Geo, M, worldMat } from './build.js'; import { marker } from './village.js'; import { KIND } from '../boat.js';
function tag(name, css) { // a small label that stays the same size on screen
  const c = document.createElement('canvas'), x = c.getContext('2d'), F = '600 40px Barlow,sans-serif'; x.font = F; const w = c.width = Math.ceil(x.measureText(name).width) + 40; c.height = 56; x.font = F; x.fillStyle = 'rgba(9,27,41,.62)'; x.beginPath(); x.roundRect(0, 0, w, 56, 12); x.fill(); x.fillStyle = css; x.fillRect(0, 48, w, 8); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, w / 2, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, sizeAttenuation: false })); s.w = w / 56; s.renderOrder = 40; s.center.set(.5, 0); return s;
}
export class Fleet {
  constructor(W, race) {
    this.W = W; this.race = race; this.over = new THREE.Group(); this.list = race.all.filter(q => q !== race.me).map(q => { const m = new BoatModel(W.Q, { fleet: true, col1: q.col1, col2: q.col2, pfd: q.pfd, num: 11 + (q.name.length * 37 + q.col1) % 88 }), t = tag(q.name, q.css); W.scene.add(m.g); this.over.add(t); return { q, m, t, b: q.boat }; });
    W.scene.add(this.over); W.noReflect.push(this.over);
  }
  update(dt, cam, t) {
    const C = cam.position, k = cam.fov / 50; for (const f of this.list) { const p = f.b.p, R = f.b.R, d = f.m.far = Math.hypot(p[0] - C.x, p[1] - C.y, p[2] - C.z); f.m.update(dt, f.b, 'x'); f.m.g.updateMatrixWorld(true); const up = f.b.state === 'sail' ? KIND.tall : 1.6; f.t.position.set(p[0] + R[1] * up, p[1] + Math.max(1.4, R[4] * up) + .15 + d * .004, p[2] + R[7] * up); const s = .030 * k * (d > 90 ? .82 : 1); f.t.scale.set(s * f.t.w, s, 1); f.t.material.opacity = Math.min(1, Math.max(0, (d - 7) / 5)) * (d > 260 ? .7 : 1); }
  }
  dispose() { const { W } = this, kill = o => o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); for (const f of this.list) { W.scene.remove(f.m.g); kill(f.m.g); } W.scene.remove(this.over); kill(this.over); W.noReflect.splice(W.noReflect.indexOf(this.over), 1); W.fleet = null; }
}
// the start and finish line; it's there whether or not a race is on
export class Line {
  constructor(W) {
    this.W = W; const flag = new Geo(); flag.bar([0, .9, 0], [0, 3.1, 0], .022, 0xf4f4f0, 0, 8); flag.poly([[0, 2.45, 0], [.75, 2.5, .04], [.75, 3.0, .04], [0, 3.05, 0]], 0xf26a1b, 0); this.ends = [0xf26a1b, 0xf4f4f0].map(col => { const g = new THREE.Group(), b = marker(col); b.scale.setScalar(.72); g.add(b); g.add(new THREE.Mesh(flag.geo(), worldMat())); W.scene.add(g); return g; });
    const n = this.n = 48, ge = this.ge = new THREE.BufferGeometry(), I = []; for (let i = 0; i < n; i++) I.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); ge.setIndex(I); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3)); ge.setAttribute('d', new THREE.BufferAttribute(new Float32Array((n + 1) * 4), 2));
    this.line = new THREE.Mesh(ge, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Vector3(1.4, 1.4, 1.35) } }, vertexShader: 'attribute vec2 d;varying vec2 v;void main(){v=d;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec3 c;void main(){float a=smoothstep(.36,.32,abs(fract(v.x/2.)-.5))*smoothstep(1.,.6,abs(v.y))*.85;if(a<.02)discard;gl_FragColor=vec4(c,a);}' })); this.line.frustumCulled = false; this.line.renderOrder = 28; W.scene.add(this.line); W.noReflect.push(this.line);
  }
  // c: the course; col: colour of the dashed line; wd: where the wind comes from, for the flags
  update(cam, t, c, col, wd) {
    const C = cam.position, wv = this.W.waves, far = Math.hypot(C.x - c.o.x, C.z - c.o.z), n = this.n; this.line.visible = far < 420; this.line.material.uniforms.c.value.set(...col); if (this.half !== c.half) { this.half = c.half; const u = this.ge.attributes.d, A = u.array; for (let i = 0; i <= n; i++) { A[4 * i] = A[4 * i + 2] = i / n * c.half * 2; A[4 * i + 1] = -1; A[4 * i + 3] = 1; } u.needsUpdate = true; }
    const P = this.ge.attributes.position, A = P.array, w = .09 + far * .0016; for (let i = 0; i <= n; i++) { const q = i / n, x = c.pin.x + (c.com.x - c.pin.x) * q, z = c.pin.z + (c.com.z - c.pin.z) * q, y = (far < 120 ? wv.height(x, z, .8) : .03) + .06 + far * .0006, o = i * 6; A[o] = x - c.u[0] * w; A[o + 1] = y; A[o + 2] = z - c.u[1] * w; A[o + 3] = x + c.u[0] * w; A[o + 4] = y; A[o + 5] = z + c.u[1] * w; } P.needsUpdate = true; this.ends.forEach((g, i) => { const p = i ? c.com : c.pin; g.position.set(p.x, wv.height(p.x, p.z, .8), p.z); g.rotation.set(0, -(wd + 100) * Math.PI / 180, .05 * Math.sin(t * 1.3 + i)); });
  }
}
