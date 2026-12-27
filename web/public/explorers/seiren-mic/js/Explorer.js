// Orchestrates the controllers. No DOM beyond the canvas and the label layer; the UI talks to this class only.
import * as THREE from 'three';
import { AssetLoader } from './AssetLoader.js';
import { ComponentRegistry } from './ComponentRegistry.js';
import { BatchScene } from './BatchScene.js';
import { AssemblyController } from './AssemblyController.js';
import { ExplosionController } from './ExplosionController.js';
import { FloatingMotionController } from './FloatingMotionController.js';
import { MicMotionController } from './MicMotionController.js';
import { ConnectionController } from './ConnectionController.js';
import { CameraController } from './CameraController.js';
import { SelectionController } from './SelectionController.js';
import { MaterialOverrideController, INNER } from './MaterialOverrideController.js';
import { LightingController } from './LightingController.js';
import { SignalAnchorRegistry } from './SignalAnchorRegistry.js';
import { AnimationStateMachine } from './AnimationStateMachine.js';
import { PerformanceManager } from './PerformanceManager.js';
import { SectionCaps } from './SectionCaps.js';
import { Transducer, ContextScene } from './SideModels.js';
import { LessonEffects } from './LessonEffects.js';
import { GuideLines } from './GuideLines.js';
import { LabelLayer, ends } from './LabelLayer.js';
import { VOICE, meter, ringState } from './acoustics.js';

