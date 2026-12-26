// Small mesh builder + the one shader used by houses, docks, furniture, moored boats and rocks.
import * as THREE from 'three'; import { mat } from './common.js';
export const M = { PLAIN: 0, SIDING: 1, SHINGLE: 2, GLASS: 3, PLANK: 4, STONE: 5, GLOSS: 6, SCREEN: 7, COURT: 8 };
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.st = [new THREE.Matrix4()]; this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); }
  push(m) { this.st.push(this.st[this.st.length - 1].clone().multiply(m)); return this; } pop() { this.st.pop(); return this; }
  at(x, y, z, ry = 0, f) { this.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); f(); this.pop(); }
  rot(ax, a, f) { this.push(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...ax), a)); f(); this.pop(); }
  poly(pts, col, mt = 0, uv) { // planar polygon, counter-clockwise from outside; uv: per-point surface coordinates in metres
    const M4 = this.st[this.st.length - 1], o = this.p.length / 3, a = new THREE.Vector3(...pts[0]), b = new THREE.Vector3(...pts[1]), c = new THREE.Vector3(...pts[2]), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); const ux = Math.abs(n.y) > .92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(n).normalize(), uy = n.clone().cross(ux), C = typeof col === 'object' ? col : lin(col); const N = n.clone().transformDirection(M4);
    pts.forEach((q, i) => { this.v.set(...q); const u = uv ? uv[i] : [this.v.dot(ux), this.v.dot(uy)]; this.v.applyMatrix4(M4); this.p.push(this.v.x, this.v.y, this.v.z); this.n.push(N.x, N.y, N.z); this.c.push(...C); this.m.push(mt, u[0], u[1]); }); for (let i = 1; i < pts.length - 1; i++) this.i.push(o, o + i, o + i + 1);
  }
  box(x, y, z, w, h, d, col, mt = 0, skip = '') { const a = x - w / 2, b = x + w / 2, c = y, e = y + h, f = z - d / 2, g = z + d / 2; if (!skip.includes('s')) this.poly([[a, c, g], [b, c, g], [b, e, g], [a, e, g]], col, mt); if (!skip.includes('n')) this.poly([[b, c, f], [a, c, f], [a, e, f], [b, e, f]], col, mt); if (!skip.includes('e')) this.poly([[b, c, g], [b, c, f], [b, e, f], [b, e, g]], col, mt); if (!skip.includes('w')) this.poly([[a, c, f], [a, c, g], [a, e, g], [a, e, f]], col, mt); if (!skip.includes('t')) this.poly([[a, e, g], [b, e, g], [b, e, f], [a, e, f]], col, mt); if (!skip.includes('b')) this.poly([[a, c, f], [b, c, f], [b, c, g], [a, c, g]], col, mt); }
  bar(a, b, r, col, mt = 0, ns = 6, r2 = r) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), x = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), y = d.clone().cross(x), M4 = this.st[this.st.length - 1], o = this.p.length / 3, C = typeof col === 'object' ? col : lin(col), L = A.distanceTo(B); for (let e = 0; e < 2; e++) for (let k = 0; k <= ns; k++) { const t = k / ns * 6.28319, n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); this.v.copy(e ? B : A).addScaledVector(n, e ? r2 : r).applyMatrix4(M4); this.p.push(this.v.x, this.v.y, this.v.z); n.transformDirection(M4); this.n.push(n.x, n.y, n.z); this.c.push(...C); this.m.push(mt, k / ns * .3, e * L); } for (let k = 0; k < ns; k++) { const q = o + k; this.i.push(q, q + 1, q + ns + 1, q + 1, q + ns + 2, q + ns + 1); } if (r > .02) { const cap = (P, s, rr) => { const pts = []; for (let k = 0; k < ns; k++) { const t = s * k / ns * 6.28319; pts.push(P.clone().addScaledVector(x, Math.cos(t) * rr).addScaledVector(y, Math.sin(t) * rr).toArray()); } this.poly(pts, C, mt); }; cap(B, 1, r2); cap(A, -1, r); } }
  // lofted sections: rows of points; smooth normals
  loft(rows, col, mt = 0, flip) { const M4 = this.st[this.st.length - 1], o = this.p.length / 3, R = rows.length, K = rows[0].length, C = typeof col === 'function' ? null : typeof col === 'object' ? col : lin(col); const P = rows.map(r => r.map(q => new THREE.Vector3(...q))); for (let j = 0; j < R; j++) for (let k = 0; k < K; k++) { const a = P[Math.min(R - 1, j + 1)][k].clone().sub(P[Math.max(0, j - 1)][k]), b = P[j][Math.min(K - 1, k + 1)].clone().sub(P[j][Math.max(0, k - 1)]), n = a.cross(b); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); n.normalize(); if (flip) n.negate(); this.v.copy(P[j][k]).applyMatrix4(M4); this.p.push(this.v.x, this.v.y, this.v.z); n.transformDirection(M4); this.n.push(n.x, n.y, n.z); this.c.push(...(C || col(j, k))); this.m.push(mt, k * .1, j * .1); } for (let j = 0; j < R - 1; j++) for (let k = 0; k < K - 1; k++) { const a = o + j * K + k, b = a + K; flip ? this.i.push(a, a + 1, b, a + 1, b + 1, b) : this.i.push(a, b, a + 1, a + 1, b, b + 1); } }
  blob(x, y, z, rx, ry, rz, col, mt = 0, n = 8, f) { const rows = []; for (let j = 0; j <= n; j++) { const t = j / n * Math.PI, r = []; for (let k = 0; k <= n * 2; k++) { const a = k / (n * 2) * 6.28319, q = f ? f(t, a) : 1; r.push([x + Math.sin(t) * Math.cos(a) * rx * q, y + Math.cos(t) * ry * q, z + Math.sin(t) * Math.sin(a) * rz * q]); } rows.push(r); } this.loft(rows, col, mt, true); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(this.m, 3)); g.setIndex(this.i); return g; }
}
export const worldMat = (o = {}) => mat(/* glsl */`attribute vec3 color,mt;
#if defined(FLAP)||defined(TINT)
attribute vec3 aw;
#endif
varying vec3 vW,vN,vC,vM;uniform float uFlag;void main(){mat4 M=modelMatrix;vC=color;
#ifdef USE_INSTANCING
 M=M*instanceMatrix;
#endif
#if defined(USE_INSTANCING_COLOR)&&!defined(TINT)
 vC*=instanceColor;
#endif
 vec3 P=position,No=normal;
#ifdef FLAP
 // wings: mt.y is how far out along the wing (left is minus), mt.z where the wrist is; aw holds the angle of the inner and outer parts and how far they're drawn in
 if(mt.z>0.){float q=abs(mt.y),sg=mt.y<0.?-1.:1.,i=min(q,mt.z),u=q-i,c1=cos(aw.x),n1=sin(aw.x),c2=cos(aw.y),n2=sin(aw.y);P.z+=sg*(i*c1*(1.-.3*aw.z)+u*c2*(1.-.75*aw.z)-q);P.y+=i*n1+u*n2;P.x-=aw.z*(u*.85-i*.12);float c=u>0.?c2:c1,n=u>0.?n2:n1;No=vec3(No.x,No.y*c+sg*No.z*n,No.z*c-sg*No.y*n);}
#endif
 vec4 w=M*vec4(P,1.);
#ifdef FLAG
 float k=mt.y;float a=sin(uTime*7.-k*5.+w.x)*k*.16;w.xyz+=vec3(-uWindV.y,0.,uWindV.x)*a+vec3(0.,-k*k*.10/(1.+uFlag*.12),0.);
#endif
 vW=w.xyz;vN=normalize(mat3(M)*No);vM=mt;
#ifdef TINT
 if(mt.x>19.5){vC*=aw;vM.x-=20.;}else if(mt.x>9.5){vC*=instanceColor;vM.x-=10.;}
#endif
gl_Position=projectionMatrix*viewMatrix*w;}`.replace('uniform float uFlag;', 'uniform float uFlag,uTime;uniform vec2 uWindV;'), /* glsl */`varying vec3 vW,vN,vC,vM;
void main(){vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.);vec3 V=normalize(uCam-vW);
#ifdef SAIL
 if(dot(N,V)<0.)N=-N;
#endif
 vec3 c=vC;float m=floor(vM.x+.5);vec2 u=vM.yz;float gl=0.,ao=1.;float fw=fwidth(u.x)+fwidth(u.y);
 if(m==1.){float r=fract(u.y/.125);float e=smoothstep(.0,.12+fw*4.,r)*mix(1.,.9,r);c*=mix(1.,.62+.38*e,exp(-fw*14.));c*=.93+.1*vnoise(vec2(u.x*1.5,floor(u.y/.125)*3.7));}
 else if(m==2.){float ro=floor(u.y/.16);float x=u.x/.3+hash12(vec2(ro,3.))*1.;float h=hash12(vec2(floor(x),ro));float k=exp(-fw*7.);c*=mix(1.,.74+.42*h,k);c*=mix(1.,smoothstep(0.,.16,fract(u.y/.16))*.35+.65,k);c*=.9+.2*fbm(u*.8);}
 else if(m==3.){vec3 R=reflect(-V,N);float F=.05+.95*pow(1.-max(dot(N,V),0.),5.);vec3 rf=skyDir(vec3(R.x,abs(R.y)+.04,R.z),3.)*(R.y<.12?.45:.95);vec3 ins=vec3(.018,.02,.022)+vec3(.05,.045,.035)*smoothstep(.6,1.,vnoise(u*2.3+vW.xz));vec3 o=mix(ins*(uSkyUp*1.4),rf,F*.8+.16);gl_FragColor=vec4(haze(o,vW),1.);return;}
 else if(m==4.){float x=u.x/.14;float b=floor(x);float k=exp(-fw*12.);c*=mix(1.,.78+.35*hash12(vec2(b,1.7)),k);c*=mix(1.,smoothstep(.0,.09,fract(x))*smoothstep(1.,.93,fract(x))*.6+.4,k);c*=.86+.26*vnoise(vec2(u.x*22.,u.y*1.8));}
 else if(m==5.){vec2 q=u*3.1;vec2 g=floor(q),f=fract(q);float d=9.,id=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 o=hash22(g+vec2(i,j));vec2 r=vec2(i,j)+o-f;float dd=dot(r,r);if(dd<d){d=dd;id=hash12(g+vec2(i,j));}}c*=.6+.6*id;c*=1.-.5*smoothstep(.35,.7,d);}
 else if(m==6.){gl=1.;}
 else if(m==7.){c=mix(c,vec3(.02),.55);}
 else if(m==8.){vec2 q=abs(u);float L=(1.-smoothstep(.04,.09,abs(q.x-5.49)))*step(q.y,11.9)+(1.-smoothstep(.04,.09,abs(q.y-11.88)))*step(q.x,5.5)+(1.-smoothstep(.04,.09,abs(q.x-4.11)))*step(q.y,11.9)+(1.-smoothstep(.04,.09,abs(q.y-6.4)))*step(q.x,4.1)+(1.-smoothstep(.04,.09,q.x))*step(q.y,6.4);c=mix(q.x<5.5&&q.y<11.9?vec3(.05,.12,.10):vec3(.07,.15,.08),vec3(.7),clamp(L,0.,1.));}
 float sd=statShadow(vW+N*.22)*cloudShade(vW);float nl=max(dot(N,uSunDir),0.);
#ifdef FLAG
 nl=nl*.6+.4*max(-dot(N,uSunDir),0.)+.15;
#endif
#ifdef FLAP
 nl+=.45*max(-dot(N,uSunDir),0.); // feathers let light through
#endif
#ifdef SAIL
 nl=nl*.75+.45*max(-dot(N,uSunDir),0.); // sunlight comes through the cloth
#endif
 float gd=mix(.72,1.,smoothstep(-.2,1.6,vN.y+.5));vec3 col=c*(uSun*nl*sd+ambient(N)*gd*1.05);if(gl>.5){vec3 R=reflect(-V,N);float F=.04+.96*pow(1.-max(dot(N,V),0.),5.);col+=F*skyDir(vec3(R.x,abs(R.y),R.z),3.)*.8;vec3 H=normalize(V+uSunDir);col+=uSun*pow(max(dot(N,H),0.),180.)*3.*sd;}
 col=under(col,vW.y-wavH(vW.xz));gl_FragColor=vec4(haze(col,vW),1.);}`, { uFlag: { value: 4 } }, { side: THREE.DoubleSide, ...o });
