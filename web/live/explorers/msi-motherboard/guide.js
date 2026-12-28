// หน้าจอพาดูเมนบอร์ดทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer, KEYS } from './js/Explorer.js';
import { TARGETS, readiness, where } from './js/board.js';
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
    app.targetName = (id) => PORT_NAMES[id] ?? partName(TARGETS[id]); // ชื่อช่องขณะกำลังใส่ชิ้นส่วน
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

// ฉากพิเศษคือฉากประกอบ ภาพเทียบรูปทรง และแผ่นวงจรขยาย ฉากเหล่านี้กำหนดการแสดงผลเอง
const inScene = () => !!app.lesson || !!app.key || app.section;

function applyLook() {
  if (inScene()) return;
  const look = ui.story || ui.press ? 'solid' : ui.look;
  app.look(look === 'cutaway' ? 'solid' : look);
  app.cut(look === 'cutaway' && app.explosion.target < 0.3); // ผ่าครึ่งได้เฉพาะตอนประกอบอยู่
}

// ชิ้นนี้ต้องดูในฉากไหน ไม่มีฉากคือดูที่ตัวบอร์ด
function sceneOf(id) {
  if (app.registry.inSection(id)) return 'layers';
  return app.registry.inContext(id) ? app.registry.get(id).used_in : null;
}
// ฉากที่ขึ้นต้นด้วย key: คือภาพเทียบรูปทรงของชิ้นกับช่อง
const sceneNow = () => (app.section ? 'layers' : app.key ? `key:${app.key}` : app.lesson);
const loadScene = (name) => (name?.startsWith('key:') ? app.setKey(name.slice(4)) : app.setLesson(name));
// ช่องที่ไม่ได้เป็นชิ้นส่วนแยก
const PORT_NAMES = {
  drive_data: 'ช่องข้อมูลของไดรฟ์',
  drive_power: 'ช่องไฟของไดรฟ์',
  gpu_out: 'ช่อง HDMI ของการ์ดจอ',
};

/* คำสั่งประกอบ ทุกคำสั่งผ่านการตรวจใน js/board.js ชิ้นที่ใส่ไม่ได้จะถูกยกกลับเอง */
const insert = (part, target) => {
  app.pickUp(part);
  app.place(target);
};
const latches = (open) => ['top', 'bottom'].forEach((end) => app.setLatch(`dimma1_latch_${end}`, open));
const turnCpu = () => [1, 2, 3].forEach(() => app.rotatePart());
// ทำให้เสร็จทันที ใช้เตรียมฉากก่อนเริ่ม
const atOnce = (...actions) => {
  actions.forEach((action) => action());
  app.build.finish();
};
// จอที่มีภาพจะปรากฏเมื่อต่อสายแล้วเท่านั้น
const reveal = {
  context_display_on: () => atOnce(() => insert('context_plug_hdmi', 'rear_hdmi')),
};

// เปิดฉาก คืนค่า false ถ้าเปิดไม่ได้ หรือผู้ใช้เปลี่ยนไปเรื่องอื่นระหว่างรอโหลด
async function openScene(name) {
  const mine = (ui.busy = Symbol(name));
  try {
    await loadScene(name);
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
    reveal[id]?.();
  } else if (inScene()) app.explodeTo(1);
  app.select(id);
  if (!scene) lookAt(id);
}

// ทิศที่กล้องมองแต่ละชิ้น ไม่ใส่คือมองเฉียงจากด้านบน
const FROM_ABOVE = [-0.35, 1, 0.75];
const REAR = [-1, 0.45, 0.35];
const UNDER = [-0.3, -1, 0.5];
const viewOf = (id) => (id === 'socket_backplate' ? UNDER : id.startsWith('rear_') ? REAR : FROM_ABOVE);
// เผื่อพื้นที่รอบชิ้น ชิ้นใหญ่เผื่อน้อยกว่า
const WIDE = { board_root: 1, pcb_main: 1, smd_passives: 1, dimma1: 1, dimmb1: 1, pci_e2: 1 };
const lookAt = (id) => app.focus(id, viewOf(id), WIDE[id] ?? 1.7);

// แตะที่โมเดล แตะที่ว่างในฉากพิเศษคือกลับไปที่ตัวบอร์ด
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
/* ---------- ขั้นที่ 2: ลองประกอบ ---------- */

