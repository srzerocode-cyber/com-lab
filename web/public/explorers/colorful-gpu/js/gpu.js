// Pure rules of the lessons: what must happen first, and what the example computer shows.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Case lengths, panel heights and the room for the lead are teaching examples. Nothing here reads or changes a real computer.
export const CARD = { name: 'COLORFUL iGame GeForce RTX 5070 Ti Ultra W OC SFF 16GB', length_mm: 300.5, height_mm: 120, thickness_mm: 50, vram_gb: 16, bus_bits: 256, data_rate_gbps: 28, tgp_w: 300, system_w: 750, clocks: { default: [2295, 2452], turbo: [2295, 2497] }, pcie: { gen: 5, lanes: 16 } };
export const bandwidth = (rate = CARD.data_rate_gbps, bits = CARD.bus_bits) => rate * bits / 8;
export const clockGap = () => CARD.clocks.turbo[1] - CARD.clocks.default[1];
/** What both ends agree on. It says nothing about frame rate. */
export const link = hostGen => ({ gen: Math.min(CARD.pcie.gen, hostGen), lanes: CARD.pcie.lanes });
export const EXAMPLE = { lengths: [290, 320], radiator_mm: 30, panels: { low: 150, tall: 172 }, lead_room_mm: 47, free_slots: 3, slot_pitch_mm: 20.32 };
export const PORTS = ['dp_1', 'dp_2', 'dp_3', 'hdmi_1', 'board'], SLOTS = ['e2', 'e1'], LEADS = ['gpu', 'cpu'], SCREWS = 2, kind = port => port?.startsWith('dp') ? 'dp' : port ? 'hdmi' : null;
export const LESSONS = {
  fit: { scene: 'case', work: 'fit', asks: ['f1'], after: { f1: s => !!s.seen.panel }, steps: ['short', 'long', 'rad', 'panel', 'f1', 'allok'] },
  seat: { scene: 'case', work: 'seat', steps: ['off', 'slot', 'seated', 'screws'] },
  power: { scene: 'case', work: 'power', steps: ['lead', 'route', 'full', 'start'] },
  display: { scene: 'desk', work: 'display', steps: ['cable', 'pic_dp', 'pic_hdmi'] },
  trouble: { work: 'fix', cases: { long: { scene: 'case', work: 'seat', steps: ['longcase', 'seated'] }, partial: { scene: 'case', work: 'power', steps: ['full', 'start'] }, nopower: { scene: 'case', work: 'power', steps: ['full', 'start'] }, input: { scene: 'desk', work: 'display', steps: ['picture'] }, board: { scene: 'desk', work: 'display', steps: ['cable', 'picture'] } } },
  fans: { scene: 'card', run: true, steps: ['low', 'high', 'slow', 'light', 'stop'] },
  frame: { scene: 'card', run: true, steps: ['commands', 'vertices', 'raster', 'shading', 'store', 'display', 'wire', 'camera'] },
  profiles: { scene: 'card', run: true, asks: ['p1', 'm1'], after: { p1: s => !!(s.seen.default && s.seen.turbo), m1: s => !!(s.seen.gen3 && s.seen.gen5) }, steps: ['default', 'turbo', 'p1', 'gen3', 'gen5', 'm1'] },
};
export const QUESTIONS = Object.fromEntries(['f1', 'p1', 'm1'].map(q => [q, { options: ['a', 'b', 'c'], right: 'b' }]));
export const RUNS = Object.keys(LESSONS).filter(l => LESSONS[l].run), HINTS = 3;

