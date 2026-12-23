import * as THREE from 'three'; import { U, mat, sdfTexture } from './common.js';
// painted ground cover: R open field, G road, B lawn, A forest
export function groundMaps(lake) {
  const N = 501, d = new Uint8Array(N * N * 4), lawn = new Float32Array(N * N);
  for (const b of lake.bld) { const R = b[5] < 70 ? 26 : 32; const [gx, gz] = Math.abs(b[5]) < 62 ? lake.grad(b[0], b[1]) : [0, 0]; for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) { const cx = Math.round((b[0] + 1000) / 4) + i, cz = Math.round((b[1] + 1000) / 4) + j; if (cx < 0 || cz < 0 || cx >= N || cz >= N) continue; const x = cx * 4 - 1000 - b[0], z = cz * 4 - 1000 - b[1], al = -(x * gx + z * gz), r = Math.hypot(x, z) - Math.max(0, al) * .45; lawn[cz * N + cx] = Math.max(lawn[cz * N + cx], Math.min(1, Math.max(0, (R * .72 - r) / 7))); } }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) { const x = i * 4 - 1000, z = j * 4 - 1000, o = lake.open(x, z), r = lake.road(x, z), l = lawn[j * N + i]; d[k] = o * 255; d[k + 1] = r * 255; d[k + 2] = l * 255; d[k + 3] = 255 * Math.max(0, 1 - o * 1.4 - r * 2 - l); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; lake.lawn = (x, z) => { const i = Math.round((x + 1000) / 4), j = Math.round((z + 1000) / 4); return i < 0 || j < 0 || i >= N || j >= N ? 0 : lawn[j * N + i]; }; return t;
}
export function buildTerrain(lake, maps) {
  U.uSdf.value = sdfTexture(lake); const g = new THREE.Group();
  const m = mat('varying vec3 vW,vN;varying float vF;attribute float far;void main(){vW=position;vN=normal;vF=far;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', /* glsl */`
varying vec3 vW,vN;varying float vF;uniform sampler2D uMap;
void main(){vec3 N=normalize(vN);vec2 p=vW.xz;float s=vW.x>-340.&&vW.x<420.&&vW.z>-420.&&vW.z<580.?texture2D(uSdf,((p-vec2(-340.,-420.))/2.5+.5)/vec2(305.,401.)).r:63.;vec4 g=texture2D(uMap,((p+1000.)/4.+.5)/501.);if(abs(p.x)>1000.||abs(p.y)>1000.)g=vec4(0,0,0,1);
 float n1=fbm(p*.11),n2=fbm(p*.9+7.),n3=vnoise(p*6.);float dist=length(vW-uCam),near=exp(-dist*.02);
 vec3 lit=mix(vec3(.060,.046,.026),vec3(.040,.066,.020),smoothstep(.35,.7,n1*.6+n2*.4));lit*=.75+.5*n3*near+.25*(1.-near);
 vec3 lawn=mix(vec3(.060,.112,.022),vec3(.105,.155,.036),n2);lawn*=.82+.36*mix(.5,vnoise(p*17.),near);lawn=mix(lawn,vec3(.16,.14,.06),smoothstep(.62,.85,n1)*.45);
 vec3 field=mix(vec3(.12,.16,.045),vec3(.19,.19,.075),n1);vec3 road=vec3(.20,.185,.165)*(.8+.4*n2);
 float ld=smoothstep(.32,.62,g.b+(n2-.5)*.45);vec3 c=mix(lit,lawn,ld);c=mix(c,field,smoothstep(.35,.65,g.r));c=mix(c,road,smoothstep(.3,.55,g.g+(n2-.5)*.15));
 float rock=smoothstep(.55,.75,vnoise(p*1.7)*.6+n2*.4);vec3 sh=mix(vec3(.052,.043,.029),vec3(.155,.145,.13),rock);c=mix(sh,c,smoothstep(.35,1.7,s+(n2-.5)*1.4));if(s<.25)c=mix(c*.45,c,smoothstep(-.1,.25,vW.y));
 if(s<0.){c=mix(vec3(.12,.10,.06),vec3(.20,.17,.11),n2);c=mix(c,vec3(.035,.05,.02),smoothstep(.45,.65,n1)*.8);}
 if(vF>.5){vec3 cn=mix(vec3(.022,.044,.014),vec3(.045,.080,.022),n1);cn*=.55+.9*fbm(p*.045);c=mix(cn,field,smoothstep(.4,.6,g.r)*step(vF,1.5));N=normalize(N+vec3(vnoise(p*.13)-.5,0.,vnoise(p*.13+9.)-.5)*.9);}
 float canopy=mix(1.,.42,smoothstep(.3,.9,g.a)*step(vF,.5)*smoothstep(0.,6.,s));float sd=statShadow(vW+N*.15)*cloudShade(vW);vec3 col=c*(uSun*max(dot(N,uSunDir),0.)*sd*mix(1.,.55,step(canopy,.9))+ambient(N)*canopy);
 if(vW.y<0.)col=under(col,vW.y);gl_FragColor=vec4(haze(col,vW),1.);}`, { uMap: { value: maps } });
  const grid = (x0, z0, x1, z1, st, H, hole, far) => {
    const nx = Math.round((x1 - x0) / st), nz = Math.round((z1 - z0) / st), P = [], Nn = [], F = [], I = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st, z = z0 + j * st; P.push(x, H(x, z), z); const e = st * .6, a = H(x + e, z) - H(x - e, z), b = H(x, z + e) - H(x, z - e), l = Math.hypot(a, 2 * e, b); Nn.push(-a / l, 2 * e / l, -b / l); F.push(far); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * st, z = z0 + (j + .5) * st; if (hole && x > hole[0] && x < hole[2] && z > hole[1] && z < hole[3]) continue; const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); G.setAttribute('far', new THREE.Float32BufferAttribute(F, 1)); G.setIndex(I); const me = new THREE.Mesh(G, m); g.add(me); return me;
  };
  const H = lake.height; grid(-340, -420, 420, 580, 4, H, null, 0); grid(-1000, -1000, 1000, 1000, 10, (x, z) => { const inb = x > -345 && x < 425 && z > -425 && z < 585; return H(x, z) - (inb ? .8 : 0); }, [-335, -415, 415, 575], 0);
  const HO = (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return H(x, z) + (m < 990 ? -2 : 13); }; grid(-4000, -4000, 4000, 4000, 80, HO, [-920, -920, 920, 920], 2);
  g.traverse(o => { if (o.isMesh) o.matrixAutoUpdate = false; }); return g;
}
