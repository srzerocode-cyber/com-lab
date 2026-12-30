// Pure rules for fitting and connecting the drive: what must happen first, and what the example computer reports.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Nothing here is measured, and nothing reads or writes a real disk.
export const DRIVE = { name: 'WD Blue WD10EARZ', bytes: 1e12, form: 3.5, rpm: 5400, cache_mb: 64, recording: 'CMR', sata_gbps: 6, rates: [{ value: 150, label: 'up to 150 MB/s', source: 'Thai product listing' }, { value: 180, label: '180 MB/s, maximum internal rate', source: 'data sheet, page 3' }] };
export const gib = bytes => bytes / 2 ** 30;
export const LEADS = ['data', 'power'], BAYS = ['b35', 'b25'], SCREWS = 4;
export const LESSONS = {
  mount: { scene: 'bay', work: 'bay', steps: ['off', 'bay', 'slid', 'screws'] },
  cable: { scene: 'full', work: 'leads', steps: ['data', 'power', 'boot'] },
  detect: { scene: 'full', work: 'toggle', asks: ['d1', 'd2'], after: { d1: s => !!s.seen.power, d2: s => !!s.seen.both }, steps: ['see_power', 'd1', 'see_data', 'see_both', 'd2'] },
  trouble: { work: 'fix', cases: { data: { scene: 'full', steps: ['off', 'data', 'boot'] }, power: { scene: 'full', steps: ['off', 'power', 'boot'] }, bay: { scene: 'bay', steps: ['clear', 'slid', 'screws'] } } },
  observe: { scene: 'drive', run: true, steps: ['start', 'loaded', 'pause', 'step', 'stop'] },
  seek: { scene: 'drive', run: true, asks: ['s1'], after: { s1: s => !!s.seen.read }, steps: ['outer', 'inner', 'read', 's1', 'write'] },
  compare: { scene: 'drive', run: true, asks: ['m1'], after: { m1: s => !!(s.seen.adjacent && s.seen.scattered) }, steps: ['adjacent', 'scattered', 'm1', 'cached'] },
};
export const QUESTIONS = Object.fromEntries(['d1', 'd2', 's1', 'm1'].map(q => [q, { options: ['a', 'b', 'c'], right: 'b' }]));
export const RUNS = Object.keys(LESSONS).filter(l => LESSONS[l].run);

export const bare = () => ({ on: false, data: false, power: false, dataFlip: false, powerFlip: false, bay: 'b35', blocked: false, inBay: false, screws: 0, seen: {}, answers: {} });
export const copy = s => ({ ...s, seen: { ...s.seen }, answers: { ...s.answers } });
export const mounted = s => s.inBay && s.screws === SCREWS;
/** Power alone turns the disk. The computer finds the drive only with both leads. */
export const spins = s => s.on && s.power;
export const found = s => s.on && s.power && s.data;
export const readout = s => ({ spinning: spins(s), detected: s.on ? found(s) : null, capacity_tb: found(s) ? DRIVE.bytes / 1e12 : null, capacity_gib: found(s) ? gib(DRIVE.bytes) : null });
const out = (s, ok, reason, change) => { if (!ok) return { ok, reason, state: s }; const n = copy(s); Object.assign(n, change); return { ok, reason, state: n }; };

export function setOn(s, on) { const n = copy(s); n.on = on; const k = s.power ? s.data ? 'both' : 'power' : s.data ? 'data' : 'none'; if (on) n.seen[k] = true; return { ok: true, reason: on ? 'on_' + k : 'off', state: n }; }
export const setBay = (s, b) => !BAYS.includes(b) ? out(s, false, 'no_match') : s.inBay ? out(s, false, 'take_out_first') : out(s, true, 'bay_' + b, { bay: b });
export const clearBay = s => s.on ? out(s, false, 'computer_on') : s.blocked ? out(s, true, 'cleared', { blocked: false }) : out(s, false, 'nothing_there');
/** Order of checks: computer off, right bay, bay empty. */
export const slideIn = s => s.on ? out(s, false, 'computer_on') : s.inBay ? out(s, false, 'home') : s.bay !== 'b35' ? out(s, false, 'narrow') : s.blocked ? out(s, false, 'blocked') : out(s, true, 'slid', { inBay: true });
export const screwIn = s => s.on ? out(s, false, 'computer_on') : !s.inBay ? out(s, false, 'slide_first') : s.screws >= SCREWS ? out(s, false, 'home') : out(s, true, s.screws + 1 === SCREWS ? 'mounted' : 'screw', { screws: s.screws + 1 });
export const unscrew = s => s.on ? out(s, false, 'computer_on') : !s.screws ? out(s, false, 'no_screws') : out(s, true, 'unscrewed', { screws: 0 });
export const pullOut = s => s.on ? out(s, false, 'computer_on') : !s.inBay ? out(s, false, 'not_in') : s.data || s.power ? out(s, false, 'leads_first') : s.screws ? out(s, false, 'screws_first') : out(s, true, 'pulled', { inBay: false });
export const flipPlug = (s, k) => s[k] ? out(s, false, 'unplug_first') : out(s, true, 'flipped', { [k + 'Flip']: !s[k + 'Flip'] });
/** A reversed key stops the plug; the page never turns it by itself and never pushes harder. */
export const plugIn = (s, k) => !LEADS.includes(k) ? out(s, false, 'no_match') : s.on ? out(s, false, 'computer_on') : s[k] ? out(s, false, 'home') : s[k + 'Flip'] ? out(s, false, 'reversed') : out(s, true, k + '_in', { [k]: true });
export const unplug = (s, k) => s.on ? out(s, false, 'computer_on') : !s[k] ? out(s, false, 'not_in') : out(s, true, k + '_out', { [k]: false });
export const see = (s, what) => { if (s.seen[what]) return s; const n = copy(s); n.seen[what] = true; return n; };
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }

export const specOf = (lesson, c) => ({ ...LESSONS[lesson], ...(LESSONS[lesson].cases?.[c] ?? {}) });
export const STEP = {
  off: s => !s.on || found(s), bay: s => s.bay === 'b35', slid: s => s.inBay, screws: mounted, clear: s => !s.blocked, data: s => s.data, power: s => s.power, boot: found, see_power: s => !!s.seen.power, see_data: s => !!s.seen.data, see_both: s => !!s.seen.both,
  ...Object.fromEntries(['start', 'loaded', 'pause', 'step', 'stop', 'outer', 'inner', 'read', 'write', 'adjacent', 'scattered', 'cached'].map(k => [k, s => !!s.seen[k]])), ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
/** Fitted and connected example. */
export const complete = (on = false) => ({ ...bare(), inBay: true, screws: SCREWS, data: true, power: true, on });
export function startOf(lesson, c) {
  if (lesson === 'mount') return { ...bare(), on: true, bay: 'b25' }; if (lesson === 'cable') return { ...bare(), inBay: true, screws: SCREWS, powerFlip: true }; if (lesson === 'detect') return { ...bare(), inBay: true, screws: SCREWS };
  if (lesson === 'trouble') return c === 'bay' ? { ...bare(), blocked: true } : { ...complete(true), [c]: false }; return complete(true);
}
