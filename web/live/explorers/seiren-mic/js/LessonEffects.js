// Pictures for the lessons: line from the voice to the inlet, puffs of air, the path of a desk tap and the static audio route.
import * as THREE from 'three';
const H = (i, k) => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x); }, TEAL = 0x0a7872, ORANGE = 0xc2410c, v = () => new THREE.Vector3(), N = 46;
export class LessonEffects {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.burst = -1; const line = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); this.link = new THREE.Line(line, new THREE.LineBasicMaterial({ color: TEAL })); this.link.frustumCulled = false;
    this.puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(2.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0x5fa8c8, roughness: .5, transparent: true, opacity: .8 }), N); this.puffs.frustumCulled = false; this.seed = Array.from({ length: N }, (_, i) => [H(i, 12.9898), H(i, 78.233) * 6.283, H(i, 37.719) ** .6]);
    this.mark = new THREE.Mesh(new THREE.SphereGeometry(5.5, 24, 16), new THREE.MeshBasicMaterial({ color: ORANGE, depthTest: false, transparent: true, opacity: .92 })); this.mark.renderOrder = 8; this.trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: ORANGE, depthTest: false, transparent: true, opacity: .55 })); this.trail.renderOrder = 7;
    this.route = new THREE.Group(); this.rm = new THREE.MeshBasicMaterial({ color: TEAL, depthTest: false, transparent: true, opacity: .95 }); this.group.add(this.link, this.puffs, this.mark, this.trail, this.route); this.hide();
  }
  hide() { for (const o of [this.link, this.puffs, this.mark, this.trail, this.route]) o.visible = false; this.burst = -1; }
  setLink(a, b) { const p = this.link.geometry.attributes.position; p.setXYZ(0, ...a); p.setXYZ(1, ...b); p.needsUpdate = true; this.link.visible = true; }
  startBurst() { this.burst = 0; }
  update(dt) { if (this.burst < 0) return false; this.burst += dt; if (this.burst > 2) { this.burst = -1; this.puffs.visible = false; } return true; }
  /** Puffs travel along the pickup axis. With the filter most fade at the foam; without it they reach the grille and spread. */
  drawBurst(frame, top, filter) {
    if (this.burst < 0) return; this.puffs.visible = true; const M = new THREE.Matrix4(), S = v(), P = v(), Q = new THREE.Quaternion(), end = filter ? top : top - 14;
    this.seed.forEach(([d, a, r], i) => { const t = Math.min(1, Math.max(0, (this.burst - d * .5) / .9)), hit = Math.max(0, (t - .72) / .28), y = end + 92 * (1 - Math.min(1, t / .72)), spread = 26 * r * (.6 + t * .4) + hit * (filter ? 4 : 20), s = t <= 0 || t >= 1 ? 0 : (1 - hit) * (filter && hit > 0 ? .5 : 1); P.set(Math.cos(a) * spread, y + (filter ? hit * 5 : -hit * 9), Math.sin(a) * spread).applyMatrix4(frame.matrixWorld); M.compose(P, Q, S.setScalar(Math.max(s, 1e-4))); this.puffs.setMatrixAt(i, M); }); this.puffs.instanceMatrix.needsUpdate = true;
  }
  drawTap(points, w) {
    const on = w != null; this.mark.visible = this.trail.visible = on; if (!on) return; const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'); this.mark.position.copy(c.getPoint(w)); this.mark.scale.setScalar(w > .93 ? 1 - (w - .93) / .07 * .72 : 1); this.trail.geometry.dispose(); this.trail.geometry = new THREE.TubeGeometry(c, 60, 1.1, 8); this.trail.geometry.setDrawRange(0, Math.floor(60 * w) * 48);
  }
  setRoute(lines) { for (const m of this.route.children) m.geometry.dispose(); this.route.clear(); this.route.visible = !!lines.length; for (const { pts, r = 1 } of lines) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal', .2), pts.length * 10, r, 8), this.rm); m.renderOrder = 7; this.route.add(m); } }
}
