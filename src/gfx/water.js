import * as THREE from 'three'; import { U, GLSL, FSQ, pass, rt, mat, half } from './common.js'; import { rng, NT } from '../wind.js'; import { NW } from '../waves.js'; import { DIM, KIND, hull } from '../boat.js'; import { foamTexture } from './foam.js';
// The hull's outline for the shaders, so that the water stops at the boat's side. A Sunfish's has a formula; a Laser's is read off its lines at 33 points
const SUNFISH_GLSL = /* glsl */`
float hBeam(float x){float t=(x+2.095)/4.19;if(t<0.||t>1.)return 0.;return t<.46?.285+.335*sin(1.5707963*pow(t/.46,1.52)):.62*pow(max(0.,1.-pow((t-.46)/.54,2.15)),.84);}
float hWall(float x){float b=hBeam(x);return b-min(.038,b*.4);}
float hDeck(float x){float t=(x+2.095)/4.19;return .266+.092*pow(max(0.,(t-.35)/.65),1.7)-.070*pow(max(0.,(.45-t)/.45),1.3);}
`;
const tabled = () => { const n = 33, L = DIM.L / 2, f = v => (Math.round(v * 1e4) / 1e4).toFixed(4), arr = g => `float[${n}](${Array.from({ length: n }, (_, i) => f(g(-L + 2 * L * i / (n - 1)))).join()})`; return `const float HB[${n}]=${arr(hull.beam)};const float HD[${n}]=${arr(hull.deck)};
float hAt(float x,out int i){float t=clamp((x/${f(L)}+1.)*${f((n - 1) / 2)},0.,${f(n - 1.001)});i=int(t);return t-float(i);}
float hBeam(float x){if(abs(x)>${f(L)})return 0.;int i;float t=hAt(x,i);return mix(HB[i],HB[i+1],t);}
float hWall(float x){float b=hBeam(x);return b-min(.012,b*.3);}
float hDeck(float x){int i;float t=hAt(x,i);return mix(HD[i],HD[i+1],t);}
`; };
export const hullGLSL = () => KIND.id === 'sunfish' ? SUNFISH_GLSL : tabled();
const TB = 17.3, NB = 36, WN = 256, WC = .15;
// short chop, too small to move the boat but essential to how water looks
class Chop {
  constructor() { const r = rng(91), c = [], seen = new Set(); while (c.length < 150) { const l = .17 * Math.pow(1.05 / .17, r()), th = r() * 6.2832, n = TB / l, a = Math.round(n * Math.cos(th)), b = Math.round(n * Math.sin(th)), k = a + ',' + b; if (seen.has(k)) continue; seen.add(k); const kx = 6.283185 * a / TB, kz = 6.283185 * b / TB, K = Math.hypot(kx, kz); c.push({ kx, kz, K, w: Math.sqrt(9.81 * K + 7.4e-5 * K * K * K), dx: kx / K, dz: kz / K, ph: r() * 6.28, a: 0 }); } this.c = c; this.data = new Float32Array(NB * 4); this.act = []; this.t = 0; }
  step(dt, dir) {
    this.t -= dt; const f = !this.act.length; if (this.t <= 0) { this.t = .5; const a = dir * Math.PI / 180, wx = -Math.sin(a), wz = Math.cos(a); for (const q of this.c) { const c = q.dx * wx + q.dz * wz; q.at = c > -.1 ? .031 * Math.pow((c + .1) / 1.1, 1.3) / q.K : 0; } }
    const r = f ? 1 : 1 - Math.exp(-dt / 3); for (const q of this.c) { q.ph = (q.ph + q.w * dt) % 6.283185; q.a += (q.at - q.a) * r; } if (this.t === .5) this.act = this.c.slice().sort((a, b) => b.a * b.K - a.a * a.K).slice(0, NB);
    this.act.forEach((q, i) => { this.data[4 * i] = q.kx; this.data[4 * i + 1] = q.kz; this.data[4 * i + 2] = q.a; this.data[4 * i + 3] = q.ph; });
  }
}
const waveFS = n => /* glsl */`
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;in vec2 vUv;uniform vec4 w[${n}];uniform float tile;uniform vec2 bk;
void main(){vec2 p=vUv*tile;float h=0.,jx=0.,jz=0.,jxz=0.,B=0.;vec2 D=vec2(0),s=vec2(0);for(int i=0;i<${n};i++){vec4 q=w[i];float K=length(q.xy);vec2 d=q.xy/K;float a=dot(q.xy,p)-q.w,c=cos(a),n=sin(a);h+=q.z*c;D-=q.z*d*n;s-=q.z*q.xy*n;float e=q.z*K*c;jx-=e*d.x*d.x;jz-=e*d.y*d.y;jxz-=e*d.x*d.y;B+=q.z*K*exp(-K*K*bk.x)*(c*.9+n*.43);}
float J=(1.+jx)*(1.+jz)-jxz*jxz;o0=vec4(h,D,J);o1=vec4(s,dot(s,s),B*bk.y);}`;
function iKernel() { const P = 6, G = new Float32Array(49), J0 = x => { const n = 40; let s = 0; for (let i = 0; i < n; i++) s += Math.cos(x * Math.sin(Math.PI * (i + .5) / n)); return s / n; }; let g0 = 0; const dq = .02; for (let n = 1; n <= 400; n++) { const q = n * dq; g0 += q * q * Math.exp(-q * q); } for (let a = 0; a <= P; a++) for (let b = 0; b <= P; b++) { const r = Math.hypot(a, b); let s = 0; for (let n = 1; n <= 400; n++) { const q = n * dq, e = q * q * Math.exp(-q * q); if (e > 1e-9) s += e * J0(q * r); } G[a * 7 + b] = s / g0; } return G; }
export class Water {
  constructor(renderer, wind, waves, lake, Q) {
    Object.assign(this, { r: renderer, wind, waves, lake, Q }); this.chop = new Chop(); const N = Q.waveRes, TILE = waves.tile, SG = wind.sg, sea = lake.place.sea, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const mk = () => { const t = rt(N, N, { count: 2, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); t.textures.forEach(x => { x.anisotropy = aniso; x.generateMipmaps = true; }); return t; };
    this.A = mk(); this.B = mk(); const wm = (n, tile, data) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position;in vec2 uv;out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'precision highp float;\n' + waveFS(n), uniforms: { w: { value: data }, tile: { value: tile }, bk: { value: new THREE.Vector2(0, 0) } }, depthTest: false, depthWrite: false });
    this.mA = wm(NW, TILE, waves.data); this.mB = wm(NB, TB, this.chop.data);
    // Whitecaps. A crest that gets sharp enough breaks and leaves foam that fades over a second or two. This keeps, for each spot, how sharp the last crest was, less what has faded since (in standard deviations)
    const fo = { type: THREE.HalfFloatType, format: THREE.RedFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }; this.f0 = rt(N, N, fo); this.f1 = rt(N, N, fo); this.mF = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, uniforms: { f: { value: null }, b: { value: this.A.textures[1] }, k: { value: 0 } }, fragmentShader: 'varying vec2 vUv;uniform sampler2D f,b;uniform float k;void main(){ivec2 i=ivec2(gl_FragCoord.xy);float o=texelFetch(f,i,0).r-k,n=texelFetch(b,i,0).a,v=-4.;if(n>-4.&&n<4.5)v=n;else if(n>=4.5)v=4.5;if(o>v&&o<4.6)v=o;gl_FragColor=vec4(v,0.,0.,1.);}' });
    // gust noise and shelter map, straight from the wind model
    const g = new Float32Array(NT * NT * 2); for (let i = 0; i < NT * NT; i++) { g[2 * i] = wind.nA[i]; g[2 * i + 1] = wind.nB[i]; } const gt = new THREE.DataTexture(half(g), NT, NT, THREE.RGFormat, THREE.HalfFloatType); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.minFilter = gt.magFilter = THREE.LinearFilter; gt.needsUpdate = true; U.uGust.value = gt;
    this.shD = new Uint16Array(SG.nx * SG.nz * 4); const st = new THREE.DataTexture(this.shD, SG.nx, SG.nz, THREE.RGBAFormat, THREE.HalfFloatType); st.minFilter = st.magFilter = THREE.LinearFilter; U.uShel.value = st; this.sv = -1;
    // wake
    const wo = { type: THREE.HalfFloatType }; this.w0 = rt(WN, WN, wo); this.w1 = rt(WN, WN, wo); this.wc = [0, 0]; this.pose = null; this.wAcc = 0;
    this.mW = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, uniforms: { s: { value: null }, G: { value: iKernel() }, sh: { value: new THREE.Vector2() }, c: { value: new THREE.Vector2() }, m0: { value: new THREE.Vector4() }, m1: { value: new THREE.Vector4() }, k: { value: new THREE.Vector4() }, o0: { value: Array.from({ length: 3 }, () => new THREE.Vector4(1e4, 0, 1, 0)) }, o1: { value: Array.from({ length: 3 }, () => new THREE.Vector4(1e4, 0, 1, 0)) }, ok: { value: Array.from({ length: 3 }, () => new THREE.Vector2()) }, on: { value: 0 }, uTime: U.uTime }, fragmentShader: hullGLSL() + /* glsl */`
varying vec2 vUv;uniform sampler2D s;uniform float G[49];uniform vec2 sh,c;uniform vec4 m0,m1,k;uniform float uTime;uniform vec4 o0[3],o1[3];uniform vec2 ok[3];uniform int on;
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec2 loc(vec2 p,vec4 m){vec2 d=p-m.xy;return vec2(d.x*m.z+d.y*m.w,-d.x*m.w+d.y*m.z);}
float foot(vec2 q){float b=hBeam(q.x)*.92;return b>0.?smoothstep(b+.12,b-.12,abs(q.y))*smoothstep(-2.25,-2.,q.x)*smoothstep(2.15,1.7,q.x):0.;}
vec4 T(ivec2 i){return i.x<0||i.y<0||i.x>${WN - 1}||i.y>${WN - 1}?vec4(0):texelFetch(s,i,0);}
void main(){ivec2 i=ivec2(gl_FragCoord.xy)+ivec2(sh);vec4 v=T(i);float vd=0.;for(int a=-6;a<=6;a++)for(int b=-6;b<=6;b++)vd+=G[abs(a)*7+abs(b)]*T(i+ivec2(a,b)).x;
 vec2 e=min(vUv,1.-vUv);float ed=smoothstep(0.,.09,min(e.x,e.y));float al=.35+6.*(1.-ed),dt=1./60.;float h=v.x*(2.-al*dt)/(1.+al*dt)-v.y/(1.+al*dt)-vd*(9.81/${WC.toFixed(3)})*dt*dt/(1.+al*dt);
 vec2 p=c+(vUv-.5)*${(WN * WC).toFixed(3)};vec2 q1=loc(p,m1),q0=loc(p,m0);float f1=foot(q1),f0=foot(q0);h+=(f1-f0)*k.x;for(int j=0;j<3;j++){if(j>=on)break;vec2 e=p-o1[j].xy;if(dot(e,e)<9.)h+=(foot(loc(p,o1[j]))-foot(loc(p,o0[j])))*ok[j].x;}h*=1.-f1*.25;h=clamp(h,-.35,.35)*mix(.9,1.,ed);float hb4=(T(i+ivec2(1,0)).x+T(i-ivec2(1,0)).x+T(i+ivec2(0,1)).x+T(i-ivec2(0,1)).x)*.25;h=mix(h,h+(hb4-v.x),.05);
 vec4 bl=(T(i+ivec2(1,0))+T(i-ivec2(1,0))+T(i+ivec2(0,1))+T(i-ivec2(0,1)))*.25;float fo=mix(v.z,bl.z,.045)*k.w,tu=mix(v.w,bl.w,.03)*.9982;float sp=k.y,n=h1(gl_FragCoord.xy+fract(uTime)*91.);
 float b=hWall(clamp(q1.x,-2.09,2.09));float side=smoothstep(.17,.0,abs(abs(q1.y)-b-.04))*step(-2.05,q1.x)*smoothstep(1.9,1.2,q1.x)*smoothstep(-.6,.9,q1.x);float tr=smoothstep(.34,.18,abs(q1.y))*smoothstep(.32,.05,abs(q1.x+2.3));
 fo+=(side*smoothstep(1.3,4.2,sp)*.10+tr*smoothstep(.9,3.6,sp)*.12)*step(.35,n)*(1.+k.z*2.);tu=max(tu,(tr+side*.5)*smoothstep(.3,1.6,sp));for(int j=0;j<3;j++){if(j>=on)break;vec2 e=p-o1[j].xy;if(dot(e,e)>9.)continue;vec2 q=loc(p,o1[j]);float t2=smoothstep(.34,.18,abs(q.y))*smoothstep(.32,.05,abs(q.x+2.3)),s2=ok[j].y;fo+=t2*smoothstep(.9,3.6,s2)*.12*step(.35,n);tu=max(tu,t2*smoothstep(.3,1.6,s2));}gl_FragColor=vec4(h,v.x,clamp(fo,0.,1.4),clamp(tu,0.,1.));}` });
    // camera-centred polar grid: fine nearby, coarse far away
    const na = Q.ringA, nr = sea ? Math.round(Q.ringR * 1.35) : Q.ringR, R = lake.place.reach, pos = new Float32Array((nr + 1) * na * 3), idx = []; this.dA = 6.2832 / na; const k = Math.log(R / 2.2 + 1) / nr; for (let j = 0; j <= nr; j++) { const rr = 2.2 * (Math.exp(j * k) - 1); for (let i = 0; i < na; i++) { const a = i / na * 6.283185, o = (j * na + i) * 3; pos[o] = rr; pos[o + 1] = Math.cos(a); pos[o + 2] = Math.sin(a); if (j < nr) { const b = j * na + i, c = j * na + (i + 1) % na; idx.push(b, b + na, c, c, b + na, c + na); } } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    this.u = { uA0: { value: this.A.textures[0] }, uA1: { value: this.A.textures[1] }, uB1: { value: this.B.textures[1] }, uWk: { value: null }, uWc: { value: new THREE.Vector4(0, 0, WN * WC, 0) }, uCen: { value: new THREE.Vector2() }, uGrid: { value: new THREE.Vector2(this.dA, k) }, uRef: { value: null }, uRefOn: { value: 1 }, uRM: { value: new THREE.Matrix4() }, uFov: { value: new THREE.Vector2(1, 1) }, uBI: { value: Array.from({ length: 8 }, () => new THREE.Matrix4()) }, uBP: { value: Array.from({ length: 8 }, () => new THREE.Vector2(1e4, 0)) }, uBN: { value: 1 }, uFwd: { value: new THREE.Vector2(0, 1) }, uTexel: { value: TILE / N }, uHs: { value: .1 }, uFm: { value: this.f0.texture }, uFo: { value: foamTexture(aniso) }, uCap: { value: 1 }, uYm: { value: 0 } }; U.uWv.value = this.A.textures[0];
    this.mesh = new THREE.Mesh(geo, mat(/* glsl */`
uniform sampler2D uA0,uShel,uSdf,uWk;uniform vec4 uShB,uSea;uniform vec3 uSdB;uniform vec2 uSdN;uniform vec2 uCen,uGrid;uniform float uTexel,uTime;uniform vec4 uWc;varying vec3 vW;varying vec2 vP;varying float vH;
float lap(vec2 p){return sin(uTime*1.45+sin(p.x*.11+p.y*.05)*2.1+sin(p.y*.09-p.x*.04)*1.8);}
float shoreWaves(vec2 p){float s=textureLod(uShel,(p-uShB.xy)/uShB.zw,0.).g;if(uSea.x>.5)s=min(s*uSea.y,1.5)*clamp(.06-textureLod(uSdf,((p-uSdB.xy)/uSdB.z+.5)/uSdN,0.).g*uSea.z,0.,1.);return s;}
void main(){float r=position.x;vec2 P=uCen+r*position.yz;float cell=max(r*uGrid.x,(r+2.2)*uGrid.y),lod=max(0.,log2(cell/uTexel)+.4);vec4 a=textureLod(uA0,P/uSea.w,lod);float s=shoreWaves(P);vec2 wq=(P-uWc.xy)/uWc.z+.5;float wk=0.;if(wq.x>0.&&wq.y>0.&&wq.x<1.&&wq.y<1.&&cell<1.2)wk=textureLod(uWk,wq,0.).x*smoothstep(1.2,.5,cell);
 vH=a.x*s;vP=P;vW=vec3(P.x+a.y*s*.75,vH+wk,P.y+a.z*s*.75);if(uSea.x>.5){float y=textureLod(uSdf,((P-uSdB.xy)/uSdB.z+.5)/uSdN,0.).g;if(y>-1.5)vW.y+=.07*(lap(P)+.6)*exp(min(0.,y)*3.);}gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`, hullGLSL() + /* glsl */`
uniform sampler2D uA0,uA1,uB1,uWk,uRef,uFm,uFo;uniform float uCap;uniform vec4 uWc;uniform mat4 uRM,uBI[8];uniform vec2 uBP[8];uniform int uBN;uniform vec2 uFov,uFwd;uniform float uHs,uRefOn,uTexel,uYm;uniform vec4 uRp[8];uniform int uRn;varying vec3 vW;varying vec2 vP;varying float vH;
void main(){for(int i=0;i<8;i++){if(i>=uBN)break;vec2 e=vW.xz-uBP[i];if(dot(e,e)>5.5)continue;vec3 bq=(uBI[i]*vec4(vW,1.)).xyz;float hb=hWall(bq.x);if(hb>0.&&abs(bq.z)<hb-.010&&bq.y>.02&&bq.y<hDeck(bq.x)+.02)discard;}
 vec2 P=vP;vec3 D=vW-uCam;float dist=length(D);vec3 V=-D/dist;vec3 sh=shelter(P);float lw=localWind(P),gn=gustN(P);float rip=smoothstep(.5,6.2,lw)*(.65+.05*lw);
 vec4 a=texture2D(uA1,P/uSea.w),b=texture2D(uB1,P/${TB.toFixed(1)});mat2 rt=mat2(.86,.51,-.51,.86);vec4 c=texture2D(uB1,rt*P/4.13+uWindV*uTime*.045);c.xy=c.xy*rt;
 vec2 wq=(P-uWc.xy)/uWc.z+.5;vec4 wk=vec4(0);vec2 ws=vec2(0);if(wq.x>.004&&wq.y>.004&&wq.x<.996&&wq.y<.996){float t=1./${WN}.;wk=texture2D(uWk,wq);ws=vec2(texture2D(uWk,wq+vec2(t,0)).x-texture2D(uWk,wq-vec2(t,0)).x,texture2D(uWk,wq+vec2(0,t)).x-texture2D(uWk,wq-vec2(0,t)).x)/(2.*${WC.toFixed(3)});}
 float calm=1.-.7*wk.w;float kb=rip*calm,kc=rip*.62*calm;vec2 sl=a.xy*sh.g+b.xy*kb+c.xy*kc+ws*.9;
 float var=max(0.,a.z-dot(a.xy,a.xy))*sh.g*sh.g+max(0.,b.z-dot(b.xy,b.xy))*kb*kb+max(0.,c.z-dot(c.xy,c.xy))*kc*kc+.00006+.0022*rip*calm;
 // short-wavelength sparkle breakup close to the eye
 float nr=exp(-dist*.09);if(nr>.02){vec2 q=P*7.+uWindV*uTime*1.1;float e=.25;sl+=nr*kc*.34*vec2(vnoise(q+vec2(e,0))-vnoise(q-vec2(e,0)),vnoise(q+vec2(0,e))-vnoise(q-vec2(0,e)));}
 // rings spreading from where a fish came up
 for(int i=0;i<8;i++){if(i>=uRn)break;vec4 q=uRp[i];vec2 e=P-q.xy;float d=length(e),r=.10+.36*q.z,w=.09+.085*q.z;if(d>r+w*3.||d<.01)continue;float g=(d-r)/w;sl+=e/d*q.w*.42*exp(-g*g-q.z*.75)*sin((d-.47*q.z)*(38.-3.2*q.z))*smoothstep(5.,3.6,q.z);}
 vec3 N=normalize(vec3(-sl.x,1.,-sl.y));float nv=dot(N,V);if(nv<.02){N=normalize(N+V*(.02-nv));nv=.02;}float nve=sqrt(nv*nv+var*.55);float F=.02+.98*pow(1.-nve,5.)*(1./(1.+var*14.));
 float cs=cloudShade(vW);
 // reflected sky, widened by the unresolved roughness
 vec3 R=reflect(-V,N);R.y=abs(R.y)+sqrt(var)*.32*(1.-V.y);R=normalize(R);float sg=sqrt(var);
 // ripples finer than a pixel spread the reflection over a patch of sky, so blur by how much the slope varies across the pixel; picking single points turns clouds into white squares
 vec2 gx=dFdx(sl),gy=dFdy(sl);float kv=min(.10,.35*(dot(gx,gx)+dot(gy,gy))),sr2=sqrt(var*.35+kv);vec3 rs=skyDir(R,clamp(log2(1.+sr2*.32*float(textureSize(uPano,0).x)*.7),0.,7.));
 if(uRefOn>.5){vec4 rp=uRM*vec4(P.x,(vH+uYm)*.5,P.y,1.);vec2 ru=rp.xy/rp.w*.5+.5;vec2 rg=vec2(-uFwd.y,uFwd.x);float sf=dot(sl,uFwd),sr=dot(sl,rg);vec2 off=vec2(-sr*V.y*1.6,sf*1.75)*uFov;float bl=sg*1.5*uFov.y;float j=hash12(gl_FragCoord.xy)-.5;vec4 pr=vec4(0);for(int i=0;i<4;i++){vec2 q=ru+off+vec2(0.,(float(i)-1.5+j)*.55*bl);q=clamp(q,vec2(.002),vec2(.998));pr+=textureLod(uRef,q,clamp(log2(1.+bl*90.),0.,4.));}pr*=.25;rs=rs*(1.-pr.a)+pr.rgb;}
 vec3 col=F*rs;
 // sun glitter
 float shd=cs*statShadow(vec3(vW.x,.1,vW.z));vec3 H=normalize(V+uSunDir);vec2 hs=-H.xz/H.y-sl;float s2=var*.55+kv*.5+.00016;float Dg=exp(-dot(hs,hs)/(2.*s2))/(6.2832*s2*pow(H.y,4.));float Fh=.02+.98*pow(1.-max(dot(V,H),0.),5.);col+=uSun*3.14159*min(Fh*Dg/(4.*max(nve,.15))*.75,9.)*shd*smoothstep(-.02,.30,uSunDir.y+.08);
 // light scattered back out of the water, brighter through the wave crests
 vec3 bc=uBody*(1.-F)*(.30*(cs-1.))+vec3(.012,.05,.030)*uSun*.55*shd*max(0.,vH/(uHs+.05))*(1.-F)*pow(max(0.,1.-V.y),2.)*.5;col+=max(bc,vec3(-.004));
 // foam: wake, bow, and a few whitecaps when it really blows
 vec2 wd=normalize(uWindV+vec2(1e-4,0.)),wp=vec2(-wd.y,wd.x);vec4 t1=texture2D(uFo,vec2(dot(P,wd)*.62,dot(P,wp))/3.7),t2=texture2D(uFo,P.yx/1.31+t1.g*.05);float web=clamp(t1.r*.78+t2.r*.22,0.,1.);
 float fn=mix(t2.r,t2.g,.35);float fo=smoothstep(1.02-wk.z*1.05,1.35-wk.z*1.0,fn*.46+.43),thin=0.;
 // whitecaps: the share of the water they cover grows with the wind as measured at sea (Monahan and O'Muircheartaigh 1980), so gusts carry more of them.
 // Bright and solid where a crest is breaking now, then a web that thins out and fades where it broke
 float wc=min(.07,uCap*3.84e-6*pow(1.165*lw*mix(.8,1.,min(sh.g,1.)),3.41))*smoothstep(3.6,5.6,lw),cap=0.,dp=wc*.5;if(uSea.x>.5){float ex=min(textureLod(uShel,(P-uShB.xy)/uShB.zw,0.).g*uSea.y,1.5)*uHs,zn=smoothstep(1.05,.55,max(0.,-shoreAt(P).g)*uSea.z)*smoothstep(.10,.34,ex);wc=max(wc,.17*zn);dp=wc*.5;} /* waves break where it gets too shallow for them */ if(dp>1e-5){float t=sqrt(-2.*log(dp)),zt=t-(2.30753+.27061*t)/(1.+t*(.99229+.04481*t)),ld=clamp(log2(dist*.0035/uTexel),0.,3.);vec2 mq=(P+(vec2(t2.g,t1.g)-.5)*.55)/uSea.w;
 float n=(t1.g-.5)*1.1,hh=textureLod(uFm,mq,ld).r+ld*.22+n,nw=textureLod(uA1,mq,ld).a+ld*.22+n,old=smoothstep(zt-.75,zt+1.1,hh),brk=smoothstep(zt-.1,zt+.8,nw),far=smoothstep(12.,70.,dist),c=clamp(old*.62+brk*.5,0.,.97),e=mix(.10,.5,far);
 cap=smoothstep(1.-c-e,1.-c+e,mix(web,.5,far*.6))*smoothstep(0.,.12,c)*mix(.45+.3*old,.95,brk);thin=old*.16;}
 fo=clamp(fo*smoothstep(.02,.25,wk.z)+cap+thin*(1.-cap),0.,1.)*(.80+.20*t2.r);
 if(uSea.x>.5&&dist<900.){float y=shoreAt(P).g;if(y>-.9){float d=max(0.,vW.y-y),w=smoothstep(.13,.015,d)*smoothstep(-.9,.2,lap(P)+.8),b=smoothstep(.42,.06,-y)*.55;fo=max(fo,clamp(smoothstep(1.02-w*.9,1.25-w*.75,web*.62+.40)+smoothstep(.80,1.02,web*.55+b)*.8,0.,1.)*.9);}}
 vec3 fc=(uSun*max(uSunDir.y,.15)*shd+uSkyUp*1.05)*(.80+.16*t1.r);col*=1.-.58*clamp(gn,-.55,1.)*smoothstep(.0,.35,uG2.z);bc=vec3(0);float al=1.-(1.-F)*(1.-fo*.92)*(1.-(.34+.22*V.y)*max(0.,gn)*smoothstep(.0,.35,uG2.z));col=mix(col,fc,fo*.92);float hz=1.-exp(-dist*uHazeK);col=mix(col,hazeCol(-V)*al,hz);
 gl_FragColor=vec4(col,al);}`, this.u, { transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    // planar reflection
    const rs = Q.refl; this.reflRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); this.rs = rs; this.rc = new THREE.PerspectiveCamera(); this.u.uRef.value = this.reflRT.texture;
  }
  resize(w, h) { this.reflRT.setSize(Math.max(8, w * this.rs | 0), Math.max(8, h * this.rs | 0)); }
  shareWind() {
    if (this.wind.sea) { U.uSea.value.y = 1 / (this.wind.ref || 1); U.uSea.value.z = this.wind.limit; } const w = this.wind, T = w.tile, f = x => x - Math.floor(x); U.uG.value.set(f(-w.ox), f(-w.oz), T, w.speed); U.uG2.value.set(f(-w.ox * 2.63 + w.ox * .4 + .37), f(-w.oz * 2.63 + w.oz * .4 + .11), w.gust, w.shift); const v = w.windVec(w.dir); U.uWindV.value.set(v[0], v[1]);
    if (this.sv !== w.shelVersion) { this.sv = w.shelVersion; const d = this.shD, s = w.shel, k = w.treeShelter, f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < s.length / 3; i++) { d[4 * i] = f(1 + (s[3 * i] - 1) * k); d[4 * i + 1] = f(Math.pow(s[3 * i + 1], w.wavePow)); d[4 * i + 2] = f(s[3 * i + 2]); d[4 * i + 3] = 15360; } U.uShel.value.needsUpdate = true; }
  }
  // boat pose for the wake: [x, z, cos, sin] of the bow direction
  update(dt, boat, center, others = []) {
    this.shareWind(); this.chop.step(dt, this.wind.dir); this.u.uHs.value = this.waves.hs; { const w = this.waves; this.mA.uniforms.bk.value.set(1 / (w.kb * w.kb), 1 / w.mb); } pass(this.r, this.mA, this.A); this.mF.uniforms.f.value = this.f0.texture; this.mF.uniforms.k.value = Math.min(dt, .2) * .62 * Math.pow(this.waves.wp / 4, .6); pass(this.r, this.mF, this.f1); [this.f0, this.f1] = [this.f1, this.f0]; this.u.uFm.value = this.f0.texture; this.u.uCap.value = 2.2 + this.waves.bigger ** .5 * 1.2; pass(this.r, this.mB, this.B); this.u.uCen.value.set(center[0], center[1]); this.wind.shelter(boat.p[0], boat.p[2], this.so ||= [1, 1, 0]); this.u.uYm.value = this.waves.height(boat.p[0], boat.p[2], this.so[1]);
    const c = boat.R, l = Math.hypot(c[0], c[6]) || 1, P = [boat.p[0], boat.p[2], c[0] / l, c[6] / l]; if (!this.pose || Math.hypot(P[0] - this.pose[0], P[1] - this.pose[1]) > 3) { this.pose = P.slice(); this.wc = [Math.round(P[0] / WC) * WC, Math.round(P[1] / WC) * WC]; }
    if (this.Q.wake) { this.wAcc = Math.min(this.wAcc + dt, .05); const n = Math.floor(this.wAcc * 60 + .001), from = this.pose.slice(); this.wAcc -= n / 60; const near = this.near(boat, others); for (let i = 1; i <= n; i++) { const t = i / n, q = from.map((v, j) => v + (P[j] - v) * t), u = this.mW.uniforms; const nx = Math.round((q[0] - q[2] * 6) / WC) * WC, nz = Math.round((q[1] - q[3] * 6) / WC) * WC; u.sh.value.set(Math.round((nx - this.wc[0]) / WC), Math.round((nz - this.wc[1]) / WC)); this.wc = [nx, nz]; u.c.value.set(nx, nz); u.m0.value.fromArray(this.pose); u.m1.value.fromArray(q); u.on.value = near.length; near.forEach((o, j) => { u.o0.value[j].fromArray(o.a.map((v, m) => v + (o.b[m] - v) * (i - 1) / n)); u.o1.value[j].fromArray(o.a.map((v, m) => v + (o.b[m] - v) * t)); u.ok.value[j].set(.045 * o.up, o.sp); }); const sp = Math.abs(boat.fwdSpeed), up = boat.R[4] > .5 ? 1 : .3; u.k.value.set(.045 * up * (1 - .35 * (boat.plane || 0)), sp * up, Math.min(1, boat.splash * 4), .9915); u.s.value = this.w0.texture; pass(this.r, this.mW, this.w1); [this.w0, this.w1] = [this.w1, this.w0]; this.pose = q; } }
    this.u.uWk.value = this.w0.texture; this.u.uWc.value.set(this.wc[0] + 0, this.wc[1] + 0, WN * WC, 0);
  }
  // the few other boats close enough to leave their wake in this patch of water
  near(me, others) {
    const L = []; for (const b of others) { const c = b.R, l = Math.hypot(c[0], c[6]) || 1, P = [b.p[0], b.p[2], c[0] / l, c[6] / l], w = b._wake, d = Math.hypot(P[0] - me.p[0], P[1] - me.p[2]); b._wake = P; if (w && d < 21 && Math.hypot(P[0] - w[0], P[1] - w[1]) < 1.5) { const up = c[4] > .5 ? 1 : .3; L.push({ a: w, b: P, d, up, sp: Math.abs(b.fwdSpeed) * up }); } } return L.sort((a, b) => a.d - b.d).slice(0, 3);
  }
  reflect(scene, cam, hide) {
    if (!this.Q.refl) { this.u.uRefOn.value = 0; return; } const rc = this.rc, r = this.r; cam.updateMatrixWorld(); const e = cam.matrixWorld.elements; const d = new THREE.Vector3(-e[8], -e[9], -e[10]), u = new THREE.Vector3(e[4], e[5], e[6]), p = new THREE.Vector3(e[12], e[13], e[14]); p.y = 2 * this.u.uYm.value - p.y; d.y = -d.y; u.y = -u.y; rc.position.copy(p); rc.up.copy(u).negate(); rc.up.set(-u.x, -u.y, -u.z); rc.lookAt(p.clone().add(d)); rc.projectionMatrix.copy(cam.projectionMatrix); rc.updateMatrixWorld(); rc.matrixWorldInverse.copy(rc.matrixWorld).invert();
    // oblique near plane so nothing below the surface leaks in
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), .02 - this.u.uYm.value).applyMatrix4(rc.matrixWorldInverse), c4 = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = rc.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c4.x) + m[8]) / m[0], (Math.sign(c4.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); this.u.uRM.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse); c4.multiplyScalar(2 / c4.dot(q)); m[2] = c4.x; m[6] = c4.y; m[10] = c4.z + 1; m[14] = c4.w; rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    this.u.uFov.value.set(cam.projectionMatrix.elements[0] * .5, cam.projectionMatrix.elements[5] * .5); const h = Math.hypot(e[8], e[10]) || 1; this.u.uFwd.value.set(-e[8] / h, -e[10] / h);
    const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); this.mesh.visible = false; const old = r.getRenderTarget(), cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.setClearColor(0, 0); r.setRenderTarget(this.reflRT); r.clear(); const as = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; U.uUnder.value = 0; r.render(scene, rc); U.uUnder.value = 1; r.shadowMap.autoUpdate = as; r.setRenderTarget(old); r.setClearColor(cc, ca); hide.forEach((o, i) => o.visible = vis[i]); this.mesh.visible = true; this.u.uRefOn.value = 1;
  }
}
