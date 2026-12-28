// Pure rules for the memory lessons: what fits where, in which direction, and what must happen first.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Published kit values only. Nothing here is a measurement, and no result is promised for a real computer.
export const KIT = { modules: 2, module_gb: 32, total_gb: 64, spd: { rate: 4800, volt: '1.10', timing: null }, xmp: { rate: 6000, volt: '1.40', timing: [30, 40, 40, 96] } };
/** Two transfers per clock, so the clock is half the data rate. */
export const clockMHz = rate => rate / 2;
export const cycleNs = rate => 1000 / clockMHz(rate);
/** Nominal column access time of the published profile. Not a measured latency. */
export const casNs = (rate, cl) => cl * cycleNs(rate);
/** Theoretical peak of one 64-bit channel (two 32-bit subchannels) in GB/s. */
export const peakGBs = (rate, channels = 1) => rate * 8 / 1000 * channels;

export const SLOTS = ['slot_1', 'slot_2', 'slot_3', 'slot_4'], CHANNEL = { slot_1: 'a', slot_2: 'a', slot_3: 'b', slot_4: 'b' }, PREFERRED = ['slot_2', 'slot_4'], ENDS = ['left', 'right'];
export const DIMMS = ['dimm_01', 'dimm_02'];
/** fits: allowed targets. start: direction on the bench, 0 is the only one that enters. */
export const PARTS = { dimm_01: { gen: 'DDR5', fits: [...SLOTS, 'cmp_ddr5'], start: 1 }, dimm_02: { gen: 'DDR5', fits: [...SLOTS, 'cmp_ddr5'], start: 0 }, context_ddr4_module: { gen: 'DDR4', fits: ['cmp_ddr4'], start: 0 } };
export const TARGETS = { ...Object.fromEntries(SLOTS.map(s => [s, 'context_' + s])), cmp_ddr5: 'context_compare_ddr5', cmp_ddr4: 'context_compare_ddr4' };
/** quick: the exercise is about something else, so a placed module is pressed home at once. */
export const LESSONS = {
  kit: { scene: 'kit', parts: [], targets: [], asks: ['k1', 'k2', 'k3', 'k4'], steps: ['k1', 'k2', 'k3', 'k4'] },
  compare: { scene: 'compare', parts: ['dimm_01', 'context_ddr4_module'], targets: ['cmp_ddr5', 'cmp_ddr4'], quick: true, steps: ['fit5', 'fit4'] },
  install: { scene: 'board', parts: DIMMS, targets: SLOTS, steps: ['off', 'latches', 'ram1', 'press1', 'ram2', 'press2', 'boot'] },
  channels: { scene: 'board', parts: DIMMS, targets: SLOTS, quick: true, steps: ['one', 'dual'] },
  trouble: { scene: 'board', parts: DIMMS, targets: SLOTS, cases: { loose: ['off', 'press2', 'boot'], profile: ['t1', 'xmp'] }, asksFor: { profile: ['t1'] } },
  profile: { scene: 'board', parts: [], targets: [], steps: [] },
};
export const QUESTIONS = { k1: { options: ['a', 'b', 'c'], right: 'b' }, k2: { options: ['a', 'b', 'c'], right: 'b' }, k3: { options: ['a', 'b'], right: 'b' }, k4: { options: ['a', 'b', 'c'], right: 'c' }, t1: { options: ['a', 'b', 'c'], right: 'b' } };
export const PROFILES = ['spd', 'xmp'], HOSTS = ['ok', 'unsupported', 'unknown'];

const slotMap = v => Object.fromEntries([...SLOTS, 'cmp_ddr5', 'cmp_ddr4'].map(s => [s, { left: v, right: v }]));
export const bare = () => ({ power: false, latches: slotMap(false), installed: {}, pressed: {}, profile: 'spd', host: 'ok', answers: {} });
export const copy = s => ({ ...s, latches: Object.fromEntries(Object.entries(s.latches).map(([k, v]) => [k, { ...v }])), pressed: Object.fromEntries(Object.entries(s.pressed).map(([k, v]) => [k, { ...v }])), installed: { ...s.installed }, answers: { ...s.answers } });
export const where = (s, part) => Object.keys(s.installed).find(t => s.installed[t] === part) ?? null;
export const slotOpen = (s, t) => s.latches[t].left && s.latches[t].right;
export const seated = (s, t) => !!s.installed[t] && s.pressed[t].left && s.pressed[t].right;
export const seatedSlots = s => SLOTS.filter(t => seated(s, t));
export const channelsUsed = s => [...new Set(seatedSlots(s).map(t => CHANNEL[t]))];