export const bare = () => ({ on: false, len: 320, rad: false, panel: 'tall', slot: 'e2', seated: false, screws: 0, lead: 'gpu', blocked: false, plug: 0, port: 'dp_1', cable: null, input: 'dp', host: 3, profile: 'default', seen: {}, answers: {} });
export const copy = s => ({ ...s, seen: { ...s.seen }, answers: { ...s.answers } });
/** Every check is separate. Passing the length alone never approves the card. */
export function fit(s) {
  const free = s.len - (s.rad ? EXAMPLE.radiator_mm : 0), spare = +(free - CARD.length_mm).toFixed(1), head = EXAMPLE.panels[s.panel], slots = Math.ceil(CARD.thickness_mm / EXAMPLE.slot_pitch_mm);
  const r = { free_mm: free, spare_mm: spare, length: spare >= 0, card_height: head >= CARD.height_mm, lead: head >= CARD.height_mm + EXAMPLE.lead_room_mm, thickness: slots <= EXAMPLE.free_slots, slots_needed: slots }; r.ok = r.length && r.card_height && r.lead && r.thickness; return r;
}
export const powered = s => s.lead === 'gpu' && s.plug === 2, secured = s => s.seated && s.screws === SCREWS;
/** off: computer off. none: no lead on a card output. input: lead and monitor input differ. ok: picture shown. */
export const signal = s => !s.on ? 'off' : !s.cable ? 'none' : s.cable === 'board' ? 'board' : kind(s.cable) !== s.input ? 'input' : 'ok';
export const readout = s => ({ fit: fit(s), seated: s.seated, secured: secured(s), powered: powered(s), on: s.on, signal: signal(s), link: link(s.host) });
const out = (s, ok, reason, change) => { if (!ok) return { ok, reason, state: s }; const n = copy(s); Object.assign(n, change); return { ok, reason, state: look(n) }; };
/** Notes what the learner has already seen in the fitting lesson and on the monitor. */
function look(n) { const f = fit(n); if (n.seen.fitting) { if (!f.length && !n.rad) n.seen.short = true; if (f.length) n.seen.long = true; if (n.rad && !f.length && n.len === 320) n.seen.rad = true; if (f.length && !f.lead) n.seen.panel = true; } const g = signal(n); if (g === 'ok') n.seen['pic_' + n.input] = true; return n; }

/** Changes the example case and says what now decides the fit. */
function fits(s, change) { const r = out(s, true, 'x', change), f = fit(r.state); r.reason = f.ok ? 'fit_ok' : f.length ? 'fit_lead' : r.state.rad && f.spare_mm + EXAMPLE.radiator_mm >= 0 ? 'fit_rad' : 'fit_long'; return r; }
export const setLen = (s, len) => !EXAMPLE.lengths.includes(len) ? out(s, false, 'no_match') : s.seated && s.plug ? out(s, false, 'unplug_first') : s.on ? out(s, false, 'computer_on') : fits(s, { len, ...(s.seen.fitting ? {} : { seated: false, screws: 0 }) });
export const setRad = (s, rad) => fits(s, { rad });
export const setPanel = (s, panel) => !(panel in EXAMPLE.panels) ? out(s, false, 'no_match') : fits(s, { panel });
export function setOn(s, on) { if (!on) return out(s, true, 'off', { on: false }); if (!s.seated) return out(s, false, 'seat_first'); if (s.screws < SCREWS) return out(s, false, 'screws_first'); if (!s.plug) return out(s, false, 'no_power'); if (!powered(s)) return out(s, false, 'partial'); return out(s, true, 'started', { on: true }); }
export const setSlot = (s, slot) => !SLOTS.includes(slot) ? out(s, false, 'no_match') : s.seated ? out(s, false, 'take_out_first') : out(s, true, 'slot_' + slot, { slot });
/** Order of checks: computer off, slot free, full-length slot, room in the case. `taken` marks a slot that already holds a card. */
export const seat = (s, taken = false) => s.on ? out(s, false, 'computer_on') : s.seated ? out(s, false, 'home') : taken ? out(s, false, 'occupied') : s.slot !== 'e2' ? out(s, false, 'short_slot') : !fit(s).length ? out(s, false, 'too_long') : out(s, true, 'seated', { seated: true });
export const screw = s => s.on ? out(s, false, 'computer_on') : !s.seated ? out(s, false, 'seat_first') : s.screws >= SCREWS ? out(s, false, 'home') : out(s, true, s.screws + 1 === SCREWS ? 'secured' : 'screw', { screws: s.screws + 1 });
export const unscrew = s => s.on ? out(s, false, 'computer_on') : !s.screws ? out(s, false, 'no_screws') : out(s, true, 'unscrewed', { screws: 0 });
export const takeOut = s => s.on ? out(s, false, 'computer_on') : !s.seated ? out(s, false, 'not_in') : s.plug || s.cable && s.cable !== 'board' ? out(s, false, 'unplug_first') : s.screws ? out(s, false, 'unscrew_first') : out(s, true, 'taken_out', { seated: false });
export const setLead = (s, lead) => !LEADS.includes(lead) ? out(s, false, 'no_match') : s.plug ? out(s, false, 'unplug_first') : out(s, true, 'lead_' + lead, { lead });
export const clearRoute = s => s.blocked ? out(s, true, 'cleared', { blocked: false }) : out(s, false, 'nothing_there');
/** One push starts the plug, the second seats it. A half-seated plug never counts as connected. */
export const pushPlug = s => s.on ? out(s, false, 'computer_on') : !s.seated ? out(s, false, 'seat_first') : s.plug === 2 ? out(s, false, 'home') : s.lead !== 'gpu' ? out(s, false, 'wrong_lead') : s.blocked ? out(s, false, 'route_blocked') : out(s, true, s.plug ? 'latched' : 'half_in', { plug: s.plug + 1 });
export const pullPlug = s => s.on ? out(s, false, 'computer_on') : !s.plug ? out(s, false, 'not_in') : out(s, true, 'plug_out', { plug: 0 });
export const setPort = (s, port) => !PORTS.includes(port) ? out(s, false, 'no_match') : s.cable ? out(s, false, 'cable_first') : out(s, true, 'port_' + kind(port) + (port === 'board' ? '_board' : ''), { port });
export const plugCable = s => s.cable ? out(s, false, 'home') : after(out(s, true, 'x', { cable: s.port }));
export const pullCable = s => !s.cable ? out(s, false, 'not_in') : out(s, true, 'cable_out', { cable: null });
export const setInput = (s, input) => !['dp', 'hdmi'].includes(input) ? out(s, false, 'no_match') : after(out(s, true, 'x', { input }));
const after = r => ({ ...r, reason: 'sig_' + signal(r.state) });
export const setHost = (s, gen) => ![3, 5].includes(gen) ? out(s, false, 'no_match') : see(s, 'gen' + gen, { host: gen }, 'gen' + gen);
export const setProfile = (s, p) => !(p in CARD.clocks) ? out(s, false, 'no_match') : see(s, p, { profile: p }, 'prof_' + p);
function see(s, what, change, reason) { const r = out(s, true, reason, change); r.state.seen[what] = true; return r; }
export const mark = (s, what) => { if (s.seen[what]) return s; const n = copy(s); n.seen[what] = true; return n; };
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }

