// Pure assembly logic for the lessons: what fits where, in which orientation, and what must happen first.
// No DOM and no three.js, so the page, the fixture file and the tests all use exactly the same rules.
// This is a mechanical fit and checklist model. It is not an electrical simulation and does not predict a successful start.
const S = ['sata1', 'sata2', 'sata3', 'sata4'], POWER = ['context_plug_atx24', 'context_plug_cpu4', 'context_plug_pcie8', 'context_plug_sata_power'];
/** fits: allowed targets. turns: possible orientations, 0 is the only one that enters. start: orientation on the bench. */
export const PARTS = {
  context_cpu: { fits: ['socket_am4'], turns: 4, start: 1 }, context_cpu_am5: { fits: [], turns: 4, start: 0 }, context_cooler: { fits: ['retention'], turns: 1 }, context_plug_cpufan: { fits: ['cpu_fan1'], turns: 1 },
  context_ram_a: { fits: ['dimma1', 'dimmb1'], turns: 2, start: 1 }, context_ram_b: { fits: ['dimma1', 'dimmb1'], turns: 2, start: 0 }, context_ram_ddr5: { fits: [], turns: 2, start: 0 },
  context_ssd: { fits: ['m2_1'], turns: 1 }, context_plug_sata_data: { fits: S, turns: 1 }, context_plug_sata_drive: { fits: ['drive_data'], turns: 1 }, context_plug_sata_power: { fits: ['drive_power'], turns: 1 },
  context_gpu: { fits: ['pci_e2'], turns: 1 }, context_plug_atx24: { fits: ['atx_pwr1'], turns: 1 }, context_plug_cpu4: { fits: ['cpu_pwr1'], turns: 1 }, context_plug_pcie8: { fits: [], turns: 1 },
  context_plug_sysfan: { fits: ['sys_fan1'], turns: 1 }, context_plug_usb3: { fits: ['jusb3'], turns: 1 }, context_plug_audio: { fits: ['jaud1'], turns: 1 }, context_plug_jfp1: { fits: ['jfp1'], turns: 1 }, context_plug_hdmi: { fits: ['rear_hdmi', 'gpu_out'], turns: 1 },
};
/** Target -> the component a learner taps for it. */
export const TARGETS = Object.fromEntries(['socket_am4', 'dimma1', 'dimmb1', 'm2_1', 'pci_e1', 'pci_e2', ...S, 'atx_pwr1', 'cpu_pwr1', 'cpu_fan1', 'sys_fan1', 'jusb3', 'jaud1', 'jfp1', 'rear_hdmi', 'rear_dvi'].map(t => [t, t]).concat([['retention', 'retention_bottom'], ['drive_data', 'context_sata_drive'], ['drive_power', 'context_sata_drive'], ['gpu_out', 'context_gpu']]));
/** Components that also count as a target when tapped. */
export const ALIAS = { socket_slider: 'socket_am4', socket_lever: 'socket_am4', retention_top: 'retention', retention_screws_top: 'retention', retention_screws_bottom: 'retention', dimma1_latch_top: 'dimma1', dimma1_latch_bottom: 'dimma1', dimmb1_latch_top: 'dimmb1', dimmb1_latch_bottom: 'dimmb1', pci_e2_latch: 'pci_e2', m2_screw: 'm2_1', m2_standoff_80: 'm2_1', context_cpu: 'retention' };
export const LATCHES = ['dimma1_latch_top', 'dimma1_latch_bottom', 'dimmb1_latch_top', 'dimmb1_latch_bottom'];
export const LESSONS = {
  cpu: { parts: ['context_cpu', 'context_cpu_am5', 'context_cooler', 'context_plug_cpufan'], targets: ['socket_am4', 'retention', 'cpu_fan1', 'sys_fan1'], steps: ['lever', 'cpu', 'close', 'cooler', 'cpufan'] },
  ram: { parts: ['context_ram_a', 'context_ram_b', 'context_ram_ddr5'], targets: ['dimma1', 'dimmb1'], steps: ['latches', 'ram1', 'ram2'] },
  storage: { parts: ['context_ssd', 'context_plug_sata_data', 'context_plug_sata_drive', 'context_plug_sata_power'], targets: ['m2_1', ...S, 'drive_data', 'drive_power'], steps: ['unscrew', 'ssd', 'fasten', 'data', 'drive', 'power'] },
  card: { parts: ['context_gpu'], targets: ['pci_e1', 'pci_e2'], steps: ['gpu'] },
  wiring: { parts: ['context_plug_atx24', 'context_plug_cpu4', 'context_plug_pcie8', 'context_plug_sysfan', 'context_plug_usb3', 'context_plug_audio', 'context_plug_jfp1'], targets: ['atx_pwr1', 'cpu_pwr1', 'cpu_fan1', 'sys_fan1', 'jusb3', 'jaud1', 'jfp1'], steps: ['atx', 'cpu4', 'sysfan', 'usb3', 'audio', 'jfp1'] },
  display: { parts: ['context_plug_hdmi'], targets: ['rear_hdmi', 'rear_dvi', 'gpu_out'], steps: ['profile', 'hdmi'] },
  review: { parts: [], targets: [], steps: [] },
};
export const bare = () => ({ lever: false, screw: true, latches: Object.fromEntries(LATCHES.map(l => [l, false])), installed: {}, profile: 'graphics' });
export const copy = s => ({ ...s, latches: { ...s.latches }, installed: { ...s.installed } });
export const where = (s, part) => Object.keys(s.installed).find(t => s.installed[t] === part) ?? null;
const slotOpen = (s, t) => s.latches[t + '_latch_top'] && s.latches[t + '_latch_bottom'];

