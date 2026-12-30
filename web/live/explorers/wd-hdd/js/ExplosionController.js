// 0..1 separation. Each component follows its own window of the same value, so scrubbing, reversing and retargeting are one mechanism.
import { Follower, quintic, clamp } from './motion.js';
export class ExplosionController {
  constructor(data, assembly) {
    this.parts = data.components.filter(c => c.explode_vector.some(v => v)).map(c => ({ id: c.component_id, node: `${c.component_id}__explode`, v: [c.explode_vector[0], c.explode_vector[2], -c.explode_vector[1]], w: c.explode_window }));
    this.flexes = data.components.filter(c => c.hide_when_separated).map(c => ({ id: c.component_id, at: c.hide_when_separated[0] })); this.assembly = assembly; this.f = new Follower(0, .45, .5); this.f.eps = 1.5e-4; this.reduced = false;
  }
  get value() { return this.f.value; } get target() { return this.f.target; } get moving() { return !this.f.done; }
  get inset() { return quintic((this.value - .8) / .2); }
  to(t) { this.f.target = clamp(t); if (this.reduced) this.f.snap(clamp(t)); }
  scrub(t) { this.f.snap(clamp(t)); }
  partProgress(p, t = this.value) { return quintic((t - p.w[0]) / (p.w[1] - p.w[0])); }
  update(dt, rate) { return this.f.step(dt, rate); }
  apply(t = this.value) { for (const p of this.parts) { const k = this.partProgress(p, t); this.assembly.offset(p.node, p.v[0] * k, p.v[1] * k, p.v[2] * k); } }
  /** Flexible leads are not stretched: they disappear before their ends move apart. */
  gone(id) { const f = this.flexes.find(q => q.id === id); return !!f && this.value > f.at; }
}
