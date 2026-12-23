import * as THREE from 'three'; import { FSQ, pass, rt } from './common.js';
export class Post {
  constructor(r, Q) {
    this.r = r; this.Q = Q; this.hdr = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: Q.msaa, minFilter: THREE.LinearFilter }); this.lv = []; for (let i = 0; i < 5; i++) this.lv.push(rt(8, 8));
    const sm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.down = sm('varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(1.3,3.2,l)/(1.+l*.12);}return c;}void main(){vec3 c=g(vec2(0))*4.;c+=g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1));c+=(g(vec2(0,-1.5))+g(vec2(0,1.5))+g(vec2(1.5,0))+g(vec2(-1.5,0)))*2.;gl_FragColor=vec4(c/16.,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, fragmentShader: 'varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,vUv).rgb*4.;for(int i=-1;i<2;i+=2)for(int j=-1;j<2;j+=2)c+=texture2D(t,vUv+vec2(i,j)*px).rgb*1.;for(int i=-1;i<2;i+=2){c+=texture2D(t,vUv+vec2(i,0)*px).rgb*2.;c+=texture2D(t,vUv+vec2(0,i)*px).rgb*2.;}gl_FragColor=vec4(c/16.*.8,1.);}' });
    this.fin = sm(/* glsl */`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 px;uniform float uExp,uBloom,uFx,uT;
vec3 tone(vec3 x){x*=uExp;const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);x=a*x;x=clamp((log2(max(x,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);vec3 x2=x*x,x4=x2*x2;x=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 x=pow(max(x,0.),vec3(1.27));x=mix(vec3(dot(x,vec3(.2126,.7152,.0722))),x,1.16);const mat3 c=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(c*x,0.,1.);}
vec3 S(vec2 o){return texture2D(t,vUv+o*px).rgb;}
void main(){vec3 c=S(vec2(0));if(uFx>.5){float n=dot(sqrt(S(vec2(0,-1))),vec3(.3,.6,.1)),s=dot(sqrt(S(vec2(0,1))),vec3(.3,.6,.1)),e=dot(sqrt(S(vec2(1,0))),vec3(.3,.6,.1)),w=dot(sqrt(S(vec2(-1,0))),vec3(.3,.6,.1)),m=dot(sqrt(c),vec3(.3,.6,.1));float r=max(max(n,s),max(e,w))-min(min(n,s),min(e,w));if(r>.08){vec2 d=normalize(vec2(s-n,w-e)+1e-5)*.75;c=c*.4+(S(d)+S(-d))*.3;}}
 c+=texture2D(b,vUv).rgb*uBloom;vec2 q=vUv-.5;c*=1.-dot(q,q)*.38;c=tone(c);float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(c+g/255.,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, uExp: { value: 1.08 }, uBloom: { value: .22 }, uFx: { value: Q.msaa ? 0 : 1 }, uT: { value: 0 } });
  }
  resize(w, h) { this.w = w; this.h = h; this.hdr.setSize(w, h); let a = w >> 1, b = h >> 1; for (const l of this.lv) { l.setSize(Math.max(2, a), Math.max(2, b)); a >>= 1; b >>= 1; } }
  finish(target, t) {
    const { r, lv } = this; let s = this.hdr.texture, sw = this.w, sh = this.h; lv.forEach((l, i) => { this.down.uniforms.t.value = s; this.down.uniforms.px.value.set(1 / sw, 1 / sh); this.down.uniforms.first.value = i ? 0 : 1; pass(r, this.down, l); s = l.texture; sw = l.width; sh = l.height; });
    for (let i = lv.length - 1; i > 0; i--) { this.up.uniforms.t.value = lv[i].texture; this.up.uniforms.px.value.set(1 / lv[i].width, 1 / lv[i].height); pass(r, this.up, lv[i - 1]); }
    const u = this.fin.uniforms; u.t.value = this.hdr.texture; u.b.value = lv[0].texture; u.px.value.set(1 / this.w, 1 / this.h); u.uT.value = t; pass(r, this.fin, target || null);
  }
}
