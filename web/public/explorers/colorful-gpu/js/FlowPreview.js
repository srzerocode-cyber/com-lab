// Artificial blocks along a path of anchors, or arrows for moving air. Direction only: no amount and no speed is implied.
import * as THREE from 'three';
const N = 9, A = 21, M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), Q0 = new THREE.Quaternion(), DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), P = new THREE.Vector3();
const WAY = { commands: ['anchor_host_pcie', 'anchor_pcie_edge', 'anchor_command_input'], read: ['anchor_vram', 'anchor_gpu'], store: ['anchor_gpu', 'anchor_framebuffer'], scan: ['anchor_framebuffer', 'anchor_display_engine', 'anchor_dp_1'] }, COLOUR = { commands: 0xc2410c, read: 0x0f9d94, store: 0x7a3fb5, scan: 0x2368c4 };
export class FlowPreview {
  constructor(where) {
    this.where = where; this.group = new THREE.Group(); this.t = 0; this.work = null; const mk = (g, n, c, o) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: c, toneMapped: false, depthTest: false, transparent: true, opacity: o }), n); m.frustumCulled = false; m.visible = false; m.renderOrder = 20; this.group.add(m); return m; };
    this.blocks = mk(new THREE.BoxGeometry(2.6, 2.6, 2.6), N, 0x0f9d94, 1); this.air = mk(new THREE.ConeGeometry(2.4, 15, 10), A, 0x3d8fd1, .75);
  }
  set(work) { this.work = work; this.blocks.visible = work in WAY; this.air.visible = work === 'air'; if (work in WAY) this.blocks.material.color.set(COLOUR[work]); this.place(); }
  get active() { return !!this.work; }
  place() {
    if (this.work === 'air') { for (let i = 0; i < A; i++) { const f = i % 3, a = Math.floor(i / 3) / 7 * Math.PI * 2, k = (i * .37 + this.t) % 1; P.copy(this.where('anchor_fan_0' + (f + 1))); this.air.setMatrixAt(i, M.compose(P.set(P.x + 30 * Math.cos(a), P.y + 30 * Math.sin(a), 92 - k * 40), DOWN, ONE)); } this.air.instanceMatrix.needsUpdate = true; return; }
    if (!this.blocks.visible) return; const pts = WAY[this.work].map(a => this.where(a).clone()); for (const p of pts) p.z = Math.max(p.z, 3); pts.splice(1, 0, pts[0].clone().lerp(pts[1], .5).add(new THREE.Vector3(0, 0, 9))); const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); for (let i = 0; i < N; i++) this.blocks.setMatrixAt(i, M.compose(c.getPointAt((i / N + this.t) % 1), Q0, ONE)); this.blocks.instanceMatrix.needsUpdate = true;
  }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 2.6) % 1; this.place(); return true; }
}
