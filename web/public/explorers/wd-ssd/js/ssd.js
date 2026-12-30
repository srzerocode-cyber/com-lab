// Pure rules for the SSD lessons: which host works, what must happen first, and what the example computer reports.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// Published ratings and nominal link limits only. Nothing here is measured, and nothing reads or writes a real disk.
export const DRIVE = { name: 'WD_BLACK SN850X 2 TB', bytes: 2e12, form: 2280, key: 'M', protocol: 'NVMe', gen: 4, lanes: 4, rated: { read: 7300, write: 6600 } };
export const GTS = { 3: 8, 4: 16 };
/** Nominal limit of one direction in GB/s: transfers per second x 128/130 coding x lanes / 8 bits. Packet overhead is not included. */
export const linkGBs = (gen, lanes = 4) => GTS[gen] * (128 / 130) * lanes / 8;
export const tib = bytes => bytes / 2 ** 40;
export const HOSTS = {
  gen4: { id: 'context_host_gen4', protocols: ['PCIe'], gen: 4, lanes: 4, key: 'M', clearance: 'ok' },
  gen3: { id: 'context_host_gen3', protocols: ['PCIe'], gen: 3, lanes: 4, key: 'M', clearance: 'ok' },
  sata: { id: 'context_host_sata', protocols: ['SATA'], gen: null, lanes: 0, key: 'M', clearance: 'ok' },
  unknown: { id: 'context_host_unknown', protocols: ['PCIe'], gen: 4, lanes: 4, key: 'M', clearance: 'unknown' },
};
/** Same key everywhere, so the shape alone does not decide. */
export const verdict = h => { const q = HOSTS[h]; return q.clearance !== 'ok' ? 'cannot_tell' : !q.protocols.includes('PCIe') ? 'none' : q.gen >= DRIVE.gen ? 'gen4' : 'gen3'; };
export const STANDOFFS = [2242, 2260, 2280], ANGLES = ['tilted', 'flat'], WORK = ['read', 'write', 'idle'];
/** stage: bench > partial (edge started) > edge (edge seated, free end up) > down (free end held on the standoff) > secured */
export const STAGES = ['bench', 'partial', 'edge', 'down', 'secured'];

export const LESSONS = {
  identify: { scene: 'product', asks: ['i1', 'i2', 'i3', 'i4'], steps: ['i1', 'i2', 'i3', 'i4'] },
  host: { scene: 'board', asks: ['h1', 'h2', 'h3', 'h4'], steps: ['h1', 'h2', 'h3', 'h4'] },
  install: { scene: 'board', work: true, steps: ['off', 'standoff', 'edge', 'down', 'secured', 'boot'] },
  detect: { scene: 'board', power: true, steps: ['boot', 'd1'], asks: ['d1'], after: { d1: s => s.power } },
  operate: { scene: 'board', operate: true, steps: ['read', 'write', 'heat', 'led'] },
  trouble: { scene: 'board', work: true, asksFor: { sata: ['t1'], slow: ['t2'] }, cases: { loose: ['off', 'edge', 'secured', 'boot'], sata: ['t1', 'move'], slow: ['t2', 'gen4'] } },
  links: { scene: 'board', asks: ['c1'], steps: ['c1', 'see3', 'see4'] },
};
export const QUESTIONS = Object.fromEntries(Object.entries({ i1: ['abc', 'c'], i2: ['ab', 'b'], i3: ['abc', 'b'], i4: ['ab', 'b'], h1: ['abcd', 'a'], h2: ['abcd', 'b'], h3: ['abcd', 'c'], h4: ['abcd', 'd'], d1: ['abc', 'b'], c1: ['abc', 'b'], t1: ['abc', 'c'], t2: ['abc', 'a'] }).map(([k, [o, right]]) => [k, { options: [...o], right }]));
export const HOST_OF = { h1: 'gen4', h2: 'gen3', h3: 'sata', h4: 'unknown' };

export const bare = () => ({ host: 'gen4', power: false, stage: 'bench', flipped: false, standoff: 2280, work: 'idle', heat: false, led: true, seen: {}, answers: {} });
export const copy = s => ({ ...s, seen: { ...s.seen }, answers: { ...s.answers } });
const out = (s, ok, reason, change) => { if (!ok) return { ok, reason, state: s }; const n = copy(s); Object.assign(n, change); return { ok, reason, state: n }; };
export const inSlot = s => s.stage !== 'bench';
export const seated = s => ['edge', 'down', 'secured'].includes(s.stage);

