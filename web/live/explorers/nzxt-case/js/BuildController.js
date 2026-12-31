// Moves the example board, parts, cables and roof cooling. What is allowed is decided by case.js; this class only shows it. The chassis never moves.
import * as THREE from 'three';
import { Follower } from './motion.js';
import * as R from './case.js';
const Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), T = 1.7;
/** Way out of each example part, in view millimetres (x, up, towards the front). Zero is the seat. */
export const WAY = { board: [-250, 0, 0], gpu: [-330, 0, 0], cooler: [-270, 0, 0], psu: [330, 0, 0], r360: [-330, 0, 0], f140: [-330, 0, 0] };
const GROUP = { matx: ['context_board', 'context_cpu', 'context_ram'], atx: ['context_board_atx'], itx: ['context_board_itx'], back: ['context_board_back'] }, ROOFS = { r360: s => ['context_radiator_' + s.rad, 'context_rad_fans', 'context_pump'], f140: () => ['context_fans_140'] };
const ROUTE = { atx: 'context_cable_atx', cpu: 'context_cable_cpu', gpu: 'context_cable_gpu', sata_power: 'context_cable_sata_power', sata_data: 'context_cable_sata_data', f_panel: 'context_route_f_panel', usb_a: 'context_route_usb_a', audio: 'context_route_audio' }, OWN = { f_panel: 'lead_f_panel', usb_a: 'lead_usb_a', audio: 'lead_audio' };
/** Animation contract name for each command. */
export const CONTRACT = { place: 'mount_board', lift: 'mount_board', setPost: 'mount_board', turn: 'mount_board', setBoard: 'mount_board', fitIn: 'fit_gpu', takeOut: 'fit_gpu', openSlots: 'fit_gpu', lay: 'route_bundle', unlay: 'route_bundle', tie: 'route_bundle', closePanel: 'close_panel', openPanel: 'remove_panel', connect: 'spin_fans', disconnect: 'spin_fans', setPower: 'spin_fans', setBlock: 'trace_airflow', mountRoof: 'compare_radiator', clearRoof: 'compare_radiator' };
const TRY = { place: ['board', ['back_no', 'turned_no', 'post_stray', 'post_missing']], fitIn: ['part', ['over_gpu', 'over_cooler', 'over_psu', 'slots_first']], closePanel: ['panel', ['panel_blocked']], mountRoof: ['roof', ['stack_over', 'ram_high', 'roof_busy']] };
export class BuildController {
  constructor(context) {
    Object.assign(this, { context, mode: null, lesson: null, scenario: null, held: null, history: [], msg: null, wrong: {}, hint: 0, state: R.bare(), vis: new Set(), attempt: null });
    const f = (v = 1, s = .42) => new Follower(v, s); this.f = { board: f(), gpu: f(), cooler: f(), psu: f(), r360: f(), f140: f(), slots: f(0, .34), turn: f(0, .4), tie: f(0, .3) }; this.cab = Object.fromEntries(R.LEADS.map(k => [k, f(1, .3)]));
    this.soft = [...Object.values(this.f), ...Object.values(this.cab)]; this.rest = new Map(); for (const [n, o] of context.model.byName) if (/^context_/.test(n)) this.rest.set(n, { o, p: o.position.clone(), q: o.quaternion.clone() });
    this.log = [];
  }
  get on() { return !!this.mode; }
  get spec() { return this.lesson ? R.specOf(this.lesson, this.scenario) : null; }
  get steps() { return this.spec?.steps ?? []; }
  get scope() { return this.spec?.scope ?? null; }
  /** Subject on show; the review borrows it from its case. */
  get topic() { return this.mode === 'installed' || this.lesson === 'air' ? 'all' : this.lesson === 'review' ? { panel: 'route', light: 'fans', post: 'board', roof: 'roof' }[this.scenario] : this.lesson; }
  get ask() { const s = this.state, p = this.spec; return p?.asks?.find(q => !s.answers[q] && p.after[q](s)) ?? null; }
  #open(mode, lesson, state) { Object.assign(this, { mode, lesson, held: null, attempt: null, history: [], msg: null, hint: 0, state }); this.show(); this.settle(); for (const f of this.soft) f.snap(f.target); this.touched = true; }
  start(lesson, scenario) { const c = R.LESSONS[lesson].cases; this.scenario = c ? (scenario in c ? scenario : this.scenario && this.scenario in c ? this.scenario : Object.keys(c)[0]) : null; this.wrong = {}; this.#open('lesson', lesson, R.startOf(lesson, this.scenario)); }
  restart() { this.start(this.lesson, this.scenario); this.note('restarted', true); }
  installed() { this.scenario = null; this.#open('installed', null, R.complete()); }
  stop() { this.scenario = null; this.#open(null, null, R.bare()); }
  /** Panels that are off for the present lesson. */
  get panels() { const t = this.topic, s = this.state; if (!this.on || t === 'all') return []; return { board: ['glass_left'], fit: ['glass_left', 'panel_right'], route: s.shut && !this.attempt ? [] : ['panel_right'], fans: ['glass_left'], roof: ['glass_left', 'filter_top'] }[t]; }
  /** A panel that is pushed against a cable stops short of its seat. */
  get heldPanels() { return this.attempt?.kind === 'panel' ? { panel_right: 1 - .86 * Math.sin(Math.PI * Math.min(1, this.attempt.t / T)) } : {}; }
  /** Example parts that are in the picture. */
  show() {
    const v = new Set(), s = this.state, t = this.topic, add = (...a) => a.flat().forEach(q => v.add(q)); if (!this.on) { this.vis = v; this.context.group.visible = false; return; }
    if (s.board && t !== 'fans') add(GROUP[s.board]); if (t === 'fans') add(GROUP.atx); for (const p of R.EXTRA) if (s.posts[p] && t !== 'fans') add('context_standoff_' + p); if (t === 'board' && s.board && !s.placed && s.board !== 'back') add('context_marks_' + s.board);
    if (t === 'fit') { for (const p of R.FITS) if (s.in[p] || s.part === p && s.size === 'own') add('context_' + p); if (s.size === 'over' && !s.in[s.part]) add(`context_${s.part}_over`); add('context_limit_' + s.part); }
    if (t === 'route' || t === 'all') { add('context_gpu', 'context_cooler', 'context_psu', 'context_hdd'); const n = R.LEADS.filter(k => s.laid[k]); add(n.map(k => ROUTE[k])); if (s.laid.usb_a) add('context_route_usb_c'); if (s.tied) add('context_ties'); else if (n.length) add('context_bundle'); }
    if (t === 'fans') for (const u of R.UNITS) for (const k of R.KINDS) if (s[k][u]) add(`context_route_${k}_${u}`);
    if (t === 'roof') { v.delete('context_ram'); add('context_ram_' + s.ram, 'context_limit_roof', 'context_free_bottom'); if (!s.roof) add('context_free_top'); add(ROOFS[s.layout](s)); if (s.roof) add(ROOFS[s.roof](s)); }
    if (t === 'all') for (const k of R.VENTS) if (s.block[k]) add('context_block_' + k);
    for (const [n, r] of this.rest) if (n !== 'context_root') r.o.visible = v.has(n) || /_body|_mesh/.test(n); this.vis = v; this.context.group.visible = v.size > 0;
  }
  /** Own parts that are not in the picture at the moment. */
  away(id) { if (!this.on) return false; const s = this.state, t = this.topic; if (/^expansion_slot_0[23]$|^slot_shield$/.test(id)) return s.slots && this.f.slots.value > .97; for (const [k, own] of Object.entries(OWN)) if (id === own) return this.vis.has(ROUTE[k]); if (id === 'lead_usb_c') return this.vis.has('context_route_usb_c'); const m = /^lead_(side|bottom|rear)_(pwm|argb)$/.exec(id); if (m) return t === 'route' || t === 'all' ? true : this.vis.has(`context_route_${m[2]}_${m[1]}`); return false; }
  note(reason, ok) { this.msg = { reason, ok }; }
  see(what) { this.state = R.mark(this.state, what); }
  record(action, r) {
    const prev = this.log.findLast(l => l.lesson === this.lesson && l.outcome === 'refused' && !l.corrected_by); if (r.ok && prev && action !== 'answer') prev.corrected_by = action;
    this.log.push({ n: (this.log.at(-1)?.n ?? 0) + 1, lesson: this.lesson, scenario: this.scenario ?? null, action, contract: CONTRACT[action] ?? null, outcome: r.ok ? 'done' : 'refused', failed_condition: r.ok ? null : r.reason, completed: this.steps.length > 0 && this.steps.every(q => R.STEP[q](r.state)) }); if (this.log.length > 200) this.log.shift();
  }
  /** Runs one rule of case.js. The state changes only when the rule says yes. */
  cmd(name, ...a) {
    const r = R[name](this.state, ...a); this.record(name, r); this.note(r.reason, r.ok); const pulled = this.held; this.held = null; if (r.ok) { this.history.push(this.state); this.state = r.state; this.attempt = null; if (name === 'setSize' || name === 'setPart') { const p = this.state.part; if (!this.state.in[p]) this.f[p].snap(1); } if (name === 'setLayout' && this.state.roof !== this.state.layout) this.f[this.state.layout].snap(1); if (name === 'setBoard') { this.f.board.snap(1); this.f.turn.snap(+this.state.turned); } }
    else if (TRY[name]?.[1].includes(r.reason) && !pulled) this.attempt = { kind: TRY[name][0], t: 0 }; this.show(); this.settle(); return r;
  }
  /** Lays every cable at once, to show the loose bundle. */
  fill() { let s = this.state; for (const c of R.LEADS) s = { ...s, laid: { ...s.laid, [c]: true } }; this.history.push(this.state); this.state = s; this.show(); this.settle(); return { ok: true, reason: 'laid' }; }
  check() { const r = R.check(this.state, this.scope ?? undefined); this.record('check', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  answer(q, a) { this.wrong[q] = a; const r = R.answer(this.state, q, a); this.record('answer', r); this.note(r.reason, r.ok); if (r.ok) { this.history.push(this.state); this.state = r.state; } return r; }
  /** One hint at a time; asking again gives the next one. */
  nextHint() { this.hint = Math.min(R.HINTS, this.hint + 1); this.record('hint', { ok: true, reason: 'hint', state: this.state }); return this.hint; }
  undo() { const s = this.history.pop(); if (!s) { this.note('nothing_undo', false); return false; } this.state = s; this.held = null; this.attempt = null; this.show(); this.settle(); this.note('undone', true); return true; }
  // ---- motion ----------------------------------------------------------------------------------------
  settle() { const s = this.state, f = this.f; if (this.held !== 'board') f.board.target = s.placed ? 0 : 1; for (const p of R.FITS) if (this.held !== p) f[p].target = s.in[p] ? 0 : 1; for (const k of ['r360', 'f140']) if (this.held !== k) f[k].target = s.roof === k ? 0 : 1; f.slots.target = +s.slots; f.turn.target = +s.turned; for (const k of R.LEADS) this.cab[k].target = s.laid[k] ? 0 : 1; this.touched = true; }
  /** The part that can be pulled in now. */
  get loose() { const s = this.state, t = this.topic; return t === 'board' && s.board && !s.placed ? 'board' : t === 'fit' && !s.in[s.part] ? s.part : t === 'roof' && s.roof !== s.layout ? s.layout : null; }
  get enter() { return { board: 'place', gpu: 'fitIn', cooler: 'fitIn', psu: 'fitIn', r360: 'mountRoof', f140: 'mountRoof' }[this.held ?? this.loose]; }
  owns(id) { const l = this.loose, s = this.state; return l === 'board' ? GROUP[s.board].includes(id) : R.FITS.includes(l) ? id === 'context_' + l || id === `context_${l}_over` : l ? ROOFS[l](s).includes(id) : false; }
  hold(what) { this.held = what; this.from = this.at = this.f[what].value; this.note('held', true); }
  /** Pointer dragging along the one direction the part can go; a part that may not go in stops in front of its place. */
  drag(d) { const w = this.held, len = Math.abs(WAY[w][0]), ok = R[this.enter](this.state).ok; this.at = Math.min(1.1, Math.max(ok ? 0 : .12, this.from + d / len)); this.f[w].snap(this.at); this.touched = true; }
  get reach() { return !!this.held && this.at < .16; }
  get moving() { return this.soft.some(o => !o.done) || !!this.attempt; }
  update(dt) { let m = this.touched; this.touched = false; for (const f of this.soft) m = f.step(dt) || m; if (this.attempt) { m = true; this.attempt.t += dt; if (this.attempt.t > T) { this.attempt = null; this.show(); this.changed = true; } } const s = this.f.slots.value > .97; if (s !== this.lidsOff) { this.lidsOff = s; this.changed = true; } return !!m; }
  finish() { this.attempt = null; this.show(); this.settle(); for (const f of this.soft) f.snap(f.target); this.touched = true; }
  apply(assembly) {
    if (!this.on) return; const s = this.state, bump = 1 - .9 * Math.sin(Math.PI * Math.min(1, (this.attempt?.t ?? 0) / T)), k = w => this.attempt && this.loose === w && this.attempt.kind !== 'panel' ? bump : this.f[w].value, put = (n, w, q = k(w)) => { const r = this.rest.get(n); if (r) r.o.position.set(r.p.x + WAY[w][0] * q, r.p.y + WAY[w][1] * q, r.p.z + WAY[w][2] * q); };
    if (s.board && this.topic !== 'fans') { const G = GROUP[s.board], c = this.rest.get(G[0]).p, q = this.topic === 'board' ? k('board') : 0; Q.setFromAxisAngle(X, Math.PI * this.f.turn.value); for (const n of G) { const r = this.rest.get(n); r.o.position.copy(r.p).sub(c).applyQuaternion(Q).add(c); r.o.position.x += WAY.board[0] * q; r.o.quaternion.copy(Q).multiply(r.q); } } else { const r = this.rest.get('context_board_atx'); r.o.position.copy(r.p); r.o.quaternion.copy(r.q); }
    const fit = this.topic === 'fit'; for (const p of R.FITS) { const q = fit ? k(p) : 0; put('context_' + p, p, q); put(`context_${p}_over`, p, q); } for (const l of ['r360', 'f140']) for (const n of l === 'r360' ? ['context_radiator_27', 'context_radiator_30', 'context_rad_fans', 'context_pump'] : ['context_fans_140']) put(n, l);
    for (const [c, n] of Object.entries(ROUTE)) { const r = this.rest.get(n); r.o.position.set(r.p.x + 46 * this.cab[c].value, r.p.y, r.p.z); } const v = this.f.slots.value; for (const n of ['expansion_slot_02', 'expansion_slot_03', 'slot_shield']) assembly.offset(n + '__pivot', n === 'slot_shield' ? -20 * v : 0, 0, -70 * v);
  }
  /** Back to the plain product: every teaching offset removed. */
  clear(assembly) { for (const n of ['expansion_slot_02', 'expansion_slot_03', 'slot_shield']) assembly.offset(n + '__pivot', 0, 0, 0); }
}
