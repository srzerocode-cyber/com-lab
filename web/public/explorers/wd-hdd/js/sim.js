// The turning disk and the moving arm as plain numbers. No DOM and no three.js, so the page, the fixtures and the tests share one clock.
// Time inside a request is counted in milliseconds of a real 5400 RPM disk. The page shows it slowed down by `scale`.
// Arm times are example values chosen for teaching. WD publishes no seek time for this drive.
export const RPM = 5400, REV_MS = 60000 / RPM, AVG_WAIT_MS = REV_MS / 2, TRACKS = 8, SECTORS = 12, SCALES = { slow: 1 / 720, teach: 1 / 180, real: 1 };
export const TAU = Math.PI * 2, STEP_ANGLE = TAU / SECTORS, SECTOR_MS = REV_MS / SECTORS;
/** Shown seconds for steps that are shortened on the page: start, load, park, stop. */
export const SHOWN = { start: 2.4, load: .9, park: .9, stop: 2.4 };
export const seekMs = steps => steps < 1e-4 ? 0 : 1 + steps;
export const waitMs = phase => phase * REV_MS;
const mod = a => { const r = ((a % TAU) + TAU) % TAU; return r > TAU - 1e-7 ? 0 : r; }, q5 = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10), area = u => u ** 6 - 3 * u ** 5 + 2.5 * u ** 4, RAD = Math.PI / 180;

/** Arm and disk geometry from hdd_layout.json. The head travels on an arc about the pivot, never straight towards the hub. */
export class Geometry {
  constructor(layout) { const a = layout.actuator; this.L = a.pivot_to_head; this.pivot = a.pivot; this.hub = layout.spindle.at; const x = this.hub[0] - this.pivot[0], y = this.hub[1] - this.pivot[1]; this.D = Math.hypot(x, y); this.to = Math.atan2(y, x); this.park = a.park_deg * RAD; [this.r0, this.r1] = a.usable_radius; this.pitch = (this.r1 - this.r0) / (TRACKS - 1); this.outer = this.armFor(this.r1); this.inner = this.armFor(this.r0); }
  radius(track) { return this.r1 - this.pitch * track; }
  /** Arm turn from the parked position that puts the head on radius r. */
  armFor(r) { return this.to - Math.acos((this.L ** 2 + this.D ** 2 - r * r) / (2 * this.L * this.D)) - this.park; }
  head(arm) { const a = this.park + arm; return [this.pivot[0] + this.L * Math.cos(a) - this.hub[0], this.pivot[1] + this.L * Math.sin(a) - this.hub[1]]; }
  headAngle(arm) { const [x, y] = this.head(arm); return Math.atan2(y, x); }
  headRadius(arm) { return Math.hypot(...this.head(arm)); }
  trackAt(arm) { return (this.r1 - this.headRadius(arm)) / this.pitch; }
}
/** The disk turns counter-clockwise seen from the label side, so sectors are numbered clockwise: 1 passes the head first, then 2. */
export const sectorStart = n => TAU - (n - 1) * STEP_ANGLE;
export const sectorAt = angle => Math.floor(mod(-angle) / STEP_ANGLE) + 1;

