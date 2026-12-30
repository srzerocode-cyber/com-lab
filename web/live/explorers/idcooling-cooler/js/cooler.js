// Pure rules of the lessons: which parts belong together, what must happen first, the turning of the fans and the rating sums.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Board, memory, case and lead length are teaching examples. In every fitting lesson the computer is off and unplugged.
export const COOLER = { name: 'ID-COOLING SE-214-XT V2 PLUS', size_mm: [128, 100, 150], height_mm: 150, mass_g: 680, tdp_rating_w: 220, fans: 2, fan: { model: 'AS-120-K V2', size_mm: [120, 120, 25], rpm: [300, 2000], rpm_tolerance: .1, volts: 12, amps: .13, watts: 1.56, max_airflow_cfm: 58, max_pressure_mmh2o: 1.94, max_noise_dba: 27.2 }, sockets: ['AM4', 'AM5', 'LGA1851', 'LGA1700', 'LGA1200', 'LGA115X'] };
/** The example board has an AM4 socket. Which processor and which mounting parts belong to it. */
export const BOARD = 'am4', CPUS = { am4: 'AM4', am5: 'AM5' }, KITS = { amd: ['AM4', 'AM5'], intel: ['LGA1851', 'LGA1700', 'LGA1200', 'LGA115X'] };
export const LIMITS = [145, 150, 160], SPACES = ['ram', 'vrm', 'panel', 'clips'], FANS = ['in', 'out'], RPMS = [300, 1000, 2000];
/** Two different headers of the example board, and a way to use one header for both fans. What a header can deliver must come from the board manual. */
export const HEADERS = { cpu_fan1: { board: true }, sys_fan1: { board: true }, splitter: { board: false } }, MODES = ['pwm', 'dc', 'unknown'];
export const STAGES = ['cpu', 'interface', 'base', 'pipes', 'fins', 'air'], FLOWS = ['aligned', 'opposed', 'blocked'];
export const LESSONS = {
  platform: { work: 'platform', asks: ['p1'], after: { p1: s => !!s.cpu && !!s.kit }, steps: ['cpu', 'kit', 'p1'] },
  clearance: { work: 'clearance', asks: ['f1'], after: { f1: s => LIMITS.every(l => s.seen['l' + l]) && SPACES.every(k => s.seen[k]) }, steps: ['limits', 'spaces', 'f1'] },
  mount: { work: 'mount', asks: ['m1'], after: { m1: s => s.screws }, steps: ['paste', 'tilt', 'seated', 'screws', 'm1'] },
  orient: { work: 'orient', asks: ['o1'], after: { o1: s => !!s.seen.opposed }, steps: ['opposed', 'o1', 'fans', 'air'] },
  connect: { work: 'connect', asks: ['c1'], after: { c1: () => true }, steps: ['c1', 'splitter', 'plugs', 'unknown'] },
  review: { work: 'review', cases: { lead: { steps: ['plugs', 'checked'] }, reversed: { steps: ['fans', 'air', 'checked'] }, bracket: { steps: ['kit', 'seated', 'screws', 'plugs', 'checked'] }, height: { steps: ['height', 'checked'] } } },
  observe: { run: true, asks: ['v1'], after: { v1: s => !!s.seen.slow }, steps: ['r300', 'r1000', 'r2000', 'slow', 'paused', 'v1'] },
  heat: { run: true, asks: ['h1'], after: { h1: s => STAGES.every(k => s.seen['s_' + k]) }, steps: ['traced', 'h1', 'aligned', 'opposed', 'blocked'] },
};
export const RIGHT = { p1: 'b', f1: 'c', m1: 'a', o1: 'b', c1: 'c', v1: 'a', h1: 'b' };
export const QUESTIONS = Object.fromEntries(Object.entries(RIGHT).map(([q, right]) => [q, { options: ['a', 'b', 'c'], right }]));
export const RUNS = Object.keys(LESSONS).filter(l => LESSONS[l].run), HINTS = 3;

