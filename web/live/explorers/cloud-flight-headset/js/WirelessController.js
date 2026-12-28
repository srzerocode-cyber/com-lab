// Receiver, adapter, Bluetooth and Instant Pair for the wireless lesson. One active route at a time.
// The receiver lines up in front of a port, then moves along the port axis. A wrong pair stops before contact.
import * as THREE from 'three';
import { Follower, quintic, clamp } from './motion.js';
const e = new THREE.Euler(), L = (a, b, k) => a + (b - a) * k, HOVER = 34, CLEAR = 6, TONGUE = 6.4;
export const PAIR_S = 2.4;
export class WirelessController {
  constructor(assembly, context, onEvent) {
    Object.assign(this, { assembly, context, onEvent, on: false, route: null, msg: 'idle', want: null, wait: 0, pairing: 0, port: 'c', adapterIn: false });
    const f = (m = 1.5) => new Follower(0, .16, m); this.d = f(); this.a = f(); this.q = f(3); this.home = { d: assembly.restPosition('wireless_dongle').clone(), a: assembly.restPosition('usb_adapter').clone() };
  }
  /** d: receiver, a: adapter. 0 on the table, 1 lined up, 2 fully in. */
  get moving() { return this.on && (this.wait > 0 || this.pairing > 0 || !this.d.done || !this.a.done || !this.q.done || !!this.goal); }
  get receiver() { return this.d.value > 1.98 && this.port !== 'bad'; }
  /** World points of the laptop ports, read from the context model. */
  ports() { const g = n => this.context.model.byName.get('context_computer__' + n).getWorldPosition(new THREE.Vector3()); return { c: g('usbc'), a: g('usba') }; }
  show(on) { this.on = on; }
  #drop(msg = 'idle') { const had = this.route; this.route = null; this.pairing = 0; this.wait = 0; this.msg = msg; if (had) this.onEvent('route'); }
  /** kind: 'c' receiver into USB-C, 'a' receiver straight into USB-A, 'adapter' receiver with adapter into USB-A. */
  plug(kind) { this.#drop('moving'); this.want = kind; this.goal = kind; this.onEvent('change'); return kind !== 'a'; }
  unplug() { this.#drop(); this.goal = 'home'; this.want = null; this.onEvent('change'); }
  pair() { this.#drop('pairing'); this.want = 'bluetooth'; this.goal = 'home'; this.pairing = 1e-6; this.onEvent('change'); }
  cancelPair() { if (!(this.pairing > 0)) return; this.pairing = 0; this.want = null; this.msg = 'cancelled'; this.onEvent('change'); }
  instant(supported) { this.#drop(supported ? 'instant' : 'noinstant'); this.goal = 'home'; this.want = supported ? 'instant' : null; if (supported) this.route = 'instant'; this.onEvent('route'); }
  clear() { this.#drop(); this.goal = null; this.want = null; for (const f of [this.d, this.a, this.q]) f.snap(0); this.port = 'c'; }
  /** Moves the receiver and adapter one legal stage at a time towards the goal. */
  #plan() {
    const g = this.goal; if (!g) return; const at = (f, v) => f.done && f.value === v, d = this.d, a = this.a, need = g === 'adapter' ? 1 : 0, lat = g === 'c' ? 0 : g === 'home' ? this.q.target : 1;
    if (g === 'home') { if (a.value > 0 && d.value > 1 && this.adapterIn) { d.target = 1; return; } d.target = 0; if (d.value <= 1) { a.target = 0; } if (at(d, 0) && at(a, 0)) { this.adapterIn = false; this.goal = null; } return; }
    if (this.adapterIn !== !!need || this.q.target !== lat) {                       // change of port or adapter only happens lined up, clear of the port
      if (d.value > 1) { d.target = 1; return; } if (!need && a.value > 0) { a.target = 0; d.target = 1; if (!at(a, 0)) return; } this.q.target = lat; this.adapterIn = !!need; }
    this.port = g === 'a' ? 'bad' : g; if (need) { a.target = 2; if (!at(a, 2)) { d.target = 1; return; } }
    if (!(at(this.q, lat) || d.value < .4)) { d.target = 1; return; } if (d.value < .999 || !this.q.done) { d.target = 1; return; }
    d.target = 2; if (at(d, 2)) { this.goal = null; if (g === 'a') { this.msg = 'bad'; this.wait = 1.1; } else { this.route = 'dongle'; this.msg = g === 'adapter' ? 'adapter' : 'dongle'; } this.onEvent('route'); }
  }
  update(dt) {
    if (!this.on) return false; let m = false; this.#plan(); for (const f of [this.d, this.a, this.q]) m = f.step(dt) || m;
    if (this.wait > 0) { m = true; this.wait -= dt; if (this.wait <= 0) this.d.target = 1; }
    if (this.pairing > 0) { m = true; this.pairing += dt; if (this.pairing >= PAIR_S) { this.pairing = 0; this.route = 'bluetooth'; this.msg = 'bluetooth'; this.onEvent('route'); } } return m || !!this.goal;
  }
  snapTargets() { for (let i = 0; i < 12 && this.goal; i++) { this.#plan(); for (const f of [this.d, this.a, this.q]) f.snap(f.target); } this.#plan(); if (this.wait > 0) { this.wait = 0; this.d.snap(1); } if (this.pairing > 0) this.update(PAIR_S); }
  get progress() { return clamp(this.pairing / PAIR_S); }
  /** Poses in world millimetres; both nodes hang from presentation_root. */
  apply() {
    const A = this.assembly; if (!this.on) return; const P = this.ports(), q = quintic(this.q.value), pz = L(P.c.z, P.a.z, q), px = P.c.x, py = P.c.y, da = this.adapterIn ? quintic(clamp(this.a.value - 1)) : 0;
    const stop = this.port === 'bad' ? TONGUE + CLEAR : 0, put = (node, f, home, inX, extra) => { const k = quintic(clamp(f.value)), i = quintic(clamp(f.value - 1)), x = L(px + inX + HOVER + extra, px + inX + extra + stop, i), arc = Math.sin(Math.PI * k) * 26; A.offset(node + '__pivot', L(0, x - home.x, k), L(0, py - home.y, k) + arc * (k < 1 ? 1 : 0), L(0, pz - home.z, k)); A.rotate(node + '__pivot', e.set(0, Math.PI / 2 * k, 0)); };
    put('usb_adapter', this.a, this.home.a, 7.5, 0); put('wireless_dongle', this.d, this.home.d, 18.3, this.adapterIn ? 15.5 : 0); void da;
  }
}
