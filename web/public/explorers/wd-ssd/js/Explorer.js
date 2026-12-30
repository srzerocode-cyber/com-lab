// Orchestrates the controllers. No DOM beyond the canvas and the label layer; the UI talks to this class only.
import * as THREE from 'three';
import { AssetLoader } from './AssetLoader.js';
import { ComponentRegistry } from './ComponentRegistry.js';
import { BatchScene } from './BatchScene.js';
import { AssemblyController } from './AssemblyController.js';
import { ExplosionController } from './ExplosionController.js';
import { FloatingMotionController } from './FloatingMotionController.js';
import { BuildController } from './BuildController.js';
import { CameraController } from './CameraController.js';
import { SelectionController } from './SelectionController.js';
import { MaterialOverrideController } from './MaterialOverrideController.js';
import { LightingController } from './LightingController.js';
import { SignalAnchorRegistry } from './SignalAnchorRegistry.js';
import { AnimationStateMachine } from './AnimationStateMachine.js';
import { PerformanceManager } from './PerformanceManager.js';
import { SectionCaps } from './SectionCaps.js';
import { Layers, ContextScene } from './SideModels.js';
import { GuideLines } from './GuideLines.js';
import { LabelLayer, ends } from './LabelLayer.js';
import { RgbPreview } from './RgbPreview.js';
import { FlowPreview } from './FlowPreview.js';
import { HOSTS, detected, inSlot } from './ssd.js';

