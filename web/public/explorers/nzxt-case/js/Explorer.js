// Orchestrates the controllers. No DOM beyond the canvas and the label layer; the UI talks to this class only.
import * as THREE from 'three';
import { AssetLoader } from './AssetLoader.js';
import { ComponentRegistry } from './ComponentRegistry.js';
import { BatchScene, GLOW } from './BatchScene.js';
import { AssemblyController } from './AssemblyController.js';
import { ExplosionController } from './ExplosionController.js';
import { FloatingMotionController } from './FloatingMotionController.js';
import { BuildController, WAY } from './BuildController.js';
import { CameraController } from './CameraController.js';
import { SelectionController } from './SelectionController.js';
import { MaterialOverrideController } from './MaterialOverrideController.js';
import { LightingController } from './LightingController.js';
import { SignalAnchorRegistry } from './SignalAnchorRegistry.js';
import { AnimationStateMachine } from './AnimationStateMachine.js';
import { PerformanceManager } from './PerformanceManager.js';
import { ContextScene } from './SideModels.js';
import { LabelLayer } from './LabelLayer.js';
import { FlowPreview } from './FlowPreview.js';
import { Panels } from './Panels.js';
import { Dimensions } from './Dimensions.js';
import { Fans, ROTORS } from './fans.js';
import { drawPlugs, drawPosts, drawRoom, drawStack } from './diagrams.js';
import { CASE, FITS, LESSONS, LIGHTS, UNITS, bare, unitState } from './case.js';

