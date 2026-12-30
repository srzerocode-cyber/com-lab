// Light strip preview. Only the translucent strip on the pin 1 side is lit. This is a picture, not a lighting controller.
import * as THREE from 'three';
export const COLOURS = { teal: 0x18e0c8, blue: 0x2b6bff, magenta: 0xff3aa0, amber: 0xffa22b, white: 0xf4f7ff };
export class RgbPreview {
  constructor() { this.power = true; this.mode = 'gradient'; this.colour = 'blue'; this.u = { uMode: { value: 0 }, uCol: { value: new THREE.Color() }, uT: { value: 0 }, uSpan: { value: new THREE.Vector2(0, 1) } }; }
  attach(batches) {
    const b = batches.batches.find(x => x.name === 'batch_light_guide'); if (!b) return; const m = b.material, g = b.geometry; g.computeBoundingBox(); this.u.uSpan.value.set(g.boundingBox.min.x, g.boundingBox.max.x); m.emissiveMap = null; m.emissive.set(0xffffff); m.emissiveIntensity = 1;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong; uniform vec2 uSpan;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAlong = (position.x - uSpan.x) / (uSpan.y - uSpan.x);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong; uniform float uMode; uniform vec3 uCol; uniform float uT;\nvec3 hue(float h) { return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }')
        .replace('#include <emissivemap_fragment>', 'vec3 led = uMode < .5 ? vec3(0.) : uMode < 1.5 ? uCol : mix(vec3(1.), hue(fract(.55 + vAlong * .3 + uT)), .82); totalEmissiveRadiance = led * .85; if (uMode > .5) diffuseColor.rgb *= mix(vec3(1.), led, .6);');
    }; m.customProgramCacheKey = () => 'light_strip'; m.needsUpdate = true; this.apply();
  }
  set(o) { Object.assign(this, o); this.apply(); }
  setPower(on) { this.power = on; this.apply(); }
  apply() { this.u.uMode.value = this.power ? { off: 0, solid: 1, gradient: 2 }[this.mode] : 0; this.u.uCol.value.set(COLOURS[this.colour]); }
  get animated() { return this.power && this.mode === 'gradient'; }
  /** Slow drift, one turn of the colours in 40 s. */
  step(dt) { if (!this.animated) return false; this.u.uT.value = (this.u.uT.value + dt / 40) % 1; return true; }
}
