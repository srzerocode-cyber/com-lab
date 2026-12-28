// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const COVER = /_(spreader|accent|tim)_|_(label|diffuser)$/, DEEP = /_(pcb|contacts_front|contacts_back|key_notch|dram_group|pmic|spd_hub|power_inductors|rgb_source|rgb_controller)$/, SHELL = /_(spreader_front|spreader_back|diffuser)$/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.absent = []; this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0); this.cutAt = -46; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected, whole = /^dimm_0\d$/.test(sel);
    this.batches.applyState(r => {
      const id = r.component ?? ''; let ghost = this.look === 'xray' ? !DEEP.test(id) : this.look === 'transparent' ? COVER.test(id) : false, visible = !this.absent.some(a => r.path.includes(a)) && ![...this.hidden].some(h => this.belongs(r, h, reg)) && !(this.look === 'bare' && COVER.test(id)) && !(this.strict && reg.get(id)?.reference_status === 'EDUCATIONAL_APPROXIMATION');
      if (iso) { visible = visible && this.belongs(r, iso, reg); ghost = false; } return { visible, ghost, selected: !!sel && !iso && sel !== 'kit_root' && (whole ? r.path.includes(sel) && SHELL.test(id) : this.belongs(r, sel, reg)) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Section plane in mm from the middle of the module; everything to the left of it is removed. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
