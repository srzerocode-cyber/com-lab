// Orchestrates the controllers. No DOM beyond the canvas and the label layer; the UI talks to this class only.
import * as THREE from 'three';
import { AssetLoader } from './AssetLoader.js';
import { ComponentRegistry } from './ComponentRegistry.js';
import { BatchScene } from './BatchScene.js';
import { AssemblyController } from './AssemblyController.js';
import { ExplosionController } from './ExplosionController.js';
import { FloatingMotionController } from './FloatingMotionController.js';
import { HeadsetMotionController } from './HeadsetMotionController.js';
import { WirelessController } from './WirelessController.js';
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
import { resolve } from './headset.js';

const FILES = { high: 'headset_web_high.glb', balanced: 'headset_web_balanced.glb', low: 'headset_web_low.glb' }, CLOSE = /_macro$|_lesson$/;
const LESSON = { fit: { cam: 'fit_lesson', labels: ['cup_l', 'cup_r'] }, plate: { cam: 'plate_lesson', labels: ['plate_l', 'plate_r'] }, lr: { cam: 'lr_lesson', labels: ['driver_l', 'driver_r'] }, mic: { cam: 'mic_lesson', labels: ['boom_mic', 'internal_mic', 'context_voice'], ctx: { voice: true } }, wireless: { cam: 'wireless_lesson', labels: [], ctx: { computer: true } }, battery: { cam: 'battery_lesson', labels: ['usb_charge'] } };
const AUDIO = () => ({ playback: true, channel_l: true, channel_r: true, capture_source: 'boom', mute: false, monitoring: false });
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
    Object.assign(this, { speed: 1, paused: false, selected: null, section: false, lesson: null, dirty: true, last: 0, rgb: true, charging: false, watt: { route: 'dongle' } }); this.audio = AUDIO();
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  /** How far the desk sits below its normal height: parts apart, longer sliders, or room for the charging lead. */
  get drop() { return this.explosion.drop + this.mech.lowest + (this.mech.rl.value || this.mech.rr.value ? 4 : 0) + (this.lesson === 'battery' && this.charging ? 62 : 0); }
  get macroOn() { return this.section; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'headset_layout']);
    this.registry = new ComponentRegistry(this.meta.components);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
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
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly); if (keep) { this.mech = keep.mech; this.mech.assembly = this.assembly; } else this.mech = new HeadsetMotionController(this.assembly, this.meta.headset_layout);
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    if (this.context) this.#wire(); this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.context) return; const m = await this.loader.model('context.glb'); if (this.context) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.#wire(); }
  #wire() { const on = this.io?.on, route = this.io?.route; this.io = new WirelessController(this.assembly, this.context, () => { this.refresh(); this.touch = true; this.emit('change'); }); if (on) { this.io.show(true); if (route === 'dongle') { this.io.plug('c'); this.io.snapTargets(); } else if (route === 'bluetooth') { this.io.pair(); this.io.snapTargets(); } else if (route) this.io.instant(true); } }
  async loadTransducer() { if (this.cap) return; const m = await this.loader.model('transducer.glb', p => this.emit('progress', p)); if (this.cap) return; this.cap = new Transducer(m, this.registry); this.scene.add(this.cap.group); this.touch = true; }
  // ---- teaching state ---------------------------------------------------------
  /** The audio lessons assume a working link; the wireless lesson shows the real one. */
  get route() { return this.lesson === 'wireless' ? this.io?.route ?? null : ['lr', 'mic'].includes(this.lesson) ? 'dongle' : null; }
  get signal() { return resolve({ ...this.audio, route: this.route, boom_attached: !this.mech.boomOff }); }
  /** Reduced motion jumps to the end state, still in legal order. */
  #do() { if (this.reduced) { this.mech.snapTargets(); this.io?.on && this.io.snapTargets(); } this.touch = true; this.refresh(); this.emit('change'); }
  setSlider(k, mm, both = false) { if (this.lesson !== 'fit') return; for (const j of both ? 'lr' : k) this.mech.setSlider(j, mm); this.#do(); }
  /** False when the left cup had to stop because the boom is still attached. */
  setSwivel(k, d, both = false) { if (this.lesson !== 'fit') return true; let ok = true; for (const j of both ? 'lr' : k) ok = this.mech.setSwivel(j, d) && ok; this.#do(); return ok; }
  /** Boom off first, then both cups to 90 degrees. */
  rotateFlat() { if (this.lesson !== 'fit') return; this.mech.setBoom(true); for (const k of 'lr') this.mech.setSwivel(k, 90); this.#do(); }
  resetFit() { if (this.lesson !== 'fit') return; for (const k of 'lr') { this.mech.setSlider(k, 0); this.mech.setSwivel(k, 0); } this.mech.setBoom(!!this.mech.userBoom); this.#do(); }
  setPlate(k, off) { if (this.lesson !== 'plate') return; for (const j of k) this.mech.setPlate(j, off); this.#do(); }
  setRgb(on) { this.rgb = on; this.#do(); }
  setChannel(c) { if (this.lesson !== 'lr') return; Object.assign(this.audio, { playback: c !== 'off', channel_l: c === 'l' || c === 'both', channel_r: c === 'r' || c === 'both' }); this.#do(); }
  get channel() { const a = this.audio; return !a.playback ? 'off' : a.channel_l && a.channel_r ? 'both' : a.channel_l ? 'l' : 'r'; }
  setVolume(v) { this.mech.volume.target = Math.min(1, Math.max(0, v)); this.#do(); }
  setSource(s) { if (this.lesson !== 'mic') return; this.audio.capture_source = s; if (s === 'boom') this.setBoom(false); else this.#do(); }
  /** Taking the boom off always leaves the built-in microphone as the source. Mute is kept. */
  setBoom(off) { this.mech.setBoom(off); this.mech.userBoom = off ? 1 : 0; this.audio.capture_source = off ? 'internal' : 'boom'; this.#do(); }
  toggleMute() { if (this.lesson !== 'mic') return false; this.audio.mute = !this.audio.mute; if (!this.reduced) this.mech.pressMute(); this.#do(); return true; }
  setMonitoring(on) { if (this.lesson !== 'mic') return; this.audio.monitoring = on; this.#do(); }
  setPattern(on) { this.materials.pattern = on; this.#do(); }
  connect(kind) { if (this.lesson !== 'wireless') return; const io = this.io; this.context.setMode({ computer: kind !== 'bluetooth', phone: kind === 'bluetooth' }); if (kind === 'bluetooth') io.pair(); else if (kind === 'off') { io.unplug(); } else if (kind === 'instant' || kind === 'noinstant') io.instant(kind === 'instant'); else io.plug(kind); this.mech.route.target = kind === 'bluetooth' ? 1 : 0; this.#do(); this.relabel(); }
  setCharging(on) { if (this.lesson !== 'battery') return; this.charging = on; this.#do(); }
  setWatt(route) { this.watt.route = route; this.#do(); }
  refresh() {
    const s = this.signal, L = this.lesson, m = this.materials; m.lesson = L; m.see = L === 'lr'; m.axes = { l: s.left, r: s.right }; m.pickup = s.source === 'boom' ? 'boom' : 'builtin'; m.boomGone = this.mech.boomGone; m.boards = this.explosion.boards > .01;
    m.setLights({ rgb: this.rgb, led: s.boom_led, linked: L === 'wireless' ? s.linked : true }); m.apply(); this.relabel(); this.dirty = true;
  }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true } = {}) {
    if (name === 'driver') return this.openSection();
    const want = this.want = Symbol(); if (['mic', 'wireless'].includes(name)) await this.loadContext(); if (this.want !== want) return;
    this.closeSection(); if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; if (this.materials.cut) this.materials.setCut(false); this.#clear(); this.lesson = this.materials.lesson = name; const L = LESSON[name];
    this.mech.park(); this.context?.setMode(L?.ctx); if (name === 'wireless') { this.io.clear(); this.io.show(true); } if (name === 'lr') this.audio.capture_source = 'internal'; if (name === 'mic') this.audio.capture_source = this.mech.userBoom ? 'internal' : 'boom';
    if (this.selected && (this.registry.inContext(this.selected) || this.registry.isOverlay(this.selected)) && !['lr', 'mic', 'wireless'].includes(name)) this.select(null);
    this.explosion.to(0); if (this.reduced) this.mech.snapTargets(); this.refresh(); this.sm.to(this.explosion.moving ? 'REASSEMBLING' : 'MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(L?.cam ?? 'hero', 1.4 / this.speed); this.touch = true; this.relabel(); this.emit('change');
  }
  #clear() { this.fx.hide(); this.audio = AUDIO(); this.rgb = true; this.charging = false; this.materials.pattern = true; this.mech.volume.target = .5; this.mech.route.target = 0; if (this.io?.on) { this.io.clear(); this.io.show(false); for (const n of ['wireless_dongle', 'usb_adapter']) { this.assembly.offset(n + '__pivot', 0, 0, 0); this.assembly.rotate(n + '__pivot', new THREE.Euler()); } } this.context?.setMode(); }
  explodeTo(t, { camera = true } = {}) {
    this.#leave(t > 0); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); if (t > .8) this.loadTransducer().catch(console.error);
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); if (camera && !this.materials.isolated) this.camera.goTo(t > .3 ? 'exploded' : 'hero', 2.4 / this.speed); this.emit('change');
  }
  /** Leaves any lesson. The boom goes back on before parts separate and returns to the learner's choice afterwards. */
  #leave(apart = false) { this.want = null; this.closeSection(); if (this.lesson) { this.lesson = this.materials.lesson = null; this.#clear(); if (this.registry.isOverlay(this.selected) || this.registry.inContext(this.selected)) this.select(null); } this.mech.park(apart || this.explosion.value > 0 ? 0 : this.mech.userBoom); if (this.reduced) this.mech.snapTargets(); this.refresh(); this.touch = true; }
  scrub(t) { this.#leave(t > 0); this.mech.snapTargets(); this.explosion.scrub(t); if (t > .8) this.loadTransducer().catch(console.error); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.#leave(true); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return this.mech.moving || !!this.io?.moving; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  /** A tap on the model also works the plates and the mute key while their lesson is open. */
  tapped(id) { if (this.lesson === 'mic' && id === 'mic_control') this.toggleMute(); if (this.lesson === 'plate') { const k = /^(?:plate|rgb_panel)_([lr])$/.exec(id ?? '')?.[1]; if (k) this.setPlate(k, !this.mech.plateOff[k]); } this.select(id); }
  select(id) {
    if (this.autoClear && id !== this.selected) { this.autoClear = false; if (this.materials.look === 'transparent') this.materials.look = 'solid'; }
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    this.cap?.select(id); this.context?.select(id); const r = id && this.batches.records.find(r => this.materials.belongs(r, id, this.registry)); this.floating.select(r ? r.path.map(n => n.endsWith('__float') ? n.slice(0, -7) : null).find(n => this.floating.parts.some(p => p.component_id === n)) ?? null : null);
    this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  box(id) { return this.registry.inSection(id) ? this.cap.box(id) : this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry)); }
  focus(id = this.selected, from = null, wide = 1) { if (!id || this.section) return; if (INNER.test(id) && this.materials.look === 'solid' && this.explosion.value < .35 && !this.lesson && !this.materials.isolated) { this.autoClear = true; this.look('transparent'); } this.camera.focus(this.box(id), .95, (['headset_root', 'headband'].includes(id) ? 1.15 : 1.5) * wide, from); }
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
  frameSection() { this.camera.focus(this.cap.box(), 0, this.camera.camera.aspect < 1.1 ? 1.1 : .86, [.55, .62, .86]); }
  closeSection() { if (!this.section) return; this.section = false; this.cap.playing = false; this.cap.setPhase(0); this.cap.group.visible = false; this.batches.group.visible = true; this.camera.tween(this.saved.p, this.saved.t, 0); this.saved = null; if (this.selected && this.registry.inSection(this.selected)) this.select(null); this.relabel(); this.touch = true; this.emit('change'); }
  setPhase(p) { if (!this.section) return; this.cap.playing = false; this.cap.setPhase(p); this.touch = true; this.emit('cycle'); this.emit('change'); }
  playCycle(on) { if (!this.section) return; this.cap.playing = on; this.emit('change'); }
  relabel() {
    if (!this.batches) return; const s = this.signal, L = this.lesson; let ids = this.section ? ['edu_diaphragm', 'edu_surround', 'edu_coil', 'edu_magnet', 'edu_pole_piece'] : this.insetOn ? ['inset', 'edu_electronics'] : LESSON[L]?.labels ?? [];
    if (L === 'mic') ids = ids.filter(id => id === 'context_voice' || (id === 'boom_mic' ? s.source === 'boom' : s.source === 'internal')); if (L === 'wireless') ids = [...(this.context?.model.byName.get('context_phone').visible ? ['context_phone'] : ['wireless_dongle', ...(this.io.want === 'adapter' ? ['usb_adapter'] : [])]), ...(s.linked ? ['edu_radio'] : [])];
    const key = ids.join() + this.locale; if (key === this.labelKey) return; this.labelKey = key;
    const at = id => { if (id === 'inset') return ends(this.cap.box()); if (this.section) { const n = this.cap.model.byName.get({ edu_diaphragm: 'anchor_edu_diaphragm', edu_coil: 'anchor_edu_coil', edu_magnet: 'anchor_edu_magnet' }[id]); if (n) { const p = n.getWorldPosition(V()); return [p, p.clone()]; } } if (id === 'boom_mic') { const p = this.anchor('anchor_boom_mic'); return [p, p.clone()]; } if (id === 'internal_mic') { const p = this.anchor('anchor_internal_mic'); return [p, p.clone()]; } return ends(this.box(id)); };
    this.labels.set(ids.map(id => ({ id, text: this.name(id), at: () => at(id) }))); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.mech.userBoom = 0; this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; this.autoClear = false; this.materials.apply(); if (this.materials.cut) this.materials.setCut(false); this.materials.setCutAt(0);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.lighting.set('clean_engineering'); this.context?.select(null); this.cap?.select(null);
    this.explosion.to(0); this.touch = true; this.sm.to('RESETTING'); this.camera.goTo('hero'); this.dirty = true; this.emit('select', null); this.emit('change');
  }
  finishReset() { this.mech.snapTargets(); this.explosion.scrub(0); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d);
    const steps = [() => (go('plate_macro', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.8)), () => (go('three_quarter', 1.8), wait(2)), () => (this.explodeTo(1), wait(5.4)), () => (this.explodeTo(0), wait(5.2))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  pick(ray) {
    if (this.section) return this.cap.pick(ray)?.object.userData.component ?? null; const hits = [this.context?.pick(ray), this.insetOn ? this.cap.pick(ray) : null].filter(Boolean).sort((a, b) => a.distance - b.distance), hit = hits[0], r = this.batches.pick(ray, this.materials.cut ? this.materials.plane : null); if (!hit) return r?.component ?? null; if (!r) return hit.object.userData.component;
    const d = ray.ray.intersectBox(this.batches.bounds(q => q === r, new THREE.Box3()), V()); return d && d.distanceTo(ray.ray.origin) < hit.distance ? r.component : hit.object.userData.component;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  local(node, x, y, z) { return V(x, y, z).applyMatrix4(this.model.byName.get(node).matrixWorld); }
  anchor(id) { return this.anchors.worldPosition(id); }
  applyAll() {
    this.explosion.apply(); this.floating.apply(); this.assembly.offset('presentation_root', 0, this.floating.lift, 0); this.mech.apply(); this.#boards(); if (this.io?.on) this.io.apply(); this.world.updateMatrixWorld(); this.#lessonPose(); this.#inset(); if (this.mech.boomGone !== this.materials.boomGone) { this.materials.boomGone = this.mech.boomGone; this.materials.apply(); }
    this.batches.sync(); this.guides.update(!this.section && !this.materials.isolated, this.explosion.value); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  /** The electronics drawing grows inside the arch once the cups are clear of it. */
  #boards() { const k = this.explosion.boards, on = k > .01, s = on ? k : 1; for (const n of ['edu_electronics', 'edu_battery', 'edu_dongle_board']) this.model.byName.get(n).scale.setScalar(s); if (on !== this.materials.boards) { this.materials.boards = on; this.materials.apply(); } }
  #inset() { if (!this.cap || this.section) return; const k = this.explosion.inset, on = k > .01 && !this.materials.isolated; this.cap.group.visible = on; if (on) this.cap.place(false, k); const l = on && k > .9; if (l !== !!this.insetOn) { this.insetOn = l; this.relabel(); } }
  #lessonPose() {
    const L = this.lesson, io = this.io, fx = this.fx, s = this.signal;
    if (L === 'wireless' && io?.on) {
      const phone = this.context.model.byName.get('context_phone').visible, head = this.anchor('anchor_headset_radio'), key = [io.route, io.msg, phone, Math.round(io.progress * 11), io.moving].join(); if (key !== this.linkKey) {
        this.linkKey = key; const from = phone ? this.context.box('context_phone').getCenter(V()) : io.route === 'instant' ? this.context.box('context_computer').getCenter(V()).setY(60) : this.anchor('anchor_dongle');
        if (io.route) fx.dashes('link', from, head, { lift: 70 }); else if (io.pairing > 0) fx.dashes('link', from, head, { lift: 70, mat: 'orange', upto: Math.max(.1, io.progress) }); else fx.clear('link'); }
    } else if (this.linkKey) { this.linkKey = null; fx.clear('link'); }
    const v = L === 'mic' ? s.source : null; if (v !== this.voiceKey) { this.voiceKey = v; if (!v) fx.clear('voice'); } if (v) fx.dashes('voice', this.context.voiceNode.getWorldPosition(V()), this.anchor(v === 'boom' ? 'anchor_boom_mic' : 'anchor_internal_mic'), { lift: 6, n: v === 'boom' ? 5 : 9, r: 1.1, mat: s.voice_out ? 'teal' : 'orange' });
    const c = L === 'battery' && this.charging; if (c !== !!this.leadKey) { this.leadKey = c; if (!c) fx.lead(null); else { const n = this.model.byName.get('usb_charge__pivot'), q = n.getWorldQuaternion(new THREE.Quaternion()), o = this.anchor('anchor_usb_charge'); fx.lead(o, V(0, 1, 0).applyQuaternion(q), V(1, 0, 0).applyQuaternion(q), -114); } }
  }
  step(dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {   // sliders, cups, plates and boom go home before parts separate
      if (this.mech.home || this.explosion.value > 0) moved = this.explosion.update(dt, rate) || moved; moved = this.mech.update(dt * rate) || moved;
      const L = this.lesson; this.floating.suppressed = this.section || !!L || this.mech.moving || this.materials.cut || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved;
      if (this.io?.on) moved = this.io.update(dt * rate) || moved; if (this.explosion.value === 0 && this.explosion.target === 0 && !L && this.mech.boom.target !== this.mech.userBoom) { this.mech.boom.target = this.mech.userBoom; if (this.reduced) this.mech.boom.snap(this.mech.userBoom); moved = true; } if (this.section && this.cap.update(dt * rate)) { this.emit('cycle'); this.dirty = true; this.renderer.shadowMap.needsUpdate = true; }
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
    if (cam || this.dirty) { this.lighting.update(this.explosion.value, !!this.materials.isolated || this.section || this.materials.cut || this.camera.camera.position.y < -50, this.drop); this.draw(); this.dirty = false; this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
