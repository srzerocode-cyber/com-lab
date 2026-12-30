// Drawn marks on the disk: example tracks, sector lines, the chosen sector and sectors already written. A real disk shows none of these.
import * as THREE from 'three';
import { SECTORS, STEP_ANGLE, TAU, TRACKS, sectorStart } from './sim.js';
const line = (c, o) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }), flat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
// three.js looks down the Y axis here: disk angle a (counter-clockwise from the label side) is x = cos a, z = -sin a.
const P = (r, a) => new THREE.Vector3(r * Math.cos(a), 0, -r * Math.sin(a));
export class DiskOverlay {
  constructor(geometry, top) {
    this.g = geometry; this.group = new THREE.Group(); this.top = top; const rings = [], spokes = []; for (let k = 0; k < TRACKS; k++) { const r = geometry.radius(k); for (let i = 0; i < 128; i++) rings.push(P(r, TAU * i / 128), P(r, TAU * (i + 1) / 128)); } for (let i = 0; i < SECTORS; i++) spokes.push(P(geometry.r0 - geometry.pitch / 2, i * STEP_ANGLE), P(geometry.r1 + geometry.pitch / 2, i * STEP_ANGLE));
    this.rings = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rings), line(0x12395e, .75)); this.spokes = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(spokes), line(0x12395e, .75));
    this.sweep = new THREE.Mesh(this.#band(geometry.r0 - geometry.pitch / 2, geometry.r1 + geometry.pitch / 2, 0, TAU, 96), flat(0x5d86ad, .22)); this.target = new THREE.Mesh(new THREE.BufferGeometry(), flat(0xe8690b, .9)); this.ring = new THREE.Mesh(new THREE.BufferGeometry(), flat(0xe8690b, .28)); this.done = new THREE.Group(); this.mark = new THREE.Mesh(this.#band(geometry.r1 + geometry.pitch * .55, geometry.r1 + geometry.pitch * .95, -.05, .05, 4), flat(0x0a7872, 1));
    this.list = new THREE.Group(); this.group.add(this.ring, this.sweep, this.rings, this.spokes, this.done, this.list, this.target, this.mark); this.group.children.forEach((o, i) => { o.renderOrder = 6 + i; }); this.key = '';
  }
  #band(r0, r1, a0, a1, n) { const p = [], ix = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const r of [r0, r1]) { const v = P(r, a); p.push(v.x, 0, v.z); } if (i < n) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }
  #sector(t, s, w = .42) { const r = this.g.radius(t), h = this.g.pitch * w, a = sectorStart(s); return this.#band(r - h, r + h, a - STEP_ANGLE + .012, a - .012, 10); }
  /** chosen: { track, sector }; list: sectors of the running job; written: Set of 'track.sector'. */
  choose(chosen, list, written) {
    const k = JSON.stringify([chosen, list, [...written]]); if (k === this.key) return false; this.key = k; this.target.geometry.dispose(); this.target.geometry = this.#sector(chosen.track, chosen.sector); this.ring.geometry.dispose(); const r = this.g.radius(chosen.track); this.ring.geometry = this.#band(r - this.g.pitch * .42, r + this.g.pitch * .42, 0, TAU, 96);
    for (const [g, items, c] of [[this.done, [...written].map(q => q.split('.').map(Number)), 0x7a3fb5], [this.list, list.map(q => [q.track, q.sector]), 0xe8690b]]) { for (const o of g.children) { o.geometry.dispose(); o.material.dispose(); } g.clear(); for (const [t, s] of items) { const m = new THREE.Mesh(this.#sector(t, s), flat(c, .85)); m.renderOrder = 11; g.add(m); } } this.target.visible = !list.length; this.ring.visible = !list.length; return true;
  }
  /** At real speed no eye could follow the marks, so they give way to an even band. */
  place(matrix, blurred) { this.group.matrixAutoUpdate = false; this.group.matrix.copy(matrix); this.group.matrix.multiply(new THREE.Matrix4().makeTranslation(0, this.top + .06, 0)); this.group.matrixWorldNeedsUpdate = true; for (const o of [this.spokes, this.done, this.mark]) o.visible = !blurred; this.sweep.visible = blurred; if (blurred) { this.target.visible = this.list.visible = false; } else { this.list.visible = true; this.target.visible = !this.list.children.length; } }
}
/** Flat flex lead between the arm and the base; the same curve as in the Blender scene. */
export class Flex {
  constructor(layout) { const f = layout.flex, a = layout.actuator; this.a0 = a.park_deg * Math.PI / 180 + f.hub_offset_deg * Math.PI / 180; this.r = f.hub_r; this.p = a.pivot; this.end = f.end; this.z = f.z; this.n = 28; const ix = []; for (let i = 0; i < this.n; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.n + 1) * 6), 3)); g.setIndex(ix); this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xc27a22, roughness: .35, side: THREE.DoubleSide })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.d = null; }
  update(d) {
    if (d === this.d) return; this.d = d; const a = this.a0 + d, c = Math.cos(a), s = Math.sin(a), p0 = [this.p[0] + this.r * c, this.p[1] + this.r * s], p1 = [p0[0] + 11 * c, p0[1] + 11 * s], p3 = this.end, p2 = [p3[0] + 9, p3[1] - 13], A = this.mesh.geometry.attributes.position;
    for (let i = 0; i <= this.n; i++) { const t = i / this.n, q = 1 - t, b = [q ** 3, 3 * t * q * q, 3 * t * t * q, t ** 3], x = b[0] * p0[0] + b[1] * p1[0] + b[2] * p2[0] + b[3] * p3[0], y = b[0] * p0[1] + b[1] * p1[1] + b[2] * p2[1] + b[3] * p3[1], u = Math.min(1, Math.max(0, (t - .55) / .45)), dz = -5.6 * u * u * (3 - 2 * u); A.setXYZ(2 * i, x, this.z[0] + dz, -y); A.setXYZ(2 * i + 1, x, this.z[1] + dz, -y); } A.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
