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
import { LabelLayer } from './LabelLayer.js';
import { FlowPreview } from './FlowPreview.js';
import { Measure } from './Measure.js';
import { Fans } from './fans.js';
import { FLOW, FOCUS, Frame, STAGES } from './frame.js';
import { drawFrame, drawMonitor } from './FrameView.js';
import { CARD, LESSONS, RUNS, fit, kind, signal } from './gpu.js';

const FILES = { high: 'gpu_web_high.glb', balanced: 'gpu_web_balanced.glb', low: 'gpu_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
export const CAM = { fit: 'clearance_lesson', seat: 'slot_lesson', power: 'power_lesson', display: 'display_lesson', trouble: 'slot_lesson', fans: 'cooling_lesson', frame: 'render_lesson', profiles: 'hero' };
const NAMED = ['shroud', 'light_strip', 'power_16pin', 'bracket_io', 'fan_02_rotor', 'backplate'], INNER = ['gpu_package', 'gddr7_group', 'vrm_group', 'pcie_edge', 'power_16pin'], MOVING = ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'];
const BIG = ['shroud', 'heatsink', 'cold_plate', 'pcb_main', 'backplate'], ROTORS = [1, 2, 3].map(i => `fan_0${i}_rotor__pivot`);
export const LIGHTS = ['off', 'solid', 'gradient'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = new THREE.Euler();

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
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, names: false, kit: 'product', pending: null, resume: false, before: null, dirty: true, last: 0, rgb: 'solid', colour: '#5fb8ff', hue: .56, text: { none: 'No signal', input: '' } });
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get exView() { return 'exploded_full'; }
  get homeView() { return this.kit === 'installed' ? 'installed' : 'hero'; }
  get drop() { return this.context?.group.visible ? 4.9 : 0; }
  get lessonView() { const w = this.lesson === 'trouble' ? { long: 'fit', partial: 'power', nopower: 'power' }[this.build.scenario] ?? 'display' : this.lesson; return CAM[w]; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'gpu_layout']); const lay = this.meta.gpu_layout;
    this.registry = new ComponentRegistry(this.meta.components); this.fans = new Fans(); this.frame = new Frame(); this.measure = new Measure(); this.scene.add(this.measure.group);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.lockPick ? null : this.pick(r), onSelect: id => !this.lockPick && (this.onPick ? this.onPick(id) : this.tapped(id)), onHover: (id, e) => this.emit('hover', { id, e }), grab: r => this.grab(r), drag: r => this.drag(r), drop: (r, moved) => this.dropped(moved) });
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
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (this.build) this.build.assembly = this.assembly; this.strip = this.batches.batches.find(b => b.name === 'batch_strip')?.material; this.light();
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); if (this.context) this.anchors.add(this.context.model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context, this.assembly, this.meta.gpu_layout); this.build.stop(); this.anchors.add(m); this.flow = new FlowPreview(id => this.anchor(id)); this.scene.add(this.flow.group); this.paint(); }
  async loadLayers() { if (this.cap) return; const m = await this.loader.model('layers.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Layers(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  // ---- fitting and connecting ----------------------------------------------------
  /** Runs one command of a lesson. Reduced motion jumps to the end state, still through the same checks. */
  #do(f) { if (!this.lesson) return null; const r = f(this.build); if (this.reduced) this.build.finish(); this.touch = true; this.paint(); this.#show(); if (this.build.moving) this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); this.emit('build', r); return r; }
  #show() { if (this.lesson) this.materials.look = this.lesson === 'frame' ? 'bare' : 'solid'; this.refresh(); }
  /** Lesson commands, all through the same rules: setOn, setLen, seat, pushPlug and so on. */
  act(name, ...a) { const r = this.#do(b => b[name](...a)); if (r?.reason === 'no_power' || r?.reason === 'partial') this.select('power_16pin'); return r; }
  restart() { this.fans.reset(); this.frame.reset(); const r = this.#do(b => b.restart()); this.#focusStage(); return r; }
  setCase(n) { const r = this.#do(b => { b.start('trouble', n); }); this.camera.goTo(this.lessonView, 1); return r; }
  note(reason, ok) { this.build?.note(reason, ok); if (!ok) this.emit('refused', reason); }
  /** Marks something as seen in the running lesson. */
  #seen(what) { if (this.build?.run && what) this.build.see(what); }
  // ---- fans and light --------------------------------------------------------------------
  get apart() { return this.explosion.value > 0 || this.explosion.moving; }
  /** The drawn fans turn only while the card is complete. */
  setFans(mode) { if (mode !== 'stop' && this.apart) { this.note('apart', false); this.emit('change'); return false; } const was = this.fans.mode; this.fans.set(mode); if (this.reduced) this.fans.finish(); if (this.lesson === 'fans') { this.build.record('fan_demo', { ok: true, reason: mode, state: this.build.state }); if (mode === 'stop' ? was !== 'stop' : true) this.#seen(mode); this.note('fan_' + mode, true); } this.touch = true; this.#air(); if (!this.fans.rest) this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); return true; }
  setSlow(on) { this.fans.slow = on; if (this.lesson === 'fans') { if (on && this.fans.mode !== 'stop') this.#seen('slow'); this.note(on ? 'slow_on' : 'slow_off', true); } this.touch = true; this.emit('change'); }
  setLight(mode) { this.rgb = mode; this.light(); if (this.lesson === 'fans') { this.#seen('light'); this.note('light_' + mode, true); } this.emit('change'); }
  setColour(c) { this.colour = c; if (this.rgb === 'off') this.rgb = 'solid'; this.setLight(this.rgb === 'gradient' ? 'solid' : this.rgb); }
  /** Colour of the light strip. It never depends on the fans. */
  light() { const m = this.strip; if (!m) return; m.emissive.set(this.rgb === 'off' ? 0 : this.colour); if (this.rgb === 'gradient') m.emissive.setHSL(this.hue, .8, .6); m.emissiveIntensity = this.rgb === 'off' ? 0 : 1.5; this.dirty = true; }
  #air() { if (this.lesson !== 'frame') this.flow?.set(this.lesson === 'fans' && this.fans.mode !== 'stop' ? 'air' : null); }
  // ---- one frame, step by step ---------------------------------------------------------------
  stepFrame(d = 1) { if (this.lesson !== 'frame') return false; const ok = this.frame.step(d); if (ok) { if (d > 0) this.#seen(this.frame.name); this.build.record('frame_step', { ok: true, reason: this.frame.name, state: this.build.state }); this.note('fr_' + this.frame.name, true); } this.#focusStage(); this.emit('change'); return ok; }
  setYaw(v) { this.frame.yaw = v; if (this.frame.stage >= STAGES.indexOf('vertices') && Math.abs(v) >= 10) this.#seen('camera'); this.paint(); this.emit('frame'); }
  setWire(on) { this.frame.wire = on; if (on && this.frame.stage >= STAGES.indexOf('raster')) this.#seen('wire'); this.paint(); this.emit('change'); }
  #focusStage() { if (this.lesson !== 'frame') return; const n = this.frame.name; this.flow?.set(FLOW[n] ?? null); this.select(FOCUS[n]); this.paint(); this.touch = true; }
  /** Picture on the small monitor. */
  paint() { const b = this.build; if (!b || !this.context) return; this.context.paint((c, w, h) => drawMonitor(c, w, h, signal(b.state), this.text)); this.dirty = true; }
  drawFrame(ctx, w, h) { drawFrame(ctx, w, h, this.frame, { final: this.frame.name === 'display' && !this.frame.wire }); }
  isCard(id) { return !!id && !this.registry.inContext(id) && !this.registry.inSection(id); }
  tapped(id) {
    const b = this.build, s = b?.state, w = this.lesson && b.work; if (w === 'seat') { if (this.isCard(id) && !s.seated) return void this.act('seat'); if (id === 'context_slot_latch' || id === 'context_host' && s.slot !== 'e2') return void this.act('setSlot', 'e2'); if (id === 'context_screws' || s.seated && s.screws < 2 && ['bracket_io', 'context_case'].includes(id)) return void this.act('screw'); }
    if (w === 'power') { if (id === 'context_blocker') return void this.act('clearRoute'); if (['context_power_plug', 'context_cpu_plug', 'power_16pin'].includes(id) && s.plug < 2) return void this.act('pushPlug'); }
    if (w === 'display') { if (/^(dp_\d|hdmi_1)$/.test(id ?? '') && !s.cable) return void this.act('setPort', id); if (['context_dp_plug', 'context_hdmi_plug'].includes(id) && !s.cable) return void this.act('plugCable'); if (['context_monitor', 'context_screen'].includes(id)) return void this.act('setInput', s.input === 'dp' ? 'hdmi' : 'dp'); }
    this.select(id);
  }
  // The card and the power plug can be dragged down, each along the one direction it fits. The camera stays still meanwhile.
  #along(ray) { const n = this.camera.camera.getWorldDirection(V()).setY(0).normalize(); const p = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, this.grabAt), V()); return p?.y ?? null; }
  grab(ray) { const b = this.build; if (this.onPick || !this.lesson || !b.work || this.section) return false; const id = this.pick(ray), s = b.state, k = b.work === 'seat' ? !s.seated && this.isCard(id) && 'card' : b.work === 'power' ? s.plug < 2 && ['context_power_plug', 'context_cpu_plug'].includes(id) && 'power' : null; if (!k) return false; this.grabbed = k; this.grabAt = this.box(id).getCenter(V()); this.grabY = this.#along(ray); this.camera.controls.enabled = false; return true; }
  drag(ray) { const b = this.build; if (b.held !== this.grabbed) { b.hold(this.grabbed); this.emit('change'); } const y = this.#along(ray); if (y !== null) b.drag(y - this.grabY); }
  dropped(moved) { this.camera.controls.enabled = true; const b = this.build, k = this.grabbed; this.grabbed = null; if (!moved || !b?.held) return; if (b.reach) this.act(k === 'card' ? 'seat' : 'pushPlug'); else this.#do(q => { q.held = null; q.settle(); q.note('missed', false); }); }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    if (name === 'layers') return this.openSection(); const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return;
    this.#leave(); this.#plain(); this.fans.reset(); if (name) { this.lesson = name; this.build.start(name, scenario); this.paint(); } this.explosion.to(0); this.explosion.scrub(0); this.touch = true; this.#show(); const c = this.registry.get(this.selected); if (name && this.materials.look === 'solid' && c?.inner) this.select(null); if (name === 'frame') this.#focusStage(); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(name ? this.lessonView : this.homeView, 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** The card alone, or fitted in the example computer with its leads. */
  async setKit(k, { camera = true, dock = false } = {}) { const want = this.want = Symbol(); if (k === 'installed') await this.loadContext(); if (this.want !== want) return; const ex = this.lesson || k === 'installed' ? 0 : this.explosion.value; this.kit = k; this.pending = null; if (!dock) this.resume = false; this.#leave(); if (k === 'installed') { this.#plain(); this.paint(); if (dock && !this.reduced) { this.build.installed(true); this.sm.to('MECHANICAL_SIMULATION'); } } this.explosion.to(ex); this.explosion.scrub(ex); this.touch = true; this.#show(); if (camera) this.camera.goTo(ex > .3 ? this.exView : this.homeView); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; this.materials.strict = false; if (this.materials.cut) this.materials.setCut(false); }
  /** Leaves any lesson. The fans keep their state in the product view only. */
  #leave() { this.closeSection(); if (this.lesson) { this.materials.look = 'solid'; this.lesson = null; this.camera.controls.enabled = true; if (this.registry.inContext(this.selected)) this.select(null); this.emit('build', null); this.fans.reset(); this.frame.reset(); } this.flow?.set(null); if (this.build) { if (this.kit !== 'installed') this.build.stop(); else if (this.build.mode !== 'installed') this.build.installed(); } this.#show(); this.touch = true; }
  /** The example computer is only for fitting and cables, so it leaves before parts come off. */
  #off() { if (this.kit === 'installed') { this.kit = 'product'; this.resume = true; } }
  #remember() { if (this.explosion.value === 0 && !this.before) this.before = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), view: this.lesson ? null : this.camera.current, sel: this.selected }; }
  /** Parts may only separate when the fans stand still and the leads are off. */
  explodeTo(t, { camera = true } = {}) {
    this.want = null; this.pending = null;
    if (t > 0 && this.explosion.value === 0) { this.#remember(); const busy = !this.fans.rest, eject = this.kit === 'installed' && this.build.mode === 'installed'; if (busy) { this.fans.stop(); if (this.reduced) this.fans.finish(); } if (eject && !this.reduced) this.build.eject(); if ((busy || eject) && !this.reduced) { this.pending = t; this.paused = false; this.sm.to('MECHANICAL_SIMULATION'); this.emit('waiting', busy ? 'fans' : 'leads'); this.emit('change'); return; } }
    if (t > 0) this.#off(); this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadLayers().catch(console.error); this.materials.apply();
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); const dur = 2.4 / this.speed; if (camera && !this.materials.isolated) { if (t === 0 && this.before) { const b = this.before; if (b.view) this.camera.goTo(b.view, dur); else this.camera.tween(b.p, b.t, dur); } else this.camera.goTo(t > .3 ? this.exView : this.homeView, dur); } if (t === 0) this.before = null; this.emit('change');
  }
  scrub(t) { if (this.pending !== null) { this.pending = t || null; return; } if (t > 0 && this.explosion.value === 0 && (!this.fans.rest || this.kit === 'installed')) { this.explodeTo(t); return; } this.want = null; if (t > 0) { this.#remember(); this.#off(); } this.#leave(); this.explosion.scrub(t); if (t > .8) this.loadLayers().catch(console.error); this.materials.apply(); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.touch = true; this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.pending = null; this.#off(); this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return !!this.build?.moving; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy || !this.fans.rest ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cap?.select(id); this.context?.select(id); this.floating.select(id); this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; this.camera.focus(this.box(id), .95, (/^(gpu_card_root|pcb_main|shroud|backplate|heatsink|heat_pipes|light_strip|context_)/.test(id) ? 1.1 : 1.7) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context && !this.lesson) this.context.group.visible = !on && this.build.board; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.relabel(); this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.touch = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.touch = true; this.emit('change'); }
  /** The case would hide what x-ray and the section are meant to show, so it leaves first. */
  #bare() { this.want = null; this.#off(); this.resume = false; this.#leave(); this.fans.reset(); }
  look(l) { if (l !== 'solid') this.#bare(); this.materials.look = l; this.materials.apply(); this.touch = true; this.relabel(); this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on) this.#bare(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.touch = true; this.emit('change'); }
  /** Hides every part whose shape, count or place is not confirmed for this card. */
  setStrict(on) { if (on) this.#bare(); this.materials.strict = on; this.materials.apply(); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); this.build?.finish(); this.fans.finish(); if (this.rgb === 'gradient') this.setLight('solid'); } } }
  // ---- enlarged diagram -------------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadLayers(); if (this.want !== want || this.section) return; this.#leave(); if (this.materials.isolated) this.isolate(false);
    this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), sel: this.selected }; this.section = true; this.batches.group.visible = false; if (this.context) this.context.group.visible = false; this.cap.place(true); this.cap.set(.35); this.cap.group.visible = true; this.cap.select(this.selected); this.fans.reset(); this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.25 : 1, [.55, .4, .9]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.group.visible = false; this.batches.group.visible = true; if (this.context) this.context.group.visible = this.build.board; this.camera.tween(this.saved.p, this.saved.t, 0); const back = this.saved.sel; this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(this.registry.inSection(back) ? null : back); this.relabel(); this.touch = true; this.emit('change'); }
  setSpread(s) { if (!this.section) return; this.cap.set(s); this.touch = true; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const b = this.build, L = this.lesson, narrow = (this.size?.[0] ?? 900) < 640; let ids = [];
    if (this.section) ids = ['edu_fan', 'edu_fins', 'edu_heat_pipe', 'edu_base_plate', 'edu_paste', 'edu_gpu', 'edu_board']; else if (this.insetOn) ids = ['inset'];
    else if (L === 'frame') ids = ['pcie_edge', 'gpu_package', 'gddr7_group', 'dp_1']; else if (L === 'fans') ids = narrow ? [] : ['fan_01_rotor', 'fan_02_rotor', 'fan_03_rotor']; else if (L && b.fits) ids = ['gap', ...(b.vis.has('context_radiator') ? ['context_radiator'] : []), ...(b.vis.has('context_side') ? ['context_side'] : [])]; else if (L && b.work === 'seat') ids = ['slot_e2', 'slot_e1']; else if (L && b.work === 'power') ids = ['power_16pin', b.state.lead === 'cpu' ? 'context_cpu_plug' : 'context_power_plug', ...(b.state.blocked ? ['context_blocker'] : [])]; else if (L && b.work === 'display') ids = narrow ? [b.state.port === 'board' ? 'board_out' : b.state.port] : ['dp_1', 'dp_2', 'dp_3', 'hdmi_1', 'board_out'];
    else if (this.kit === 'installed' && !this.materials.isolated && !/_macro$/.test(this.camera.current ?? '')) ids = ['context_host', 'context_monitor', 'context_power_plug']; else if (this.names && !this.materials.isolated) ids = this.explosion.value > .6 ? BIG : ['bare', 'transparent', 'xray'].includes(this.materials.look) ? INNER : NAMED;
    const key = ids.join() + this.locale + (L ?? '') + (ids.includes('gap') ? b.state.len + String(b.state.rad) : ''); if (key === this.labelKey) return; this.labelKey = key; const c2 = c => [c, c.clone()], board = { slot_e2: [75, 8, -.8], slot_e1: [58, 8, -20.6] };
    const at = id => { if (id === 'inset') { const q = this.cap.box(); return c2(q.getCenter(V()).setY(q.max.y)); } if (id === 'gap') return c2(this.measure.mid?.clone() ?? V()); if (board[id]) return c2(V(...board[id])); if (id === 'board_out') return c2(this.anchor('anchor_host_hdmi')); const q = this.box(id), c = q.getCenter(V()); if (id === 'context_side') return c2(V(q.max.x - 40, q.max.y, q.max.z)); if (id === 'context_radiator') return c2(V(c.x, q.max.y, q.max.z)); if (/^(dp_|hdmi_)/.test(id)) c.x = q.min.x; if (id === 'context_host') return c2(V(80, 4, -110)); if (/^context_(power|cpu)_plug$/.test(id)) return c2(this.context.model.byName.get(id).getWorldPosition(V()).add(V(0, 14, 8))); if (/^fan_/.test(id)) c.z = q.max.z; if (id === 'gddr7_group') return c2(this.anchor('anchor_vram')); if (id === 'vrm_group') return c2(this.anchor('anchor_vrm')); if (id === 'shroud') return c2(V(q.min.x + 30, q.max.y, q.max.z)); return c2(c); };
    this.labels.set(ids.map(id => ({ id, text: this.name(id), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.kit = 'product'; this.pending = null; this.resume = false; this.before = null; this.names = false; this.#leave(); this.fans.reset(); this.rgb = 'solid'; this.colour = '#5fb8ff'; this.light(); this.paused = false; Object.assign(this.materials, { look: 'solid', strict: false, isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(66);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.camera.controls.enabled = true; this.lighting.set('clean_engineering'); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.relabel(); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('fan_macro', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.8)), () => (go('three_quarter', 1.8), wait(2)), () => (this.explodeTo(1), wait(5.2)), () => (this.explodeTo(0), wait(4.6))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) {
    if (this.section) return this.cap.pick(ray)?.object.userData.component ?? null; const hits = [this.context?.pick(ray), this.insetOn ? this.cap.pick(ray) : null].filter(Boolean).sort((a, b) => a.distance - b.distance), hit = hits[0], out = {}, r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null, out);
    return !hit || r && out.distance < hit.distance ? r?.component ?? null : hit.object.userData.component;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  anchor(id) { return this.anchors.worldPosition(id); }
  applyAll() {
    const t = this.explosion.value, a = this.assembly, L = this.lesson; this.explosion.apply(t); this.floating.apply(); a.offset('presentation_root', this.floating.dx, this.floating.lift, this.floating.dz);
    if (this.build?.on) this.build.apply(); else { const r = a.rest.get('gpu_card_root'); r.o.position.copy(r.p); r.o.quaternion.copy(r.q); }
    ROTORS.forEach((n, i) => a.rotate(n, E.set(0, 0, this.fans.angle(i)))); this.world.updateMatrixWorld(true); this.#inset();
    const M = this.measure, b = this.build, on = !!L && !!b?.fits && !this.section; M.group.visible = on; if (on) { const c = b.card.p; M.set(CARD.length_mm, b.front.value - (b.state.rad ? 30 : 0), 127 + c.y, 46 + c.z); }
    if (this.flow?.active) this.flow.place(); this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated && !L && this.kit !== 'installed', t); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  step(dt, real = dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; if (this.build?.on) moved = this.build.update(dt * rate) || moved; if (!this.fans.rest && !this.reduced && this.fans.advance(real * rate)) moved = true; if (this.rgb === 'gradient' && !this.reduced) { this.hue = (this.hue + real * .03) % 1; this.light(); }
      this.floating.suppressed = this.section || !!this.lesson || !this.fans.rest || this.materials.cut || this.kit === 'installed' || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved; if (!this.reduced && this.flow?.step(dt * rate)) this.dirty = true;
      if (this.pending !== null && !this.build?.moving && this.fans.rest) { const t = this.pending; this.pending = null; this.#off(); this.kit = 'product'; this.#leave(); this.explodeTo(t); } else if (this.resume && this.explosion.value === 0 && !this.explosion.moving && this.pending === null && !this.lesson && !this.section && this.kit === 'product') { this.resume = false; this.setKit('installed', { dock: true }); }
    }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    if (!this.paused) {
      const busy = this.explosion.moving || this.busy || !this.fans.rest; if (this.sm.state === 'RESETTING') { if (!busy && !this.camera.move) this.finishReset(); }
      else if (moved && MOVING.includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); } else if (!busy && MOVING.includes(this.sm.state)) this.sm.to(this.#idle());
      if (moved) this.emit('motion');
    }
    return moved;
  }
  draw() { this.renderer.render(this.scene, this.camera.camera); if (this.materials.cut && !this.section) this.caps.render(this.renderer, this.camera.camera, this.scene, this.batches); this.labels.update(this.camera.camera, ...this.size); }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt, Math.min(raw / 1000, 1) * (this.simRate ?? 1)); const cam = this.camera.update(dt);
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < -16, this.drop); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
export { RUNS, fit, kind };
