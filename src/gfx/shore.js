// The ground of a stretch of coast: beach, dunes, marsh, streets and woods, the sea bed as deep as it can be seen, and the low land on the horizon.
import * as THREE from 'three'; import { U, mat } from './common.js'; import { SAND, DUNE, LAWN, PAVED, MARSH, WOOD } from '../sea.js';
const CANOPY = 7.5;
export function buildShore(lake, low) {
  const { x0, z0, st, nx, nz } = lake.reg, N = nx * nz, a = new Uint8Array(N * 4), b = new Uint8Array(N * 4), C = lake.cov, g = new THREE.Group();
  for (let k = 0; k < N; k++) { const c = C[k]; if (c === SAND) a[4 * k] = 255; if (c === PAVED) a[4 * k + 1] = 255; if (c === LAWN) a[4 * k + 2] = 255; if (c === WOOD) a[4 * k + 3] = 255; if (c === DUNE) b[4 * k] = 255; if (c === MARSH) b[4 * k + 1] = 255; b[4 * k + 2] = lake.hgt[k] < 0 ? 255 * lake.weed(x0 + k % nx * st, z0 + (k / nx | 0) * st) : 0; b[4 * k + 3] = 255; }
  const maps = [a, b].map(d => { const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; });
  const m = mat('varying vec3 vW,vN;varying float vF;attribute float far;void main(){vW=position;vN=normal;vF=far;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', /* glsl */`
varying vec3 vW,vN;varying float vF;uniform sampler2D uM0,uM1;uniform float uTide;
float web(vec2 q){float r=1.-abs(vnoise(q)*2.-1.);r*=r;r*=r;return r*r;}
void main(){vec3 N=normalize(vN);vec2 p=vW.xz,uv=((p-uSdB.xy)/uSdB.z+.5)/uSdN;bool ins=uv.x>.002&&uv.y>.002&&uv.x<.998&&uv.y<.998;float dist=length(vW-uCam),near=exp(-dist*.03),y=vW.y;
 float n1=fbm(p*.045),n2=fbm(p*.5+7.),n3=fbm(p*3.1+3.);vec4 A=vec4(0,0,0,1),B=vec4(0);if(ins){vec2 j=(vec2(n2,fbm(p*.5+31.))-.5)*4./uSdB.z/uSdN;A=texture2D(uM0,uv+j);B=texture2D(uM1,uv+j);}
 vec3 dry=mix(vec3(.60,.495,.345),vec3(.74,.625,.455),n1*.6+n2*.4);dry*=.90+.20*n3*near+.10*(1.-near);dry*=1.-.16*near*smoothstep(.55,.75,vnoise(p*2.3));
 vec3 scrub=mix(vec3(.075,.085,.030),vec3(.135,.125,.060),n2);vec3 c=scrub;
 vec3 lawn=mix(vec3(.075,.120,.030),vec3(.135,.155,.055),n2);lawn=mix(lawn,vec3(.21,.18,.10),smoothstep(.58,.8,n1)*.5);
 vec3 marsh=mix(vec3(.105,.135,.035),vec3(.19,.165,.062),n1*.5+n2*.5);marsh*=.75+.5*n3;
 vec3 grass=mix(vec3(.150,.165,.066),vec3(.27,.245,.125),n3);vec3 dune=mix(dry,grass,smoothstep(.34,.60,n2*.55+n1*.45)*.85);
 vec3 pave=vec3(.165,.165,.168)*(.85+.3*n2);vec3 litter=mix(vec3(.085,.062,.036),vec3(.055,.075,.026),n2);
 c=mix(c,lawn,smoothstep(.3,.7,A.b));c=mix(c,litter,smoothstep(.3,.7,A.a));c=mix(c,marsh,smoothstep(.3,.7,B.g));c=mix(c,dune,smoothstep(.3,.7,B.r));c=mix(c,dry,smoothstep(.35,.65,A.r));c=mix(c,pave,smoothstep(.4,.6,A.g));
 float wood=smoothstep(.3,.7,A.a);
 if(ins&&y<2.5&&vF<.5){float sandy=1.-smoothstep(.3,.7,B.g);
  // a line of dried weed at the reach of the last high tide, then sand that the waves have wetted
  float hi=.60-uTide+(n2-.5)*.16,wr=smoothstep(.10,.0,abs(y-hi))*smoothstep(.50,.72,fbm(p*1.7));c=mix(c,vec3(.050,.036,.020),wr*.8*step(.35,hi)*sandy);
  float reach=.17+(n2-.5)*.07,wet=smoothstep(reach+.05,reach-.05,y);vec3 ws=dry*vec3(.50,.47,.43);c=mix(c,ws,wet*sandy);
  if(y<.02){vec3 bed=mix(vec3(.46,.40,.275),vec3(.60,.525,.375),n1);bed*=.86+.28*fbm(vec2(dot(p,uWindV),dot(p,vec2(-uWindV.y,uWindV.x))*.3)*2.2);float w=smoothstep(.22,.62,B.b+(n2-.5)*.7);bed=mix(bed,vec3(.040,.052,.020)*(.7+.7*n3),w*.92);c=mix(c,bed,smoothstep(.02,-.10,y));
   // sunlight gathered into moving lines by the waves
   float cd=smoothstep(3.4,.3,-y)*smoothstep(.0,.35,-y)*smoothstep(70.,15.,dist);if(cd>.01){vec2 q=p*2.1+vec2(n2,-n2)*1.4;float k=web(q+uWindV*uTime*.16)*.6+web(q*1.7-uWindV.yx*uTime*.13+9.)*.6;c*=1.+cd*(k*1.25-.18);}}
 }
 if(vF>.5){vec3 cn=mix(vec3(.028,.048,.018),vec3(.060,.082,.030),n1);cn*=.55+.9*fbm(p*.06);float far=step(1.5,vF);c=mix(c,cn,max(far*smoothstep(1.5,5.,y),wood*(1.-far)));c=mix(c,dry*.9,far*smoothstep(3.,.6,y));N=normalize(N+vec3(vnoise(p*.16)-.5,0.,vnoise(p*.16+9.)-.5)*.9*max(far,wood));}
 float cv=mix(1.,.45,wood*(1.-step(.5,vF)));float sd=statShadow(vW+N*.15)*cloudShade(vW);vec3 col=c*(uSun*max(dot(N,uSunDir),0.)*sd*mix(1.,.55,step(cv,.9))+ambient(N)*cv);
 if(y<0.)col=under(col,y);gl_FragColor=vec4(haze(col,vW),1.);}`, { uM0: { value: maps[0] }, uM1: { value: maps[1] }, uTide: { value: lake.tide } });
  // one mesh out of square patches: 6 m squares along the shore, coarser inland and offshore. Each patch has a short curtain round its edge to hide the joins
  let P = [], Q = [], F = [], I = []; const [lx, lz] = lake.place.lee, H = lake.height, wood = (x, z) => { let n = 0; for (const [i, j] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) n += lake.cover(x + i, z + j) === WOOD ? .2 : 0; return n; };
  const patch = (X, Z, size, s, far, HH) => { const n = Math.round(size / s), o = P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = X + i * s, z = Z + j * s, e = s * .6, y = HH(x, z), u = HH(x + e, z) - HH(x - e, z), v = HH(x, z + e) - HH(x, z - e), l = Math.hypot(u, 2 * e, v); P.push(x, y, z); Q.push(-u / l, 2 * e / l, -v / l); F.push(far); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = o + j * (n + 1) + i, r = k + n + 1; I.push(k, r, k + 1, k + 1, r, r + 1); }
    const ring = []; for (let i = 0; i < n; i++) ring.push(i); for (let j = 0; j < n; j++) ring.push(j * (n + 1) + n); for (let i = n; i > 0; i--) ring.push(n * (n + 1) + i); for (let j = n; j > 0; j--) ring.push(j * (n + 1)); const c = P.length / 3; for (const r of ring) { const k = (o + r) * 3; P.push(P[k], P[k + 1] - 2.2, P[k + 2]); Q.push(Q[k], Q[k + 1], Q[k + 2]); F.push(far); } ring.forEach((r, i) => { const e = (i + 1) % ring.length; I.push(o + r, o + ring[e], c + i, c + i, o + ring[e], c + e); }); };
  // hand over what has been gathered so far as one mesh
  m.side = THREE.DoubleSide; g.userData.tris = 0; const flush = always => { if (!I.length) return; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); G.setAttribute('far', new THREE.Float32BufferAttribute(F, 1)); G.setIndex(I); const me = new THREE.Mesh(G, m); me.matrixAutoUpdate = false; me.frustumCulled = !always; g.add(me); g.userData.tris += I.length / 3; P = []; Q = []; F = []; I = []; };
  const T = 96, B = 8, nj = Math.floor((nz - 1) * st / T + .01), ni = Math.floor((nx - 1) * st / T + .01); for (let bj = 0; bj < nj; bj += B) for (let bi = 0; bi < ni; bi += B, flush()) for (let j = bj; j < Math.min(nj, bj + B); j++) for (let i = bi; i < Math.min(ni, bi + B); i++) { const X = x0 + i * T, Z = z0 + j * T, s = lake.sdf(X + T / 2, Z + T / 2); if (Math.abs(s) < 106) patch(X, Z, T, Math.hypot(X + 48 - lx, Z + 48 - lz) < (low ? 800 : 1300) ? st : 2 * st, 0, H); else if (s > 0) patch(X, Z, T, 24, 1, (x, z) => H(x, z) + CANOPY * wood(x, z) * Math.min(1, Math.max(0, (lake.sdf(x, z) - 70) / 30))); else { let hi = -99; for (let q = 0; q <= T; q += 24) for (let p = 0; p <= T; p += 24) hi = Math.max(hi, H(X + p, Z + q)); if (hi > -6.5) patch(X, Z, T, 24, 0, H); } }
  // beyond the detailed map: tree-covered land, sinking toward the horizon as the earth curves away
  const [fx, fz, fs, fw, fh] = lake.farGrid, fv = (i, k) => i < 0 || k < 0 || i >= fw || k >= fh ? 0 : lake.far[k * fw + i], ex = x0 + (nx - 1) * st, ez = z0 + (nz - 1) * st, top = (i, k) => { const v = fv(i, k); return v ? (v - 1) * 2 + 7 + 3 * Math.sin(i * 12.9 + k * 78.2) : -3; };
  for (let k = 0; k < fh - 1; k++) for (let i = 0; i < fw - 1; i++) { const X = fx + i * fs, Z = fz + k * fs; if (X >= x0 - 1 && X + fs <= ex + 1 && Z >= z0 - 1 && Z + fs <= ez + 1) continue; if (!(fv(i, k) || fv(i + 1, k) || fv(i, k + 1) || fv(i + 1, k + 1))) continue; const o = P.length / 3; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = X + p * fs, z = Z + q * fs, e = top(i + p, k + q), u = top(i + p + 1, k + q) - top(i + p - 1, k + q), v = top(i + p, k + q + 1) - top(i + p, k + q - 1), l = Math.hypot(u, 2 * fs, v), d2 = x * x + z * z; P.push(x, e - d2 / 14.8e6, z); Q.push(-u / l, 2 * fs / l, -v / l); F.push(2); } I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } flush(true);
  // the bottom where it is too deep to see
  { const o = P.length / 3, R = 12600, n = 48; P.push(0, -9, 0); Q.push(0, 1, 0); F.push(0); for (let i = 0; i < n; i++) { const t = i / n * 6.283185; P.push(Math.cos(t) * R, -9, Math.sin(t) * R); Q.push(0, 1, 0); F.push(0); I.push(o, o + 1 + (i + 1) % n, o + 1 + i); } }
  flush(true); return { group: g, maps };
}
