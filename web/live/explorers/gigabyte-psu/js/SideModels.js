// Separate assets: the enlarged function chain and the example computer. Neither is part of the supply.
import * as THREE from 'three';
import { quintic } from './motion.js';
const TEAL = new THREE.Color(0x0a7872);
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(1000); this.inner.add(model.scene); this.group.add(this.inner); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; if (m.map) m.map.anisotropy = 8; const clear = /glass/.test(m.name); if (clear) Object.assign(m, { transparent: true, opacity: .16, depthWrite: false }); o.userData.o = m.opacity; o.castShadow = !clear; o.receiveShadow = !clear; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  select(id) { for (const m of this.meshes) if (m.material.emissive) { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  fade(k) { if (k === this.k) return; this.k = k; for (const m of this.meshes) { const o = m.userData.o; m.material.transparent = k * o < 1; m.material.opacity = k * o; m.castShadow = k > .5 && o === 1; } }
  shown(m) { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === this.group) break; } return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
/** Enlarged chain of functions. The spread lifts the blocks off their plate so that both sides of the barrier can be told apart. */
export class Layers extends SideModel {
  constructor(model, registry) { super(model, registry); this.nodes = [...model.byName].filter(([n]) => /^edu_(chain|slab)_/.test(n) && !/_body$/.test(n)).map(([n, o]) => ({ o, y: o.position.y, z: o.position.z, l: /slab_hv|slab_lv/.test(n) ? 0 : /transformer|standby/.test(n) ? 26 : 12, s: /slab_hv|ac_input|filter|rectifier|pfc|storage|switching/.test(n) ? -14 : /transformer|standby/.test(n) ? 0 : 14 })); this.spread = 0; }
  /** Large view for the lesson, or a small sample beside the separated supply. */
  place(section, k = 1) { if (section) { this.group.position.set(0, 0, 0); this.group.scale.setScalar(1); } else { this.group.position.set(-150, -41, 60); this.group.scale.setScalar(Math.max(1e-3, .66 * k)); this.set(0); } }
  set(s) { this.spread = s; for (const n of this.nodes) { n.o.position.y = n.y + n.l * s; n.o.position.z = n.z + n.s * s; } }
}
export class ContextScene extends SideModel {}
export { quintic };
