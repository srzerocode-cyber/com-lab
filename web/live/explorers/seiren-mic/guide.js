// หน้าจอพาดูไมโครโฟนทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer } from './js/Explorer.js';
import { mainParts, presses, questions, steps } from './guide-text.js';

const byId = (id) => document.getElementById(id);
const panel = byId('g-panel');

// สถานะของหน้าจอ: mode คือ home, explore, press หรือ work
const ui = {
  mode: 'home',
  press: null,
  search: '',
  open: {},
  look: 'solid', // การแสดงผลที่เลือกในหน้าตั้งค่า
  light: 'clean_engineering',
  labels: false,
  speed: 1,
  playing: true,
  story: null, // เรื่องที่กำลังเล่นในขั้นที่ 3
  todo: [], // สิ่งที่จะเกิดต่อในขั้นที่ 2 ตามเวลา
  time: 0,
  step: 0,
  busy: null, // กำลังเปลี่ยนฉาก เวลาจะหยุดรอ
  flows: null, // ฟังก์ชันที่คืนเส้นที่กำลังวิ่งบนโมเดล
};
let app; // ระบบ 3D
let text; // ชื่อและคำอธิบายชิ้นส่วนภาษาไทย
let english;

start();

async function start() {
  byId('g-back').onclick = goBack;
  byId('g-full').hidden = !document.fullscreenEnabled;
  byId('g-full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  byId('k-retry').onclick = () => location.reload();
  try {
    app = new Explorer(byId('k-view'), { assetBase: 'models', metadataBase: 'metadata' });
    app.addEventListener('progress', (event) => {
      byId('k-bar').style.transform = `scaleX(${event.detail})`;
    });
    const packs = await app.loader.metadata(['localization_th', 'localization_en']);
    text = packs.localization_th;
    english = packs.localization_en;
    app.name = (id) => (id === 'inset' ? text.ui.inset : partName(id)); // ชื่อบนป้ายข้างโมเดล
    app.showRoute = false; // หน้านี้วาดเส้นทางเสียงเองใน drawOverlay
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    app.setReduced(calm.matches);
    calm.addEventListener('change', () => app.setReduced(calm.matches));
    app.onResize = fitView;
    await app.init();
  } catch (error) {
    console.error(error);
    byId('k-loading').textContent = 'เปิดโมเดลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';
    byId('k-retry').hidden = false;
    panel.replaceChildren();
    return;
  }
  setLight('clean_engineering');
  app.onStep = tick;
  app.onFrame = drawOverlay;
  app.onPick = pickPart;
  app.addEventListener('select', onSelect);
  app.addEventListener('change', () => (syncSplit(), render()));
  app.addEventListener('motion', syncSplit);
  app.addEventListener('level', () => partRecords.clear());
  buildTools();
  buildSettings();
  buildKeyboardControl();
  byId('k-cover').hidden = true;
  render();
  window.explorer = app;
}

// อยู่ในบทเรียน: บอกหน้าเว็บให้ปิด เปิดเดี่ยว ๆ: กลับหน้าเว็บ
function goBack() {
  if (window.parent !== window) window.parent.postMessage('comlab:close-explorer', location.origin);
  else location.href = '../../index.html';
}
/* ---------- เปลี่ยนขั้นและสั่งโมเดล ---------- */

function go(mode) {
  stopShow();
  if (app.materials.isolated) app.isolate(false);
  Object.assign(ui, { mode, press: null, open: {}, playing: true });
  if (app.selected) app.select(null);
  app.camera.controls.autoRotate = false;
  app.explodeTo(mode === 'explore' ? 1 : 0);
  applyLook();
  render();
  panel.scrollTop = 0;
}

// ฉากพิเศษคือฉากลองใช้งานและภาพขยายแคปซูล ฉากเหล่านี้กำหนดการแสดงผลเอง
const inScene = () => !!app.lesson || app.section;

function applyLook() {
  if (inScene()) return;
  const look = ui.story || ui.press ? 'solid' : ui.look;
  app.look(look === 'cutaway' ? 'solid' : look);
  app.cut(look === 'cutaway' && app.explosion.target < 0.3); // ผ่าครึ่งได้เฉพาะตอนประกอบอยู่
}

// ชิ้นนี้ต้องดูในฉากไหน ไม่มีฉากคือดูที่ตัวไมค์
function sceneOf(id) {
  if (app.registry.inSection(id)) return 'capsule';
  if (app.registry.isOverlay(id) || id === 'context_voice') return 'place';
  return app.registry.inContext(id) ? 'connect' : null;
}
const sceneNow = () => (app.section ? 'capsule' : app.lesson);
const plugOf = (id) => (/usb|computer/.test(id) ? 'usb' : /xlr|interface/.test(id) ? 'xlr' : 'hp');

// เปิดฉาก คืนค่า false ถ้าเปิดไม่ได้ หรือผู้ใช้เปลี่ยนไปเรื่องอื่นระหว่างรอโหลด
async function openScene(name) {
  const mine = (ui.busy = Symbol(name));
  try {
    await app.setLesson(name);
  } catch (error) {
    console.error(error);
    if (ui.busy !== mine) return false;
    ui.busy = null;
    byId('g-hint').textContent = 'เปิดภาพนี้ไม่สำเร็จ ลองอีกครั้ง';
    return false;
  }
  if (ui.busy !== mine) return false;
  ui.busy = null;
  return true;
}

async function showPart(id) {
  const scene = sceneOf(id);
  ui.busy = null;
  if (scene) {
    if (sceneNow() !== scene && !(await openScene(scene))) return;
    if (scene === 'connect') {
      app.hold(plugOf(id));
      app.applyAll();
    }
  } else if (inScene()) app.explodeTo(1);
  app.select(id);
  if (!scene) lookAt(id);
}

// ทิศที่กล้องมองแต่ละชิ้น ไม่ใส่คือมุมเดิม
const VIEW = {
  edu_audio_electronics: [1, 0.22, 0.16],
  shock_absorber: [1, 0.3, -0.45],
};
// เผื่อพื้นที่รอบชิ้น ชิ้นใหญ่เผื่อน้อยกว่า
const WIDE = { mic_root: 1, stand_base: 1, pop_filter: 1, mic_body: 1 };
const lookAt = (id) => app.focus(id, VIEW[id] ?? null, WIDE[id] ?? 1.6);

// แตะที่โมเดล แตะที่ว่างในฉากพิเศษคือกลับไปที่ตัวไมค์
function pickPart(id) {
  ui.busy = null;
  if (!id && inScene()) app.explodeTo(1);
  app.select(id);
}

function onSelect({ detail: id }) {
  if (id && ui.mode !== 'explore') {
    stopShow();
    ui.mode = 'explore';
  }
  ui.open = {};
  applyLook();
  panel.scrollTop = 0;
  render();
}

function resetAll() {
  byId('g-settings').hidePopover();
  stopShow();
  Object.assign(ui, { look: 'solid', light: 'clean_engineering', labels: false, speed: 1 });
  app.reset();
  lightReady = false; // app.reset คืนแสงเอง จึงต้องใส่สีพื้นหลังใหม่
  setLight(ui.light);
  go('home');
}

let lightReady = false;
function setLight(name) {
  if (app.lighting.name === name && lightReady) return;
  lightReady = true;
  app.lighting.set(name);
  const dark = name === 'premium_dark';
  if (!dark) app.scene.background.set('#dbe7fb');
  document.querySelector('.explorer').dataset.dark = dark;
  app.dirty = true;
}

// แถบแสดงการทำงานทับด้านล่างของโมเดลบนจอกว้าง จึงเลื่อนภาพขึ้นไม่ให้บังกัน
function fitView(w = app.canvas.clientWidth, h = app.canvas.clientHeight) {
  const { camera } = app.camera;
  const covered = !byId('g-demo').hidden && innerWidth > 900;
  if (covered) camera.setViewOffset(w, h, 0, 56, w, h);
  else camera.clearViewOffset();
  app.dirty = true;
}
/* ---------- ขั้นที่ 2: ลองใช้งาน ---------- */

// scene คือฉากที่เปิด do คือสิ่งที่เกิดตามเวลา (วินาที) status คือสิ่งที่แสดงในแถบล่าง
const speakFrom = (angle) => () => {
  app.setVoice('loud');
  app.setSource({ angle, cm: 20 });
  resetCamera(); // เห็นแหล่งเสียงครบทุกทิศในมุมเดียวกัน
};
const plugIn = (plug, port = plug) => () => {
  app.hold(plug);
  app.tryPort(port);
};
const pressActions = {
  speak_front: { scene: 'place', status: 'voice', do: [[0, speakFrom(0)]] },
  speak_side: { scene: 'place', status: 'voice', do: [[0, speakFrom(90)]] },
  speak_back: { scene: 'place', status: 'voice', do: [[0, speakFrom(180)]] },
  gain: {
    scene: 'gain',
    status: 'output',
    do: [
      [1.6, () => app.setGain(0.85)],
      [5, () => app.setGain(0.5)],
    ],
  },
  mute: {
    scene: 'mute',
    status: 'output',
    do: [
      [1.6, () => app.toggleMute()],
      [5, () => app.toggleMute()],
    ],
  },
  wind: {
    scene: 'filter',
    status: 'noise',
    do: [
      [1, () => app.burst()],
      [3.4, () => app.setFilter(true)],
      [5.4, () => app.burst()],
    ],
  },
  tap: { scene: 'filter', status: 'noise', do: [[1, () => app.deskTap()]] },
  wrong_plug: { scene: 'connect', status: 'plug', do: [[1, plugIn('xlr', 'usb')]] },
  usb: { scene: 'connect', status: 'plug', do: [[1, plugIn('usb')]] },
  xlr: { scene: 'connect', status: 'plug', do: [[1, plugIn('xlr')]] },
  headphones: {
    scene: 'connect',
    status: 'plug',
    do: [
      [0, () => app.io.plugUsb()],
      [1.2, plugIn('hp')],
    ],
  },
};

async function press(item) {
  const action = pressActions[item.id];
  stopShow();
  if (app.selected) app.select(null);
  Object.assign(ui, { press: item, time: 0, todo: [] });
  app.lockPick = true;
  applyLook();
  render();
  if (!(await openScene(action.scene))) return;
  Object.assign(ui, { time: 0, todo: [...action.do] });
}

/* ---------- ขั้นที่ 3: ภาพเคลื่อนไหวพร้อมคำอธิบาย ---------- */

// steps ต้องตรงกับ captions ใน guide-text.js
// scene = ฉาก, near = เลื่อนกล้องเข้าใกล้ชิ้นนี้, layer = ชิ้นที่เน้นในแคปซูล, run = สิ่งที่ทำเมื่อเริ่มขั้น
// flows = เส้นที่วิ่ง คืนรายการของแนวจุด, status = สิ่งที่แสดงในแถบล่าง
const along = (...names) => names.map((name) => app.anchor(`anchor_${name}`));
const DIGITAL = ['capsule_signal', 'input_stage', 'adc', 'dsp', 'usb_audio', 'usb_port'];
const cable = (plug) => app.io.plugs[plug].path;
const throughUsb = () => [[...along(...DIGITAL), ...cable('usb')]];
const throughXlr = () =>
  app.io.route === 'xlr' ? [[...along('capsule_signal', 'xlr_out'), ...cable('xlr')]] : [];
// ต่อสายไว้เลย และทำให้เห็นข้างในตัวไมค์
const showUsb = () => {
  app.io.plugUsb();
  app.setRoute(true);
};
const stories = {
  full: {
    steps: [
      {
        seconds: 5,
        scene: 'place',
        run: () => app.setSource({ angle: 0, cm: 15 }),
        flows: () => [[app.sourcePoint(), ...along('inlet')]],
      },
      { seconds: 6, scene: 'capsule', run: () => app.playCycle(!app.reduced) },
      { seconds: 6, scene: 'connect', near: 'mount_pivot', run: showUsb, flows: () => [along(...DIGITAL)] },
      { seconds: 5, scene: 'connect', run: showUsb, flows: throughUsb },
    ],
  },
  coil: {
    status: 'coil',
    steps: ['edu_diaphragm', 'edu_coil', 'edu_magnet', 'edu_coil'].map((layer) => ({
      seconds: 6,
      scene: 'capsule',
      layer,
      run: () => app.playCycle(!app.reduced),
    })),
  },
  direction: {
    status: 'voice',
    steps: [0, 90, 180].map((angle) => ({ seconds: 5, scene: 'place', run: speakFrom(angle) })),
  },
  noise: {
    status: 'noise',
    steps: [
      { seconds: 5, scene: 'filter', run: () => (app.setFilter(false), app.burst()) },
      { seconds: 6, scene: 'filter', run: () => app.setFilter(true), later: [1.8, () => app.burst()] },
      { seconds: 6, scene: 'filter', run: () => app.setFilter(false), later: [1.8, () => app.deskTap()] },
    ],
  },
  route: {
    steps: [
      { seconds: 6, scene: 'connect', run: showUsb, flows: throughUsb },
      { seconds: 4, scene: 'connect', run: () => (app.setRoute(false), plugIn('xlr')()) },
      {
        seconds: 6,
        scene: 'connect',
        run: () => (app.io.route !== 'xlr' && plugIn('xlr')(), app.setRoute(true)),
        flows: throughXlr,
      },
    ],
  },
};

function watch(id) {
  stopShow();
  const story = questions.find((item) => item.id === id);
  Object.assign(ui, { mode: 'work', open: {}, press: null, playing: true });
  if (app.selected) app.select(null);
  app.lockPick = true;
  Object.assign(ui, { story, time: 0, step: 0, near: null });
  enterStep(0);
  panel.scrollTop = 0;
}

// หยุดภาพเคลื่อนไหวทั้งหมด แล้วคืนค่าที่ภาพเปลี่ยนไว้ ฉากจะปิดเมื่อเปิดฉากใหม่หรือเรียก explodeTo
function stopShow() {
  Object.assign(ui, {
    story: null,
    press: null,
    flows: null,
    todo: [],
    step: 0,
    near: null,
    busy: null,
  });
  app.paused = false;
  app.want = null; // ยกเลิกฉากที่ยังโหลดไม่เสร็จ
  app.lockPick = false;
  app.cap?.select(null);
}

async function enterStep(index) {
  const { story } = ui;
  const step = stories[story.id].steps[index];
  Object.assign(ui, { step: index, time: 0, flows: null, todo: [] });
  app.paused = false;
  render();
  if (sceneNow() !== step.scene) {
    if (!(await openScene(step.scene))) return;
    ui.near = null;
  }
  // กล้องขยับเฉพาะเมื่อขั้นนี้ดูคนละที่กับขั้นก่อน
  if (step.near !== ui.near) {
    ui.near = step.near;
    resetCamera();
  }
  step.run?.();
  app.cap?.select(step.layer ?? null);
  Object.assign(ui, { time: 0, flows: step.flows ?? null, todo: step.later ? [step.later] : [] });
  app.paused = !ui.playing;
  render();
}

// เรียกก่อนวาดทุกภาพ
function tick(dt) {
  if (ui.busy) return;
  if (ui.press) {
    ui.time += dt;
    runDue();
    return;
  }
  if (!ui.story || !ui.playing) return;
  const { steps: list } = stories[ui.story.id];
  ui.time += dt * ui.speed;
  runDue();
  if (ui.time >= list[ui.step].seconds) enterStep((ui.step + 1) % list.length);
}

// ทำสิ่งที่ถึงเวลาแล้ว
function runDue() {
  while (ui.todo.length && ui.time >= ui.todo[0][0]) ui.todo.shift()[1]();
  drawStatus();
}

/* ---------- วาดหน้าจอ ---------- */

function render() {
  const focused = panel.contains(document.activeElement) && document.activeElement.dataset.key;
  const screens = { home: homeScreen, explore: exploreScreen, press: pressScreen, work: workScreen };
  panel.replaceChildren(...screens[ui.mode]().filter(Boolean));
  if (focused) panel.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();

  byId('g-hint').hidden = byId('g-view').hidden = false;
  if (byId('g-hint').textContent !== hint()) byId('g-hint').textContent = hint();
  byId('g-split').hidden = ui.mode !== 'explore' || inScene();
  byId('g-steps').hidden = ui.mode === 'home';
  byId('g-steps').replaceChildren(
    ...steps.map((step, i) =>
      el(
        'button',
        { type: 'button', 'aria-current': ui.mode === step.id && 'step', onclick: () => go(step.id) },
        `${i + 1}  ${step.name}`,
      ),
    ),
  );
  drawDemo();
  drawSpots();
  drawLabels();
  app.dirty = true;
}
// ป้ายบอกทางมุมซ้ายบน
function hint() {
  if (ui.mode === 'home') return 'นี่คือไมโครโฟนที่เราจะแยกดูกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  if (app.section) return 'แคปซูลแบบขยายและช้าลง';
  return ui.flows ? 'ดูเส้นที่วิ่งบนโมเดล' : 'ดูที่ตัวไมค์';
}

// กล่อง "ทำอะไรต่อ" มีปุ่มหลักปุ่มเดียว
const nextBox = (say, label, onclick) =>
  el(
    'div',
    { class: 'g-next' },
    el('p', {}, el('strong', {}, 'ทำอะไรต่อ'), say),
    el('button', { type: 'button', 'data-key': 'next', onclick }, label),
  );

const intro = (title, about) => el('div', { class: 'g-intro' }, el('h2', {}, title), el('p', {}, about));
function homeScreen() {
  return [
    intro(
      'มาดูว่าไมโครโฟนทำงานได้ยังไง',
      'ไมโครโฟนเปลี่ยนเสียงเป็นสัญญาณไฟฟ้าให้คอมพิวเตอร์ หน้านี้จะพาดูข้างในทีละขั้น ใช้แค่การกดปุ่ม และไม่ได้เปิดไมค์ของเครื่องคุณ',
    ),
    nextBox('กดปุ่มนี้ แล้วไมค์จะแยกออกให้เห็นข้างใน', 'เริ่มขั้นที่ 1: ดูข้างใน', () => go('explore')),
    el('h3', {}, 'มีทั้งหมด 3 ขั้น กดข้ามไปขั้นไหนก็ได้'),
    el(
      'div',
      { class: 'g-list' },
      ...steps.map((step, i) => choice(step.name, step.about, () => go(step.id), { number: i + 1 })),
    ),
  ];
}

function exploreScreen() {
  const { selected } = app;
  const place = mainParts.findIndex((part) => part.id === selected);
  const following = mainParts[place + 1];
  let next;
  if (!selected) next = nextBox('เริ่มจากชิ้นที่เสียงเจอก่อน', 'ดูแผ่นกรองลม', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองใช้งานดูว่าเกิดอะไรขึ้น', 'ไปขั้นที่ 2: ลองใช้งาน', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro('ไมค์แยกออกมาแล้ว', 'ปลายหนึ่งคือแผ่นกรองลมและแคปซูล อีกปลายคือช่องเสียบสาย แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร'),
    next,
    selected && partDetails(selected),
    el('h3', {}, 'หรือเลือกชิ้นเอง'),
    el(
      'div',
      { class: 'g-list' },
      ...mainParts
        .filter((part) => part.id !== selected)
        .map((part) => choice(partName(part.id), selected ? '' : part.easy, () => showPart(part.id))),
    ),
    partList(selected),
  ];
}

// ชิ้นที่มีภาพเคลื่อนไหวเกี่ยวข้อง: ชื่อในขั้นที่ 2 หรือเรื่องในขั้นที่ 3
const WORKING = {
  pop_filter: 'wind',
  grille: 'direction',
  capsule_dynamic: 'coil',
  shock_absorber: 'tap',
  gain_dial: 'gain',
  mute_control: 'mute',
  chroma_ring: 'mute',
  usb_c: 'usb',
  xlr_out: 'xlr',
  headphones_out: 'headphones',
  edu_audio_electronics: 'full',
  edu_input_stage: 'full',
  edu_adc: 'full',
  edu_dsp: 'full',
  edu_usb_audio: 'full',
  edu_diaphragm: 'coil',
  edu_coil: 'coil',
  edu_magnet: 'coil',
  edu_pickup_axis: 'direction',
  edu_cardioid: 'direction',
  context_voice: 'direction',
  context_usb_plug: 'usb',
  context_computer: 'usb',
  context_xlr_plug: 'xlr',
  context_audio_interface: 'route',
  context_headphone_plug: 'headphones',
  context_headphones: 'headphones',
};

// คำอธิบายชิ้นที่เลือก
function partCard(id) {
  const part = text.components[id];
  const main = mainParts.find((item) => item.id === id);
  const isolated = !!app.materials.isolated;
  return el(
    'div',
    { class: 'g-explain' },
    el('h2', {}, part.name),
    el('p', { class: 'g-alt', lang: 'en' }, english.components[id].name),
    el('p', {}, part.description),
    main && el('p', { class: 'g-soft' }, main.example),
    el(
      'div',
      { class: 'g-row' },
      app.registry.get(id).isolatable &&
        !inScene() &&
        button(isolated ? 'แสดงทุกชิ้น' : 'ดูชิ้นนี้ชิ้นเดียว', () => app.isolate(!isolated), isolated),
      WORKING[id] && button('ดูตอนทำงาน', () => showWorking(WORKING[id])),
    ),
  );
}

// ไปดูภาพเคลื่อนไหวที่เกี่ยวกับชิ้นนั้น
function showWorking(id) {
  const item = presses.find((entry) => entry.id === id);
  go(item ? 'press' : 'work');
  if (item) press(item);
  else watch(id);
}

function partDetails(id) {
  const part = text.components[id];
  const rows = [
    ['หลักการทำงาน', part.principle],
    ['ที่มาของรูปร่าง', part.notice],
  ];
  return more('details', 'อ่านเพิ่มเติม', () =>
    rows.filter(([, body]) => body).flatMap(([title, body]) => [el('h4', {}, title), el('p', {}, body)]),
  );
}

// รายชื่อทุกชิ้น พร้อมช่องค้นหา
function partList(selected) {
  return more('list', `ดูรายชื่อทั้งหมด ${allParts().length} รายการ`, () => {
    const results = el('div', { class: 'g-list' });
    const fill = () => {
      const word = ui.search.trim().toLowerCase();
      const items = [];
      for (const [group, title] of Object.entries(text.groups)) {
        const found = allParts().filter(
          ({ component_group: own, component_id: id }) =>
            own === group && `${partName(id)} ${english.components[id].name}`.toLowerCase().includes(word),
        );
        if (!found.length) continue;
        items.push(el('h4', {}, title));
        for (const { component_id: id } of found)
          items.push(choice(partName(id), '', () => showPart(id), { current: id === selected }));
      }
      results.replaceChildren(...(items.length ? items : [el('p', {}, 'ไม่พบชิ้นส่วนที่ค้นหา')]));
    };
    const search = el('input', {
      class: 'g-search',
      type: 'search',
      placeholder: 'ค้นหาชิ้นส่วน',
      'aria-label': 'ค้นหาชิ้นส่วน',
      oninput: () => {
        ui.search = search.value;
        fill();
      },
    });
    search.value = ui.search;
    fill();
    return [search, results];
  });
}
function pressScreen() {
  return [
    ui.press
      ? el('div', { class: 'g-explain' }, el('h2', {}, ui.press.name), el('p', {}, ui.press.text))
      : intro('ลองใช้ไมค์ดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่ตัวไมค์ จะเห็นว่าเกิดอะไรขึ้น'),
    el('h3', {}, ui.press ? 'กดซ้ำหรือลองปุ่มอื่นได้' : 'กดปุ่มไหนก็ได้'),
    el(
      'div',
      { class: 'g-grid' },
      ...presses.map((item) => button(item.name, () => press(item), ui.press === item)),
    ),
    ui.press
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่าข้างในทำงานกันยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากพูดด้านหน้าก่อน', 'พูดด้านหน้า', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('coil');
        },
      },
      'ดูว่าขดลวดข้างในสร้างไฟฟ้าได้ยังไง',
    ),
  ];
}

