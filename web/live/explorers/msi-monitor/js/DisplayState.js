// Pure logic of the virtual display. No timing, voltage or protocol is modelled, and nothing here touches the real screen settings.
export const PORTS = { hdmi_1: 'hdmi', hdmi_2: 'hdmi', dp_1: 'dp' };
export const fits = (plug, port) => PORTS[port] === plug;
/** Off without power; an image needs power AND the selected source AND a cable in that source. */
export function screenState({ power_state, connected_inputs, selected_input }) {
  if (power_state !== 'on') return 'off'; return connected_inputs.includes(selected_input) ? 'image' : 'no_signal';
}
/** Arithmetic for a moving test bar: frame duration and distance travelled per frame. */
export const frameTiming = (hz, pxPerSecond = 960) => ({ frame_time_ms: 1000 / hz, step_px: pxPerSecond / hz });
