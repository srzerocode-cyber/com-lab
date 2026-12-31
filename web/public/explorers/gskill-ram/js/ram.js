// Pure rules for the memory lessons: what fits where, in which direction, and what must happen first.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Published kit values only. Nothing here is a measurement, and no result is promised for a real computer.
/** listing: the shop page. package_label: text read on the box in the shop photograph; kept apart because the listing gives no tested voltage. */
export const KIT = { modules: 2, module_gb: 16, total_gb: 32, rated: 3200, cl: 22, tested_voltage: null, package_label: { timing: [22, 22, 22, 45], volt: '1.2' } };
/** Two transfers per clock, so the clock is half the data rate. */
export const clockMHz = rate => rate / 2;
export const cycleNs = rate => 1000 / clockMHz(rate);
/** Nominal column access time. Only one part of the total latency, and not a measurement. */
export const casNs = (rate, cl) => cl * cycleNs(rate);
/** Theoretical peak of a 64-bit channel in GB/s. */
export const peakGBs = (rate, channels = 1) => rate * 8 / 1000 * channels;

export const SLOTS = ['dimma1', 'dimmb1'], CHANNEL = { dimma1: 'a', dimmb1: 'b' }, ENDS = ['left', 'right'];
export const DIMMS = ['dimm_01', 'dimm_02'];
/** fits: allowed targets. start: direction on the bench, 0 is the only one that enters. */
export const PARTS = { dimm_01: { gen: 'DDR4', fits: [...SLOTS, 'cmp_ddr4'], start: 1 }, dimm_02: { gen: 'DDR4', fits: [...SLOTS, 'cmp_ddr4'], start: 0 } };
export const TARGETS = { dimma1: 'context_dimma1', dimmb1: 'context_dimmb1', cmp_ddr4: 'context_compare_ddr4', cmp_ddr5: 'context_ddr5_slot' };
/** quick: the exercise is about something else, so a placed module is pressed home at once. asks wait for the step named in after. */
export const LESSONS = {
  identify: { scene: 'kit', parts: [], targets: [], asks: ['k1', 'k2', 'k3', 'k4'], steps: ['k1', 'k2', 'k3', 'k4'] },
  compare: { scene: 'compare', parts: ['dimm_01'], targets: ['cmp_ddr5', 'cmp_ddr4'], quick: true, steps: ['see5', 'fit4'] },
  install: { scene: 'board', parts: ['dimm_01'], targets: SLOTS, steps: ['off', 'latches', 'ram1', 'press1'] },
  first: { scene: 'board', parts: ['dimm_01'], targets: SLOTS, quick: true, steps: ['boot', 'scan1', 'f1'], asks: ['f1'], after: 'scan1' },
  second: { scene: 'board', parts: DIMMS, targets: SLOTS, quick: true, steps: ['off', 'ram2', 'boot2', 'scan2'] },
  speed: { scene: 'board', parts: [], targets: [], steps: [] },
  data: { scene: 'board', parts: [], targets: [], steps: ['d_write', 'd_read', 'd_refresh', 'd_lost'] },
  trouble: { scene: 'board', parts: DIMMS, targets: SLOTS, quickFor: { slot: true }, cases: { loose: ['t1', 'off', 'press2', 'boot2', 'scan2'], slot: ['off', 'swap', 'swapscan', 't2'] }, asksFor: { loose: ['t1'], slot: ['t2'] }, afterFor: { slot: 'swapscan' } },
};
export const quick = (lesson, scenario) => { const l = LESSONS[lesson]; return !!(l?.quick || l?.quickFor?.[scenario]); };
export const QUESTIONS = { k1: { options: ['a', 'b', 'c'], right: 'b' }, k2: { options: ['a', 'b', 'c'], right: 'b' }, k3: { options: ['a', 'b'], right: 'a' }, k4: { options: ['a', 'b', 'c'], right: 'c' }, f1: { options: ['a', 'b', 'c'], right: 'b' }, t1: { options: ['a', 'b', 'c'], right: 'c' }, t2: { options: ['a', 'b'], right: 'b' } };
/** Negotiated rate of three example systems. 2666 is a teaching value for a system that supports less than the module. */
export const HOSTS = { h3200: 3200, h2666: 2666, unknown: null };
export const STAGES = ['controller', 'slot', 'bank', 'return'], OPS = ['write', 'read'];
/** Invented for the lesson. It has nothing to do with real memory content. */
export const SAMPLE = { bank: 2, row: '1A', column: '0C', value: '5A' };

