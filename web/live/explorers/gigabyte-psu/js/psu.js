// Pure rules of the lessons: which plug belongs where, what must happen first, and the energy sums.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Case, card position and the edge route are teaching examples. In every fitting lesson the computer is off and unplugged.
export const PSU = { name: 'GIGABYTE GP-P650SS ICE', watts: 650, input_v: [155, 240], input_hz: [50, 60], size_mm: [150, 140, 86], fan_mm: 120, half_load: { dc_w: 325, efficiency: .9 }, native_16pin: false, power_good_ms: [100, 150], hold_up_ms: 16 };
export const PROTECTIONS = ['ovp', 'opp', 'scp', 'uvp', 'ocp', 'otp'];
/** Leads the learner can pick. `harness` is the drawn lead, `reach` the length to the plug that is used. */
export const LEADS = { h01: { harness: 'h01', type: 'atx', plug: 'atx_main', reach: 600 }, h02: { harness: 'h02', type: 'eps', plug: 'eps_01', reach: 650 }, h03: { harness: 'h03', type: 'pcie', plug: 'pcie_01', reach: 600 }, h05: { harness: 'h05', type: 'sata', plug: 'sata_01', reach: 500 }, per: { harness: 'h05', type: 'per', plug: 'peripheral_01', reach: 860 } };
export const TARGETS = { atx_pwr1: { kind: 'atx', contacts: 24 }, cpu_pwr1: { kind: 'cpu', contacts: 4 }, gpu_8pin: { kind: 'gpu', contacts: 8 }, drive_power: { kind: 'drive', contacts: 15 } };
export const CARDS = { example: { name: 'GIGABYTE GV-N4060WF2OC-8GD', recommended_w: 450, input: '8pin' }, rtx5070ti: { name: 'COLORFUL iGame RTX 5070 Ti Ultra W OC SFF 16GB (5U70TE2-01)', recommended_w: 750, input: '16pin' } };
/** Distance to the drive along two example routes, in mm. */
export const ROUTES = { cut: 470, edge: 640 };
export const LESSONS = {
  fit: { scene: 'case', work: 'fit', asks: ['f1'], after: { f1: s => secured(s) }, steps: ['vent', 'side', 'inside', 'screws', 'f1'] },
  cables: { scene: 'bench', work: 'cables', asks: ['c1', 'c2'], after: { c1: s => traced(s), c2: s => !!s.answers.c1 }, steps: ['traced', 'split', 'c1', 'c2'] },
  board: { scene: 'case', work: 'plug', leads: ['h01', 'h02', 'h03', 'per'], targets: ['atx_pwr1', 'cpu_pwr1'], steps: ['atx', 'cpu', 'stow'] },
  storage: { scene: 'case', work: 'plug', leads: ['h05', 'per'], targets: ['drive_power'], asks: ['s1'], after: { s1: s => !!s.seen.alone && s.data }, steps: ['power', 'alone', 'data', 's1'] },
  graphics: { scene: 'case', work: 'plug', leads: ['h03', 'h02'], targets: ['gpu_8pin'], asks: ['g1', 'g2'], after: { g1: s => s.card === 'rtx5070ti', g2: s => !!s.answers.g1 }, steps: ['pcie', 'card2', 'g1', 'g2'] },
  review: { work: 'plug', leads: ['h01', 'h02', 'h03', 'h05'], targets: ['atx_pwr1', 'cpu_pwr1', 'gpu_8pin', 'drive_power'], cases: { cpu: { scene: 'case', steps: ['cpu', 'checked'] }, swap: { scene: 'case', steps: ['cpu', 'checked'] }, data: { scene: 'case', steps: ['data', 'checked'] }, vent: { scene: 'case', steps: ['vent', 'checked'] }, short: { scene: 'case', steps: ['route', 'power', 'checked'] } } },
  efficiency: { scene: 'bench', run: true, asks: ['e1'], after: { e1: () => true }, steps: ['e1', 'half', 'other', 'over'] },
  fan: { scene: 'bench', run: true, asks: ['n1'], after: { n1: s => !!s.seen.slow }, steps: ['low', 'high', 'slow', 'n1', 'stop'] },
};
export const RIGHT = { f1: 'b', c1: 'c', c2: 'a', s1: 'b', g1: 'c', g2: 'a', e1: 'b', n1: 'a' };
export const QUESTIONS = Object.fromEntries(Object.entries(RIGHT).map(([q, right]) => [q, { options: ['a', 'b', 'c'], right }]));
export const RUNS = Object.keys(LESSONS).filter(l => LESSONS[l].run), HINTS = 3, SCREWS = 4;

