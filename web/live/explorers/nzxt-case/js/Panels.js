// Panels and filters. As in the manual, a panel first tips outwards at its top edge while the lower edge stays, then it comes away. Glass always stays upright.
// The chassis never moves. The front glass only opens after both side panels are off.
import * as THREE from 'three';
import { Follower, quintic } from './motion.js';
const E = new THREE.Euler(), D = Math.PI / 180;
/** axis: hinge line of the tipping motion in view axes; away: where the part goes, in view millimetres (x, up, towards the front) */
export const MOVES = { glass_left: { rot: [0, 0, 1], away: [-170, 6, 0] }, panel_right: { rot: [0, 0, -1], away: [130, 6, 0] }, glass_front: { rot: [1, 0, 0], away: [0, 6, 130], after: ['glass_left', 'panel_right'] }, filter_top: { away: [0, 70, 0] }, filter_bottom: { away: [0, 0, 300] } };
export const IDS = Object.keys(MOVES), TIP = 9;
/** Offset at share k of the way out; the same shape as the clips in the GLB files. */
export function moveOf(id, k) { const m = MOVES[id]; if (!m.rot) return { at: m.away.map(v => v * quintic(k)), tip: 0 }; const a = quintic(k * 2.2), out = quintic((k * 2.2 - .8) / 1.4); return { at: m.away.map(v => v * out), tip: TIP * a * (1 - out) }; }
export class Panels {
  constructor() { this.f = Object.fromEntries(IDS.map(i => [i, new Follower(0, .55, 1.1)])); this.want = {}; this.stop = {}; }
  set(ids) { for (const i of IDS) this.want[i] = ids.includes(i); this.#order(); }
  #order() { for (const i of IDS) { const f = this.f[i], on = this.want[i], wait = on && MOVES[i].after?.some(a => this.want[a] && this.f[a].value < .5), stay = !on && IDS.some(b => MOVES[b].after?.includes(i) && this.f[b].value > .5); f.target = wait || stay ? f.value : on ? 1 : 0; } }
  get moving() { return IDS.some(i => !this.f[i].done || this.f[i].value !== +!!this.want[i]); }
  open(id) { return this.f[id].value; }
  finish() { for (const i of IDS) this.f[i].snap(+!!this.want[i]); }
  update(dt) { this.#order(); let m = false; for (const i of IDS) m = this.f[i].step(dt) || m; return m; }
  /** held: { id: share } lets a lesson stop a panel short of its seat. */
  apply(assembly, held = {}) { for (const i of IDS) { const k = held[i] ?? this.f[i].value, n = i + '__pivot', o = moveOf(i, k), r = MOVES[i].rot; assembly.offset(n, ...o.at); if (r) assembly.rotate(n, E.set(...r.map(v => v * o.tip * D))); } }
}
