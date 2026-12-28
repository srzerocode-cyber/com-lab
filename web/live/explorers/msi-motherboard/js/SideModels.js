// Separate assets: the enlarged laminate sample and the lesson parts. Neither is part of the retail board.
import * as THREE from 'three';
import { quintic } from './motion.js';
const TEAL = new THREE.Color(0x0a7872);
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(1000); this.inner.add(model.scene); this.group.add(this.inner); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; if (m.map) m.map.anisotropy = 8; o.castShadow = o.receiveShadow = true; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  select(id) { for (const m of this.meshes) if (m.material.emissive) { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  shown(m) { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === this.group) break; } return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
const STACK = ['edu_mask_bottom', 'edu_copper_4', 'edu_prepreg_2', 'edu_copper_3', 'edu_core', 'edu_copper_2', 'edu_prepreg_1', 'edu_copper_1', 'edu_mask_top', 'edu_silkscreen'];
export class Layers extends SideModel {
  constructor(model, registry) { super(model, registry); this.nodes = STACK.map(n => ({ o: model.byName.get(n), y: model.byName.get(n).position.y })); this.spread = 0; }
  /** Large view for the lesson, or a small sample beside the exploded board. */
  place(section, k = 1) { this.group.rotation.set(0, 0, 0); if (section) { this.group.position.set(0, 0, 0); this.group.scale.setScalar(1); } else { this.group.position.set(268, 0, -70); this.group.scale.setScalar(Math.max(1e-3, .62 * k)); this.set(.35); } }
  set(s) { this.spread = s; this.nodes.forEach((n, i) => { n.o.position.y = n.y + (i - 4) * 11 * s; }); }
}
export class ContextScene extends SideModel {}
export { quintic };
