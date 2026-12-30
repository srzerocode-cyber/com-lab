// The three fans as plain numbers. No DOM and no three.js. The angle comes from elapsed time, so 30, 60 and 120 frames per second agree.
// Speeds are chosen for the screen: slow enough that the blades never seem to turn backwards. They are not RPM values of the real card.
const TAU = Math.PI * 2;
export const HANDS = [1, -1, 1], BLADES = 9, SPEEDS = { stop: 0, low: .5, high: 1.2 }, SLOW = .15, RAMP = .8;   // shown turns per second; turns per second gained in one second
/** Seen from the front: +1 is counter-clockwise (outer fans), -1 clockwise (centre fan). */
export class Fans {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { mode: 'stop', slow: false, v: 0, phi: 0, turns: 0, paused: false }); }
  get rest() { return this.v === 0 && this.mode === 'stop'; }
  get target() { return SPEEDS[this.mode]; }
  /** Turns per second on the screen. */
  get shown() { return this.v * (this.slow ? SLOW : 1); }
  set(mode) { if (!(mode in SPEEDS)) return false; this.mode = mode; return true; }
  angle(i) { return HANDS[i] * this.phi; }
  /** Exact integral of a speed that changes evenly, so the size of dt does not matter. */
  advance(dt) {
    if (this.paused || this.rest) return false; const d = this.target - this.v, t = Math.min(dt, Math.abs(d) / RAMP), v1 = Math.abs(d) <= RAMP * dt + 1e-12 ? this.target : this.v + Math.sign(d) * RAMP * t;
    const turns = ((this.v + v1) / 2 * t + v1 * (dt - t)) * (this.slow ? SLOW : 1); this.v = v1; this.turns += turns; this.phi = (this.phi + turns * TAU) % TAU; return true;
  }
  /** Largest step of one blade gap between two frames; above one half the fan would seem to turn backwards. */
  static blur(fps, speed = SPEEDS.high) { return speed * BLADES / fps; }
  stop() { const m = this.mode !== 'stop' || this.v > 0; this.mode = 'stop'; this.paused = false; return m; }
  finish() { this.paused = false; this.v = this.target; }
}