/** Order of checks: power, memory generation, free slot, latches, direction. Never changes the module's direction. */
export function check(s, part, target, orient = 0) {
  const p = PARTS[part]; if (!p || !(target in TARGETS)) return { ok: false, reason: 'no_match' }; if (where(s, part)) return { ok: false, reason: 'already' }; if (s.power) return { ok: false, reason: 'power_on' };
  if (!p.fits.includes(target)) return { ok: false, reason: p.gen === 'DDR4' ? 'wrong_ddr4' : 'wrong_ddr5' }; if (s.installed[target]) return { ok: false, reason: 'occupied' };
  if (!slotOpen(s, target)) return { ok: false, reason: 'latches_closed' }; if (orient % 2) return { ok: false, reason: 'ram_notch', orientation: 'wrong' }; return { ok: true, reason: 'resting', orientation: 'ok' };
}
const outcome = (s, t) => !seated(s, t) ? 'half' : /^cmp/.test(t) ? 'fits' : seatedSlots(s).length < 2 ? (PREFERRED.includes(t) ? 'seated_one' : 'seated_other') : channelsUsed(s).length < 2 ? 'same_channel' : seatedSlots(s).every(x => PREFERRED.includes(x)) ? 'dual' : 'dual_other';
/** Returns { ok, reason, state }. The given state is never modified, so a cancelled attempt leaves everything seated. */
export function tryPlace(s, part, target, orient = 0, quick = false) {
  const r = check(s, part, target, orient); if (!r.ok) return { ...r, state: s }; const n = copy(s); n.installed[target] = part; n.pressed[target] = { left: quick, right: quick }; if (quick) n.latches[target] = { left: false, right: false }; return { ...r, reason: quick ? outcome(n, target) : 'resting', state: n };
}
export function tryPress(s, target, end) {
  if (!s.installed[target]) return { ok: false, reason: 'not_installed', state: s }; if (s.power) return { ok: false, reason: 'power_on', state: s }; if (s.pressed[target][end]) return { ok: false, reason: 'pressed', state: s };
  const n = copy(s); n.pressed[target][end] = true; n.latches[target][end] = false; return { ok: true, reason: outcome(n, target), state: n };
}
export function tryRemove(s, part, quick = false) {
  const t = where(s, part); if (!t) return { ok: false, reason: 'not_installed', state: s }; if (s.power) return { ok: false, reason: 'power_on', state: s }; if (!quick && !slotOpen(s, t)) return { ok: false, reason: 'latches_closed', state: s };
  const n = copy(s); delete n.installed[t]; delete n.pressed[t]; n.latches[t] = { left: true, right: true }; return { ok: true, reason: 'removed', state: n };
}
/** Opening a latch frees that end of a seated module. A latch never pushes a module down by itself. */
export function setLatch(s, slot, end, open) {
  if (!s.latches[slot]) return { ok: false, reason: 'no_match', state: s }; if (s.power) return { ok: false, reason: 'power_on', state: s }; if (!open && s.installed[slot] && !s.pressed[slot][end]) return { ok: false, reason: 'press_end', state: s };
  const n = copy(s); n.latches[slot][end] = open; if (open && n.installed[slot]) n.pressed[slot][end] = false; return { ok: true, reason: open ? 'latch_open' : 'latch_closed', state: n };
}
export function setPower(s, on) { const n = copy(s); n.power = on; const c = Object.keys(s.installed).filter(t => SLOTS.includes(t)).length; return { ok: true, reason: !on ? 'power_off' : !c ? 'boot_empty' : seatedSlots(s).length < c ? 'boot_loose' : c < KIT.modules ? 'boot_one' : 'boot_ok', state: n }; }
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }
/** Requested, training and achieved are separate things. An unknown system stays unknown. */
export function train(profile, host) {
  const requested = KIT[profile].rate; if (profile === 'spd') return { requested, training: 'default', achieved: requested };
  return { ok: { requested, training: 'passed', achieved: requested }, unsupported: { requested, training: 'failed', achieved: KIT.spd.rate }, unknown: { requested, training: 'unknown', achieved: null } }[host];
}
/** What the example computer in the drawing would list. */
export function readout(s) {
  const n = SLOTS.filter(t => s.installed[t]).length, k = seatedSlots(s).length, t = train(s.profile, s.host); return { installed_gb: n * KIT.module_gb, detected_gb: s.power ? k * KIT.module_gb : null, channels: channelsUsed(s).length, ...t, rate: s.power && k ? t.achieved : null };
}
export const stepsOf = (lesson, scenario) => LESSONS[lesson].steps ?? LESSONS[lesson].cases[scenario];
export const asksOf = (lesson, scenario) => LESSONS[lesson].asks ?? LESSONS[lesson].asksFor?.[scenario] ?? [];
const count = s => SLOTS.filter(t => s.installed[t]).length, full = s => count(s) === 2 && seatedSlots(s).length === 2;
export const STEP = {
  off: s => !s.power || full(s), latches: s => count(s) > 0 || PREFERRED.some(t => slotOpen(s, t)), ram1: s => count(s) > 0, press1: s => seatedSlots(s).length > 0, ram2: s => count(s) > 1, press2: full, boot: s => s.power && full(s),
  one: s => seatedSlots(s).length > 0, dual: s => channelsUsed(s).length === 2, fit5: s => seated(s, 'cmp_ddr5'), fit4: s => seated(s, 'cmp_ddr4'), xmp: s => s.power && s.profile === 'xmp' && train(s.profile, s.host).achieved === KIT.xmp.rate, ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
/** Fully fitted example: preferred slots, both ends locked. */
export function complete() { let s = bare(); PREFERRED.forEach((t, i) => { for (const e of ENDS) s = setLatch(s, t, e, true).state; s = tryPlace(s, DIMMS[1 - i], t, 0, true).state; }); s.power = true; return s; }
export function startOf(lesson, scenario) {
  const s = bare(); if (lesson === 'kit') return { ...s, power: true }; if (lesson === 'compare') { s.latches.cmp_ddr5 = { left: true, right: true }; s.latches.cmp_ddr4 = { left: true, right: true }; return s; } if (lesson === 'install') return { ...s, power: true }; if (lesson === 'profile') return complete();
  if (lesson === 'channels') { for (const t of SLOTS) s.latches[t] = { left: true, right: true }; return tryPlace(s, 'dimm_01', 'slot_2', 0, true).state; }
  const c = complete(); if (scenario === 'loose') { c.pressed.slot_4.right = false; c.latches.slot_4.right = true; } return c;
}
