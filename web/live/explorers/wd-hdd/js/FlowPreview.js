// Artificial blocks between the head and the computer while a sample passes. Direction only: no amount and no speed is implied.
import * as THREE from 'three';
const N = 9, M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), Q0 = new THREE.Quaternion(), WAY = ['anchor_head', 'anchor_preamp', 'anchor_controller', 'anchor_buffer', 'anchor_drive_data'];
export class FlowPreview {
  constructor(where) { this.where = where; this.group = new THREE.Group(); this.t = 0; this.work = null; const m = this.blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1.1, 1.7), new THREE.MeshBasicMaterial({ color: 0x0f9d94, toneMapped: false, depthTest: false, transparent: true }), N); m.frustumCulled = false; m.visible = false; m.renderOrder = 20; this.group.add(m); }
  set(work) { this.work = work; this.blocks.visible = !!work; if (work) this.blocks.material.color.set(work === 'write' ? 0x7a3fb5 : 0x0f9d94); this.place(); }
  get active() { return this.blocks.visible; }
  place() { if (!this.active) return; const ids = this.work === 'write' ? [...WAY].reverse() : WAY, c = new THREE.CatmullRomCurve3(ids.map(a => this.where(a).clone()), false, 'centripetal'); for (let i = 0; i < N; i++) this.blocks.setMatrixAt(i, M.compose(c.getPointAt((i / N + this.t) % 1), Q0, ONE)); this.blocks.instanceMatrix.needsUpdate = true; }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 2.4) % 1; this.place(); return true; }
}
