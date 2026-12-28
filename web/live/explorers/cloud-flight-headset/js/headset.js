// Pure teaching rules for the headset. Published figures and logical states only; nothing is measured. Shared by the page, the fixtures and the tests.
/** Published continuous playback at 50 % volume, in hours ("up to"). */
export const BATTERY = { dongle: { off: 100, on: 20 }, bluetooth: { off: 150, on: 23 } };
/** Whole-hour figures divided by daily use. Returns null for zero, negative or non-numeric input. */
export function days(route, lights, perDay) { const h = BATTERY[route]?.[lights ? 'on' : 'off'], d = typeof perDay === 'string' && !perDay.trim() ? NaN : Number(perDay); return h && Number.isFinite(d) && d > 0 && d <= 24 ? h / d : null; }
/** Everything the lesson shows follows from this one function. */
export function resolve(s) {
  const linked = ['dongle', 'bluetooth', 'instant'].includes(s.route), boom = !!s.boom_attached, src = boom && s.capture_source !== 'internal' ? 'boom' : 'internal', play = linked && s.playback !== false;
  return { linked, source: src, left: play && !!s.channel_l, right: play && !!s.channel_r, voice_out: linked && !s.mute, monitoring: linked && !!s.monitoring && !s.mute, boom_led: !boom ? 'absent' : s.mute ? 'muted' : src === 'boom' && linked ? 'active' : 'off' };
}
/** Which way a receiver fits. The receiver has a USB-C plug. */
export const fits = (port, adapter) => port === 'c' ? !adapter : port === 'a' ? !!adapter : false;
/** One slowed cycle, phase 0..1. The diaphragm is pushed out and pulled in with the alternating signal current. */
export const coil = p => ({ x: .72 * Math.sin(2 * Math.PI * p), i: Math.sin(2 * Math.PI * p) });
