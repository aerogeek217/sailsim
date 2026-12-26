// Physically based clear-sky colour plus ray-marched fair-weather cumulus, baked into a panorama a slice at a time.
import * as THREE from 'three'; import { U, GLSL, FSQ, pass, rt, half, BODY } from './common.js'; import { rng } from '../wind.js';
function noise3D(N) {
  const out = new Uint8Array(N * N * N * 2), r = rng(77);
  const worley = f => { const p = new Float32Array(f * f * f * 3); for (let i = 0; i < p.length; i++) p[i] = r(); return (x, y, z) => { x *= f; y *= f; z *= f; const ix = x | 0, iy = y | 0, iz = z | 0; let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const X = ix + a, Y = iy + b, Z = iz + c, k = (((Z + f) % f) * f * f + ((Y + f) % f) * f + (X + f) % f) * 3, dx = X + p[k] - x, dy = Y + p[k + 1] - y, dz = Z + p[k + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a = worley(4), b = worley(8), c = worley(16);
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, w = z / N, A = a(u, v, w), B = b(u, v, w), C = c(u, v, w); out[i++] = 255 * Math.min(1, A * .6 + B * .28 + C * .12); out[i++] = 255 * Math.min(1, B * .62 + C * .38); }
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// Cloud map: every cloud is a cluster of domes on a common flat base, so tops billow and edges taper.
export const CT = 512, CKM = 11000;
export function cloudMap(cover) {
  const T = new Float32Array(CT * CT), r = rng(2024), px = CKM / CT, n = Math.round(150 * cover), C = []; let tries = 0; while (C.length < n && tries++ < 5000) { const x = r() * CKM, z = r() * CKM, R = 210 + 620 * Math.pow(r(), 1.8), w = (a, b) => { let d = Math.abs(a - b); return Math.min(d, CKM - d); }; if (C.some(c => Math.hypot(w(c.x, x), w(c.z, z)) < (c.R + R) * .95)) continue; C.push({ x, z, R }); }
  for (const c of C) { const el = 1.1 + r() * .7, th = r() * 3.14, m = 9 + Math.round(c.R / 38); for (let k = 0; k < m; k++) { const a = r() * 6.283, q = Math.sqrt(r()) * (k < 3 ? .35 : 1), lx = Math.cos(a) * q * c.R * .82 * el, lz = Math.sin(a) * q * c.R * .82 / el, x = c.x + lx * Math.cos(th) - lz * Math.sin(th), z = c.z + lx * Math.sin(th) + lz * Math.cos(th), R = c.R * (.20 + .34 * r()) * (1.15 - .45 * q), hk = .95 + .35 * (1 - q), i0 = Math.floor((x - R) / px), i1 = Math.ceil((x + R) / px), j0 = Math.floor((z - R) / px), j1 = Math.ceil((z + R) / px); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = ((i * px - x) ** 2 + (j * px - z) ** 2) / (R * R); if (d >= 1) continue; const h = Math.sqrt(1 - d) * R * hk, o = ((j % CT + CT) % CT) * CT + ((i % CT) + CT) % CT; const p = T[o], s = 60; T[o] = p > 0 ? Math.max(p, h) + Math.max(0, s - Math.abs(p - h)) ** 2 / (4 * s) : h; } } }
  return T;
}
const ATM = /* glsl */`
const float RE=6360e3,RA=6420e3; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6); const float SUNI=6.6;
vec2 rsi(vec3 o,vec3 d,float R){float b=dot(o,d),c=dot(o,o)-R*R,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 sunT(vec3 p,vec3 s,float bm){float L=rsi(p,s,RA).y/6.;vec3 od=vec3(0);for(int i=0;i<6;i++){float h=max(0.,length(p+s*L*(float(i)+.5))-RE);od+=(BR*exp(-h/8000.)+bm*1.1*exp(-h/1200.)+vec3(.65e-6,1.881e-6,.085e-6)*max(0.,1.-abs(h-25e3)/15e3))*L;}return exp(-od);}
vec3 atmos(vec3 d,vec3 s,float bm){vec3 o=vec3(0.,RE+300.,0.);d.y=max(d.y,.004);d=normalize(d);float L=rsi(o,d,RA).y/24.,mu=dot(d,s);vec3 T=vec3(1),r=vec3(0),m=vec3(0),ms=vec3(0);
 for(int i=0;i<24;i++){vec3 p=o+d*L*(float(i)+.5);float h=max(0.,length(p)-RE),hr=exp(-h/8000.),hm=exp(-h/1200.);vec3 ex=BR*hr+bm*1.1*hm+vec3(.65e-6,1.881e-6,.085e-6)*max(0.,1.-abs(h-25e3)/15e3);vec3 st=sunT(p,s,bm);vec3 a=T*(1.-exp(-ex*L))/max(ex,1e-12);r+=a*hr*st;m+=a*hm*st;ms+=a*(BR*hr+bm*hm)*(.035+.05*max(0.,s.y));T*=exp(-ex*L);}
 float g=.76,pr=.0596831*(1.+mu*mu),pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));return SUNI*1.45*(r*BR*pr+m*bm*pm+ms*.55);}
`;
export class Sky {
  constructor(renderer, q) {
    this.r = renderer; this.W = q.pano; this.H = q.pano / 4; this.elev = 52; this.azim = 215; this.cover = .40; this.hazy = 1; this.off = new THREE.Vector2(.11, .23);
    const o = { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }; this.front = rt(this.W, this.H, o); this.back = rt(this.W, this.H, o); this.mix = rt(this.W, this.H, o);
    this.n3 = noise3D(q.noise3 || 64); this.setCover(this.cover); this.tile = -1; this.nT = q.skyTiles;
    this.m = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, uniforms: { ...U, n3: { value: this.n3 }, uCover: { value: .5 }, uBM: { value: 4e-6 }, uSunN: { value: new THREE.Vector3() }, uOff: { value: this.off }, uSteps: { value: q.cloudSteps } }, fragmentShader: GLSL + ATM + /* glsl */`
varying vec2 vUv;uniform sampler3D n3;uniform float uCover,uBM;uniform vec3 uSunN;uniform vec2 uOff;uniform int uSteps;
const float H0=1150.,H1=1980.;
float dens(vec3 p,float alt,bool hi){float y=alt-H0;if(y<-30.||y>820.)return 0.;float T=textureLod(uCloud,p.xz/11000.+uOff,0.).r;if(T<=1.)return 0.;vec3 q=p;q.y=y;float b=textureLod(n3,q/1500.,0.).r;T*=.80+.5*b;float d=clamp((T-y)/95.,0.,1.)*smoothstep(-8.,34.,y+(b-.6)*50.);if(d<=0.)return 0.;float e=textureLod(n3,q/560.+vec3(.2),0.).g;d=d-(1.-e)*.95*(1.-d*.62);if(d<=0.)return 0.;if(hi){float f=textureLod(n3,q/170.,0.).g;d-=(1.-f)*.42*(1.-d*.7);}return clamp(d*2.2,0.,1.);}
float hg(float m,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){float az=(vUv.x-.5)*6.2831853,v=clamp((vUv.y-.001)/.998,0.,1.),el=v*v*1.5707963;vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));vec3 sky=atmos(d,uSunN,uBM);vec3 o=vec3(0.,RE,0.);vec3 st=sunT(o+vec3(0,1500.,0),uSunN,uBM)*SUNI*(.32);
 float t0=rsi(o,d,RE+H0).y,t1=rsi(o,d,RE+H1).y;t1=min(t1,t0+9000.);vec3 col=vec3(0);float T=1.,tw=0.,tm=0.;
 if(t0<60000.){int N=uSteps;float ds=(t1-t0)/float(N);float j=.2+.6*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float mu=dot(d,uSunN);float ph=mix(hg(mu,.72),hg(mu,-.18),.45)*4.+.62;
  for(int i=0;i<N;i++){float t=t0+ds*(float(i)+j);vec3 p=d*t;float alt=length(o+p)-RE;float x=dens(p,alt,true);if(x>.003){float sh=0.,l=42.;for(int k=0;k<5;k++){vec3 q=p+uSunN*l;sh+=dens(q,length(o+q)-RE,k<1)*l*.8;l*=1.7;}
    float be=exp(-sh*.0095)*.72+exp(-sh*.0021)*.36;float h=clamp((alt-H0)/450.,0.,1.);float pw=1.;vec3 li=st*2.15*be*ph*pw+uSkyUp*mix(.50,1.25,h)+uGnd*.45*(1.-h);float a=1.-exp(-x*ds*.028);col+=T*a*li;tw+=T*a;tm+=T*a*t;T*=1.-a;if(T<.015)break;}}}
 float far=tw>0.?tm/tw:0.;float hz=1.-exp(-far/26000.);col=mix(col,sky*(1.-T),hz);
 // thin high cirrus
 vec2 cq=d.xz/max(.08,d.y+.06);float ci=smoothstep(.48,.95,fbm(cq*vec2(.55,1.5)+uOff*4.))*.17*smoothstep(.03,.25,d.y);sky=mix(sky,st*1.05+uSkyUp*.4,ci);
 gl_FragColor=vec4(min(sky*T+col,vec3(20.)),1.);}` });
    this.mixM = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 } }, fragmentShader: 'varying vec2 vUv;uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=mix(textureLod(a,vUv,0.),textureLod(b,vUv,0.),k);}' });
    // sky dome drawn behind everything
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uDisk: { value: 1 } }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: GLSL + 'varying vec3 vD;uniform float uDisk;void main(){vec3 d=normalize(vD);vec3 dd=d;if(d.y>.01){vec2 q=vec2(atan(d.z,d.x)*60.,asin(d.y)*75.);dd=normalize(d+.0021*vec3(fbm(q)-.5,fbm(q+31.)-.5,fbm(q+57.)-.5)*2.);}vec3 c=skyDir(dd,0.);if(d.y<0.)c=mix(c,uGnd,smoothstep(0.,-.12,d.y));float m=dot(d,uSunDir);c+=uDisk*uSun*(smoothstep(.99995,.99999,m)*60.+pow(max(m,0.),1800.)*1.2+pow(max(m,0.),180.)*.10);gl_FragColor=vec4(c,1.);}' })); this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envDome = this.dome.clone(); { const { side, depthWrite, vertexShader, fragmentShader } = this.dome.material; this.envDome.material = new THREE.ShaderMaterial({ side, depthWrite, vertexShader, fragmentShader, uniforms: { ...U, uDisk: { value: 0 } } }); } this.envScene.add(this.envDome);
    U.uPano.value = this.front.texture; this.k = 1;
  }
  setCover(c) { this.cover = c; const T = this.cmap = cloudMap(c), t = new THREE.DataTexture(half(T), CT, CT, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; if (U.uCloud.value) U.uCloud.value.dispose(); U.uCloud.value = t; }
  shade(x, z, y = 0) { const d = U.uSunDir.value, k = (1150 - y) / Math.max(.15, d.y), f = v => ((v - Math.floor(v)) * CT) | 0, o = U.uCloudOff.value; const T = this.cmap[f((z + d.z * k) / CKM + o.y) * CT + f((x + d.x * k) / CKM + o.x)], t = Math.min(1, Math.max(0, (T - 25) / 150)); return 1 - .66 * t * t * (3 - 2 * t); }
  sunVec() { const e = this.elev * Math.PI / 180, a = this.azim * Math.PI / 180; return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)); }
  // light colours computed on the CPU from the same atmosphere
  light() {
    const s = this.sunVec(), T = [5.8e-6, 13.5e-6, 33.1e-6].map((b, i) => { const am = 1 / (Math.max(.02, s.y) + .15 * Math.pow(Math.max(.5, 3.885 + this.elev), -1.253) * 5), bm = 4e-6 * this.hazy; return Math.exp(-(b * 8000 + bm * 1.1 * 1200 + [.65e-6, 1.881e-6, .085e-6][i] * 15000) * Math.min(am, 26)); });
    U.uSunDir.value.copy(s); const k = 6.6 / Math.PI * .8; U.uSun.value.set(T[0] * k, T[1] * k, T[2] * k); const e = Math.max(.05, Math.min(1, s.y * 1.5)); U.uSkyUp.value.set(.155, .235, .37).multiplyScalar(.35 + .85 * e); const g = (T[1] * k * s.y * .6 + .12 * e); U.uGnd.value.set(.095 * g + .012, .115 * g + .016, .05 * g + .012); const b = (s.y * T[1] * k * .8 + .22 * e); U.uBody.value.set(BODY[0] * b, BODY[1] * b, BODY[2] * b).multiplyScalar(1.7);
    this.m.uniforms.uSunN.value.copy(s); this.m.uniforms.uBM.value = 4e-6 * this.hazy; this.m.uniforms.uCover.value = this.cover; U.uCloudOff.value.copy(this.off);
  }
  bakeTile(target, i, n) { const h = Math.ceil(this.H / n), y = i * h; if (y >= this.H) return; target.scissorTest = true; target.scissor.set(0, y, this.W, Math.min(h, this.H - y)); target.texture.generateMipmaps = i === n - 1; pass(this.r, this.m, target); target.scissorTest = false; }
  bakeNow() { this.light(); for (let i = 0; i < 8; i++) this.bakeTile(this.front, i, 8); U.uPano.value = this.front.texture; this.tile = -1; this.k = 1; this.env(); }
  env() { if (this.envRT) this.envRT.dispose(); this.envRT = this.pm.fromScene(this.envScene, .02, .1, 9000); if (this.scene) this.scene.environment = this.envRT.texture; }
  // clouds drift with the wind: a new panorama is built in the background, then cross-faded in
  update(dt, wx, wz) {
    this.off.x -= wx * dt * 1.6 / CKM; this.off.y -= wz * dt * 1.6 / CKM; if (!this.nT) return;
    if (this.k >= 1) { this.wait = (this.wait || 0) + dt; if (this.tile < 0 && this.wait > 6) { this.tile = 0; this.wait = 0; this.off2 = this.off.clone(); } }
    if (this.tile >= 0) { this.m.uniforms.uOff.value = this.off2; this.bakeTile(this.back, this.tile++, this.nT); if (this.tile >= this.nT) { this.tile = -1; this.k = 0; } }
    if (this.k < 1) { this.k = Math.min(1, this.k + dt / 7); this.mixM.uniforms.a.value = this.front.texture; this.mixM.uniforms.b.value = this.back.texture; this.mixM.uniforms.k.value = this.k; pass(this.r, this.mixM, this.mix); U.uPano.value = this.mix.texture; if (this.k >= 1) { [this.front, this.back] = [this.back, this.front]; U.uPano.value = this.front.texture; } }
  }
}
