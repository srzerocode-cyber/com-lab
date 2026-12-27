// Thin assembly axes: one through the parts of the microphone, one from the stand thread to the arm.
import * as THREE from 'three';
export class GuideLines {
  constructor(assembly) { this.a = assembly; this.pos = new THREE.BufferAttribute(new Float32Array(12), 3); this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', this.pos), new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on, k) { this.lines.visible = on && k > .02; if (!this.lines.visible) return; const P = [['rear_plate__pivot', 0, -44, 0], ['pop_filter__pivot', 0, 128, 0], ['stand_base', 0, 8, 0], ['mount_arm__pivot', 0, -92, 0]]; P.forEach(([n, x, y, z], i) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.a.node(n).matrixWorld); this.pos.setXYZ(i, p.x, p.y, p.z); }); if (P.length) this.lines.material.opacity = Math.min(.6, k * 2); this.pos.needsUpdate = true; }
}
