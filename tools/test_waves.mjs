// The wave settings: how high the waves are, how much the boat rises, falls and pitches, and whether she still sails.
// node tools/test_waves.mjs            every wind and setting, side by side
// node tools/test_waves.mjs 5          one wave setting
import './which.mjs'; import { sail } from './guidelib.mjs'; import { Waves } from '../src/waves.js'; import { spawn } from 'child_process'; import { fileURLToPath } from 'url';
const one = process.argv[2]; let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? 'ok    ' : 'WRONG ') + t); };
if (!one) { const f = fileURLToPath(import.meta.url), run = k => new Promise(r => { let o = ''; const c = spawn(process.execPath, [f, k]); c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('exit', x => { console.log(o.trimEnd()); r(x); }); }); const rs = await Promise.all(['1', '5', '20', '60'].map(run)); process.exit(rs.some(x => x) ? 1 : 0); }
const big = +one, tall = { 1: [.03, .14], 5: [.1, .34], 20: [.22, .75], 60: [.4, 1.5] }[big];
for (const kt of [6, 10, 14, 17]) { const w = new Waves(); w.bigger = big; w.step(.1, kt / 1.944, 0); const L = 61.6 / (w.wp * w.wp); if (kt > 6) ok(w.hs > tall[0] && w.hs < tall[1] && w.hs / L < .072, `setting ${big}, ${kt} kt: waves ${(w.hs * 100).toFixed(0)} cm high and ${L.toFixed(1)} m apart`); }
for (const [kt, twa] of [[10, 45], [10, 90], [10, 150], [14, 45], [14, 110]]) {
  const y = [], a = []; const run = waves => { let t = 0; return sail({ spd: kt / 1.944, twa, waves, T: 34, tail: 22, each: waves === big ? b => { t += 1 / 240; if (t > 12) { y.push(b.p[1]); a.push(Math.asin(Math.max(-1, Math.min(1, b.R[3]))) * 57.3); } } : undefined }); };
  const r = run(big), flat = big === 1 ? r : run(1), up = Math.max(...y) - Math.min(...y), pi = Math.max(...a) - Math.min(...a), k = r.u / flat.u;
  ok(!r.over && k > .6 && k < 1.25, `setting ${big}, ${kt} kt at ${twa}°: rises and falls ${(up * 100).toFixed(0)} cm, pitches through ${pi.toFixed(0)}°, ${(r.u * 1.944).toFixed(1)} kt${big > 1 ? ` (${(k * 100).toFixed(0)}% of her speed on the lake's own waves)` : ''}${r.over ? ', CAPSIZED' : ''}`);
}
process.exit(bad ? 1 : 0);
