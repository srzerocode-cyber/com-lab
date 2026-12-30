// Arrows for moving air: in through the fan side, out through the rear. Direction only: no amount and no speed is implied.
import * as THREE from 'three';
const A = 14, B = 14, M = new THREE.Matrix4(), W = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), IN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), OUT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), P = new THREE.Vector3();
export class FlowPreview {
  constructor() { this.group = new THREE.Group(); this.t = 0; const mk = (n, c) => { const m = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 13, 10), new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true, opacity: .85 }), n); m.frustumCulled = false; m.visible = false; this.group.add(m); return m; }; this.air = mk(A, 0x2f7fc4); this.warm = mk(B, 0xd9692b); }
  get active() { return this.air.visible; }
  set(on) { this.air.visible = this.warm.visible = on; }
  /** `root` is the frame of the supply: fan side +Y, rear +Z in the view of the reference pose. */
  place(root) {
    if (!this.active) return; for (let i = 0; i < A; i++) { const a = i / 7 * Math.PI * 2 + (i > 6 ? .4 : 0), r = i > 6 ? 26 : 46, k = (i * .37 + this.t) % 1; this.air.setMatrixAt(i, W.multiplyMatrices(root, M.compose(P.set(r * Math.cos(a), 92 - k * 38, -70 + r * Math.sin(a)), IN, ONE))); }
    for (let i = 0; i < B; i++) { const k = (i * .41 + this.t) % 1; this.warm.setMatrixAt(i, W.multiplyMatrices(root, M.compose(P.set(-62 + (i % 7) * 12.5, i > 6 ? 20 : -22, 12 + k * 44), OUT, ONE))); } this.air.instanceMatrix.needsUpdate = this.warm.instanceMatrix.needsUpdate = true;
  }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 2.4) % 1; return true; }
}
