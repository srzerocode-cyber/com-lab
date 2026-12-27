// Pure teaching maths on a normalized scale. No measured values, no decibels. Shared by the page, the fixtures and the tests.
export const VOICE = { soft: .25, normal: .5, loud: .85 }, ROOM = .05, LOW = .3, PEAK = .9;
/** Idealized cardioid: 1 in front, 0.5 at the side, 0 behind. */
export const cardioid = deg => (1 + Math.cos(deg * Math.PI / 180)) / 2;
export const gainFactor = g => 4 ** (2 * g - 1);
export const zone = v => v >= PEAK ? 'peak' : v < LOW ? 'low' : 'target';
/** voice and room rise together with gain; mute only affects what is sent out. */
export function meter({ angle = 0, cm = 10, gain = .5, muted = false, voice = VOICE.normal }) {
  const k = gainFactor(gain), v = Math.min(1, voice * cardioid(angle) * 10 / cm * k), room = Math.min(1, ROOM * k); return { voice: v, room, zone: zone(v), out: muted ? 0 : v };
}
export const ringState = ({ powered, muted, zone: z }) => !powered ? 'off' : muted ? 'muted' : z === 'peak' ? 'peak' : 'ready';
/** One cycle, phase 0..1. The induced voltage follows the velocity of the coil, not its position. */
export const coil = p => ({ x: Math.sin(2 * Math.PI * p), e: Math.cos(2 * Math.PI * p) });
