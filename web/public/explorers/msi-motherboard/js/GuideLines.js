// Thin vertical guides between removable parts and the place they came from.
import * as THREE from 'three';
const G = [['retention_screws_top', 1], ['retention_screws_bottom', 1], ['heatsink_pins', 1], ['battery_cmos', 0], ['m2_screw', 0], ['socket_backplate', 0]];
export class GuideLines {
  constructor(assembly, boxOf) { this.a = assembly; this.box = boxOf; this.pos = new THREE.BufferAttribute(new Float32Array(G.length * 12), 3); this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', this.pos), new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on, k) { this.lines.visible = on && k > .02; if (!this.lines.visible) return; G.forEach(([id, two], i) => { const b = this.box(id), c = b.getCenter(new THREE.Vector3()), w = two ? (b.max.x - b.min.x) / 2 - 4 : 0, y = id === 'socket_backplate' ? b.max.y : b.min.y; [-1, 1].forEach((s, j) => { const x = c.x + s * w, z = id === 'heatsink_pins' ? c.z - s * ((b.max.z - b.min.z) / 2 - 4) : c.z; this.pos.setXYZ(i * 4 + j * 2, x, y, z); this.pos.setXYZ(i * 4 + j * 2 + 1, x, id === 'socket_backplate' ? -1.6 : 1, z); }); }); this.lines.material.opacity = Math.min(.55, k * 2); this.pos.needsUpdate = true; }
}
