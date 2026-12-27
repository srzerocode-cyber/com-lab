// Combines view mode, isolation, hiding and selection into one visibility state per mesh.
import * as THREE from 'three';
export const INNER = /^(main_board|edu_|psu_|power_board|hdmi_|dp_1|headphone_out|ac_inlet|osd_board|harness_|tilt_hinge|hinge_bracket|board_screws|vesa_mount)/;
const SHELL = new Set(['shell_rear', 'shell_upper_plate', 'shell_side_panel', 'rating_label', 'rear_emblem', 'kensington_slot', 'stand_latch']);
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0); this.cutAt = -113; this.absent = new Set(); }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && rec.path.some(n => c.nodes.includes(n)); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    this.batches.applyState(r => {
      const deep = r.path.some(n => INNER.test(n)), shell = r.path.some(n => SHELL.has(n)) || r.component && SHELL.has(r.component);
      let ghost = this.look === 'xray' ? !deep : this.look === 'transparent' ? shell : false;
      const gone = r.path.some(n => this.absent.has(n)); let visible = !gone && ![...this.hidden].some(id => this.belongs(r, id, reg));
      if (iso) { visible = !gone && this.belongs(r, iso, reg); ghost = false; }
      return { visible, ghost, selected: !!sel && !iso && this.belongs(r, sel, reg) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Vertical section plane, in mm from the centre line (positive = right, seen from the front). */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
