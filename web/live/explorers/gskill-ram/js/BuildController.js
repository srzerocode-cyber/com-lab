// Moves the two modules between the bench and the teaching slots. What is allowed is decided by ram.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import * as R from './ram.js';
import { DataPath } from './DataPath.js';
const V = (x, y, z) => new THREE.Vector3(x, z, -y), RAD = Math.PI / 180, Q = (a, d) => new THREE.Quaternion().setFromAxisAngle(a, d * RAD), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), I = new THREE.Quaternion();
const FLAT = Q(X, -90), BENCH = { dimm_01: -78, dimm_02: -124 }, LIFT = 2.2, SPAN = 118, OPEN = 26;
const FIX = { board: ['context_board', 'context_cpu', ...R.SLOTS.map(s => 'context_' + s)], compare: ['context_compare_board', 'context_ddr5_slot', 'context_compare_ddr4'], kit: [] };

export class BuildController {
  constructor(side, assembly, layout, boxOf) {
    Object.assign(this, { side, assembly, boxOf, layout, mode: null, lesson: null, held: null, history: [], log: [], msg: null, outlineKey: '' }); this.state = R.bare(); this.orient = {}; this.wrong = {};
    this.slotY = { ...Object.fromEntries(layout.slot.slots.map(s => [s.id, s.y])), cmp_ddr4: 13, cmp_ddr5: -13 }; this.seatZ = layout.slot.seat_z; const k = layout.kit_pose;
    this.kit = { dimm_01: V(...k.dimm_01), dimm_02: V(...k.dimm_02) }; this.n = Object.fromEntries(Object.keys(R.PARTS).map(id => [id, { p: this.kit[id].clone(), q: I.clone(), queue: [] }]));
    this.latch = {}; for (const t of Object.keys(R.TARGETS)) for (const e of R.ENDS) { const o = side.model.byName.get(`${R.TARGETS[t]}_latch_${e}`); this.latch[t + e] = { f: new Follower(0, .16), o, q0: o.quaternion.clone(), s: e === 'left' ? -1 : 1, t, e }; }
    this.lineMat = new THREE.LineBasicMaterial({ color: 0x0a7872, depthTest: false, transparent: true, opacity: .95 }); this.outline = new THREE.Group(); side.group.add(this.outline); this.box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.path = new DataPath(layout); side.group.add(this.path.group); this.raise = 0; this.keys = { ddr4: layout.module.key_x, ddr5: layout.ddr5.key_x };
    // Shown after a refused attempt: where the notch is and where the rib is.
    this.miss = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true })); this.miss.renderOrder = 10; this.miss.visible = false; side.group.add(this.miss);
    // Two upright lines at the notch positions of both generations, for the comparison only.
    this.ruler = new THREE.Group(); side.group.add(this.ruler); for (const [x, c] of [[layout.module.key_x, 0x0a7872], [layout.ddr5.key_x, 0xc2551b]]) { const pts = []; for (const y of [13, -13]) pts.push(V(x, y, 3), V(x, y, 33)); pts.push(V(x, 24, .1), V(x, -24, .1)); this.ruler.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: .9 }))); } for (const l of this.ruler.children) l.renderOrder = 8;
  }
  // ---- poses ------------------------------------------------------------------
  spin(part) { return Q(Z, 180 * (this.orient[part] ?? 0)); }
  seat(part, target) { const p = this.state.pressed[target] ?? { left: true, right: true }, l = p.left ? 0 : LIFT, r = p.right ? 0 : LIFT; return { p: V(0, this.slotY[target], this.seatZ + (l + r) / 2), q: Q(Y, Math.atan((l - r) / SPAN) / RAD) }; }
  bench(part) { return { p: V(0, ['first', 'second'].includes(this.lesson) ? -202 - BENCH[part] : BENCH[part], 2.2), q: FLAT.clone().multiply(this.spin(part)) }; }
  hand(part) { return { p: V(0, -46, 34), q: this.spin(part) }; }
  over(part, target, up) { return { p: V(0, this.slotY[target], this.seatZ + up), q: this.spin(part) }; }
  rest(part) { const t = R.where(this.state, part); if (t) return this.seat(part, t); if (this.scene === 'kit' || !this.on) return { p: this.kit[part], q: I }; return this.held === part ? this.hand(part) : this.bench(part); }
  // ---- session ----------------------------------------------------------------
  get on() { return !!this.mode; }
  get spec() { return R.LESSONS[this.lesson]; }
  get scene() { return this.mode === 'lesson' ? this.spec.scene : this.mode === 'inspect' ? 'compare' : this.mode === 'installed' ? 'board' : null; }
  get steps() { return this.mode === 'lesson' ? R.stepsOf(this.lesson, this.scenario) : []; }
  get asks() { return this.mode === 'lesson' ? R.asksOf(this.lesson, this.scenario) : []; }
  get ask() { return this.mode === 'lesson' ? R.askNow(this.lesson, this.scenario, this.state) : null; }
  get quick() { return this.mode === 'lesson' && R.quick(this.lesson, this.scenario); }
  #open(mode, lesson, state) { this.mode = mode; this.lesson = lesson; this.held = null; this.history = []; this.msg = null; this.playing = 0; this.#missed(); this.state = state; this.show(); this.snap(); }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? scenario ?? this.scenario ?? 'loose' : null; if (c && !c[this.scenario]) this.scenario = 'loose'; this.orient = Object.fromEntries(Object.entries(R.PARTS).map(([k, p]) => [k, ['install', 'compare'].includes(lesson) ? p.start : 0])); this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  installed() { this.orient = {}; this.raise = 0; this.#open('installed', null, R.complete()); }
  /** Keying close-up: the module waits above the slot of its own generation. */
  inspect() { this.orient = {}; this.#open('inspect', null, R.startOf('compare')); }
  stop() { this.orient = {}; this.#open(null, null, R.bare()); }
  /** Modules that take no part in the current picture. */
  get absent() { return this.scene === 'compare' ? ['dimm_02'] : []; }
  show() {
    const vis = new Set(FIX[this.scene] ?? []); if (this.scene === 'board') for (const c of R.channelsUsed(this.state)) vis.add('context_channel_' + c);
    for (const [n, o] of this.side.model.byName) if (/^context_/.test(n) && n !== 'context_root' && !/_latch_|__|_body/.test(n)) o.visible = vis.has(n); this.vis = vis; this.side.group.visible = this.on && this.scene !== 'kit'; this.ruler.visible = this.scene === 'compare'; this.path.show(this.on && this.lesson === 'data', this.state.data);
  }
  note(reason, ok, extra = {}) { this.msg = { reason, ok, ...extra }; this.#missed(); }
  /** Two short upright lines: the notch of the held module (orange) and the rib of the slot (teal). */
  #missed() { const m = this.msg, on = !!m && !m.ok && ['ram_notch', 'wrong_gen'].includes(m.reason); this.miss.visible = on; if (!on) return; const o = this.orient[m.part] ?? 0, a = this.keys.ddr4 * (o ? -1 : 1), b = m.target === 'cmp_ddr5' ? this.keys.ddr5 : this.keys.ddr4, y = this.slotY[m.target] - 4.4, P = [], C = []; for (const [x, z0, z1, c] of [[a, 14, 26, new THREE.Color(0xc2551b)], [b, 2, 14, new THREE.Color(0x0a7872)]]) for (const w of [-.25, 0, .25]) { P.push(V(x + w, y, z0), V(x + w, y, z1)); C.push(c, c); } P.push(V(a, y, 14), V(b, y, 14)); C.push(new THREE.Color(0xc2551b), new THREE.Color(0x0a7872)); this.miss.geometry.dispose(); this.miss.geometry = new THREE.BufferGeometry().setFromPoints(P); this.miss.geometry.setAttribute('color', new THREE.Float32BufferAttribute(C.flatMap(c => [c.r, c.g, c.b]), 3)); this.miss.frustumCulled = false; }
  record(action, part, target, r) { const prev = this.log.filter(l => l.lesson === this.lesson && l.part === part && l.target === target && l.outcome === 'refused').length; this.log.push({ n: this.log.length + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, part, target, orientation: r.orientation ?? null, outcome: r.ok ? 'done' : 'refused', reason: r.reason, retries: prev, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state ?? this.state)) }); if (this.log.length > 400) this.log.shift(); }
  commit(r) { this.history.push({ state: this.state, orient: { ...this.orient } }); this.state = r.state; this.show(); }
  #run(action, part, target, r, extra) { this.record(action, part, target, r); this.note(r.reason, r.ok, { part, target, ...extra }); if (r.ok) { this.commit(r); this.settle(); } return r; }
  pickUp(id) { if (this.mode !== 'lesson' || !this.spec.parts.includes(id) || R.where(this.state, id)) return false; if (this.held === id) return true; const old = this.held; this.held = id; if (old) this.go(old, [[this.bench(old), .45]]); this.go(id, [[this.hand(id), .5]]); this.note('held', true, { part: id }); return true; }
  release() { const h = this.held; if (!h) return; this.held = null; this.go(h, [[this.bench(h), .5]]); this.note('released', true, { part: h }); }
  rotate() { const h = this.held; if (!h) return false; this.orient[h] = 1 - (this.orient[h] ?? 0); this.go(h, [[this.hand(h), .6]]); this.note('rotated', true, { part: h }); return true; }
  place(target) {
    const part = this.held; if (!part) { this.note('pick_first', false); return null; } const r = R.tryPlace(this.state, part, target, this.orient[part] ?? 0, this.quick), high = this.over(part, target, 40); this.record('place', part, target, r); this.note(r.reason, r.ok, { part, target });
    if (r.ok) { this.held = null; this.commit(r); this.go(part, [[high, .5], [this.rest(part), .6]]); this.settle([part]); } else { if (r.reason === 'wrong_gen') this.state = R.remember(this.state, 'wrong_gen'); this.go(part, [[high, .5], [this.over(part, target, 14), .3], [this.over(part, target, 14), .5], [high, .25], [this.hand(part), .45]]); }   // stops above the contacts, then returns to the hand
    return r;
  }
  remove(part) { if (!this.spec?.parts.includes(part)) return null; const t = R.where(this.state, part), r = R.tryRemove(this.state, part, this.quick); this.record('remove', part, t, r); this.note(r.reason, r.ok, { part }); if (r.ok) { const up = this.over(part, t, 44); this.commit(r); this.go(part, [[up, .5], [this.bench(part), .6]]); this.settle([part]); } return r; }
  press(target, end) { return this.#run('press_' + end, this.state.installed[target] ?? null, target, R.tryPress(this.state, target, end)); }
  setLatch(slot, end, open) { return this.#run(open ? 'open_latch' : 'close_latch', end, slot, R.setLatch(this.state, slot, end, open)); }
  /** Both latches of one slot, as one step of work. */
  setSlot(slot, open) { let s = this.state, r = null; for (const e of R.ENDS) if (s.latches[slot][e] !== open) { r = R.setLatch(s, slot, e, open); if (!r.ok) break; s = r.state; } return r ? this.#run(open ? 'open_latch' : 'close_latch', null, slot, { ...r, state: s, ok: r.ok }) : null; }
  setPower(on) { return this.#run(on ? 'power_on' : 'power_off', null, null, R.setPower(this.state, on)); }
  detect() { return this.#run('detect', null, null, R.detect(this.state)); }
  setHost(host) { if (!(host in R.HOSTS)) return null; const n = R.copy(this.state); n.host = host; return this.#run('host', null, host, { ok: true, reason: 'p_' + host, state: n }); }
  // One read or write. Playing only presses the same buttons in order.
  setOp(op) { this.playing = 0; return this.#run('data_' + op, null, null, R.setOp(this.state, op)); }
  toStage(i) { this.playing = 0; return this.#run('stage', null, R.STAGES[i] ?? null, R.toStage(this.state, i)); }
  refresh() { this.playing = 0; return this.#run('refresh', null, null, R.refresh(this.state)); }
  play(on = !this.playing) { if (!on || !this.state.power) { this.playing = 0; if (on) this.toStage(0); return; } const i = this.state.data.stage; this.toStage(i >= 3 || i < 0 ? 0 : i + 1); this.playing = 1.7; }
  answer(q, a) { this.wrong[q] = a; const r = R.answer(this.state, q, a); return this.#run('answer', q, a, r); }
  undo() { const h = this.history.pop(); if (!h) { this.note('nothing_undo', false); return false; } this.playing = 0; this.held = null; this.state = h.state; this.orient = h.orient; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion -----------------------------------------------------------------
  go(id, frames) { const e = this.n[id]; e.queue = frames.map(([k, d]) => ({ p: k.p.clone(), q: k.q.clone(), d })); e.t = 0; e.fp = e.p.clone(); e.fq = e.q.clone(); }
  settle(skip = []) { for (const id of Object.keys(R.PARTS)) { if (skip.includes(id)) continue; const e = this.n[id], r = this.rest(id), end = e.queue.at(-1) ?? e; if (end.p.distanceTo(r.p) < .01 && end.q.angleTo(r.q) < 1e-4) continue; const far = e.p.distanceTo(r.p) > 20; this.go(id, far ? [[{ p: e.p.clone().setY(Math.max(e.p.y, 48)), q: e.q }, .35], [{ p: r.p.clone().setY(Math.max(r.p.y, 48)), q: r.q }, .5], [r, .4]] : [[r, .3]]); } this.targets(); }
  targets() { for (const l of Object.values(this.latch)) l.f.target = this.state.latches[l.t][l.e] ? 1 : 0; }
  snap() { this.targets(); for (const l of Object.values(this.latch)) l.f.snap(l.f.target); for (const [id, e] of Object.entries(this.n)) { const r = this.mode === 'inspect' && id !== 'dimm_02' ? this.over(id, 'cmp_ddr4', 17) : this.rest(id); e.p.copy(r.p); e.q.copy(r.q); e.queue = []; } }
  /** Free drag above the slots, driven by the pointer. */
  drag(p) { const e = this.n[this.held]; e.queue = []; e.p.lerp(p, .6); e.q.slerp(this.spin(this.held), .4); this.touched = true; }
  get moving() { return Object.values(this.n).some(e => e.queue.length) || Object.values(this.latch).some(l => !l.f.done) || this.playing > 0; }
  update(dt) {
    let m = this.touched; this.touched = false; m = this.path.update(dt, this.still) || m; if (this.playing > 0 && (this.playing -= dt) <= 0) { const i = this.state.data.stage + 1; if (i < 4) { this.toStage(i); this.playing = i < 3 ? 1.7 : 0; } else this.playing = 0; this.onStep?.(); m = true; } for (const l of Object.values(this.latch)) m = l.f.step(dt) || m;
    for (const e of Object.values(this.n)) { if (!e.queue.length) continue; m = true; e.t += dt; let k = e.queue[0]; while (k && e.t >= k.d) { e.t -= k.d; e.p.copy(k.p); e.q.copy(k.q); e.fp.copy(k.p); e.fq.copy(k.q); e.queue.shift(); k = e.queue[0]; } if (k) { const s = quintic(e.t / k.d); e.p.lerpVectors(e.fp, k.p, s); e.q.slerpQuaternions(e.fq, k.q, s); } } return !!m;
  }
  finish() { for (const e of Object.values(this.n)) if (e.queue.length) { const k = e.queue.at(-1); e.p.copy(k.p); e.q.copy(k.q); e.queue = []; } for (const l of Object.values(this.latch)) l.f.snap(l.f.target); this.path.show(this.path.group.visible, this.state.data); this.touched = true; }
  apply() {
    for (const id of R.DIMMS) { const r = this.assembly.rest.get(id), e = this.n[id]; r.o.position.copy(e.p); if (id === 'dimm_01' && this.mode === 'installed') r.o.position.y += 60 * this.raise; r.o.quaternion.copy(e.q).multiply(r.q); }
    for (const l of Object.values(this.latch)) l.o.quaternion.copy(Q(Y, l.s * OPEN * (this.mode === 'installed' && l.t === 'dimma1' ? Math.max(l.f.value, Math.min(1, this.raise * 3)) : l.f.value))).multiply(l.q0); this.side.group.updateMatrixWorld(true); this.#outlines();
  }
  #outlines() { const T = this.mode === 'lesson' && this.held ? this.spec.targets : [], key = T.join() + (this.held ?? ''); this.outline.visible = T.length > 0; if (key === this.outlineKey) return; this.outlineKey = key; this.outline.clear(); for (const t of T) { const b = this.boxOf(t), m = new THREE.LineSegments(this.box, this.lineMat); b.expandByScalar(.6); b.getCenter(m.position); b.getSize(m.scale); m.renderOrder = 9; m.userData.target = t; this.outline.add(m); } }
}
