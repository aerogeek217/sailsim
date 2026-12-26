// Where the hulls are, for the shaders: the water stops at a boat's side, settles to the edge of a deck that has dipped under, and nothing inside a boat is drawn as if it were under water
import { DIM, KIND, hull } from '../boat.js';
// The outline of the hull. A Sunfish's has a formula; a Laser's is read off its lines at 33 points
const SUNFISH_GLSL = /* glsl */`
float hBeam(float x){float t=(x+2.095)/4.19;if(t<0.||t>1.)return 0.;return t<.46?.285+.335*sin(1.5707963*pow(t/.46,1.52)):.62*pow(max(0.,1.-pow((t-.46)/.54,2.15)),.84);}
float hWall(float x){float b=hBeam(x);return b-min(.038,b*.4);}
float hDeck(float x){float t=(x+2.095)/4.19;return .266+.092*pow(max(0.,(t-.35)/.65),1.7)-.070*pow(max(0.,(.45-t)/.45),1.3);}
`;
const f = v => (Math.round(v * 1e4) / 1e4).toFixed(4), tabled = () => { const n = 33, L = DIM.L / 2, arr = g => `float[${n}](${Array.from({ length: n }, (_, i) => f(g(-L + 2 * L * i / (n - 1)))).join()})`; return `const float HB[${n}]=${arr(hull.beam)};const float HD[${n}]=${arr(hull.deck)};
float hAt(float x,out int i){float t=clamp((x/${f(L)}+1.)*${f((n - 1) / 2)},0.,${f(n - 1.001)});i=int(t);return t-float(i);}
float hBeam(float x){if(abs(x)>${f(L)})return 0.;int i;float t=hAt(x,i);return mix(HB[i],HB[i+1],t);}
float hWall(float x){float b=hBeam(x);return b-min(.012,b*.3);}
float hDeck(float x){int i;float t=hAt(x,i);return mix(HD[i],HD[i+1],t);}
`; };
// the underside, at 21 points along the hull and 7 across: where the bow or the stern has lifted clear, the sea is there underneath
const under = () => { const n = 21, m = 7, L = DIM.L / 2, T = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = Math.max(-L + .005, Math.min(KIND.ends[1] - .03, -L + 2 * L * i / (n - 1))); T.push(f(Math.min(hull.deck(x), hull.bottom(x, hull.wall(x) * Math.min(.985, j / (m - 1)))))); } return `const float HU[${n * m}]=float[${n * m}](${T.join()});
float hUnder(float x,float z){float u=clamp((x/${f(L)}+1.)*${f((n - 1) / 2)},0.,${f(n - 1.001)}),v=clamp(abs(z)/max(.01,hWall(x))*${f(m - 1)},0.,${f(m - 1.001)});int i=int(u)*${m}+int(v);float a=fract(v);return mix(mix(HU[i],HU[i+1],a),mix(HU[i+${m}],HU[i+${m + 1}],a),fract(u));}
`; };
export const hullGLSL = () => (KIND.id === 'sunfish' ? SUNFISH_GLSL : tabled()) + under();
const NEAR = /* glsl */`uniform mat4 uBI[8];uniform vec2 uBP[8];uniform int uBN;
`;
// How high the sea stands at w once the hulls are allowed for. Where a wave or a heeling boat puts the edge of the deck under, the sea is drawn down to it, the way water
// drops as it reaches the edge of a weir; what runs over the deck is worked out separately (deckwater.js). A boat on her side is a different matter: the sea covers what it covers
export const settleGLSL = () => NEAR + /* glsl */`float settle(vec3 w,float cell){for(int i=0;i<8;i++){if(i>=uBN)break;vec2 e=w.xz-uBP[i];if(dot(e,e)>12.)continue;vec3 u=uBI[i][1].xyz;if(u.y<.70)continue;
 vec3 q=(uBI[i]*vec4(w,1.)).xyz;float x=clamp(q.x,${f(-DIM.L / 2)},${f(DIM.L / 2)}),b=hWall(x),d=length(vec2(max(0.,abs(q.z)-b),q.x-x));float top=dot(u,vec3(x,hDeck(x),q.z<0.?-b:b)-uBI[i][3].xyz)+.008+.42*max(0.,d-cell);w.y=mix(w.y,min(w.y,top),smoothstep(.70,.88,u.y));}return w.y;}
`;
// Is this part of a boat inside the hull or on top of the deck? Then it's dry unless the boat is on her side
export const dryGLSL = () => { const [a, b, w] = KIND.well; return NEAR + /* glsl */`bool dry(vec3 p){for(int i=0;i<8;i++){if(i>=uBN)break;vec2 e=p.xz-uBP[i];if(dot(e,e)>6.)continue;vec3 u=uBI[i][1].xyz;if(u.y<.5)continue;
 vec3 q=(uBI[i]*vec4(p,1.)).xyz;if(abs(q.z)<hBeam(q.x)+.012&&q.y>hDeck(q.x)-.018)return true;if(q.x>${f(b - .03)}&&q.x<${f(a + .03)}&&abs(q.z)<${f(w + .06)}&&q.y>${f(KIND.floor - .012)})return true;}return false;}
`; };
