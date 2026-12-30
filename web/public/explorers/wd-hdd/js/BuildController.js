// Moves the drive, the plugs, the bay screws and the leads. What is allowed is decided by hdd.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import { Leads } from './Leads.js';
import * as R from './hdd.js';
const V = (x, y, z) => new THREE.Vector3(x, z, -y), RAD = Math.PI / 180, X = V(1, 0, 0), Q = d => new THREE.Quaternion().setFromAxisAngle(X, d * RAD), K0 = 3.6;
const PARTS = { bay: ['context_bay', 'context_bay_screws'], full: ['context_bay', 'context_bay_screws', 'context_data_plug', 'context_power_plug', 'context_host', 'context_host_plug', 'context_psu'], drive: [] };
export const FAR = 135, AWAY = 25;

export class BuildController {
  constructor(side, assembly, layout) {
    Object.assign(this, { side, assembly, mode: null, lesson: null, held: null, history: [], msg: null, wrong: {}, state: R.bare(), vis: new Set() }); const n = k => side.model.byName.get(k), end = layout.base.x[1] - .05;
    this.nodes = { data: n('context_data_plug'), power: n('context_power_plug'), blocker: n('context_blocker'), screws: [1, 2, 3, 4].map(i => n('context_bay_screw_' + i)) }; this.home = { data: V(end, layout.sata.data_y, 0), power: V(end, layout.sata.power_y, 0) };
    const e = () => ({ p: V(0, 0, 0), q: new THREE.Quaternion(), queue: [] }); this.drive = e(); this.plugs = { data: e(), power: e() }; this.stuff = e(); this.moving_ = [this.drive, this.plugs.data, this.plugs.power, this.stuff]; this.out = [0, 1, 2, 3].map(() => new Follower(1, .28)); this.fade = new Follower(1, .3);
    this.leads = new Leads(this.nodes, side, this.home); this.log = [];
  }
  // ---- poses, as offsets from the fitted place -----------------------------------------------------
  get seat() { return { p: V(0, 0, 0), q: Q(0) }; }
  get bench() { return { p: V(FAR, 0, this.held === 'drive' ? 12 : -2.2), q: Q(0) }; }
  get ready() { return { p: V(FAR, 0, 0), q: Q(0) }; }
  /** A free plug lies in front of its connector; a reversed one is turned half round about its own long axis. */
  free(k) { const f = this.state[k + 'Flip'], h = this.held === k; return { p: V(AWAY, 0, h ? 6 : 0), q: Q(f ? 180 : 0) }; }
  restDrive() { return !this.on || this.scene === 'drive' || this.state.inBay ? this.seat : this.bench; }
  restPlug(k) { return this.state[k] ? this.seat : this.free(k); }
  // ---- session ----------------------------------------------------------------
  get on() { return !!this.mode; }
  get spec() { return this.lesson ? R.specOf(this.lesson, this.scenario) : null; }
  get scene() { return this.mode === 'lesson' ? this.spec.scene : this.mode === 'installed' ? 'full' : null; }
  get board() { return this.on && this.scene !== 'drive'; }
  get run() { return this.mode === 'lesson' && !!this.spec.run; }
  get work() { return this.mode === 'lesson' && !!this.spec.work; }
  get steps() { return this.mode === 'lesson' ? this.spec.steps : []; }
  get ask() { const s = this.mode === 'lesson' ? this.spec : null; return s?.asks?.find(q => !this.state.answers[q] && s.after[q](this.state)) ?? null; }
  #open(mode, lesson, state) { this.mode = mode; this.lesson = lesson; this.held = null; this.history = []; this.msg = null; this.state = state; this.fade.snap(1); this.show(); this.snap(); }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? (scenario in c ? scenario : this.scenario ?? 'data') : null; this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  installed(slide = false) { this.#open('installed', null, R.complete(false)); if (slide) { this.drive.p.copy(this.ready.p); for (const k of R.LEADS) this.plugs[k].p.copy(this.free(k).p); this.out.forEach(o => o.snap(1)); this.go(this.drive, [[this.ready, .1], [this.seat, 1.5]]); this.out.forEach((o, i) => { o.wait = 1.6 + i * .15; o.target = 0; }); for (const k of R.LEADS) this.go(this.plugs[k], [[this.free(k), 2.4], [this.seat, .8]]); } }
  /** Leads come off, then the bay and everything outside the drive fades away. */
  eject() { for (const k of R.LEADS) this.go(this.plugs[k], [[this.free(k), .7]]); this.fade.wait = .45; this.fade.target = 0; }
  stop() { this.#open(null, null, R.bare()); }
  show() {
    const v = new Set(this.on ? PARTS[this.scene] : []); if (v.has('context_bay') && this.state.bay === 'b25') { v.delete('context_bay'); v.delete('context_bay_screws'); v.add('context_bay_25'); } if (this.on && this.scene === 'bay' && this.state.blocked) v.add('context_blocker');
    for (const [n, o] of this.side.model.byName) if (/^context_/.test(n) && !/_root$|_body|screw_\d/.test(n)) o.visible = v.has(n); this.vis = v; this.side.group.visible = v.size > 0; this.leads.visible = v.has('context_host');
  }
  note(reason, ok) { this.msg = { reason, ok }; }
  see(what) { this.state = R.see(this.state, what); }
  record(action, r) {
    const prev = this.log.findLast(l => l.lesson === this.lesson && l.outcome === 'refused' && !l.corrected_by); if (r.ok && prev && action !== 'answer') prev.corrected_by = action;
    this.log.push({ n: (this.log.at(-1)?.n ?? 0) + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, outcome: r.ok ? 'done' : 'refused', failed_condition: r.ok ? null : r.reason, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state)) }); if (this.log.length > 200) this.log.shift();
  }
  /** Runs one rule. The state changes only when the rule says yes. */
  do_(action, r, miss = null) { this.record(action, r); this.note(r.reason, r.ok); this.held = null; if (r.ok) { this.history.push(this.state); this.state = r.state; this.show(); this.settle(); } else if (miss) this.go(miss[0], miss[1]); else this.settle(); return r; }
  setOn(on) { return this.do_(on ? 'computer_on' : 'computer_off', R.setOn(this.state, on)); }
  setBay(b) { return this.do_('bay', R.setBay(this.state, b)); }
  clearBay() { return this.do_('clear', R.clearBay(this.state)); }
  slideIn() { const r = R.slideIn(this.state), stop = { narrow: 131.6, blocked: 113.7 }[r.reason], hit = stop && { p: V(stop, 0, 0), q: Q(0) }; return this.do_('slide_in', r, stop ? [this.drive, [[this.ready, .4], [hit, .45], [hit, .5], [this.ready, .35], [this.restOut, .3]]] : null); }
  get restOut() { return { p: V(FAR, 0, -2.2), q: Q(0) }; }
  screwIn() { return this.do_('screw', R.screwIn(this.state)); }
  unscrew() { return this.do_('unscrew', R.unscrew(this.state)); }
  pullOut() { return this.do_('pull_out', R.pullOut(this.state)); }
  flipPlug(k) { return this.do_('flip_' + k, R.flipPlug(this.state, k)); }
  plugIn(k) { const r = R.plugIn(this.state, k), hit = { p: V(5.6, 0, 0), q: Q(180) }; return this.do_('plug_' + k, r, r.reason === 'reversed' ? [this.plugs[k], [[hit, .55], [hit, .5], [{ p: V(AWAY, 0, 0), q: Q(180) }, .4]]] : null); }
  unplug(k) { return this.do_('unplug_' + k, R.unplug(this.state, k)); }
  /** One press for the experiments: switches the example off first and says so in the log. */
  toggleLead(k) { return this.state[k] ? this.unplug(k) : this.plugIn(k); }
  answer(q, a) { this.wrong[q] = a; const r = R.answer(this.state, q, a); this.record('answer', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  undo() { const s = this.history.pop(); if (!s) { this.note('nothing_undo', false); return false; } this.state = s; this.held = null; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion -----------------------------------------------------------------
  go(e, frames) { e.queue = frames.map(([k, d]) => ({ p: k.p.clone(), q: k.q.clone(), d })); e.t = 0; e.fp = e.p.clone(); e.fq = e.q.clone(); }
  settle() {
    const d = this.restDrive(), D = this.drive, end = D.queue.at(-1) ?? D; if (end.p.distanceTo(d.p) > .01) this.go(D, this.state.inBay ? [[this.ready, .4], [d, 1.3]] : D.p.x < FAR - 20 ? [[this.ready, 1.2], [d, .35]] : [[d, .35]]);
    for (const k of R.LEADS) { const r = this.restPlug(k), e = this.plugs[k], f = e.queue.at(-1) ?? e; if (f.p.distanceTo(r.p) > .01 || f.q.angleTo(r.q) > 1e-3) this.go(e, [[r, this.state[k] ? .7 : .5]]); }
    this.out.forEach((o, i) => { o.target = i < this.state.screws ? 0 : 1; });
  }
  snap() { const d = this.restDrive(); this.drive.p.copy(d.p); this.drive.q.copy(d.q); for (const k of R.LEADS) { const r = this.restPlug(k); this.plugs[k].p.copy(r.p); this.plugs[k].q.copy(r.q); } for (const e of this.moving_) e.queue = []; this.out.forEach((o, i) => { o.wait = 0; o.snap(i < this.state.screws ? 0 : 1); }); this.fade.wait = 0; this.touched = true; }
  /** Pointer dragging along the one direction the part can go. */
  hold(what) { this.held = what; const e = what === 'drive' ? this.drive : this.plugs[what]; e.queue = []; this.from = e.p.x; this.note(what === 'drive' ? 'held_drive' : 'held_plug', true); }
  drag(dx) { const w = this.held, e = w === 'drive' ? this.drive : this.plugs[w], max = w === 'drive' ? FAR + 25 : AWAY + 14, min = w === 'drive' ? 0 : this.state[w + 'Flip'] ? 5.6 : 0, s = this.state, stop = w !== 'drive' ? min : s.bay === 'b25' ? 131.6 : s.blocked ? 113.7 : s.on ? 60 : 0; e.p.x = Math.min(max, Math.max(stop, this.from + dx)); e.p.y = 0; this.touched = true; }
  get reach() { const w = this.held; return w === 'drive' ? this.drive.p.x < 118 || this.state.bay === 'b25' && this.drive.p.x < 132 : w && this.plugs[w].p.x < 10; }
  get moving() { return this.moving_.some(e => e.queue.length) || this.out.some(o => !o.done) || !this.fade.done; }
  update(dt) {
    let m = this.touched; this.touched = false; for (const f of [...this.out, this.fade]) { if (f.wait > 0) { f.wait -= dt; m = true; } else m = f.step(dt) || m; }
    for (const e of this.moving_) { if (!e.queue.length) continue; m = true; e.t += dt; let k = e.queue[0]; while (k && e.t >= k.d) { e.t -= k.d; e.p.copy(k.p); e.q.copy(k.q); e.fp.copy(k.p); e.fq.copy(k.q); e.queue.shift(); k = e.queue[0]; } if (k) { const s = quintic(e.t / k.d); e.p.lerpVectors(e.fp, k.p, s); e.q.slerpQuaternions(e.fq, k.q, s); } } return !!m;
  }
  finish() { for (const e of this.moving_) if (e.queue.length) { const k = e.queue.at(-1); e.p.copy(k.p); e.q.copy(k.q); e.queue = []; } for (const f of [...this.out, this.fade]) { f.wait = 0; f.snap(f.target); } this.touched = true; }
  apply() {
    const r = this.assembly.rest.get('hdd_root'); r.o.position.copy(this.drive.p).multiplyScalar(.001); r.o.quaternion.copy(this.drive.q);   // the drive root is in metres
    for (const k of R.LEADS) { const n = this.nodes[k], e = this.plugs[k]; n.quaternion.copy(e.q); n.position.copy(V(0, 0, K0)).sub(V(0, 0, K0).applyQuaternion(e.q)).add(e.p).add(this.home[k]); }
    this.nodes.screws.forEach((n, i) => { const o = this.out[i].value; n.position.set(0, 0, (i < 2 ? 1 : -1) * o * 16); n.visible = this.state.inBay || o < .99 || this.mode === 'installed'; }); this.nodes.blocker.position.y = this.stuff.p.y; this.side.group.updateMatrixWorld(true); if (this.leads.visible) this.leads.update(); this.side.fade(this.fade.value);
  }
}
