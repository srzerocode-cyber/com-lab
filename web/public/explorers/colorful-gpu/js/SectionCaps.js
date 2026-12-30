// Fills the cut faces of solid parts with a flat colour, so the cutaway reads as solid material. Stencil counting per solid, only while cutting.
import * as THREE from 'three';
const SOLIDS = [[/^pcb_main$/, /^pcb_(edge|face)$/, 0x2a3034], [/^gpu_package$/, /^(substrate|die)$/, 0x5d7f6c], [/^cold_plate$/, /^base_/, 0xc98a55], [/^heat_pipes$/, null, 0xc98a55], [/^shroud$/, /^shroud_/, 0xd9dde0], [/^fan_0\d_rotor$/, /^rotor_white$/, 0xc6cdd1]];
const st = (side, op) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
export class SectionCaps {
  constructor(plane) {
    this.back = st(THREE.BackSide, THREE.IncrementWrapStencilOp); this.front = st(THREE.FrontSide, THREE.DecrementWrapStencilOp); this.back.clippingPlanes = this.front.clippingPlanes = [plane]; this.plane = plane; this.scene = new THREE.Scene();
    this.cap = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp, side: THREE.DoubleSide, toneMapped: false })); this.scene.add(this.cap);
  }
  render(renderer, camera, scene, batches) {
    const root = batches.group, keep = batches.batches.map(b => b.visible), over = batches.overlay.visible, bg = scene.background, others = scene.children.filter(c => c !== root && c.visible), auto = renderer.autoClear, shadow = renderer.shadowMap.needsUpdate; renderer.autoClear = false; scene.background = null; for (const o of others) o.visible = false; batches.overlay.visible = false; renderer.shadowMap.needsUpdate = false;
    for (const [part, mats, colour] of SOLIDS) {
      const on = batches.records.filter(r => part.test(r.component) && r.visible && !r.ghost && (!mats || mats.test(r.batch.name.slice(6)))); if (!on.length) continue; const use = new Set(on.map(r => r.batch)); for (const b of batches.batches) b.visible = use.has(b); const off = batches.records.filter(r => use.has(r.batch) && !on.includes(r) && r.visible && !r.ghost); for (const r of off) r.batch.setVisibleAt(r.iid, false);
      for (const m of [this.back, this.front]) { scene.overrideMaterial = m; renderer.render(scene, camera); }
      this.cap.material.color.set(colour); this.cap.position.set(150, this.plane.constant - .003, 0); renderer.render(this.scene, camera); for (const r of off) r.batch.setVisibleAt(r.iid, true);
    }
    scene.overrideMaterial = null; scene.background = bg; for (const o of others) o.visible = true; batches.batches.forEach((b, i) => { b.visible = keep[i]; }); batches.overlay.visible = over; renderer.autoClear = auto; renderer.shadowMap.needsUpdate = shadow;
  }
}
