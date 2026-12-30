// Draws the four conductors of each fan lead and moves the plug with them. Paths and length come from route.js.
// Between two resting places the stations are blended, which is only a movement; at both ends the example length is exact.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import * as R from './route.js';
const yup = p => new THREE.Vector3(p[0], p[2], -p[1]), M = new THREE.Matrix4(), TEAL = 0x0a7872, SIDES = 6, WIRES = R.LEAD.wires, N = R.LEAD.samples, ROWS = N + 2, { add, nrm, crs, sub, dot } = R.V;
export const HOVER = 30, FANS = ['in', 'out'];
const orgOf = f => [0, R.PLACE.fanY[f], R.PLACE.fanZ], mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export class Cables {
  constructor() {
    this.group = new THREE.Group(); this.leads = {}; this.cache = new Map();
    for (const f of FANS) {
      const geometry = new THREE.BufferGeometry(), nv = WIRES * ROWS * SIDES, idx = []; geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage)); geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
      for (let i = 0; i < WIRES; i++) for (let r = 0; r < ROWS - 1; r++) for (let j = 0; j < SIDES; j++) { const a = (i * ROWS + r) * SIDES + j, b = (i * ROWS + r) * SIDES + (j + 1) % SIDES, c = a + SIDES, d = b + SIDES; idx.push(a, b, d, a, d, c); } geometry.setIndex(idx);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .5 })); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.component = 'pwm_' + f; this.group.add(mesh); const a = this.pose(f, 'free');
      this.leads[f] = { f, mesh, from: a, to: a, key: 'free', t: new Follower(1, .45), turn: 0, dirty: true };
    }
  }
  pose(f, name, o = {}) { const k = [f, name, !!o.flip, o.d ?? 0].join(); let r = this.cache.get(k); if (!r) { r = R.lead(f, name === 'splitter' ? 'installed' : name, o); this.cache.set(k, r); if (this.cache.size > 90) this.cache.delete(this.cache.keys().next().value); } return r; }
  attach(model) { this.nodes = model.byName; for (const L of Object.values(this.leads)) L.dirty = true; }
  /** Sends a lead to a resting place. The way there starts from where it is now. */
  go(f, name, o = {}, time = .45) { const L = this.leads[f], key = [name, !!o.flip, o.d ?? 0].join(); if (key === L.key) return; L.key = key; L.from = this.#now(L); L.to = this.pose(f, name, o); L.t.smooth = time; L.t.snap(0); L.t.target = 1; L.dirty = true; }
  put(f, name, o = {}) { const L = this.leads[f]; L.key = [name, !!o.flip, o.d ?? 0].join(); L.from = L.to = this.pose(f, name, o); L.t.snap(1); L.dirty = true; }
  /** Angle of the frame about its vertical axis; the lead stays on the frame while it turns. */
  turn(f, angle) { const L = this.leads[f]; if (L.turn !== angle) { L.turn = angle; L.dirty = true; } }
  get moving() { return Object.values(this.leads).some(L => !L.t.done); }
  finish() { for (const L of Object.values(this.leads)) if (!L.t.done) { L.t.snap(1); L.dirty = true; } }
  #now(L) { const k = quintic(L.t.value); if (k >= 1) return L.to; if (k <= 0) return L.from; const P = [], T = [], W = [], Nn = []; for (let i = 0; i <= N; i++) { const t = nrm(mix(L.from.T[i], L.to.T[i], k)), w0 = mix(L.from.W[i], L.to.W[i], k), w = nrm(sub(w0, t.map(v => v * dot(w0, t)))); P.push(mix(L.from.P[i], L.to.P[i], k)); T.push(t); W.push(w); Nn.push(crs(t, w)); } return { P, T, W, N: Nn }; }
  /** Stations with the root held on the turning frame. */
  stations(f) {
    const L = this.leads[f], s = this.#now(L), c = Math.cos(L.turn), n = Math.sin(L.turn), o = R.PLACE.exitX, q = 10.4, a = [o * c - q * n, R.PLACE.fanY[f] + o * n + q * c, s.P[0][2]], d = sub(a, s.P[0]); if (Math.hypot(...d) < 1e-6) return s;
    const lim = N * .45, P = s.P.map((p, i) => i < lim ? add(p, d, (1 - i / lim) ** 2 * (1 + 2 * i / lim)) : p), W = s.W.map((w, i) => { if (i > lim) return w; const m = mix(w, [c, n, 0], 1 - i / lim), t = s.T[i]; return nrm(sub(m, t.map(v => v * dot(m, t)))); }); return { P, T: s.T, W, N: P.map((_, i) => crs(s.T[i], W[i])) };
  }
  update(dt, rate = 1) { let m = false; for (const L of Object.values(this.leads)) if (L.t.step(dt, rate)) { L.dirty = true; m = true; } return m; }
  /** Writes the changed leads and puts the plugs on them. */
  write() {
    for (const L of Object.values(this.leads)) {
      if (!L.dirty) continue; L.dirty = false; const st = this.stations(L.f), org = orgOf(L.f), g = L.mesh.geometry, P = g.attributes.position.array, Q = g.attributes.normal.array; let k = 0;
      for (let i = 0; i < WIRES; i++) for (let r = 0; r < ROWS; r++) {
        const q = Math.max(0, r - 1), off = (i - (WIRES - 1) / 2) * R.LEAD.pitch, back = r === 0 ? -5 : 0, p = st.P[q], w = st.W[q], n = st.N[q], t = st.T[q], x = p[0] - org[0] + w[0] * off + t[0] * back, y = p[1] - org[1] + w[1] * off + t[1] * back, z = p[2] - org[2] + w[2] * off + t[2] * back;
        for (let j = 0; j < SIDES; j++) { const c = Math.cos(j / SIDES * 6.2831853), s = Math.sin(j / SIDES * 6.2831853), a = w[0] * c + n[0] * s, b = w[1] * c + n[1] * s, e = w[2] * c + n[2] * s; P[k] = x + a * R.LEAD.wire_r; P[k + 1] = z + e * R.LEAD.wire_r; P[k + 2] = -(y + b * R.LEAD.wire_r); Q[k] = a; Q[k + 1] = e; Q[k + 2] = -b; k += 3; }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); const node = this.nodes?.get(`pwm_${L.f}_plug`), e = { p: st.P.at(-1), y: st.T.at(-1), x: st.W.at(-1), z: st.N.at(-1).map(v => -v) };
      if (node) { M.makeBasis(yup(e.x), yup(crs(e.x, e.y)), yup(e.y).negate()); node.position.copy(yup(sub(e.p, org))); node.quaternion.setFromRotationMatrix(M); }
    }
  }
  place(assembly) { for (const L of Object.values(this.leads)) { L.mesh.matrix.copy(assembly.node(`fan_${L.f}__pivot`).matrixWorld); L.mesh.matrixWorldNeedsUpdate = true; } }
  /** state(id) -> { visible, ghost, selected } */
  show(state, planes) { for (const L of Object.values(this.leads)) { const s = state('pwm_' + L.f), m = L.mesh.material; L.mesh.visible = s.visible; L.mesh.castShadow = !s.ghost; m.transparent = !!s.ghost; m.opacity = s.ghost ? .18 : 1; m.depthWrite = !s.ghost; m.emissive.set(s.selected ? TEAL : 0); m.emissiveIntensity = s.selected ? .6 : 0; if ((m.clippingPlanes?.length ?? 0) !== (planes?.length ?? 0)) m.needsUpdate = true; m.clippingPlanes = planes; } }
  pick(ray) { const hits = []; for (const L of Object.values(this.leads)) if (L.mesh.visible && !L.mesh.material.transparent) L.mesh.raycast(ray, hits); hits.sort((a, b) => a.distance - b.distance); return hits[0] ?? null; }
  box(f) { const m = this.leads[f].mesh; return m.geometry.boundingBox.clone().applyMatrix4(m.matrix); }
}
