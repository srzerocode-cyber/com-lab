// Separate assets: the enlarged heat-pipe diagram and the example computer. Neither is part of the cooler.
import * as THREE from 'three';
import { quintic } from './motion.js';
const TEAL = new THREE.Color(0x0a7872);
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(1000); this.inner.add(model.scene); this.group.add(this.inner); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; if (m.map) m.map.anisotropy = 8; const clear = /glass/.test(m.name); if (clear) Object.assign(m, { transparent: true, opacity: .16, depthWrite: false }); o.userData.o = m.opacity; o.castShadow = !clear; o.receiveShadow = !clear; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  select(id) { for (const m of this.meshes) if (m.material.emissive) { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  /** Marks several parts at once for a lesson. */
  markAll(ids) { for (const m of this.meshes) if (m.material.emissive) { const on = !!ids?.includes(m.userData.component); m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .55 : m.userData.i0; } }
  fade(k) { if (k === this.k) return; this.k = k; for (const m of this.meshes) { const o = m.userData.o; m.material.transparent = k * o < 1; m.material.opacity = k * o; m.castShadow = k > .5 && o === 1; } }
  shown(m) { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === this.group) break; } return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
/** Enlarged heat-pipe diagram. The spread pulls its layers apart so that wall, wick and flow can be told apart. */
export class Layers extends SideModel {
  constructor(model, registry) { super(model, registry); const V = { cycle_cpu: [0, -26, 0], cycle_paste: [0, -14, 0], cycle_base: [0, 0, -34], cycle_pipe: [0, 0, 0], cycle_wick: [0, 0, 26], cycle_vapour: [0, 0, 50], cycle_liquid: [0, 0, 38], cycle_fins: [0, 0, -34], cycle_heat: [0, -7, 26], cycle_air: [0, 18, -34] }; this.nodes = Object.entries(V).map(([n, v]) => ({ o: model.byName.get(n), v })).filter(n => n.o).map(n => ({ ...n, p: n.o.position.clone() })); this.spread = 0; }
  /** Large view for the lesson, or a small sample beside the separated cooler. */
  place(section, k = 1) { if (section) { this.group.position.set(0, 0, 0); this.group.scale.setScalar(1); } else { this.group.position.set(-190, 60, -130); this.group.scale.setScalar(Math.max(1e-3, .55 * k)); this.set(0); } }
  set(s) { this.spread = s; for (const n of this.nodes) n.o.position.set(n.p.x + n.v[0] * s, n.p.y + n.v[1] * s, n.p.z + n.v[2] * s); }
}
export class ContextScene extends SideModel {}
export { quintic };
