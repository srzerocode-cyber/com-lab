// Pure rules of the lessons: board and standoffs, room for parts, cable openings, fan and light plugs, air and roof cooling.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Board, card, cooler, supply, drive and cables are teaching examples. In every fitting lesson the computer is off and unplugged.
export const CASE = { name: 'NZXT S5 RGB Deluxe Black', code: 'CC-S51FB-D1', ean: '5056547208336', size_mm: [210, 423, 482], mass_kg: 6.44, volume_l: 42.8, slots: 7, bays: { '2.5': 1, '3.5': 1 }, fan: { rpm: 1500, tolerance: 200, motor: '4-pin PWM', light: '5 V 3-pin ARGB' }, units: { side: { fans: 3, cfm_each: 50.46, way: 'in' }, bottom: { fans: 1, cfm_each: 50.46, way: 'in' }, rear: { fans: 1, cfm_each: 58.53, way: 'out' } }, controller: false };
/** Published upper limits, and our own example parts. "over" is one step beyond each limit. */
export const PARTS = { gpu: { limit: 415, own: 300.5, over: 416 }, cooler: { limit: 162, own: 150, over: 163 }, psu: { limit: 200, own: 140, over: 201 } }, FITS = Object.keys(PARTS), SIZES = ['own', 'over'];
export const FACTORY = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9'], EXTRA = ['M1', 'M2', 'M3'];
/** Holes of each example board that meet a place on the tray. The micro-ATX board is our model of the MSI A520M-A PRO. */
export const BOARDS = { matx: { holes: ['A1', 'A2', 'A4', 'A5', 'M1', 'M3'], area: ['A1', 'A2', 'A4', 'A5', 'M1', 'M2', 'M3'], size: [236, 200] }, atx: { holes: FACTORY, area: [...FACTORY, ...EXTRA], size: [304.8, 243.84] }, itx: { holes: ['A1', 'A2', 'A4', 'A5'], area: ['A1', 'A2', 'A4', 'A5'], size: [170, 170] }, back: { holes: FACTORY, area: [...FACTORY, ...EXTRA], size: [304.8, 243.84], rear_connectors: true } };
export const OPENINGS = ['top', 'middle', 'bottom', 'under'];
export const CABLES = { atx: { via: 'middle' }, cpu: { via: 'top' }, gpu: { via: 'middle' }, sata_power: { via: 'under', from: 'psu' }, sata_data: { via: 'bottom', from: 'board' }, f_panel: { via: 'bottom' }, usb_a: { via: 'bottom' }, audio: { via: 'bottom' } }, LEADS = Object.keys(CABLES), ENDS = ['board', 'psu'];
export const UNITS = ['side', 'bottom', 'rear'], KINDS = ['pwm', 'argb'], PORTS = ['pwm', 'argb', 'rgb12'], LIGHTS = ['off', 'static', 'gradient'];
/** Headers of our board model. Another board needs its own manual. */
export const A520M = { fan_headers: ['CPU_FAN1', 'SYS_FAN1'], argb_5v: 0, front_usb_c: 0, socket: 'AM4', memory: 'DDR4' };
export const VENTS = ['side', 'bottom'], RPMS = [1300, 1500, 1700];
export const ROOF = { max_stack: 53, ram_below: 52, fan_t: 25, rads: [27, 30], rams: [48, 52], layouts: ['r360', 'f140', 'r280'] };
export const LESSONS = {
  board: { work: 'board', asks: ['b1'], after: { b1: s => s.placed }, steps: ['back', 'posts', 'placed', 'b1'] },
  fit: { work: 'fit', asks: ['f1'], after: { f1: s => FITS.every(p => s.in[p]) }, steps: ['over', 'slots', 'gpu', 'cooler', 'psu', 'f1'] },
  route: { work: 'route', asks: ['r1'], after: { r1: s => s.shut }, steps: ['power', 'drive', 'front', 'tied', 'shut', 'r1'] },
  fans: { work: 'fans', asks: ['p1'], after: { p1: () => true }, steps: ['p1', 'pwm', 'argb', 'host', 'glow'] },
  roof: { work: 'roof', asks: ['c1'], after: { c1: s => !!s.seen.r360 }, steps: ['r360', 'c1', 'swap', 'f140'] },
  review: { work: 'review', cases: { panel: { steps: ['tied', 'shut', 'checked'], scope: ['wiring'] }, light: { steps: ['pwm', 'argb', 'checked'], scope: ['wiring'] }, post: { steps: ['posts', 'placed', 'checked'], scope: ['fit'] }, roof: { steps: ['r360', 'checked'], scope: ['roof'] } } },
  air: { run: true, asks: ['a1'], after: { a1: s => VENTS.every(v => s.seen['b_' + v]) }, steps: ['ran', 'slow', 'paused', 'b_side', 'b_bottom', 'free', 'a1'] },
};
export const RIGHT = { b1: 'b', f1: 'c', r1: 'b', p1: 'c', c1: 'a', a1: 'c' };
export const QUESTIONS = Object.fromEntries(Object.entries(RIGHT).map(([q, right]) => [q, { options: ['a', 'b', 'c'], right }]));
export const RUNS = Object.keys(LESSONS).filter(l => LESSONS[l].run), HINTS = 3, SCOPES = ['fit', 'roof', 'wiring', 'system'];

