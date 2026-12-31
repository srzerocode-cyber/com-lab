// หน้าจอพาดูการ์ดจอทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer } from './js/Explorer.js';
import { CARD, SCREWS, bandwidth, clockGap, fit, link, signal } from './js/gpu.js';
import { mainParts, presses, questions, steps } from './guide-text.js';
import { drawFlows } from '../shared/flow.js';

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
    app.name = labelName;
    app.text = { none: text.ui.mon_none, input: text.ui.mon_input };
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
  if (mode === 'explore') takeApart();
  else app.explodeTo(0);
  applyLook();
  render();
  panel.scrollTop = 0;
}

// ฉากพิเศษคือฉากติดตั้ง ฉากพัดลมและวาดภาพ และภาพทางเดินความร้อน ฉากเหล่านี้กำหนดการแสดงผลเอง
const inScene = () => !!app.lesson || app.section;

function applyLook() {
  if (inScene()) return;
  const look = ui.story || ui.press ? 'solid' : ui.look;
  app.look(look === 'cutaway' ? 'solid' : look);
  app.cut(look === 'cutaway' && app.explosion.target < 0.3); // ผ่าครึ่งได้เฉพาะตอนประกอบอยู่
}

// แยกชิ้นส่วน ถ้าอยู่ในฉากให้ปิดฉากก่อน พัดลมจะได้หยุดหมุน
function takeApart() {
  if (inScene()) app.explodeTo(0, { camera: false });
  app.explodeTo(1);
}

// ชื่อชั้นในภาพทางเดินความร้อนมีคำว่า "ในภาพอธิบาย" ต่อท้าย ตัดออกเมื่อที่แคบ
const shortName = (id) => partName(id).replace('ในภาพอธิบาย', '');

// ชื่อบนป้ายข้างโมเดล ป้าย gap คือระยะที่เหลือหรือขาดในเคส
function labelName(id) {
  if (id === 'gap') {
    const spare = fit(app.build.state).spare_mm;
    return `${spare < 0 ? 'ขาด' : 'เหลือ'} ${Math.abs(spare)} มม.`;
  }
  return text.ui[`at_${id}`] ?? shortName(id);
}

// ชิ้นนี้ต้องดูในฉากไหน ไม่มีฉากคือดูที่ตัวการ์ดจอ
function sceneOf(id) {
  if (app.registry.inSection(id)) return 'layers';
  return app.registry.inContext(id) ? app.registry.get(id).used_in || 'seat' : null;
}
// ชื่อฉากที่มีเครื่องหมาย : คือฉากหาสาเหตุ ตามด้วยชื่ออาการ
const sceneNow = () => {
  if (app.section) return 'layers';
  return app.lesson === 'trouble' ? `trouble:${app.build.scenario}` : app.lesson;
};
function loadScene(name) {
  const [lesson, scenario] = (name ?? '').split(':');
  return app.setLesson(lesson || null, scenario ? { scenario } : {});
}

// ทำให้เสร็จทันที ใช้เตรียมฉากก่อนเริ่ม
const atOnce = (...actions) => {
  actions.forEach((action) => action());
  app.build.finish();
};
const again = () => app.restart();
// บางชิ้นไม่ได้แสดงตั้งแต่เปิดฉาก จึงเปลี่ยนฉากให้เห็นชิ้นที่เลือกดู
const reveal = {
  context_radiator: () => atOnce(again, act('setLen', 320), act('setRad', true)),
  context_side: () => atOnce(again, act('setLen', 320), act('setPanel', 'tall')),
  context_screws: () => atOnce(again, off, longSlot, seat, screw, screw),
  context_power_plug: () => atOnce(again, act('setLead', 'gpu'), act('clearRoute')),
  context_cpu_plug: () => atOnce(again),
  context_blocker: () => atOnce(again),
  context_dp_plug: () => atOnce(again),
  context_hdmi_plug: () => atOnce(again, act('setPort', 'hdmi_1')),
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
  } else if (inScene()) takeApart();
  app.select(id);
  if (!scene) lookAt(id);
}