export const bare = () => ({ vent: true, side: 'vent', inside: false, screws: 0, lead: 'h01', target: 'atx_pwr1', split: { h01: false, h02: false, h03: false }, on: { h01: null, h02: null, h03: null, h05: null }, data: false, stowed: true, route: 'cut', card: null, load: { cpu: 105, gpu: 160, other: 60 }, efficiency: .9, made_up: false, traced: {}, checked: false, seen: {}, answers: {} });
export const copy = s => ({ ...s, split: { ...s.split }, on: { ...s.on }, load: { ...s.load }, traced: { ...s.traced }, seen: { ...s.seen }, answers: { ...s.answers } });
const out = (s, ok, reason, change) => { if (!ok) return { ok, reason, state: s }; const n = copy(s); Object.assign(n, { checked: false }, change); if (n.on.h05 && !n.data) n.seen.alone = true; return { ok, reason, state: n }; };
export const secured = s => s.inside && s.screws === SCREWS, traced = s => ['h01', 'h02', 'h03', 'h04', 'h05', 'h06'].every(h => s.traced[h]);

// ---- supply and vent ---------------------------------------------------------------------------
/** `vent`: fan side towards the vent of this case. `plate`: fan side towards the closed shroud. */
export const setSide = (s, side) => !['vent', 'plate'].includes(side) ? out(s, false, 'no_match') : s.inside ? out(s, false, 'take_out_first') : out(s, true, 'side_' + side, { side });
export const clearVent = s => s.vent ? out(s, false, 'nothing_there') : out(s, true, 'vent_clear', { vent: true });
export const insert = s => s.inside ? out(s, false, 'home') : s.side !== 'vent' ? out(s, false, 'no_vent_side') : !s.vent ? out(s, false, 'vent_blocked') : out(s, true, 'inserted', { inside: true });
export const screw = s => !s.inside ? out(s, false, 'insert_first') : s.screws >= SCREWS ? out(s, false, 'home') : out(s, true, 'secured', { screws: SCREWS });
export const takeOut = s => !s.inside ? out(s, false, 'not_in') : Object.values(s.on).some(Boolean) ? out(s, false, 'unplug_first') : out(s, true, 'taken_out', { inside: false, screws: 0 });
// ---- plugs ---------------------------------------------------------------------------------------
/** Checks the shape before anything touches. Contact counts alone never decide. */
export function match(lead, split, target, card = 'example') {
  const p = LEADS[lead]?.type, t = TARGETS[target]?.kind; if (!p || !t) return 'no_match'; if (t === 'gpu' && !card) return 'no_card'; if (t === 'gpu' && CARDS[card].input === '16pin') return 'no_16pin';
  if (t === 'atx') return p === 'atx' ? split ? 'join_first' : 'ok' : p === 'pcie' ? 'pcie_wrong' : p === 'per' ? 'per_wrong' : p === 'eps' ? 'eps_wrong' : 'sata_wrong';
  if (t === 'cpu') return p === 'eps' ? split ? 'ok' : 'split_first' : p === 'pcie' ? 'pcie_at_cpu' : p === 'per' ? 'per_at_cpu' : p === 'atx' ? 'atx_wrong' : 'sata_wrong';
  if (t === 'gpu') return p === 'pcie' ? split ? 'join_first' : 'ok' : p === 'eps' ? 'eps_at_gpu' : p === 'atx' ? 'atx_wrong' : p === 'per' ? 'per_wrong' : 'sata_wrong';
  return p === 'sata' ? 'ok' : p === 'per' ? 'per_at_drive' : p === 'eps' ? 'eps_wrong' : p === 'pcie' ? 'pcie_wrong' : 'atx_wrong';
}
export const setLead = (s, lead) => !LEADS[lead] ? out(s, false, 'no_match') : out(s, true, 'lead_' + lead, { lead });
export const setTarget = (s, target) => !TARGETS[target] ? out(s, false, 'no_match') : out(s, true, 'target_' + target, { target });
/** Splitting only moves the two halves apart. The wires stay on the same lead. */
export function toggleSplit(s, h = LEADS[s.lead].harness) { if (!(h in s.split)) return out(s, false, 'no_halves'); if (s.on[h]) return out(s, false, 'unplug_first'); const v = !s.split[h]; return out(s, true, v ? 'split' : 'joined', { split: { ...s.split, [h]: v }, seen: { ...s.seen, ...(v ? { split: true } : {}) } }); }
export function plug(s) {
  const l = LEADS[s.lead], h = l.harness; if (!s.inside) return out(s, false, 'insert_first'); if (s.on[h]) return out(s, false, 'home'); if (Object.values(s.on).includes(s.target)) return out(s, false, 'occupied');
  const m = match(s.lead, s.split[h], s.target, s.card); if (m !== 'ok') return out(s, false, m); if (s.target === 'drive_power' && ROUTES[s.route] > l.reach) return out(s, false, 'too_short');
  return out(s, true, 'plugged_' + TARGETS[s.target].kind, { on: { ...s.on, [h]: s.target }, ...(s.target === 'gpu_8pin' ? { seen: { ...s.seen, pcie: true } } : {}) });
}
export const unplug = s => { const h = LEADS[s.lead].harness; return s.on[h] ? out(s, true, 'unplugged', { on: { ...s.on, [h]: null } }) : out(s, false, 'not_in'); };
export const setData = (s, on) => s.data === on ? out(s, false, on ? 'home' : 'not_in') : out(s, true, on ? 'data_on' : 'data_off', { data: on });
export const setRoute = (s, route) => !ROUTES[route] ? out(s, false, 'no_match') : s.on.h05 ? out(s, false, 'unplug_first') : out(s, true, 'route_' + route, { route });
export const stow = s => s.stowed ? out(s, false, 'home') : out(s, true, 'stowed', { stowed: true });
export const setCard = (s, card) => !CARDS[card] ? out(s, false, 'no_match') : s.on.h03 && card !== s.card ? out(s, true, 'card_' + card, { card, on: { ...s.on, h03: null } }) : out(s, true, 'card_' + card, { card });
export const trace = (s, h) => out(s, true, 'traced_' + h, { traced: { ...s.traced, [h]: true } });
/** Two separate findings for a card. Neither is a prediction that something will fail. */
export const cardCheck = card => ({ power: PSU.watts >= CARDS[card].recommended_w, connector: CARDS[card].input !== '16pin' || PSU.native_16pin });
/** First thing that is still missing in the example. Passing is not a safety certificate. */
export function firstIssue(s) { if (!s.vent) return 'miss_vent'; if (!secured(s)) return 'miss_screws'; if (!s.on.h01) return 'miss_atx'; if (s.on.h02 !== 'cpu_pwr1') return 'miss_cpu'; if (!s.on.h05) return 'miss_drive'; if (!s.data) return 'miss_data'; if (s.card === 'example' && !s.on.h03) return 'miss_gpu'; if (!s.stowed) return 'miss_stow'; return null; }
export const check = s => { const i = firstIssue(s); return i ? { ok: false, reason: i, state: s } : out(s, true, 'check_ok', { checked: true }); };
export const drive = s => s.on.h05 && s.data ? 'ready' : s.on.h05 ? 'power_only' : s.data ? 'data_only' : 'none';
// ---- energy ----------------------------------------------------------------------------------------
export const sum = load => Object.values(load).reduce((a, b) => a + b, 0);
/** Only one point is published: half load at 90 %. Everything else needs a value made up by the learner. */
export const published = dc => Math.abs(dc - PSU.half_load.dc_w) < 1e-9 ? PSU.half_load.efficiency : null;
export function energy(dc, efficiency, made_up = false) {
  if (!(dc >= 0) || !Number.isFinite(dc)) return { ok: false, reason: 'bad_load' }; const known = published(dc), eff = made_up ? efficiency : known; if (eff === null) return { ok: true, dc_output_w: dc, efficiency: null, efficiency_source: 'unknown', ac_input_w: null, loss_w: null, within_rating: dc <= PSU.watts };
  if (!(eff > 0 && eff <= 1)) return { ok: false, reason: 'bad_efficiency' }; const ac = dc / eff; return { ok: true, dc_output_w: dc, efficiency: eff, efficiency_source: made_up ? 'hypothetical' : 'published_half_load', ac_input_w: ac, loss_w: ac - dc, within_rating: dc <= PSU.watts };
}
export const energyOf = s => energy(sum(s.load), s.efficiency, s.made_up);
function looked(r) { if (r.ok) { const s = r.state, e = energyOf(s); if (e.efficiency_source === 'published_half_load') s.seen.half = true; if (e.efficiency_source === 'hypothetical') s.seen.other = true; if (e.ok && !e.within_rating) s.seen.over = true; r.reason = !e.ok ? e.reason : !e.within_rating ? 'e_over' : 'e_' + e.efficiency_source; } return r; }
export const setLoad = (s, k, w) => !(k in s.load) || !(w >= 0 && w <= 600) ? out(s, false, 'bad_load') : looked(out(s, true, 'x', { load: { ...s.load, [k]: w }, made_up: s.made_up }));
export const setEfficiency = (s, e) => !(e > 0 && e <= 1) ? out(s, false, 'bad_efficiency') : looked(out(s, true, 'x', { efficiency: e, made_up: true }));
export const useExample = s => looked(out(s, true, 'x', { load: { cpu: 105, gpu: 160, other: 60 }, efficiency: .9, made_up: false }));
export const forget = s => looked(out(s, true, 'x', { made_up: false }));