function workScreen() {
  const { story } = ui;
  if (!story)
    return [
      intro('อยากรู้เรื่องไหน', 'เลือกหนึ่งข้อ จะมีภาพเคลื่อนไหวพร้อมคำอธิบายทีละขั้น'),
      nextBox('ถ้าไม่รู้จะเลือกอะไร เริ่มจากภาพรวมก่อน', questions[0].ask, () => watch(questions[0].id)),
      el('h3', {}, 'หรือเลือกคำถามเอง'),
      el(
        'div',
        { class: 'g-list' },
        ...questions.slice(1).map((item) => choice(item.ask, item.title, () => watch(item.id))),
      ),
    ];

  const following = questions[questions.indexOf(story) + 1];
  const current = Math.max(0, ui.step);
  const speed = el(
    'select',
    { onchange: () => (ui.speed = Number(speed.value)) },
    ...[
      [0.25, 'ช้ามาก'],
      [0.5, 'ช้า'],
      [1, 'ปกติ'],
      [1.5, 'เร็ว'],
      [2, 'เร็วมาก'],
    ].map(([value, name]) => el('option', { value }, name)),
  );
  speed.value = ui.speed;
  speed.dataset.key = 'speed';
  return [
    el(
      'div',
      { class: 'g-explain' },
      el('h2', {}, story.ask),
      el('p', { class: 'g-alt' }, `ขั้นที่ ${current + 1} จาก ${story.captions.length}`),
      el(
        'ol',
        { class: 'g-captions' },
        ...story.captions.map((line, i) => el('li', { 'aria-current': i === current && 'step' }, line)),
      ),
    ),
    el(
      'div',
      { class: 'g-row' },
      button(ui.playing ? 'หยุดภาพ' : 'เล่นต่อ', togglePlay),
      button('ดูใหม่อีกรอบ', () => {
        ui.playing = true;
        enterStep(0);
      }),
    ),
    following
      ? nextBox('ดูจนเข้าใจแล้ว ไปเรื่องต่อไปได้เลย', `ต่อไป: ${following.ask}`, () => watch(following.id))
      : nextBox('ดูครบทุกเรื่องแล้ว', 'กลับบทเรียน', goBack),
    el(
      'div',
      { class: 'g-row' },
      button('เลือกเรื่องอื่น', () => go('work')),
    ),
    el('label', { class: 'g-speed' }, 'ความเร็ว', speed),
  ];
}

