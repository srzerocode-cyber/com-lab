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
import { MaterialOverrideController } from './MaterialOverrideController.js';
import { LightingController } from './LightingController.js';
import { SignalAnchorRegistry } from './SignalAnchorRegistry.js';
import { AnimationStateMachine } from './AnimationStateMachine.js';
import { PerformanceManager } from './PerformanceManager.js';
import { SwitchMacro } from './SwitchMacro.js';

const FILES = { high: 'keyboard_web_high.glb', balanced: 'keyboard_web_balanced.glb', low: 'keyboard_web_low.glb' };
const DOTS = Array.from({ length: 10 }, (_, i) => `status_led_${String(i + 1).padStart(2, '0')}`), ON = new THREE.Color(.1, .9, .35), OFF = new THREE.Color(0, 0, 0);

export class Explorer extends EventTarget {
  constructor(canvas, cfg = {}) {
    super(); this.canvas = canvas; this.loader = new AssetLoader({ assetBase: '../exports', metadataBase: '../metadata', dracoPath: 'vendor/three/addons/libs/draco/gltf/', ...cfg });
    this.sm = new AnimationStateMachine(); this.sm.on(s => this.emit('state', s));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, localClippingEnabled: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.world = new THREE.Group(); this.world.scale.setScalar(1000); this.scene.add(this.world);   // glTF metres -> millimetres
    this.perf = new PerformanceManager(this.renderer); this.lighting = new LightingController(this.renderer, this.scene); this.lighting.set('clean_engineering');
    this.materials = new MaterialOverrideController(); this.speed = 1; this.paused = false; this.selected = null; this.macroOn = false; this.rgb = 0; this.dirty = true; this.last = 0;
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'key_layout', 'instance_map', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths']);
    this.registry = new ComponentRegistry(this.meta.components, this.meta.key_layout, this.meta.instance_map);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.macroOn ? null : this.pick(r), onSelect: id => !this.macroOn && this.select(id), onHover: (id, e) => this.emit('hover', { id, e }) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t, sid: this.mech.sid, th: this.mech.threshold, lv: this.level };
    const model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); model.scene.visible = false; this.scene.updateMatrixWorld(true);
    this.batches = new BatchScene(model, this.registry, this.meta.key_layout.dimensions?.plate_w ?? 362); this.batches.rgbUniform.value = this.rgb; this.scene.add(this.batches.group);
    this.assembly = new AssemblyController(model); const reduced = this.reduced;
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); this.mech = new MechanicalAnimationController(this.registry, this.assembly);
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; this.mech.sid = keep.sid; this.mech.threshold = keep.th; }
    this.applyAll(); this.perf.reset(); this.emit('level', level);
  }
  // ---- commands -------------------------------------------------------------
  get canPress() { return this.macroOn || (this.explosion.value === 0 && this.explosion.target === 0); }
  explodeTo(t, { camera = true } = {}) {
    if (this.macroOn) this.closeMacro(); this.mech.releaseAll(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t);
    this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) { this.autoCam = true; this.camera.goTo(t > .3 ? 'exploded' : 'hero', 2.1 / this.speed); }
    this.emit('change');
  }
  scrub(t) { if (this.macroOn) this.closeMacro(); this.mech.releaseAll(); this.explosion.scrub(t); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.explosion.scrub(0); this.explodeTo(1); }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.mech.measuring ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id) this.isolate(false); else this.focus(); }
    const r = id && this.batches.records.find(r => this.materials.belongs(r, id, this.registry)); this.floating.select(r ? r.path.find(n => n.endsWith('__float'))?.slice(0, -7) : null);
    this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  focus(id = this.selected) { if (id) this.camera.focus(this.batches.bounds(r => this.materials.belongs(r, id, this.registry))); }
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
  setRgb(on) { this.rgb = on ? 1 : 0; this.batches.rgbUniform.value = this.rgb; this.dirty = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) this.floating.setLevel('off'); } }
  key(fn) { if (!this.canPress) { this.emit('blocked'); return false; } this.paused = false; fn(this.mech); this.sm.to('MECHANICAL_SIMULATION'); this.dirty = true; return true; }
  async openMacro() {
    if (!this.macro) { const m = await this.loader.model('switch_w_macro.glb', p => this.emit('progress', p)); this.macro = new SwitchMacro(m, this.batches.rgbUniform); this.scene.add(this.macro.group); }
    if (this.macroOn) return; this.mech.releaseAll(); this.mech.sid = 'w'; this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() }; this.macroOn = true; this.macro.group.visible = true; this.batches.group.visible = false;
    const b = this.macro.box(), c = b.getCenter(new THREE.Vector3()); this.camera.tween(new THREE.Vector3(7, 9, 48), c, 0); this.camera.focus(b, this.reduced ? 0 : .6, 1.02); this.camera.controls.minDistance = 14; this.dirty = true; this.emit('change');
  }
  closeMacro() { if (!this.macroOn) return; this.macroOn = false; this.macro.group.visible = false; this.batches.group.visible = true; this.camera.controls.minDistance = 26; this.mech.releaseAll(); this.camera.tween(this.saved.p, this.saved.t, 0); this.dirty = true; this.emit('change'); }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.closeMacro(); this.paused = false; Object.assign(this.materials, { look: 'solid', isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false);
    this.setRgb(false); this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.lighting.set('clean_engineering');
    this.mech.releaseAll(); this.explosion.to(0); this.sm.to('RESETTING'); this.camera.goTo('hero'); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.mech.snapRest(); this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('keycap_macro', 0), this.setRgb(true), wait(.5)), () => (go('dial_macro', 2.6), wait(2.7)), () => (go('three_quarter', 2.2), wait(2.1)), () => (this.explodeTo(1), wait(5.6)), () => (this.explodeTo(0), wait(4.6)), () => (go('hero', 1.6), wait(1.7))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) { const r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null); return r?.component ?? null; }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.onResize?.(w, h); this.dirty = true; this.sized = true; }
  applyAll() {
    this.mech.apply(); this.explosion.apply(); this.floating.apply(); this.world.updateMatrixWorld(); this.batches.sync(); this.#dots(); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
    this.macro?.apply(this.mech.depth('w'), this.mech.threshold);
  }
  #dots() { let d = 0; for (const f of this.mech.keys.values()) d = Math.max(d, f.value); const n = Math.round(d / 2.8 * 10); if (n !== this.dots) { this.dots = n; DOTS.forEach((s, i) => this.batches.setColour(s, i < n ? ON : OFF)); } }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) { moved = this.explosion.update(dt, rate) || moved; this.floating.suppressed = this.mech.measuring; moved = this.floating.update(dt, rate, this.explosion.value) || moved; moved = this.mech.update(dt * rate) || moved; }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    if (moved && !this.paused) {
      if (this.sm.state === 'RESETTING') { if (!this.explosion.moving && !this.mech.measuring && !this.camera.move) this.finishReset(); }
      else if (['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'].includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); }
      this.emit('motion');
    } else if (this.sm.state === 'RESETTING' && !this.camera.move) this.finishReset();
    return moved;
  }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt);
    const cam = this.camera.update(dt); if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.macroOn || this.materials.cut); this.renderer.render(this.scene, this.camera.camera); this.dirty = false; if (raw < 500) this.perf.frame(raw); this.idleFrames = 0; this.onFrame?.(); }
  }
}
