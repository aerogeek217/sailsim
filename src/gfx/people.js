// People, built so the same figure can sit in a canoe, sail a dinghy or stand on a dock.
// Colours marked 10 take the shirt colour of each person, colours marked 20 their skin colour (see TINT in build.js).
import * as THREE from 'three'; import { Geo, M } from './build.js';
let fine = 1; const ring = (y, rx, rz, x = 0, n = fine ? 12 : 9) => { const r = []; for (let k = 0; k <= n; k++) { const a = k / n * 6.28319; r.push([x + Math.cos(a) * rx, y, Math.sin(a) * rz]); } return r; };
export const SKIN = [[.62, .38, .26], [.50, .29, .19], [.30, .165, .105], [.66, .43, .31], [.17, .092, .06]];
// from the hips up, facing +x, hips at the origin. o: shirt, skin, hair, hat ('cap', 'brim' or nothing), vest (a buoyancy vest over the shirt), and whether shirt and skin are to be tinted
export function torso(g, o = {}) {
  fine = !o.lo; const q = fine ? 7 : 4, ears = fine;
  const S = o.tint ? 10 : 0, K = o.tint ? 20 : 0, sh = o.tint && !o.vest ? [1, 1, 1] : o.shirt || 0xe9e6dc, sk = o.tint ? [1, 1, 1] : o.skin || SKIN[0], hair = o.hair || 0x2e2018, k = o.bare ? sk : sh, km = o.bare ? K : o.vest && o.tint ? 0 : S;
  g.loft([ring(-.05, .115, .165, -.01), ring(.04, .118, .168, -.01)], o.shorts || 0x2c3f5a, 0, false); g.loft([ring(.03, .115, .165, -.01), ring(.14, .10, .148), ring(.25, .10, .148), ring(.36, .118, .168), ring(.45, .118, .185), ring(.515, .088, .175, -.005), ring(.555, .055, .085, -.005), ring(.585, .044, .05)], k, km, false);
  if (o.vest) g.loft([ring(.13, .11, .16), ring(.135, .142, .182), ring(.26, .146, .186), ring(.40, .152, .186), ring(.495, .112, .142), ring(.51, .08, .10)], o.tint ? [1, 1, 1] : o.vest, S, false);
  g.loft([ring(.56, .043, .048, 0, 8), ring(.66, .046, .046, .012, 8)], sk, K, false);
  const hy = .742; g.blob(.018, hy, 0, .094, .122, .076, sk, K, q, (t, a) => 1 - .10 * Math.max(0, Math.cos(t) * -1) * (Math.cos(a) < 0 ? 1.6 : .4)); g.bar([.10, hy - .005, 0], [.128, hy - .03, 0], .013, sk, K, 5, .015); if (ears) for (const s of [-1, 1]) g.blob(.006, hy - .01, s * .076, .018, .028, .010, sk, K, 4);
  if (fine) { for (const s of [-1, 1]) { g.blob(.098, hy + .012, s * .031, .011, .009, .013, [.012, .010, .010], 0, 4); g.bar([.106, hy + .034, s * .017], [.094, hy + .036, s * .048], .004, hair, 0, 4); } g.bar([.101, hy - .066, -.021], [.101, hy - .066, .021], .0045, [.30, .09, .07], 0, 4); }
  g.blob(.006, hy + .022, 0, .104, .118, .088, hair, 0, q, (t, a) => (t < 1.05 || (Math.cos(a) < .28 && t < (o.long ? 2.5 : 1.95))) ? 1 : .86);
  if (o.hat === 'cap') { const c = o.capCol || 0x23374f; g.blob(-.002, hy + .052, 0, .110, .092, .094, c, 0, q, t => t < 1.62 ? 1 : .9); g.poly([[.07, hy + .056, -.07], [.07, hy + .056, .07], [.165, hy + .040, .052], [.185, hy + .036, 0], [.165, hy + .040, -.052]], c); }
  if (o.hat === 'brim') { const c = o.capCol || 0xd9c79c; g.blob(-.002, hy + .055, 0, .108, .090, .093, c, 0, q, t => t < 1.62 ? 1 : .9); g.loft([ring(hy + .045, .09, .08), ring(hy + .035, .19, .175)], c, 0, false); }
}
// an arm or leg, an oar or a paddle shaft: one unit long and one unit in radius, to be stretched between two points
export function limbGeo() { const g = new Geo(); g.loft([[0, .02], [.02, .62], [.07, .95], [.3, 1.04], [.65, .96], [.93, .84], [.98, .55], [1, .02]].map(([y, r]) => ring(y, r, r, 0, 7)), [1, 1, 1], 0, false); return g.geo(); }
const V = () => new THREE.Vector3(), ax = V(), ay = V(), az = V();
// the matrix that stretches a limb from A to B; flat < 1 makes a blade that faces along `face`
export function stretch(m, A, B, r, flat = 1, face) { ay.subVectors(B, A); const L = ay.length() || 1e-4; ay.divideScalar(L); if (face) az.copy(face); else az.set(Math.abs(ay.y) > .9 ? 1 : 0, Math.abs(ay.y) > .9 ? 0 : 1, 0); ax.crossVectors(ay, az).normalize(); az.crossVectors(ax, ay); return m.makeBasis(ax.multiplyScalar(r), ay.multiplyScalar(L), az.multiplyScalar(r * flat)).setPosition(A); }
// where the elbow goes: shoulder A, hand B, upper and lower arm lengths, and the way it points when bent. Shortens the reach if the hand is too far away
export function elbow(out, A, B, u, l, pole) { const d = ay.subVectors(B, A), L = d.length() || 1e-4, R = Math.min(L, (u + l) * .998); d.divideScalar(L); if (R < L) B.copy(A).addScaledVector(d, R); const x = (u * u - l * l + R * R) / (2 * R), h = Math.sqrt(Math.max(0, u * u - x * x)); az.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(A).addScaledVector(d, x).addScaledVector(az, h); }
// a whole person as part of a bigger still mesh, for docks and beaches: standing, sitting on an edge with the legs down, or lying on a towel
export function figure(g, x, y, z, ry, pose, o) {
  const sk = o.skin || SKIN[0], arm = (a, b, c, s) => { g.bar(a, b, .043, o.bare ? sk : o.shirt, 0, 6, .038); g.bar(b, c, .036, sk, 0, 6, .028); g.blob(...c, .034, .045, .03, sk, 0, 4); };
  g.at(x, y, z, ry, () => {
    if (pose === 'lie') return g.at(0, .13, 0, 0, () => g.rot([0, 0, 1], Math.PI / 2, () => { torso(g, o); for (const s of [-1, 1]) { g.bar([0, -.02, s * .09], [.05, -.45, s * .10], .07, sk, 0, 7, .052); g.bar([.05, -.45, s * .10], [-.02, -.86, s * .11], .050, sk, 0, 7, .034); arm([0, .47, s * .19], [.02, .20, s * .27], [.03, -.04, s * .25], s); } }));
    const H = pose === 'stand' ? .88 : .10; g.at(0, H, 0, 0, () => torso(g, o));
    for (const s of [-1, 1]) {
      if (pose === 'stand') { g.bar([0, H - .02, s * .085], [.02, .46, s * .095], .082, o.shorts || 0x2c3f5a, 0, 7, .064); g.bar([.02, .48, s * .095], [-.01, .06, s * .10], .052, sk, 0, 7, .036); g.blob(.055, .035, s * .10, .125, .038, .045, o.shoes || 0x6b5a46, 0, 4); if (s === (o.side || 1) && o.wave) arm([0, H + .47, s * .19], [.06, H + .55, s * .43], [.10, H + .86, s * .46], s); else if (o.hips) arm([0, H + .47, s * .19], [-.09, H + .22, s * .37], [.04, H + .05, s * .20], s); else arm([0, H + .47, s * .19], [-.03, H + .19, s * .24], [.05, H - .06, s * .23], s); }
      else { g.bar([.02, H - .02, s * .085], [.42, H + .01, s * .10], .080, o.shorts || 0x2c3f5a, 0, 7, .062); if (pose === 'edge') { g.bar([.42, H + .01, s * .10], [.46, H - .42, s * .11], .050, sk, 0, 7, .036); g.blob(.535, H - .455, s * .11, .115, .036, .042, sk, 0, 4); } else { g.bar([.42, H + .01, s * .10], [.80, H - .06, s * .12], .050, sk, 0, 7, .036); g.blob(.83, H - .01, s * .12, .040, .105, .042, sk, 0, 4); } arm([0, H + .47, s * .19], [-.14, H + .22, s * .25], [pose === 'edge' ? .02 : -.20, H - .06, s * .27], s); }
    }
  });
}
