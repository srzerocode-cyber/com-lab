// Combines view mode, lesson, isolation, hiding and selection into one visibility state per mesh, and drives the two light materials.
import * as THREE from 'three';
export const INNER = /^(capsule_|shock_absorber|edu_(?!pickup|cardioid))/;
const SHELL = new Set(['mic_body', 'logo_engraving', 'grille', 'pop_filter', 'mute_control', 'rear_ring']), any = (r, f) => r.path.some(f), LIGHT = { off: [0, 0, 0], ready: [.10, .85, .16], muted: [1, .04, .03], peak: [1, .32, .02] };
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.lesson = null; this.isolated = null; this.hidden = new Set(); this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.cutAt = 0; this.ring = 'off'; this.see = null; this.pattern = true; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); this.setRing(this.ring); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && rec.path.some(n => c.nodes.includes(n)); }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected, L = this.lesson;
    this.batches.applyState(r => {
      const over = any(r, n => n === 'edu_pickup_axis' || n === 'edu_cardioid'), inner = any(r, n => INNER.test(n)), shell = any(r, n => SHELL.has(n)), gone = over && !(L === 'place' && this.pattern);
      let ghost = this.look === 'xray' ? !inner : this.look === 'transparent' || this.see === 'body' ? shell : this.see === 'grille' ? any(r, n => n === 'grille') : false, visible = !gone && ![...this.hidden].some(id => this.belongs(r, id, reg));
      if (iso) { visible = !gone && this.belongs(r, iso, reg); ghost = false; } return { visible, ghost: ghost && !over, selected: !!sel && !iso && sel !== 'mic_root' && this.belongs(r, sel, reg) };
    });
  }
  setRing(s) { this.ring = s; for (const [n, i] of [['batch_ring_diffuser', 1.5], ['batch_mute_icon', 1.2]]) { const b = this.batches?.batches.find(b => b.name === n); if (b) { b.material.emissive.setRGB(...LIGHT[s]); b.material.emissiveIntensity = s === 'off' ? 0 : i; } } }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Front-to-back section plane in mm from the centre line. Positive is nearer the mute control. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = mm; }
}
