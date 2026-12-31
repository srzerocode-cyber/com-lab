// Orchestrates the controllers. No DOM beyond the canvas and the label layer; the UI talks to this class only.
import * as THREE from 'three';
import { AssetLoader } from './AssetLoader.js';
import { ComponentRegistry } from './ComponentRegistry.js';
import { BatchScene } from './BatchScene.js';
import { AssemblyController } from './AssemblyController.js';
import { ExplosionController } from './ExplosionController.js';
import { FloatingMotionController } from './FloatingMotionController.js';
import { PackageMotionController } from './PackageMotionController.js';
import { CameraController } from './CameraController.js';
import { SelectionController } from './SelectionController.js';
import { MaterialOverrideController, INNER } from './MaterialOverrideController.js';
import { LightingController } from './LightingController.js';
import { SignalAnchorRegistry } from './SignalAnchorRegistry.js';
import { AnimationStateMachine } from './AnimationStateMachine.js';
import { PerformanceManager } from './PerformanceManager.js';
import { SectionCaps } from './SectionCaps.js';
import { CacheSection, ContextScene } from './SideModels.js';
import { GuideLines } from './GuideLines.js';
import { LabelLayer, ends } from './LabelLayer.js';

const FILES = { high: 'cpu_web_high.glb', balanced: 'cpu_web_balanced.glb', low: 'cpu_web_low.glb' }, CLOSE = /_macro$|^engraving|^vcache_cutaway$/;
// lesson -> explosion, camera, labelled components
const LESSON = { flip: { ex: 0, cam: 'hero', labels: [] }, align: { ex: 0, cam: 'align', labels: [] }, around: { ex: 0, cam: 'context', labels: ['context_socket_am4', 'context_ddr4', 'context_gpu', 'context_cooler'] }, display: { ex: 0, cam: 'display', labels: ['context_video_port', 'context_gpu', 'context_monitor'] }, reveal: { ex: .74, cam: 'exploded', labels: ['ihs', 'ccd_zen3', 'iod'] }, compare: { ex: 1, cam: 'vcache_cutaway', labels: ['edu_l3_native', 'vcache_64'] }, cores: { ex: 0, cam: 'core_map', labels: [['ccd_zen3', 'edu_l3_total'], ['iod', 'iod']] }, threads: { ex: 0, cam: 'core_map', labels: [] } };
const VIEW = { pin_array: [-.5, -1, .7], pin1_mark: [-.7, -.6, .7] };

