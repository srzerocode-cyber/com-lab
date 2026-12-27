// Layered IPS teaching model. Separate asset, not to scale; every layer is an educational approximation.
import * as THREE from 'three';
import { Follower } from './motion.js';
const FILM = { light_guide: .8, optical_film: .85, polarizer: .78, glass: .3, ito: .7 };
const TINT = { edu_reflector: 0xf2f3f3, edu_backlight_source: 0xa9d8d2, edu_diffuser: 0xcdd5db, edu_prism_film: 0xb3c4d8, edu_polarizer_rear: 0x5d6675, edu_polarizer_front: 0x5d6675, edu_surface: 0xd5dde1 };   // display tints that keep the pale films apart
export class OpticalCutaway {
  constructor(model, data, registry) {
    this.model = model; this.layers = data.layers; this.group = new THREE.Group(); this.group.scale.setScalar(1000); this.group.add(model.scene); this.group.visible = false; this.spread = new Follower(1, .3, 1.6); this.meshes = []; this.rest = new Map();
    for (const l of this.layers) this.rest.set(l.component_id, model.byName.get(l.component_id).position.z);
    model.scene.traverse(o => {
      if (!o.isMesh) return; const m = o.material = o.material.clone(); if (m.transmission || FILM[m.name]) { m.transmission = 0; if (FILM[m.name]) Object.assign(m, { transparent: true, opacity: FILM[m.name], depthWrite: false, side: THREE.FrontSide }); }
      for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } if (FILM[m.name] && TINT[o.userData.component]) m.color.set(TINT[o.userData.component]); if (o.userData.component === 'edu_surface') m.opacity = .35; this.meshes.push(o);
    });
    this.apply();
  }
  apply() { for (const l of this.layers) this.model.byName.get(l.component_id).position.z = this.rest.get(l.component_id) - l.spread_y * this.spread.value; }
  update(dt) { if (!this.spread.step(dt)) return false; this.apply(); return true; }
  select(id) { for (const m of this.meshes) { m.material.emissive.set(m.userData.component === id ? 0x0a7872 : 0x000000); m.material.emissiveIntensity = m.userData.component === id ? .45 : m.material.name === 'led_emitter' ? 1 : 0; if (m.material.name === 'led_emitter' && m.userData.component !== id) m.material.emissive.set(0xfff2d8); } }
  pick(ray) { return ray.intersectObjects(this.meshes, false)[0]?.object.userData.component ?? null; }
  box() { return new THREE.Box3().setFromObject(this.group); }
}
