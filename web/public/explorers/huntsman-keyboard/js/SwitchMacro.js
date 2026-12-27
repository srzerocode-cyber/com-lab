// Sectioned W switch. Follows the same depth value as the keyboard; optics are conceptual and labelled as such.
import * as THREE from 'three';
import { TRAVEL } from './MechanicalAnimationController.js';
import { prepare } from './BatchScene.js';
export class SwitchMacro {
  constructor(model, rgb) {
    this.group = new THREE.Group(); this.group.scale.setScalar(1000); this.group.add(model.scene); this.n = k => model.byName.get(k); this.group.visible = false;
    model.scene.traverse(o => { if (o.isMesh && ['housing_clear', 'lens'].includes(o.material.name)) o.material = prepare(o.material, o.material.name, rgb, false); if (o.isMesh && o.material.transmission) { o.material.transmission = 0; o.material.transparent = true; o.material.opacity = .4; o.material.depthWrite = false; } });
    this.rest = Object.fromEntries(['macro_cap_w', 'macro_stem_w'].map(k => [k, this.n(k).position.y])); this.beamY = this.n('macro_beam').scale.y;
    const teal = new THREE.MeshBasicMaterial({ color: 0xc2410c, depthTest: false, transparent: true, opacity: .95 }), dark = new THREE.MeshBasicMaterial({ color: 0x2460ed, depthTest: false, transparent: true });
    this.marker = new THREE.Mesh(new THREE.BoxGeometry(9, .09, .09), teal); this.pointer = new THREE.Mesh(new THREE.ConeGeometry(.42, 1, 3).rotateZ(Math.PI / 2), dark); this.scale = new THREE.Group();
    for (let i = 0; i <= 14; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(i % 5 ? .5 : 1, .05, .05), new THREE.MeshBasicMaterial({ color: 0x3f4a50, depthTest: false, transparent: true })); l.position.set(i % 5 ? .25 : .5, -i * .2, 0); this.scale.add(l); }
    this.top = 4.2; this.x = 12.2; this.z = 2.6; const holder = new THREE.Group(); holder.add(this.marker, this.pointer, this.scale); this.scale.position.set(this.x, this.top, this.z); this.marker.position.set(this.x + 3.2, 0, this.z); this.marker.scale.x = .62; this.pointer.position.set(this.x - .75, 0, this.z);
    holder.traverse(o => { o.renderOrder = 9; }); holder.scale.setScalar(.001); model.scene.add(holder);
  }
  apply(depth, threshold) {
    for (const k of ['macro_cap_w', 'macro_stem_w']) this.n(k).position.y = this.rest[k] - depth; this.n('macro_spring').scale.y = (2.62 - .92 * depth) / 2.62; this.n('macro_beam').scale.y = Math.max(.001, this.beamY * (1 - depth / TRAVEL));
    this.pointer.position.y = this.top - depth; this.marker.position.y = this.top - threshold;
  }
  box() { return new THREE.Box3(new THREE.Vector3(-10, -5, -3), new THREE.Vector3(16.5, 9.5, 3)); }
}
