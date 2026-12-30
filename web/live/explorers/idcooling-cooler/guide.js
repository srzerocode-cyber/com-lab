// หน้าจอพาดูชุดระบายความร้อนทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer } from './js/Explorer.js';
import { COOLER, airflow, clearance, ratings } from './js/cooler.js';
import { mainParts, presses, questions, safety, steps } from './guide-text.js';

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

// ฉากพิเศษคือฉากติดตั้ง ฉากพัดลมและความร้อน และภาพข้างในท่อ ฉากเหล่านี้กำหนดการแสดงผลเอง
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

// ชื่อบนป้ายข้างโมเดล
const labelName = (id) => {
  if (id === 'at_panel') return `ฝาเคสที่ ${state().limit} มม.`;
  return text.ui[id.startsWith('at_') ? id : `at_${id}`] ?? partName(id);
};

// ชิ้นนี้ต้องดูในฉากไหน ไม่มีฉากคือดูที่ตัวชุดระบายความร้อน
function sceneOf(id) {
  if (app.registry.inSection(id)) return 'layers';
  if (/^edu_arrow/.test(id)) return 'orient';
  return app.registry.inContext(id) ? app.registry.get(id).used_in : null;
}
// ชื่อฉากที่มีเครื่องหมาย : คือฉากหาสาเหตุ ตามด้วยชื่ออาการ
const sceneNow = () => {
  if (app.section) return 'layers';
  return app.lesson === 'review' ? `review:${app.build.scenario}` : app.lesson;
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
  context_brackets: () => atOnce(again),
  context_cpu_am5: () => {
    atOnce(again);
    app.build.setCpu('am5'); // ใส่ไม่ได้ จึงลอยอยู่เหนือซ็อกเก็ต
    app.refresh();
  },
  context_paste: () => atOnce(again, addPaste),
  context_blocker: () => atOnce(again, act('setFlow', 'blocked')),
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

// ทิศที่กล้องมองแต่ละชิ้น ไม่ใส่คือมองจากด้านหน้าเฉียง ๆ
const FRONT = [-0.5, 0.35, 1];
const viewOf = (id) => {
  if (id === 'base_direct_touch') return [-0.4, -0.8, 0.7];
  if (/^heatpipe/.test(id)) return [-1, 0.05, 0.45];
  if (/^fan_out/.test(id)) return [-0.5, 0.3, -1];
  if (/^clip_.*_l$/.test(id)) return [-1, 0.25, 0.55];
  if (/^clip_.*_r$/.test(id)) return [1, 0.25, 0.55];
  if (/^(mount_|bridge_)/.test(id)) return [-1, 0.8, 0.45];
  return FRONT;
};
// ชิ้นเล็กถอยกล้องให้เห็นของรอบ ๆ ด้วย
const WIDE = { base_direct_touch: 1.4, mount_paste: 1.5, mount_bar_a: 1.3 };
const lookAt = (id) => app.focus(id, viewOf(id), WIDE[id] ?? 1.1);

// แตะที่โมเดล แตะที่ว่างในฉากพิเศษคือกลับไปที่ตัวชุดระบายความร้อน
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
  if (covered) camera.setViewOffset(w, h, 0, app.build?.board ? 0 : 56, w, h);
  else camera.clearViewOffset();
  app.dirty = true;
}
/* ---------- ขั้นที่ 2: ลองติดตั้ง ---------- */

// scene คือฉากที่เปิด before คือสิ่งที่ทำไว้ก่อนเริ่ม do คือสิ่งที่เกิดตามเวลา (วินาที) status คือสิ่งที่แสดงในแถบล่าง
// ทุกคำสั่งผ่านการตรวจใน js/cooler.js ถ้าใส่ไม่ได้ ชิ้นนั้นจะถอยกลับเอง
const act =
  (name, ...values) =>
  () =>
    app.act(name, ...values);
