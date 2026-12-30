// Thin guides between the circuit board and the parts that came off it.
import * as THREE from 'three';
const PAIRS = [['heatsink_top', 1], ['support_lower', -1]];
export class GuideLines {
  constructor(boxOf) { this.box = boxOf; this.pos = new THREE.BufferAttribute(new Float32Array(PAIRS.length * 4 * 6), 3); this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', this.pos), new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on, k) {
    this.lines.visible = on && k > .25; if (!this.lines.visible) return; let i = 0; const put = (a, b) => { this.pos.setXYZ(i++, ...a); this.pos.setXYZ(i++, ...b); }, p = this.box('pcb_main');
    for (const [id, s] of PAIRS) { const q = this.box(id); for (const x of [8, 76]) for (const z of [-10.4, 10.4]) if (p.isEmpty() || q.isEmpty()) put([0, 0, 0], [0, 0, 0]); else put([x, s > 0 ? p.max.y : p.min.y, z], [x, s > 0 ? q.min.y : q.min.y + .6, z]); }
    this.lines.material.opacity = Math.min(.5, (k - .25) * 2); this.pos.needsUpdate = true;
  }
}
