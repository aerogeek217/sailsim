// Playing with thumbs: sliders for the tiller, the sail line and the daggerboard, a few buttons, and the same advice worded for a screen instead of keys.
import { bestBoard } from './polar.js'; import { onBoat } from './boat.js';
const $ = s => document.querySelector(s), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), D = Math.PI / 180, K = 46; // K: how wide a slider's knob is
export let SHEET = [3, 105]; onBoat(k => { SHEET = k.sheet; }); // the sail line: pulled right in, let right out

export const TOUCH_HTML = `<nav id="tb" class="p" aria-label="Screen"><button id="t-map" aria-expanded="false">Map</button><button id="t-hide">Hide</button><button id="t-menu" aria-expanded="false">Menu</button></nav>
<div class="pad p" id="pt" role="slider" aria-label="Tiller" aria-valuemin="-42" aria-valuemax="42" aria-valuenow="0"><div class="pl"><b id="pt-n">Tiller</b> <span id="pt-v"></span></div><div class="tr"><i class="mid"></i><i class="kn"></i></div></div>
<div class="pad v p" id="pb" role="slider" aria-label="Daggerboard" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div class="pl"><b>Board</b></div><div class="tr"><i class="ok"></i><i class="kn"></i></div><div class="pl" id="pb-v"></div></div>
<div class="pad v p" id="ps" role="slider" aria-label="Sail line" aria-orientation="vertical" aria-valuemin="3" aria-valuemax="105" aria-valuenow="42"><div class="pl"><b>Let out</b></div><div class="tr"><i class="ok"></i><i class="at"></i><i class="kn"></i></div><div class="pl"><b>Pull in</b></div></div>
<button id="go"></button>`;

// The same words without the keys. Everything the coach and the race officials say passes through here on a touch screen.
export const tapWords = t => t.replace(/, with [WASDQEZX],/g, '').replace(/ with [WASDQEZX]\b/g, '').replace(/Press Space to climb aboard/, 'Tap the button to climb aboard').replace(/Press Space to climb/, 'Tap the button to climb').replace(/ Press P to carry on\./, '');

// Is this a phone or a tablet? A laptop that also has a touch screen starts with the mouse layout, and changes over the first time the screen is touched.
export const coarse = () => { try { return matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches || (matchMedia('(pointer:coarse)').matches && navigator.maxTouchPoints > 1); } catch (e) { return false; } };

// A button that works while the other thumb is holding a slider. Browsers make no click for a second finger, so this listens to the finger itself.
// The click a browser may send afterwards is ignored, whichever button it lands on: one that has just appeared under the finger must not count as pressed.
let at = -1e4; export const press = (e, f) => { e.addEventListener('pointerup', v => { if (v.pointerType === 'mouse') return; const r = e.getBoundingClientRect(); if (v.clientX < r.left - 6 || v.clientX > r.right + 6 || v.clientY < r.top - 6 || v.clientY > r.bottom + 6) return; at = performance.now(); f(); }); e.addEventListener('click', () => { if (performance.now() - at > 700) f(); }); };

export class Pads {
  constructor(S, act) {
    this.S = S; this.act = act; const boat = () => act.boat(), side = () => S.rev ? 1 : -1; this.thumb = null; // the tiller follows the thumb while it is down, as a hand on the real one would
    this.grab($('#pt'), 0, () => .5 + side() * boat().tiller / 2, v => { let t = (v - .5) * 2; if (Math.abs(t) < .03) t = 0; this.thumb = v; act.thumb(t * side()); }, () => { this.thumb = null; act.thumb(null); });
    this.grab($('#ps'), 1, () => 1 - (boat().sheetCmd - SHEET[0]) / (SHEET[1] - SHEET[0]), v => act.helm({ sheet: SHEET[0] + (1 - v) * (SHEET[1] - SHEET[0]) }));
    this.grab($('#pb'), 1, () => boat().boardCmd, v => act.helm({ board: v }));
    press($('#go'), () => { act.touch(); act.go(); });
  }
  // one slider. Put a thumb on the knob and it stays under the thumb; put it down elsewhere and the knob comes to it
  grab(el, axis, get, set, end) {
    const tr = el.querySelector('.tr'); let id = null, off = 0; const at = e => { const r = tr.getBoundingClientRect(); return axis ? [(e.clientY - r.top - K / 2) / (r.height - K), r.height - K] : [(e.clientX - r.left - K / 2) / (r.width - K), r.width - K]; };
    el.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { } const [v, n] = at(e), g = get(); off = Math.abs(v - g) * n < K * .8 ? g - v : 0; el.classList.add('on'); this.act.touch(); set(clamp(v + off, 0, 1)); e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) set(clamp(at(e)[0] + off, 0, 1)); }); const up = e => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); end && end(); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, up); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  size() { for (const [k, i] of [['pt', 0], ['ps', 1], ['pb', 1]]) { const r = $('#' + k + ' .tr'); this[k] = Math.max(0, (i ? r.clientHeight : r.clientWidth) - K); } }
  // where everything is, every frame
  draw(b, best, wa) {
    const { S } = this; if (!this.pt) this.size(); const put = (s, x, y) => { const e = $(s), t = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (e._t !== t) { e._t = t; e.style.transform = t; } }, show = (s, on) => { const e = $(s); if (e._o !== on) { e._o = on; e.style.opacity = on ? '' : 0; } }, sail = b.state === 'sail', sh = a => 1 - clamp((a - SHEET[0]) / (SHEET[1] - SHEET[0]), 0, 1);
    put('#pt .kn', (this.thumb !== null ? this.thumb : clamp(.5 + (S.rev ? 1 : -1) * b.tiller / 2, 0, 1)) * this.pt, 0); put('#ps .kn', 0, sh(b.sheetCmd) * this.ps); put('#pb .kn', 0, b.boardCmd * this.pb);
    put('#ps .at', 0, sh(Math.abs(b.boom / D)) * this.ps); const tip = S.aids.trim && sail; show('#ps .ok', !!(tip && best && best.boom)); if (tip && best && best.boom) put('#ps .ok', 0, sh(best.boom) * this.ps); show('#pb .ok', tip); if (tip) put('#pb .ok', 0, bestBoard(Math.abs(wa)) * this.pb);
  }
  // the words on them, a few times a second
  say(b, paused) {
    const set = (i, t) => { const e = $(i); if (e.textContent !== t) e.textContent = t; }, { S } = this, t = Math.round(Math.abs(b.tiller) * 42), sail = b.state === 'sail'; set('#pt-n', S.rev ? 'Tiller' : 'Steer'); set('#pt-v', !sail ? '' : t < 1 ? 'centered' : `${t}° ${b.tiller * (b.awa || 0) > 0 ? 'toward' : 'away from'} the wind`); set('#pb-v', Math.round(b.board * 100) + '%');
    for (const [i, v] of [['#pt', Math.round((S.rev ? 1 : -1) * b.tiller * 42)], ['#ps', Math.round(b.sheetCmd)], ['#pb', Math.round(b.boardCmd * 100)]]) $(i).setAttribute('aria-valuenow', v);
    const g = paused ? 'Resume' : b.state === 'over' && !b.righting ? Math.abs(b.heel) < 50 ? 'Climb aboard' : 'Right the boat' : ''; set('#go', g); $('#go').classList.toggle('on', !!g); document.body.classList.toggle('down', !sail);
  }
}
