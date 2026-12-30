// Moves the card, the plugs, the bracket screws and the case parts. What is allowed is decided by gpu.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import { Leads } from './Leads.js';
import * as R from './gpu.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), ZERO = V(0, 0, 0);
const HOST = ['context_host', 'context_slot_latch', 'context_case', 'context_tray', 'context_screws'];
export const UP = 124, HOVER = 92, BESIDE = 150, AWAY = 64, OFF = 58, HALF = 4.2;

export class BuildController {
  constructor(side, assembly, layout) {
    Object.assign(this, { side, assembly, mode: null, lesson: null, held: null, history: [], msg: null, wrong: {}, hint: 0, state: R.bare(), vis: new Set() }); const n = k => side.model.byName.get(k), P = layout.power16, y = Object.fromEntries([1, 2, 3].map(i => ['dp_' + i, layout.ports.dp[i - 1]]));
    this.nodes = { gpu: n('context_power_plug'), cpu: n('context_cpu_plug'), dp: n('context_dp_plug'), hdmi: n('context_hdmi_plug'), latch: n('context_slot_latch'), front: n('context_front'), radiator: n('context_radiator'), side: n('context_side'), screws: [1, 2].map(i => n('context_screw_' + i)) };
    this.home = { power: V((P.x[0] + P.x[1]) / 2, P.y[1], 0), ...Object.fromEntries(Object.entries(y).map(([k, v]) => [k, V(-1.3, v, 0)])), hdmi_1: V(-1.3, layout.ports.hdmi, 0), board: side.model.byName.get('anchor_host_hdmi').position.clone().add(V(-1, 2.75, 0)) };
    const e = () => ({ p: V(0, 0, 0), queue: [] }); this.card = e(); this.power = e(); this.video = e(); this.moving_ = [this.card, this.power, this.video]; this.out = [0, 1].map(() => new Follower(1, .28)); this.front = new Follower(320, .35); this.panel = new Follower(172, .3); this.latch = new Follower(0, .2); this.fade = new Follower(1, .3); this.soft = [...this.out, this.front, this.panel, this.latch, this.fade];
    this.leads = new Leads(this.nodes, side); this.log = [];
  }
  // ---- poses, as offsets from the fitted place -----------------------------------------------------
  get inCase() { return this.lesson === 'fit' ? R.fit(this.state).length : this.state.seated; }
  restCard() { if (!this.on || this.scene === 'card' || this.inCase) return ZERO; return this.lesson === 'fit' ? V(0, 0, BESIDE) : V(0, this.hover, 0); }
  /** Height the card waits at: above the front wall when that is shown. */
  get hover() { return this.fits ? UP : HOVER; }
  restPower() { return V(0, this.lesson === 'fit' ? 0 : [AWAY, HALF, 0][this.state.plug], 0); }
  restVideo() { return V(this.state.cable ? 0 : -OFF, 0, 0); }
  // ---- session ----------------------------------------------------------------
  get on() { return !!this.mode; }
  get spec() { return this.lesson ? R.specOf(this.lesson, this.scenario) : null; }
  get scene() { return this.mode === 'lesson' ? this.spec.scene : this.mode === 'installed' ? 'desk' : null; }
  get board() { return this.on && this.scene !== 'card'; }
  get run() { return this.mode === 'lesson' && !!this.spec.run; }
  get work() { return this.mode === 'lesson' ? this.spec.work ?? null : null; }
  get steps() { return this.mode === 'lesson' ? this.spec.steps : []; }
  get fits() { return this.lesson === 'fit' || this.scenario === 'long' && this.lesson === 'trouble'; }
  get ask() { const s = this.mode === 'lesson' ? this.spec : null; return s?.asks?.find(q => !this.state.answers[q] && s.after[q](this.state)) ?? null; }
  #open(mode, lesson, state) { this.mode = mode; this.lesson = lesson; this.held = null; this.history = []; this.msg = null; this.hint = 0; this.state = state; this.fade.snap(1); this.show(); this.snap(); }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? (scenario in c ? scenario : this.scenario ?? 'long') : null; this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  installed(slide = false) { this.scenario = null; this.#open('installed', null, R.complete(true)); if (slide) { this.card.p.set(0, UP, 0); this.power.p.set(0, AWAY, 0); this.video.p.set(-OFF, 0, 0); this.out.forEach(o => o.snap(1)); this.go(this.card, [[V(0, UP, 0), .1], [ZERO, 1.5]]); this.out.forEach((o, i) => { o.wait = 1.6 + i * .2; o.target = 0; }); this.go(this.power, [[V(0, AWAY, 0), 2.2], [ZERO, .9]]); this.go(this.video, [[V(-OFF, 0, 0), 2.6], [ZERO, .8]]); } }
  /** Leads come off, then everything outside the card fades away. */
  eject() { this.state = { ...this.state, on: false }; this.go(this.power, [[V(0, AWAY, 0), .7]]); this.go(this.video, [[V(-OFF, 0, 0), .7]]); this.fade.wait = .45; this.fade.target = 0; }
  stop() { this.scenario = null; this.#open(null, null, R.bare()); }
  show() {
    const v = new Set(), s = this.state; if (this.board) { HOST.forEach(q => v.add(q)); if (this.inCase || this.lesson === 'fit') v.add(s.lead === 'cpu' ? 'context_cpu_plug' : 'context_power_plug'); if (s.blocked) v.add('context_blocker'); if (this.fits) { v.add('context_front'); if (s.rad) v.add('context_radiator'); if (this.inCase) v.add('context_side'); } if (this.scene === 'desk') ['context_monitor', 'context_screen', R.kind(s.cable ?? s.port) === 'dp' ? 'context_dp_plug' : 'context_hdmi_plug'].forEach(q => v.add(q)); }
    for (const [n, o] of this.side.model.byName) if (/^context_/.test(n) && !/_root$|_body|screw_\d/.test(n)) o.visible = v.has(n); this.vis = v; this.side.group.visible = v.size > 0;
  }
  note(reason, ok) { this.msg = { reason, ok }; }
  see(what) { this.state = R.mark(this.state, what); }
  record(action, r) {
    const prev = this.log.findLast(l => l.lesson === this.lesson && l.outcome === 'refused' && !l.corrected_by); if (r.ok && prev && action !== 'answer') prev.corrected_by = action;
    this.log.push({ n: (this.log.at(-1)?.n ?? 0) + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, outcome: r.ok ? 'done' : 'refused', failed_condition: r.ok ? null : r.reason, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state)) }); if (this.log.length > 200) this.log.shift();
  }
  /** Runs one rule. The state changes only when the rule says yes. */
  do_(action, r, miss = null) { this.record(action, r); this.note(r.reason, r.ok); this.held = null; if (r.ok) { this.history.push(this.state); this.state = r.state; this.show(); this.settle(); } else if (miss) this.go(miss[0], miss[1]); else this.settle(); return r; }
  setOn(on) { return this.do_(on ? 'start' : 'switch_off', R.setOn(this.state, on)); }
  setLen(l) { return this.do_('check_fit', R.setLen(this.state, l)); }
  setRad(v) { return this.do_('check_fit', R.setRad(this.state, v)); }
  setPanel(v) { return this.do_('check_fit', R.setPanel(this.state, v)); }
  setSlot(k) { return this.do_('choose_slot', R.setSlot(this.state, k)); }
  seat() { const r = R.seat(this.state), Z = -19.85, up = V(0, this.hover, 0), b = V(0, this.hover, Z), hit = V(0, 8.6, Z); return this.do_('seat_card', r, r.reason === 'short_slot' ? [this.card, [[b, .5], [hit, .8], [hit, .55], [b, .6], [up, .4]]] : r.reason === 'too_long' ? [this.card, [[V(0, 96, 0), .5], [V(0, 96, 0), .4], [up, .4]]] : null); }
  screw() { return this.do_('secure_bracket', R.screw(this.state)); }
  unscrew() { return this.do_('unscrew', R.unscrew(this.state)); }
  takeOut() { return this.do_('take_out', R.takeOut(this.state)); }
  setLead(k) { return this.do_('choose_lead', R.setLead(this.state, k)); }
  clearRoute() { return this.do_('clear_route', R.clearRoute(this.state)); }
  pushPlug() { const r = R.pushPlug(this.state), away = V(0, AWAY, 0), hit = { wrong_lead: 8.3, route_blocked: 50.5 }[r.reason]; return this.do_('connect_power', r, hit ? [this.power, [[V(0, hit, 0), .7], [V(0, hit, 0), .5], [away, .5]]] : null); }
  pullPlug() { return this.do_('pull_power', R.pullPlug(this.state)); }
  setPort(k) { return this.do_('choose_output', R.setPort(this.state, k)); }
  plugCable() { return this.do_('connect_display', R.plugCable(this.state)); }
  pullCable() { return this.do_('pull_display', R.pullCable(this.state)); }
  setInput(k) { return this.do_('monitor_input', R.setInput(this.state, k)); }
  setHost(g) { return this.do_('compare_profiles', R.setHost(this.state, g)); }
  setProfile(p) { return this.do_('compare_profiles', R.setProfile(this.state, p)); }
  answer(q, a) { this.wrong[q] = a; const r = R.answer(this.state, q, a); this.record('answer', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  /** One hint at a time; asking again gives the next one. */
  nextHint() { this.hint = Math.min(R.HINTS, this.hint + 1); this.record('hint', { ok: true, reason: 'hint', state: this.state }); return this.hint; }
  undo() { const s = this.history.pop(); if (!s) { this.note('nothing_undo', false); return false; } this.state = s; this.held = null; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion -----------------------------------------------------------------
  go(e, frames) { e.queue = frames.map(([p, d]) => ({ p: p.clone(), d })); e.t = 0; e.fp = e.p.clone(); }
  settle() {
    const d = this.restCard(), C = this.card, end = C.queue.at(-1) ?? C, over = BESIDE;
    if (end.p.distanceTo(d) > .01) this.go(C, this.lesson === 'fit' ? (this.inCase ? [[V(0, UP, over), .7], [V(0, UP, 0), .7], [d, .9]] : [[V(0, UP, 0), .8], [V(0, UP, over), .7], [d, .7]]) : [[d, d.y ? 1.1 : 1.3]]);
    for (const [e, r] of [[this.power, this.restPower()], [this.video, this.restVideo()]]) { const f = e.queue.at(-1) ?? e; if (f.p.distanceTo(r) > .01) this.go(e, [[r, .7]]); }
    this.out.forEach((o, i) => { o.target = i < this.state.screws ? 0 : 1; }); this.front.target = this.state.len; this.panel.target = R.EXAMPLE.panels[this.state.panel]; this.latch.target = this.state.seated ? 0 : 1;
  }
  snap() { this.settle(); for (const [e, r] of [[this.card, this.restCard()], [this.power, this.restPower()], [this.video, this.restVideo()]]) { e.p.copy(r); e.queue = []; } for (const f of this.soft) { f.wait = 0; f.snap(f.target); } this.touched = true; }
  /** Pointer dragging along the one direction the part can go: down into the slot or the connector. */
  hold(what) { this.held = what; const e = this[what]; e.queue = []; this.from = e.p.y; this.note(what === 'card' ? 'held_card' : 'held_plug', true); }
  drag(d) { const w = this.held, s = this.state, stop = w === 'card' ? (s.slot === 'e1' || s.on ? 26 : R.fit(s).length ? 0 : 96) : s.lead === 'cpu' ? 8.3 : s.blocked ? 50.5 : 0; this[w].p.y = Math.min((w === 'card' ? this.hover : AWAY) + 20, Math.max(stop, this.from + d)); this.touched = true; }
  get reach() { const w = this.held, s = this.state; return w === 'card' ? this.card.p.y < (s.slot === 'e1' || s.on ? 40 : R.fit(s).length ? 14 : 100) : w && this.power.p.y < (s.lead === 'cpu' ? 12 : s.blocked ? 54 : 8); }
  get moving() { return this.moving_.some(e => e.queue.length) || this.soft.some(o => !o.done); }
  update(dt) {
    let m = this.touched; this.touched = false; for (const f of this.soft) { if (f.wait > 0) { f.wait -= dt; m = true; } else m = f.step(dt) || m; }
    for (const e of this.moving_) { if (!e.queue.length) continue; m = true; e.t += dt; let k = e.queue[0]; while (k && e.t >= k.d) { e.t -= k.d; e.p.copy(k.p); e.fp.copy(k.p); e.queue.shift(); k = e.queue[0]; } if (k) e.p.lerpVectors(e.fp, k.p, quintic(e.t / k.d)); } return !!m;
  }
  finish() { for (const e of this.moving_) if (e.queue.length) { e.p.copy(e.queue.at(-1).p); e.queue = []; } for (const f of this.soft) { f.wait = 0; f.snap(f.target); } this.touched = true; }
  apply() {
    const r = this.assembly.rest.get('gpu_card_root'), s = this.state, N = this.nodes; r.o.position.copy(this.card.p).multiplyScalar(.001);   // the card root is in metres
    for (const k of ['gpu', 'cpu']) N[k].position.copy(this.home.power).add(this.power.p).add(this.card.p); const port = s.cable ?? s.port, k = R.kind(port); N[k].quaternion.setFromAxisAngle(V(1, 0, 0), port === 'board' ? Math.PI / 2 : 0); N[k].position.copy(this.home[port]).add(this.video.p);
    N.screws.forEach((n, i) => { const o = this.out[i].value; n.position.y = 105.32 + o * 16; n.visible = o < .99 || this.lesson === 'seat' && s.seated; }); N.front.position.x = N.radiator.position.x = this.front.value + 25; N.side.position.y = this.panel.value; N.latch.rotation.z = -this.latch.value * .24;
    this.side.group.updateMatrixWorld(true); this.leads.update(this.vis.has('context_power_plug') ? 'gpu' : this.vis.has('context_cpu_plug') ? 'cpu' : null, this.vis.has('context_monitor') ? { kind: k } : null); this.side.fade(this.fade.value);
  }
}
