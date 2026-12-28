// Moves the lesson parts between the bench and the board. What is allowed is decided by board.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import * as B from './board.js';
const V = (x, y, z) => new THREE.Vector3(x, z, -y), AX = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) }, Q = (a, d) => new THREE.Quaternion().setFromAxisAngle(AX[a], d * Math.PI / 180), I = new THREE.Quaternion(), RAD = Math.PI / 180;
const FLAT = Q('y', -90), LIE = Q('y', 90), FRONT = Q('x', 90), CARD = Q('x', -90);
/** Bench places in board millimetres (desk at z = -9) and how the part lies there. */
const BENCH = {
  context_cpu: [[245, 190, -6.3], I], context_cpu_am5: [[303, 190, -9], I], context_cooler: [[268, 58, -4.4], I], context_plug_cpufan: [[238, 4, -5.2], LIE],
  context_ram_a: [[262, 118, -4], FLAT], context_ram_b: [[302, 118, -4], FLAT], context_ram_ddr5: [[342, 118, -4], FLAT],
  context_ssd: [[318, 176, -8.8], I], context_plug_sata_data: [[226, -34, -5.8], LIE], context_plug_sata_drive: [[237, 118, -9], I], context_plug_sata_power: [[270, 122, -9], I], context_gpu: [[58, -138, -5], CARD],
  context_plug_atx24: [[232, 168, -2.2], LIE], context_plug_cpu4: [[232, 118, -2.2], LIE], context_plug_pcie8: [[232, 78, -2.2], LIE], context_plug_sysfan: [[22, -26, -5], FRONT], context_plug_audio: [[62, -26, -6], FRONT], context_plug_usb3: [[112, -26, -5], FRONT], context_plug_jfp1: [[164, -26, -7.4], FRONT], context_plug_hdmi: [[-62, 206, -7], I],
};
const PLACE = { context_psu: [410, 214, -9], context_display: [-150, 262, -9], context_display_on: [-150, 262, -9], context_display_off: [-150, 262, -9], context_case_panel: [128, -112, -9], context_case_fan: [-4, -106, -9] };
const SHOW = { cpu: [], ram: [], storage: ['context_sata_drive', 'context_psu'], card: ['context_sata_drive', 'context_psu'], wiring: ['context_sata_drive', 'context_psu', 'context_case_panel', 'context_case_fan'], display: ['context_sata_drive', 'context_psu', 'context_case_panel', 'context_case_fan', 'context_display'], review: ['context_sata_drive', 'context_psu', 'context_case_panel', 'context_case_fan', 'context_display', 'context_case_tray', 'context_standoffs'] };
/** Lead: top of the plug, direction it leaves, radius, far end (fixed point or a moving node) and the direction there. */
const LEAD = {
  context_plug_atx24: { top: [0, 0, 26], r: 4.6, end: [335, 178, 24], out: [-1, 0, 0] }, context_plug_cpu4: { top: [0, 0, 26], r: 2.7, end: [335, 206, 40], out: [-1, 0, 0] }, context_plug_pcie8: { top: [0, 0, 26], r: 3.2, end: [335, 232, 22], out: [-1, 0, 0] }, context_plug_sata_power: { top: [0, 15, 3.4], dir: [0, 1, 0], r: 2.4, end: [335, 160, 40], out: [-1, 0, 0] },
  context_plug_sata_data: { top: [0, 0, 22], r: 1.9, node: 'context_plug_sata_drive', end: [0, 15, 3.4], out: [0, 1, 0], warn: true, via: p => p.x < 180 && p.z > -20 && p.y > -4 ? [[p.x + 5, 2, 38], [p.x + 26, -14, 14], [212, -8, -5], [214, 92, -5]] : null }, context_plug_cpufan: { top: [0, 0, 16], r: 1.3, node: 'context_cooler', end: [31, 0, 38], out: [1, 0, 0] },
  context_plug_sysfan: { top: [0, 0, 16], r: 1.3, end: [-4, -66, 2], out: [0, 1, 0], via: p => p.z < -60 ? [[43, 104, 56], [36, 66, 112], [22, 10, 104], [2, -26, 30]] : null }, context_plug_usb3: { top: [0, 0, 23], r: 2.6, end: [139, -103, 4], out: [0, 1, 0] }, context_plug_audio: { top: [0, 0, 16], r: 1.5, end: [164, -103, 6], out: [0, 1, 0] }, context_plug_jfp1: { top: [0, 0, 15], r: 1.5, end: [102, -103, 4], out: [0, 1, 0] }, context_plug_hdmi: { top: [-33, 0, 3], dir: [-1, 0, 0], r: 2.5, end: [-146, 268, 8], out: [0, -1, 0] },
};
/** Installed parts in the exploded view: lift and window on the same 0 to 1 slider. Leads first, then card, drive and memory, then cooler and CPU. */
const LIFT = { context_plug_cpufan: [34, 0, .22], context_gpu: [104, .16, .5], context_ssd: [46, .26, .52], context_ram_a: [62, .28, .54], context_ram_b: [62, .32, .58], context_cooler: [138, .46, .76], context_cpu: [70, .64, .86] };
const ease = (t, a, b) => quintic((t - a) / (b - a));