const slotMap = v => Object.fromEntries(Object.keys(TARGETS).map(s => [s, { left: v, right: v }]));
/** scanned: detection and training have run since the last power-on. fault: a slot that never answers. */
export const bare = () => ({ power: false, scanned: false, fault: null, latches: slotMap(false), installed: {}, pressed: {}, host: 'h3200', answers: {}, seen: {}, data: { op: 'write', stage: -1, value: null, refresh: false } });
export const copy = s => ({ ...s, latches: Object.fromEntries(Object.entries(s.latches).map(([k, v]) => [k, { ...v }])), pressed: Object.fromEntries(Object.entries(s.pressed).map(([k, v]) => [k, { ...v }])), installed: { ...s.installed }, answers: { ...s.answers }, seen: { ...s.seen }, data: { ...s.data } });
export const where = (s, part) => Object.keys(s.installed).find(t => s.installed[t] === part) ?? null;
export const slotOpen = (s, t) => s.latches[t].left && s.latches[t].right;
export const seated = (s, t) => !!s.installed[t] && s.pressed[t].left && s.pressed[t].right;
export const seatedSlots = s => SLOTS.filter(t => seated(s, t));
export const detectedSlots = s => s.power && s.scanned ? seatedSlots(s).filter(t => t !== s.fault) : [];
export const channelsUsed = s => [...new Set(detectedSlots(s).map(t => CHANNEL[t]))];

