// Two separate assets: the side section of the stacked cache, and the simplified AM5 surroundings. Neither is part of the processor.
import * as THREE from 'three';
import { Follower } from './motion.js';
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.group.scale.setScalar(1000); this.group.add(model.scene); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; o.castShadow = o.receiveShadow = true; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  show(id, on) { const o = this.model.byName.get(id); if (o) o.visible = on; }
  select(id) { for (const m of this.meshes) if (m.material.emissive) { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  shown(m) { for (let p = m; p && p !== this.group; p = p.parent) if (!p.visible) return false; return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
const TEAL = new THREE.Color(0x0a7872);
export class CacheSection extends SideModel {
  constructor(model, data, registry) { super(model, registry); this.layers = data.layers; this.spread = new Follower(1, .3, 1.6); this.rest = new Map(this.layers.map(l => [l.component_id, model.byName.get(l.component_id).position.y])); this.setMode('cache'); this.apply(); }
  /** cache: layers apart, processor only. thermal: layers closed, paste, cooler and arrows added. */
  setMode(mode) { this.mode = mode; const heat = mode === 'thermal'; for (const l of this.layers) this.show(l.component_id, l.group === 'cpu' || heat); this.spread.target = heat ? 0 : 1; }
  apply() { for (const l of this.layers) this.model.byName.get(l.component_id).position.y = this.rest.get(l.component_id) + l.spread_z * this.spread.value; }
  update(dt) { if (!this.spread.step(dt)) return false; this.apply(); return true; }
}
export class ContextScene extends SideModel {
  constructor(model, registry) {
    super(model, registry); const ring = r => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, .32, 10, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc2410c, depthTest: false, transparent: true })); m.renderOrder = 9; m.visible = false; return m; };
    this.cpuRing = ring(2.8); this.cpuRing.position.set(-17.6, -1.6, -17.6); this.socketRing = ring(3.2); this.socketRing.position.set(-22.4, 1.2, -22.4); this.mode = null;
  }
  setMode(mode, cooler = false) { this.mode = mode; this.group.visible = !!mode; for (const id of ['context_ddr5', 'context_pcie']) this.show(id, mode === 'around'); for (const id of ['context_cooler', 'context_tim_external']) this.show(id, mode === 'around' && cooler); this.show('context_socket_frame', mode === 'around'); this.cpuRing.visible = this.socketRing.visible = mode === 'align'; }
  rings(verdict) { const c = verdict === 'good' ? 0x0a7872 : 0xc2410c; for (const r of [this.cpuRing, this.socketRing]) { r.material.color.set(c); } }
}
