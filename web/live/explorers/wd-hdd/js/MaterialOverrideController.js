// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const COVER = /^(lid|label|seal)/, SHELL = /^(lid|label|seal|base_casting|sata_housing|pcb_screws)/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.cutAt = 0; this.gone = () => false; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    this.batches.applyState(r => {
      const id = r.component ?? ''; let ghost = this.look === 'xray' ? SHELL.test(id) : this.look === 'transparent' ? COVER.test(id) : false, visible = !this.gone(id) && ![...this.hidden].some(h => this.belongs(r, h, reg)) && !(this.look === 'bare' && COVER.test(id)) && !(this.strict && reg.get(id)?.reference_status === 'EDUCATIONAL_APPROXIMATION');
      if (iso) { visible = visible && this.belongs(r, iso, reg); ghost = false; } return { visible, ghost, selected: !!sel && !iso && sel !== 'hdd_root' && this.belongs(r, sel, reg) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Section plane along the drive, in mm from its middle line; the part nearer to the service pins stays. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