/** Order of checks: power, memory generation, free slot, latches, direction. Never changes the module's direction. */
export function check(s, part, target, orient = 0) {
  const p = PARTS[part]; if (!p || !(target in TARGETS)) return { ok: false, reason: 'no_match' }; if (where(s, part)) return { ok: false, reason: 'already' }; if (s.power) return { ok: false, reason: 'power_on' };
  if (!p.fits.includes(target)) return { ok: false, reason: 'wrong_gen' }; if (s.installed[target]) return { ok: false, reason: 'occupied' };
  if (!slotOpen(s, target)) return { ok: false, reason: 'latches_closed' }; if (orient % 2) return { ok: false, reason: 'ram_notch', orientation: 'wrong' }; return { ok: true, reason: 'resting', orientation: 'ok' };
}
const outcome = (s, t) => !seated(s, t) ? 'half' : /^cmp/.test(t) ? 'fits' : seatedSlots(s).length < 2 ? 'seated_one' : 'seated_two';
/** Returns { ok, reason, state }. The given state is never modified, so a cancelled attempt leaves everything seated. */
export function tryPlace(s, part, target, orient = 0, fast = false) {
  const r = check(s, part, target, orient); if (!r.ok) return { ...r, state: s }; const n = copy(s); n.installed[target] = part; n.pressed[target] = { left: fast, right: fast }; if (fast) n.latches[target] = { left: false, right: false }; return { ...r, reason: fast ? outcome(n, target) : 'resting', state: n };
}
export function tryPress(s, target, end) {
  if (!s.installed[target]) return { ok: false, reason: 'not_installed', state: s }; if (s.power) return { ok: false, reason: 'power_on', state: s }; if (s.pressed[target][end]) return { ok: false, reason: 'pressed', state: s };
  const n = copy(s); n.pressed[target][end] = true; n.latches[target][end] = false; return { ok: true, reason: outcome(n, target), state: n };
}
export function tryRemove(s, part, fast = false) {
  const t = where(s, part); if (!t) return { ok: false, reason: 'not_installed', state: s }; if (s.power) return { ok: false, reason: 'power_on', state: s }; if (!fast && !slotOpen(s, t)) return { ok: false, reason: 'latches_closed', state: s };
  const n = copy(s); delete n.installed[t]; delete n.pressed[t]; n.latches[t] = { left: true, right: true }; return { ok: true, reason: 'removed', state: n };
}
/** Opening a latch frees that end of a seated module. A latch never pushes a module down by itself. */
export function setLatch(s, slot, end, open) {
  if (!s.latches[slot]) return { ok: false, reason: 'no_match', state: s }; if (s.power) return { ok: false, reason: 'power_on', state: s }; if (!open && s.installed[slot] && !s.pressed[slot][end]) return { ok: false, reason: 'press_end', state: s };
  const n = copy(s); n.latches[slot][end] = open; if (open && n.installed[slot]) n.pressed[slot][end] = false; return { ok: true, reason: open ? 'latch_open' : 'latch_closed', state: n };
}
/** Power never detects anything by itself: detection and training are a step of their own. Memory content is gone after power-off. */
export function setPower(s, on) { const n = copy(s); n.power = on; n.scanned = false; if (!on) { n.seen.off = true; if (s.data.value) n.seen.lost = true; n.data = { ...n.data, value: null, stage: -1, refresh: false }; } return { ok: true, reason: !on ? 'power_off' : SLOTS.some(t => s.installed[t]) ? 'boot' : 'boot_empty', state: n }; }
/** Runs the simulated detection and training. */
export function detect(s) {
  if (!s.power) return { ok: false, reason: 'need_power', state: s }; const n = copy(s); n.scanned = true; const c = SLOTS.filter(t => s.installed[t]).length, d = detectedSlots(n).length;
  if (c === 2 && d === 1 && n.installed.dimma1 === 'dimm_02') n.seen.swapscan = true; return { ok: true, reason: !c ? 'scan_empty' : d < c ? 'scan_missing' : c < KIT.modules ? 'scan_one' : 'scan_ok', state: n };
}
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }
/** A refused attempt that teaches something is remembered without changing the hardware. */
export function remember(s, what) { const n = copy(s); n.seen[what] = true; return n; }
/** Rated, training and negotiated are separate things. An unknown system stays unknown. */
export function train(host) { const r = HOSTS[host]; return { rated: KIT.rated, training: r === null ? 'unknown' : r < KIT.rated ? 'lower' : 'passed', negotiated: r }; }
// ---- one read or write, one stage at a time -----------------------------------
export function setOp(s, op) { if (!OPS.includes(op)) return { ok: false, reason: 'no_match', state: s }; const n = copy(s); n.data = { ...n.data, op, stage: -1, refresh: false }; return { ok: true, reason: 'd_' + op, state: n }; }
export function toStage(s, i) {
  if (!s.power) return { ok: false, reason: 'd_power', state: s }; if (!(i >= 0 && i < STAGES.length)) return { ok: false, reason: 'no_match', state: s }; const n = copy(s), d = n.data; d.stage = i; d.refresh = false;
  if (d.op === 'write' && i >= 2) { d.value = SAMPLE.value; n.seen.write = true; } if (d.op === 'read' && i === 3 && d.value) n.seen.read = true;
  return { ok: true, reason: d.op === 'read' && i >= 2 && !d.value ? 'd_nothing' : `d_${d.op}_${STAGES[i]}`, state: n };
}
/** Refresh rewrites the charge that is already there. No data leaves the memory. */
export function refresh(s) { if (!s.power) return { ok: false, reason: 'd_power', state: s }; const n = copy(s); n.data = { ...n.data, stage: -1, refresh: true }; if (n.data.value) n.seen.refresh = true; return { ok: true, reason: n.data.value ? 'd_refresh' : 'd_refresh_empty', state: n }; }
/** What the example computer in the drawing would list. Capacities stay separate: kit, installed, detected. */
export function readout(s) {
  const n = SLOTS.filter(t => s.installed[t]).length, d = detectedSlots(s), on = s.power && s.scanned, t = train(s.host);
  return { kit_gb: KIT.total_gb, installed_gb: n * KIT.module_gb, detected_gb: on ? d.length * KIT.module_gb : null, channels: on ? channelsUsed(s).length : null, slots: Object.fromEntries(SLOTS.map(q => [q, !s.installed[q] ? 'empty' : !on ? 'not_checked' : d.includes(q) ? 'found' : 'missing'])), ...t, rate: on && d.length ? t.negotiated : null };
}
export const moduleState = (s, part) => { const t = where(s, part); return { module_id: part, capacity_gb: KIT.module_gb, slot_id: t, channel_id: t in CHANNEL ? 'channel_' + CHANNEL[t] : null, latch_state: t ? { ...s.latches[t] } : null, seated: !!t && seated(s, t), detected: detectedSlots(s).includes(t) }; };
export const stepsOf = (lesson, scenario) => LESSONS[lesson].steps ?? LESSONS[lesson].cases[scenario];
export const asksOf = (lesson, scenario) => LESSONS[lesson].asks ?? LESSONS[lesson].asksFor?.[scenario] ?? [];
/** The question on screen now, or null while the learner still has something to try first. */
export const askNow = (lesson, scenario, s) => { const l = LESSONS[lesson], w = l.after ?? l.afterFor?.[scenario]; return w && !STEP[w](s) ? null : asksOf(lesson, scenario).find(q => !s.answers[q]) ?? null; };
const count = s => SLOTS.filter(t => s.installed[t]).length, full = s => seatedSlots(s).length === 2;
export const STEP = {
  off: s => !s.power || !!s.seen.off, latches: s => count(s) > 0 || SLOTS.some(t => slotOpen(s, t)), ram1: s => count(s) > 0, press1: s => seatedSlots(s).length > 0, ram2: full, press2: full, boot: s => s.power && count(s) > 0, boot2: s => s.power && full(s), scan1: s => detectedSlots(s).length === 1, scan2: s => detectedSlots(s).length === 2,
  see5: s => !!s.seen.wrong_gen, fit4: s => seated(s, 'cmp_ddr4'), swap: s => full(s) && s.installed.dimma1 === 'dimm_02', swapscan: s => !!s.seen.swapscan,
  d_write: s => !!s.seen.write, d_read: s => !!s.seen.read, d_refresh: s => !!s.seen.refresh, d_lost: s => !!s.seen.lost, ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
/** Fully fitted example: one module in each slot, both ends locked, detection done. */
export function complete() { let s = bare(); SLOTS.forEach((t, i) => { for (const e of ENDS) s = setLatch(s, t, e, true).state; s = tryPlace(s, DIMMS[i], t, 0, true).state; }); return detect(setPower(s, true).state).state; }
export function startOf(lesson, scenario) {
  const s = bare(); if (lesson === 'identify') return s; if (lesson === 'compare') { s.latches.cmp_ddr5 = { left: true, right: true }; s.latches.cmp_ddr4 = { left: true, right: true }; return s; } if (lesson === 'install') return setPower(s, true).state; if (lesson === 'speed' || lesson === 'data') return complete();
  if (lesson === 'first' || lesson === 'second') { for (const t of SLOTS) s.latches[t] = { left: true, right: true }; const n = tryPlace(s, 'dimm_01', 'dimma1', 0, true).state; return lesson === 'first' ? n : detect(setPower(n, true).state).state; }
  const c = complete(); if (scenario === 'loose') { c.pressed.dimmb1.right = false; c.latches.dimmb1.right = true; } else c.fault = 'dimmb1'; return c;
}
