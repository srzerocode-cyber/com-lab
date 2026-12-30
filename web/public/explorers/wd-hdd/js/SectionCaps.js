// Fills the cut faces of solid parts with a flat colour, so the cutaway reads as solid material. Stencil counting per solid, only while cutting.
import * as THREE from 'three';
const SOLIDS = [[/^base_casting$/, /^(base_black|pan_black|machined_rim)$/, 0x59646a], [/^lid$/, null, 0xaeb7bb], [/^(platter|spindle_rotor|clamp)$/, /^(platter|platter_edge|hub_metal|clamp_metal)$/, 0xc4cdd1], [/^(magnet_yoke|magnet_yoke_top)$/, /^(yoke_steel|magnet)$/, 0x7d888d], [/^actuator_arm$/, null, 0xb5bec2], [/^voice_coil$/, null, 0xb87a48], [/^pcb_main$/, /^(pcb_edge|pcb_face|pcb_inner)$/, 0x2f8a5b], [/^sata_housing$/, /^sata_plastic$/, 0x3d474c]];
const st = (side, op) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
export class SectionCaps {
  constructor(plane) {
    this.back = st(THREE.BackSide, THREE.IncrementWrapStencilOp); this.front = st(THREE.FrontSide, THREE.DecrementWrapStencilOp); this.back.clippingPlanes = this.front.clippingPlanes = [plane]; this.plane = plane; this.scene = new THREE.Scene();
    this.cap = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshBasicMaterial({ stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp, side: THREE.DoubleSide, toneMapped: false })); this.scene.add(this.cap);
  }
  render(renderer, camera, scene, batches) {
    const root = batches.group, keep = batches.batches.map(b => b.visible), over = batches.overlay.visible, bg = scene.background, others = scene.children.filter(c => c !== root && c.visible), auto = renderer.autoClear, shadow = renderer.shadowMap.needsUpdate; renderer.autoClear = false; scene.background = null; for (const o of others) o.visible = false; batches.overlay.visible = false; renderer.shadowMap.needsUpdate = false;
    for (const [part, mats, colour] of SOLIDS) {
      const on = batches.records.filter(r => part.test(r.component) && r.visible && !r.ghost && (!mats || mats.test(r.batch.name.slice(6)))); if (!on.length) continue; const use = new Set(on.map(r => r.batch)); for (const b of batches.batches) b.visible = use.has(b); const off = batches.records.filter(r => use.has(r.batch) && !on.includes(r) && r.visible && !r.ghost); for (const r of off) r.batch.setVisibleAt(r.iid, false);
      for (const m of [this.back, this.front]) { scene.overrideMaterial = m; renderer.render(scene, camera); }
      this.cap.material.color.set(colour); this.cap.position.set(0, 0, this.plane.constant + .003); renderer.render(this.scene, camera); for (const r of off) r.batch.setVisibleAt(r.iid, true);
    }
    scene.overrideMaterial = null; scene.background = bg; for (const o of others) o.visible = true; batches.batches.forEach((b, i) => { b.visible = keep[i]; }); batches.overlay.visible = over; renderer.autoClear = auto; renderer.shadowMap.needsUpdate = shadow;
  }
}