const FILES = { high: 'ssd_web_high.glb', balanced: 'ssd_web_balanced.glb', low: 'ssd_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
export const CAM = Object.fromEntries(['identify', 'host', 'install', 'detect', 'operate', 'trouble', 'links'].map(l => [l, l + '_lesson']));
const NAMED = ['heatsink_top', 'led_window', 'contacts_top', 'key_m', 'mounting_cutout'], INNER = ['heatsink_top', 'pads_upper', 'controller', 'nand_group', 'dram_cache', 'support_lower'], HOSTIDS = ['context_slot', 'context_standoff', 'context_retainer'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Explorer extends EventTarget {
  constructor(canvas, cfg = {}) {
    super(); this.canvas = canvas; this.loader = new AssetLoader({ assetBase: '../exports', metadataBase: '../metadata', dracoPath: 'vendor/three/addons/libs/draco/gltf/', ...cfg });
    this.sm = new AnimationStateMachine(); this.sm.on(s => this.emit('state', s));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, localClippingEnabled: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.world = new THREE.Group(); this.world.scale.setScalar(1000); this.scene.add(this.world);   // glTF metres -> millimetres
    this.perf = new PerformanceManager(this.renderer); this.lighting = new LightingController(this.renderer, this.scene); this.lighting.set('clean_engineering');
    this.materials = new MaterialOverrideController(); this.caps = new SectionCaps(this.materials.plane); this.rgb = new RgbPreview(); this.labels = new LabelLayer(document.querySelector('#labels'));
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, key: null, names: false, kit: 'product', pending: null, resume: false, dirty: true, last: 0 });
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get exView() { return 'exploded_full'; }
  get homeView() { return this.kit === 'installed' ? 'installed' : 'hero'; }
  get drop() { return this.build?.on && this.build.scene === 'board' ? 1.79 : 0; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'ssd_layout']);
    this.registry = new ComponentRegistry(this.meta.components);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.lockPick ? null : this.pick(r), onSelect: id => !this.lockPick && (this.onPick ? this.onPick(id) : this.tapped(id)), onHover: (id, e) => this.emit('hover', { id, e }), grab: r => this.grab(r), drag: r => this.drag(r), drop: (r, moved, e) => this.dropped(r, moved, e) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t };
    const model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group, this.guides.lines); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); this.scene.updateMatrixWorld(true);
    this.batches = new BatchScene(model, this.registry); this.scene.add(this.batches.group); this.batches.group.visible = !this.section;
    this.assembly = new AssemblyController(model); const reduced = this.reduced; this.batches.sync(true); this.guides = new GuideLines(id => this.box(id)); this.scene.add(this.guides.lines);
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (this.build) this.build.assembly = this.assembly;
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); if (this.context) this.anchors.add(this.context.model); this.materials.attach(this.batches); this.rgb.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context, this.assembly, this.meta.ssd_layout); this.build.stop(); this.anchors.add(m); this.flow = new FlowPreview(id => this.anchor(id)); this.scene.add(this.flow.group); }
  async loadLayers() { if (this.cap) return; const m = await this.loader.model('layers.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Layers(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  // ---- guided assembly ----------------------------------------------------------
  /** Runs one command of the build lesson. Reduced motion jumps to the end state, still through the same checks. */
  #do(f) { if (!this.lesson) return null; const r = f(this.build); if (this.reduced) this.build.finish(); this.touch = true; this.#show(); if (this.build.moving) this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); this.emit('build', r); return r; }
  /** Light, blocks and heat dots follow the lesson state. Traffic needs a detected drive that is not taken apart. */
  #show() {
    const b = this.build, s = b?.state, op = this.lesson === 'operate'; this.rgb.setPower(!b?.on || b.scene === 'product' ? true : s.power && s.stage === 'secured' && s.led);
    this.materials.look = op ? 'transparent' : this.lesson ? 'solid' : this.materials.look; if (this.flow) { const on = op && detected(s) && this.explosion.value === 0; this.world.updateMatrixWorld(true); this.context.group.updateMatrixWorld(true); this.flow.set(on ? s.work : 'idle', on && s.heat); } this.refresh();
  }
  pickUp() { return this.#do(b => b.pickUp()); }
  release() { return this.#do(b => b.release()); }
  flip() { return this.#do(b => b.flip()); }
  insert(angle) { return this.#do(b => b.insert(angle)); }
  push() { return this.#do(b => b.push()); }
  lower() { return this.#do(b => b.lower()); }
  secure() { return this.#do(b => b.secure()); }
  unscrew() { return this.#do(b => b.unscrew()); }
  removeDrive() { return this.#do(b => b.remove()); }
  setStandoff(n) { return this.#do(b => b.setStandoff(n)); }
  setHost(h) { return this.#do(b => b.setHost(h)); }
  setPower(on) { return this.#do(b => b.setPower(on)); }
  setWork(w) { return this.#do(b => b.setWork(w)); }
  setHeat(on) { return this.#do(b => b.setHeat(on)); }
  setLed(on) { return this.#do(b => b.setLed(on)); }
  answer(q, a) { return this.#do(b => b.answer(q, a)); }
  undo() { return this.#do(b => b.undo()); }
  restart() { return this.#do(b => b.restart()); }
  setCase(n) { return this.#do(b => { b.start('trouble', n); }); }
  setRgb(o) { this.rgb.set(o); this.dirty = true; this.emit('change'); }
  isDrive(id) { return !!id && !this.registry.inContext(id) && !this.registry.inSection(id); }
  tapped(id) {
    const b = this.build; if (this.lesson && b.work && id) { const g = b.state.stage; if (this.isDrive(id)) { if (g === 'bench' && !b.held) { this.pickUp(); this.select('ssd_root'); return; } if (g === 'partial') this.push(); else if (g === 'edge') this.lower(); } else if (b.held && id === 'context_slot') { this.insert('tilted'); return; } else if (/standoff|retainer/.test(id)) { if (g === 'down') this.secure(); else if (g === 'secured') this.unscrew(); } }
    this.select(id);
  }
  // Dragging the drive from the bench. The camera stays still while it is in the hand.
  grab(ray) { if (this.onPick || !this.lesson || this.section || !this.build.work || inSlot(this.build.state) || !this.isDrive(this.pick(ray))) return false; this.camera.controls.enabled = false; return true; }
  drag(ray) { if (!this.build.held) this.pickUp(); const p = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -18), V()); if (p) { p.x = Math.min(60, Math.max(-60, p.x - 40)); p.z = Math.min(40, Math.max(-70, p.z)); this.build.drag(p); } }
  dropped(ray, moved, e) {
    this.camera.controls.enabled = true; if (!moved || !this.build?.held) return; if (ray) { const r = this.canvas.getBoundingClientRect(), at = q => { q.project(this.camera.camera); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height]; }, near = Math.max(60, r.width * .11), a = at(this.context.box('context_slot').getCenter(V())), b = at(this.build.drive.p.clone()), d = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]); if (d(a, b) < near || d(a, [e.clientX - r.left, e.clientY - r.top]) < near) { this.insert('tilted'); return; } }
    this.#do(b => { b.release(); b.note('missed', false); });
  }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    if (name === 'layers') return this.openSection(); const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return;
    this.#leave(); this.#plain(); if (name) { this.lesson = name; this.build.start(name, scenario); } this.explosion.to(0); this.explosion.scrub(0); this.touch = true; this.#show(); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(CAM[name] ?? this.homeView, 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** Close comparison of both notch positions. */
  async setKey(k) { const want = this.want = Symbol(); if (k) await this.loadContext(); if (this.want !== want) return; this.#leave(); this.#plain(); this.explosion.scrub(0); if (k) { this.key = k; this.build.inspect(); this.camera.goTo('key_view', 1.3 / this.speed); } else this.camera.goTo(this.homeView); this.touch = true; this.refresh(); this.emit('change'); }
  /** The drive alone, or fitted in the Gen4 teaching host. */
  async setKit(k, { camera = true, dock = false } = {}) { const want = this.want = Symbol(); if (k === 'installed') await this.loadContext(); if (this.want !== want) return; const ex = this.lesson || this.key || k === 'installed' ? 0 : this.explosion.value; this.kit = k; this.pending = null; if (!dock) this.resume = false; this.#leave(); if (k === 'installed') { this.#plain(); if (dock && !this.reduced) { this.build.installed(V(0, 0, 0)); this.sm.to('MECHANICAL_SIMULATION'); } } this.explosion.to(ex); this.explosion.scrub(ex); this.touch = true; this.#show(); if (camera) this.camera.goTo(ex > .3 ? this.exView : this.homeView); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; this.materials.strict = false; if (this.materials.cut) this.materials.setCut(false); }
  /** Leaves any lesson or comparison and shows the drive the way the learner had chosen for the product view. */
  #leave() { this.closeSection(); if (this.lesson || this.key) { if (this.lesson === 'operate') this.materials.look = 'solid'; this.lesson = this.key = null; this.camera.controls.enabled = true; if (this.registry.inContext(this.selected)) this.select(null); this.emit('build', null); } if (this.build) { if (this.kit !== 'installed') this.build.stop(); else if (this.build.mode !== 'installed') this.build.installed(); } if (this.materials.look === 'transparent' && this.flow?.active) this.materials.look = 'solid'; this.#show(); this.touch = true; }
  /** The teaching board is only for placement, so it leaves before parts come off. */
  #off() { if (this.kit === 'installed') { this.kit = 'product'; this.resume = true; } }
  explodeTo(t, { camera = true } = {}) {
    this.want = null; this.pending = null; if (t > 0 && this.kit === 'installed' && !this.reduced && this.build.mode === 'installed') { this.pending = t; this.paused = false; this.build.eject(); this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); return; }
    if (t > 0) this.#off(); this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadLayers().catch(console.error);
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) this.camera.goTo(t > .3 ? this.exView : this.homeView, 2.4 / this.speed); this.emit('change');
  }
  scrub(t) { this.want = null; if (t > 0) this.#off(); this.#leave(); this.explosion.scrub(t); if (t > .8) this.loadLayers().catch(console.error); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.touch = true; this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.pending = null; this.#off(); this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return !!this.build?.moving; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cap?.select(id); this.context?.select(id); this.floating.select(id); this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; this.camera.focus(this.box(id), .95, (/^(ssd_root|pcb_main|heatsink_|support_lower|label|pads_|contacts_|passives|context_board)/.test(id) ? 1.12 : 1.9) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context && !this.lesson && !this.key) this.context.group.visible = !on && this.build.on && this.build.scene === 'board'; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.relabel(); this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.dirty = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.dirty = true; this.emit('change'); }
  /** The teaching board would hide what x-ray and the section are meant to show, so it leaves first. */
  #bare() { this.want = null; this.#off(); this.#leave(); }
  look(l) { if (l !== 'solid') this.#bare(); this.materials.look = l; this.materials.apply(); this.touch = true; this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on) this.#bare(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.touch = true; this.emit('change'); }
  /** Hides every inner part whose position or count is not confirmed for this kit. */
  setStrict(on) { if (on) this.#bare(); this.materials.strict = on; this.materials.apply(); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); this.build?.finish(); } } }
  // ---- enlarged diagram -------------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadLayers(); if (this.want !== want || this.section) return; this.#leave(); if (this.materials.isolated) this.isolate(false);
    this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), sel: this.selected }; this.section = true; this.batches.group.visible = false; if (this.context) this.context.group.visible = false; this.cap.place(true); this.cap.set(.8); this.cap.group.visible = true; this.cap.select(this.selected); this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.25 : 1.12, [-.55, .5, .8]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.group.visible = false; this.batches.group.visible = true; if (this.context) this.context.group.visible = this.build.on && this.build.scene === 'board'; this.camera.tween(this.saved.p, this.saved.t, 0); const back = this.saved.sel; this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(this.registry.inSection(back) ? null : back); this.relabel(); this.touch = true; this.emit('change'); }
  setSpread(s) { if (!this.section) return; this.cap.set(s); this.touch = true; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const b = this.build, L = this.lesson, narrow = (this.size?.[0] ?? 900) < 640; let ids = [];
    if (this.section) ids = ['edu_board', 'edu_balls', 'edu_substrate', 'edu_die', 'edu_banks', 'edu_mould', 'edu_tim', 'edu_spreader']; else if (this.insetOn) ids = ['inset']; else if (this.key) ids = ['key_m', 'slot_key'];
    else if (L === 'identify') ids = ['heatsink_top', 'key_m', 'mounting_cutout']; else if (L === 'operate') ids = [HOSTS[b.state.host].id, 'controller', 'nand_group', ...(b.state.heat ? ['pads_upper'] : [])]; else if (L) ids = b.held ? ['context_slot'] : L === 'install' || L === 'trouble' ? HOSTIDS : [HOSTS[b.state.host].id, 'context_slot', ...(b.state.host === 'unknown' ? ['context_host_lid'] : [])];
    else if (this.kit === 'installed' && !this.materials.isolated && !/_macro$/.test(this.camera.current ?? '')) ids = HOSTIDS; else if (this.names && !this.materials.isolated) ids = this.explosion.value > .6 || this.materials.look === 'bare' ? INNER : NAMED;
    const key = ids.join() + this.locale + (L ?? '') + (b?.held ?? ''); if (key === this.labelKey) return; this.labelKey = key;
    const c2 = c => [c, c.clone()], at = id => { if (id === 'inset') { const q = this.cap.box(); return c2(q.getCenter(V()).setY(q.max.y)); } if (id === 'slot_key') return c2(this.anchor('anchor_slot_key')); if (id === 'key_m') return c2(this.anchor('anchor_key')); if (/^context_host_(gen|sata|unk)/.test(id)) return c2(this.anchor('anchor_pcie_host')); if (id === 'context_board') return ends(this.box(id)); if (id === 'heatsink_top' && this.explosion.value < .3) { const q = this.box(id), c = q.getCenter(V()); c.x = q.min.x + (q.max.x - q.min.x) * (L === 'identify' ? .27 : .5); c.y = q.max.y; return c2(c); } return c2(this.box(id).getCenter(V())); };
    this.labels.set(ids.map(id => ({ id, text: this.name(id), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.#leave(); this.kit = 'product'; this.pending = null; this.resume = false; this.names = false; this.materials.look = 'solid'; this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', strict: false, isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(3);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.camera.controls.enabled = true; this.lighting.set('clean_engineering'); this.rgb.set({ mode: 'gradient', colour: 'blue' }); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.relabel(); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('led_macro', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.8)), () => (go('three_quarter', 1.8), wait(2)), () => (this.explodeTo(1), wait(5.2)), () => (this.explodeTo(0), wait(4.6))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) {
    if (this.section) return this.cap.pick(ray)?.object.userData.component ?? null; const hits = [this.context?.pick(ray), this.insetOn ? this.cap.pick(ray) : null].filter(Boolean).sort((a, b) => a.distance - b.distance), hit = hits[0], out = {}, r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null, out); return !hit || r && out.distance < hit.distance ? r?.component ?? null : hit.object.userData.component;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  anchor(id) { return this.anchors.worldPosition(id); }
  applyAll() {
    const t = this.explosion.value, a = this.assembly; this.explosion.apply(t); this.floating.apply(); a.offset('presentation_root', this.floating.dx, this.floating.lift, this.floating.dz);
    if (this.build?.on) this.build.apply(); else { const r = a.rest.get('ssd_root'); r.o.position.copy(r.p); r.o.quaternion.copy(r.q); }
    this.world.updateMatrixWorld(); this.#inset();
    this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated && !this.lesson && !this.key && this.kit !== 'installed', t); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; if (this.build?.on) moved = this.build.update(dt * rate) || moved;
      this.floating.suppressed = this.section || !!this.lesson || !!this.key || this.materials.cut || this.kit === 'installed' || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved; if (!this.reduced && this.rgb.step(dt * rate)) this.dirty = true; if (!this.reduced && this.flow?.step(dt * rate)) this.dirty = true;
      if (this.pending !== null && !this.build.moving) { const t = this.pending; this.pending = null; this.#off(); this.explodeTo(t); } else if (this.resume && this.explosion.value === 0 && !this.explosion.moving && !this.lesson && !this.key && !this.section && this.kit === 'product') { this.resume = false; this.setKit('installed', { dock: true }); }
    }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    if (!this.paused) {
      const busy = this.explosion.moving || this.busy; if (this.sm.state === 'RESETTING') { if (!busy && !this.camera.move) this.finishReset(); }
      else if (moved && ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'].includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); } else if (!busy && ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'].includes(this.sm.state)) this.sm.to(this.#idle());
      if (moved) this.emit('motion');
    }
    return moved;
  }
  draw() { this.renderer.render(this.scene, this.camera.camera); if (this.materials.cut && !this.section) this.caps.render(this.renderer, this.camera.camera, this.scene, this.batches); this.labels.update(this.camera.camera, ...this.size); }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt); const cam = this.camera.update(dt);
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < -4, this.drop); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