const FILES = { high: 'mic_web_high.glb', balanced: 'mic_web_balanced.glb', low: 'mic_web_low.glb' }, CLOSE = /_macro$|^dial_|^end_plate/, INLET = 127.45, REAR_MIN = 20;
const LESSON = { place: { cam: 'place_lesson', tilt: 60, labels: ['context_voice', 'edu_cardioid'] }, gain: { cam: 'dial_lesson', tilt: 30, labels: ['gain_dial', 'chroma_ring'], usb: 1 }, mute: { cam: 'dial_lesson', tilt: 30, labels: ['mute_control', 'chroma_ring'], usb: 1 }, filter: { cam: 'filter_lesson', tilt: 0, labels: ['pop_filter', 'shock_absorber'] }, connect: { cam: 'connect_lesson', tilt: 50, labels: ['usb_c', 'xlr_out', 'headphones_out'] } };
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
    this.materials = new MaterialOverrideController(); this.caps = new SectionCaps(this.materials.plane); this.labels = new LabelLayer(document.querySelector('#labels')); this.fx = new LessonEffects(this.scene);
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, dirty: true, last: 0, routeOn: false, act: null }); this.audio = { angle: 0, cm: 10, voice: 'normal', muted: false };
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get macroOn() { return this.section; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths']);
    this.registry = new ComponentRegistry(this.meta.components);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera')); this.#wheelDrag();
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.lockPick ? null : this.pick(r), onSelect: id => !this.lockPick && (this.onPick ? this.onPick(id) : this.tapped(id)), onHover: (id, e) => this.emit('hover', { id, e }) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t, mech: this.mech };
    const model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group, this.guides.lines); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); this.scene.updateMatrixWorld(true);
    this.batches = new BatchScene(model, this.registry); this.scene.add(this.batches.group); this.batches.group.visible = !this.section;
    this.assembly = new AssemblyController(model); const reduced = this.reduced; this.batches.sync(true); this.guides = new GuideLines(this.assembly); this.scene.add(this.guides.lines);
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (keep) { this.mech = keep.mech; this.mech.assembly = this.assembly; } else this.mech = new MicMotionController(this.assembly);
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.context) return; const m = await this.loader.model('context.glb'); if (this.context) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.io = new ConnectionController(this.context, this.meta.exploded_view.components, () => { this.refresh(); this.emit('change'); }); }
  async loadTransducer() { if (this.cap) return; const m = await this.loader.model('transducer.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Transducer(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  // ---- audio teaching state ---------------------------------------------------
  get powered() { return this.io?.on ? this.io.route === 'usb' : false; }
  get meter() { const a = this.audio, p = this.lesson === 'place'; return meter({ angle: p ? a.angle : 0, cm: p ? a.cm : 10, gain: this.mech.gain.target, muted: a.muted && !p, voice: VOICE[a.voice] }); }
  get ring() { return ringState({ powered: this.powered, muted: this.audio.muted, zone: this.lesson === 'connect' ? 'target' : this.meter.zone }); }
  setGain(g) { this.mech.gain.target = Math.min(1, Math.max(0, g)); if (this.reduced) this.mech.gain.snap(this.mech.gain.target); this.refresh(); this.emit('change'); }
  setVoice(v) { this.audio.voice = v; this.refresh(); this.emit('change'); }
  /** USB lesson only. The stored gain is never touched, so unmuting returns to it. */
  toggleMute() { if (!this.powered) return false; this.audio.muted = !this.audio.muted; if (!this.reduced) this.mech.pressMute(); this.refresh(); this.emit('change'); return true; }
  /** Angle and distance belong to the microphone frame, so orbiting the camera or tilting never changes them. */
  setSource({ angle = this.audio.angle, cm = this.audio.cm }) { const lim = angle > 100 ? REAR_MIN : 5; this.audio.raised = cm < lim; Object.assign(this.audio, { angle, cm: Math.max(lim, Math.min(40, cm)) }); this.touch = true; this.refresh(); this.#keepInView(); this.emit('change'); }
  #keepInView() { if (this.lesson !== 'place') return; const p = this.sourcePoint().project(this.camera.camera); if (Math.abs(p.x) > .86 || p.y > .7 || p.y < -.95) this.camera.goTo('place_wide', .9); }
  setTilt(d) { this.mech.setTilt(d); if (!this.lesson) this.mech.userTilt = d; if (this.reduced) this.mech.tilt.snap(this.mech.tilt.target); this.touch = true; this.emit('change'); }
  setPattern(on) { this.materials.pattern = on; this.materials.apply(); this.relabel(); this.emit('change'); }
  setFilter(off) { if (this.lesson !== 'filter') return; this.mech.setFilter(off); if (this.reduced) this.mech.snapTargets(); this.act = null; this.#see(); this.touch = true; this.emit('change'); }
  burst() { if (this.lesson !== 'filter') return; this.act = 'burst'; this.mech.tap = -1; if (!this.reduced) this.fx.startBurst(); this.#see(); this.emit('change'); }
  deskTap() { if (this.lesson !== 'filter') return; this.act = 'tap'; this.fx.burst = -1; this.fx.puffs.visible = false; if (!this.reduced) this.mech.startTap(); this.#see(); this.emit('change'); }
  #see() { this.materials.see = this.lesson !== 'filter' ? (this.lesson === 'connect' && this.routeOn ? 'body' : null) : this.act === 'tap' ? 'body' : this.act === 'burst' && this.mech.filterOff ? 'grille' : null; this.materials.apply(); this.dirty = true; }
  hold(k) { if (this.lesson !== 'connect') return; this.io.hold(k); if (this.reduced) this.io.snapTargets(); this.touch = true; this.emit('change'); }
  tryPort(k) { if (this.lesson !== 'connect') return null; const r = this.io.tryPort(k); if (this.reduced) this.io.snapTargets(); this.touch = true; this.emit('change'); return r; }
  unplugAll() { this.io?.clear(); this.audio.muted = false; if (this.reduced) this.io?.snapTargets(); this.touch = true; this.refresh(); this.emit('change'); }
  setRoute(on) { this.routeOn = on && this.lesson === 'connect'; this.#see(); this.touch = true; this.emit('change'); }
  refresh() { this.materials.setRing(this.ring); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true } = {}) {
    if (name === 'capsule') return this.openSection();
    const want = this.want = Symbol(); if (name && name !== 'filter') await this.loadContext(); if (this.want !== want) return;
    this.closeSection(); if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; if (this.materials.cut) this.materials.setCut(false); this.#clear(); this.lesson = this.materials.lesson = name; const L = LESSON[name];
    this.mech.park(); if (L) { this.mech.setTilt(L.tilt); this.context && (this.context.group.visible = name !== 'filter'); this.context?.setMode(name === 'place'); if (L.usb || name === 'connect') { this.io.show(true); if (L.usb) this.io.plugUsb(); else { this.io.clear(); this.io.snapTargets(); this.io.held = 'usb'; } } }
    if (this.selected && (this.registry.inContext(this.selected) || this.registry.isOverlay(this.selected)) && !['place', 'connect'].includes(name)) this.select(null);
    this.explosion.to(0); if (this.reduced) this.mech.snapTargets(); this.#see(); this.refresh(); this.sm.to(this.explosion.moving ? 'REASSEMBLING' : 'MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(L?.cam ?? 'hero', 1.4 / this.speed); this.touch = true; this.relabel(); this.emit('change');
  }
  #clear() { this.fx.hide(); this.act = null; this.routeOn = false; this.materials.see = null; Object.assign(this.audio, { angle: 0, cm: 10, voice: 'normal', muted: false, raised: false }); this.mech.gain.target = .5; if (this.io) { this.io.clear(); this.io.snapTargets(); this.io.held = null; this.io.show(false); } if (this.context) this.context.group.visible = false; this.materials.setRing('off'); }
  explodeTo(t, { camera = true } = {}) {
    this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadTransducer().catch(console.error);
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) this.camera.goTo(t > .3 ? 'exploded' : 'hero', 2.4 / this.speed); this.emit('change');
  }
  #leave() { this.want = null; this.closeSection(); if (this.lesson) { this.lesson = this.materials.lesson = null; this.#clear(); if (this.registry.isOverlay(this.selected) || this.registry.inContext(this.selected)) this.select(null); this.materials.apply(); this.relabel(); } this.mech.park(); if (this.reduced) this.mech.snapTargets(); this.touch = true; }
  scrub(t) { this.#leave(); this.mech.filter.snap(0); this.explosion.scrub(t); if (t > .8) this.loadTransducer().catch(console.error); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return this.mech.moving || !!this.io?.moving || this.fx.burst >= 0; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  /** A tap on the model also works the mute control and the ports while their lesson is open. */
  tapped(id) { if (this.lesson === 'mute' && id === 'mute_control') this.toggleMute(); const p = this.lesson === 'connect' && { usb_c: 'usb', xlr_out: 'xlr', headphones_out: 'hp' }[id]; if (p) { this.tryPort(p); return; } this.select(id); }
  select(id) {
    if (this.autoClear && id !== this.selected) { this.autoClear = false; if (this.materials.look === 'transparent') this.materials.look = 'solid'; }
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cap?.select(id); this.context?.select(id); const r = id && this.batches.records.find(r => this.materials.belongs(r, id, this.registry)); this.floating.select(r ? r.path.map(n => n.endsWith('__float') ? n.slice(0, -7) : null).find(n => this.floating.parts.some(p => p.component_id === n)) ?? null : null);
    this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; if (INNER.test(id) && this.materials.look === 'solid' && this.explosion.value < .35 && !this.lesson && !this.materials.isolated) { this.autoClear = true; this.look('transparent'); } this.camera.focus(this.box(id), .95, (['mic_root', 'stand_base'].includes(id) ? 1.15 : 1.5) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable || this.section)) return false; if (on && this.lesson) this.#leave();
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.dirty = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.dirty = true; this.emit('change'); }
  look(l) { if (l !== 'solid' && this.lesson) this.#leave(); this.materials.look = l; this.materials.apply(); this.touch = true; this.emit('change'); }
  cut(on, at = this.materials.cutAt) { if (on && this.lesson) this.#leave(); this.materials.setCutAt(at); if (on !== this.materials.cut) this.materials.setCut(on); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.floating.idle.snap(0); if (this.cap) this.cap.playing = false; } } }
  // ---- enlarged moving-coil model ---------------------------------------------
  async openSection() {
    const want = this.want = Symbol(); await this.loadTransducer(); if (this.want !== want) return;
    if (this.lesson) this.#leave(); if (this.materials.isolated) this.isolate(false); if (this.section) return; this.saved = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() }; this.section = true; this.batches.group.visible = false; this.cap.place(true); this.cap.setPhase(0); this.cap.playing = !this.reduced; this.cap.group.visible = true;
    this.cap.select(this.selected); this.frameSection(); this.relabel(); this.touch = true; this.emit('change'); this.emit('cycle');
  }
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.15 : .9, [.62, .62, .78]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.playing = false; this.cap.setPhase(0); this.cap.group.visible = false; this.batches.group.visible = true; this.camera.tween(this.saved.p, this.saved.t, 0); this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(null); this.relabel(); this.touch = true; this.emit('change'); }
  setPhase(p) { if (!this.section) return; this.cap.playing = false; this.cap.setPhase(p); this.touch = true; this.emit('cycle'); this.emit('change'); }
  playCycle(on) { if (!this.section) return; this.cap.playing = on; this.emit('change'); }
  relabel() {
    const ids = this.section ? ['edu_diaphragm', 'edu_surround', 'edu_coil', 'edu_magnet', 'edu_pole_piece'] : this.insetOn ? ['inset'] : (LESSON[this.lesson]?.labels ?? []).filter(id => id !== 'edu_cardioid' || this.materials.pattern);
    const at = id => { if (id === 'inset') return ends(this.cap.box()); if (this.section) { const n = this.cap.model.byName.get({ edu_diaphragm: 'anchor_edu_diaphragm', edu_coil: 'anchor_edu_coil', edu_magnet: 'anchor_edu_magnet' }[id]); if (n) { const p = n.getWorldPosition(V()); return [p, p.clone()]; } } if (id === 'context_voice') { const p = this.context.voiceNode.getWorldPosition(V()); return [p.clone(), p]; } if (id === 'gain_dial') { const p = this.model.byName.get('gain_dial__pivot').getWorldPosition(V()); return [p.clone(), p]; } return ends(this.box(id)); };
    this.labels.set(ids.map(id => ({ id, text: this.name(id), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.mech.userTilt = 0; this.#leave(); this.mech.gain.target = .5; this.paused = false; Object.assign(this.materials, { look: 'solid', isolated: null, selected: null, pattern: true }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.autoClear = false; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(0);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.lighting.set('clean_engineering'); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.mech.snapTargets(); this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('logo_macro', 0), wait(1.2)), () => (go('three_quarter', 2.4), this.setTilt(30), wait(2.8)), () => (go('hero', 1.8), wait(2)), () => (this.explodeTo(1), wait(6.4)), () => (this.explodeTo(0), wait(5.4)), () => (this.setTilt(0), wait(1.2))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) {
    if (this.section) return this.cap.pick(ray)?.object.userData.component ?? null; const hits = [this.context?.pick(ray), this.insetOn ? this.cap.pick(ray) : null].filter(Boolean).sort((a, b) => a.distance - b.distance), hit = hits[0], r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null); if (!hit) return r?.component ?? null; if (!r) return hit.object.userData.component;
    const d = ray.ray.intersectBox(this.batches.bounds(q => q === r, new THREE.Box3()), V()); return d && d.distanceTo(ray.ray.origin) < hit.distance ? r.component : hit.object.userData.component;
  }
  /** Dragging the real wheel changes the gain while its lesson is open. Runs before the orbit control sees the pointer. */
  #wheelDrag() {
    const c = this.canvas, ray = new THREE.Raycaster(); let d = null; const end = () => { if (d) { d = null; this.camera.controls.enabled = true; } };
    c.addEventListener('pointerdown', e => { if (!['gain', 'mute'].includes(this.lesson) || !e.isPrimary) return; const r = c.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera.camera); if (this.pick(ray) !== 'gain_dial') return; d = { x: e.clientX, g: this.mech.gain.target }; this.camera.controls.enabled = false; c.setPointerCapture(e.pointerId); }, true);
    c.addEventListener('pointermove', e => { if (d) this.setGain(d.g + (e.clientX - d.x) / 260); }); c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  local(node, x, y, z) { return V(x, y, z).applyMatrix4(this.model.byName.get(node).matrixWorld); }
  anchor(id) { return this.anchors.worldPosition(id); }
  sourcePoint() { const a = this.audio.angle * Math.PI / 180, d = this.audio.cm * 10; return this.local('mount_pivot__pivot', 0, INLET + d * Math.cos(a), d * Math.sin(a)); }
  applyAll() {
    this.explosion.apply(); this.floating.apply(); this.assembly.offset('presentation_root', 0, this.floating.lift, 0); this.mech.apply(this.explosion.level); this.world.updateMatrixWorld(); this.#lessonPose(); this.#inset();
    this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated, this.explosion.value); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  #lessonPose() {
    const L = this.lesson; if (L === 'place') { const s = this.sourcePoint(); this.context.setVoice(s); this.fx.setLink(s, this.local('mount_pivot__pivot', 0, INLET, 0)); }
    if (this.io?.on) this.io.apply(this.model.byName.get('rear_plate__pivot'));
    if (L === 'filter') { this.fx.drawBurst(this.model.byName.get('mount_pivot__pivot'), INLET, !this.mech.filterOff); this.fx.drawTap([V(70, 9, 40), V(20, 9, 0), V(0, 30, 0), this.local('mount_arm__pivot', -18, -66, 0), this.local('mount_arm__pivot', -35, -40, 0), this.local('mount_arm__pivot', -35, 0, 0), this.local('mount_pivot__pivot', -20, 16, 0), this.anchor('anchor_isolator').lerp(this.local('shock_absorber__pivot', 0, 62, 0), .4), this.anchor('anchor_diaphragm')], this.act === 'tap' ? this.reduced ? 1 : this.mech.wave ?? 1 : null); }
    const key = L === 'connect' && this.routeOn ? [this.io.route, this.io.hp, this.io.moving].join() : ''; if (key || this.routeKey) { this.routeKey = key; this.fx.setRoute(key && this.showRoute !== false ? this.#route() : []); }
  }
  /** Static highlight only. Points are live anchors, joined by function. */
  #route() {
    const A = (...n) => n.map(k => this.anchor('anchor_' + k)), io = this.io, out = []; if (io.moving) return out;
    if (io.route === 'usb') out.push({ pts: A('capsule_signal', 'input_stage', 'adc', 'dsp', 'usb_audio', 'usb_port') }, { pts: io.plugs.usb.path, r: 2.6 }); if (io.route === 'xlr') out.push({ pts: A('capsule_signal', 'xlr_out') }, { pts: io.plugs.xlr.path, r: 3.7 }); if (io.hp) out.push({ pts: A('dsp', 'monitor', 'headphone_jack') }, { pts: io.plugs.hp.path, r: 2 }); return out;
  }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {   // the filter must be back on before parts separate
      if (this.mech.filter.value < .01 || this.explosion.target < this.explosion.value) moved = this.explosion.update(dt, rate) || moved; moved = this.mech.update(dt * rate) || moved;
      const L = this.lesson; this.floating.suppressed = this.section || !!L || this.mech.moving || this.materials.cut || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved;
      if (this.io?.on) moved = this.io.update(dt * rate) || moved; if (L === 'filter') moved = this.fx.update(dt * rate) || moved; if (this.section && this.cap.update(dt * rate)) { this.emit('cycle'); this.dirty = true; this.renderer.shadowMap.needsUpdate = true; }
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
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < 2); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
