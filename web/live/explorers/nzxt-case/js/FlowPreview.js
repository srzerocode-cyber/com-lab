// Arrows for moving air on the lines of case.js. Direction only: no amount, no speed and no temperature is implied.
import * as THREE from 'three';
import { PATHS, pathState } from './case.js';
const V = p => new THREE.Vector3(p[0], p[2], -p[1]), PER = 11, IDS = Object.keys(PATHS), NUM = IDS.length * PER, M = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), D = new THREE.Vector3(), IN = new THREE.Color(0x2f7fc4), OUT = new THREE.Color(0xd9692b), C = new THREE.Color();
const CURVES = Object.fromEntries(IDS.map(i => [i, new THREE.CatmullRomCurve3(PATHS[i].map(V), false, 'centripetal')]));
/** Point in case millimetres (x, y, z) at share k of a line. */
export const pointOf = (id, k) => { const p = CURVES[id].getPointAt(Math.min(1, Math.max(0, k))); return [p.x, -p.z, p.y]; };
export class FlowPreview {
  constructor() { this.group = new THREE.Group(); this.t = 0; this.state = null; const m = this.mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(7, 27, 14), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .92 }), NUM); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; for (let i = 0; i < NUM; i++) m.setColorAt(i, IN); this.group.add(m); }
  get active() { return this.mesh.visible; }
  /** state: { block } of the lesson, or null to hide. A blocked opening keeps its line empty behind the cover. */
  set(state) { this.state = state; this.mesh.visible = !!state; }
  shown(id) { return !!this.state && pathState(this.state, id) === 'free'; }
  place() {
    if (!this.active) return;
    IDS.forEach((id, n) => { const free = this.shown(id), c = CURVES[id]; for (let j = 0; j < PER; j++) { const i = n * PER + j, k = (j / PER + n * .23 + this.t) % 1; c.getPointAt(k, P); c.getTangentAt(k, D); Q.setFromUnitVectors(UP, D); S.setScalar(free ? Math.max(.01, Math.min(1, k * 14, (1 - k) * 14)) : 1e-4); this.mesh.setMatrixAt(i, M.compose(P, Q, S)); this.mesh.setColorAt(i, C.copy(-P.z > 40 ? OUT : IN)); } });
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
  step(dt) { if (!this.active) return false; this.t = (this.t + dt / 6) % 1; return true; }
}
