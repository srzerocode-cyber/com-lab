// Arrows for moving air. The way each fan blows comes from its frame. Direction only: no amount and no speed is implied.
import * as THREE from 'three';
const LANES = [-38, -13, 13, 38].flatMap(x => [58, 90, 122].map(z => [x, z])), PER = 5, NUM = LANES.length * PER, M = new THREE.Matrix4(), W = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), D = new THREE.Vector3(), COOL = new THREE.Color(0x2f7fc4), WARM = new THREE.Color(0xd9692b), C = new THREE.Color();
const Y0 = -128, Y1 = 142, FIN = [-18, 28], MID = 5;
/** Point (x, y, z, cooler frame) at share k of the way for one lane. */
export function pathOf(kind, lane, k) {
  const [x, z] = LANES[lane], up = z > 90 ? 1 : z < 90 ? -1 : lane % 2 ? 1 : -1, sx = x < 0 ? -1 : 1;
  if (kind === 'aligned') return [x, Y0 + (Y1 - Y0) * k, z]; if (kind === 'backwards') return [x, Y1 - (Y1 - Y0) * k, z];
  if (kind === 'blocked') { const y = Y0 + (62 - Y0) * Math.min(1, k * 1.25), b = Math.max(0, k * 1.25 - 1) / .25; return b ? [x + sx * b * 26, 58 - b * 6, z + up * b * 26] : [x, y - 4, z]; }
  // opposed: half of the lanes come from each side, meet between the fins and leave sideways
  const a = lane % 2 ? 1 : -1, from = a < 0 ? Y0 : Y1, h = Math.min(1, k * 1.5), s = Math.max(0, k * 1.5 - 1) / .5; return [x + sx * s * 62, from + (MID + a * 5 - from) * h, z];
}
export class FlowPreview {
  constructor() { this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.t = 0; this.kind = null; this.warm = false; const m = this.mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(2.9, 17, 12), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .88 }), NUM); m.frustumCulled = false; m.visible = false; for (let i = 0; i < NUM; i++) m.setColorAt(i, COOL); this.group.add(m); }
  get active() { return this.mesh.visible; }
  set(kind, warm = false) { this.kind = kind; this.warm = warm; this.mesh.visible = !!kind; }
  place(root) {
    this.group.matrix.copy(root); this.group.matrixWorldNeedsUpdate = true; if (!this.active) return;
    for (let i = 0; i < NUM; i++) { const lane = Math.floor(i / PER), k = ((i % PER) / PER + lane * .137 + this.t) % 1, a = pathOf(this.kind, lane, k), b = pathOf(this.kind, lane, Math.min(1, k + .02)), c = k > .97 ? pathOf(this.kind, lane, k - .02) : null; P.set(a[0], a[2], -a[1]); D.set(...(c ? [a[0] - c[0], a[2] - c[2], c[1] - a[1]] : [b[0] - a[0], b[2] - a[2], a[1] - b[1]])).normalize(); Q.setFromUnitVectors(UP, D); const f = Math.min(1, k * 14, (1 - k) * 14); this.mesh.setMatrixAt(i, M.compose(P, Q, ONE.setScalar(Math.max(.01, f)))); const past = this.kind === 'opposed' ? k > .6 : this.kind === 'backwards' ? a[1] < FIN[0] : a[1] > FIN[1] - 14; this.mesh.setColorAt(i, C.copy(this.warm && past ? WARM : COOL)); }
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 3.2) % 1; return true; }
}
