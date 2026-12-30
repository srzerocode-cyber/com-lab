// Moves the cooler, its fans, the plugs, the mounting parts and the example parts. What is allowed is decided by cooler.js; this class only shows it.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
import { PLACE } from './route.js';
import { HOVER } from './Cables.js';
import * as R from './cooler.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), E = new THREE.Euler(), M = new THREE.Matrix4(), A = new THREE.Matrix4(), I = new THREE.Matrix4(), S = new THREE.Vector3(), KIT = ['mount_bar_a', 'mount_bar_b', 'mount_spacers', 'mount_nuts', 'mount_splitter'];
export const LIFT = 66, AWAY = 72, OPEN = 24, TILT = 4.5, STOP = 12, SIDE = { in: -1, out: 1 };
export const toView = p => V(p[0], p[2], -p[1]);
export class BuildController {
  constructor(side, assembly, cables) {
    Object.assign(this, { side, assembly, cables, mode: null, lesson: null, scenario: null, held: null, history: [], msg: null, wrong: {}, hint: 0, state: R.bare(), vis: new Set(), attempt: null, leaving: false });
    const f = (v = 0, s = .34) => new Follower(v, s); this.lift = f(0, .42); this.tilt = f(0, .3); this.panel = f(160, .35); this.kit = f(0, .36); this.cpu = f(0, .36); this.screw = f(0, .3); this.fan = Object.fromEntries(R.FANS.map(k => [k, { out: f(0, .36), clip: f(0, .24), turn: f(0, .4) }]));
    this.soft = [this.lift, this.tilt, this.panel, this.kit, this.cpu, this.screw, ...Object.values(this.fan).flatMap(o => [o.out, o.clip, o.turn])]; this.log = [];
  }
  get on() { return !!this.mode; }
  get spec() { return this.lesson ? R.specOf(this.lesson, this.scenario) : null; }
  get run() { return this.mode === 'lesson' && !!this.spec.run; }
  get work() { return this.mode === 'lesson' ? this.spec.work ?? null : null; }
  get steps() { return this.spec?.steps ?? []; }
  /** Example board on show. Watching the fans needs only the cooler. */
  get board() { return this.mode === 'installed' || this.mode === 'lesson' && this.lesson !== 'observe'; }
  /** The next open question whose moment has come. */
  get ask() { const s = this.state, p = this.spec; return p?.asks?.find(q => !s.answers[q] && p.after[q](s)) ?? null; }
  #open(mode, lesson, state) { this.mode = mode; this.lesson = lesson; this.held = null; this.attempt = null; this.history = []; this.msg = null; this.hint = 0; this.state = state; this.show(); this.snap(); }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? (scenario in c ? scenario : this.scenario ?? 'lead') : null; this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  installed(slide = false) { this.scenario = null; this.#open('installed', null, R.complete()); if (slide) { this.lift.snap(LIFT * 1.6); this.lift.target = 0; for (const f of R.FANS) this.cables.put(f, 'parked'); this.touched = true; this.settle(); } }
  /** Plugs come off, then the tower rises before the example leaves. */
  eject() { for (const f of R.FANS) this.cables.go(f, 'parked', { flip: this.state.flip[f] }, .3); this.lift.target = LIFT; this.leaving = true; }
  stop() { this.scenario = null; this.leaving = false; this.#open(null, null, R.bare()); }
  /** Parts of the example that are in the picture. */
  show() {
    const v = new Set(), s = this.state; if (this.board) { v.add('context_board'); v.add('context_ram'); if (!s.kit) v.add('context_brackets'); if (s.cpu) v.add('context_cpu'); if (s.paste) v.add('context_paste'); if (this.mode === 'installed' || this.work === 'clearance' || this.scenario === 'height') { v.add('context_side_panel'); v.add('context_case'); } if (this.lesson === 'heat') { v.add('context_case'); if (s.flow === 'blocked') v.add('context_blocker'); } if (this.attempt?.kind === 'cpu') { v.add('context_cpu_am5'); v.delete('context_cpu'); } }
    for (const [n, o] of this.side.model.byName) if (/^context_/.test(n) && !/_root$|_body|context_header/.test(n)) o.visible = v.has(n); this.vis = v; this.side.group.visible = v.size > 0;
  }
  /** Own parts that are not in the picture at the moment. */
  away(id) {
    const s = this.state; if (/^mount_(backplate|paste)$/.test(id)) return true; if (id === 'mount_splitter') return !this.board || !s.splitter; if (/^mount_(bar|spacers|nuts)/.test(id)) return !this.board || !s.kit && this.attempt?.kind !== 'kit'; const f = /^(fan|clip|pwm)_(in|out)/.exec(id); return !!f && (this.work === 'platform' || this.work === 'mount') && !s.on[f[2]];
  }
  note(reason, ok) { this.msg = { reason, ok }; }
  see(what) { this.state = R.mark(this.state, what); }
  record(action, r) {
    const prev = this.log.findLast(l => l.lesson === this.lesson && l.outcome === 'refused' && !l.corrected_by); if (r.ok && prev && action !== 'answer') prev.corrected_by = action;
    this.log.push({ n: (this.log.at(-1)?.n ?? 0) + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, outcome: r.ok ? 'done' : 'refused', failed_condition: r.ok ? null : r.reason, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state)) }); if (this.log.length > 200) this.log.shift();
  }
  /** Runs one rule. The state changes only when the rule says yes. */
  do_(action, r, miss = null) { this.record(action, r); this.note(r.reason, r.ok); this.held = null; if (r.ok) { this.history.push(this.state); this.state = r.state; this.attempt = null; } else miss?.(); this.show(); this.settle(); return r; }
  #try(kind) { this.attempt = { kind, t: 0 }; }
  setCpu(c) { const r = R.setCpu(this.state, c); return this.do_('match_socket', r, () => r.reason === 'cpu_other' && this.#try('cpu')); }
  setKit(k) { const r = R.setKit(this.state, k); return this.do_('match_socket', r, () => r.reason === 'kit_other' && this.#try('kit')); }
  setLimit(l) { return this.do_('check_fit', R.setLimit(this.state, l)); }
  lookAt(k) { return this.do_('check_fit', R.lookAt(this.state, k)); }
  addPaste() { return this.do_('mount_base', R.addPaste(this.state)); }
  setTilt(v) { return this.do_('mount_base', R.setTilt(this.state, v)); }
  seat() { return this.do_('mount_base', R.seat(this.state)); }
  fasten() { return this.do_('mount_base', R.fasten(this.state)); }
  liftOff() { return this.do_('mount_base', R.lift(this.state)); }
  setFan(f) { return this.do_('choose_fan', R.setFan(this.state, f)); }
  attach(f) { return this.do_('attach_fan', R.attach(this.state, f)); }
  clip(f) { return this.do_('attach_fan', R.clip(this.state, f)); }
  unclip(f) { return this.do_('attach_fan', R.unclip(this.state, f)); }
  flip(f) { return this.do_('flip_frame', R.flip(this.state, f)); }
  swapPlug() { return this.do_('connect_pwm', R.swapPlug(this.state)); }
  setLead(l) { return this.do_('choose_lead', R.setLead(this.state, l)); }
  setTarget(t) { return this.do_('choose_header', R.setTarget(this.state, t)); }
  setMode(m) { return this.do_('header_mode', R.setMode(this.state, m)); }
  addSplitter() { return this.do_('connect_pwm', R.addSplitter(this.state)); }
  plug() { return this.do_('connect_pwm', R.plug(this.state)); }
  unplug(f) { return this.do_('connect_pwm', R.unplug(this.state, f)); }
  setStage(k) { return this.do_('trace_heat', R.setStage(this.state, k)); }
  setFlow(k) { return this.do_('compare_airflow', R.setFlow(this.state, k)); }
  check() { const r = R.check(this.state); this.record('check', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  answer(q, a) { this.wrong[q] = a; const r = R.answer(this.state, q, a); this.record('answer', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  /** One hint at a time; asking again gives the next one. */
  nextHint() { this.hint = Math.min(R.HINTS, this.hint + 1); this.record('hint', { ok: true, reason: 'hint', state: this.state }); return this.hint; }
  undo() { const s = this.history.pop(); if (!s) { this.note('nothing_undo', false); return false; } this.state = s; this.held = null; this.attempt = null; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion ----------------------------------------------------------------------------------------
  /** Where the lead of one fan rests now. A plug only goes in once its fan sits on the fins. */
  #leads(time = .45) { const s = this.state; for (const f of R.FANS) { const o = this.fan[f], still = s.on[f] && o.out.value < .01 && !o.out.target && o.turn.value === +s.flip[f], flip = s.flip[f], pick = (this.work === 'connect' || this.work === 'review') && s.lead === f && s.clip[f] && (s.target !== 'splitter' || s.splitter); if (this.held === 'plug' && s.lead === f) continue; if (!this.board) this.cables.go(f, 'free', { flip }, time); else if (still && s.seated && s.plug[f]) this.cables.go(f, s.plug[f], { flip }, time); else if (still && s.seated && pick) this.cables.go(f, s.target, { flip, d: HOVER }, time); else this.cables.go(f, 'parked', { flip }, time); } }
  /** A fan has to stand off before its frame can turn, and the clips close last. */
  #order() { const s = this.state; for (const f of R.FANS) { const o = this.fan[f], want = +s.flip[f]; if (o.turn.value !== want || o.turn.target !== want) { o.out.target = 1; o.clip.target = 1; if (o.out.value > .96) o.turn.target = want; } else if (this.held !== 'fan' || s.fan !== f) { o.out.target = s.on[f] ? 0 : 1; o.clip.target = s.clip[f] && o.out.value < .02 ? 0 : 1; } } this.#leads(); }
  settle() { const s = this.state; if (this.held !== 'tower') this.lift.target = !this.board || s.seated ? 0 : LIFT; this.tilt.target = +s.tilt; this.panel.target = s.limit; this.kit.target = s.kit ? 0 : 1; this.cpu.target = s.cpu ? 0 : 1; this.screw.target = s.screws || !this.board ? 0 : 1; this.#order(); this.touched = true; }
  snap() { const s = this.state; for (const f of R.FANS) { const o = this.fan[f]; o.turn.snap(+s.flip[f]); o.out.snap(s.on[f] || !this.on ? 0 : 1); o.clip.snap(s.clip[f] || !this.on ? 0 : 1); } if (this.on) this.settle(); else { for (const f of R.FANS) this.cables.go(f, 'free'); this.lift.target = this.tilt.target = this.screw.target = 0; } for (const f of this.soft) f.snap(f.target); if (this.on) this.#leads(); this.cables.finish(); this.touched = true; }
  hold(what) { this.held = what; this.from = what === 'tower' ? this.lift.value : what === 'fan' ? this.fan[this.state.fan].out.value * AWAY : HOVER; this.at = this.from; this.note('held_' + what, true); }
  /** Pointer dragging along the one direction the part can go. A part that may not go in stops in front of its place. */
  drag(d) {
    const s = this.state; if (this.held === 'tower') { const ok = R.seat(s).ok; this.at = Math.min(LIFT + 12, Math.max(ok ? 0 : STOP, this.from + d)); this.lift.snap(this.at); } else if (this.held === 'fan') { this.at = Math.min(AWAY, Math.max(0, this.from + d)); this.fan[s.fan].out.snap(this.at / AWAY); } else { const ok = R.plug(s).ok; this.at = Math.min(HOVER + 8, Math.max(ok ? 0 : STOP, this.from + d)); this.cables.put(s.lead, s.target, { flip: s.flip[s.lead], d: Math.round(this.at * 2) / 2 }); } this.touched = true;
  }
  get reach() { return !!this.held && this.at < STOP + 6; }
  get moving() { return this.soft.some(o => !o.done) || this.cables.moving || !!this.attempt; }
  update(dt) {
    let m = this.touched; this.touched = false; for (const f of this.soft) m = f.step(dt) || m; if (m && !this.held && !this.leaving && this.on) this.#order();
    if (this.attempt) { m = true; this.attempt.t += dt; if (this.attempt.t > 1.7) { this.attempt = null; this.show(); this.changed = true; } } return !!m;
  }
  finish() { this.attempt = null; this.show(); if (!this.leaving && this.on) { const s = this.state; for (const f of R.FANS) { this.fan[f].turn.snap(+s.flip[f]); this.fan[f].out.snap(s.on[f] ? 0 : 1); this.fan[f].clip.snap(s.clip[f] ? 0 : 1); } this.settle(); } for (const f of this.soft) f.snap(f.target); if (this.on && !this.leaving) this.#leads(); this.cables.finish(); this.touched = true; }
  apply() {
    const a = this.assembly, root = a.rest.get('presentation_root'), th = -this.tilt.value * TILT * Math.PI / 180, up = this.lift.value; root.o.position.set(17 * (1 - Math.cos(th)), up - 17 * Math.sin(th), 0); root.o.quaternion.setFromEuler(E.set(0, 0, th)); root.o.updateMatrix(); I.copy(root.o.matrix).invert();
    // The mounting parts belong to the board, so they stay down while the tower moves.
    const bad = this.attempt?.kind === 'kit' ? 14 + 56 * (1 - Math.sin(Math.PI * Math.min(1, this.attempt.t / 1.7))) : 0; for (const k of KIT) { const r = a.rest.get(k), n = a.node(k + '__pivot'); if (!n) continue; A.compose(r.p, r.q, S.set(1, 1, 1)); M.copy(A).invert().multiply(I); const lift = k === 'mount_splitter' ? 0 : bad || this.kit.value * 60; if (bad && k !== 'mount_splitter') M.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); M.multiply(new THREE.Matrix4().makeTranslation(0, lift, 0)).multiply(A); M.decompose(n.position, n.quaternion, n.scale); }
    a.offset('bridge_screws__pivot', 0, this.screw.value * 5, 0);
    for (const f of R.FANS) { const o = this.fan[f], sg = SIDE[f], ang = Math.PI * o.turn.value, k = o.clip.value * OPEN; a.offset(`fan_${f}__pivot`, 0, 0, -sg * AWAY * o.out.value); a.rotate(`fan_${f}_frame__pivot`, E.set(0, 0, 0)); a.node(`fan_${f}_frame__pivot`).rotation.set(0, 0, -ang); this.cables.turn(f, ang); a.offset(`clip_${f}_l__pivot`, -k, 0, 0); a.offset(`clip_${f}_r__pivot`, k, 0, 0); }
    const n = this.side.model.byName; n.get('context_side_panel').position.y = this.panel.value; const cpu = n.get('context_cpu'); if (cpu) cpu.position.y = this.cpu.value * 60; const other = n.get('context_cpu_am5'); if (other && this.attempt?.kind === 'cpu') other.position.y = 9 + 55 * (1 - Math.sin(Math.PI * Math.min(1, this.attempt.t / 1.7)));
  }
  /** Back to the plain product: every teaching offset removed. */
  clear() { const a = this.assembly; for (const n of [...KIT, 'bridge_screws', ...R.FANS.flatMap(f => [`fan_${f}`, `fan_${f}_frame`, `clip_${f}_l`, `clip_${f}_r`])]) { const r = a.rest.get(n + '__pivot'); if (r) { r.o.position.copy(r.p); r.o.quaternion.copy(r.q); r.o.scale.copy(r.s); } } const p = a.rest.get('presentation_root'); p.o.quaternion.copy(p.q); for (const f of R.FANS) this.cables.turn(f, 0); }
  /** Seat of a plug: a point and the direction the plug comes from, in the view. */
  target(id = this.state.target, f = this.state.lead) { if (id === 'splitter') { const o = PLACE.outlet[f]; return { at: toView([o[0], o[1] + 8, o[2]]), dir: V(0, 0, -1) }; } const h = id === 'cpu_fan1' ? PLACE.header : PLACE.sys; return { at: toView([h[0], h[1], h[2] + 8]), dir: V(0, 1, 0) }; }
}
export { quintic };