function mismatch(part, target) {
  if (part === 'context_cpu_am5' && target === 'socket_am4') return 'wrong_cpu';
  if (part === 'context_ram_ddr5' && /^dimm/.test(target)) return 'wrong_ddr';
  if (part === 'context_gpu' && target === 'pci_e1') return 'short_slot';
  if (part === 'context_plug_pcie8') return ['cpu_pwr1', 'atx_pwr1'].includes(target) ? 'pcie_power' : 'no_match';
  if (POWER.includes(part) && S.includes(target)) return 'power_from_psu';
  if (part === 'context_plug_sata_power' && target === 'drive_data' || ['context_plug_sata_drive', 'context_plug_sata_data'].includes(part) && target === 'drive_power') return 'drive_side';
  if (part === 'context_plug_sata_drive' && S.includes(target) || part === 'context_plug_sata_data' && target === 'drive_data') return 'other_end';
  if (['context_plug_atx24', 'context_plug_cpu4'].includes(part) && ['atx_pwr1', 'cpu_pwr1'].includes(target)) return 'wrong_power';
  if (/fan$/.test(part) && /_fan1$/.test(target)) return part === 'context_plug_cpufan' ? 'cpu_fan_header' : 'sys_fan_header';
  if (/plug_(usb3|audio|jfp1|sysfan|cpufan)$/.test(part)) return 'wrong_header'; if (part === 'context_plug_hdmi') return 'wrong_port'; if (part === 'context_ssd') return 'm2_only'; return 'no_match';
}
/** Checks shape first, then orientation, then the order of work. Never changes the part's orientation. */
export function check(s, part, target, orient = 0) {
  const p = PARTS[part]; if (!p || !(target in TARGETS)) return { ok: false, reason: 'no_match' }; if (where(s, part)) return { ok: false, reason: 'already' };
  if (!p.fits.includes(target)) return { ok: false, reason: mismatch(part, target), orientation: null }; if (s.installed[target]) return { ok: false, reason: 'occupied', orientation: null };
  if (((orient % p.turns) + p.turns) % p.turns) return { ok: false, reason: part === 'context_cpu' ? 'cpu_corner' : 'ram_notch', orientation: 'wrong' };
  const bad = { context_cpu: () => s.installed.retention ? 'cooler_block' : !s.lever && 'lever_closed', context_cooler: () => !s.installed.socket_am4 ? 'no_cpu' : s.lever && 'lever_open', context_plug_cpufan: () => !s.installed.retention && 'no_cooler', context_ram_a: () => !slotOpen(s, target) && 'latches_closed', context_ram_b: () => !slotOpen(s, target) && 'latches_closed', context_ssd: () => s.screw && 'screw_in', context_plug_hdmi: () => target === 'gpu_out' && !s.installed.pci_e2 && 'no_card' }[part]?.();
  return bad ? { ok: false, reason: bad, orientation: 'ok' } : { ok: true, reason: 'seated', orientation: 'ok' };
}
/** Returns { ok, reason, state }. The given state is never modified, so a cancelled attempt leaves everything seated. */
export function tryPlace(s, part, target, orient = 0) {
  const r = check(s, part, target, orient); if (!r.ok) return { ...r, state: s }; const n = copy(s); n.installed[target] = part;
  if (/^dimm/.test(target)) n.latches[target + '_latch_top'] = n.latches[target + '_latch_bottom'] = false; return { ...r, reason: { m2_1: 'seated_m2', dimma1: 'seated_ram', dimmb1: 'seated_ram', socket_am4: 'seated_cpu', pci_e2: 'seated_card' }[target] ?? 'seated', state: n };
}
export function tryRemove(s, part) {
  const t = where(s, part); if (!t) return { ok: false, reason: 'not_installed', state: s };
  const bad = { context_cpu: () => s.installed.retention ? 'cooler_block' : !s.lever && 'lever_closed', context_cooler: () => s.installed.cpu_fan1 && 'fan_first', context_ram_a: () => !slotOpen(s, t) && 'latches_closed', context_ram_b: () => !slotOpen(s, t) && 'latches_closed', context_ssd: () => s.screw && 'screw_in', context_gpu: () => s.installed.gpu_out && 'hdmi_first' }[part]?.();
  if (bad) return { ok: false, reason: bad, state: s }; const n = copy(s); delete n.installed[t]; return { ok: true, reason: 'removed', state: n };
}
export function setLever(s, open) { if (s.installed.retention) return { ok: false, reason: 'cooler_block', state: s }; return { ok: true, reason: open ? 'lever_up' : s.installed.socket_am4 ? 'cpu_locked' : 'lever_down', state: { ...copy(s), lever: open } }; }
export function setLatch(s, id, open) { if (!(id in s.latches)) return { ok: false, reason: 'no_match', state: s }; const n = copy(s); n.latches[id] = open; return { ok: true, reason: open ? 'latch_open' : 'latch_closed', state: n }; }
/** Screw in = fastened. With the drive seated this also presses the raised end down. */
export function setScrew(s, fastened) { const n = copy(s); n.screw = fastened; return { ok: true, reason: !fastened ? 'screw_out' : s.installed.m2_1 ? 'ssd_fastened' : 'screw_back', state: n }; }
export const PROFILES = ['graphics', 'no_graphics', 'unknown'];