// ทิศที่กล้องมองแต่ละชิ้น ไม่ใส่คือมองจากด้านพัดลมเฉียง ๆ
const FANS = [-0.45, 0.35, 1];
const BEHIND = [0.4, 0.35, -1];
const PORTS = [-1, 0.25, 0.55];
const TOP = [0.2, 1, 0.6];
// ชิปอยู่หลังครีบ จึงมองลงมาจากด้านบนตรงช่องว่าง
const GAP = [-0.35, 1, 0.42];
const BELOW = [0.1, -0.45, 1];
const viewOf = (id) => {
  if (/^backplate/.test(id)) return BEHIND;
  if (/^(bracket_|dp_|hdmi_|oc_control)/.test(id)) return PORTS;
  if (/^(gpu_package|gddr7_group|vrm_group)$/.test(id)) return GAP;
  if (/^(power_16pin|light_strip|gpu_clamp|thermal_|cold_plate|heat_pipes)/.test(id)) return TOP;
  return id === 'pcie_edge' ? BELOW : FANS;
};
// พอร์ตและหัวต่อเล็กมาก จึงถอยกล้องให้เห็นของรอบ ๆ ด้วย
const WIDE = {
  gpu_package: 1.6,
  dp_1: 2.2,
  dp_2: 2.2,
  dp_3: 2.2,
  hdmi_1: 2.2,
  oc_control: 2.6,
  power_16pin: 1.8,
};
const lookAt = (id) => app.focus(id, viewOf(id), WIDE[id] ?? 1.1);

// แตะที่โมเดล แตะที่ว่างในฉากพิเศษคือกลับไปที่ตัวการ์ดจอ
function pickPart(id) {
  ui.busy = null;
  if (!id && inScene()) takeApart();
  app.select(id);
}

function onSelect({ detail: id }) {
  if (app.lockPick) return; // ภาพเคลื่อนไหวเน้นชิ้นส่วนเอง ผู้เรียนไม่ได้เลือก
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
  // ฉากเช็กเคสและฉากเสียบการ์ดสูงถึงขอบบน จึงเลื่อนลงแทน
  const up = app.build?.fits || app.lesson === 'seat' ? -30 : 56;
  if (covered) camera.setViewOffset(w, h, 0, up, w, h);
  else camera.clearViewOffset();
  app.dirty = true;
}
/* ---------- ขั้นที่ 2: ลองติดตั้ง ---------- */

