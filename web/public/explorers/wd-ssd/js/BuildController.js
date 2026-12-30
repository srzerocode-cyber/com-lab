// Moves the drive, the screw and the standoff on the teaching board. What is allowed is decided by ssd.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import * as R from './ssd.js';
const V = (x, y, z) => new THREE.Vector3(x, z, -y), RAD = Math.PI / 180, X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), Q = (a, d) => new THREE.Quaternion().setFromAxisAngle(a, d * RAD);
const FIX = ['context_board', 'context_slot', 'context_standoff', 'context_screw_pads', 'context_retainer'], SPOT = { 2242: -38, 2260: -20, 2280: 0 };

export class BuildController {
  constructor(side, assembly, layout) {
    Object.assign(this, { side, assembly, mode: null, lesson: null, held: false, history: [], msg: null, wrong: {}, state: R.bare() }); this.angle = layout.host.insertion_angle_deg; this.top = layout.pcb.thickness / 2;
    this.drive = { p: V(0, 0, 0), q: new THREE.Quaternion(), queue: [] }; this.screw = { p: V(80, 0, this.top), q: new THREE.Quaternion(), queue: [] }; this.post = new Follower(0, .25);
    this.nodes = { screw: side.model.byName.get('context_retainer'), post: side.model.byName.get('context_standoff') }; this.log = [];
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x0a7872, depthTest: false, transparent: true, opacity: .95 })); this.outline.renderOrder = 9; side.group.add(this.outline);
  }
  // ---- poses: the seated contact edge is the origin, so lowering is a pure turn about it -------------
  tilt(a = this.angle, out = 0) { return { p: V(out * Math.cos(a * RAD), 0, out * Math.sin(a * RAD)), q: Q(Y, -a).multiply(Q(X, this.state.flipped ? 180 : 0)) }; }
  get bench() { return { p: V(0, 53, this.state.flipped ? 3.68 : -1.78), q: Q(X, this.state.flipped ? 180 : 0) }; }
  get hand() { const h = this.tilt(this.angle, 17); h.p.y += 15; return h; }
  get flat() { return this.tilt(0, 0); }
  get screwIn() { return { p: V(80, 0, this.top), q: I }; }
  get screwOut() { return { p: V(93, 17, .3), q: I }; }
  get screwUp() { return { p: V(80, 0, this.top + 13), q: I }; }
  rest() { return !this.on || this.scene === 'product' ? { p: V(0, 0, 0), q: Q(X, 0) } : { bench: this.held ? this.hand : this.bench, partial: this.tilt(this.angle, 1.7), edge: this.tilt(), down: this.flat, secured: this.flat }[this.state.stage]; }
  // ---- session ----------------------------------------------------------------
  get on() { return !!this.mode; }
  get spec() { return R.LESSONS[this.lesson]; }
  get scene() { return this.mode === 'lesson' ? this.spec.scene : this.mode ? 'board' : null; }
  get work() { return this.mode === 'lesson' && !!this.spec.work && !this.ask; }
  get steps() { return this.mode === 'lesson' ? R.stepsOf(this.lesson, this.scenario) : []; }
  get asks() { return this.mode === 'lesson' ? R.asksOf(this.lesson, this.scenario) : []; }
  get ask() { return this.asks.find(q => !this.state.answers[q] && (this.spec.after?.[q]?.(this.state) ?? true)) ?? null; }
  #open(mode, lesson, state) { this.mode = mode; this.lesson = lesson; this.held = false; this.history = []; this.msg = null; this.state = state; if (lesson === 'host') this.#follow(); this.show(); this.snap(); }
  /** The host question decides which board is on the table. */
  #follow() { const h = R.HOST_OF[this.ask]; if (h) this.state = { ...this.state, host: h }; }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? (scenario in c ? scenario : this.scenario ?? 'loose') : null; this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  installed(from = null) { this.#open('installed', null, R.complete()); if (from) { this.drive.p.copy(from); this.screw.p.copy(this.screwOut.p); const up = { p: V(6, 0, 26), q: Q(X, 0) }; this.go(this.drive, [[up, .5], [this.tilt(this.angle, 17), .5], [this.tilt(), .55], [this.flat, .6]]); this.go(this.screw, [[this.screwOut, 1.9], [this.screwUp, .4], [this.screwIn, .5]]); } }
  /** Screw out, free end up, straight out with the heatsink attached, then level above the board. */
  eject() { this.go(this.screw, [[this.screwUp, .4], [this.screwOut, .4]]); this.go(this.drive, [[this.flat, .4], [this.tilt(), .5], [this.tilt(this.angle, 17), .5], [{ p: V(6, 0, 26), q: Q(X, 0) }, .5]]); }
  /** Notch and rib side by side, level, with a gap. */
  inspect() { this.#open('inspect', null, R.bare()); }
  stop() { this.#open(null, null, R.bare()); }
  show() {
    const b = this.on && this.scene === 'board', vis = new Set(b ? FIX : []); if (b) vis.add(R.HOSTS[this.state.host].id); if (b && this.state.host === 'unknown') vis.add('context_host_lid'); if (this.mode === 'inspect') vis.delete('context_retainer');
    for (const [n, o] of this.side.model.byName) if (/^context_/.test(n) && !/_root$|_body/.test(n)) o.visible = vis.has(n); this.vis = vis; this.side.group.visible = b;
  }
  note(reason, ok) { this.msg = { reason, ok }; }
  record(action, r) {
    const prev = this.log.findLast(l => l.lesson === this.lesson && l.outcome === 'refused' && !l.corrected_by); if (r.ok && prev && action !== 'answer') prev.corrected_by = action;
    this.log.push({ n: (this.log.at(-1)?.n ?? 0) + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, outcome: r.ok ? 'done' : 'refused', failed_condition: r.ok ? null : r.reason, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state)) }); if (this.log.length > 200) this.log.shift();
  }
  /** Runs one rule. The state changes only when the rule says yes. */
  run(action, r, frames = null, miss = null) {
    this.record(action, r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; if (r.state.stage !== 'bench') this.held = false; if (this.lesson === 'host') this.#follow(); this.show(); this.settle(frames); } else if (miss) this.go(this.drive, [...miss, [this.rest(), .45]]); return r;
  }
  pickUp() { if (!this.work || R.inSlot(this.state)) return false; if (!this.held) { this.held = true; this.go(this.drive, [[this.hand, .6]]); } this.note('held', true); return true; }
  release() { if (!this.held) return; this.held = false; this.go(this.drive, [[this.bench, .6]]); this.note('put_down', true); }
  flip() { const up = { p: this.drive.p.clone().setY(Math.max(this.drive.p.y, 26)), q: this.drive.q }; return this.run('flip', R.flip(this.state), this.held ? null : [[up, .3]]); }
  insert(angle = 'tilted') {
    const front = this.tilt(this.angle, 17), r = R.tryInsert(this.state, angle), stop = angle === 'flat' ? [this.tilt(0, 17), this.tilt(0, 5.5)] : [front, this.tilt(this.angle, 5.5)]; for (const k of angle === 'flat' ? stop : []) k.p.y += 1.2;
    if (!this.held && !r.ok && r.reason !== 'already') this.held = true; return this.run('insert_' + angle, r, [[front, .5]], r.reason === 'already' ? null : [[stop[0], .5], [stop[1], .4], [stop[1], .45], [stop[0], .3]]);   // stops in front of the contacts, then returns to the hand
  }
  push() { return this.run('push', R.tryPush(this.state)); }
  lower() { const r = R.tryLower(this.state), low = r.reason === 'standoff_wrong' ? 2.4 : 9, k = this.tilt(low, this.state.stage === 'partial' ? 1.7 : 0); return this.run('lower', r, null, ['standoff_wrong', 'not_seated'].includes(r.reason) ? [[k, .7], [k, .4]] : null); }
  secure() { return this.run('secure', R.trySecure(this.state)); }
  unscrew() { return this.run('release', R.tryRelease(this.state)); }
  remove() { return this.run('remove', R.tryRemove(this.state), [[this.tilt(this.angle, 17), .5], [this.hand, .3]]); }
  setStandoff(n) { return this.run('standoff', R.setStandoff(this.state, n)); }
  setHost(h) { return this.run('host', R.setHost(this.state, h)); }
  setPower(on) { return this.run(on ? 'power_on' : 'power_off', R.setPower(this.state, on)); }
  setWork(w) { return this.run('work_' + w, R.setWork(this.state, w)); }
  setHeat(on) { return this.run('heat', R.setHeat(this.state, on)); }
  setLed(on) { return this.run('led', R.setLed(this.state, on)); }
  answer(q, a) { this.wrong[q] = a; return this.run('answer', R.answer(this.state, q, a)); }
  undo() { const s = this.history.pop(); if (!s) { this.note('nothing_undo', false); return false; } this.state = s; this.held = false; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion -----------------------------------------------------------------
  go(e, frames) { e.queue = frames.map(([k, d]) => ({ p: k.p.clone(), q: k.q.clone(), d })); e.t = 0; e.fp = e.p.clone(); e.fq = e.q.clone(); }
  settle(frames = null) {
    const r = this.rest(), e = this.drive, end = e.queue.at(-1) ?? e, inn = this.state.stage === 'secured', s = inn ? this.screwIn : this.screwOut, se = this.screw.queue.at(-1) ?? this.screw, moveScrew = se.p.distanceTo(s.p) > .01; let wait = 0;
    if (moveScrew) { this.go(this.screw, inn ? [[this.screwUp, .5], [s, .7]] : [[this.screwUp, .5], [s, .4]]); if (!inn) wait = .45; } this.post.target = SPOT[this.state.standoff] ?? 0;
    if (end.p.distanceTo(r.p) < .01 && end.q.angleTo(r.q) < 1e-4) return; const far = e.p.distanceTo(r.p) > 25, path = frames ?? (far ? [[{ p: e.p.clone().setY(Math.max(e.p.y, 26)), q: e.q }, .3], [{ p: r.p.clone().setY(Math.max(r.p.y, 26)), q: r.q }, .5]] : []);
    this.go(e, [...(wait ? [[{ p: e.p, q: e.q }, wait]] : []), ...path, [r, this.state.stage === 'down' ? .9 : .55]]);
  }
  snap() { const r = this.mode === 'inspect' ? { p: V(9, 0, 0), q: Q(X, 0) } : this.rest(); this.drive.p.copy(r.p); this.drive.q.copy(r.q); this.drive.queue = []; const s = this.state.stage === 'secured' ? this.screwIn : this.screwOut; this.screw.p.copy(s.p); this.screw.queue = []; this.post.snap(SPOT[this.state.standoff]); }
  /** Free drag above the board, driven by the pointer. */
  drag(p) { const e = this.drive; e.queue = []; e.p.lerp(p, .6); e.q.slerp(this.hand.q, .4); this.touched = true; }
  get moving() { return !!(this.drive.queue.length || this.screw.queue.length) || !this.post.done; }
  update(dt) {
    let m = this.touched || this.post.step(dt); this.touched = false;
    for (const e of [this.drive, this.screw]) { if (!e.queue.length) continue; m = true; e.t += dt; let k = e.queue[0]; while (k && e.t >= k.d) { e.t -= k.d; e.p.copy(k.p); e.q.copy(k.q); e.fp.copy(k.p); e.fq.copy(k.q); e.queue.shift(); k = e.queue[0]; } if (k) { const s = quintic(e.t / k.d); e.p.lerpVectors(e.fp, k.p, s); e.q.slerpQuaternions(e.fq, k.q, s); } } return !!m;
  }
  finish() { for (const e of [this.drive, this.screw]) if (e.queue.length) { const k = e.queue.at(-1); e.p.copy(k.p); e.q.copy(k.q); e.queue = []; } this.post.snap(this.post.target); this.touched = true; }
  apply() {
    const r = this.assembly.rest.get('ssd_root'); r.o.position.copy(this.drive.p).multiplyScalar(.001); r.o.quaternion.copy(this.drive.q);   // the drive root is in metres
    const { screw, post } = this.nodes; screw.position.copy(this.screw.p); screw.quaternion.copy(Q(Z, (this.screw.p.y - this.top) * 110)); post.position.set(this.post.value, Math.sin(Math.min(1, Math.abs(this.post.value % 20) / 20) * Math.PI) * 5, 0); this.side.group.updateMatrixWorld(true);
    this.outline.visible = this.mode === 'lesson' && this.held; if (this.outline.visible) { const b = this.side.box('context_slot').expandByScalar(.6); b.getCenter(this.outline.position); b.getSize(this.outline.scale); }
  }
}
const I = new THREE.Quaternion();
