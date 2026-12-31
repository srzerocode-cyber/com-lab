// Two separate assets: the side section of the stacked cache, and the simplified AM4 surroundings. Neither is part of the processor.
import * as THREE from 'three';
import { Follower } from './motion.js';
class SideModel {
  constructor(model, registry) {
    this.model = model; this.group = new THREE.Group(); this.group.scale.setScalar(1000); this.group.add(model.scene); this.group.visible = false; this.meshes = [];
    model.scene.traverse(o => { if (!o.isMesh) return; const m = o.material = o.material.clone(); m.transmission = 0; o.castShadow = o.receiveShadow = true; for (let p = o; p; p = p.parent) { const c = registry.resolve([model.names.get(p)].filter(Boolean)); if (c) { o.userData.component = c; break; } } o.userData.e0 = m.emissive?.clone(); o.userData.i0 = m.emissiveIntensity; this.meshes.push(o); });
  }
  show(id, on) { const o = this.model.byName.get(id); if (o) o.visible = on; }
  select(id) { for (const m of this.meshes) if (m.material.emissive) { const on = m.userData.component === id; m.material.emissive.copy(on ? TEAL : m.userData.e0); m.material.emissiveIntensity = on ? .5 : m.userData.i0; } }
  shown(m) { for (let p = m; p && p !== this.group; p = p.parent) if (!p.visible) return false; return true; }
  pick(ray) { return this.group.visible ? ray.intersectObjects(this.meshes, false).find(h => this.shown(h.object)) ?? null : null; }
  box(id = null) { this.group.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of this.meshes) if (this.shown(m) && (!id || m.userData.component === id)) b.union(t.setFromObject(m)); return b; }
}
const TEAL = new THREE.Color(0x0a7872);
export class CacheSection extends SideModel {
  constructor(model, data, registry) { super(model, registry); this.layers = data.layers; this.spread = new Follower(1, .3, 1.6); this.rest = new Map(this.layers.map(l => [l.component_id, model.byName.get(l.component_id).position.y])); this.setMode('cache'); this.apply(); }
  /** cache: layers apart, processor only. thermal: layers closed, paste, cooler and arrows added. */
  setMode(mode) { this.mode = mode; const heat = mode === 'thermal'; for (const l of this.layers) this.show(l.component_id, l.group === 'cpu' || heat); this.spread.target = heat ? 0 : 1; }
  apply() { for (const l of this.layers) this.model.byName.get(l.component_id).position.y = this.rest.get(l.component_id) + l.spread_z * this.spread.value; }
  update(dt) { if (!this.spread.step(dt)) return false; this.apply(); return true; }
}
/** Original test pictures for the monitor. */
function pattern(kind) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const g = c.getContext('2d'); g.fillStyle = '#0b0f11'; g.fillRect(0, 0, 1024, 576); g.textAlign = 'center';
  if (kind === 'picture') { const col = ['#e8ecee', '#d8b23c', '#38a7a0', '#4f9d55', '#a35f9c', '#c2574a', '#3f6fb5']; col.forEach((v, i) => { g.fillStyle = v; g.fillRect(i * 1024 / 7, 0, 1024 / 7 + 1, 400); }); for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(190 8% ${i * 6}%)`; g.fillRect(i * 64, 400, 65, 176); } g.fillStyle = '#0b0f11'; g.fillRect(312, 200, 400, 120); g.fillStyle = '#fff'; g.font = '700 64px sans-serif'; g.fillText('COM-LAB', 512, 283); }
  else { g.fillStyle = '#dfe6e8'; g.font = '600 56px sans-serif'; g.fillText(kind === 'wrong' ? 'HDMI 2' : 'HDMI 1', 512, 270); g.font = '400 40px sans-serif'; g.fillStyle = '#9fb0b5'; g.fillText('ไม่มีสัญญาณภาพ', 512, 340); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t;
}
export class ContextScene extends SideModel {
  constructor(model, registry) {
    super(model, registry); const ring = r => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, .32, 10, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc2410c, depthTest: false, transparent: true })); m.renderOrder = 9; m.visible = false; return m; };
    this.cpuRing = ring(2.8); this.cpuRing.position.set(-18, 1.4, 18); this.socketRing = ring(3.2); this.socketRing.position.set(-18.8, .2, 18.8); this.mode = null; this.cable = 'board'; this.input = 2; this.leverNode = model.byName.get('context_lever'); this.leverRest = this.leverNode.quaternion.clone(); this.lever(0);
    this.screens = {}; for (const k of ['nosignal', 'wrong', 'picture']) this.screens[k] = pattern(k); this.screen = this.meshes.find(m => m.material.name === 'ctx_screen'); this.applyDisplay();
  }
  setMode(mode, cooler = false) {
    this.mode = mode; this.group.visible = !!mode; const around = mode === 'around', display = mode === 'display';
    for (const id of ['context_ddr4', 'context_gpu']) this.show(id, around || display); for (const id of ['context_video_port', 'context_monitor']) this.show(id, display); for (const id of ['context_cooler', 'context_tim_external']) this.show(id, around && cooler || display);
    this.cpuRing.visible = this.socketRing.visible = mode === 'align'; this.applyDisplay();
  }
  /** k: 0 lever down, 1 raised. */
  lever(k) { this.leverNode.quaternion.copy(this.leverRest).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -k * 88 * Math.PI / 180)); }
  /** This processor has no graphics unit: only the graphics card gives a picture, and only on the matching monitor input. */
  get picture() { return this.cable === 'gpu' && this.input === 1; }
  get verdict() { return this.cable === 'board' ? 'board' : this.input === 1 ? 'ok' : 'input'; }
  setCable(to) { this.cable = to; this.applyDisplay(); }
  setInput(n) { this.input = n; this.applyDisplay(); }
  applyDisplay() { const on = this.mode === 'display'; this.show('context_cable_board', on && this.cable === 'board'); this.show('context_cable_gpu', on && this.cable === 'gpu'); const m = this.screen?.material; if (!m) return; m.map = null; m.color?.set(0); m.emissiveMap = this.screens[this.picture ? 'picture' : this.input === 1 ? 'nosignal' : 'wrong']; m.emissive.set(0xffffff); m.emissiveIntensity = 1; this.screen.userData.e0 = m.emissive.clone(); this.screen.userData.i0 = 1; m.needsUpdate = true; }
  rings(verdict) { const c = verdict === 'good' || verdict === 'locked' ? 0x0a7872 : 0xc2410c; for (const r of [this.cpuRing, this.socketRing]) { r.material.color.set(c); } }
}