// scene คือฉากที่เปิด before คือสิ่งที่ทำไว้ก่อนเริ่ม do คือสิ่งที่เกิดตามเวลา (วินาที) status คือสิ่งที่แสดงในแถบล่าง
// ทุกคำสั่งผ่านการตรวจใน js/gpu.js ถ้าใส่ไม่ได้ ชิ้นนั้นจะถอยกลับเอง
const act = (name, value) => () => app.act(name, value);
const off = act('setOn', false);
const on = act('setOn', true);
const longSlot = act('setSlot', 'e2');
const seat = act('seat');
const screw = act('screw');
const push = act('pushPlug');
// ฉาก seat เริ่มด้วยเครื่องเปิดอยู่และเลือกสล็อตสั้น ฉาก power เริ่มด้วยสายผิดเส้นและมีของขวาง
const pressActions = {
  seat: {
    scene: 'seat',
    status: 'mount',
    before: [off, longSlot],
    do: [
      [1.4, seat],
      [3.6, screw],
      [4.6, screw],
    ],
  },
  power: {
    scene: 'power',
    status: 'plug',
    before: [act('setLead', 'gpu'), act('clearRoute')],
    do: [
      [1.4, push],
      [3.2, push],
      [5, on],
    ],
  },
  monitor: {
    scene: 'display',
    status: 'monitor',
    do: [
      [1.4, act('plugCable')],
      [4, act('setInput', 'dp')],
    ],
  },
  fit: {
    scene: 'fit',
    status: 'case',
    do: [
      [3, act('setLen', 320)],
      [8, act('setPanel', 'tall')],
    ],
  },
  toolong: {
    scene: 'trouble:long',
    status: 'case',
    do: [
      [1.4, seat],
      [4.6, act('setLen', 320)],
      [6.2, seat],
    ],
  },
  wrongslot: {
    scene: 'seat',
    status: 'mount',
    before: [off],
    do: [
      [1.4, seat],
      [5.6, longSlot],
      [6.4, seat],
    ],
  },
  half: {
    scene: 'trouble:partial',
    status: 'plug',
    do: [
      [1.4, on],
      [4.4, push],
      [6, on],
    ],
  },
  wrongport: {
    scene: 'trouble:board',
    status: 'monitor',
    do: [
      [3, act('pullCable')],
      [4.4, act('setPort', 'hdmi_1')],
      [5.4, act('plugCable')],
    ],
  },
  remove: {
    scene: 'seat',
    status: 'mount',
    before: [off, longSlot, seat, screw, screw],
    do: [
      [1.4, act('unscrew')],
      [3.4, act('takeOut')],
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
  if (action.before) atOnce(...action.before);
  Object.assign(ui, { time: 0, todo: [...action.do] });
}

/* ---------- ขั้นที่ 3: ภาพเคลื่อนไหวพร้อมคำอธิบาย ---------- */

// steps ต้องตรงกับ captions ใน guide-text.js
// scene = ฉาก ไม่ใส่คือตัวการ์ดจอ, view = มุมกล้อง ไม่ใส่คือมุมของฉาก, layer = ชั้นที่เน้นในภาพทางเดินความร้อน
// run = สิ่งที่ทำเมื่อเริ่มขั้น, status = สิ่งที่แสดงในแถบล่าง
// ความเร็วพัดลมในภาพอยู่ใน js/fans.js เลือกให้มองเห็นง่าย ไม่ใช่ความเร็วจริง
const fans =
  (mode, slow = false) =>
  () => {
    app.setSlow(slow);
    app.setFans(mode);
  };
// วาดถึงขั้นที่ n ของ js/frame.js
const drawTo = (n) => () => {
  if (app.frame.stage > n) app.restart();
  while (app.frame.stage < n) app.stepFrame(1);
};
const stories = {
  frame: {
    status: 'frame',
    steps: [1, 2, 3, 4, 5, 6].map((n) => ({ seconds: 8, scene: 'frame', run: drawTo(n) })),
  },
  heat: {
    status: 'heat',
    steps: [
      ...['edu_gpu', 'edu_paste', 'edu_heat_pipe', 'edu_fins'].map((layer) => ({
        seconds: 7,
        scene: 'layers',
        layer,
      })),
      { seconds: 9, scene: 'fans', run: fans('high') },
    ],
  },
  fans: {
    status: 'fans',
    steps: [
      { seconds: 7, scene: 'fans', run: fans('low') },
      { seconds: 11, scene: 'fans', view: 'front', run: fans('high', true) },
      { seconds: 9, scene: 'fans', view: 'front', run: fans('high', true) },
    ],
  },
  memory: {
    status: 'memory',
    steps: [
      { seconds: 10, scene: 'frame', view: 'gpu_memory_macro', run: drawTo(5) },
      { seconds: 12, scene: 'frame', view: 'gpu_memory_macro', run: drawTo(5) },
    ],
  },
  watts: {
    status: 'watts',
    steps: [
      {
        seconds: 10,
        scene: 'power',
        run: () => atOnce(again, act('setLead', 'gpu'), act('clearRoute'), push, push),
      },
      { seconds: 10, scene: 'display', run: () => atOnce(again, act('plugCable'), act('setInput', 'dp')) },
    ],
  },
  turbo: {
    status: 'turbo',
    steps: [
      { seconds: 8, scene: 'profiles', run: act('setProfile', 'default') },
      { seconds: 10, scene: 'profiles', run: act('setProfile', 'turbo') },
      { seconds: 11, scene: 'seat', run: () => atOnce(again, off, longSlot, seat) },
    ],
  },
};

function watch(id) {
  stopShow();
  const story = questions.find((item) => item.id === id);
  Object.assign(ui, { mode: 'work', open: {}, press: null, playing: true });
  if (app.selected) app.select(null);
  app.lockPick = true;
  Object.assign(ui, { story, time: 0, step: 0, view: null });
  enterStep(0);
  panel.scrollTop = 0;
}

// หยุดภาพเคลื่อนไหวทั้งหมด แล้วคืนค่าที่ภาพเปลี่ยนไว้ ฉากจะปิดเมื่อเปิดฉากใหม่หรือเรียก explodeTo
function stopShow() {
  Object.assign(ui, {
    story: null,
    press: null,
    todo: [],
    step: 0,
    view: null,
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
  Object.assign(ui, { step: index, time: 0, todo: [] });
  app.paused = false;
  render();
  const scene = step.scene ?? null;
  if (sceneNow() !== scene) {
    if (!(await openScene(scene))) return;
    ui.view = null;
  }
  if (!scene) app.look(step.look ?? 'solid');
  step.run?.();
  // กล้องขยับเฉพาะเมื่อขั้นนี้ดูคนละที่กับขั้นก่อน
  if ((step.view ?? null) !== ui.view) {
    ui.view = step.view ?? null;
    resetCamera();
  }
  app.cap?.select(step.layer ?? null);
  ui.time = 0;
  app.paused = !ui.playing;
  render();
}

// เรียกก่อนวาดทุกภาพ
function tick(dt) {
  app.simRate = ui.story ? ui.speed : 1; // พัดลมหมุนตามความเร็วที่เลือก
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
  if (ui.mode === 'home') return 'นี่คือการ์ดจอที่เราจะสำรวจกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  if (app.section) return 'ภาพทางเดินความร้อนแบบแยกชั้น';
  return app.lesson === 'frame' ? 'ภาพตัวอย่างที่แสดงลำดับงาน' : 'ดูที่โมเดล';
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
      'มาดูว่าการ์ดจอทำหน้าที่อะไร',
      'การ์ดจอคำนวณภาพ แล้วส่งภาพออกไปที่จอ ตัวที่คำนวณคือชิปที่เรียกว่า GPU หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่มีอะไรเสียหาย',
    ),
    nextBox('กดปุ่มนี้ แล้วการ์ดจอจะแยกออกเป็นชั้น ๆ', 'เริ่มขั้นที่ 1: แยกดูข้างใน', () => go('explore')),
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
  if (!selected) next = nextBox('เริ่มจากชิ้นที่อยู่นอกสุดก่อน', 'ดูพัดลม', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองติดตั้งในเครื่อง', 'ไปขั้นที่ 2: ลองติดตั้ง', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro(
          'การ์ดจอแยกออกเป็นชั้นแล้ว',
          'ด้านหน้าคือพัดลมและครีบระบายความร้อน ข้างหลังคือแผงวงจรที่มี GPU อยู่ แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร ส่วนของจริงไม่ต้องแกะ เพราะอาจเสียหายได้',
        ),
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
const WORKING_PART = {
  shroud: 'fans',
  fan_01: 'fans',
  fan_01_rotor: 'fans',
  fan_02: 'fans',
  fan_02_rotor: 'fans',
  fan_03: 'fans',
  fan_03_rotor: 'fans',
  heatsink: 'heat',
  heat_pipes: 'heat',
  cold_plate: 'heat',
  thermal_paste: 'heat',
  thermal_pads: 'heat',
  gpu_package: 'frame',
  gddr7_group: 'memory',
  vrm_group: 'watts',
  power_16pin: 'power',
  pcie_edge: 'seat',
  bracket_io: 'seat',
  oc_control: 'turbo',
  dp_1: 'monitor',
  dp_2: 'monitor',
  dp_3: 'monitor',
  hdmi_1: 'wrongport',
  context_host: 'wrongslot',
  context_slot_latch: 'remove',
  context_case: 'seat',
  context_screws: 'seat',
  context_front: 'toolong',
  context_radiator: 'fit',
  context_side: 'fit',
  context_power_plug: 'half',
  context_dp_plug: 'monitor',
  context_hdmi_plug: 'wrongport',
  context_monitor: 'monitor',
  context_screen: 'monitor',
};
const workingOf = (id) => (app.registry.inSection(id) ? 'heat' : WORKING_PART[id]);

// คำอธิบายชิ้นที่เลือก
function partCard(id) {
  const part = text.components[id];
  const main = mainParts.find((item) => item.id === id);
  const isolated = !!app.materials.isolated;
  const working = workingOf(id);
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
      working && button('ดูตอนทำงาน', () => showWorking(working)),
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
      : intro('ลองติดตั้งดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่โมเดล บางปุ่มตั้งใจทำผิดเพื่อให้เห็นว่าจะเกิดอะไรขึ้น'),
    el('h3', {}, ui.press ? 'กดซ้ำหรือลองปุ่มอื่นได้' : 'กดปุ่มไหนก็ได้'),
    el(
      'div',
      { class: 'g-grid' },
      ...presses.map((item) => button(item.name, () => press(item), ui.press === item)),
    ),
    ui.press
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่าการ์ดจอทำงานยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากการใส่ให้ถูกก่อน', 'เสียบการ์ด', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('watts');
        },
      },
      'ดูว่าเลข 750 วัตต์หมายถึงอะไร',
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
/* ---------- แถบแสดงการทำงาน: สถานะของการ์ดจอและเครื่องตัวอย่าง ---------- */

// แต่ละแบบคืนแถว [ชื่อ, ค่า, เน้นหรือไม่] อ่านจากโมเดลทุกครั้งที่ภาพขยับ
const state = () => app.build.state;
const powerRow = () => ['เครื่อง', state().on ? 'เปิดอยู่' : 'ปิดอยู่'];
const refused = () => app.build.msg?.ok === false;
function cardRow() {
  const { seated, screws } = state();
  if (app.build.card.queue.length) return ['การ์ดจอ', 'กำลังขยับ'];
  if (!seated) return ['การ์ดจอ', refused() ? 'ใส่ไม่ได้' : 'ยังไม่ได้เสียบ'];
  return ['การ์ดจอ', screws === SCREWS ? 'ยึดแล้ว' : 'อยู่ในสล็อตแล้ว', screws === SCREWS];
}
const PLUG = ['ยังไม่ได้เสียบ', 'เข้าไม่สุด', 'เสียบสุดแล้ว'];
const PORT = { board: 'เมนบอร์ด', hdmi_1: 'การ์ดจอ (HDMI)' };
const FRAME = ['ยังไม่เริ่ม', 'รับคำสั่ง', 'หาตำแหน่งมุม', 'หาพิกเซล', 'คำนวณสี', 'เก็บในหน่วยความจำ', 'ส่งไปที่จอ'];
const FAN = { stop: 'หยุด', low: 'ช้า', high: 'เร็ว' };
const yes = (ok) => (ok ? 'พอ' : 'ไม่พอ');
const readings = {
  mount: () => [
    powerRow(),
    ['สล็อต', state().slot === 'e2' ? 'PCI_E2 (ยาว)' : 'PCI_E1 (สั้น)'],
    cardRow(),
    ['สกรู', `${state().screws} จาก ${SCREWS} ตัว`],
  ],
  plug: () => [
    ['สาย 16-pin', app.build.power.queue.length ? 'กำลังขยับ' : PLUG[state().plug], state().plug === 2],
    ['เครื่อง', state().on ? 'เปิดอยู่' : refused() ? 'ยังไม่ให้เปิด' : 'ปิดอยู่', state().on],
  ],
  monitor: () => [
    ['สายจออยู่ที่', state().cable ? (PORT[state().cable] ?? 'การ์ดจอ (DP)') : 'ยังไม่ได้เสียบ'],
    ['ช่องสัญญาณที่จอ', state().input === 'dp' ? 'DisplayPort' : 'HDMI'],
    ['ภาพ', signal(state()) === 'ok' ? 'ขึ้นแล้ว' : 'ยังไม่ขึ้น', signal(state()) === 'ok'],
  ],
  case: () => {
    const { free_mm: free, length, lead } = fit(state());
    return [
      ['ความยาวการ์ด', `${CARD.length_mm} มม.`],
      ['ที่ว่างในเคส', `${free} มม.`],
      ['ความยาว', yes(length), length],
      // ฉากการ์ดยาวเกินเคสดูเฉพาะความยาว
      ui.press?.id === 'fit' ? ['ความสูงรวมสายไฟ', yes(lead), lead] : cardRow(),
    ];
  },
  frame: () => [
    ['ตอนนี้', FRAME[app.frame.stage], app.frame.stage === 6],
    ['ภาพนี้', 'ตัวอย่าง'],
  ],
  heat: () => {
    const { layer } = stories.heat.steps[Math.max(0, ui.step)]; // ขั้นสุดท้ายไม่มีชั้นที่เน้น
    return [
      ['ความร้อนอยู่ที่', layer ? shortName(layer) : 'อากาศที่พัดลมเป่า', true],
      ['ภาพนี้', layer ? 'วาดให้ดูง่าย' : 'การ์ดจำลอง'],
    ];
  },
  fans: () => [
    ['พัดลมในภาพ', `${FAN[app.fans.mode]}${app.fans.slow ? ' (ภาพช้า)' : ''}`],
    ['สองตัวข้าง', 'ทวนเข็มนาฬิกา'],
    ['ตัวกลาง', 'ตามเข็มนาฬิกา', true],
  ],
  memory: () => [
    ['ความจุ', `${CARD.vram_gb} GB`, ui.step === 0],
    ['แบนด์วิดท์สูงสุด', `${bandwidth()} GB/s`, ui.step === 1],
  ],
  watts: () => [
    ['กำลังไฟของการ์ด', `${CARD.tgp_w} W`, ui.step === 0],
    ['แนะนำทั้งเครื่อง', `${CARD.system_w} W`, ui.step === 1],
  ],
  turbo: () => {
    if (ui.step === 2)
      return [
        ['การ์ดจอ', `PCIe ${CARD.pcie.gen}.0`],
        ['เมนบอร์ดตัวอย่าง', 'PCIe 3.0'],
        ['ใช้งานจริงที่', `PCIe ${link(3).gen}.0`, true],
      ];
    return [
      ['โหมดปกติ', `${CARD.clocks.default[1]} MHz`, ui.step === 0],
      ['โหมด Turbo', `${CARD.clocks.turbo[1]} MHz`, ui.step === 1],
      ['ต่างกัน', `${clockGap()} MHz`],
    ];
  },
};

// ภาพที่ GPU กำลังวาด
let picture;

let status;
function drawDemo() {
  const box = byId('g-demo');
  const now = ui.story ? stories[ui.story.id] : ui.press && pressActions[ui.press.id];
  const show = !!now;
  box.hidden = !show;
  fitView();
  const name = now?.status;
  if (!show || box.dataset.name === name) return drawStatus();
  status = null;
  // ฉากยังโหลดไม่เสร็จ
  if (!app.build && name !== 'heat') {
    box.dataset.name = '';
    return;
  }
  box.dataset.name = name;
  const rows = readings[name]().map(([label]) => [el('span', {}, label), el('b', {})]);
  status = { name, cells: rows };
  picture = name === 'frame' && el('canvas', { width: 448, height: 280, 'aria-hidden': 'true' });
  box.replaceChildren(
    ...(picture ? [picture] : []),
    el('div', { class: 'k-gauge' }, ...rows.map(([label, cell]) => el('div', {}, label, cell))),
  );
  drawStatus();
}

function drawStatus() {
  if (!status || byId('g-demo').hidden) return;
  if (picture) app.drawFrame(picture.getContext('2d'), picture.width, picture.height);
  readings[status.name]().forEach(([label, value, hit], i) => {
    const [name, cell] = status.cells[i];
    if (name.textContent !== label) name.textContent = label;
    if (cell.textContent !== value) cell.textContent = value;
    cell.dataset.hit = !!hit;
  });
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

let slider;
function resetCamera() {
  if (app.section) app.frameSection();
  else if (ui.view) app.camera.goTo(ui.view);
  else if (app.lesson) app.camera.goTo(app.lessonView);
  else app.camera.goTo(app.explosion.target > 0.3 ? app.exView : 'hero');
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
    ['front', 'ด้านพัดลม'],
    ['rear', 'ด้านแผ่นหลัง'],
    ['top', 'ด้านบน'],
    ['bottom', 'ด้านล่าง'],
    ['left', 'ด้านพอร์ต'],
    ['right', 'ด้านท้าย'],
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
    ['macro_component', 'ส่องตรวจ'],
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
/* ---------- สิ่งที่วางทับโมเดล: วงกลมและป้ายชื่อ ---------- */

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
const SPOT_AT = {
  shroud: [0.36, 0.93, 1],
  heatsink: [0.12, 0.5, 1],
  fan_01_rotor: [0.5, 0.5, 1],
  gpu_package: [0.5, 1, 1],
  gddr7_group: [0.5, 1, 1],
};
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
const NAMED = ['shroud', 'light_strip', 'power_16pin', 'bracket_io', 'pcie_edge'];
let labels = [];
function drawLabels() {
  // ตอนดูชิ้นใกล้ ๆ ซ่อนป้ายของภาพขยายที่อยู่นอกจอ
  byId('labels').classList.toggle('off', !!ui.view || (!!app.selected && !inScene()));
  labels = (ui.labels && !inScene() ? NAMED : [])
    .filter((id) => id !== app.selected)
    .map((id) => ({ id, line: el('i', {}), name: el('span', {}, partName(id)) }));
  byId('k-labels').replaceChildren(...labels.flatMap(({ line, name }) => [line, name]));
}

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

  // เส้นลากผ่านจุดยึดในโมเดล ไม่ใช่ลายวงจรจริง
  const lines = (app.flow?.lines() ?? []).map(({ color, points }) => [color, points.map(onScreen)]);
  drawFlows(byId('k-flow'), lines, !ui.playing || !!app.reduced);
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