export class Explorer extends EventTarget {
  constructor(canvas, cfg = {}) {
    super(); this.canvas = canvas; this.loader = new AssetLoader({ assetBase: '../exports', metadataBase: '../metadata', dracoPath: 'vendor/three/addons/libs/draco/gltf/', ...cfg });
    this.sm = new AnimationStateMachine(); this.sm.on(s => this.emit('state', s));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, localClippingEnabled: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.world = new THREE.Group(); this.world.scale.setScalar(1000); this.scene.add(this.world);   // glTF metres -> millimetres
    this.perf = new PerformanceManager(this.renderer); this.lighting = new LightingController(this.renderer, this.scene); this.lighting.set('clean_engineering');
    this.materials = new MaterialOverrideController(); this.caps = new SectionCaps(this.materials.plane); this.labels = new LabelLayer(document.querySelector('#labels')); this.speed = 1; this.paused = false; this.selected = null; this.section = null; this.lesson = null; this.cooler = false; this.text = k => k; this.dirty = true; this.last = 0;
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get macroOn() { return !!this.section; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'cache_section', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'package_layout', 'cpu_fixtures']);
    this.registry = new ComponentRegistry(this.meta.components);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.lockPick ? null : this.pick(r), onSelect: id => !this.lockPick && (this.onPick ? this.onPick(id) : this.select(id)), onHover: (id, e) => this.emit('hover', { id, e }) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t, pack: this.pack };
    const model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group, this.guides.lines); this.context?.cpuRing.removeFromParent(); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); this.scene.updateMatrixWorld(true);
    this.batches = new BatchScene(model, this.registry); this.scene.add(this.batches.group); this.batches.group.visible = !this.section;
    this.assembly = new AssemblyController(model); const reduced = this.reduced; this.batches.sync(true); this.guides = new GuideLines(this.assembly, this.batches, this.registry); this.scene.add(this.guides.lines);
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (keep) { this.pack = keep.pack; this.pack.assembly = this.assembly; } else this.pack = new PackageMotionController(this.assembly, (t, d) => this.emit(t, d));
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; }); if (this.context) this.#ring();
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); this.#contextAnchors(); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.perf.reset(); this.emit('level', level);
  }
  #ring() { const f = this.model.byName.get('package_frame'); f.add(this.context.cpuRing); const s = this.context.cpuRing; s.position.set(-18, 1.4, 18); }   // the package frame works in millimetres
  #contextAnchors() { if (this.context) for (const [n, o] of this.context.model.byName) if (n.startsWith('anchor_')) this.model.byName.set(n, o); }
  async loadContext() { if (this.context) return; const m = await this.loader.model('context_am4.glb'); if (this.context) return; this.context = new ContextScene(m, this.registry); this.context.group.add(this.context.socketRing); const r = this.context.socketRing; r.position.multiplyScalar(.001); r.userData.k = .001; r.scale.setScalar(.001); this.scene.add(this.context.group); this.#ring(); this.#contextAnchors(); }
  // ---- commands -------------------------------------------------------------
  get ready() { return !this.section && this.explosion.value === 0 && this.explosion.target === 0; }
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true } = {}) {
    if (name === 'section' || name === 'thermal') return this.openSection(name === 'thermal' ? 'thermal' : 'cache');
    const want = this.want = Symbol(); if (name === 'align' || name === 'around' || name === 'display') await this.loadContext(); if (this.want !== want) return;
    this.closeSection(); if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; if (this.materials.cut) this.materials.setCut(false); this.lesson = this.materials.lesson = name; const L = LESSON[name];
    if (name === 'align') this.pack.beginAlign(); else { this.pack.park(); if (name === 'flip') this.pack.setFlip(true); } if (name !== 'around') this.cooler = false; this.context?.setMode(name === 'align' || name === 'around' || name === 'display' ? name : null, this.cooler);
    if (this.selected && this.registry.inContext(this.selected) && !this.context.group.visible || this.registry.isLogical(this.selected) && !['cores', 'threads'].includes(name)) this.select(null); if (name === 'display') { this.context.setCable('board'); this.context.setInput(2); }
    this.explosion.to(L ? L.ex : 0); if (this.reduced) this.pack.snapTargets(); this.materials.apply(); this.sm.to(this.explosion.moving ? (this.explosion.target > this.explosion.value ? 'EXPLODING' : 'REASSEMBLING') : 'MECHANICAL_SIMULATION'); if (camera) name === 'display' ? this.frameDisplay() : this.camera.goTo(L?.cam ?? 'hero', 1.6 / this.speed); this.touch = true; this.relabel(); this.emit('change');
  }
  /** The whole desk has to fit on narrow screens too. */
  frameDisplay() { if (this.camera.camera.aspect > 1.45) this.camera.goTo('display', 1.6 / this.speed); else this.camera.focus(this.context.box(), 1.6 / this.speed, 1.04, [-.08, .34, 1]); }
  setCooler(on) { if (this.lesson !== 'around') return; this.cooler = on; this.context.setMode('around', on); this.touch = true; this.relabel(); this.emit('change'); }
  #turn(fn) { if (this.lesson !== 'align') return false; const r = fn(this.pack); if (this.reduced) this.pack.snapTargets(); this.sm.to('MECHANICAL_SIMULATION'); this.touch = true; this.emit('change'); return r; }
  rotate() { return this.#turn(p => p.rotate()); }
  seat() { return this.#turn(p => p.seat()); }
  lever(up) { return this.#turn(p => p.setLever(up)); }
  /** Display exercise: 'board' or 'gpu', and monitor input 1 or 2. */
  cable(to) { if (this.lesson !== 'display') return; this.context.setCable(to); this.touch = true; this.emit('change'); }
  input(n) { if (this.lesson !== 'display') return; this.context.setInput(n); this.touch = true; this.emit('change'); }
  raise() { return this.#turn(p => p.raise()); }
  explodeTo(t, { camera = true } = {}) {
    this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t);
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) this.camera.goTo(t > .3 ? 'exploded' : 'hero', 2.1 / this.speed); this.emit('change');
  }
  #leave() { this.want = null; this.closeSection(); if (this.lesson) { this.lesson = this.materials.lesson = null; this.context?.setMode(null); this.cooler = false; if (this.registry.isLogical(this.selected) || this.registry.inContext(this.selected)) this.select(null); this.materials.apply(); this.relabel(); } this.pack.park(); if (this.reduced) this.pack.snapTargets(); this.touch = true; }
  scrub(t) { this.#leave(); if (!this.pack.atRest) this.pack.snapRest(); this.explosion.scrub(t); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.pack.moving ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (this.autoClear && id !== this.selected) { this.autoClear = false; if (this.materials.look === 'transparent') this.materials.look = 'solid'; }
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cache?.select(id); this.context?.select(id); const r = id && this.batches.records.find(r => this.materials.belongs(r, id, this.registry)); this.floating.select(r ? r.path.map(n => n.endsWith('__float') ? n.slice(0, -7) : null).find(n => this.floating.parts.some(p => p.component_id === n)) ?? null : null);
    this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { return this.registry.inSection(id) ? this.cache.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, wide = 1) { if (!id || this.section) return; if (INNER.test(id) && !this.registry.isLogical(id) && this.materials.look === 'solid' && this.explosion.value < .35 && !this.lesson && !this.materials.isolated) { this.autoClear = true; this.look('transparent'); } if (id === 'pin_array' && this.lesson !== 'flip') this.camera.focus(this.box(id), .95, 1.15, VIEW[id]); else this.camera.focus(this.box(id), .95, (id === 'pin1_mark' ? 4 : 1.45) * wide, this.lesson === 'flip' ? null : VIEW[id]); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on && this.lesson) this.#leave();
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.dirty = true; this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.dirty = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.dirty = true; this.emit('change'); }
  look(l) { if (l !== 'solid' && this.lesson) this.#leave(); this.materials.look = l; this.materials.apply(); this.touch = true; this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on && this.lesson) this.#leave(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.dirty = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); } } }
  // ---- side section -----------------------------------------------------------
  async openSection(mode = 'cache') {
    const want = this.want = Symbol(); if (!this.cache) { const m = await this.loader.model('cache_section.glb', p => this.emit('progress', p)); this.cache ??= new CacheSection(m, this.meta.cache_section, this.registry); if (!this.cache.group.parent) this.scene.add(this.cache.group); } if (this.want !== want) return;
    if (this.lesson) this.#leave(); if (this.materials.isolated) this.isolate(false); this.saved ??= { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() }; const swap = this.section !== mode; this.section = mode; this.cache.setMode(mode); if (this.reduced) this.cache.spread.snap(this.cache.spread.target); this.cache.apply(); this.cache.group.visible = true; this.batches.group.visible = false; if (this.context) this.context.setMode(null);
    this.cache.select(this.selected); if (swap) this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  /** Frames the whole section at its final spread. */
  frameSection() { { const k = this.cache.spread.value; this.cache.spread.value = this.cache.spread.target; this.cache.apply(); const b = this.cache.box(); this.cache.spread.value = k; this.cache.apply(); this.camera.focus(b, 0, this.camera.camera.aspect < 1.1 ? 1.35 : .86, [-.32, .2, 1]); } }
  closeSection() { if (!this.section) return; this.section = null; this.cache.group.visible = false; this.batches.group.visible = true; this.camera.tween(this.saved.p, this.saved.t, 0); this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(null); this.relabel(); this.touch = true; this.emit('change'); }
  relabel() {
    const items = this.section ? this.cache.layers.filter(l => l.group !== 'heat' && this.cache.shown(this.cache.model.byName.get(l.component_id))).map(l => l.component_id) : LESSON[this.lesson]?.labels.filter(id => id !== 'context_cooler' || this.cooler) ?? [];
    this.labels.set(items.map(v => Array.isArray(v) ? v : [v, v]).map(([id, txt]) => ({ id, text: this.name(txt), side: this.section ? (/vcache|bond|_iod/.test(id) ? 'l' : 'r') : null, at: () => { const b = this.box(id); return ends(b, !!this.section); } }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.autoClear = false; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(5);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.lighting.set('clean_engineering'); this.context?.select(null); this.cache?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.pack.snapRest(); this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('engraving_macro', 0), wait(1.1)), () => (go('three_quarter', 2.4), wait(2.6)), () => (this.setLesson('flip', { camera: false }), wait(3.2)), () => (this.explodeTo(1), wait(5.6)), () => (this.explodeTo(0), wait(4.6))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) {
    if (this.section) return this.cache.pick(ray)?.object.userData.component ?? null; const hit = this.context?.pick(ray), r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null); if (!hit) return r?.component ?? null; if (!r) return hit.object.userData.component;
    const p = new THREE.Box3(), d = r && ray.ray.intersectBox(this.batches.bounds(q => q === r, p), new THREE.Vector3()); return d && d.distanceTo(ray.ray.origin) < hit.distance ? r.component : hit.object.userData.component;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  applyAll() {
    this.explosion.apply(); this.floating.apply(); this.assembly.offset('presentation_root', 0, this.floating.lift, 0); this.pack.apply(); this.world.updateMatrixWorld(); this.context?.lever(this.pack.lever.value); if (this.lesson === 'align') { this.context.rings(this.pack.verdict); const k = this.pack.verdict === 'bad' ? 1.35 : 1; this.context.cpuRing.scale.setScalar(k); this.context.socketRing.scale.setScalar(k * .001); }
    this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated && !['cores', 'threads', 'compare'].includes(this.lesson)); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {   // the package must be level and down before parts separate, and closed before it flips or turns
      if (this.pack.atRest || this.explosion.target < this.explosion.value) moved = this.explosion.update(dt, rate) || moved; if (this.explosion.value < 1e-3) moved = this.pack.update(dt * rate) || moved;
      const L = this.lesson; this.floating.suppressed = !!this.section || L && L !== 'reveal' || this.pack.moving || !this.pack.atRest || this.materials.cut || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved;
    }
    if (this.section && this.cache.update(dt)) { this.dirty = true; this.renderer.shadowMap.needsUpdate = true; }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    if (!this.paused) {
      const busy = this.explosion.moving || this.pack.moving; if (this.sm.state === 'RESETTING') { if (!busy && !this.camera.move) this.finishReset(); }
      else if (moved && ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'].includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); } else if (!busy && ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'].includes(this.sm.state)) this.sm.to(this.#idle());
      if (moved) this.emit('motion');
    }
    return moved;
  }
  draw() { this.renderer.render(this.scene, this.camera.camera); if (this.materials.cut && !this.section) this.caps.render(this.renderer, this.camera.camera, this.scene, this.batches); this.labels.update(this.camera.camera, ...this.size); }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt); const cam = this.camera.update(dt);
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || !!this.section || this.materials.cut || !!this.context?.group.visible || this.camera.camera.position.y < 0); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
