// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const COVER = /^(heatsink_|led_window|led_holder|pads_|support_|label)/, DEEP = /^(pcb_main|contacts_|key_m|mounting_cutout|controller|nand_group|dram_cache|power_management|clock_part|led_source)/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); this.cutAt = 3; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    this.batches.applyState(r => {
      const id = r.component ?? ''; let ghost = this.look === 'xray' ? !DEEP.test(id) : this.look === 'transparent' ? COVER.test(id) : false, visible = ![...this.hidden].some(h => this.belongs(r, h, reg)) && !(this.look === 'bare' && COVER.test(id)) && !(this.strict && reg.get(id)?.reference_status === 'EDUCATIONAL_APPROXIMATION');
      if (iso) { visible = visible && this.belongs(r, iso, reg); ghost = false; } return { visible, ghost, selected: !!sel && !iso && sel !== 'ssd_root' && this.belongs(r, sel, reg) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Section plane along the drive, in mm from its middle line towards the key side; the near part is removed. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = mm; }
}
