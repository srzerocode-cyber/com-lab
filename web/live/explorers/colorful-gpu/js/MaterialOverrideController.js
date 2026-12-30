// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const GLASS = /^(shroud|light_strip)/, OFF = /^(shroud|light_strip|fan_|heatsink|heat_pipes|cold_plate|thermal_)/, SHELL = /^(shroud|light_strip|fan_|heatsink|backplate|bracket_io)/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); this.cutAt = 66; this.gone = () => false; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    this.batches.applyState(r => {
      const id = r.component ?? ''; let ghost = this.look === 'xray' ? SHELL.test(id) : this.look === 'transparent' ? GLASS.test(id) : false, visible = !this.gone(id) && ![...this.hidden].some(h => this.belongs(r, h, reg)) && !(this.look === 'bare' && OFF.test(id)) && !(this.strict && reg.get(id)?.reference_status === 'EDUCATIONAL_APPROXIMATION');
      if (iso) { visible = visible && this.belongs(r, iso, reg); ghost = false; } return { visible, ghost, selected: !!sel && !iso && sel !== 'gpu_card_root' && this.belongs(r, sel, reg) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Section plane along the card, in mm above the slot contacts; the part nearer to the slot stays. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = mm; }
}
