// Thin assembly axis through each earcup, from the plate to the cushion.
import * as THREE from 'three';
export class GuideLines {
  constructor(assembly) { this.a = assembly; this.pos = new THREE.BufferAttribute(new Float32Array(12), 3); this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', this.pos), new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on, k) { this.lines.visible = on && k > .02; if (!this.lines.visible) return; [['plate_l__pivot', 0, 10, 0], ['cushion_l__pivot', 0, -26, 0], ['plate_r__pivot', 0, 10, 0], ['cushion_r__pivot', 0, -26, 0]].forEach(([n, x, y, z], i) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.a.node(n).matrixWorld); this.pos.setXYZ(i, p.x, p.y, p.z); }); this.lines.material.opacity = Math.min(.6, k * 2); this.pos.needsUpdate = true; }
}
