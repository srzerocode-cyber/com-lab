// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const SHELL = /^(chassis_(frame|roof|rear)|front_cover|lower_mesh_left|panel_right|glass_|filter_|feet|shroud|angled_basin|chassis_floor)/, CLEAR = /^(chassis_(frame|roof)|front_cover|lower_mesh_left|panel_right|tray)$/, INSET = /^edu_plug/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 60); this.cutAt = -60; this.sep = 0; this.away = null; this.lit = null; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' || c.whole ? rec.path.includes(id) : rec.component === id); }
  /** Stage of the separated view: 0 closed, 1 open, 2 enlarged plugs on show. */
  stage(t) { const s = t > .8 ? 2 : t > .5 ? 1 : 0; if (s === this.sep) return false; this.sep = s; return true; }
  state(id, belongs) {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected;
    let ghost = this.look === 'transparent' && CLEAR.test(id) || this.look === 'xray' && SHELL.test(id), visible = ![...this.hidden].some(belongs) && !this.away?.(id);
    if (INSET.test(id)) visible = visible && this.sep === 2; if (id === 'edu_airflow') visible = false; if (this.strict && reg.get(id)?.reference_status !== 'VERIFIED' && reg.get(id)?.reference_status !== 'RECONSTRUCTED') visible = false;
    if (iso) { visible = belongs(iso) && id !== 'edu_airflow'; ghost = false; } const lit = this.lit?.includes(id); return { visible, ghost: ghost && !lit, selected: !!lit || !!sel && !iso && sel !== 'case_root' && sel !== 'chassis' && !this.lit && belongs(sel) };
  }
  apply() { const reg = this.batches.registry; this.batches.applyState(r => this.state(r.component ?? '', h => this.belongs(r, h, reg))); }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); this.apply(); }
  /** Section plane across the width: everything on the glass side of it is taken away. In mm from the middle. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
