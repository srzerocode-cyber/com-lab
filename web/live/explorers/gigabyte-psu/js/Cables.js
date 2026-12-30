// Draws every conductor of the six leads and moves the thirteen plugs with them. Paths and lengths come from route.js.
// Between two resting places the stations are blended, which is only a movement; at both ends the published length is exact.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import * as R from './route.js';
const yup = p => new THREE.Vector3(p[0], p[2], -p[1]), M = new THREE.Matrix4(), TEAL = 0x0a7872, SIDES = 5, SPLIT = { h01: [0, 11], h02: [0, 11], h03: [0, 9] }, PARTS = { atx: ['20', '4', -4.2, 21], eps: ['4a', '4b', -4.2, 4.2], pcie: ['6', '2', -2.1, 6.3] };
export const HOVER = 30;
class Tubes {
  constructor(h, type, n, stub) {
    this.h = h; this.type = type; this.n = n; this.stub = stub; const w = h.wires, rows = n + 1 + (stub ? 1 : 0); this.rows = rows; this.pos = new Float32Array(w * rows * SIDES * 3); this.nor = new Float32Array(w * rows * SIDES * 3); const idx = [];
    for (let i = 0; i < w; i++) for (let r = 0; r < rows - 1; r++) for (let j = 0; j < SIDES; j++) { const a = (i * rows + r) * SIDES + j, b = (i * rows + r) * SIDES + (j + 1) % SIDES, c = a + SIDES, d = b + SIDES; idx.push(a, b, d, a, d, c); }
    const g = this.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  }
  write(st, L, split) {
    const { h, n, rows, stub } = this, P = this.pos, N = this.nor, end4 = this.type === 'per' ? h.plugs.filter(p => p.type === 'sata').at(-1).s + 7 : null; let k = 0; const cs = [], sn = []; for (let j = 0; j < SIDES; j++) { cs.push(Math.cos(j / SIDES * 6.2831853)); sn.push(Math.sin(j / SIDES * 6.2831853)); }
    for (let i = 0; i < h.wires; i++) for (let r = 0; r < rows; r++) {
      let q = Math.max(0, r - (stub ? 1 : 0)); if (i === 4 && end4) q = Math.min(q, Math.floor(end4 / L * n)); const o = R.wireOffset(h, this.type, i, L * (1 - q / n), split), p = st.P[q], w = st.W[q], m = st.N[q], t = st.T[q], back = stub && r === 0 ? -14 : 0;
      const x = p[0] + w[0] * o[0] + m[0] * o[1] + t[0] * back, y = p[1] + w[1] * o[0] + m[1] * o[1] + t[1] * back, z = p[2] + w[2] * o[0] + m[2] * o[1] + t[2] * back;
      for (let j = 0; j < SIDES; j++) { const a = w[0] * cs[j] + m[0] * sn[j], b = w[1] * cs[j] + m[1] * sn[j], c = w[2] * cs[j] + m[2] * sn[j]; P[k] = x + a * R.WIRE_R; P[k + 1] = z + c * R.WIRE_R; P[k + 2] = -(y + b * R.WIRE_R); N[k] = a; N[k + 1] = c; N[k + 2] = -b; k += 3; }
    }
    this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true; this.geometry.computeBoundingBox();
  }
}
export class Cables {
  constructor() {
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.leads = {}; this.cache = new Map(); this.selected = null; this.on = true;
    for (const [id, h] of Object.entries(R.HARNESS)) {
      const type = h.plugs.at(-1).type, a = this.#pose(id, 'product'), L = { id, h, type, from: a, to: a, at: a, key: 'product', t: new Follower(1, .4), split: [new Follower(0, .2), new Follower(0, .2)], split2: new Follower(0, .2), dirty: true, material: new THREE.MeshStandardMaterial({ color: 0xf3f3f3, roughness: .46 }) }; L.tubes = [new Tubes(h, type, a.st.P.length - 1, true)]; if (h.tail) L.tubes.push(new Tubes({ ...h, plugs: h.tail.plugs }, type, a.tail.P.length - 1, false));
      L.meshes = L.tubes.map(t => { const m = new THREE.Mesh(t.geometry, L.material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.component = 'harness_' + id; this.group.add(m); return m; }); this.leads[id] = L;
    }
  }
  #pose(id, pose, o = {}) { const k = [id, pose, o.target, o.d].join(); let r = this.cache.get(k); if (!r) { const st = R.route(id, pose, o); r = { st, tail: R.HARNESS[id].tail ? R.tailRoute(st, pose, o) : null, miss: Math.abs(st.miss) }; if (!o.free) this.cache.set(k, r); if (this.cache.size > 80) this.cache.delete(this.cache.keys().next().value); } return r; }
  /** A lead is only drawn where its published length really gets. */
  reaches(id, target, d = 0) { const p = this.#pose(id, 'installed', { target, d }); return p.miss < .05 && Math.abs(p.tail?.miss ?? 0) < .05; }
  attach(model, assembly) {
    this.nodes = model.byName; const now = Object.values(this.leads).map(L => [L, L.at, L.split.map(f => f.value)]);   // the folded pose computed here is the rest pose of the plugs; the file holds it rounded
    for (const [L] of now) { L.at = this.#pose(L.id, 'product'); L.split.forEach(f => { f.value = 0; }); L.dirty = true; } this.write();
    for (const [n, r] of assembly.rest) if (/^(atx_main|eps_\d|pcie_\d|sata_\d|peripheral_\d)/.test(n) && !/__/.test(n)) { r.p.copy(r.o.position); r.q.copy(r.o.quaternion); }
    for (const [L, at, sp] of now) { L.at = at; L.split.forEach((f, i) => { f.value = sp[i]; }); L.dirty = true; }
  }
  /** Sends a lead to a resting place. The way there starts from where it is now. */
  go(id, pose, o = {}, time = .4) { const L = this.leads[id], key = [pose, o.target, o.d].join(); if (key === L.key) return; L.key = key; L.from = L.at; L.to = this.#pose(id, pose, o); L.t.smooth = time; L.t.snap(0); L.t.target = 1; L.dirty = true; }
  /** Direct placement, used while dragging and while the exploded slider is moved. */
  put(id, pose, o = {}) { const L = this.leads[id]; L.key = [pose, o.target, o.d].join(); L.from = L.to = L.at = this.#pose(id, pose, o); L.t.snap(1); L.dirty = true; }
  fan(k) { for (const id of Object.keys(this.leads)) { const L = this.leads[id], a = this.#pose(id, 'product'), b = this.#pose(id, 'fan'); L.from = a; L.to = b; L.key = k === 0 ? 'product' : k === 1 ? 'fan' : 'fan@' + k; L.t.snap(k); L.at = this.#mix(L); L.dirty = true; } }
  setSplit(id, on, header4 = false) { const L = this.leads[id], v = on ? header4 ? R.EPS_SPLIT : SPLIT[id] : [0, 0]; L.split.forEach((f, i) => { f.target = v[i]; }); }
  /** The second CPU plug can be split for the tracing lesson; it stays whole elsewhere. */
  get moving() { return Object.values(this.leads).some(L => !L.t.done || L.split.some(f => !f.done)); }
  finish() { for (const L of Object.values(this.leads)) { L.t.snap(1); L.split.forEach(f => f.snap(f.target)); L.at = L.to; L.dirty = true; } }
  #mix(L) { const k = quintic(L.t.value); return k >= 1 ? L.to : k <= 0 ? L.from : { st: R.blend(L.from.st, L.to.st, k), tail: L.to.tail ? R.blend(L.from.tail, L.to.tail, k) : null }; }
  update(dt, rate = 1) { let m = false; for (const L of Object.values(this.leads)) { const a = L.t.step(dt, rate), b = L.split.map(f => f.step(dt, rate)).some(Boolean); if (a) L.at = this.#mix(L); if (a || b) { L.dirty = true; m = true; } } return m; }
  #plug(id, q) { const n = this.nodes.get(id); if (!n) return; M.makeBasis(yup(q.x), yup(q.z), yup(q.y).negate()); n.position.copy(yup(q.p)); n.quaternion.setFromRotationMatrix(M); }
  /** Writes the changed leads and puts the plugs on them. Returns true when something was written. */
  write() {
    let any = false; for (const L of Object.values(this.leads)) {
      if (!L.dirty) continue; any = true; L.dirty = false; const { st, tail } = L.at, sp = L.split.map(f => f.value); L.tubes[0].write(st, L.h.len, sp); for (const p of L.h.plugs) this.#plug(p.id, R.plugPose(st, L.h, p));
      const part = (id, v) => { const p = PARTS[L.type]; if (!p) return; const a = this.nodes.get(`${id}_part_${p[0]}`), b = this.nodes.get(`${id}_part_${p[1]}`); if (a) a.position.x = p[2] + v[0]; if (b) b.position.x = p[3] + v[1]; }; part(L.h.plugs[0].id, sp);
      if (tail) { L.tubes[1].write(tail, L.h.tail.len, 0); const p = L.h.tail.plugs[0]; this.#plug(p.id, R.plugPose(tail, { len: L.h.tail.len }, p)); part(p.id, [0, 0]); }
    } return any;
  }
  /** state(id) -> { visible, ghost, selected } */
  show(state, planes) { for (const L of Object.values(this.leads)) { const s = state('harness_' + L.id), m = L.material; for (const q of L.meshes) { q.visible = s.visible; q.castShadow = !s.ghost; } m.transparent = !!s.ghost; m.opacity = s.ghost ? .18 : 1; m.depthWrite = !s.ghost; m.emissive.set(s.selected ? TEAL : 0); m.emissiveIntensity = s.selected ? .55 : 0; if ((m.clippingPlanes?.length ?? 0) !== (planes?.length ?? 0)) m.needsUpdate = true; m.clippingPlanes = planes; } }
  place(matrix) { this.group.matrix.copy(matrix); this.group.matrixWorldNeedsUpdate = true; }
  pick(ray) { const hits = []; for (const L of Object.values(this.leads)) for (const m of L.meshes) if (m.visible && !L.material.transparent) { const b = m.geometry.boundingBox.clone().applyMatrix4(this.group.matrix); if (ray.ray.intersectsBox(b)) m.raycast(ray, hits); } hits.sort((a, b) => a.distance - b.distance); return hits[0] ?? null; }
  box(id) { const L = this.leads[id.replace('harness_', '')], b = new THREE.Box3(); if (L) for (const m of L.meshes) b.union(m.geometry.boundingBox.clone().applyMatrix4(this.group.matrix)); return b; }
  /** Middle of a lead, for its label. */
  middle(id, u = .45) { const st = this.leads[id].at.st, p = st.P[Math.floor((st.P.length - 1) * u)]; return yup(p).applyMatrix4(this.group.matrix); }
}
