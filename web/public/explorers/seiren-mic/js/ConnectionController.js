// Plugs, ports and routes for the connection lesson. A plug first lines up in front of the port, then moves along the port axis.
// A wrong pair stops before contact. Cables are rebuilt from both ends, so they never stretch or detach.
import * as THREE from 'three';
import { Follower } from './motion.js';
export const TONGUE = { usb: 6.2, xlr: 10.8, hp: 13 }, HOLD = 62, CLEAR = 6;
const PORTS = { usb: 'usb_c', xlr: 'xlr_out', hp: 'headphones_out' }, PLUG = { usb: 'context_usb_plug', xlr: 'context_xlr_plug', hp: 'context_headphone_plug' }, DEV = { usb: 'context_computer', xlr: 'context_audio_interface', hp: 'context_headphones' }, OUT = { usb: [-1, 0, 0], xlr: [0, 0, 1], hp: [0, -.25, 1] }, RAD = { usb: 2.1, xlr: 3.2, hp: 1.5 }, END = { usb: [5, 14], xlr: [9, 30], hp: [3.4, 14] };
const V = a => new THREE.Vector3(...a), UP = V([0, 1, 0]);
export class ConnectionController {
  constructor(context, ports, onEvent) {
    Object.assign(this, { context, onEvent, held: null, route: null, hp: false, msg: 'idle', wait: 0, aim: null }); this.at = Object.fromEntries(Object.entries(PORTS).map(([k, id]) => { const p = ports.find(c => c.component_id === id).assembly_position; return [k, V([p[0], p[2], -p[1]])]; }));
    this.dark = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .7 }); this.group = new THREE.Group(); context.group.parent?.add(this.group); this.plugs = {};
    for (const k of Object.keys(PORTS)) { const f = (v, s, m) => { const x = new Follower(v, s, m); x.eps = 1e-3; return x; }, cable = new THREE.Mesh(new THREE.BufferGeometry(), this.dark), end = new THREE.Mesh(new THREE.CylinderGeometry(END[k][0], END[k][0] * .9, END[k][1], 28), this.dark); cable.castShadow = end.castShadow = cable.receiveShadow = true; this.group.add(cable, end); this.plugs[k] = { k, x: f(this.at[k].x, .14, 160), z: f(this.at[k].z, .14, 160), gap: f(HOLD, .22, 130), port: k, cable, end, want: HOLD }; }
  }
  connected(k) { return k === 'hp' ? this.hp : this.route === k; }
  visible(k) { return !!(this.on && (this.held === k || this.connected(k) || this.plugs[k].leaving)); }
  get moving() { return this.on && (this.wait > 0 || Object.values(this.plugs).some(p => !(p.x.done && p.z.done && p.gap.done) || p.want !== p.gap.target)); }
  show(on) { this.on = on; this.group.visible = on; }
  hold(k) { if (this.held && this.held !== k && !this.connected(this.held)) this.#withdraw(this.held, false); this.held = k; if (!this.connected(k)) { this.#go(k, k, HOLD); this.msg = 'idle'; } this.aim = null; }
  #go(k, port, gap) { const p = this.plugs[k]; p.port = port; p.x.target = this.at[port].x; p.z.target = this.at[port].z; p.want = gap; if (p.gap.target !== gap && !(p.x.done && p.z.done)) p.gap.target = HOLD; else p.gap.target = gap; }
  #withdraw(k, leave = true) { this.plugs[k].leaving = leave; this.#go(k, k, HOLD); }
  /** Returns the outcome at once; the plug animates to it. */
  tryPort(port) {
    const k = this.held; if (!k) return null; if (this.connected(k)) { if (k === port) return 'ok'; this.disconnect(k); }
    if (k !== port) { this.msg = 'moving'; this.aim = { k, port, r: 'bad' }; this.#go(k, port, TONGUE[k] + CLEAR); return 'bad'; }
    if (k === 'hp' && this.route !== 'usb') { this.msg = 'hpwait'; this.aim = null; this.#go(k, k, HOLD); return 'hpwait'; }
    if (k !== 'hp') { const o = k === 'usb' ? 'xlr' : 'usb'; if (this.route === o) { this.route = null; this.#withdraw(o); if (this.hp) { this.hp = false; this.#withdraw('hp'); } this.onEvent('route'); } }
    this.msg = 'moving'; this.aim = { k, port, r: 'ok' }; this.#go(k, port, 0); return 'ok';
  }
  disconnect(k) { if (!this.connected(k)) return; if (k === 'hp') this.hp = false; else { this.route = null; if (k === 'usb' && this.hp) { this.hp = false; this.#withdraw('hp'); } } this.#withdraw(k); this.onEvent('route'); }
  clear() { for (const k of ['hp', 'usb', 'xlr']) { this.disconnect(k); this.plugs[k].want = HOLD; } this.aim = null; this.msg = 'idle'; for (const p of Object.values(this.plugs)) this.#go(p.k, p.k, HOLD); }
  /** Straight to a connected state, used when a lesson needs USB power. */
  plugUsb() { this.clear(); const p = this.plugs.usb; this.held = 'usb'; p.x.snap(this.at.usb.x); p.z.snap(this.at.usb.z); p.gap.snap(0); p.want = 0; this.route = 'usb'; this.msg = 'usb'; for (const k of ['xlr', 'hp']) { this.plugs[k].leaving = false; this.snap(this.plugs[k]); } this.onEvent('route'); }
  snap(p) { p.x.snap(p.x.target); p.z.snap(p.z.target); p.gap.snap(p.want); }
  snapTargets() { for (const p of Object.values(this.plugs)) this.snap(p); this.#arrive(); if (this.wait > 0) { this.wait = 0; this.#go(this.held, this.held, HOLD); this.snap(this.plugs[this.held]); } }
  #arrive() { const a = this.aim; if (!a) return; const p = this.plugs[a.k]; if (!(p.gap.done && p.gap.value === p.want && p.x.done && p.z.done)) return; this.aim = null; if (a.r === 'bad') { this.msg = 'bad'; this.wait = .7; } else { if (a.k === 'hp') this.hp = true; else this.route = a.k; this.msg = a.k; } this.onEvent('route'); }
  update(dt) {
    if (!this.on) return false; let m = false;
    for (const p of Object.values(this.plugs)) { const lateral = !(p.x.done && p.z.done); if (lateral && p.gap.value < TONGUE[p.k] + 14) { p.gap.target = HOLD; m = p.gap.step(dt) || m; continue; }   // clear of the plate before moving sideways
      m = p.x.step(dt) || m; m = p.z.step(dt) || m; if (p.x.done && p.z.done && p.gap.target !== p.want) p.gap.target = p.want; if (!(lateral && p.want < HOLD && p.gap.target === p.want)) m = p.gap.step(dt) || m; if (p.leaving && p.gap.done && p.gap.value === HOLD) { p.leaving = false; m = true; } }
    this.#arrive(); if (this.wait > 0) { this.wait -= dt; m = true; if (this.wait <= 0 && this.held) this.#go(this.held, this.held, HOLD); } return m;
  }
  apply(plate) {
    const by = this.context.model.byName, root = this.context.model.byName.get('context_root'), inv = new THREE.Matrix4(); this.context.group.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); const M = new THREE.Matrix4(), T = new THREE.Matrix4();
    for (const p of Object.values(this.plugs)) {
      const vis = this.visible(p.k), o = by.get(PLUG[p.k]); o.visible = p.cable.visible = p.end.visible = vis; by.get(DEV[p.k]).visible = vis; if (!vis) continue;
      M.copy(plate.matrixWorld).multiply(T.makeTranslation(p.x.value, this.at.usb.y - p.gap.value, p.z.value)).premultiply(inv).decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true); this.#cable(p, by);
    }
  }
  #cable(p, by) {
    const tail = by.get(PLUG[p.k] + '__tail'), a = tail.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(0, -1, 0).transformDirection(tail.matrixWorld), n = V(OUT[p.k]).normalize(), port = by.get(DEV[p.k] + '__port').getWorldPosition(new THREE.Vector3()), L = END[p.k][1], b = port.clone().addScaledVector(n, L), r = RAD[p.k], low = v => { v.y = Math.max(v.y, r + .4); return v; };
    p.end.position.copy(port).addScaledVector(n, L / 2); p.end.quaternion.setFromUnitVectors(UP, n); const a1 = low(a.clone().addScaledVector(d, 26)), b1 = low(b.clone().addScaledVector(n, 26)), mid = low(new THREE.Vector3((a1.x + b1.x) / 2, 0, Math.max(a1.z, b1.z, 84) + 12)), c = new THREE.CatmullRomCurve3([a, a1, mid, b1, b], false, 'centripetal'); p.cable.geometry.dispose(); p.cable.geometry = new THREE.TubeGeometry(c, 72, r, 10); p.path = c.getPoints(40);
    const P = p.cable.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < .2) P.setY(i, .2);
  }
  port(k) { return PORTS[k]; } device(k) { return DEV[k]; }
}
