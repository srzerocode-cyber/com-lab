// Fills the cut faces of solid parts with a flat colour, so the cutaway reads as solid material. Stencil counting per solid, only while cutting.
import * as THREE from 'three';
const SOLIDS = [[['pcb_edge', 'pcb_top', 'pcb_bottom'], 0xb58b62], [['cover_black', 'cover_smooth'], 0x6b757a], [['tray_black'], 0x4d565b], [['ic_black'], 0x39444a], [['pad_white', 'pad_grey'], 0xc9d3da], [['light_guide'], 0xe8eef0], [['ferrite'], 0x9aa3a8]];
const st = (side, op) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
export class SectionCaps {
  constructor(plane) {
    this.back = st(THREE.BackSide, THREE.IncrementWrapStencilOp); this.front = st(THREE.FrontSide, THREE.DecrementWrapStencilOp); this.back.clippingPlanes = this.front.clippingPlanes = [plane]; this.plane = plane; this.scene = new THREE.Scene();
    this.cap = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp, side: THREE.DoubleSide, toneMapped: false })); this.scene.add(this.cap);
  }
  render(renderer, camera, scene, batches) {
    const root = batches.group, keep = batches.batches.map(b => b.visible), over = batches.overlay.visible, bg = scene.background, others = scene.children.filter(c => c !== root && c.visible), auto = renderer.autoClear; renderer.autoClear = false; scene.background = null; for (const o of others) o.visible = false; batches.overlay.visible = false;
    const open = batches.records.filter(r => /^(key_m|mounting_cutout)$/.test(r.component) && r.visible && !r.ghost); for (const r of open) r.batch.setVisibleAt(r.iid, false);   // open surface, would leak into the stencil count
    for (const [names, colour] of SOLIDS) {
      let n = 0; for (const b of batches.batches) { b.visible = names.includes(b.name.slice(6)); n += b.visible; } if (!n) continue;
      for (const m of [this.back, this.front]) { scene.overrideMaterial = m; renderer.render(scene, camera); }
      this.cap.material.color.set(colour); this.cap.position.set(40, 0, -this.plane.constant + .002); renderer.render(this.scene, camera);
    }
    for (const r of open) r.batch.setVisibleAt(r.iid, true); scene.overrideMaterial = null; scene.background = bg; for (const o of others) o.visible = true; batches.batches.forEach((b, i) => { b.visible = keep[i]; }); batches.overlay.visible = over; renderer.autoClear = auto;
  }
}
