// Combines view mode, isolation, hiding and selection into one visibility state per mesh.
import * as THREE from 'three';
const INNER = /^(sense_|emitter_|receiver_|stem_|rgb_|pcb_main|mcu_main|crystal_main|ic_|fpc_|usb_|dial_board|smd_|test_points)/;
const SHELL = new Set(['plate_top', 'case_lower', 'underside_label', 'foot_pads', 'foot_left', 'foot_right']);
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.cutAt = 0; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && rec.path.some(n => c.nodes.includes(n)); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    this.batches.applyState(r => {
      const deep = r.path.some(n => INNER.test(n)), shell = r.path.some(n => SHELL.has(n)) || r.component && SHELL.has(r.component);
      let ghost = this.look === 'xray' ? !deep : this.look === 'transparent' ? shell || r.path.some(n => n.startsWith('cap_') && this.capsClear) : false;
      let visible = ![...this.hidden].some(id => this.belongs(r, id, reg));
      if (iso) { visible = this.belongs(r, iso, reg); ghost = false; }
      return { visible, ghost, selected: !!sel && !iso && this.belongs(r, sel, reg) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Section plane parallel to the front edge, in mm from the centre (positive = towards the rear). */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
