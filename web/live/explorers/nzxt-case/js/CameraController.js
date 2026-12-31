// Preset framing for any viewport shape, focus on bounds, and smooth interruptible moves (no teleporting).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { quintic } from './motion.js';
const FOV = 26, tan = d => Math.tan(d * Math.PI / 360), at = v => new THREE.Vector3(v[0], v[2], -v[1]);
export class CameraController {
  constructor(dom, presets) {
    this.presets = presets.presets; this.camera = new THREE.PerspectiveCamera(FOV, 1, 4, 16000); this.controls = new OrbitControls(this.camera, dom);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: .09, minDistance: 40, maxDistance: 5200, zoomSpeed: .8, rotateSpeed: .75, autoRotateSpeed: .7 });
    this.controls.addEventListener('start', () => { this.move = null; this.userMoved = true; }); this.reduced = false; this.inset = { x: 0, y: 0 };
  }
  /** Distance so the framed rectangle fits, whatever the aspect ratio. */
  #fit(halfW, halfH) { return Math.max(halfW / (tan(FOV) * this.camera.aspect), halfH / tan(FOV)); }
  pose(name) {
    const p = this.presets[name], t = at(p.target), d = at(p.position).sub(t), w = d.length() * tan(p.fov_h_deg);
    return { target: t, position: d.setLength(this.#fit(w, w * .69) * (/macro|lesson|_view$/.test(name) ? 1 : 1.12)).add(t) };
  }
  goTo(name, dur = 1.1) { this.current = name; const p = this.pose(name); this.tween(p.position, p.target, dur); }
  focus(box, dur = .95, margin = 1.45, from = null) {
    if (box.isEmpty()) return; const s = box.getBoundingSphere(new THREE.Sphere()), dir = from ? new THREE.Vector3(...from) : this.camera.position.clone().sub(this.controls.target);
    const r = Math.max(s.radius, 14) * margin; this.current = null;
    this.tween(dir.setLength(this.#fit(r, r)).add(s.center), s.center, dur);
  }
  tween(pos, target, dur) {
    if (this.reduced || dur <= 0) { this.move = null; this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); return; }
    const c = this.controls, a = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target)), b = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
    if (b.phi < .02 || b.phi > Math.PI - .02) b.theta = a.theta > Math.PI / 2 || a.theta < -Math.PI / 2 ? Math.round(a.theta / Math.PI) * Math.PI : 0;
    while (b.theta - a.theta > Math.PI) b.theta -= 2 * Math.PI; while (b.theta - a.theta < -Math.PI) b.theta += 2 * Math.PI;
    this.move = { a, b, ta: c.target.clone(), tb: target.clone(), t: 0, dur };
  }
  setNear(n) { if (this.camera.near !== n) { this.camera.near = n; this.camera.updateProjectionMatrix(); } }
  /** Room taken by the note at the top and the values at the bottom on a small screen: the picture moves up and shrinks a little. */
  cover(top, bottom) { if (top === this.top && bottom === this.bottom) return false; this.top = top; this.bottom = bottom; this.#cover(); return true; }
  #cover() { const c = this.camera, { w, h, top = 0, bottom = 0 } = this; if (!w) return; if (top || bottom) { c.zoom = Math.max(.78, 1 - (top + bottom) / h * .5); c.setViewOffset(w, h, 0, (bottom - top) / 2, w, h); } else { c.zoom = 1; c.clearViewOffset(); } c.updateProjectionMatrix(); }
  resize(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.#cover(); if (this.current && !this.userMoved) { const p = this.pose(this.current); this.tween(p.position, p.target, 0); } }
  update(dt) {
    if (this.move) {
      const m = this.move, c = this.controls; m.t += dt; const k = quintic(m.t / m.dur), L = (x, y) => x + (y - x) * k;
      c.target.lerpVectors(m.ta, m.tb, k); const s = new THREE.Spherical(Math.exp(L(Math.log(m.a.radius), Math.log(m.b.radius))), L(m.a.phi, m.b.phi), L(m.a.theta, m.b.theta)); s.makeSafe();
      this.camera.position.setFromSpherical(s).add(c.target); this.camera.lookAt(c.target); if (m.t >= m.dur) { this.move = null; this.userMoved = false; } return true;
    }
    return this.controls.update(dt);
  }
}
