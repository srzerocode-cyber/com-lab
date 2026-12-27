// Key travel, stabiliser, dial and media button. Purely mechanical: no electrical meaning and no input to the host system.
import * as THREE from 'three';
import { Follower, clamp } from './motion.js';
export const TRAVEL = 2.8;
const e = new THREE.Euler(), REST = 1.9, ARM = 8.466;
export class MechanicalAnimationController {
  constructor(registry, assembly) {
    this.assembly = assembly; this.registry = registry; this.keys = new Map(); this.lead = new Follower(0, .06); this.dial = new Follower(0, .11); this.media = new Follower(0, .05); this.timers = []; this.clock = 0;
    this.sid = 'w'; this.threshold = 1.5; this.rate = 1;
  }
  #k(sid) { let f = this.keys.get(sid); if (!f) this.keys.set(sid, f = new Follower(0, .075)); return f; }
  depth(sid = this.sid) { return this.keys.get(sid)?.value ?? 0; }
  target(sid = this.sid) { return this.keys.get(sid)?.target ?? 0; }
  setDepth(sid, mm, immediate = false) { mm = clamp(mm, 0, TRAVEL); const f = this.#k(sid); if (immediate) f.snap(mm); else f.target = mm; }
  press(sid = this.sid) { this.setDepth(sid, TRAVEL); }
  release(sid = this.sid) { this.setDepth(sid, 0); if (sid === 'space') this.lead.target = 0; }
  releaseAll() { this.timers = []; this.rate = 1; for (const f of this.keys.values()) f.target = 0; this.lead.target = 0; this.media.target = 0; }
  after(s, fn) { this.timers.push([this.clock + s, fn]); }
  tap(sid, hold = .18) { this.press(sid); this.after(.42 + hold, () => this.release(sid)); }
  slowReplay(sid) { this.timers = []; this.setDepth(sid, 0, true); this.rate = .12; this.press(sid); this.after(.75, () => this.release(sid)); this.after(1.5, () => { this.rate = 1; }); }
  space(edge) { this.lead.target = edge ? .3 : 0; this.tap('space', .3); this.after(.7, () => { this.lead.target = 0; }); }
  pair() { this.press('a'); this.after(.28, () => this.press('d')); this.after(.8, () => this.release('a')); this.after(1.1, () => this.release('d')); }
  turnDial(steps) { this.dial.target += steps * Math.PI / 12; }
  tapMedia() { this.media.target = .9; this.after(.3, () => { this.media.target = 0; }); }
  get measuring() { for (const f of this.keys.values()) if (f.value > 0 || f.target > 0) return true; return false; }
  update(dt) {
    dt *= this.rate; if (this.timers.length) { this.clock += dt; const due = this.timers.filter(t => t[0] <= this.clock); this.timers = this.timers.filter(t => t[0] > this.clock); due.forEach(t => t[1]()); }
    let m = this.timers.length > 0; for (const f of [...this.keys.values(), this.lead, this.dial, this.media]) m = f.step(dt) || m; return m;
  }
  apply() {
    const a = this.assembly;
    for (const [sid, f] of this.keys) {
      a.offset(`cap_${sid}`, 0, -f.value, 0); a.offset(`stem_${sid}`, 0, -f.value, 0);
      const stab = this.registry.instanceMap[`key_${sid}`]?.stabilizer;
      if (stab) {
        const l = sid === 'space' ? this.lead.value * clamp(f.value / .4) * clamp((TRAVEL - f.value) / .15 + .35) : 0, dl = clamp(f.value + l / 2, 0, TRAVEL), dr = clamp(f.value - l / 2, 0, TRAVEL);
        a.rotate(`cap_${sid}`, e.set(0, 0, Math.atan((dl - dr) / 100)));
        a.offset(`stab_stem_${sid}_left`, 0, -dl, 0); a.offset(`stab_stem_${sid}_right`, 0, -dr, 0);
        a.rotate(`stab_wire_${sid}__pivot`, e.set(Math.asin((REST - f.value) / ARM) - Math.asin(REST / ARM), 0, 0));
      }
    }
    a.rotate('dial_main__pivot', e.set(0, this.dial.value, 0)); a.offset('button_media__pivot', 0, -this.media.value, 0);
  }
  snapRest() { this.timers = []; this.rate = 1; for (const f of this.keys.values()) f.snap(0); this.lead.snap(0); this.dial.snap(0); this.media.snap(0); }
}
