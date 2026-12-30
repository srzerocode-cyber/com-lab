// Two bars above the card: its published length, and what is left or missing in the example case.
import * as THREE from 'three';
export class Measure {
  constructor() { this.group = new THREE.Group(); const mk = c => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2.2, 2.2), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); this.group.add(m); return m; }; this.card = mk(0x0a7872); this.gap = mk(0xc2410c); this.group.visible = false; }
  /** length and free in mm, from the bracket face; y, z: where the card is drawn. */
  set(length, free, y, z) { const put = (m, a, b) => { m.scale.x = Math.max(.01, Math.abs(b - a)); m.position.set((a + b) / 2, 0, 0); }; put(this.card, 0, Math.min(length, free)); put(this.gap, Math.min(length, free), Math.max(length, free)); this.gap.material.color.set(free < length ? 0xc2410c : 0x7fb8b3); this.group.position.set(0, y, z); this.mid = new THREE.Vector3((length + free) / 2, y, z); }
}