export const specOf = (lesson, c) => ({ ...LESSONS[lesson], ...(LESSONS[lesson].cases?.[c] ?? {}) });
const seen = k => s => !!s.seen[k];
export const STEP = {
  off: s => !s.on, slot: s => s.slot === 'e2', seated: s => s.seated, screws: secured, lead: s => s.lead === 'gpu', route: s => !s.blocked, full: powered, start: s => s.on, cable: s => !!s.cable && s.cable !== 'board', picture: s => signal(s) === 'ok', longcase: s => fit(s).length, allok: s => fit(s).ok && !!s.answers.f1,
  ...Object.fromEntries(['short', 'long', 'rad', 'panel', 'pic_dp', 'pic_hdmi', 'low', 'high', 'slow', 'light', 'stop', 'commands', 'vertices', 'raster', 'shading', 'store', 'display', 'wire', 'camera', 'default', 'turbo', 'gen3', 'gen5'].map(k => [k, seen(k)])), ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
export const complete = (on = false) => ({ ...bare(), seated: true, screws: SCREWS, plug: 2, cable: 'dp_1', on });
export function startOf(lesson, c) {
  if (lesson === 'fit') return { ...bare(), len: 290, panel: 'low', seen: { fitting: true, short: true } }; if (lesson === 'seat') return { ...bare(), on: true, slot: 'e1' };
  if (lesson === 'power') return { ...bare(), seated: true, screws: SCREWS, lead: 'cpu', blocked: true }; if (lesson === 'display') return { ...complete(true), cable: null, input: 'hdmi' };
  if (lesson === 'trouble') return { long: { ...bare(), len: 290 }, partial: { ...complete(), plug: 1 }, nopower: { ...complete(), plug: 0 }, input: { ...complete(true), input: 'hdmi' }, board: { ...complete(true), cable: 'board', port: 'board', input: 'hdmi' } }[c]; return lesson === 'profiles' ? { ...bare(), seen: { default: true, gen3: true } } : bare();
}