/** Order of checks: power, clearance, notch side, angle. The drive is never turned or pushed by the rules. */
export function check(s, angle = 'tilted') {
  const no = reason => ({ ok: false, reason }); if (inSlot(s)) return no('already'); if (s.power) return no('power_on'); if (HOSTS[s.host].clearance !== 'ok') return no('clearance'); if (s.flipped) return no('notch'); if (angle === 'flat') return no('flat'); return { ok: true, reason: 'partial' };
}
export const tryInsert = (s, angle) => { const r = check(s, angle); return out(s, r.ok, r.reason, { stage: 'partial' }); };
export const tryPush = s => s.power ? out(s, false, 'power_on') : s.stage === 'bench' ? out(s, false, 'not_in') : s.stage !== 'partial' ? out(s, false, 'home') : out(s, true, 'edge', { stage: 'edge' });
export const tryLower = s => s.power ? out(s, false, 'power_on') : s.stage === 'bench' ? out(s, false, 'not_in') : s.stage === 'partial' ? out(s, false, 'not_seated') : s.stage !== 'edge' ? out(s, false, 'home') : s.standoff !== DRIVE.form ? out(s, false, 'standoff_wrong') : out(s, true, 'down', { stage: 'down' });
export const trySecure = s => s.power ? out(s, false, 'power_on') : s.stage === 'down' ? out(s, true, 'secured', { stage: 'secured' }) : out(s, false, s.stage === 'secured' ? 'home' : 'lower_first');
/** Taking the screw out lets the free end rise by itself. */
export const tryRelease = s => s.power ? out(s, false, 'power_on') : ['down', 'secured'].includes(s.stage) ? out(s, true, 'released', { stage: 'edge' }) : out(s, false, 'not_held');
export const tryRemove = s => s.power ? out(s, false, 'power_on') : !inSlot(s) ? out(s, false, 'not_in') : ['down', 'secured'].includes(s.stage) ? out(s, false, 'screw_first') : out(s, true, 'removed', { stage: 'bench' });
export const setStandoff = (s, n) => !STANDOFFS.includes(n) ? out(s, false, 'no_match') : s.power ? out(s, false, 'power_on') : ['down', 'secured'].includes(s.stage) ? out(s, false, 'screw_first') : s.standoff === n ? out(s, true, 'standoff_same', {}) : out(s, true, n === DRIVE.form ? 'standoff_ok' : 'standoff_set', { standoff: n });
export const flip = s => inSlot(s) ? out(s, false, 'already') : out(s, true, 'flipped', { flipped: !s.flipped });
export function setPower(s, on) { const n = copy(s); n.power = on; if (!on) n.work = 'idle'; const d = detected(n); return { ok: true, reason: !on ? 'power_off' : !inSlot(s) ? 'boot_empty' : !seated(s) ? 'boot_loose' : s.stage !== 'secured' ? 'boot_unsecured' : d ? 'boot_' + verdict(s.host) : 'boot_none', state: n }; }
/** The example moves the finished drive to another board, with the power off in between. */
export function setHost(s, h) { if (!HOSTS[h]) return out(s, false, 'no_match'); const n = copy(s); n.host = h; n.work = 'idle'; if (detected(n)) n.seen['link' + HOSTS[h].gen] = true; return { ok: true, reason: 'host_' + h, state: n }; }
/** In these lessons a drive counts as ready only when it is seated, lowered and secured. */
export const detected = s => s.power && s.stage === 'secured' && HOSTS[s.host].clearance === 'ok' && HOSTS[s.host].protocols.includes('PCIe');
export const link = s => detected(s) ? { gen: Math.min(DRIVE.gen, HOSTS[s.host].gen), lanes: Math.min(DRIVE.lanes, HOSTS[s.host].lanes) } : null;
export function setWork(s, w) { if (!WORK.includes(w)) return out(s, false, 'no_match'); if (w !== 'idle' && !detected(s)) return out(s, false, s.power ? 'no_drive' : 'power_is_off'); const n = copy(s); n.work = w; if (w !== 'idle') n.seen[w] = true; return { ok: true, reason: 'work_' + w, state: n }; }
export function setHeat(s, on) { const n = copy(s); n.heat = on; if (on) n.seen.heat = true; return { ok: true, reason: on ? 'heat_on' : 'heat_off', state: n }; }
/** The light is decoration: link and work stay exactly as they were. */
export function setLed(s, on) { const n = copy(s); n.led = on; n.seen.led = true; return { ok: true, reason: on ? 'led_on' : 'led_off', state: n }; }
export function answer(s, q, a) { const ok = QUESTIONS[q].right === a, n = copy(s); if (ok) n.answers[q] = a; return { ok, reason: `${q}_${a}`, state: ok ? n : s }; }
/** What the example computer in the drawing would show. */
export function readout(s) { const l = link(s); return { detected: s.power ? detected(s) : null, capacity_tb: l ? DRIVE.bytes / 1e12 : null, capacity_tib: l ? tib(DRIVE.bytes) : null, gen: l?.gen ?? null, lanes: l?.lanes ?? null, link_gbs: l ? linkGBs(l.gen, l.lanes) : null, work: s.work }; }

export const stepsOf = (lesson, c) => LESSONS[lesson].steps ?? LESSONS[lesson].cases[c];
export const asksOf = (lesson, c) => LESSONS[lesson].asks ?? LESSONS[lesson].asksFor?.[c] ?? [];
export const STEP = {
  off: s => !s.power || s.stage === 'secured' && detected(s), standoff: s => s.standoff === DRIVE.form, edge: seated, down: s => ['down', 'secured'].includes(s.stage), secured: s => s.stage === 'secured', boot: s => detected(s),
  move: s => detected(s), gen4: s => link(s)?.gen === 4, see3: s => !!s.seen.link3 && !!s.answers.c1, see4: s => !!s.seen.link4 && !!s.answers.c1, read: s => !!s.seen.read, write: s => !!s.seen.write, heat: s => !!s.seen.heat, led: s => !!s.seen.led, ...Object.fromEntries(Object.keys(QUESTIONS).map(q => [q, s => !!s.answers[q]])),
};
/** Fully fitted example. */
export const complete = (host = 'gen4', power = true) => ({ ...bare(), host, power, stage: 'secured' });
export function startOf(lesson, c) {
  if (lesson === 'install') return { ...bare(), power: true, flipped: true, standoff: 2260 };
  if (lesson === 'host') return bare(); if (lesson === 'detect') return complete('gen4', false); if (lesson === 'operate' || lesson === 'links') return complete('gen4');
  if (lesson === 'trouble') return c === 'loose' ? { ...bare(), power: true, stage: 'partial' } : complete(c === 'sata' ? 'sata' : 'gen3'); return bare();
}