/** Which video route would be valid for this CPU profile. Unknown stays unknown and is never reported as a confirmed mismatch. */
export function displayRoute(s) {
  if (s.installed.gpu_out === 'context_plug_hdmi') return 'card_ok'; if (s.installed.rear_hdmi !== 'context_plug_hdmi') return 'not_connected';
  return !s.installed.socket_am4 ? 'no_cpu' : { graphics: 'board_ok', no_graphics: 'board_no_graphics', unknown: 'profile_unknown' }[s.profile];
}
/** Missing prerequisites in the order of work. level "need" blocks readiness, "info" is advice. */
export function readiness(s) {
  const I = s.installed, out = [], add = (id, focus, level = 'need') => out.push({ id, focus, level }), sata = S.some(t => I[t]);
  if (!I.socket_am4) add('no_cpu', 'socket_am4'); if (s.lever) add('lever_open', 'socket_lever'); if (!I.retention) add('no_cooler', 'retention_bottom'); if (!I.cpu_fan1) add('no_cpufan', 'cpu_fan1');
  if (!I.dimma1 && !I.dimmb1) add('no_ram', 'dimma1'); for (const t of ['dimma1', 'dimmb1']) if (I[t] && (s.latches[t + '_latch_top'] || s.latches[t + '_latch_bottom'])) add('latch_' + t, t);
  if (I.m2_1 && !s.screw) add('ssd_loose', 'm2_screw'); const parts = [sata, I.drive_data, I.drive_power].filter(Boolean).length;
  if (parts && !I.drive_power) add('sata_no_power', 'context_sata_drive'); if (parts && !(sata && I.drive_data)) add('sata_no_data', 'sata1'); if (!I.m2_1 && !parts) add('no_storage', 'm2_1', 'info');
  if (!I.atx_pwr1) add('no_atx', 'atx_pwr1'); if (!I.cpu_pwr1) add('no_cpu4', 'cpu_pwr1');
  const d = displayRoute(s); if (d === 'not_connected') add('no_display', s.profile === 'no_graphics' && I.pci_e2 ? 'context_gpu' : 'rear_hdmi'); else if (d === 'board_no_graphics') add('board_no_graphics', 'rear_hdmi'); else if (d === 'profile_unknown') add('profile_unknown', 'socket_am4', 'info');
  if (!!I.dimma1 !== !!I.dimmb1) add('single_channel', I.dimma1 ? 'dimmb1' : 'dimma1', 'info'); if (!I.sys_fan1) add('no_sysfan', 'sys_fan1', 'info'); if (!I.jfp1) add('no_jfp1', 'jfp1', 'info');
  return out;
}
export const ready = s => !readiness(s).some(r => r.level === 'need');
/** True only when the example route shows a picture in the drawing. */
export const screenOn = s => ['board_ok', 'card_ok'].includes(displayRoute(s)) && ready(s);
export const STEP = {
  lever: s => s.lever || !!s.installed.socket_am4, cpu: s => !!s.installed.socket_am4, close: s => !!s.installed.socket_am4 && !s.lever, cooler: s => !!s.installed.retention, cpufan: s => !!s.installed.cpu_fan1,
  latches: s => ['dimma1', 'dimmb1'].some(t => slotOpen(s, t) || s.installed[t]), ram1: s => !!(s.installed.dimma1 || s.installed.dimmb1), ram2: s => !!(s.installed.dimma1 && s.installed.dimmb1),
  unscrew: s => !s.screw || !!s.installed.m2_1, ssd: s => !!s.installed.m2_1, fasten: s => !!s.installed.m2_1 && s.screw, data: s => S.some(t => s.installed[t]), drive: s => !!s.installed.drive_data, power: s => !!s.installed.drive_power,
  gpu: s => !!s.installed.pci_e2, atx: s => !!s.installed.atx_pwr1, cpu4: s => !!s.installed.cpu_pwr1, sysfan: s => !!s.installed.sys_fan1, usb3: s => !!s.installed.jusb3, audio: s => !!s.installed.jaud1, jfp1: s => !!s.installed.jfp1, profile: () => true, hdmi: s => ['board_ok', 'card_ok'].includes(displayRoute(s)),
};
const SEQ = [['cpu', s => setLever(s, true)], ['cpu', s => tryPlace(s, 'context_cpu', 'socket_am4')], ['cpu', s => setLever(s, false)], ['cpu', s => tryPlace(s, 'context_cooler', 'retention')], ['cpu', s => tryPlace(s, 'context_plug_cpufan', 'cpu_fan1')],
  ...LATCHES.map(l => ['ram', s => setLatch(s, l, true)]), ['ram', s => tryPlace(s, 'context_ram_a', 'dimma1')], ['ram', s => tryPlace(s, 'context_ram_b', 'dimmb1')], ['storage', s => setScrew(s, false)], ['storage', s => tryPlace(s, 'context_ssd', 'm2_1')], ['storage', s => setScrew(s, true)], ['storage', s => tryPlace(s, 'context_plug_sata_data', 'sata1')], ['storage', s => tryPlace(s, 'context_plug_sata_drive', 'drive_data')], ['storage', s => tryPlace(s, 'context_plug_sata_power', 'drive_power')],
  ['card', s => tryPlace(s, 'context_gpu', 'pci_e2')], ...[['atx24', 'atx_pwr1'], ['cpu4', 'cpu_pwr1'], ['sysfan', 'sys_fan1'], ['usb3', 'jusb3'], ['audio', 'jaud1'], ['jfp1', 'jfp1']].map(([p, t]) => ['wiring', s => tryPlace(s, 'context_plug_' + p, t)])];
const ORDER = Object.keys(LESSONS);
/** State before a lesson starts: everything the earlier lessons install, reached by legal steps only. */
export function startOf(lesson) { let s = bare(); const n = ORDER.indexOf(lesson); for (const [l, f] of SEQ) if (ORDER.indexOf(l) < n) { const r = f(s); if (!r.ok) throw Error('illegal sequence: ' + r.reason); s = r.state; } return s; }
export const complete = () => startOf('display');
/** Review cases, built from a complete build with something undone. */
export const REVIEW = {
  missing_power: s => { delete s.installed.cpu_pwr1; delete s.installed.cpu_fan1; s.installed.rear_hdmi = 'context_plug_hdmi'; },
  loose_parts: s => { s.latches.dimmb1_latch_top = true; s.screw = false; delete s.installed.drive_power; s.installed.gpu_out = 'context_plug_hdmi'; },
  wrong_display: s => { s.profile = 'no_graphics'; s.installed.rear_hdmi = 'context_plug_hdmi'; delete s.installed.jfp1; },
};
export function reviewCase(name) { const s = complete(); REVIEW[name](s); return s; }
