// Combines view mode, isolation, hiding and selection into one visibility state per mesh.
import * as THREE from 'three';
const COVER = /^(heatsink_a520|heatsink_pins|battery_cmos|rear_.*_shell.*|retention_|vrm_inductors)/, DEEP = /^(pcb_main|chipset_a520|socket_backplate|m2_standoff)/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.cutAt = 161; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    this.batches.applyState(r => { const id = r.component ?? ''; let ghost = this.look === 'xray' ? !DEEP.test(id) : this.look === 'transparent' ? COVER.test(id) : false, visible = ![...this.hidden].some(h => this.belongs(r, h, reg)); if (iso) { visible = this.belongs(r, iso, reg); ghost = false; } return { visible, ghost, selected: !!sel && !iso && sel !== 'board_root' && this.belongs(r, sel, reg) }; });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Section plane in mm from the lower board edge; everything nearer than the plane is removed. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
