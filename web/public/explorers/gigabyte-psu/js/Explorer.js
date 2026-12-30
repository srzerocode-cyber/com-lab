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
import { LabelLayer } from './LabelLayer.js';
import { FlowPreview } from './FlowPreview.js';
import { Cables } from './Cables.js';
import { Fans } from './fans.js';
import { drawEnergy } from './energy.js';
import { LEADS, LESSONS, RUNS, energyOf } from './psu.js';
import { CASE } from './route.js';

const FILES = { high: 'psu_web_high.glb', balanced: 'psu_web_balanced.glb', low: 'psu_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
export const CAM = Object.fromEntries(Object.keys(LESSONS).map(l => [l, l + '_lesson']));
const NAMED = ['intake_grille', 'side_label_a', 'rear_inlet', 'rear_switch', 'cable_exit', 'atx_main', 'eps_01', 'pcie_01', 'sata_01', 'peripheral_01'], INNER = ['edu_input_filter', 'edu_pfc', 'edu_storage', 'edu_transformer', 'edu_output_filter', 'edu_supervisor'], MOVING = ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'], BIG = ['edu_board', 'edu_transformer', 'edu_fan_rotor', 'edu_bearing', 'cable_exit'], PLUGS = { h01: 'atx_main', h02: 'eps_01', h03: 'pcie_01', h04: 'pcie_02', h05: 'sata_01', h06: 'sata_04' };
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
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, names: false, kit: 'product', pending: null, resume: false, before: null, dirty: true, last: 0, traced: null, airflow: false }); this.fans = new Fans(); this.cables = new Cables(); this.cableKey = null;
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get exView() { return 'exploded_full'; }
  get homeView() { return this.kit === 'installed' ? 'installed' : 'hero'; }
  get drop() { return this.context?.group.visible ? 17 : 0; }
  get lessonView() { const b = this.build, s = b?.state; if (this.lesson === 'review') return this.build.scenario === 'vent' ? 'vent_lesson' : { atx_pwr1: 'board_lesson', cpu_pwr1: 'cpu_lesson', gpu_8pin: 'graphics_lesson', drive_power: 'storage_lesson' }[s.target]; if (this.lesson === 'board' && s.target === 'cpu_pwr1') return 'cpu_lesson'; return CAM[this.lesson]; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths']);
    this.registry = new ComponentRegistry(this.meta.components); this.flow = new FlowPreview(); this.scene.add(this.cables.group, this.flow.group);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.lockPick ? null : this.pick(r), onSelect: id => !this.lockPick && (this.onPick ? this.onPick(id) : this.tapped(id)), onHover: (id, e) => this.emit('hover', { id, e }), grab: r => this.grab(r), drag: r => this.drag(r), drop: (r, moved) => this.dropped(moved) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t };
    const model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); this.scene.updateMatrixWorld(true);
    this.batches = new BatchScene(model, this.registry); this.scene.add(this.batches.group); this.batches.group.visible = !this.section;
    this.assembly = new AssemblyController(model); const reduced = this.reduced; this.batches.sync(true); this.cables.attach(model, this.assembly); this.materials.also = () => this.showCables();
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (this.build) this.build.assembly = this.assembly;
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); if (this.context) this.anchors.add(this.context.model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context, this.assembly, this.cables); this.build.stop(); this.anchors.add(m); }
  async loadLayers() { if (this.cap) return; const m = await this.loader.model('layers.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Layers(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  // ---- fitting and connecting ----------------------------------------------------
  /** Runs one command of a lesson. Reduced motion jumps to the end state, still through the same checks. */
  act(name, ...a) { if (!this.lesson) return null; const view = this.lessonView, r = this.build[name](...a); if (this.reduced) this.build.finish(); this.touch = true; this.#show(); if (this.build.moving) this.sm.to('MECHANICAL_SIMULATION'); if (this.lessonView !== view && this.camera.current === view) this.camera.goTo(this.lessonView, 1); this.emit('change'); this.emit('build', r); return r; }
  #show() { const b = this.build; this.traced = this.lesson === 'cables' ? this.traced : null; this.refresh(); this.flow.set(this.airOn); if (b) this.touch = true; }
  restart() { this.fans.reset(); this.traced = null; return this.act('restart'); }
  setCase(n) { const b = this.build; this.want = null; b.start('review', n); if (this.reduced) b.finish(); this.touch = true; this.#show(); this.camera.goTo(this.lessonView, 1); this.emit('change'); this.emit('build', null); }
  /** Follows one lead from the exit to its last plug. */
  trace(h) { this.traced = h; const r = this.act('trace', h); this.select(PLUGS[h]); this.camera.goTo('cables_lesson', .8); this.touch = true; return r; }
  // ---- fan and air ------------------------------------------------------------------
  get apart() { return this.explosion.value > 0 || this.explosion.moving; }
  /** The fan is only drawn turning; it stops before anything separates. */
  setFans(m) { if (m !== 'stop' && this.apart) return false; this.fans.set(m); if (this.lesson === 'fan') { this.build.see(m); this.build.note('fan_' + m, true); } if (this.reduced) this.fans.finish(); this.flow.set(this.airOn); this.touch = true; this.emit('change'); return true; }
  setSlow(on) { this.fans.slow = on; if (this.lesson === 'fan' && on && this.fans.mode !== 'stop') { this.build.see('slow'); this.build.note('fan_slow', true); } this.touch = true; this.emit('change'); }
  get airOn() { const s = this.build?.state; return this.explosion.value === 0 && !this.section && !this.materials.isolated && (this.airflow || this.fans.mode !== 'stop') && (!this.build?.board || s.inside && s.vent); }
  setAir(on) { this.airflow = on; this.flow.set(this.airOn); this.touch = true; this.emit('change'); return this.airOn; }
  drawEnergy(g, w, h, t, fmt) { if (this.build) drawEnergy(g, w, h, energyOf(this.build.state), t, fmt); }
  isPsu(id) { return !!id && !this.registry.inContext(id) && !this.registry.inSection(id); }
  /** Lead key for a tapped plug or cable. */
  leadOf(id) { const h = /^harness_/.test(id) ? id.slice(8) : Object.keys(LEADS).map(k => [k, LEADS[k]]).find(([, l]) => l.plug === id)?.[0] ?? (/^peripheral/.test(id) ? 'per' : /^sata/.test(id) ? 'h05' : null); return this.build?.spec?.leads?.includes(h) ? h : null; }
  tapped(id) {
    const b = this.build; if (this.lesson && b.work) { const s = b.state; if (id === 'context_blocker') { this.act('clearVent'); return; } if (b.work === 'fit') { if (this.isPsu(id) && !s.inside) { this.act('insert'); return; } if (id === 'context_screws' && s.inside && s.screws < 4) { this.act('screw'); return; } }
      if (b.work === 'cables' && this.isPsu(id)) { const h = /^harness_/.test(id) ? id.slice(8) : { atx: 'h01', eps: 'h02' }[id.slice(0, 3)] ?? { pcie_01: 'h03', pcie_02: 'h04', sata_01: 'h05', sata_02: 'h05', sata_03: 'h05', peripheral_01: 'h05', sata_04: 'h06', sata_05: 'h06', peripheral_02: 'h06', peripheral_03: 'h06' }[id]; if (h) { this.trace(h); return; } }
      if (b.work === 'plug') { const l = this.leadOf(id ?? ''); if (l) { if (s.lead !== l) this.act('setLead', l); else if (!s.on[LEADS[l].harness]) this.act('plug'); return; } const t = this.targetAt(); if (t) { if (s.target !== t) this.act('setTarget', t); this.act('plug'); return; } if (id === 'context_sata_data' && !s.data) { this.act('setData', true); return; } } } this.select(id);
  }
  /** Nearest connector of the example to the tapped point. */
  targetAt() { const p = this.hitAt; if (!p) return null; let best = null, d = 34; for (const t of this.build.spec.targets) { const q = this.build.target(t), k = p.distanceTo(q.at.addScaledVector(q.dir, 14)); if (k < d) { d = k; best = t; } } return best; }
  // The supply and a plug can be dragged, each along the one direction it fits. The camera stays still meanwhile.
  #along(ray) { const b = this.build, k = this.grabbed, q = k === 'psu' ? { at: V(0, 0, -34), dir: V(-1, 0, 0) } : b.target(), o = ray.ray.origin, d = ray.ray.direction, w = q.at.clone().sub(o), e = q.dir.dot(d), n = 1 - e * e; return n < .02 ? null : (w.dot(d) * e - w.dot(q.dir)) / n; }
  grab(ray) { const b = this.build; if (this.onPick || !this.lesson || !b.work || this.section || b.moving) return false; const id = this.pick(ray), s = b.state, k = b.work === 'fit' ? !s.inside && this.isPsu(id) && 'psu' : b.work === 'plug' && s.inside && !s.on[b.lead.harness] && this.leadOf(id ?? '') === s.lead && this.cables.reaches(b.lead.harness, s.target, 30) && 'plug'; if (!k) return false; this.grabbed = k; this.grabX = this.#along(ray); if (this.grabX === null) return false; this.camera.controls.enabled = false; return true; }
  drag(ray) { const b = this.build; if (b.held !== this.grabbed) { b.hold(this.grabbed); this.emit('change'); } const x = this.#along(ray); if (x !== null) b.drag(this.grabX - x); }
  dropped(moved) { this.camera.controls.enabled = true; const b = this.build, k = this.grabbed; this.grabbed = null; if (!moved || !b?.held) return; if (b.reach) this.act(k === 'psu' ? 'insert' : 'plug'); else { b.held = null; b.settle(); b.note('missed', false); this.touch = true; this.emit('change'); } }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    if (name === 'layers') return this.openSection(); const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return;
    this.#leave(); this.#plain(); if (name) { this.lesson = name; this.traced = null; this.airflow = false; this.build.start(name, scenario); if (this.reduced) this.build.finish(); } this.explosion.to(0); this.explosion.scrub(0); this.touch = true; this.#show(); if (name && this.selected) this.select(null); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(name ? this.lessonView : this.homeView, 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** The supply alone, or fitted in the example case with its leads. */
  async setKit(k, { camera = true, dock = false } = {}) { const want = this.want = Symbol(); if (k === 'installed') await this.loadContext(); if (this.want !== want) return; const ex = this.lesson || k === 'installed' ? 0 : this.explosion.value; this.kit = k; this.pending = null; if (!dock) this.resume = false; this.#leave(); if (k === 'installed') { this.#plain(); if (dock && !this.reduced) { this.build.installed(true); this.sm.to('MECHANICAL_SIMULATION'); } } this.explosion.to(ex); this.explosion.scrub(ex); this.touch = true; this.#show(); if (camera) this.camera.goTo(ex > .3 ? this.exView : this.homeView); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; this.materials.strict = false; if (this.materials.cut) this.materials.setCut(false); }
  /** Leaves any lesson. The drawn fan stops and every lead goes back to its place. */
  #leave() { this.closeSection(); if (this.lesson) { this.materials.look = 'solid'; this.lesson = null; this.traced = null; this.camera.controls.enabled = true; if (this.registry.inContext(this.selected)) this.select(null); this.emit('build', null); } this.fans.reset(); this.airflow = false; if (this.build) { if (this.kit !== 'installed') this.build.stop(); else if (this.build.mode !== 'installed') this.build.installed(); } this.#show(); this.touch = true; }
  /** The example case is only for fitting and cables, so it leaves before the view separates. */
  #off() { if (this.kit === 'installed') { this.kit = 'product'; this.resume = true; } }
  #remember() { if (this.explosion.value === 0 && !this.before) this.before = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), view: this.lesson ? null : this.camera.current, sel: this.selected }; }
  /** The view may only separate when the drawn fan stands still and the example has left. Nothing is unscrewed: this is a picture. */
  explodeTo(t, { camera = true } = {}) {
    this.want = null; this.pending = null;
    if (t > 0 && this.explosion.value === 0) { this.#remember(); const busy = !this.fans.rest, eject = this.kit === 'installed' && this.build.mode === 'installed'; if (busy) { this.fans.stop(); if (this.reduced) this.fans.finish(); } this.airflow = false; this.flow.set(false); if (eject && !this.reduced) this.build.eject(); if ((busy || eject) && !this.reduced) { this.pending = t; this.paused = false; this.sm.to('MECHANICAL_SIMULATION'); this.emit('waiting', eject ? 'leads' : 'fan'); this.emit('change'); return; } }
    if (t > 0) this.#off(); this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadLayers().catch(console.error); this.materials.apply();
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); const dur = 2.6 / this.speed; if (camera && !this.materials.isolated) { if (t === 0 && this.before) { const b = this.before; if (b.view) this.camera.goTo(b.view, dur); else this.camera.tween(b.p, b.t, dur); } else this.camera.goTo(t > .3 ? this.exView : this.homeView, dur); } if (t === 0) this.before = null; this.emit('change');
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
  box(id) { id = this.registry.get(id)?.same_as ?? id; if (/^harness_/.test(id)) return this.cables.box(id); if (id === 'psu_root') { const b = new THREE.Box3(); for (const p of ['chassis', 'chassis_base']) b.union(this.box(p)); return b; } return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; this.camera.focus(this.box(id), .95, (/^(psu_root|chassis|intake|side_label|spec_label|harness_|fan_|edu_board|context_(?!screws|pads))/.test(id) ? 1.12 : 1.9) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context) this.context.group.visible = !on && this.build.board; this.flow.set(this.airOn); this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.relabel(); this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.touch = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.touch = true; this.emit('change'); }
  /** The case would hide what x-ray and the section are meant to show, so it leaves first. */
  #bare() { this.want = null; this.#off(); this.resume = false; this.#leave(); }
  look(l) { if (l !== 'solid') this.#bare(); this.materials.look = l; this.materials.apply(); this.touch = true; this.relabel(); this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on) this.#bare(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.touch = true; this.emit('change'); }
  /** Hides every part whose shape, count or place is not confirmed for this product. */
  setStrict(on) { if (on) this.#bare(); this.materials.strict = on; this.materials.apply(); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); this.build?.finish(); this.fans.finish(); } } }
  // ---- enlarged diagram -------------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadLayers(); if (this.want !== want || this.section) return; this.#leave(); if (this.materials.isolated) this.isolate(false);
    this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), sel: this.selected }; this.section = true; this.batches.group.visible = this.cables.group.visible = false; this.flow.set(false); if (this.context) this.context.group.visible = false; this.cap.place(true); this.cap.set(.2); this.cap.group.visible = true; this.cap.select(this.selected); this.frameSection(); this.relabel(); this.touch = true; this.emit('change');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.25 : 1, [0, .8, 1]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.group.visible = false; this.batches.group.visible = this.cables.group.visible = true; if (this.context) this.context.group.visible = this.build.board; this.camera.tween(this.saved.p, this.saved.t, 0); const back = this.saved.sel; this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(this.registry.inSection(back) ? null : back); this.relabel(); this.touch = true; this.emit('change'); }
  setSpread(s) { if (!this.section) return; this.cap.set(s); this.touch = true; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const b = this.build, L = this.lesson, narrow = (this.size?.[0] ?? 900) < 640; let ids = []; const T = t => 'at_' + t;
    if (this.section) ids = []; else if (this.insetOn) ids = ['inset'];
    else if (L === 'fit') ids = ['vent', ...(b.state.vent ? [] : ['context_blocker'])]; else if (L === 'cables') ids = narrow ? [PLUGS[this.traced]].filter(Boolean) : Object.values(PLUGS); else if (L && b.work === 'plug') { const s = b.state; ids = [s.target === 'gpu_8pin' && s.card !== 'example' ? null : T(s.target), ...(s.on[b.lead.harness] ? [] : ['lead']), ...(s.target === 'drive_power' ? ['data'] : [])].filter(Boolean); if (b.scenario === 'vent') ids = ['vent', 'context_blocker'].slice(0, s.vent ? 1 : 2); } else if (L === 'fan') ids = ['fan_rotor', 'intake_grille'];
    else if (this.kit === 'installed' && !this.materials.isolated && !/_macro$/.test(this.camera.current ?? '')) ids = [T('atx_pwr1'), T('cpu_pwr1'), T('gpu_8pin'), T('drive_power'), 'vent']; else if (this.names && !this.materials.isolated) ids = this.explosion.value > .6 ? BIG : this.materials.look !== 'solid' || this.materials.cut ? INNER : NAMED;
    const key = ids.join() + this.locale + (L ?? '') + (b?.state.lead ?? ''); if (key === this.labelKey) return; this.labelKey = key; const c2 = c => [c, c.clone()], mid = id => this.box(id).getCenter(V());
    const at = id => { if (id === 'inset') { const q = this.cap.box(); return c2(q.getCenter(V()).setY(q.min.y).setZ(q.max.z)); } if (id === 'vent') return c2(V(40, -47, -128)); if (id === 'lead') return c2(mid(b.lead.plug)); if (id === 'data') return c2(V(-54, -15, -337.9)); if (id.startsWith('at_')) { const q = b.target(id.slice(3)); return c2(q.at.addScaledVector(q.dir, 18)); } if (id === 'context_blocker') return c2(V(70, -53, -10)); if (id === 'intake_grille') return c2(V(-48, 43, -112).applyMatrix4(this.assembly.node('presentation_root').matrixWorld)); if (id === 'side_label_a') return c2(V(75, 6, -24).applyMatrix4(this.assembly.node('presentation_root').matrixWorld)); return c2(mid(id)); };
    this.labels.set(ids.map(id => ({ id, text: this.name(id), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.kit = 'product'; this.pending = null; this.resume = false; this.before = null; this.names = false; this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', strict: false, isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(0); this.fans.reset();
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
    this.hitAt = null; if (this.section) return this.cap.pick(ray)?.object.userData.component ?? null; const out = {}, r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null, out), hits = [this.context?.pick(ray), this.insetOn ? this.cap.pick(ray) : null, this.materials.cut ? null : this.cables.pick(ray), r ? { distance: out.distance, id: r.component } : null].filter(Boolean).sort((a, b) => a.distance - b.distance); let hit = hits[0];
    if (hit?.object?.userData.component === 'context_shroud' && hits[1]) { const again = this.context.meshes.filter(m => m.userData.component !== 'context_shroud' && this.context.shown(m)); const c = ray.intersectObjects(again, false)[0]; hit = [c, ...hits.slice(1)].filter(Boolean).sort((a, b) => a.distance - b.distance)[0]; }
    if (hit?.point && this.registry.inContext(hit.object?.userData.component)) this.hitAt = hit.point.clone(); return hit ? hit.id ?? hit.object.userData.component : null;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  anchor(id) { return this.anchors.worldPosition(id); }
  applyAll() {
    const t = this.explosion.value, a = this.assembly; this.explosion.apply(t); this.floating.apply(); a.offset('presentation_root', this.floating.dx, this.floating.lift, this.floating.dz); if (this.materials.stage(t)) this.materials.apply();
    if (this.build?.on || this.build?.leaving) this.build.apply(); else { const r = a.rest.get('psu_root'); r.o.position.copy(r.p); r.o.quaternion.copy(r.q); }
    if (!this.build?.on) { const k = Math.min(1, t / .25); if (k !== this.fanned) { this.fanned = k; this.cables.fan(k * k * k * (k * (6 * k - 15) + 10)); } } else this.fanned = null;
    a.rotate('fan_rotor__pivot', E.set(0, this.fans.angle(0), 0)); this.cables.write(); this.world.updateMatrixWorld(true); const root = a.node('presentation_root').matrixWorld; this.cables.place(root); this.flow.set(this.airOn); this.flow.place(root); this.#inset();
    this.batches.sync(); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  showCables() { this.cables.show(id => { const q = this.materials.state(id); if (this.traced && !this.materials.isolated) q.selected = id === 'harness_' + this.traced; else if (this.lesson && this.build?.work === 'plug') q.selected = false; return q; }, this.materials.cut ? [this.materials.plane] : null); this.dirty = true; }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  step(dt, real = dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; if (this.build?.on) moved = this.build.update(dt * rate) || moved; moved = this.cables.update(dt, rate) || moved; if (!this.reduced && this.fans.advance(real)) moved = true; if (!this.reduced && this.flow.step(dt * rate)) moved = true;
      this.floating.suppressed = this.section || !!this.lesson || !this.fans.rest || this.materials.cut || this.kit === 'installed' || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved;
      if (this.pending !== null && !this.build?.moving && this.fans.rest) { const t = this.pending; this.pending = null; this.#off(); this.kit = 'product'; this.#leave(); this.explodeTo(t); } else if (this.resume && this.explosion.value === 0 && !this.explosion.moving && this.pending === null && !this.lesson && !this.section && this.kit === 'product') { this.resume = false; this.setKit('installed', { dock: true }); }
    }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    const far = (this.explosion.value > .4) + (this.explosion.value > .6); if (far !== this.far) { this.far = far; this.relabel(); }   // names of inner parts go away with the inner view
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
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < -4, this.drop); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
export { RUNS };
