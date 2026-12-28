// Mechanical channels of the headset. Followers, so every command can be interrupted and never accumulates.
import * as THREE from 'three';
import { Follower, clamp, quintic } from './motion.js';
const e = new THREE.Euler(), RAD = Math.PI / 180, RW = 10.15;
export const TRAVEL = 22, BOOM_STOP = 60, LIFT = 46;
export class HeadsetMotionController {
  constructor(assembly, layout) {
    this.assembly = assembly; this.tan = layout.slider_tangent; this.give = layout.band_give; const f = (s, m, v = 0) => new Follower(v, s, m);
    this.sl = f(.22, 40); this.sr = f(.22, 40); this.rl = f(.25, 75); this.rr = f(.25, 75); this.pl = f(.25, 1.3); this.pr = f(.25, 1.3); this.boom = f(.25, 1.2); this.press = f(.06); this.volume = f(.12, 2, .5); this.route = f(.12, 6); this.multi = f(.06);
    for (const k of ['sl', 'sr', 'rl', 'rr']) this[k].eps = 1e-3; this.userBoom = 0; this.wantL = 0;
  }
  get all() { return [this.sl, this.sr, this.rl, this.rr, this.pl, this.pr, this.boom, this.press, this.volume, this.route, this.multi]; }
  get moving() { return !this.all.every(f => f.done); }
  get boomOff() { return this.boom.target > .5; }
  get boomGone() { return this.boom.value > .97; }
  get plateOff() { return { l: this.pl.target > .5, r: this.pr.target > .5 }; }
  /** Pose channels that must be home before parts separate. */
  get home() { return ['sl', 'sr', 'rl', 'rr', 'pl', 'pr', 'boom'].every(k => this[k].value === 0); }
  setSlider(k, mm) { this['s' + k].target = clamp(mm, 0, TRAVEL); }
  /** The left cup stops at 60 degrees while the boom is attached. Returns false when the stop was used. */
  setSwivel(k, deg) { const d = clamp(deg, 0, 90), held = k === 'l' && d > BOOM_STOP && !this.boomOff; if (k === 'l') this.wantL = d; this['r' + k].target = held ? BOOM_STOP : d; return !held; }
  setPlate(k, off) { this['p' + k].target = off ? 1 : 0; }
  setBoom(off) { if (!off && this.rl.target > BOOM_STOP) { this.rl.target = BOOM_STOP; } this.boom.target = off ? 1 : 0; }
  pressMute() { this.press.value = 1; this.press.target = 0; }
  pressMulti() { this.multi.value = 1; this.multi.target = 0; }
  park(boom = this.userBoom) { for (const k of ['sl', 'sr', 'rl', 'rr', 'pl', 'pr', 'press', 'multi']) this[k].target = 0; this.wantL = 0; this.boom.target = boom; }
  snapTargets() { for (const f of this.all) f.snap(f.target); }
  update(dt) {
    let m = false; for (const f of this.all) {
      if (f === this.rl && f.target > BOOM_STOP && this.boom.value < .97 && f.value >= BOOM_STOP - .01) continue;   // waits until the boom has left
      if (f === this.boom && f.target < f.value && this.rl.value > BOOM_STOP) continue;                          // waits until the cup is back
      if (f === this.rl && f.target > BOOM_STOP && this.boom.value < .97) { const t = f.target; f.target = BOOM_STOP; m = f.step(dt) || m; f.target = t; continue; }
      m = f.step(dt) || m;
    }
    return m;
  }
  /** Angle the band gives while a cup turns. */
  bend(d) { return this.give.max_deg * Math.max(0, Math.sin(Math.PI * d / 90)) ** this.give.exponent; }
  get lowest() { return Math.max(this.sl.value, this.sr.value); }
  apply() {
    const A = this.assembly; for (const [k, g] of [['l', -1], ['r', 1]]) {
      const s = this['s' + k].value, d = this['r' + k].value, T = this.tan[k]; A.offset(`slider_${k}__pivot`, T[0] * s, T[2] * s, -T[1] * s); A.rotate(`slider_${k}__pivot`, e.set(0, 0, -g * this.bend(d) * RAD));
      A.rotate(`swivel_${k}__pivot`, e.set(0, 0, -g * d * RAD)); A.offset(`plate_${k}__pivot`, 0, LIFT * quintic(this['p' + k].value), 0);
    }
    const b = quintic(this.boom.value); A.offset('boom_mic__pivot', -6 * b, 44 * b, 0); A.offset('mic_control__pivot', 0, -.45 * this.press.value, 0); A.offset('multifunction_button__pivot', 0, -.45 * this.multi.value, 0);
    const a = (this.volume.value - .5) * 160 * RAD; A.rotate('volume_control__pivot', e.set(0, 0, a)); A.offset('volume_control__pivot', -Math.sin(a) * RW, -RW + Math.cos(a) * RW, 0); A.offset('mode_switch__pivot', -2.9 * (1 - this.route.value), 0, 0);
  }
}