const FILES = { high: 'case_web_high.glb', balanced: 'case_web_balanced.glb', low: 'case_web_low.glb' }, CLOSE = /^macro_|_lesson$|_view$/, GLASS = /^glass_/;
const MOVING = ['EXPLODING', 'REASSEMBLING', 'MECHANICAL_SIMULATION'], NAMED = ['glass_front', 'glass_left', 'side_frame_360', 'bottom_angle_frame', 'rear_frame', 'front_io', 'filter_top', 'tray'], BIG = ['glass_front', 'glass_left', 'panel_right', 'filter_top', 'filter_bottom', 'side_frame_360', 'bottom_angle_frame', 'rear_frame', 'front_io', 'bay_25', 'slot_shield'], PLUGS = ['edu_plug_pwm', 'edu_plug_argb', 'edu_plug_rgb'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = new THREE.Euler(), view = p => V(p[0], p[2], -p[1]);
/** Openings of the tray and the header places of the example boards, in case millimetres. */
const HOLES = { top: [86, 131, 448], middle: [86, -47, 300], bottom: [86, 30, 121], under: [80, -20, 40] };

export class Explorer extends EventTarget {
  constructor(canvas, cfg = {}) {
    super(); this.canvas = canvas; this.loader = new AssetLoader({ assetBase: '../exports', metadataBase: '../metadata', dracoPath: 'vendor/three/addons/libs/draco/gltf/', ...cfg });
    this.sm = new AnimationStateMachine(); this.sm.on(s => this.emit('state', s));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, localClippingEnabled: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.world = new THREE.Group(); this.world.scale.setScalar(1000); this.scene.add(this.world);   // glTF metres -> millimetres
    this.perf = new PerformanceManager(this.renderer); this.lighting = new LightingController(this.renderer, this.scene); this.lighting.set('clean_engineering');
    this.materials = new MaterialOverrideController(); this.labels = new LabelLayer(document.querySelector('#labels')); this.fans = new Fans(); this.panels = new Panels(); this.dims = new Dimensions(CASE.size_mm); this.flow = new FlowPreview(); this.scene.add(this.dims.group, this.flow.group);
    Object.assign(this, { speed: 1, paused: false, selected: null, lesson: null, names: false, kit: 'product', before: null, dirty: true, last: 0, airflow: false, light: 'off', hue: 0, measure: false }); this.materials.away = id => this.away(id); this.plain = bare();
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get locale() { return document.documentElement.lang; }
  get homeView() { return this.kit === 'installed' ? 'installed' : this.kit === 'open' ? 'open_view' : 'hero'; }
  get state() { return this.build?.on ? this.build.state : this.plain; }
  get lessonView() { const t = this.build.topic; return this.lesson === 'air' ? 'air_lesson' : t === 'fit' ? `fit_${this.build.state.part}_lesson` : t + '_lesson'; }
  async init(level = PerformanceManager.initialLevel()) {
    this.meta = await this.loader.metadata(['components', 'exploded_view', 'floating_profiles', 'camera_presets', 'anchors', 'signal_paths', 'context_parts', 'case_layout']); this.registry = new ComponentRegistry(this.meta.components);
    this.camera = new CameraController(this.canvas, this.meta.camera_presets); this.camera.controls.addEventListener('change', () => { this.dirty = true; }); this.camera.controls.addEventListener('start', () => this.emit('usercamera'));
    this.selection = new SelectionController(this.canvas, this.camera.camera, { pick: r => this.lockPick ? null : this.pick(r), onSelect: id => !this.lockPick && (this.onPick ? this.onPick(id) : this.tapped(id)), onHover: (id, e) => this.emit('hover', { id, e }), grab: r => this.grab(r), drag: r => this.drag(r), drop: (r, moved) => this.dropped(moved) });
    await this.setLevel(level, true);
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement); this.resize(); this.camera.goTo('hero', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera); this.last = performance.now(); this.tick(this.last); this.renderer.setAnimationLoop(t => this.tick(t)); this.sm.to('ASSEMBLED_IDLE');
  }
  async setLevel(level, first = false) {
    const keep = first ? null : { ex: this.explosion.value, exT: this.explosion.target, float: this.floating.level, t: this.floating.t }, model = await this.loader.model(FILES[level], p => this.emit('progress', p));
    if (!first) { this.scene.remove(this.batches.group); this.world.clear(); this.batches.dispose(); }
    this.level = level; this.model = model; this.world.add(model.scene); this.scene.updateMatrixWorld(true); this.batches = new BatchScene(model, this.registry); this.scene.add(this.batches.group);
    this.assembly = new AssemblyController(model); const reduced = this.reduced; this.batches.sync(true);
    this.explosion = new ExplosionController(this.meta.exploded_view, this.assembly); this.floating = new FloatingMotionController(this.meta.floating_profiles, this.assembly);
    // Only the node tree is needed from the glTF scene; the batches do the drawing.
    model.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    this.anchors = new SignalAnchorRegistry(this.meta.anchors, this.meta.signal_paths, model); if (this.context) this.anchors.add(this.context.model); this.materials.attach(this.batches); this.setReduced(reduced);
    if (keep) { this.explosion.scrub(keep.ex); this.explosion.to(keep.exT); this.floating.setLevel(this.reduced ? 'off' : keep.float); this.floating.t = keep.t; }
    this.applyAll(); this.refresh(); this.perf.reset(); this.emit('level', level);
  }
  async loadContext() { if (this.build) return; const m = await (this.ctxLoad ??= this.loader.model('context.glb').finally(() => { this.ctxLoad = null; })); if (this.build) return; this.context = new ContextScene(m, this.registry); this.scene.add(this.context.group); this.build = new BuildController(this.context); this.build.stop(); this.anchors.add(m); }
  // ---- lessons ----------------------------------------------------------------------
  away(id) { if (id === 'panel_right' && this.cableSide && this.panels.open(id) > .985) return true; if (id === 'glass_left' && this.lesson && this.panels.open(id) > .985) return true; if (id === 'panel_right' && this.lesson && this.panels.open(id) > .985 && !this.build.attempt) return true; if (id === 'filter_top' && this.lesson && this.panels.open(id) > .985) return true; return !!this.build?.away(id); }
  /** Runs one command of a lesson. Reduced motion jumps to the end state, still through the same checks. */
  act(name, ...a) { if (!this.lesson) return null; const from = this.lessonView, b = this.build, r = typeof b[name] === 'function' ? b[name](...a) : b.cmd(name, ...a); if (this.reduced) b.finish(); this.#show(); if (this.reduced) this.panels.finish(); if (b.moving) this.sm.to('MECHANICAL_SIMULATION'); if (this.lessonView !== from) this.camera.goTo(this.lessonView, 1); this.emit('change'); this.emit('build', r); return r; }
  /** Brings panels, light, fans and arrows in line with the present state. */
  #show() {
    const b = this.build, s = this.state, t = b?.on ? b.topic : null; this.panels.set(b?.on ? b.panels : this.kit === 'open' && this.explosion.target === 0 ? ['glass_left', 'glass_front', 'panel_right', 'filter_top', 'filter_bottom'] : []);
    if (t === 'fans') { this.fans.feed(s.pwm); if (this.fans.running !== s.power) this.fans.run(s.power && !this.reduced); } else this.fans.feed(Object.fromEntries(UNITS.map(u => [u, true])));
    this.materials.lit = t === 'fans' && s.power && this.onPick ? null : t === 'fans' ? [{ side: 'side_frame_360', bottom: 'bottom_angle_frame', rear: 'rear_frame' }[s.unit]] : t === 'route' && { f_panel: 1, usb_a: 1, audio: 1 }[s.cable] && !s.laid[s.cable] ? ['lead_' + s.cable] : null; this.context?.markAll(t === 'fans' && s[s.lead][s.unit] ? [`context_route_${s.lead}_${s.unit}`] : null); this.glow(); this.refresh(); this.#air(); this.touch = true;
  }
  restart() { this.fans.reset(); return this.act('restart'); }
  setCase(n) { const b = this.build; this.fans.reset(); b.start('review', n); if (this.reduced) b.finish(); this.#show(); this.camera.goTo(this.lessonView, 1); this.emit('change'); this.emit('build', null); }
  // ---- turning, light and air ----------------------------------------------------------------
  get apart() { return this.explosion.value > 0 || this.explosion.moving; }
  get canRun() { return !this.apart && (!this.lesson || this.lesson === 'air'); }
  runFans(on) { if (on && !this.canRun) return false; this.fans.run(on); if (this.lesson === 'air') { if (on) { this.build.see('ran'); this.build.note('v_run', true); } else this.build.note('v_stop', true); } this.#show(); this.emit('change'); return true; }
  setRpm(rpm) { if (!this.fans.setRpm(rpm)) return false; this.touch = true; this.emit('change'); return true; }
  setSlow(on) { this.fans.slow = on; if (on && this.fans.running && this.lesson === 'air') { this.build.see('slow'); this.build.note('v_slow', true); } this.touch = true; this.emit('change'); }
  holdFans(on) { if (!this.fans.running) return; this.fans.paused = on; if (this.lesson === 'air') { if (on) this.build.see('paused'); this.build.note(on ? 'v_paused' : 'v_on', true); } this.touch = true; this.emit('change'); }
  stepFans() { const r = this.fans.step(); if (r && this.lesson === 'air') this.build.note('v_step', true); this.touch = true; this.emit('change'); return r; }
  /** Display light outside the lessons: off, one colour, or a slow gradient. It never follows the motor. */
  setLight(l) { if (!LIGHTS.includes(l)) return; this.light = l; if (this.build?.topic === 'fans' && this.lesson) this.act('setLight', l === 'off' ? 'off' : l); this.glow(); this.touch = true; this.emit('change'); }
  get lightMode() { return this.lesson && this.build.topic === 'fans' ? this.state.light : this.light; }
  litUnit(u) { if (this.apart) return false; return this.lesson && this.build.topic === 'fans' ? unitState(this.state, u).lit : this.light !== 'off'; }
  glow() { if (!this.batches) return; GLOW.flat.value = this.lightMode === 'static' ? 1 : 0; for (const u of UNITS) for (const r of ROTORS[u]) this.batches.setGlow(r, this.litUnit(u) ? 1 : 0); this.dirty = true; }
  get airState() { if (this.apart || this.materials.isolated) return null; if (this.lesson) return this.lesson === 'air' && (this.fans.running || this.reduced) ? this.state : null; return this.airflow ? this.state : null; }
  #air() { this.flow.set(this.airState); }
  setAir(on) { this.airflow = on; this.#air(); this.touch = true; this.emit('change'); return this.flow.active; }
  drawPicture(kind, g, w, h, t) { const s = this.state; ({ posts: () => drawPosts(g, w, h, s, this.meta.case_layout.standoffs.holes, t), room: () => drawRoom(g, w, h, s, t), plugs: () => drawPlugs(g, w, h, s, t), stack: () => drawStack(g, w, h, s, t) })[kind](); }
  isOwn(id) { return !!id && !this.registry.inContext(id); }
  /** Places a learner can tap: tray openings and the plug rows of the example board. */
  spot(k) { const h = this.meta.context_parts.header_places, n = { rgb12: 'rgb_12v', pwm: 'pwm_' + this.state.unit, argb: 'argb_' + this.state.unit }[k]; return view(HOLES[k] ?? h[n]); }
  tapped(id) {
    const b = this.build, s = b?.state, t = this.lesson && b.topic; if (t) {
      if (b.owns(id)) return void this.act(b.enter); if (t === 'board' && s.board && !s.placed && ['tray', 'standoffs'].includes(id)) return void this.act('place'); if (t === 'fit') { const p = FITS.find(q => id === 'context_' + q); if (p && p !== s.part) return void this.act('setPart', p); if (/^expansion_slot|^slot_shield/.test(id ?? '') && !s.slots) return void this.act('openSlots'); }
      if (t === 'route') { const m = /^lead_(f_panel|usb_a|audio)$/.exec(id ?? ''); if (m) return void this.act('setCable', m[1]); const o = this.near(['top', 'middle', 'bottom', 'under'], 62); if (o && !s.laid[s.cable]) { if (s.via !== o) this.act('setVia', o); this.act('lay'); return; } }
      if (t === 'fans') { const u = /^(?:lead_)?(side|bottom|rear)_/.exec(id ?? '')?.[1], l = /^lead_\w+_(pwm|argb)$/.exec(id ?? '')?.[1]; if (u) { if (s.unit !== u) this.act('setUnit', u); if (l && s.lead !== l) this.act('setLead', l); return; } const o = this.near(['pwm', 'argb', 'rgb12'], 20); if (o) { if (s.port !== o) this.act('setPort', o); if (!s[s.lead][s.unit]) this.act('connect'); return; } }
      if (t === 'all' && /^context_block_/.test(id ?? '')) return void this.act('setBlock', id.slice(14));
    } this.select(id);
  }
  near(keys, d) { const p = this.hitAt; if (!p) return null; let best = null; for (const k of keys) { const q = this.spot(k).distanceTo(p); if (q < d) { d = q; best = k; } } return best; }
  // A loose part can be dragged along the one direction it fits. The camera stays still meanwhile.
  #along(ray) { const w = WAY[this.grabbed], q = { at: this.grabAt, dir: V(Math.sign(w[0]), 0, 0) }, o = ray.ray.origin, d = ray.ray.direction, v = q.at.clone().sub(o), e = q.dir.dot(d), n = 1 - e * e; return n < .02 ? null : (v.dot(d) * e - v.dot(q.dir)) / n; }
  grab(ray) { const b = this.build; if (this.onPick || !this.lesson || b.moving || !b.loose || !b.owns(this.pick(ray))) return false; this.grabbed = b.loose; this.grabAt = this.hitAt?.clone() ?? V(0, 260, 0); this.grabX = this.#along(ray); if (this.grabX === null) return false; this.camera.controls.enabled = false; return true; }
  drag(ray) { const b = this.build; if (b.held !== this.grabbed) { b.hold(this.grabbed); this.emit('change'); } const x = this.#along(ray); if (x !== null) b.drag(x - this.grabX); }
  dropped(moved) { this.camera.controls.enabled = true; const b = this.build; this.grabbed = null; if (!moved || !b?.held) return; if (b.reach) this.act(b.enter); else { b.held = null; b.settle(); b.note('missed', false); this.touch = true; this.emit('change'); } }
  refresh() { this.materials.apply(); this.relabel(); this.dirty = true; }
  // ---- commands -------------------------------------------------------------
  /** One teaching activity at a time. Entering one always leaves the previous one cleanly. */
  async setLesson(name, { camera = true, scenario } = {}) {
    const want = this.want = Symbol(); if (name) await this.loadContext(); if (this.want !== want) return; this.#leave(); this.#plain(); this.setMeasure(false);
    if (name) { this.lesson = name; this.build.start(name, scenario); if (this.kit !== 'installed') this.kit = 'product'; } else if (this.kit === 'installed') this.build.installed(); this.explosion.to(0); this.explosion.scrub(0); if (name && this.selected) this.select(null); this.#show(); if (this.reduced) { this.build.finish(); this.panels.finish(); } this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(name ? this.lessonView : this.homeView, 1.4 / this.speed); this.emit('change'); this.emit('build', null);
  }
  /** With the panels open, the right panel steps aside so the cable space can be seen. */
  showCables(on) { if (!!this.cableSide === on) return; this.cableSide = on; this.refresh(); this.dirty = true; }
  /** As sold, with the panels off, or with the example parts fitted. */
  async setKit(k, { camera = true } = {}) { const want = this.want = Symbol(); if (k === 'installed') await this.loadContext(); if (this.want !== want) return; this.#leave(); this.cableSide = false; this.kit = k; this.explosion.to(0); this.explosion.scrub(0); if (k === 'installed') { this.#plain(); this.build.installed(); } this.#show(); if (this.reduced) this.panels.finish(); this.sm.to('MECHANICAL_SIMULATION'); if (camera) this.camera.goTo(this.homeView); this.emit('change'); }
  setNames(on) { this.names = on; this.relabel(); this.emit('change'); }
  setMeasure(on) { this.measure = on; this.dims.group.visible = on; this.relabel(); this.emit('change'); }
  #plain() { if (this.materials.isolated) this.isolate(false); this.paused = false; this.materials.look = 'solid'; this.materials.strict = false; if (this.materials.cut) this.#clip(false); }
  /** Leaves any lesson or example. Turning stops; the example parts go away. */
  #leave() { if (this.lesson) { this.lesson = null; this.materials.lit = null; this.camera.controls.enabled = true; if (this.registry.inContext(this.selected)) this.select(null); this.emit('build', null); } this.fans.reset(); this.airflow = false; if (this.build?.on) { this.build.stop(); this.build.clear(this.assembly); if (this.registry.inContext(this.selected)) this.select(null); } this.#air(); this.touch = true; }
  #remember() { if (this.explosion.value === 0 && !this.before) this.before = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone(), view: this.lesson ? null : this.camera.current }; }
  /** Before parts separate the fans stop, the light goes out and the example leaves. Panels first go back to their seats. */
  explodeTo(t, { camera = true } = {}) {
    this.want = null; if (t > 0) { this.#remember(); this.setMeasure(false); if (this.build?.on || this.lesson || this.fans.running || this.airflow) this.#leave(); if (this.kit !== 'product') { this.kit = 'product'; } } else if (this.lesson) this.#leave(); this.paused = false; const up = t > this.explosion.value; this.explosion.to(t); this.#show(); this.panels.set([]); if (t > 0) this.panels.finish();
    if (this.explosion.moving) this.sm.to(up ? 'EXPLODING' : 'REASSEMBLING'); const dur = 2.8 / this.speed; if (camera && !this.materials.isolated) { if (t === 0 && this.before) { const b = this.before; if (b.view) this.camera.goTo(b.view, dur); else this.camera.tween(b.p, b.t, dur); } else this.camera.goTo(t > .3 ? 'exploded' : this.homeView, dur); } if (t === 0) this.before = null; this.emit('change');
  }
  scrub(t) { this.want = null; if (t > 0) { this.#remember(); if (this.build?.on || this.lesson || this.fans.running || this.airflow) this.#leave(); this.kit = 'product'; if (this.measure) this.setMeasure(false); } else if (this.lesson) this.#leave(); this.explosion.scrub(t); this.#show(); this.panels.set([]); this.panels.finish(); this.paused = false; this.sm.to(t > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'); this.emit('change'); }
  togglePlay() { if (this.explosion.moving || this.paused) this.setPaused(!this.paused); else this.explodeTo(this.explosion.value > .5 ? 0 : 1); }
  setPaused(p) { this.paused = p; this.sm.to(p ? 'PAUSED' : this.#idle()); this.emit('change'); }
  replay() { this.#leave(); this.explosion.scrub(0); this.explodeTo(1); }
  get busy() { return !!this.build?.moving || this.panels.moving; }
  #idle() { const x = this.explosion; return x.moving ? (x.target > x.value ? 'EXPLODING' : 'REASSEMBLING') : this.busy || !this.fans.rest ? 'MECHANICAL_SIMULATION' : this.selected ? 'COMPONENT_FOCUS' : x.value > 0 ? 'EXPLODED_IDLE' : 'ASSEMBLED_IDLE'; }
  select(id) {
    if (id && !this.registry.get(id)) return; this.selected = id; this.materials.selected = id; if (this.materials.isolated && this.materials.isolated !== id) { this.materials.isolated = id; if (!id || !this.registry.get(id).isolatable) { this.materials.isolated = this.beforeIso ? 'x' : null; this.isolate(false); } else this.focus(); }
    if (!this.lesson) this.context?.select(id); this.floating.select(this.ownerOf(id)); this.materials.apply(); if (!this.explosion.moving) this.sm.to(this.#idle()); this.dirty = true; this.emit('select', id);
  }
  /** The part that moves as one: a rotor hovers with its frame. */
  ownerOf(id) { const p = this.registry.get(id)?.parent_id; return this.floating.parts.some(q => q.component_id === id) ? id : p ?? id; }
  box(id) { return this.registry.inContext(id) ? this.context.box(id) : this.batches.bounds(r => (r.visible || r.ghost) && this.materials.belongs(r, id, this.registry) && !(id === 'case_root' && /^(lead|edu)_/.test(r.component))); }
  focus(id = this.selected, from = null, wide = 1) { if (!id) return; this.camera.focus(this.box(id), .95, (/^(case_root|chassis|side_frame|glass_|panel_right|tray|filter_|context_)/.test(id) ? 1.12 : 1.7) * wide, from); }
  isolate(on) {
    if (on && (!this.selected || !this.registry.get(this.selected).isolatable)) return false; if (on) { this.want = null; const s = this.selected; this.#leave(); if (this.kit !== 'product') { this.kit = 'product'; this.#show(); } this.selected = this.materials.selected = s; }
    if (on && !this.materials.isolated) this.beforeIso = { p: this.camera.camera.position.clone(), t: this.camera.controls.target.clone() };
    this.materials.isolated = on ? this.selected : null; if (this.context) this.context.group.visible = !on && this.build.vis.size > 0; this.#air(); this.materials.apply(); if (on) this.focus(); else if (this.beforeIso) { this.camera.tween(this.beforeIso.p, this.beforeIso.t, .9); this.beforeIso = null; }
    this.touch = true; this.relabel(); this.emit('change'); return true;
  }
  hide(id) { const h = this.materials.hidden; h.has(id) ? h.delete(id) : h.add(id); this.materials.apply(); this.touch = true; this.emit('change'); }
  showAll() { this.materials.hidden.clear(); this.materials.apply(); this.touch = true; this.emit('change'); }
  look(l) { if (this.lesson) { this.want = null; this.#leave(); this.#show(); } this.materials.look = l; this.materials.apply(); this.touch = true; this.relabel(); this.emit('change'); }
  #clip(on) { this.materials.setCut(on); this.context?.setClipping(on ? [this.materials.plane] : null); }
  cut(on, at = this.materials.cutAt) { if (on && this.lesson) { this.want = null; this.#leave(); this.#show(); } this.materials.setCutAt(at); if (on !== this.materials.cut) this.#clip(on); this.touch = true; this.emit('change'); }
  /** Hides every teaching overlay, so that only parts of the product remain. */
  setStrict(on) { this.materials.strict = on; this.materials.apply(); this.touch = true; this.emit('change'); }
  setReduced(r) { this.reduced = r; if (this.camera) this.camera.reduced = r; if (this.explosion) { this.explosion.reduced = r; if (r) { this.floating.setLevel('off'); this.floating.gain.snap(0); this.build?.finish(); this.panels.finish(); this.fans.run(false); this.#air(); } } }
  relabel() {
    if (!this.batches) return; const b = this.build, s = this.state, t = b?.on ? b.topic : null, narrow = (this.size?.[0] ?? 900) < 640; let ids = []; const T = q => 'at_' + q;
    if (this.lesson) ids = { board: ['context_board', 'context_board_atx', 'context_board_itx', 'context_board_back'].filter(q => b.vis.has(q)).concat(s.board && !s.placed ? [T('rear')] : []), fit: [T('limit'), ...(b.vis.has(`context_${s.part}_over`) ? [`context_${s.part}_over`] : ['context_' + s.part])], route: s.shut ? ['panel_right'] : [T('top'), T('middle'), T('bottom'), T('under')], fans: [T('pwm'), T('argb'), T('rgb12')], roof: [T('roof'), 'context_ram_' + s.ram], all: narrow ? [T('exit')] : [T('in_side'), T('in_bottom'), T('exit')] }[t] ?? [];
    else if (this.measure) ids = [T('dim_w'), T('dim_d'), T('dim_h')]; else if (this.names && !this.materials.isolated) ids = this.explosion.value > .6 ? BIG : t === 'all' ? ['context_board', 'context_cooler', 'context_gpu', 'context_psu', 'context_hdd'] : NAMED;
    if (this.explosion.value > .9 && !this.names && !narrow && !this.materials.isolated) ids = PLUGS;
    const key = ids.join() + this.locale + (this.lesson ?? '') + s.unit + s.part; if (key === this.labelKey) return; this.labelKey = key; const mid = id => this.box(id).getCenter(V()), P = this.dims.spots;
    const spot = { rear: () => view([20, 209, 440]), limit: () => ({ gpu: view([10, -206, 256]), cooler: view([-99, 95, 410]), psu: view([70, 9, 100]) })[s.part], roof: () => view([-100, -190, 474]), in_side: () => view([110, -129, 330]), in_bottom: () => view([-90, -160, 6]), exit: () => view([-37, 230, 358]), dim_w: () => P.w.clone(), dim_d: () => P.d.clone(), dim_h: () => P.h.clone() };
    const at = id => { const p = id.startsWith('at_') ? (spot[id.slice(3)] ?? (() => this.spot(id.slice(3))))() : mid(id); return [p, p.clone()]; }; const foot = id => { const q = this.box(id), c = q.getCenter(V()); c.y = q.min.y; return [c, c.clone()]; }; this.labels.set(ids.map(id => ids === PLUGS ? { id, under: true, text: this.name(id), at: () => foot(id) } : { id, text: this.name(id), at: () => at(id) })); this.dirty = true;
  }
  name(id) { return id; }
  /** Smooth return, then an exact restore from the stored rest transforms. */
  reset() {
    this.stopIntro(); this.want = null; this.kit = 'product'; this.before = null; this.names = false; this.light = 'off'; this.setMeasure(false); this.#leave(); this.paused = false; Object.assign(this.materials, { look: 'solid', strict: false, isolated: null, selected: null }); this.materials.hidden.clear(); this.beforeIso = null; this.selected = null; if (this.materials.cut) this.#clip(false); this.materials.setCutAt(-60);
    this.floating.select(null); this.floating.setLevel(this.reduced ? 'off' : 'subtle'); this.camera.controls.autoRotate = false; this.camera.controls.enabled = true; this.lighting.set('clean_engineering'); this.context?.select(null);
    this.explosion.to(0); this.#show(); this.sm.to('RESETTING'); this.camera.goTo('hero'); this.emit('select', null); this.emit('change');
  }
  finishReset() { this.explosion.scrub(0); this.panels.set([]); this.panels.finish(); this.assembly.restore(); this.applyAll(); this.refresh(); this.sm.to('ASSEMBLED_IDLE'); this.emit('restored'); }
  async intro() {
    this.reset(); this.finishReset(); if (this.reduced) return; const id = this.introId = Symbol(); this.emit('intro', true);
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), go = (n, d) => this.camera.goTo(n, d), steps = [() => (go('macro_io', 0), wait(1.2)), () => (go('hero', 2.4), wait(2.6)), () => (this.setLight('gradient'), go('three_quarter', 1.8), wait(2.2)), () => (this.explodeTo(1), wait(5.4)), () => (this.explodeTo(0), wait(4.8))];
    for (const s of steps) { await s(); if (this.introId !== id) return; } this.stopIntro();
  }
  stopIntro() { if (!this.introId) return; this.introId = null; this.emit('intro', false); }
  /** Closed glass is looked through: the part behind it is the one that answers. */
  pick(ray) {
    this.hitAt = null; const plane = this.materials.cut ? this.materials.plane : null, hits = []; const own = this.batches.hits(ray, plane), c = this.context?.pick(ray); for (const h of own) hits.push(h); if (c) hits.push({ distance: c.distance, id: c.object.userData.component, point: c.point }); hits.sort((a, b) => a.distance - b.distance);
    const h = hits.find(q => !GLASS.test(q.id) || this.explosion.value > .2 || this.panels.open(q.id) > .5) ?? hits[0]; if (!h) return null; this.hitAt = h.point.clone(); return h.id;
  }
  // ---- frame ----------------------------------------------------------------
  resize() { const e = this.canvas.parentElement, w = Math.max(2, e.clientWidth), h = Math.max(2, e.clientHeight); this.renderer.setPixelRatio(this.perf.pixelRatio()); this.renderer.setSize(w, h, false); this.camera.resize(w, h); this.size = [w, h]; this.onResize?.(w, h); this.dirty = true; }
  anchor(id) { return this.anchors.worldPosition(id); }
  applyAll() {
    const t = this.explosion.value, a = this.assembly; this.explosion.apply(t); this.floating.apply(); if (this.materials.stage(t)) this.materials.apply(); this.panels.apply(a, this.build?.on ? this.build.heldPanels : undefined);
    if (this.build?.on) this.build.apply(a); for (const u of UNITS) for (const r of ROTORS[u]) a.rotate(r + '__pivot', E.set(0, (u === 'rear' ? -1 : 1) * this.fans.angle(u), 0));
    this.world.updateMatrixWorld(true); this.#air(); this.flow.place(); this.batches.sync(); this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }
  step(dt, real = dt) {
    let moved = false; const rate = this.paused ? 0 : this.speed;
    if (rate) {
      moved = this.explosion.update(dt, rate) || moved; const out = ['glass_left', 'panel_right', 'filter_top'].map(i => this.panels.open(i) > .985).join(); moved = this.panels.update(dt * rate) || moved; if ((this.lesson || this.cableSide) && out !== ['glass_left', 'panel_right', 'filter_top'].map(i => this.panels.open(i) > .985).join()) this.refresh();
      if (this.build?.on) { moved = this.build.update(dt * rate) || moved; if (this.build.changed) { this.build.changed = false; this.#show(); this.emit('change'); } } if (this.fans.advance(real)) moved = true; if (!this.reduced && !this.fans.paused && this.flow.step(dt * rate * (this.fans.slow ? 1 / 3 : 1))) moved = true;
      if (!this.reduced && this.lightMode === 'gradient' && UNITS.some(u => this.litUnit(u))) { this.hue = (this.hue + dt * rate * .45) % (Math.PI * 2); GLOW.time.value = this.hue; this.dirty = true; }
      this.floating.suppressed = this.explosion.value === 0 || !!this.lesson || this.materials.cut || !!(this.camera.current && CLOSE.test(this.camera.current)); moved = this.floating.update(dt, rate, this.explosion.value) || moved;
    }
    if (moved || this.touch) { this.touch = false; this.applyAll(); }
    const far = (this.explosion.value > 0) + (this.explosion.value > .6) + (this.explosion.value > .9); if (far !== this.far) { this.far = far; this.glow(); this.relabel(); }
    if (!this.paused) {
      const busy = this.explosion.moving || this.busy || !this.fans.rest; if (this.sm.state === 'RESETTING') { if (!busy && !this.camera.move) this.finishReset(); }
      else if (moved && MOVING.includes(this.sm.state)) { const s = this.#idle(); if (s !== this.sm.state) this.sm.to(s); } else if (!busy && MOVING.includes(this.sm.state)) this.sm.to(this.#idle());
      if (moved) this.emit('motion');
    }
    return moved;
  }
  draw() { this.renderer.render(this.scene, this.camera.camera); this.labels.update(this.camera.camera, ...this.size); }
  tick(now) {
    const raw = now - this.last; this.last = now; const dt = Math.min(raw / 1000, .1); this.onStep?.(dt); this.step(dt, Math.min(raw / 1000, 1) * (this.simRate ?? 1)); const cam = this.camera.update(dt);
    if (cam || this.dirty) { this.dirty = false; this.lighting.update(this.explosion.value, !!this.materials.isolated || this.camera.camera.position.y < 4); this.draw(); this.onFrame?.(); if (raw < 500) this.perf.frame(raw); }
  }
}
