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
import { ALIAS, LATCHES, LESSONS, PARTS, TARGETS, where } from './board.js';

const FILES = { high: 'board_web_high.glb', balanced: 'board_web_balanced.glb', low: 'board_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
export const CAM = { cpu: 'cpu_lesson', ram: 'ram_lesson', storage: 'storage_lesson', card: 'card_lesson', wiring: 'wiring_lesson', display: 'display_lesson', review: 'review_lesson' };
/** Keying close-ups: [part, target, gap in mm, optional tilt]. */
export const KEYS = { am4: { cam: 'socket_macro', show: [['context_cpu', 'socket_am4', 34, ['x', 38]]], labels: ['context_cpu', 'socket_am4', 'socket_lever'] }, dimm: { cam: 'dimm_macro', show: [['context_ram_a', 'dimma1', 26]], labels: ['context_ram_a', 'dimma1', 'dimma1_latch_bottom'] }, m2: { cam: 'm2_macro', show: [['context_ssd', 'm2_1', 22]], labels: ['context_ssd', 'm2_1', 'm2_standoff_80'] }, pcie: { cam: 'pcie_macro', show: [['context_gpu', 'pci_e2', 42]], labels: ['context_gpu', 'pci_e1', 'pci_e2'] }, power: { cam: 'power_macro', show: [['context_plug_atx24', 'atx_pwr1', 22], ['context_plug_cpu4', 'cpu_pwr1', 22]], labels: ['atx_pwr1', 'cpu_pwr1'] } };
const NAMED = ['cpu_pwr1', 'cpu_fan1', 'dimma1', 'dimmb1', 'atx_pwr1', 'sata4', 'sata3', 'jfp1', 'sata2', 'sata1', 'jusb3', 'pci_e2', 'pci_e1', 'jaud1', 'sys_fan1', 'm2_1'];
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
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, key: null, names: false, populated: false, dirty: true, last: 0 });
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get exView() { return this.populated ? 'exploded_full' : 'exploded'; }
  get drop() { return this.explosion.drop; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'board_layout', 'context_parts']);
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
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context, this.assembly, this.meta.board_layout, this.meta.context_parts, t => this.targetBox(t)); this.build.stop(); }
  async loadLayers() { if (this.cap) return; const m = await this.loader.model('layers.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Layers(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  targetBox(t) { return ['drive_data', 'drive_power', 'gpu_out'].includes(t) ? this.build.portBox(t) : this.box(TARGETS[t]); }
  // ---- guided assembly ----------------------------------------------------------
  /** Runs one command of the build lesson. Reduced motion jumps to the end state, still through the same checks. */
  #do(f) { if (!this.lesson) return null; const r = f(this.build); if (this.reduced) this.build.finish(); this.touch = true; this.refresh(); if (this.build.moving) this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); this.emit('build', r); return r; }
  pickUp(id) { return this.#do(b => b.pickUp(id)); }
  release() { return this.#do(b => b.release()); }
  rotatePart() { return this.#do(b => b.rotate()); }
  place(target) { return this.#do(b => b.place(target)); }
  removePart(id) { return this.#do(b => b.remove(id)); }
  setLever(on) { return this.#do(b => b.act('lever', null, on)); }
  setLatch(id, open) { return this.#do(b => b.act('latch', id, open)); }
  setScrew(fast) { return this.#do(b => b.act('screw', null, fast)); }
  setProfile(p) { return this.#do(b => b.setProfile(p)); }
  undo() { return this.#do(b => b.undo()); }
  restart() { return this.#do(b => b.restart()); }
  checkBuild() { return this.#do(b => { b.checked = !b.checked; }); }
  setCase(n) { return this.#do(b => { b.start('review', n); }); }
  fix(id) { return this.#do(b => b.fix(id)); }
  /** Which target a tapped component stands for, given the part in hand. */
  targetOf(id) { const T = this.build.spec.targets, h = this.build.held; if (id === 'context_sata_drive') return h === 'context_plug_sata_power' ? 'drive_power' : 'drive_data'; if (id === 'context_gpu') return T.includes('gpu_out') ? 'gpu_out' : null; const t = TARGETS[id] ? id : ALIAS[id]; if (h === 'context_cooler' && t === 'socket_am4') return 'retention'; return T.includes(t) ? t : null; }
  tapped(id) {
    const b = this.build, L = this.lesson; if (L && L !== 'review' && id) {
      const bench = b.spec.parts.includes(id) && !where(b.state, id); if (bench) this.pickUp(id); else if (b.held) { const t = this.targetOf(id); if (t) { this.place(t); return; } }
      else if (L === 'cpu' && ['socket_lever'].includes(id)) this.setLever(!b.state.lever); else if (L === 'ram' && LATCHES.includes(id)) this.setLatch(id, !b.state.latches[id]); else if (L === 'storage' && id === 'm2_screw') this.setScrew(!b.state.screw);
    } this.select(id);
  }
  // Dragging a bench part. The camera stays still while a part is in the hand.
  grab(ray) { if (this.onPick || !this.lesson || this.lesson === 'review' || this.section) return false; const id = this.pick(ray); if (!this.build.spec.parts.includes(id) || where(this.build.state, id)) return false; this.grabbed = id; this.camera.controls.enabled = false; return true; }
  drag(ray) { const id = this.grabbed; if (this.build.held !== id) this.pickUp(id); const p = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -52), V()); if (p) { p.x = Math.min(420, Math.max(-240, p.x)); p.z = Math.min(260, Math.max(-320, p.z)); this.build.drag(p); this.stray = true; } }
  dropped(ray, moved, e) {
    this.camera.controls.enabled = true; this.grabbed = null; if (!moved || !this.build?.held) return; let best = null; if (ray) { const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; for (const t of this.build.spec.targets) { if (t === 'gpu_out' && !this.build.state.installed.pci_e2) continue; const b = this.targetBox(t); let d = Infinity; for (const k of [0, .25, .5, .75, 1]) { const q = V(b.min.x + (b.max.x - b.min.x) * k, b.max.y, b.min.z + (b.max.z - b.min.z) * k).project(this.camera.camera); d = Math.min(d, Math.hypot((q.x + 1) / 2 * r.width - x, (1 - q.y) / 2 * r.height - y)); } if (d < Math.max(34, r.width * .05) && (!best || d < best.d)) best = { t, d }; } }
    if (best) this.place(best.t); else this.#do(b => { b.release(); b.note('missed', false); });
  }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    if (name === 'layers') return this.openSection(); const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return;
    this.#leave(); this.#plain(); if (name) { this.lesson = name; this.build.start(name, scenario); } this.explosion.to(0); this.explosion.scrub(0); this.touch = true; this.refresh(); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(CAM[name] ?? 'hero', 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** Close comparison of a part with its connector. */
  async setKey(k) { const want = this.want = Symbol(); if (k) await this.loadContext(); if (this.want !== want) return; this.#leave(); this.#plain(); this.explosion.scrub(0); if (k) { this.key = k; this.build.inspect(KEYS[k].show); this.camera.goTo(KEYS[k].cam, 1.3 / this.speed); } else this.camera.goTo('hero'); this.touch = true; this.refresh(); this.emit('change'); }
  /** Bare retail board or a fully fitted example. */
  async setPopulated(on) { const want = this.want = Symbol(); if (on) await this.loadContext(); if (this.want !== want) return; const ex = this.lesson || this.key ? 0 : this.explosion.value; this.#leave(); if (on) this.#plain(); this.populated = on; this.build?.populate(on); this.explosion.scrub(ex); this.touch = true; this.refresh(); this.camera.goTo(ex > .3 ? this.exView : on ? 'assembled' : 'hero'); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; if (this.materials.cut) this.materials.setCut(false); }
  /** Leaves any lesson or comparison. The board returns to the state the learner had chosen for the product view. */
  #leave() { this.closeSection(); if (this.lesson || this.key) { this.lesson = this.key = null; this.build.stop(); this.camera.controls.enabled = true; this.grabbed = null; if (this.registry.inContext(this.selected)) this.select(null); if (this.populated) this.build.populate(true); this.emit('build', null); } this.refresh(); this.touch = true; }
  explodeTo(t, { camera = true } = {}) {
    this.want = null; this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadLayers().catch(console.error);
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) this.camera.goTo(t > .3 ? this.exView : this.populated ? 'assembled' : 'hero', 2.4 / this.speed); this.emit('change');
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
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; this.camera.focus(this.box(id), .95, (['board_root', 'pcb_main', 'smd_passives'].includes(id) ? 1.1 : 1.7) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context && !this.lesson) this.context.group.visible = !on && this.build.on; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.relabel(); this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.dirty = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.dirty = true; this.emit('change'); }
  /** Installed example parts would hide what x-ray and the section are meant to show, so they leave first. */
  #bare() { this.want = null; this.#leave(); if (this.populated) { this.populated = false; this.build.populate(false); } }
  look(l) { if (l !== 'solid') this.#bare(); this.materials.look = l; this.materials.apply(); this.touch = true; this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on) this.#bare(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); this.build?.finish(); } } }
  // ---- enlarged laminate sample -------------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadLayers(); if (this.want !== want || this.section) return; this.#leave(); if (this.materials.isolated) this.isolate(false);
    this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() }; this.section = true; this.batches.group.visible = false; if (this.context) this.context.group.visible = false; this.cap.place(true); this.cap.set(.8); this.cap.group.visible = true; this.cap.select(this.selected); this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.25 : 1.12, [-.55, .5, .8]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.group.visible = false; this.batches.group.visible = true; if (this.context) this.context.group.visible = this.build.on; this.camera.tween(this.saved.p, this.saved.t, 0); this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(null); this.relabel(); this.touch = true; this.emit('change'); }
  setSpread(s) { if (!this.section) return; this.cap.set(s); this.touch = true; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const b = this.build, L = this.lesson, narrow = (this.size?.[0] ?? 900) < 640; let ids = [];
    if (this.section) ids = ['edu_silkscreen', 'edu_mask_top', 'edu_copper_1', 'edu_prepreg_1', 'edu_copper_2', 'edu_core', 'edu_copper_4']; else if (this.insetOn) ids = ['inset']; else if (this.key) ids = KEYS[this.key].labels;
    else if (L) ids = b.held ? b.spec.targets.filter(t => t !== 'gpu_out' || b.state.installed.pci_e2) : b.spec.parts.filter(p => !where(b.state, p)); else if (this.names && !this.explosion.value && !this.materials.isolated) ids = narrow ? NAMED.filter((_, i) => i % 2 === 0) : NAMED;
    const key = ids.join() + this.locale + (L ? 'l' : ''); if (key === this.labelKey) return; this.labelKey = key; const T = L && b.held;
    const at = id => { if (id === 'inset') return ends(this.cap.box()); const q = T ? this.targetBox(id) : this.box(id); if (this.names && !L || T) { const c = q.getCenter(V()).setY(q.max.y); return [c, c.clone()]; } return ends(q); };
    this.labels.set(ids.map(id => ({ id, text: T ? this.targetName(id) : this.name(id, this.names && !L && !this.key && !this.section), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; } targetName(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.#leave(); this.populated = false; this.names = false; this.build?.populate(false); this.paused = false; Object.assign(this.materials, { look: 'solid', isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(161);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.camera.controls.enabled = true; this.lighting.set('clean_engineering'); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.relabel(); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('socket_macro', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.8)), () => (go('three_quarter', 1.8), wait(2)), () => (this.explodeTo(1), wait(5.2)), () => (this.explodeTo(0), wait(4.6))];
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
    const t = this.explosion.value; this.explosion.apply(this.build ? this.build.boardTime(t) : t); this.floating.apply(); this.assembly.offset('presentation_root', this.floating.dx, this.floating.lift, this.floating.dz); if (this.build) this.build.apply(t); this.world.updateMatrixWorld(); this.#inset();
    this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated && !this.lesson && !this.key, this.build ? this.build.boardTime(t) : t); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated && !this.populated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; if (this.build?.on) moved = this.build.update(dt * rate) || moved;
      this.floating.suppressed = this.section || !!this.lesson || !!this.key || this.materials.cut || this.populated && this.explosion.value === 0 || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.build ? this.build.boardTime(this.explosion.value) : this.explosion.value) || moved;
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
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < -12, this.drop); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
export { PARTS };
