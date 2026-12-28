// Light bar preview. Each module has its own mode and colour; "linked" copies one choice to both. This is a picture, not a lighting controller.
import * as THREE from 'three';
export const COLOURS = { teal: 0x18e0c8, blue: 0x2b6bff, magenta: 0xff3aa0, amber: 0xffa22b, white: 0xf4f7ff };
export class RgbPreview {
  constructor() { this.linked = true; this.power = true; this.modules = { dimm_01: { mode: 'gradient', colour: 'teal' }, dimm_02: { mode: 'gradient', colour: 'teal' } }; this.u = { uMode: { value: new THREE.Vector2(2, 2) }, uCol: { value: [new THREE.Color(), new THREE.Color()] }, uT: { value: 0 }, uHalf: { value: 63 } }; }
  attach(batches) {
    const b = batches.batches.find(x => x.name === 'batch_diffuser'); if (!b) return; const first = batches.records.find(r => r.batch === b && r.path.includes('dimm_01')).iid, m = b.material, g = b.geometry; g.computeBoundingBox(); this.u.uHalf.value = Math.max(Math.abs(g.boundingBox.min.x), g.boundingBox.max.x); m.emissiveMap = null; m.emissive.set(0xffffff); m.emissiveIntensity = 1; m.needsUpdate = true;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMod; varying float vAlong; uniform float uHalf;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vMod = getIndirectIndex(gl_DrawID) == ${first}. ? 0. : 1.; vAlong = position.x / uHalf;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMod; varying float vAlong; uniform vec2 uMode; uniform vec3 uCol[2]; uniform float uT;\nvec3 hue(float h) { return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }')
        .replace('#include <emissivemap_fragment>', 'float md = vMod < .5 ? uMode.x : uMode.y; vec3 led = md < .5 ? vec3(0.) : md < 1.5 ? (vMod < .5 ? uCol[0] : uCol[1]) : mix(vec3(1.), hue(fract(.55 + vAlong * .3 + uT)), .82); totalEmissiveRadiance = led * .85; if (md > .5) diffuseColor.rgb *= mix(vec3(1.), led, md < 1.5 ? .92 : .5);');
    }; m.customProgramCacheKey = () => 'light_bar'; this.apply();
  }
  set(module, o) { for (const id of this.linked ? Object.keys(this.modules) : [module]) Object.assign(this.modules[id], o); this.apply(); }
  link(on) { this.linked = on; if (on) { Object.assign(this.modules.dimm_02, this.modules.dimm_01); this.apply(); } }
  setPower(on) { if (on !== this.power) { this.power = on; this.apply(); } }
  apply() { const N = { off: 0, solid: 1, gradient: 2 }, v = id => this.power ? N[this.modules[id].mode] : 0; this.u.uMode.value.set(v('dimm_01'), v('dimm_02')); this.u.uCol.value[0].set(COLOURS[this.modules.dimm_01.colour]); this.u.uCol.value[1].set(COLOURS[this.modules.dimm_02.colour]); }
  get animated() { return this.power && Object.values(this.modules).some(m => m.mode === 'gradient'); }
  /** Slow drift, one turn of the colours in 40 s. */
  step(dt) { if (!this.animated) return false; this.u.uT.value = (this.u.uT.value + dt / 40) % 1; return true; }
}