export class Sim {
  constructor(geometry) { this.g = geometry; this.scale = SCALES.teach; this.on = () => {}; this.reset(); }
  reset() { Object.assign(this, { motor: 'stopped', head: 'parked', phi: 0, u: 0, h: 0, arm: 0, from: 0, to: 0, paused: false, queue: [], cur: null, segs: [], left: 0, span: 0, track: 0, written: new Set(), turns: 0, shown: 0 }); }
  get rest() { return this.motor === 'stopped' && this.head === 'parked'; }
  get idle() { return !this.cur && (this.rest || this.motor === 'ready' && this.head === 'loaded'); }
  get speed() { return this.motor === 'ready' ? 1 : q5(this.u); }
  get rpm() { return this.speed * RPM; }
  get rate() { return TAU * (RPM / 60) * this.scale; }   // shown radians per second at full speed
  get status() { return this.paused ? 'paused' : this.motor !== 'ready' ? this.motor : this.head === 'transfer' ? this.cur.op : this.head; }
  start() { if (this.motor === 'ready' && this.head !== 'parking' || this.motor === 'starting') return false; if (this.motor === 'ready') { this.#arm('loading', this.g.outer); } else this.motor = 'starting'; this.paused = false; return true; }
  /** Always the same order: drop the work, park the heads, then let the disk slow down. */
  stop() { this.queue = []; this.cur = null; this.paused = false; if (this.motor === 'stopped' || this.motor === 'stopping' || this.head === 'parking') return false; if (this.motor === 'starting') this.motor = 'stopping'; else if (this.head === 'parked') this.motor = 'stopping'; else this.#arm('parking', 0); return true; }
  pause(p) { this.paused = p && !this.rest; }
  /** list: [{ track, sector, op: 'read' | 'write' | 'seek', cached }]. Refuses unless the disk is at speed and the heads are loaded. */
  request(list) { if (this.motor !== 'ready' || ['parked', 'loading', 'parking'].includes(this.head)) return false; this.paused = false; this.queue = list.map(r => ({ ...r })); this.segs = []; this.index = -1; this.#next(); return true; }
  #arm(state, to) { this.head = state; this.from = this.arm; this.to = to; this.h = 0; }
  #seg(kind, ms) { this.span = this.left = ms; this.segs.push({ request: this.index, kind, ms, done: 0, track: this.cur.track, sector: this.cur.sector }); }
  #next() {
    this.cur = null; let r; while ((r = this.queue.shift())) { this.index++; if (!r.cached) break; this.segs.push({ request: this.index, kind: 'cache', ms: 0, done: 0, track: r.track, sector: r.sector }); this.on('cache', r); }
    if (!r) { this.head = 'loaded'; this.on('done'); return; } this.cur = r; const steps = Math.abs(this.g.trackAt(this.arm) - r.track); this.target = r;
    if (steps > 1e-4) { this.head = 'seeking'; this.from = this.arm; this.to = this.g.armFor(this.g.radius(r.track)); this.#seg('seek', seekMs(steps)); } else this.#wait();
  }
  #wait() { this.track = this.cur.track; if (this.cur.op === 'seek') { this.on('track', this.cur); this.#next(); return; } const ms = waitMs(this.phase(this.cur.sector)); this.head = 'waiting'; if (ms > 1e-6) this.#seg('wait', ms); else { this.left = 0; this.#transfer(); } }
  #transfer() { this.head = 'transfer'; this.#seg('transfer', SECTOR_MS); this.on('transfer', this.cur); }
  /** Share of a turn until the start of sector n reaches the head. */
  phase(n) { return mod(this.g.headAngle(this.arm) - this.phi - sectorStart(n)) / TAU; }
  #turn(a) { this.phi += a; if (this.phi >= TAU) { this.turns += Math.floor(this.phi / TAU); this.phi %= TAU; } }
  /** Moves on by dt shown seconds. Works from event to event, so the result does not depend on the frame rate or on dropped frames. */
  advance(dt) {
    if (this.paused || this.rest && this.motor === 'stopped') return false; let guard = 0;
    while (dt > 1e-12 && guard++ < 10000) {
      if (this.motor === 'stopped') break;
      if (this.motor !== 'ready') {
        const up = this.motor === 'starting', T = up ? SHOWN.start : SHOWN.stop, d = Math.min(dt, (up ? 1 - this.u : this.u) * T), u = up ? this.u + d / T : this.u - d / T; this.#turn(this.rate * T * Math.abs(area(u) - area(this.u))); this.u = u; dt -= d; this.shown += d;
        if (up && u >= 1 - 1e-9) { this.u = 1; this.motor = 'ready'; this.on('ready'); this.#arm('loading', this.g.outer); } else if (!up && u <= 1e-9) { this.u = 0; this.motor = 'stopped'; this.on('stopped'); }
      } else if (this.head === 'loading' || this.head === 'parking') {
        const T = SHOWN[this.head === 'loading' ? 'load' : 'park'], d = Math.min(dt, (1 - this.h) * T); this.h += d / T; this.arm = this.from + (this.to - this.from) * q5(this.h); this.#turn(this.rate * d); dt -= d; this.shown += d;
        if (this.h >= 1 - 1e-9) { this.arm = this.to; if (this.head === 'loading') { this.head = 'loaded'; this.track = 0; this.on('loaded'); } else { this.head = 'parked'; this.motor = 'stopping'; this.on('parked'); } }
      } else if (!this.cur) { this.#turn(this.rate * dt); this.shown += dt; dt = 0; }
      else {
        const k = 1000 * this.scale, ms = Math.min(dt * k, this.left); this.left -= ms; dt -= ms / k; this.shown += ms / k; const s = this.segs.at(-1); s.done = s.ms - this.left; this.#turn(TAU * ms / REV_MS);
        if (this.head === 'seeking') this.arm = this.from + (this.to - this.from) * q5(1 - this.left / this.span);
        if (this.left <= 1e-9) { s.done = s.ms; if (this.head === 'seeking') { this.arm = this.to; this.#wait(); } else if (this.head === 'waiting') this.#transfer(); else { const c = this.cur; if (c.op === 'write') this.written.add(`${c.track}.${c.sector}`); this.on('sector', c); this.#next(); } }
      }
    } return true;
  }
  /** One sector of turning, or a short moment while starting and stopping. */
  step() { if (this.rest) return false; this.paused = false; this.advance(this.motor === 'ready' && !['loading', 'parking'].includes(this.head) ? SECTOR_MS / 1000 / this.scale : .3); this.paused = !this.rest; return true; }
  /** Jumps to the end of what is going on; used for reduced motion. */
  finish() { this.paused = false; for (let i = 0; i < 4000 && !this.idle; i++) this.advance(.5); }
  totals() { const o = { seek: 0, wait: 0, transfer: 0, seeks: 0, cached: 0, sectors: 0 }; for (const s of this.segs) { if (s.kind === 'cache') { o.cached++; continue; } o[s.kind] += s.done; if (s.kind === 'seek') o.seeks++; if (s.kind === 'transfer') o.sectors++; } o.total = o.seek + o.wait + o.transfer; return o; }
  /** What a list of requests would take from here, without moving anything. */
  forecast(list) { const s = new Sim(this.g); Object.assign(s, { motor: 'ready', head: 'loaded', u: 1, phi: this.phi, arm: this.arm, track: this.track, scale: SCALES.teach }); s.request(list); s.finish(); return s; }
}
/** Two ways to ask for the same amount of data: four neighbouring sectors, or four sectors on different tracks. */
export const JOBS = { adjacent: [5, 6, 7, 8].map(sector => ({ track: 3, sector, op: 'read' })), scattered: [[1, 3], [6, 9], [2, 6], [7, 1]].map(([track, sector]) => ({ track, sector, op: 'read' })), cached: [5, 6, 7, 8].map(sector => ({ track: 3, sector, op: 'read', cached: true })) };
