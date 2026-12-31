// Deterministic hover: a pure function of time, so it never drifts. Only separated parts hover; the chassis, its feet and the assembled case stay still.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
const TAU = Math.PI * 2, e = new THREE.Euler();
export class FloatingMotionController {
  constructor(profiles, assembly) {
    this.assembly = assembly; this.levels = profiles.levels; this.level = profiles.default; this.t = 0; this.amount = 0;
    this.parts = profiles.profiles.map(p => ({ ...p, node: `${p.component_id}__float`, weight: new Follower(1, .35) }));
    this.gain = new Follower(this.levels[this.level], .5); this.suppressed = false; this.bound = profiles.bounds_mm;
  }
  setLevel(l) { this.level = l; }
  select(id) { for (const p of this.parts) p.weight.target = p.component_id === id ? .1 : 1; }
  update(dt, rate, explode) {
    this.gain.target = this.suppressed ? 0 : this.levels[this.level]; let moving = this.gain.step(dt);
    for (const p of this.parts) moving = p.weight.step(dt) || moving;
    this.amount = this.gain.value * quintic(explode * 1.6 - .3);
    if (this.amount > 1e-6) { this.t += dt * rate; moving = true; }
    return moving;
  }
  sample(p, t = this.t) { return Math.sin(TAU * p.frequency_hz * t + p.phase); }
  apply() {
    for (const p of this.parts) {
      const k = this.amount * p.weight.value, s = this.sample(p), c = Math.sin(TAU * p.frequency_hz * .73 * this.t + p.phase * 1.7);
      this.assembly.offset(p.node, c * p.amplitude_mm * .25 * k, s * p.amplitude_mm * k, 0);
      this.assembly.rotate(p.node, e.set(c * p.rotation_deg * k * Math.PI / 180, 0, s * p.rotation_deg * k * Math.PI / 180));
    }
  }
}
