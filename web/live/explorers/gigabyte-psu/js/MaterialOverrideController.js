// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const COVER = /^(chassis|chassis_base|intake_grille|grille_badge|side_label_a|side_label_b|spec_label|panel_screws|cable_exit)$/, FAN = /^fan_(frame|rotor)$/, COPY = /^edu_(fan_frame|fan_rotor|bearing)$/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0); this.cutAt = 0; this.sep = 0; this.also = null; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  /** Stage of the separated view: 0 closed, 1 enclosure drawn clear, 2 copy of the fan on show. */
  stage(t) { const s = t > .52 ? 2 : t > .34 ? 1 : 0; if (s === this.sep) return false; this.sep = s; return true; }
  state(id, mine = null) {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected, belongs = mine ?? (h => h === id || h === 'psu_root'), open = this.look !== 'solid' || this.cut || this.sep > 0;
    let ghost = COVER.test(id) && (this.sep > 0 || this.look === 'transparent' || this.look === 'xray') || FAN.test(id) && (this.sep > 0 || this.look === 'xray') || this.look === 'xray' && /^(harness_|atx_|eps_|pcie_|sata_|peripheral_|rear_)/.test(id), visible = ![...this.hidden].some(belongs) && !(this.look === 'bare' && (COVER.test(id) || FAN.test(id)));
    if (/^edu_/.test(id) && !(iso && belongs(iso))) visible = visible && (COPY.test(id) ? this.sep === 2 : open); if (this.strict && reg.get(id)?.reference_status === 'EDUCATIONAL_APPROXIMATION') visible = false;
    if (iso) { visible = visible && belongs(iso); ghost = false; } return { visible, ghost, selected: !!sel && !iso && sel !== 'psu_root' && belongs(sel) };
  }
  apply() { const reg = this.batches.registry; this.batches.applyState(r => { const id = r.component ?? '', q = this.state(id, h => this.belongs(r, h, reg)); if (/^harness_/.test(id)) q.visible = q.ghost = q.selected = false; return q; }); this.also?.(); }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); this.apply(); }
  /** Section plane across the width, in mm from the middle; the part on the side away from the AC inlet stays. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = mm; }
}
