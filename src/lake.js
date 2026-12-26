// Decodes the packed lake data and answers "how high / how far from shore" questions.
import { WAYNEWOOD } from './places.js';
export const REG = { x0: -340, z0: -420, st: 2.5, nx: 305, nz: 401 };          // shoreline distance grid
export async function inflate(b64) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  const s = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export const TYPES = { int16: Int16Array, int8: Int8Array, uint8: Uint8Array };
export async function loadLake(j) {
  const raw = await inflate(j.blob), L = {};
  for (const k in j.idx) {
    const [off, sh, t] = j.idx[k], n = sh.reduce((a, b) => a * b, 1), T = TYPES[t];
    L[k] = new T(raw.buffer.slice(off, off + n * T.BYTES_PER_ELEMENT));
  }
  for (const [k, w] of [['hIn', 401], ['hOut', 101]]) { const a = L[k]; for (let i = 0; i < a.length; i++) if (i % w) a[i] += a[i - 1]; }
  const n = L.conX.length, cx = new Float32Array(n), cz = new Float32Array(n);
  for (let i = 0, x = 0, z = 0; i < n; i++) { x += L.conX[i]; z += L.conZ[i]; cx[i] = x; cz[i] = z; }
  const bil = (a, w, h, fx, fz) => {
    fx = fx < 0 ? 0 : fx > w - 1.001 ? w - 1.001 : fx; fz = fz < 0 ? 0 : fz > h - 1.001 ? h - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * w + i;
    return (a[o] * (1 - u) + a[o + 1] * u) * (1 - v) + (a[o + w] * (1 - u) + a[o + w + 1] * u) * v;
  };
  // + on land, - on water, metres (saturates near 63 m)
  const sdf = (x, z) => {
    const fx = (x - REG.x0) / REG.st, fz = (z - REG.z0) / REG.st;
    if (fx < 0 || fz < 0 || fx > REG.nx - 1 || fz > REG.nz - 1) return 63;
    return bil(L.sdf, REG.nx, REG.nz, fx, fz) * 0.5;
  };
  const demIn = (x, z) => bil(L.hIn, 401, 401, (x + 1000) / 5, (z + 1000) / 5) * 0.01;
  const demOut = (x, z) => bil(L.hOut, 101, 101, (x + 4000) / 80, (z + 4000) / 80) * 0.01;
  const height = (x, z) => {
    const m = Math.max(Math.abs(x), Math.abs(z));
    let h = m < 980 ? demIn(x, z) : demOut(x, z);
    if (m > 900 && m < 980) { const t = (m - 900) / 80; h = h * (1 - t) + demOut(x, z) * t; }
    const s = sdf(x, z);
    if (s < 0) return -depth(-s);
    const bank = 0.12 + Math.min(s * 0.22, 0.55) + s * 0.03;                      // little bank at the waterline
    const t = Math.min(1, s / 12); return Math.max(h, 0) * t + bank * (1 - t) + (h < bank && t >= 1 ? 0 : 0);
  };
  // Nobody has published soundings for this lake, so depth is a plausible guess.
  const depth = d => 0.05 + 0.16 * d + Math.min(3, 0.0022 * d * d) * 0.6;
  return { ...L, place: WAYNEWOOD, sdfRaw: L.sdf, reg: REG, n, cx, cz, sdf, nav: sdf, height, depth: (x, z) => { const s = sdf(x, z); return s < 0 ? depth(-s) : -height(x, z); },
    open: (x, z) => bil(L.open, 401, 401, (x + 1000) / 5, (z + 1000) / 5) / 255,
    road: (x, z) => bil(L.road, 501, 501, (x + 1000) / 4, (z + 1000) / 4) / 255,
    bld: j.bld, dock: j.dock,
    grad: (x, z) => { const e = 2, gx = sdf(x + e, z) - sdf(x - e, z), gz = sdf(x, z + e) - sdf(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; } };
}
