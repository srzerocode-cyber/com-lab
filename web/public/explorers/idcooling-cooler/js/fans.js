// Both rotors as plain numbers. No DOM and no three.js. The angle is exact: RPM x 2 pi / 60 x time x playback scale, so 30, 60 and 120 frames per second agree.
// The RPM is chosen by the learner. It is not read from a fan and it is no speed curve of this model.
import { COOLER, speedOk } from './cooler.js';
const TAU = Math.PI * 2;
/** Playback scales. Even the faster one is slowed down, because blades at full speed would seem to stand still or turn backwards on a screen. */
export const RATES = { view: 1 / 8, slow: 1 / 20 }, BLADES = 5, STEP_S = .001;
export class Fans {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { rpm: 1000, running: false, paused: false, slow: false, phase: 0, time: 0 }); }
  get rate() { return RATES[this.slow ? 'slow' : 'view']; }
  get rest() { return !this.running; }
  get turning() { return this.running && !this.paused; }
  /** Seconds on the screen for one turn. */
  get turnTime() { return 60 / this.rpm / this.rate; }
  setRpm(rpm) { if (!speedOk(rpm)) return false; this.rpm = rpm; return true; }
  run(on) { this.running = on; this.paused = false; }
  angle() { return this.phase % TAU; }
  advance(dt) { if (!this.turning) return false; this.time += dt * this.rate; this.phase += this.rpm * TAU / 60 * dt * this.rate; return true; }
  /** One small step of real time while paused. */
  step(seconds = STEP_S) { if (!this.running || !this.paused) return false; this.time += seconds; this.phase += this.rpm * TAU / 60 * seconds; return true; }
  /** Share of a blade gap between two frames; above one half the blades would seem to turn backwards. */
  static blur(fps, rpm = COOLER.fan.rpm[1], rate = RATES.view) { return rpm / 60 * rate * BLADES / fps; }
}