// scene คือฉากที่เปิด before คือสิ่งที่ทำไว้ก่อนเริ่ม do คือสิ่งที่เกิดตามเวลา (วินาที) status คือสิ่งที่แสดงในแถบล่าง
const seatCpu = [
  () => app.setLever(true),
  () => app.pickUp('context_cpu'),
  turnCpu,
  () => app.place('socket_am4'),
  () => app.setLever(false),
];
const pressActions = {
  cpu: {
    scene: 'cpu',
    status: 'cpu',
    do: [
      [1.6, () => app.setLever(true)],
      [2.6, () => app.pickUp('context_cpu')],
      [3.4, turnCpu],
      [4.6, () => app.place('socket_am4')],
      [6.8, () => app.setLever(false)],
    ],
  },
  wrong_cpu: {
    scene: 'cpu',
    status: 'cpu',
    before: [() => app.setLever(true)],
    do: [[1.6, () => insert('context_cpu_am5', 'socket_am4')]],
  },
  cooler: {
    scene: 'cpu',
    status: 'cooler',
    before: seatCpu,
    do: [
      [1.6, () => insert('context_cooler', 'retention')],
      [4, () => insert('context_plug_cpufan', 'cpu_fan1')],
    ],
  },
  ram: {
    scene: 'ram',
    status: 'ram',
    do: [
      [1.6, () => latches(true)],
      [2.6, () => app.pickUp('context_ram_a')],
      [3.4, () => app.rotatePart()],
      [4.4, () => app.place('dimma1')],
    ],
  },
  ram_flip: {
    scene: 'ram',
    status: 'ram',
    before: [() => latches(true)],
    do: [[1.6, () => insert('context_ram_a', 'dimma1')]],
  },
  ddr5: {
    scene: 'ram',
    status: 'ram',
    before: [() => latches(true)],
    do: [[1.6, () => insert('context_ram_ddr5', 'dimma1')]],
  },
  m2: {
    scene: 'storage',
    status: 'm2',
    do: [
      [1.6, () => app.setScrew(false)],
      [2.8, () => insert('context_ssd', 'm2_1')],
      [5, () => app.setScrew(true)],
    ],
  },
  sata: {
    scene: 'storage',
    status: 'sata',
    do: [
      [1.6, () => insert('context_plug_sata_data', 'sata1')],
      [3.6, () => insert('context_plug_sata_drive', 'drive_data')],
      [5.6, () => insert('context_plug_sata_power', 'drive_power')],
    ],
  },
  card: { scene: 'card', status: 'card', do: [[1.6, () => insert('context_gpu', 'pci_e2')]] },
  wrong_slot: { scene: 'card', status: 'card', do: [[1.6, () => insert('context_gpu', 'pci_e1')]] },
  power: {
    scene: 'wiring',
    status: 'power',
    do: [
      [1.6, () => insert('context_plug_atx24', 'atx_pwr1')],
      [3.8, () => insert('context_plug_cpu4', 'cpu_pwr1')],
    ],
  },
  wrong_plug: {
    scene: 'wiring',
    status: 'power',
    do: [[1.6, () => insert('context_plug_pcie8', 'cpu_pwr1')]],
  },
  screen: {
    scene: 'display',
    status: 'display',
    do: [[1.6, () => insert('context_plug_hdmi', 'rear_hdmi')]],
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
  if (action.before) atOnce(...action.before);
  Object.assign(ui, { time: 0, todo: [...action.do] });
}

/* ---------- ขั้นที่ 3: ภาพเคลื่อนไหวพร้อมคำอธิบาย ---------- */

// steps ต้องตรงกับ captions ใน guide-text.js
// scene = ฉาก ไม่ใส่คือบอร์ดเปล่า, near = เลื่อนกล้องเข้าใกล้ชิ้นนี้, layer = ชั้นที่เน้นในแผ่นวงจร, run = สิ่งที่ทำเมื่อเริ่มขั้น
// paths = เส้นที่วิ่ง ชื่อตรงกับ metadata/signal_paths.json, status = สิ่งที่แสดงในแถบล่าง
const flowsOf = (names) => () =>
  names.map((name) => [0, -1].map((end) => app.anchors.pathPoints(name).at(end)));
const hdmiTo = (graphics, target) => () =>
  atOnce(
    () => app.restart(),
    () => app.setProfile(graphics ? 'graphics' : 'no_graphics'),
    () => insert('context_plug_hdmi', target),
  );
const stories = {
  full: {
    flowName: 'ข้อมูล',
    steps: [
      { seconds: 8, flows: flowsOf(['memory_a', 'memory_b', 'graphics_slot', 'm2_drive']) },
      { seconds: 8, flows: flowsOf(['chipset_link', 'slot_x1', 'sata_1', 'sata_2', 'sata_3', 'sata_4']) },
      { seconds: 8, flows: flowsOf(['rear_usb3', 'chipset_link', 'rear_usb2']) },
    ],
  },
  supply: {
    flowName: 'ไฟฟ้า',
    steps: [
      { seconds: 7, flows: flowsOf(['main_power']) },
      { seconds: 7, near: 'vrm_inductors', flows: flowsOf(['cpu_power_in']) },
      { seconds: 7, near: 'vrm_inductors', flows: flowsOf(['cpu_power_out']) },
    ],
  },
  keys: {
    status: 'keys',
    steps: ['am4', 'dimm', 'm2', 'pcie'].map((name) => ({ seconds: 7, scene: `key:${name}` })),
  },
  display: {
    status: 'display',
    steps: [
      { seconds: 7, scene: 'display', run: hdmiTo(true, 'rear_hdmi') },
      { seconds: 7, scene: 'display', run: hdmiTo(false, 'rear_hdmi') },
      { seconds: 7, scene: 'display', run: hdmiTo(false, 'gpu_out') },
    ],
  },
  missing: {
    status: 'missing',
    steps: [
      { seconds: 6, scene: 'review', run: () => app.setCase('missing_power') },
      { seconds: 6, scene: 'review', run: () => app.fix('no_cpu4') },
      { seconds: 6, scene: 'review', run: () => app.fix('no_cpufan') },
      { seconds: 7, scene: 'review' },
    ],
  },
  layers: {
    status: 'layers',
    steps: ['edu_mask_top', 'edu_copper_1', 'edu_core', 'edu_vias'].map((layer) => ({
      seconds: 7,
      scene: 'layers',
      layer,
    })),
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
  const scene = step.scene ?? null;
  if (sceneNow() !== scene) {
    if (!(await openScene(scene))) return;
    ui.near = null;
  }
  step.run?.();
  // กล้องขยับเฉพาะเมื่อขั้นนี้ดูคนละที่กับขั้นก่อน
  if (step.near !== ui.near) {
    ui.near = step.near;
    resetCamera();
  }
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
  if (ui.mode === 'home') return 'นี่คือเมนบอร์ดที่เราจะสำรวจกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  if (app.section) return 'แผ่นวงจรตัวอย่างแบบขยาย';
  return ui.flows ? 'ดูเส้นที่วิ่งบนโมเดล' : 'ดูที่เมนบอร์ด';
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
      'มาดูว่าเมนบอร์ดทำหน้าที่อะไร',
      'เมนบอร์ดคือแผงที่ทุกชิ้นในคอมพิวเตอร์มาต่อรวมกัน หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ลองใส่ผิดได้ ไม่มีอะไรเสียหาย',
    ),
    nextBox('กดปุ่มนี้ แล้วชิ้นที่ถอดได้จะลอยขึ้นจากบอร์ด', 'เริ่มขั้นที่ 1: ดูบนบอร์ด', () => go('explore')),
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
  if (!selected) next = nextBox('เริ่มจากที่วางซีพียูก่อน', 'ดูซ็อกเก็ต AM4', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองใส่ชิ้นส่วนลงบนบอร์ด', 'ไปขั้นที่ 2: ลองประกอบ', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro('ชิ้นที่ถอดได้ลอยขึ้นแล้ว', 'ช่องและขั้วต่อยังอยู่ที่เดิม เพราะบัดกรีติดกับแผ่น แตะจุดไหนก็ได้เพื่ออ่านว่าจุดนั้นทำอะไร'),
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
  ...Object.fromEntries(['sata1', 'sata2', 'sata3', 'sata4'].map((id) => [id, 'sata'])),
  ...Object.fromEntries(
    ['rear_usb3_1', 'rear_usb3_2', 'rear_usb3_3', 'rear_usb3_4'].map((id) => [id, 'full']),
  ),
  ...Object.fromEntries(
    ['inductors', 'mosfets', 'capacitors', 'controller'].map((id) => [`vrm_${id}`, 'supply']),
  ),
  board_root: 'full',
  pcb_main: 'layers',
  socket_am4: 'cpu',
  socket_slider: 'cpu',
  socket_lever: 'cpu',
  retention_top: 'cooler',
  retention_bottom: 'cooler',
  dimma1: 'ram',
  dimma1_latch_top: 'ram',
  dimma1_latch_bottom: 'ram',
  dimmb1: 'ram',
  dimmb1_latch_top: 'ram',
  dimmb1_latch_bottom: 'ram',
  pci_e1: 'wrong_slot',
  pci_e2: 'card',
  pci_e2_latch: 'card',
  m2_1: 'm2',
  m2_standoff_80: 'm2',
  m2_screw: 'm2',
  chipset_a520: 'full',
  heatsink_a520: 'full',
  atx_pwr1: 'power',
  cpu_pwr1: 'power',
  cpu_fan1: 'cooler',
  rear_usb2_1: 'full',
  rear_usb2_2: 'full',
  rear_hdmi: 'screen',
  context_cpu: 'cpu',
  context_cpu_am5: 'wrong_cpu',
  context_cooler: 'cooler',
  context_plug_cpufan: 'cooler',
  context_ram_a: 'ram',
  context_ram_b: 'ram',
  context_ram_ddr5: 'ddr5',
  context_ssd: 'm2',
  context_sata_drive: 'sata',
  context_plug_sata_data: 'sata',
  context_plug_sata_drive: 'sata',
  context_plug_sata_power: 'sata',
  context_gpu: 'card',
  context_plug_atx24: 'power',
  context_plug_cpu4: 'power',
  context_plug_pcie8: 'wrong_plug',
  context_psu: 'power',
  context_plug_hdmi: 'screen',
  context_display: 'display',
  context_display_on: 'display',
  context_display_off: 'display',
  context_case_tray: 'missing',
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
      : intro('ลองประกอบดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่บอร์ด บางปุ่มตั้งใจใส่ผิดเพื่อให้เห็นว่าทำไมใส่ไม่ลง'),
    el('h3', {}, ui.press ? 'กดซ้ำหรือลองปุ่มอื่นได้' : 'กดปุ่มไหนก็ได้'),
    el(
      'div',
      { class: 'g-grid' },
      ...presses.map((item) => button(item.name, () => press(item), ui.press === item)),
    ),
    ui.press
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่าชิ้นส่วนคุยกันยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากชิ้นสำคัญที่สุดก่อน', 'ใส่ซีพียู', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('keys');
        },
      },
      'ดูว่ารูปทรงของช่องช่วยกันใส่ผิดได้ยังไง',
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
/* ---------- แถบแสดงการทำงาน: ความหมายของเส้น และสถานะของการประกอบ ---------- */

const FLOW_COLOR = '#2460ed';

// แต่ละแบบคืนแถว [ชื่อ, ค่า, เน้นหรือไม่] อ่านจากโมเดลทุกครั้งที่ภาพขยับ
const KEY_ROWS = {
  am4: [
    ['ชิ้นส่วน', 'ซีพียู AM4'],
    ['จุดที่ต้องตรง', 'มุมสีทอง', true],
  ],
  dimm: [
    ['ชิ้นส่วน', 'แรม DDR4'],
    ['จุดที่ต้องตรง', 'รอยบาก', true],
  ],
  m2: [
    ['ชิ้นส่วน', 'ไดรฟ์ M.2'],
    ['จุดที่ต้องตรง', 'รอยบาก', true],
  ],
  pcie: [
    ['ชิ้นส่วน', 'การ์ดจอ'],
    ['จุดที่ต้องตรง', 'ความยาวช่อง', true],
  ],
};
// ผลของชิ้นที่กำลังใส่: ยังไม่ได้ใส่ กำลังใส่ เข้าที่แล้ว หรือใส่ไม่ได้
function seat(name, ...parts) {
  const { state, msg, held, n } = app.build;
  const part = parts.find((id) => held === id || msg?.part === id || where(state, id)) ?? parts[0];
  if (n[part].queue.length) return [name, 'กำลังใส่'];
  if (msg?.part === part && msg.ok === false) return [name, 'ใส่ไม่ได้'];
  if (held === part) return [name, 'กำลังใส่'];
  return where(state, part) ? [name, 'เข้าที่แล้ว', true] : [name, 'ยังไม่ได้ใส่'];
}
const state = () => app.build.state;
const readings = {
  cpu: () => [['ก้านล็อก', state().lever ? 'เปิดอยู่' : 'ล็อกอยู่'], seat('ซีพียู', 'context_cpu', 'context_cpu_am5')],
  cooler: () => [seat('ชุดระบายความร้อน', 'context_cooler'), seat('สายพัดลม', 'context_plug_cpufan')],
  ram: () => [
    ['สลัก', state().latches.dimma1_latch_top ? 'เปิดอยู่' : 'ปิดอยู่'],
    seat('แรม', 'context_ram_a', 'context_ram_ddr5'),
  ],
  m2: () => [['สกรู', state().screw ? 'ขันอยู่' : 'ถอดออก'], seat('ไดรฟ์ M.2', 'context_ssd')],
  sata: () => [
    seat('สายฝั่งบอร์ด', 'context_plug_sata_data'),
    seat('สายฝั่งไดรฟ์', 'context_plug_sata_drive'),
    seat('สายไฟ', 'context_plug_sata_power'),
  ],
  card: () => [seat('การ์ดจอ', 'context_gpu')],
  power: () => [
    seat('ไฟหลัก 24 พิน', 'context_plug_atx24'),
    seat('ไฟซีพียู 4 พิน', 'context_plug_cpu4', 'context_plug_pcie8'),
  ],
  display: () => {
    const { profile, installed } = state();
    const at = installed.rear_hdmi ? 'เมนบอร์ด' : installed.gpu_out ? 'การ์ดจอ' : 'ยังไม่ได้เสียบ';
    return [
      ['กราฟิกในซีพียู', profile === 'graphics' ? 'มี' : 'ไม่มี'],
      ['สายจอเสียบที่', at],
      ['จอภาพ', app.build.lit ? 'มีภาพ' : 'ไม่มีภาพ', app.build.lit],
    ];
  },
  missing: () => {
    const { installed } = state();
    const left = readiness(state()).filter((item) => item.level === 'need').length;
    return [
      ['ไฟซีพียู', installed.cpu_pwr1 ? 'เสียบแล้ว' : 'ยังไม่ได้เสียบ', !!installed.cpu_pwr1],
      ['สายพัดลม', installed.cpu_fan1 ? 'เสียบแล้ว' : 'ยังไม่ได้เสียบ', !!installed.cpu_fan1],
      ['ยังขาด', `${left} จุด`, !left],
    ];
  },
  keys: () => KEY_ROWS[app.key] ?? KEY_ROWS.am4,
  layers: () => [
    ['ชั้นที่เน้น', app.cap && ui.story ? partName(stories.layers.steps[ui.step].layer) : '', true],
    ['ตัวอย่าง', 'แผ่นสี่ชั้นทั่วไป'],
  ],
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
  // ฉากประกอบยังโหลดไม่เสร็จ
  if (now.status && !app.build && !['keys', 'layers'].includes(name)) {
    box.dataset.name = '';
    return;
  }
  if (now.status) {
    const rows = readings[name]().map(([label]) => [label, el('b', {})]);
    status = { name, cells: rows.map(([, cell]) => cell) };
    box.replaceChildren(
      el('div', { class: 'k-gauge' }, ...rows.map(([label, cell]) => el('div', {}, label, cell))),
    );
  } else
    box.replaceChildren(
      el(
        'div',
        { class: 'g-demo__key' },
        el('strong', {}, 'การทำงานข้างใน'),
        el('ul', { class: 'flows' }, el('li', { style: `--c:${FLOW_COLOR}` }, now.flowName)),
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

let slider;
function resetCamera() {
  if (app.section) app.frameSection();
  else if (ui.near) app.focus(ui.near, FROM_ABOVE, 1.3);
  else if (app.key) app.camera.goTo(KEYS[app.key].cam);
  else if (app.lesson) app.camera.goTo(`${app.lesson}_lesson`);
  else app.camera.goTo(app.explosion.target > 0.3 ? 'exploded' : 'hero');
}

function buildTools() {
  byId('g-view').append(
    button('หมุนกลับที่เดิม', resetCamera),
    button('ย้ายมาตรงกลาง', () => (app.selected && !inScene() ? lookAt(app.selected) : resetCamera())),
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
    ['transparent', 'ชิ้นส่วนใส'],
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
          app.camera.goTo('cut_view');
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
const NAMED = [
  'cpu_pwr1',
  'socket_am4',
  'dimma1',
  'atx_pwr1',
  'pci_e1',
  'pci_e2',
  'm2_1',
  'heatsink_a520',
  'sata1',
  'battery_cmos',
];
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