function togglePlay() {
  ui.playing = !ui.playing;
  app.paused = !ui.playing;
  render();
  // ปุ่มเปลี่ยนชื่อหลังกด จึงต้องคืนโฟกัสเอง
  panel.querySelector('.g-row .g-btn')?.focus();
}
/* ---------- แถบแสดงการทำงาน: ความหมายของเส้น และสถานะของไมค์ ---------- */

const FLOW_COLOR = '#2460ed';

// แต่ละแบบคืนแถว [ชื่อ, ค่า, เน้นหรือไม่] อ่านจากโมเดลทุกครั้งที่ภาพขยับ
const LEVEL = { low: 'เบาเกินไป', target: 'พอดี', peak: 'ดังเกินไป' };
const RING = { off: 'ไม่ติด', ready: 'สีเขียว', muted: 'สีแดง', peak: 'สีส้ม' };
const PLUG = {
  idle: 'ยังไม่ได้เสียบ',
  moving: 'กำลังเสียบ',
  bad: 'เข้าไม่ได้',
  usb: 'USB-C เข้าแล้ว',
  xlr: 'XLR เข้าแล้ว',
  hp: 'หูฟังเข้าแล้ว',
};
const percent = (value) => `${Math.round(value * 100)} จาก 100`;
const readings = {
  voice: () => {
    const { voice, zone } = app.meter;
    return [
      ['เสียงที่เข้าไมค์', percent(voice)],
      ['ระดับเสียง', voice < 0.02 ? 'แทบไม่เข้า' : LEVEL[zone], zone === 'target'],
    ];
  },
  output: () => {
    const { voice, out, room, zone } = app.meter;
    const { muted } = app.audio;
    return [
      ['เสียงพูด', percent(voice)],
      ['เสียงรอบข้าง', percent(room)],
      ['เสียงที่ส่งออก', muted ? 'ปิดอยู่' : `${percent(out)} ${LEVEL[zone]}`, !muted && zone === 'target'],
      ['วงแหวนไฟ', RING[app.ring]],
    ];
  },
  noise: () => {
    const { act } = app;
    const bare = app.mech.filterOff;
    return [
      ['แผ่นกรอง', bare ? 'ถอดออก' : 'ติดอยู่'],
      ['ลมที่ถึงแคปซูล', act === 'burst' ? (bare ? 'มาก' : 'น้อย') : 'ไม่มี', act === 'burst' && !bare],
      ['แรงสั่นที่แคปซูล', act === 'tap' ? 'เหลือน้อย' : 'ไม่มี', act === 'tap'],
    ];
  },
  plug: () => {
    const { msg } = app.io ?? { msg: 'idle' };
    return [
      ['สาย', PLUG[msg] ?? PLUG.idle, ['usb', 'xlr', 'hp'].includes(msg)],
      ['วงแหวนไฟ', RING[app.ring]],
    ];
  },
  coil: () => {
    const { x, e } = app.cap?.state ?? { x: 0, e: 1 };
    const speed = Math.abs(e);
    return [
      ['ขดลวด', Math.abs(x) < 0.25 ? 'ผ่านตรงกลาง' : speed < 0.25 ? 'หยุดที่ปลายสุด' : 'กำลังขยับ'],
      ['แรงดันไฟฟ้า', speed > 0.95 ? 'สูงสุด' : speed < 0.25 ? 'ใกล้ศูนย์' : 'ปานกลาง', speed > 0.95],
    ];
  },
};

