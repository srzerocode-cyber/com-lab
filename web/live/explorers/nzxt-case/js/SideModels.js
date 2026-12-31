// Example parts of a computer from a separate file. None of them belongs to the case.
import * as THREE from 'three';
const TEAL = new THREE.Color(0x0a7872);
export class ContextScene {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(1000); this.inner.add(model.scene); this.group.add(this.inner); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; if (m.map) m.map.anisotropy = 8; const flat = /^context_(limit|marks|free|block)/.test(this.idOf(o)); if (flat && /teal/.test(m.name)) Object.assign(m, { transparent: true, opacity: .45, depthWrite: false }); o.castShadow = !flat; o.receiveShadow = !flat; o.userData.component = registry.get(this.idOf(o)) ? this.idOf(o) : null; o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  idOf(o) { for (let p = o; p; p = p.parent) { const n = this.model.names.get(p); if (n && !/_body/.test(n)) return n; } return ''; }
  select(id) { this.markAll(id ? [id] : null); }
  /** Marks parts for a lesson or for the selection. */
  markAll(ids) { for (const m of this.meshes) if (m.material.emissive) { const on = !!ids?.includes(m.userData.component); m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  shown(m) { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === this.group) break; } return true; }
  setClipping(planes) { for (const m of this.meshes) { m.material.clippingPlanes = planes; m.material.needsUpdate = true; } }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => h.object.userData.component && this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
