// Orchestrates the controllers. No DOM beyond the canvas; the UI talks to this class only.
import * as THREE from 'three';
import { AssetLoader } from './AssetLoader.js';
import { ComponentRegistry } from './ComponentRegistry.js';
import { BatchScene } from './BatchScene.js';
import { AssemblyController } from './AssemblyController.js';
import { ExplosionController } from './ExplosionController.js';
import { FloatingMotionController } from './FloatingMotionController.js';
import { MechanicalAnimationController } from './MechanicalAnimationController.js';
import { CameraController } from './CameraController.js';
import { SelectionController } from './SelectionController.js';
import { MaterialOverrideController, INNER } from './MaterialOverrideController.js';
import { LightingController } from './LightingController.js';
import { SignalAnchorRegistry } from './SignalAnchorRegistry.js';
import { AnimationStateMachine } from './AnimationStateMachine.js';
import { PerformanceManager } from './PerformanceManager.js';
import { OpticalCutaway } from './OpticalCutaway.js';
import { ScreenController } from './ScreenController.js';
import { VesaMeasure } from './VesaMeasure.js';
import { screenState } from './DisplayState.js';

const FILES = { high: 'monitor_web_high.glb', balanced: 'monitor_web_balanced.glb', low: 'monitor_web_low.glb' };
export const VIEW = { front: [-.45, .22, 1], rear: [.5, .32, -1], below: [.12, -.62, -1], osd: [-.3, .2, -1], ips: [-.55, .3, 1] }, NAME = { hdmi_1: 'HDMI 1', hdmi_2: 'HDMI 2', dp_1: 'DisplayPort' };

