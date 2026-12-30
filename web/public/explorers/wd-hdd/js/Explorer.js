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
import { DiskOverlay, Flex } from './DiskOverlay.js';
import { FlowPreview } from './FlowPreview.js';
import { Geometry, JOBS, SCALES, SECTORS, STEP_ANGLE, Sim, TRACKS, sectorAt, sectorStart } from './sim.js';
import { LESSONS, RUNS, spins } from './hdd.js';

const FILES = { high: 'hdd_web_high.glb', balanced: 'hdd_web_balanced.glb', low: 'hdd_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
export const CAM = Object.fromEntries(Object.keys(LESSONS).map(l => [l, l + '_lesson']));
const NAMED = ['lid', 'label_top', 'base_casting', 'sata_data', 'sata_power'], INNER = ['lid', 'platter', 'clamp', 'actuator_arm', 'voice_coil', 'magnet_yoke_top', 'pcb_main'], MOVING = ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'];
const BIG = ['lid', 'platter', 'actuator_arm', 'pcb_main'];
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
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, names: false, kit: 'product', pending: null, resume: false, before: null, dirty: true, last: 0, pickAt: { track: 5, sector: 4 }, job: null, results: {} });
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get exView() { return 'exploded_full'; }
  get homeView() { return this.kit === 'installed' ? 'installed' : 'hero'; }
  get drop() { return this.context?.group.visible ? 2.2 : 0; }
  get lessonView() { return this.lesson === 'trouble' && this.build.scenario === 'bay' ? 'mount_lesson' : CAM[this.lesson]; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'hdd_layout']); const lay = this.meta.hdd_layout;
    this.registry = new ComponentRegistry(this.meta.components); this.sim = new Sim(new Geometry(lay)); this.sim.on = (e, c) => this.#event(e, c); this.overlay = new DiskOverlay(this.sim.g, lay.platter.z[1]); this.flex = new Flex(lay); this.overlay.group.visible = false; this.overlay.choose(this.pickAt, [], this.sim.written); this.scene.add(this.overlay.group, this.flex.mesh); this.flex.mesh.matrixAutoUpdate = false;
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
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (this.build) this.build.assembly = this.assembly; this.materials.gone = id => id === 'flex_lead' || this.explosion.gone(id);   // the live flex lead replaces the exported one
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); if (this.context) this.anchors.add(this.context.model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context, this.assembly, this.meta.hdd_layout); this.build.stop(); this.anchors.add(m); this.flow = new FlowPreview(id => this.anchor(id)); this.scene.add(this.flow.group); }
  async loadLayers() { if (this.cap) return; const m = await this.loader.model('layers.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Layers(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  // ---- fitting and connecting ----------------------------------------------------
  /** Runs one command of a lesson. Reduced motion jumps to the end state, still through the same checks. */
  #do(f) { if (!this.lesson) return null; const r = f(this.build); this.#motor(); if (this.reduced) { this.build.finish(); this.sim.finish(); } this.touch = true; this.#show(); if (this.build.moving) this.sm.to('MECHANICAL_SIMULATION'); this.emit('change'); this.emit('build', r); return r; }
  /** With the leads on show, the motor simply follows the power lead and the computer switch. */
  #motor() { const b = this.build; if (b.run || b.scene !== 'full') return; const want = spins(b.state), m = this.sim.motor; if (want && (m === 'stopped' || m === 'stopping')) this.sim.start(); else if (!want && !this.sim.rest) this.sim.stop(); }
  #show() { const b = this.build; if (this.lesson) this.materials.look = b.run || b.scene === 'full' && this.lesson !== 'cable' ? 'transparent' : 'solid'; this.mark(); this.refresh(); }
  setOn(on) { return this.#do(b => b.setOn(on)); }
  setBay(v) { return this.#do(b => b.setBay(v)); }
  clearBay() { return this.#do(b => b.clearBay()); }
  slideIn() { return this.#do(b => b.slideIn()); }
  screwIn() { return this.#do(b => b.screwIn()); }
  unscrew() { return this.#do(b => b.unscrew()); }
  pullOut() { return this.#do(b => b.pullOut()); }
  flipPlug(k) { return this.#do(b => b.flipPlug(k)); }
  plugIn(k) { return this.#do(b => b.plugIn(k)); }
  unplug(k) { return this.#do(b => b.unplug(k)); }
  toggleLead(k) { return this.#do(b => b.toggleLead(k)); }
  answer(q, a) { return this.#do(b => b.answer(q, a)); }
  undo() { return this.#do(b => b.undo()); }
  restart() { this.sim.reset(); this.results = {}; this.job = null; return this.#do(b => b.restart()); }
  setCase(n) { this.sim.reset(); const r = this.#do(b => { b.start('trouble', n); }); this.camera.goTo(this.lessonView, 1); return r; }
  // ---- running the disk --------------------------------------------------------------
  get apart() { return this.explosion.value > 0 || this.explosion.moving; }
  /** Every command to the running disk goes through here. Nothing runs while the parts are apart. */
  #run(what, f, seen = what) { if (this.apart || !this.build?.run) { this.note('apart', false); return false; } const s = this.sim, ok = f(s); this.note(ok ? 'run_' + what : s.motor === 'ready' ? 'busy_' + (s.head === 'parking' ? 'park' : 'load') : ['stopped', 'stopping'].includes(s.motor) ? 'not_turning' : 'not_ready', ok); if (ok && seen) this.build.see(seen); if (this.reduced) s.finish(); this.touch = true; this.mark(); this.refresh(); this.emit('change'); return ok; }
  note(reason, ok) { this.build?.note(reason, ok); if (!ok) this.emit('refused', reason); }
  start() { if (this.sim.motor === 'ready' && this.sim.head !== 'parking' || this.sim.motor === 'starting') { if (this.sim.paused) return this.pauseSim(false); this.note('already', true); this.emit('change'); return false; } return this.#run('start', s => s.start()); }
  stop() { return this.#run('stop', s => !s.rest && (s.stop() || true), null); }
  pauseSim(p) { return this.#run(p ? 'pause' : 'resume', s => { if (s.rest) return false; s.pause(p); return true; }, p ? 'pause' : null); }
  stepSim() { return this.#run('step', s => s.step()); }
  setScale(k) { this.sim.scale = SCALES[k]; this.scaleName = k; this.touch = true; this.emit('change'); }
  choose(track, sector) { this.pickAt = { track: Math.min(TRACKS - 1, Math.max(0, track)), sector: Math.min(SECTORS, Math.max(1, sector)) }; this.job = null; this.mark(); this.dirty = true; this.emit('change'); }
  seek() { this.job = null; return this.#run('seek', s => s.request([{ ...this.pickAt, op: 'seek' }]), null); }
  access(op) { this.job = null; return this.#run(op, s => s.request([{ ...this.pickAt, op }]), null); }
  runJob(name) { return this.#run('job_' + name, s => { if (s.motor !== 'ready' || ['parked', 'loading', 'parking'].includes(s.head)) return false; this.job = name; this.results[name] = { segs: [], live: true }; s.request(JOBS[name]); if (this.results[name].live) this.results[name].segs = s.segs; return true; }, null); }
  #event(e, c) {
    const b = this.build, run = b?.run; if (run) { if (e === 'loaded') { b.see('loaded'); b.note('loaded', true); } if (e === 'stopped') { b.see('stop'); b.note('stopped', true); } if (e === 'track' && this.lesson === 'seek') { if (c.track === 0) b.see('outer'); if (c.track === TRACKS - 1) b.see('inner'); b.note('on_track', true); }
      if (e === 'sector' && this.lesson === 'seek') { b.see(c.op); b.note('done_' + c.op, true); } if (e === 'done' && this.job) { const t = this.sim.totals(); Object.assign(this.results[this.job], { segs: this.sim.segs.map(s => ({ ...s })), totals: t, live: false }); b.see(this.job); b.note('done_' + this.job, true); } }
    if (this.flow) this.flow.set(run && e === 'transfer' ? c.op : null); this.mark(); this.emit('sim', e);
  }
  /** Updates the drawn marks on the disk. */
  mark() { const o = this.overlay; if (!o) return; o.choose(this.pickAt, this.job ? JOBS[this.job].filter(j => !j.cached) : [], this.sim.written); this.dirty = true; }
  isDrive(id) { return !!id && !this.registry.inContext(id) && !this.registry.inSection(id); }
  tapped(id) {
    const b = this.build; if (this.lesson && b.work) { const s = b.state; if (this.isDrive(id) && b.scene === 'bay' && !s.inBay) { this.slideIn(); return; } if (/^context_bay/.test(id ?? '') && s.inBay && s.screws < 4 && b.scene === 'bay') { this.screwIn(); return; } if (id === 'context_blocker') { this.clearBay(); return; } const k = { context_data_plug: 'data', context_power_plug: 'power', context_data_lead: 'data', context_power_lead: 'power' }[id]; if (k && !s[k]) { this.plugIn(k); return; } }
    if (this.lesson === 'seek' && this.hitAt && (!id || ['platter', 'slider_head'].includes(id))) { this.choose(this.hitAt.track, this.hitAt.sector); return; } this.select(id);
  }
  // The drive and the plugs can be dragged, each along the one direction it fits. The camera stays still meanwhile.
  #along(ray) { const p = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -8), V()); return p?.x ?? null; }
  grab(ray) { const b = this.build; if (this.onPick || !this.lesson || !b.work || this.section) return false; const id = this.pick(ray), s = b.state, k = b.scene === 'bay' ? !s.inBay && this.isDrive(id) && 'drive' : { context_data_plug: 'data', context_power_plug: 'power' }[id]; if (!k || s[k]) return false; this.grabbed = k; this.grabX = this.#along(ray); this.camera.controls.enabled = false; return true; }
  drag(ray) { const b = this.build; if (b.held !== this.grabbed) { b.hold(this.grabbed); this.emit('change'); } const x = this.#along(ray); if (x !== null) b.drag(x - this.grabX); }
  dropped(moved) { this.camera.controls.enabled = true; const b = this.build, k = this.grabbed; this.grabbed = null; if (!moved || !b?.held) return; if (b.reach) { if (k === 'drive') this.slideIn(); else this.plugIn(k); } else this.#do(q => { q.held = null; q.settle(); q.note('missed', false); }); }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    if (name === 'layers') return this.openSection(); const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return;
    this.#leave(); this.#plain(); if (name) { this.lesson = name; this.results = {}; this.job = null; this.build.start(name, scenario); this.#motor(); if (this.reduced) this.sim.finish(); } this.explosion.to(0); this.explosion.scrub(0); this.touch = true; this.#show(); const c = this.registry.get(this.selected); if (name && this.materials.look === 'solid' && (c?.inner || c?.below)) this.select(null); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(name ? this.lessonView : this.homeView, 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** The drive alone, or fitted in the example bay with its leads. */
  async setKit(k, { camera = true, dock = false } = {}) { const want = this.want = Symbol(); if (k === 'installed') await this.loadContext(); if (this.want !== want) return; const ex = this.lesson || k === 'installed' ? 0 : this.explosion.value; this.kit = k; this.pending = null; if (!dock) this.resume = false; this.#leave(); if (k === 'installed') { this.#plain(); if (dock && !this.reduced) { this.build.installed(true); this.sm.to('MECHANICAL_SIMULATION'); } } this.explosion.to(ex); this.explosion.scrub(ex); this.touch = true; this.#show(); if (camera) this.camera.goTo(ex > .3 ? this.exView : this.homeView); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; this.materials.strict = false; if (this.materials.cut) this.materials.setCut(false); }
  /** Leaves any lesson. The example is switched off, so the disk is at rest and the heads are parked. */
  #leave() { this.closeSection(); if (this.lesson) { this.materials.look = 'solid'; this.lesson = null; this.camera.controls.enabled = true; if (this.registry.inContext(this.selected)) this.select(null); this.emit('build', null); } this.sim.reset(); this.job = null; this.flow?.set(null); if (this.build) { if (this.kit !== 'installed') this.build.stop(); else if (this.build.mode !== 'installed') this.build.installed(); } this.#show(); this.touch = true; }
  /** The example computer is only for fitting and cables, so it leaves before parts come off. */
  #off() { if (this.kit === 'installed') { this.kit = 'product'; this.resume = true; } }
  #remember() { if (this.explosion.value === 0 && !this.before) this.before = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), view: this.lesson ? null : this.camera.current, sel: this.selected }; }
  /** Parts may only separate when the drive is at rest: finish or drop the work, park the heads, stop the disk, switch off. */
  explodeTo(t, { camera = true } = {}) {
    this.want = null; this.pending = null;
    if (t > 0 && this.explosion.value === 0) { this.#remember(); const busy = !this.sim.rest, eject = this.kit === 'installed' && this.build.mode === 'installed'; if (busy) { this.sim.stop(); if (this.build) this.build.state = { ...this.build.state, on: false }; if (this.reduced) this.sim.finish(); } if (eject && !this.reduced) this.build.eject(); if ((busy || eject) && !this.reduced) { this.pending = t; this.paused = false; this.sm.to('MECHANICAL_SIMULATION'); this.emit('waiting', busy ? 'parking' : 'leads'); this.emit('change'); return; } }
    if (t > 0) this.#off(); this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadLayers().catch(console.error); this.materials.apply();
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); const dur = 2.4 / this.speed; if (camera && !this.materials.isolated) { if (t === 0 && this.before) { const b = this.before; if (b.view) this.camera.goTo(b.view, dur); else this.camera.tween(b.p, b.t, dur); } else this.camera.goTo(t > .3 ? this.exView : this.homeView, dur); } if (t === 0) this.before = null; this.emit('change');
  }
  scrub(t) { if (this.pending !== null) { this.pending = t || null; return; } if (t > 0 && this.explosion.value === 0 && (!this.sim.rest || this.kit === 'installed')) { this.explodeTo(t); return; } this.want = null; if (t > 0) { this.#remember(); this.#off(); } this.#leave(); this.explosion.scrub(t); if (t > .8) this.loadLayers().catch(console.error); this.materials.apply(); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.touch = true; this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.pending = null; this.#off(); this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return !!this.build?.moving; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy || !this.sim.rest ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cap?.select(id); this.context?.select(id); this.floating.select(id); this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { if (id === 'flex_lead') return new THREE.Box3().setFromObject(this.flex.mesh); if (id === 'edu_tracks') id = 'platter'; return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; this.camera.focus(this.box(id), .95, (/^(hdd_root|pcb_main|lid|base_|label|seal|platter|edu_tracks|passives|context_)/.test(id) ? 1.12 : 1.9) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context && !this.lesson) this.context.group.visible = !on && this.build.board; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.relabel(); this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.touch = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.touch = true; this.emit('change'); }
  /** The bay would hide what x-ray and the section are meant to show, so it leaves first. */
  #bare() { this.want = null; this.#off(); this.resume = false; this.#leave(); }
  look(l) { if (l !== 'solid' && !(this.build?.run && l === 'transparent')) this.#bare(); this.materials.look = l; this.materials.apply(); this.touch = true; this.relabel(); this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on) this.#bare(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.touch = true; this.emit('change'); }
  /** Hides every part whose shape, count or place is not confirmed for this drive. */
  setStrict(on) { if (on) this.#bare(); this.materials.strict = on; this.materials.apply(); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); this.build?.finish(); this.sim.finish(); } } }
  // ---- enlarged diagram -------------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadLayers(); if (this.want !== want || this.section) return; this.#leave(); if (this.materials.isolated) this.isolate(false);
    this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), sel: this.selected }; this.section = true; this.batches.group.visible = false; if (this.context) this.context.group.visible = false; this.cap.place(true); this.cap.set(.35); this.cap.group.visible = true; this.cap.select(this.selected); this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.25 : 1, [.55, .62, .9]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.group.visible = false; this.batches.group.visible = true; if (this.context) this.context.group.visible = this.build.board; this.camera.tween(this.saved.p, this.saved.t, 0); const back = this.saved.sel; this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(this.registry.inSection(back) ? null : back); this.relabel(); this.touch = true; this.emit('change'); }
  setSpread(s) { if (!this.section) return; this.cap.set(s); this.touch = true; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const b = this.build, L = this.lesson, narrow = (this.size?.[0] ?? 900) < 640; let ids = [];
    if (this.section) ids = ['edu_track_target', 'edu_track_outer', 'edu_underlayer', 'edu_writer', 'edu_reader', 'edu_slider']; else if (this.insetOn) ids = ['inset'];
    else if (L === 'observe') ids = narrow ? ['platter', 'slider_head'] : ['platter', 'slider_head', 'actuator_arm', 'parking_ramp', 'voice_coil']; else if (L === 'seek') ids = ['slider_head', 'target']; else if (L === 'compare') ids = ['slider_head']; else if (L) ids = b.scene === 'bay' ? [b.state.bay === 'b25' ? 'context_bay_25' : 'context_bay', ...(b.state.blocked ? ['context_blocker'] : [])] : L === 'cable' ? ['sata_data', 'sata_power', 'context_data_plug', 'context_power_plug'] : ['context_host', 'context_psu', 'context_data_plug', 'context_power_plug'];
    else if (this.kit === 'installed' && !this.materials.isolated && !/_macro$/.test(this.camera.current ?? '')) ids = ['context_bay', 'context_host', 'context_psu']; else if (this.names && !this.materials.isolated) ids = this.explosion.value > .6 ? BIG : ['bare', 'transparent', 'xray'].includes(this.materials.look) ? INNER : NAMED; if (this.names && this.explosion.value < .6) ids = ids.filter(i => i !== 'lid' || this.materials.look === 'solid');
    const key = ids.join() + this.locale + (L ?? ''); if (key === this.labelKey) return; this.labelKey = key; const c2 = c => [c, c.clone()];
    const at = id => { if (id === 'inset') { const q = this.cap.box(); return c2(q.getCenter(V()).setY(q.max.y)); } if (id === 'target') { const { track, sector } = this.pickAt, r = this.sim.g.radius(track), a = sectorStart(sector) - STEP_ANGLE / 2; return c2(V(r * Math.cos(a), 0, -r * Math.sin(a)).applyMatrix4(this.overlay.group.matrix)); } if (id === 'slider_head') return c2(this.anchor('anchor_head')); if (id === 'voice_coil') return c2(this.anchor('anchor_coil')); if (id === 'platter' && this.explosion.value < .3) return c2(V(-58, 17.3, -14)); if (/^context_bay/.test(id)) { const q = this.box(id); return c2(V(q.min.x + 16, q.max.y, q.max.z)); } if (id === 'lid' || id === 'base_casting') { const q = this.box(id), c = q.getCenter(V()); c.x = q.min.x + (q.max.x - q.min.x) * .12; c.y = id === 'lid' ? q.max.y : c.y; c.z = q.max.z; return c2(c); } return c2(this.box(id).getCenter(V())); };
    this.labels.set(ids.map(id => ({ id, text: this.name(id), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.kit = 'product'; this.pending = null; this.resume = false; this.before = null; this.names = false; this.results = {}; this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', strict: false, isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(0);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.camera.controls.enabled = true; this.lighting.set('clean_engineering'); this.setScale('teach'); this.pickAt = { track: 5, sector: 4 }; this.mark(); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.relabel(); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('lid_macro', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.8)), () => (go('three_quarter', 1.8), wait(2)), () => (this.explodeTo(1), wait(5.2)), () => (this.explodeTo(0), wait(4.6))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) {
    this.hitAt = null; if (this.section) return this.cap.pick(ray)?.object.userData.component ?? null; const hits = [this.context?.pick(ray), this.insetOn ? this.cap.pick(ray) : null].filter(Boolean).sort((a, b) => a.distance - b.distance), hit = hits[0], out = {}, r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null, out);
    if (this.lesson === 'seek' && (!r || r.component === 'platter')) { const m = this.overlay.group.matrix, p = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -m.elements[13]), V())?.applyMatrix4(m.clone().invert()); if (p) { const g = this.sim.g, d = Math.hypot(p.x, p.z), t = Math.round((g.r1 - d) / g.pitch); if (t >= 0 && t < TRACKS) this.hitAt = { track: t, sector: sectorAt(Math.atan2(-p.z, p.x)) }; } }
    return !hit || r && out.distance < hit.distance ? r?.component ?? null : hit.object.userData.component;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  anchor(id) { return this.anchors.worldPosition(id); }
  /** At real speed the marks blur, and the drawn hub stands still instead of flickering. */
  get blurred() { return this.sim.scale > .05 && this.sim.speed > .15; }
  applyAll() {
    const t = this.explosion.value, a = this.assembly, s = this.sim; this.explosion.apply(t); this.floating.apply(); a.offset('presentation_root', this.floating.dx, this.floating.lift, this.floating.dz);
    if (this.build?.on) this.build.apply(); else { const r = a.rest.get('hdd_root'); r.o.position.copy(r.p); r.o.quaternion.copy(r.q); }
    a.rotate('spindle_group__pivot', E.set(0, this.blurred ? 0 : s.phi, 0)); a.rotate('actuator_group__pivot', E.set(0, s.arm, 0));
    const gone = this.explosion.gone('flex_lead'), g2 = `${gone}${this.explosion.gone('motor_flex')}`; if (g2 !== this.wasGone) { this.wasGone = g2; this.materials.apply(); } this.world.updateMatrixWorld(true); this.#inset();
    const m = this.materials, open = m.look !== 'solid' || m.cut || t > 0, f = this.flex.mesh; f.visible = !this.section && !gone && !m.strict && !m.hidden.has('flex_lead') && (m.isolated ? m.isolated === 'flex_lead' : open); if (f.visible) { this.flex.update(s.arm); f.matrix.copy(a.node('presentation_root').matrixWorld); f.matrixWorldNeedsUpdate = true; f.material.clippingPlanes = m.cut ? [m.plane] : null; f.material.emissive.set(this.selected === 'flex_lead' ? 0x0a7872 : 0); }
    const o = this.overlay; o.group.visible = t === 0 && !this.section && !m.isolated && !m.hidden.has('platter') && (!!this.build?.run || !s.rest) && open; if (o.group.visible) o.place(a.node('spindle_group__pivot').matrixWorld, this.blurred); if (this.flow?.active) this.flow.place();
    this.batches.sync(); this.guides.update(!this.section && !m.isolated && !this.lesson && this.kit !== 'installed', t); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  step(dt, real = dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; if (this.build?.on) moved = this.build.update(dt * rate) || moved; if (!this.reduced && this.sim.advance(real)) { moved = true; this.emit('clock'); }
      this.floating.suppressed = this.section || !!this.lesson || !this.sim.rest || this.materials.cut || this.kit === 'installed' || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved; if (!this.reduced && !this.sim.paused && this.flow?.step(dt * rate)) this.dirty = true;
      if (this.pending !== null && !this.build?.moving && this.sim.rest) { const t = this.pending; this.pending = null; this.#off(); this.kit = 'product'; this.#leave(); this.explodeTo(t); } else if (this.resume && this.explosion.value === 0 && !this.explosion.moving && this.pending === null && !this.lesson && !this.section && this.kit === 'product') { this.resume = false; this.setKit('installed', { dock: true }); }
    }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    if (!this.paused) {
      const busy = this.explosion.moving || this.busy || !this.sim.rest; if (this.sm.state === 'RESETTING') { if (!busy && !this.camera.move) this.finishReset(); }
      else if (moved && MOVING.includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); } else if (!busy && MOVING.includes(this.sm.state)) this.sm.to(this.#idle());
      if (moved) this.emit('motion');
    }
    return moved;
  }
  draw() { this.renderer.render(this.scene, this.camera.camera); if (this.materials.cut && !this.section) this.caps.render(this.renderer, this.camera.camera, this.scene, this.batches); this.labels.update(this.camera.camera, ...this.size); }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt, Math.min(raw / 1000, 1) * (this.simRate ?? 1)); const cam = this.camera.update(dt);
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < -4, this.drop); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
export { RUNS };
