// Follows one invented value between the memory controller and one bank. The page draws the line (shared/flow.js). A slow teaching picture, not the real routing or timing.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, z, -y), INK = { address: 0x5b6472, write: 0xc2551b, read: 0x0a7872, refresh: 0x8a5a00 };
export class DataPath {
  constructor(layout) {
    const y = layout.slot.slots.find(s => s.id === 'dimmb1').y, d = layout.dram, z = layout.slot.seat_z, x = d.centres_x[4], [w, h] = d.size; this.group = new THREE.Group(); this.group.visible = false; this.shown = false; this.time = 0;
    this.points = [V(9, 44, 8), V(9, 27, 2), V(9, y + 4, 2), V(9, y, 6), V(x, y - 1, z + 5), V(x, y - 2.4, z + d.centre_z)];
    const mat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false });
    this.cell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 1, h + 1, 1.8)), new THREE.LineBasicMaterial({ color: INK.read, depthTest: false, transparent: true })); this.cell.position.copy(V(x, y - 1.3, z + d.centre_z)); this.fill = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(INK.refresh, 0)); this.fill.position.copy(V(x, y - 2.4, z + d.centre_z));
    [this.fill, this.cell].forEach((m, i) => { m.renderOrder = 10 + i; this.group.add(m); });
  }
  place(name) { return name === 'controller' ? this.points[0] : name === 'slot' ? this.points[3] : this.points[5]; }
  /** Takes the lesson state; the marker only illustrates it. */
  show(on, d) {
    this.group.visible = on; if (!on) return;
    this.shown = d.stage >= 0 && !(d.op === 'write' && d.stage === 3); this.data = d; this.cell.material.color.setHex(d.refresh ? INK.refresh : INK.read); this.cell.visible = d.refresh || d.stage >= 2 || !!d.value; this.fill.material.opacity = d.refresh ? .35 : d.value ? .15 : 0; this.fill.material.color.setHex(d.refresh ? INK.refresh : INK.read);
  }
  /** The request goes to the bank; from the third stage of a read the value comes back. */
  lines() {
    const d = this.data; if (!this.group.visible || !this.shown || d.refresh || d.op === 'refresh') return []; const back = d.op === 'read' && d.stage >= 2, p = this.points.map(q => this.group.localToWorld(q.clone())); return [{ color: '#' + INK[d.op].toString(16).padStart(6, '0'), points: back ? p.reverse() : p }];
  }
  update(dt, still) {
    if (!this.group.visible) return false; 
    if (!this.data?.refresh || still) return false; this.time += dt; this.fill.material.opacity = .28 + .16 * Math.sin(this.time * 3); return true;
  }
}
