// Whole-package movement: flip, quarter turns and lowering into the socket. Values are followers, so every command can be interrupted.
import * as THREE from 'three';
import { Follower } from './motion.js';
const RAISED = 18, FLIP_LIFT = 22, e = new THREE.Euler(0, 0, 0, 'YXZ');
export class PackageMotionController {
  constructor(assembly, onEvent = () => {}) { this.assembly = assembly; this.onEvent = onEvent; this.flip = new Follower(0, .28, .85); this.turn = new Follower(0, .16, 2.2); this.lift = new Follower(0, .24, 28); this.lever = new Follower(0, .2, 1.8); this.lever.eps = 1e-3; this.verdict = null; this.next = null; for (const f of [this.flip, this.turn]) f.eps = 1e-4; this.lift.eps = 1e-3; }
  get moving() { return ![this.flip, this.turn, this.lift, this.lever].every(f => f.done) || !!this.next; }
  get atRest() { return this.flip.value < .01 && this.lift.value < .05 && Math.abs(this.turn.value - Math.round(this.turn.value / 4) * 4) < .01; }
  /** 0 is correct; 1 to 3 are the wrong quarter turns. */
  get quarter() { return ((Math.round(this.turn.target) % 4) + 4) % 4; }
  get seated() { return this.lift.target === 0 && this.lift.value === 0 && !this.next; }
  setFlip(on) { this.flip.target = on ? 1 : 0; this.verdict = null; }
  /** Lever: 0 down, 1 raised. It only comes down on a seated processor, and only a raised lever lets the pins in. */
  setLever(up) { if (!up && !(this.lift.target === 0 && this.quarter === 0)) { this.verdict = 'wait'; return false; } this.lever.target = up ? 1 : 0; this.verdict = up ? (this.lift.target === 0 ? 'good' : 'wait') : 'locked'; return true; }
  beginAlign() { this.lever.target = 0; this.flip.target = 0; this.turn.snap(0); this.turn.target = 2; this.lift.target = RAISED; this.verdict = 'wait'; this.next = null; }
  rotate() { if (this.verdict === 'locked') this.lever.target = 1; this.next = null; this.lift.target = RAISED; this.turn.target = Math.round(this.turn.target) + 1; this.verdict = 'wait'; }
  raise() { if (this.verdict === 'locked') this.lever.target = 1; this.next = null; this.lift.target = RAISED; this.verdict = 'wait'; }
  /** The wrong corner never reaches the socket: the package dips a little, both corner marks light up and it rises again. */
  seat() { if (this.verdict === 'locked') return true; if (this.lever.target !== 1) { this.verdict = 'lever'; return false; } if (this.quarter === 0) { this.lift.target = 0; this.verdict = 'good'; return true; } this.lift.target = 13; this.next = RAISED; this.verdict = 'bad'; this.onEvent('mismatch', this.quarter); return false; }
  park() { this.next = null; this.verdict = null; this.lever.target = 0; this.flip.target = 0; this.lift.target = 0; this.turn.target = Math.round(this.turn.target / 4) * 4; }
  snapRest() { this.next = null; this.verdict = null; this.lever.snap(0); this.flip.snap(0); this.lift.snap(0); this.turn.snap(0); }
  snapTargets() { if (this.next != null) { this.lift.target = this.next; this.next = null; } for (const f of [this.flip, this.turn, this.lift, this.lever]) f.snap(f.target); }
  update(dt) {
    let m = this.flip.step(dt); if (this.lift.value < .05 || this.lever.target === 1 || this.lift.value > 14) m = this.lever.step(dt) || m; else if (!this.lever.done) m = true; const clear = this.lift.value > 14 || Math.abs(this.turn.value - this.turn.target) > .02 && this.lift.target === 0 && this.lift.value > 8;
    if (clear || this.lift.target === 0 && this.lift.value === 0) m = this.turn.step(dt) || m; else if (!this.turn.done) m = true;
    if (!(this.lift.target === 0 && (!this.turn.done && this.lift.value > 14 || this.lever.target === 1 && this.lever.value < .97 && this.lift.value > 8)) && !(this.lift.target > 0 && this.lift.value < 1 && this.lever.target === 1 && this.lever.value < .97)) m = this.lift.step(dt) || m;   // straighten first, then come down
    if (this.next != null && this.lift.done) { this.lift.target = this.next; this.next = null; m = true; } return m;
  }
  apply() { const f = this.flip.value, a = Math.PI * f; e.set(0, this.turn.value * Math.PI / 2, -a); this.assembly.offset('package_pivot', 0, FLIP_LIFT * Math.sin(a) + this.lift.value, 0); this.assembly.rotate('package_pivot', e); }
}