export const bare = () => ({ cpu: 'am4', kit: 'amd', paste: false, tilt: false, seated: false, screws: false, limit: 160, space: null, fan: 'out', on: { in: false, out: false }, clip: { in: false, out: false }, flip: { in: false, out: false }, lead: 'in', target: 'cpu_fan1', plug: { in: null, out: null }, splitter: false, mode: 'pwm', stage: null, flow: 'aligned', checked: false, seen: {}, answers: {} });
export const copy = s => ({ ...s, on: { ...s.on }, clip: { ...s.clip }, flip: { ...s.flip }, plug: { ...s.plug }, seen: { ...s.seen }, answers: { ...s.answers } });
const out = (s, ok, reason, change) => { if (!ok) return { ok, reason, state: s }; const n = copy(s); Object.assign(n, { checked: false }, change); return { ok, reason, state: n }; };
export const mark = (s, what) => { if (s.seen[what]) return s; const n = copy(s); n.seen[what] = true; return n; };
const saw = (r, ...w) => { if (r.ok) for (const k of w) r.state.seen[k] = true; return r; };
const fixed = s => FANS.every(f => s.on[f] && s.clip[f]);

// ---- platform -----------------------------------------------------------------------------------
export const setCpu = (s, cpu) => !CPUS[cpu] ? out(s, false, 'no_match') : s.seated ? out(s, false, 'lift_first') : cpu !== BOARD ? out(s, false, 'cpu_other') : s.cpu === cpu ? out(s, false, 'home') : out(s, true, 'cpu_ok', { cpu });
export const setKit = (s, kit) => !KITS[kit] ? out(s, false, 'no_match') : s.seated ? out(s, false, 'lift_first') : !KITS[kit].includes(CPUS[BOARD]) ? out(s, false, 'kit_other') : s.kit === kit ? out(s, false, 'home') : out(s, true, 'kit_ok', { kit });
/** Matching a named socket is only one condition. It says nothing about heat, room or this board. */
export const socketFit = (socket, kit) => !COOLER.sockets.includes(socket) ? 'unknown' : KITS[kit]?.includes(socket) ? 'match' : 'other_parts';
// ---- room ------------------------------------------------------------------------------------------
/** Positive: free height. Zero: nothing left. Negative: the panel would touch. */
export const clearance = (limit, height = COOLER.height_mm) => { if (!(limit > 0) || !(height > 0)) return null; const d = limit - height; return { margin_mm: d, status: d < 0 ? 'interference' : d === 0 ? 'zero_margin' : 'clear' }; };
export const setLimit = (s, limit) => { if (!LIMITS.includes(limit)) return out(s, false, 'no_match'); return saw(out(s, true, 'limit_' + clearance(limit).status, { limit }), 'l' + limit); };
export const lookAt = (s, space) => !SPACES.includes(space) ? out(s, false, 'no_match') : saw(out(s, true, 'space_' + space, { space }), space);
// ---- mounting ------------------------------------------------------------------------------------------
export const addPaste = s => s.seated ? out(s, false, 'lift_first') : s.paste ? out(s, false, 'home') : out(s, true, 'paste_ok', { paste: true });
export const setTilt = (s, tilt) => s.screws ? out(s, false, 'loosen_first') : s.tilt === tilt ? out(s, false, 'home') : saw(out(s, true, tilt ? 'tilted' : 'level', { tilt }), tilt ? 'tilt' : 'level');
export const seat = s => s.seated ? out(s, false, 'home') : !s.cpu ? out(s, false, 'no_cpu') : !s.kit ? out(s, false, 'no_kit') : !KITS[s.kit].includes(CPUS[BOARD]) ? out(s, false, 'kit_other') : !s.paste ? out(s, false, 'no_paste') : out(s, true, s.tilt ? 'seated_tilted' : 'seated', { seated: true });
export const fasten = s => !s.seated ? out(s, false, 'seat_first') : s.screws ? out(s, false, 'home') : s.tilt ? out(s, false, 'not_level') : out(s, true, 'fastened', { screws: true });
export const lift = s => !s.seated ? out(s, false, 'not_in') : FANS.some(f => s.plug[f]) ? out(s, false, 'unplug_first') : out(s, true, 'lifted', { seated: false, screws: false });
// ---- fans ---------------------------------------------------------------------------------------------------
export const setFan = (s, fan) => !FANS.includes(fan) ? out(s, false, 'no_match') : out(s, true, 'fan_' + fan, { fan });
/** The frame decides the direction. +1 blows from the memory side towards the rear vent, -1 the other way. */
export const direction = (s, fan) => s.flip[fan] ? -1 : 1;
/** Direction of the air only; no amount is implied. */
export const airflow = (s, blocked = false) => !fixed(s) ? 'open' : direction(s, 'in') !== direction(s, 'out') ? 'opposed' : blocked ? 'blocked' : direction(s, 'in') < 0 ? 'backwards' : 'aligned';
export const attach = (s, f = s.fan) => s.on[f] ? out(s, false, 'home') : out(s, true, 'attached', { on: { ...s.on, [f]: true } });
export function clip(s, f = s.fan) { if (!s.on[f]) return out(s, false, 'attach_first'); if (s.clip[f]) return out(s, false, 'home'); const r = out(s, true, 'clipped', { clip: { ...s.clip, [f]: true } }), a = airflow(r.state); if (a === 'opposed') { r.reason = 'air_opposed'; r.state.seen.opposed = true; } else if (a !== 'open') { r.reason = 'air_' + a; } return r; }
export const unclip = (s, f = s.fan) => !s.on[f] ? out(s, false, 'not_in') : s.plug[f] ? out(s, false, 'unplug_first') : out(s, true, 'unclipped', { on: { ...s.on, [f]: false }, clip: { ...s.clip, [f]: false } });
export const flip = (s, f = s.fan) => s.clip[f] || s.on[f] ? out(s, false, 'unclip_first') : out(s, true, 'flipped', { flip: { ...s.flip, [f]: !s.flip[f] } });
/** Swapping plugs or headers never changes the direction. */
export const swapPlug = s => out(s, false, 'plug_no_turn');
// ---- connection ----------------------------------------------------------------------------------------------
export const setLead = (s, lead) => !FANS.includes(lead) ? out(s, false, 'no_match') : out(s, true, 'lead_' + lead, { lead });
export const setTarget = (s, target) => !HEADERS[target] ? out(s, false, 'no_match') : out(s, true, 'target_' + target, { target });
export const setMode = (s, mode) => { if (!MODES.includes(mode)) return out(s, false, 'no_match'); const r = out(s, true, 'mode_' + mode, { mode }); return mode === 'unknown' ? saw(r, 'unknown') : r; };
export const addSplitter = s => s.splitter ? out(s, false, 'home') : Object.values(s.plug).includes('cpu_fan1') ? out(s, false, 'header_busy') : out(s, true, 'splitter_on', { splitter: true, target: 'splitter' });
export function plug(s) {
  const f = s.lead; if (!s.on[f] || !s.clip[f]) return out(s, false, 'clip_first'); if (s.plug[f]) return out(s, false, 'home'); if (s.target === 'splitter' && !s.splitter) return out(s, false, 'no_splitter'); if (s.target === 'cpu_fan1' && s.splitter) return out(s, false, 'header_busy');
  if (s.target !== 'splitter' && Object.values(s.plug).includes(s.target)) return out(s, false, 'header_busy'); return out(s, true, 'plugged_' + s.target, { plug: { ...s.plug, [f]: s.target } });
}
export const unplug = (s, f = s.lead) => s.plug[f] ? out(s, true, 'unplugged', { plug: { ...s.plug, [f]: null } }) : out(s, false, 'not_in');
/** Whether the speed can be set is only known for a header whose manual says PWM. Nothing is guessed. */
export const control = mode => mode === 'pwm' ? 'pwm' : 'unknown';
/** Plain sums of the published ratings. Not a measurement and not the heat the cooler can move. */
export const ratings = (n = COOLER.fans) => ({ amps: +(n * COOLER.fan.amps).toFixed(4), watts: +(n * COOLER.fan.watts).toFixed(4), volts: COOLER.fan.volts });
export const loadOn = s => { const n = target => FANS.filter(f => s.plug[f] === target).length; return { cpu_fan1: ratings(n('cpu_fan1') + n('splitter')).amps, sys_fan1: ratings(n('sys_fan1')).amps }; };
// ---- turning -----------------------------------------------------------------------------------------------------
export const phaseAt = (rpm, seconds, rate = 1) => rpm * 2 * Math.PI / 60 * seconds * rate;
export const turnTime = (rpm, rate = 1) => rpm > 0 && rate > 0 ? 60 / rpm / rate : null;
export const speedOk = rpm => Number.isFinite(rpm) && rpm >= COOLER.fan.rpm[0] && rpm <= COOLER.fan.rpm[1];
export const setStage = (s, stage) => !STAGES.includes(stage) ? out(s, false, 'no_match') : saw(out(s, true, 'stage_' + stage, { stage }), 's_' + stage);
export function setFlow(s, flow) { if (!FLOWS.includes(flow)) return out(s, false, 'no_match'); return saw(out(s, true, 'flow_' + flow, { flow, stage: 'air', flip: { in: false, out: flow === 'opposed' } }), 'f_' + flow); }
// ---- check ----------------------------------------------------------------------------------------------------------
/** First thing that is still wrong in the example. Passing is not a certificate for a real computer. */
export function firstIssue(s) { if (s.kit !== 'amd') return 'miss_kit'; if (!s.seated) return 'miss_seat'; if (!s.screws) return 'miss_screws'; if (clearance(s.limit).status === 'interference') return 'miss_height'; if (!fixed(s)) return 'miss_clip'; if (airflow(s) !== 'aligned') return 'miss_air'; if (!s.plug.in || !s.plug.out) return 'miss_plug'; return null; }
export const check = s => { const i = firstIssue(s); return i ? { ok: false, reason: i, state: s } : out(s, true, 'check_ok', { checked: true }); };
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }
export const specOf = (lesson, c) => ({ ...LESSONS[lesson], ...(LESSONS[lesson].cases?.[c] ?? {}) });
const seen = k => s => !!s.seen[k];
export const STEP = {
  cpu: s => s.cpu === BOARD, kit: s => s.kit === 'amd', limits: s => LIMITS.every(l => s.seen['l' + l]), spaces: s => SPACES.every(k => s.seen[k]), paste: s => s.paste, tilt: seen('tilt'), seated: s => s.seated && !s.tilt, screws: s => s.screws, opposed: s => !!s.seen.opposed || !!s.seen.f_opposed, fans: fixed, air: s => airflow(s) === 'aligned', splitter: s => s.splitter || Object.values(s.plug).filter(p => p && p !== 'splitter').length === 2, plugs: s => !!s.plug.in && !!s.plug.out, unknown: seen('unknown'), height: s => clearance(s.limit).status !== 'interference', checked: s => s.checked,
  traced: s => STAGES.every(k => s.seen['s_' + k]), aligned: seen('f_aligned'), blocked: seen('f_blocked'), ...Object.fromEntries(['r300', 'r1000', 'r2000', 'slow', 'paused'].map(k => [k, seen(k)])), ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
const FITTED = { paste: true, seated: true, screws: true, on: { in: true, out: true }, clip: { in: true, out: true } };
export const complete = () => ({ ...bare(), ...FITTED, on: { ...FITTED.on }, clip: { ...FITTED.clip }, splitter: true, target: 'splitter', plug: { in: 'splitter', out: 'splitter' } });
export function startOf(lesson, c) {
  const f = { ...bare(), ...FITTED, on: { ...FITTED.on }, clip: { ...FITTED.clip } };
  if (lesson === 'platform') return { ...bare(), cpu: null, kit: null }; if (lesson === 'clearance') return complete(); if (lesson === 'mount') return bare();
  if (lesson === 'orient') return { ...bare(), paste: true, seated: true, screws: true, on: { in: true, out: true }, clip: { in: true, out: false }, flip: { in: false, out: true }, fan: 'out' };
  if (lesson === 'connect') return { ...f, mode: 'pwm' };
  if (lesson === 'review') { const a = complete(); return { lead: { ...a, plug: { in: 'splitter', out: null }, lead: 'out' }, reversed: { ...a, flip: { in: false, out: true }, plug: { in: 'splitter', out: null }, fan: 'out', lead: 'out' }, bracket: { ...bare(), kit: null, paste: true, on: { ...FITTED.on }, clip: { ...FITTED.clip } , splitter: true, target: 'splitter' }, height: { ...a, limit: 145 } }[c]; }
  return complete();
}
