// Owns the rest pose. Every other controller writes offsets relative to it, so nothing can accumulate.
import * as THREE from 'three';
export class AssemblyController {
  constructor(model) {
    this.byName = model.byName; this.rest = new Map();
    for (const [n, o] of model.byName) this.rest.set(n, { o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  }
  node(n) { return this.byName.get(n); }
  restPosition(n) { return this.rest.get(n)?.p; }
  offset(n, x, y, z) { const r = this.rest.get(n); if (r) r.o.position.set(r.p.x + x, r.p.y + y, r.p.z + z); }
  rotate(n, euler) { const r = this.rest.get(n); if (r) r.o.quaternion.copy(r.q).multiply(_q.setFromEuler(euler)); }
  /** Exact restore from stored transforms, not an inverse animation. */
  restore() { for (const r of this.rest.values()) { r.o.position.copy(r.p); r.o.quaternion.copy(r.q); r.o.scale.copy(r.s); } }
  maxDeviation() { let d = 0; for (const { o, p, q, s } of this.rest.values()) d = Math.max(d, o.position.distanceTo(p), o.quaternion.angleTo(q) > 1e-7 ? o.quaternion.angleTo(q) : 0, o.scale.distanceTo(s)); return d; }
}
const _q = new THREE.Quaternion();
