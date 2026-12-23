// Foam seen from close up: a web of thin lines around bubbles and holes of several sizes, on a tile that repeats without a seam.
// Red: that web, spread evenly from 0 to 1, so "show everything above 1 - c" covers a share c of the water. Green: soft clumps, spread the same way.
import * as THREE from 'three'; import { rng } from '../wind.js';
const N = 512;
function cells(n, seed) { const r = rng(seed), X = new Float32Array(n * n), Y = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { X[i] = r(); Y[i] = r(); }
  return (u, v) => { u = (u - Math.floor(u)) * n; v = (v - Math.floor(v)) * n; const i = u | 0, j = v | 0; let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = (j + q + n) % n * n + (i + p + n) % n, x = i + p + X[c] - u, y = j + q + Y[c] - v, d = x * x + y * y; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }; }
function soft(n, seed) { const r = rng(seed), G = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { const t = r() * 6.2832; G[2 * i] = Math.cos(t); G[2 * i + 1] = Math.sin(t); } const e = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (u, v) => { u = (u - Math.floor(u)) * n; v = (v - Math.floor(v)) * n; const i = u | 0, j = v | 0, f = u - i, g = v - j, d = (p, q) => { const c = ((j + q) % n * n + (i + p) % n) * 2; return G[c] * (f - p) + G[c + 1] * (g - q); }, a = e(f), b = e(g); return (d(0, 0) * (1 - a) + d(1, 0) * a) * (1 - b) + (d(0, 1) * (1 - a) + d(1, 1) * a) * b; }; }
function even(F) { let lo = 1e9, hi = -1e9; for (const v of F) { if (v < lo) lo = v; if (v > hi) hi = v; } const B = 4096, H = new Float32Array(B + 1), k = (B - 1) / (hi - lo); for (const v of F) H[((v - lo) * k | 0) + 1]++; for (let i = 1; i <= B; i++) H[i] += H[i - 1]; return F.map(v => H[((v - lo) * k | 0) + 1] / F.length); }
let T = null;
export function foamTexture(aniso = 4) {
  if (T) return T; const A = new Float32Array(N * N), B = new Float32Array(N * N), c1 = cells(7, 3), c2 = cells(15, 5), c3 = cells(34, 7), s1 = soft(4, 11), s2 = soft(9, 13), s3 = soft(21, 17), w1 = soft(6, 19), w2 = soft(6, 23), w3 = soft(18, 29), w4 = soft(18, 31), web = d => Math.exp(-d * 5.5);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, u0 = i / N, v0 = j / N, u = u0 + w1(u0, v0) * .06 + w3(u0, v0) * .016, v = v0 + w2(u0, v0) * .06 + w4(u0, v0) * .016, n = s1(u0, v0) + s2(u, v) * .6 + s3(u, v) * .35; A[o] = web(c1(u, v)) * .8 + web(c2(u, v)) * .62 + web(c3(u, v)) * .42 + n * .95; B[o] = n; }
  const a = even(A), b = even(B), D = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { D[4 * i] = a[i] * 255; D[4 * i + 1] = b[i] * 255; D[4 * i + 3] = 255; }
  T = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = aniso; T.needsUpdate = true; return T;
}
