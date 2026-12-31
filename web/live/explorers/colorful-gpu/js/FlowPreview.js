// Arrows for moving air, and the way of the work between the parts of the board, which the page draws as lines (shared/flow.js). Direction only: no amount and no speed is implied.
import * as THREE from 'three';
const A = 21, M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), P = new THREE.Vector3();
const WAY = { commands: ['anchor_host_pcie', 'anchor_pcie_edge', 'anchor_command_input'], read: ['anchor_vram', 'anchor_gpu'], store: ['anchor_gpu', 'anchor_framebuffer'], scan: ['anchor_framebuffer', 'anchor_display_engine', 'anchor_dp_1'] }, COLOUR = { commands: '#c2410c', read: '#0a7872', store: '#7a3fb5', scan: '#2563eb' };
export class FlowPreview {
  constructor(where) {
    this.where = where; this.group = new THREE.Group(); this.t = 0; this.work = null; const mk = (g, n, c, o) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: c, toneMapped: false, depthTest: false, transparent: true, opacity: o }), n); m.frustumCulled = false; m.visible = false; m.renderOrder = 20; this.group.add(m); return m; };
    this.air = mk(new THREE.ConeGeometry(2.4, 15, 10), A, 0x3d8fd1, .75);
  }
  set(work) { this.work = work; this.air.visible = work === 'air'; this.place(); }
  get active() { return this.work === 'air'; }
  lines() { return this.work in WAY ? [{ color: COLOUR[this.work], points: WAY[this.work].map(a => { const p = this.where(a).clone(); p.z = Math.max(p.z, 3); return p; }) }] : []; }
  place() {
    if (this.active) { for (let i = 0; i < A; i++) { const f = i % 3, a = Math.floor(i / 3) / 7 * Math.PI * 2, k = (i * .37 + this.t) % 1; P.copy(this.where('anchor_fan_0' + (f + 1))); this.air.setMatrixAt(i, M.compose(P.set(P.x + 30 * Math.cos(a), P.y + 30 * Math.sin(a), 92 - k * 40), DOWN, ONE)); } this.air.instanceMatrix.needsUpdate = true; }
  }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 2.6) % 1; this.place(); return true; }
}
