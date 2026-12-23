// The sailor's hand on the tiller while holding a course. It goes straight to the angle that balances her (boat.helm, what the pull on the tiller tells you), leans harder
// as a gust arrives, and makes small corrections. Close to the wind and heeled further than body weight can hold, it gives a little and lets her come up to spill wind.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => ((a + 540) % 360 + 360) % 360 - 180;
export class Hold {
  constructor() { this.to = null; this.sum = 0; }
  // the course to hold as the key is let go: where she'll be pointing once the turn she's in has been stopped
  static from(b) { return b.heading - b.w[1] * 57.3 * .35; }
  steer(b, to, dt, most = .8) {
    if (to !== this.to) { this.to = to; this.sum = 0; } const e = wrap(to - b.heading), back = b.fwdSpeed < -.12, w = b.w[1] * 57.3; if (b.fwdSpeed > .5 && Math.abs(e) < 15) this.sum = clamp(this.sum + e * dt, -40, 40);
    const give = 1 - .6 * clamp((Math.abs(b.heel) - 8) / 8, 0, 1) * clamp((70 - Math.abs(b.awa)) / 15, 0, 1), t = back ? e * .034 + w * .021 : b.helm * give - (e * .034 + this.sum * .008 + w * .028);
    b.tillerCmd += clamp(clamp(t, -most, most) - b.tillerCmd, -3.2 * dt, 3.2 * dt);
  }
}
