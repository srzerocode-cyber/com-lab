// Mechanical channels of the microphone: tilt, gain wheel, mute tap, filter removal and the desk tap. Followers, so every command can be interrupted.
import * as THREE from 'three';
import { Follower, quintic, clamp } from './motion.js';
const e = new THREE.Euler(), RAD = Math.PI / 180, TAP = 1.6;
export class MicMotionController {
  constructor(assembly) { this.assembly = assembly; this.tilt = new Follower(0, .3, 95); this.gain = new Follower(.5, .1, 3); this.filter = new Follower(0, .3, 1.1); this.press = new Follower(0, .06); this.tilt.eps = 1e-3; this.userTilt = 0; this.tap = -1; this.shake = 0; }
  get all() { return [this.tilt, this.gain, this.filter, this.press]; }
  get moving() { return this.tap >= 0 || !this.all.every(f => f.done); }
  get filterOff() { return this.filter.target > .5; }
  setTilt(d) { this.tilt.target = clamp(d, 0, 70); }
  setFilter(off) { this.filter.target = off ? 1 : 0; }
  pressMute() { this.press.value = 1; this.press.target = 0; }
  startTap() { this.tap = 0; }
  /** 0..1 position of the vibration on its way from the desk to the isolator, or null. */
  get wave() { return this.tap < 0 ? null : clamp(this.tap / (TAP * .7)); }
  park() { this.filter.target = 0; this.tap = -1; this.press.target = 0; this.tilt.target = this.userTilt; }
  snapTargets() { this.tap = -1; for (const f of this.all) f.snap(f.target); }
  update(dt) { let m = false; for (const f of this.all) m = f.step(dt) || m; if (this.tap >= 0) { this.tap += dt; if (this.tap > TAP) this.tap = -1; m = true; } return m; }
  /** level: 0 user tilt, 1 the horizontal pose used by the exploded view. */
  apply(level = 0) {
    const A = this.assembly, t = this.tap, s = t < 0 ? 0 : .22 * Math.sin(2 * Math.PI * 8 * t) * Math.exp(-4 * t) * (1 - t / TAP); this.angle = this.tilt.value * (1 - level) + 90 * level;
    A.rotate('mount_pivot__pivot', e.set((s - this.angle) * RAD, 0, 0)); A.rotate('gain_dial__pivot', e.set(0, 0, -(this.gain.value - .5) * 150 * RAD)); A.offset('mute_control__pivot', 0, 0, -.12 * this.press.value);
    const f = this.filter.value, up = quintic(f / .62), side = quintic((f - .5) / .5); A.offset('pop_filter__pivot', 74 * side, 106 * up - 60 * side, 0);
  }
}