const addPaste = act('addPaste');
const seat = act('seat');
const fasten = act('fasten');
const tilt = (on) => act('setTilt', on);
const plug = act('plug');
const lead = (id) => act('setLead', id);
const unclip = act('unclip', 'out');
const flip = act('flip', 'out');
const attach = act('attach', 'out');
const clip = act('clip', 'out');
const limit = (mm) => act('setLimit', mm);
// ฉาก orient เริ่มด้วยพัดลมด้านดึงออกที่หันกลับด้านและยังไม่เกี่ยวคลิป
const pressActions = {
  mount: {
    scene: 'mount',
    status: 'mount',
    do: [
      [1.2, addPaste],
      [3, seat],
      [6, fasten],
    ],
  },
  fan: {
    scene: 'orient',
    status: 'air',
    before: [unclip, flip],
    do: [
      [1.4, attach],
      [4, clip],
    ],
  },
  wire: {
    scene: 'connect',
    status: 'wire',
    do: [
      [1.4, act('addSplitter')],
      [3.2, plug],
      [5.6, lead('out')],
      [7.4, plug],
    ],
  },
  kit: {
    scene: 'platform',
    status: 'kit',
    before: [act('setCpu', 'am4')],
    do: [
      [1.4, act('setKit', 'intel')],
      [5, act('setKit', 'amd')],
    ],
  },
  tilt: {
    scene: 'mount',
    status: 'mount',
    before: [addPaste],
    do: [
      [1, tilt(true)],
      [2.6, seat],
      [5.4, fasten],
      [8.4, tilt(false)],
      [10.4, fasten],
    ],
  },
  reversed: {
    scene: 'review:reversed',
    status: 'air',
    do: [
      [4, unclip],
      [6, flip],
      [9.4, attach],
      [11.6, clip],
    ],
  },
  height: {
    scene: 'clearance',
    status: 'height',
    before: [limit(145)],
    do: [[5, limit(160)]],
  },
  busy: {
    scene: 'connect',
    status: 'wire',
    before: [plug, lead('out')],
    do: [
      [1.6, plug],
      [5, act('setTarget', 'sys_fan1')],
      [7, plug],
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
// scene = ฉาก, layer = ชิ้นที่เน้นในภาพข้างในท่อ
// run = สิ่งที่ทำเมื่อเริ่มขั้น, status = สิ่งที่แสดงในแถบล่าง
const spin =
  (rpm, slow = false) =>
  () => {
    app.setRpm(rpm);
    app.setSlow(slow);
    app.runFans(true);
  };
const stage = (id) => ({ seconds: 7, scene: 'heat', run: act('setStage', id) });
const flow = (id, seconds) => ({
  seconds,
  scene: 'heat',
  run: () => {
    atOnce(act('setFlow', id));
    app.runFans(true);
  },
});
const inPipe = (layer, now, place, seconds = 9) => ({ seconds, scene: 'layers', layer, now, place });
const space = (id) => ({ seconds: 9, scene: 'clearance', run: act('lookAt', id) });
const stories = {
  heat: { status: 'heat', steps: ['cpu', 'interface', 'base', 'pipes', 'fins', 'air'].map(stage) },
  pipe: {
    status: 'pipe',
    steps: [
      inPipe('cycle_base', 'ของเหลวกลายเป็นไอ', 'ที่ฐาน'),
      inPipe('cycle_vapour', 'ไอเคลื่อนที่', 'กลางท่อ'),
      inPipe('cycle_fins', 'ไอกลับเป็นของเหลว', 'ที่ครีบ'),
      inPipe('cycle_liquid', 'ของเหลวไหลกลับ', 'ชั้นพรุนริมท่อ', 12),
    ],
  },
  paste: {
    status: 'contact',
    steps: [
      { seconds: 9, scene: 'mount', run: () => atOnce(again, addPaste) },
      { seconds: 11, scene: 'mount', run: () => [again, addPaste, tilt(true), seat].forEach((run) => run()) },
      { seconds: 10, scene: 'mount', run: () => (atOnce(again, addPaste, tilt(true), seat), tilt(false)()) },
    ],
  },
  air: { status: 'air', steps: [flow('aligned', 11), flow('opposed', 9), flow('blocked', 10)] },
  spin: {
    status: 'spin',
    steps: [
      { seconds: 9, scene: 'observe', run: spin(300) },
      { seconds: 9, scene: 'observe', run: spin(2000) },
      { seconds: 11, scene: 'observe', run: spin(1000, true) },
    ],
  },
  watts: {
    status: 'watts',
    steps: [
      { seconds: 11, scene: 'observe', run: spin(1000) },
      { seconds: 11, scene: 'observe', run: spin(1000) },
    ],
  },
  room: { status: 'room', steps: ['panel', 'ram', 'vrm', 'clips'].map(space) },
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
  if (app.selected === 'context_cpu_am5' && app.build?.attempt) app.build.attempt.t = 0.85; // ค้างไว้ให้ดู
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
  if (ui.mode === 'home') return 'นี่คือชุดระบายความร้อนที่เราจะสำรวจกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  if (app.section) return 'ภาพข้างในท่อแบบขยาย';
  return 'ดูที่โมเดล';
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
      'มาดูว่าชุดระบายความร้อนทำหน้าที่อะไร',
      'CPU ร้อนขึ้นเมื่อทำงาน ชุดระบายความร้อนพาความร้อนนั้นออกไปกับลม หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่มีอะไรเสียหาย',
    ),
    nextBox('กดปุ่มนี้ แล้วชิ้นส่วนจะแยกออกจากกัน', 'เริ่มขั้นที่ 1: แยกชิ้นส่วน', () => go('explore')),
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
  if (!selected) next = nextBox('เริ่มจากส่วนที่แตะ CPU ก่อน', 'ดูฐาน', () => showPart(mainParts[0].id));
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
          'ชิ้นส่วนแยกออกจากกันแล้ว',
          'ตรงกลางคือท่อและครีบที่ติดกันถาวร สองข้างคือพัดลม ข้างล่างคือชุดยึด แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร',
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
function workingOf(id) {
  if (app.registry.inSection(id) || /^(heatpipe|edu_pipe)/.test(id)) return 'pipe';
  if (/rotor$|^edu_bearing/.test(id)) return 'spin';
  if (/^edu_arrow|^context_blocker/.test(id)) return 'air';
  if (/^(fan_|clip_)/.test(id)) return 'fan';
  if (/^pwm_|splitter$/.test(id)) return 'wire';
  if (/paste$/.test(id)) return 'paste';
  if (/^(base_|mount_bridge|bridge_|mount_spacers|mount_nuts|context_cpu$)/.test(id)) return 'mount';
  if (/^mount_bar|^context_(board|brackets|cpu_am5)/.test(id)) return 'kit';
  if (/^(top_cover|context_case|context_side)/.test(id)) return 'height';
  if (id === 'context_ram') return 'room';
  return /^(cooler_root|tower|fin_stack)/.test(id) ? 'heat' : null;
}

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
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่ามันพาความร้อนออกยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากการวางฐานให้ถูกก่อน', 'วางฐานบน CPU', () => press(presses[0])),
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
      'ดูว่าเลข 220 วัตต์หมายถึงอะไร',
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
/* ---------- แถบแสดงการทำงาน: สถานะของชุดระบายความร้อนและเครื่องตัวอย่าง ---------- */

// แต่ละแบบคืนแถว [ชื่อ, ค่า, เน้นหรือไม่] อ่านจากโมเดลทุกครั้งที่ภาพขยับ
const state = () => app.build.state;
const msg = () => app.build.msg;
const AIR = {
  open: 'ยังตรวจไม่ได้',
  aligned: 'ไปทางเดียวกัน',
  opposed: 'ปะทะกันกลางครีบ',
  blocked: 'ทางออกถูกปิด',
  backwards: 'ย้อนมาทางแรม',
};
const PORT = { cpu_fan1: 'CPU_FAN1', sys_fan1: 'SYS_FAN1', splitter: 'สายแยก' };
const SPACE = { panel: 'ฝาเคส', ram: 'แรม', vrm: 'รอบซ็อกเก็ต', clips: 'คลิป' };
const SPACE_NOTE = {
  panel: 'เคสตัวอย่างเหลือ 10 มม.',
  ram: 'แรมตัวอย่างไม่ชน',
  vrm: 'ของจริงต้องวัดเอง',
  clips: 'กว้างรวม 128 มม.',
};
const airNow = () => airflow(state(), state().flow === 'blocked');
const airRow = () => ['ทิศทางลม', AIR[airNow()], airNow() === 'aligned'];
const seatRow = () => {
  const { seated, tilt: leaning } = state();
  return ['ฐาน', !seated ? 'ยังไม่แตะ CPU' : leaning ? 'เอียง' : 'แนบเต็มหน้า', seated && !leaning];
};
const pasteRow = () => ['ซิลิโคน', state().paste ? 'ใส่แล้ว' : 'ยังไม่ใส่', state().paste];
const plugText = (fan) => {
  if (state().plug[fan]) return `อยู่ที่ ${PORT[state().plug[fan]]}`;
  return state().lead === fan && msg()?.reason === 'header_busy' ? 'เข้าไม่ได้ ขั้วไม่ว่าง' : 'ยังไม่ได้เสียบ';
};
const readings = {
  mount: () => [
    pasteRow(),
    seatRow(),
    ['สกรู', state().screws ? 'ขันแล้ว' : msg()?.reason === 'not_level' ? 'ยังขันไม่ได้' : 'ยังไม่ขัน', state().screws],
  ],
  air: () => [
    ['พัดลมด้านเป่าเข้า', state().clip.in ? 'เกี่ยวคลิปแล้ว' : 'ยังไม่เกี่ยวคลิป', state().clip.in],
    [
      'พัดลมด้านดึงออก',
      state().clip.out ? 'เกี่ยวคลิปแล้ว' : state().on.out ? 'แนบครีบ ยังไม่เกี่ยวคลิป' : 'ยังไม่ใส่',
      state().clip.out,
    ],
    airRow(),
  ],
  wire: () => [
    ['สายด้านเป่าเข้า', plugText('in'), !!state().plug.in],
    ['สายด้านดึงออก', plugText('out'), !!state().plug.out],
    ['สายแยก', state().splitter ? 'ต่อแล้ว' : 'ไม่ได้ใช้'],
  ],
  kit: () => [
    ['เมนบอร์ดตัวอย่าง', 'AM4'],
    ['ชุดยึดที่ลอง', msg()?.reason === 'kit_other' ? 'Intel' : state().kit ? 'AMD' : 'ยังไม่เลือก'],
    ['ผล', msg()?.reason === 'kit_other' ? 'รูไม่ตรง' : state().kit ? 'ตรงกัน' : 'รอเลือก', !!state().kit],
  ],
  height: () => {
    const { margin_mm: left } = clearance(state().limit);
    return [
      ['เคสรับได้', `${state().limit} มม.`],
      ['ชุดนี้สูง', `${COOLER.height_mm} มม.`],
      ['ผล', left < 0 ? `เกินไป ${-left} มม.` : `เหลือ ${left} มม.`, left > 0],
    ];
  },
  heat: () => [
    ['ตอนนี้อยู่ที่', text.ui[`hs_${state().stage}`] ?? '-', true],
    ['อุณหภูมิ', 'ไม่แสดงในบทเรียนนี้'],
  ],
  pipe: () => {
    const { now, place } = stories.pipe.steps[ui.step];
    return [
      ['ตอนนี้', now, true],
      ['ตรงไหน', place],
      ['ของเหลวที่ใช้', 'ผู้ผลิตไม่ได้บอก'],
    ];
  },
  contact: () => [pasteRow(), seatRow()],
  spin: () => [
    ['รอบที่เลือก', `${app.fans.rpm.toLocaleString('en')} รอบต่อนาที`, true],
    ['ความเร็วภาพ', `ช้ากว่าจริง ${Math.round(1 / app.fans.rate)} เท่า`],
    ['ชิ้นที่หมุน', 'ใบพัด'],
  ],
  watts: () => [
    ['ความร้อนที่ระบุ', `${COOLER.tdp_rating_w} วัตต์`, ui.step === 0],
    ['พัดลมหนึ่งตัวใช้', `${ratings(1).watts} วัตต์`],
    ['พัดลมสองตัวใช้', `${ratings().watts} วัตต์`, ui.step === 1],
  ],
  room: () => [
    ['จุดที่ดู', SPACE[state().space] ?? '-', true],
    ['ในตัวอย่าง', SPACE_NOTE[state().space] ?? '-'],
  ],
};

// ภาพตัดตรงฐานในแถบล่าง
let picture;

let status;
function drawDemo() {
  const box = byId('g-demo');
  const now = ui.story ? stories[ui.story.id] : ui.press && pressActions[ui.press.id];
  const show = !!now;
  box.hidden = !show;
  fitView();
  const name = now?.status;
  if (!show) return;
  // ฉากยังโหลดไม่เสร็จ หรือยังเป็นฉากของเรื่องก่อน
  const scene = ui.story ? now.steps[ui.step].scene : now.scene;
  if (sceneNow() !== scene) {
    status = null;
    box.dataset.name = '';
    box.replaceChildren();
    return;
  }
  if (box.dataset.name === name) return drawStatus();
  box.dataset.name = name;
  const rows = readings[name]().map(([label]) => [el('span', {}, label), el('b', {})]);
  status = { name, cells: rows };
  picture = name === 'contact' && el('canvas', { width: 528, height: 330, 'aria-hidden': 'true' });
  box.replaceChildren(
    ...(picture ? [picture] : []),
    el('div', { class: 'k-gauge' }, ...rows.map(([label, cell]) => el('div', {}, label, cell))),
  );
  drawStatus();
}

function drawStatus() {
  if (!status || byId('g-demo').hidden) return;
  if (picture) {
    const { width, height } = picture;
    app.drawPicture('contact', picture.getContext('2d'), width, height, (key) => text.ui[key]);
  }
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
    ['front', 'ด้านหน้า'],
    ['rear', 'ด้านหลัง'],
    ['left', 'ด้านซ้าย'],
    ['right', 'ด้านขวา'],
    ['top', 'ด้านบน'],
    ['bottom', 'ด้านฐาน'],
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
  if (/^(pwm_|cooler_root)/.test(id) || app.registry.inSection(id) || app.registry.inContext(id))
    return app.box(id);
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
  base_direct_touch: [0.5, 0, 0.5],
  heatpipe_01: [0, 0.2, 0.5],
  fin_stack: [0, 0.5, 0.5],
  fan_in_frame: [0.5, 0.5, 1],
  fan_out_frame: [0.5, 1, 0.5],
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
const NAMED = ['top_cover', 'fin_stack', 'fan_in_frame', 'fan_out_frame', 'heatpipe_01'];
let labels = [];
function drawLabels() {
  // ตอนดูชิ้นใกล้ ๆ ซ่อนป้ายของภาพขยายที่อยู่นอกจอ
  byId('labels').classList.toggle('off', !!ui.view || (!!app.selected && !inScene()));
  labels = (ui.labels && !inScene() ? NAMED : [])
    .filter((id) => id !== app.selected)
    .map((id) => ({ id, line: el('i', {}), name: el('span', {}, partName(id)) }));
  byId('k-labels').replaceChildren(...labels.flatMap(({ line, name }) => [line, name]));
}

// ข้อความนี้ขึ้นทุกครั้งที่เห็นภาพข้างในท่อหรือแบริ่ง ไม่ว่าจะเปิดด้วยวิธีไหน
byId('g-safe').textContent = safety.inside;
function drawSafety() {
  const { isolated } = app.materials;
  const model = isolated ? /^edu_(pipe|bearing)/.test(isolated) : app.explosion.value > 0.85;
  byId('g-safe').hidden = !(app.section || model);
}

function drawOverlay() {
  drawSafety();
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