const all = (keys, v) => Object.fromEntries(keys.map(k => [k, v]));
export const bare = () => ({ board: null, turned: false, posts: all(EXTRA, false), placed: false, slots: false, part: 'gpu', size: 'own', in: all(FITS, false), cable: 'atx', via: null, from: null, laid: all(LEADS, false), tied: false, shut: false, unit: 'side', lead: 'pwm', port: 'pwm', pwm: all(UNITS, false), argb: all(UNITS, false), power: false, light: 'static', block: all(VENTS, false), layout: 'r360', rad: 27, ram: 48, roof: null, checked: false, seen: {}, answers: {} });
const DEEP = ['posts', 'in', 'laid', 'pwm', 'argb', 'block', 'seen', 'answers'];
export const copy = s => ({ ...s, ...Object.fromEntries(DEEP.map(k => [k, { ...s[k] }])) });
const out = (s, ok, reason, change) => { if (!ok) return { ok, reason, state: s }; const n = copy(s); Object.assign(n, { checked: false }, change); return { ok, reason, state: n }; };
export const mark = (s, what) => { if (s.seen[what]) return s; const n = copy(s); n.seen[what] = true; return n; };
const saw = (r, ...w) => { if (r.ok) for (const k of w) r.state.seen[k] = true; return r; };
const none = s => out(s, false, 'no_match'), home = s => out(s, false, 'home');

