// 0..1 separation. Each component follows its own window of the same value, so scrubbing, reversing and retargeting are one mechanism.
import { Follower, quintic, clamp } from './motion.js';
export class ExplosionController {
  constructor(data, assembly) {
    this.parts = data.components.filter(c => c.explode_vector.some(v => v)).map(c => ({ id: c.component_id, node: `${c.component_id}__explode`, v: [c.explode_vector[0], c.explode_vector[2], -c.explode_vector[1]], w: c.explode_window }));
    this.assembly = assembly; this.f = new Follower(0, .45, .5); this.f.eps = 1.5e-4; this.reduced = false;
  }
  get value() { return this.f.value; } get target() { return this.f.target; } get moving() { return !this.f.done; }
  get inset() { return quintic((this.value - .8) / .2); }
  /** Size of the labelled electronics drawing inside the arch. */
  get boards() { return quintic((this.value - .5) / .35); }
  /** The desk plane sinks as the parts spread downwards. */
  get drop() { return 70 * quintic(this.value * 1.6); }
  to(t) { this.f.target = clamp(t); if (this.reduced) this.f.snap(clamp(t)); }
  scrub(t) { this.f.snap(clamp(t)); }
  partProgress(p, t = this.value) { return quintic((t - p.w[0]) / (p.w[1] - p.w[0])); }
  update(dt, rate) { return this.f.step(dt, rate); }
  apply() { for (const p of this.parts) { const k = this.partProgress(p); this.assembly.offset(p.node, p.v[0] * k, p.v[1] * k, p.v[2] * k); } }
}
