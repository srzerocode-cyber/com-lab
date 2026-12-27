// Virtual picture: a 1920x1080 canvas on the panel, with red/green/blue sub-pixels that appear when the camera is close.
import * as THREE from 'three';
export const W = 1920, H = 1080;
export class ScreenController {
  constructor(renderer) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }); this.g = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.flipY = false; this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.on = { value: 0 }; this.led = { value: new THREE.Color(0, 0, 0) }; this.key = '';
  }
  /** Adds the driven emission to the two display materials; every other material passes through. */
  material(m, name) {
    if (name === 'led_white') { m.emissive.set(0xffffff); m.emissiveIntensity = 1; m.onBeforeCompile = s => { s.uniforms.uLed = this.led; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLed;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = uLed;'); }; m.customProgramCacheKey = () => 'led'; }
    if (name !== 'screen_antiglare') return m;
    m.defines = { ...m.defines, USE_UV: '' }; m.emissive.set(0xffffff); m.emissiveIntensity = 1;
    m.onBeforeCompile = s => {
      s.uniforms.uImg = { value: this.texture }; s.uniforms.uOn = this.on;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uImg; uniform float uOn;').replace('#include <emissivemap_fragment>', `
        vec2 grid = vUv * vec2(${W}.0, ${H}.0), fw = max(fwidth(grid), vec2(1e-5)); vec3 far = texture2D(uImg, vUv).rgb;
        vec2 f = fract(grid); vec3 near = texture2DLodEXT(uImg, (floor(grid) + .5) / vec2(${W}.0, ${H}.0), 0.0).rgb; float s3 = f.x * 3.0, lane = floor(s3), aa = clamp(fw.x * 3.0, .001, .5);
        float bar = smoothstep(.10, .10 + aa, fract(s3)) * smoothstep(.10, .10 + aa, 1.0 - fract(s3)) * smoothstep(.06, .06 + aa / 3.0, f.y) * smoothstep(.06, .06 + aa / 3.0, 1.0 - f.y);
        vec3 sub = near * bar * vec3(lane < .5, lane > .5 && lane < 1.5, lane > 1.5) * 1.25;
        totalEmissiveRadiance = mix(sub, far, smoothstep(.16, .34, max(fw.x, fw.y))) * uOn;`);
    };
    m.customProgramCacheKey = () => 'screen'; return m;
  }
  /** Redraws only when something visible changed. text() supplies localised strings. */
  draw({ state, pattern, menu, source }, text) {
    const key = [state, pattern, menu, source, text('s_no_signal')].join('|'); if (key === this.key) return false; this.key = key;
    this.on.value = state === 'off' ? 0 : 1; this.led.value.set(state === 'image' ? 0xffffff : state === 'no_signal' ? 0xff6a00 : 0x000000);
    const g = this.g, font = (s, w = 400) => `${w} ${s}px Plex, "Leelawadee UI", sans-serif`; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (state === 'image') this[pattern]?.(g, font, source);
    if (state === 'no_signal') { g.fillStyle = '#14181b'; g.fillRect(660, 420, 600, 240); g.fillStyle = '#fff'; g.font = font(58, 600); g.fillText(text('s_no_signal'), W / 2, 510); g.fillStyle = '#b9c4ca'; g.font = font(34); g.fillText(source, W / 2, 592); }
    if (menu && state !== 'off') {
      g.textAlign = 'left'; g.fillStyle = '#14181b'; g.fillRect(1150, 640, 700, 370); g.fillStyle = '#c9161d'; g.fillRect(1150, 640, 700, 8); g.fillStyle = '#fff'; g.font = font(38, 600); g.fillText(text('osd_t'), 1190, 704);
      [[text('osd_src'), source], [text('osd_res'), '1920 x 1080']].forEach(([a, b], i) => { const y = 800 + i * 90; g.font = font(32); g.fillStyle = '#b9c4ca'; g.textAlign = 'left'; g.fillText(a, 1190, y); g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(b, 1810, y); });
    }
    this.texture.needsUpdate = true; return true;
  }
  bars(g) { ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'].forEach((c, i) => { g.fillStyle = c; g.fillRect(Math.round(i * W / 7), 0, Math.ceil(W / 7), 760); }); for (let i = 0; i < 11; i++) { const v = Math.round(i * 25.5); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.round(i * W / 11), 760, Math.ceil(W / 11), H - 760); } }
  grid(g, font) {
    g.strokeStyle = '#8b979d'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x += 120) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 0; y <= H; y += 120) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6); g.beginPath(); g.arc(W / 2, H / 2, 420, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.font = font(44, 600); [['1', 60, 60], ['2', W - 60, 60], ['3', 60, H - 60], ['4', W - 60, H - 60]].forEach(a => g.fillText(...a));
  }
  gray(g) { const l = g.createLinearGradient(0, 0, W, 0); l.addColorStop(0, '#000'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(0, 0, W, 540); for (let i = 0; i < 16; i++) { const v = i * 17; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 120, 540, 120, 540); } }
  text(g, font, source) { g.fillStyle = '#f4f6f7'; g.fillRect(0, 0, W, H); g.fillStyle = '#192125'; g.font = font(150, 600); g.fillText('COM-LAB', W / 2, 400); g.font = font(64); g.fillText('แดง เขียว น้ำเงิน รวมกันเป็นภาพ', W / 2, 580); g.font = font(44); g.fillText(`1920 x 1080   ${source}`, W / 2, 700); g.fillStyle = '#d81e1e'; g.fillRect(660, 820, 180, 60); g.fillStyle = '#1ea03a'; g.fillRect(870, 820, 180, 60); g.fillStyle = '#1f4fd8'; g.fillRect(1080, 820, 180, 60); }
  dispose() { this.texture.dispose(); }
}