// ---- board and standoffs ----------------------------------------------------------------------------
/** Standoffs that are missing under a hole, and those that would touch the board where it has no hole. */
export function postCheck(board, posts) { const B = BOARDS[board], up = [...FACTORY, ...EXTRA.filter(p => posts[p])]; return { missing: B.holes.filter(h => !up.includes(h)), stray: up.filter(h => B.area.includes(h) && !B.holes.includes(h)) }; }
export const setBoard = (s, b) => !BOARDS[b] ? none(s) : s.placed ? out(s, false, 'lift_first') : s.board === b ? home(s) : saw(out(s, true, 'board_' + b, { board: b }), 'try_' + b);
export const turn = s => s.placed ? out(s, false, 'lift_first') : out(s, true, s.turned ? 'turned_ok' : 'turned', { turned: !s.turned });
export const setPost = (s, p) => !EXTRA.includes(p) ? none(s) : s.placed ? out(s, false, 'lift_first') : out(s, true, s.posts[p] ? 'post_out' : 'post_in', { posts: { ...s.posts, [p]: !s.posts[p] } });
export function place(s) { if (s.placed) return home(s); if (!s.board) return out(s, false, 'no_board'); if (BOARDS[s.board].rear_connectors) return out(s, false, 'back_no'); if (s.turned) return out(s, false, 'turned_no'); const q = postCheck(s.board, s.posts); if (q.stray.length) return out(s, false, 'post_stray'); if (q.missing.length) return out(s, false, 'post_missing'); return out(s, true, 'placed', { placed: true }); }
export const lift = s => s.placed ? out(s, true, 'lifted', { placed: false }) : out(s, false, 'not_in');
// ---- room -------------------------------------------------------------------------------------------
/** Margin to the published limit. It says nothing about cables, a front radiator or whether the panel closes. */
export const margin = (part, size) => { const p = PARTS[part], v = typeof size === 'number' ? size : p[size]; if (!(v > 0)) return null; const d = +(p.limit - v).toFixed(2); return { size_mm: v, limit_mm: p.limit, margin_mm: d, status: d < 0 ? 'over' : d === 0 ? 'zero' : 'clear' }; };
export const setPart = (s, part) => !PARTS[part] ? none(s) : out(s, true, 'part_' + part, { part, size: 'own' });
export const setSize = (s, size) => !SIZES.includes(size) ? none(s) : s.in[s.part] ? out(s, false, 'out_first') : size === 'over' ? saw(out(s, true, 'size_over', { size }), 'over') : out(s, true, 'size_own', { size });
export const openSlots = s => s.slots ? home(s) : out(s, true, 'slots_open', { slots: true });
export const fitIn = s => { const p = s.part; if (s.in[p]) return home(s); if (margin(p, s.size).status === 'over') return out(s, false, 'over_' + p); if (p === 'gpu' && !s.slots) return out(s, false, 'slots_first'); return out(s, true, 'fit_' + p, { in: { ...s.in, [p]: true } }); };
export const takeOut = s => s.in[s.part] ? out(s, true, 'taken', { in: { ...s.in, [s.part]: false } }) : out(s, false, 'not_in');
// ---- cables -----------------------------------------------------------------------------------------
export const setCable = (s, cable) => !CABLES[cable] ? none(s) : out(s, true, 'cable_' + cable, { cable, via: s.laid[cable] ? CABLES[cable].via : null, from: s.laid[cable] ? CABLES[cable].from ?? null : null });
export const setVia = (s, via) => !OPENINGS.includes(via) ? none(s) : s.laid[s.cable] ? out(s, false, 'unlay_first') : out(s, true, 'via_' + via, { via });
export const setFrom = (s, from) => !ENDS.includes(from) ? none(s) : s.laid[s.cable] ? out(s, false, 'unlay_first') : out(s, true, 'from_' + from, { from });
export function lay(s) { const c = CABLES[s.cable]; if (s.shut) return out(s, false, 'open_first'); if (s.laid[s.cable]) return home(s); if (c.from && !s.from) return out(s, false, 'pick_end'); if (c.from && s.from !== c.from) return out(s, false, c.from === 'board' ? 'data_to_board' : 'power_from_psu'); if (!s.via) return out(s, false, 'pick_via'); if (s.via !== c.via) return out(s, false, 'via_wrong'); return out(s, true, 'laid', { laid: { ...s.laid, [s.cable]: true }, tied: false }); }
export const unlay = s => s.shut ? out(s, false, 'open_first') : s.laid[s.cable] ? out(s, true, 'unlaid', { laid: { ...s.laid, [s.cable]: false }, tied: false, via: null, from: null }) : out(s, false, 'not_in');
export const allLaid = s => LEADS.every(k => s.laid[k]);
export const tie = s => s.tied ? home(s) : !allLaid(s) ? out(s, false, 'lay_rest') : out(s, true, 'tied', { tied: true });
/** The panel is never pushed against a cable. */
export const closePanel = s => s.shut ? home(s) : !allLaid(s) ? out(s, false, 'lay_rest') : !s.tied ? out(s, false, 'panel_blocked') : out(s, true, 'shut', { shut: true });
export const openPanel = s => s.shut ? out(s, true, 'opened', { shut: false }) : out(s, false, 'not_in');
// ---- fans and light ---------------------------------------------------------------------------------
export const setUnit = (s, unit) => !UNITS.includes(unit) ? none(s) : out(s, true, 'unit_' + unit, { unit });
export const setLead = (s, lead) => !KINDS.includes(lead) ? none(s) : out(s, true, 'lead_' + lead, { lead });
export const setPort = (s, port) => !PORTS.includes(port) ? none(s) : out(s, true, 'port_' + port, { port });
export function connect(s) { const { unit, lead, port } = s; if (s[lead][unit]) return home(s); if (s.power) return out(s, false, 'power_off'); if (port === 'rgb12') return out(s, false, lead === 'argb' ? 'rgb12_no' : 'pwm_port'); if (port !== lead) return out(s, false, lead === 'pwm' ? 'pwm_port' : 'argb_port'); return out(s, true, 'on_' + lead, { [lead]: { ...s[lead], [unit]: true } }); }
export const disconnect = s => !s[s.lead][s.unit] ? out(s, false, 'not_in') : s.power ? out(s, false, 'power_off') : out(s, true, 'unplugged', { [s.lead]: { ...s[s.lead], [s.unit]: false } });
const glows = r => { if (r.ok && UNITS.every(u => { const q = unitState(r.state, u); return q.turning && q.lit; })) r.state.seen.glow = true; return r; };
export const setPower = (s, on) => glows( s.power === on ? home(s) : on ? saw(out(s, true, UNITS.every(u => s.pwm[u] && s.argb[u]) ? 'power_all' : 'power_some', { power: true }), 'power') : out(s, true, 'power_down', { power: false }));
export const setLight = (s, light) => glows(!LIGHTS.includes(light) ? none(s) : out(s, true, 'light_' + light, { light }));
/** Motor and light are two separate connections. */
export const unitState = (s, u) => ({ turning: s.power && s.pwm[u], lit: s.power && s.argb[u] && s.light !== 'off' });
/** What our micro-ATX board model offers for the three fan units. Shared headers need the board manual and a splitter that is not in the box. */
export const compareHost = s => saw(out(s, true, 'host_short'), 'host');
export const hostSupport = (board = A520M) => ({ fan_headers_for_case: board.fan_headers.filter(h => h !== 'CPU_FAN1').length, needed_pwm: UNITS.length, argb_5v: board.argb_5v, needed_argb: UNITS.length, front_usb_c: board.front_usb_c, status: board.argb_5v < 1 ? 'missing_header' : 'read_manual' });
// ---- turning and air ------------------------------------------------------------------------------------
export const phaseAt = (rpm, seconds, rate = 1) => rpm * 2 * Math.PI / 60 * seconds * rate;
export const turnTime = (rpm, rate = 1) => rpm > 0 && rate > 0 ? 60 / rpm / rate : null;
export const speedOk = rpm => Number.isFinite(rpm) && Math.abs(rpm - CASE.fan.rpm) <= CASE.fan.tolerance;
/** Lines of moving air, in mm: x to the cable side, y to the rear, z up. Direction only. No line may cross the front glass. */
export const PATHS = { side_01: [[190, -129, 412.8], [112, -129, 412.8], [60, -120, 405], [20, -60, 392], [-20, 60, 372], [-37.5, 150, 360], [-37.5, 205, 358.5], [-37.5, 300, 358.5]], side_02: [[190, -129, 292.8], [112, -129, 292.8], [60, -120, 290], [20, -50, 305], [-15, 60, 335], [-37.5, 150, 352], [-37.5, 205, 358.5], [-37.5, 290, 350]], side_03: [[190, -129, 172.8], [112, -129, 172.8], [60, -116, 172], [15, -60, 186], [-20, 30, 192], [-56, 96, 226], [-62, 130, 300], [-44, 170, 345], [-37.5, 205, 352], [-37.5, 285, 340]], bottom: [[-150, -160, 5.5], [-60, -152, 5], [-14, -146, 12], [-10, -140, 46], [-10, -123, 92.6], [-10, -88, 170], [-20, -20, 194], [-58, 60, 214], [-66, 110, 290], [-48, 164, 340], [-37.5, 205, 346], [-37.5, 280, 330]] };
export const FRONT_GLASS_Y = -208.5, crossesGlass = P => P.some((p, i) => p[1] < FRONT_GLASS_Y || i > 0 && (p[1] - FRONT_GLASS_Y) * (P[i - 1][1] - FRONT_GLASS_Y) < 0);
export const pathState = (s, id) => s.block[id.startsWith('side') ? 'side' : 'bottom'] ? 'blocked' : 'free';
export const airState = s => s.block.side && s.block.bottom ? 'both' : s.block.side ? 'side' : s.block.bottom ? 'bottom' : 'free';
export const setBlock = (s, v) => { if (!VENTS.includes(v)) return none(s); const on = !s.block[v], r = out(s, true, on ? 'block_' + v : 'freed', { block: { ...s.block, [v]: on } }); if (on) return saw(r, 'b_' + v); return VENTS.every(k => !r.state.block[k]) && VENTS.every(k => r.state.seen['b_' + k]) ? saw(r, 'free') : r; };
// ---- roof -------------------------------------------------------------------------------------------------
export const stack = (rad, fan = ROOF.fan_t) => { const t = rad + fan; return { total_mm: t, limit_mm: ROOF.max_stack, margin_mm: ROOF.max_stack - t, status: t > ROOF.max_stack ? 'over' : 'clear' }; };
export const ramFits = h => h < ROOF.ram_below;
export const setLayout = (s, layout) => !ROOF.layouts.includes(layout) ? none(s) : layout === 'r280' ? out(s, false, 'r280_no') : out(s, true, 'layout_' + layout, { layout });
export const setRad = (s, rad) => !ROOF.rads.includes(rad) ? none(s) : s.roof === 'r360' ? out(s, false, 'roof_out') : out(s, true, 'rad_' + rad, { rad });
export const setRam = (s, ram) => !ROOF.rams.includes(ram) ? none(s) : s.roof === 'r360' ? out(s, false, 'roof_out') : out(s, true, 'ram_' + ram, { ram });
export function mountRoof(s) { if (s.roof === s.layout) return home(s); if (s.roof) return out(s, false, 'roof_busy'); if (s.layout === 'r360') { if (stack(s.rad).status === 'over') return out(s, false, 'stack_over'); if (!ramFits(s.ram)) return out(s, false, 'ram_high'); } return saw(out(s, true, 'roof_' + s.layout, { roof: s.layout }), s.layout); }
export const clearRoof = s => s.roof ? saw(out(s, true, 'roof_clear', { roof: null }), 'swap') : out(s, false, 'not_in');
// ---- check -----------------------------------------------------------------------------------------------------
/** Four subjects are judged apart. "system" is never passed here: processor, memory and firmware need their own documents. */
export function status(s, scope, only) { if (scope === 'system') return 'unknown'; if (only && !only.includes(scope)) return 'unknown'; return firstIn(s, scope, only) ? 'fail' : 'pass'; }
function firstIn(s, scope, only) {
  if (scope === 'fit') { if (!s.board || BOARDS[s.board].rear_connectors) return 'miss_board'; const q = postCheck(s.board, s.posts); if (q.stray.length || q.missing.length) return 'miss_post'; if (!s.placed) return 'miss_place'; }
  if (scope === 'roof') { if (s.roof !== s.layout) return stack(s.rad).status === 'over' ? 'miss_stack' : !ramFits(s.ram) ? 'miss_ram' : 'miss_roof'; }
  if (scope === 'wiring') { if (s.focus === 'fans') return UNITS.some(u => !s.pwm[u]) ? 'miss_pwm' : UNITS.some(u => !s.argb[u]) ? 'miss_argb' : null; if (!allLaid(s)) return 'miss_lay'; if (!s.tied) return 'miss_tie'; if (!s.shut) return 'miss_shut'; }
  return null;
}
export const firstIssue = (s, only = s.roof ? ['fit', 'roof', 'wiring'] : ['fit', 'wiring']) => { for (const k of only) { const i = firstIn(s, k); if (i) return i; } return null; };
export const check = (s, only) => { const i = firstIssue(s, only); return i ? { ok: false, reason: i, state: s } : out(s, true, 'check_ok', { checked: true }); };
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }
export const specOf = (lesson, c) => ({ ...LESSONS[lesson], ...(LESSONS[lesson].cases?.[c] ?? {}) });
const seen = k => s => !!s.seen[k];
export const STEP = {
  back: seen('try_back'), posts: s => { if (!s.board || BOARDS[s.board].rear_connectors) return false; const q = postCheck(s.board, s.posts); return !q.missing.length && !q.stray.length; }, placed: s => s.placed,
  over: seen('over'), slots: s => s.slots, gpu: s => s.in.gpu, cooler: s => s.in.cooler, psu: s => s.in.psu,
  power: s => s.laid.atx && s.laid.cpu && s.laid.gpu, drive: s => s.laid.sata_power && s.laid.sata_data, front: s => s.laid.f_panel && s.laid.usb_a && s.laid.audio, tied: s => s.tied, shut: s => s.shut,
  pwm: s => UNITS.every(u => s.pwm[u]), argb: s => UNITS.every(u => s.argb[u]), host: seen('host'), glow: seen('glow'),
  r360: s => !!s.seen.r360, swap: seen('swap'), f140: seen('f140'), checked: s => s.checked, ...Object.fromEntries(['ran', 'slow', 'paused', 'b_side', 'b_bottom', 'free'].map(k => [k, seen(k)])), ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
const A5 = { board: 'matx', posts: { M1: true, M2: false, M3: true }, placed: true };
export const complete = () => ({ ...bare(), ...A5, posts: { ...A5.posts }, slots: true, in: all(FITS, true), laid: all(LEADS, true), tied: true, shut: true, pwm: all(UNITS, true), argb: all(UNITS, true) });
export function startOf(lesson, c) {
  if (lesson === 'board') return bare(); if (lesson === 'fit') return { ...bare(), ...A5, posts: { ...A5.posts } }; if (lesson === 'route') return { ...complete(), laid: all(LEADS, false), tied: false, shut: false };
  const atx = { ...bare(), board: 'atx', placed: true, focus: 'fans' };
  if (lesson === 'fans') return { ...atx, pwm: { side: true, bottom: false, rear: true }, power: true };
  if (lesson === 'roof') return { ...bare(), ...A5, posts: { ...A5.posts }, rad: 30, ram: 52 };
  if (lesson === 'review') return { panel: { ...complete(), tied: false, shut: false }, light: { ...atx, pwm: all(UNITS, true), argb: { side: true, bottom: false, rear: true }, power: true, unit: 'side', lead: 'argb', port: 'rgb12' }, post: { ...bare(), board: 'matx', posts: { M1: true, M2: true, M3: false } }, roof: { ...bare(), ...A5, posts: { ...A5.posts }, rad: 30, ram: 48 } }[c];
  return { ...complete(), power: true };
}