export class Explorer extends EventTarget {
  constructor(canvas, cfg = {}) {
    super(); this.canvas = canvas; this.loader = new AssetLoader({ assetBase: '../exports', metadataBase: '../metadata', dracoPath: 'vendor/three/addons/libs/draco/gltf/', ...cfg });
    this.sm = new AnimationStateMachine(); this.sm.on(s => this.emit('state', s));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, localClippingEnabled: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.world = new THREE.Group(); this.world.scale.setScalar(1000); this.scene.add(this.world);   // glTF metres -> millimetres
    this.perf = new PerformanceManager(this.renderer); this.lighting = new LightingController(this.renderer, this.scene); this.lighting.set('clean_engineering');
    this.materials = new MaterialOverrideController(); this.speed = 1; this.paused = false; this.selected = null; this.macroOn = false; this.power = false; this.source = 'hdmi_1'; this.pattern = 'bars'; this.menu = false; this.zoomed = null; this.text = k => k; this.screen = new ScreenController(this.renderer); this.dirty = true; this.last = 0;
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'display_layout', 'ips_cutaway', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths']);
    this.registry = new ComponentRegistry(this.meta.components);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.zoomed || this.lockPick ? null : this.macroOn ? this.macro.pick(r) : this.pick(r), onSelect: id => !this.zoomed && !this.lockPick && this.select(id), onHover: (id, e) => this.emit('hover', { id, e }) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t, mech: this.mech };
    const model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); this.scene.updateMatrixWorld(true);
    this.batches = new BatchScene(model, this.registry, this.screen); this.scene.add(this.batches.group);
    this.assembly = new AssemblyController(model); const reduced = this.reduced;
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (keep) { this.mech = keep.mech; this.mech.assembly = this.assembly; } else this.mech = new MechanicalAnimationController(this.assembly, (t, d) => this.emit(t, d));
    const shown = this.vesa?.group.visible; this.vesa = new VesaMeasure(model.byName.get('body_frame'), this.meta.display_layout, this.text('mm')); this.vesa.group.visible = !!shown; model.scene.visible = true; model.scene.traverse(o => { if (o.isMesh && this.batches.records.some(r => r.mesh === o)) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); this.materials.absent = this.mech.absent; this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.perf.reset(); this.emit('level', level);
  }
  // ---- commands -------------------------------------------------------------
  get ready() { return !this.macroOn && this.explosion.value === 0 && this.explosion.target === 0; }
  get display() { return { power_state: this.power && this.explosion.value === 0 && this.explosion.target === 0 ? 'on' : 'off', connected_inputs: this.mech.connected(), selected_input: this.source }; }
  get screenState() { return screenState(this.display); }
  explodeTo(t, { camera = true } = {}) {
    this.#prepare(t); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t);
    this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) { this.autoCam = true; this.camera.goTo(t > .3 ? 'exploded' : this.materials.look === 'solid' ? 'hero' : 'rear_three_quarter', 2.1 / this.speed); }
    this.emit('change');
  }
  /** Separating always starts from the neutral pose: straight, stand in place, no cables, screen off. */
  #prepare(t) {
    if (this.macroOn) this.closeMacro(); if (this.zoomed) this.leavePixels(); if (t <= 0) return; if (this.power || this.mech.connected().length) this.emit('unplugged');
    this.power = false; this.menu = false; this.mech.removeAll(); this.mech.setTilt(0); this.mech.setStand(true); this.vesa.group.visible = false;
  }
  scrub(t) { this.#prepare(t); this.explosion.scrub(t); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.explosion.scrub(0); this.explodeTo(1); }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.mech.moving ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (this.autoClear && id !== this.selected) { this.autoClear = false; if (this.materials.look === 'transparent') this.materials.look = 'solid'; }
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id) this.isolate(false); else this.focus(); }
    if (this.macro) this.macro.select(id); const r = id && this.batches.records.find(r => this.materials.belongs(r, id, this.registry)); this.floating.select(r ? r.path.find(n => n.endsWith('__float'))?.slice(0, -7) : null);
    this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  focus(id = this.selected) { if (!id || this.macroOn) return; if (INNER.test(id) && this.registry.get(id).view_hint === 'rear' && this.materials.look === 'solid') { this.autoClear = true; this.look('transparent'); } this.camera.focus(this.batches.bounds(r => this.materials.belongs(r, id, this.registry)), .95, 1.45, VIEW[this.registry.get(id).view_hint]); }
  isolate(on) {
    if (on && !this.selected) return false;
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.dirty = true; this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.dirty = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.dirty = true; this.emit('change'); }
  look(l) { this.materials.look = l; this.materials.apply(); this.dirty = true; this.emit('change'); }
  cut(on, at = this.materials.cutAt) { this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.dirty = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); } } }
  // ---- mechanical and display commands ---------------------------------------
  #act(fn) { if (!this.ready) { this.emit('blocked'); return false; } this.paused = false; if (this.zoomed) this.leavePixels(); const r = fn(this.mech); this.sm.to('MECHANICAL_SIMULATION'); this.touch = true; this.dirty = true; this.emit('change'); return r ?? true; }
  setTilt(deg, now) { return this.#act(m => m.standShown ? (m.setTilt(deg, now), true) : false); }
  setStand(show) { return this.#act(m => { m.setStand(show); }); }
  setVesa(on) { if (on && !this.ready) { this.emit('blocked'); return false; } this.vesa.group.visible = on; if (on) this.camera.goTo('vesa_macro'); this.dirty = true; this.emit('change'); return true; }
  insert(plug, port) { return this.#act(m => m.insert(plug, port)); }
  remove(plug) { return this.#act(m => { m.remove(plug); }); }
  setPower(on) { return this.#act(m => { m.press(); this.power = on; if (!on) this.menu = false; if (on) m.ac.target = 1; }); }
  setSource(id) { this.source = id; if (this.ready) this.#act(m => { m.press(); }); else this.emit('change'); this.touch = true; }
  setPattern(p) { this.pattern = p; this.touch = true; this.dirty = true; this.emit('change'); }
  setMenu(on) { if (this.screenState === 'off') return false; return this.#act(m => { m.press(); this.menu = on; }); }
  /** Close view of the pixel grid. Puts a valid picture on the panel first, and restores the camera on exit. */
  enterPixels(x = 274.5, y = 760.5) {
    if (!this.ready) { this.emit('blocked'); return false; } let changed = false;
    if (this.screenState !== 'image') { changed = true; const m = this.mech; m.removeAll(); m.plugs.hdmi.f.snap(0); m.plugs.dp.f.snap(0); m.insert('hdmi', 'hdmi_1'); m.plugs.hdmi.f.snap(1); m.ac.snap(1); this.source = 'hdmi_1'; this.power = true; }
    this.mech.setTilt(0, true); this.menu = false; this.zoomed ??= { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() }; const L = this.meta.display_layout.panel, u = x / 1920, v = 1 - y / 1080, t = new THREE.Vector3((u - .5) * L.active_area_mm[0], L.active_z[0] + v * L.active_area_mm[1], -.9);
    this.camera.setNear(.4); this.camera.controls.minDistance = 3; this.applyAll(); this.camera.tween(t.clone().add(new THREE.Vector3(0, 0, 5.4)), t, 1.4); this.emit('change'); return changed ? 'demo' : true;
  }
  leavePixels() { if (!this.zoomed) return; const z = this.zoomed; this.zoomed = null; this.camera.controls.minDistance = 60; this.camera.tween(z.p, z.t, 1.1); this.emit('change'); }
  async openMacro() {
    if (!this.macro) { const m = await this.loader.model('ips_cutaway.glb', p => this.emit('progress', p)); this.macro = new OpticalCutaway(m, this.meta.ips_cutaway, this.registry); this.scene.add(this.macro.group); }
    if (this.macroOn) return; if (this.zoomed) this.leavePixels(); if (this.materials.isolated) this.isolate(false); this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() }; this.macroOn = true; this.macro.group.visible = true; this.batches.group.visible = false; this.world.visible = false; this.macro.select(this.selected);
    const b = this.macro.box(); this.camera.focus(b, 0, .78, VIEW.ips); this.camera.setNear(2); this.camera.controls.minDistance = 40; this.dirty = true; this.emit('change');
  }
  closeMacro() { if (!this.macroOn) return; this.macroOn = false; this.macro.group.visible = false; this.batches.group.visible = this.world.visible = true; this.camera.controls.minDistance = 60; this.camera.setNear(5); this.camera.tween(this.saved.p, this.saved.t, 0); if (this.selected && this.registry.inCutaway(this.selected)) this.select(null); this.dirty = true; this.emit('change'); }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.closeMacro(); if (this.zoomed) this.leavePixels(); this.paused = false; Object.assign(this.materials, { look: 'solid', isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false);
    this.power = this.menu = false; this.source = 'hdmi_1'; this.pattern = 'bars'; this.vesa.group.visible = false; this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.lighting.set('clean_engineering');
    this.mech.removeAll(); this.mech.setTilt(0); this.mech.setStand(true); this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.mech.snapRest(); this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('chin_macro', 0), wait(.5)), () => (go('three_quarter', 2.6), this.setPower(true), this.insert('hdmi', 'hdmi_1'), wait(2.9)), () => (go('rear_three_quarter', 2.6), wait(2.8)), () => (this.explodeTo(1), wait(5.4)), () => (this.explodeTo(0), wait(4.8)), () => (go('hero', 1.6), wait(1.7))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) { const r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null); return r?.component ?? null; }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.onResize?.(w, h); this.dirty = true; this.sized = true; }
  applyAll() {
    this.mech.apply(); this.explosion.apply(); const ab = this.mech.absent, k = [...ab].join(); if (k !== this.abKey) { this.abKey = k; this.materials.absent = ab; this.materials.apply(); } this.floating.apply(); this.world.updateMatrixWorld(); this.batches.sync(); this.#draw(); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #draw() { const st = this.screenState; this.screen.draw({ state: st, pattern: this.pattern, menu: this.menu, source: NAME[this.source] }, this.text); if (st !== this.lastState) { this.lastState = st; this.emit('screen', st); } }
  retext(fn) { this.text = fn; this.vesa.setUnit(fn('mm')); this.touch = true; }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) { moved = this.explosion.update(dt, rate) || moved; this.floating.suppressed = this.mech.measuring || !!this.zoomed; moved = this.floating.update(dt, rate, this.explosion.value) || moved; moved = this.mech.update(dt * rate) || moved; }
    if (this.macroOn && this.macro.update(dt)) this.dirty = true;
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    if (moved && !this.paused) {
      if (this.sm.state === 'RESETTING') { if (!this.explosion.moving && !this.mech.moving && !this.camera.move) this.finishReset(); }
      else if (['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'].includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); }
      this.emit('motion');
    } else if (this.sm.state === 'RESETTING' && !this.camera.move && !this.explosion.moving && !this.mech.moving) this.finishReset();
    return moved;
  }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt);
    const cam = this.camera.update(dt); if (!this.zoomed && !this.macroOn && !this.camera.move && this.camera.camera.near < 5) { this.camera.setNear(5); this.dirty = true; } if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.macroOn || this.materials.cut || this.mech.stand.value > 0); this.renderer.render(this.scene, this.camera.camera); this.dirty = false; if (raw < 500) this.perf.frame(raw); this.idleFrames = 0; this.onFrame?.(); }
  }
}
