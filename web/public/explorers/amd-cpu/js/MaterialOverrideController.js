// Combines view mode, lesson, isolation, hiding and selection into one visibility state per mesh.
import * as THREE from 'three';
export const INNER = /^(ccd_|vcache_64|iod|die_underfill|tim_internal|edu_)/;
const DIES = /^(ccd_|vcache_64|iod$)/, LID = new Set(['ihs', 'ihs_adhesive', 'tim_internal']), any = (r, f) => r.path.some(f);
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.lesson = null; this.isolated = null; this.hidden = new Set(); this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.cutAt = 5; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && rec.path.some(n => c.nodes.includes(n)); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected, L = this.lesson, cores = L === 'cores' || L === 'threads';
    this.batches.applyState(r => {
      const logic = any(r, n => n.startsWith('edu_')), die = any(r, n => DIES.test(n)), lid = any(r, n => LID.has(n));
      const native = any(r, n => n === 'edu_l3_native'); let gone = logic && !(native ? L === 'compare' : cores) || L !== 'threads' && any(r, n => n.endsWith('_threads')) || cores && lid || L === 'compare' && lid;
      let ghost = this.look === 'xray' ? !die : this.look === 'transparent' ? any(r, n => n === 'ihs' || n === 'ihs_adhesive') : L === 'compare' ? !any(r, n => n.startsWith('ccd_')) : false, visible = !gone && ![...this.hidden].some(id => this.belongs(r, id, reg));
      if (iso) { visible = !gone && this.belongs(r, iso, reg); ghost = false; }
      return { visible, ghost, selected: !!sel && !iso && sel !== 'cpu_root' && this.belongs(r, sel, reg) };
    });
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); const u = this.batches.batches.find(b => b.name === 'batch_underfill'); if (u) u.material.side = on ? THREE.DoubleSide : THREE.FrontSide; this.setCutAt(this.cutAt); }
  /** Front-to-back section plane in mm from the centre line. Negative is nearer the front edge; the default passes through the compute die. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = -mm; }
}
