// Five rotors as plain numbers. No DOM and no three.js. The angle is exact: RPM x 2 pi / 60 x time x playback scale, so 30, 60 and 120 frames per second agree.
// The RPM is chosen by the learner inside the published 1500 +/- 200. It is not read from a fan.
import { CASE, UNITS, speedOk } from './case.js';
const TAU = Math.PI * 2;
/** Playback scales: one turn at 1500 RPM takes 2 s, or 6 s in slow motion. Full speed would seem to stand still or turn backwards on a screen. */
export const RATES = { view: 1 / 50, slow: 1 / 150 }, BLADES = 9, STEP_S = .001;
export const ROTORS = { side: ['side_rotor_01', 'side_rotor_02', 'side_rotor_03'], bottom: ['bottom_rotor'], rear: ['rear_rotor'] };
export class Fans {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { rpm: CASE.fan.rpm, running: false, paused: false, slow: false, time: 0, on: Object.fromEntries(UNITS.map(u => [u, true])), phase: Object.fromEntries(UNITS.map(u => [u, 0])) }); }
  get rate() { return RATES[this.slow ? 'slow' : 'view']; }
  get rest() { return !this.running; }
  get turning() { return this.running && !this.paused; }
  get turnTime() { return 60 / this.rpm / this.rate; }
  setRpm(rpm) { if (!speedOk(rpm)) return false; this.rpm = rpm; return true; }
  run(on) { this.running = on; this.paused = false; }
  /** Which fan units have a motor connection. */
  feed(on) { Object.assign(this.on, on); }
  angle(u) { return this.phase[u] % TAU; }
  #add(real, rate) { this.time += real * rate; for (const u of UNITS) if (this.on[u]) this.phase[u] += this.rpm * TAU / 60 * real * rate; }
  advance(dt) { if (!this.turning) return false; this.#add(dt, this.rate); return true; }
  /** One small step of real time while paused. */
  step(seconds = STEP_S) { if (!this.running || !this.paused) return false; this.#add(seconds, 1); return true; }
  /** Share of a blade gap between two frames; above one half the blades would seem to turn backwards. */
  static blur(fps, rpm = 1700, rate = RATES.view) { return rpm / 60 * rate * BLADES / fps; }
}
