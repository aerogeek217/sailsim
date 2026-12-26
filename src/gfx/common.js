import * as THREE from 'three';
const v = x => ({ value: x });
// Uniforms shared by every custom shader (same objects, so one update reaches all of them)
export const U = {
  uTime: v(0), uSunDir: v(new THREE.Vector3(.4, .7, .5)), uSun: v(new THREE.Vector3(1.5, 1.4, 1.3)), uSkyUp: v(new THREE.Vector3(.2, .3, .5)), uGnd: v(new THREE.Vector3(.08, .1, .05)), uBody: v(new THREE.Vector3(.01, .03, .025)),
  uPano: v(null), uCam: v(new THREE.Vector3()), uHazeK: v(1 / 5200),
  uGust: v(null), uShel: v(null), uWv: v(null), uG: v(new THREE.Vector4(0, 0, 200, 5)), uG2: v(new THREE.Vector4(0, 0, .4, 10)), uWindV: v(new THREE.Vector2(1, 0)),
  uSh: v(null), uShM: v(new THREE.Matrix4()), uShOn: v(0), uCloudOff: v(new THREE.Vector2()), uSdf: v(null), uCloud: v(null), uUnder: v(1),
  // the place: what the shelter map and the shore map cover, how fast light fades with depth, and uSea: 1 on salt water, share of the waves that reaches a spot, what limits them in the shallows, size of the wave pattern
  uShB: v(new THREE.Vector4(-344, -424, 768, 1008)), uSdB: v(new THREE.Vector3(-340, -420, 2.5)), uSdN: v(new THREE.Vector2(305, 401)), uExt: v(new THREE.Vector3(4.25, 2.375, 3.125)), uRp: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uRn: v(0) /* rings where a fish came up: x, z, age, strength */, uSea: v(new THREE.Vector4(0, 1, 0, 113)),
  uBI: v(Array.from({ length: 8 }, () => new THREE.Matrix4())), uBP: v(Array.from({ length: 8 }, () => new THREE.Vector2(1e4, 0))), uBN: v(1), // the boats: from the world to each one's own axes, where she is, and how many
};
// colour of the light scattered back out of deep water
export const BODY = [.0115, .0285, .0265];
export function setPlace(p, reg) { (p.body || [.0115, .0285, .0265]).forEach((v, i) => { BODY[i] = v; }); const g = p.grid; U.uShB.value.set(g.x0 - g.st / 2, g.z0 - g.st / 2, g.nx * g.st, g.nz * g.st); U.uSdB.value.set(reg.x0, reg.z0, reg.st); U.uSdN.value.set(reg.nx, reg.nz); U.uHazeK.value = p.haze; U.uExt.value.set(...(p.clear || [4.25, 2.375, 3.125])); U.uSea.value.set(p.sea ? 1 : 0, 1, 0, p.tile); }
export const GLSL = /* glsl */`
#define PI 3.14159265
uniform float uTime,uHazeK,uShOn,uUnder; uniform vec3 uSunDir,uSun,uSkyUp,uGnd,uBody,uCam; uniform sampler2D uPano,uGust,uShel,uWv,uSh,uSdf,uCloud; uniform vec4 uG,uG2,uShB,uSea; uniform vec3 uSdB,uExt; uniform vec2 uWindV,uCloudOff,uSdN; uniform mat4 uShM;
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return s/.9375;}
vec3 skyDir(vec3 d,float lod){float el=asin(clamp(abs(d.y),0.,1.));return textureLod(uPano,vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(el/1.5707963)*.998+.001),lod).rgb;}
vec3 hazeCol(vec3 d){return skyDir(normalize(vec3(d.x,max(d.y,0.)*.5+.035,d.z)),6.);}
vec3 haze(vec3 c,vec3 wp){vec3 d=wp-uCam;float l=length(d),f=1.-exp(-l*uHazeK);return mix(c,hazeCol(d/l),f);}
float gustN(vec2 p){vec2 h=vec2(.5/128.);vec2 q=p/uG.z;return .72*textureLod(uGust,q+uG.xy+h,0.).r+.45*textureLod(uGust,q*2.63+uG2.xy+h,0.).r;}
// small waves running up the sand and back
float lap(vec2 p){return sin(uTime*1.45+sin(p.x*.11+p.y*.05)*2.1+sin(p.y*.09-p.x*.04)*1.8);}
vec4 shoreAt(vec2 p){return textureLod(uSdf,((p-uSdB.xy)/uSdB.z+.5)/uSdN,0.);}
float shoal(vec2 p){return clamp(.06-shoreAt(p).g*uSea.z,0.,1.);}
vec3 shelter(vec2 p){vec3 s=textureLod(uShel,(p-uShB.xy)/uShB.zw,0.).rgb;if(uSea.x>.5)s.g=min(s.g*uSea.y,1.5)*shoal(p);return s;}
float localWind(vec2 p){float n=gustN(p);return uG.w*(1.+uG2.z*(n>0.?1.05*pow(n,1.15):.7*n))*shelter(p).r;}
float cloudShade(vec3 wp){vec2 q=(wp.xz+uSunDir.xz/max(.15,uSunDir.y)*(1150.-wp.y))/11000.+uCloudOff;return mix(1.,.34,smoothstep(25.,175.,textureLod(uCloud,q,1.5).r));}
float statShadow(vec3 wp){if(uShOn<.5)return 1.;vec4 s=uShM*vec4(wp,1.);vec3 q=s.xyz/s.w*.5+.5;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>1.)return 1.;vec2 tx=1./vec2(textureSize(uSh,0));float a=hash12(gl_FragCoord.xy)*6.283,c=cos(a),n=sin(a),r=0.;mat2 m=mat2(c,n,-n,c);
 r+=step(q.z-.0009,textureLod(uSh,q.xy+m*vec2(.5,.2)*tx*1.6,0.).r);r+=step(q.z-.0009,textureLod(uSh,q.xy+m*vec2(-.3,.6)*tx*1.6,0.).r);r+=step(q.z-.0009,textureLod(uSh,q.xy+m*vec2(-.6,-.3)*tx*1.6,0.).r);r+=step(q.z-.0009,textureLod(uSh,q.xy+m*vec2(.25,-.7)*tx*1.6,0.).r);return r*.25;}
vec3 ambient(vec3 n){return mix(uGnd,uSkyUp,n.y*.5+.5);}
float wavH(vec2 p){return texture2D(uWv,p/uSea.w).x*shelter(p).g;}
vec3 under(vec3 c,float y){if(y>=0.||uUnder<.5)return c;vec3 t=exp(y*uExt);return mix(uBody,c*vec3(.8,.92,.78),t);}
`;
// red: metres to the shore, + on land. On salt water also green: height of the ground above the water
export const sdfTexture = lake => { const { nx, nz } = lake.reg, n = nx * nz, sea = lake.place.sea, d = new Float32Array(sea ? 2 * n : n); if (sea) for (let i = 0; i < n; i++) { d[2 * i] = lake.sdfRaw[i]; d[2 * i + 1] = lake.hgt[i]; } else for (let i = 0; i < n; i++) d[i] = lake.sdfRaw[i] * .5; const t = new THREE.DataTexture(half(d), nx, nz, sea ? THREE.RGFormat : THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
export const half = a => { const o = new Uint16Array(a.length), f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < a.length; i++) o[i] = f(a[i]); return o; };
export const mat = (vs, fs, uni = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: GLSL + fs, uniforms: { ...U, ...uni }, ...o });
// full-screen pass helper
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const qs = new THREE.Scene(), qc = new THREE.Camera(), qm = new THREE.Mesh(tri); qm.frustumCulled = false; qs.add(qm);
export function pass(r, m, target) { qm.material = m; const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(qs, qc); r.setRenderTarget(old); r.autoClear = ac; }
export const FSQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
