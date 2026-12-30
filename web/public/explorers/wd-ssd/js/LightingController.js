// Neutral product studio: image-based softboxes plus one shadow-casting key light, sized for an 80 mm drive seen from its key side.
import * as THREE from 'three';
const DESK = -1.77;
const PRESETS = {
  clean_engineering: { bg: 0xe9ecee, room: 1.6, env: 1.75, key: 3.4, shadow: .22 },
  premium_dark: { bg: 0x23282b, room: .5, env: 2.1, key: 3.2, shadow: .5 },
  neutral_inspection: { bg: 0xd6d9da, room: 1.8, env: 1.7, key: 2.2, shadow: .22 },
  macro_component: { bg: 0xdde2e4, room: 1.6, env: 2.0, key: 3, shadow: .22 },
};
export class LightingController {
  constructor(renderer, scene) {
    this.scene = scene; this.pmrem = new THREE.PMREMGenerator(renderer); this.cache = {};
    this.key = new THREE.DirectionalLight(0xffffff, 1.5); this.key.position.set(170, 420, -190); this.key.target.position.set(34, 0, 0); this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.radius = 6; this.key.shadow.bias = -.0004; this.key.shadow.normalBias = .35;
    Object.assign(this.key.shadow.camera, { left: -115, right: 115, top: 115, bottom: -115, near: 80, far: 1000 }); scene.add(this.key, this.key.target);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .26 })); this.floor.position.y = DESK; scene.environmentRotation.y = Math.PI; this.floor.receiveShadow = true; scene.add(this.floor); scene.background = new THREE.Color();
  }
  #env(room) {
    const s = new THREE.Scene(), box = (c, i, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    box(0xdfe4e6, room * .42, 24, 16, 24, 0, 4, 0); box(0xffffff, 9, 7, .1, 4.5, -3.5, 8.5, 1); box(0xffffff, 6, 9, 1.4, .1, 1.5, 5, -9); box(0xf3f8ff, 4, .1, 3, 7, 9, 4, 1); box(0xffffff, .9, 10, 3, .1, 0, 3.4, 10);
    const t = this.pmrem.fromScene(s, .03).texture; s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
  }
  set(name) {
    const p = PRESETS[name]; this.name = name; this.scene.environment = this.cache[name] ??= this.#env(p.room); this.scene.environmentIntensity = p.env;
    this.scene.background.set(p.bg); this.key.intensity = p.key; this.shadow = p.shadow;
  }
  /** Contact shadow fades as the assembly lifts off the desk. */
  update(explode, hideFloor, drop = 0) { this.floor.position.y = DESK - drop; this.floor.material.opacity = this.shadow * (1 - .25 * explode); this.floor.visible = !hideFloor; }
}
