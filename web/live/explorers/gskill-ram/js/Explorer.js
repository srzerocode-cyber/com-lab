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
import { PARTS, SLOTS, TARGETS, where } from './ram.js';
import { quintic } from './motion.js';

const FILES = { high: 'ram_web_high.glb', balanced: 'ram_web_balanced.glb', low: 'ram_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
export const CAM = { identify: 'kit_lesson', compare: 'compare_lesson', install: 'install_lesson', first: 'channel_lesson', second: 'channel_lesson', speed: 'speed_lesson', data: 'data_lesson', trouble: 'trouble_lesson' };
const NAMED = ['spreader_front', 'print_front', 'contacts_front', 'key_notch'].map(p => 'dimm_01_' + p).concat(['dimm_02_spreader_front', 'dimm_02_label']);
/** The module a component belongs to, or the component itself. */
const whole = id => /^dimm_0\d/.exec(id ?? '')?.[0] ?? id;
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
    this.materials = new MaterialOverrideController(); this.caps = new SectionCaps(this.materials.plane); this.labels = new LabelLayer(document.querySelector('#labels'));
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, key: null, names: false, kit: 'pair', dirty: true, last: 0 });
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get exView() { return this.kit === 'single' ? 'exploded' : this.kit === 'installed' ? 'installed_exploded' : 'exploded_full'; }
  get homeView() { return this.kit === 'installed' ? 'installed' : 'hero'; }
  get drop() { return this.build?.on && this.build.scene !== 'kit' ? 1.5 : 0; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'ram_layout']);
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
    this.assembly = new AssemblyController(model); const reduced = this.reduced; this.batches.sync(true); this.guides = new GuideLines(this.assembly, id => this.box(id)); this.scene.add(this.guides.lines);
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (this.build) this.build.assembly = this.assembly;
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context, this.assembly, this.meta.ram_layout, t => this.targetBox(t)); this.build.onStep = () => { this.refresh(); this.emit('change'); }; this.build.stop(); }
  async loadLayers() { if (this.cap) return; const m = await this.loader.model('layers.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Layers(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  targetBox(t) { return this.context.box(TARGETS[t]); }
  // ---- guided assembly ----------------------------------------------------------
  /** Runs one command of the build lesson. Reduced motion jumps to the end state, still through the same checks. */
  #do(f) { if (!this.lesson) return null; const r = f(this.build); this.build.still = this.reduced; if (this.reduced) this.build.finish(); this.touch = true; this.refresh(); if (this.build.moving) this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); this.emit('build', r); return r; }
  pickUp(id) { return this.#do(b => b.pickUp(id)); }
  release() { return this.#do(b => b.release()); }
  rotatePart() { return this.#do(b => b.rotate()); }
  place(target) { return this.#do(b => b.place(target)); }
  removePart(id) { return this.#do(b => b.remove(id)); }
  press(target, end) { return this.#do(b => b.press(target, end)); }
  setLatch(slot, end, open) { return this.#do(b => end ? b.setLatch(slot, end, open) : b.setSlot(slot, open)); }
  setPower(on) { return this.#do(b => b.setPower(on)); }
  detect() { return this.#do(b => b.detect()); }
  setHost(h) { return this.#do(b => b.setHost(h)); }
  setOp(op) { return this.#do(b => b.setOp(op)); }
  toStage(i) { return this.#do(b => b.toStage(i)); }
  refreshCells() { return this.#do(b => b.refresh()); }
  playData() { return this.#do(b => { b.play(); return b.msg; }); }
  answer(q, a) { return this.#do(b => b.answer(q, a)); }
  undo() { return this.#do(b => b.undo()); }
  restart() { return this.#do(b => b.restart()); }
  setCase(n) { return this.#do(b => { b.start('trouble', n); }); }
  /** Which target a tapped component stands for. */
  targetOf(id) { return this.build.spec.targets.find(t => id?.startsWith(TARGETS[t])) ?? null; }
  tapped(id) {
    const b = this.build; if (this.lesson && id) {
      const root = whole(id), t = this.targetOf(id), latch = /^context_(dimm[ab]1)_latch_(left|right)$/.exec(id); if (b.spec.parts.includes(root) && !where(b.state, root)) { this.pickUp(root); this.select(root); return; }
      if (b.held && t) { this.place(t); return; } if (latch && SLOTS.includes(latch[1]) && b.spec.targets.length && !b.quick) { const [, s, e] = latch, open = !b.state.latches[s][e]; if (!open && b.state.installed[s]) this.press(s, e); else this.setLatch(s, e, open); }
    } this.select(id);
  }
  // Dragging a bench part. The camera stays still while a part is in the hand.
  grab(ray) { if (this.onPick || !this.lesson || this.section) return false; const id = whole(this.pick(ray)); if (!this.build.spec.parts.includes(id) || where(this.build.state, id)) return false; this.grabbed = id; this.camera.controls.enabled = false; return true; }
  drag(ray) { const id = this.grabbed; if (this.build.held !== id) this.pickUp(id); const p = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -26), V()); if (p) { p.x = Math.min(130, Math.max(-130, p.x)); p.z = Math.min(110, Math.max(-60, p.z)); this.build.drag(p); this.stray = true; } }
  dropped(ray, moved, e) {
    this.camera.controls.enabled = true; this.grabbed = null; if (!moved || !this.build?.held) return; let best = null; if (ray) { const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; for (const t of this.build.spec.targets) { const b = this.targetBox(t); let d = Infinity; for (const k of [0, .125, .25, .375, .5, .625, .75, .875, 1]) { const q = V(b.min.x + (b.max.x - b.min.x) * k, b.max.y, b.min.z + (b.max.z - b.min.z) * k).project(this.camera.camera); d = Math.min(d, Math.hypot((q.x + 1) / 2 * r.width - x, (1 - q.y) / 2 * r.height - y)); } if (d < Math.max(30, r.width * .045) && (!best || d < best.d)) best = { t, d }; } }
    if (best) this.place(best.t); else this.#do(b => { b.release(); b.note('missed', false); });
  }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    if (name === 'layers') return this.openSection(); const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return;
    this.#leave(); this.#plain(); if (name) { this.lesson = name; this.build.start(name, scenario); if (name === 'data') this.materials.look = 'transparent'; } this.explosion.to(0); this.explosion.scrub(0); this.touch = true; this.refresh(); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(CAM[name] ?? this.homeView, 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** Close comparison of both notch positions. */
  async setKey(k) { const want = this.want = Symbol(); if (k) await this.loadContext(); if (this.want !== want) return; this.#leave(); this.#plain(); this.explosion.scrub(0); if (k) { this.key = k; this.build.inspect(); this.camera.goTo('key_view', 1.3 / this.speed); } else this.camera.goTo(this.homeView); this.touch = true; this.refresh(); this.emit('change'); }
  /** The pair, one module, or both modules in the teaching board. */
  async setKit(k, { camera = true } = {}) { const want = this.want = Symbol(); if (k === 'installed') await this.loadContext(); if (this.want !== want) return; const ex = this.lesson || this.key || k === 'installed' ? 0 : this.explosion.value; this.kit = k; this.#leave(); if (k === 'installed') this.#plain(); this.explosion.to(ex); this.explosion.scrub(ex); this.touch = true; this.refresh(); if (camera) this.camera.goTo(ex > .3 ? this.exView : this.homeView); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; this.materials.strict = false; if (this.materials.cut) this.materials.setCut(false); }
  /** Leaves any lesson or comparison and shows the kit the way the learner had chosen for the product view. */
  #leave() { this.closeSection(); if (this.lesson || this.key) { if (this.lesson === 'data') this.materials.look = 'solid'; this.lesson = this.key = null; this.camera.controls.enabled = true; this.grabbed = null; if (this.registry.inContext(this.selected)) this.select(null); this.emit('build', null); } if (this.build) { if (this.kit !== 'installed') this.build.stop(); else if (this.build.mode !== 'installed') this.build.installed(); } this.refresh(); this.touch = true; }
  /** X-ray and the section show the modules alone, so the teaching board leaves first. */
  #off() { if (this.kit === 'installed') this.kit = 'pair'; }
  explodeTo(t, { camera = true } = {}) {
    this.want = null; this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadLayers().catch(console.error);
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) this.camera.goTo(t > .3 ? this.exView : this.homeView, 2.4 / this.speed); this.emit('change');
  }
  scrub(t) { this.want = null; this.#leave(); this.explosion.scrub(t); if (t > .8) this.loadLayers().catch(console.error); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.touch = true; this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return !!this.build?.moving; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cap?.select(id); this.context?.select(id); this.floating.select(id); this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; this.camera.focus(this.box(id), .95, (this.registry.get(id).kind === 'assembly' || /_(pcb|spreader|print|tim|contacts|dram_group)/.test(id) ? 1.12 : 1.9) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context && !this.lesson && !this.key) this.context.group.visible = !on && this.build.on && this.build.scene !== 'kit'; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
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
  // ---- enlarged memory chip diagram -------------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadLayers(); if (this.want !== want || this.section) return; this.#leave(); if (this.materials.isolated) this.isolate(false);
    this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), sel: this.selected }; this.section = true; this.batches.group.visible = false; if (this.context) this.context.group.visible = false; this.cap.place(true); this.cap.set(.8); this.cap.group.visible = true; this.cap.select(this.selected); this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.25 : 1.12, [-.55, .5, .8]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.group.visible = false; this.batches.group.visible = true; if (this.context) this.context.group.visible = this.build.on && this.build.scene !== 'kit'; this.camera.tween(this.saved.p, this.saved.t, 0); const back = this.saved.sel; this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(this.registry.inSection(back) ? null : back); this.relabel(); this.touch = true; this.emit('change'); }
  setSpread(s) { if (!this.section) return; this.cap.set(s); this.touch = true; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const b = this.build, L = this.lesson, narrow = (this.size?.[0] ?? 900) < 640; let ids = [];
    if (this.section) ids = ['edu_board', 'edu_balls', 'edu_substrate', 'edu_die', 'edu_banks', 'edu_mould', 'edu_tim', 'edu_spreader']; else if (this.insetOn) ids = ['inset']; else if (this.key || L === 'compare' && !b.held) ids = ['offset', 'context_ddr5_slot', 'context_compare_ddr4'];
    else if (L === 'data') ids = ['data_controller', 'data_slot', 'data_bank']; else if (L) ids = b.held ? b.spec.targets : b.scene === 'board' ? SLOTS : ['dimm_01', 'dimm_02']; else if (this.kit === 'installed' && !this.materials.isolated && !/_macro$/.test(this.camera.current ?? '')) ids = this.explosion.value > .02 ? ['dimm_01', 'dimm_02'] : SLOTS; else if (this.names && !this.materials.isolated) ids = narrow ? NAMED.slice(0, 3) : NAMED.filter(n => this.kit === 'pair' || !n.startsWith('dimm_02'));
    const T = id => id in TARGETS, key = ids.join() + this.locale + (L ?? '') + (b?.held ?? '') + (L === 'data' ? b.state.data.value ?? '' : ''); if (key === this.labelKey) return; this.labelKey = key;
    const at = id => { if (id.startsWith('data_')) { const p = b.path.place(id.slice(5)).clone(); return [p, p.clone()]; } if (id === 'inset') { const q = this.cap.box(), c = q.getCenter(V()).setY(q.max.y); return [c, c.clone()]; } if (id === 'offset') { const c = new THREE.Vector3(this.meta.ram_layout.ddr5.key_x, 34, 13); return [c, c.clone()]; } if (T(id)) { const q = this.targetBox(id), z = (q.min.z + q.max.z) / 2; return [V(q.min.x, q.max.y, z), V(q.max.x, q.max.y, z)]; } if (this.names && !L) { const c = this.box(id).getCenter(V()); return [c, c.clone()]; } return ends(this.box(id)); };
    this.labels.set(ids.map((id, n) => ({ id, text: T(id) ? this.targetName(id) : this.name(id), side: T(id) || /compare_|ddr5_slot/.test(id) ? (n % 2 ? 'r' : 'l') : id === 'offset' ? 'r' : undefined, at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; } targetName(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.#leave(); this.kit = 'pair'; this.names = false; this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', strict: false, isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(-46);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.camera.controls.enabled = true; this.lighting.set('clean_engineering'); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.relabel(); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('logo_macro', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.8)), () => (go('three_quarter', 1.8), wait(2)), () => (this.explodeTo(1), wait(5.2)), () => (this.explodeTo(0), wait(4.6))];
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
    const t = this.explosion.value, a = this.assembly, lift = this.kit === 'installed' && !this.lesson && !this.key && this.build?.on, k = lift ? Math.max(0, (t - .25) / .75) : t; this.explosion.apply(k); if (this.build) this.build.raise = lift ? quintic(t / .25) : 0;
    // From the slots only module 1 leaves; module 2 and its slot are not touched.
    if (lift) { a.offset('dimm_01__explode', 0, 0, 0); for (const p of this.explosion.parts) if (p.id.startsWith('dimm_02')) a.offset(p.node, 0, 0, 0); }
    if (lift && (t > .02) !== this.lifted) { this.lifted = t > .02; this.relabel(); this.emit('change'); }
    if (this.kit === 'single') a.offset('dimm_01__explode', 0, 0, 0); this.floating.apply(); a.offset('presentation_root', this.floating.dx, this.floating.lift, this.floating.dz);
    if (this.build?.on) this.build.apply(); else for (const id of ['dimm_01', 'dimm_02']) { const r = a.rest.get(id), one = this.kit === 'single' && id === 'dimm_01'; r.o.quaternion.copy(r.q); if (one) r.o.position.set(0, r.p.y, 0); else r.o.position.copy(r.p); }
    const gone = this.build?.on ? this.build.absent : this.kit === 'single' ? ['dimm_02'] : []; if (gone.join() !== this.materials.absent.join()) { this.materials.absent = gone; this.materials.apply(); } this.world.updateMatrixWorld(); this.#inset();
    this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated && !this.lesson && !this.key && this.kit !== 'installed', t); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; if (this.build?.on) moved = this.build.update(dt * rate) || moved;
      this.floating.suppressed = this.section || !!this.lesson || !!this.key || this.materials.cut || this.kit === 'installed' || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved;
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
export { PARTS };