export class BuildController {
  constructor(side, assembly, layout, parts, boxOf) {
    Object.assign(this, { side, assembly, boxOf, mode: null, lesson: null, held: null, history: [], log: [], msg: null, ex: 0, outlineKey: '' }); this.lay = Object.fromEntries(layout.parts.map(p => [p.id, p])); this.data = Object.fromEntries(parts.parts.map(p => [p.component_id, p]));
    this.n = {}; for (const p of parts.parts) { const o = side.model.byName.get(p.component_id); this.n[p.component_id] = { o, p0: o.position.clone(), q0: o.quaternion.clone(), p: o.position.clone(), q: I.clone(), queue: [], goal: '' }; }
    this.mech = { lever: new Follower(0, .35), screw: new Follower(0, .3), card: new Follower(0, .18), ...Object.fromEntries(B.LATCHES.map(l => [l, new Follower(0, .16)])) }; this.state = B.bare(); this.orient = {};
    this.leads = new THREE.Group(); side.group.add(this.leads); const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: .72 }); this.dark = m(0x1b1e20); this.red = m(0xb5402b); this.outline = new THREE.Group(); side.group.add(this.outline); this.lineMat = new THREE.LineBasicMaterial({ color: 0x0a7872, depthTest: false, transparent: true, opacity: .95 }); this.box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  }
  // ---- poses ------------------------------------------------------------------
  seat(part, target, raised = false) {
    const d = this.data[part], [x, y, z] = d.installed, L = this.lay, p = [x, y, z]; let q = I.clone();
    if (/^context_ram/.test(part) && target === 'dimmb1') p[0] = L.dimmb1.x; if (/^context_ram/.test(part) && target === 'dimma1') p[0] = L.dimma1.x;
    if (/^sata\d$/.test(target) && part === 'context_plug_sata_data') { p[0] = L[target].x; p[1] = L[target].y; if (L[target].rot) q = Q('z', 90); }
    if (target === 'gpu_out') { p[0] = -2.6; p[1] = L.pci_e2.y - 16.5; p[2] = 43.2; } if (part === 'context_ssd' && raised) q = Q('y', 20);
    return { p: V(...p), q };
  }
  bench(part, up = 0) { const [p, tilt] = BENCH[part]; return { p: V(p[0], p[1], p[2] + up), q: tilt.clone().multiply(this.spin(part)) }; }
  spin(part) { return Q('z', 360 / B.PARTS[part].turns * (this.orient[part] ?? 0)); }
  /** Just in front of a target, still clear of it. Parts that do not belong there stop here too. */
  approach(part, target) {
    const fits = B.PARTS[part].fits.includes(target), twin = { context_cpu_am5: 'socket_am4', context_ram_ddr5: target, context_plug_pcie8: 'cpu_pwr1' }[part];
    if (fits || twin === target) { const s = this.seat(part, target, true), a = target === 'gpu_out' ? [-1, 0, 0] : this.data[part].insertion_axis, t = this.data[part].approach_mm; s.p.add(V(...a).multiplyScalar(t)); s.q.multiply(this.spin(part)); return s; }
    if (part === 'context_gpu' && target === 'pci_e1') { const s = this.seat(part, 'pci_e2'), a = this.lay.pci_e1, b = this.lay.pci_e2; s.p.add(V(a.x - a.w / 2 - b.x + b.w / 2, a.y - b.y, 34)); return s; }
    const b = this.boxOf(target), c = b.getCenter(new THREE.Vector3()), side = /^rear_|^gpu_out/.test(target), tilt = part === 'context_plug_hdmi' || !/plug_/.test(part) || /sata_(drive|power)/.test(part) ? I.clone() : I.clone(); if (side) c.x = b.min.x - 40; else c.y = b.max.y + 26; return { p: c, q: tilt.multiply(this.spin(part)) };
  }
  rest(part) { const t = B.where(this.state, part); if (t) return this.seat(part, t, part === 'context_ssd' && !this.state.screw); return this.held === part ? this.bench(part, 30) : this.bench(part); }
  // ---- session ----------------------------------------------------------------
  get on() { return !!this.mode; }
  get spec() { return B.LESSONS[this.lesson]; }
  start(lesson, scenario) { this.mode = 'lesson'; this.lesson = lesson; this.held = null; this.history = []; this.msg = null; this.checked = lesson === 'review'; this.scenario = lesson === 'review' ? scenario ?? this.scenario ?? 'missing_power' : null; this.state = this.scenario ? B.reviewCase(this.scenario) : B.startOf(lesson); this.first = this.state; this.orient = Object.fromEntries(Object.entries(B.PARTS).map(([k, p]) => [k, this.spec.parts.includes(k) ? p.start ?? 0 : 0])); this.ex = 0; this.show(); this.snap(); }
  restart() { this.start(this.lesson, this.scenario); this.msg = { reason: 'restarted', ok: true }; }
  /** Fully fitted board for the product views and the exploded view. */
  populate(on) { if (this.mode === 'lesson' || this.mode === 'inspect') return; this.mode = on ? 'populated' : null; this.lesson = null; this.held = null; this.orient = {}; this.state = on ? B.complete() : B.bare(); this.show(); this.snap(); }
  /** Keying close-ups: the matching part waits in front of its connector. */
  inspect(list) { this.mode = 'inspect'; this.lesson = null; this.held = null; this.orient = {}; this.state = B.bare(); this.keys = list; if (list.some(([p]) => p === 'context_cpu')) this.state.lever = true; if (list.some(([p]) => /ram/.test(p))) for (const l of B.LATCHES) this.state.latches[l] = true; if (list.some(([p]) => p === 'context_ssd')) this.state.screw = false; this.show(); this.snap(); }
  stop() { if (!this.on) return; this.mode = this.lesson = this.held = null; this.state = B.bare(); this.orient = {}; this.ex = 0; this.show(); this.snap(); }
  show() {
    const s = this.state, vis = new Set(); if (this.mode === 'lesson') { for (const p of this.spec.parts) vis.add(p); for (const p of Object.values(s.installed)) vis.add(p); for (const p of SHOW[this.lesson]) vis.add(p); if (vis.has('context_display')) vis.add(this.lit ? 'context_display_on' : 'context_display_off'); } else if (this.mode === 'populated') for (const p of Object.keys(LIFT)) vis.add(p); else if (this.mode === 'inspect') for (const [p] of this.keys) vis.add(p);
    for (const [id, e] of Object.entries(this.n)) e.o.visible = vis.has(id); this.vis = vis; this.side.group.visible = this.on; for (const [id, p] of Object.entries(PLACE)) this.n[id].p.copy(V(...p));
  }
  /** The drawn screen lights up only once the plug has arrived. */
  get lit() { return B.screenOn(this.state) && !this.n.context_plug_hdmi.queue.length; }
  #screen() { if (this.vis?.has('context_display') && this.vis.has('context_display_on') !== this.lit) { this.show(); this.touched = true; } }
  note(reason, ok, extra = {}) { this.msg = { reason, ok, ...extra }; }
  record(action, part, target, r) { const prev = this.log.filter(l => l.lesson === this.lesson && l.part === part && l.target === target && l.outcome === 'refused').length; this.log.push({ n: this.log.length + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, part, target, orientation: r.orientation ?? null, outcome: r.ok ? 'done' : 'refused', reason: r.reason, retries: prev }); if (this.log.length > 400) this.log.shift(); }
  commit(r) { this.history.push({ state: this.state, orient: { ...this.orient } }); this.state = r.state; this.checked = this.lesson === 'review'; this.show(); }
  pickUp(id) { if (this.mode !== 'lesson' || !this.spec.parts.includes(id) || B.where(this.state, id)) return false; if (this.held === id) return true; const old = this.held; this.held = id; if (old) this.go(old, [[this.bench(old), .45]]); this.go(id, [[this.bench(id, 30), .35]]); this.note('held', true, { part: id }); return true; }
  release() { const h = this.held; if (!h) return; this.held = null; const up = this.bench(h, 30); this.go(h, this.n[h].p.distanceTo(up.p) > 60 ? [[up, .5], [this.bench(h), .3]] : [[this.bench(h), .35]]); this.note('released', true, { part: h }); }
  rotate() { const h = this.held; if (!h || B.PARTS[h].turns < 2) return false; this.orient[h] = ((this.orient[h] ?? 0) + 1) % B.PARTS[h].turns; this.go(h, [[this.bench(h, 30), .35]]); this.note('rotated', true, { part: h }); return true; }
  place(target) {
    const part = this.held; if (!part) { this.note('pick_first', false); return null; } const r = B.tryPlace(this.state, part, target, this.orient[part] ?? 0), over = this.approach(part, target), high = { p: over.p.clone(), q: over.q }; high.p.y = Math.max(over.p.y, this.n[part].p.y, 46); this.record('place', part, target, r); this.note(r.reason, r.ok, { part, target });
    if (r.ok) { this.held = null; this.commit(r); this.go(part, [[high, .5], [over, .22], [this.rest(part), .5]]); this.settle([part]); } else this.go(part, [[high, .5], [over, .22], [over, .45], [this.bench(part, 30), .5]]);
    return r;
  }
  remove(part) { const t = B.where(this.state, part), r = B.tryRemove(this.state, part); if (!this.spec?.parts.includes(part)) return null; this.record('remove', part, t, r); this.note(r.reason, r.ok, { part }); if (r.ok) { const up = this.approach(part, t); this.commit(r); this.go(part, [[up, .45], [this.bench(part, 30), .5], [this.bench(part), .3]]); this.settle([part]); } return r; }
  act(kind, id, on) { const r = kind === 'lever' ? B.setLever(this.state, on) : kind === 'latch' ? B.setLatch(this.state, id, on) : B.setScrew(this.state, on); this.record(kind, id ?? kind, null, r); this.note(r.reason, r.ok); if (r.ok) { this.commit(r); this.settle(); } return r; }
  /** Fix one item of the review list: the learner does the work, the part then moves by the normal rules. */
  fix(id) {
    const s = this.state, P = (p, t) => { const r = B.tryPlace(s, p, t); this.record('place', p, t, r); this.note(r.reason, r.ok, { part: p, target: t }); if (r.ok) { this.commit(r); const o = this.approach(p, t); this.n[p].p.copy(o.p); this.n[p].q.copy(o.q); this.go(p, [[this.rest(p), .7]]); } return r; };
    const F = { no_cpufan: () => P('context_plug_cpufan', 'cpu_fan1'), no_cpu4: () => P('context_plug_cpu4', 'cpu_pwr1'), no_jfp1: () => P('context_plug_jfp1', 'jfp1'), sata_no_power: () => P('context_plug_sata_power', 'drive_power'), ssd_loose: () => this.act('screw', null, true), latch_dimmb1: () => { let r; for (const l of ['dimmb1_latch_top', 'dimmb1_latch_bottom']) if (this.state.latches[l]) r = this.act('latch', l, false); return r; }, board_no_graphics: () => { const r = B.tryRemove(s, 'context_plug_hdmi'); this.record('remove', 'context_plug_hdmi', 'rear_hdmi', r); const q = B.tryPlace(r.state, 'context_plug_hdmi', 'gpu_out'); this.record('place', 'context_plug_hdmi', 'gpu_out', q); this.note(q.reason, q.ok, { part: 'context_plug_hdmi', target: 'gpu_out' }); this.commit(q); this.settle(); return q; } }; return F[id]?.() ?? null;
  }
  setProfile(p) { if (!B.PROFILES.includes(p) || p === this.state.profile) return; this.commit({ state: { ...B.copy(this.state), profile: p } }); this.note('profile_' + p, true); }
  undo() { const h = this.history.pop(); if (!h) { this.note('nothing_undo', false); return false; } this.held = null; this.state = h.state; this.orient = h.orient; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion -----------------------------------------------------------------
  go(id, frames) { const e = this.n[id]; e.queue = frames.map(([k, d]) => ({ p: k.p.clone(), q: k.q.clone(), d })); e.t = 0; e.fp = e.p.clone(); e.fq = e.q.clone(); }
  /** Sends every part that is not where the state says to its place, over the top of everything else. */
  settle(skip = []) { for (const id of Object.keys(B.PARTS)) { if (!this.vis.has(id) || skip.includes(id)) continue; const e = this.n[id], r = this.rest(id), end = e.queue.at(-1) ?? e; if (end.p.distanceTo(r.p) < .01 && end.q.angleTo(r.q) < .001) continue; const far = e.p.distanceTo(r.p) > 40, y = Math.max(e.p.y, r.p.y) + 45; this.go(id, far ? [[{ p: e.p.clone().setY(y), q: e.q }, .3], [{ p: r.p.clone().setY(y), q: r.q }, .5], [r, .4]] : [[r, .45]]); } this.targets(); }
  targets() { const s = this.state, m = this.mech; m.lever.target = s.lever ? 1 : 0; m.screw.target = s.screw ? 0 : 1; for (const l of B.LATCHES) m[l].target = s.latches[l] ? 1 : 0; m.card.target = this.mode === 'lesson' && this.spec.parts.includes('context_gpu') && !s.installed.pci_e2 ? 1 : 0; }
  snap() { this.targets(); for (const f of Object.values(this.mech)) f.snap(f.target); for (const id of Object.keys(B.PARTS)) { const e = this.n[id], r = this.mode === 'inspect' && this.vis.has(id) ? this.hover(id) : this.rest(id); e.p.copy(r.p); e.q.copy(r.q); e.queue = []; } }
  hover(id) { const [, t, up, tilt] = this.keys.find(([p]) => p === id), s = this.seat(id, t), a = this.data[id].insertion_axis; s.p.add(V(...a).multiplyScalar(up)); if (tilt) s.q = Q(...tilt).multiply(s.q); return s; }
  /** Free drag above the board, driven by the pointer. */
  drag(p) { const e = this.n[this.held]; e.queue = []; e.p.lerp(p, .6); this.touched = true; }
  get moving() { return Object.values(this.n).some(e => e.queue.length) || Object.values(this.mech).some(f => !f.done); }
  update(dt) {
    let m = this.touched; this.touched = false; for (const f of Object.values(this.mech)) m = f.step(dt) || m;
    for (const e of Object.values(this.n)) { if (!e.queue.length) continue; m = true; e.t += dt; let k = e.queue[0]; while (k && e.t >= k.d) { e.t -= k.d; e.p.copy(k.p); e.q.copy(k.q); e.fp.copy(k.p); e.fq.copy(k.q); e.queue.shift(); k = e.queue[0]; } if (k) { const s = quintic(e.t / k.d); e.p.lerpVectors(e.fp, k.p, s); e.q.slerpQuaternions(e.fq, k.q, s); } }
    this.#screen(); return !!m;
  }
  finish() { for (const e of Object.values(this.n)) if (e.queue.length) { const k = e.queue.at(-1); e.p.copy(k.p); e.q.copy(k.q); e.queue = []; } for (const f of Object.values(this.mech)) f.snap(f.target); this.#screen(); this.touched = true; }
  /** Part of the slider left for the board's own removable parts once the installed parts are out of the way. */
  boardTime(t) { return this.mode === 'populated' ? Math.max(0, (t - .55) / .45) : t; }
  apply(ex = 0) {
    this.ex = this.mode === 'populated' ? ex : 0; const E = new THREE.Euler(), a = this.assembly, m = this.mech, x = this.ex, lev = Math.max(m.lever.value, ease(x, .6, .7)); a.rotate('socket_lever__pivot', E.set(0, 0, -92 * RAD * lev)); a.offset('socket_slider__pivot', 1.2 * lev, 0, 0);
    for (const l of B.LATCHES) a.rotate(l + '__pivot', E.set((/top$/.test(l) ? -1 : 1) * 26 * RAD * Math.max(m[l].value, ease(x, .22, .32)), 0, 0)); a.rotate('pci_e2_latch__pivot', E.set(0, 0, -14 * RAD * Math.max(m.card.value, ease(x, .1, .18)))); a.offset('m2_screw__pivot', 0, 16 * m.screw.value, 0); a.rotate('m2_screw__pivot', E.set(0, 4 * Math.PI * m.screw.value, 0));
    for (const [id, e] of Object.entries(this.n)) { if (!e.o.visible) continue; e.o.position.copy(e.p); e.o.quaternion.copy(e.q).multiply(e.q0); if (PLACE[id]) e.o.quaternion.copy(e.q0); const l = x > 0 && LIFT[id]; if (l) e.o.position.y += l[0] * ease(x, l[1], l[2]); }
    this.side.group.updateMatrixWorld(true); this.#leads(); this.#outlines();
  }
  #world(node, p) { return V(...p).applyQuaternion(this.n[node].o.quaternion.clone().multiply(this.n[node].q0.clone().invert())).add(this.n[node].o.position); }
  #leads() {
    const vis = Object.entries(LEAD).filter(([id, l]) => this.on && this.mode !== 'inspect' && this.vis.has(id) && (!l.node || this.vis.has(l.node))), key = vis.map(([id, l]) => id + this.n[id].o.position.toArray().map(v => v.toFixed(1)) + this.n[id].o.quaternion.toArray().map(v => v.toFixed(2)) + (l.node ? this.n[l.node].o.position.toArray().map(v => v.toFixed(1)) : '')).join(); if (key === this.leadKey) return; this.leadKey = key; for (const c of this.leads.children) c.geometry.dispose(); this.leads.clear();
    for (const [id, l] of vis) {
      const a = this.#world(id, l.top), da = this.#world(id, l.top.map((v, i) => v + (l.dir ?? [0, 0, 1])[i])).sub(a), b = l.node ? this.#world(l.node, l.end) : V(...l.end), db = l.node ? this.#world(l.node, l.end.map((v, i) => v + l.out[i])).sub(b) : V(...l.out), k = Math.min(34, a.distanceTo(b) * .3), a1 = a.clone().addScaledVector(da, k), b1 = b.clone().addScaledVector(db, k), mid = a1.clone().add(b1).multiplyScalar(.5); const via = l.via?.(this.n[id].o.position)?.map(q => V(...q)); mid.y = Math.max(l.r - 9, Math.min(a1.y, b1.y) - 8, a1.y > 20 && a1.x < 200 && a1.x > 0 && b1.x > 210 ? 46 : -99);
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, ...(via ? [] : [a1, mid]), ...(via ?? []), b1, b], false, 'centripetal'), 44, l.r, 8), t = new THREE.Mesh(g, l.warn ? this.red : this.dark); t.castShadow = true; this.leads.add(t);
    }
  }
  #outlines() { const T = this.mode === 'lesson' && this.held ? this.spec.targets.filter(t => t !== 'gpu_out' || this.state.installed.pci_e2) : [], key = T.join() + (this.held ?? ''); this.outline.visible = T.length > 0; if (key === this.outlineKey) return; this.outlineKey = key; this.outline.clear(); for (const t of T) { const b = this.boxOf(t), m = new THREE.LineSegments(this.box, this.lineMat); b.expandByScalar(1.2); b.getCenter(m.position); b.getSize(m.scale); m.renderOrder = 9; m.userData.target = t; this.outline.add(m); } }
  /** Small boxes for the two sockets of the drive and the output of the card, which are not separate components. */
  portBox(t) { const s = t === 'gpu_out' ? this.seat('context_plug_hdmi', 'gpu_out') : this.seat(t === 'drive_data' ? 'context_plug_sata_drive' : 'context_plug_sata_power', t), h = t === 'gpu_out' ? [2, 8, 4] : t === 'drive_data' ? [8, 3, 4] : [12, 3, 4], c = s.p.clone().add(V(0, 0, 3)); return new THREE.Box3(c.clone().sub(new THREE.Vector3(h[0], h[2], h[1])), c.clone().add(new THREE.Vector3(h[0], h[2], h[1]))); }
}
