// Thin guides between the board of each module and the parts that came off it.
import * as THREE from 'three';
const M = ['dimm_01', 'dimm_02'];
export class GuideLines {
  constructor(assembly, boxOf) { this.box = boxOf; this.pos = new THREE.BufferAttribute(new Float32Array(M.length * 6 * 6), 3); this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', this.pos), new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on, k) {
    this.lines.visible = on && k > .25; if (!this.lines.visible) return; let i = 0; const put = (a, b) => { this.pos.setXYZ(i++, ...a); this.pos.setXYZ(i++, ...b); };
    for (const d of M) { const p = this.box(d + '_pcb'), e = p.isEmpty(), z = (p.min.z + p.max.z) / 2, L = [-52, 52].map(x => (p.min.x + p.max.x) / 2 + x); for (const x of L) { const b = this.box(d + '_diffuser'); if (e || b.isEmpty()) put([0, 0, 0], [0, 0, 0]); else put([x, p.max.y, z], [x, b.min.y, z]); for (const s of ['front', 'back']) { const q = this.box(`${d}_spreader_${s}`); if (e || q.isEmpty()) put([0, 0, 0], [0, 0, 0]); else { const f = s === 'front', y = p.min.y + 9; put([x, y, f ? p.max.z : p.min.z], [x, y, f ? q.min.z : q.max.z]); } } } }
    this.lines.material.opacity = Math.min(.5, (k - .25) * 2); this.pos.needsUpdate = true;
  }
}