let status;
function drawDemo() {
  const box = byId('g-demo');
  const now = ui.story ? stories[ui.story.id] : ui.press && pressActions[ui.press.id];
  const show = !!now;
  const resized = box.hidden === show;
  box.hidden = !show;
  if (resized) fitView();
  const name = now && (now.status ?? 'flows');
  if (!show || box.dataset.name === name) return drawStatus();
  box.dataset.name = name;
  status = null;
  if (now.status) {
    const rows = readings[name]().map(([label]) => [label, el('b', {})]);
    status = { name, cells: rows.map(([, cell]) => cell) };
    box.replaceChildren(el('div', { class: 'k-gauge' }, ...rows.map(([label, cell]) => el('div', {}, label, cell))));
  } else
    box.replaceChildren(
      el(
        'div',
        { class: 'g-demo__key' },
        el('strong', {}, 'การทำงานข้างใน'),
        el('ul', { class: 'flows' }, el('li', { style: `--c:${FLOW_COLOR}` }, 'เสียงและสัญญาณ')),
        el('p', {}, 'เส้นทางไม่ใช่วงจรจริง และเวลาถูกทำให้ช้าลงเพื่อให้ดูทัน'),
      ),
    );
  drawStatus();
}

function drawStatus() {
  if (!status || byId('g-demo').hidden) return;
  readings[status.name]().forEach(([, value, hit], i) => {
    const cell = status.cells[i];
    if (cell.textContent !== value) cell.textContent = value;
    cell.dataset.hit = !!hit;
  });
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

const SCENE_VIEW = {
  place: 'place_wide',
  gain: 'dial_lesson',
  mute: 'dial_lesson',
  filter: 'filter_lesson',
  connect: 'connect_lesson',
};
let slider;
function resetCamera() {
  if (app.section) app.frameSection();
  else if (ui.near) app.focus(ui.near, [0.25, 0.1, 1], 0.8);
  else app.camera.goTo(SCENE_VIEW[app.lesson] ?? (app.explosion.target > 0.3 ? 'exploded' : 'hero'));
}

function buildTools() {
  byId('g-view').append(
    button('หมุนกลับที่เดิม', resetCamera),
    button('ย้ายมาตรงกลาง', () =>
      app.selected && !inScene() ? lookAt(app.selected) : resetCamera(),
    ),
  );
  slider = el('input', {
    type: 'range',
    min: 0,
    max: 100,
    'aria-label': 'ระยะแยกชิ้นส่วน',
    oninput: () => {
      app.scrub(slider.valueAsNumber / 100);
      applyLook();
    },
  });
  byId('g-split').append(
    button('ประกอบกลับ', () => split(0)),
    slider,
    button('แยกออก', () => split(1)),
  );
  syncSplit();
}

function split(amount) {
  app.explodeTo(amount);
  applyLook();
}

function syncSplit() {
  if (!slider.matches(':active')) slider.value = Math.round(app.explosion.value * 100);
  slider.style.setProperty('--fill', `${slider.value}%`);
}

// ใช้คีย์บอร์ดหมุนและซูมโมเดล
function buildKeyboardControl() {
  app.canvas.addEventListener('keydown', (event) => {
    const { camera, controls } = app.camera;
    const view = camera.position.clone().sub(controls.target);
    const turn = { ArrowLeft: -0.14, ArrowRight: 0.14 }[event.key];
    const tilt = { ArrowUp: 0.1, ArrowDown: -0.1 }[event.key];
    const zoom = { '+': 0.88, '=': 0.88, '-': 1.14 }[event.key];
    if (turn) view.applyAxisAngle(camera.up, turn);
    else if (tilt) view.y += view.length() * tilt;
    else if (zoom) view.multiplyScalar(zoom);
    else return;
    event.preventDefault();
    Object.assign(app.camera, { move: null, userMoved: true, current: null });
    camera.position.copy(controls.target).add(view);
    app.dirty = true;
  });
}

function buildSettings() {
  const select = (label, options, value, change) => {
    const node = el(
      'select',
      { onchange: () => change(node.value) },
      ...options.map(([id, name]) => el('option', { value: id }, name)),
    );
    node.value = value;
    return el('label', {}, label, node);
  };
  const check = (label, value, change) => {
    const node = el('input', { type: 'checkbox', onchange: () => change(node.checked) });
    node.checked = value;
    return el('label', {}, label, node);
  };
  const views = [
    ['hero', 'มุมเฉียง'],
    ['front', 'ด้านหน้า'],
    ['rear', 'ด้านหลัง'],
    ['left', 'ด้านซ้าย'],
    ['right', 'ด้านขวา'],
    ['top', 'ด้านบน'],
    ['bottom', 'ด้านล่าง'],
  ];
  const modes = [
    ['solid', 'ปกติ'],
    ['transparent', 'ตัวเครื่องใส'],
    ['xray', 'เอกซเรย์'],
    ['cutaway', 'ผ่าครึ่ง'],
  ];
  const floats = [
    ['off', 'ปิด'],
    ['subtle', 'เบา'],
    ['normal', 'ปกติ'],
    ['cinematic', 'มาก'],
  ];
  const lights = [
    ['clean_engineering', 'สตูดิโอ'],
    ['premium_dark', 'เข้ม'],
    ['macro_electronics', 'ส่องตรวจ'],
  ];
  const qualities = [
    ['high', 'สูง'],
    ['balanced', 'สมดุล'],
    ['low', 'ประหยัด'],
  ];
  const fill = () =>
    byId('g-settings').replaceChildren(
      select('มุมมอง', views, app.camera.current, (id) => {
        if (inScene()) go(ui.mode);
        app.camera.goTo(id);
      }),
      select('การแสดงผล', modes, ui.look, (id) => {
        ui.look = id;
        if (id === 'cutaway') {
          if (inScene() || app.explosion.target > 0) app.explodeTo(0, { camera: false });
          app.camera.goTo('front');
        }
        applyLook();
      }),
      select('การลอย', floats, app.floating.level, (id) => app.floating.setLevel(id)),
      select('แสง', lights, ui.light, (id) => {
        ui.light = id;
        setLight(id);
      }),
      select('คุณภาพภาพ', qualities, app.level, (id) =>
        app.setLevel(id).catch((error) => {
          console.error(error);
          byId('g-hint').textContent = 'เปลี่ยนคุณภาพภาพไม่สำเร็จ';
        }),
      ),
      check('หมุนอัตโนมัติ', app.camera.controls.autoRotate, (on) => {
        app.camera.controls.autoRotate = on;
        app.dirty = true;
      }),
      check('แสดงชื่อชิ้นส่วน', ui.labels, (on) => {
        ui.labels = on;
        render();
      }),
      check('ลดการเคลื่อนไหว', !!app.reduced, (on) => {
        app.setReduced(on);
        if (!on) app.floating.setLevel('subtle');
        fill();
      }),
      button('เริ่มใหม่ทั้งหมด', resetAll),
    );
  fill();
  byId('g-settings').addEventListener('beforetoggle', (event) => event.newState === 'open' && fill());
}
/* ---------- สิ่งที่วางทับโมเดล: วงกลม ป้ายชื่อ และเส้นข้อมูล ---------- */

// กล่องล้อมชิ้นส่วน หน่วยมิลลิเมตร จำรายการชิ้นไว้เพราะเรียกทุกภาพ
const partRecords = new Map();
function boxOf(id) {
  if (app.registry.inSection(id) || app.registry.inContext(id)) return app.box(id);
  if (!partRecords.has(id)) {
    const own = app.batches.records.filter((record) => app.materials.belongs(record, id, app.registry));
    partRecords.set(id, new Set(own));
  }
  const own = partRecords.get(id);
  return app.batches.bounds((record) => own.has(record)) ?? new THREE.Box3();
}

// ตำแหน่งบนจอของจุดในโมเดล
function onScreen(point) {
  const p = point.clone().project(app.camera.camera);
  return {
    x: ((p.x + 1) / 2) * app.canvas.clientWidth,
    y: ((1 - p.y) / 2) * app.canvas.clientHeight,
    seen: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1,
  };
}
// ตำแหน่งวงกลมบนชิ้น (0 ถึง 1 ตามแกน x y z) ไม่ใส่คือกลางชิ้น
const SPOT_AT = {};
function spotPoint(id) {
  const { min, max } = boxOf(id);
  const at = SPOT_AT[id] ?? [0.5, 0.5, 0.5];
  return new THREE.Vector3(
    min.x + (max.x - min.x) * at[0],
    min.y + (max.y - min.y) * at[1],
    min.z + (max.z - min.z) * at[2],
  );
}
let spots = [];
function drawSpots() {
  const { selected } = app;
  spots = [];
  if (ui.mode === 'explore' && !app.materials.isolated && !inScene())
    for (const { id } of mainParts)
      if (id !== selected)
        spots.push({
          id,
          node: el('button', {
            type: 'button',
            title: partName(id),
            'aria-label': `ดู${partName(id)}`,
            onclick: () => showPart(id),
          }),
        });
  // ฉากพิเศษมีป้ายชื่อข้างโมเดลอยู่แล้ว
  if (selected && !inScene())
    spots.push({ id: selected, tag: true, node: el('p', {}, el('span', {}, partName(selected))) });
  byId('g-spots').replaceChildren(...spots.map((spot) => spot.node));
}

// ชื่อที่แสดงเมื่อเปิด "แสดงชื่อชิ้นส่วน" ในหน้าตั้งค่า
const NAMED = ['pop_filter', 'grille', 'capsule_dynamic', 'mic_body', 'edu_audio_electronics', 'rear_plate', 'stand_base'];
let labels = [];
function drawLabels() {
  // ตอนดูชิ้นใกล้ ๆ ซ่อนป้ายของภาพขยายที่อยู่นอกจอ
  byId('labels').classList.toggle('off', !!app.selected && !inScene());
  labels = (ui.labels && !inScene() ? NAMED : [])
    .filter((id) => id !== app.selected)
    .map((id) => ({ id, line: el('i', {}), name: el('span', {}, partName(id)) }));
  byId('k-labels').replaceChildren(...labels.flatMap(({ line, name }) => [line, name]));
}

let drawn = '';
function drawOverlay() {
  const apart = app.explosion.value;
  for (const { id, tag, node } of spots) {
    const { x, y, seen } = onScreen(spotPoint(id));
    node.hidden = (!tag && apart < 0.6) || !seen;
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  // ป้ายวางเหนือชิ้น มีเส้นลากลงมา ถ้าชนป้ายก่อนหน้าให้ขยับขึ้นอีกชั้น
  const width = app.canvas.clientWidth;
  const placed = [];
  for (const { id, line, name } of labels) {
    const { x, y, seen } = onScreen(spotPoint(id));
    line.hidden = name.hidden = !seen;
    if (!seen) continue;
    const w = name.offsetWidth;
    const left = Math.min(Math.max(8, x - w / 2), width - w - 8);
    let top = Math.max(62, y - 86);
    while (placed.some((p) => left < p.left + p.w + 6 && left + w + 6 > p.left && Math.abs(top - p.top) < 34))
      top -= 36;
    placed.push({ left, top, w });
    const [dx, dy] = [x - (left + w / 2), y - (top + 30)];
    name.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    line.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`;
    line.style.transform = `translate(${(left + w / 2).toFixed(1)}px, ${(top + 30).toFixed(1)}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }

  const svg = byId('k-flow');
  const lines = (ui.flows?.() ?? []).map((points) => [FLOW_COLOR, flowLine(points)]);
  const now = lines.map(([color]) => color).join();
  if (now !== drawn || svg.childElementCount !== lines.length * 2) {
    drawn = now;
    svg.innerHTML = lines.map(([color]) => `<path class="k-under"/><path style="--c:${color}"/>`).join('');
  }
  lines.forEach(([, d], i) => {
    svg.children[i * 2].setAttribute('d', d);
    svg.children[i * 2 + 1].setAttribute('d', d);
  });
  svg.toggleAttribute('data-still', !ui.playing || !!app.reduced);
}
// เส้นลากผ่านจุดยึดในโมเดล ไม่ใช่ลายวงจรจริง
function flowLine(points) {
  return points
    .map(onScreen)
    .map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
}

/* ---------- ตัวช่วย ---------- */

const partName = (id) => text.components[id].name;

const allParts = () => app.registry.list;

const button = (label, onclick, pressed) =>
  el(
    'button',
    {
      type: 'button',
      class: 'g-btn',
      'data-key': label,
      'aria-pressed': pressed === undefined ? null : String(!!pressed),
      onclick,
    },
    label,
  );

const choice = (title, about, onclick, { number, current } = {}) =>
  el(
    'button',
    { type: 'button', class: 'g-choice', 'data-key': title, 'aria-current': current && 'true', onclick },
    number && el('i', {}, String(number)),
    el('span', {}, el('b', {}, title), about && el('small', {}, about)),
  );

// กล่องพับ จำไว้ว่าเปิดอยู่หรือไม่ เนื้อหาสร้างเมื่อเปิด
function more(key, title, content) {
  const body = el('div', {});
  const node = el(
    'details',
    { class: 'g-more', open: !!ui.open[key] },
    el('summary', { 'data-key': key }, title),
    body,
  );
  const fill = () => body.replaceChildren(...content());
  if (ui.open[key]) fill();
  node.ontoggle = () => {
    if (!node.isConnected || node.open === !!ui.open[key]) return; // กล่องเก่าที่ถูกแทนแล้วไม่นับ
    ui.open[key] = node.open;
    if (node.open) fill();
  };
  return node;
}

// สร้างแท็ก HTML: el('p', { class: 'x' }, 'ข้อความ')
function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') node[key] = value;
    else if (value !== false && value !== null && value !== undefined)
      node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((child) => child || child === 0));
  return node;
}
