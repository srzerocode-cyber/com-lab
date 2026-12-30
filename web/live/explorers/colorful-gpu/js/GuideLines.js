// Thin guides between the board and the parts that came off it.
import * as THREE from 'three';
const PAIRS = [['shroud', 1, 24, [12, 292], [24, 112]], ['backplate', -1, -2, [20, 285], [24, 108]]];
export class GuideLines {
  constructor(boxOf) { this.box = boxOf; this.pos = new THREE.BufferAttribute(new Float32Array(PAIRS.length * 4 * 6), 3); this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', this.pos), new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on, k) {
    this.lines.visible = on && k > .25; if (!this.lines.visible) return; let i = 0;
    for (const [id, s, z, X, Y] of PAIRS) { const q = this.box(id); for (const x of X) for (const y of Y) { const o = q.isEmpty(); this.pos.setXYZ(i++, o ? 0 : x, o ? 0 : y, o ? 0 : z); this.pos.setXYZ(i++, o ? 0 : x, o ? 0 : y, o ? 0 : s > 0 ? q.min.z : q.max.z); } }
    this.lines.material.opacity = Math.min(.5, (k - .25) * 2); this.pos.needsUpdate = true;
  }
}
