// Tilt, stand, cable insertion and menu key. Mechanical only; the picture logic lives in DisplayState.
import * as THREE from 'three';
import { Follower, clamp } from './motion.js';
import { fits, PORTS } from './DisplayState.js';
export const TILT = [-5, 20], TRAVEL = 46, STAND_DROP = 170;
const e = new THREE.Euler(), PORT_X = { hdmi_1: 0, hdmi_2: -21.2, dp_1: 0 }, HDMI2_TO_DP = -42.6, STOP = .72;   // STOP: a wrong plug halts in front of the opening
export class MechanicalAnimationController {
  constructor(assembly, onEvent = () => {}) {
    this.assembly = assembly; this.emit = onEvent; this.tilt = new Follower(0, .28, 24); this.stand = new Follower(0, .3, 1.1); this.navi = new Follower(0, .05); this.ac = new Follower(0, .2, 1.4);
    this.plugs = { hdmi: { node: 'plug_hdmi', f: new Follower(0, .2, 1.4), port: 'hdmi_1', next: null, bounce: false }, dp: { node: 'plug_dp', f: new Follower(0, .2, 1.4), port: 'dp_1', next: null, bounce: false } }; this.timers = []; this.clock = 0;
  }
  setTilt(deg, now = false) { deg = clamp(deg, ...TILT); if (now) this.tilt.snap(deg); else this.tilt.target = deg; }
  setStand(show) { this.stand.target = show ? 0 : 1; if (!show) this.setTilt(0); }
  get standShown() { return this.stand.target === 0; }
  /** Offset that carries a plug from its own seated position to any of the three openings. */
  portX(plug, port) { const abs = { hdmi_1: 0, hdmi_2: PORT_X.hdmi_2, dp_1: HDMI2_TO_DP }; return abs[port] - abs[plug === 'hdmi' ? 'hdmi_1' : 'dp_1']; }
  connected() { return Object.values(this.plugs).filter(p => p.f.value === 1 && p.f.target === 1).map(p => p.port); }
  occupied(port, except) { return Object.entries(this.plugs).some(([k, p]) => k !== except && p.f.target > 0 && (p.next ?? p.port) === port); }
  /** Returns 'ok', 'busy' or 'mismatch'. A wrong plug travels to the opening, stops there and withdraws. */
  insert(plug, port) {
    const p = this.plugs[plug]; if (this.occupied(port, plug)) return 'busy'; if (p.port === port && p.f.target === 1) return 'ok'; const good = fits(plug, port);
    if (p.f.value > 0 && p.port !== port) { p.next = port; p.f.target = 0; p.bounce = false; } else { p.port = port; p.f.target = good ? 1 : STOP; p.bounce = !good; } return good ? 'ok' : 'mismatch';
  }
  remove(plug) { const p = this.plugs[plug]; p.next = null; p.bounce = false; p.f.target = 0; }
  removeAll() { for (const k of Object.keys(this.plugs)) this.remove(k); this.ac.target = 0; }
  press() { this.navi.target = .6; this.timers.push([this.clock + .22, () => { this.navi.target = 0; }]); }
  get moving() { return this.timers.length > 0 || [this.tilt, this.stand, this.navi, this.ac, ...Object.values(this.plugs).map(p => p.f)].some(f => !f.done); }
  get measuring() { return this.moving || this.tilt.value !== 0 || this.stand.value !== 0 || this.connected().length > 0; }
  get absent() { const s = new Set(); for (const p of Object.values(this.plugs)) if (p.f.value === 0) s.add(p.node); if (this.ac.value === 0) s.add('plug_ac'); if (this.stand.value === 1) s.add('stand_group'); return s; }
  update(dt) {
    if (this.timers.length) { this.clock += dt; const due = this.timers.filter(t => t[0] <= this.clock); this.timers = this.timers.filter(t => t[0] > this.clock); due.forEach(t => t[1]()); }
    let m = this.timers.length > 0; for (const f of [this.tilt, this.stand, this.navi, this.ac]) m = f.step(dt) || m;
    for (const [k, p] of Object.entries(this.plugs)) {
      if (!p.f.step(dt)) { if (p.next && p.f.value === 0) { const n = p.next; p.next = null; this.insert(k, n); m = true; } continue; } m = true;
      if (p.f.done && p.bounce) { p.bounce = false; this.emit('stopped', { plug: k, port: p.port }); this.timers.push([this.clock + .55, () => { if (!p.next && p.f.target === STOP) p.f.target = 0; }]); }
    } return m;
  }
  apply() {
    const a = this.assembly; a.rotate('display_body__pivot', e.set(-this.tilt.value * Math.PI / 180, 0, 0)); a.offset('stand_group', 0, -STAND_DROP * this.stand.value, 0); a.offset('osd_control__pivot', 0, 0, this.navi.value);
    for (const [k, p] of Object.entries(this.plugs)) a.offset(p.node, this.portX(k, p.port), -TRAVEL * (1 - p.f.value), 0); a.offset('plug_ac', 0, -TRAVEL * (1 - this.ac.value), 0);
  }
  snapRest() { this.timers = []; for (const f of [this.tilt, this.stand, this.navi, this.ac]) f.snap(0); for (const [k, p] of Object.entries(this.plugs)) { p.f.snap(0); p.next = null; p.bounce = false; p.port = k === 'hdmi' ? 'hdmi_1' : 'dp_1'; } }
}
export { PORTS };
