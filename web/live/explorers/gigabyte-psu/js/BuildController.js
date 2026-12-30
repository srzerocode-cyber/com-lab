// Moves the supply, its leads, the case screws and the example parts. What is allowed is decided by psu.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import { CASE } from './route.js';
import { HOVER } from './Cables.js';
import * as R from './psu.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), ZERO = V(0, 0, 0), HOST = ['context_board', 'context_case', 'context_grommets', 'context_pads', 'context_filter', 'context_drive', 'context_drive_cage'], Q = new THREE.Quaternion(), AXIS = V(0, 0, 1);
/** Where the supply waits beside the case, and in front of its place. */
export const BESIDE = V(205, 0, -34), FRONT = V(0, 0, -34), STOP = 16;
export const toView = p => V(p[0], p[2], -p[1]);
export class BuildController {
  constructor(side, assembly, cables) {
    Object.assign(this, { side, assembly, cables, mode: null, lesson: null, scenario: null, held: null, history: [], msg: null, wrong: {}, hint: 0, state: R.bare(), vis: new Set(), bounce: null }); const n = k => side.model.byName.get(k); this.nodes = { screws: [1, 2, 3, 4].map(i => n('context_screw_' + i)) }; this.rest = this.nodes.screws.map(o => o.position.clone());
    this.psu = { p: V(0, 0, 0), queue: [] }; this.flip = new Follower(0, .3); this.out = [0, 1, 2, 3].map(() => new Follower(1, .28)); this.fade = new Follower(1, .3); this.soft = [this.flip, ...this.out, this.fade]; this.log = [];
  }
  get on() { return !!this.mode; }
  get spec() { return this.lesson ? R.specOf(this.lesson, this.scenario) : null; }
  get scene() { return this.mode === 'lesson' ? this.spec.scene : this.mode === 'installed' ? 'case' : null; }
  get board() { return this.scene === 'case'; }
  get run() { return this.mode === 'lesson' && !!this.spec.run; }
  get work() { return this.mode === 'lesson' ? this.spec.work ?? null : null; }
  get steps() { return this.mode === 'lesson' ? this.spec.steps : []; }
  get ask() { const s = this.mode === 'lesson' ? this.spec : null; return s?.asks?.find(q => !this.state.answers[q] && s.after[q](this.state)) ?? null; }
  get lead() { return R.LEADS[this.state.lead]; }
  #open(mode, lesson, state) { this.mode = mode; this.lesson = lesson; this.held = null; this.bounce = null; this.history = []; this.msg = null; this.hint = 0; this.state = state; this.fade.snap(1); this.show(); this.snap(); }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? (scenario in c ? scenario : this.scenario ?? 'cpu') : null; this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  /** The supply fitted in the example case. With `slide` it comes in through the open side first. */
  installed(slide = false) { this.scenario = null; this.#open('installed', null, R.complete()); if (slide) { this.psu.p.copy(BESIDE); this.out.forEach(o => o.snap(1)); this.go([[BESIDE, .1], [FRONT, 1.1], [ZERO, .8]]); this.out.forEach((o, i) => { o.wait = 2 + i * .15; o.target = 0; }); this.arrive = true; for (const id of Object.keys(this.cables.leads)) this.cables.put(id, 'product'); } }
  /** Plugs come off, the leads fold up and the example fades away. */
  eject() { for (const id of Object.keys(this.cables.leads)) this.cables.go(id, 'product', {}, .32); this.cables.setSplit('h02', false); this.fade.target = 0; this.flip.target = 0; this.leaving = true; }
  stop() { this.scenario = null; this.leaving = false; this.#open(null, null, R.bare()); }
  show() {
    const v = new Set(), s = this.state; if (this.board) { HOST.forEach(q => v.add(q)); if (s.data) v.add('context_sata_data'); if (!s.vent) v.add('context_blocker'); if (s.card === 'example') v.add('context_card'); v.add('context_screws'); if (s.inside) v.add('context_shroud'); }
    for (const [n, o] of this.side.model.byName) if (/^context_/.test(n) && !/_root$|_body|screw_\d/.test(n)) o.visible = v.has(n); this.vis = v; this.side.group.visible = v.size > 0;
  }
  note(reason, ok) { this.msg = { reason, ok }; }
  see(what) { this.state = R.mark(this.state, what); }
  record(action, r) {
    const prev = this.log.findLast(l => l.lesson === this.lesson && l.outcome === 'refused' && !l.corrected_by); if (r.ok && prev && action !== 'answer') prev.corrected_by = action;
    this.log.push({ n: (this.log.at(-1)?.n ?? 0) + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, outcome: r.ok ? 'done' : 'refused', failed_condition: r.ok ? null : r.reason, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state)) }); if (this.log.length > 200) this.log.shift();
  }
  /** Runs one rule. The state changes only when the rule says yes. */
  do_(action, r, miss = null) { this.record(action, r); this.note(r.reason, r.ok); this.held = null; if (r.ok) { this.history.push(this.state); this.state = r.state; this.show(); this.settle(); } else { this.settle(); miss?.(); } return r; }
  setSide(v) { return this.do_('fit_psu', R.setSide(this.state, v)); }
  clearVent() { return this.do_('clear_vent', R.clearVent(this.state)); }
  insert() { const near = V(118, 0, -34); return this.do_('fit_psu', R.insert(this.state), () => this.go([[near, .7], [near, .35], [BESIDE, .6]])); }
  screw() { return this.do_('secure_psu', R.screw(this.state)); }
  takeOut() { return this.do_('take_out', R.takeOut(this.state)); }
  setLead(l) { return this.do_('choose_lead', R.setLead(this.state, l)); }
  setTarget(t) { return this.do_('choose_target', R.setTarget(this.state, t)); }
  toggleSplit(h) { return this.do_('split_plug', R.toggleSplit(this.state, h)); }
  plug() { const s = this.state, a = { atx_pwr1: 'seat_atx', cpu_pwr1: 'match_eps', gpu_8pin: 'match_pcie', drive_power: 'connect_sata' }[s.target]; return this.do_(a, R.plug(s), () => { if (s.inside && !s.on[this.lead.harness] && this.cables.reaches(this.lead.harness, s.target, HOVER) && this.cables.reaches(this.lead.harness, s.target, STOP)) this.bounce = { id: this.lead.harness, target: s.target, t: 0 }; }); }
  unplug() { return this.do_('unplug', R.unplug(this.state)); }
  setData(v) { return this.do_('connect_data', R.setData(this.state, v)); }
  setRoute(v) { return this.do_('route_harness', R.setRoute(this.state, v)); }
  stow() { return this.do_('route_harness', R.stow(this.state)); }
  setCard(c) { return this.do_('choose_card', R.setCard(this.state, c)); }
  trace(h) { return this.do_('route_harness', R.trace(this.state, h)); }
  check() { const r = R.check(this.state); this.record('check', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  setLoad(k, w) { return this.do_('efficiency_demo', R.setLoad(this.state, k, w)); }
  setEfficiency(e) { return this.do_('efficiency_demo', R.setEfficiency(this.state, e)); }
  useExample() { return this.do_('efficiency_demo', R.useExample(this.state)); }
  forget() { return this.do_('efficiency_demo', R.forget(this.state)); }
  answer(q, a) { this.wrong[q] = a; const r = R.answer(this.state, q, a); this.record('answer', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  /** One hint at a time; asking again gives the next one. */
  nextHint() { this.hint = Math.min(R.HINTS, this.hint + 1); this.record('hint', { ok: true, reason: 'hint', state: this.state }); return this.hint; }
  undo() { const s = this.history.pop(); if (!s) { this.note('nothing_undo', false); return false; } this.state = s; this.held = null; this.bounce = null; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion ----------------------------------------------------------------------------------------
  go(frames) { const e = this.psu; e.queue = frames.map(([p, d]) => ({ p: p.clone(), d })); e.t = 0; e.fp = e.p.clone(); }
  restPsu() { return this.board && !this.state.inside ? BESIDE : ZERO; }
  /** The resting place of every lead for the present state. */
  leads(time = .4) {
    const c = this.cables, s = this.state, act = this.lead.harness; if (!this.board || !s.inside) { for (const id of Object.keys(c.leads)) c.go(id, 'product', {}, time); for (const h of ['h01', 'h02', 'h03']) c.setSplit(h, this.on && s.split[h]); return; }
    for (const h of ['h01', 'h02', 'h03', 'h05']) { const at = s.on[h], pick = this.work === 'plug' && act === h; if (at) c.go(h, 'installed', { target: at, d: 0 }, time); else if (pick && c.reaches(h, s.target, HOVER) && c.reaches(h, s.target, STOP)) c.go(h, 'installed', { target: s.target, d: HOVER }, time); else if (h === 'h05') c.go(h, 'installed', { target: 'drive_power', d: 34 }, time); else c.go(h, 'installed', { target: null }, time); c.setSplit(h, !!s.split[h], h === 'h02'); }
    c.go('h04', 'installed', s.stowed ? { target: null } : { target: 'gpu_8pin', d: 45 }, time); c.go('h06', 'installed', { target: null }, time);
  }
  settle() {
    const d = this.restPsu(), e = this.psu, end = e.queue.at(-1) ?? e; if (end.p.distanceTo(d) > .01) this.go(d === ZERO ? [[FRONT, 1.2], [ZERO, .8]] : [[FRONT, .7], [BESIDE, 1.1]]); this.arrive = this.board && this.state.inside && e.queue.length > 0; if (!this.arrive) this.leads();
    this.flip.target = this.board && (this.state.inside || this.state.side === 'vent') ? 1 : 0; this.out.forEach((o, i) => { o.target = i < this.state.screws ? 0 : 1; });
  }
  snap() { this.settle(); this.psu.p.copy(this.restPsu()); this.psu.queue = []; this.arrive = false; this.leads(); this.cables.finish(); for (const f of this.soft) { f.wait = 0; f.snap(f.target); } this.touched = true; }
  hold(what) { this.held = what; this.psu.queue = []; this.from = what === 'psu' ? this.psu.p.x : HOVER; this.at = this.from; this.note(what === 'psu' ? 'held_psu' : 'held_plug', true); }
  /** Pointer dragging along the one direction the part can go. A plug that does not match stops in front of the opening. */
  drag(d) { const s = this.state; if (this.held === 'psu') { this.at = Math.min(BESIDE.x + 20, Math.max(s.vent && s.side === 'vent' ? 0 : 118, this.from + d)); this.psu.p.set(this.at, 0, -34); } else { const ok = R.plug(s).ok; this.at = Math.min(45, Math.max(ok ? 0 : STOP, this.from + d)); this.cables.put(this.lead.harness, 'installed', { target: s.target, d: Math.round(this.at * 2) / 2 }); } this.touched = true; }
  get reach() { return this.held === 'psu' ? this.at < 128 : this.held && this.at < STOP + 3; }
  get moving() { return this.psu.queue.length > 0 || this.soft.some(o => !o.done) || this.cables.moving || !!this.bounce; }
  update(dt) {
    let m = this.touched; this.touched = false; for (const f of this.soft) { if (f.wait > 0) { f.wait -= dt; m = true; } else m = f.step(dt) || m; }
    const e = this.psu; if (e.queue.length) { m = true; e.t += dt; let k = e.queue[0]; while (k && e.t >= k.d) { e.t -= k.d; e.p.copy(k.p); e.fp.copy(k.p); e.queue.shift(); k = e.queue[0]; } if (k) e.p.lerpVectors(e.fp, k.p, quintic(e.t / k.d)); if (!e.queue.length && this.arrive) { this.arrive = false; this.leads(.5); } }
    const b = this.bounce; if (b) { m = true; const was = b.t; b.t += dt; if (!was) this.cables.go(b.id, 'installed', { target: b.target, d: STOP }, .14); else if (b.t > .75) { this.bounce = null; this.leads(.2); } } return !!m;
  }
  finish() { const e = this.psu; if (e.queue.length) { e.p.copy(e.queue.at(-1).p); e.queue = []; } this.arrive = false; this.bounce = null; if (!this.leaving) this.leads(); this.cables.finish(); for (const f of this.soft) { f.wait = 0; f.snap(f.target); } this.touched = true; }
  apply() {
    const r = this.assembly.rest.get('psu_root'), k = this.flip.value; r.o.position.copy(this.psu.p).setY(Math.sin(Math.PI * Math.min(1, Math.max(0, k))) * 46).multiplyScalar(.001); r.o.quaternion.copy(r.q).premultiply(Q.setFromAxisAngle(AXIS, Math.PI * k));
    this.nodes.screws.forEach((n, i) => { const o = this.out[i].value; n.position.copy(this.rest[i]); n.position.z += o * 30; n.visible = o < .99 || this.state.inside; }); this.side.fade(this.fade.value);
  }
  /** Point and direction of a target in the view. */
  target(id = this.state.target) { const t = CASE.targets[id]; return { at: toView(t.back), dir: toView(t.m) }; }
}
