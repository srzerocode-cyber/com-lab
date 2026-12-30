// 0..1 separation. Each component follows its own window of the same value, so scrubbing, reversing and retargeting are one mechanism.
import * as THREE from 'three';
import { Follower, quintic, clamp } from './motion.js';
const _e = new THREE.Euler();
export class ExplosionController {
  constructor(data, assembly) {
    this.parts = data.components.filter(c => c.explode_vector.some(v => v)).map(c => ({ id: c.component_id, node: `${c.component_id}__explode`, v: [c.explode_vector[0], c.explode_vector[2], -c.explode_vector[1]], w: c.explode_window }));
    this.swings = data.components.filter(c => c.swing).map(c => ({ node: `${c.component_id}__explode`, ...c.swing })); this.assembly = assembly; this.f = new Follower(0, .45, .5); this.f.eps = 1.5e-4; this.reduced = false;
  }
  get value() { return this.f.value; } get target() { return this.f.target; } get moving() { return !this.f.done; }
  get inset() { return quintic((this.value - .8) / .2); }
    to(t) { this.f.target = clamp(t); if (this.reduced) this.f.snap(clamp(t)); }
  scrub(t) { this.f.snap(clamp(t)); }
  partProgress(p, t = this.value) { return quintic((t - p.w[0]) / (p.w[1] - p.w[0])); }
  update(dt, rate) { return this.f.step(dt, rate); }
  apply(t = this.value) { for (const p of this.parts) { const k = this.partProgress(p, t); this.assembly.offset(p.node, p.v[0] * k, p.v[1] * k, p.v[2] * k); }
    for (const s of this.swings) this.assembly.rotate(s.node, _e.set(s.degrees * (quintic((t - s.open[0]) / (s.open[1] - s.open[0])) - quintic((t - s.close[0]) / (s.close[1] - s.close[0]))) * Math.PI / 180, 0, 0));   // spring hooks bend aside while parts pass
   }
}
