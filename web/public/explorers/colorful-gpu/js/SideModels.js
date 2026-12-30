// Separate assets: the enlarged cooling diagram and the example computer with its case and monitor. Neither is part of the card.
import * as THREE from 'three';
import { quintic } from './motion.js';
const TEAL = new THREE.Color(0x0a7872);
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(1000); this.inner.add(model.scene); this.group.add(this.inner); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; if (m.map) m.map.anisotropy = 8; o.userData.a0 = m.opacity; o.userData.t0 = m.transparent; o.castShadow = !m.transparent; o.receiveShadow = true; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  select(id) { for (const m of this.meshes) if (m.material.emissive && m.userData.component !== 'context_screen') { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  fade(k) { if (k === this.k) return; this.k = k; for (const m of this.meshes) { m.material.transparent = k < 1 || !!m.userData.t0; m.material.opacity = k * (m.userData.a0 ?? 1); m.castShadow = k > .5 && !m.userData.t0; } }
  shown(m) { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === this.group) break; } return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object) && h.object.userData.component !== 'context_side') ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
/** How far each layer lifts when the diagram is pulled apart, in mm at full spread. */
const LIFT = { edu_board: 0, edu_gpu: 12, edu_paste: 26, edu_base_plate: 40, edu_heat_pipe: 60, edu_fins: 84, edu_fan: 118 };
export class Layers extends SideModel {
  constructor(model, registry) { super(model, registry); this.inner.rotation.x = -Math.PI / 2; this.nodes = Object.entries(LIFT).map(([n, l]) => ({ o: model.byName.get(n), z: model.byName.get(n).position.z, l })); this.spread = 0; }
  /** Large view for the lesson, or a small sample beside the exploded card. */
  place(section, k = 1) { if (section) { this.group.position.set(0, 0, 0); this.group.scale.setScalar(1); } else { this.group.position.set(300, 160, 30); this.group.scale.setScalar(Math.max(1e-3, .85 * k)); this.set(.35); } }
  set(s) { this.spread = s; for (const n of this.nodes) n.o.position.z = n.z + n.l * s; }
}
/** The example computer. The small monitor shows a picture drawn by this page. */
export class ContextScene extends SideModel {
  constructor(model, registry) {
    super(model, registry); this.canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 370 }); this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.anisotropy = 8;
    const m = this.screen = this.meshes.find(q => q.userData.component === 'context_screen'); m.material = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }); m.userData.e0 = null; m.castShadow = false;
  }
  paint(f) { f(this.canvas.getContext('2d'), this.canvas.width, this.canvas.height); this.tex.needsUpdate = true; }
}
export { quintic };
