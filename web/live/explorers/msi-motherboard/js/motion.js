// Shared time-based motion helpers. Fixed inner step keeps results independent of the display frame rate.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const quintic = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const H = 1 / 240;
/** Critically damped follower with a speed limit. Retargeting keeps the current value and velocity. */
export class Follower {
  constructor(value = 0, smooth = .2, maxSpeed = Infinity) { this.value = this.target = value; this.v = 0; this.smooth = smooth; this.maxSpeed = maxSpeed; this.acc = 0; this.eps = 1e-5; }
  get done() { return this.value === this.target && this.v === 0; }
  snap(x) { this.value = this.target = x; this.v = 0; this.acc = 0; }
  step(dt, rate = 1) {
    if (this.done) return false;
    this.acc += dt * rate;
    while (this.acc >= H) {
      this.acc -= H; const w = 2 / this.smooth, lim = this.maxSpeed * this.smooth, d = clamp(this.value - this.target, -lim, lim);
      const e = 1 / (1 + w * H + .48 * (w * H) ** 2 + .235 * (w * H) ** 3), tmp = (this.v + w * d) * H, before = this.target - this.value;
      this.v = (this.v - w * tmp) * e; let next = this.value - d + (d + tmp) * e;
      if ((before > 0) === (next > this.target)) { next = this.target; this.v = 0; }
      this.value = next;
      if (Math.abs(this.value - this.target) < this.eps && Math.abs(this.v) < this.eps * 60) { this.value = this.target; this.v = 0; this.acc = 0; break; }
    }
    return true;
  }
}
