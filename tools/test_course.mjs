// Lays a race course for every wind direction and checks that it fits on the lake.
import fs from 'fs'; import { loadLake } from '../src/lake.js'; import { layCourse } from '../src/race.js'; const lake = await loadLake(JSON.parse(fs.readFileSync('data/lake.json'))); let bad = 0, out = [];
for (let d = 0; d < 360; d += 15) for (const n of [2, 8]) { const c = layCourse(lake, d, n); if (!c) { bad++; out.push(`${d}/${n}: NONE`); continue; } const m = p => -lake.sdf(p.x, p.z); if (n === 8) out.push(`${d}: ${c.L} m, line ${(c.half * 2).toFixed(0)} m, shore ${[c.W, c.Lw, c.pin, c.com].map(m).map(v => v.toFixed(0)).join('/')}`); }
console.log(out.join('\n')); console.log(bad ? bad + ' directions have no course' : 'a course fits for every wind direction'); process.exitCode = bad ? 1 : 0;