export const mark = (s, what) => { if (s.seen[what]) return s; const n = copy(s); n.seen[what] = true; return n; };
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) { n.answers[q] = a; if (q === 'e1') n.seen.half = true; } return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }
export const specOf = (lesson, c) => ({ ...LESSONS[lesson], ...(LESSONS[lesson].cases?.[c] ?? {}) });
const seen = k => s => !!s.seen[k];
export const STEP = {
  vent: s => s.vent, side: s => s.side === 'vent', inside: s => s.inside, screws: secured, traced, split: seen('split'), atx: s => s.on.h01 === 'atx_pwr1', cpu: s => s.on.h02 === 'cpu_pwr1', stow: s => s.stowed, power: s => s.on.h05 === 'drive_power', data: s => s.data, alone: seen('alone'), pcie: s => s.on.h03 === 'gpu_8pin' || !!s.seen.pcie, card2: s => s.card === 'rtx5070ti', route: s => ROUTES[s.route] <= LEADS.h05.reach, checked: s => s.checked,
  ...Object.fromEntries(['half', 'other', 'over', 'low', 'high', 'slow', 'stop'].map(k => [k, seen(k)])), ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
export const complete = () => ({ ...bare(), inside: true, screws: SCREWS, split: { h01: false, h02: true, h03: false }, on: { h01: 'atx_pwr1', h02: 'cpu_pwr1', h03: 'gpu_8pin', h05: 'drive_power' }, data: true, card: 'example' });
export function startOf(lesson, c) {
  const base = { ...bare(), inside: true, screws: SCREWS };
  if (lesson === 'fit') return { ...bare(), vent: false, side: 'plate' }; if (lesson === 'board') return { ...base, lead: 'h03', target: 'cpu_pwr1', stowed: false }; if (lesson === 'storage') return { ...base, lead: 'h05', target: 'drive_power' };
  if (lesson === 'graphics') return { ...base, lead: 'h02', target: 'gpu_8pin', card: 'example' };
  if (lesson === 'review') { const f = complete(); return { cpu: { ...f, on: { ...f.on, h02: null }, split: { ...f.split, h02: false }, lead: 'h02', target: 'cpu_pwr1' }, swap: { ...f, on: { ...f.on, h02: null, h03: null }, lead: 'h03', target: 'cpu_pwr1' }, data: { ...f, data: false, lead: 'h05', target: 'drive_power' }, vent: { ...f, vent: false }, short: { ...f, on: { ...f.on, h05: null }, route: 'edge', lead: 'h05', target: 'drive_power' } }[c]; }
  return bare();
}
