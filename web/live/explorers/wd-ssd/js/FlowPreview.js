// Artificial blocks between the host and the flash, and dots along the heat path. Direction only: no amount, speed or temperature is implied.
import * as THREE from 'three';
const N = 12, H = 7, M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), Q0 = new THREE.Quaternion();
const DATA = ['anchor_pcie_host', 'anchor_m2_slot', 'anchor_edge', 'anchor_controller', 'anchor_nand_group'], HEAT = ['anchor_controller_heat', 'anchor_interface', 'anchor_heatsink', 'anchor_air'];
export class FlowPreview {
  constructor(where) {
    this.where = where; this.group = new THREE.Group(); this.t = 0; this.work = 'idle'; this.heat = false; const mk = (geo, n, c) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), n); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; this.group.add(m); return m; };
    this.blocks = mk(new THREE.BoxGeometry(2, 1.1, 2), N, 0x0f9d94); this.dots = mk(new THREE.SphereGeometry(.75, 12, 8), H, 0xe06a1c); this.dots.material.depthTest = this.blocks.material.depthTest = false; this.dots.material.transparent = this.blocks.material.transparent = true;
  }
  set(work, heat) { this.work = work; this.heat = heat; this.blocks.visible = work !== 'idle'; this.dots.visible = heat; this.blocks.material.color.set(work === 'write' ? 0x2667d8 : 0x0f9d94); this.place(); }
  get active() { return this.blocks.visible || this.dots.visible; }
  #put(mesh, ids, n, t, lift) { const c = new THREE.CatmullRomCurve3(ids.map(a => this.where(a).clone().add(new THREE.Vector3(0, lift, 0))), false, 'centripetal'); for (let i = 0; i < n; i++) mesh.setMatrixAt(i, M.compose(c.getPointAt((i / n + t) % 1), Q0, ONE)); mesh.instanceMatrix.needsUpdate = true; }
  place() { if (this.blocks.visible) this.#put(this.blocks, this.work === 'write' ? DATA : [...DATA].reverse(), N, this.t, 1); if (this.dots.visible) this.#put(this.dots, HEAT, H, this.t, 0); }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 4.5) % 1; this.place(); return true; }
}
