// Separate assets: the enlarged moving-coil driver and the generic lesson devices. Neither is part of the headset.
import * as THREE from 'three';
import { coil } from './headset.js';
const TEAL = new THREE.Color(0x0a7872);
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(1000); this.inner.add(model.scene); this.group.add(this.inner); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; o.castShadow = o.receiveShadow = true; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  show(id, on) { const o = this.model.byName.get(id); if (o) o.visible = on; }
  select(id) { for (const m of this.meshes) if (m.material.emissive) { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  shown(m) { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === this.group) break; } return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
const TRAVEL = 2.6;
export class Transducer extends SideModel {
  constructor(model, registry) { super(model, registry); this.mv = model.byName.get('edu_moving'); this.rest = this.mv.position.y; this.sr = []; model.byName.get('edu_surround').traverse(o => { if (o.isMesh) this.sr.push(o); }); this.phase = 0; this.playing = false; this.magnet = model.byName.get('edu_magnet'); }
  /** Large front view for the lesson, or a small inset in front of the exploded parts. */
  place(section, k = 1) { if (section) { this.group.position.set(0, 0, 0); this.group.scale.setScalar(1); this.group.rotation.set(0, 0, 0); } else { this.group.position.set(0, -42, 34); this.group.scale.setScalar(Math.max(1e-3, .9 * k)); this.group.rotation.set(.35, 0, 0); } }
  setPhase(p) { this.phase = ((p % 1) + 1) % 1; this.apply(); }
  get state() { return coil(this.phase); }
  apply() { const d = TRAVEL * this.state.x; this.mv.position.y = this.rest + d; for (const m of this.sr) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = d; }
  update(dt) { if (!this.playing) return false; this.setPhase(this.phase + dt / 4); return true; }
}
export class ContextScene extends SideModel {
  constructor(model, registry) { super(model, registry); this.voiceNode = model.byName.get('context_voice'); }
  setMode({ computer = false, phone = false, voice = false } = {}) { this.show('context_computer', computer); this.show('context_phone', phone); this.show('context_voice', voice); this.group.visible = computer || phone || voice; }
}
