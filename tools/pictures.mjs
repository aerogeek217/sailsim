// Takes the start page's pictures from the simulator: every boat at every location. node tools/pictures.mjs [location] [boat]   Needs a built page; build again afterwards.
// Writes src/img/<location>-<boat>.webp
import { createRequire } from 'module'; const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); } import fs from 'fs'; import { PLACES } from '../src/places.js'; import { BOATS } from '../src/boats.js';
const root = new URL('..', import.meta.url), page = fs.readdirSync(new URL('dist/', root)).find(f => f.endsWith('.html')), out = new URL('src/img/', root).pathname; fs.mkdirSync(out, { recursive: true });
// where the boat is, the compass bearing the camera looks along, and the camera: metres away, metres up, metres to the left, angle of view, tilt
const VIEWS = { waynewood: { x: 75, z: 20, look: 75, far: 17, up: 1.5, left: 2.9, fov: 27, tilt: .052 }, kalmus: { x: -60, z: -250, look: 350, far: 27, up: 1.7, left: 3.1, fov: 17.5, tilt: .031 } };
const only = process.argv.slice(2), jobs = Object.keys(PLACES).flatMap(p => Object.keys(BOATS).map(b => [p, b])).filter(j => only.every(o => j.includes(o)));
const br = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const take = async ([place, kind]) => {
  const p = await br.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => { console.log('PAGEERR', e.message); process.exitCode = 1; });
  await p.goto(new URL('dist/' + page, root).href + '?test=' + encodeURIComponent(JSON.stringify({ place, kind, quality: 'high', auto: true, vang: true, cam: 'orbit' }))); await p.waitForFunction('window.READY', null, { timeout: 100000 });
  await p.evaluate(v => {
    document.querySelectorAll('.p').forEach(e => { e.style.display = 'none'; }); const R = Math.PI / 180, { W, b } = SIM, c = SIM.cams.cam, h = (v.look + 262) % 360; SIM.act.wind({ dir: (v.look + 203) % 360, speed: 7.6, gust: 0, shift: 0 }); b.place(v.x, v.z, h); b.v = [Math.sin(h * R) * 2, 0, -Math.cos(h * R) * 2]; b.tillerCmd = 0; SIM.act.dropped('tiller');
    const aim = () => { const f = [Math.sin(v.look * R), -Math.cos(v.look * R)], x = b.p[0] - f[0] * v.far + f[1] * v.left, z = b.p[2] - f[1] * v.far - f[0] * v.left; c.fov = v.fov; c.updateProjectionMatrix(); c.position.set(x, b.p[1] + v.up, z); c.lookAt(x + f[0] * 20, b.p[1] + v.up + v.tilt * 20, z + f[1] * 20); c.updateMatrixWorld(true); };
    for (let i = 0; i < 210; i++) { SIM.sim(1 / 30); W.life.step(1 / 30, b, [], [c.position.x, 2, c.position.z]); W.wild.update(1 / 30, c.position, b); W.boat.update(1 / 30, b, 'chase'); } W.scene.remove(SIM.aids.g); aim(); W.update(1e-4, b, c, W.life.t, 'chase'); aim(); W.render(c);
  }, VIEWS[place]);
  const png = (await p.screenshot({ timeout: 60000 })).toString('base64'); await p.close(); const q = await br.newPage(), url = await q.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 1600, 900); return c.toDataURL('image/webp', .72); }, png); await q.close();
  const d = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(`${out}${place}-${kind}.webp`, d); console.log(`${place}-${kind}.webp`, (d.length / 1024).toFixed(0) + ' KB');
};
while (jobs.length) await Promise.all(jobs.splice(0, 2).map(take)); await br.close();
