// Combines view mode, isolation, hiding, evidence filter and selection into one visibility state per mesh.
import * as THREE from 'three';
const FAN = /^(fan_(in|out)_(frame|rotor))$/, SOFT = /^(fan_|clip_|pwm_|top_cover)/, INSET = /^edu_(pipe|bearing)/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.isolated = null; this.hidden = new Set(); this.strict = false; this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0); this.cutAt = 0; this.sep = 0; this.also = null; this.away = null; this.arrows = false; this.lit = null; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' ? rec.path.includes(id) : rec.component === id); }
  /** Stage of the separated view: 0 closed, 1 mounting parts on show, 2 enlarged section on show. */
  stage(t) { const s = t > .8 ? 2 : t > .5 ? 1 : 0; if (s === this.sep) return false; this.sep = s; return true; }
  state(id, mine = null) {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected, belongs = mine ?? (h => h === id || h === 'cooler_root' || h === reg.get(id)?.parent_id), kit = /^mount_(?!bridge)/.test(id);
    let ghost = this.look === 'transparent' && (FAN.test(id) || id === 'top_cover') || this.look === 'xray' && !/^(heatpipe_|base_|edu_)/.test(id), visible = ![...this.hidden].some(belongs) && !(this.look === 'bare' && SOFT.test(id) && id !== 'top_cover');
    if (kit) visible = visible && (this.sep > 0 || !!this.away && !this.away(id)); else if (this.away?.(id)) visible = false;
    if (INSET.test(id)) visible = visible && this.sep === 2; if (/^edu_arrow/.test(id)) visible = visible && this.arrows; if (this.strict && reg.get(id)?.reference_status === 'EDUCATIONAL_APPROXIMATION') visible = false;
    if (iso) { visible = belongs(iso); ghost = false; } const lit = this.lit?.includes(id); return { visible, ghost: ghost && !lit, selected: lit || !!sel && !iso && sel !== 'cooler_root' && !this.lit && belongs(sel) };
  }
  apply() { const reg = this.batches.registry; this.batches.applyState(r => { const id = r.component ?? '', q = this.state(id, h => this.belongs(r, h, reg)); if (/^pwm_(in|out)_wires/.test(r.node ?? '')) q.visible = q.ghost = q.selected = false; return q; }); this.also?.(); }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); this.apply(); }
  /** Section plane across the width, in mm from the middle. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = mm; }
}
