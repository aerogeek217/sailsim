// Runs the airflow away from the drawing, so a slow frame in one never holds up the other.
import { LiveAir } from './live.js'; let A = null;
onmessage = async e => { const m = e.data; try { if (m.bytes) { A = new LiveAir(await WebAssembly.compile(m.bytes)); postMessage({ ok: 1 }); return; } const r = A.update(m); postMessage(r, [r.verts.buffer, r.press.buffer]); } catch (x) { postMessage({ fail: String(x) }); } };
